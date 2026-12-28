// 화면 언어. 문구는 쓰는 자리에 L("한국어", "English")로 나란히 적는다.
// 상태와 유형("통과", "보스" 등)은 저장되는 값이므로 바꾸지 않고, 보여줄 때만 statusName, kindName, whenName을 거친다.
import { useSyncExternalStore } from "react"
import type { Kind, Status } from "./rules"

export type Lang = "ko" | "en"
const KEY = "bl-lang"
const first = (): Lang => {
  try { const v = localStorage.getItem(KEY); if (v === "ko" || v === "en") return v } catch { /* 저장소를 못 쓰면 브라우저 언어를 따른다 */ }
  return typeof navigator !== "undefined" && navigator.language && !navigator.language.toLowerCase().startsWith("ko") ? "en" : "ko"
}
let now = first()
const watchers = new Set<() => void>()

export const lang = () => now
export const L = <T,>(ko: T, en: T): T => (now === "ko" ? ko : en)
export function setLang(l: Lang) {
  now = l
  try { localStorage.setItem(KEY, l) } catch { /* 이번 화면에서만 바뀐다 */ }
  watchers.forEach(f => f())
}
/** 맨 위 컴포넌트에서 한 번 부르면 언어가 바뀔 때 화면 전체가 다시 그려진다. */
export const useLang = () => useSyncExternalStore(f => { watchers.add(f); return () => watchers.delete(f) }, lang, lang)

/** 영어의 단수와 복수. */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`

const STATUS: Record<Status, string> = {
  잠김: "Locked", "도전 가능": "Ready", 제출함: "Submitted", "다시 도전": "Try again", "선배 도움": "Needs mentor", "승인 대기": "Awaiting approval", 통과: "Passed",
}
const KIND: Record<Kind, string> = { "상황 선택": "Scenario", "빈칸 채우기": "Fill in", "순서 맞추기": "Put in order", 실전: "Hands-on", 보스: "Boss" }
const WHEN: Record<string, string> = { "첫 주": "First week", "첫 달": "First month", "시즌 업무": "Seasonal" }
export const statusName = (s: Status) => L(s, STATUS[s] ?? s)
export const kindName = (k: Kind) => L(k, KIND[k] ?? k)
export const whenName = (w: string) => L(w, WHEN[w] ?? w)
