import type { Lang } from "../i18n"
import type { Kind, Status } from "../rules"

export interface HQuest {
  no: number
  kind: Kind
  when: string
  xp: number
  title: string
  mission: string
  choices: string[]
  answer: string
  criteria: string[]
  hints: string[]
  explain: string
  source: string
}
export interface Section { title: string; body: string; source: string }
export interface Pack { role: string; manual: Section[]; quests: HQuest[]; gaps: string[] }
export interface Handover extends Pack {
  id: string
  senior: { id: string; name: string }
  /** 자동: 선배가 확인하지 않고 끝까지 진행 */
  approval: "선배" | "자동"
  createdOn: string
  sample?: boolean
  /** 원문의 언어. 없으면 한국어 */
  lang?: Lang
  /** 내용을 고칠 때마다 1씩 늘어난다. 번역이 옛 내용인지 알아보는 데 쓴다. */
  rev?: number
  /** 다른 언어로 된 같은 퀘스트. 화면에서만 쓰고 저장하지 않는다. */
  alt?: HQuest[]
}
/** 번역본. translations/{인수인계 id}~{언어}에 따로 저장한다. */
export interface TrDoc { id: string; hid: string; lang: Lang; rev: number; pack: Pack }
export interface PlayState { status: Status; answer: string; tries: number; earned: number; note: string; passedOn?: string }
export interface PlayDoc { hid: string; pid: string; name: string; states: Record<string, PlayState>; startedOn: string }
export interface LogDoc { id: string; hid: string; line: string; who: string; date: string }
export interface Source { id: string; name: string; text: string; hidden: number }
export interface Gap { q: string; why: string }
/** 정리한 업무 한 줄이 어떻게 나왔는지. 저장되는 값이라 한국어로 둔다. */
export type TaskState = "그대로" | "합침" | "선배 답 반영" | "최근 자료 기준" | "확인 필요"
export interface Task {
  task: string
  body: string
  source: string
  state: TaskState
  /** 고르지 않은 내용. 최근 자료를 따랐거나 어느 쪽인지 모를 때 함께 보여준다. */
  other: string
}
/** 흩어진 자료를 업무별로 정리한 것. 선배가 확인한 뒤에 퀘스트를 쓴다. */
export interface Organized { sources: { name: string; date: string }[]; tasks: Task[]; unsorted: string[]; removed: string[] }
