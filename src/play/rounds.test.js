// 500 seeded rounds a stage (PLAN T5.4 SPEC): every round ends, no move is refused or too big, no stage is in the log,
// and on Word Board the girl is ahead or level in 70-90% of rounds against a friend who stays just behind her.
// Runs on whatever loadPlayData() loads. To try another file of the same shape, or see the numbers:
//   PLAY_DATA=/path/to/play.json PLAY_REPORT=1 npx vitest run --reporter=verbose src/play/rounds.test.js
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPlayData } from './data.js';
import { board } from './board.js';
import { garden, FLOWERS } from './garden.js';
import { MOVE_MAX_BYTES, replay } from './match.js';
import { PLAYERS, playRound } from './rounds.js';
import { dictOf } from './dict.js';

const ROUNDS = 500;
const STAGES = [0, 1, 3, 6, 11];
const report = (...a) => process.env.PLAY_REPORT && console.log(...a);

let data;
beforeAll(async () => { data = process.env.PLAY_DATA ? JSON.parse(readFileSync(process.env.PLAY_DATA, 'utf8')) : await loadPlayData(); });

const hasStage = (x) => (x && typeof x === 'object' ? Object.entries(x).some(([k, v]) => k === 's' || k === 'stage' || hasStage(v)) : false);

describe.each(STAGES)('stage %i', (stage) => {
  it(`Word Board: ${ROUNDS} rounds against a plain player`, () => {
    let fine = 0;
    let swaps = 0;
    let full = 0; // rounds that ended early because the board was full
    let turns = 0;
    let biggest = 0;
    const gaps = [];
    for (let seed = 0; seed < ROUNDS; seed++) {
      const m = playRound(board, { data, stage, seed, player: PLAYERS.plain });
      const [her, friend] = m.state.pts;
      gaps.push(her - friend);
      if (her >= friend) fine++;
      swaps += m.log.filter((x) => x.type === 'swap').length;
      turns += m.log.filter((x) => x.type === 'play').length;
      if (m.state.idle >= 2) full++;
      biggest = Math.max(biggest, ...m.log.map((x) => JSON.stringify(x).length));
      expect(hasStage(m.log) || hasStage(m.state)).toBe(false);
      for (const x of m.state.made) if (x.seat === 1) expect(dictOf(data).stageOf(x.w)).toBeLessThanOrEqual(stage);
      if (seed < 20) expect(replay(board, data, JSON.parse(JSON.stringify(m.log)))).toEqual(m.state);
    }
    const share = fine / ROUNDS;
    gaps.sort((a, b) => a - b);
    report(`board stage ${stage}: ahead or level ${(share * 100).toFixed(1)}%  gap p5/median/p95 ${gaps[25]}/${gaps[250]}/${gaps[475]}  swaps ${swaps}  words a round ${(turns / ROUNDS).toFixed(1)}  full boards ${full}  biggest move ${biggest} B`);
    expect(biggest).toBeLessThan(MOVE_MAX_BYTES);
    expect(share).toBeGreaterThanOrEqual(0.7);
    expect(share).toBeLessThanOrEqual(0.9);
    expect(turns / ROUNDS).toBeGreaterThan(7); // of 10; a board at stage 0 (about 40 words) fills up sooner
  }, 120_000);

  it('Word Board: the friend also stays near a girl who makes short words only, and one who makes the best ones', () => {
    for (const who of ['short', 'strong']) {
      let fine = 0;
      const gaps = [];
      for (let seed = 0; seed < 200; seed++) {
        const { pts } = playRound(board, { data, stage, seed, player: PLAYERS[who] }).state;
        if (pts[0] >= pts[1]) fine++;
        gaps.push(pts[0] - pts[1]);
      }
      gaps.sort((a, b) => a - b);
      report(`board stage ${stage} (${who}): ahead or level ${fine / 2}%  gap p5/median/p95 ${gaps[10]}/${gaps[100]}/${gaps[190]}`);
      expect(fine).toBeGreaterThan(who === 'short' ? 100 : 160);
    }
  }, 120_000);

  it(`Word Garden: ${ROUNDS} rounds end in bloom`, () => {
    let biggest = 0;
    const gardens = new Set();
    for (let seed = 0; seed < ROUNDS; seed++) {
      const m = playRound(garden, { data, stage, seed, player: PLAYERS.grow });
      expect(m.state.made.length).toBe(FLOWERS);
      expect(new Set(m.state.made.map((x) => x.w)).size).toBe(FLOWERS);
      expect(hasStage(m.log) || hasStage(m.state)).toBe(false);
      for (const x of m.state.made) if (x.seat === 1) expect(dictOf(data).stageOf(x.w)).toBeLessThanOrEqual(stage);
      gardens.add(m.state.id);
      biggest = Math.max(biggest, ...m.log.map((x) => JSON.stringify(x).length));
      if (seed < 20) expect(replay(garden, data, JSON.parse(JSON.stringify(m.log)))).toEqual(m.state);
    }
    report(`garden stage ${stage}: ${gardens.size} different gardens, biggest move ${biggest} B`);
    expect(biggest).toBeLessThan(MOVE_MAX_BYTES);
    expect(gardens.size).toBeGreaterThan(1);
  }, 120_000);
});

describe('the friend says everyday words', () => {
  it('hardly ever a word few children say', () => {
    const said = { garden: [], board: [] };
    for (const game of [garden, board]) for (const stage of [2, 4]) for (let seed = 0; seed < 60; seed++) {
      const { made } = playRound(game, { data, stage, seed, player: game === board ? PLAYERS.plain : PLAYERS.grow }).state;
      said[game.id].push(...made.filter((x) => x.seat === 1).map((x) => x.w));
    }
    const rare = (words) => words.filter(dictOf(data).isRare).length / words.length;
    expect(Object.values(data.words).filter((x) => x.r).length).toBeGreaterThan(500); // the list does hold some
    expect(rare(said.garden)).toBeLessThan(0.02);
    expect(rare(said.board)).toBeLessThan(0.06);
  });
});
