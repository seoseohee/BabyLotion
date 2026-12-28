// 게임 규칙. 화면과 저장 방식에서 떼어 두어 따로 시험할 수 있다.

export type Status = "잠김" | "도전 가능" | "제출함" | "다시 도전" | "선배 도움" | "승인 대기" | "통과"
export type Kind = "상황 선택" | "빈칸 채우기" | "순서 맞추기" | "실전" | "보스"

export interface Quest {
  id: string
  no: number
  title: string
  player: string
  status: Status
  kind: Kind
  when: string
  mission: string
  choices: string[]
  myAnswer: string
  tries: number
  xp: number
  earned: number
  seniors: string[]
  note: string
}

export interface Key {
  no: number
  answer: string
  criteria: string[]
  hints: string[]
  explain: string
  source: string
}

export type Patch = Partial<Pick<Quest, "status" | "myAnswer" | "tries" | "earned" | "note">> & { passedOn?: string }

export const MAX_TRIES = 3
export const isOpen = (s: Status) => s === "도전 가능" || s === "다시 도전"
export const needsSenior = (s: Status) => s === "제출함" || s === "승인 대기" || s === "선배 도움"

export const lines = (s: string) => s.split("\n").map(x => x.trim()).filter(Boolean)
export const stripNumber = (s: string) => s.replace(/^\s*(?:\d+[.)]|[-•])\s*/, "").trim()
/** 띄어쓰기와 문장 부호, 대소문자를 빼고 비교한다. 어느 언어든 글자와 숫자는 남는다. */
export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")

/** 번호순으로 정렬한 한 사람의 퀘스트. */
export const forPlayer = (all: Quest[], player: string) =>
  all.filter(q => q.player === player).sort((a, b) => a.no - b.no)

/**
 * 저장된 상태에서 지금 열려 있어야 할 '잠김' 퀘스트를 찾는다.
 * 풀 수 있는 것이 하나도 없으면 번호가 가장 작은 잠긴 퀘스트를 연다.
 * 선배나 채점을 기다리는 동안에도 진도가 멈추지 않게 하기 위해서다.
 * 보스는 나머지를 모두 통과해야 열린다.
 */
export function toUnlock(mine: Quest[]): Quest | null {
  if (mine.some(q => isOpen(q.status))) return null
  const next = mine.find(q => q.status === "잠김" && q.kind !== "보스")
  if (next) return next
  const boss = mine.find(q => q.status === "잠김" && q.kind === "보스")
  return boss && mine.every(q => q === boss || q.status === "통과") ? boss : null
}

/** 화면에 보일 상태. 저장이 중간에 끊겨도 다음 퀘스트가 열려 보인다. */
export function withUnlocked(mine: Quest[]): Quest[] {
  const next = toUnlock(mine)
  return next ? mine.map(q => (q.id === next.id ? { ...q, status: "도전 가능" as const } : q)) : mine
}

export type Verdict = "pass" | "fail" | "ask"

/** 화면이 바로 채점할 수 있으면 pass/fail, 사람이나 Claude가 봐야 하면 ask. */
export function grade(q: Quest, key: Key | undefined, input: string): Verdict {
  if (!key || !key.answer.trim()) return "ask"
  if (q.kind === "상황 선택") return norm(stripNumber(input)) === norm(stripNumber(key.answer)) ? "pass" : "fail"
  if (q.kind === "순서 맞추기") {
    const want = splitOrder(key.answer)
    const got = splitOrder(input)
    return want.length === got.length && want.every((w, i) => norm(w) === norm(got[i] ?? "")) ? "pass" : "fail"
  }
  if (q.kind === "빈칸 채우기") {
    // 글자가 같으면 바로 통과. 다르게 썼을 뿐 맞는 답일 수 있으니 틀렸다고 하지 않는다.
    const mine = norm(input)
    return key.answer.split(/\s\/\s|\n/).some(a => norm(a) !== "" && norm(a) === mine) ? "pass" : "ask"
  }
  return "ask"
}

export function splitOrder(s: string): string[] {
  const parts = s.includes("\n") ? s.split("\n") : s.split(/\s*(?:→|->|＞)\s*/)
  return parts.map(stripNumber).filter(Boolean)
}

/** 답을 낸 뒤 이 퀘스트에 저장할 내용. */
export function afterSubmit(q: Quest, verdict: Verdict, input: string, today: string): Patch {
  if (verdict === "pass") {
    // 보스는 채점을 통과해도 마지막 확인은 선배가 한다.
    if (q.kind === "보스" && q.seniors.length > 0) return { status: "승인 대기", myAnswer: input }
    return { ...passPatch(q, today), myAnswer: input }
  }
  if (verdict === "ask") {
    return { status: q.kind === "보스" && q.seniors.length > 0 ? "승인 대기" : "제출함", myAnswer: input }
  }
  const tries = q.tries + 1
  const stuck = tries >= MAX_TRIES && q.seniors.length > 0
  return { status: stuck ? "선배 도움" : "다시 도전", tries, myAnswer: input }
}

export const passPatch = (q: Quest, today: string): Patch => ({
  status: "통과",
  earned: q.earned || q.xp,
  passedOn: today,
})

export const LEVEL_XP = 40
export function progress(mine: Quest[]) {
  const xp = mine.reduce((n, q) => n + (q.status === "통과" ? q.earned || q.xp : 0), 0)
  const total = mine.reduce((n, q) => n + q.xp, 0)
  const passed = mine.filter(q => q.status === "통과").length
  return { xp, total, passed, count: mine.length, level: 1 + Math.floor(xp / LEVEL_XP), done: mine.length > 0 && passed === mine.length }
}

/** 사용자가 있는 곳의 오늘 날짜(YYYY-MM-DD). */
export function localToday(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
