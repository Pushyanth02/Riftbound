import type { RunState } from './run';
import type { ChamberChoice } from './types';
import type { Rng } from './rng';
export const spellIds = ['fireball', 'frost', 'bolt', 'whirl', 'rift', 'spikes', 'drain', 'sigil'] as const;
export type SpellId = (typeof spellIds)[number];
export type SpellLoadout = [SpellId, SpellId, SpellId];
export type CastSlot = 'melee' | 'dodge' | 0 | 1 | 2;
export interface SpellDefinition {
  name: string;
  icon: string;
  desc: string;
  mastery: string;
  damage: number;
  mana: number;
  cooldown: number;
}
export const spells: Record<SpellId, SpellDefinition> = {
  fireball: {
    name: 'Fireball',
    icon: 'fireball',
    desc: 'Explodes on impact. Hold to ignite a wider area.',
    mastery: 'One extra fireball',
    damage: 18,
    mana: 12,
    cooldown: 900,
  },
  frost: {
    name: 'Frost Nova',
    icon: 'frost',
    desc: 'Chills nearby foes. Hold to freeze them.',
    mastery: 'Shatter frozen foes with a second pulse',
    damage: 14,
    mana: 18,
    cooldown: 3200,
  },
  bolt: {
    name: 'Arcane Bolt',
    icon: 'arcane',
    desc: 'Fires a missile. Hold for a piercing volley.',
    mastery: 'Bolts pierce two more targets',
    damage: 9,
    mana: 6,
    cooldown: 650,
  },
  whirl: {
    name: 'Whirlwind',
    icon: 'whirlwind',
    desc: 'Sweeps nearby foes away. Hold for three moving strikes.',
    mastery: 'Double sweep radius',
    damage: 16,
    mana: 14,
    cooldown: 2600,
  },
  rift: {
    name: 'Void Rift',
    icon: 'portal',
    desc: 'Pulls enemies toward the cursor. Hold for an implosion.',
    mastery: 'Stuns enemies caught inside',
    damage: 20,
    mana: 16,
    cooldown: 2300,
  },
  spikes: {
    name: 'Shadow Spikes',
    icon: 'shards',
    desc: 'Pierces a line of ground. Hold to extend the cascade.',
    mastery: 'A second wave returns',
    damage: 18,
    mana: 12,
    cooldown: 1450,
  },
  drain: {
    name: 'Soul Drain',
    icon: 'ghost',
    desc: 'Siphons life from a foe near the cursor. Hold to chain to three.',
    mastery: 'Double healing per target',
    damage: 17,
    mana: 18,
    cooldown: 3800,
  },
  sigil: {
    name: 'Ember Sigil',
    icon: 'gem_red',
    desc: 'Marks a delayed explosion. Hold for three expanding eruptions.',
    mastery: 'Leaves a searing burn',
    damage: 28,
    mana: 20,
    cooldown: 3100,
  },
};
export function spellInfo(run: RunState, id: SpellId) {
  const s = spells[id],
    rank = run.ranks[id] ?? 0;
  const stats = run.stats;
  const damage =
    {
      fireball: stats.fireballDamage,
      frost: stats.frostDamage,
      bolt: stats.boltDamage,
      whirl: stats.whirlDamage,
      rift: 0,
      spikes: 0,
      drain: 0,
      sigil: 0,
    }[id] || s.damage * (1 + 0.2 * run.stacks('spellDmg'));
  const cooldown = id === 'fireball' ? stats.fireballCooldown : id === 'bolt' ? stats.boltCooldown : s.cooldown;
  return {
    ...s,
    id,
    rank,
    damage: Math.round(damage * (rank >= 2 ? 1.35 : 1)),
    cooldown: Math.round(cooldown),
    icon: '/assets/icons/' + s.icon + '.png',
  };
}
export type SpellInfo = ReturnType<typeof spellInfo>;
export function equip(run: RunState, id: SpellId, index: number) {
  if (!Number.isInteger(index) || index < 0 || index > 2 || !run.ranks[id]) return false;
  const old = run.slots.indexOf(id);
  if (old !== -1) run.slots[old] = run.slots[index];
  run.slots[index] = id;
  return true;
}
export function learn(run: RunState, id: SpellId) {
  const current = run.ranks[id] ?? 0;
  if (current >= 3) return false;
  run.ranks[id] = current + 1;
  return true;
}
export function spellOffers(run: RunState, rng: Rng, discover = false): ChamberChoice[] {
  const ids = rng.shuffle(spellIds.filter((id) => (run.ranks[id] ?? 0) < 3 && (!discover || !run.ranks[id])));
  return ids.slice(0, 3).map((id) => {
    const s = spellInfo(run, id);
    return {
      id: 'spell-' + id,
      kind: 'spell',
      name: s.name + ' ' + ['I', 'II', 'III'][s.rank],
      desc: s.desc,
      icon: s.icon,
      preview: [s.damage + ' damage · ' + s.mana + ' mana', '+35% base damage', s.mastery][s.rank],
    };
  });
}
