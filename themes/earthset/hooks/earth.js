import { fxParts } from './activity.js'
import { EARTH, TEMPLATE } from './scenes.js'

/** Earth moves in 5 % steps, so the backdrop redraws only when the change shows. */
export const STEP = 5

/** One full turn of the galaxy, in seconds (the scene's CSS says the same). */
const GALAXY_TURN = 600

export function snapPercent(percent) {
  return Math.max(0, Math.min(100, Math.round(percent / STEP) * STEP))
}

/** 0 % high in the sky; 70 % its lower edge meets the horizon; 100 % a sliver left. */
export function earthY(percent) {
  const p = Math.max(0, Math.min(100, percent))

  if (p <= 70) {
    return EARTH.high + (EARTH.touch - EARTH.high) * (p / 70)
  }

  return EARTH.touch + (EARTH.set - EARTH.touch) * ((p - 70) / 30)
}

/**
 * The scene as an SVG document. `nowMs` keeps the galaxy's slow turn going
 * across redraws: the drawing starts it at the angle the clock says it has
 * reached, so a redraw never turns it back.
 */
export function sceneSvg(percent, nowMs, activity) {
  // Whole art pixels, so the Earth stays on the scene's pixel grid.
  const y = Math.round(earthY(percent) / EARTH.pixel) * EARTH.pixel
  const angle = Math.round((((nowMs / 1000) % GALAXY_TURN) / GALAXY_TURN) * 36000) / 100

  const fx = activity ? fxParts(activity, nowMs) : { css: '', sky: '', earth: '', crew: '', rovers: '' }
  const fill = { __EY__: String(Math.round(y)), __GA__: String(angle), __FXCSS__: fx.css, __SKYFX__: fx.sky, __EARTHFX__: fx.earth, __CREW__: fx.crew, __ROVERS__: fx.rovers }

  return TEMPLATE.replace(/__(EY|GA|FXCSS|SKYFX|EARTHFX|CREW|ROVERS)__/g, (token) => fill[token])
}
