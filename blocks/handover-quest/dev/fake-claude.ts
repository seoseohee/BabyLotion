// 개발용 가짜 Claude. `npm run dev`에서만 쓰이고 빌드 결과에는 들어가지 않는다.
// 저장은 이 브라우저의 localStorage에 하므로, 탭 두 개를 열면 선배와 후임자를 함께 시험할 수 있다.
//
//   /web.html              선배 (페이지 주인)
//   /web.html?as=junior    초대받은 후임자
//   /web.html?as=guest     링크만 받은 외부인: 저장 권한도 Claude도 없음
//   /web.html?as=offline   Claude를 쓸 수 없는 선배
//
// 진짜 Claude가 아니라 정해진 답을 돌려준다. 지시문(src/web/ai.ts)을 고쳤다면 실제 페이지에서 꼭 다시 확인한다.
import en from "../src/sample.en.json"
import ko from "../src/sample.json"

const as = new URLSearchParams(location.search).get("as") ?? "senior"
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const reject = (code: string) => Promise.reject({ code, message: `fake ${code}` })

// ---- 저장소
type Doc = Record<string, unknown>
const KEY = "fake-db"
const load = () => JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Doc>
const listeners = new Set<() => void>()
const fire = () => listeners.forEach(f => f())
addEventListener("storage", fire)
const save = (all: Record<string, Doc>) => { localStorage.setItem(KEY, JSON.stringify(all)); setTimeout(fire) }
const merge = (a: Doc, b: Doc): Doc => {
  for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === "object" && !Array.isArray(v) ? merge((a[k] as Doc) ?? {}, v as Doc) : v
  return a
}
const db = {
  doc: (path: string) => ({
    async set(d: Doc) { if (as === "guest") return reject("invalid_argument"); save({ ...load(), [path]: d }) },
    async update(d: Doc) { const all = load(); if (as === "guest" || !all[path]) return reject("invalid_argument"); merge(all[path], d); save(all) },
    async delete() { const all = load(); delete all[path]; save(all) },
  }),
  collection: (name: string) => ({
    onSnapshot(next: (s: unknown) => void) {
      const send = () => next({
        docs: Object.entries(load()).filter(([p]) => p.startsWith(`${name}/`)).map(([p, d]) => ({ id: p.slice(name.length + 1), data: () => d })),
        metadata: { fromCache: false },
      })
      listeners.add(send)
      setTimeout(send, 50)
      return () => listeners.delete(send)
    },
  }),
}

// ---- Claude: sample.json을 Claude가 답하는 모양으로 바꿔 돌려준다
const pack = (sample: typeof ko, role: string, gap: string) => ({
  role,
  manual: sample.manual,
  gaps: [gap],
  quests: sample.quests.map(q => {
    const base = { kind: q.kind, when: q.when, title: q.title, mission: q.mission, hints: q.hints, explain: q.explain, source: q.source }
    if (q.kind === "상황 선택") return { ...base, answer: q.answer, wrong: q.choices.filter(c => c !== q.answer) }
    if (q.kind === "순서 맞추기") return { ...base, steps: q.answer.split(" → ") }
    if (q.kind === "빈칸 채우기") { const [answer, ...also] = q.answer.split(" / "); return { ...base, answer, also } }
    return { ...base, criteria: q.criteria }
  }),
})
const KO = pack(ko, "새벽독서회 총무", "회비 환불 규정이 아직 없어요")
const EN = pack(en as typeof ko, "Dawn Book Club treasurer", "There’s no refund policy yet")
/** 정리 부탁에는 예시 매뉴얼을 업무로 돌려준다. 질문을 비우면 최근 자료를 따른 줄과 어느 쪽인지 모르는 줄이 나온다. */
const tidied = (e: boolean, answered: boolean) => ({
  sources: e ? [{ name: "Memo", date: "March 2026" }, { name: "Chat export", date: "May–June 2026" }, { name: "Notice draft", date: "September 1, 2026" }] : [{ name: "메모장", date: "2026년 3월" }, { name: "카톡 내보내기", date: "2026년 5~6월" }, { name: "2학기 공지 초안", date: "2026년 9월 1일" }],
  tasks: [
    ...(e ? EN : KO).manual.map(m => ({ task: m.title, body: m.body, source: m.source, state: "합침", other: "" })),
    e ? { task: "Dues amount", body: "35,000 won", source: "Memo, notice draft", state: answered ? "선배 답 반영" : "최근 자료 기준", other: answered ? "" : "30,000 won (March 2026 memo)" }
      : { task: "회비 금액", body: "35,000원", source: "메모장, 2학기 공지 초안", state: answered ? "선배 답 반영" : "최근 자료 기준", other: answered ? "" : "30,000원 (2026년 3월 메모)" },
    e ? { task: "Snack budget", body: "Two amounts, neither dated: 40,000 won and 50,000 won", source: "Memo", state: "확인 필요", other: "" }
      : { task: "간식비 한도", body: "40,000원과 50,000원 두 가지가 적혀 있고 날짜가 없어요", source: "메모장", state: "확인 필요", other: "" },
  ],
  unsorted: [e ? "Don’t throw away the blue box" : "파란 상자 버리지 말 것"],
  removed: [e ? "1 comment about a person" : "사람 평가 1건"],
})
/** 번역 부탁에는 원문에서 예시 자료의 글을 찾아 다른 언어의 같은 글로 바꿔 준다. 모르는 글은 그대로 둔다. */
const words = new Map<string, string>([[KO.role, EN.role], [EN.role, KO.role], [KO.gaps[0]!, EN.gaps[0]!], [EN.gaps[0]!, KO.gaps[0]!]])
const pair = (a: unknown, b: unknown): void => {
  if (typeof a === "string" && typeof b === "string") {
    words.set(a, b).set(b, a)
    const [x, y] = [a.split(" → "), b.split(" → ")]
    if (x.length === 1 && a.includes(" / ")) { const p = a.split(" / "), q = b.split(" / "); p.forEach((w, i) => words.set(w, q[i] ?? q[0]!)); q.forEach((w, i) => words.set(w, p[i] ?? p[0]!)) }
    if (x.length > 1) x.forEach((w, i) => pair(w, y[i]))
  } else if (a && b && typeof a === "object" && typeof b === "object") for (const k of Object.keys(a)) pair((a as Doc)[k], (b as Doc)[k])
}
pair(ko, en)
const swap = (v: unknown): unknown =>
  typeof v === "string" ? (words.get(v) ?? v) : Array.isArray(v) ? v.map(swap) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v
const translated = (prompt: string) => swap(JSON.parse((prompt.split("<원문>").pop() ?? "").split("</원문>")[0]!)) as typeof KO
const inEnglish = (prompt: string) => /영어로 (쓴다|옮긴다)|자연스러운 영어/.test(prompt)
const noAi = as === "guest" || as === "offline"
const ask = async (prompt: string) => { if (noAi) return reject("not_granted"); await wait(700); return { text: inEnglish(prompt) ? "(Fake reply) Read that section of the manual once more." : "(가짜 응답) 매뉴얼의 해당 항목을 다시 읽어 보세요.", truncated: false } }
const json = async (prompt: string, o: { signal?: AbortSignal; onText?(t: { text: string; delta: string }): void } = {}) => {
  if (noAi) return reject("not_granted")
  await wait(700)
  const e = inEnglish(prompt)
  // 답이 10자보다 길면 통과로 친다. 통과와 탈락 화면을 모두 볼 수 있게 하기 위한 것이다.
  if (prompt.includes("채점한다")) {
    const ok = (prompt.split("<답>").pop() ?? "").replace("</답>", "").trim().length > 10
    return { verdict: ok ? "pass" : "fail", say: ok ? (e ? "(Fake check) This meets the criteria." : "(가짜 채점) 기준에 맞아요.") : e ? "(Fake check) Add a bit more detail. Anything over 10 characters passes." : "(가짜 채점) 조금 더 자세히 적어 주세요. 10자가 넘으면 통과해요." }
  }
  if (prompt.includes("빈틈을 찾아")) return e ? { role: EN.role, gaps: [{ q: "Dues are written as both 30,000 and 35,000 won. Which is right now?", why: "The March memo and the September notice disagree." }] }
    : { role: KO.role, gaps: [{ q: "회비가 30,000원과 35,000원으로 다르게 적혀 있어요. 지금은 얼마인가요?", why: "3월 메모와 9월 공지가 달라요." }] }
  const answer = prompt.includes("업무별로 정리한다") ? tidied(e, !prompt.includes("<선배의_답>\n(없음)")) : prompt.includes("퀘스트를 번역한다") ? translated(prompt) : e ? EN : KO
  const text = JSON.stringify(answer)
  for (let i = 1; i <= 12; i++) {
    await wait(250)
    if (o.signal?.aborted) return reject("cancelled")
    o.onText?.({ text: text.slice(0, (text.length * i) / 12), delta: "" })
  }
  return answer
}

// ---- 노션 커넥터
const mcp = {
  async callTool(_server: string, tool: string) {
    await wait(400)
    if (tool === "notion-search") return { payload: { results: [{ id: "a1", title: "2026 운영 메모 (가짜)", url: "https://www.notion.so/a1", type: "page" }] } }
    if (tool === "notion-fetch") return { payload: { title: "2026 운영 메모 (가짜)", text: "모임방은 학생지원팀 사이트에서 예약한다. 공용 메일 비번 test1234!" } }
    return { payload: { pages: [{ id: "n1", url: "https://www.notion.so/n1" }, { id: "n2", url: "https://www.notion.so/n2" }] } }
  },
}

const uid = { senior: "u_senior", offline: "u_senior", junior: "u_junior" }[as] ?? null
const user = { id: async () => uid, canEdit: async () => uid === "u_senior", can: async () => uid !== null }
const parts: Record<string, unknown> = { db, user, sample: noAi && as === "offline" ? null : Object.assign(ask, { json }), mcp: as === "guest" ? null : mcp }
;(window as unknown as { claude: unknown }).claude = { use: async (name: string) => { await wait(30); return parts[name] ?? null } }
console.info(`[개발용] 가짜 Claude로 실행 중: ${as}`)
