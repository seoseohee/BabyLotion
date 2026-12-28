import { useEffect, useMemo, useState } from "react"
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openExternalUrl, openPage } from "@notionhq/custom-blocks/navigation"
import { createPage, type NotionPage, type NotionPageData, type NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription, useViewer } from "@notionhq/custom-blocks/react"
import { App } from "./App"
import { L } from "./i18n"
import { lines, localToday, stripNumber, type Key, type Kind, type Patch, type Quest, type Status } from "./rules"
import type { Store } from "./store"

const text = (d: NotionPageData, key: string): string => {
  const p = d.getPropertyByKey(key)
  if (p?.type === "rich_text") return (p.richText ?? []).map(t => t.plainText ?? "").join("")
  if (p?.type === "title") return (p.title ?? []).map(t => t.plainText ?? "").join("")
  if (p?.type === "select") return p.select?.name ?? ""
  return ""
}
const num = (d: NotionPageData, key: string): number => {
  const p = d.getPropertyByKey(key)
  return p?.type === "number" ? (p.number ?? 0) : 0
}
const people = (d: NotionPageData, key: string): string[] => {
  const p = d.getPropertyByKey(key)
  return p?.type === "people" ? (p.people ?? []).map(x => x.id) : []
}
const rich = (s: string) => ({ type: "rich_text" as const, richText: s ? [{ plainText: s }] : [] })
const pick = (name: string) => ({ type: "select" as const, select: { name } })

const toQuest = (id: string, d: NotionPageData): Quest => ({
  id,
  no: num(d, "no"),
  title: text(d, "title"),
  player: text(d, "player") || "후임자",
  status: (text(d, "status") || "잠김") as Status,
  kind: (text(d, "kind") || "실전") as Kind,
  when: text(d, "when"),
  mission: text(d, "mission"),
  choices: lines(text(d, "choices")).map(stripNumber),
  myAnswer: text(d, "myAnswer"),
  tries: num(d, "tries"),
  xp: num(d, "xp"),
  earned: num(d, "earned"),
  seniors: people(d, "senior"),
  note: text(d, "note"),
})
const toKey = (d: NotionPageData): Key => ({
  no: num(d, "no"),
  answer: text(d, "answer"),
  criteria: lines(text(d, "criteria")).map(stripNumber),
  hints: [text(d, "hint1"), text(d, "hint2"), text(d, "hint3")].filter(Boolean),
  explain: text(d, "explain"),
  source: text(d, "source"),
})

const WHY = (): Record<string, string> => ({
  data_source_inaccessible: L("이 데이터베이스를 볼 권한이 없어요. 페이지를 공유한 사람에게 편집 권한을 요청해 주세요.", "You don’t have access to this database. Ask the person who shared the page for edit access."),
  unmapped_data_source: L("아직 데이터베이스가 연결되지 않았어요. 블록 설정의 데이터 접근에서 연결해 주세요.", "The databases aren’t connected yet. Connect them under data access in the block settings."),
  request_timeout: L("노션이 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.", "Notion isn’t responding. Try again in a moment."),
})
const why = (e: { code: string; message: string }) => WHY()[e.code] ?? L(`저장하거나 읽지 못했어요. (${e.message})`, `Couldn’t save or load. (${e.message})`)

export function NotionApp() {
  const [questQuery, keyQuery] = useMemo(
    () => [
      NotionDataSource.fromKey("quests").createQuery({ sorts: [{ key: "no", direction: "ascending" }] }),
      NotionDataSource.fromKey("keys").createQuery(),
    ],
    [],
  )
  const rows = useQuerySubscription(questQuery, { limit: 999 })
  const keyRows = useQuerySubscription(keyQuery, { limit: 999 })
  const who = useViewer()
  const [viewer, setViewer] = useState<Store["viewer"]>(null)
  const [canLog, setCanLog] = useState(false)

  const user = who.status === "success" && who.type === "user" ? who.user : null
  useEffect(() => {
    let live = true
    if (user) {
      void Promise.all([user.getId(), user.getName()]).then(([id, name]) => {
        if (live && id.status === "success") {
          const next = { id: id.id, name: (name.status === "success" && name.name) || "" }
          setViewer(v => (v?.id === next.id && v.name === next.name ? v : next))
        }
      })
    }
    return () => { live = false }
  }, [user])
  useEffect(() => NotionDataSource.fromKey("log").subscribe(s => setCanLog(s.status === "success" && s.type === "available")), [])

  const pages = useMemo(() => new Map<string, NotionPage>(rows.items.map(i => [i.page.target.pageId, i.page])), [rows.items])
  const quests = useMemo(() => rows.items.map(i => toQuest(i.page.target.pageId, i.data)).filter(q => q.title && q.no > 0), [rows.items])
  const keys = useMemo(
    () => (keyRows.status === "success" ? new Map(keyRows.items.map(i => toKey(i.data)).map(k => [k.no, k])) : null),
    [keyRows.status, keyRows.items],
  )

  const store: Store = {
    state: rows.items.length ? "ready" : rows.status === "error" ? "error" : rows.status === "loading" ? "loading" : "ready",
    message: rows.status === "error" ? why(rows.error) : undefined,
    quests,
    keys,
    viewer,
    canLog,
    async save(q: Quest, patch: Patch) {
      const page = pages.get(q.id)
      if (!page) return L("이 퀘스트를 찾을 수 없어요. 새로 고친 뒤 다시 해 주세요.", "Couldn’t find this quest. Reload the page and try again.")
      const properties: NotionPagePropertyWrites = {}
      if (patch.status) properties.status = pick(patch.status)
      if (patch.myAnswer !== undefined) properties.myAnswer = rich(patch.myAnswer)
      if (patch.note !== undefined) properties.note = rich(patch.note)
      if (patch.tries !== undefined) properties.tries = { type: "number", number: patch.tries }
      if (patch.earned !== undefined) properties.earned = { type: "number", number: patch.earned }
      if (patch.passedOn) properties.passedOn = { type: "date", date: { start: patch.passedOn } }
      const r = await page.updateByKey({ properties })
      return r.status === "error" ? why(r.error) : null
    },
    async log(line: string, name: string) {
      const r = await createPage({
        parent: NotionDataSource.fromKey("log"),
        properties: {
          line: { type: "title", title: [{ plainText: line }] },
          kind: pick("배운 것"),
          date: { type: "date", date: { start: localToday() } },
          who: rich(name),
        },
      })
      return r.status === "error" ? why(r.error) : null
    },
    openLink: url => void openExternalUrl(url),
    openQuest: q => {
      const page = pages.get(q.id)
      if (page) void openPage(page, { mode: "side_peek" })
    },
  }
  return <App store={store} />
}
