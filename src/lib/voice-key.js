// How a spoken line becomes a lookup key in src/gen/voice-index.json. Shared by the player (lib/voice.js) and the
// clip pipeline (art/pipeline/voice_lines.mjs), so the text the app says and the text that was recorded always meet.
//
//   voiceKey('Read it. Then tap the picture!') -> 'read it. then tap the picture!'
//   voiceKey('Tap, tap, tap!.')                -> 'tap, tap, tap!'   (a title followed by ". " in a composed line)
//   wordKey('"Do')                             -> 'do'               (a word as the reading UI passes it)

/** A whole line: case, curly quotes, ellipsis and spaces do not matter; other punctuation does (it changes the read). */
export function voiceKey(text) {
  return String(text ?? '')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/([!?])\.$/, '$1');
}

/** One word: lower case, no surrounding punctuation; apostrophes and hyphens inside stay ("can't", "tash-iz"). */
export function wordKey(text) {
  const w = String(text ?? '').replace(/[‘’ʼ]/g, "'").trim().toLowerCase();
  if (!w || /\s/.test(w)) return '';
  return w.replace(/^[^a-z]+|[^a-z]+$/g, '');
}
