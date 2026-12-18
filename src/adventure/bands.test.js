import { describe, expect, it } from 'vitest';
import { bandOf } from './bands.js';

describe('bandOf', () => {
  it('gives the highest band at or below her stage, and none below the first', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 11].map(bandOf)).toEqual([null, null, 2, 2, 2, 5, 5, 5, 8, 8]);
  });
});
