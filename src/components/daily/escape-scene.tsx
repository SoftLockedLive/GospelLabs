/**
 * The Escape room's drawings: four rooms and the things in them, as flat shapes (no gradients, no glow). They keep
 * their own colours in every theme, like a painting; names and states are on the buttons over them, never only here.
 */
import type { EscapeRoomPuzzle } from "@/domain/daily/schema";

type Scene = EscapeRoomPuzzle["content"]["scene"];
type Prop = EscapeRoomPuzzle["content"]["objects"][number]["prop"];

const LINE = "#241c16";

function Stones({ fill, line }: { fill: string; line: string }) {
  return (
    <>
      <rect width="300" height="340" fill={fill} />
      <g stroke={line} strokeWidth="2" fill="none">
        {[45, 90, 135, 180, 225].map((y, row) => (
          <path key={y} d={`M0 ${y}H300 ${[30, 90, 150, 210, 270].map((x) => `M${x + (row % 2) * 30} ${y - 45}V${y}`).join(" ")}`} />
        ))}
      </g>
    </>
  );
}

export function SceneArt({ scene }: { scene: Scene }) {
  return (
    <svg aria-hidden viewBox="0 0 300 340" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      {scene === "den" && (
        <>
          <Stones fill="#5b4a3c" line="#4b3c30" />
          <path d="M0 250Q80 232 150 246T300 240V340H0Z" fill="#a98355" />
          {/* Two lions, asleep. */}
          {[70, 225].map((x) => (
            <g key={x} transform={`translate(${x} 306)`}>
              <ellipse cx="14" cy="4" rx="36" ry="15" fill="#d9a24f" />
              <circle cx="-20" cy="-2" r="18" fill="#8f5526" />
              <circle cx="-20" cy="0" r="11" fill="#e3b264" />
              <path d="M-26 -1q2 2 4 0M-18 -1q2 2 4 0" stroke={LINE} strokeWidth="1.5" fill="none" />
            </g>
          ))}
        </>
      )}
      {scene === "prison" && (
        <>
          <Stones fill="#46505c" line="#3a434e" />
          <rect y="262" width="300" height="78" fill="#2f363f" />
          <path d="M0 262H300" stroke="#262c33" strokeWidth="4" />
        </>
      )}
      {scene === "town" && (
        <>
          <rect width="300" height="340" fill="#1e2b4d" />
          {[[30, 40], [88, 22], [140, 60], [205, 28], [262, 52], [60, 92], [238, 98]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="2" fill="#f6e7b4" />
          ))}
          <path d="M0 190Q70 140 150 180T300 160V340H0Z" fill="#33456b" />
          <g fill="#c9a878">
            <rect x="0" y="176" width="86" height="90" />
            <rect x="104" y="150" width="84" height="116" />
            <rect x="208" y="184" width="92" height="82" />
          </g>
          <g fill="#ffd98a">
            {[[18, 190], [52, 190], [122, 164], [156, 164], [226, 198], [262, 198]].map(([x, y]) => (
              <rect key={x} x={x} y={y} width="14" height="18" rx="7" />
            ))}
          </g>
          <path d="M0 264H300V340H0Z" fill="#8a6d4b" />
        </>
      )}
      {scene === "ark" && (
        <>
          <rect width="300" height="340" fill="#8c6239" />
          <g stroke="#74502d" strokeWidth="3">
            {[38, 76, 114, 152, 190, 228].map((y) => (
              <path key={y} d={`M0 ${y}H300`} />
            ))}
          </g>
          <path d="M22 0V264M278 0V264" stroke="#5d3f22" strokeWidth="14" />
          <rect y="264" width="300" height="76" fill="#c49a5a" />
        </>
      )}
    </svg>
  );
}

/** One thing in the room, 64×64. `open` draws a lock's thing opened. */
export function PropArt({ prop, open = false, className }: { prop: Prop; open?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={className} stroke={LINE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      {prop === "scroll" && (
        <>
          <rect x="14" y="12" width="36" height="40" fill="#f3e3bd" />
          <rect x="9" y="7" width="46" height="9" rx="4.5" fill="#d8b87a" />
          <rect x="9" y="48" width="46" height="9" rx="4.5" fill="#d8b87a" />
          <path d="M21 24H43M21 32H43M21 40H35" />
        </>
      )}
      {prop === "tablet" && (
        <>
          <path d="M12 57V24Q12 7 32 7T52 24V57Z" fill="#b9b2a5" />
          <path d="M22 25H42M22 34H42M22 43H36" />
        </>
      )}
      {prop === "chest" && (
        <>
          <path d={open ? "M8 26L12 6H52L56 26Z" : "M8 30Q8 14 20 14H44Q56 14 56 30Z"} fill="#a0662f" />
          <rect x="8" y="30" width="48" height="26" fill={open ? "#7b4b20" : "#b9783a"} />
          {!open && <rect x="26" y="25" width="12" height="14" rx="2" fill="#f0c755" />}
        </>
      )}
      {prop === "window" && (
        <>
          <path d="M14 56V26Q14 8 32 8T50 26V56Z" fill="#9fc8e8" />
          <path d="M32 8V56M14 34H50" />
        </>
      )}
      {prop === "door" && (
        <>
          <path d="M12 59V24Q12 5 32 5T52 24V59Z" fill={open ? "#f6e7b4" : "#8a552a"} />
          {open ? <path d="M12 59V24Q12 5 32 5L24 14V52Z" fill="#8a552a" /> : <path d="M25 8V59M39 8V59" />}
          {!open && <circle cx="44" cy="36" r="3" fill="#f0c755" />}
        </>
      )}
      {prop === "lamp" && (
        <>
          <path d="M8 38H46L57 31Q55 52 33 54Q12 54 8 38Z" fill="#c47a45" />
          <path d="M57 28Q50 20 57 9Q63 20 57 28Z" fill="#ffd257" />
        </>
      )}
      {prop === "chains" && (
        <g fill="none" strokeWidth="5" stroke="#c3ccd6">
          <ellipse cx="18" cy="14" rx="8" ry="10" />
          <ellipse cx="26" cy="32" rx="8" ry="10" />
          <ellipse cx="38" cy="48" rx="8" ry="10" />
          {open && <path d="M50 10L58 4M52 20H60" />}
        </g>
      )}
      {prop === "jar" && (
        <>
          <path d="M22 10H42V18Q56 26 52 42Q48 57 32 57T12 42Q8 26 22 18Z" fill="#cf8450" />
          <path d="M13 34H51M18 10H46" />
        </>
      )}
      {prop === "basket" && (
        <>
          <path d="M16 30Q16 10 32 10T48 30" fill="none" />
          <path d="M8 30H56L49 56H15Z" fill="#d0a35a" />
          <path d="M12 39H53M14 48H50M26 30L28 56M39 30L37 56" />
        </>
      )}
      {prop === "star" && <path d="M32 4L39 25L60 32L39 39L32 60L25 39L4 32L25 25Z" fill="#ffd257" />}
      {prop === "stone" && (
        <>
          {open && <path d="M6 58V30Q6 8 28 8T50 30V58Z" fill="#f6e7b4" />}
          <circle cx={open ? 46 : 32} cy="34" r={open ? 16 : 25} fill="#a59c8e" />
          {!open && <path d="M22 26Q30 20 38 26M24 44H34" />}
        </>
      )}
    </svg>
  );
}
