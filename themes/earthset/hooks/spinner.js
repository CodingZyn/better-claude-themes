// The working spinner's words for Earthset: space, aliens and rockets, but only where the line
// says nothing more than the kind of step Claude is on.
//
// - On the desktop, the row's word says what its step is doing. When it names what the step works
//   on ("Creating notes.md"), it is left as it is. "Thinking" and the fallback "Working" become a
//   space word for the kind of step, and the plain phrases that say only the kind of step
//   ("Running a command") become a space phrase that says the same thing. Anything else (a rare
//   step's own phrase, the app in another language) is left as it is.
// - In the terminal, the word is a playful verb picked for the turn ("Sauteing"), which says
//   nothing either, so it is replaced. What Claude is actually doing comes there as the line's
//   `message`, which is never touched.

export const SPACE_WORDS = {
  thinking: ['Stargazing', 'Charting a course', 'Consulting the stars', 'Asking the aliens', 'Pondering the cosmos'],
  requesting: ['Hailing Mission Control', 'Pinging the mothership', 'Tuning the antenna', 'Calling home'],
  responding: ['Transmitting', 'Beaming it down', 'Relaying from orbit', 'Sending word from the Moon'],
  'tool-use': ['Deploying the rover', 'Firing thrusters', 'Collecting moon samples', 'Docking with the station'],
  'tool-input': ['Fueling up', 'Loading the payload', 'Prepping for launch'],
}

// The desktop's plain step phrases, each with a space one that says the same. Subagents are the
// scene's rovers, so running one sends out a rover.
export const SPACE_PHRASES = {
  'Running a command': 'Sending a command to the rover',
  'Running a command on your computer': 'Beaming a command to your computer',
  'Starting command in terminal': 'Beaming a command to the terminal',
  'Checking command output': "Checking the command's telemetry",
  'Running code': 'Launching some code',
  Running: 'Launching',
  'Running agent': 'Sending out a rover',
  'Running workflow': 'Launching a mission',
  'Listing files': 'Surveying the files',
  Searching: 'Scanning',
  'Searching files': 'Scanning the files',
  'Searching web': 'Scanning the web from orbit',
  'Loading tools': 'Loading tools onto the lander',
  Waiting: 'Holding orbit',
  'Waiting for results': 'Waiting for the signal',
  'Asking a question': 'Radioing you a question',
  'Starting a plan': 'Charting a flight plan',
  'Proposing a plan': 'Proposing a flight plan',
  'Writing draft': 'Drafting the transmission',
  'Sending message': 'Transmitting a message',
  'Updating todos': 'Updating the mission checklist',
  'Reading memory': "Reading the ship's log",
  'Checking memory': "Checking the ship's log",
  'Updating memory': "Updating the ship's log",
}

const pick = (words, turn) => words[((turn % words.length) + words.length) % words.length] ?? null

/**
 * The word to draw in place of the spinner's own, or null to leave the line as it is. `turn`
 * picks among the words, so they stay the same through a turn and change from one to the next.
 */
export function spaceWord(props, surface, turn) {
  if (props.message !== null && props.message !== undefined) {
    return null
  }
  if (surface === 'terminal' || props.word === 'Working') {
    const words = SPACE_WORDS[props.mode]

    return words ? pick(words, turn) : null
  }
  if (props.word === 'Thinking') {
    return pick(SPACE_WORDS.thinking, turn)
  }
  return Object.hasOwn(SPACE_PHRASES, props.word) ? SPACE_PHRASES[props.word] : null
}
