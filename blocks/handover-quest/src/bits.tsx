import { kindName, L, setLang, statusName, useLang, type Lang } from "./i18n"
import type { Kind, Status } from "./rules"

type Tone = "gray" | "blue" | "green" | "yellow" | "orange" | "red" | "purple"
const STATUS: Record<Status, Tone> = {
  잠김: "gray", "도전 가능": "blue", 제출함: "yellow", "다시 도전": "orange", "선배 도움": "red", "승인 대기": "purple", 통과: "green",
}
const KIND: Record<Kind, Tone> = { "상황 선택": "orange", "빈칸 채우기": "blue", "순서 맞추기": "purple", 실전: "green", 보스: "red" }

export const Tag = ({ tone = "gray", children }: { tone?: Tone; children: React.ReactNode }) => <span className={`tag ${tone}`}>{children}</span>
export const StatusTag = ({ s }: { s: Status }) => <span className={`tag dot ${STATUS[s]}`}>{statusName(s)}</span>
export const KindTag = ({ k }: { k: Kind }) => <Tag tone={KIND[k]}>{kindName(k)}</Tag>

const PATHS = {
  person: "M10 10.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3.500 17c.6-3 3.200-4.500 6.500-4.500s5.900 1.500 6.500 4.500",
  flag: "M5 17.500V3M5 4h9.500l-2 3 2 3H5",
  list: "M7.500 5h9M7.500 10h9M7.500 15h9M3.500 5h.1M3.500 10h.1M3.500 15h.1",
  star: "M10 2.800l2.200 4.600 5 .7-3.600 3.500.9 5L10 14.200l-4.500 2.400.9-5L2.800 8.100l5-.7z",
  clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4.200l2.700 1.600",
  file: "M5 2.500h6.500L15.500 6.500v11H5zM11.500 2.500v4h4",
  plus: "M10 4v12M4 10h12",
  link: "M8.500 11.500l3-3M7 9L5 11a2.900 2.900 0 0 0 4 4l2-2M9 7l2-2a2.900 2.900 0 0 1 4 4l-2 2",
  book: "M4 3.500h8.500a2.500 2.500 0 0 1 2.500 2.500v11H6.500A2.500 2.500 0 0 1 4 14.500zM4 14.500A2.500 2.500 0 0 1 6.500 12H15",
  board: "M3.500 4h3.500v12H3.500zM8.500 4H12v8H8.500zM13.500 4H17v5h-3.500z",
  table: "M3 4.500h14v11H3zM3 8.500h14M8 8.500v7",
  text: "M4 5.500V4h12v1.500M10 4v12M7.500 16h5",
  calendar: "M3.500 5h13v11.500h-13zM3.500 8.500h13M7 3v3M13 3v3",
  up: "M5 12l5-5 5 5",
  down: "M5 8l5 5 5-5",
  menu: "M3.500 5.500h13M3.500 10h13M3.500 14.500h13",
  home: "M3.500 9L10 3.500 16.500 9v7.500h-4.500v-4.500H8v4.500H3.500z",
  spark: "M10 3l1.700 5.300L17 10l-5.300 1.700L10 17l-1.700-5.300L3 10l5.300-1.700z",
  loop: "M4 9a6 6 0 0 1 10.500-3L16 7.500M16 4v3.500h-3.500M16 11a6 6 0 0 1-10.500 3L4 12.500M4 16v-3.500h3.500",
  close: "M5 5l10 10M15 5L5 15",
  back: "M12 4l-6 6 6 6",
  edit: "M4 16l.8-3.300L13.500 4l2.500 2.500-8.700 8.700z",
  trash: "M4 5.500h12M8 5.500V3.500h4v2M5.500 5.500l.7 11h7.600l.7-11",
  check: "M4.500 10.500l3.500 3.500 7.500-8",
  send: "M10 16V4M5 9l5-5 5 5",
} as const
export const Ico = ({ n, size = 18 }: { n: keyof typeof PATHS; size?: number }) => (
  <svg className="ico" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
    <path d={PATHS[n]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const LANGS: [Lang, string, string][] = [["ko", "KOR", "한국어"], ["en", "ENG", "English"]]
/** 누르면 화면 전체의 언어가 바뀐다. */
export const LangToggle = () => {
  const now = useLang()
  return (
    <div className="lang" role="group" aria-label={L("언어", "Language")}>
      {LANGS.map(([l, short, full]) => <button type="button" key={l} id={`lang-${l}`} lang={l} aria-label={full} aria-pressed={now === l} onClick={() => setLang(l)}>{short}</button>)}
    </div>
  )
}

/** 노션 페이지의 속성 한 줄. */
export const Prop = ({ icon, name, children }: { icon: keyof typeof PATHS; name: string; children: React.ReactNode }) => (
  <div className="prop-row"><dt><Ico n={icon} />{name}</dt><dd>{children}</dd></div>
)

/**
 * 노션은 블록 안의 form 제출을 막고 submit 이벤트도 보내지 않는다. 그래서 form 대신 버튼과 엔터 키를 직접 받는다.
 * 한글을 조합하는 중에 누른 엔터는 글자를 확정하는 것이므로 무시한다.
 */
export const onEnter = (send: () => unknown) => (e: React.KeyboardEvent) => {
  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
    e.preventDefault()
    void send()
  }
}
