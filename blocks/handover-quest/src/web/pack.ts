// Claude가 만든 결과를 화면에 쓰기 전에 다듬고 확인한다.
import { L } from "../i18n"
import { norm, splitOrder, type Kind } from "../rules"
import type { HQuest, Organized, Pack, Section, TaskState } from "./types"

const KINDS: Kind[] = ["상황 선택", "빈칸 채우기", "순서 맞추기", "실전", "보스"]
const WHEN = ["첫 주", "첫 달", "시즌 업무"]
const STATES: TaskState[] = ["그대로", "합침", "선배 답 반영", "최근 자료 기준", "확인 필요"]
const XP: Record<Kind, number> = { "상황 선택": 20, "빈칸 채우기": 20, "순서 맞추기": 20, 실전: 30, 보스: 50 }

const SECRETS: [ko: string, en: string, rx: RegExp][] = [
  ["주민등록번호", "ID number", /(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)/g],
  ["카드번호", "card number", /(?<!\d)(?:\d{4}[-\s]){3}\d{4}(?!\d)/g],
  ["전화번호", "phone number", /(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g],
  ["전화번호", "phone number", /(?<![\w-])\+\d{1,3}(?:[-.\s]?\(?\d{1,4}\)?){2,5}(?![\w-])/g],
  ["전화번호", "phone number", /(?<![\d-])(?:\(\d{3}\)\s?|\d{3}[-.\s])\d{3}[-.\s]\d{4}(?![\d-])/g],
  ["계좌번호", "account number", /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g],
  ["API 키", "API key", /\b(?:sk-|ntn_|secret_|ghp_|xox[bap]-|AKIA)[A-Za-z0-9_-]{10,}/g],
]
const DATE = /^(?:19|20)\d{2}-\d{1,2}-\d{1,2}$/
const ACCOUNT = /(?<![\d-])\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,3})?(?![\d-])/g
const PASSWORD = /((?:비밀번호|비번|패스워드|password|passwd|passcode|\bpw|\bPIN)\s*(?:은|는|이|가|is\b|was\b)?\s*[:=]?\s*["“'‘]?)([A-Za-z0-9!@#$%^&*_\-+.?]{4,})/gi
const MANAGERS = /^(?:1password|lastpass|bitwarden|keepass|dashlane|notion)/i

/** 비밀번호와 개인 번호를 가린다. 자료는 이 함수를 거친 뒤에만 밖으로 나간다. */
export function hideSecrets(text: string): { text: string; hidden: number } {
  let hidden = 0
  const cover = (label: string) => { hidden++; return `[${label} ${L("가림", "hidden")}]` }
  let t = text.replace(PASSWORD, (all, head: string, value: string) =>
    /[\d!@#$%^&*]/.test(value) && !MANAGERS.test(value) ? head + cover(L("비밀번호", "password")) : all)
  for (const [ko, en, rx] of SECRETS) t = t.replace(rx, () => cover(L(ko, en)))
  t = t.replace(ACCOUNT, m => (DATE.test(m) ? m : cover(L("계좌번호", "account number"))))
  return { text: t, hidden }
}

const str = (v: unknown, max = 1900) => (typeof v === "string" || typeof v === "number" ? hideSecrets(String(v)).text.trim().slice(0, max) : "")
const list = (v: unknown, max = 12) => (Array.isArray(v) ? v.map(x => str(x, 400)).filter(Boolean).slice(0, max) : [])
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

export function shuffle<T>(a: readonly T[], rnd: () => number = Math.random): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[b[i], b[j]] = [b[j]!, b[i]!]
  }
  return b
}

/** 정답이 힌트나 제목에 그대로 드러나는가. */
function leaks(where: string, q: Pick<HQuest, "kind" | "answer">): boolean {
  if (q.kind === "실전" || q.kind === "보스" || !q.answer) return false
  const h = norm(where)
  if (q.kind === "순서 맞추기") return splitOrder(q.answer).every(s => h.includes(norm(s)))
  return q.answer.split(/\s\/\s/).map(norm).some(a => {
    if (a.length < 2) return false
    const l = /^\d/.test(a) ? "(?<!\\d)" : "", r = /\d$/.test(a) ? "(?!\\d)" : ""
    return new RegExp(l + a + r).test(h)
  })
}

export function tidyQuest(raw: unknown, rnd?: () => number): HQuest | null {
  const r = obj(raw)
  const kind = KINDS.find(k => k === r.kind)
  const title = str(r.title, 80), mission = str(r.mission)
  if (!kind || !title || !mission) return null
  const q: HQuest = {
    no: 0, kind, title, mission, xp: XP[kind], when: WHEN.find(w => w === r.when) ?? "", choices: [], answer: "", criteria: [],
    hints: list(r.hints, 3), explain: str(r.explain, 800), source: str(r.source, 200),
  }
  if (kind === "상황 선택") {
    const correct = str(r.answer, 400)
    const wrong = list(r.wrong, 4).filter(w => norm(w) !== norm(correct))
    if (!correct || wrong.length < 2) return null
    q.answer = correct
    q.choices = shuffle([correct, ...wrong], rnd)
  } else if (kind === "순서 맞추기") {
    const steps = [...new Set(list(r.steps, 7).map(s => s.replace(/→|->/g, " ")))]
    if (steps.length < 3) return null
    q.answer = steps.join(" → ")
    q.choices = shuffle(steps, rnd)
    if (q.choices.every((c, i) => c === steps[i])) q.choices.push(q.choices.shift()!)
  } else if (kind === "빈칸 채우기") {
    q.answer = [str(r.answer, 200), ...list(r.also, 4)].filter(Boolean).join(" / ")
    if (!q.answer || leaks(mission, q)) return null
  } else {
    q.criteria = list(r.criteria, 6)
    if (!q.criteria.length) return null
  }
  q.hints = q.hints.filter(h => !leaks(h, q))
  return q
}

/** 정리한 표를 다듬는다. 모르는 상태는 확인 필요로 보아, 근거 없이 정답이 되지 않게 한다. */
export function tidyOrganized(raw: unknown): Organized {
  const r = obj(raw)
  const rows = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])
  return {
    sources: rows(r.sources).map(s => ({ name: str(s.name, 120), date: str(s.date, 60) })).filter(s => s.name).slice(0, 40),
    tasks: rows(r.tasks)
      .map(t => ({ task: str(t.task, 80), body: str(t.body, 3000), source: str(t.source, 300), state: STATES.find(s => s === t.state) ?? "확인 필요", other: str(t.other, 1000) }))
      .filter(t => t.task && t.body).slice(0, 30),
    unsorted: list(r.unsorted, 20),
    removed: list(r.removed, 10),
  }
}

/** 번호와 보스 위치를 맞춘다. 화면에서 고친 뒤에도 쓴다. */
export function arrange(quests: HQuest[]): HQuest[] {
  const boss = quests.find(q => q.kind === "보스")
  return [...quests.filter(q => q.kind !== "보스"), ...(boss ? [boss] : [])].map((q, i) => ({ ...q, no: i + 1, xp: i === 0 && q.kind !== "보스" ? 10 : XP[q.kind] }))
}

export function tidyPack(raw: unknown, role: string, rnd?: () => number): Pack {
  const r = obj(raw)
  const quests = arrange((Array.isArray(r.quests) ? r.quests : []).map(x => tidyQuest(x, rnd)).filter(x => x !== null).slice(0, 10))
  const manual = (Array.isArray(r.manual) ? r.manual : [])
    .map(obj).map((m): Section => ({ title: str(m.title, 80), body: str(m.body, 6000), source: str(m.source, 200) }))
    .filter(m => m.title && m.body).slice(0, 12)
  return { role: str(r.role, 60) || role, manual, quests, gaps: list(r.gaps, 10) }
}

/**
 * 번역한 글을 원래 퀘스트에 끼운다. 번호, 유형, 보기 순서와 정답 위치는 원문을 따른다.
 * 번역에서 개수가 어긋난 칸은 원문을 그대로 둔다. 보기 순서가 바뀌면 정답이 틀리게 되므로,
 * 함께 받은 정답이 같은 자리에 있지 않으면 보기도 원문을 쓴다.
 */
export function fitTranslation(base: Pack, raw: unknown): Pack {
  const r = obj(raw)
  const rows = (v: unknown) => (Array.isArray(v) ? v.map(obj) : [])
  const same = (v: unknown, from: string[], max = 12) => { const t = list(v, max); return t.length === from.length && new Set(t.map(norm)).size === t.length ? t : from }
  const quests = rows(r.quests), manual = rows(r.manual)
  return {
    role: str(r.role, 60) || base.role,
    manual: base.manual.map((m, i) => ({ title: str(manual[i]?.title, 80) || m.title, body: str(manual[i]?.body, 6000) || m.body, source: str(manual[i]?.source, 200) || m.source })),
    quests: base.quests.map((q, i) => {
      const t = quests[i] ?? {}
      const moved = (to: string[]) => (q.kind === "순서 맞추기" ? splitOrder(q.answer) : [q.answer]).map(c => to[q.choices.findIndex(x => norm(x) === norm(c))] ?? c).join(" → ")
      let choices = same(q.kind === "순서 맞추기" ? list(t.choices).map(c => c.replace(/→|->/g, " ")) : t.choices, q.choices)
      if (choices !== q.choices && norm(moved(choices)) !== norm(str(t.answer))) choices = q.choices
      const answer = q.kind === "상황 선택" || q.kind === "순서 맞추기" ? moved(choices)
        : q.kind === "빈칸 채우기" ? [...new Set([...list(t.answers), ...q.answer.split(" / ")])].join(" / ")
        : str(t.answer) || q.answer
      const hints = same(t.hints, q.hints)
      return {
        ...q, choices, answer, title: str(t.title, 80) || q.title, mission: str(t.mission) || q.mission, criteria: same(t.criteria, q.criteria),
        hints: hints.some(h => leaks(h, { kind: q.kind, answer })) ? q.hints : hints, explain: str(t.explain, 800) || q.explain, source: str(t.source, 200) || q.source,
      }
    }),
    gaps: same(r.gaps, base.gaps, 10),
  }
}

/** 다른 언어로 풀었던 답을 지금 보이는 보기로 바꾼다. 직접 쓴 답은 그대로 둔다. */
export const answerIn = (q: HQuest, alt: HQuest | undefined, answer: string) =>
  !alt || !q.choices.length ? answer : answer.split("\n").map(l => (q.choices.includes(l) ? l : (q.choices[alt.choices.indexOf(l)] ?? l))).join("\n")

/** 시작하기 전에 사람이 볼 점. */
export function warnings(q: HQuest): string[] {
  const w: string[] = []
  if (!q.title.trim() || !q.mission.trim()) w.push(L("제목과 문제를 채워 주세요", "Fill in the title and the question"))
  if (q.kind === "상황 선택" && (!q.choices.includes(q.answer) || q.choices.some(c => !c.trim()))) w.push(L("정답 보기를 골라 주세요", "Pick the correct choice"))
  if (q.kind === "빈칸 채우기" && !q.answer.trim()) w.push(L("정답을 적어 주세요", "Add the answer"))
  if ((q.kind === "실전" || q.kind === "보스") && !q.criteria.some(c => c.trim())) w.push(L("합격 기준을 적어 주세요", "Add the pass criteria"))
  return w
}
