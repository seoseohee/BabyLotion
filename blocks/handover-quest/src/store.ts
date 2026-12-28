import type { Key, Patch, Quest, Verdict } from "./rules"

/** 화면이 데이터를 다루는 유일한 통로. 노션 블록과 웹 화면이 같은 모양을 쓴다. */
export interface Store {
  state: "loading" | "ready" | "error"
  message?: string
  quests: Quest[]
  /** 연결하지 않았거나 볼 수 없으면 null */
  keys: Map<number, Key> | null
  viewer: { id: string; name: string } | null
  canLog: boolean
  /** 성공하면 null, 실패하면 이유 */
  save(q: Quest, patch: Patch): Promise<string | null>
  log(line: string, who: string): Promise<string | null>
  /** 글로 쓴 답을 뜻으로 채점한다. 없으면 사람이 본다. 실패하면 던진다. */
  judge?(q: Quest, key: Key | undefined, input: string): Promise<{ verdict: Verdict; say: string }>
  /** 퀘스트에 대한 질문에 답한다. 실패하면 던진다. */
  ask?(q: Quest, question: string): Promise<string>
  /** 채점해 줄 사람도 Claude도 없을 때, 기준을 보고 스스로 확인하게 한다. */
  selfCheck?: boolean
  openLink?(url: string): void
  openQuest?(q: Quest): void
}
