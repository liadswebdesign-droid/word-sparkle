import { describe, expect, it } from 'vitest';
import { APP_NAME, APP_SHORT_NAME } from './config.js';

describe('config', () => {
  it('exports the app name', () => {
    expect(APP_NAME).toBe('Word Sparkle');
    expect(APP_SHORT_NAME).toBe('Sparkle');
  });
});
