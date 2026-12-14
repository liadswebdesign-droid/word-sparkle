// Picture messages between the twins (PLAN T5.2): preset phrases and stickers only, never typed text (PLAN §4.10).
//
//   PHRASES                 [{ id, text, picture, stage }]   id = the phrase id the database allows (lib/live-ids.json)
//   phrase(id)              one of them, or null
//   phrasesFor(stage)       the phrases she can read herself: offered to a sender at or above their stage (BP-A)
//   canRead(phraseId, stage)  a sister below a phrase's stage sees its picture and hears it (narrated), no text
//   STICKERS                [{ id, emoji }]   no reading at all, so every girl can send them
//
// The words and stages come from content/chat.json through the content build (each phrase is tagged like any reading
// item); the ids must match lib/live-ids.json one to one (chat.test.js), so a phrase the rules refuse cannot be shown.
import content from '../gen/content.json';
import ids from './live-ids.json';

export const PHRASES = Object.freeze(
  (content.items || []).filter((it) => it.game === 'chat').map((it) => Object.freeze({ id: it.live, text: it.text, picture: it.picture, stage: it.stage })),
);
const BY_ID = new Map(PHRASES.map((p) => [p.id, p]));
export const phrase = (id) => BY_ID.get(id) ?? null;

/** What a sticker draws. Emoji: offline, free, no art; the same picture-only style as the reading games. */
const EMOJI = {
  heart: '❤️', star: '⭐', rainbow: '🌈', unicorn: '🦄', cake: '🎂', music: '🎵',
  flower: '🌸', sparkle: '✨', smile: '😊', giggle: '😆', wave: '👋', gift: '🎁',
};
export const STICKERS = Object.freeze(ids.stickers.filter((id) => EMOJI[id]).map((id) => Object.freeze({ id, emoji: EMOJI[id] })));
export const stickerEmoji = (id) => EMOJI[id] ?? null;

export const phrasesFor = (stage) => PHRASES.filter((p) => p.stage <= stage);
export const canRead = (phraseId, stage) => (phrase(phraseId)?.stage ?? Infinity) <= stage;
