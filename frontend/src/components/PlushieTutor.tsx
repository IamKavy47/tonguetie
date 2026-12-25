"use client";
/**
 * TongueTie's plushie tutor: inline SVG plus CSS keyframes, no image files.
 *
 *   <PlushieTutor mood="listening" />
 *   <PlushieTutor mood="roasting" isSpeaking={audioIsPlaying} />
 *
 * `mood` picks the face and the body animation; layers cross-fade on change.
 * `isSpeaking` runs the mouth animation in any mood. It follows audio play/pause,
 * not loudness, so it is not true lip-sync.
 */
import { useId, type CSSProperties, type ReactNode } from "react";

export type Mood = "idle" | "listening" | "thinking" | "talking" | "roasting" | "flag" | "celebrating";

type Props = {
  mood?: Mood;
  isSpeaking?: boolean;
  className?: string;
  style?: CSSProperties;
};

const INK = "#4A2C32";
const FUR = "#F8AEA2";
const FUR_DARK = "#EE9489";
const STITCH = "#B75F5B";

const DESCRIPTION: Record<Mood, string> = {
  idle: "relaxing",
  listening: "listening",
  thinking: "thinking",
  talking: "talking",
  roasting: "looking smug",
  flag: "surprised by a mistake",
  celebrating: "celebrating",
};

const CSS = `
.plushie { display:block; overflow:visible; }
.plushie :is(.pose,.body,.shadow,.blink,.arm,.ear,.wave,.dot,.flare,.sweat,.pop,.spark,.mouth-open) { transform-box: fill-box; transform-origin: center; }
.plushie .layer { opacity:0; visibility:hidden; transition: opacity .25s, visibility .25s; }
.plushie .layer.on { opacity:1; visibility:visible; }
.plushie .pose { transition: transform .45s cubic-bezier(.34,1.56,.64,1); transform-origin: 50% 100%; }
.plushie .body { transform-origin: 50% 100%; animation: pl-breathe 3.6s ease-in-out infinite; }
.plushie .shadow { animation: pl-shadow 3.6s ease-in-out infinite; }
.plushie .blink { animation: pl-blink 4.8s infinite; }
.plushie .arm, .plushie .ear { transition: transform .45s cubic-bezier(.34,1.56,.64,1); }
.plushie .arm-l { transform-origin: 85% 15%; }
.plushie .arm-r { transform-origin: 15% 15%; }

.plushie[data-mood="listening"] .pose { transform: translateY(-6px) rotate(-5deg); }
.plushie[data-mood="listening"] .ear { transform: translateY(-5px) scale(1.08); }
.plushie[data-mood="thinking"] .pose { transform: rotate(4deg); }
.plushie[data-mood="thinking"] .arm-r { transform: rotate(-70deg); }
.plushie[data-mood="talking"] .body { animation: pl-bob .9s ease-in-out infinite; }
.plushie[data-mood="roasting"] .body { animation: pl-shake 2.2s ease-in-out infinite; }
.plushie[data-mood="flag"] .body { animation: pl-jolt .55s ease-out 1, pl-breathe 3.6s .55s ease-in-out infinite; }
.plushie[data-mood="flag"] .arm-l { transform: rotate(35deg); }
.plushie[data-mood="flag"] .arm-r { transform: rotate(-35deg); }
.plushie[data-mood="celebrating"] .body { animation: pl-hop 1s cubic-bezier(.3,.7,.4,1) infinite; }
.plushie[data-mood="celebrating"] .arm-l { transform: rotate(70deg); }
.plushie[data-mood="celebrating"] .arm-r { transform: rotate(-70deg); }

.plushie .wave { animation: pl-wave 1.5s ease-out infinite; }
.plushie .dot { animation: pl-dot 1.1s ease-in-out infinite; }
.plushie .flare { animation: pl-flare 1.1s ease-in-out infinite; }
.plushie .sweat { animation: pl-sweat 1.4s ease-in infinite; }
.plushie .pop { animation: pl-pop .5s cubic-bezier(.34,1.56,.64,1) both; transform-origin: 20% 100%; }
.plushie .spark { animation: pl-spark 1.2s ease-in-out infinite; }
.plushie .mouth-open { animation: pl-talk .34s ease-in-out infinite; transform-origin: 50% 0; }

@keyframes pl-breathe { 0%,100% { transform: translateY(0) scale(1,1); } 50% { transform: translateY(-5px) scale(.99,1.015); } }
@keyframes pl-shadow { 0%,100% { transform: scale(1); } 50% { transform: scale(.93); } }
@keyframes pl-blink { 0%,92%,100% { transform: scaleY(1); } 95% { transform: scaleY(.08); } }
@keyframes pl-bob { 0%,100% { transform: translateY(0) rotate(-1.5deg); } 50% { transform: translateY(-7px) rotate(1.5deg); } }
@keyframes pl-shake { 0%,60%,100% { transform: rotate(0); } 66% { transform: rotate(-3deg); } 72% { transform: rotate(3deg); } 78% { transform: rotate(-2deg); } 84% { transform: rotate(1deg); } }
@keyframes pl-jolt { 30% { transform: translateY(-12px) scale(.96,1.05); } 65% { transform: scale(1.04,.96); } }
@keyframes pl-hop { 0%,100% { transform: translateY(0) scale(1.04,.96); } 45% { transform: translateY(-22px) scale(.97,1.04); } }
@keyframes pl-wave { 0% { opacity:0; transform: scale(.7); } 35% { opacity:1; } 100% { opacity:0; transform: scale(1.15); } }
@keyframes pl-dot { 0%,100% { transform: translateY(0); opacity:.45; } 50% { transform: translateY(-8px); opacity:1; } }
@keyframes pl-flare { 0%,100% { opacity:.35; transform: scale(1); } 50% { opacity:.85; transform: scale(1.18); } }
@keyframes pl-sweat { 0% { transform: translateY(-4px); opacity:0; } 30% { opacity:1; } 100% { transform: translateY(16px); opacity:0; } }
@keyframes pl-pop { from { opacity:0; transform: scale(0) rotate(-25deg); } }
@keyframes pl-spark { 0%,100% { transform: scale(.35) rotate(0); opacity:.3; } 50% { transform: scale(1) rotate(45deg); opacity:1; } }
@keyframes pl-talk { 0%,100% { transform: scaleY(.25); } 50% { transform: scaleY(1); } }

@media (prefers-reduced-motion: reduce) {
  .plushie *, .plushie { animation: none !important; transition: none !important; }
}
`;

const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

function Layer({ on, children }: { on: boolean; children: ReactNode }) {
  return <g className={on ? "layer on" : "layer"}>{children}</g>;
}

const Star = ({ x, y, s, d }: { x: number; y: number; s: number; d: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="spark" style={delay(d)} d="M0-10C1.5-3 3-1.5 10 0 3 1.5 1.5 3 0 10-1.5 3-3 1.5-10 0-3-1.5-1.5-3 0-10Z" fill="#F4B63F" />
  </g>
);

export default function PlushieTutor({ mood = "idle", isSpeaking = false, className, style }: Props) {
  const fur = useId();
  const is = (...moods: Mood[]) => moods.includes(mood);
  const line = { fill: "none", stroke: INK, strokeWidth: 5, strokeLinecap: "round" as const };
  const stitch = { fill: "none", stroke: STITCH, strokeWidth: 1.8, strokeDasharray: "5 5", strokeLinecap: "round" as const, opacity: 0.7 };

  return (
    <>
      <style href="plushie-tutor" precedence="default">{CSS}</style>
      <svg
        viewBox="0 0 240 240"
        className={className ? `plushie ${className}` : "plushie"}
        style={style}
        data-mood={mood}
        data-speaking={isSpeaking}
        role="img"
        aria-label={`Plushie tutor, ${isSpeaking ? "talking" : DESCRIPTION[mood]}`}
      >
        <defs>
          <radialGradient id={fur} cx="40%" cy="30%" r="80%">
            <stop offset="0" stopColor="#FFC9BD" />
            <stop offset="1" stopColor={FUR} />
          </radialGradient>
        </defs>

        <ellipse className="shadow" cx="120" cy="222" rx="70" ry="8" fill={INK} opacity=".12" />

        <g className="pose">
          <g className="body">
            {/* ears, feet, body, arms */}
            {[72, 168].map((x) => (
              <g key={x} className="ear">
                <circle cx={x} cy="62" r="23" fill={FUR} />
                <circle cx={x} cy="62" r="11" fill="#FFD9CF" />
              </g>
            ))}
            <ellipse cx="88" cy="211" rx="24" ry="13" fill={FUR_DARK} />
            <ellipse cx="152" cy="211" rx="24" ry="13" fill={FUR_DARK} />
            <path d="M120 48C180 48 204 92 206 140C208 192 176 214 120 214S32 192 34 140C36 92 60 48 120 48Z" fill={`url(#${fur})`} />
            <ellipse cx="120" cy="178" rx="46" ry="29" fill="#FFE3D9" />
            <path d="M120 52V78" {...stitch} />
            <path d="M120 58C172 58 194 98 196 142C198 182 174 203 120 204S42 182 44 142C46 98 68 58 120 58Z" {...stitch} opacity={0.35} />
            <ellipse cx="120" cy="178" rx="39" ry="23" {...stitch} />
            <g className="arm arm-l"><ellipse cx="42" cy="157" rx="15" ry="26" transform="rotate(24 42 157)" fill={FUR_DARK} /></g>
            <g className="arm arm-r"><ellipse cx="198" cy="157" rx="15" ry="26" transform="rotate(-24 198 157)" fill={FUR_DARK} /></g>
            {/* the tie in TongueTie */}
            <path d="M120 158 102 149V169ZM120 158 138 149V169Z" fill="#5B7DB1" stroke="#5B7DB1" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="120" cy="158" r="5.5" fill="#40608F" />

            {/* cheeks */}
            <ellipse cx="68" cy="133" rx="13" ry="8" fill="#F2706F" opacity=".45" />
            <ellipse cx="172" cy="133" rx="13" ry="8" fill="#F2706F" opacity=".45" />
            <Layer on={is("roasting")}>
              <ellipse className="flare" cx="68" cy="133" rx="17" ry="11" fill="#F4622F" />
              <ellipse className="flare" cx="172" cy="133" rx="17" ry="11" fill="#F4622F" />
            </Layer>

            {/* eyes */}
            <Layer on={is("idle", "talking")}>
              <g className="blink">
                {[90, 150].map((x) => (
                  <g key={x}><circle cx={x} cy="112" r="9" fill={INK} /><circle cx={x + 3} cy="109" r="3" fill="#fff" /></g>
                ))}
              </g>
            </Layer>
            <Layer on={is("listening", "flag")}>
              {[90, 150].map((x) => (
                <g key={x}>
                  <circle cx={x} cy="110" r="14" fill="#fff" />
                  <circle cx={x} cy="111" r={mood === "flag" ? 6 : 10} fill={INK} />
                  <circle cx={x + 3} cy="107" r="3" fill="#fff" />
                </g>
              ))}
            </Layer>
            <Layer on={is("thinking")}>
              {[90, 150].map((x) => (
                <g key={x}>
                  <circle cx={x + 4} cy="109" r="7" fill={INK} />
                  <path d={`M${x - 11} 104 Q${x + 2} 98 ${x + 14} 101`} {...line} />
                </g>
              ))}
            </Layer>
            <Layer on={is("roasting")}>
              {[90, 150].map((x) => (
                <path key={x} d={`M${x - 10} 110 H${x + 10} A10 10 0 0 1 ${x - 10} 110Z`} fill={INK} />
              ))}
              <path d="M76 90 104 101M164 90 136 101" {...line} />
            </Layer>
            <Layer on={is("celebrating")}>
              <path d="M78 116 90 103 102 116M138 116 150 103 162 116" {...line} strokeLinejoin="round" />
            </Layer>

            {/* mouth: speaking replaces the resting shape */}
            <Layer on={isSpeaking}>
              <g className="mouth-open">
                <path d="M104 130 H136 C136 154 104 154 104 130Z" fill={INK} />
                <ellipse cx="120" cy="143" rx="9" ry="5" fill="#F2706F" />
              </g>
            </Layer>
            <Layer on={!isSpeaking && is("idle", "listening")}>
              <path d="M107 132 Q120 143 133 132" {...line} />
            </Layer>
            <Layer on={!isSpeaking && is("talking", "celebrating")}>
              <path d="M104 130 H136 C136 152 104 152 104 130Z" fill={INK} />
              <ellipse cx="120" cy="142" rx="8" ry="4" fill="#F2706F" />
            </Layer>
            <Layer on={!isSpeaking && is("thinking")}>
              <path d="M111 137 Q120 133 130 135" {...line} />
            </Layer>
            <Layer on={!isSpeaking && is("roasting")}>
              <path d="M104 136 Q124 145 139 127" {...line} />
              <path d="M112 140 Q114 153 123 151 Q130 149 128 139Z" fill="#F2706F" />
            </Layer>
            <Layer on={!isSpeaking && is("flag")}>
              <ellipse cx="120" cy="138" rx="9" ry="11" fill={INK} />
            </Layer>
          </g>
        </g>

        {/* mood extras */}
        <Layer on={is("listening")}>
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <path className="wave" style={delay(i * 0.35)} d={`M${38 - i * 13} ${40 - i * 4} Q${24 - i * 15} 62 ${38 - i * 13} ${84 + i * 4}`} fill="none" stroke="#E4785F" strokeWidth="4" strokeLinecap="round" />
              <path className="wave" style={delay(i * 0.35)} d={`M${202 + i * 13} ${40 - i * 4} Q${216 + i * 15} 62 ${202 + i * 13} ${84 + i * 4}`} fill="none" stroke="#E4785F" strokeWidth="4" strokeLinecap="round" />
            </g>
          ))}
        </Layer>
        <Layer on={is("thinking")}>
          {[[166, 36, 5], [186, 24, 7], [211, 14, 9]].map(([x, y, r], i) => (
            <circle key={x} className="dot" style={delay(i * 0.18)} cx={x} cy={y} r={r} fill="#8C6B76" />
          ))}
        </Layer>
        <Layer on={is("flag")}>
          <path className="sweat" d="M47 78 C47 78 37 93 37 99 A10 10 0 0 0 57 99 C57 93 47 78 47 78Z" fill="#8CCBEB" />
          {is("flag") && (
            <g className="pop">
              <path d="M199 72V20" stroke={INK} strokeWidth="4" strokeLinecap="round" />
              <path d="M201 21 232 29 201 43Z" fill="#E5533D" />
              <path d="M201 43 224 49 201 57Z" fill="#F4B63F" />
            </g>
          )}
        </Layer>
        <Layer on={is("celebrating")}>
          <Star x={32} y={58} s={1.3} d={0} />
          <Star x={208} y={48} s={1.6} d={0.35} />
          <Star x={120} y={20} s={1} d={0.7} />
          <Star x={218} y={128} s={0.9} d={0.5} />
          <Star x={22} y={130} s={0.8} d={0.2} />
        </Layer>
      </svg>
    </>
  );
}
