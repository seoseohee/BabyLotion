import { useState } from "react"
import { Ico, StatusTag, Tag } from "./bits"
import { count, L } from "./i18n"
import { Mascot } from "./Mascot"
import { Linked } from "./Quest"
import { forPlayer, isOpen, localToday, needsSenior, passPatch, progress, splitOrder, toUnlock, type Patch, type Quest } from "./rules"
import type { Store } from "./store"

export function Senior({ store, players }: { store: Store; players: string[] }) {
  const todo = store.quests.filter(q => needsSenior(q.status)).sort((a, b) => a.no - b.no)
  if (!players.length)
    return <div className="empty-note"><Mascot size={64} /><p>{L("아직 시작한 후임자가 없어요. 링크를 받은 사람이 이름을 적고 시작하면 여기에 진행 상황이 나타나요.", "No one has started yet. Once someone opens the link and enters their name, their progress shows up here.")}</p></div>
  return (
    <div className="senior">
      <table className="db">
        <thead><tr><th>{L("후임자", "Newcomer")}</th><th>{L("진행", "Progress")}</th><th>{L("지금", "Now")}</th></tr></thead>
        <tbody>
          {players.map(name => {
            const mine = forPlayer(store.quests, name)
            const p = progress(mine)
            const at = mine.find(q => isOpen(q.status))
            return (
              <tr key={name}>
                <td>{name}</td>
                <td><span className="cells" role="img" aria-label={L(`${p.count}개 중 ${p.passed}개 통과`, `${p.passed} of ${p.count} passed`)}>{mine.map(q => <i key={q.id} className={q.status === "통과" ? "ok" : needsSenior(q.status) ? "wait" : isOpen(q.status) ? "now" : ""} />)}</span>{p.passed}/{p.count}</td>
                <td>{p.done ? <Tag tone="green">{L("수료", "Finished")}</Tag> : at ? at.title : <span className="dim">{L("확인을 기다리는 중", "Waiting for review")}</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h3 className="sec">{L("확인할 것", "To review")} {todo.length > 0 && <Tag tone="red">{todo.length}</Tag>}</h3>
      {todo.length === 0 ? <p className="dim">{L("지금은 없어요. 후임자가 막히거나 결과물을 내면 여기에 나타나요.", "Nothing right now. When a newcomer gets stuck or hands in work, it shows up here.")}</p> : todo.map(q => <Review key={q.id} q={q} store={store} />)}
    </div>
  )
}

function Review({ q, store }: { q: Quest; store: Store }) {
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const info = store.keys?.get(q.no)
  const allowed = !!store.viewer && q.seniors.includes(store.viewer.id)
  const help = q.status === "선배 도움"
  const [view, setView] = useState<{ ok: boolean | null; say: string } | null>(null)
  // 후임자 쪽에서 Claude를 쓸 수 없을 때도, 선배의 Claude가 대신 읽어 준다. 결정은 선배가 한다.
  async function look() {
    if (!store.judge) return
    setBusy(true)
    setError(null)
    try {
      const j = await store.judge(q, info, q.myAnswer)
      setView({ ok: j.verdict === "ask" ? null : j.verdict === "pass", say: j.say })
      if (j.verdict === "fail" && !note.trim()) setNote(j.say)
    } catch (e) { setError(String(e)) }
    setBusy(false)
  }
  async function act(patch: Patch) {
    setBusy(true)
    setError(null)
    const fail = await store.save(q, patch)
    if (fail) setError(fail)
    else if (patch.status === "통과") {
      const next = toUnlock(forPlayer(store.quests, q.player).map(x => (x.id === q.id ? { ...x, ...patch } : x)))
      if (next) await store.save(next, { status: "도전 가능" })
    }
    setBusy(false)
  }
  return (
    <article className="review">
      <div className="tags"><b>{q.player}</b><StatusTag s={q.status} />{help && <Tag>{L(`${q.tries}번 시도`, count(q.tries, "try", "tries"))}</Tag>}</div>
      <h4>{q.title}</h4>
      <div className="block"><h3>{help ? L("마지막으로 낸 답", "Last answer") : L("낸 답", "Answer")}</h3>
        {q.kind === "순서 맞추기" ? <p>{splitOrder(q.myAnswer).join(" → ")}</p> : <p className="pre"><Linked text={q.myAnswer || L("비어 있어요", "Empty")} openLink={store.openLink} /></p>}
      </div>
      {!!info?.criteria.length && <div className="block"><h3>{L("합격 기준", "Pass criteria")}</h3><ul>{info.criteria.map(c => <li key={c}>{c}</li>)}</ul></div>}
      {info?.answer && <div className="block"><h3>{L("기준 답", "Model answer")}</h3><p>{splitOrder(info.answer).join(" → ")}</p></div>}
      {view && <div className="callout gray"><b><Ico n="spark" size={16} /> {L("Claude 의견", "Claude’s take")}: {view.ok === null ? L("판단하기 어려워요", "hard to tell") : view.ok ? L("기준에 맞아 보여요", "looks like it meets the criteria") : L("빠진 것이 있어 보여요", "something seems to be missing")}</b><p>{view.say}</p></div>}
      <textarea id={`n-${q.id}`} rows={2} maxLength={1900} aria-label={L("후임자에게 남길 메모", "Note to the newcomer")} placeholder={help ? L("정답 대신 생각할 거리를 적어 주세요", "Give them something to think about, not the answer") : L("고칠 점이 있으면 적어 주세요", "Write down anything they should fix")} value={note} onChange={e => setNote(e.target.value)} disabled={!allowed || busy} />
      {error && <p className="callout red" role="alert">{error}</p>}
      {!allowed && <p className="dim">{q.seniors.length ? L("선배로 지정된 사람만 처리할 수 있어요.", "Only the assigned mentor can do this.") : L("퀘스트 보드의 ‘선배’ 칸에 확인할 사람을 넣어 주세요.", "Add a reviewer in the “선배” (mentor) column of the quest board.")}</p>}
      <div className="actions">
        {!help && <button type="button" className="btn primary" disabled={!allowed || busy} onClick={() => act(passPatch(q, localToday()))}>{L("통과", "Pass")}</button>}
        {!help && store.judge && !view && <button type="button" className="btn" disabled={!allowed || busy || !q.myAnswer} onClick={look}><Ico n="spark" size={16} />{busy ? L("읽는 중", "Reading") : L("Claude 의견 보기", "Ask Claude")}</button>}
        <button type="button" className={help ? "btn primary" : "btn"} disabled={!allowed || busy || !note.trim()} onClick={() => act({ status: "다시 도전", note: note.trim() })}>
          {help ? L("메모 보내고 다시 도전", "Send note and let them retry") : L("메모와 함께 돌려보내기", "Send back with note")}
        </button>
      </div>
    </article>
  )
}
