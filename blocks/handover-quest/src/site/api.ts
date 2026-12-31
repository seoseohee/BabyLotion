// 서버와 주고받는 것. 실패하면 화면에 그대로 보일 문장을 던진다.
import { L } from "../i18n"
import { localToday, type Key, type Kind, type Quest, type Verdict } from "../rules"
import type { LogDoc, Pack, Section } from "../web/types"

export interface Card { id: string; role: string; mentor: string; lang: "ko" | "en"; createdOn: string }
export interface Me { connected: boolean; name?: string; workspace?: string; handovers: Card[] }
export interface Room extends Card {
  manual: Section[]
  logs: Omit<LogDoc, "hid">[]
  outline: { no: number; title: string; kind: Kind; when: string; xp: number }[]
  me: { name: string; quests: Quest[]; keys: Key[] } | null
  senior: { hubUrl: string; /** 마지막 노션 알림을 보내지 못했다 */ muted: boolean; quests: Quest[]; keys: Key[] } | null
}

export const why = (code: string): string => (({
  notion_disconnected: L("노션 연결이 풀렸어요. 선배가 ‘노션으로 연결’을 다시 눌러야 해요.", "The Notion connection has expired. The mentor needs to connect Notion again."),
  notion_busy: L("노션이 지금 바빠요. 잠시 뒤 다시 해 주세요.", "Notion is busy right now. Try again in a moment."),
  notion_gone: L("노션에서 이 인수인계를 찾을 수 없어요. 선배가 노션의 허브 페이지를 지웠거나 연결을 끊었는지 확인해 주세요.", "Couldn’t find this handover in Notion. Check whether the mentor deleted the hub page or removed the connection."),
  notion_full: L("노션 무료 공간이 가득 차서 새로 만들 수 없어요.", "The free Notion workspace is full, so nothing new can be created."),
  notion_failed: L("노션에 저장하지 못했어요. 노션에서 칸 이름을 바꿨다면 원래대로 돌려 주세요.", "Couldn’t save to Notion. If a column was renamed there, change it back."),
  notion_denied: L("노션 연결을 취소했어요. 연결해야 퀘스트를 저장할 수 있어요.", "You cancelled the Notion connection. Quests can’t be saved without it."),
  notion_bad_key: L("이 사이트에 넣은 노션 키가 맞지 않아요. 운영자는 .env의 NOTION_CLIENT_ID와 NOTION_CLIENT_SECRET을 다시 확인해 주세요.", "This site’s Notion key is wrong. If you run it, check NOTION_CLIENT_ID and NOTION_CLIENT_SECRET in .env."),
  notion_denied_code: L("노션 연결을 마치지 못했어요. ‘노션으로 연결’을 다시 눌러 주세요.", "Couldn’t finish connecting to Notion. Press Connect Notion again."),
  notion_not_set: L("이 사이트에 노션 설정이 아직 없어요. 사이트 운영자에게 알려 주세요.", "This site isn’t set up for Notion yet. Please tell whoever runs it."),
  sign_in: L("로그인이 풀렸어요. 노션으로 다시 연결해 주세요.", "You’ve been signed out. Connect Notion again."),
  no_handover: L("이 인수인계를 찾을 수 없어요. 링크가 맞는지, 선배가 닫지 않았는지 확인해 주세요.", "Couldn’t find this handover. Check the link, or ask your mentor whether they closed it."),
  no_player: L("이 브라우저에서 시작한 기록이 없어요. 이름을 적고 시작해 주세요.", "There’s no progress in this browser. Enter your name to start."),
  name_taken: L("이미 쓰고 있는 이름이에요. 본인이라면 처음 시작한 기기에서 ‘다른 기기에서 이어 풀기’ 링크를 복사해 주세요.", "That name is taken. If it’s you, copy the “Continue on another device” link from the device you started on."),
  room_full: L("더 참가할 수 없어요. 선배에게 알려 주세요.", "This handover is full. Let your mentor know."),
  no_quests: L("노션의 ‘채점 기준’에 퀘스트가 없어요. 선배에게 알려 주세요.", "There are no quests in Notion. Let your mentor know."),
  not_open: L("이미 낸 답이거나 아직 잠긴 퀘스트예요.", "This quest is locked or already answered."),
  already_done: L("이미 처리한 답이에요.", "This one has already been reviewed."),
  no_quest: L("이 퀘스트를 찾을 수 없어요. 노션에서 지웠는지 확인해 주세요.", "Couldn’t find this quest. It may have been deleted in Notion."),
  bad_input: L("빠진 내용이 있어요. 다시 확인해 주세요.", "Something is missing. Please check and try again."),
  slow_down: L("너무 빨리 눌렀어요. 1분 뒤 다시 해 주세요.", "Too many requests. Try again in a minute."),
  offline: L("인터넷 연결을 확인하고 다시 해 주세요.", "Check your internet connection and try again."),
}) as Record<string, string>)[code] ?? L("문제가 생겼어요. 잠시 뒤 다시 해 주세요.", "Something went wrong. Try again in a moment.")

export class Fail extends Error { constructor(readonly code: string) { super(why(code)) } }

const KEY = "bl-play-"
export const ticket = (id: string): string | null => { try { return localStorage.getItem(KEY + id) } catch { return null } }
export const keepTicket = (id: string, token: string) => { try { localStorage.setItem(KEY + id, token) } catch { /* 이번 화면에서만 이어진다 */ } }

async function call<T>(method: string, path: string, body?: object, room?: string): Promise<T> {
  const t = room ? ticket(room) : null
  const r = await fetch(path, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) }, ...(body ? { body: JSON.stringify({ ...body, today: localToday() }) } : {}) }).catch(() => { throw new Fail("offline") })
  const v = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new Fail(v.error ?? "server")
  return v
}
export const api = {
  me: () => call<Me>("GET", "/api/me"),
  logout: () => call("POST", "/api/logout"),
  disconnect: () => call("DELETE", "/api/me"),
  make: (p: Pack, role: string, senior: string, lang: string) => call<Card>("POST", "/api/handovers", { ...p, role, senior, lang }),
  room: (id: string) => call<Room>("GET", `/api/h/${id}`, undefined, id),
  close: (id: string) => call("DELETE", `/api/h/${id}`),
  start: (id: string, name: string) => call<{ token: string }>("POST", `/api/h/${id}/start`, { name }),
  answer: (id: string, quest: string, input: string) => call<{ verdict: Verdict }>("POST", `/api/h/${id}/answer`, { quest, input }, id),
  review: (id: string, quest: string, action: "pass" | "retry", note?: string) => call("POST", `/api/h/${id}/review`, { quest, action, note }),
  log: (id: string, line: string) => call("POST", `/api/h/${id}/log`, { line }, id),
}
/** 저장 함수들은 성공하면 null, 실패하면 이유를 돌려준다. */
export const tell = (job: Promise<unknown>): Promise<string | null> => job.then(() => null, e => (e as Error).message)
