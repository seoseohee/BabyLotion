// 노션 블록의 틀. 페이지 제목은 노션이 보여주므로 여기서는 지도와 퀘스트만 그린다.
import { useMemo, useState } from "react"
import { LangToggle, onEnter, Prop } from "./bits"
import { L, useLang } from "./i18n"
import { Mascot, type Mood } from "./Mascot"
import { Cover, End, PlayProps, QuestPage, usePlay } from "./Quest"
import { forPlayer, needsSenior, withUnlocked, type Quest } from "./rules"
import { Senior } from "./Senior"
import type { Store } from "./store"

export function App({ store }: { store: Store }) {
  useLang()
  const players = useMemo(() => [...new Set(store.quests.map(q => q.player))], [store.quests])
  const [chosen, setChosen] = useState<string | null>(null)
  const [tab, setTab] = useState<"play" | "senior">("play")
  const mineByName = players.find(p => store.viewer && p === store.viewer.name)
  const player = chosen && players.includes(chosen) ? chosen : (mineByName ?? players[0] ?? "")
  const mine = useMemo(() => withUnlocked(forPlayer(store.quests, player)), [store.quests, player])
  const waiting = store.quests.filter(q => needsSenior(q.status)).length

  if (store.state === "loading") return <Notice mood="think" title={L("퀘스트를 불러오고 있어요", "Loading quests")} />
  if (store.state === "error") return <Notice mood="oops" title={L("퀘스트를 열지 못했어요", "Couldn’t open the quests")} body={store.message} />
  if (!store.quests.length)
    return <Notice mood="think" title={L("아직 퀘스트가 없어요", "No quests yet")} body={L('Claude에게 "인수인계 만들어줘"라고 말하면 여기에 지도가 생겨요. 이미 만들었다면 블록 설정에서 퀘스트 보드를 연결해 주세요.', "Ask Claude to “make a handover” with the Baby Lotion skill and a map will appear here. Already made one? Connect the quest board in the block settings.")} />
  const name = players.length > 1
    ? <select id="player" aria-label={L("후임자 고르기", "Choose a newcomer")} value={player} onChange={e => setChosen(e.target.value)}>{players.map(x => <option key={x}>{x}</option>)}</select>
    : player
  return (
    <main className="app block-app">
      <div className="tabs-row"><Tabs<"play" | "senior"> value={tab} onChange={setTab} items={[["play", L("퀘스트", "Quests")], ["senior", L("선배 확인", "Mentor"), waiting]]} /><LangToggle /></div>
      {tab === "play" ? <Player key={player} store={store} mine={mine} player={player} name={name} /> : <Senior store={store} players={players} />}
    </main>
  )
}

function Player({ store, mine, player, name }: { store: Store; mine: Quest[]; player: string; name: React.ReactNode }) {
  const play = usePlay(store, mine)
  return (
    <>
      <div className="cover small"><Cover play={play} mine={mine} /></div>
      <dl className="props"><PlayProps mine={mine} name={name} /></dl>
      {play.showEnd ? <End mine={mine} player={player} /> : <QuestPage play={play} store={store} />}
      {store.canLog && <LogLine onSave={line => store.log(line, player)} />}
    </>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange(v: T): void; items: [T, string, number?][] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, label, n]) => (
        <button type="button" role="tab" key={k} id={`tab-${k}`} aria-selected={value === k} onClick={() => onChange(k)}>{label}{!!n && <span className="tag red">{n}</span>}</button>
      ))}
    </div>
  )
}

export function Notice({ mood, title, body, children }: { mood: Mood; title: string; body?: string; children?: React.ReactNode }) {
  return <div className="notice"><Mascot mood={mood} size={72} /><div><h2>{title}</h2>{body && <p>{body}</p>}{children}</div></div>
}

export function LogLine({ onSave }: { onSave(line: string): Promise<string | null> }) {
  const [v, setV] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function send() {
    if (!v.trim() || busy) return
    setBusy(true)
    const fail = await onSave(v.trim())
    setMsg(fail ?? L("남겼어요.", "Saved."))
    if (!fail) setV("")
    setBusy(false)
  }
  return (
    <div className="log">
      <label htmlFor="log">{L("일하면서 배운 것 한 줄", "One thing you learned on the job")}</label>
      <div>
        <input id="log" type="text" maxLength={300} autoComplete="off" placeholder={L("예: 대관 담당자가 바뀌었다", "e.g. The room booking contact has changed")} value={v} onChange={e => { setV(e.target.value); setMsg(null) }} onKeyDown={onEnter(send)} />
        <button type="button" className="btn" disabled={!v.trim() || busy} onClick={send}>{L("남기기", "Save")}</button>
      </div>
      <p role="status">{msg}</p>
    </div>
  )
}
export { Prop }
