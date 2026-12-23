import { useId, type ReactNode } from 'react'
import type { RoomId } from '../game/rooms'
import { SPECIES, type Quality } from '../game/species'
import { useTexts } from '../game/store'

/**
 * Planches d'insectes, entièrement dessinées en SVG. Chaque dessin raconte son bug :
 * cinq piquets et quatre intervalles, un iule qui se mord la queue, un capricorne coupé en moitiés…
 * Repère : axe du corps en x = 0, tête en haut. On ne dessine que la moitié droite.
 */
interface Paint {
  shell: string
  gloss: string
  dark: string
  sheen: string
  deep: string
  color: string
  lure: string
}

type Drawing = (p: Paint) => { half: ReactNode; whole?: ReactNode; under?: ReactNode; legs: string[]; antenna: string }

const Leg = ({ d }: { d: string }) => (
  <>
    <path d={d} fill="none" stroke="#1d1424" strokeWidth="4.4" strokeLinejoin="round" strokeLinecap="round" />
    <path d={d} fill="none" stroke="#5a4458" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" transform="translate(-0.7 -0.8)" />
  </>
)

const BEETLE_LEGS = ['M22 -28 L52 -46 L58 -74 L64 -80', 'M30 2 L64 2 L80 24 L88 26', 'M26 30 L54 48 L62 84 L70 92']

const DRAWINGS: Record<RoomId, Drawing> = {
  fencepost: (p) => ({
    legs: BEETLE_LEGS,
    antenna: 'M8 -66 Q18 -84 30 -84 L38 -90 M30 -84 L40 -84 M30 -84 L38 -78',
    half: (
      <>
        <path d="M0 -74 Q18 -74 20 -60 L18 -50 L0 -50Z" fill={p.dark} />
        <path d="M0 -58 Q28 -60 36 -36 Q38 -28 34 -22 L0 -22Z" fill={p.shell} />
        <path d="M0 -20 L36 -20 Q50 10 38 48 Q26 76 0 82Z" fill={p.shell} />
        {/* Cinq piquets sur les deux élytres (celui du milieu est partagé), quatre intervalles. */}
        <path d="M0 -16 L0 76 M17 -16 Q24 20 14 70 M32 -14 Q41 14 28 58" stroke={p.sheen} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M0 6 Q24 8 43 4 M0 40 Q20 42 39 38" stroke={p.deep} strokeWidth="2.5" fill="none" opacity="0.7" />
        <path d="M24 -10 Q38 14 26 46 Q34 14 24 -10Z" fill="#fff" opacity="0.32" />
      </>
    ),
  }),
  inverted: (p) => ({
    legs: ['M18 -30 L46 -48 L52 -72', 'M26 -4 L62 -8 L78 8', 'M22 18 L52 40 L58 76'],
    antenna: 'M6 -72 L20 -92 L36 -96 L48 -110',
    half: (
      <>
        <path d="M0 -82 Q12 -80 14 -66 L12 -58 L0 -58Z" fill={p.dark} />
        <path d="M0 -60 L16 -60 Q38 -48 40 -30 L0 -28Z" fill={p.shell} />
        <path d="M0 -28 L40 -30 Q52 6 34 46 Q18 74 0 78Z" fill={p.shell} />
        <path d="M0 -28 L26 -28 L0 20Z" fill={p.dark} />
        <circle cx="25" cy="14" r="8" fill={p.dark} />
        <path d="M0 78 L0 28 L20 50 Q12 70 0 78Z" fill={p.dark} opacity="0.88" />
        <path d="M8 -52 L26 -44 L22 -36 L8 -40Z" fill={p.dark} />
        <path d="M34 -24 Q46 4 32 38 Q38 4 34 -24Z" fill="#fff" opacity="0.35" />
      </>
    ),
  }),
  misplaced: (p) => ({
    legs: ['M24 -30 L54 -40 L66 -64 L76 -66', 'M32 0 L68 4 L82 30', 'M28 28 L58 52 L62 86'],
    antenna: 'M10 -70 L26 -80 L34 -90 M26 -80 L38 -82',
    whole: (
      <>
        <path d="M-6 -84 Q-4 -110 14 -112 Q6 -100 8 -84Z" fill={p.dark} stroke={p.color} strokeWidth="1" />
        {/* La boule qui aurait dû être sous ses pattes. */}
        <circle cx="66" cy="96" r="17" fill="#7a5236" />
        <path d="M54 90 Q66 82 78 92 M52 100 Q66 94 80 102" stroke="#4b2f21" strokeWidth="2" fill="none" />
        <circle cx="60" cy="89" r="5" fill="#b98a5e" opacity="0.6" />
      </>
    ),
    half: (
      <>
        <path d="M0 -88 Q24 -86 26 -64 L22 -54 L0 -54Z" fill={p.dark} />
        <path d="M0 -62 Q36 -62 42 -34 Q42 -24 38 -20 L0 -20Z" fill={p.shell} />
        <path d="M0 -18 L40 -18 Q54 14 38 50 Q24 74 0 76Z" fill={p.shell} />
        <path d="M9 -14 Q14 30 6 70 M19 -14 Q28 26 15 64 M29 -14 Q40 20 25 56" stroke={p.deep} strokeWidth="2" fill="none" opacity="0.75" />
        <path d="M30 -54 Q38 -42 36 -28 Q30 -44 30 -54Z M34 -12 Q46 14 33 42 Q38 12 34 -12Z" fill="#fff" opacity="0.36" />
      </>
    ),
  }),
  endless: (p) => {
    const count = 34
    const segments = Array.from({ length: count }, (_, i) => {
      const a = -1.35 + (i / count) * Math.PI * 2 * 0.965
      const r = 62 - i * 0.12
      const size = i === 0 ? 14 : 15 - Math.max(0, i - count + 9) * 1.15
      return { x: Math.cos(a) * r, y: Math.sin(a) * r, a: (a * 180) / Math.PI, size, i }
    })
    return {
      legs: [], antenna: '',
      half: null,
      whole: (
        <>
          {segments.map((s) => (
            <g key={`l${s.i}`} transform={`translate(${s.x} ${s.y}) rotate(${s.a})`}>
              <path d={`M${s.size} -2 l9 3 l5 6 M${-s.size} -2 l-9 3 l-4 6`} stroke="#1d1424" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
          {[...segments].reverse().map((s) => (
            <g key={s.i} transform={`translate(${s.x} ${s.y}) rotate(${s.a})`}>
              <ellipse rx={s.size} ry="8.5" fill={s.i === 0 ? p.dark : p.shell} />
              <path d={`M${-s.size + 2} 3.5 Q0 8 ${s.size - 2} 3.5`} stroke={p.deep} strokeWidth="2.2" fill="none" />
              <ellipse cx={-s.size * 0.3} cy="-2" rx={s.size * 0.42} ry="2" fill="#fff" opacity="0.32" />
            </g>
          ))}
          <g transform={`translate(${segments[0].x} ${segments[0].y})`}>
            <path d="M-6 -8 Q-12 -26 -28 -28 M2 -9 Q2 -28 -10 -40" stroke="#1d1424" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <circle cx="-7" cy="-5" r="2.6" fill={p.sheen} />
            <circle cx="-9" cy="5" r="2.6" fill={p.sheen} />
          </g>
        </>
      ),
    }
  },
  shadowed: (p) => {
    const twig = (
      <>
        <path d="M0 -104 Q7 -102 7 -92 L6 -86 L5 -20 L7 -14 L5 40 L6 46 L4 98 L0 112Z" fill={p.shell} />
        <path d="M0 -86 L6 -86 M0 -62 L6 -62 M0 -17 L7 -17 M0 12 L6 12 M0 43 L6 43 M0 70 L5 70" stroke={p.deep} strokeWidth="2" />
      </>
    )
    return {
      legs: ['M5 -60 L34 -82 L50 -112', 'M5 -14 L46 -20 L72 8 L78 14', 'M5 6 L40 36 L52 86 L60 92'],
      antenna: 'M4 -102 Q14 -122 30 -130',
      half: twig,
      under: (
        <g transform="translate(15 7)" opacity="0.28">
          {twig}
          <g transform="scale(-1 1)">{twig}</g>
          <path d="M5 -60 L34 -82 L50 -112 M-5 6 L-40 36 L-52 86" stroke={p.deep} strokeWidth="4" fill="none" />
        </g>
      ),
    }
  },
  greedy: (p) => ({
    legs: ['M7 0 L44 -10 L66 22 L74 24', 'M8 14 L42 34 L56 82 L64 86'],
    antenna: 'M8 -104 Q22 -128 44 -128',
    half: (
      <>
        <path d="M6 -70 Q34 -78 40 -100 L46 -96 Q42 -66 10 -58Z" fill={p.shell} />
        <path d="M41 -101 Q50 -84 30 -58 L24 -62 Q38 -82 41 -101Z" fill={p.color} />
        <path d="M38 -86 l-6 -2 M36 -79 l-6 -3 M33 -72 l-6 -3" stroke={p.deep} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M0 -84 L9 -84 Q14 -62 8 -20 L0 -16Z" fill={p.shell} />
        <path d="M0 -92 L16 -106 Q24 -108 22 -98 Q14 -82 0 -80Z" fill={p.shell} />
        <ellipse cx="18" cy="-101" rx="6" ry="7.5" transform="rotate(28 18 -101)" fill={p.dark} />
        <circle cx="19.5" cy="-103.5" r="1.8" fill="#fff" />
        <path d="M0 -20 L10 -20 Q30 20 22 74 Q14 104 0 110Z" fill={p.shell} />
        <path d="M0 -16 L5 -18 Q14 30 4 102 M10 -14 Q26 30 14 88" stroke={p.deep} strokeWidth="1.8" fill="none" opacity="0.6" />
        <path d="M14 -4 Q26 30 18 66 Q22 28 14 -4Z" fill="#fff" opacity="0.35" />
      </>
    ),
  }),
  zero: (p) => ({
    legs: ['M20 -22 L50 -40 L56 -66', 'M30 6 L62 6 L76 30', 'M26 32 L54 52 L58 86'],
    antenna: 'M4 -92 L22 -98 L36 -118 L40 -120',
    half: (
      <>
        <path d="M0 -122 Q6 -122 6 -112 L5 -76 L0 -72Z" fill={p.dark} />
        <path d="M0 -80 Q16 -80 18 -64 L14 -52 L0 -52Z" fill={p.dark} />
        <circle cx="13" cy="-70" r="4" fill={p.sheen} />
        <path d="M0 -56 Q26 -56 30 -34 L28 -22 L0 -22Z" fill={p.shell} />
        <path d="M0 -20 L30 -20 Q54 18 36 54 Q20 80 0 82Z" fill={p.shell} />
        {/* Des zéros partout. */}
        <ellipse cx="17" cy="4" rx="9" ry="14" fill="none" stroke={p.deep} strokeWidth="4.5" />
        <ellipse cx="22" cy="40" rx="7" ry="11" fill="none" stroke={p.deep} strokeWidth="4" />
        <ellipse cx="8" cy="62" rx="4" ry="7" fill="none" stroke={p.deep} strokeWidth="3" />
        <path d="M34 -10 Q46 20 33 46 Q38 18 34 -10Z" fill="#fff" opacity="0.4" />
      </>
    ),
  }),
  overflow: (p) => ({
    legs: ['M9 -34 L42 -58 L58 -92', 'M10 -22 L56 -26 L80 4', 'M9 -12 L48 16 L62 70'],
    antenna: 'M8 -92 L34 -106 L42 -128',
    half: (
      <>
        <path d="M4 -98 Q18 -112 10 -118 Q0 -116 0 -100Z" fill={p.dark} />
        <path d="M0 -106 Q26 -104 26 -80 Q22 -62 0 -60Z" fill={p.shell} />
        <ellipse cx="20" cy="-86" rx="4" ry="6" fill={p.dark} />
        <path d="M0 -58 Q16 -52 14 -32 Q12 -10 0 -4Z" fill={p.shell} />
        <path d="M0 -4 Q8 -2 8 5 Q8 12 0 13Z" fill={p.shell} />
        <path d="M0 12 Q34 14 36 48 Q34 88 0 100Z" fill={p.shell} />
        <path d="M0 34 Q20 40 35 36 M0 54 Q20 61 36 56 M0 74 Q16 80 31 74" stroke={p.deep} strokeWidth="3" fill="none" />
        <path d="M24 24 Q32 46 25 66 Q26 42 24 24Z M14 -96 Q20 -86 17 -76 Q14 -86 14 -96Z" fill="#fff" opacity="0.38" />
      </>
    ),
    // La goutte en trop, hors du corps.
    whole: <ellipse cx="0" cy="114" rx="7" ry="8" fill={p.shell} />,
  }),
  bisect: (p) => ({
    legs: ['M18 -28 L48 -42 L58 -70', 'M24 -2 L62 0 L76 28', 'M20 26 L50 50 L56 92'],
    antenna: 'M8 -76 Q30 -118 62 -100 Q96 -74 84 -14 Q78 20 88 52',
    half: (
      <>
        <path d="M0 -86 Q16 -86 17 -70 L14 -58 L0 -58Z" fill={p.dark} />
        <circle cx="12" cy="-76" r="4" fill={p.sheen} />
        <path d="M0 -60 L16 -60 L27 -42 L20 -26 L0 -26Z" fill={p.shell} />
        <path d="M0 -24 L27 -24 Q34 30 20 82 Q12 96 0 98Z" fill={p.shell} />
        {/* Moitié, quart, huitième : la recherche dichotomique. */}
        <path d="M0 37 L29 37 L20 82 Q12 96 0 98Z" fill={p.deep} opacity="0.82" />
        <path d="M0 68 L24 68 L20 82 Q12 96 0 98Z" fill={p.sheen} />
        <path d="M0 83 L19 83 Q12 96 0 98Z" fill={p.deep} />
        <path d="M22 -18 Q28 8 25 32 Q22 6 22 -18Z" fill="#fff" opacity="0.42" />
      </>
    ),
  }),
  abyss: (p) => ({
    legs: ['M18 -30 L44 -50 L48 -76', 'M24 -6 L56 -6 L70 14', 'M22 14 L50 36 L56 68'],
    antenna: 'M6 -84 Q20 -106 38 -106',
    under: <circle cx="0" cy="72" r="58" fill={p.lure} />,
    half: (
      <>
        <path d="M0 -88 Q12 -88 13 -76 L0 -70Z" fill={p.dark} />
        <path d="M0 -80 Q30 -76 32 -46 L28 -34 L0 -34Z" fill={p.shell} />
        <path d="M0 -58 Q12 -58 12 -46 L0 -42Z" fill={p.sheen} opacity="0.8" />
        {/* L'abdomen contient l'abdomen, qui contient l'abdomen… */}
        <path d="M0 24 Q28 24 28 58 Q24 98 0 108Z" fill={p.sheen} />
        <path d="M0 38 Q20 38 20 62 Q17 90 0 97Z" fill={p.deep} />
        <path d="M0 48 Q14 48 14 65 Q12 84 0 89Z" fill={p.sheen} />
        <path d="M0 56 Q9 56 9 67 Q8 79 0 82Z" fill={p.deep} />
        <path d="M0 62 Q5 62 5 69 Q4 75 0 77Z" fill="#fff" />
        <path d="M2 -32 L30 -32 Q48 10 34 56 Q14 40 2 -32Z" fill={p.shell} />
        <path d="M27 -22 Q40 10 32 38 Q34 8 27 -22Z" fill="#fff" opacity="0.32" />
      </>
    ),
  }),
  detour: (p) => ({
    legs: [],
    antenna: 'M4 -52 Q16 -84 40 -92 M12 -70 l8 2 M18 -78 l8 3 M25 -84 l7 4 M14 -73 l-2 -8 M21 -81 l-1 -8',
    half: (
      <>
        <path d="M8 8 Q58 14 74 48 Q72 86 44 88 Q20 74 6 34Z" fill={p.shell} />
        <path d="M6 -30 Q56 -74 100 -62 Q104 -20 74 14 Q40 24 6 8Z" fill={p.shell} />
        <path d="M94 -58 Q96 -22 70 8 M84 -60 Q86 -28 62 4" stroke={p.sheen} strokeWidth="3" fill="none" />
        <path d="M66 82 Q74 64 66 44" stroke={p.sheen} strokeWidth="3" fill="none" />
        <path d="M6 -26 Q50 -60 98 -60 M6 -16 Q50 -28 84 -8 M8 16 Q40 36 48 84" stroke={p.deep} strokeWidth="1.6" fill="none" opacity="0.6" />
        <circle cx="52" cy="-26" r="13" fill={p.deep} />
        <circle cx="52" cy="-26" r="8.5" fill={p.sheen} />
        <circle cx="52" cy="-26" r="4" fill="#1d1424" />
        <circle cx="42" cy="50" r="9" fill={p.deep} />
        <circle cx="42" cy="50" r="4.5" fill={p.sheen} />
        <path d="M0 -56 Q10 -54 10 -42 Q16 -30 13 -12 Q14 40 0 66Z" fill={p.dark} />
        <path d="M0 -34 L12 -32 M0 2 L13 4 M0 18 L11 20 M0 34 L8 36" stroke={p.color} strokeWidth="3" />
        <circle cx="7" cy="-50" r="3.4" fill={p.sheen} />
      </>
    ),
  }),
  queen: (p) => ({
    legs: ['M12 -38 L46 -60 L58 -94', 'M14 -22 L60 -26 L82 -4', 'M12 -10 L50 14 L60 56'],
    antenna: 'M8 -98 L30 -112 L46 -108',
    under: (
      <g opacity="0.75">
        <path d="M8 -34 Q70 -60 96 0 Q98 46 60 62 Q26 30 8 -20Z" fill={p.sheen} opacity="0.35" />
        <path d="M-8 -34 Q-70 -60 -96 0 Q-98 46 -60 62 Q-26 30 -8 -20Z" fill={p.sheen} opacity="0.35" />
        <path d="M10 -32 Q60 -30 88 14 M10 -26 Q50 0 62 56 M-10 -32 Q-60 -30 -88 14 M-10 -26 Q-50 0 -62 56" stroke={p.color} strokeWidth="1.8" fill="none" />
      </g>
    ),
    whole: (
      <path d="M-18 -102 L-24 -126 L-11 -114 L0 -134 L11 -114 L24 -126 L18 -102Z" fill={p.sheen} stroke={p.deep} strokeWidth="1.5" strokeLinejoin="round" />
    ),
    half: (
      <>
        <path d="M0 -108 Q24 -106 24 -84 Q20 -66 0 -64Z" fill={p.shell} />
        <ellipse cx="18" cy="-88" rx="4.5" ry="7" fill={p.dark} />
        <path d="M0 -64 Q22 -58 20 -36 Q18 -10 0 -4Z" fill={p.shell} />
        <path d="M0 -6 Q46 0 46 50 Q40 104 0 122Z" fill={p.shell} />
        <path d="M0 16 Q26 24 43 18 M0 40 Q26 49 46 42 M0 64 Q24 73 44 66 M0 88 Q18 95 35 88" stroke={p.deep} strokeWidth="6" fill="none" />
        <circle cx="0" cy="-36" r="7" fill={p.sheen} />
        <path d="M32 8 Q44 40 34 74 Q34 38 32 8Z M14 -100 Q20 -90 16 -80 Q14 -90 14 -100Z" fill="#fff" opacity="0.4" />
      </>
    ),
  }),
}

export function Specimen({ id, quality = 'intact' }: { id: RoomId; quality?: Quality }) {
  const { name } = useTexts().species[id]
  const uid = useId().replace(/[^a-z0-9]/gi, '')
  const { color, sheen, deep } = SPECIES[id]
  const paint: Paint = { shell: `url(#s${uid})`, gloss: sheen, dark: `url(#d${uid})`, sheen, deep, color, lure: `url(#l${uid})` }
  const { half, whole, under, legs, antenna } = DRAWINGS[id](paint)
  // Chaque retouche superflue abîme le spécimen : une patte, puis une antenne et deux pattes.
  const missing = quality === 'intact' ? [] : quality === 'chipped' ? ['l2'] : ['l2', 'r0', 'la']
  const limb = (side: 'l' | 'r') => (
    <>
      {legs.map((d, i) => (missing.includes(`${side}${i}`)
        ? <Leg key={i} d={d.split(' L').slice(0, 2).join(' L').replace(/L(\S+) (\S+)$/, (_, x, y) => `L${Number(x) * 0.7} ${Number(y) * 0.9}`)} />
        : <Leg key={i} d={d} />))}
      {antenna && !missing.includes(`${side}a`) && <path d={antenna} fill="none" stroke="#1d1424" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
    </>
  )
  const lure = under && id === 'abyss'
  return (
    <svg viewBox="-112 -142 224 282" role="img" aria-label={name}>
      <defs>
        <linearGradient id={`s${uid}`} gradientUnits="userSpaceOnUse" x1="-10" y1="-90" x2="46" y2="96">
          <stop offset="0" stopColor={deep} />
          <stop offset="0.28" stopColor={color} />
          <stop offset="0.5" stopColor={sheen} />
          <stop offset="0.68" stopColor={color} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <linearGradient id={`d${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a3a55" />
          <stop offset="1" stopColor="#1a1122" />
        </linearGradient>
        <filter id={`f${uid}`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="3" dy="7" stdDeviation="3.5" floodColor="#1a0a1c" floodOpacity="0.42" />
        </filter>
        <radialGradient id={`p${uid}`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.32" stopColor="#ffcf6a" />
          <stop offset="1" stopColor="#b94a18" />
        </radialGradient>
        {lure && (
          <radialGradient id={`l${uid}`}>
            <stop offset="0" stopColor={sheen} stopOpacity="0.85" />
            <stop offset="1" stopColor={sheen} stopOpacity="0" />
          </radialGradient>
        )}
      </defs>
      <g transform={id === 'inverted' ? 'rotate(180) translate(0 6)' : undefined}>
        {under}
        <g filter={`url(#f${uid})`}>
          {limb('r')}
          <g transform="scale(-1 1)">{limb('l')}</g>
          {half}
          {half && <g transform="scale(-1 1)">{half}</g>}
          {whole}
        </g>
      </g>
      <g transform={`translate(${id === 'endless' ? '-62 4' : '0 -12'})`}>
        <ellipse cx="4" cy="6" rx="7" ry="4.5" fill="#1a0a1c" opacity="0.3" />
        <circle r="6.2" fill={`url(#p${uid})`} />
      </g>
    </svg>
  )
}

/** Silhouette d'une espèce pas encore capturée. */
export const Silhouette = ({ id }: { id: RoomId }) => <div className="silhouette"><Specimen id={id} /></div>
