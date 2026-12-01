/** The space-themed words for each kind of step the spinner shows. */
export declare const SPACE_WORDS: Record<'thinking' | 'requesting' | 'responding' | 'tool-use' | 'tool-input', readonly string[]>
/** The word to draw in place of the spinner's own, or null to leave the line as it is. */
export declare function spaceWord(
  props: { word: string; message: string | null; mode: string },
  surface: string,
  turn: number,
): string | null
