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
