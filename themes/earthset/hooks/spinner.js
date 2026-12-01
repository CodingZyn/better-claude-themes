// The working spinner's words for Earthset: space, aliens and rockets, but only where the line
// would say nothing about what Claude is doing.
//
// - On the desktop, the row's word says what its step is doing ("Creating notes.md") and falls
//   back to "Working" when it has nothing to say. Only that fallback is replaced.
// - In the terminal, the word is a playful verb picked for the turn ("Sauteing"), which says
//   nothing either, so it is replaced. What Claude is actually doing comes there as the line's
//   `message`, which is never touched.
//
// Each kind of step has its own words, so they still tell thinking from working from answering.

export const SPACE_WORDS = {
  thinking: ['Stargazing', 'Charting a course', 'Consulting the stars', 'Asking the aliens', 'Pondering the cosmos'],
  requesting: ['Hailing Mission Control', 'Pinging the mothership', 'Tuning the antenna', 'Calling home'],
  responding: ['Transmitting', 'Beaming it down', 'Relaying from orbit', 'Sending word from the Moon'],
  'tool-use': ['Deploying the rover', 'Firing thrusters', 'Collecting moon samples', 'Docking with the station'],
  'tool-input': ['Fueling up', 'Loading the payload', 'Prepping for launch'],
}

/**
 * The word to draw in place of the spinner's own, or null to leave the line as it is. `turn`
 * picks among the words, so they stay the same through a turn and change from one to the next.
 */
export function spaceWord(props, surface, turn) {
  if (props.message !== null && props.message !== undefined) {
    return null
  }
  const saysNothing = surface === 'terminal' || props.word === 'Working'

  if (!saysNothing) {
    return null
  }
  const words = SPACE_WORDS[props.mode]

  if (!words) {
    return null
  }
  return words[((turn % words.length) + words.length) % words.length] ?? null
}
