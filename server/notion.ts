// 노션 공식 API. 무료 요금제에서도 쓸 수 있는 기능만 쓴다: 페이지, DB, 행.
import type { Key, Kind, Patch, Quest, Status } from "../blocks/handover-quest/src/rules.ts"
import type { Owner, Store, Tokens } from "./store.ts"

const VERSION = "2026-03-11"
export type FailCode = "notion_disconnected" | "notion_bad_key" | "notion_busy" | "notion_gone" | "notion_full" | "notion_failed"
export class NotionFail extends Error {
  code: FailCode
  constructor(code: FailCode, detail = "") { super(`${code} ${detail}`.trim()); this.code = code }
}
export interface NotionConfig { api: string; clientId?: string; clientSecret?: string }

type Json = Record<string, unknown>
interface Page { id: string; url?: string; in_trash?: boolean; properties: Record<string, Json> }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const basic = (c: NotionConfig) => `Basic ${Buffer.from(`${c.clientId}:${c.clientSecret}`).toString("base64")}`

async function oauth(c: NotionConfig, path: string, body: Json): Promise<Json> {
  const r = await fetch(`${c.api}/v1/oauth/${path}`, {
    method: "POST", headers: { Authorization: basic(c), "Content-Type": "application/json", "Notion-Version": VERSION }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000),
  }).catch(() => { throw new NotionFail("notion_busy") })
  if (!r.ok) {
    const e = (await r.json().catch(() => ({}))) as { error?: string }
    if (r.status === 401 || e.error === "invalid_client") throw new NotionFail("notion_bad_key", `oauth ${r.status} ${e.error ?? ""}`)
    throw new NotionFail(r.status >= 500 || r.status === 429 ? "notion_busy" : "notion_disconnected", `oauth ${r.status} ${e.error ?? ""}`)
  }
  return (await r.json()) as Json
}
export const authorizeUrl = (c: NotionConfig, redirect: string, state: string) =>
  `${c.api}/v1/oauth/authorize?${new URLSearchParams({ client_id: c.clientId ?? "", response_type: "code", owner: "user", redirect_uri: redirect, state })}`

export async function exchangeCode(c: NotionConfig, code: string, redirect: string): Promise<Owner> {
  const r = await oauth(c, "token", { grant_type: "authorization_code", code, redirect_uri: redirect })
  const user = (r.owner as { user?: { id?: string; name?: string | null } } | undefined)?.user
  return {
    id: `${r.workspace_id}:${user?.id ?? r.bot_id}`, name: user?.name ?? "", workspace: String(r.workspace_name ?? ""),
    tokens: { access: String(r.access_token), refresh: r.refresh_token ? String(r.refresh_token) : null },
  }
}
export const revoke = (c: NotionConfig, t: Tokens) => oauth(c, "revoke", { token: t.access }).then(() => undefined, () => undefined)

/** 한 사람의 노션. 요청을 셋씩만 보내고, 잠깐 막히면 기다렸다 다시 보낸다. */
export function notionFor(c: NotionConfig, store: Store) {
  const lanes = new Map<string, { busy: number; wait: (() => void)[] }>()
  const refreshing = new Map<string, Promise<string>>()

  function refresh(id: string, stale: string): Promise<string> {
    const running = refreshing.get(id)
    if (running) return running
    const job = (async () => {
      const t = store.owner(id)?.tokens
      if (!t) throw new NotionFail("notion_disconnected")
      if (t.access !== stale) return t.access
      if (!t.refresh || !c.clientId) throw new NotionFail("notion_disconnected")
      const r = await oauth(c, "token", { grant_type: "refresh_token", refresh_token: t.refresh })
      const next: Tokens = { access: String(r.access_token), refresh: r.refresh_token ? String(r.refresh_token) : t.refresh }
      store.saveTokens(id, next)
      return next.access
    })().finally(() => refreshing.delete(id))
    refreshing.set(id, job)
    return job
  }
  async function send(owner: string, method: string, path: string, body?: Json): Promise<Json> {
    let token = store.owner(owner)?.tokens.access
    if (!token) throw new NotionFail("notion_disconnected")
    let renewed = false
    for (let i = 0; ; i++) {
      const r = await fetch(`${c.api}/v1/${path}`, {
        method, headers: { Authorization: `Bearer ${token}`, "Notion-Version": VERSION, "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000),
      }).catch(() => null)
      if (r?.ok) return (await r.json()) as Json
      // 응답을 못 받은 쓰기는 이미 처리됐을 수 있어 다시 보내지 않는다.
      const again = r ? r.status === 429 || r.status === 529 || (method === "GET" && r.status >= 500) : method === "GET"
      if (again && i < 3) {
        const wait = Number(r?.headers.get("retry-after") ?? NaN)
        const ms = Number.isFinite(wait) ? wait * 1000 : 400 * 2 ** i
        if (ms <= 8000) { await sleep(ms); continue }
      }
      if (!r || again || r.status >= 500) throw new NotionFail("notion_busy", `${method} ${path} ${r?.status ?? "no response"}`)
      if (r.status === 401 && !renewed) { renewed = true; token = await refresh(owner, token); continue }
      const e = (await r.json().catch(() => ({}))) as { code?: string; message?: string }
      const detail = `${method} ${path} ${r.status} ${e.code ?? ""}: ${String(e.message ?? "").slice(0, 200)}`
      if (r.status === 401) throw new NotionFail("notion_disconnected", detail)
      if (r.status === 404) throw new NotionFail("notion_gone", detail)
      if (r.status === 403 && /free blocks|block/i.test(e.message ?? "")) throw new NotionFail("notion_full", detail)
      throw new NotionFail(r.status === 403 ? "notion_gone" : "notion_failed", detail)
    }
  }
  return async (owner: string, method: string, path: string, body?: Json): Promise<Json> => {
    const lane = lanes.get(owner) ?? { busy: 0, wait: [] }
    lanes.set(owner, lane)
    if (lane.busy >= 3) await new Promise<void>(r => lane.wait.push(r))
    else lane.busy++
    try { return await send(owner, method, path, body) } finally {
      const next = lane.wait.shift()
      if (next) next()
      else if (--lane.busy === 0) lanes.delete(owner)
    }
  }
}
export type Call = ReturnType<typeof notionFor>

// ---- 노션의 값과 우리 값 사이

/** 글 한 조각은 2,000자까지라서 나눈다. 이모지가 반으로 잘리지 않게 글자 단위로 센다. */
const rich = (s: string) => {
  const chars = [...s], out: Json[] = []
  for (let i = 0; i < chars.length; i += 950) out.push({ type: "text", text: { content: chars.slice(i, i + 950).join("") } })
  return out
}
const plain = (v: unknown) => (Array.isArray(v) ? v.map(t => String((t as Json).plain_text ?? "")).join("") : "")
const P = {
  title: (s: string) => ({ title: rich(s) }),
  text: (s: string) => ({ rich_text: rich(s) }),
  number: (n: number) => ({ number: n }),
  select: (s: string) => ({ select: s ? { name: s } : null }),
  date: (d: string) => ({ date: { start: d } }),
}
const text = (p: Page, k: string) => { const v = p.properties[k]; return v?.type === "title" ? plain(v.title) : v?.type === "select" ? String((v.select as { name?: string } | null)?.name ?? "") : plain(v?.rich_text) }
const num = (p: Page, k: string) => Number(p.properties[k]?.number ?? 0)
const lines = (s: string) => s.split("\n").map(x => x.trim()).filter(Boolean)
const options = (o: Record<string, string>) => ({ select: { options: Object.entries(o).map(([name, color]) => ({ name, color })) } })
const T = { title: {} }, R = { rich_text: {} }, N = { number: {} }, D = { date: {} }
const KIND = options({ "상황 선택": "orange", "빈칸 채우기": "blue", "순서 맞추기": "purple", 실전: "green", 보스: "red" })
const WHEN = options({ "첫 주": "blue", "첫 달": "green", "시즌 업무": "yellow" })

// 칸 이름은 노션 블록, Claude 스킬과 같다. 채점 기준에는 문제 원본까지 담아 후임자가 올 때마다 한 벌씩 복사한다.
const BOARD = {
  퀘스트: T, 번호: N, 후임자: R,
  상태: options({ 잠김: "gray", "도전 가능": "blue", 제출함: "yellow", "다시 도전": "orange", "선배 도움": "red", "승인 대기": "purple", 통과: "green" }),
  유형: KIND, 시기: WHEN, 문제: R, 보기: R, "내 답": R, 시도: N, "보상 XP": N, "획득 XP": N, 통과일: D, "선배 메모": R,
}
const KEYS = { 퀘스트: T, 번호: N, 유형: KIND, 시기: WHEN, 문제: R, 보기: R, 정답: R, "합격 기준": R, "힌트 1": R, "힌트 2": R, "힌트 3": R, 해설: R, 출처: R, "보상 XP": N }
const LOG = { "한 줄": T, 종류: options({ "배운 것": "green", "바뀐 것": "orange", "선배에게 물어볼 것": "red" }), 날짜: D, "남긴 사람": R }

export interface Section { title: string; body: string; source: string }
export interface QuestKey extends Key { title: string; kind: Kind; when: string; mission: string; choices: string[]; xp: number }
export interface LogRow { id: string; line: string; who: string; date: string }

export const toQuest = (p: Page): Quest => ({
  id: p.id, no: num(p, "번호"), title: text(p, "퀘스트"), player: text(p, "후임자"), status: (text(p, "상태") || "잠김") as Status, kind: (text(p, "유형") || "실전") as Kind,
  when: text(p, "시기"), mission: text(p, "문제"), choices: lines(text(p, "보기")), myAnswer: text(p, "내 답"), tries: num(p, "시도"), xp: num(p, "보상 XP"), earned: num(p, "획득 XP"),
  seniors: ["senior"], note: text(p, "선배 메모"),
})
const toKey = (p: Page): QuestKey => ({
  no: num(p, "번호"), title: text(p, "퀘스트"), kind: (text(p, "유형") || "실전") as Kind, when: text(p, "시기"), mission: text(p, "문제"), choices: lines(text(p, "보기")), xp: num(p, "보상 XP"),
  answer: text(p, "정답"), criteria: lines(text(p, "합격 기준")), hints: [text(p, "힌트 1"), text(p, "힌트 2"), text(p, "힌트 3")].filter(Boolean), explain: text(p, "해설"), source: text(p, "출처"),
})

export function notionApi(call: Call) {
  async function all(owner: string, ds: string): Promise<Page[]> {
    const out: Page[] = []
    let cursor: unknown
    do {
      const r = await call(owner, "POST", `data_sources/${ds}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) })
      out.push(...(r.results as Page[]).filter(p => !p.in_trash))
      cursor = r.has_more ? r.next_cursor : null
    } while (cursor && out.length < 2000)
    return out
  }
  const page = async (owner: string, parent: Json | null, title: string, emoji: string, children: Json[]) =>
    (await call(owner, "POST", "pages", { ...(parent ? { parent } : {}), icon: { type: "emoji", emoji }, properties: { title: P.title(title) }, children })) as unknown as Page
  const database = async (owner: string, parent: string, title: string, properties: Json): Promise<string> => {
    const r = await call(owner, "POST", "databases", { parent: { type: "page_id", page_id: parent }, title: rich(title), is_inline: false, initial_data_source: { properties } })
    const id = (r.data_sources as { id: string }[] | undefined)?.[0]?.id
    if (!id) throw new NotionFail("notion_failed", "no data source")
    return id
  }
  const row = (owner: string, ds: string, properties: Json) => call(owner, "POST", "pages", { parent: { type: "data_source_id", data_source_id: ds }, properties }) as unknown as Promise<Page>
  const para = (s: string) => ({ type: "paragraph", paragraph: { rich_text: rich(s) } })
  const trash = (owner: string, id: string) => call(owner, "PATCH", `pages/${id}`, { in_trash: true }).then(() => undefined, () => undefined)

  return {
    /** 허브, 매뉴얼, DB 세 개를 만든다. 중간에 실패하면 만들던 것을 휴지통에 넣는다. */
    async build(owner: string, a: { role: string; link: string; manual: Section[]; gaps: string[]; keys: QuestKey[] }) {
      const hub = await page(owner, null, `${a.role} 인수인계 퀘스트`, "🧴", [
        para("후임자에게 아래 링크를 보내 주세요. 노션 계정이 없어도 풀 수 있어요."),
        { type: "bookmark", bookmark: { url: a.link } },
        para("칸 이름과 상태 이름은 바꾸지 마세요. 문제와 정답은 ‘🔑 선배용’의 ‘채점 기준’에서 고칠 수 있고, 그 뒤에 시작하는 후임자부터 바뀐 문제로 풀어요."),
      ])
      try {
        const sections = [...a.manual, ...(a.gaps.length ? [{ title: "아직 모르는 것", body: a.gaps.map(g => `- ${g}`).join("\n"), source: "" }] : [])]
        const under = { type: "page_id", page_id: hub.id }
        const manual = await page(owner, under, "업무 매뉴얼", "📘", sections.flatMap(m => [
          { type: "heading_2", heading_2: { rich_text: rich(m.title) } }, para(m.body), ...(m.source ? [{ type: "quote", quote: { rich_text: rich(m.source) } }] : []),
        ]))
        const quests = await database(owner, hub.id, "퀘스트 보드", BOARD)
        const log = await database(owner, hub.id, "노하우 로그", LOG)
        const secret = await page(owner, under, "선배용", "🔑", [para("정답이 들어 있어요. 후임자에게 공유하지 마세요.")])
        const keys = await database(owner, secret.id, "채점 기준", KEYS)
        for (const k of a.keys)
          await row(owner, keys, {
            퀘스트: P.title(k.title), 번호: P.number(k.no), 유형: P.select(k.kind), 시기: P.select(k.when), 문제: P.text(k.mission), 보기: P.text(k.choices.join("\n")), 정답: P.text(k.answer),
            "합격 기준": P.text(k.criteria.join("\n")), "힌트 1": P.text(k.hints[0] ?? ""), "힌트 2": P.text(k.hints[1] ?? ""), "힌트 3": P.text(k.hints[2] ?? ""), 해설: P.text(k.explain), 출처: P.text(k.source), "보상 XP": P.number(k.xp),
          })
        return { hub: hub.id, hubUrl: hub.url ?? "", manual: manual.id, quests, keys, log }
      } catch (e) { await trash(owner, hub.id); throw e }
    },
    keys: async (owner: string, ds: string) => (await all(owner, ds)).map(toKey).filter(k => k.no > 0 && k.title).sort((x, y) => x.no - y.no),
    quests: async (owner: string, ds: string) => (await all(owner, ds)).map(toQuest).filter(q => q.no > 0 && q.title && q.player),
    logs: async (owner: string, ds: string): Promise<LogRow[]> => (await all(owner, ds)).map(p => ({ id: p.id, line: text(p, "한 줄"), who: text(p, "남긴 사람"), date: String((p.properties["날짜"]?.date as { start?: string } | null)?.start ?? "") })).filter(l => l.line),
    /** 후임자 한 명의 퀘스트를 한 벌 만든다. */
    async enroll(owner: string, ds: string, name: string, keys: QuestKey[]): Promise<Quest[]> {
      const made: Quest[] = []
      try {
        for (const [i, k] of keys.entries())
          made.push(toQuest(await row(owner, ds, {
            퀘스트: P.title(k.title), 번호: P.number(k.no), 후임자: P.text(name), 상태: P.select(i ? "잠김" : "도전 가능"), 유형: P.select(k.kind), 시기: P.select(k.when), 문제: P.text(k.mission),
            보기: P.text(k.choices.join("\n")), 시도: P.number(0), "보상 XP": P.number(k.xp), "획득 XP": P.number(0),
          })))
        return made
      } catch (e) { for (const q of made) await trash(owner, q.id); throw e }
    },
    async patch(owner: string, id: string, p: Patch): Promise<Quest> {
      const properties: Json = {}
      if (p.status) properties["상태"] = P.select(p.status)
      if (p.myAnswer !== undefined) properties["내 답"] = P.text(p.myAnswer)
      if (p.note !== undefined) properties["선배 메모"] = P.text(p.note)
      if (p.tries !== undefined) properties["시도"] = P.number(p.tries)
      if (p.earned !== undefined) properties["획득 XP"] = P.number(p.earned)
      if (p.passedOn) properties["통과일"] = P.date(p.passedOn)
      return toQuest((await call(owner, "PATCH", `pages/${id}`, { properties })) as unknown as Page)
    },
    addLog: async (owner: string, ds: string, line: string, who: string, date: string) => { await row(owner, ds, { "한 줄": P.title(line), 종류: P.select("배운 것"), 날짜: P.date(date), "남긴 사람": P.text(who) }) },
    /** 퀘스트 페이지에 선배를 멘션하는 댓글을 단다. 노션이 선배에게 알림을 보낸다. */
    mention: async (owner: string, pageId: string, message: string) => {
      const user = owner.slice(owner.indexOf(":") + 1)
      await call(owner, "POST", "comments", { parent: { page_id: pageId }, display_name: { type: "integration" }, rich_text: [{ type: "mention", mention: { type: "user", user: { id: user } } }, ...rich(` ${message}`)] })
    },
    /** 노션에서 고친 매뉴얼도 그대로 읽는다. 큰 제목마다 한 항목이다. */
    async manual(owner: string, id: string): Promise<Section[]> {
      const out: Section[] = []
      let cursor: unknown, n = 0
      do {
        const r = await call(owner, "GET", `blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${encodeURIComponent(String(cursor))}` : ""}`)
        for (const b of r.results as Json[]) {
          const type = String(b.type), s = plain((b[type] as Json | undefined)?.rich_text)
          n = type === "numbered_list_item" ? n + 1 : 0
          if (!s.trim()) continue
          if (type.startsWith("heading_")) { out.push({ title: s, body: "", source: "" }); continue }
          if (!out.length) out.push({ title: "업무 매뉴얼", body: "", source: "" })
          const at = out[out.length - 1]!
          if (type === "quote") at.source = s
          else at.body += (at.body ? "\n" : "") + (type === "bulleted_list_item" || type === "to_do" ? `- ${s}` : n ? `${n}. ${s}` : s)
        }
        cursor = r.has_more ? r.next_cursor : null
      } while (cursor)
      return out.filter(m => m.body)
    },
    me: async (owner: string) => call(owner, "GET", "users/me"),
  }
}
export type NotionApi = ReturnType<typeof notionApi>
