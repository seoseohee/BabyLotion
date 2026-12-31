import { useEffect, useMemo, useState } from "react"
import { LogLine, Notice, Tabs } from "../App"
import { Ico, onEnter, Prop, Tag } from "../bits"
import { count, L, lang, useLang } from "../i18n"
import { QuestMap } from "../Map"
import { End, PlayProps, QuestPage, usePlay } from "../Quest"
import { needsSenior, progress, withUnlocked, type Quest } from "../rules"
import { Senior } from "../Senior"
import type { Store } from "../store"
import { askBot, judge } from "./ai"
import { Peek, QuestDb } from "./Board"
import { Editor } from "./Create"
import { read, toKeys, toQuests, write, type Data } from "./data"
import { notionError, saveToNotion } from "./notionLink"
import type { Handover, Pack } from "./types"

export const Notebook = ({ size = 58 }: { size?: number }) => (
  <svg className="notebook" viewBox="0 0 64 68" width={size} height={(size * 68) / 64} aria-hidden="true" stroke="#37352f" strokeWidth={size < 30 ? 4 : 2} strokeLinejoin="round" strokeLinecap="round">
    <path d="M12 4h38a6 6 0 0 1 6 6v48a6 6 0 0 1-6 6H12z" fill="#fff" /><path d="M12 4h8v60h-8z" fill="#b9dcff" />
    <path d="M6 16h11M6 28h11M6 40h11M6 52h11" fill="none" /><path d="M32 40V18h14l-4 5 4 5H32" fill="#b9dcff" /><path d="M28 48h20" fill="none" />
  </svg>
)

type Tab = "watch" | "play" | "manual" | "log"

export function HandoverPage({ h: base, data, onGone, onNext }: { h: Handover; data: Data; onGone(): void; onNext(h: Handover): void }) {
  const { env } = data
  const now = useLang()
  // h는 지금 언어로 보여줄 내용, base는 저장된 원문. 고치고 저장할 때는 언제나 base를 쓴다.
  const h = useMemo(() => data.view(base), [data, base, now])
  const senior = !!h.sample || (!!env.uid && env.uid === h.senior.id) || data.phase === "none"
  const { list, me, remote } = data.playsOf(h)
  const [tab, setTab] = useState<Tab | null>(null)
  const at = tab ?? (senior && !h.sample && !me ? "watch" : "play")
  const team = useMemo(() => list.flatMap(p => withUnlocked(toQuests(h, p, true))), [list, h])
  const mine = useMemo(() => (me ? withUnlocked(toQuests(h, me, remote)) : []), [me, h, remote])
  const keys = useMemo(() => toKeys(h), [h])
  const waiting = team.filter(q => needsSenior(q.status)).length
  const ai = env.ai

  const store: Store = {
    state: "ready",
    quests: at === "watch" ? team : mine,
    keys,
    viewer: { id: h.sample ? "me" : (env.uid ?? "me"), name: me?.name ?? "" },
    canLog: h.sample || (remote && !!me),
    save: (q, patch) => data.savePlay(h, q.id, patch),
    log: (line, who) => data.addLog(h, line, who),
    selfCheck: h.approval === "자동" || !remote,
    ...(ai ? { judge: (q, k, input) => data.withAi(() => judge(ai, h, q, k, input)), ask: (q, text) => data.withAi(() => askBot(ai, h, q, text)) } : {}),
  }
  const name = mine[0]?.player ?? me?.name ?? ""
  const tabs: [Tab, string, number?][] = [
    ["play", senior && !h.sample ? L("직접 풀어 보기", "Play it yourself") : L("퀘스트", "Quests")],
    ["manual", L("매뉴얼", "Manual")],
    ...(remote || h.sample ? [["log", L("노하우", "Lessons")] as [Tab, string]] : []),
    ...(senior ? [["watch", h.sample ? L("선배 화면", "Mentor view") : L("진행 확인", "Progress"), waiting] as [Tab, string, number]] : []),
  ]
  if (senior && !h.sample) tabs.unshift(tabs.pop()!)

  const head = (props: React.ReactNode) => (
    <div className="page-head">
      <span className="page-icon"><Notebook /></span>
      <h1>{h.role}</h1>
      <dl className="props">
        <Prop icon="edit" name={L("선배", "Mentor")}>{h.senior.name || <span className="dim">{L("적지 않음", "Not given")}</span>}{h.approval === "자동" && <Tag>{L("확인 없이 진행", "No review")}</Tag>}</Prop>
        {props}
      </dl>
      <Translation base={base} data={data} />
      <Tabs<Tab> value={at} onChange={setTab} items={tabs} />
    </div>
  )
  if (at === "play" && me) return <Player key={me.pid + h.id} h={h} store={store} mine={mine} name={name} head={head} local={!remote} data={data} />
  return (
    <>
      <div className="cover"><QuestMap quests={mine.length ? mine : preview(h)} current={mine.length ? undefined : null} /></div>
      <div className="page">
        {head(mine.length && at !== "watch" ? <PlayProps mine={mine} name={name} /> : <Prop icon="list" name={L("퀘스트", "Quests")}>{L(`${h.quests.length}개, 모두 ${h.quests.reduce((n, q) => n + q.xp, 0)} XP`, `${h.quests.length} (${h.quests.reduce((n, q) => n + q.xp, 0)} XP in total)`)}</Prop>)}
        {at === "play" && <Gate h={h} onStart={n => data.start(h, n)} />}
        {at === "manual" && <Manual h={h} data={data} senior={senior && !h.sample} />}
        {at === "log" && <Log h={h} data={data} name={name || h.senior.name || L("선배", "Mentor")} onNext={ai ? () => onNext(h) : undefined} />}
        {at === "watch" && <>{!h.sample && <Invite h={h} fresh={list.length === 0} />}<Senior store={store} players={[...new Set(team.map(q => q.player))]} />{!h.sample && <Manage h={base} data={data} started={list.length > 0} onGone={onGone} />}</>}
      </div>
    </>
  )
}
const preview = (h: Handover): Quest[] => toQuests(h, { hid: h.id, pid: "-", name: "", states: {}, startedOn: "" }, false)

function Player({ h, store, mine, name, head, local, data }: { h: Handover; store: Store; mine: Quest[]; name: string; head(p: React.ReactNode): React.ReactNode; local: boolean; data: Data }) {
  const play = usePlay(store, mine)
  const [open, setOpen] = useState(false)
  const show = (id: string) => { play.select(id); setOpen(true) }
  const now = play.current
  const waiting = mine.filter(q => needsSenior(q.status)).length
  const i = mine.findIndex(q => q.id === play.q?.id)
  const done = progress(mine).done
  const fresh = !mine.some(q => q.status === "통과" || q.tries > 0)
  return (
    <>
      <div className="cover"><QuestMap quests={mine} selected={open ? play.q?.id : null} current={now?.id} onSelect={show} /></div>
      <div className="page">
        {head(<PlayProps mine={mine} name={name} />)}
        {h.sample && <p className="callout gray demo"><span>{L("지어낸 자료로 만든 예시예요. 푼 내용은 저장되지 않아요.", "This is a sample made from fictional material. Your answers aren’t saved.")}</span><button type="button" className="link" onClick={data.resetSample}>{L("처음부터", "Restart")}</button></p>}
        {done ? <End mine={mine} player={name}>{local && <CopyResult h={h} mine={mine} name={name} />}</End> : (
          <div className="resume">
            {now ? <><div><small>{fresh ? L("첫 퀘스트", "First quest") : now.status === "다시 도전" ? L("다시 풀 퀘스트", "Quest to retry") : L("이어서 풀 퀘스트", "Up next")}</small><b>{now.title}</b></div><button type="button" className="btn primary" onClick={() => show(now.id)}>{fresh ? L("시작하기", "Start") : L("이어서 풀기", "Continue")}</button></>
              : <div><small>{L("선배 확인을 기다리는 중", "Waiting for your mentor")}</small><b>{L(`${waiting}개를 확인하면 이어서 풀 수 있어요`, `You can continue once ${count(waiting, "quest")} ${waiting === 1 ? "is" : "are"} checked`)}</b></div>}
          </div>
        )}
        <QuestDb quests={mine} onOpen={show} selected={open ? play.q?.id : null} />
      </div>
      {open && play.q && (
        <Peek label={play.q.title} at={{ i, n: mine.length }} onMove={s => { const q = mine[i + s]; if (q) play.select(q.id) }} onClose={() => setOpen(false)}>
          <QuestPage play={play} store={store} asPage />
        </Peek>
      )}
    </>
  )
}

/** 고른 언어와 원문의 언어가 다를 때. 한 번 번역해 두면 함께 보는 사람 모두에게 보인다. */
function Translation({ base, data }: { base: Handover; data: Data }) {
  if (base.sample || (base.lang ?? "ko") === lang()) return null
  if (data.isTranslated(base)) return <p className="fine tr-note">{L("Claude가 옮긴 번역이에요. 원문은 ENG를 누르면 볼 수 있어요.", "Translated by Claude. Press KOR to see the original.")}</p>
  const job = data.trJobs[base.id]
  const ai = !!data.env.ai
  return (
    <div className="callout gray next tr">
      <div><b>{L("이 인수인계는 영어로 쓰여 있어요", "This handover is written in Korean")}</b>
        <p role="status">{job?.busy ? L("번역하고 있어요. 1분쯤 걸려요.", "Translating. This takes about a minute.") : ai ? L("Claude가 한 번 번역해 두면 함께 보는 사람도 한국어로 볼 수 있어요.", "Once Claude translates it, everyone on this page can read it in English.") : L("Claude를 쓸 수 있는 사람이 번역해 두면 여기서도 한국어로 볼 수 있어요.", "Once someone with Claude access translates it, you’ll see it in English here too.")}</p>
        {job?.error && <p className="bad" role="alert">{job.error}</p>}</div>
      {ai && (job?.busy ? <button type="button" className="btn" onClick={() => data.stopTranslate(base)}>{L("멈추기", "Stop")}</button>
        : <button type="button" className="btn" onClick={() => data.translate(base)}><Ico n="spark" />{L("한국어로 번역하기", "Translate to English")}</button>)}
    </div>
  )
}

/** 후임자가 처음 만나는 화면. 이름만 적으면 시작한다. */
function Gate({ h, onStart }: { h: Handover; onStart(name: string): Promise<void> }) {
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const go = async () => { if (name.trim() && !busy) { setBusy(true); await onStart(name.trim()); setBusy(false) } }
  return (
    <section className="gate">
      <h2>{L("풀면서 배우는 인수인계예요", "A handover you learn by playing")}</h2>
      <ul className="how">
        <li><Ico n="flag" /><span>{L("퀘스트를 하나씩 풀어요. 첫 문제는 금방 끝나요.", "Solve the quests one at a time. The first one is quick.")}</span></li>
        <li><Ico n="star" /><span>{L("틀려도 괜찮아요. 점수는 깎이지 않고, 막히면 힌트가 있어요.", "It’s fine to get things wrong. You never lose points, and there are hints when you’re stuck.")}</span></li>
        <li><Ico n="book" /><span>{L("매뉴얼은 언제든 펼쳐 봐도 돼요.", "You can open the manual any time.")}</span></li>
      </ul>
      <div className="row"><input id="name" type="text" maxLength={20} autoComplete="name" aria-label={L("이름", "Name")} placeholder={L("이름을 적어 주세요", "Enter your name")} value={name} onChange={e => setName(e.target.value)} onKeyDown={onEnter(go)} />
        <button type="button" className="btn primary" disabled={!name.trim() || busy} onClick={go}>{L("시작하기", "Start")}</button></div>
      {h.approval === "선배" && <p className="fine">{L(`이름과 진도, 낸 답은 ${h.senior.name || "선배"} 님과 이 페이지를 함께 보는 사람에게 보여요.`, `Your name, progress and answers are visible to ${h.senior.name || "your mentor"} and anyone else who can open this page.`)}</p>}
    </section>
  )
}

function useCopy(): [string, (t: string) => void] {
  const [msg, setMsg] = useState("")
  return [msg, t => { navigator.clipboard.writeText(t).then(() => setMsg(L("복사했어요.", "Copied.")), () => setMsg(L("복사하지 못했어요. 글을 직접 선택해서 복사해 주세요.", "Couldn’t copy. Select the text and copy it yourself."))) }]
}

function CopyResult({ h, mine, name }: { h: Handover; mine: Quest[]; name: string }) {
  const [msg, copy] = useCopy()
  const p = progress(mine)
  const text = [
    L(`${name}: ${h.role} 인수인계를 마쳤어요. (${p.passed}/${p.count} 통과)`, `${name} finished the ${h.role} handover. (${p.passed}/${p.count} passed)`),
    ...mine.map(q => `\n${q.no}. ${q.title}${q.tries ? ` (${L(`${q.tries}번 다시 풀었어요`, count(q.tries, "retry", "retries"))})` : ""}\n${q.myAnswer}`),
  ].join("\n")
  return <><p>{L("선배에게 결과를 보내 주세요. 지금 푼 내용은 이 브라우저에만 저장되어 있어요.", "Send your results to your mentor. Your answers are only saved in this browser.")}</p><button type="button" className="btn" onClick={() => copy(text)}>{L("결과 복사하기", "Copy results")}</button><span className="fine" role="status"> {msg}</span></>
}

function Invite({ h, fresh }: { h: Handover; fresh: boolean }) {
  const [open, setOpen] = useState(fresh && !read(`bl-inv-${h.id}`))
  const [msg, copy] = useCopy()
  const text = L(`${h.role} 인수인계를 퀘스트로 만들었어요. 링크를 열고 이름을 적으면 바로 시작돼요. 틀려도 되는 곳이니 편하게 풀어 보고, 막히면 힌트를 눌러 주세요.`, `I turned the ${h.role} handover into quests. Open the link, enter your name and you’re off. It’s a safe place to get things wrong, so take your time and use the hints if you get stuck.`)
  if (!open) return <button type="button" className="btn invite" onClick={() => setOpen(true)}><Ico n="link" />{L("후임자 초대하는 방법", "How to invite a newcomer")}</button>
  return (
    <section className="callout blue invite-box">
      <b>{L("후임자를 초대하세요", "Invite a newcomer")}</b>
      <ol>
        <li>{L(<>이 화면 위쪽의 공유 버튼을 눌러 후임자의 이메일을 추가해요. 진도를 함께 보려면 권한을 <b>편집자</b>로 골라 주세요.</>, <>Press Share at the top of this page and add the newcomer’s email. To see their progress, set their access to <b>Editor</b>.</>)}</li>
        <li>{L("같은 메뉴에서 링크를 복사해 아래 메시지와 함께 보내요.", "Copy the link from the same menu and send it with the message below.")}</li>
        <li>{L("후임자의 계정에서 Claude 채점이 안 되면 답이 이 화면의 ‘확인할 것’으로 와요. 그때는 ‘Claude 의견 보기’를 눌러 확인하면 돼요.", "If Claude can’t check answers on the newcomer’s account, they come to “To review” on this page. Press “Ask Claude” there to get a second opinion.")}</li>
      </ol>
      <p className="quote">{text}</p>
      <div className="actions"><button type="button" className="btn primary" onClick={() => copy(text)}>{L("메시지 복사", "Copy message")}</button><button type="button" className="btn" onClick={() => { write(`bl-inv-${h.id}`, 1); setOpen(false) }}>{L("접기", "Hide")}</button><span className="fine" role="status">{msg}</span></div>
      <p className="fine">{L("이 페이지를 볼 수 있는 사람은 매뉴얼과 정답도 볼 수 있어요. ‘링크가 있는 모든 사용자’보다 이메일 초대를 권해요. 후임자는 무료 Claude 계정이면 충분해요.", "Anyone who can open this page can also see the manual and the answers, so inviting by email is safer than sharing with everyone who has the link. A free Claude account is enough for newcomers.")}</p>
    </section>
  )
}

/** 매뉴얼 본문. 웹사이트에서도 쓴다. */
export const ManualText = ({ manual }: { manual: Handover["manual"] }) => (
  <>
    {manual.map((m, k) => (
      <div key={k}><h2>{m.title}</h2>{m.body.split("\n").filter(l => l.trim()).map((l, i) => {
        const n = l.match(/^\s*(\d+)[.)]\s+(.*)/), b = l.match(/^\s*[-•*]\s+(.*)/)
        return n ? <p className="li" key={i}><span>{n[1]}.</span>{n[2]}</p> : b ? <p className="li" key={i}><span>•</span>{b[1]}</p> : <p key={i}>{l}</p>
      })}{m.source && <small>{L("출처", "Source")}: {m.source}</small>}</div>
    ))}
  </>
)

function Manual({ h, data, senior }: { h: Handover; data: Data; senior: boolean }) {
  const [state, setState] = useState<{ busy: boolean; msg: string; url: string | null }>({ busy: false, msg: "", url: null })
  const mcp = data.env.mcp
  async function copyToNotion() {
    if (!mcp) return
    setState({ busy: true, msg: "", url: null })
    try { const url = await saveToNotion(mcp, h); setState({ busy: false, msg: L("노션에 새 페이지 두 개를 만들었어요. 정답 페이지는 선배만 보세요.", "Created two new pages in Notion. Keep the answers page to yourself."), url }) } catch (e) { setState({ busy: false, msg: notionError(e), url: null }) }
  }
  return (
    <section className="manual">
      <ManualText manual={h.manual} />
      {h.gaps.length > 0 && <div><h2>{L("아직 모르는 것", "Still unknown")}</h2><ul className="ticks">{h.gaps.map(g => <li key={g}><i />{g}</li>)}</ul></div>}
      {senior && mcp && <div className="actions"><button type="button" className="btn" disabled={state.busy} onClick={copyToNotion}>{state.busy ? L("노션에 만드는 중", "Creating in Notion") : L("내 노션에 복사본 만들기", "Copy to my Notion")}</button>{state.url && <a href={state.url} target="_blank" rel="noreferrer">{L("노션에서 열기", "Open in Notion")}</a>}</div>}
      {state.msg && <p className="fine" role="status">{state.msg}</p>}
    </section>
  )
}

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(L("ko-KR", "en-US"), { month: L("long", "short"), day: "numeric" })

function Log({ h, data, name, onNext }: { h: Handover; data: Data; name: string; onNext?: () => void }) {
  const rows = data.logs.filter(l => l.hid === h.id).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <section>
      <LogLine onSave={line => data.addLog(h, line, name)} />
      {rows.length ? (
        <table className="db"><thead><tr><th>{L("배운 것", "Lesson")}</th><th>{L("남긴 사람", "From")}</th><th>{L("날짜", "Date")}</th></tr></thead><tbody>{rows.map(l => <tr key={l.id}><td>{l.line}</td><td>{l.who}</td><td>{day(l.date)}</td></tr>)}</tbody></table>
      ) : <p className="dim">{L("아직 없어요. 한 줄씩 쌓아 두면 다음 인수인계 자료가 돼요.", "Nothing yet. Each line you add becomes material for the next handover.")}</p>}
      {onNext && rows.length > 0 && <div className="callout gray next"><div><b>{L("이제 내가 넘겨줄 차례라면", "Your turn to hand over?")}</b><p>{L(`매뉴얼과 여기 쌓인 ${rows.length}줄을 자료로 넣어 다음 인수인계를 만들어요.`, `Use the manual and the ${count(rows.length, "lesson")} here as material for the next handover.`)}</p></div><button type="button" className="btn" onClick={onNext}><Ico n="loop" />{L("다음 인수인계 만들기", "Create the next handover")}</button></div>}
    </section>
  )
}

function Manage({ h, data, started, onGone }: { h: Handover; data: Data; started: boolean; onGone(): void }) {
  const [edit, setEdit] = useState<Pack | null>(null)
  const [sure, setSure] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 6000); return () => clearTimeout(t) }, [sure])
  if (edit)
    return (
      <section className="manage">
        <h2>{L("내용 고치기", "Edit content")}</h2>
        <p className="lead">{started ? L("이미 푼 사람이 있어서 퀘스트 개수는 바꿀 수 없어요. 고친 내용은 바로 반영돼요.", "Someone has already started, so the number of quests can’t change. Your edits apply right away.") : L("저장하면 바로 반영돼요.", "Changes apply as soon as you save.")}</p>
        <Editor pack={edit} onChange={setEdit} locked={started} />
        <div className="actions sticky"><button type="button" className="btn primary" onClick={async () => { const fail = await data.saveHandover({ ...h, ...edit, rev: (h.rev ?? 0) + 1 }); setMsg(fail ?? L("저장했어요.", "Saved.")); if (!fail) setEdit(null) }}>{L("저장", "Save")}</button><button type="button" className="btn" onClick={() => setEdit(null)}>{L("취소", "Cancel")}</button></div>
        {msg && <p className="fine" role="status">{msg}</p>}
      </section>
    )
  return (
    <div className="manage actions">
      <button type="button" className="btn" onClick={() => { setMsg(null); setEdit({ role: h.role, manual: h.manual, quests: h.quests, gaps: h.gaps }) }}><Ico n="edit" />{L("내용 고치기", "Edit content")}</button>
      <button type="button" className={`btn quiet${sure ? " danger" : ""}`} onClick={async () => { if (!sure) { setSure(true); return } const fail = await data.removeHandover(h); if (fail) setMsg(fail); else onGone() }}><Ico n="trash" />{sure ? L("한 번 더 누르면 진도까지 모두 지워져요", "Press again to delete everything, including progress") : L("지우기", "Delete")}</button>
      {msg && <span className="fine" role="status">{msg}</span>}
    </div>
  )
}
export { Notice }
