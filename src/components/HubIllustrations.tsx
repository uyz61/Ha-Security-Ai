import type { Tone } from '../lib/systemHubEngine';

export type SceneKind =
  | 'security'
  | 'batteries'
  | 'automations'
  | 'marketplace'
  | 'git'
  | 'orphans'
  | 'watchdog'
  | 'system'
  | 'containers'
  | 'database'
  | 'logs'
  | 'backups'
  | 'purge'
  | 'silent';

const TONE_HEX: Record<Tone, string> = {
  good: '#43a047',
  warn: '#f5a623',
  bad: '#e5484d',
  info: '#2f80ed',
};

interface PanelHeaderSceneProps {
  score: number;
  tone: Tone;
  groupTones: Tone[];
  dark: boolean;
}

export function PanelHeaderScene({ score, tone, groupTones, dark }: PanelHeaderSceneProps) {
  const c = TONE_HEX[tone];
  const ok = tone === 'good' || tone === 'info';
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const dash = ((2 * Math.PI * 13 * clampedScore) / 100).toFixed(1);

  const frame = dark ? '#4a5568' : '#ffffff';
  const glass = dark ? '#1b2f52' : '#cfe8f8';
  const hill = dark ? '#1d3a4a' : '#a7d39f';
  const ink = dark ? '#4a4f60' : '#8a8478';
  const lampShade = dark ? '#ffd27a' : '#efe3c8';
  const monitorOuter = dark ? '#14181f' : '#2a3038';
  const monitorInner = dark ? '#0d1117' : '#1b2129';
  const cabinetBody = dark ? '#6b7586' : '#c9bfae';
  const cabinetDoor = dark ? '#7a8496' : '#d8cfc0';
  const sirenBase = dark ? '#3a414c' : '#5f6b7a';

  const markPath =
    tone === 'bad'
      ? 'M-2.4 -2.4 l4.8 4.8 M2.4 -2.4 l-4.8 4.8'
      : tone === 'warn'
        ? 'M0 -3.2 v3.4 M0 2.5 v0.4'
        : 'M-2.8 0 l2 2.2 l4 -4.4';

  const barWidths = [20, 14, 18, 12, 16];

  return (
    <svg
      className="hub-scene-mask pointer-events-none h-[80px] w-[280px] sm:w-[340px] select-none"
      viewBox="0 0 360 80"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      {/* Window on wall */}
      <rect x="28" y="10" width="52" height="46" rx="1.5" fill={glass} stroke={frame} strokeWidth="2" />
      {dark ? (
        <>
          <circle cx="66" cy="22" r="3" fill="#f3eed2" />
          <g fill="#fff" opacity="0.8">
            <circle cx="40" cy="18" r="0.8" />
            <circle cx="52" cy="40" r="0.7" />
            <circle cx="72" cy="38" r="0.7" />
          </g>
        </>
      ) : (
        <>
          <circle cx="68" cy="22" r="5" fill="#ffd65a" />
          <path
            d="M32.5,31.2 C30,31.2 29.2,28 32,27.2 C32.4,24 37.2,23.2 38.8,25.6 C40.4,21.6 46.8,21.6 47.6,26.4 C50.8,25.6 53.2,28 51.6,31.2 Z"
            fill="#ffffff"
          />
        </>
      )}
      <path d="M28 44 C40 38 60 40 80 36 V56 H28 Z" fill={hill} />
      <line x1="54" y1="10" x2="54" y2="56" stroke={frame} strokeWidth="1.6" />
      <line x1="28" y1="33" x2="80" y2="33" stroke={frame} strokeWidth="1.6" />
      <rect x="24" y="56" width="60" height="3" rx="1" fill={frame} />

      {/* Floor lamp */}
      <path d="M122 80 V30" stroke={ink} strokeWidth="1.6" />
      <path d="M113 30 h18 l-4 -12 h-10 z" fill={lampShade} />
      <ellipse cx="122" cy="79" rx="7" ry="1.6" fill={ink} />
      {dark && <path d="M114 30 L100 80 H144 L130 30 Z" fill="#ffd27a" opacity="0.14" />}

      {/* Status monitor + health donut + 5 group bars */}
      <g transform="translate(160 0)">
        <rect x="52" y="2" width="104" height="62" rx="12" fill={c} opacity={ok ? '0.10' : '0.16'} />
        {!ok && (
          <g transform="translate(178 42)">
            <path d="M0 0 L-32 -10 L-32 10 Z M0 0 L32 -10 L32 10 Z" fill={c} opacity="0.28" />
          </g>
        )}

        <g transform="translate(60 8)">
          <rect width="90" height="50" rx="5" fill={monitorOuter} />
          <rect x="3" y="3" width="84" height="44" rx="3" fill={monitorInner} />
          <circle cx="24" cy="25" r="13" fill="none" stroke="#2e3a4e" strokeWidth="4.5" />
          <circle
            cx="24"
            cy="25"
            r="13"
            fill="none"
            stroke={c}
            strokeWidth="4.5"
            strokeDasharray={`${dash} 100`}
            transform="rotate(-90 24 25)"
            strokeLinecap="round"
          />
          <text
            x="24"
            y="28.4"
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fontFamily="var(--font-mono), sans-serif"
            fill="#ffffff"
          >
            {clampedScore}
          </text>
          {groupTones.slice(0, 5).map((gt, idx) => {
            const col = TONE_HEX[gt] || TONE_HEX.good;
            return (
              <g key={idx}>
                <circle cx="51" cy={11 + idx * 8.5} r="2" fill={col} />
                <rect x="56" y={9.3 + idx * 8.5} width={barWidths[idx] ?? 16} height="3.4" rx="1.7" fill={col} />
              </g>
            );
          })}
          <g transform="translate(78 12)">
            <circle r="6" fill={c} />
            <path d={markPath} stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          </g>
        </g>

        <rect x="100" y="58" width="10" height="4" fill={monitorOuter} />

        {/* Cabinet & Beacon */}
        <g transform="translate(178 80)">
          <rect x="-14" y="-28" width="28" height="28" rx="2" fill={cabinetBody} />
          <rect x="-11" y="-24" width="22" height="20" rx="1.5" fill={cabinetDoor} />
          <rect x="-7" y="-32" width="14" height="4" rx="1" fill={sirenBase} />
          <path d="M-6 -32 v-6 a6 6 0 0 1 12 0 v6 z" fill={c} />
          <rect x="-4" y="-40" width="3" height="5" rx="1.5" fill="#fff" opacity="0.6" />
        </g>

        {ok && (
          <g transform="translate(178 41)">
            <circle className="hub-anim-ping" r="7" fill="none" stroke={c} strokeWidth="1" />
          </g>
        )}
      </g>
    </svg>
  );
}

interface CardMiniSceneProps {
  scene: SceneKind;
  tone: Tone;
  dark: boolean;
}

const PUZZLE_PATH =
  'M20.5,11H19V7C19,5.89 18.1,5 17,5H13V3.5A2.5,2.5 0 0,0 10.5,1A2.5,2.5 0 0,0 8,3.5V5H4A2,2 0 0,0 2,7V10.8H3.5C5,10.8 6.2,12 6.2,13.5C6.2,15 5,16.2 3.5,16.2H2V20A2,2 0 0,0 4,22H7.8V20.5C7.8,19 9,17.8 10.5,17.8C12,17.8 13.2,19 13.2,20.5V22H17A2,2 0 0,0 19,20V16H20.5A2.5,2.5 0 0,0 23,13.5A2.5,2.5 0 0,0 20.5,11Z';
const STORE_PATH = 'M12,18H6V14H12M21,14V12L20,7H4L3,12V14H4V20H14V14H18V20H20V14M20,4H4V6H20V4Z';
const ROBOT_PATH =
  'M17.5 15.5C17.5 16.61 16.61 17.5 15.5 17.5S13.5 16.61 13.5 15.5 14.4 13.5 15.5 13.5 17.5 14.4 17.5 15.5M8.5 13.5C7.4 13.5 6.5 14.4 6.5 15.5S7.4 17.5 8.5 17.5 10.5 16.61 10.5 15.5 9.61 13.5 8.5 13.5M23 15V18C23 18.55 22.55 19 22 19H21V20C21 21.11 20.11 22 19 22H5C3.9 22 3 21.11 3 20V19H2C1.45 19 1 18.55 1 18V15C1 14.45 1.45 14 2 14H3C3 10.13 6.13 7 10 7H11V5.73C10.4 5.39 10 4.74 10 4C10 2.9 10.9 2 12 2S14 2.9 14 4C14 4.74 13.6 5.39 13 5.73V7H14C17.87 7 21 10.13 21 14H22C22.55 14 23 14.45 23 15M21 16H19V14C19 11.24 16.76 9 14 9H10C7.24 9 5 11.24 5 14V16H3V17H5V20H19V17H21V16Z';

export function CardMiniScene({ scene, tone, dark }: CardMiniSceneProps) {
  const c = TONE_HEX[tone];
  const good = TONE_HEX.good;
  const blue = '#2f80ed';
  const ok = tone === 'good' || tone === 'info';
  const bad = tone === 'bad';

  const line = dark ? '#2e3a4e' : '#c9d2de';
  const face = dark ? '#3a4456' : '#ffffff';
  const edge = dark ? '#55617a' : '#c9d2de';
  const ink = dark ? '#e6e9ee' : '#2a3038';
  const dim = dark ? '#2e3a4e' : '#dfe6ef';
  const cell = dark ? '#8fa3c4' : '#5f6b7a';
  const badgeStroke = dark ? '#1c2230' : '#ffffff';

  const aroundLinks = (
    <g stroke={line} strokeWidth="1" strokeDasharray="2 2">
      <line x1="125" y1="44" x2="110" y2="30" />
      <line x1="125" y1="56" x2="112" y2="60" />
      <line x1="159" y1="54" x2="168" y2="57" />
    </g>
  );

  const mark =
    bad
      ? 'M-2 -2.6 l4 4 M2 -2.6 l-4 4'
      : tone === 'warn'
        ? 'M0 -3 v2.8 M0 2 v0.2'
        : 'M-2.2 -0.4 l1.6 1.6 l3 -3.2';

  const shield = (
    <g>
      <path
        d="M0 -8 l6.4 2.4 v4.4 c0 4 -2.8 6.6 -6.4 8.2 c-3.6 -1.6 -6.4 -4.2 -6.4 -8.2 v-4.4 z"
        fill={c}
        stroke={badgeStroke}
        strokeWidth="0.8"
      />
      <path d={mark} stroke="#fff" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </g>
  );

  const glyph = (path: string, col: string, size: number) => (
    <path transform={`translate(${-size / 2} ${-size / 2}) scale(${size / 24})`} d={path} fill={col} />
  );

  const popBadge = (x: number, y: number, label: string) => (
    <g>
      <circle cx={x} cy={y} r="4.2" fill={c} />
      <text x={x} y={y + 1.8} textAnchor="middle" fontSize="5.6" fontWeight="700" fill="#fff">
        {label}
      </text>
    </g>
  );

  return (
    <svg
      className="hub-scene-mask pointer-events-none h-[80px] w-[190px] select-none"
      viewBox="0 0 200 80"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      {scene === 'security' && (
        <>
          {aroundLinks}
          <g transform="translate(100 26)">
            <rect x="-9" y="-9" width="18" height="18" rx="4.5" fill={face} stroke={edge} />
            <circle r="5.5" fill="none" stroke={blue} strokeWidth="1.2" />
            <path
              d="M-5.5 0 h11 M0 -5.5 c2.6 2.8 2.6 8.2 0 11 M0 -5.5 c-2.6 2.8 -2.6 8.2 0 11"
              stroke={blue}
              strokeWidth="1"
              fill="none"
            />
          </g>
          <g transform="translate(100 60)">
            <rect x="-9" y="-9" width="18" height="18" rx="4.5" fill={face} stroke={edge} />
            <circle cx="-2.5" cy="1.8" r="2.6" fill="none" stroke={cell} strokeWidth="1.4" />
            <path d="M-0.6 -0.2 l5 -5 m-1.8 1.8 l1.6 1.6" stroke={cell} strokeWidth="1.4" strokeLinecap="round" fill="none" />
          </g>
          <g transform="translate(178 58)">
            <rect x="-9" y="-9" width="18" height="18" rx="4.5" fill={face} stroke={edge} />
            <circle cy="-2" r="2.6" fill={cell} />
            <path d="M-4.6 5.2 c0.8 -3 2.6 -4.2 4.6 -4.2 s3.8 1.2 4.6 4.2 z" fill={cell} />
          </g>
          <g transform="translate(142 50) scale(1.5)">
            <path
              d="M0 -12 l9.6 3.6 v6.6 c0 6 -4.2 9.9 -9.6 12.3 c-5.4 -2.4 -9.6 -6.3 -9.6 -12.3 v-6.6 z"
              fill={face}
              stroke={c}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <rect x="-4" y="-2.2" width="8" height="6.4" rx="1.2" fill={c} />
            <path d="M-2.5 -2.2 v-1.8 a2.5 2.5 0 0 1 5 0 v1.8" stroke={c} strokeWidth="1.3" fill="none" />
            {!ok && popBadge(9, -10, bad ? '×' : '!')}
            {ok && <circle className="hub-anim-ping" r="14" fill="none" stroke={good} strokeWidth="0.8" />}
          </g>
        </>
      )}

      {scene === 'batteries' && (
        <>
          {[
            { x: 98, y: 61, lv: 15, col: good, s: 0.75 },
            { x: 118, y: 58, lv: 11, col: good, s: 0.95 },
            { x: 146, y: 50, lv: bad ? 3 : tone === 'warn' ? 5 : 14, col: c, s: 1.45 },
            { x: 176, y: 59, lv: 13, col: good, s: 0.85 },
          ].map((b, i) => (
            <g key={i} transform={`translate(${b.x} ${b.y}) scale(${b.s})`}>
              <rect x="-6" y="-10" width="12" height="20" rx="2" fill={face} stroke={cell} strokeWidth="1.4" />
              <rect x="-2" y="-12" width="4" height="2" fill={cell} />
              <rect x="-4" y={8 - b.lv} width="8" height={b.lv} rx="1" fill={b.col} />
            </g>
          ))}
        </>
      )}

      {scene === 'watchdog' && (
        <>
          {aroundLinks}
          <g transform="translate(100 26)">
            <rect x="-10" y="-9" width="20" height="18" rx="4.5" fill={face} stroke={edge} />
            {glyph(PUZZLE_PATH, dark ? '#8fa3c4' : '#7a8899', 10)}
            <circle cx="6.5" cy="5" r="1.5" fill={good} />
          </g>
          <g transform="translate(100 60)">
            <rect x="-10" y="-9" width="20" height="18" rx="4.5" fill={face} stroke={edge} />
            {glyph(PUZZLE_PATH, dark ? '#8fa3c4' : '#7a8899', 10)}
            <circle cx="6.5" cy="5" r="1.5" fill={ok ? good : c} />
            {!ok && (
              <path
                className="hub-anim-spin"
                d="M-10 -13.5 a4.5 4.5 0 1 1 -4.5 4.5"
                stroke={c}
                strokeWidth="1.4"
                fill="none"
                strokeLinecap="round"
              />
            )}
          </g>
          <g transform="translate(178 58)">
            <rect x="-10" y="-9" width="20" height="18" rx="4.5" fill={face} stroke={edge} />
            {glyph(PUZZLE_PATH, dark ? '#8fa3c4' : '#7a8899', 10)}
            <circle cx="6.5" cy="5" r="1.5" fill={good} />
          </g>
          <g transform="translate(142 50) scale(1.9)">{shield}</g>
        </>
      )}

      {scene === 'marketplace' && (
        <>
          {aroundLinks}
          {[
            { x: 100, y: 26, col: blue },
            { x: 100, y: 60, col: ok ? blue : c },
            { x: 178, y: 58, col: blue },
          ].map((a, idx) => (
            <g key={idx} transform={`translate(${a.x} ${a.y})`}>
              <circle r="7" fill={face} stroke={a.col} />
              <path
                className="hub-anim-up"
                d="M0 3 v-6 m-3 3 l3 -3 l3 3"
                stroke={a.col}
                strokeWidth="1.4"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          ))}
          <g transform="translate(142 50)">
            <rect x="-17" y="-15" width="34" height="30" rx="5" fill={face} stroke={bad ? c : edge} />
            {glyph(STORE_PATH, blue, 18)}
            {!ok && popBadge(15, -13, '!')}
          </g>
        </>
      )}

      {scene === 'git' && (
        <>
          <g stroke={cell} strokeWidth="1.4" fill="none">
            <path d="M92 62 H186" />
            <path d="M122 62 C130 62 130 42 140 42 H152 C162 42 162 62 170 62" />
          </g>
          {[98, 122, 146, 170].map((cx) => (
            <circle key={cx} cx={cx} cy="62" r="3.2" fill={face} stroke={cell} strokeWidth="1.2" />
          ))}
          <circle cx="140" cy="42" r="3.2" fill={blue} stroke={blue} strokeWidth="1.2" />
          <g transform="translate(156 42)">
            <circle r="4.6" fill={c} stroke={badgeStroke} strokeWidth="1" />
          </g>
          <g stroke={line} strokeWidth="1" strokeDasharray="2 2">
            <line x1="108" y1="32" x2="132" y2="41" />
          </g>
          <g transform="translate(100 26)">
            <rect x="-9" y="-10.5" width="18" height="21" rx="4.5" fill={face} stroke={edge} />
            <g stroke={edge} strokeWidth="1.2" strokeLinecap="round">
              <line x1="-4.5" y1="-4" x2="4.5" y2="-4" />
              <line x1="-4.5" y1="0" x2="2.5" y2="0" />
              <line x1="-4.5" y1="4" x2="3.5" y2="4" />
            </g>
            {!ok && popBadge(8, -9, '±')}
          </g>
        </>
      )}

      {scene === 'orphans' && (
        <>
          {aroundLinks}
          {[
            { x: 100, y: 26, col: ok ? good : c },
            { x: 100, y: 60, col: ok ? good : c },
            { x: 178, y: 58, col: good },
          ].map((p, idx) => (
            <g key={idx} transform={`translate(${p.x} ${p.y})`}>
              <rect x="-10" y="-9" width="20" height="18" rx="4.5" fill="none" stroke={edge} strokeDasharray="2 2" />
              {glyph(PUZZLE_PATH, p.col, 11)}
            </g>
          ))}
          <g transform="translate(142 50)">
            <rect x="-17" y="-15" width="34" height="30" rx="5" fill={face} stroke={edge} />
            {glyph(PUZZLE_PATH, blue, 18)}
            <circle cx="12" cy="10" r="1.5" fill={ok ? good : c} />
          </g>
        </>
      )}

      {(scene === 'system' || scene === 'database' || scene === 'purge') && (
        <>
          <g stroke={line} strokeWidth="1" strokeDasharray="2 2">
            <line x1="128" y1="42" x2="110" y2="30" />
            <line x1="126" y1="56" x2="113" y2="60" />
            <line x1="158" y1="54" x2="168" y2="57" />
          </g>
          <g transform="translate(100 26)">
            <rect x="-9" y="-9" width="18" height="18" rx="4.5" fill={face} stroke={edge} />
            <rect x="-4.5" y="-4.5" width="9" height="9" rx="1.5" fill={blue} />
          </g>
          <g transform="translate(100 60)">
            <rect x="-12" y="-7.5" width="24" height="15" rx="3.8" fill={face} stroke={edge} />
            <path d="M-9 3 l4 -3 l3 2 l4 -6 l3 4 l4 -2" stroke={blue} strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g transform="translate(178 64)">
            {[6, 10, 7].map((h, i) => (
              <rect key={i} x={-8 + i * 6} y={-h} width="4.4" height={h} rx="1" fill={i === 1 ? c : blue} />
            ))}
          </g>
          <g transform="translate(142 50)">
            <circle r="15" fill={face} stroke={dim} strokeWidth="4.5" />
            <circle
              r="15"
              fill="none"
              stroke={c}
              strokeWidth="4.5"
              strokeDasharray={`${(((bad ? 92 : tone === 'warn' ? 70 : 38) * 94.2) / 100).toFixed(1)} 100`}
              transform="rotate(-90)"
            />
            <path d="M-6 3 l3.5 -4 l3 2.5 l5 -6.5" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </>
      )}

      {(scene === 'automations' ||
        scene === 'containers' ||
        scene === 'logs' ||
        scene === 'backups' ||
        scene === 'silent') && (
        <>
          {aroundLinks}
          <g transform="translate(100 26)">
            <rect x="-8" y="-8" width="16" height="16" rx="4" fill={face} stroke={edge} />
            <path d="M1.5 -5.5 L-3 1 H0 L-1.5 5.5 L3 -1 H0 z" fill="#f5b400" />
          </g>
          <g transform="translate(100 60)">
            <rect x="-8" y="-8" width="16" height="16" rx="4" fill={face} stroke={edge} />
            <circle r="3.6" fill="none" stroke={cell} strokeWidth="2.4" strokeDasharray="1.6 1.2" />
            <circle r="1.4" fill={cell} />
          </g>
          <g transform="translate(178 58)">
            <rect x="-8" y="-8" width="16" height="16" rx="4" fill={face} stroke={edge} />
            <circle cy="-1" r="3.4" fill={ok ? '#f5b400' : face} stroke={ok ? '#f5b400' : cell} />
            <rect x="-1.6" y="2.6" width="3.2" height="2.2" fill={cell} />
          </g>
          <g transform="translate(142 50)">
            <rect x="-17" y="-15" width="34" height="30" rx="5" fill={face} stroke={bad ? c : edge} />
            {glyph(ROBOT_PATH, blue, 18)}
            <circle cx="12" cy="10" r="1.6" fill={ok ? good : c} />
          </g>
        </>
      )}
    </svg>
  );
}
