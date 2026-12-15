// The working spinner's words for Vaporware Desktop: dial-up, floppies, Notepad and the neon
// sunset, but only where the line says nothing more than the kind of step Claude is on.
//
// - On the desktop, the row's word says what its step is doing. When it names what the step works
//   on ("Creating notes.md"), it is left as it is. "Thinking" and the fallback "Working" become a
//   90s word for the kind of step, and the plain phrases that say only the kind of step
//   ("Running a command") become a 90s phrase that says the same thing. Anything else (a rare
//   step's own phrase, the app in another language) is left as it is.
// - In the terminal, the word is a playful verb picked for the turn ("Sauteing"), which says
//   nothing either, so it is replaced. What Claude is actually doing comes there as the line's
//   `message`, which is never touched.

export const VAPOR_WORDS = {
  thinking: ['Daydreaming in neon', 'Rewinding the tape', 'Defragmenting', 'Watching the sunset', 'Consulting the help file'],
  requesting: ['Dialing up', 'Waiting for the dial tone', 'Connecting at 56k', 'Handshaking with the modem'],
  responding: ['Typing it up', 'Printing', 'Faxing it over', 'Saving to disk'],
  'tool-use': ['Clicking through the wizard', 'Copying files', 'Running setup', 'Opening a new window'],
  'tool-input': ['Inserting a floppy', 'Loading the cassette', 'Booting up'],
}

// The desktop's plain step phrases, each with a 90s one that says the same. Subagents and
// workflows open windows on the desktop, as Paint and Notepad do.
export const VAPOR_PHRASES = {
  'Running a command': 'Typing a command at the prompt',
  'Running a command on your computer': 'Typing a command on your computer',
  'Starting command in terminal': 'Opening a command prompt window',
  'Checking command output': 'Reading the command printout',
  'Running code': 'Running the code from floppy',
  Running: 'Running setup',
  'Running agent': 'Opening a new agent window',
  'Running workflow': 'Running the workflow batch file',
  'Listing files': 'Browsing the files',
  Searching: 'Searching the hard drive',
  'Searching files': 'Searching the files',
  'Searching web': 'Surfing the web at 56k',
  'Loading tools': 'Installing tools from floppy',
  Waiting: 'Watching the hourglass',
  'Waiting for results': 'Waiting for results to download',
  'Asking a question': 'Popping up a question box',
  'Starting a plan': 'Starting the plan wizard',
  'Proposing a plan': 'Showing the plan wizard',
  'Writing draft': 'Typing a draft in Notepad',
  'Sending message': 'Sending the message by modem',
  'Updating todos': "Updating Notepad's to-do list",
  'Reading memory': 'Reading memory off the floppy',
  'Checking memory': 'Checking memory on the floppy',
  'Updating memory': 'Saving memory to floppy',
}

const pick = (words, turn) => words[((turn % words.length) + words.length) % words.length] ?? null

/**
 * The word to draw in place of the spinner's own, or null to leave the line as it is. `turn`
 * picks among the words, so they stay the same through a turn and change from one to the next.
 */
export function vaporWord(props, surface, turn) {
  if (props.message !== null && props.message !== undefined) {
    return null
  }
  if (surface === 'terminal' || props.word === 'Working') {
    const words = VAPOR_WORDS[props.mode]

    return words ? pick(words, turn) : null
  }
  if (props.word === 'Thinking') {
    return pick(VAPOR_WORDS.thinking, turn)
  }
  return Object.hasOwn(VAPOR_PHRASES, props.word) ? VAPOR_PHRASES[props.word] : null
}
