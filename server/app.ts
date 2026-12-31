// 웹사이트의 뒤쪽. 누가 무엇을 볼 수 있는지와 채점을 여기서 정한다. 정답은 후임자의 브라우저로 보내지 않는다.
import { afterSubmit, forPlayer, grade, isOpen, needsSenior, passPatch, toUnlock, withUnlocked, type Kind, type Quest } from "../blocks/handover-quest/src/rules.ts"
import { authorizeUrl, exchangeCode, notionApi, NotionFail, notionFor, revoke, type LogRow, type NotionConfig, type QuestKey, type Section } from "./notion.ts"
import { secretId, type Handover, type Owner, type Store } from "./store.ts"

export interface AppConfig { url: string; notion: NotionConfig; /** 내 컴퓨터에서만: 노션 로그인 대신 쓰는 개인 토큰 */ localToken?: string }

class Stop extends Error {
  status: number
  code: string
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code }
}
type Json = Record<string, unknown>
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } })
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const list = (v: unknown, max: number, size: number) => (Array.isArray(v) ? v.map(x => str(x, size).replace(/\s*\n\s*/g, " ")).filter(Boolean).slice(0, max) : [])
const objects = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is Json => !!x && typeof x === "object").slice(0, max) : [])
const KINDS: Kind[] = ["상황 선택", "빈칸 채우기", "순서 맞추기", "실전", "보스"]
const WHEN = ["첫 주", "첫 달", "시즌 업무"]
const MAX_PLAYERS = 50

/** 브라우저에서 온 퀘스트를 믿지 않고 다시 확인한다. */
function readKeys(v: unknown): QuestKey[] {
  const keys = objects(v, 10).map((q, i): QuestKey => {
    const kind = KINDS.find(k => k === q.kind)
    const k = {
      no: i + 1, kind: kind!, title: str(q.title, 80), when: WHEN.find(w => w === q.when) ?? "", mission: str(q.mission, 1900), choices: list(q.choices, 8, 400), answer: str(q.answer, 1900),
      criteria: list(q.criteria, 8, 400), hints: list(q.hints, 3, 400), explain: str(q.explain, 800), source: str(q.source, 200), xp: Math.min(100, Math.max(0, Math.round(Number(q.xp) || 0))),
    }
    const ok = kind && k.title && k.mission && (kind === "상황 선택" ? k.choices.includes(k.answer) : kind === "실전" || kind === "보스" ? k.criteria.length > 0 : !!k.answer)
    if (!ok) throw new Stop(400, "bad_input")
    return k
  })
  if (!keys.length) throw new Stop(400, "bad_input")
  return keys
}
const readManual = (v: unknown): Section[] => objects(v, 14).map(m => ({ title: str(m.title, 80), body: str(m.body, 6000), source: str(m.source, 200) })).filter(m => m.title && m.body)

const cookie = (req: Request, name: string) => req.headers.get("cookie")?.split(/;\s*/).find(c => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? ""
/** 사용자가 있는 곳의 날짜를 쓰되, 서버 날짜와 하루 넘게 다르면 서버 것을 쓴다. */
const today = (v: unknown) => {
  const d = str(v, 10), at = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(d) : NaN
  return Math.abs(at - Date.now()) < 2 * 86_400_000 ? d : new Date().toISOString().slice(0, 10)
}

export function createApp(cfg: AppConfig, store: Store) {
  const api = notionApi(notionFor(cfg.notion, store))
  const secure = cfg.url.startsWith("https://") ? "; Secure" : ""
  const setCookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`
  const redirect = `${cfg.url}/auth/notion/callback`
  const go = (to: string, cookies: string[] = []) => { const h = new Headers({ Location: to }); cookies.forEach(c => h.append("Set-Cookie", c)); return new Response(null, { status: 302, headers: h }) }

  // ---- 노션을 너무 자주 읽지 않게 잠깐 기억한다
  const cache = new Map<string, { at: number; job: Promise<unknown> }>()
  function remember<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < ms) return hit.job as Promise<T>
    if (cache.size > 2000) for (const [k, v] of cache) if (Date.now() - v.at > 60_000) cache.delete(k)
    const job = load()
    cache.set(key, { at: Date.now(), job })
    job.catch(() => { if (cache.get(key)?.job === job) cache.delete(key) })
    return job
  }
  // 방금 쓴 행이 노션의 목록에 늦게 나타날 수 있어, 잠시 동안은 쓴 값을 우선한다.
  const fresh = new Map<string, Map<string, { at: number; q: Quest }>>()
  const wrote = (h: Handover, q: Quest) => {
    const m = fresh.get(h.id) ?? new Map<string, { at: number; q: Quest }>()
    fresh.set(h.id, m.set(q.id, { at: Date.now(), q }))
  }
  async function board(h: Handover): Promise<Quest[]> {
    const rows = await remember(`q:${h.id}`, 5000, () => api.quests(h.owner, h.quests))
    const m = fresh.get(h.id)
    if (!m) return rows
    for (const [id, v] of m) if (Date.now() - v.at > 12_000) m.delete(id)
    if (!m.size) fresh.delete(h.id)
    return [...rows.filter(q => !m.has(q.id)), ...[...m.values()].map(v => v.q)]
  }
  const keysOf = (h: Handover) => remember(`k:${h.id}`, 30_000, () => api.keys(h.owner, h.keys))
  const manualOf = (h: Handover) => remember(`m:${h.id}`, 60_000, () => api.manual(h.owner, h.manual))
  const logsOf = (h: Handover): Promise<LogRow[]> => remember(`l:${h.id}`, 10_000, () => api.logs(h.owner, h.log))

  // 한 인수인계에 쓰는 일은 한 번에 하나씩 한다. 두 번 눌러도 시도가 두 번 늘지 않는다.
  const queue = new Map<string, Promise<unknown>>()
  function inTurn<T>(id: string, job: () => Promise<T>): Promise<T> {
    const run = (queue.get(id) ?? Promise.resolve()).then(job, job)
    const tail = run.catch(() => undefined).finally(() => { if (queue.get(id) === tail) queue.delete(id) })
    queue.set(id, tail)
    return run
  }
  const hits = new Map<string, { at: number; n: number }>()
  function limit(key: string, max: number) {
    const now = Date.now(), v = hits.get(key)
    if (hits.size > 5000) for (const [k, x] of hits) if (now - x.at > 60_000) hits.delete(k)
    if (!v || now - v.at > 60_000) hits.set(key, { at: now, n: 1 })
    else if (++v.n > max) throw new Stop(429, "slow_down")
  }

  // ---- 사람 확인
  const whoOwns = (req: Request): Owner | null => { const t = cookie(req, "bl_s"); return t ? store.session(t) : null }
  const needOwner = (req: Request): Owner => { const o = whoOwns(req); if (!o) throw new Stop(401, "sign_in"); return o }
  const playerOf = (req: Request, h: Handover) => { const t = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]; return t ? store.player(h.id, t) : null }
  const find = (id: string): Handover => { const h = store.handover(id); if (!h) throw new Stop(404, "no_handover"); return h }
  const mineOnly = (req: Request, id: string): Handover => { const h = find(id); if (needOwner(req).id !== h.owner) throw new Stop(403, "not_yours"); return h }

  const card = (h: Handover) => ({ id: h.id, role: h.role, mentor: h.senior, lang: h.lang, createdOn: h.createdOn })

  async function saveNext(h: Handover, mine: Quest[]) {
    const next = toUnlock(mine)
    // 여기서 실패해도 다음에 읽을 때 규칙대로 열려 보인다.
    if (next) await api.patch(h.owner, next.id, { status: "도전 가능" }).then(q => wrote(h, q), () => undefined)
  }

  // 알림은 덤이다. 실패해도 답은 이미 저장됐으니 후임자에게는 알리지 않고, 선배 화면에만 알려 준다.
  const muted = new Set<string>()
  function tellSenior(h: Handover, q: Quest) {
    if (!needsSenior(q.status)) return
    const link = `${cfg.url}/#h-${h.id}`
    const text = h.lang === "en"
      ? `${q.player} ${q.status === "선배 도움" ? "is stuck on" : "answered"} “${q.title}”. Check it here: ${link}`
      : `${q.player} 님이 ‘${q.title}’ ${q.status === "선배 도움" ? "퀘스트에서 도움을 기다려요" : "답을 냈어요"}. 여기에서 확인해 주세요: ${link}`
    void api.mention(h.owner, q.id, text).then(() => muted.delete(h.id), e => { muted.add(h.id); console.error("알림 실패:", (e as Error).message) })
  }

  async function room(req: Request, h: Handover) {
    const senior = whoOwns(req)?.id === h.owner
    const name = playerOf(req, h)
    const [keys, manual] = await Promise.all([keysOf(h), manualOf(h)])
    const rows = senior || name ? await board(h) : []
    const logs = senior || name ? await logsOf(h) : []
    const mine = name ? withUnlocked(forPlayer(rows, name)) : []
    const players = [...new Set(rows.map(q => q.player))]
    return {
      ...card(h), manual, logs,
      outline: keys.map(k => ({ no: k.no, title: k.title, kind: k.kind, when: k.when, xp: k.xp })),
      me: name ? { name, quests: mine, keys: mine.map(q => { const k = keys.find(x => x.no === q.no), done = q.status === "통과"; return { no: q.no, answer: "", criteria: k?.criteria ?? [], hints: k?.hints ?? [], explain: done ? (k?.explain ?? "") : "", source: done ? (k?.source ?? "") : "" } }) } : null,
      senior: senior ? { hubUrl: h.hubUrl, muted: muted.has(h.id), quests: players.flatMap(p => withUnlocked(forPlayer(rows, p))), keys: keys.map(({ no, answer, criteria, hints, explain, source }) => ({ no, answer, criteria, hints, explain, source })) } : null,
    }
  }

  async function signIn(o: Owner, extra: string[] = []) {
    store.saveOwner(o)
    return go(`${cfg.url}/#new`, [setCookie("bl_s", store.startSession(o.id), 30 * 86400), ...extra])
  }

  async function handle(req: Request): Promise<Response | null> {
    const url = new URL(req.url), path = url.pathname, m = req.method
    if (path === "/healthz") return new Response("ok")

    if (path === "/auth/notion" && m === "GET") {
      if (cfg.localToken) {
        const id = `local:${secretId(6)}`
        const probe: Owner = { id, name: "", workspace: "", tokens: { access: cfg.localToken, refresh: null } }
        store.saveOwner(probe)
        try {
          const me = await api.me(id), bot = me.bot as { workspace_name?: string; owner?: { user?: { name?: string; id?: string } } } | undefined
          return await signIn({ ...probe, id: `local:${bot?.owner?.user?.id ?? me.id}`, name: bot?.owner?.user?.name ?? String(me.name ?? ""), workspace: bot?.workspace_name ?? "" })
        } finally { store.removeOwner(id) }
      }
      if (!cfg.notion.clientId) return go(`${cfg.url}/#new?notion_not_set`)
      const state = secretId()
      return go(authorizeUrl(cfg.notion, redirect, state), [setCookie("bl_state", state, 600)])
    }
    if (path === "/auth/notion/callback" && m === "GET") {
      const state = cookie(req, "bl_state"), code = url.searchParams.get("code"), clear = setCookie("bl_state", "", 0)
      if (!state || url.searchParams.get("state") !== state || !code) return go(`${cfg.url}/#new?${url.searchParams.get("error") === "access_denied" ? "notion_denied" : "notion_failed"}`, [clear])
      try { return await signIn(await exchangeCode(cfg.notion, code, redirect), [clear]) } catch (e) {
        console.error("노션 연결 실패:", (e as Error).message)
        return go(`${cfg.url}/#new?${e instanceof NotionFail && e.code !== "notion_disconnected" ? e.code : "notion_denied_code"}`, [clear])
      }
    }
    if (!path.startsWith("/api/")) return null

    let body: Json = {}
    if (m !== "GET") {
      // 다른 사이트가 이 사람의 로그인으로 몰래 요청하지 못하게 한다.
      if (req.headers.get("origin") !== new URL(cfg.url).origin) throw new Stop(403, "bad_origin")
      const raw = await req.text()
      if (raw) try { const v: unknown = JSON.parse(raw); if (v && typeof v === "object") body = v as Json } catch { throw new Stop(400, "bad_input") }
    }
    if (path === "/api/me") {
      const o = whoOwns(req)
      if (m === "GET") return json(o ? { connected: true, name: o.name, workspace: o.workspace, handovers: store.handoversOf(o.id).map(card) } : { connected: false, handovers: [] })
      if (m === "DELETE" && o) {
        if (cfg.notion.clientId && !cfg.localToken) await revoke(cfg.notion, o.tokens)
        store.removeOwner(o.id)
        return json({ ok: true }, 200, { "Set-Cookie": setCookie("bl_s", "", 0) })
      }
    }
    if (path === "/api/logout" && m === "POST") { store.endSession(cookie(req, "bl_s")); return json({ ok: true }, 200, { "Set-Cookie": setCookie("bl_s", "", 0) }) }

    if (path === "/api/handovers" && m === "POST") {
      const o = needOwner(req)
      limit(`make:${o.id}`, 5)
      const role = str(body.role, 60), keys = readKeys(body.quests), id = secretId(12)
      if (!role) throw new Stop(400, "bad_input")
      const made = await api.build(o.id, { role, link: `${cfg.url}/#h-${id}`, manual: readManual(body.manual), gaps: list(body.gaps, 10, 400), keys })
      const h: Handover = { id, owner: o.id, role, senior: str(body.senior, 30) || o.name, lang: body.lang === "en" ? "en" : "ko", createdOn: today(body.today), ...made }
      store.addHandover(h)
      return json(card(h))
    }

    const at = path.match(/^\/api\/h\/([\w-]{8,40})(?:\/(\w+))?$/)
    if (!at) throw new Stop(404, "not_found")
    const id = at[1]!, what = at[2] ?? ""
    if (!what && m === "GET") return json(await room(req, find(id)))
    if (!what && m === "DELETE") { store.removeHandover(mineOnly(req, id).id); return json({ ok: true }) }
    if (m !== "POST") throw new Stop(404, "not_found")
    const h = find(id)

    if (what === "start") {
      limit(`start:${id}`, 15)
      const name = str(body.name, 20).replace(/\s+/g, " ")
      if (!name) throw new Stop(400, "bad_input")
      return await inTurn(id, async () => {
        if (store.countPlayers(id) >= MAX_PLAYERS) throw new Stop(409, "room_full")
        const keys = await keysOf(h)
        if (!keys.length) throw new Stop(409, "no_quests")
        if ((await board(h)).some(q => q.player === name)) throw new Stop(409, "name_taken")
        const token = store.addPlayer(id, name)
        if (!token) throw new Stop(409, "name_taken")
        try { (await api.enroll(h.owner, h.quests, name, keys)).forEach(q => wrote(h, q)) } catch (e) { store.removePlayer(id, name); throw e }
        return json({ token })
      })
    }
    if (what === "answer") {
      const name = playerOf(req, h)
      if (!name) throw new Stop(401, "no_player")
      limit(`answer:${id}:${name}`, 20)
      const input = str(body.input, 1900)
      if (!input) throw new Stop(400, "bad_input")
      return await inTurn(id, async () => {
        const mine = withUnlocked(forPlayer(await board(h), name)), q = mine.find(x => x.id === body.quest)
        if (!q) throw new Stop(404, "no_quest")
        if (!isOpen(q.status)) throw new Stop(409, "not_open")
        const verdict = grade(q, (await keysOf(h)).find(k => k.no === q.no), input)
        const saved = await api.patch(h.owner, q.id, afterSubmit(q, verdict, input, today(body.today)))
        wrote(h, saved)
        tellSenior(h, saved)
        await saveNext(h, mine.map(x => (x.id === saved.id ? saved : x)))
        return json({ verdict })
      })
    }
    if (what === "review") {
      mineOnly(req, id)
      return await inTurn(id, async () => {
        const rows = await board(h), q = rows.find(x => x.id === body.quest), note = str(body.note, 1900)
        if (!q) throw new Stop(404, "no_quest")
        if (!needsSenior(q.status)) throw new Stop(409, "already_done")
        if (body.action === "pass" ? q.status === "선배 도움" : body.action !== "retry" || !note) throw new Stop(400, "bad_input")
        const saved = await api.patch(h.owner, q.id, body.action === "pass" ? passPatch(q, today(body.today)) : { status: "다시 도전", note })
        wrote(h, saved)
        if (saved.status === "통과") await saveNext(h, forPlayer(rows, q.player).map(x => (x.id === saved.id ? saved : x)))
        return json({ ok: true })
      })
    }
    if (what === "log") {
      const who = playerOf(req, h) ?? (whoOwns(req)?.id === h.owner ? h.senior || "선배" : null)
      if (!who) throw new Stop(401, "no_player")
      limit(`log:${id}`, 20)
      const line = str(body.line, 300)
      if (!line) throw new Stop(400, "bad_input")
      await api.addLog(h.owner, h.log, line, who, today(body.today))
      cache.delete(`l:${id}`)
      return json({ ok: true })
    }
    throw new Stop(404, "not_found")
  }

  /** 이 앱이 맡지 않는 주소면 null. 화면 파일은 main.ts가 보낸다. */
  return async (req: Request): Promise<Response | null> => {
    try { return await handle(req) } catch (e) {
      if (e instanceof Stop) return json({ error: e.code }, e.status)
      const code = e instanceof NotionFail ? e.code : "server"
      console.error(new Date().toISOString(), req.method, new URL(req.url).pathname, e instanceof NotionFail ? e.message : e)
      return new URL(req.url).pathname.startsWith("/auth/") ? go(`${cfg.url}/#new?${code}`) : json({ error: code }, 502)
    }
  }
}
