import { expect, test } from 'bun:test';
import { cast } from '../src/game/casting';
import type { GameContext, ProjectileSpawn } from '../src/game/ctx';
import { RunState } from '../src/game/run';
import { spellInfo, type SpellId } from '../src/game/spells';

// Drive the actual release and delayed pulses without a Phaser renderer.
function simulate(id: SpellId, charged: boolean, rank = 1, wall = false) {
  const run = new RunState(810);
  run.ranks[id] = rank;
  run.stats.critChance = 0;
  const shots: ProjectileSpawn[] = [];
  const timers: { ms: number; fire: () => void }[] = [];
  let healing = 0;
  const enemies = [88, 110, 125].map((x) => ({
    x,
    y: 48,
    radius: 8,
    alive: true,
    activated: true,
    hits: [] as number[],
    freeze: 0,
    burn: 0,
    takeDamage(v: number) {
      this.hits.push(v);
    },
    applySlow() {},
    applyStun(v: number) {
      this.freeze = v;
    },
    applyBurn(v: number) {
      this.burn = v;
    },
    quenchBurn() {
      return 0;
    },
    setPos(x: number) {
      this.x = x;
    },
  }));
  const ctx = {
    run,
    enemies,
    player: {
      x: 48,
      y: 48,
      aimX: 90,
      aimY: 48,
      aimAngle: 0,
      mana: 0,
      heal(amount: number) {
        healing += amount;
      },
    },
    time: {
      delayedCall(ms: number, fire: () => void) {
        timers.push({ ms, fire });
      },
    },
    spawnProjectile(shot: ProjectileSpawn) {
      shots.push(shot);
    },
    walkableAtPx(x: number) {
      return !wall || x < 64 || x >= 96;
    },
    fx: { spawn() {}, spawnGround() {} },
    play() {},
  };
  cast(ctx as unknown as GameContext, spellInfo(run, id), charged, () => {});
  for (const timer of timers.sort((a, b) => a.ms - b.ms)) timer.fire();
  return { enemies, shots, healing };
}

test('charged projectiles gain splash, burn and piercing without changing a tap', () => {
  const regular = simulate('fireball', false).shots;
  const empowered = simulate('fireball', true, 3).shots;
  expect(regular).toHaveLength(1);
  expect(regular[0].burn).toBeUndefined();
  expect(empowered).toHaveLength(2);
  expect(empowered[0].burn?.dps).toBeGreaterThan(0);
  expect(empowered[0].splashRadius!).toBeGreaterThan(regular[0].splashRadius!);
  expect(simulate('bolt', false).shots[0].pierce).toBe(0);
  const volley = simulate('bolt', true, 3).shots;
  expect(volley).toHaveLength(2);
  expect(volley[0].pierce).toBe(3);
});
test('mastered spells apply distinct pulses, status effects and bounded healing', () => {
  const frost = simulate('frost', true, 3).enemies[0];
  expect(frost.freeze).toBeGreaterThan(0);
  expect(frost.hits).toHaveLength(2);
  expect(simulate('spikes', true, 3).enemies[0].hits).toHaveLength(2);
  expect(simulate('whirl', true, 3).enemies[0].hits).toHaveLength(3);
  const sigil = simulate('sigil', true, 3).enemies[0];
  expect(sigil.hits).toHaveLength(3);
  expect(sigil.burn).toBeGreaterThan(0);
  const rift = simulate('rift', true, 3).enemies[2];
  expect(rift.x).toBeLessThan(125);
  expect(rift.freeze).toBeGreaterThan(0);
  expect(simulate('drain', false).healing).toBe(3);
  const chain = simulate('drain', true, 3);
  expect(chain.healing).toBe(18);
  expect(chain.enemies.map((e) => e.hits.length)).toEqual([1, 1, 1]);
});
test('cover blocks ground spells and channeled damage even at full mastery', () => {
  for (const id of ['frost', 'spikes', 'whirl', 'sigil', 'rift', 'drain'] as const) {
    const result = simulate(id, true, 3, true);
    expect(result.enemies.every((e) => !e.hits.length)).toBe(true);
    expect(result.healing).toBe(0);
  }
});
