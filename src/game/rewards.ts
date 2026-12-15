import type { Rng } from './rng';
import type { PickupKind } from './entities/objects';
import type { RunState } from './run';
import { spellOffers } from './spells';
import { RELICS } from './config';
import type { ChamberChoice } from './types';

export function rollDrop(rng: Rng, floor: number, elite: boolean, health: number, mana: number): PickupKind | null {
  const table: { kind: PickupKind | null; weight: number }[] = elite
    ? [
        { kind: 'potion-h', weight: health < 0.4 ? 65 : 35 },
        { kind: 'potion-m', weight: mana < 0.3 ? 45 : 20 },
        { kind: 'gem', weight: 30 },
      ]
    : [
        { kind: null, weight: 67 - floor * 2 },
        { kind: 'heart', weight: health < 0.4 ? 34 : 11 },
        { kind: 'mana', weight: mana < 0.3 ? 26 : 10 },
        { kind: 'potion-h', weight: 4 },
        { kind: 'soul', weight: 2 + floor },
      ];
  return rng.weighted(table).kind;
}
export function draft(run: RunState, rng: Rng, champion: boolean) {
  const first = run.floor === 1 && run.stage === 1;
  const choices = spellOffers(run, rng, first);
  if (champion || !choices.length) {
    const pool = rng.shuffle(RELICS.filter((r) => !run.relics.some((a) => a.id === r.id)));
    if (champion) choices.splice(2);
    for (const relic of pool.slice(0, 3 - choices.length)) {
      choices.push({
        kind: 'build',
        id: 'relic-' + relic.id,
        name: relic.name,
        desc: relic.desc,
        icon: relic.icon,
        preview: 'Permanent for this run',
      });
    }
  }
  if (!choices.length)
    choices.push({
      id: 'fallback-vigor',
      kind: 'recovery',
      name: 'Last Rites',
      desc: 'The dark mends you.',
      icon: '/assets/icons/health_potion.png',
      preview: 'Restore 25% health',
    } satisfies ChamberChoice);
  return choices;
}
