import { describe, expect, it } from "vitest"
import { readPasted } from "./paste"

const quest = (title: string) => ({ kind: "실전", when: "첫 주", title, mission: `${title} {해 보기}`, criteria: ["날짜가 있다"], hints: [] })
const PACK = { role: "총무", manual: [{ title: "보기", body: "본문" }], quests: ["가", "나", "다"].map(quest), gaps: [] }
const good = JSON.stringify(PACK, null, 2)
const titles = (s: string) => { const r = readPasted(s, ""); return "pack" in r ? r.pack.quests.map(q => q.title) : r.error }

describe("AI의 답 붙여 넣기", () => {
  it("답만 있어도, 코드 표시와 인사말이 붙어도 읽는다", () => {
    expect(titles(good)).toEqual(["가", "나", "다"])
    expect(titles("네! {역할}에 맞춰 만들었어요.\n```json\n" + good + "\n```\n더 필요하면 말씀하세요 :}")).toEqual(["가", "나", "다"])
  })
  it("마지막 쉼표, 글 속 줄바꿈, 굽은 따옴표를 고쳐 읽는다", () => {
    expect(titles(good.replace(/\]\s*\}\s*$/, "],\n}"))).toEqual(["가", "나", "다"])
    expect(titles(good.replace("본문", "첫 줄\n둘째 줄, }"))).toEqual(["가", "나", "다"])
    expect(titles(good.replace(/"/g, (_, i: number) => (i % 2 ? "“" : "”")))).toEqual(["가", "나", "다"])
  })
  it("왜 못 읽었는지 구분한다", () => {
    expect(titles("죄송하지만 도와드릴 수 없어요")).toBe("not_found")
    expect(titles(good.slice(0, -40))).toBe("cut")
    expect(titles(JSON.stringify({ ...PACK, quests: PACK.quests.slice(0, 2) }))).toBe("too_few")
  })
  it("쓸 수 없는 퀘스트는 빼고 몇 개인지 알려 준다", () => {
    const r = readPasted(JSON.stringify({ ...PACK, quests: [...PACK.quests, { kind: "퀴즈", title: "x", mission: "y" }] }), "")
    expect("pack" in r && r.dropped).toBe(1)
  })
})
