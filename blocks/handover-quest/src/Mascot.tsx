import { L } from "./i18n"
export type Mood = "idle" | "happy" | "think" | "oops"

/** 로션이. 팀의 캐릭터를 표정이 바뀌는 선화로 다시 그렸다. */
export function Mascot({ mood = "idle", size = 120 }: { mood?: Mood; size?: number }) {
  const line = { fill: "none", stroke: "#151515", strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" } as const
  return (
    <svg className={`mascot ${mood}`} viewBox="0 0 120 176" width={size} height={(size * 176) / 120} role="img" aria-label={L("로션이", "Lotion")}>
      <ellipse className="shade" cx="60" cy="170" rx="42" ry="5" />
      <g className="pump">
        <path d="M14 14 L40 5 H66 Q74 5 74 13 V20 H22 Q17 20 14 14Z" {...line} style={{ fill: "#b9dcff" }} />
        <path d="M53 20 H67 V34 H53Z" {...line} style={{ fill: "#fff" }} />
        <path d="M43 52 V40 Q43 34 49 34 H71 Q77 34 77 40 V52Z" {...line} style={{ fill: "#b9dcff" }} />
      </g>
      <path d="M18 162 V94 Q18 52 60 52 Q102 52 102 94 V162 Q102 168 95 168 H25 Q18 168 18 162Z" {...line} style={{ fill: "#fff" }} />
      <g className="face">
        {mood === "happy" ? (
          <path d="M36 90 q6 -9 12 0 M66 90 q6 -9 12 0" {...line} />
        ) : (
          <g className="eyes" transform={mood === "think" ? "translate(3 -4)" : undefined}>
            <circle cx="43" cy="90" r="4.4" fill="#151515" />
            <circle cx="71" cy="90" r="4.4" fill="#151515" />
          </g>
        )}
        {mood !== "happy" && <path d={mood === "oops" ? "M34 80 l13 -5 M80 80 l-13 -5" : "M33 79 q9 -10 18 -2 M62 77 q9 -8 18 2"} {...line} />}
        <path d="M58 86 L49 112 H61" {...line} />
        {mood === "happy" && <path d="M66 112 q8 7 14 -2" {...line} />}
        {mood === "oops" && <path d="M90 66 q8 10 0 14 q-8 -4 0 -14Z" {...line} strokeWidth={3} style={{ fill: "#b9dcff" }} />}
      </g>
      <path d="M12 116 Q14 104 22 106 Q48 138 102 150 Q104 160 98 168 H25 Q8 160 12 116Z" {...line} style={{ fill: "#fff" }} />
      <path d="M108 116 Q106 104 98 106 Q78 130 40 141 M108 116 Q112 140 101 152 M20 130 Q44 152 82 160" {...line} />
    </svg>
  )
}
