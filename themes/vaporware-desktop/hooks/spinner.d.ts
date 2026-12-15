/** The 90s words for each kind of step the spinner shows. */
export declare const VAPOR_WORDS: Record<'thinking' | 'requesting' | 'responding' | 'tool-use' | 'tool-input', readonly string[]>
/** The desktop's plain step phrases, each with a 90s phrase that says the same. */
export declare const VAPOR_PHRASES: Record<string, string>
/** The word to draw in place of the spinner's own, or null to leave the line as it is. */
export declare function vaporWord(
  props: { word: string; message: string | null; mode: string },
  surface: string,
  turn: number,
): string | null
