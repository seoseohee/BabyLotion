// 보는 사람의 노션 커넥터로 페이지를 찾고, 읽고, 새 페이지를 만든다. 있던 페이지는 고치지 않는다.
import { kindName, L, whenName } from "../i18n"
import type { Handover } from "./types"

type Result = { payload?: unknown; content?: { type: string; text?: string }[] }
export interface Mcp { callTool(server: string, tool: string, input?: unknown, o?: object): Promise<Result> }
const N = "Notion"
const COPY = (): Record<string, string> => ({
  server_not_connected: L("노션이 아직 연결되지 않았어요. Claude 설정의 커넥터에서 Notion을 연결한 뒤 다시 눌러 주세요.", "Notion isn’t connected yet. Connect Notion under Connectors in your Claude settings, then try again."),
  needs_reauth: L("노션 연결이 풀렸어요. Claude 설정의 커넥터에서 Notion을 다시 연결해 주세요.", "Your Notion connection has expired. Reconnect it under Connectors in your Claude settings."),
  selection_required: L("노션 연결이 여러 개예요. Claude 설정의 커넥터에서 하나만 남겨 주세요.", "You have more than one Notion connection. Keep just one under Connectors in your Claude settings."),
  approval_required: L("노션 사용을 허용해야 계속할 수 있어요. 다시 누르고 허용해 주세요.", "You need to allow Notion access to continue. Try again and choose Allow."),
  not_in_manifest: L("이 페이지에서 노션 사용이 꺼져 있어요. 새로 고친 뒤 허용해 주세요.", "Notion access is off for this page. Reload it and choose Allow."),
  blocked_by_policy: L("이 계정에서는 노션 기능을 쓸 수 없어요.", "Notion features aren’t available on this account."),
  rate_limited: L("노션에 너무 자주 요청했어요. 잠시 뒤 다시 눌러 주세요.", "Too many requests to Notion. Try again in a moment."),
  response_too_large: L("페이지가 너무 커요. 필요한 부분만 복사해서 붙여 넣어 주세요.", "This page is too big. Copy just the part you need and paste it in."),
})
export const notionError = (e: unknown): string => {
  const x = e as { code?: string; message?: string }
  const known = x?.code && COPY()[x.code]
  if (known) return known
  if (x?.code === "tool_error") return `${L("노션이 요청을 처리하지 못했어요.", "Notion couldn’t handle the request.")} (${String(x.message ?? "").slice(0, 160)})`
  return L("노션과 연결이 잠시 끊겼어요. 다시 눌러 주세요.", "Lost the connection to Notion for a moment. Try again.")
}

const parseMaybe = (v: unknown): unknown => { if (typeof v !== "string") return v; try { return JSON.parse(v) } catch { return v } }
const body = (r: Result): unknown => parseMaybe(r.payload ?? r.content?.find(c => c.type === "text")?.text)
/** 결과의 모양이 조금 달라져도 목록을 찾아낸다. */
function findRows(v: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 3 || !v || typeof v !== "object") return []
  if (Array.isArray(v)) return v.filter(x => x && typeof x === "object" && ("title" in x) && ("url" in x || "id" in x))
  for (const x of Object.values(v)) { const r = findRows(x, depth + 1); if (r.length) return r }
  return []
}

/** 노션이 준 글에서 본문만 꺼낸다. 앞뒤의 주소, 속성, 아이콘 정보와 하위 페이지 표시는 자료가 아니므로 뺀다. */
export function pageText(raw: string): string {
  const from = raw.indexOf("<content>"), to = raw.lastIndexOf("</content>")
  return (from >= 0 && to > from ? raw.slice(from + 9, to) : raw)
    .replace(/<(page|database)\b[^>]*>[\s\S]*?<\/\1>/g, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n/g, "\n\n").trim()
}

export async function searchNotion(mcp: Mcp, query: string): Promise<{ id: string; title: string }[]> {
  const r = await mcp.callTool(N, "notion-search", { query })
  // DB를 읽으면 내용이 아니라 칸 정의가 오므로 페이지만 보여준다.
  return findRows(body(r)).filter(x => x.type !== "database").map(x => ({ id: String(x.url ?? x.id), title: String(x.title || L("제목 없는 페이지", "Untitled page")) })).slice(0, 12)
}
export async function readNotion(mcp: Mcp, id: string): Promise<{ title: string; text: string }> {
  const v = body(await mcp.callTool(N, "notion-fetch", { id }))
  const o = (v && typeof v === "object" ? v : {}) as { title?: unknown; text?: unknown }
  const raw = typeof v === "string" ? v : typeof o.text === "string" ? o.text : ""
  const text = pageText(raw)
  if (!text) throw { code: "tool_error", message: L("읽을 글이 없는 페이지예요", "This page has no text to read") }
  return { title: typeof o.title === "string" && o.title ? o.title : L("노션 페이지", "Notion page"), text }
}

export function toMarkdown(h: Handover): { guide: string; keys: string } {
  const src = L("출처", "Source")
  const guide = [
    `${L("선배", "Mentor")}: ${h.senior.name || L("미정", "not set")}`, `## ${L("업무 매뉴얼", "Manual")}`, ...h.manual.flatMap(m => [`### ${m.title}`, m.body, m.source && `${src}: ${m.source}`]),
    `## ${L("퀘스트", "Quests")}`, ...h.quests.flatMap(q => [
      `### ${q.no}. ${q.title}`, `${kindName(q.kind)}${q.when ? ` · ${whenName(q.when)}` : ""} · ${q.xp} XP`, q.mission, q.choices.map((c, i) => `${i + 1}. ${c}`).join("\n"),
      q.criteria.length ? `${L("합격 기준", "Pass criteria")}\n${q.criteria.map(c => `- [ ] ${c}`).join("\n")}` : "",
    ]),
    h.gaps.length ? `## ${L("아직 답을 못 받은 것", "Still unanswered")}\n${h.gaps.map(g => `- [ ] ${g}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n")
  const keys = h.quests.map(q => [`### ${q.no}. ${q.title}`, q.answer && `${L("정답", "Answer")}: ${q.answer}`, q.hints.map((x, i) => `${i + 1}. ${x}`).join("\n"), q.explain && `${L("해설", "Why")}: ${q.explain}`, q.source && `${src}: ${q.source}`].filter(Boolean).join("\n\n")).join("\n\n")
  return { guide, keys }
}
/** 새 페이지 두 개를 만든다: 후임자용 안내, 선배용 정답. */
export async function saveToNotion(mcp: Mcp, h: Handover): Promise<string | null> {
  const m = toMarkdown(h)
  const v = body(await mcp.callTool(N, "notion-create-pages", {
    pages: [
      { properties: { title: L(`${h.role} 인수인계`, `${h.role} handover`) }, content: m.guide },
      { properties: { title: L(`${h.role} 인수인계 정답 (선배용)`, `${h.role} handover: answers (mentor only)`) }, content: m.keys },
    ],
  }))
  const pages = (v as { pages?: { url?: unknown }[] } | null)?.pages
  const url = Array.isArray(pages) ? pages[0]?.url : null
  return typeof url === "string" && url.startsWith("https://") ? url : null
}
