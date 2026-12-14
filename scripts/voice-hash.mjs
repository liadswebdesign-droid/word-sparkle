// The file name of a recorded line (app/public/voice/<hash>.mp3): sha1 of who says it, with which model, voice and
// settings, and the exact text sent to the TTS. The same line always gets the same name, so a re-run of
// art/pipeline/voice_gen.mjs only pays for new or changed lines, and a changed line can never hit an old cache entry.
import { createHash } from 'node:crypto';

export const voiceHash = ({ speaker, model, voice, settings, audio }) => createHash('sha1')
  .update([speaker, model, voice, JSON.stringify(settings ?? {}), audio].join('|'))
  .digest('hex')
  .slice(0, 16);
