import { discoveries } from '../src/game/ledger';
import { expect, test } from 'bun:test';
import { RiftThread, THREAD, touchesLine } from '../src/game/thread';
import { kingPlan, type Bargain } from '../src/game/shards';
import { RunState, parseSave } from '../src/game/run';
import { BOSS } from '../src/game/config';

const open = { walkableAtPx: () => true };
const start = { x: 16, y: 16 }, end = { x: 112, y: 16 };
function draw() {
  const line = new RiftThread();
  line.start(start);
  line.finish(210, end, true);
  return line;
}

test('a dash must travel a tile and replacement disarms the previous anchor', () => {
  const line = draw();
  expect(line.block).toBe(true);
  line.start(end);
  line.finish(900, { x: 143, y: 16 }, false);
  expect(line.block).toBe(false);
  expect(line.remaining).toBe(0);
  line.start(end);
  line.finish(1100, { x: 144, y: 16 }, false);
  expect(line.remaining).toBe(1);
});

test('circle contact uses a finite capsule, including collapsed lines and covered targets', () => {
  const line = draw();
  expect(line.touches(open, end, { x: 80, y: 32, radius: 10 })).toBe(true);
  expect(line.touches(open, end, { x: 80, y: 33, radius: 10 })).toBe(false);
  expect(line.touches(open, end, { x: 129, y: 16, radius: 10 })).toBe(false);
  expect(line.touches(open, start, { ...start, radius: 1 })).toBe(true);
  const wall = { walkableAtPx: (x: number, y: number) => !(y >= 32 && y < 64) };
  expect(touchesLine(wall, start, end, { x: 70, y: 65, radius: 45 }, 6)).toBe(false);
});

test('diagonal corners, seals and range break the line permanently', () => {
  const wall = { walkableAtPx: (x: number, y: number) => !(x >= 32 && x < 64 && y < 32) };
  for (const p of [end, { x: 80, y: 80 }]) {
    const line = draw();
    expect(line.update(wall, 350, p, 192)).toBe(false);
    expect(line.last).toBe('blocked');
    expect(line.update(open, 400, end, 192)).toBe(false);
  }
  const line = draw();
  expect(line.update(open, 550, { x: 208, y: 16 }, 192)).toBe(true);
  expect(line.update(open, 560, { x: 209, y: 16 }, 192)).toBe(false);
  expect(line.last).toBe('range');
});

for (const hz of [30, 60, 144]) test('scene time, pause and single consumption at ' + hz + ' Hz', () => {
  const line = draw();
  for (let i = 0; i < hz * 2; i++) expect(line.update(open, 210 + i * 1000 / hz, end, THREAD.range)).toBe(true);
  const remaining = line.remaining;
  line.update(open, 210 + (hz * 2 - 1) * 1000 / hz, end, THREAD.range);
  expect(line.remaining).toBe(remaining);
  expect(line.spend('cut', 2300, false)).toBe(true);
  expect(line.spend('bind', 2300, false)).toBe(false);
  expect(draw().spend('cut', 2610, false)).toBe(false);
  expect(draw().update(open, 2610, end, 192)).toBe(false);
});

test('Kael can bind but cannot cut again during the extra second', () => {
  const line = draw();
  expect(line.spend('cut', 500, true)).toBe(true);
  expect(line.spend('cut', 600, true)).toBe(false);
  expect(line.spend('bind', 1499, false)).toBe(true);
  expect(line.spend('bind', 1499, false)).toBe(false);
});

test('48 king plans and final arena checkpoints preserve hero, Burdens and all bargains', () => {
  for (const weapon of ['sword', 'knife', 'cleaver'] as const) for (const fury of [true, false]) {
    for (let mask = 0; mask < 8; mask++) {
      const choices: Bargain[] = [1,2,4].map(bit => mask & bit ? 'wear' : 'seal');
      const run = new RunState(181, fury ? ['fury'] : [], weapon);
      run.floor = 3;
      run.path = [0,0,1,0,1,1,0,0];
      run.bargains = choices;
      const restored = RunState.fromSave(parseSave(JSON.stringify(run.toSave()))!);
      expect(restored.weapon).toBe(weapon);
      expect(restored.bossFury).toBe(fury);
      expect(restored.bargains).toEqual(choices);
      expect(kingPlan(1, restored.bargains).includes('charge')).toBe(!!(mask & 1));
      expect(kingPlan(2, restored.bargains).includes('split')).toBe(!!(mask & 2));
      expect(kingPlan(2, restored.bargains).includes('echo')).toBe(!!(mask & 4));
      expect(kingPlan(3, restored.bargains)).toEqual(BOSS.phasePlan[3]);
    }
  }
});

test('v3 keeps slots, path and ranks without a retroactive bargain. Impossible v4 records fail', () => {
  const run = new RunState(42);
  run.floor = 2;
  run.path = [0,0,1];
  run.ranks.bolt = 2;
  run.slots = ['bolt','fireball','frost'];
  const save = run.toSave();
  const restored = RunState.fromSave(parseSave(JSON.stringify({ ...save, version: 3, bargains: undefined }))!);
  expect(restored.bargains).toEqual(['legacy']);
  expect(restored.path).toEqual(run.path);
  expect(restored.ranks).toEqual(run.ranks);
  expect(restored.slots).toEqual(run.slots);
  for (const bargains of [undefined, ['wear', 'wear'], ['cheat'], []]) {
    expect(parseSave(JSON.stringify({ ...save, bargains }))).toBeNull();
  }
});

test('ledger discoveries survive repeat decisions without unlocking skipped champions', () => {
  const first = discoveries(['seal', 'legacy', 'wear']);
  expect(first).toBe(33);
  expect(first | discoveries(['seal'])).toBe(first);
  expect(first | discoveries(['wear','wear','seal']) | discoveries(['seal','seal'])).toBe(63);
});
