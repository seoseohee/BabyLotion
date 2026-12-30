import { expect, it } from "vitest"
import { organize, writePack, type Sample } from "./ai"
import type { Organized } from "./types"

/** 보낸 글을 적어 두고 정해 둔 답을 돌려주는 Claude */
const spy = (answer: unknown) => {
  const sent: string[] = []
  const ai = Object.assign(async () => ({ text: "", truncated: false }), {
    json: async (p: string, o?: { onText?(t: { text: string }): void }) => { sent.push(p); o?.onText?.({ text: JSON.stringify(answer) }); return answer },
  }) as Sample
  return { ai, sent }
}
const { signal } = new AbortController()
const task = { task: "회비", body: "25,000원", source: "9월 공지", state: "최근 자료 기준" as const, other: "20,000원 (3월 메모)" }
const organized: Organized = { sources: [], tasks: [task], unsorted: [], removed: [] }

it("답한 질문과 비운 질문을 나눠 보내고, 정리하는 업무 이름을 알려 준다", async () => {
  const { ai, sent } = spy({ tasks: [task] })
  const names: string[][] = []
  const r = await organize(ai, { material: "자료", answers: [{ q: "회비는?", a: " " }, { q: "장소는?", a: "302호" }], today: "2026-12-31" }, signal, t => names.push(t))
  expect(sent[0]).toContain("문: 장소는?\n답: 302호")
  expect(sent[0]!.split("<선배가_답하지_않은_질문>")[1]).toContain("- 회비는?")
  expect(names).toEqual([["회비"]])
  expect(r.tasks).toEqual([task])
})
it("업무를 하나도 못 찾으면 알려 준다", async () => {
  await expect(organize(spy({ tasks: [] }).ai, { material: "자료", answers: [], today: "2026-12-31" }, signal, () => {})).rejects.toThrow()
})
it("선배가 확인한 표를 퀘스트를 쓸 때 함께 보낸다", async () => {
  const { ai, sent } = spy({ quests: [] })
  await writePack(ai, { material: "자료", role: "총무", answers: [], organized, today: "2026-12-31" }, signal, () => {})
  expect(sent[0]).toContain(JSON.stringify([task]))
})
