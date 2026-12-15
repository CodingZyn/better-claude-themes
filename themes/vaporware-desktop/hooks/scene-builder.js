// A 90s computer desktop with a retro wallpaper: a striped sun over a neon grid that rolls
// toward you, palm silhouettes, and classic gray windows on top. A paint program doodles a sunset, a
// notepad lists the session's tasks, a starfield screensaver flies in its own window, a copy dialog
// fills its progress bar, and the mouse pointer wanders between them. Our own artwork, vector.
// Every change lands on the shared 0.1 s tick.
//
// Modified from ClaudeFolio's original desktop theme (MIT, see LICENSE) for better-claude-themes:
// - darker: a dimmer sky and sun, darker window greys, and a dark veil over the whole scene;
// - calmer: the grid and the starfield glide slowly and smoothly instead of swapping frames
//   (which read as jitter), the pointer rests, and the typing, doodle and paper run slower;
// - the copy dialog shows the context window: one block of its bar per 5 % used, amber from
//   70 % and red from 90 %, redrawn after each request instead of filling on a loop;
// - Notepad's to-do list is the session's subagents and background commands (hooks/tasks.js);
// - the starfield jumps to light speed for each git commit or push (hooks/jump.js);
// - Paint paints a sunset that sets as the 5-hour usage limit is used, with the limits in its
//   status bar (hooks/paint.js);
// - the whole desktop glitches out while the conversation compacts, with a dialog to say so
//   (hooks/glitch.js);
// - the taskbar's tray has a clock, and a battery that drains as the weekly usage limit is used;
// - every loop is drawn where the clock puts it, so a redraw carries each one on from where it
//   was instead of starting it over.
import { H, W, f, rng, svgDoc } from './lib.js'
import { dialogFrom, glitchShown, glitchSvg } from './glitch.js'
import { JUMP, current, jumpRules, tunnel, warpFrames } from './jump.js'
import { brushSvg, canvasSvg, shown as onCanvas } from './paint.js'
import { KEEP, PACE, SLOTS, erasedAt, eraseFrom, lineText, plainText, typedAt } from './tasks.js'

// The typing pace: Notepad's cursor blinks this many times slower than the original.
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
// Escape at the last interpolation, after measuring the visible characters. Claude accepts
// the five named XML entities in backdrop text.
const svgText = value => plainText(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const text = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${UI} ${extra}>${svgText(s)}</text>`
// A window: frame, gradient title bar, title, and three title buttons.
const win = (x, y, w, h, title) => {
  let s = bevel(x, y, w, h) + `<rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="34" fill="url(#bar)"/>` + text(x + 16, y + 31, title, 21, '#ffffff', 'font-weight="700"')
  ;['M8 20H18', 'M7 8H19V20H7ZM7 10H19', 'M8 8L18 20M18 8L8 20'].forEach((d, i) => { const bx = x + w - 100 + i * 30; s += bevel(bx, y + 10, 27, 26) + `<path d="${d}" transform="translate(${bx} ${y + 9})" fill="none" stroke="${INK}" stroke-width="2.6"/>` })
  return s
}
const menu = (x, y, items) => { let cx = x + 14; return items.map((m) => { const s = text(cx, y, m, 19, INK); cx += m.length * 11 + 24; return s }).join('') }
const button = (x, y, w, label) => bevel(x, y, w, 34) + text(x + w / 2, y + 24, label, 19, INK, 'text-anchor="middle"')

// The taskbar's tray: the speaker, a laptop battery whose four cells go out as the weekly usage
// limit is used (green, then amber from half used, red from 80 %, its last cell blinking slowly
// from 90 %, striped red when exhausted, an empty outline with no reading), and the clock.
function tray(time, week) {
  const X = 1404, Y = 958
  const left = week >= 0 ? Math.max(0, 100 - week) : -1
  const cells = left < 0 ? 0 : Math.min(4, Math.ceil(left / 25))
  const colour = left <= 20 ? '#ff3a3a' : left <= 50 ? '#ffe14a' : '#3aff6a'
  const low = left >= 0 && left <= 10
  const bx = X + 48, by = Y + 11

  return bevel(X, Y, 190, 36, GRAY, true) +
    `<path d="M${X + 12} ${Y + 12}H${X + 18}L${X + 26} ${Y + 6}V${Y + 30}L${X + 18} ${Y + 24}H${X + 12}Z" fill="${INK}"/><path d="M${X + 32} ${Y + 12}Q${X + 38} ${Y + 18} ${X + 32} ${Y + 24}" fill="none" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${bx}" y="${by}" width="30" height="14" fill="#2a2a32" stroke="${INK}" stroke-width="2"/><rect x="${bx + 30}" y="${by + 4}" width="4" height="6" fill="${INK}"/>` +
    Array.from({ length: cells }, (_, i) => `<rect x="${bx + 2 + i * 6.75}" y="${by + 2}" width="5.5" height="10" fill="${colour}"${low && i === cells - 1 ? ' style="animation:f2 4s steps(1,end) infinite"' : ''}/>`).join('') +
    (left === 0 ? `<path d="M${bx + 4} ${by + 11}l7 -8m1 8l7 -8m1 8l7 -8" stroke="#ff5252" stroke-width="4"/>` : '') +
    text(X + 180, Y + 25, time, 18, INK, 'text-anchor="end"')
}

// The dialog in the middle of the desktop while the conversation compacts: an hourglass, a line to
// say what is happening, and a progress bar whose blocks march along, as no one knows how long it takes.
function compactDialog(loop) {
  const X = 540, Y = 392, Wd = 520, Hd = 216

  return win(X, Y, Wd, Hd, 'Compacting conversation') +
    `<g transform="translate(${X + 34} ${Y + 66})"><path d="M0 0H40M0 64H40" stroke="${INK}" stroke-width="4"/><path d="M4 2Q4 24 20 32Q4 40 4 62H36Q36 40 20 32Q36 24 36 2Z" fill="#e8ecf4" stroke="${INK}" stroke-width="2.5"/><path d="M10 12H30Q26 24 20 28Q14 24 10 12Z" fill="#c8a040"/><path d="M8 60Q20 46 32 60Z" fill="#c8a040"/></g>` +
    text(X + 100, Y + 84, 'Claude is compacting the conversation.', 19, INK) +
    text(X + 100, Y + 112, 'Please wait...', 19, INK) +
    bevel(X + 100, Y + 132, 384, 32, PAPER, true) +
    `<clipPath id="gbar"><rect x="${X + 104}" y="${Y + 136}" width="376" height="24"/></clipPath>` +
    `<g clip-path="url(#gbar)"><g style="animation:gmarch 3s steps(30) ${loop(3)} infinite">${[0, 1, 2, 3, 4].map((i) => `<rect x="${X + 106 + i * 20.4}" y="${Y + 139}" width="17" height="18" fill="#0a0a82"/>`).join('')}</g></g>` +
    button(X + Wd - 118, Y + Hd - 46, 98, 'Cancel')
}

// `now` (epoch ms) is the moment of drawing: each loop starts where the clock puts it, and each task
// line from where it is. `tasks` is Notepad's list (hooks/tasks.js), `jumps` when the starfield's
// jumps to light speed start (hooks/jump.js), `canvas` and `status` Paint's painting and status
// bar (hooks/paint.js), `glitch` the compaction glitch under way, if any (hooks/glitch.js), `time`
// the tray clock's reading, and `week` the share of the weekly usage limit used (-1 for none).
export function sceneSvg(percent = 0, { now = 0, tasks = [], jumps = [], canvas = { stage: -1, paints: [] }, status = 'No usage limit reading yet', glitch = null, time = '', week = -1 } = {}) {
  const glitching = glitchShown(glitch, now)
  const used = Math.max(0, Math.min(100, Math.round(percent)))
  const T = Math.round(now / 100) / 10
  // The delay that puts a loop of `period` seconds, `ahead` seconds ahead of the others, where the clock has it.
  const loop = (period, ahead = 0) => `-${f((((ahead + T) % period) + period) % period)}s`
  let motionCss = ''
  const rnd = rng(0x9595)
  const defs =
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0728"/><stop offset=".45" stop-color="#36124f"/><stop offset=".8" stop-color="#8a2e62"/><stop offset="1" stop-color="#a8604a"/></linearGradient>` +
    `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8c460"/><stop offset=".5" stop-color="#cc7646"/><stop offset="1" stop-color="#c22c78"/></linearGradient>` +
    `<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1068"/><stop offset="1" stop-color="#0e0424"/></linearGradient>` +
    `<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a0a82"/><stop offset="1" stop-color="#1a8ad6"/></linearGradient>` +
    `<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ad0" stop-opacity=".5"/><stop offset="1" stop-color="#ff6ad0" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="canvas"><rect x="346" y="156" width="404" height="242"/></clipPath><clipPath id="note"><rect x="1030" y="196" width="400" height="200"/></clipPath><clipPath id="prog"><rect x="356" y="646" width="408" height="26"/></clipPath><clipPath id="space"><rect x="958" y="524" width="384" height="230"/></clipPath>`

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
  const GRID_STEP = 12, GRID_LINES = 9, GRID_SAMPLES = 12
  const lineY = (g) => HZ + (H - HZ) * g * g
  motionCss += `@keyframes roll{` + Array.from({ length: GRID_SAMPLES + 1 }, (_, j) => `${f((j / GRID_SAMPLES) * 100)}%{transform:translateY(${f(lineY(j / GRID_SAMPLES))}px)}`).join('') + `}`
  const rollSteps = Math.round((GRID_STEP * GRID_LINES) / GRID_SAMPLES / 0.1)
  body += Array.from({ length: GRID_LINES }, (_, i) => `<path d="M0 0H${W}" transform="translate(0 ${f(lineY(i / GRID_LINES))})" stroke="#3ae8ff" stroke-width="2" stroke-opacity=".6" style="animation:roll ${GRID_STEP * GRID_LINES}s steps(${rollSteps}) ${loop(GRID_STEP * GRID_LINES, i * GRID_STEP)} infinite"/>`).join('')
  const palm = (x, s, flip) => `<g transform="translate(${x} ${HZ + 20}) scale(${flip * s} ${s})"><path d="M0 0C6 -80 20 -170 34 -240" fill="none" stroke="#12062c" stroke-width="12"/>` +
    [[-90, -210], [-60, -270], [10, -300], [90, -270], [120, -210], [40, -200]].map(([x2, y2]) => `<path d="M34 -240Q${(34 + x2) / 2} ${Math.min(-240, y2) - 34} ${x2} ${y2}" fill="none" stroke="#12062c" stroke-width="10" stroke-linecap="round"/>`).join('') + `</g>`
  body += palm(150, 1.25, 1) + palm(1470, 1.1, -1)

  // ===== Desktop icons. =====
  const label = (x, y, s) => text(x + 1, y + 1, s, 18, '#12062c', 'text-anchor="middle"') + text(x, y, s, 18, '#ffffff', 'text-anchor="middle"')
  body += `<rect x="56" y="64" width="56" height="42" fill="#e4dcc8" stroke="${INK}" stroke-width="2"/><rect x="62" y="70" width="44" height="28" fill="#1a8a8a"/><rect x="72" y="106" width="24" height="8" fill="#b8b09c"/><rect x="60" y="114" width="48" height="8" fill="#e4dcc8" stroke="${INK}" stroke-width="2"/>` + label(84, 146, 'Computer')
  body += `<path d="M54 216H80L88 226H116V264H54Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/><rect x="54" y="232" width="62" height="32" fill="#ffe27a" stroke="${INK}" stroke-width="2"/>` + label(84, 290, 'Documents')
  body += `<circle cx="84" cy="376" r="28" fill="#3a8ae8" stroke="${INK}" stroke-width="2"/><path d="M66 362Q78 354 86 364T100 360M62 384Q74 378 84 390T104 384" fill="none" stroke="#5ad07a" stroke-width="7" stroke-linecap="round"/><path d="M56 376H112M84 348V404" stroke="#bfe0ff" stroke-width="1.5"/>` + label(84, 432, 'Internet')
  body += `<path d="M62 498H106L101 546H67Z" fill="#b8c0cc" stroke="${INK}" stroke-width="2"/><rect x="58" y="490" width="52" height="8" fill="#d8dee8" stroke="${INK}" stroke-width="2"/><path d="M74 506V538M84 506V538M94 506V538" stroke="#7a8290" stroke-width="2"/>` + label(84, 574, 'Trash')

  // ===== Paint window: tools, a canvas painting the 5-hour usage limit as a sunset (hooks/paint.js),
  // a palette, and a status bar with the limits. The brush tool is the one in use. =====
  const PX = 250, PY = 70
  body += win(PX, PY, 520, 432, 'sunset.bmp - Paint') + menu(PX, PY + 66, ['File', 'Edit', 'View', 'Image'])
  for (let i = 0; i < 12; i++) body += bevel(PX + 12 + (i % 2) * 34, PY + 82 + Math.floor(i / 2) * 34, 32, 32, GRAY, i === 2) + `<path d="${['M8 8H24V24H8Z', 'M8 24L24 8', 'M10 22L22 10L25 13L13 25Z', 'M9 23Q16 6 23 23', 'M10 10H22V22H10Z', 'M12 24L16 8L20 24Z', 'M8 16H24', 'M16 8V24', 'M9 9L23 23M23 9L9 23', 'M16 16m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'M9 20Q13 10 16 16T23 12', 'M10 10H22M16 10V23'][i]}" transform="translate(${PX + 12 + (i % 2) * 34} ${PY + 82 + Math.floor(i / 2) * 34})" fill="none" stroke="${INK}" stroke-width="2"/>`
  const CXp = PX + 92, CYp = PY + 82
  body += bevel(CXp, CYp, 412, 250, PAPER, true)
  const box = { x: CXp + 4, y: CYp + 4, w: 404, h: 242 }
  const painting = onCanvas(canvas, now)
  const art = canvasSvg(box, now, painting.base, painting.paint, loop)
  body += `<g clip-path="url(#canvas)">${art.body}</g>`
  ;['#000000', '#7c7c7c', '#8a1a1a', '#8a8a1a', '#1a8a1a', '#1a8a8a', '#1a1a8a', '#8a1a8a', '#ffffff', '#c3c3c3', '#ff3a3a', '#ffe14a', '#3aff6a', '#3ae8ff', '#3a5aff', '#ff4ac8'].forEach((c, i) => { body += bevel(PX + 92 + (i % 8) * 30, PY + 340 + Math.floor(i / 8) * 26, 28, 24, c, true) })
  body += bevel(PX + 8, PY + 398, 504, 26, GRAY, true) + text(PX + 16, PY + 417, status, 15, INK)
  // The brush rests on its tool, and sweeps the canvas while it repaints.
  const brush = brushSvg(box, { x: PX + 22, y: PY + 126 }, now, painting.paint)
  body += brush.body
  const paintCss = art.css + brush.css

  // ===== Notepad window: the session's tasks, a line each (hooks/tasks.js). =====
  // A line types itself in, one character at a time, behind a paper-coloured cover that slides
  // right; at its end it erases itself the same way, the cover sliding back. Both are drawn from
  // where they are at the moment of drawing, and each group's transform attribute is where it
  // stands then, for reduced motion. The cursor rides the cover of a line typing or erasing, and
  // otherwise blinks on the first free line.
  const NX = 1010, NY = 110
  body += win(NX, NY, 440, 300, 'todo.txt - Notepad') + menu(NX, NY + 66, ['File', 'Edit', 'Search', 'Help']) + bevel(NX + 10, NY + 76, 420, 214, PAPER, true)
  const X0 = NX + 26, CH = 15
  const rowY = (row) => NY + 116 + row * 36
  const sec = (ms) => f(ms / 1000)
  const blink = `style="animation:f2 ${t(1)}s steps(1,end) ${loop(t(1))} infinite"`
  const cursor = (y) => `<rect x="${X0 + 2}" y="${y - 22}" width="12" height="26" fill="${INK}" ${blink}/>`
  const lineOf = (s, y) => `<text x="${X0}" y="${y}" font-size="25" fill="${INK}" ${MONO} textLength="${s.length * CH}" lengthAdjust="spacing">${svgText(s)}</text>`
  let noteCss = ''
  let note = lineOf('TODO LIST', rowY(0))
  // Count running tasks even before a line is free. Checked lines stop counting immediately.
  const active = tasks.filter((task) => task.done === null).length
  if (active) {
    note += `<text x="${NX + 406}" y="${rowY(0)}" text-anchor="end" ${MONO} font-size="25" fill="${INK}">${active}${tasks.length >= KEEP ? '+' : ''} ACTIVE</text>`
  }
  // The times a line types or erases, when no cursor blinks on a free line.
  const busy = []
  const shown = tasks.filter((task) => Number.isInteger(task.slot) && task.slot >= 0 && task.slot < SLOTS && task.at !== null && !(erasedAt(task) !== null && erasedAt(task) <= now))

  for (const task of shown) {
    const s = lineText(task), n = s.length, w = n * CH, y = rowY(task.slot + 1), k = task.slot
    const typed = typedAt(task), from = eraseFrom(task), gone = erasedAt(task)
    const chars = (ms, per) => Math.max(0, Math.min(n, Math.floor(ms / 1000 / per + 1e-6)))
    const typedW = chars(now - task.at, PACE.type) * CH
    const erasedW = from === null ? 0 : chars(now - from, PACE.erase) * CH
    // The cursor shows while the line types, and again while it erases.
    const curEnd = gone ?? typed
    const span = Math.max(0.1, (curEnd - task.at) / 1000)
    const pct = (ms) => f(Math.min(100, Math.max(0, ((ms - task.at) / 1000 / span) * 100)))
    const cuFrames = from === null ? `0%{opacity:1}100%{opacity:0}` : `0%{opacity:1}${pct(typed)}%{opacity:0}${pct(from)}%{opacity:1}100%{opacity:0}`
    const cuNow = (now >= task.at && now < typed) || (from !== null && now >= from && now < gone) ? 1 : 0

    busy.push([task.at, typed])
    noteCss += `@keyframes nt${k}{from{transform:translateX(0)}to{transform:translateX(${w}px)}}@keyframes nc${k}{${cuFrames}}`
    let cover = `<rect x="${X0}" y="${y - 26}" width="420" height="36" fill="${PAPER}"/>` +
      `<g opacity="${cuNow}" style="animation:nc${k} ${f(span)}s steps(1,end) ${sec(task.at - now)}s 1 forwards">${cursor(y)}</g>`

    if (from !== null) {
      busy.push([from, gone])
      noteCss += `@keyframes ne${k}{from{transform:translateX(0)}to{transform:translateX(-${w}px)}}`
      cover = `<g transform="translate(${-erasedW} 0)" style="animation:ne${k} ${f(n * PACE.erase)}s steps(${n}) ${sec(from - now)}s 1 both">${cover}</g>`
    }
    note += lineOf(s, y) + `<g transform="translate(${typedW} 0)" style="animation:nt${k} ${f(n * PACE.type)}s steps(${n}) ${sec(task.at - now)}s 1 both">${cover}</g>`
  }

  // The cursor on the first free line, there whenever no line types or erases.
  const free = Array.from({ length: SLOTS }, (_, i) => i).find((i) => !shown.some((task) => task.slot === i))

  if (free !== undefined) {
    const windows = busy.filter(([, b]) => b > now)
    const idle = (at) => !windows.some(([a, b]) => at >= a && at < b)

    if (windows.length === 0) {
      note += cursor(rowY(free + 1))
    } else {
      const end = Math.max(...windows.map(([, b]) => b))
      const points = [...new Set([now, ...windows.flat().filter((at) => at > now && at <= end)])].sort((a, b) => a - b)
      const frames = points.map((at) => `${f(((at - now) / (end - now)) * 100)}%{opacity:${idle(at) ? 1 : 0}}`).join('') + `100%{opacity:1}`

      noteCss += `@keyframes ni{${frames}}`
      note += `<g opacity="${idle(now) ? 1 : 0}" style="animation:ni ${sec(end - now)}s steps(1,end) 0s 1 both">${cursor(rowY(free + 1))}</g>`
    }
  }
  body += `<g clip-path="url(#note)">${note}</g>`

  // ===== Starfield screensaver in a window. =====
  const SXw = 940, SYw = 470
  body += win(SXw, SYw, 420, 300, 'Starfield') + bevel(SXw + 14, SYw + 50, 392, 238, '#04040c', true)
  const st = Array.from({ length: 46 }, () => [rnd() * 6.283, rnd()])
  // The starfield flies slowly and smoothly: every star glides out from the centre along its own
  // ray, growing and brightening, one trip every STAR_TRIP seconds, on the shared 0.1 s tick.
  // The outer scale keeps the original's oval spread; each star's attributes are its resting place.
  // During a jump to light speed (hooks/jump.js) each star also follows its own path through the
  // jump, from where its flight is when the jump starts, and draws its line; the jump ends with it
  // where its flight has it, so the flight never starts over for one. The tunnel's lines are drawn
  // only while a jump is to come or under way.
  const STAR_TRIP = 36, STAR_SAMPLES = 10
  const flyAt = (g) => ({ r: 12 + g * g * 230, s: 1 + g * 2.5, o: 0.35 + g * 0.65 })
  motionCss += `@keyframes fly{` + Array.from({ length: STAR_SAMPLES + 1 }, (_, j) => { const v = flyAt(j / STAR_SAMPLES); return `${f((j / STAR_SAMPLES) * 100)}%{transform:translateX(${f(v.r)}px) scale(${f(v.s)});opacity:${f(v.o)}}` }).join('') + `}`
  const flySteps = Math.round(STAR_TRIP / STAR_SAMPLES / 0.1)
  // While the desktop glitches, a jump waits: the two together would be too much to draw.
  const jump = glitching ? undefined : current(jumps, now)
  body += `<g clip-path="url(#space)"><g transform="translate(1150 639) scale(1.3 .8)" fill="#ffffff">` + st.map(([a, b], i) => {
    const g = Math.round(b * STAR_TRIP * 10) / (STAR_TRIP * 10), v = flyAt(g)
    const deg = f((a * 180) / Math.PI)
    let flight = `fly ${STAR_TRIP}s steps(${flySteps}) ${loop(STAR_TRIP, g * STAR_TRIP)} infinite`

    if (jump !== undefined) {
      const base = (((g * STAR_TRIP + jump / 1000) % STAR_TRIP) + STAR_TRIP) % STAR_TRIP

      motionCss += `@keyframes js${i}{${warpFrames(base, STAR_TRIP, flyAt)}}`
      flight += `,js${i} ${JUMP.end}s linear ${f((jump - now) / 1000)}s 1`
    }
    // Counter-rotated, and sized against the oval's stretch, so each star stays an upright square.
    return `<g transform="rotate(${deg})"><g transform="translate(${f(v.r)} 0) scale(${f(v.s)})" opacity="${f(v.o)}" style="animation:${flight}"><rect x="-.77" y="-1.25" width="1.54" height="2.5" transform="rotate(${f(-deg)})"/><rect class="jl" x="-1" y="-.6" width="1" height="1.2" opacity="0"/></g></g>`
  }).join('') + (jump === undefined ? '' : `<g class="jt" opacity="0">${tunnel(jump, now, rng(0x7a7a))}</g>`) + `</g></g>`

  // ===== Copy dialog: its bar is the context window, one block per 5 % used. =====
  const DX = 330, DY = 540
  body += win(DX, DY, 460, 190, 'Copying context...') + text(DX + 24, DY + 84, `Context window ${used}% full`, 20, INK)
  body += `<path d="M${DX + 300} ${DY + 62}H${DX + 328}L${DX + 336} ${DY + 72}V${DY + 92}H${DX + 300}Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/>` +
    [0, 1, 2].map((k) => `<path d="M0 0H16L22 6V26H0Z" transform="translate(${DX + 340 + k * 26} ${DY + 54 - (k === 1 ? 8 : 0)})" fill="#ffffff" stroke="${INK}" stroke-width="2" style="animation:f3 12s steps(1,end) ${loop(12, ((3 - k) % 3) * 4)} infinite"/>`).join('') +
    `<path d="M${DX + 408} ${DY + 62}H${DX + 436}L${DX + 444} ${DY + 72}V${DY + 92}H${DX + 408}Z" fill="#ffd24a" stroke="${INK}" stroke-width="2"/>`
  body += bevel(DX + 22, DY + 102, 416, 34, PAPER, true)
  const blocks = Math.round(used / 5), fill = used >= 90 ? '#a0182a' : used >= 70 ? '#b8740c' : '#0a0a82'
  body += `<g clip-path="url(#prog)">` + Array.from({ length: blocks }, (_, i) => `<rect x="${DX + 28 + i * 20.4}" y="${DY + 108}" width="17" height="22" fill="${fill}"/>`).join('') + `</g>`
  body += button(DX + 340, DY + 146, 98, 'Cancel')

  // Pin each end of the taskbar to its own corner outside the desktop crop. The buttons end
  // at 1048, the tray needs 196, and a 16-unit gap keeps them apart even in portrait. Both
  // ends shrink together below that width. Extend the bevel across ultrawide windows.
  const barWidth = 1048 + 16 + 196
  let bar = bevel(0, 952, 4 * W, 48) + bevel(6, 958, 118, 36) + `<circle cx="28" cy="976" r="11" fill="#ffd24a" stroke="${INK}" stroke-width="2"/><path d="M23 973v2M33 973v2M22 979Q28 985 34 979" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>` + text(48, 984, 'Start', 21, INK, 'font-weight="700"')
  ;[['sunset.bmp - Paint', 136], ['todo.txt - Notepad', 366], ['Starfield', 596], ['Copying...', 826]].forEach(([s, x], i) => { bar += bevel(x, 958, 222, 36, i === 1 ? '#dcdcdc' : GRAY, i === 1) + text(x + 14, 983, s, 18, INK) })
  const taskbar = `<svg viewBox="0 0 ${barWidth} ${H}" preserveAspectRatio="xMinYMax meet">${bar}</svg>` +
    `<svg viewBox="${W - barWidth} 0 ${barWidth} ${H}" preserveAspectRatio="xMaxYMax meet">${tray(time, week)}</svg>`
  // The pointer rests by the Cancel button instead of hopping between windows.
  body += `<g transform="translate(718 706)"><path d="M0 0V28L8 21L13 33L18 31L13 19H23Z" fill="#ffffff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></g>`

  const css =
    `@keyframes f2{0%{opacity:1}50%{opacity:0}}@keyframes f3{0%{opacity:1}33.333%{opacity:0}}@keyframes f4{0%{opacity:1}25%{opacity:0}}` + noteCss + paintCss + motionCss + (jump === undefined ? '' : jumpRules(jump, now))
  // The desktop is one group, so the compaction glitch's torn bands can be copies of it, drawn over
  // it with the scanlines, the tracking line and the dialog.
  body = `<g id="desk">${body}</g>`
  let glitchDefs = ''
  let glitchCss = ''

  if (glitching) {
    const g = glitchSvg(glitch, now, loop, W, H)
    const from = dialogFrom(glitch, now)

    glitchDefs = g.defs
    glitchCss = g.css
    body += g.over
    if (from !== null) {
      glitchCss += `@keyframes gdlg{from{opacity:0}to{opacity:1}}@keyframes gmarch{from{transform:translateX(-110px)}to{transform:translateX(380px)}}`
      body += `<g opacity="0" style="animation:gdlg .25s linear ${from}s 1 both">${compactDialog(loop)}</g>`
    }
  }
  // A dark veil over the whole scene keeps white chat text easy to read.
  const overlay = taskbar + `<rect width="100%" height="100%" fill="#07031a" opacity=".45"/>`
  return svgDoc({ defs: defs + glitchDefs, css: css + glitchCss, body, overlay })
}
