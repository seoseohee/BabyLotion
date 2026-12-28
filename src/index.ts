import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

worker.customBlock("handoverQuest", {
  path: "./blocks/handover-quest",
  command: "npx vite build",
  output: "dist",
  name: "Baby Lotion 인수인계 퀘스트",
  description: "인수인계를 퀘스트로 풀고, 선배가 확인하는 게임 화면",
  icon: { type: "emoji", emoji: "🧴" },
  slashCommand: "baby-lotion",
  version: 1,
  dataSources: {
    quests: {
      name: "퀘스트 보드",
      description: "후임자마다 한 벌씩 있는 퀘스트",
      properties: {
        title: { name: "퀘스트", type: "title" },
        no: { name: "번호", type: "number" },
        player: { name: "후임자", type: "rich_text" },
        status: { name: "상태", type: "select" },
        kind: { name: "유형", type: "select" },
        when: { name: "시기", type: "select" },
        mission: { name: "문제", type: "rich_text" },
        choices: { name: "보기", type: "rich_text" },
        myAnswer: { name: "내 답", type: "rich_text" },
        tries: { name: "시도", type: "number" },
        xp: { name: "보상 XP", type: "number" },
        earned: { name: "획득 XP", type: "number" },
        passedOn: { name: "통과일", type: "date" },
        senior: { name: "선배", type: "people" },
        note: { name: "선배 메모", type: "rich_text" },
      },
    },
    keys: {
      name: "채점 기준",
      description: "정답, 합격 기준, 힌트, 해설. 연결하지 않으면 채점은 Claude나 선배가 합니다",
      properties: {
        title: { name: "퀘스트", type: "title" },
        no: { name: "번호", type: "number" },
        answer: { name: "정답", type: "rich_text" },
        criteria: { name: "합격 기준", type: "rich_text" },
        hint1: { name: "힌트 1", type: "rich_text" },
        hint2: { name: "힌트 2", type: "rich_text" },
        hint3: { name: "힌트 3", type: "rich_text" },
        explain: { name: "해설", type: "rich_text" },
        source: { name: "출처", type: "rich_text" },
      },
    },
    log: {
      name: "노하우 로그",
      description: "일하면서 배운 것을 한 줄씩 남기는 곳",
      properties: {
        line: { name: "한 줄", type: "title" },
        kind: { name: "종류", type: "select" },
        date: { name: "날짜", type: "date" },
        who: { name: "남긴 사람", type: "rich_text" },
      },
    },
  },
  pages: {},
  grants: [
    { action: "page.read", resource: ["data_source:quests", "data_source:keys", "data_source:log"] },
    { action: "page.update", resource: "data_source:quests" },
    { action: "page.insert", resource: "data_source:log" },
    { action: "user.read", resource: "current_user" },
  ],
})
