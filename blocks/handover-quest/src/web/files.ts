// 파일에서 글자만 꺼낸다. 파일은 이 브라우저 밖으로 나가지 않는다.
import { strFromU8, unzipSync } from "fflate"
import { L } from "../i18n"

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml")
/** 문단 태그마다 줄을 나누고 글자 태그의 내용만 모은다. */
const paras = (xml: string, para: string, run: string) =>
  [...parse(xml).getElementsByTagName(para)].map(p => [...p.getElementsByTagName(run)].map(t => t.textContent ?? "").join("")).filter(s => s.trim()).join("\n")

export const ACCEPT = ".txt,.md,.csv,.log,.json,.docx,.pptx,.hwpx"

export async function readFile(f: File): Promise<string> {
  const ext = f.name.toLowerCase().split(".").pop() ?? ""
  if (f.size > 15 * 1024 * 1024) throw new Error(`${f.name}: ${L("15MB보다 큰 파일은 읽을 수 없어요.", "Files over 15 MB can’t be read.")}`)
  if (["pdf", "hwp", "doc", "ppt", "xlsx", "xls", "png", "jpg", "jpeg"].includes(ext)) throw new Error(`${f.name}: ${L("이 형식은 아직 읽지 못해요. 글을 복사해서 붙여 넣어 주세요.", "This file type can’t be read yet. Copy the text and paste it in instead.")}`)
  const bytes = new Uint8Array(await f.arrayBuffer())
  let text: string
  if (["docx", "pptx", "hwpx"].includes(ext)) {
    let zip: Record<string, Uint8Array>
    try { zip = unzipSync(bytes, { filter: e => /document\.xml$|slides\/slide\d+\.xml$|section\d+\.xml$/.test(e.name) }) }
    catch { throw new Error(`${f.name}: ${L("파일을 열 수 없어요. 암호가 걸려 있는지 확인해 주세요.", "Couldn’t open this file. Check whether it’s password-protected.")}`) }
    const names = Object.keys(zip).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    const xml = (n: string) => strFromU8(zip[n]!)
    text = names.map(n => ext === "docx" ? paras(xml(n), "w:p", "w:t") : ext === "pptx" ? paras(xml(n), "a:p", "a:t") : paras(xml(n), "hp:p", "hp:t")).join("\n\n")
  } else {
    // 카톡이나 엑셀에서 내보낸 옛 한글 파일은 UTF-8이 아닐 때가 있다.
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes) } catch { text = new TextDecoder("euc-kr").decode(bytes) }
  }
  if (!text.trim()) throw new Error(`${f.name}: ${L("글자를 찾지 못했어요. 그림으로만 된 파일일 수 있어요.", "No text found. The file may only contain images.")}`)
  return text.trim()
}
