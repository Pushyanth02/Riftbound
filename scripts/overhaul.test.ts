import { expect, test } from 'bun:test';
import { generateDungeon, walkableWithDoorsOpen } from '../src/game/dungeon/generator';
import { route } from '../src/game/dungeon/route';
import { RunState, parseSave } from '../src/game/run';
import { equip, learn, spellIds, spellInfo } from '../src/game/spells';
import { draft, rollDrop } from '../src/game/rewards';
import { Rng } from '../src/game/rng';
import { moveGrid } from '../src/game/collision';
import { EncounterState } from '../src/game/encounter';

test('1000 seeds per stratum, every branch has clear gates, valid spawns and one mandatory champion', () => {
  for (let floor = 1; floor <= 3; floor++) {
    const layouts = new Set<string>();
    for (let seed = 0; seed < 1000; seed++) {
      const rows = route(seed, floor);
      expect(rows.filter((row) => row.some((n) => n.type === 'encounter'))).toEqual([
        [{ type: 'encounter', reward: 'champion' }],
      ]);
      expect(rows.at(-1)?.[0].type).toBe(floor === 3 ? 'boss' : 'encounter');
      for (const [stage, row] of rows.entries()) {
        for (const [branch, node] of row.entries()) {
          const d = generateDungeon(seed, floor, { stage, branch });
          const room = d.rooms[0];
          if (node.type === 'combat') layouts.add(room.template);
          expect(room.type).toBe(node.type);
          const grid = walkableWithDoorsOpen(d);
          const reachable = new Set([15 * d.width + 13]);
          for (const k of reachable) {
            for (const i of [k - 1, k + 1, k - d.width, k + d.width]) if (grid[i]) reachable.add(i);
          }
          expect(reachable.size).toBe(grid.reduce((a, b) => a + b, 0));
          const occupied = new Set<number>(room.gates.map((g) => g.tiles[0].y * d.width + g.tiles[0].x));
          for (const p of [...room.enemySpawns, ...room.trapPlates, ...room.props]) {
            const i = p.y * d.width + p.x;
            expect(occupied.has(i)).toBe(false);
            occupied.add(i);
            if (!d.solids?.has(i)) expect(reachable.has(i)).toBe(true);
          }
          for (const x of [8, 13, 18]) expect(reachable.has(6 * d.width + x)).toBe(true);
          if (node.type === 'combat') expect(room.enemySpawns.length).toBeGreaterThan(0);
        }
      }
    }
    expect(layouts.size).toBe(6);
  }
}, 30000);

test('three slots swap without duplication and migrate from v2', () => {
  const r = new RunState(4);
  r.path = [0, 0, 1];
  expect(equip(r, 'drain', 1)).toBe(false);
  expect(learn(r, 'drain')).toBe(true);
  expect(equip(r, 'drain', 1)).toBe(true);
  expect(equip(r, 'drain', 0)).toBe(true);
  expect(r.slots).toEqual(['drain', 'fireball', 'bolt']);
  expect(equip(r, 'bolt', 3)).toBe(false);
  const raw = r.toSave();
  expect(RunState.fromSave(parseSave(JSON.stringify(raw))!).toSave()).toEqual(raw);
  for (const invalid of [
    { slots: ['drain', 'drain', 'bolt'] },
    { slots: ['rift', 'fireball', 'bolt'] },
    { ranks: { bolt: 4 } },
    { path: [1] },
  ])
    expect(parseSave(JSON.stringify({ ...raw, ...invalid }))).toBeNull();
  const old = RunState.fromSave(parseSave(JSON.stringify({ ...raw, version: 2 }))!);
  expect(old.slots).toEqual(['fireball', 'frost', 'bolt']);
  expect(old.ranks.whirl).toBe(1);
  expect(old.path).toEqual([0]);
});
test('guaranteed first discovery, ranks cap, exhausted pools and seeded drops', () => {
  const r = new RunState(45);
  r.path = [0, 0];
  const choices = draft(r, new Rng(0), false);
  expect(choices).toHaveLength(3);
  for (const choice of choices) expect(r.slots.some((id) => choice.id === 'spell-' + id)).toBe(false);
  for (const id of spellIds) {
    if (!r.ranks[id]) learn(r, id);
    const base = spellInfo(r, id);
    learn(r, id);
    expect(spellInfo(r, id).damage).toBeGreaterThan(base.damage);
    learn(r, id);
    expect(learn(r, id)).toBe(false);
  }
  expect(draft(r, new Rng(0), true).every((c) => c.kind === 'build')).toBe(true);
  const draws = (hp: number) => {
    const rng = new Rng(13);
    return Array.from({ length: 1000 }, () => rollDrop(rng, 2, false, hp, 1));
  };
  expect(draws(1)).toEqual(draws(1));
  expect(draws(0.1).filter((x) => x === 'heart').length).toBeGreaterThan(draws(1).filter((x) => x === 'heart').length);
});
test('swept feet stop at cover, slide along it and share navigation', () => {
  const dungeon = generateDungeon(4, 1);
  const world = {
    dungeon,
    walkableAtPx: (x: number, y: number) => x >= 0 && y >= 0 && x < 300 && y < 300 && !(x >= 96 && x < 128 && y < 192),
  };
  const pos = moveGrid(world, 45, 64, 215, 65, 11, 7);
  expect(pos.x).toBeLessThan(86);
  expect(pos.y).toBeCloseTo(129);
  const ai = new EncounterState();
  expect(ai.steer(world, 0, 80, 80, 150, 80).y).toBeGreaterThan(80);
  expect(ai.reserve(0, 500)).toBe(true);
  expect(ai.reserve(10, 500)).toBe(false);
  expect(ai.reserve(500, 500)).toBe(true);
});
