// 저장과 권한. Claude 페이지의 저장소를 쓰고, 쓸 수 없으면 이 브라우저에만 남긴다.
import { useEffect, useMemo, useRef, useState } from "react"
import { L, lang, type Lang } from "../i18n"
import { localToday, type Key, type Patch, type Quest, type Status } from "../rules"
import sampleEn from "../sample.en.json"
import sampleJson from "../sample.json"
import { AiError, translatePack, type Sample } from "./ai"
import type { Mcp } from "./notionLink"
import { answerIn } from "./pack"
import type { Handover, HQuest, LogDoc, Pack, PlayDoc, PlayState, TrDoc } from "./types"

type Snap = { docs: { id: string; data(): Record<string, unknown> | undefined }[]; metadata: { fromCache: boolean } }
interface Ref { set(d: object): Promise<void>; update(d: object): Promise<void>; delete(): Promise<void> }
interface Db { doc(p: string): Ref; collection(p: string): { onSnapshot(next: (s: Snap) => void, err?: (e: unknown) => void): () => void } }
interface User { id(): Promise<string | null>; canEdit(): Promise<boolean>; can(n: string): Promise<boolean | null> }
type Claude = { use(n: string): Promise<unknown>; hot?: { snapshot?(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown } }
export const claude = (window as unknown as { claude?: Claude }).claude

const clean = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T
export const newId = () => "h" + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4)
export const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null } catch { return null } }
export const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }

export const SAMPLE_ID = "sample"
export const SAMPLE: Handover = {
  id: SAMPLE_ID, sample: true, role: "새벽독서회 총무", approval: "선배", createdOn: "2026-12-28", senior: { id: "me", name: "한지우" }, gaps: ["회비 환불 규정이 아직 없어요. 어떻게 정할까요?"],
  manual: sampleJson.manual, quests: sampleJson.quests as HQuest[],
}
const SAMPLE_EN: Pack = { role: "Dawn Book Club treasurer", gaps: ["There’s no refund policy for dues yet. What should it be?"], manual: sampleEn.manual, quests: sampleEn.quests as HQuest[] }
/** 예시에 미리 넣어 둔 이름과 답. 고른 언어로 바꿔 보여준다. */
const SEED: Record<string, string> = {
  한지우: "Jiwoo Han", 나: "Me", 윤서아: "Seoa Yoon", "사흘 전": "three days before",
  "새벽독서회 회비 안내드려요. 35,000원이고 3월 12일 금요일까지 보내 주세요.": "Hi all, Dawn Book Club dues are ₩35,000. Please send them by Friday, March 12.",
}
const seed = (s: string) => L(s, SEED[s] ?? s)
const ps = (status: Status, answer = "", tries = 0, earned = 0): PlayState => ({ status, answer, tries, earned, note: "" })
const samplePlays = (): PlayDoc[] => [
  { hid: SAMPLE_ID, pid: "me", name: "나", startedOn: "", states: {} },
  { hid: SAMPLE_ID, pid: "seoa", name: "윤서아", startedOn: "", states: {
    1: ps("통과", "사흘 전", 0, 10), 2: ps("통과", SAMPLE.quests[1]!.answer, 1, 20),
    3: ps("선배 도움", "신청서 내기\n책 사기\n승인 메일 받기\n영수증 올리기\n정산서 내기", 3),
    4: ps("제출함", "새벽독서회 회비 안내드려요. 35,000원이고 3월 12일 금요일까지 보내 주세요."),
  } },
]

export function toQuests(h: Handover, p: PlayDoc, remote: boolean): Quest[] {
  return h.quests.map(q => {
    const s = p.states[q.no]
    const answer = answerIn(q, h.alt?.find(a => a.no === q.no), s?.answer ?? "")
    return {
      id: `${p.pid}/${q.no}`, no: q.no, title: q.title, player: h.sample ? seed(p.name) : p.name, kind: q.kind, when: q.when, mission: q.mission, choices: q.choices, xp: q.xp,
      status: s?.status ?? (q.no === 1 ? "도전 가능" : "잠김"), myAnswer: h.sample ? seed(answer) : answer, tries: s?.tries ?? 0, earned: s?.earned ?? 0, note: s?.note ?? "",
      seniors: remote && h.approval === "선배" ? [h.senior.id] : [],
    }
  })
}
export const toKeys = (h: Handover) => new Map<number, Key>(h.quests.map(q => [q.no, { no: q.no, answer: q.answer, criteria: q.criteria, hints: q.hints, explain: q.explain, source: q.source }]))

const saveFail = () => L("저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.", "Couldn’t save. Check your connection and try again.")
const code = (e: unknown) => (e as { code?: string })?.code ?? ""

export function useData() {
  const [handovers, setHandovers] = useState<Handover[]>([])
  const [plays, setPlays] = useState<PlayDoc[]>([])
  const [logs, setLogs] = useState<LogDoc[]>([])
  const [trs, setTrs] = useState<TrDoc[]>([])
  const [localTrs, setLocalTrs] = useState<TrDoc[]>(() => read<TrDoc[]>("bl-trs") ?? [])
  const [trJobs, setTrJobs] = useState<Record<string, { busy: boolean; error: string | null }>>({})
  const trStop = useRef<Record<string, AbortController>>({})
  const [demo, setDemo] = useState<PlayDoc[]>(samplePlays)
  const [local, setLocal] = useState<PlayDoc[]>(() => read<PlayDoc[]>("bl-plays") ?? [])
  const [env, setEnv] = useState<{ known: boolean; uid: string | null; canEdit: boolean; canWrite: boolean; ai: Sample | null; mcp: Mcp | null }>({ known: false, uid: null, canEdit: false, canWrite: true, ai: null, mcp: null })
  const [phase, setPhase] = useState<"loading" | "ready" | "slow" | "none">(claude ? "loading" : "none")
  const db = useRef<Db | null>(null)

  useEffect(() => {
    if (!claude) return
    const c = claude
    const off: (() => void)[] = []
    let live = true
    const timer = setTimeout(() => live && setPhase(p => (p === "loading" ? "slow" : p)), 10000)
    void (async () => {
      const user = (await c.use("user").catch(() => null)) as User | null
      const [uid, canEdit, can] = await Promise.all([user?.id() ?? null, user?.canEdit() ?? false, user?.can("data.write") ?? null])
      if (live) setEnv(e => ({ ...e, known: true, uid, canEdit, canWrite: can !== false && !!uid }))
    })()
    void c.use("sample").then(ai => live && setEnv(e => ({ ...e, ai: ai as Sample | null })), () => {})
    void c.use("mcp").then(mcp => live && setEnv(e => ({ ...e, mcp: mcp as Mcp | null })), () => {})
    void c.use("db").then(d => {
      if (!live) return
      if (!d) { setPhase("none"); return }
      db.current = d as Db
      const watch = <T,>(name: string, put: (rows: T[]) => void, main = false) =>
        off.push(db.current!.collection(name).onSnapshot(s => {
          put(s.docs.map(x => ({ ...clean(x.data() ?? {}), id: x.id }) as T))
          if (main && !s.metadata.fromCache) { clearTimeout(timer); setPhase("ready") }
        }, () => main && setPhase("none")))
      watch<Handover>("handovers", r => setHandovers(r.filter(h => Array.isArray(h.quests) && h.quests.length)), true)
      watch<PlayDoc>("plays", setPlays)
      watch<LogDoc>("logs", setLogs)
      watch<TrDoc>("translations", setTrs)
    }, () => live && setPhase("none"))
    return () => { live = false; clearTimeout(timer); off.forEach(f => f()) }
  }, [])

  const keepLocal = (f: (all: PlayDoc[]) => PlayDoc[]) => setLocal(all => { const next = f(all); write("bl-plays", next); return next })
  const merge = (p: PlayDoc, no: string, patch: Patch): PlayDoc => {
    const s = p.states[no] ?? ps(no === "1" ? "도전 가능" : "잠김")
    const { myAnswer, ...rest } = patch
    return { ...p, states: { ...p.states, [no]: { ...s, ...rest, ...(myAnswer === undefined ? {} : { answer: myAnswer }) } } }
  }

  /** 고친 뒤에 남은 옛 번역은 쓰지 않는다. */
  const findTr = (h: Handover, l: Lang) => [...trs, ...localTrs].find(t => t.hid === h.id && t.lang === l && t.rev === (h.rev ?? 0) && Array.isArray(t.pack?.quests))
  /** Claude를 쓸 수 없는 사람에게는 질문 칸을 숨긴다. */
  async function withAi<T>(job: () => Promise<T>): Promise<T> {
    try { return await job() } catch (e) { if (e instanceof AiError && e.gone) setEnv(v => ({ ...v, ai: null })); throw e }
  }

  return useMemo(() => ({
    phase, env, handovers, logs, trJobs, withAi,
    /** 지금 고른 언어로 보여줄 내용. 번역이 없으면 원문을 그대로 준다. */
    view(h: Handover): Handover {
      const from = h.lang ?? "ko", to = lang()
      if (h.sample) return to === "ko" ? { ...h, alt: SAMPLE_EN.quests } : { ...h, ...SAMPLE_EN, senior: { ...h.senior, name: seed(h.senior.name) }, alt: h.quests }
      const pack = from === to ? null : findTr(h, to)?.pack
      return pack ? { ...h, ...pack, alt: h.quests } : { ...h, alt: findTr(h, from === "ko" ? "en" : "ko")?.pack.quests }
    },
    isTranslated: (h: Handover) => (h.lang ?? "ko") !== lang() && !!findTr(h, lang()),
    /** Claude로 옮겨서 저장한다. 저장할 권한이 없으면 이 브라우저에만 남긴다. */
    async translate(h: Handover): Promise<void> {
      const ai = env.ai, to = lang()
      if (!ai) return
      const ctl = (trStop.current[h.id] = new AbortController())
      setTrJobs(j => ({ ...j, [h.id]: { busy: true, error: null } }))
      let error: string | null = null
      try {
        const pack = await withAi(() => translatePack(ai, h, to, ctl.signal))
        const doc = { hid: h.id, lang: to, rev: h.rev ?? 0, pack }
        const id = `${h.id}~${to}`
        const keep = () => setLocalTrs(all => { const next = [...all.filter(t => t.id !== id), { ...doc, id }]; write("bl-trs", next); return next })
        if (db.current && env.canWrite) await db.current.doc(`translations/${id}`).set(clean(doc)).catch(keep)
        else keep()
      } catch (e) {
        if ((e as { code?: string })?.code !== "cancelled") error = e instanceof AiError ? e.message : L("번역하지 못했어요. 다시 시도해 주세요.", "Couldn’t translate. Try again.")
      }
      setTrJobs(j => ({ ...j, [h.id]: { busy: false, error } }))
    },
    stopTranslate: (h: Handover) => trStop.current[h.id]?.abort(),
    /** 이 인수인계를 푸는 사람들. remote면 선배와 진도를 함께 본다. */
    playsOf(h: Handover): { list: PlayDoc[]; me: PlayDoc | null; remote: boolean } {
      if (h.sample) return { list: demo, me: demo[0] ?? null, remote: true }
      const list = plays.filter(p => p.hid === h.id)
      const mine = env.uid ? list.find(p => p.pid === env.uid) : null
      const here = local.find(p => p.hid === h.id) ?? null
      return { list, me: mine ?? here, remote: !!mine || (!here && env.canWrite && !!db.current) }
    },
    async saveHandover(h: Handover): Promise<string | null> {
      if (!db.current) { setHandovers(a => [...a.filter(x => x.id !== h.id), h]); return null }
      const { id, alt: _alt, ...rest } = h
      try { await db.current.doc(`handovers/${id}`).set(clean(rest)); return null } catch (e) {
        return code(e) === "invalid_argument" ? L("이 페이지에 저장할 권한이 없어요. 페이지를 만든 사람에게 편집자로 초대해 달라고 해 주세요.", "You don’t have permission to save here. Ask the page owner to invite you as an Editor.") : code(e) === "quota_exceeded" ? L("저장 공간이 가득 찼어요. 쓰지 않는 인수인계를 지워 주세요.", "Storage is full. Delete handovers you no longer use.") : saveFail()
      }
    },
    async removeHandover(h: Handover): Promise<string | null> {
      if (!db.current) { setHandovers(a => a.filter(x => x.id !== h.id)); return null }
      try {
        for (const p of plays.filter(x => x.hid === h.id)) await db.current.doc(`plays/${p.hid}~${p.pid}`).delete()
        for (const l of logs.filter(x => x.hid === h.id)) await db.current.doc(`logs/${l.id}`).delete()
        for (const t of trs.filter(x => x.hid === h.id)) await db.current.doc(`translations/${t.id}`).delete()
        await db.current.doc(`handovers/${h.id}`).delete()
        return null
      } catch { return saveFail() }
    },
    async start(h: Handover, name: string): Promise<void> {
      const doc: PlayDoc = { hid: h.id, pid: env.uid ?? "local", name, states: {}, startedOn: localToday() }
      if (db.current && env.uid && env.canWrite) {
        try { await db.current.doc(`plays/${h.id}~${env.uid}`).set(clean(doc)); return } catch { /* 아래에서 이 브라우저에 남긴다 */ }
      }
      keepLocal(all => [...all.filter(p => p.hid !== h.id), { ...doc, pid: "local" }])
    },
    async savePlay(h: Handover, id: string, patch: Patch): Promise<string | null> {
      const [pid = "", no = ""] = id.split("/")
      if (h.sample) { setDemo(all => all.map(p => (p.pid === pid ? merge(p, no, patch) : p))); return null }
      if (pid === "local") { keepLocal(all => all.map(p => (p.hid === h.id ? merge(p, no, patch) : p))); return null }
      const doc = plays.find(p => p.hid === h.id && p.pid === pid)
      if (!doc || !db.current) return saveFail()
      try { await db.current.doc(`plays/${h.id}~${pid}`).update({ states: { [no]: clean(merge(doc, no, patch).states[no]) } }); return null } catch { return saveFail() }
    },
    async addLog(h: Handover, line: string, who: string): Promise<string | null> {
      const id = newId()
      const row = { hid: h.id, line, who, date: localToday() }
      if (h.sample || !db.current) { setLogs(a => [...a, { ...row, id }]); return null }
      try { await db.current.doc(`logs/${id}`).set(row); return null } catch { return saveFail() }
    },
    resetSample: () => { setDemo(samplePlays()); setLogs(a => a.filter(l => l.hid !== SAMPLE_ID)) },
  }), [phase, env, handovers, plays, logs, demo, local, trs, localTrs, trJobs])
}
export type Data = ReturnType<typeof useData>
