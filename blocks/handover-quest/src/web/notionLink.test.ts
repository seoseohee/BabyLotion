import { describe, expect, it } from "vitest"
import { pageText, readNotion, searchNotion } from "./notionLink"

// 2026년 12월에 노션 커넥터가 실제로 준 답의 모양. 내용은 지어낸 것이다.
const RAW = `Here is the result of "fetch" for the Page with URL https://app.notion.com/p/0123 as of 2026-12-28T15:57:48.366Z:
<page url="https://app.notion.com/p/0123" icon="📘">
<ancestor-path></ancestor-path>
<properties>
{"title":"운영 메모"}
</properties>
<iconMetadata>{"type":"emoji","emoji":"📘"}</iconMetadata>
<content>
## 모임방 예약

이용 3일 전에 <b>확정</b> 버튼을 누릅니다.<br />누르지 않으면 취소됩니다.

<page url="https://app.notion.com/p/4567">
지난 학기 메모
</page>

- [ ] 환불 규정 &lt;미정&gt;
</content>
</page>`
const WANT = "## 모임방 예약\n\n이용 3일 전에 확정 버튼을 누릅니다.\n누르지 않으면 취소됩니다.\n\n- [ ] 환불 규정 <미정>"
const mcp = (payload: unknown) => ({ callTool: async () => ({ payload }) })

describe("노션에서 가져오기", () => {
  it("본문만 남기고 주소와 속성은 뺀다", () => expect(pageText(RAW)).toBe(WANT))
  it("본문 표시가 없으면 받은 글을 그대로 쓴다", () => expect(pageText("회비는 35,000원")).toBe("회비는 35,000원"))
  it("제목과 본문을 돌려준다", async () => expect(await readNotion(mcp({ title: "운영 메모", text: RAW }), "x")).toEqual({ title: "운영 메모", text: WANT }))
  it("찾은 것 가운데 페이지만 보여준다", async () => expect(await searchNotion(mcp({ results: [{ id: "a", title: "운영 메모", url: "https://a", type: "page" }, { id: "b", title: "퀘스트 보드", url: "https://b", type: "database" }] }), "q")).toEqual([{ id: "https://a", title: "운영 메모" }]))
})
