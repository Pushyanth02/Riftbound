import { Rng, subSeed } from '../rng';
import type { RoomType } from '../types';

export const rewards = {
  start: ['Sanctuary', 'portal'],
  spell: ['Spell', 'tome'],
  gold: ['Gold', 'gold'],
  elite: ['Elite · Spell', 'skull'],
  challenge: ['Trial · Relic', 'relic_shield'],
  trap: ['Traps · Cache', 'chest'],
  shop: ['Merchant', 'shop'],
  rest: ['Healing', 'health_potion'],
  champion: ['Shard bearer', 'shards'],
  boss: ['Crownless King', 'boss'],
  boon: ['Patron', 'arcane'],
} as const;
export type RewardDefinition = keyof typeof rewards;
export interface RouteNode {
  type: RoomType;
  reward: RewardDefinition;
}
export function route(seed: number, floor: number): RouteNode[][] {
  const rng = new Rng(subSeed(seed, floor * 91));
  const fork = (a: RouteNode, b: RouteNode) => rng.shuffle([a, b]);
  const rows: RouteNode[][] = [
    [{ type: 'start', reward: 'start' }],
    [{ type: 'combat', reward: 'spell' }],
    fork({ type: 'combat', reward: 'gold' }, { type: 'combat', reward: 'boon' }),
    fork(
      { type: 'combat', reward: 'elite' },
      rng.chance(0.5) ? { type: 'challenge', reward: 'challenge' } : { type: 'trap', reward: 'trap' },
    ),
    fork({ type: 'combat', reward: 'spell' }, { type: 'combat', reward: 'gold' }),
    fork({ type: 'treasure', reward: 'shop' }, { type: 'rest', reward: 'rest' }),
    [{ type: 'encounter', reward: 'champion' }],
  ];
  if (floor === 3) rows.push([{ type: 'boss', reward: 'boss' }]);
  return rows;
}
