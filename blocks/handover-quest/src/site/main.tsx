import { useCallback, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { Ico, LangToggle } from "../bits"
import { L, useLang } from "../i18n"
import { Mascot } from "../Mascot"
import "../style.css"
import { api, keepTicket, tell, why, type Me } from "./api"
import { New } from "./New"
import { RoomPage } from "./RoomPage"
import "./site.css"

/** 주소: #h-인수인계 또는 #h-인수인계.열쇠(다른 기기에서 이어 풀기), 그 밖은 첫 화면. */
function route(): { room: string; seat: string; error: string } {
  const h = location.hash.slice(1), m = h.match(/^h-([\w-]+)(?:\.([\w-]+))?$/)
  if (m?.[2]) { keepTicket(m[1]!, m[2]); history.replaceState(null, "", `#h-${m[1]}`) }
  const error = h.match(/^new\?(\w+)$/)?.[1] ?? ""
  if (error) history.replaceState(null, "", "#new")
  return { room: m?.[1] ?? "", seat: m?.[2] ?? "", error }
}

function Site() {
  const lang = useLang()
  const [at, setAt] = useState(route)
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const load = useCallback(() => api.me().then(m => { setMe(m); setError(null) }, e => setError((e as Error).message)), [])
  useEffect(() => { void load() }, [load])
  useEffect(() => { const f = () => { setAt(route()); setTitle("") }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f) }, [])
  useEffect(() => { document.documentElement.lang = lang; document.title = title || L("인수인계 퀘스트", "Handover Quest") }, [lang, title])
  const go = (hash: string) => { location.hash = hash; scrollTo(0, 0) }

  return (
    <>
      <header className="topbar">
        <nav aria-label={L("위치", "Location")}><button type="button" onClick={() => go("new")}><Mascot size={15} />{L("인수인계 퀘스트", "Handover Quest")}</button>{at.room && title && <><span aria-hidden="true">/</span><b><span>{title}</span></b></>}</nav>
        <LangToggle />
      </header>
      <main className="app">
        {at.room ? <RoomPage key={`${at.room}.${at.seat}`} id={at.room} onTitle={setTitle} onGone={() => { void load(); go("new") }} /> : (
          <div className="page site-home">
            <div className="page-head"><Mascot size={46} /><h1>{L("인수인계 퀘스트", "Handover Quest")}</h1>
              <p className="lead">{L("쌓아 둔 자료를 후임자가 풀면서 배우는 퀘스트로 바꿔요. 기록은 내 노션에 남아요.", "Turn piled-up material into quests a newcomer learns from by playing. Everything is kept in your own Notion.")}</p></div>
            {at.error && <p className="callout red" role="alert">{why(at.error)}</p>}
            {error && <p className="callout red" role="alert">{error}</p>}
            {me && me.handovers.length > 0 && <section className="mine"><h2>{L("내 인수인계", "My handovers")}</h2><ul>{me.handovers.map(h => <li key={h.id}><button type="button" className="hit" onClick={() => go(`h-${h.id}`)}><Ico n="book" /><span>{h.role}</span><small>{h.createdOn}</small></button></li>)}</ul><h2>{L("새로 만들기", "Make a new one")}</h2></section>}
            <New me={me} onDone={c => { void load(); go(`h-${c.id}`) }} />
            {me && <Account me={me} onChange={load} />}
          </div>
        )}
      </main>
    </>
  )
}

function Account({ me, onChange }: { me: Me; onChange(): Promise<void> }) {
  const [sure, setSure] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 6000); return () => clearTimeout(t) }, [sure])
  const run = async (job: Promise<unknown>) => { const fail = await tell(job); setError(fail); if (!fail) await onChange() }
  if (!me.connected) return <p className="fine account">{L("전에 만든 인수인계가 있나요?", "Made a handover before?")} <a href="/auth/notion">{L("노션으로 연결", "Connect Notion")}</a></p>
  return (
    <div className="account fine">
      <span>{L("연결된 노션", "Connected Notion")}: {[me.workspace, me.name].filter(Boolean).join(" · ")}</span>
      <button type="button" className="btn quiet" onClick={() => void run(api.logout())}>{L("로그아웃", "Sign out")}</button>
      <button type="button" className={`btn quiet${sure ? " danger" : ""}`} onClick={() => { if (sure) void run(api.disconnect()); else setSure(true) }}>{sure ? L("한 번 더 누르면 모든 초대 링크가 닫혀요. 노션의 내용은 남아요", "Press again to close every invite link. Notion content stays") : L("노션 연결 끊기", "Disconnect Notion")}</button>
      {error && <p className="callout red" role="alert">{error}</p>}
    </div>
  )
}

createRoot(document.getElementById("root")!).render(<Site />)
