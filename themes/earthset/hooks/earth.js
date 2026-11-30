import { EARTH, TEMPLATE } from './scenes.js'

/** Earth moves in 5 % steps, so the backdrop redraws only when the change shows. */
export const STEP = 5

/** One full turn of the galaxy, in seconds (the scene's CSS says the same). */
const GALAXY_TURN = 21600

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
 * across redraws: its delay is how far into the turn the clock already is,
 * on the half-second beat every other motion in the scene shares.
 */
export function sceneSvg(percent, nowMs) {
  // Whole art pixels, so the Earth stays on the scene's pixel grid.
  const y = Math.round(earthY(percent) / EARTH.pixel) * EARTH.pixel
  const delay = -Math.floor(((nowMs / 1000) % GALAXY_TURN) * 2) / 2

  return TEMPLATE.split('__EY__').join(String(Math.round(y))).split('__GD__').join(String(delay))
}
