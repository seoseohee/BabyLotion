// AI가 돌려준 글에서 퀘스트를 꺼낸다. 앞뒤에 인사말이나 코드 표시가 붙어도 읽는다.
import { tidyPack } from "../web/pack"
import type { Pack } from "../web/types"

/** 글 안에서 가장 바깥 { }를 찾는다. 따옴표 안의 괄호는 세지 않는다. */
function objects(s: string): string[] {
  const out: string[] = []
  let depth = 0, from = 0, quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue }
    if (c === '"' && depth) quoted = true
    else if (c === "{") { if (!depth++) from = i }
    else if (c === "}" && depth && !--depth) out.push(s.slice(from, i + 1))
  }
  return out
}
/** 따옴표 안에 그대로 들어간 줄바꿈과, 마지막 쉼표를 고친다. */
const mend = (s: string) =>
  s.replace(/"(?:[^"\\]|\\[\s\S])*"/g, q => q.replace(/\r?\n/g, "\\n").replace(/\t/g, "\\t")).replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, m => (m === "," ? "" : m))
const parse = (s: string): unknown => { for (const t of [s, mend(s)]) try { return JSON.parse(t) } catch { /* 다음 방법으로 */ } return null }

export type Pasted = { pack: Pack; dropped: number } | { error: "not_found" | "cut" | "too_few" }

export function readPasted(text: string, role: string): Pasted {
  // 화면에서 복사하면 곧은 따옴표가 굽은 따옴표로 바뀌는 앱이 있다. 그대로 읽어 보고 안 되면 바꿔서 읽는다.
  for (const t of [text, text.replace(/[“”]/g, '"')])
    for (const o of objects(t)) {
      const raw = parse(o) as { quests?: unknown } | null
      if (!raw || !Array.isArray(raw.quests)) continue
      const pack = tidyPack(raw, role)
      return pack.quests.length < 3 ? { error: "too_few" } : { pack, dropped: raw.quests.length - pack.quests.length }
    }
  return { error: /"quests"\s*:/.test(text) ? "cut" : "not_found" }
}
