import { useEffect, useRef, useState } from "react"
import { Ico, KindTag, onEnter, Prop, StatusTag, Tag } from "./bits"
import { count, L, whenName } from "./i18n"
import { QuestMap } from "./Map"
import { Mascot, type Mood } from "./Mascot"
import {
  afterSubmit, grade, isOpen, localToday, MAX_TRIES, needsSenior, passPatch, progress, splitOrder, toUnlock,
  type Key, type Kind, type Quest, type Verdict,
} from "./rules"
import type { Store } from "./store"

type Talk = { who: "bot" | "me"; text: string }
type Result = { id: string; verdict: Verdict }
/** 스스로 확인하기: 답을 낸 뒤 기준과 비교해 본다. */
type SelfCheck = { id: string; input: string }

/** 한 사람의 퀘스트 전체. 지도, 지금 풀 퀘스트, 수료 화면까지. */
export function usePlay(store: Store, mine: Quest[]) {
  const [picked, setPicked] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [hints, setHints] = useState<Record<string, number>>({})
  const [talk, setTalk] = useState<Record<string, Talk[]>>({})
  const [check, setCheck] = useState<SelfCheck | null>(null)
  const [busy, setBusy] = useState<"" | "save" | "judge" | "ask">("")
  const [error, setError] = useState<string | null>(null)
  const current = mine.find(q => isOpen(q.status)) ?? null
  const q = mine.find(x => x.id === picked) ?? current ?? mine.find(x => needsSenior(x.status)) ?? mine[mine.length - 1] ?? null
  const key = q ? store.keys?.get(q.no) : undefined
  const res = q && result?.id === q.id ? result : null
  const done = progress(mine).done
  const showEnd = done && (picked === null || (!!res && !!q && q.kind === "보스"))

  const say = (id: string, ...t: Talk[]) => setTalk(m => ({ ...m, [id]: [...(m[id] ?? []), ...t] }))
  const select = (id: string) => { setPicked(id); setResult(null); setError(null); setCheck(null) }

  async function commit(target: Quest, verdict: Verdict, input: string) {
    setBusy("save")
    const patch = afterSubmit(target, verdict, input, localToday())
    const fail = await store.save(target, patch)
    if (fail) setError(fail)
    else {
      setPicked(target.id)
      setResult({ id: target.id, verdict })
      setCheck(null)
      const next = toUnlock(mine.map(x => (x.id === target.id ? { ...x, ...patch } : x)))
      // 이 저장이 실패해도 화면은 다음 퀘스트를 열어 보여주고, 풀 때 상태가 바로잡힌다.
      if (next) await store.save(next, { status: "도전 가능" })
    }
    setBusy("")
  }
  async function submit(input: string) {
    if (busy || !q) return
    setError(null)
    if (store.submit) {
      setBusy("save")
      const r = await store.submit(q, input)
      if (typeof r === "string") setError(r)
      else { setPicked(q.id); setResult({ id: q.id, verdict: r.verdict }) }
      setBusy("")
      return
    }
    let verdict = grade(q, key, input)
    if (verdict === "ask" && store.judge) {
      setBusy("judge")
      try {
        const j = await store.judge(q, key, input)
        verdict = j.verdict
        if (j.say) say(q.id, { who: "bot", text: j.say })
      } catch (e) {
        // 채점이 안 되면 답을 잃지 않게 선배에게 보내거나 스스로 확인하게 한다.
        if (!store.selfCheck) say(q.id, { who: "bot", text: `${String(e)} ${L("답은 선배에게 보내 둘게요.", "I’ll send your answer to your mentor instead.")}` })
      }
    }
    if (verdict === "ask" && store.selfCheck) { setBusy(""); setCheck({ id: q.id, input }); return }
    await commit(q, verdict, input)
  }
  async function ask(text: string) {
    if (!q || !store.ask || busy) return
    const id = q.id
    say(id, { who: "me", text })
    setBusy("ask")
    try { say(id, { who: "bot", text: await store.ask(q, text) }) } catch (e) { say(id, { who: "bot", text: String(e) }) }
    setBusy("")
  }
  const shown = q ? Math.min(key?.hints.length ?? 0, Math.max(hints[q.id] ?? 0, isOpen(q.status) ? q.tries : 0)) : 0
  const next = q && mine.find(x => isOpen(x.status) && x.id !== q.id)
  return {
    q, key, res, current, showEnd, busy, error, submit, select, waiting: store.waiting,
    ask: store.ask ? ask : undefined,
    talk: q ? (talk[q.id] ?? []) : [],
    hintText: key?.hints.slice(0, shown) ?? [],
    onHint: q && isOpen(q.status) && shown < (key?.hints.length ?? 0) ? () => setHints(h => ({ ...h, [q.id]: shown + 1 })) : undefined,
    onNext: next ? () => select(next.id) : undefined,
    check: check && q && check.id === q.id ? check : null,
    onSelfCheck: (ok: boolean) => q && check && commit(q, ok ? "pass" : "fail", check.input),
  }
}
type Play = ReturnType<typeof usePlay>

export const Cover = ({ play, mine }: { play: Play; mine: Quest[] }) => (
  <QuestMap quests={mine} selected={play.showEnd ? null : play.q?.id} current={play.current?.id} onSelect={play.select} />
)

/** asPage: 노션 페이지처럼 제목 아래에 속성을 줄로 보여준다. */
export function QuestPage({ play, store, asPage }: { play: Play; store: Store; asPage?: boolean }) {
  const { q, key: info, res, busy, error, check } = play
  if (!q) return null
  const open = isOpen(q.status)
  const passed = q.status === "통과"
  const reveal = passed || (open && q.tries >= MAX_TRIES && q.seniors.length === 0)
  return (
    <article className="quest" key={q.id}>
      <h2>{q.title}</h2>
      {asPage ? (
        <dl className="props">
          <Prop icon="clock" name={L("상태", "Status")}><StatusTag s={q.status} /></Prop>
          <Prop icon="list" name={L("유형", "Type")}><KindTag k={q.kind} /></Prop>
          {q.when && <Prop icon="calendar" name={L("시기", "When")}><Tag>{whenName(q.when)}</Tag></Prop>}
          <Prop icon="star" name="XP">{passed ? L(`${q.earned || q.xp} 얻음`, `${q.earned || q.xp} earned`) : q.xp}{q.tries > 0 && <span className="dim">{L(`${q.tries}번 다시 풀었어요`, count(q.tries, "retry", "retries"))}</span>}</Prop>
        </dl>
      ) : <div className="tags">
        <StatusTag s={q.status} />
        <KindTag k={q.kind} />
        {q.when && <Tag>{whenName(q.when)}</Tag>}
        <span className="xp-note">{passed ? L(`${q.earned || q.xp} XP 얻음`, `${q.earned || q.xp} XP earned`) : L(`통과하면 ${q.xp} XP`, `${q.xp} XP if you pass`)}</span>
      </div>}
      {q.status === "잠김" ? (
        <p className="mission dim">{q.kind === "보스" ? L("앞의 퀘스트를 모두 통과하면 열려요.", "Opens once you pass every quest before it.") : L("앞의 퀘스트를 풀면 열려요.", "Opens once you finish the quest before it.")}</p>
      ) : (
        <>
          <p className="mission">{q.mission}</p>
          {(q.kind === "실전" || q.kind === "보스") && !!info?.criteria.length && !check && (
            <div className="block"><h3>{L("이러면 통과예요", "You pass if")}</h3><ul className="ticks">{info.criteria.map(c => <li key={c}><i className={passed ? "on" : ""}>{passed && <Ico n="check" size={13} />}</i>{c}</li>)}</ul></div>
          )}
          {q.note && !passed && <div className="callout yellow"><b>{L("선배 메모", "Note from your mentor")}</b><p>{q.note}</p></div>}
          {open && !check && <Answer q={q} busy={busy} onSubmit={play.submit} onHint={play.onHint} />}
          {check && <Self q={q} info={info} input={check.input} busy={!!busy} onDone={play.onSelfCheck} />}
          {!open && q.myAnswer && (
            <div className="block"><h3>{L("내 답", "Your answer")}</h3>
              {q.kind === "순서 맞추기" ? <ol>{splitOrder(q.myAnswer).map(s => <li key={s}>{s}</li>)}</ol> : <p className="pre"><Linked text={q.myAnswer} openLink={store.openLink} /></p>}
            </div>
          )}
          {reveal && info?.explain && (
            <div className="callout green"><b>{L("왜 그럴까요", "Why")}</b><p>{info.explain}</p>{info.source && <small>{L("출처", "Source")}: {info.source}</small>}</div>
          )}
        </>
      )}
      {error && <p className="callout red" role="alert">{error}</p>}
      {!open && play.onNext && <button type="button" className="btn primary" onClick={play.onNext}>{L("다음 퀘스트로", "Next quest")}</button>}
      {store.openQuest && <button type="button" className="btn quiet" onClick={() => store.openQuest?.(q)}>{L("노션 페이지로 보기", "Open as Notion page")}</button>}
      <Comments play={play} q={q} />
      {passed && res && <Drops />}
    </article>
  )
}

function line(q: Quest, res: Result | null, hasBotReply: boolean, waiting?: string): [Mood, string] {
  switch (q.status) {
    case "통과": return ["happy", res ? L(`맞았어요! ${q.earned || q.xp} XP를 얻었어요.`, `Correct! You earned ${q.earned || q.xp} XP.`) : L("이미 통과한 퀘스트예요. 다시 읽어 봐도 좋아요.", "You’ve already passed this one. Feel free to read it again.")]
    case "잠김": return ["think", L("순서대로 풀면 여기까지 금방 와요.", "Take them in order and you’ll be here soon.")]
    case "선배 도움": return ["oops", L("여기는 선배가 도와줄 차례예요. 선배 화면에 올려 두었으니, 그동안 다음 퀘스트로 가도 돼요.", "It’s your mentor’s turn to help. I’ve passed this on to them, so go ahead with the next quest in the meantime.")]
    case "승인 대기": return ["think", waiting ?? L("제출했어요. 선배가 확인하면 통과예요.", "Submitted. You pass once your mentor approves it.")]
    case "제출함": return ["think", waiting ?? L("답을 저장했어요. 채점이 끝나면 결과가 여기에 나타나요.", "Your answer is saved. The result shows up here once it’s been checked.")]
    case "다시 도전":
      if (q.note) return ["oops", L("선배가 메모를 남겼어요. 읽고 다시 해 봐요.", "Your mentor left a note. Read it and try again.")]
      if (q.tries >= MAX_TRIES && !q.seniors.length) return ["oops", L("여기가 어렵죠. 위의 해설을 읽고 다시 답해 보세요.", "This one is tough. Read the explanation above and answer again.")]
      return ["oops", hasBotReply ? L("고쳐서 다시 내 봐요. 몇 번이든 괜찮아요.", "Fix it and send it again. Take as many tries as you need.") : L("아쉬워요. 힌트를 보고 한 번 더 해 봐요.", "Not quite. Check the hint and give it another go.")]
    default: return ["idle", L("틀려도 괜찮아요. XP는 깎이지 않아요.", "It’s fine to get it wrong. You never lose XP.")]
  }
}

/** 로션이가 노션 댓글처럼 말을 건다. */
function Comments({ play, q }: { play: Play; q: Quest }) {
  const [v, setV] = useState("")
  const [mood, text] = line(q, play.res, play.talk.some(t => t.who === "bot"), play.waiting)
  const send = () => { if (v.trim() && !play.busy) { void play.ask?.(v.trim()); setV("") } }
  const Bot = ({ children, m = "idle" }: { children: React.ReactNode; m?: Mood }) => (
    <div className="comment"><span className="avatar"><Mascot mood={m} size={22} /></span><div><b>{L("로션이", "Lotion")}</b><p>{children}</p></div></div>
  )
  return (
    <section className="comments" aria-label={L("로션이의 댓글", "Comments from Lotion")} aria-live="polite">
      {play.talk.map((t, i) => t.who === "bot" ? <Bot key={i}>{t.text}</Bot> : (
        <div className="comment" key={i}><span className="avatar me"><Ico n="person" size={15} /></span><div><b>{L("나", "You")}</b><p>{t.text}</p></div></div>
      ))}
      {isOpen(q.status) && play.hintText.map((h, i) => <Bot key={`h${i}`}><span className="hint-no">{L("힌트", "Hint")} {i + 1}</span>{h}</Bot>)}
      {play.busy === "ask" || play.busy === "judge" ? <Bot m="think">{play.busy === "judge" ? L("답을 읽고 있어요", "Reading your answer") : L("생각하고 있어요", "Thinking")}<span className="dots" /></Bot> : <Bot m={mood}>{text}</Bot>}
      {play.ask && q.status !== "잠김" && (
        <div className="reply">
          <input id="ask" type="text" maxLength={300} autoComplete="off" aria-label={L("로션이에게 물어보기", "Ask Lotion")} placeholder={L("로션이에게 물어보기", "Ask Lotion")} value={v} onChange={e => setV(e.target.value)} onKeyDown={onEnter(send)} />
          <button type="button" aria-label={L("보내기", "Send")} disabled={!v.trim() || !!play.busy} onClick={send}><Ico n="send" size={16} /></button>
        </div>
      )}
    </section>
  )
}

export const Drops = () => (
  <div className="drops" aria-hidden="true">
    {Array.from({ length: 12 }, (_, i) => (
      <svg key={i} viewBox="0 0 20 26" style={{ left: `${4 + i * 8}%`, animationDelay: `${((i * 37) % 50) * 10}ms` }}>
        <path d="M10 2C14 9 18 13 18 17a8 8 0 0 1-16 0c0-4 4-8 8-15z" />
      </svg>
    ))}
  </div>
)

export function Linked({ text, openLink }: { text: string; openLink?: (url: string) => void }) {
  return (
    <>
      {text.split(/(https:\/\/[^\s]+)/).map((s, i) =>
        s.startsWith("https://") ? (
          openLink ? <button type="button" key={i} className="link" onClick={() => openLink(s)}>{s}</button> : <a key={i} href={s} target="_blank" rel="noreferrer">{s}</a>
        ) : s,
      )}
    </>
  )
}

const holder = (k: Kind) => (k === "실전" || k === "보스" ? L("결과물을 그대로 적거나 링크를 붙여 주세요", "Write your work here or paste a link") : L("답을 적어 주세요", "Type your answer"))
function Answer({ q, busy, onSubmit, onHint }: { q: Quest; busy: string; onSubmit(v: string): void; onHint?: () => void }) {
  const [value, setValue] = useState("")
  const [order, setOrder] = useState<string[]>([])
  const wrong = q.status === "다시 도전" ? q.myAnswer : ""
  const isOrder = q.kind === "순서 맞추기" && q.choices.length > 1
  const isChoice = q.kind === "상황 선택" && q.choices.length > 1
  // 고르는 문제는 틀리면 비워서 새로 고르게 하고, 쓰는 문제는 고칠 수 있게 남겨 둔다.
  const seen = useRef(q.tries)
  useEffect(() => {
    if (seen.current !== q.tries) { seen.current = q.tries; setOrder([]); if (isChoice) setValue("") }
  }, [q.tries, isChoice])
  const ready = isOrder ? order.length === q.choices.length : value.trim() !== ""
  const send = () => ready && !busy && onSubmit(isOrder ? order.join("\n") : value.trim())
  return (
    <div className="answer">
      {isChoice && (
        <fieldset disabled={!!busy}>
          <legend className="sr">{L("보기", "Choices")}</legend>
          {q.choices.map((c, i) => (
            <label key={c} className={`choice${value === c ? " on" : ""}${wrong === c ? " wrong" : ""}`}>
              <input type="radio" name={`c-${q.id}`} id={`c-${q.id}-${i}`} checked={value === c} onChange={() => setValue(c)} />
              <i /><span>{c}</span>
            </label>
          ))}
        </fieldset>
      )}
      {isOrder && (
        <div className="order">
          <ol>
            {q.choices.map((_, i) => {
              const s = order[i]
              return <li key={i} className={s ? "" : "empty"}><span>{i + 1}</span>{s ? <button type="button" onClick={() => setOrder(o => o.filter(x => x !== s))}>{s}<Ico n="close" size={13} /></button> : <em>{i === order.length ? L("아래에서 골라 주세요", "Pick from below") : ""}</em>}</li>
            })}
          </ol>
          <div className="pool" aria-label={L("남은 단계", "Remaining steps")}>
            {q.choices.filter(c => !order.includes(c)).map(c => <button type="button" className="btn" key={c} onClick={() => setOrder(o => [...o, c])}>{c}</button>)}
          </div>
        </div>
      )}
      {!isChoice && !isOrder && (
        q.kind === "빈칸 채우기"
          ? <input id={`a-${q.id}`} type="text" maxLength={300} autoComplete="off" aria-label={L("내 답", "Your answer")} placeholder={holder(q.kind)} value={value} onChange={e => setValue(e.target.value)} onKeyDown={onEnter(send)} />
          : <textarea id={`a-${q.id}`} rows={5} maxLength={1900} aria-label={L("내 답", "Your answer")} placeholder={holder(q.kind)} value={value} onChange={e => setValue(e.target.value)} />
      )}
      <div className="actions">
        <button type="button" className="btn primary" disabled={!ready || !!busy} onClick={send}>{busy === "judge" ? L("채점하는 중", "Checking") : busy === "save" ? L("저장하는 중", "Saving") : L("제출", "Submit")}</button>
        {onHint && <button type="button" className="btn" disabled={!!busy} onClick={onHint}>{L("힌트 보기", "Show a hint")}</button>}
      </div>
    </div>
  )
}

/** 채점해 줄 사람도 Claude도 없는 참가자는 기준을 보고 스스로 판단한다. */
function Self({ q, info, input, busy, onDone }: { q: Quest; info: Key | undefined; input: string; busy: boolean; onDone(ok: boolean): void }) {
  const [on, setOn] = useState<string[]>([])
  const list = info?.criteria.length ? info.criteria : null
  return (
    <div className="answer">
      <div className="block"><h3>{L("내 답", "Your answer")}</h3><p className="pre">{input}</p></div>
      {list ? (
        <div className="block"><h3>{L("답을 다시 읽고 맞는 것에 표시해 보세요", "Read your answer again and tick what it covers")}</h3>
          {list.map((c, i) => (
            <label className="tick" key={c}><input type="checkbox" id={`s-${q.id}-${i}`} checked={on.includes(c)} onChange={() => setOn(o => (o.includes(c) ? o.filter(x => x !== c) : [...o, c]))} /><span>{c}</span></label>
          ))}
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy || on.length < list.length} onClick={() => onDone(true)}>{L("모두 맞아요", "It covers everything")}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => onDone(false)}>{L("더 고쳐 볼게요", "I’ll improve it")}</button>
          </div>
        </div>
      ) : (
        <div className="block"><h3>{L("기준 답", "Model answer")}</h3><p>{info?.answer || L("정해진 답이 없어요.", "There’s no set answer.")}</p>
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy} onClick={() => onDone(true)}>{L("같은 뜻이에요", "Mine means the same")}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => onDone(false)}>{L("달라요", "Mine is different")}</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function End({ mine, player, children }: { mine: Quest[]; player: string; children?: React.ReactNode }) {
  const p = progress(mine)
  const tries = mine.reduce((n, q) => n + q.tries, 0)
  return (
    <section className="end">
      <Mascot mood="happy" size={92} />
      <div>
        <h2>{L(`${player} 님, 인수인계를 마쳤어요`, `${player}, you finished the handover`)}</h2>
        <p>{L(
          `퀘스트 ${p.count}개를 모두 통과했어요. ${tries > 0 ? `여기서 ${tries}번 틀려 본 만큼 실전에서는 덜 틀릴 거예요.` : "한 번도 틀리지 않았네요."}`,
          `You passed all ${count(p.count, "quest")}. ${tries > 0 ? `You slipped ${count(tries, "time")} here, so you’ll slip less on the job.` : "And you never got one wrong."}`,
        )}</p>
        <p className="dim">{L("지도를 누르면 언제든 다시 볼 수 있어요.", "Tap the map to look back at any quest.")}</p>
        {children}
      </div>
      <Drops />
    </section>
  )
}

export const PlayProps = ({ mine, name }: { mine: Quest[]; name: React.ReactNode }) => {
  const p = progress(mine)
  return (
    <>
      <Prop icon="person" name={L("후임자", "Newcomer")}>{name}</Prop>
      <Prop icon="flag" name={L("진행", "Progress")}>
        <div className="bar" role="progressbar" aria-label={L("진행", "Progress")} aria-valuenow={p.passed} aria-valuemin={0} aria-valuemax={p.count}><i style={{ width: `${p.count ? (p.passed / p.count) * 100 : 0}%` }} /></div>
        <span>{p.passed}/{p.count} {L("통과", "passed")}</span>
      </Prop>
      <Prop icon="star" name={L("레벨", "Level")}><Tag tone="blue">Lv. {p.level}</Tag><span>{p.xp} XP</span></Prop>
    </>
  )
}
export { passPatch }
