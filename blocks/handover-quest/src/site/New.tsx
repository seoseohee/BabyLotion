// 새 인수인계 만들기. AI에게 복사해서 맡기거나 직접 쓴다.
import { useEffect, useRef, useState } from "react"
import { Ico } from "../bits"
import { L, lang } from "../i18n"
import { localToday } from "../rules"
import { MAX_CHARS, packPrompt } from "../web/ai"
import { blank, Editor } from "../web/Create"
import { newId } from "../web/data"
import { ACCEPT, readFile } from "../web/files"
import { arrange, hideSecrets, warnings } from "../web/pack"
import type { Pack, Source } from "../web/types"
import { api, type Card, type Me } from "./api"
import { readPasted } from "./paste"

interface Draft { step: "material" | "paste" | "review"; way: "ai" | "self"; role: string; senior: string; text: string; sources: Source[]; pasted: string; pack: Pack | null; dropped: number }
const EMPTY: Draft = { step: "material", way: "ai", role: "", senior: "", text: "", sources: [], pasted: "", pack: null, dropped: 0 }
const KEY = "bl-site-draft"
// 노션으로 연결하러 다녀와도 쓰던 것이 남게 한다. 탭을 닫으면 사라진다.
const load = (): Draft => { try { return { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Partial<Draft>) } } catch { return EMPTY } }
const keep = (d: Draft | null) => { try { if (d) sessionStorage.setItem(KEY, JSON.stringify(d)); else sessionStorage.removeItem(KEY) } catch { /* 이번 화면에서만 남는다 */ } }

const starter = (): Pack => ({
  role: "", gaps: [], manual: [{ title: L("한눈에 보기", "At a glance"), body: "", source: "" }],
  quests: arrange([blank("상황 선택"), blank("빈칸 채우기"), blank("실전"), { ...blank("실전"), kind: "보스" }]).map(q => ({ ...q, source: "" })),
})
export function useCopy(): [string, (t: string) => Promise<boolean>] {
  const [msg, setMsg] = useState("")
  return [msg, t => navigator.clipboard.writeText(t).then(() => { setMsg(L("복사했어요.", "Copied.")); return true }, () => { setMsg(L("복사하지 못했어요. 글을 직접 선택해서 복사해 주세요.", "Couldn’t copy. Select the text and copy it yourself.")); return false })]
}

export function New({ me, onDone }: { me: Me | null; onDone(c: Card): void }) {
  const [d, setD] = useState(load)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [msg, copy] = useCopy()
  const file = useRef<HTMLInputElement>(null)
  const top = useRef<HTMLElement>(null)
  const first = useRef(true)
  const set = (p: Partial<Draft>) => { setError(null); setD(x => ({ ...x, ...p })) }
  useEffect(() => keep(d), [d])
  useEffect(() => { if (first.current) first.current = false; else top.current?.scrollIntoView({ block: "start" }) }, [d.step])

  const typed = hideSecrets(d.text)
  const all = [...d.sources.map(s => `### ${s.name}\n${s.text}`), typed.text.trim()].filter(Boolean).join("\n\n")
  const hidden = typed.hidden + d.sources.reduce((n, s) => n + s.hidden, 0)
  const prompt = d.step === "paste" ? packPrompt({ material: all.slice(0, MAX_CHARS), role: d.role, answers: [], today: localToday() }) : ""

  async function addFiles(list: FileList | null) {
    const got: Source[] = [], bad: string[] = []
    for (const f of [...(list ?? [])].slice(0, 10)) try { const { text, hidden: n } = hideSecrets(await readFile(f)); got.push({ id: newId(), name: f.name, text, hidden: n }) } catch (e) { bad.push((e as Error).message) }
    setD(x => ({ ...x, sources: [...x.sources.filter(s => !got.some(g => g.name === s.name)), ...got] }))
    setError(bad.length ? bad.join("\n") : null)
  }
  function take() {
    const r = readPasted(d.pasted, d.role)
    if ("pack" in r) { set({ step: "review", way: "ai", pack: r.pack, dropped: r.dropped, role: d.role || r.pack.role }); return }
    setError(r.error === "cut" ? L("답이 중간에 끊겼어요. AI에게 “처음부터 전부 다시 출력해 줘”라고 한 뒤 새 답을 붙여 넣어 주세요.", "The answer was cut off. Ask the AI to “output the whole thing again”, then paste the new answer.")
      : r.error === "too_few" ? L("쓸 수 있는 퀘스트가 3개보다 적어요. AI에게 “형식을 지켜서 퀘스트 5개를 다시 만들어 줘”라고 해 보세요.", "Fewer than 3 usable quests. Ask the AI to “make 5 quests again in the exact format”.")
        : L("붙여 넣은 글에서 퀘스트를 찾지 못했어요. AI의 답을 처음부터 끝까지 복사했는지 확인해 주세요.", "Couldn’t find any quests in what you pasted. Check that you copied the AI’s whole answer."))
  }
  async function save() {
    if (!d.pack || busy) return
    setBusy(true); setError(null)
    const pack: Pack = { ...d.pack, quests: d.pack.quests.map(q => ({ ...q, criteria: q.criteria.map(c => c.trim()).filter(Boolean) })), manual: d.pack.manual.filter(m => m.title.trim() && m.body.trim()) }
    try { const c = await api.make(pack, d.role.trim(), d.senior.trim(), lang()); keep(null); setD(EMPTY); onDone(c) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const steps = [L("자료 넣기", "Add material"), L("AI에게 맡기기", "Ask an AI"), L("확인하고 저장", "Review and save")]
  const todo = d.pack ? d.pack.quests.filter(q => warnings(q).length).length : 0

  return (
    <section ref={top}>
      {(d.step === "paste" || d.way === "ai") && <ol className="steps">{steps.map((s, i) => <li key={s} aria-current={["material", "paste", "review"][i] === d.step ? "step" : undefined}>{s}</li>)}</ol>}

      {d.step === "material" && <>
        <div className="composer" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void addFiles(e.dataTransfer.files) }}>
          {d.sources.length > 0 && <ul className="sources">{d.sources.map(s => <li key={s.id}><Ico n="file" size={16} /><span>{s.name}</span><button type="button" aria-label={L(`${s.name} 빼기`, `Remove ${s.name}`)} onClick={() => set({ sources: d.sources.filter(x => x.id !== s.id) })}><Ico n="close" size={14} /></button></li>)}</ul>}
          <textarea id="material" rows={7} aria-label={L("인수인계 자료", "Handover material")} placeholder={L("카톡 대화, 회의록, 메모를 정리하지 않은 그대로 붙여 넣으세요", "Paste chats, meeting notes and memos just as they are")} value={d.text} onChange={e => set({ text: e.target.value })} />
          <div className="toolbar">
            <input ref={file} id="file" type="file" multiple hidden accept={ACCEPT} onChange={e => { void addFiles(e.target.files); e.target.value = "" }} />
            <button type="button" className="btn quiet" onClick={() => file.current?.click()}><Ico n="file" />{L("파일 추가", "Add files")}</button>
            <button type="button" className="btn primary" disabled={all.length < 80} onClick={() => set({ step: "paste", way: "ai" })}>{L("다음", "Next")}</button>
          </div>
        </div>
        <p className="fine">
          {all.length > 0 && all.length < 80 && L("조금만 더 넣어 주세요. 80자부터 만들 수 있어요. ", "Add a little more. At least 80 characters are needed. ")}
          {all.length > MAX_CHARS && L(`앞에서부터 ${MAX_CHARS.toLocaleString()}자만 써요. `, `Only the first ${MAX_CHARS.toLocaleString()} characters are used. `)}
          {hidden > 0 ? L(`비밀번호나 전화번호로 보이는 ${hidden}곳을 가렸어요. `, `${hidden} item(s) that looked like a password or phone number were hidden. `) : L("비밀번호와 전화번호로 보이는 것은 가려 드려요. ", "Anything that looks like a password or phone number is hidden. ")}
          {L("원본 자료는 이 사이트에 저장하지 않아요.", "Your original material isn’t stored on this site.")}
        </p>
        <div className="callout gray next"><div><b>{L("AI 없이 직접 쓸 수도 있어요", "You can also write it yourself")}</b><p>{L("빈 양식에 문제와 정답을 적어요. 4문제부터 시작해요.", "Fill in a blank form with questions and answers. It starts with 4.")}</p></div>
          <button type="button" className="btn" onClick={() => set({ step: "review", way: "self", pack: d.way === "self" && d.pack ? d.pack : starter(), dropped: 0 })}><Ico n="edit" />{L("직접 쓰기", "Write it myself")}</button></div>
      </>}

      {d.step === "paste" && <>
        <h2>{L("쓰던 AI에게 맡겨 주세요", "Hand it to any AI you use")}</h2>
        <p className="lead">{L("ChatGPT, Gemini, Claude 등 무엇이든 괜찮아요. 무료 계정으로도 돼요.", "ChatGPT, Gemini, Claude or anything else. A free account is fine.")}</p>
        <ol className="how-paste">
          <li><b>{L("프롬프트를 복사해요", "Copy the prompt")}</b>
            <p className="fine">{L("넣은 자료가 함께 들어 있어요. 고른 AI 회사로 자료가 전달되니, 밖에 보내면 안 되는 내용은 먼저 빼 주세요.", "It includes your material, which will go to the AI company you choose. Remove anything that mustn’t leave your organisation first.")}</p>
            <div className="actions"><button type="button" className="btn primary" onClick={() => copy(prompt).then(ok => { if (!ok) setShowPrompt(true) })}>{L("프롬프트 복사", "Copy prompt")}</button><button type="button" className="btn quiet" aria-expanded={showPrompt} onClick={() => setShowPrompt(v => !v)}>{showPrompt ? L("접기", "Hide") : L("내용 보기", "View")}</button><span className="fine" role="status">{msg}</span></div>
            {showPrompt && <textarea id="prompt" className="prompt" readOnly rows={10} aria-label={L("프롬프트", "Prompt")} value={prompt} onFocus={e => e.target.select()} />}</li>
          <li><b>{L("AI 대화창에 붙여 넣고 보내요", "Paste it into the AI chat and send")}</b><p className="fine">{L("괄호와 따옴표가 많은 답이 나오면 정상이에요.", "The answer will be full of brackets and quotes. That’s expected.")}</p></li>
          <li><b>{L("AI의 답을 통째로 복사해 여기에 붙여 넣어요", "Copy the whole answer and paste it here")}</b>
            <textarea id="pasted" rows={6} aria-label={L("AI의 답", "The AI’s answer")} placeholder={L("AI의 답을 여기에 붙여 넣으세요", "Paste the AI’s answer here")} value={d.pasted} onChange={e => set({ pasted: e.target.value })} /></li>
        </ol>
        <div className="actions"><button type="button" className="btn primary" disabled={!d.pasted.trim()} onClick={take}>{L("퀘스트로 바꾸기", "Turn into quests")}</button><button type="button" className="btn" onClick={() => set({ step: "material" })}>{L("자료 고치기", "Edit material")}</button></div>
      </>}

      {d.step === "review" && d.pack && <>
        <h2>{d.way === "self" ? L("문제와 정답을 적어 주세요", "Write your questions and answers") : L("저장하기 전에 확인해 주세요", "Check it before saving")}</h2>
        <p className="lead">{d.way === "self" ? L("항목을 눌러 펼치고 채워 주세요. 필요 없는 문제는 빼도 돼요.", "Open each item and fill it in. You can remove questions you don’t need.") : L("AI가 틀릴 수 있으니 정답을 꼭 봐 주세요. 누르면 바로 고칠 수 있어요.", "The AI can be wrong, so do check the answers. Click any item to edit it.")}</p>
        {d.dropped > 0 && <p className="callout yellow">{L(`형식이 맞지 않는 퀘스트 ${d.dropped}개는 뺐어요.`, `${d.dropped} quest(s) in the wrong format were left out.`)}</p>}
        <div className="pair">
          <label className="field"><b>{L("어떤 일의 인수인계인가요", "What role is this handover for?")}</b><input id="role" type="text" maxLength={60} placeholder={L("예: 축제 부스 담당", "e.g. Festival booth lead")} value={d.role} onChange={e => set({ role: e.target.value })} /></label>
          <label className="field"><b>{L("선배 이름", "Mentor’s name")}</b><input id="senior" type="text" maxLength={30} placeholder={me?.name || L("후임자에게 보이는 이름", "The name newcomers will see")} value={d.senior} onChange={e => set({ senior: e.target.value })} /></label>
        </div>
        <Editor pack={d.pack} onChange={pack => set({ pack })} blankManual />
        {!me?.connected && <div className="callout blue next"><div><b>{L("저장하려면 노션을 연결해 주세요", "Connect Notion to save")}</b><p>{L("무료 계정이면 돼요. 회원님 노션의 개인 페이지에 새로 만들고, 고른 페이지 말고는 볼 수 없어요. 쓰던 내용은 그대로 남아 있어요.", "A free account is enough. We create new pages in your private section and can only see pages you choose. Your draft stays here.")}</p></div>
          <a className="btn primary" href="/auth/notion">{L("노션으로 연결", "Connect Notion")}</a></div>}
        <div className="actions sticky">
          <button type="button" className="btn primary" disabled={busy || !me?.connected || !d.role.trim() || todo > 0} onClick={save}>{busy ? L("노션에 만드는 중", "Creating in Notion") : L("노션에 저장하기", "Save to Notion")}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => set({ step: d.way === "self" ? "material" : "paste" })}>{L("뒤로", "Back")}</button>
          <span className="fine" role="status">{busy ? L("10초쯤 걸려요. 창을 닫지 마세요.", "This takes about 10 seconds. Keep this page open.") : todo ? L(`채울 문제가 ${todo}개 남았어요`, `${todo} question(s) still need filling in`) : !d.role.trim() ? L("어떤 일의 인수인계인지 적어 주세요", "Add what role this is for") : ""}</span>
        </div>
      </>}
      {error && <p className="callout red pre" role="alert">{error}</p>}
    </section>
  )
}
