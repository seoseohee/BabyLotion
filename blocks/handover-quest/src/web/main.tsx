import { useCallback, useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { Notice } from "../App"
import { Ico, LangToggle, Tag } from "../bits"
import { count, L, useLang } from "../i18n"
import { QuestMap } from "../Map"
import { Mascot } from "../Mascot"
import "../style.css"
import { Create, EMPTY, type Draft } from "./Create"
import { claude, newId, SAMPLE, SAMPLE_ID, toQuests, useData, type Data } from "./data"
import { HandoverPage, Notebook } from "./HandoverPage"
import type { Handover, Source } from "./types"

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX { interface IntrinsicElements { "claude-header": React.HTMLAttributes<HTMLElement> } }
}
const route = () => { try { return location.hash.slice(1) } catch { return "" } }

function Site({ start }: { start: { draft?: Draft } }) {
  const lang = useLang()
  const data = useData()
  const [id, setId] = useState(route)
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY, ...(start.draft ?? {}) }))
  const [menu, setMenu] = useState(false)
  const keep = useRef(draft)
  keep.current = draft
  useEffect(() => { claude?.hot?.snapshot?.(() => ({ draft: keep.current })) }, [])
  useEffect(() => { const f = () => setId(route()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f) }, [])
  useEffect(() => { document.documentElement.lang = lang; document.title = L("인수인계 퀘스트", "Handover Quest") }, [lang])
  const go = useCallback((to: string) => { setMenu(false); setId(to); try { location.hash = to } catch { /* 주소를 못 바꿔도 화면은 넘어간다 */ } document.querySelector(".main")?.scrollTo(0, 0) }, [])

  const h = id === SAMPLE_ID ? SAMPLE : data.handovers.find(x => x.id === id)
  // 초대받은 사람이 첫 화면에 떨어져도 헤매지 않게, 하나뿐이면 바로 연다.
  const only = data.handovers.length === 1 ? data.handovers[0]! : null
  const guest = data.env.known && !data.env.canEdit
  const jumped = useRef(id !== "")
  useEffect(() => { if (!id && only && guest && data.phase === "ready" && !jumped.current) { jumped.current = true; go(only.id) } }, [id, only, guest, data.phase, go])

  /** 덱의 고리: 쌓인 한 줄이 다음 인수인계의 자료가 된다. */
  const passOn = (from: Handover) => {
    const src = (name: string, text: string): Source => ({ id: newId(), name, text, hidden: 0 })
    const rows = data.logs.filter(l => l.hid === from.id).sort((a, b) => a.date.localeCompare(b.date))
    const add = [
      src(`${from.role} ${L("매뉴얼", "manual")}`, from.manual.map(m => `${m.title}\n${m.body}`).join("\n\n") + (from.gaps.length ? `\n\n${L("아직 모르는 것", "Still unknown")}\n${from.gaps.join("\n")}` : "")),
      src(L("그동안 배운 것 (매뉴얼보다 새로운 정보)", "Lessons learned (newer than the manual)"), rows.map(l => `${l.date} ${l.who}: ${l.line}`).join("\n")),
    ]
    setDraft(d => ({ ...EMPTY, text: d.step === "input" ? d.text : "", role: from.role, sources: add }))
    go("")
  }
  const pages = [...data.handovers].sort((a, b) => b.createdOn.localeCompare(a.createdOn))
  return (
    <div className={`frame${menu ? " menu-open" : ""}`}>
      <aside className="sidebar" aria-label={L("페이지 목록", "Pages")}>
        <button type="button" className="brand" onClick={() => go("")}><Mascot size={18} /><b>{L("인수인계 퀘스트", "Handover Quest")}</b></button>
        <button type="button" aria-current={!id ? "page" : undefined} onClick={() => go("")}><Ico n="home" />{L("홈", "Home")}</button>
        <button type="button" onClick={() => { setDraft(d => (d.step === "input" ? d : EMPTY)); go(""); setTimeout(() => document.getElementById("material")?.focus(), 50) }}><Ico n="plus" />{L("새 인수인계", "New handover")}</button>
        {pages.length > 0 && <><span className="side-label">{L("인수인계", "Handovers")}</span>{pages.map(p => <button type="button" key={p.id} aria-current={id === p.id ? "page" : undefined} onClick={() => go(p.id)}><Notebook size={17} /><span>{data.view(p).role}</span></button>)}</>}
        <span className="side-label">{L("예시", "Sample")}</span>
        <button type="button" aria-current={id === SAMPLE_ID ? "page" : undefined} onClick={() => go(SAMPLE_ID)}><Notebook size={17} /><span>{data.view(SAMPLE).role}</span></button>
      </aside>
      <div className="side-scrim" onClick={() => setMenu(false)} />
      <div className="main">
        <claude-header className="topbar">
          <button type="button" className="burger" aria-label={L("페이지 목록 열기", "Open page list")} aria-expanded={menu} onClick={() => setMenu(v => !v)}><Ico n="menu" /></button>
          <nav aria-label={L("위치", "Location")}>
            <button type="button" onClick={() => go("")}><Mascot size={15} /><span className={h ? "crumb" : ""}>{L("인수인계 퀘스트", "Handover Quest")}</span></button>
            {h && <><span aria-hidden="true">/</span><b><Notebook size={16} /><span>{data.view(h).role}</span></b></>}
          </nav>
          <LangToggle />
        </claude-header>
        <main className="app">
          {h ? <HandoverPage key={h.id} h={h} data={data} onGone={() => go("")} onNext={passOn} />
            : id ? <div className="page lone">{data.phase === "loading" ? <Notice mood="think" title={L("불러오고 있어요", "Loading")} /> : <Notice mood="oops" title={L("이 인수인계를 찾을 수 없어요", "Couldn’t find this handover")} body={L("지워졌거나, 아직 볼 권한이 없을 수 있어요. 보내 준 사람에게 이메일로 초대해 달라고 해 주세요.", "It may have been deleted, or you may not have access yet. Ask the person who sent it to invite you by email.")}><button type="button" className="btn" onClick={() => go("")}>{L("첫 화면으로", "Back to home")}</button></Notice>}</div>
              : <Home data={data} pages={pages} draft={draft} setDraft={setDraft} go={go} />}
        </main>
      </div>
    </div>
  )
}

const flow = (): [string, "purple" | "yellow" | "green", string][] => [
  [L("선배", "Mentor"), "yellow", L("자료를 정리하지 않은 채로 넣어요", "Drops in the material as it is, no tidying needed")],
  ["Claude", "purple", L("빈틈을 물어보고, 업무 매뉴얼과 퀘스트를 만들어요", "Asks about the gaps, then writes a manual and quests")],
  [L("후임자", "Newcomer"), "green", L("퀘스트를 하나씩 풀어요. 막히면 로션이가 힌트를 줘요", "Solves the quests one by one, with hints from Lotion when stuck")],
  ["Claude", "purple", L("답을 뜻으로 채점하고 다음 퀘스트를 열어요", "Checks answers by meaning and opens the next quest")],
  [L("선배", "Mentor"), "yellow", L("세 번 막혔을 때와 마지막 보스 퀘스트만 확인해요", "Steps in only after three misses and for the final boss quest")],
  [L("후임자", "Newcomer"), "green", L("배운 것을 한 줄씩 남기면 다음 인수인계의 자료가 돼요", "Leaves one-line lessons that feed the next handover")],
]

function Home({ data, pages, draft, setDraft, go }: { data: Data; pages: Handover[]; draft: Draft; setDraft(f: (d: Draft) => Draft): void; go(id: string): void }) {
  const quests = toQuests(data.view(SAMPLE), { hid: SAMPLE_ID, pid: "-", name: "", startedOn: "", states: { 1: { status: "통과", answer: "", tries: 0, earned: 10, note: "" }, 2: { status: "도전 가능", answer: "", tries: 0, earned: 0, note: "" } } }, false)
  if (draft.step !== "input") return <div className="page lone"><Create data={data} draft={draft} setDraft={setDraft} onDone={go} /></div>
  return (
    <>
      <div className="cover"><QuestMap quests={quests} current={quests[1]!.id} /></div>
      <div className="page">
        <div className="page-head"><span className="page-icon"><Mascot size={46} /></span><h1>{L("인수인계 퀘스트", "Handover Quest")}</h1>
          <p className="lead">{L("쌓아 둔 자료를 넣으면 후임자가 풀면서 배우는 퀘스트로 바꿔 드려요.", "Drop in the material you’ve piled up, and it becomes quests a newcomer learns from by playing.")}</p></div>
        <Create data={data} draft={draft} setDraft={setDraft} onDone={go} />
        <section className="gallery">
          <div className="db-head"><h2>{pages.length ? L("인수인계", "Handovers") : L("먼저 둘러보기", "Take a look first")}</h2></div>
          {data.phase === "slow" && <p className="callout yellow">{L("저장된 인수인계를 아직 불러오지 못했어요. 연결되면 저절로 나타나요.", "Saved handovers haven’t loaded yet. They’ll appear once you’re connected.")}</p>}
          {data.phase === "none" && <p className="fine">{L("이 화면에서는 저장할 수 없어서, 새로 만든 것은 창을 닫으면 사라져요.", "This view can’t save, so anything you make here is lost when you close it.")}</p>}
          <div className="cards">
            {[...pages, SAMPLE].map(raw => {
              const h = data.view(raw)
              const { list, me, remote } = data.playsOf(h)
              const base = me && !h.sample ? toQuests(h, me, remote) : h.sample ? quests : toQuests(h, { hid: h.id, pid: "-", name: "", states: {}, startedOn: "" }, false)
              return (
                <button type="button" className="tile" key={h.id} onClick={() => go(h.id)}>
                  <span className="tile-map" aria-hidden="true">{base.slice(0, 6).map((q, i) => <i key={q.id} className={q.status === "통과" ? "ok" : ""} style={{ marginTop: i % 2 ? 0 : 18 }}>{q.kind === "보스" ? <Ico n="flag" size={14} /> : q.no}</i>)}</span>
                  <span className="k-title"><Notebook size={18} /><b>{h.role}</b></span>
                  <span className="dim">{h.sample ? <><Tag tone="blue">{L("예시", "Sample")}</Tag> {L("후임자가 되어 풀어 보세요", "Try it as the newcomer")}</> : <>{L(`퀘스트 ${h.quests.length}개`, count(h.quests.length, "quest"))}{list.length > 0 && L(`, 후임자 ${list.length}명`, `, ${count(list.length, "newcomer")}`)}</>}</span>
                </button>
              )
            })}
          </div>
        </section>
        <details className="flow" open={!pages.length || undefined}>
          <summary><b>{L("이렇게 진행돼요", "How it works")}</b></summary>
          <table className="db"><thead><tr><th><Ico n="person" size={16} />{L("누가", "Who")}</th><th><Ico n="text" size={16} />{L("하는 일", "What they do")}</th></tr></thead>
            <tbody>{flow().map(([who, tone, what]) => <tr key={what}><td><Tag tone={tone}>{who}</Tag></td><td>{what}</td></tr>)}</tbody></table>
        </details>
      </div>
    </>
  )
}

document.documentElement.classList.add("web")
const boot = (d: unknown) => createRoot(document.getElementById("root")!).render(<Site start={d && typeof d === "object" ? (d as { draft?: Draft }) : {}} />)
if (claude?.hot?.ready) claude.hot.ready(boot)
else boot(claude?.hot?.data)
