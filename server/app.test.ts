import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { createApp } from "./app.ts"
import { fakeNotion } from "./fake-notion.ts"
import { openStore } from "./store.ts"

const URL_ = "http://localhost:8787"
let notion: Awaited<ReturnType<typeof fakeNotion>>, store: ReturnType<typeof openStore>, app: ReturnType<typeof createApp>
beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  notion = await fakeNotion()
  store = openStore(":memory:", "test-secret")
})
// 사용 횟수 제한이 다음 시험으로 넘어가지 않게 매번 새로 연다.
beforeEach(() => { app = createApp({ url: URL_, notion: { api: notion.url, clientId: "fake-id", clientSecret: "fake-secret" } }, store) })
afterAll(async () => { store.close(); await notion.close() })

type Who = { cookie?: string; token?: string; origin?: string }
async function call(method: string, path: string, body?: unknown, who: Who = {}) {
  const r = (await app(new Request(URL_ + path, { method, headers: { origin: who.origin ?? URL_, ...(who.cookie ? { cookie: who.cookie } : {}), ...(who.token ? { authorization: `Bearer ${who.token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })))!
  return { status: r.status, body: r.status === 302 ? null : ((await r.json()) as any), headers: r.headers }
}
async function signIn(): Promise<string> {
  const first = await call("GET", "/auth/notion")
  const state = first.headers.getSetCookie()[0]!.split(";")[0]!
  const back = await fetch(first.headers.get("location")!, { redirect: "manual" })
  const done = await call("GET", back.headers.get("location")!.slice(URL_.length), undefined, { cookie: state })
  expect(done.headers.get("location")).toBe(`${URL_}/#new`)
  return done.headers.getSetCookie().find(c => c.startsWith("bl_s="))!.split(";")[0]!
}
const QUESTS = [
  { kind: "상황 선택", when: "첫 주", xp: 10, title: "전기", mission: "포트를 같이 쓸까요?", choices: ["같이 쓴다", "따로 쓴다", "모른다"], answer: "따로 쓴다", hints: ["합쳐 보세요"], explain: "2kW를 넘어요", source: "카톡", criteria: [] },
  { kind: "실전", when: "첫 달", xp: 30, title: "공지 쓰기", mission: "공지를 써 보세요", choices: [], answer: "", criteria: ["날짜가 있다"], hints: [], explain: "", source: "" },
  { kind: "보스", when: "첫 달", xp: 50, title: "한 달 계획", mission: "계획을 써 보세요", choices: [], answer: "", criteria: ["순서가 맞다"], hints: [], explain: "", source: "" },
]
const PACK = { role: "축제 부스", senior: "한지우", lang: "ko", quests: QUESTS, manual: [{ title: "한눈에 보기", body: "1. 신청한다\n2. 기계를 예약한다", source: "메모" }], gaps: ["단말기는 어디서 빌리나요?"] }
const make = async (cookie: string) => (await call("POST", "/api/handovers", PACK, { cookie })).body.id as string
const join = async (id: string, name: string) => (await call("POST", `/api/h/${id}/start`, { name })).body.token as string
const see = async (id: string, who: Who) => (await call("GET", `/api/h/${id}`, undefined, who)).body

describe("처음부터 끝까지", () => {
  it("연결하고, 만들고, 풀고, 선배가 채점하면 노션에 남는다", async () => {
    const cookie = await signIn()
    const id = await make(cookie)
    expect(notion.rows("채점 기준").map(r => r.properties["정답"].rich_text[0]?.plain_text)).toEqual(["따로 쓴다", undefined, undefined])

    const guest = await see(id, {})
    expect(guest.me).toBeNull(); expect(guest.senior).toBeNull()
    expect(guest.manual[0]).toEqual({ title: "한눈에 보기", body: "1. 신청한다\n2. 기계를 예약한다", source: "메모" })

    const token = await join(id, "윤서아")
    let me = (await see(id, { token })).me
    expect(me.quests.map((q: any) => q.status)).toEqual(["도전 가능", "잠김", "잠김"])

    // 틀리면 다시 도전, 맞으면 통과하고 다음이 열린다
    expect((await call("POST", `/api/h/${id}/answer`, { quest: me.quests[0].id, input: "같이 쓴다" }, { token })).body.verdict).toBe("fail")
    expect((await call("POST", `/api/h/${id}/answer`, { quest: me.quests[0].id, input: "따로 쓴다" }, { token })).body.verdict).toBe("pass")
    me = (await see(id, { token })).me
    expect(me.quests.map((q: any) => [q.status, q.tries])).toEqual([["통과", 1], ["도전 가능", 0], ["잠김", 0]])
    expect(me.keys[0].explain).toBe("2kW를 넘어요")

    // 글로 쓴 답은 선배에게 간다
    await call("POST", `/api/h/${id}/answer`, { quest: me.quests[1].id, input: "5월 3일에 만나요" }, { token })
    let senior = (await see(id, { cookie })).senior
    expect(senior.quests[1]).toMatchObject({ status: "제출함", player: "윤서아", myAnswer: "5월 3일에 만나요" })
    expect(senior.quests[2].status).toBe("잠김")
    expect((await call("POST", `/api/h/${id}/review`, { quest: me.quests[1].id, action: "retry", note: "장소도요" }, { cookie })).status).toBe(200)
    expect((await see(id, { token })).me.quests[1]).toMatchObject({ status: "다시 도전", note: "장소도요" })
    await call("POST", `/api/h/${id}/answer`, { quest: me.quests[1].id, input: "5월 3일 학생회관" }, { token })
    await call("POST", `/api/h/${id}/review`, { quest: me.quests[1].id, action: "pass" }, { cookie })

    // 보스는 승인 대기를 거친다
    await call("POST", `/api/h/${id}/answer`, { quest: me.quests[2].id, input: "계획" }, { token })
    expect((await see(id, { token })).me.quests[2].status).toBe("승인 대기")
    await call("POST", `/api/h/${id}/review`, { quest: me.quests[2].id, action: "pass" }, { cookie })
    expect(notion.rows("퀘스트 보드").map(r => [r.properties["상태"].select.name, r.properties["획득 XP"].number])).toEqual([["통과", 10], ["통과", 30], ["통과", 50]])

    await call("POST", `/api/h/${id}/log`, { line: "공지는 일찍" }, { token })
    expect((await see(id, { cookie })).logs[0]).toMatchObject({ line: "공지는 일찍", who: "윤서아" })
  })
})

describe("선배에게 알림", () => {
  const settle = () => new Promise(r => setTimeout(r, 60))
  it("채점할 답이 들어올 때만 노션에서 선배를 멘션한다", async () => {
    const id = await make(await signIn()), token = await join(id, "윤서아"), quests = (await see(id, { token })).me.quests, before = notion.comments.length
    await call("POST", `/api/h/${id}/answer`, { quest: quests[0].id, input: "따로 쓴다" }, { token }); await settle()
    expect(notion.comments.length).toBe(before)
    await call("POST", `/api/h/${id}/answer`, { quest: quests[1].id, input: "공지" }, { token }); await settle()
    expect(notion.comments.length).toBe(before + 1)
    const c = notion.comments.at(-1)!
    expect(c.parent.page_id).toBe(quests[1].id); expect(c.rich_text[0].mention.user.id).toBe("u1")
    expect(c.rich_text[1].text.content).toContain(`${URL_}/#h-${id}`)
  })
  it("알림을 못 보내도 답은 저장되고 선배 화면에 알려 준다", async () => {
    const cookie = await signIn(), id = await make(cookie), token = await join(id, "가"), quests = (await see(id, { token })).me.quests
    await call("POST", `/api/h/${id}/answer`, { quest: quests[0].id, input: "따로 쓴다" }, { token })
    notion.breakOn("POST comments")
    expect((await call("POST", `/api/h/${id}/answer`, { quest: quests[1].id, input: "공지" }, { token })).status).toBe(200)
    await settle(); notion.breakOn(null)
    const senior = (await see(id, { cookie })).senior
    expect(senior.muted).toBe(true); expect(senior.quests[1].status).toBe("제출함")
  })
})

describe("막아야 하는 것", () => {
  it("후임자에게 정답, 해설, 남의 답을 보내지 않는다", async () => {
    const id = await make(await signIn()), a = await join(id, "가"), b = await join(id, "나")
    const qa = (await see(id, { token: a })).me.quests[0].id
    await call("POST", `/api/h/${id}/answer`, { quest: qa, input: "모른다" }, { token: a })
    const raw = JSON.stringify(await see(id, { token: b }))
    expect(raw).not.toContain("2kW를 넘어요"); expect(raw).not.toContain('"answer":"따로')
    expect(raw).not.toContain('"myAnswer":"모른다"')
    expect((await call("POST", `/api/h/${id}/answer`, { quest: qa, input: "따로 쓴다" }, { token: b })).status).toBe(404)
  })
  it("잠긴 문제, 다른 사람의 채점, 겹치는 이름, 다른 사이트의 요청", async () => {
    const cookie = await signIn(), id = await make(cookie), token = await join(id, "가")
    const quests = (await see(id, { token })).me.quests
    expect((await call("POST", `/api/h/${id}/answer`, { quest: quests[2].id, input: "x" }, { token })).body.error).toBe("not_open")
    expect((await call("POST", `/api/h/${id}/review`, { quest: quests[0].id, action: "pass" }, { token })).status).toBe(401)
    expect((await call("POST", `/api/h/${id}/start`, { name: "가" })).body.error).toBe("name_taken")
    expect((await call("DELETE", `/api/h/${id}`, undefined, { cookie, origin: "https://evil.example" })).status).toBe(403)
    expect((await call("GET", "/auth/notion/callback?code=x&state=y")).headers.get("location")).toContain("notion_failed")
    store.saveOwner({ id: "other", name: "", workspace: "", tokens: { access: "x", refresh: null } })
    expect((await call("DELETE", `/api/h/${id}`, undefined, { cookie: `bl_s=${store.startSession("other")}` })).status).toBe(403)
  })
  it("같은 답을 동시에 두 번 내도 한 번만 센다", async () => {
    const id = await make(await signIn()), token = await join(id, "가"), quest = (await see(id, { token })).me.quests[0].id
    const r = await Promise.all([1, 2].map(() => call("POST", `/api/h/${id}/answer`, { quest, input: "따로 쓴다" }, { token })))
    expect(r.map(x => x.status).sort()).toEqual([200, 409])
  })
  it("틀린 모양의 퀘스트는 노션에 만들기 전에 거절한다", async () => {
    const cookie = await signIn(), before = notion.pages.size
    expect((await call("POST", "/api/handovers", { ...PACK, quests: [{ ...QUESTS[0], answer: "없는 보기" }] }, { cookie })).status).toBe(400)
    expect(notion.pages.size).toBe(before)
  })
})

it("짧은 시간에 너무 많이 만들면 멈춘다", async () => {
  const cookie = await signIn()
  for (let i = 0; i < 5; i++) await make(cookie)
  expect((await call("POST", "/api/handovers", PACK, { cookie })).body.error).toBe("slow_down")
})

describe("노션이 말썽일 때", () => {
  it("사이트의 노션 키가 틀리면 그렇다고 알려 준다", async () => {
    app = createApp({ url: URL_, notion: { api: notion.url, clientId: "fake-id", clientSecret: "https://wrong" } }, store)
    const first = await call("GET", "/auth/notion"), state = first.headers.getSetCookie()[0]!.split(";")[0]!
    const back = await fetch(first.headers.get("location")!, { redirect: "manual" })
    const done = await call("GET", back.headers.get("location")!.slice(URL_.length), undefined, { cookie: state })
    expect(done.headers.get("location")).toBe(`${URL_}/#new?notion_bad_key`)
  })
  it("토큰이 만료되면 새로 받아 이어 간다", async () => {
    const cookie = await signIn(); notion.expire()
    expect(await make(cookie)).toBeTruthy()
  })
  it("잠깐 바쁘면 기다렸다 다시 한다", async () => {
    const cookie = await signIn(); notion.beBusy(2)
    expect(await make(cookie)).toBeTruthy()
  })
  it("만들다 실패하면 만들던 허브를 치운다", async () => {
    const cookie = await signIn(), hubs = () => [...notion.pages.values()].filter(p => p.parent.type === "workspace" && !p.in_trash).length, before = hubs()
    notion.breakOn("POST databases")
    const r = await call("POST", "/api/handovers", PACK, { cookie })
    notion.breakOn(null)
    expect(r.body.error).toBe("notion_failed"); expect(hubs()).toBe(before)
  })
  it("후임자 등록에 실패하면 같은 이름으로 다시 시작할 수 있다", async () => {
    const id = await make(await signIn()); notion.breakOn("POST pages")
    expect((await call("POST", `/api/h/${id}/start`, { name: "가" })).status).toBe(502)
    notion.breakOn(null)
    expect(await join(id, "가")).toBeTruthy()
  })
  it("긴 글도 노션의 글자 제한에 맞춰 나눈다", async () => {
    const cookie = await signIn()
    const r = await call("POST", "/api/handovers", { ...PACK, manual: [{ title: "긴 글", body: "가🧴".repeat(1900), source: "" }] }, { cookie })
    expect(r.status).toBe(200)
    expect((await see(r.body.id, {})).manual[0].body).toBe("가🧴".repeat(1900))
  })
  it("연결을 끊으면 토큰과 링크가 지워진다", async () => {
    const cookie = await signIn(), id = await make(cookie)
    await call("DELETE", "/api/me", undefined, { cookie })
    expect((await call("GET", "/api/me", undefined, { cookie })).body.connected).toBe(false)
    expect((await call("GET", `/api/h/${id}`)).status).toBe(404)
  })
})
