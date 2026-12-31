// 인수인계 한 개. 후임자는 풀고, 선배는 채점한다. 읽고 쓰는 것은 모두 선배의 노션이다.
import { useCallback, useEffect, useMemo, useState } from "react"
import { LogLine, Notice, Tabs } from "../App"
import { Ico, onEnter, Prop } from "../bits"
import { count, L } from "../i18n"
import { QuestMap } from "../Map"
import { End, PlayProps, QuestPage, usePlay } from "../Quest"
import { needsSenior, progress, type Quest } from "../rules"
import { Senior } from "../Senior"
import type { Store } from "../store"
import { Peek, QuestDb } from "../web/Board"
import { ManualText, Notebook } from "../web/HandoverPage"
import { api, Fail, keepTicket, tell, ticket, type Room } from "./api"
import { useCopy } from "./New"

type Tab = "watch" | "play" | "manual" | "log"

export function RoomPage({ id, onGone, onTitle }: { id: string; onGone(): void; onTitle(t: string): void }) {
  const [room, setRoom] = useState<Room | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab | null>(null)
  const load = useCallback(async () => {
    try { const r = await api.room(id); setRoom(r); setError(null); onTitle(r.role) } catch (e) { setError((e as Fail).message) }
  }, [id, onTitle])
  useEffect(() => {
    void load()
    // 선배가 채점하거나 후임자가 답을 내면 새로 고치지 않아도 보이게 한다.
    const see = () => { if (document.visibilityState === "visible") void load() }
    const t = setInterval(see, 20_000)
    document.addEventListener("visibilitychange", see)
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", see) }
  }, [load])

  const store = useMemo((): Store | null => {
    if (!room) return null
    const at = tab ?? (room.senior && !room.me ? "watch" : "play")
    const side = at === "watch" && room.senior ? room.senior : (room.me ?? { quests: [], keys: [] })
    return {
      state: "ready", quests: side.quests, keys: new Map(side.keys.map(k => [k.no, k])), waiting: room.senior
        ? L("답을 저장했어요. 채점은 선배인 내가 해요. 이 창을 닫고 위의 ‘진행 확인’ 탭에서 통과시키거나 돌려보내세요.", "Your answer is saved. You’re the mentor here, so you grade it: close this and open the “Progress” tab above.")
        : L(`답을 저장했어요. ${room.mentor || "선배"} 님이 확인하면 결과가 여기에 나타나요.`, `Your answer is saved. The result shows up here once ${room.mentor || "your mentor"} has checked it.`),
      viewer: at === "watch" ? { id: "senior", name: room.mentor } : { id: "player", name: room.me?.name ?? "" }, canLog: true,
      submit: async (q, input) => { try { const r = await api.answer(id, q.id, input); await load(); return r } catch (e) { return (e as Fail).message } },
      // 선배 화면은 통과와 돌려보내기만 저장한다. 다음 퀘스트를 여는 일은 서버가 이미 했다.
      save: async (q, p) => {
        if (p.status !== "통과" && p.status !== "다시 도전") return null
        const fail = await tell(api.review(id, q.id, p.status === "통과" ? "pass" : "retry", p.note))
        await load()
        return fail
      },
      log: async line => { const fail = await tell(api.log(id, line)); if (!fail) await load(); return fail },
    }
  }, [room, tab, id, load])

  if (!room || !store)
    return <div className="page lone">{error ? <Notice mood="oops" title={L("열지 못했어요", "Couldn’t open this")} body={error}><button type="button" className="btn" onClick={() => void load()}>{L("다시 해 보기", "Try again")}</button></Notice> : <Notice mood="think" title={L("노션에서 불러오고 있어요", "Loading from Notion")} />}</div>

  const at = tab ?? (room.senior && !room.me ? "watch" : "play")
  const waiting = room.senior?.quests.filter(q => needsSenior(q.status)).length
  const tabs: [Tab, string, number?][] = [
    ...(room.senior ? [["watch", L("진행 확인", "Progress"), waiting] as [Tab, string, number]] : []),
    ["play", room.senior ? L("직접 풀어 보기", "Play it yourself") : L("퀘스트", "Quests")],
    ["manual", L("매뉴얼", "Manual")],
    ...(room.senior || room.me ? [["log", L("노하우", "Lessons")] as [Tab, string]] : []),
  ]
  const preview: Quest[] = room.outline.map(o => ({ ...o, id: String(o.no), player: "", status: o.no === 1 ? "도전 가능" : "잠김", mission: "", choices: [], myAnswer: "", tries: 0, earned: 0, seniors: [], note: "" }))
  const head = (props: React.ReactNode) => (
    <div className="page-head">
      <span className="page-icon"><Notebook /></span>
      <h1>{room.role}</h1>
      <dl className="props"><Prop icon="edit" name={L("선배", "Mentor")}>{room.mentor || L("선배", "Your mentor")}</Prop>{props}</dl>
      {error && <p className="callout yellow" role="status">{error}</p>}
      <Tabs<Tab> value={at} onChange={setTab} items={tabs} />
    </div>
  )
  if (at === "play" && room.me) return <Player room={room} store={store} head={head} />
  return (
    <>
      <div className="cover"><QuestMap quests={room.me?.quests ?? preview} current={null} /></div>
      <div className="page">
        {head(<Prop icon="list" name={L("퀘스트", "Quests")}>{L(`${preview.length}개, 모두 ${preview.reduce((n, q) => n + q.xp, 0)} XP`, `${preview.length} (${preview.reduce((n, q) => n + q.xp, 0)} XP in total)`)}</Prop>)}
        {at === "play" && <Gate room={room} onStarted={load} />}
        {at === "manual" && <section className="manual">{room.manual.length ? <ManualText manual={room.manual} /> : <p className="dim">{L("아직 매뉴얼이 없어요. 선배가 노션의 ‘업무 매뉴얼’에 쓰면 여기에 나타나요.", "No manual yet. It appears here once the mentor writes it in Notion.")}</p>}</section>}
        {at === "log" && <Lessons room={room} store={store} />}
        {at === "watch" && room.senior && <>{room.senior.muted && <p className="callout yellow">{L("노션 알림을 보내지 못했어요. 답은 저장됐으니 여기에서 확인할 수 있어요. 사이트 운영자는 노션 연결의 ‘댓글 추가’ 권한을 켜 주세요.", "Couldn’t send a Notion notification. The answer is saved and you can check it here. If you run this site, turn on “Insert comments” for the Notion connection.")}</p>}<Invite room={room} fresh={!room.senior.quests.length} /><Senior store={store} players={[...new Set(room.senior.quests.map(q => q.player))]} /><Manage room={room} onGone={onGone} /></>}
      </div>
    </>
  )
}

function Player({ room, store, head }: { room: Room; store: Store; head(p: React.ReactNode): React.ReactNode }) {
  const { name, quests: mine } = room.me!
  const play = usePlay(store, mine)
  const [open, setOpen] = useState(false)
  const [msg, copy] = useCopy()
  const show = (id: string) => { play.select(id); setOpen(true) }
  const now = play.current, i = mine.findIndex(q => q.id === play.q?.id), done = progress(mine).done
  const waiting = mine.filter(q => needsSenior(q.status)).length, fresh = !mine.some(q => q.status === "통과" || q.tries > 0)
  return (
    <>
      <div className="cover"><QuestMap quests={mine} selected={open ? play.q?.id : null} current={now?.id} onSelect={show} /></div>
      <div className="page">
        {head(<PlayProps mine={mine} name={name} />)}
        {done ? <End mine={mine} player={name} /> : (
          <div className="resume">
            {now ? <><div><small>{fresh ? L("첫 퀘스트", "First quest") : now.status === "다시 도전" ? L("다시 풀 퀘스트", "Quest to retry") : L("이어서 풀 퀘스트", "Up next")}</small><b>{now.title}</b></div><button type="button" className="btn primary" onClick={() => show(now.id)}>{fresh ? L("시작하기", "Start") : L("이어서 풀기", "Continue")}</button></>
              : <div><small>{L("선배 확인을 기다리는 중", "Waiting for your mentor")}</small><b>{L(`${waiting}개를 확인하면 이어서 풀 수 있어요`, `You can continue once ${count(waiting, "quest")} ${waiting === 1 ? "is" : "are"} checked`)}</b></div>}
          </div>
        )}
        <QuestDb quests={mine} onOpen={show} selected={open ? play.q?.id : null} />
        <p className="fine other-device"><button type="button" className="link" onClick={() => void copy(`${location.origin}/#h-${room.id}.${ticket(room.id) ?? ""}`)}>{L("다른 기기에서 이어 풀기", "Continue on another device")}</button> <span role="status">{msg && `${msg} ${L("내 답을 볼 수 있는 링크이니 나만 쓰세요.", "This link opens your answers, so keep it to yourself.")}`}</span></p>
      </div>
      {open && play.q && <Peek label={play.q.title} at={{ i, n: mine.length }} onMove={s => { const q = mine[i + s]; if (q) play.select(q.id) }} onClose={() => setOpen(false)}><QuestPage play={play} store={store} asPage /></Peek>}
    </>
  )
}

function Gate({ room, onStarted }: { room: Room; onStarted(): Promise<void> }) {
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function go() {
    if (!name.trim() || busy) return
    setBusy(true); setError(null)
    try { keepTicket(room.id, (await api.start(room.id, name.trim())).token); await onStarted() } catch (e) { setError((e as Fail).message) }
    setBusy(false)
  }
  return (
    <section className="gate">
      <h2>{L("풀면서 배우는 인수인계예요", "A handover you learn by playing")}</h2>
      <ul className="how">
        <li><Ico n="flag" /><span>{L("퀘스트를 하나씩 풀어요. 가입은 필요 없어요.", "Solve the quests one at a time. No sign-up needed.")}</span></li>
        <li><Ico n="star" /><span>{L("틀려도 괜찮아요. 점수는 깎이지 않고, 막히면 힌트가 있어요.", "It’s fine to get things wrong. You never lose points, and there are hints when you’re stuck.")}</span></li>
        <li><Ico n="book" /><span>{L("매뉴얼은 언제든 펼쳐 봐도 돼요.", "You can open the manual any time.")}</span></li>
      </ul>
      <div className="row"><input id="name" type="text" maxLength={20} autoComplete="name" aria-label={L("이름", "Name")} placeholder={L("이름을 적어 주세요", "Enter your name")} value={name} onChange={e => setName(e.target.value)} onKeyDown={onEnter(go)} />
        <button type="button" className="btn primary" disabled={!name.trim() || busy} onClick={go}>{busy ? L("준비하는 중", "Getting ready") : L("시작하기", "Start")}</button></div>
      {error && <p className="callout red" role="alert">{error}</p>}
      <p className="fine">{L("이름, 진도, 낸 답은 선배의 노션에 저장되고 선배가 볼 수 있어요. 남긴 노하우는 함께 푸는 사람에게도 보여요.", "Your name, progress and answers are saved in your mentor’s Notion, where they can see them. Lessons you leave are visible to other newcomers too.")}</p>
    </section>
  )
}

function Invite({ room, fresh }: { room: Room; fresh: boolean }) {
  const [msg, copy] = useCopy()
  const link = `${location.origin}/#h-${room.id}`
  const text = L(`${room.role} 인수인계를 퀘스트로 만들었어요. 링크를 열고 이름만 적으면 시작돼요. 틀려도 되는 곳이니 편하게 풀어 보세요.\n${link}`, `I turned the ${room.role} handover into quests. Open the link and enter your name to start. It’s a safe place to get things wrong.\n${link}`)
  return (
    <section className={`callout ${fresh ? "blue" : "gray"} invite-box`}>
      <b>{fresh ? L("이제 후임자에게 링크를 보내 주세요", "Now send the link to your newcomer") : L("후임자 초대 링크", "Invite link")}</b>
      <p className="quote">{link}</p>
      <div className="actions"><button type="button" className="btn primary" onClick={() => void copy(text)}>{L("초대 메시지 복사", "Copy invitation")}</button>{room.senior?.hubUrl.startsWith("https://") && <a className="btn" href={room.senior.hubUrl} target="_blank" rel="noreferrer">{L("노션에서 보기", "Open in Notion")}</a>}<span className="fine" role="status">{msg}</span></div>
      <p className="fine">{L("링크를 가진 사람은 누구나 매뉴얼을 보고 참가할 수 있어요. 정답은 보이지 않아요.", "Anyone with the link can read the manual and join. They can’t see the answers.")}</p>
    </section>
  )
}

function Lessons({ room, store }: { room: Room; store: Store }) {
  const rows = [...room.logs].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <section>
      <LogLine onSave={line => store.log(line, "")} />
      {rows.length ? <table className="db"><thead><tr><th>{L("배운 것", "Lesson")}</th><th>{L("남긴 사람", "From")}</th><th>{L("날짜", "Date")}</th></tr></thead><tbody>{rows.map(l => <tr key={l.id}><td>{l.line}</td><td>{l.who}</td><td>{l.date}</td></tr>)}</tbody></table>
        : <p className="dim">{L("아직 없어요. 한 줄씩 쌓아 두면 다음 인수인계 자료가 돼요.", "Nothing yet. Each line you add becomes material for the next handover.")}</p>}
    </section>
  )
}

function Manage({ room, onGone }: { room: Room; onGone(): void }) {
  const [sure, setSure] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 6000); return () => clearTimeout(t) }, [sure])
  return (
    <div className="manage">
      <p className="fine">{L("문제와 정답은 노션의 ‘🔑 선배용 › 채점 기준’에서 고쳐 주세요. 이미 시작한 사람의 문제는 바뀌지 않아요.", "Edit questions and answers in Notion, under “🔑 선배용 › 채점 기준”. People who have already started keep the old questions.")}</p>
      <div className="actions"><button type="button" className={`btn quiet${sure ? " danger" : ""}`} onClick={async () => { if (!sure) { setSure(true); return } const fail = await tell(api.close(room.id)); if (fail) setError(fail); else onGone() }}><Ico n="trash" />{sure ? L("한 번 더 누르면 링크가 닫혀요. 노션의 내용은 남아요", "Press again to close the link. Notion content stays") : L("링크 닫기", "Close the link")}</button></div>
      {error && <p className="callout red" role="alert">{error}</p>}
    </div>
  )
}
