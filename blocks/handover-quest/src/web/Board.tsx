// 노션 데이터베이스처럼: 보드와 표로 보고, 누르면 옆이나 가운데에 페이지가 열린다.
import { useEffect, useRef, useState } from "react"
import { Ico, KindTag, StatusTag, Tag } from "../bits"
import { L, whenName } from "../i18n"
import { Icon, kindIcon } from "../Map"
import { isOpen, needsSenior, type Quest } from "../rules"
import { read, write } from "./data"

type View = "board" | "table"
const groups = (): { name: string; tone: "gray" | "blue" | "green"; has(q: Quest): boolean; empty: string }[] => [
  { name: L("시작 전", "To do"), tone: "gray", has: q => q.status === "잠김", empty: L("남은 퀘스트가 없어요", "No quests left") },
  { name: L("진행 중", "In progress"), tone: "blue", has: q => isOpen(q.status) || needsSenior(q.status), empty: L("지금 풀 것이 없어요", "Nothing to do right now") },
  { name: L("완료", "Done"), tone: "green", has: q => q.status === "통과", empty: L("통과하면 여기로 와요", "Passed quests land here") },
]

export function QuestDb({ quests, onOpen, selected }: { quests: Quest[]; onOpen(id: string): void; selected?: string | null }) {
  const [view, setView] = useState<View>(() => read<View>("bl-view") ?? (innerWidth < 620 ? "table" : "board"))
  const pick = (v: View) => { setView(v); write("bl-view", v) }
  return (
    <section className="database">
      <div className="db-head">
        <h2>{L("퀘스트", "Quests")}</h2>
        <div className="views" role="group" aria-label={L("보기 바꾸기", "Change view")}>
          <button type="button" id="view-board" aria-pressed={view === "board"} onClick={() => pick("board")}><Ico n="board" size={16} />{L("보드", "Board")}</button>
          <button type="button" id="view-table" aria-pressed={view === "table"} onClick={() => pick("table")}><Ico n="table" size={16} />{L("표", "Table")}</button>
        </div>
      </div>
      {view === "board" ? (
        <div className="board">
          {groups().map(g => {
            const rows = quests.filter(g.has)
            return (
              <div className={`col ${g.tone}`} key={g.tone}>
                <div className="col-head"><span className={`tag dot ${g.tone}`}>{g.name}</span><span className="dim">{rows.length}</span></div>
                {rows.map(q => (
                  <button type="button" className={`kanban${selected === q.id ? " sel" : ""}`} key={q.id} onClick={() => onOpen(q.id)}>
                    <span className="k-title"><Icon d={kindIcon(q.kind)} /><b>{q.title}</b></span>
                    <span className="k-tags">{g.tone === "blue" && <StatusTag s={q.status} />}<KindTag k={q.kind} /></span>
                    <span className="k-xp">{q.status === "통과" ? L(`${q.earned || q.xp} XP 얻음`, `${q.earned || q.xp} XP earned`) : `${q.xp} XP`}</span>
                  </button>
                ))}
                {!rows.length && <p className="col-empty">{g.empty}</p>}
              </div>
            )
          })}
        </div>
      ) : (
        <table className="db quests">
          <thead><tr><th><Ico n="text" size={16} />{L("이름", "Name")}</th><th><Ico n="clock" size={16} />{L("상태", "Status")}</th><th className="wide"><Ico n="list" size={16} />{L("유형", "Type")}</th><th className="wide"><Ico n="calendar" size={16} />{L("시기", "When")}</th><th className="wide"><Ico n="star" size={16} />XP</th></tr></thead>
          <tbody>{quests.map(q => (
            <tr key={q.id} className={selected === q.id ? "sel" : ""} onClick={() => onOpen(q.id)}>
              <td><button type="button" className="cell" onClick={e => { e.stopPropagation(); onOpen(q.id) }}><Icon d={kindIcon(q.kind)} /><b>{q.title}</b></button></td>
              <td><StatusTag s={q.status} /></td><td className="wide"><KindTag k={q.kind} /></td><td className="wide">{q.when && <Tag>{whenName(q.when)}</Tag>}</td><td className="wide num">{q.xp}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  )
}

/** 넓으면 오른쪽에, 좁으면 화면 가운데에 열리는 페이지. */
export function Peek({ label, at, onMove, onClose, children }: { label: string; at?: { i: number; n: number }; onMove?(step: 1 | -1): void; onClose(): void; children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    el.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.isComposing) close.current() }
    addEventListener("keydown", key)
    document.documentElement.classList.add("peeking")
    return () => { removeEventListener("keydown", key); document.documentElement.classList.remove("peeking"); back?.focus?.({ preventScroll: true }) }
  }, [])
  useEffect(() => { el.current?.querySelector(".peek-body")?.scrollTo(0, 0) }, [at?.i])
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="peek" ref={el} role="dialog" aria-label={label} tabIndex={-1}>
        <div className="peek-bar">
          <button type="button" aria-label={L("닫기", "Close")} onClick={onClose}><Ico n="close" /></button>
          {at && onMove && <>
            <button type="button" aria-label={L("이전 퀘스트", "Previous quest")} disabled={at.i === 0} onClick={() => onMove(-1)}><Ico n="up" /></button>
            <button type="button" aria-label={L("다음 퀘스트", "Next quest")} disabled={at.i === at.n - 1} onClick={() => onMove(1)}><Ico n="down" /></button>
            <span className="dim">{at.i + 1} / {at.n}</span>
          </>}
        </div>
        <div className="peek-body">{children}</div>
      </div>
    </>
  )
}
