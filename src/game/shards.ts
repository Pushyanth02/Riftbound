import { BOSS, type BossAction } from './config';

export type Bargain = 'seal' | 'wear' | 'legacy';
export interface ShardPrompt { id: number; floor: number; heal: number }

export const SHARDS = [
  { bearer: 'Maugrim', benefit: 'Cut sends a pulse from the anchor, striking nearby unmarked foes.', attack: 'Charge' },
  { bearer: 'Cethlann', benefit: 'Bind dispels up to three ordinary bolts touching the thread.', attack: 'Split Volley' },
  { bearer: 'Vethris', benefit: 'Draw your thread two tiles farther in the final arena.', attack: 'Dash Echo' },
] as const;

export function kingPlan(phase: number, choices: readonly Bargain[]): BossAction[] {
  return BOSS.phasePlan[phase].map(action => {
    if (phase === 1 && action === 'fan' && choices[0] === 'wear') return 'charge';
    if (phase === 2 && action === 'fan' && choices[1] === 'wear') return 'split';
    if (phase === 2 && action === 'spikes' && choices[2] === 'wear') return 'echo';
    return action;
  });
}
