import { useEffect, useRef, useState } from "react"
import { Notice } from "../App"
import { Ico, KindTag, onEnter, Tag } from "../bits"
import { count, kindName, L, lang, type Lang } from "../i18n"
import { localToday, type Kind } from "../rules"
import { AiError, findGaps, MAX_CHARS, organize, writePack } from "./ai"
import { newId, type Data } from "./data"
import { ACCEPT, readFile } from "./files"
import { notionError, readNotion, searchNotion } from "./notionLink"
import { arrange, hideSecrets, warnings } from "./pack"
import type { Gap, Handover, HQuest, Organized, Pack, Source, Task, TaskState } from "./types"
import sampleKo from "../../../../data/sample-material.md?raw"
import sampleEn from "../../../../data/sample-material.en.md?raw"

export interface Draft {
  step: "input" | "ask" | "tidy" | "review"
  text: string
  sources: Source[]
  role: string
  senior: string
  approval: "선배" | "자동"
  gaps: Gap[]
  answers: string[]
  organized: Organized | null
  pack: Pack | null
  /** 퀘스트를 만든 언어 */
  lang?: Lang
}
export const EMPTY: Draft = { step: "input", text: "", sources: [], role: "", senior: "", approval: "선배", gaps: [], answers: [], organized: null, pack: null }
const size = (n: number) => L(n >= 10000 ? `${(n / 10000).toFixed(1)}만 자` : `${n.toLocaleString("ko-KR")}자`, count(n, "character"))

/** 첫 화면의 입력 칸부터 시작 직전 검토까지. */
export function Create({ data, draft, setDraft, onDone }: { data: Data; draft: Draft; setDraft(f: (d: Draft) => Draft): void; onDone(id: string): void }) {
  const [busy, setBusy] = useState<"" | "gaps" | "tidy" | "pack" | "save">("")
  const [error, setError] = useState<string | null>(null)
  const [titles, setTitles] = useState<string[]>([])
  const ctl = useRef<AbortController | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const set = (p: Partial<Draft>) => setDraft(d => ({ ...d, ...p }))
  const { ai, uid } = data.env

  const typed = hideSecrets(draft.text)
  const all = [...draft.sources.map(s => `### ${s.name}\n${s.text}`), typed.text.trim()].filter(Boolean).join("\n\n")
  const hidden = typed.hidden + draft.sources.reduce((n, s) => n + s.hidden, 0)
  const material = all.slice(0, MAX_CHARS)

  useEffect(() => { if (draft.step !== "input" || busy) top.current?.scrollIntoView({ block: "start" }) }, [draft.step, busy === "pack", busy === "tidy"])

  async function run(kind: "gaps" | "tidy" | "pack", job: (signal: AbortSignal) => Promise<void>) {
    ctl.current = new AbortController()
    setBusy(kind)
    setError(null)
    try { await job(ctl.current.signal) } catch (e) {
      if ((e as { code?: string })?.code !== "cancelled") setError(e instanceof AiError ? e.message : L("문제가 생겼어요. 다시 시도해 주세요.", "Something went wrong. Try again."))
    }
    setBusy("")
  }
  const toAsk = () => ai && run("gaps", async signal => {
    const r = await findGaps(ai, material, signal)
    set({ step: "ask", role: draft.role || r.role, gaps: r.gaps, answers: r.gaps.map(() => "") })
  })
  const answers = draft.gaps.map((g, i) => ({ q: g.q, a: hideSecrets(draft.answers[i] ?? "").text }))
  const toTidy = () => ai && run("tidy", async signal => {
    setTitles([])
    set({ step: "tidy", organized: await organize(ai, { material, answers, today: localToday() }, signal, setTitles) })
  })
  const toPack = () => ai && draft.organized && run("pack", async signal => {
    setTitles([])
    const made = lang()
    const organized = { ...draft.organized!, tasks: draft.organized!.tasks.filter(t => t.body.trim()).map(t => ({ ...t, body: hideSecrets(t.body).text, other: t.state === "선배 답 반영" ? "" : t.other })) }
    const pack = await writePack(ai, { material, role: draft.role, answers, organized, today: localToday() }, signal, setTitles)
    if (pack.quests.length < 3) throw new AiError(L("자료가 짧아서 퀘스트를 충분히 만들지 못했어요. 자료를 더 넣거나 앞의 질문에 답해 주세요.", "There wasn’t enough material to make a full set of quests. Add more, or answer the questions in the previous step."))
    set({ step: "review", pack, lang: made })
  })
  async function finish() {
    if (!draft.pack) return
    setBusy("save")
    setError(null)
    const quests = draft.pack.quests.map(q => ({ ...q, criteria: q.criteria.map(c => c.trim()).filter(Boolean) }))
    const h: Handover = { ...draft.pack, quests, id: newId(), role: draft.role || draft.pack.role || L("인수인계", "Handover"), lang: draft.lang ?? lang(), rev: 0, senior: { id: uid ?? "me", name: draft.senior.trim() }, approval: draft.approval, createdOn: localToday() }
    const fail = await data.saveHandover(h)
    setBusy("")
    if (fail) setError(fail)
    else { setDraft(() => EMPTY); onDone(h.id) }
  }

  if (busy === "gaps") return <div ref={top}><Working title={L("자료를 읽고 있어요", "Reading your material")} body={L("후임자가 막힐 만한 빈틈을 찾는 중이에요. 보통 1분 안에 끝나요.", "Looking for gaps where a newcomer would get stuck. Usually takes under a minute.")} onStop={() => ctl.current?.abort()} /></div>
  if (busy === "tidy") return <div ref={top}><Working title={L("흩어진 자료를 정리하고 있어요", "Organizing your material")} body={L("같은 업무끼리 묶고, 서로 다른 내용을 찾는 중이에요. 1분쯤 걸려요.", "Grouping notes by task and looking for ones that disagree. Takes about a minute.")} lines={titles} onStop={() => ctl.current?.abort()} /></div>
  if (busy === "pack") return <div ref={top}><Working title={L("매뉴얼과 퀘스트를 쓰고 있어요", "Writing the manual and quests")} body={L("1~2분 걸려요. 이 화면을 열어 두세요.", "This takes 1–2 minutes. Keep this page open.")} lines={titles} onStop={() => ctl.current?.abort()} /></div>
  return (
    <div ref={top}>
      {draft.step !== "input" && (
        <ol className="steps">
          {(["ask", "tidy", "review"] as const).map((s, i) => <li key={s} aria-current={draft.step === s ? "step" : undefined}>{[L("빈틈 채우기", "Fill the gaps"), L("정리 확인", "Check the notes"), L("확인하고 시작", "Review and start")][i]}</li>)}
        </ol>
      )}
      {draft.step === "input" && <Input data={data} draft={draft} set={set} length={all.length} hidden={hidden} onNext={toAsk} />}
      {draft.step === "ask" && (
        <section className="ask">
          <h2>{draft.gaps.length ? L("이것만 알려 주세요", "Just a few questions") : L("마지막으로 확인할게요", "One last check")}</h2>
          <p className="lead">{draft.gaps.length ? L("자료에 없어서 후임자가 막힐 만한 것들이에요. 기억나는 만큼만 적고, 모르면 비워 두세요. 비운 질문은 ‘아직 모르는 것’으로 남기고, 자료끼리 다른 내용은 더 최근 자료를 따를게요.", "These aren’t in your material, and a newcomer would likely get stuck on them. Write what you remember and leave the rest blank. Blank ones are kept under “Still unknown”, and where your notes disagree, the more recent one is used.") : L("자료가 충분해서 더 물을 것이 없어요.", "Your material covers everything, so there’s nothing more to ask.")}</p>
          {draft.gaps.map((g, i) => (
            <label className="field" key={g.q}><b>{g.q}</b>{g.why && <small>{g.why}</small>}
              <textarea id={`gap-${i}`} rows={2} maxLength={1500} value={draft.answers[i] ?? ""} onChange={e => { const v = e.target.value; setDraft(d => ({ ...d, answers: d.answers.map((x, j) => (j === i ? v : x)) })) }} />
            </label>
          ))}
          <div className="pair">
            <label className="field"><b>{L("어떤 일의 인수인계인가요", "What role is this handover for?")}</b><input id="role" type="text" maxLength={60} placeholder={L("예: 독서회 총무", "e.g. Book club treasurer")} value={draft.role} onChange={e => set({ role: e.target.value })} /></label>
            <label className="field"><b>{L("선배 이름", "Mentor’s name")}</b><input id="senior" type="text" maxLength={30} placeholder={L("후임자에게 보이는 이름", "The name newcomers will see")} value={draft.senior} onChange={e => set({ senior: e.target.value })} /></label>
          </div>
          <fieldset className="radio"><legend>{L("후임자가 막히면 도와줄 수 있나요", "Can you help when the newcomer gets stuck?")}</legend>
            <label><input type="radio" id="ap-1" name="ap" checked={draft.approval === "선배"} onChange={() => set({ approval: "선배" })} /><span>{L("네, 막히면 알려 주고 마지막 퀘스트도 확인할게요", "Yes, I’ll help when they’re stuck and check the final quest")}</span></label>
            <label><input type="radio" id="ap-2" name="ap" checked={draft.approval === "자동"} onChange={() => set({ approval: "자동" })} /><span>{L("아니요, 혼자서도 끝낼 수 있게 해 주세요", "No, let them finish on their own")}</span></label>
          </fieldset>
          <div className="actions"><button type="button" className="btn primary" disabled={!draft.role.trim()} onClick={toTidy}><Ico n="spark" size={17} />{draft.gaps.length && !draft.answers.some(a => a.trim()) ? L("건너뛰고 자료 정리하기", "Skip and organize") : L("자료 정리하기", "Organize my notes")}</button><button type="button" className="btn" onClick={() => set({ step: "input" })}>{L("자료 고치기", "Edit material")}</button></div>
        </section>
      )}
      {draft.step === "tidy" && draft.organized && (
        <section>
          <h2>{L("이렇게 정리했어요", "Here’s how I organized it")}</h2>
          <p className="lead">{L("이 내용으로 매뉴얼과 퀘스트를 만들어요. 틀린 곳이 있으면 지금 고쳐 주세요.", "The manual and quests are built from this. Fix anything that’s wrong now.")}</p>
          <Tidied value={draft.organized} onChange={organized => set({ organized })} cut={all.length > MAX_CHARS} hidden={hidden} />
          <div className="actions sticky">
            <button type="button" className="btn primary" disabled={!draft.organized.tasks.some(t => t.body.trim())} onClick={toPack}><Ico n="spark" size={17} />{L("맞아요, 퀘스트 만들기", "Looks right, create quests")}</button>
            <button type="button" className="btn" onClick={() => set({ step: "ask" })}>{L("질문으로 돌아가기", "Back to questions")}</button>
          </div>
        </section>
      )}
      {draft.step === "review" && draft.pack && (
        <section>
          <h2>{L("이대로 시작할까요", "Ready to start?")}</h2>
          <p className="lead">{L("틀린 내용이 없는지 정답을 중심으로 훑어봐 주세요. 누르면 바로 고칠 수 있어요.", "Skim it for mistakes, especially the answers. Click any item to edit it.")}</p>
          <Editor pack={draft.pack} onChange={pack => set({ pack })} />
          <div className="actions sticky">
            <button type="button" className="btn primary" disabled={busy === "save" || draft.pack.quests.some(q => warnings(q).length > 0)} onClick={finish}>{busy === "save" ? L("저장하는 중", "Saving") : L("저장하고 후임자 초대하기", "Save and invite a newcomer")}</button>
            <button type="button" className="btn" onClick={() => set({ step: draft.organized ? "tidy" : "ask" })}>{L("다시 만들기", "Start over")}</button>
          </div>
        </section>
      )}
      {error && <p className="callout red" role="alert">{error}</p>}
    </div>
  )
}

const STATE: Record<TaskState, { tone: "gray" | "blue" | "green" | "orange" | "red"; name: () => string }> = {
  그대로: { tone: "gray", name: () => L("그대로", "As written") },
  합침: { tone: "blue", name: () => L("합침", "Merged") },
  "선배 답 반영": { tone: "green", name: () => L("선배 답 반영", "Your answer") },
  "최근 자료 기준": { tone: "orange", name: () => L("최근 자료 기준", "Most recent note") },
  "확인 필요": { tone: "red", name: () => L("확인 필요", "To be confirmed") },
}

/** 업무별로 정리한 표. 어긋났던 줄을 맨 위에 펼쳐 두고, 고친 줄은 선배의 답으로 본다. */
function Tidied({ value, onChange, cut, hidden }: { value: Organized; onChange(o: Organized): void; cut: boolean; hidden: number }) {
  const put = (i: number, p: Partial<Task>) => onChange({ ...value, tasks: value.tasks.map((t, j) => (j === i ? { ...t, ...p } : t)) })
  const check = (s: TaskState) => s === "최근 자료 기준" || s === "확인 필요"
  // 고치는 동안 줄이 자리를 옮기지 않게, 순서는 처음 한 번만 정한다.
  const [order] = useState(() => value.tasks.map((t, i) => ({ i, first: check(t.state) })).sort((a, b) => Number(b.first) - Number(a.first)))
  const extra: [string, string[]][] = [
    [L("읽은 자료", "Sources read"), value.sources.map(s => (s.date ? `${s.name} (${s.date})` : s.name))],
    [L("어디에 넣을지 모르겠는 것", "Couldn’t place"), value.unsorted],
    [L("뺀 것", "Left out"), [...value.removed, ...(hidden ? [L(`비밀번호나 번호로 보여 가린 것 ${hidden}곳`, `${count(hidden, "item")} hidden as passwords or numbers`)] : [])]],
  ]
  return (
    <div className="editor">
      {cut && <p className="callout yellow">{L("자료가 길어서 뒷부분은 읽지 못했어요.", "The material was too long, so the end wasn’t read.")}</p>}
      <h3 className="sec">{L(`업무 ${value.tasks.length}개`, count(value.tasks.length, "task"))}</h3>
      {order.map(({ i, first }) => {
        const t = value.tasks[i]!
        return (
          <Fold key={i} open={first}>
            <summary><b>{t.task}</b><Tag tone={STATE[t.state].tone}>{STATE[t.state].name()}</Tag></summary>
            <div className="inside">
              {t.state === "확인 필요" && <p className="callout yellow">{L("어느 쪽이 맞는지 알 수 없었어요. 맞는 내용만 남겨 주세요. 그대로 두면 퀘스트로 내지 않아요.", "I couldn’t tell which is right. Keep only the correct one. If you leave it, no quest will use it.")}</p>}
              {t.other && <p className="callout yellow">{L("고르지 않은 내용: ", "Not used: ")}{t.other}</p>}
              <label className="field"><b>{L("정리한 내용", "Organized notes")}</b><textarea id={`t${i}`} rows={3} maxLength={3000} value={t.body} onChange={e => put(i, { body: e.target.value, state: "선배 답 반영" })} /></label>
              {t.source && <p className="kv"><b>{L("근거", "Based on")}</b>{t.source}</p>}
              {t.state === "최근 자료 기준" && <button type="button" className="btn quiet" onClick={() => put(i, { state: "선배 답 반영" })}><Ico n="check" />{L("이 내용이 맞아요", "This is right")}</button>}
            </div>
          </Fold>
        )
      })}
      {extra.map(([title, items]) => items.length > 0 && <div key={title}><h3 className="sec">{title}</h3><ul className="ticks">{items.map((x, k) => <li key={k}><i />{x}</li>)}</ul></div>)}
    </div>
  )
}

function Working({ title, body, lines, onStop }: { title: string; body: string; lines?: string[]; onStop(): void }) {
  return (
    <Notice mood="think" title={title} body={body}>
      {!!lines?.length && <ul className="ticks writing">{lines.map((t, i) => <li key={i}><i className="on"><Ico n="check" size={13} /></i>{t}</li>)}</ul>}
      <span className="progress" />
      <button type="button" className="btn" onClick={onStop}>{L("멈추기", "Stop")}</button>
    </Notice>
  )
}

function Input({ data, draft, set, length, hidden, onNext }: { data: Data; draft: Draft; set(p: Partial<Draft>): void; length: number; hidden: number; onNext(): void }) {
  const [error, setError] = useState<string | null>(null)
  const [notion, setNotion] = useState(false)
  const [over, setOver] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const { ai, mcp } = data.env
  const add = (name: string, raw: string) => {
    const { text, hidden: n } = hideSecrets(raw)
    set({ sources: [...draft.sources.filter(s => s.name !== name), { id: newId(), name, text, hidden: n }] })
  }
  async function addFiles(list: FileList | null) {
    setError(null)
    const got: Source[] = []
    const bad: string[] = []
    for (const f of [...(list ?? [])].slice(0, 10)) {
      try { const { text, hidden: n } = hideSecrets(await readFile(f)); got.push({ id: newId(), name: f.name, text, hidden: n }) } catch (e) { bad.push((e as Error).message) }
    }
    if (got.length) set({ sources: [...draft.sources.filter(s => !got.some(g => g.name === s.name)), ...got] })
    if (bad.length) setError(bad.join("\n"))
  }
  return (
    <section>
      <div className={`composer${over ? " over" : ""}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files) }}>
        {draft.sources.length > 0 && (
          <ul className="sources">{draft.sources.map(s => <li key={s.id}><Ico n="file" size={16} /><span>{s.name}</span><small>{size(s.text.length)}</small><button type="button" aria-label={L(`${s.name} 빼기`, `Remove ${s.name}`)} onClick={() => set({ sources: draft.sources.filter(x => x.id !== s.id) })}><Ico n="close" size={14} /></button></li>)}</ul>
        )}
        <textarea id="material" rows={draft.sources.length ? 4 : 7} aria-label={L("인수인계 자료", "Handover material")} placeholder={L("카톡 대화, 회의록, 메모를 정리하지 않은 그대로 붙여 넣으세요", "Paste chats, meeting notes and memos just as they are")} value={draft.text} onChange={e => set({ text: e.target.value })} />
        <div className="toolbar">
          <input ref={file} id="file" type="file" multiple hidden accept={ACCEPT} onChange={e => { void addFiles(e.target.files); e.target.value = "" }} />
          <button type="button" className="btn primary" disabled={!ai || length < 80} onClick={onNext}><Ico n="spark" size={17} />{L("Claude로 퀘스트 만들기", "Create quests with Claude")}</button>
        </div>
        <ul className="starters">
          <li><button type="button" onClick={() => file.current?.click()}><Ico n="file" /><span>{L("파일 추가", "Add files")}</span><small>{L("카톡 내보내기, 워드, PPT, 한글(hwpx), 메모", "Chat exports, Word, PowerPoint, text notes")}</small></button></li>
          <li><button type="button" aria-expanded={notion} onClick={() => setNotion(v => !v)}><Ico n="book" /><span>{L("노션에서 가져오기", "Import from Notion")}</span><small>{L("페이지를 찾거나 링크 붙여 넣기", "Search for a page or paste a link")}</small></button></li>
          {length === 0 && <li><button type="button" onClick={() => add(L("예시 자료 (독서회 총무)", "Sample material (book club treasurer)"), L(sampleKo, sampleEn))}><Ico n="flag" /><span>{L("예시 자료로 해 보기", "Try it with sample material")}</span><small>{L("자료가 아직 없을 때", "If you don’t have any yet")}</small></button></li>}
        </ul>
      </div>
      {notion && (mcp ? <NotionPick data={data} onPick={add} /> : <p className="callout gray">{L("여기서는 노션을 바로 연결할 수 없어요. 노션 페이지에서 글을 복사해 붙여 넣어 주세요.", "Notion can’t be connected here. Copy the text from your Notion page and paste it in.")}</p>)}
      {error && <p className="callout red pre" role="alert">{error}</p>}
      <p className="fine">
        {length > 0 && length < 80 ? L("조금만 더 넣어 주세요. 80자부터 만들 수 있어요. ", "Add a little more. At least 80 characters are needed. ") : length > MAX_CHARS ? L(`${size(length)} 중 앞에서부터 ${size(MAX_CHARS)}만 읽어요. `, `Only the first ${size(MAX_CHARS)} of ${size(length)} will be read. `) : length > 0 ? L(`${size(length)}를 읽어요. `, `${size(length)} to read. `) : ""}
        {hidden > 0 ? L(`비밀번호나 전화번호로 보이는 ${hidden}곳을 가렸어요. `, `${count(hidden, "item")} that looked like a password or phone number ${hidden === 1 ? "was" : "were"} hidden. `) : L("비밀번호, 전화번호, 계좌번호는 Claude에게 보내기 전에 가려요. ", "Passwords, phone numbers and account numbers are hidden before anything goes to Claude. ")}
        {L("원본 자료는 저장하지 않아요.", "Your original material isn’t stored.")}
      </p>
      {!ai && data.phase !== "loading" && <p className="callout yellow">{L("지금 이 화면에서는 Claude를 쓸 수 없어 새로 만들 수 없어요. 아래 예시는 그대로 풀어 볼 수 있어요.", "Claude isn’t available in this view, so you can’t create new quests. You can still play the sample below.")}</p>}
    </section>
  )
}

function NotionPick({ data, onPick }: { data: Data; onPick(name: string, text: string): void }) {
  const [v, setV] = useState("")
  const [rows, setRows] = useState<{ id: string; title: string }[] | null>(null)
  const [busy, setBusy] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const mcp = data.env.mcp!
  async function take(id: string) {
    setBusy(id); setMsg(null)
    try { const p = await readNotion(mcp, id); onPick(p.title, p.text); setMsg(L(`‘${p.title}’을 넣었어요.`, `Added “${p.title}”.`)) } catch (e) { setMsg(notionError(e)) }
    setBusy("")
  }
  async function go() {
    const q = v.trim()
    if (!q || busy) return
    if (/^https:\/\/([\w-]+\.)*notion\.(so|site|com)\//.test(q)) { await take(q); setV(""); return }
    setBusy("search"); setMsg(null)
    try { const r = await searchNotion(mcp, q); setRows(r); if (!r.length) setMsg(L("찾은 페이지가 없어요. 다른 낱말로 찾거나 페이지 링크를 붙여 넣어 보세요.", "No pages found. Try other words, or paste the page link.")) } catch (e) { setMsg(notionError(e)) }
    setBusy("")
  }
  return (
    <div className="notion-pick">
      <div className="row"><input id="nq" type="text" autoComplete="off" aria-label={L("노션 페이지 찾기", "Search Notion pages")} placeholder={L("페이지 이름을 찾거나 링크를 붙여 넣으세요", "Search by page name or paste a link")} value={v} onChange={e => setV(e.target.value)} onKeyDown={onEnter(go)} /><button type="button" className="btn" disabled={!v.trim() || !!busy} onClick={go}>{busy === "search" ? L("찾는 중", "Searching") : L("찾기", "Search")}</button></div>
      {rows?.map(r => <button type="button" className="hit" key={r.id} disabled={!!busy} onClick={() => take(r.id)}><Ico n="file" size={16} /><span>{r.title}</span><small>{busy === r.id ? L("가져오는 중", "Importing") : L("가져오기", "Import")}</small></button>)}
      {msg && <p className="fine" role="status">{msg}</p>}
    </div>
  )
}

/** 처음에만 펼쳐 둔다. 고치는 도중에 저절로 접히지 않는다. */
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  const el = useRef<HTMLDetailsElement>(null)
  useEffect(() => { if (open && el.current) el.current.open = true }, [])
  return <details ref={el}>{children}</details>
}

const KIND_ADD: Kind[] = ["상황 선택", "빈칸 채우기", "실전"]
const blank = (kind: Kind): HQuest => ({ no: 0, kind, when: "", xp: 20, title: "", mission: "", choices: kind === "상황 선택" ? ["", "", ""] : [], answer: "", criteria: kind === "실전" ? [""] : [], hints: [], explain: "", source: L("선배가 직접 추가", "Added by the mentor") })

/** 매뉴얼과 퀘스트를 노션 토글처럼 펼쳐 고친다. 이미 푼 사람이 있으면 개수와 순서는 바꾸지 않는다. */
export function Editor({ pack, onChange, locked }: { pack: Pack; onChange(p: Pack): void; locked?: boolean }) {
  const quests = (f: (q: HQuest[]) => HQuest[]) => onChange({ ...pack, quests: arrange(f(pack.quests)) })
  const put = (i: number, p: Partial<HQuest>) => quests(qs => qs.map((q, j) => (j === i ? { ...q, ...p } : q)))
  const area = (id: string, label: string, value: string, on: (v: string) => void, rows = 2) => (
    <label className="field"><b>{label}</b><textarea id={id} rows={rows} maxLength={6000} value={value} onChange={e => on(e.target.value)} /></label>
  )
  return (
    <div className="editor">
      <h3 className="sec">{L(`퀘스트 ${pack.quests.length}개`, count(pack.quests.length, "quest"))}</h3>
      {pack.quests.map((q, i) => {
        const w = warnings(q)
        return (
          <Fold key={`${q.kind}-${i}`} open={w.length > 0}>
            <summary><span className="n">{q.no}</span><b>{q.title || L("새 퀘스트", "New quest")}</b><KindTag k={q.kind} /></summary>
            <div className="inside">
              {w.length > 0 && <p className="callout yellow">{w.join(", ")}</p>}
              {area(`q${i}-t`, L("제목", "Title"), q.title, v => put(i, { title: v.replace(/\n/g, " ") }), 1)}
              {area(`q${i}-m`, L("문제", "Question"), q.mission, v => put(i, { mission: v }), 3)}
              {q.kind === "상황 선택" && (
                <fieldset className="opts"><legend>{L("보기와 정답", "Choices and answer")}</legend>
                  {q.choices.map((c, k) => (
                    <div key={k}><input type="radio" id={`q${i}-r${k}`} name={`q${i}-r`} aria-label={L(`${k + 1}번을 정답으로`, `Mark choice ${k + 1} as correct`)} checked={c !== "" && c === q.answer} onChange={() => put(i, { answer: c })} />
                      <input type="text" id={`q${i}-c${k}`} aria-label={L(`보기 ${k + 1}`, `Choice ${k + 1}`)} maxLength={300} value={c} onChange={e => { const v = e.target.value; put(i, { choices: q.choices.map((x, m) => (m === k ? v : x)), ...(c === q.answer ? { answer: v } : {}) }) }} /></div>
                  ))}
                </fieldset>
              )}
              {q.kind === "순서 맞추기" && <p className="kv"><b>{L("올바른 순서", "Correct order")}</b>{q.answer}</p>}
              {q.kind === "빈칸 채우기" && area(`q${i}-a`, L("정답 (여러 표현은 / 로 나눠 주세요)", "Answer (separate accepted wordings with / )"), q.answer, v => put(i, { answer: v }), 1)}
              {(q.kind === "실전" || q.kind === "보스") && area(`q${i}-k`, L("합격 기준 (한 줄에 하나씩)", "Pass criteria (one per line)"), q.criteria.join("\n"), v => put(i, { criteria: v.split("\n") }), 3)}
              {area(`q${i}-e`, L("해설", "Explanation"), q.explain, v => put(i, { explain: v }))}
              {q.source && <p className="kv"><b>{L("근거", "Based on")}</b>{q.source}</p>}
              {!locked && q.kind !== "보스" && pack.quests.length > 3 && <button type="button" className="btn quiet danger" onClick={() => quests(qs => qs.filter((_, j) => j !== i))}><Ico n="trash" />{L("이 퀘스트 빼기", "Remove this quest")}</button>}
            </div>
          </Fold>
        )
      })}
      {!locked && pack.quests.length < 10 && <div className="adds"><span>{L("직접 추가", "Add your own")}</span>{KIND_ADD.map(k => <button type="button" className="btn quiet" key={k} onClick={() => quests(qs => [...qs, blank(k)])}><Ico n="plus" />{kindName(k)}</button>)}</div>}
      <h3 className="sec">{L(`매뉴얼 ${pack.manual.length}개 항목`, `Manual: ${count(pack.manual.length, "section")}`)}</h3>
      {pack.manual.map((m, i) => (
        <details key={i}><summary><b>{m.title}</b></summary><div className="inside">
          {area(`m${i}`, L("내용", "Content"), m.body, v => onChange({ ...pack, manual: pack.manual.map((x, j) => (j === i ? { ...x, body: v } : x)) }), 7)}
          {m.source && <p className="kv"><b>{L("근거", "Based on")}</b>{m.source}</p>}
        </div></details>
      ))}
      {pack.gaps.length > 0 && <><h3 className="sec">{L("아직 모르는 것", "Still unknown")}</h3><ul className="ticks">{pack.gaps.map(g => <li key={g}><i />{g}</li>)}</ul></>}
    </div>
  )
}
