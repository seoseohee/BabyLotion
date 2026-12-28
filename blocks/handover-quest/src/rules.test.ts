import { describe, expect, it } from "vitest"
import { afterSubmit, forPlayer, grade, isOpen, passPatch, progress, toUnlock, withUnlocked, type Key, type Kind, type Quest } from "./rules"

const q = (no: number, kind: Kind, o: Partial<Quest> = {}): Quest => ({
  id: `q${no}`, no, title: `t${no}`, player: "가", status: "잠김", kind, when: "첫 주", mission: "", choices: [], myAnswer: "", tries: 0, xp: 20, earned: 0, seniors: ["s"], note: "", ...o,
})
const key = (answer: string): Key => ({ no: 1, answer, criteria: [], hints: [], explain: "", source: "" })
const set = (n: number) => Array.from({ length: n }, (_, i) => q(i + 1, i === n - 1 ? "보스" : "상황 선택", i ? {} : { status: "도전 가능" }))

describe("채점", () => {
  it("보기 번호가 붙어 있어도 같은 답으로 본다", () => expect(grade(q(1, "상황 선택"), key("3. 묻는다"), "묻는다")).toBe("pass"))
  it("다른 보기는 틀림", () => expect(grade(q(1, "상황 선택"), key("묻는다"), "기다린다")).toBe("fail"))
  it("순서는 화살표와 줄바꿈을 같게 본다", () => expect(grade(q(1, "순서 맞추기"), key("가 → 나 → 다"), "가\n나\n다")).toBe("pass"))
  it("순서가 다르면 틀림", () => expect(grade(q(1, "순서 맞추기"), key("가 → 나 → 다"), "나\n가\n다")).toBe("fail"))
  it("빈칸은 글자가 다르면 틀렸다고 하지 않고 확인을 요청한다", () => {
    expect(grade(q(1, "빈칸 채우기"), key("3일 / 사흘 전"), "사흘전")).toBe("pass")
    expect(grade(q(1, "빈칸 채우기"), key("3일"), "13일")).toBe("ask")
  })
  it("기준이 없거나 실전·보스면 사람이나 Claude가 본다", () => {
    expect(grade(q(1, "상황 선택"), undefined, "x")).toBe("ask")
    expect(grade(q(1, "실전"), key("x"), "x")).toBe("ask")
  })
})

describe("진행", () => {
  it("3번 틀리면 선배 도움, 선배가 없으면 계속 도전", () => {
    expect(afterSubmit(q(1, "상황 선택", { tries: 2 }), "fail", "x", "d").status).toBe("선배 도움")
    expect(afterSubmit(q(1, "상황 선택", { tries: 2, seniors: [] }), "fail", "x", "d").status).toBe("다시 도전")
  })
  it("보스 제출은 승인 대기, 선배가 없으면 제출함", () => {
    expect(afterSubmit(q(5, "보스"), "ask", "x", "d").status).toBe("승인 대기")
    expect(afterSubmit(q(5, "보스", { seniors: [] }), "ask", "x", "d").status).toBe("제출함")
  })
  it("보스는 채점을 통과해도 선배 확인을 거친다", () => {
    expect(afterSubmit(q(5, "보스"), "pass", "x", "d").status).toBe("승인 대기")
    expect(afterSubmit(q(5, "보스", { seniors: [] }), "pass", "x", "d").status).toBe("통과")
  })
  it("이미 받은 XP는 두 번 주지 않는다", () => expect(passPatch(q(1, "실전", { earned: 15 }), "d").earned).toBe(15))
  it("후임자끼리 섞이지 않는다", () => expect(forPlayer([q(2, "실전"), q(1, "실전"), q(1, "실전", { player: "나" })], "가").map(x => x.no)).toEqual([1, 2]))
  it("어떤 순서로 틀리고 기다려도 끝까지 갈 수 있고, 보스는 마지막에만 열린다", () => {
    let seed = 7
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
    for (let game = 0; game < 3000; game++) {
      let mine = set(3 + (game % 8))
      const put = (id: string, o: Partial<Quest>) => { mine = mine.map(x => (x.id === id ? { ...x, ...o } : x)) }
      let steps = 0
      while (!progress(mine).done) {
        expect(++steps).toBeLessThan(2000)
        const view = withUnlocked(mine)
        const boss = view[view.length - 1]!
        if (isOpen(boss.status)) expect(view.slice(0, -1).every(x => x.status === "통과")).toBe(true)
        const open = view.filter(x => isOpen(x.status))
        const wait = view.filter(x => !isOpen(x.status) && x.status !== "통과" && x.status !== "잠김")
        expect(open.length + wait.length).toBeGreaterThan(0)
        if (wait.length && (!open.length || rnd() < 0.3)) {
          const w = wait[Math.floor(rnd() * wait.length)]!
          put(w.id, rnd() < 0.5 && w.status !== "선배 도움" ? passPatch(w, "d") : { status: "다시 도전" })
        } else {
          const t = open[Math.floor(rnd() * open.length)]!
          const r = rnd()
          put(t.id, afterSubmit(t, t.kind === "보스" ? "ask" : r < 0.4 ? "pass" : r < 0.8 ? "fail" : "ask", "x", "d"))
        }
        // 절반은 '다음 열기' 저장이 실패했다고 친다.
        const next = toUnlock(mine)
        if (next && rnd() < 0.5) put(next.id, { status: "도전 가능" })
      }
      expect(progress(mine).xp).toBe(mine.length * 20)
    }
  })
})
