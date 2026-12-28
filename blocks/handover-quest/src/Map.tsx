import { useEffect, useRef } from "react"
import { L, statusName } from "./i18n"
import type { Kind, Quest, Status } from "./rules"
import { Mascot } from "./Mascot"

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const
const ICON: Record<Kind, React.ReactNode> = {
  "상황 선택": <path {...S} d="M12 21V11M12 11L5 4M12 11l7-7M5 9V4h5M19 9V4h-5" />,
  "빈칸 채우기": <path {...S} d="M4 20h16M6 15.5 16.5 5l2.5 2.5L8.5 18H6z" />,
  "순서 맞추기": <path {...S} d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v4M4 11h2.5L4 14h2.5M4 17h2.2v3.5H4" />,
  실전: <path {...S} d="M8 4h8v4H8zM8 6H5v15h14V6h-3M9 14.5l2.2 2.2 4.300-4.700" />,
  보스: <path {...S} d="M4 8l4 4 4-7 4 7 4-4-2 11H6z" />,
}
const MARK: Partial<Record<Status, React.ReactNode>> = {
  통과: <path {...S} strokeWidth={2.6} d="M5 12.500l4.500 4.500L19 7" />,
  잠김: <path {...S} d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />,
  제출함: <path {...S} d="M7 4h10M7 20h10M8 4c0 5 8 6 8 16M16 4c0 5-8 6-8 16" />,
  "승인 대기": <path {...S} d="M7 4h10M7 20h10M8 4c0 5 8 6 8 16M16 4c0 5-8 6-8 16" />,
  "선배 도움": <path {...S} d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .6-1.500 1.200-1.500 2.300M12 18.500v.1" />,
}
export function Icon({ d }: { d: React.ReactNode }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{d}</svg>
}

const P = { stroke: "var(--ink)", strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round", fill: "var(--paper)" } as const
/** 길가의 소품. 인수인계에서 늘 만나는 물건들이다. */
const PROPS: React.ReactNode[] = [
  <svg key="cabinet" viewBox="0 0 64 76" width="54"><path {...P} d="M8 6h48v64H8zM8 27h48M8 48h48M26 16h12M26 37h12M26 58h12" /><path {...P} d="M20 6l4-4h26v4" /></svg>,
  <svg key="papers" viewBox="0 0 76 60" width="66"><path {...P} d="M8 46h54v8H8zM12 38h54v8H12zM6 30h54v8H6z" /><path {...P} d="M18 6l30-3 3 24-30 3zM25 12l17-2M26 18l17-2" /></svg>,
  <svg key="calendar" viewBox="0 0 64 64" width="54"><path {...P} d="M7 12h50v44H7z" /><path d="M7 12h50v12H7z" fill="var(--hill)" stroke="var(--ink)" strokeWidth="1.8" /><path {...P} d="M20 6v11M44 6v11M18 34h6M30 34h6M42 34h5M18 45h6M30 45h6" /></svg>,
  <svg key="coins" viewBox="0 0 70 56" width="58"><path {...P} d="M6 20v26c0 5 28 5 28 0V20" /><ellipse {...P} cx="20" cy="20" rx="14" ry="5" /><path {...P} d="M6 29c0 5 28 5 28 0M6 38c0 5 28 5 28 0M38 36v10c0 5 26 5 26 0V36" /><ellipse {...P} cx="51" cy="36" rx="13" ry="5" /></svg>,
  <svg key="plant" viewBox="0 0 54 76" width="44"><path {...P} d="M13 48h28l-4 24H17z" /><path d="M27 48V26M27 34C10 34 8 20 10 14c12 0 17 8 17 20zM27 28C44 28 46 14 44 6 32 6 27 16 27 28z" fill="var(--hill)" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" /></svg>,
  <svg key="mail" viewBox="0 0 70 52" width="58"><path {...P} d="M5 6h60v40H5zM5 8l30 22L65 8" /></svg>,
]

const Gate = () => (
  <svg className="gate-art" viewBox="0 0 120 116" width="104" aria-hidden="true">
    <path {...P} d="M14 112V40h18v10h14V40h28v10h14V40h18v72z" />
    <path {...P} d="M60 40V8" />
    <path d="M60 9h28l-8 8 8 8H60z" fill="var(--hill)" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
)

export function QuestMap(props: { quests: Quest[]; selected?: string | null; current?: string | null; onSelect?(id: string): void }) {
  const { quests, selected, current, onSelect } = props
  const box = useRef<HTMLDivElement>(null)
  const n = quests.length
  const width = Math.max(n * 116 + 60, 320)
  const height = 224
  const at = quests.map((q, i) => ({
    q,
    x: n === 1 ? 50 : 9 + (i * 80) / (n - 1),
    y: q.kind === "보스" ? 146 : i % 2 ? 98 : 158,
  }))
  const seg = (a: (typeof at)[0], b: (typeof at)[0]) => {
    const m = (a.x + b.x) / 2
    return `M${a.x} ${a.y} C${m} ${a.y} ${m} ${b.y} ${b.x} ${b.y}`
  }
  const here = at.find(p => p.q.id === current) ?? [...at].reverse().find(p => p.q.status === "통과") ?? at[0]
  const hereX = here?.x ?? 0

  useEffect(() => {
    const el = box.current
    if (el) el.scrollTo({ left: (hereX / 100) * el.scrollWidth - el.clientWidth / 2, behavior: "smooth" })
  }, [hereX])

  return (
    <div className="map-box">
        <svg className="hills" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 58 C14 40 26 46 40 58 S70 74 82 56 S96 44 100 48 V100 H0Z" fill="var(--hill)" opacity=".55" />
          <path d="M0 84 C18 70 34 78 52 84 S84 92 100 78 V100 H0Z" fill="var(--hill)" />
        </svg>
    <div className="map" ref={box} tabIndex={onSelect ? 0 : undefined} role={onSelect ? "group" : "img"} aria-label={L("퀘스트 지도", "Quest map")}>
      <div className="land" style={{ minWidth: width, height }}>
        <svg className="road" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {at.slice(1).map((b, i) => {
            const a = at[i]!
            return <path key={b.q.id} d={seg(a, b)} className={a.q.status === "통과" ? "walked" : ""} />
          })}
        </svg>
        {at.slice(0, -1).map((p, i) => (
          <span key={p.q.id} className="prop" style={{ left: `${p.x + (i % 2 ? 4.500 : 5)}%`, top: i % 2 ? 160 : 22 }} aria-hidden="true">
            {PROPS[i % PROPS.length]}
          </span>
        ))}
        {at.map(({ q, x, y }) => {
          const boss = q.kind === "보스"
          return (
            <div key={q.id} className="stop" style={{ left: `${x}%`, top: y }}>
              {boss && <Gate />}
              <button
                className={`node s-${q.status.replace(" ", "-")}${selected === q.id ? " sel" : ""}`}
                disabled={!onSelect}
                onClick={() => onSelect?.(q.id)}
                aria-label={L(`퀘스트 ${q.no}, ${q.title}, ${q.status}`, `Quest ${q.no}, ${q.title}, ${statusName(q.status)}`)}
                aria-current={selected === q.id ? "true" : undefined}
              >
                <Icon d={MARK[q.status] ?? ICON[q.kind]} />
              </button>
            </div>
          )
        })}
        {here && (
          <div className="walker" style={{ left: `${here.x}%`, top: here.y - 25 }} aria-hidden="true">
            <Mascot mood={quests.every(q => q.status === "통과") ? "happy" : "idle"} size={40} />
          </div>
        )}
      </div>
    </div>
    </div>
  )
}
export const kindIcon = (k: Kind) => ICON[k]
