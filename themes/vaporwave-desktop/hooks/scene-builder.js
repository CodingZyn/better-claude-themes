// A 90s computer desktop with a vaporwave wallpaper: a striped sun over a neon grid that rolls
// toward you, palm silhouettes, and classic gray windows on top. A paint program doodles a sunset, a
// notepad types out a to-do list, a starfield screensaver flies in its own window, a copy dialog
// fills its progress bar, and the mouse pointer wanders between them. Our own artwork, vector.
// Every change lands on the shared 0.1 s tick.
//
// Modified from ClaudeFolio's vaporwave-desktop (MIT, see LICENSE) for better-claude-themes:
// - darker: a dimmer sky and sun, darker window greys, and a dark veil over the whole scene;
// - calmer: the grid and the starfield glide slowly and smoothly instead of swapping frames
//   (which read as jitter), the pointer rests, and the typing, doodle and paper run slower;
// - the copy dialog shows the context window: one block of its bar per 5 % used, amber from
//   70 % and red from 90 %, redrawn after each request instead of filling on a loop.
import { H, W, f, rng, svgDoc } from './lib.js'

// The typing pace: Notepad's typing and its cursor blink run this many times slower than the original.
const SLOW = 4
const t = (seconds) => f(seconds * SLOW)

const UI = `font-family="Tahoma, Verdana, Segoe UI, sans-serif"`
const MONO = `font-family="Courier New, Consolas, monospace" font-weight="700"`
// Window greys and paper a step darker than the classic look, so they don't glare behind chat text.
const GRAY = '#9a9aa4', HI = '#c8c8d0', LO = '#5e5e68', INK = '#101018', PAPER = '#b4b4be'
const HZ = 640

// A raised (or sunken) classic panel: fill plus light and dark edges.
const bevel = (x, y, w, h, fill = GRAY, sunk = false) => {
  const a = sunk ? LO : HI, b = sunk ? HI : '#2a2a2a'
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>` +
    `<path d="M${x + 1.5} ${y + h}V${y + 1.5}H${x + w}" fill="none" stroke="${a}" stroke-width="3"/>` +
    `<path d="M${x + w - 1.5} ${y}V${y + h - 1.5}H${x}" fill="none" stroke="${b}" stroke-width="3"/>`
}
const text = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${UI} ${extra}>${s}</text>`
// A window: frame, gradient title bar, title, and three title buttons.
const win = (x, y, w, h, title) => {
  let s = bevel(x, y, w, h) + `<rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="34" fill="url(#bar)"/>` + text(x + 16, y + 31, title, 21, '#ffffff', 'font-weight="700"')
  ;['M8 20H18', 'M7 8H19V20H7ZM7 10H19', 'M8 8L18 20M18 8L8 20'].forEach((d, i) => { const bx = x + w - 100 + i * 30; s += bevel(bx, y + 10, 27, 26) + `<path d="${d}" transform="translate(${bx} ${y + 9})" fill="none" stroke="${INK}" stroke-width="2.6"/>` })
  return s
}
const menu = (x, y, items) => { let cx = x + 14; return items.map((m) => { const s = text(cx, y, m, 19, INK); cx += m.length * 11 + 24; return s }).join('') }
const button = (x, y, w, label) => bevel(x, y, w, 34) + text(x + w / 2, y + 24, label, 19, INK, 'text-anchor="middle"')

export function sceneSvg(percent = 0) {
  const used = Math.max(0, Math.min(100, Math.round(percent)))
  let motionCss = ''
  const rnd = rng(0x9595)
  const defs =
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0728"/><stop offset=".45" stop-color="#36124f"/><stop offset=".8" stop-color="#8a2e62"/><stop offset="1" stop-color="#a8604a"/></linearGradient>` +
    `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8c460"/><stop offset=".5" stop-color="#cc7646"/><stop offset="1" stop-color="#c22c78"/></linearGradient>` +
    `<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1068"/><stop offset="1" stop-color="#0e0424"/></linearGradient>` +
    `<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a0a82"/><stop offset="1" stop-color="#1a8ad6"/></linearGradient>` +
    `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ad0" stop-opacity=".5"/><stop offset="1" stop-color="#ff6ad0" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="note"><rect x="1030" y="196" width="400" height="200"/></clipPath><clipPath id="prog"><rect x="356" y="646" width="408" height="26"/></clipPath><clipPath id="space"><rect x="958" y="524" width="384" height="230"/></clipPath>`

  // ===== Wallpaper: sky, stars, a striped sun, palms, and a rolling neon grid. =====
  let body = `<rect width="${W}" height="${HZ}" fill="url(#sky)"/>`
  let stars = ''
  for (let i = 0; i < 60; i++) stars += `<rect x="${Math.floor(rnd() * W)}" y="${Math.floor(rnd() * 330)}" width="3" height="3"/>`
  body += `<g fill="#ffe8ff" fill-opacity=".7">${stars}</g>`
  body += `<circle cx="800" cy="${HZ - 60}" r="230" fill="url(#sun)"/>` + [0, 1, 2, 3, 4, 5].map((i) => `<rect x="560" y="${HZ - 150 + i * 30}" width="480" height="${5 + i * 3}" fill="${['#c44a96', '#cf4d98', '#d9509a', '#e3539b', '#ee589a', '#f66297'][i]}"/>`).join('')
  body += `<path d="M0 ${HZ}L130 520L250 580L400 480L540 ${HZ}ZM1060 ${HZ}L1210 500L1330 570L1470 470L1600 540V${HZ}Z" fill="#2a0e58" stroke="#ff6ad0" stroke-width="2" stroke-opacity=".7"/>`
  body += `<rect y="${HZ}" width="${W}" height="${H - HZ}" fill="url(#floor)"/><rect y="${HZ}" width="${W}" height="70" fill="url(#fade)"/>`
  let rays = ''
  for (let i = -14; i <= 14; i++) rays += `M800 ${HZ}L${800 + i * 190} ${H}`
  body += `<path d="${rays}" stroke="#ff4ac8" stroke-width="2" stroke-opacity=".7"/>`
  // The grid rolls slowly and smoothly: each line glides from the horizon to the bottom edge
  // along the same perspective curve, one line spacing every GRID_STEP seconds. Its keyframes
  // sample the curve; steps land on the shared 0.1 s tick, a pixel or less apart.
  // Each line's transform attribute is its resting place when motion is reduced.
  const GRID_STEP = 6, GRID_LINES = 9, GRID_SAMPLES = 12
  const lineY = (g) => HZ + (H - HZ) * g * g
  motionCss += `@keyframes roll{` + Array.from({ length: GRID_SAMPLES + 1 }, (_, j) => `${f((j / GRID_SAMPLES) * 100)}%{transform:translateY(${f(lineY(j / GRID_SAMPLES))}px)}`).join('') + `}`
  const rollSteps = Math.round((GRID_STEP * GRID_LINES) / GRID_SAMPLES / 0.1)
  body += Array.from({ length: GRID_LINES }, (_, i) => `<path d="M0 0H${W}" transform="translate(0 ${f(lineY(i / GRID_LINES))})" stroke="#3ae8ff" stroke-width="2" stroke-opacity=".6" style="animation:roll ${GRID_STEP * GRID_LINES}s steps(${rollSteps}) -${f(i * GRID_STEP)}s infinite"/>`).join('')
  const palm = (x, s, flip) => `<g transform="translate(${x} ${HZ + 20}) scale(${flip * s} ${s})"><path d="M0 0C6 -80 20 -170 34 -240" fill="none" stroke="#12062c" stroke-width="12"/>` +
    [[-90, -210], [-60, -270], [10, -300], [90, -270], [120, -210], [40, -200]].map(([x2, y2]) => `<path d="M34 -240Q${(34 + x2) / 2} ${Math.min(-240, y2) - 34} ${x2} ${y2}" fill="none" stroke="#12062c" stroke-width="10" stroke-linecap="round"/>`).join('') + `</g>`
  body += palm(150, 1.25, 1) + palm(1470, 1.1, -1)

  // ===== Desktop icons. =====
  const label = (x, y, s) => text(x + 1, y + 1, s, 18, '#12062c', 'text-anchor="middle"') + text(x, y, s, 18, '#ffffff', 'text-anchor="middle"')
  body += `<rect x="56" y="64" width="56" height="42" fill="#e4dcc8" stroke="${INK}" stroke-width="2"/><rect x="62" y="70" width="44" height="28" fill="#1a8a8a"/><rect x="72" y="106" width="24" height="8" fill="#b8b09c"/><rect x="60" y="114" width="48" height="8" fill="#e4dcc8" stroke="${INK}" stroke-width="2"/>` + label(84, 146, 'Computer')
  body += `<path d="M54 216H80L88 226H116V264H54Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/><rect x="54" y="232" width="62" height="32" fill="#ffe27a" stroke="${INK}" stroke-width="2"/>` + label(84, 290, 'Documents')
  body += `<circle cx="84" cy="376" r="28" fill="#3a8ae8" stroke="${INK}" stroke-width="2"/><path d="M66 362Q78 354 86 364T100 360M62 384Q74 378 84 390T104 384" fill="none" stroke="#5ad07a" stroke-width="7" stroke-linecap="round"/><path d="M56 376H112M84 348V404" stroke="#bfe0ff" stroke-width="1.5"/>` + label(84, 432, 'Internet')
  body += `<path d="M62 498H106L101 546H67Z" fill="#b8c0cc" stroke="${INK}" stroke-width="2"/><rect x="58" y="490" width="52" height="8" fill="#d8dee8" stroke="${INK}" stroke-width="2"/><path d="M74 506V538M84 506V538M94 506V538" stroke="#7a8290" stroke-width="2"/>` + label(84, 574, 'Trash')

  // ===== Paint window: tools, a canvas with a doodle that draws itself, and a palette. =====
  const PX = 250, PY = 70
  body += win(PX, PY, 520, 400, 'sunset.bmp - Paint') + menu(PX, PY + 66, ['File', 'Edit', 'View', 'Image'])
  for (let i = 0; i < 12; i++) body += bevel(PX + 12 + (i % 2) * 34, PY + 82 + Math.floor(i / 2) * 34, 32, 32, GRAY, i === 5) + `<path d="${['M8 8H24V24H8Z', 'M8 24L24 8', 'M10 22L22 10L25 13L13 25Z', 'M9 23Q16 6 23 23', 'M10 10H22V22H10Z', 'M12 24L16 8L20 24Z', 'M8 16H24', 'M16 8V24', 'M9 9L23 23M23 9L9 23', 'M16 16m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'M9 20Q13 10 16 16T23 12', 'M10 10H22M16 10V23'][i]}" transform="translate(${PX + 12 + (i % 2) * 34} ${PY + 82 + Math.floor(i / 2) * 34})" fill="none" stroke="${INK}" stroke-width="2"/>`
  const CXp = PX + 92, CYp = PY + 82
  body += bevel(CXp, CYp, 412, 250, PAPER, true)
  body += `<rect x="${CXp + 4}" y="${CYp + 4}" width="404" height="150" fill="#ffd0e8"/><rect x="${CXp + 4}" y="${CYp + 154}" width="404" height="92" fill="#6ad0ff"/><circle cx="${CXp + 290}" cy="${CYp + 154}" r="52" fill="#ffe14a"/><rect x="${CXp + 4}" y="${CYp + 154}" width="404" height="92" fill="#6ad0ff"/>` +
    `<path d="M${CXp + 90} ${CYp + 220}Q${CXp + 96} ${CYp + 150} ${CXp + 110} ${CYp + 96}" fill="none" stroke="#3a2a1a" stroke-width="8"/>` +
    [[-50, 20], [-30, -24], [16, -34], [54, -10], [60, 26]].map(([dx, dy]) => `<path d="M${CXp + 110} ${CYp + 96}Q${CXp + 110 + dx / 2} ${CYp + 70 + dy / 2} ${CXp + 110 + dx} ${CYp + 96 + dy}" fill="none" stroke="#2a9a5a" stroke-width="8" stroke-linecap="round"/>`).join('')
  const squig = [[150, 196], [190, 180], [230, 204], [270, 184], [310, 206], [350, 186], [390, 200]]
  body += [0, 1, 2, 3].map((k) => { const pts = squig.slice(0, 2 + k * 2 > 7 ? 7 : 1 + (k + 1) * 2).map(([x, y]) => `${CXp + x} ${CYp + y}`).join('L'); return `<path d="M${pts}" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" style="animation:f4 32s steps(1,end) -${((4 - k) % 4) * 8}s infinite"/>` }).join('')
  ;['#000000', '#7c7c7c', '#8a1a1a', '#8a8a1a', '#1a8a1a', '#1a8a8a', '#1a1a8a', '#8a1a8a', '#ffffff', '#c3c3c3', '#ff3a3a', '#ffe14a', '#3aff6a', '#3ae8ff', '#3a5aff', '#ff4ac8'].forEach((c, i) => { body += bevel(PX + 92 + (i % 8) * 30, PY + 340 + Math.floor(i / 8) * 26, 28, 24, c, true) })

  // ===== Notepad window: a to-do list that types itself. =====
  const NX = 1010, NY = 110
  body += win(NX, NY, 440, 300, 'todo.txt - Notepad') + menu(NX, NY + 66, ['File', 'Edit', 'Search', 'Help']) + bevel(NX + 10, NY + 76, 420, 214, PAPER, true)
  const LINES = [['TODO LIST', 5, 10.625], ['[x] ship it', 15, 21.875], ['[x] high five', 25, 33.125], ['[ ] be excellent', 40, 50], ['[ ] ship it again', 55, 65.625]]
  let typeCss = ''
  body += `<g clip-path="url(#note)">` + LINES.map(([s, a, b], i) => {
    const w = s.length * 15, y = NY + 116 + i * 36
    const next = i + 1 < LINES.length ? LINES[i + 1][1] : 95
    // The paper-coloured cover slides right one character at a time, uncovering the line. A
    // keyframe at every character, held until the next by the run's steps(1,end): a timing
    // function inside keyframes would stop Chrome playing the animation at all.
    const typing = Array.from({ length: s.length }, (_, k) => `${f(a + ((b - a) * (k + 1)) / s.length)}%{transform:translateX(${f((w * (k + 1)) / s.length)}px)}`).join('')
    typeCss += `@keyframes cr${i}{0%{opacity:0}${a}%{opacity:1}${next}%{opacity:0}}@keyframes ty${i}{0%{transform:translateX(0)}${a}%{transform:translateX(0)}${typing}95%{transform:translateX(0)}100%{transform:translateX(0)}}`
    return `<text x="${NX + 26}" y="${y}" font-size="25" fill="${INK}" ${MONO} textLength="${w}" lengthAdjust="spacing">${s}</text>` +
      `<g style="animation:ty${i} ${t(16)}s steps(1,end) infinite"><rect x="${NX + 26}" y="${y - 26}" width="420" height="36" fill="${PAPER}"/><g style="animation:cr${i} ${t(16)}s steps(1,end) infinite"><rect x="${NX + 28}" y="${y - 22}" width="12" height="26" fill="${INK}" style="animation:f2 ${t(1)}s steps(1,end) infinite"/></g></g>`
  }).join('') + `</g>`

  // ===== Starfield screensaver in a window. =====
  const SXw = 940, SYw = 470
  body += win(SXw, SYw, 420, 300, 'Starfield') + bevel(SXw + 14, SYw + 50, 392, 238, '#04040c', true)
  const st = Array.from({ length: 46 }, () => [rnd() * 6.283, rnd()])
  // The starfield flies slowly and smoothly: every star glides out from the centre along its own
  // ray, growing and brightening, one trip every STAR_TRIP seconds, on the shared 0.1 s tick.
  // The outer scale keeps the original's oval spread; each star's attributes are its resting place.
  const STAR_TRIP = 36, STAR_SAMPLES = 10
  const flyAt = (g) => ({ r: 12 + g * g * 230, s: 1 + g * 2.5, o: 0.35 + g * 0.65 })
  motionCss += `@keyframes fly{` + Array.from({ length: STAR_SAMPLES + 1 }, (_, j) => { const v = flyAt(j / STAR_SAMPLES); return `${f((j / STAR_SAMPLES) * 100)}%{transform:translateX(${f(v.r)}px) scale(${f(v.s)});opacity:${f(v.o)}}` }).join('') + `}`
  const flySteps = Math.round(STAR_TRIP / STAR_SAMPLES / 0.1)
  body += `<g clip-path="url(#space)"><g transform="translate(1150 639) scale(1.3 .8)" fill="#ffffff">` + st.map(([a, b]) => {
    const g = Math.round(b * STAR_TRIP * 10) / (STAR_TRIP * 10), v = flyAt(g)
    const deg = f((a * 180) / Math.PI)
    // Counter-rotated, and sized against the oval's stretch, so each star stays an upright square.
    return `<g transform="rotate(${deg})"><g transform="translate(${f(v.r)} 0) scale(${f(v.s)})" opacity="${f(v.o)}" style="animation:fly ${STAR_TRIP}s steps(${flySteps}) -${f(g * STAR_TRIP)}s infinite"><rect x="-.77" y="-1.25" width="1.54" height="2.5" transform="rotate(${f(-deg)})"/></g></g>`
  }).join('') + `</g></g>`

  // ===== Copy dialog: its bar is the context window, one block per 5 % used. =====
  const DX = 330, DY = 540
  body += win(DX, DY, 460, 190, 'Copying context...') + text(DX + 24, DY + 84, `Context window ${used}% full`, 20, INK)
  body += `<path d="M${DX + 300} ${DY + 62}H${DX + 328}L${DX + 336} ${DY + 72}V${DY + 92}H${DX + 300}Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/>` +
    [0, 1, 2].map((k) => `<path d="M0 0H16L22 6V26H0Z" transform="translate(${DX + 340 + k * 26} ${DY + 54 - (k === 1 ? 8 : 0)})" fill="#ffffff" stroke="${INK}" stroke-width="2" style="animation:f3 12s steps(1,end) -${((3 - k) % 3) * 4}s infinite"/>`).join('') +
    `<path d="M${DX + 408} ${DY + 62}H${DX + 436}L${DX + 444} ${DY + 72}V${DY + 92}H${DX + 408}Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/>`
  body += bevel(DX + 22, DY + 102, 416, 34, PAPER, true)
  const blocks = Math.round(used / 5), fill = used >= 90 ? '#a0182a' : used >= 70 ? '#b8740c' : '#0a0a82'
  body += `<g clip-path="url(#prog)">` + Array.from({ length: blocks }, (_, i) => `<rect x="${DX + 28 + i * 20.4}" y="${DY + 108}" width="17" height="22" fill="${fill}"/>`).join('') + `</g>`
  body += button(DX + 340, DY + 146, 98, 'Cancel')

  // ===== Taskbar and the wandering pointer. =====
  body += bevel(0, 952, W, 48) + bevel(6, 958, 118, 36) + `<circle cx="28" cy="976" r="11" fill="#ffd24a" stroke="${INK}" stroke-width="2"/><path d="M23 973v2M33 973v2M22 979Q28 985 34 979" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` + text(48, 984, 'Start', 21, INK, 'font-weight="700"')
  ;[['sunset.bmp - Paint', 136], ['todo.txt - Notepad', 366], ['Starfield', 596], ['Copying...', 826]].forEach(([s, x], i) => { body += bevel(x, 958, 222, 36, i === 1 ? '#dcdcdc' : GRAY, i === 1) + text(x + 14, 983, s, 18, INK) })
  body += bevel(1456, 958, 138, 36, GRAY, true) + `<path d="M1474 970H1480L1488 964V988L1480 982H1474Z" fill="${INK}"/><path d="M1494 970Q1500 976 1494 982" fill="none" stroke="${INK}" stroke-width="2"/><rect x="1516" y="966" width="20" height="14" fill="#1a8a8a" stroke="${INK}" stroke-width="2"/><rect x="1522" y="982" width="8" height="4" fill="${INK}"/><circle cx="1566" cy="976" r="9" fill="#3aff6a" stroke="${INK}" stroke-width="2"/>`
  // The pointer rests by the Cancel button instead of hopping between windows.
  body += `<g transform="translate(718 706)"><path d="M0 0V28L8 21L13 33L18 31L13 19H23Z" fill="#ffffff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></g>`

  const css =
    `@keyframes f2{0%{opacity:1}50%{opacity:0}}@keyframes f3{0%{opacity:1}33.333%{opacity:0}}@keyframes f4{0%{opacity:1}25%{opacity:0}}` + typeCss + motionCss
  // A dark veil over the whole scene keeps white chat text easy to read.
  body += `<rect width="${W}" height="${H}" fill="#07031a" opacity=".45"/>`
  return svgDoc({ defs, css, body })
}
