#!/usr/bin/env python3
"""Earthset scene builder.

Draws the pixel-art scene and writes it to hooks/scenes.js as an SVG template.
The hooks module fills in its tokens when it
draws: __EY__ (the Earth's centre height, from the context window) and __GD__
(the galaxy's angle now, so its slow turn carries on across redraws).

    python3 tools/build_scenes.py                 # rebuild hooks/scenes.js
    python3 tools/build_scenes.py --preview DIR   # also write preview SVGs at 0-100 %

Everything here is original artwork, drawn in code. The layout idea (an astronaut
on the moon watching Earth; a spiral galaxy in the sky) is inspired by the MIT
licensed "earthrise" and "galaxy-rise" themes by ClaudeFolio; no files of theirs
are copied.
"""
import json
import math
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W, H = 1600, 1000
P = 5  # one art pixel, in viewBox units

# Earth: upper right, sets behind the far ridge.
EARTH_X = 1415
EARTH_R = 85
EARTH_HIGH = 235  # centre height at 0 %

# Galaxy: upper left of centre, tilted disc.
GAL_X, GAL_Y = 700, 300
GAL_TILT, GAL_SQUASH = -18, 0.58

# The crew sits clear of the app's sidebar (about 260 units at 1280 px wide); the
# .cw rules below move them further right on narrower windows, where the sides crop.
ASTRO_X, ASTRO_BASE = 390, 838
FLAG_X, FLAG_BASE = 610, 822
# The lander stands on the flat ground behind the rover lanes (the nearest starts at 848),
# so rovers drive past in front of it rather than through it. Its antennas stop one art pixel
# below the ridge's light edge, so the ridge line runs unbroken above them.
LANDER_X, LANDER_BASE = 1430, 850
ALIEN_X = ASTRO_X - 80

# A dark veil over the whole scene keeps white text easy to read.
VEIL = '<rect width="1600" height="1000" fill="#03040b" opacity=".32"/>'


# ---------------------------------------------------------------- terrain

def ridge(x):
    """The far ridge: the horizon the Earth sets behind."""
    y = 756 + 15 * math.sin(x / 230 + 0.4) + 7 * math.sin(x / 71 + 1.7) + 3 * math.sin(x / 23)
    y += 26 * math.exp(-(((x - ASTRO_X) / 230) ** 2))  # dips behind the astronaut
    return y


def plain(x):
    return 812 + 9 * math.sin(x / 190 + 2.2) + 4 * math.sin(x / 47)


def near(x):
    return 900 + 12 * math.sin(x / 260 + 0.9) + 5 * math.sin(x / 61 + 0.3)


def earth_touch():
    """Centre height at which the Earth's lower edge first meets the ridge."""
    best = 1e9
    for dx in range(-EARTH_R, EARTH_R + 1):
        best = min(best, ridge(EARTH_X + dx) - math.sqrt(EARTH_R ** 2 - dx ** 2))
    return best


EARTH_TOUCH = round(earth_touch())
EARTH_SET = round(EARTH_TOUCH + 1.8 * EARTH_R)  # at 100 %: a thin sliver left


def earth_y(percent):
    """Same mapping as hooks/register.tsx: 0 % high, 70 % touches, 100 % nearly set."""
    p = max(0.0, min(100.0, percent))
    if p <= 70:
        return EARTH_HIGH + (EARTH_TOUCH - EARTH_HIGH) * (p / 70)
    return EARTH_TOUCH + (EARTH_SET - EARTH_TOUCH) * ((p - 70) / 30)


# ---------------------------------------------------------------- helpers

def snap(v):
    return int(round(v / P)) * P


def num(v):
    s = f"{v:.1f}"
    return s[:-2] if s.endswith(".0") else s


def row_runs(cells):
    """Each row's runs of neighbouring cells, as (x, y, width, 1) in cells."""
    rows = {}
    for cx, cy in cells:
        rows.setdefault(cy, set()).add(cx)
    out = []
    for cy, xs in rows.items():
        xs = sorted(xs)
        start = xs[0]
        for a, b in zip(xs, xs[1:] + [None]):
            if b != a + 1:
                out.append((start, cy, a - start + 1, 1))
                start = b
    return out


def rects(cells):
    """Each row's runs, joined with the runs below them while they line up exactly: (x, y, w, h)."""
    out, open_ = [], {}
    for x, y, w, _ in sorted(row_runs(cells), key=lambda t: (t[1], t[0])):
        key = (x, w)
        r = open_.get(key)
        if r is not None and r[1] + r[2] == y:
            open_[key] = (r[0], r[1], r[2] + 1)
            continue
        if r is not None:
            out.append((x, r[1], w, r[2]))
        open_[key] = (x, y, 1)
    out += [(x, y, w, h) for (_, w), (x, y, h) in open_.items()]
    return sorted(out, key=lambda t: (t[1], t[0]))


def runs_path(cells, s=P, merge=True):
    """The cells as one path: rectangles of cells (or, without merge, each row's runs on their own,
    for art drawn turned, where joining rows would shift its anti-aliased edges), each placed
    relative to where the last ended and left open, as a fill closes it. Draws the very same
    squares as one square a cell, in far fewer characters."""
    parts, px, py = [], 0, 0
    pieces = rects(cells) if merge else sorted(row_runs(cells), key=lambda t: (t[1], t[0]))
    for i, (x, y, w, h) in enumerate(pieces):
        X, Y, W, H = x * s, y * s, w * s, h * s
        parts.append(f"M{X} {Y}" if i == 0 else f"m{X - px} {Y - py}")
        parts.append(f"h{W}v{H}h-{W}")
        px, py = X, Y + H
    return "".join(parts)


def grid_paths(grid, attrs="", s=P, merge=True):
    by = {}
    for cell, color in grid.items():
        by.setdefault(color, []).append(cell)
    return "".join(f'<path fill="{c}"{attrs} d="{runs_path(cells, s, merge)}"/>' for c, cells in by.items())


def stepped(fn, color):
    d = f"M0 {H}"
    last = None
    run = 0
    for c in range(W // P):
        y = snap(fn(c * P + P / 2))
        if y != last:
            if run:
                d += f"h{run}"
            d += f"V{y}"
            last, run = y, 0
        run += P
    d += f"h{run}V{H}z"
    return f'<path fill="{color}" d="{d}"/>'


def sprite(lines, palette, left, base, grid):
    """Pastes ASCII art into a cell grid, its bottom row resting on `base`."""
    rows = len(lines)
    c0 = left // P
    r0 = base // P - rows
    for r, line in enumerate(lines):
        for c, ch in enumerate(line):
            if ch in palette:
                grid[(c0 + c, r0 + r)] = palette[ch]


def ellipse_cells(cx, cy, rx, ry):
    out = []
    for gy in range(int((cy - ry) // P) - 1, int((cy + ry) // P) + 2):
        for gx in range(int((cx - rx) // P) - 1, int((cx + rx) // P) + 2):
            x, y = gx * P + P / 2, gy * P + P / 2
            if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                out.append((gx, gy, (x - cx) / rx, (y - cy) / ry))
    return out


# ---------------------------------------------------------------- shared data

def make_stars():
    rng = random.Random(7)
    stars = []
    while len(stars) < 170:
        x = rng.uniform(0, W)
        y = rng.uniform(10, 740)
        if y > ridge(x) - 18:
            continue
        roll = rng.random()
        kind = "bright" if roll < 0.06 else "mid" if roll < 0.3 else "dim"
        group = rng.choice([0, 1, 1, 2, 2, 3, 3, 4, 4])
        color = rng.choice(["#c9d2f0", "#aab5dc", "#f1e5c6", "#b9c7ff", "#d9c8f0"])
        stars.append((x, y, kind, group, color))
    return stars


def galaxy_points():
    rng = random.Random(11)
    pts = []

    def color_for(r):
        if r < 20:
            return "#f6e7c4"
        if r < 42:
            return "#e6c28f"
        if r < 80:
            return "#cf97b9"
        if r < 140:
            return "#9f7bcb"
        if r < 205:
            return "#7a7fd3"
        return "#5865b5"

    for arm in range(2):
        for _ in range(900):
            t = rng.random() ** 0.9
            r = 26 + t * 290
            th = arm * math.pi + 2.35 * math.log(r / 28)
            spread = 8 + 0.09 * r
            x = r * math.cos(th) + rng.gauss(0, spread)
            y = r * math.sin(th) + rng.gauss(0, spread)
            rr = math.hypot(x, y)
            c = "#e47fb2" if rng.random() < 0.07 and rr > 60 else color_for(rr)
            pts.append((x, y, c, rng.uniform(1.0, 2.4)))
    for _ in range(220):  # faint halo dust
        r = rng.uniform(40, 330)
        th = rng.uniform(0, 2 * math.pi)
        pts.append((r * math.cos(th), r * math.sin(th), "#4d5394", rng.uniform(0.8, 1.6)))
    for _ in range(420):  # bulge
        r = abs(rng.gauss(0, 26))
        th = rng.uniform(0, 2 * math.pi)
        pts.append((r * math.cos(th), r * math.sin(th), color_for(r), rng.uniform(1.4, 2.8)))
    return pts


CRATERS = [
    (150, 878, 46, 11), (470, 902, 30, 8), (760, 858, 38, 9), (1010, 948, 60, 13),
    (1230, 872, 34, 8), (1540, 970, 52, 12), (640, 968, 44, 10), (90, 958, 36, 9),
    (880, 812, 22, 5), (1120, 822, 26, 6), (1330, 840, 20, 5), (330, 958, 28, 7),
]

LIGHT = (0.82, -0.38, 0.42)


def norm(v):
    m = math.sqrt(sum(a * a for a in v))
    return tuple(a / m for a in v)


LIGHT = norm(LIGHT)


def land_fn(lat, lon):
    return (math.sin(2.1 * lon + 0.5) * math.cos(1.25 * lat)
            + 0.6 * math.sin(3.6 * lon - 1.2 + 2.0 * lat)
            + 0.35 * math.sin(5.4 * lat + 1.3 * lon + 0.4))


def cloud_fn(lat, lon):
    return (math.sin(7.5 * lat + 1.8 * math.sin(2.6 * lon)) * math.sin(5.3 * lon - 2.1 * lat + 0.7)
            + 0.45 * math.sin(11.0 * lon + 6.0 * lat))


ALT = ("An astronaut and a small green alien sit side by side on a rock on the moon, seen from behind, watching the Earth in the upper "
       "right above the lunar horizon. A slowly turning spiral galaxy and twinkling stars fill the sky. "
       "A flag and a lander stand on the grey ground.")

GALAXY_TURN = 600  # seconds for one full turn of the galaxy (keep hooks/earth.js the same)

# The four twinkling star groups: each one's period and how far apart their phases sit, in
# seconds. The hooks module starts each from the scene's clock and writes its resting brightness.
TWINKLE = [(5, 0), (7, 2.3), (9, 5.1), (11, 7.7)]

# The scene's own motion. The hooks module fills the whole <style> (__CSS__): this, the twinkle,
# day and night, the clouds and the session's effects for a moving drawing, and none of it for the
# still drawing the supernova's shader plays over.
# Every motion steps on a shared 0.1 s tick: smooth to the eye, at most ten repaints a second.
# No @media rule but reduced motion, and no shape-rendering: either can freeze a desktop backdrop.
MOTION_CSS = (
    "@keyframes tw{0%,100%{opacity:1}50%{opacity:.15}}"
    f".spin{{animation:sp {GALAXY_TURN}s steps({GALAXY_TURN * 10}) infinite}}"
    "@keyframes sp{to{transform:rotate(360deg)}}"
    "@media (prefers-reduced-motion:reduce){*{animation:none!important}}"
)

SKY_DEFS = (
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
    '<stop offset="0" stop-color="#05060f"/><stop offset=".55" stop-color="#090a1c"/>'
    '<stop offset=".8" stop-color="#11122a"/><stop offset="1" stop-color="#11122a"/></linearGradient>'
)

GCORE_DEF = ('<radialGradient id="gcore"><stop offset="0" stop-color="#fbeccb" stop-opacity=".95"/>'
             '<stop offset=".35" stop-color="#d9a3bf" stop-opacity=".45"/>'
             '<stop offset="1" stop-color="#7a6fc8" stop-opacity="0"/></radialGradient>')

HEAD = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
# The galaxy: placed, tilted and squashed into its disc, at its angle now, with its own slow spin.
# A compaction's supernova is drawn over it by hooks/nova.ts, a shader, which warps this galaxy.
GAL_OPEN = (f'<g opacity=".8" transform="translate({GAL_X} {GAL_Y}) rotate({GAL_TILT}) scale(1 {GAL_SQUASH})">'
            '<g transform="rotate(__GA__)"><g class="spin">')
GAL_CLOSE = "</g></g></g>"
EARTH_OPEN = f'<g class="ew"><g class="em" transform="translate({EARTH_X} __EY__)">'


# ---------------------------------------------------------------- pixel style

def pixel_scene():
    out = [HEAD, "<defs>", SKY_DEFS, GCORE_DEF, "</defs>", "<style>__CSS__</style>",
           f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']

    # stars, by twinkle group
    groups = {g: {} for g in range(5)}
    for x, y, kind, g, color in make_stars():
        cx, cy = int(x // P), int(y // P)
        cells = groups[g]
        if kind == "bright":
            cells[(cx, cy)] = "#ffffff"
            for d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                cells[(cx + d[0], cy + d[1])] = "#7f8cc0"
        elif kind == "mid":
            cells[(cx, cy)] = color
        else:
            cells[(cx, cy)] = "#6a7298"
    out.append(f'<g>{grid_paths(groups[0])}</g>')
    for g in range(1, 5):
        out.append(f'<g class="t{g}" opacity="__T{g}__">{grid_paths(groups[g])}</g>')

    # galaxy: snapped squares in the disc's own plane
    gal, core = {}, {}
    for x, y, c, _ in sorted(galaxy_points(), key=lambda p: -math.hypot(p[0], p[1])):
        gal[(int(x // P), int(y // P))] = c
    for gy in range(-14, 15):
        for gx in range(-14, 15):
            d = math.hypot(gx + 0.5, gy + 0.5)
            if d < 14:
                core[(gx, gy)] = "#f3dcae" if d < 4 else "#d9a7b8" if d < 8 else "#9a7cc4"
    out.append(GAL_OPEN + '<circle r="330" fill="url(#gcore)" opacity=".28"/>'
               + f'<g opacity=".35">{grid_paths(core, merge=False)}</g>' + grid_paths(gal, merge=False) + GAL_CLOSE)

    # earth
    out.append("__SKYFX__")
    # Rockets launch inside the Earth's own group, so they leave from wherever the Earth sits
    # and the ridge hides them while the Earth is low.
    out.append(EARTH_OPEN + '<g>' + pixel_earth() + "</g>__EARTHFX__</g></g>")

    # ground
    out.append('<g>')
    out.append(stepped(ridge, "#4a4d64"))
    rim = {}
    for c in range(W // P):
        y = snap(ridge(c * P + P / 2))
        rim[(c, y // P)] = "#5f6380"
    out.append(grid_paths(rim))
    out.append(stepped(plain, "#3d4055"))
    out.append(stepped(near, "#33364a"))

    ground = {}
    rng = random.Random(5)
    for _ in range(260):
        x = rng.uniform(0, W)
        top = ridge(x) + 8
        y = rng.uniform(top, H)
        color = rng.choice(["#2b2d3e", "#585c74", "#474a60"])
        ground[(int(x // P), int(y // P))] = color
    for cx, cy, rx, ry in CRATERS:
        for gx, gy, u, v in ellipse_cells(cx, cy, rx, ry):
            d = u * u + v * v
            if d > 0.62:
                ground[(gx, gy)] = "#6b6f88" if v > 0 or u > 0.3 else "#26283a"
            else:
                ground[(gx, gy)] = "#2a2c3d" if v < 0.1 else "#34374b"
    out.append(grid_paths(ground))

    crew = {}
    # footprints from the astronaut toward the flag
    for i in range(7):
        fx = ASTRO_X + 105 + i * 17
        fy = ASTRO_BASE + 18 + (i % 2) * 8 - i * 2
        crew[(int(fx // P), int(fy // P))] = "#26283a"
        crew[(int(fx // P) + 1, int(fy // P))] = "#26283a"
    sprite(ROCK, ROCK_PAL, ASTRO_X - 90, ASTRO_BASE + 15, crew)
    out.append(grid_paths(crew))
    # The alien seen from behind; the hooks module hides it while Claude waits on you,
    # and draws it turned toward you, waving, instead.
    alien = {}
    sprite(ALIEN, ALIEN_PAL, ALIEN_X, ASTRO_BASE, alien)
    out.append(f'<g class="alien">{grid_paths(alien)}</g>')
    crew = {}
    sprite(ASTRONAUT, ASTRO_PAL, ASTRO_X, ASTRO_BASE, crew)
    sprite(FLAG, FLAG_PAL, FLAG_X, FLAG_BASE, crew)
    out.append(grid_paths(crew))
    lander = {}
    sprite(LANDER, LANDER_PAL, LANDER_X, LANDER_BASE, lander)
    out.append(grid_paths(lander))
    # The 5-hour usage limit as a fuel gauge along the middle of the lander's gold band (FUEL_GAUGE);
    # the hooks module draws it once there is a reading.
    out.append("__FUEL__")
    out.append("__CREW__</g>__ROVERS__" + VEIL + "</svg>")
    return "".join(out)


# The Earth as seen in full daylight: lit from straight behind the viewer, so it darkens only in a
# thin, even ring at the limb and never shows a crescent of its own. Night is a separate layer the
# hooks module sweeps across it (see earth_night).
DAY_LIGHT = (0.0, 0.0, 1.0)

# One day/night cycle, in seconds; hooks/earth.js reads it from FX.
NIGHT_CYCLE = 480
# The night layer's tilt, in degrees: the sun lights the Earth from the upper right, as the
# old fixed crescent had it.
NIGHT_TILT = -25
# The clouds glide steadily, a full lap of CLOUD_PERIOD units in CLOUD_CYCLE seconds.
CLOUD_CYCLE = 900
CLOUD_PERIOD = 2 * EARTH_R


def earth_cells():
    """Every disk cell of the Earth: (cx, cy) -> (lat, lon, brightness level, hash)."""
    R = EARTH_R // P
    cells = {}
    for cy in range(-R, R):
        for cx in range(-R, R):
            px, py = (cx + 0.5) / R, (cy + 0.5) / R
            d2 = px * px + py * py
            if d2 <= 1:
                nz = math.sqrt(1 - d2)
                b = px * DAY_LIGHT[0] + py * DAY_LIGHT[1] + nz * DAY_LIGHT[2]
                lvl = 3 if b > 0.55 else 2 if b > 0.22 else 1
                lat = math.asin(max(-1, min(1, -py)))
                lon = math.atan2(px, nz) + 0.4
                h = (math.sin(cx * 12.9898 + cy * 78.233) * 43758.5453) % 1
                cells[(cx, cy)] = (lat, lon, lvl, h)
    return cells


def is_land(lat, lon):
    return abs(lat) <= 1.15 and land_fn(lat, lon) > 0.62


def is_cloud(lat, lon):
    return cloud_fn(lat, lon) > 0.72


def pixel_earth():
    R = EARTH_R // P
    grid, glow = {}, {}
    ocean = ["#0a1634", "#123270", "#1d53a2", "#3474c8"]
    land = ["#0b1913", "#2a4a2a", "#46703a", "#6e9550"]
    desert = ["#17150e", "#6a5935", "#987f50", "#c0a66a"]
    ice = ["#262f45", "#97a4bf", "#cdd6e7", "#edf1f9"]
    for (cx, cy), (lat, lon, lvl, _) in earth_cells().items():
        if abs(lat) > 1.15:
            col = ice[lvl]
        elif is_land(lat, lon):
            col = desert[lvl] if 0.15 < lat < 0.55 and land_fn(lat, lon) > 1.0 else land[lvl]
        else:
            col = ocean[lvl]
        grid[(cx, cy)] = col
    for cy in range(-R - 3, R + 3):
        for cx in range(-R - 3, R + 3):
            if (cx, cy) in grid:
                continue
            px, py = (cx + 0.5) / R, (cy + 0.5) / R
            d2 = px * px + py * py
            if 1 < d2 <= (1 + 1.2 / R) ** 2:
                grid[(cx, cy)] = "#5b98ea"
            elif 1 < d2 <= (1 + 2.4 / R) ** 2:
                glow[(cx, cy)] = "#3c6fc6"
    return f'<g opacity=".4">{grid_paths(glow)}</g>' + grid_paths(grid) + earth_night()


def disk_path():
    """The Earth's exact pixel outline, as one path: the clip for its clouds and night."""
    return runs_path(list(earth_cells().keys()))


def cloud_on(cx, cy):
    """The cloud pattern, repeating every CLOUD_PERIOD units across, so the drift loops unseen."""
    R = EARTH_R // P
    period = CLOUD_PERIOD // P
    th = 2 * math.pi * ((cx + R) % period) / period
    lat = math.asin(max(-1, min(1, -(cy + 0.5) / R)))
    # Low frequencies only, whole numbers of waves across a lap: soft patches, loosely banded.
    v = (math.sin(2 * th + 1.4 * math.sin(2.5 * lat)) * math.cos(1.6 * lat)
         + 0.55 * math.sin(3 * th - 1.8 * lat + 1.1) + 0.3 * math.sin(4 * th + 3.2 * lat + 2)
         + 0.35 * math.sin(6 * lat + 0.5))
    return v > 0.6


def earth_clouds():
    """Three laps of the cloud pattern, wide enough for any point in the drift; the hooks module
    glides the group across. A cloud's lower edge is a shade darker."""
    R = EARTH_R // P
    period = CLOUD_PERIOD // P
    cells = {}
    for cy in range(-R, R):
        for cx in range(-R - 2 * period, R):
            if cloud_on(cx, cy):
                cells[(cx, cy)] = "#e3e8f2" if cloud_on(cx, cy + 1) else "#aab3c8"
    return f'<g class="cl" opacity=".9" transform="translate(__CL__ 0)">{grid_paths(cells)}</g>'


def earth_limb():
    """A faint dark ring at the Earth's edge, over the drifting clouds, so they round with it."""
    ring = {(cx, cy): "#0a1634" for (cx, cy), (_, _, lvl, _) in earth_cells().items() if lvl == 1}
    return f'<g opacity=".22">{grid_paths(ring)}</g>'


def earth_night():
    """The clouds, the night layer and the city lights, drawn over the day Earth.

    Night: in a frame tilted NIGHT_TILT degrees, the part of each thin strip in shadow is one
    stretch reaching in from the edge, the same fraction of every strip, which is where a
    sphere's day/night line falls. So each strip is scaled to its own width and the hooks module
    moves them all with one shared animation (translateX and scaleX in 0..1 units). A wider,
    fainter set of strips beneath is the dusk. Both are clipped to the Earth's pixel outline. At
    rest (reduced motion, or the still copy the app shows under a shader) every strip, light and
    cloud holds where the drawing starts it: the hooks module fills in __NT__, __DK__, __L<n>__
    and __CL__.
    """
    cells = earth_cells()
    reach = EARTH_R + 4  # a little past the disk, so the tilted strips cover every edge cell
    band = P / 2

    def strips(cls):
        out = ""
        y = -reach
        while y < reach:
            mid = y + band / 2
            w = math.sqrt(max(0, reach * reach - mid * mid))
            # Each strip overlaps the next a little, so no hairline gap shows between them; the
            # layer fades as a whole, so the overlaps don't darken.
            out += (f'<g transform="translate({num(-w)} {num(y - 0.4)}) scale({num(2 * w)} 1)">'
                    f'<rect width="1" height="{num(band + 0.8)}" class="{cls}" transform="__{cls.upper()}__"/></g>')
            y += band
        return out

    out = (f'<clipPath id="edisk"><path d="{disk_path()}"/></clipPath>'
           f'<g clip-path="url(#edisk)">{earth_clouds()}{earth_limb()}'
           f'<g transform="rotate({NIGHT_TILT})">'
           f'<g fill="#03061a" opacity=".38">{strips("dk")}</g><g fill="#03061a" opacity=".8">{strips("nt")}</g>'
           f'</g></g>')
    # City lights sit on land; each one's place on its tilted strip says when night reaches it.
    lights = []
    t = math.radians(-NIGHT_TILT)
    for (cx, cy), (lat, lon, _, h) in sorted(cells.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        if is_land(lat, lon) and h < 0.14:
            sx, sy = (cx + 0.5) * P, (cy + 0.5) * P
            px, py = math.cos(t) * sx - math.sin(t) * sy, math.sin(t) * sx + math.cos(t) * sy
            w = math.sqrt(max(1e-6, reach * reach - py * py))
            u = round(min(1, max(0, (px + w) / (2 * w))), 4)
            color = "#ffd27a" if h < 0.07 else "#e8a850"
            out += f'<rect x="{cx * P}" y="{cy * P}" width="{P}" height="{P}" fill="{color}" class="c{len(lights)}" opacity="__L{len(lights)}__"/>'
            lights.append(u)
    EARTH_NIGHT["lights"] = lights
    return out


EARTH_NIGHT = {"cycle": NIGHT_CYCLE, "lights": [], "clouds": {"cycle": CLOUD_CYCLE, "period": CLOUD_PERIOD}}


ASTRO_PAL = {
    "W": "#e6e9f2", "w": "#c3c7d4", "g": "#9196a8", "d": "#5d6276", "k": "#24263a",
    "Y": "#dcac48", "y": "#8a6a2a", "r": "#c4573f",
}
ASTRONAUT = [
    ".....kkkkkk.......",
    "....kgwwwWWk......",
    "...kgwwwWWWWk.....",
    "..kgwwwwWWWWWk....",
    "..kgwwwwWWWWWYk...",
    "..kgwwwwWWWWWYk...",
    "..kggwwwwWWWWyk...",
    "...kggwwwwWWWk....",
    "..kkdgggggggwkk...",
    ".kgwdddddddddwWk..",
    ".kgwdgggggggdwWk..",
    ".kgwdgwwwwwgdwWk..",
    ".kgwdgwrrwwgdwWk..",
    ".kgwdgwwwwwgdwWk..",
    ".kgwdgggggggdwWk..",
    ".kgwdddddddddwWk..",
    ".kgwkgwwwwwwWkWWk.",
    ".kggkgwwwwwWWWWWWk",
    "..kk.kggwwwwWWWWWk",
    ".....kkgggwwwwWWWk",
    "......kkkkkkkkkkk.",
]

ROCK_PAL = {"L": "#7b7f95", "R": "#575b72", "S": "#3a3d51", "k": "#24263a"}
ROCK = [
    "......kkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
    "....kkRRRRRRRRRRRRRRRRRRRRRRRRRRLLkk",
    "...kSRRRRRRRRRRRRRRRRRRRRRRRRRRRRLLLk",
    "..kSSRRRRRRRRRRRRRRRRRRRRRRRRRRRRRLLk",
    ".kSSSSRRRRRRRRRRRRRRRRRRRRRRRRRRRRRLLk",
    "kSSSSSSSRRRRRRRRRRRRRRRRRRRRRRRRRRRRRk",
    ".kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.",
]

# A green alien seen from behind, sitting on the astronaut's left and looking out with them:
# big head turned toward the Earth (one black eye showing at its edge), two antennae.
ALIEN_PAL = {"G": "#7fd463", "g": "#559f45", "h": "#356b31", "k": "#1b2a22",
             "e": "#07090d", "E": "#5f7184", "a": "#c6ff8a"}
ALIEN = [
    "....a.......a...",
    "....h.......h...",
    ".....h.....h....",
    "....kkkkkkkkk...",
    "..kkhggggggGGkk.",
    ".khhgggggggGGGGk",
    ".khggggggggGGGek",
    "khhgggggggGGGGek",
    "khhggggggggGGEek",
    "khhgggggggggGeek",
    ".khhgggggggGGGek",
    ".kkhhgggggggGGk.",
    "...kkhhggggGkk..",
    ".....kkhgGkk....",
    ".....khggGk.....",
    "....khhggGGk....",
    "...khhgggGGGk...",
    "...khggggGGGGk..",
    "...khhgggGGGGGk.",
    "....kkhhggGGGGk.",
    ".....kkkkkkkkk..",
]

# The US flag: red and white stripes, a solid blue canton, a little
# shade on the fly end. Old Glory red #b22234 and blue #3c3b6e, lifted slightly to read in the dark.
FLAG_PAL = {"k": "#24263a", "p": "#a9adc0", "R": "#c0283c", "r": "#8f1f2e", "W": "#eceef3", "w": "#b9bccb",
            "B": "#3c3b6e"}
FLAG = [
    "kkkkkkkkkkkkkkkk",
    "pBBBBBBRRRRRRRrk",
    "pBBBBBBWWWWWWWwk",
    "pBBBBBBRRRRRRRrk",
    "pBBBBBBWWWWWWWwk",
    "pBBBBBBRRRRRRRrk",
    "pWWWWWWWWWWWWWwk",
    "pRRRRRRRRRRRRRrk",
    "pWWWWWWWWWWWWWwk",
    "pRRRRRRRRRRRRRrk",
    "pkkkkkkkkkkkkkkk",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "p...............",
    "kk..............",
]

# Where the lander's fuel gauge sits: the middle row of its gold band, one gold pixel in from
# each end, so the foil frames it. Its left cell's column and row in the sprite, and its length.
FUEL_GAUGE = (6, 9, 12)

LANDER_PAL = {"k": "#24263a", "p": "#a9adc0", "W": "#dfe2ec", "w": "#a8adbf", "g": "#6c7088",
              "Y": "#d6a640", "y": "#94702a", "b": "#2b3b66"}
LANDER = [
    "..........k.k.........",
    "..........p.p.........",
    "........kkkkkkkk......",
    ".......kwwwwWWWWk.....",
    "......kgwbbwWWWWWk....",
    "......kgwbbwWWWWWk....",
    "......kgwwwwWWWWWk....",
    "....kkkkkkkkkkkkkkkk..",
    "....kYYYyYYYYYYyYYYk..",
    "....kYyYYYYyYYYYYyYk..",
    "....kYYYYYyYYYYyYYYk..",
    "....kkkkkkkkkkkkkkkk..",
    "...kp..k........k.pk..",
    "..kp....k......k...pk.",
    ".kp......k....k.....pk",
    "kkk.......kkkk.....kkk",
]


# ---------------------------------------------------------------- live effects

def sprite_svg(lines, palette):
    grid = {}
    for r, line in enumerate(lines):
        for c, ch in enumerate(line):
            if ch in palette:
                grid[(c, r)] = palette[ch]
    return grid_paths(grid)


# A small rover, side on, facing right; its status light sits above the mast (ROVER_LIGHT).
ROVER_PAL = {"k": "#24263a", "W": "#e4e7f0", "w": "#a8adbf", "b": "#3d5fb8", "B": "#6f8fe0",
             "L": "#9a9fb4", "d": "#2c2f40", "p": "#a9adc0", "o": "#d07a3a"}
ROVER = [
    "................",
    ".......p........",
    ".......p........",
    "...bBbbBbbBbb...",
    "...kkkkkkkkkk...",
    "..kWWWWWWWWWok..",
    "..kwwwwwwwwwWk..",
    ".kkkkkkkkkkkkkk.",
    ".LdL..LdL..LdL..",
    ".dLd..dLd..dLd..",
]

# Background agents: a gold cargo crawler on treads, with a satellite dish; light on its left mast.
BG_ROVER_PAL = {"k": "#24263a", "Y": "#d6a640", "y": "#94702a", "L": "#9a9fb4", "d": "#2c2f40",
                "D": "#c8ccd8", "p": "#a9adc0"}
BG_ROVER = [
    "...........DDD..",
    "...p.......dDd..",
    "...p........p...",
    "..kkkkkkkkkkpk..",
    ".kYYYYyYYYYYYYk.",
    ".kYyYYYYYyYYYYk.",
    ".kkkkkkkkkkkkkk.",
    ".kddddddddddddk.",
    ".dLdLdLdLdLdLdL.",
    "..kkkkkkkkkkkk..",
]

# Commits: a small white rocket with red fins and an orange flame.
COMMIT_PAL = {"k": "#24263a", "W": "#eceef3", "w": "#b9bccb", "r": "#c0283c", "b": "#3c5aa8"}
COMMIT_ROCKET = [
    "..kk..",
    ".kWWk.",
    ".WWWw.",
    ".WbWw.",
    ".WWWw.",
    ".WrWw.",
    "rWWWwr",
    "r.kk.r",
]
COMMIT_FLAME = {"o": "#ff9a3a", "y": "#ffe27a"}, ["..yo..", "..oo..", "...o.."]

# Pushes: a longer silver-blue rocket with cyan stripes, blue fins and a cool blue flame.
PUSH_PAL = {"k": "#24263a", "S": "#d4dcef", "s": "#8e9ab8", "c": "#3ad6ff", "B": "#2f4fb0", "g": "#1b2a4a"}
PUSH_ROCKET = [
    "...kk...",
    "..kSSk..",
    "..SSSs..",
    "..ScSs..",
    "..SSSs..",
    "..SgSs..",
    "..SSSs..",
    "..ScSs..",
    ".BSSSsB.",
    "BBSSSsBB",
    "B..kk..B",
]
PUSH_FLAME = {"c": "#6ae6ff", "w": "#e8fbff", "b": "#2f7fe0"}, ["...wc...", "...cc...", "...cb...", "....b..."]

# The alien turned toward you, two big eyes showing; its right arm waves (ALIEN_ARM).
ALIEN_FRONT = [
    "....a.......a...",
    "....h.......h...",
    ".....h.....h....",
    "....kkkkkkkkk...",
    "..kkhggggggGGkk.",
    ".khggggggggGGGGk",
    ".khgeeeggggeeeGk",
    "khgeeeeggGeeeeGk",
    "khgEeeegggEeeeGk",
    "khhgeeggggGeeGGk",
    ".khhgggggggGGGGk",
    ".kkhhgggggggGGk.",
    "...kkhhgggGGkk..",
    ".....kkhgGkk....",
    ".....khggGk.....",
    "...khhhggGGk....",
    "..khhgggggGGk...",
    "..khggggggGGk...",
    "..khhgggggGGGk..",
    "...kkhhggGGGGk..",
    "....kkkkkkkkk...",
]
ALIEN_ARM = ["...GG", "..GGg", ".Gg..", "Gg..."]


def astro_pack_light():
    """The red light on the astronaut's backpack, found in the sprite: [x, y, width, height]."""
    top = (ASTRO_BASE // P - len(ASTRONAUT)) * P
    for r, line in enumerate(ASTRONAUT):
        if "r" in line:
            c = line.index("r")
            return [ASTRO_X // P * P + c * P, top + r * P, line.count("r") * P, P]
    raise SystemExit("the astronaut sprite has no red backpack light")


def fx_data():
    return {
        "rover": sprite_svg(ROVER, ROVER_PAL),
        "roverLight": [7 * P, 0],
        "bgRover": sprite_svg(BG_ROVER, BG_ROVER_PAL),
        "bgRoverLight": [3 * P, 0],
        "parks": [760, 1180, 340],
        "roverSize": [16 * P, 10 * P],
        "lanes": [848, 874, 900],
        "track": [-90, 130, 1130, 1720],
        "commitRocket": sprite_svg(COMMIT_ROCKET, COMMIT_PAL),
        "commitFlame": sprite_svg(COMMIT_FLAME[1], COMMIT_FLAME[0]),
        "commitSize": [6 * P, 8 * P],
        "pushRocket": sprite_svg(PUSH_ROCKET, PUSH_PAL),
        "pushFlame": sprite_svg(PUSH_FLAME[1], PUSH_FLAME[0]),
        "pushSize": [8 * P, 11 * P],
        "alienFront": sprite_svg(ALIEN_FRONT, ALIEN_PAL),
        "alienArm": sprite_svg(ALIEN_ARM, ALIEN_PAL),
        "alienAt": [ALIEN_X // P * P, (ASTRO_BASE // P - len(ALIEN)) * P],
        "alienShoulder": [14 * P, 15 * P],
        "landerBeacon": [LANDER_X + 10 * P, (LANDER_BASE // P - len(LANDER)) * P - P],
        "astroPack": astro_pack_light(),
        "earthNight": EARTH_NIGHT,
        "galaxy": [GAL_X, GAL_Y],
        "fuelGauge": [(LANDER_X // P + FUEL_GAUGE[0]) * P, (LANDER_BASE // P - len(LANDER) + FUEL_GAUGE[1]) * P, FUEL_GAUGE[2]],
        "twinkle": TWINKLE,
        "motionCss": MOTION_CSS,
    }


# ---------------------------------------------------------------- output

def check_lander():
    """The lander must stand below the ridge's light edge, or it cuts a notch in the ridge line."""
    top = (LANDER_BASE // P - len(LANDER)) * P
    for c, ch in enumerate(LANDER[0]):
        if ch != ".":
            x = LANDER_X // P * P + c * P
            if top < snap(ridge(x + P / 2)) + P:
                raise SystemExit(f"the lander's top at x {x} covers the ridge's edge: lower LANDER_BASE")


def main():
    check_lander()
    svg = pixel_scene()
    print(f"scene: {len(svg):,} characters", file=sys.stderr)
    if len(svg) + 40 > 131072:
        raise SystemExit("the scene is over the 131,072 character limit")
    for bad in ("<image", "href", "CDATA", "&", "<!--"):
        if bad in svg:
            raise SystemExit(f"the scene holds {bad!r}, which the engine refuses")
    earth = {"x": EARTH_X, "r": EARTH_R, "high": EARTH_HIGH, "touch": EARTH_TOUCH,
             "set": EARTH_SET, "pixel": P}
    js = ("// Generated by tools/build_scenes.py. Edit that file and run it again; do not edit this one.\n"
          f"export const EARTH = {json.dumps(earth)}\n"
          f"export const ALT = {json.dumps(ALT)}\n"
          f"export const TEMPLATE = {json.dumps(svg)}\n"
          f"export const FX = {json.dumps(fx_data())}\n")
    (ROOT / "hooks" / "scenes.js").write_text(js)
    print(f"earth: {earth}", file=sys.stderr)

    if "--preview" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--preview") + 1])
        out.mkdir(parents=True, exist_ok=True)
        for pct in (0, 35, 70, 85, 100):
            y = snap(earth_y(pct))
            blank = re.sub(r"__T\d__", "1", re.sub(r"__L\d+__", "0", svg.replace("__CSS__", MOTION_CSS)))
            blank = blank.replace("__NT__", "scale(0 1)").replace("__DK__", "scale(0 1)").replace("__CL__", "0")
            for token in ("__SKYFX__", "__EARTHFX__", "__CREW__", "__ROVERS__", "__FUEL__"):
                blank = blank.replace(token, "")
            (out / f"pixel-{pct}.svg").write_text(blank.replace("__EY__", num(y)).replace("__GA__", "0"))
        print(f"previews in {out}", file=sys.stderr)


if __name__ == "__main__":
    main()
