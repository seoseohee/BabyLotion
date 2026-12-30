import { describe, expect, it } from "vitest"
import { norm } from "../rules"
import en from "../sample.en.json"
import ko from "../sample.json"
import { answerIn, arrange, fitTranslation, hideSecrets, tidyOrganized, tidyPack, tidyQuest } from "./pack"
import type { HQuest, Pack } from "./types"

describe("가리기", () => {
  it("비밀번호, 전화, 계좌, 주민번호, 카드번호를 가린다", () => {
    for (const s of ["공용 메일 비번 dawn2026!book", "비밀번호는 abcd1234 입니다", "010-5550-1234로 연락", "01055501234", "국민 123456-04-123456", "990101-1234567", "1234-5678-1234-5678", "pw: hello123"]) {
      const r = hideSecrets(s)
      expect(r.hidden, s).toBeGreaterThan(0)
      expect(r.text, s).not.toMatch(/dawn|abcd1234|5550|123456-04|1234567|5678|hello123/)
    }
  })
  it("날짜, 금액, 학번, 보관 위치는 그대로 둔다", () => {
    for (const s of ["2026-12-28까지", "회비 35,000원", "비번은 1Password에 있음", "302호 예약", "비밀번호는 선배에게 받기"]) expect(hideSecrets(s)).toEqual({ text: s, hidden: 0 })
  })
})
describe("다듬기", () => {
  const base = { when: "첫 주", title: "제목", mission: "문제", hints: ["가", "나", "정답은 사흘 전"], explain: "이유", source: "메모" }
  it("정답이 드러난 힌트를 뺀다", () => expect(tidyQuest({ ...base, kind: "빈칸 채우기", answer: "3일 전", also: ["사흘 전"] })?.hints).toEqual(["가", "나"]))
  it("문제에 답이 적혀 있으면 버린다", () => expect(tidyQuest({ ...base, mission: "사흘 전에 누른다. 며칠 전?", kind: "빈칸 채우기", answer: "사흘 전" })).toBeNull())
  it("정답은 언제나 보기 안에 있다", () => { const q = tidyQuest({ ...base, kind: "상황 선택", answer: "묻는다", wrong: ["올린다", "기다린다", "묻는다"] })!; expect(q.choices).toContain(q.answer); expect(q.choices).toHaveLength(3) })
  it("순서 문제는 정답 순서 그대로 내지 않는다", () => { for (let i = 0; i < 200; i++) { const q = tidyQuest({ ...base, kind: "순서 맞추기", steps: ["가", "나", "다"] })!; expect(q.choices.join(" → ")).not.toBe(q.answer) } })
  it("보스는 하나만, 맨 뒤에 둔다", () => { const b = tidyQuest({ ...base, kind: "보스", criteria: ["가"] })!, a = tidyQuest({ ...base, kind: "실전", criteria: ["가"] })!; expect(arrange([b, a, b, a]).map(q => [q.no, q.kind])).toEqual([[1, "실전"], [2, "실전"], [3, "보스"]]) })
  it("엉뚱한 결과가 와도 멈추지 않는다", () => { for (const x of [null, 3, "x", [], { quests: [null, 1, {}], manual: "x" }]) expect(tidyPack(x, "총무").quests).toEqual([]) })
})

describe("자료 정리", () => {
  const row = { task: "회비", body: "25,000원", source: "9월 공지", state: "최근 자료 기준", other: "20,000원 (3월 메모)" }
  it("고르지 않은 내용을 함께 남긴다", () => expect(tidyOrganized({ tasks: [row] }).tasks).toEqual([row]))
  it("모르는 상태는 확인 필요로 본다", () => { for (const state of ["확실함", undefined, 3]) expect(tidyOrganized({ tasks: [{ ...row, state }] }).tasks[0]!.state).toBe("확인 필요") })
  it("비밀번호와 번호는 정리한 표에도 남지 않는다", () => {
    const s = JSON.stringify(tidyOrganized({ tasks: [{ ...row, body: "비번 chalkak77!", other: "010-1234-5678" }], unsorted: ["비번 chalkak77!"], removed: ["010-1234-5678"] }))
    expect(s).not.toMatch(/chalkak77|5678/)
  })
  it("엉뚱한 결과가 와도 멈추지 않는다", () => { for (const x of [null, 3, [], { tasks: "x" }, { tasks: [null, {}], sources: [1] }]) expect(tidyOrganized(x)).toEqual({ sources: [], tasks: [], unsorted: [], removed: [] }) })
})

describe("영어와 번역", () => {
  const h = (sample: typeof ko): Pack => ({ role: "r", manual: sample.manual, quests: sample.quests as HQuest[], gaps: ["g"] })
  const raw = (sample: typeof ko) => ({ ...h(sample), quests: sample.quests.map(q => ({ ...q, answers: q.answer.split(" / ") })) })

  it("영어 자료의 비밀번호와 번호도 가린다", () => {
    for (const s of ["Shared mailbox password is dawn2026!book", "passcode: hunter22", "call +1 (415) 555-0123", "call 415-555-0123", "+44 20 7946 0958", "IBAN DE89 3704 0044 0532 0130 00"]) {
      const r = hideSecrets(s)
      expect(r.hidden, s).toBeGreaterThan(0)
      expect(r.text, s).not.toMatch(/dawn|hunter22|555|7946|3704/)
    }
    for (const s of ["The password is in 1Password", "password: ask your mentor", "Room 302, September 11, 2026", "35,000 won"]) expect(hideSecrets(s)).toEqual({ text: s, hidden: 0 })
  })
  it("번역해도 번호, 유형, 정답 위치가 원문과 같다", () => {
    const t = fitTranslation(h(ko), raw(en as typeof ko))
    t.quests.forEach((q, i) => {
      const o = h(ko).quests[i]!
      expect([q.no, q.kind, q.when, q.xp]).toEqual([o.no, o.kind, o.when, o.xp])
      expect(q.title).toBe(en.quests[i]!.title)
      if (q.kind === "상황 선택") expect(q.choices.indexOf(q.answer)).toBe(o.choices.indexOf(o.answer))
      if (q.kind === "순서 맞추기") expect(q.answer).toBe(en.quests[i]!.answer)
      if (q.kind === "빈칸 채우기") for (const a of ["사흘 전", "three days before"]) expect(q.answer.split(" / ")).toContain(a)
    })
  })
  it("보기 개수가 어긋난 번역은 그 칸만 원문을 쓴다", () => {
    const bad = raw(en as typeof ko)
    bad.quests[1]!.choices = ["one", "two"]
    const q = fitTranslation(h(ko), bad).quests[1]!
    expect(q.choices).toEqual(ko.quests[1]!.choices)
    expect(q.choices).toContain(q.answer)
    expect(q.title).toBe(en.quests[1]!.title)
  })
  it("번역이 보기 순서를 바꾸면 원문 보기를 써서 정답이 틀어지지 않게 한다", () => {
    const bad = raw(en as typeof ko)
    bad.quests[1]!.choices = [...bad.quests[1]!.choices].reverse()
    const q = fitTranslation(h(ko), bad).quests[1]!
    expect(q.choices).toEqual(ko.quests[1]!.choices)
    expect(q.answer).toBe(ko.quests[1]!.answer)
  })
  it("엉뚱한 번역이 와도 원문을 잃지 않는다", () => { for (const x of [null, 3, {}, { quests: [null] }]) expect(fitTranslation(h(ko), x).quests.map(q => q.mission)).toEqual(ko.quests.map(q => q.mission)) })
  it("다른 언어로 고른 답을 지금 보이는 보기로 바꾼다", () => {
    const [k, e] = [h(ko).quests, h(en as typeof ko).quests]
    expect(answerIn(e[1]!, k[1], k[1]!.answer)).toBe(e[1]!.answer)
    expect(answerIn(k[2]!, e[2], e[2]!.answer.split(" → ").join("\n"))).toBe(k[2]!.answer.split(" → ").join("\n"))
    expect(answerIn(e[3]!, k[3], "직접 쓴 답")).toBe("직접 쓴 답")
  })
  it("악센트가 있는 글자와 다른 문자도 비교한다", () => { expect(norm("José!")).not.toBe(norm("Jos")); expect(norm("東京")).not.toBe(""); expect(norm("사흘 전")).toBe(norm("사흘전")) })
})
