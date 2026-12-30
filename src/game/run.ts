import type { Bargain } from './shards';
import { spellIds, type SpellLoadout, type SpellId } from './spells';
import { route } from './dungeon/route';
import { Rng } from './rng';
/* Run state (progression, upgrades, relics, boons, pacts, souls, derived
   stats) and helpers the scene/entities use. */
import {
  MAX_FLOOR,
  WEAPONS,
  PLAYER_BASE,
  RELICS,
  UPGRADES,
  xpForLevel,
  BOONS,
  PACT_MAP,
  pactRewardMult,
  type BoonDef,
  type RelicDef,
} from './config';
import { z } from 'zod';
import type { WeaponId, PactId, UpgradeId } from './types';

/** Current checkpoint format version. Version 1 records (the pre-chamber
    format: weapon/boonIds/pacts/souls all optional) are still accepted;
    unknown future versions are rejected instead of half-loaded. */
export const SAVE_VERSION = 4;

export interface DerivedStats {
  maxHp: number;
  maxMana: number;
  moveSpeed: number;
  meleeDamage: number;
  meleeCooldown: number;
  critChance: number;
  critMult: number;
  fireballDamage: number;
  fireballCooldown: number;
  fireballMana: number;
  fireSplashMult: number;
  frostDamage: number;
  frostMana: number;
  frostCooldown: number;
  frostRadius: number;
  boltDamage: number;
  boltMana: number;
  boltCooldown: number;
  boltCount: number;
  boltPierce: number;
  whirlDamage: number;
  whirlMana: number;
  whirlCooldown: number;
  whirlRadius: number;
  dodgeCooldown: number;
  invulnMs: number;
  manaRegen: number;
  healPotionPct: number;
  manaPotionPct: number;
  lifesteal: number;
  armor: number;
  goldMult: number;
  bossDmgMult: number;
  xpMult: number;
  /* boon effects (0 / 1 defaults when unowned) */
  fireBurnDps: number;
  fireExtraProj: number;
  critBlastPct: number;
  lowHpDamageCut: number;
  frostFreezeMs: number;
  frostManaRefund: number;
  dodgeChillMs: number;
  postHitArmor: number;
  postHitArmorMs: number;
  killHeal: number;
  chainLightningPct: number;
  soulMult: number;
}

export interface SaveData {
  bargains?: Bargain[];
  path?: number[];
  slots?: SpellLoadout;
  ranks?: Partial<Record<SpellId, number>>;
  version?: number;
  weapon?: WeaponId;
  seed: number;
  floor: number;
  level: number;
  xp: number;
  gold: number;
  kills: number;
  timeMs: number;
  upgrades: [UpgradeId, number][];
  relicIds: string[];
  boonIds: string[];
  pacts: PactId[];
  souls: number;
  potions: { health: number; mana: number };
  hp: number;
  mana: number;
}

const count = z.number().int().nonnegative();
const spell = z.enum(spellIds);
const saveSchema = z.object({
  bargains: z.array(z.enum(['seal', 'wear', 'legacy'])).max(3).optional(),
  path: z.array(z.number().int().min(0).max(1)).min(1).max(8).optional(),
  slots: z.tuple([spell, spell, spell]).optional(),
  ranks: z
    .object(Object.fromEntries(spellIds.map((id) => [id, z.number().int().min(1).max(3).optional()])))
    .strict()
    .optional(),
  /* absent => version 1 (all newer optional fields defaulted below);
     newer than the current version => refuse rather than misload */
  version: z.number().int().min(1).max(SAVE_VERSION).optional(),
  weapon: z.enum(['sword', 'knife', 'cleaver']).default('sword'),
  seed: z.number().int(),
  floor: count.min(1).max(MAX_FLOOR),
  level: count.min(1),
  xp: count,
  gold: count,
  kills: count,
  timeMs: z.number().nonnegative(),
  upgrades: z
    .array(z.tuple([z.custom<UpgradeId>((id) => UPGRADES.some((u) => u.id === id)), count]))
    .refine((entries) => entries.every(([id, n]) => n <= UPGRADES.find((u) => u.id === id)!.maxStacks)),
  relicIds: z.array(z.string()),
  boonIds: z.array(z.string()).default([]),
  pacts: z
    .array(z.custom<PactId>((id) => typeof id === 'string' && Object.hasOwn(PACT_MAP, id)))
    .default([])
    .transform((ids) => [...new Set(ids)]),
  souls: count.default(0),
  potions: z.object({ health: count, mana: count }),
  hp: z.number().positive(),
  mana: z.number().nonnegative(),
});

export function parseSave(raw: string): SaveData | null {
  try {
    const result = saveSchema.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const data: SaveData = result.data;
    if (data.version === 3 || data.version === 4) {
      const rows = route(data.seed, data.floor);
      if (
        !data.path ||
        (data.version === 4 && data.bargains?.length !== data.floor - 1 + Number(data.path.length === 8)) ||
        !data.path.every((b, i) => rows[i]?.[b]) ||
        !data.slots ||
        new Set(data.slots).size !== 3 ||
        !data.slots.every((id) => data.ranks?.[id]) ||
        !spellIds.slice(0, 3).every((id) => data.ranks?.[id])
      )
        return null;
    }
    return data;
  } catch {
    return null;
  }
}

export class RunState {
  bargains: Bargain[] = [];
  path = [0];
  slots: SpellLoadout = ['fireball', 'frost', 'bolt'];
  ranks: Partial<Record<SpellId, number>> = { fireball: 1, frost: 1, bolt: 1 };
  get stage() {
    return this.path.length - 1;
  }
  get branch() {
    return this.path[this.stage];
  }
  seed: number;
  floor = 1;
  level = 1;
  xp = 0;
  xpNeed = xpForLevel(1);
  gold = 0;
  kills = 0;
  timeMs = 0;
  pendingLevelUps = 0;
  upgrades = new Map<UpgradeId, number>();
  relics: RelicDef[] = [];
  boons: BoonDef[] = [];
  pacts: PactId[] = [];
  souls = 0;
  potions = { health: 1, mana: 1 };
  hp = PLAYER_BASE.maxHp;
  mana = PLAYER_BASE.maxMana;
  stats: DerivedStats;

  constructor(
    seed: number,
    pacts: PactId[] = [],
    readonly weapon: WeaponId = 'sword',
  ) {
    this.seed = seed;
    this.pacts = pacts.slice();
    this.stats = computeStats(this);
    this.hp = this.stats.maxHp;
    this.mana = this.stats.maxMana;
  }

  stacks(id: UpgradeId): number {
    return this.upgrades.get(id) ?? 0;
  }

  hasPact(id: PactId): boolean {
    return this.pacts.includes(id);
  }

  hasBoon(id: string): boolean {
    return this.boons.some((b) => b.id === id);
  }

  /** Combined pact effect multiplier helpers (1 when no pacts apply). */
  pactMult(key: 'enemyHpMult' | 'enemyDmgMult' | 'enemySpeedMult' | 'goldMult' | 'healMult' | 'playerHpMult'): number {
    let mult = 1;
    for (const id of this.pacts) {
      const eff = PACT_MAP[id]?.effect;
      if (eff && eff[key] !== undefined) mult *= eff[key] as number;
    }
    return mult;
  }

  get bossFury(): boolean {
    return this.pacts.includes('fury');
  }

  /** Souls earned so far (elites/champions/bosses drop soul pickups). */
  get shardReward(): number {
    const base = this.souls + this.floor * 3 + Math.floor(this.kills / 4);
    return Math.round(base * pactRewardMult(this.pacts));
  }

  addUpgrade(id: UpgradeId): void {
    const definition = UPGRADES.find((u) => u.id === id);
    if (!definition || this.stacks(id) >= definition.maxStacks) return;
    this.upgrades.set(id, this.stacks(id) + 1);
    this.stats = computeStats(this);
    if (id === 'maxhp') this.hp = Math.min(this.stats.maxHp, this.hp + 20);
    if (id === 'maxMana') this.mana = Math.min(this.stats.maxMana, this.mana + 20);
  }

  addRelic(id: string): RelicDef | null {
    const owned = this.relics.some((r) => r.id === id);
    if (owned) return null;
    const def = RELICS.find((r) => r.id === id);
    if (!def) return null;
    this.relics.push(def);
    this.stats = computeStats(this);
    return def;
  }

  /** Boons stack by upgrading rarity-of-effect: owning the same boon again is
      refused by the offering pools; returns the boon when acquired. */
  addBoon(id: string): BoonDef | null {
    const owned = this.boons.some((b) => b.id === id);
    if (owned) return null;
    const def = BOONS.find((b) => b.id === id);
    if (!def) return null;
    this.boons.push(def);
    this.stats = computeStats(this);
    return def;
  }

  addXp(amount: number): void {
    this.xp += Math.round(amount * this.stats.xpMult);
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level++;
      this.xpNeed = xpForLevel(this.level);
      this.pendingLevelUps++;
    }
  }

  toSave(): SaveData {
    return {
      version: SAVE_VERSION,
      bargains: this.bargains.slice(),
      path: [...this.path],
      slots: [...this.slots],
      ranks: { ...this.ranks },
      weapon: this.weapon,
      seed: this.seed,
      floor: this.floor,
      level: this.level,
      xp: this.xp,
      gold: this.gold,
      kills: this.kills,
      timeMs: this.timeMs,
      upgrades: Array.from(this.upgrades.entries()),
      relicIds: this.relics.map((r) => r.id),
      boonIds: this.boons.map((b) => b.id),
      pacts: this.pacts.slice(),
      souls: this.souls,
      potions: { ...this.potions },
      hp: this.hp,
      mana: this.mana,
    };
  }

  static fromSave(data: SaveData): RunState {
    const run = new RunState(data.seed, data.pacts ?? [], data.weapon);
    run.floor = data.floor;
    if ((data.version === 3 || data.version === 4) && data.slots && data.ranks && data.path) {
      run.path = [...data.path];
      run.slots = [...data.slots];
      run.ranks = { ...data.ranks };
    } else run.ranks.whirl = 1;
    run.bargains = data.version === 4 && data.bargains ? data.bargains.slice()
      : Array.from({ length: data.floor - 1 + Number(run.path.length === 8) }, () => 'legacy' as const);
    run.level = data.level;
    run.xp = data.xp;
    run.xpNeed = xpForLevel(run.level);
    run.gold = data.gold;
    run.kills = data.kills;
    run.timeMs = data.timeMs;
    run.upgrades = new Map(data.upgrades);
    for (const id of data.relicIds) run.addRelic(id);
    for (const id of data.boonIds ?? []) run.addBoon(id);
    run.souls = data.souls ?? 0;
    run.potions = { ...data.potions };
    run.stats = computeStats(run);
    run.hp = Math.min(data.hp, run.stats.maxHp);
    run.mana = Math.min(data.mana, run.stats.maxMana);
    return run;
  }
}

function computeStats(run: RunState): DerivedStats {
  const s = run.stacks.bind(run);
  const goldMult = run.relics.reduce((acc, r) => acc * (r.effect.goldMult ?? 1), 1) * run.pactMult('goldMult');
  const bossDmgMult = run.relics.reduce((acc, r) => acc * (r.effect.bossDmgMult ?? 1), 1);
  const xpMult = run.relics.reduce((acc, r) => acc * (r.effect.xpMult ?? 1), 1);
  const hpMult = run.relics.reduce((acc, r) => acc * (r.effect.hpMult ?? 1), 1) * run.pactMult('playerHpMult');
  const healMult = run.pactMult('healMult');
  const boons = run.boons;
  const boon = (key: keyof BoonDef['effect']): number =>
    boons.reduce((acc, b) => acc + ((b.effect[key] as number | undefined) ?? 0), 0);

  return {
    maxHp: Math.round((PLAYER_BASE.maxHp + 20 * s('maxhp')) * hpMult),
    maxMana: PLAYER_BASE.maxMana + 20 * s('maxMana'),
    moveSpeed: PLAYER_BASE.moveSpeed * (1 + 0.1 * s('moveSpeed')),
    meleeDamage: PLAYER_BASE.meleeDamage * WEAPONS[run.weapon].damage * (1 + 0.15 * s('meleeDmg')),
    meleeCooldown: (PLAYER_BASE.meleeCooldown * WEAPONS[run.weapon].tempo) / (1 + 0.12 * s('atkSpeed')),
    critChance: PLAYER_BASE.critChance + 0.08 * s('crit') + run.relics.reduce((a, r) => a + (r.effect.critAdd ?? 0), 0),
    critMult: PLAYER_BASE.critMult,
    fireballDamage: PLAYER_BASE.fireballDamage * (1 + 0.2 * s('spellDmg')),
    fireballCooldown: PLAYER_BASE.fireballCooldown / (1 + 0.12 * s('atkSpeed') * 0.5),
    fireballMana: PLAYER_BASE.fireballMana,
    /* Cinder Blast lives in the derived pipeline (audit: observable effect) */
    fireSplashMult: 1 + 0.4 * s('fireSplash'),
    frostDamage: PLAYER_BASE.frostDamage * (1 + 0.2 * s('spellDmg')),
    frostMana: PLAYER_BASE.frostMana,
    frostCooldown: PLAYER_BASE.frostCooldown,
    frostRadius: PLAYER_BASE.frostRadius * (1 + 0.25 * s('frostRadius')) * Math.max(1, boon('frostRadiusMult')),
    boltDamage: PLAYER_BASE.boltDamage * (1 + 0.2 * s('spellDmg')) * Math.max(1, boon('boltDmgMult')),
    boltMana: PLAYER_BASE.boltMana,
    boltCooldown: PLAYER_BASE.boltCooldown / (1 + 0.12 * s('atkSpeed') * 0.5),
    boltCount: 1 + s('extraBolt'),
    boltPierce: boon('boltPierce'),
    whirlDamage: PLAYER_BASE.whirlDamage * (1 + 0.15 * s('meleeDmg')),
    whirlMana: PLAYER_BASE.whirlMana,
    whirlCooldown: PLAYER_BASE.whirlCooldown,
    whirlRadius: PLAYER_BASE.whirlRadius,
    dodgeCooldown:
      PLAYER_BASE.dodgeCooldown *
      Math.pow(0.75, s('dodgeCd')) *
      (1 - run.relics.reduce((a, r) => a + (r.effect.dodgeCharge ?? 0), 0)) *
      (boon('dodgeCdMult') > 0 ? boon('dodgeCdMult') : 1),
    invulnMs: PLAYER_BASE.invulnMs,
    manaRegen: PLAYER_BASE.manaRegen + run.relics.reduce((a, r) => a + (r.effect.manaRegenAdd ?? 0), 0),
    healPotionPct: PLAYER_BASE.healPotionPct * (1 + 0.3 * s('healing')) * healMult,
    manaPotionPct: PLAYER_BASE.manaPotionPct,
    lifesteal: 0.06 * s('lifesteal'),
    armor: 2 * s('armor') + run.relics.reduce((a, r) => a + (r.effect.armorAdd ?? 0), 0),
    goldMult,
    bossDmgMult,
    xpMult,
    /* boons */
    fireBurnDps: boon('fireBurnDps'),
    fireExtraProj: boon('fireExtraProj'),
    critBlastPct: boon('critBlastPct'),
    lowHpDamageCut: boon('lowHpDamageCut'),
    frostFreezeMs: boon('frostFreezeMs'),
    frostManaRefund: boon('frostManaRefund'),
    dodgeChillMs: boon('dodgeChillMs'),
    postHitArmor: boon('postHitArmor'),
    postHitArmorMs: boon('postHitArmorMs'),
    killHeal: boon('killHeal'),
    chainLightningPct: boon('chainLightningPct'),
    soulMult: boon('soulMult') > 0 ? boon('soulMult') : 1,
  };
}

/** Upgrade defs left that can still be offered. */
export function availableUpgrades(run: RunState): typeof UPGRADES {
  return UPGRADES.filter((u) => run.stacks(u.id) < u.maxStacks);
}

/** Apply the gold modifiers exactly once to a rolled bounty, then split it
    into piles. Pile values sum to the modified total (remainder is spread
    front-loaded); a modified total below one still pays a single coin.
    Pure math so the economy tests exercise it directly. */
export function splitBounty(base: number, piles: number, goldMult: number): number[] {
  const total = Math.max(1, Math.round(base * goldMult));
  const n = Math.max(1, Math.min(piles, total));
  const values: number[] = [];
  for (let i = 0; i < n; i++) {
    values.push(Math.floor(total / n) + Number(i < total % n));
  }
  return values;
}

/** Boon offering pool: unowned boons, weighted toward one patron per shrine. */
export function boonOffering(run: RunState, patronWeight: import('./types').PatronId, count = 3): BoonDef[] {
  const rng = new Rng(run.seed ^ (run.floor * 719) ^ (run.stage * 1023) ^ run.boons.length);
  const favored = BOONS.filter((b) => b.patron === patronWeight && !run.hasBoon(b.id));
  const rarityWeight = (r: string): number => (r === 'common' ? 5 : r === 'rare' ? 3 : 1);
  const pool: BoonDef[] = [];
  const takeWeighted = (list: BoonDef[]): BoonDef | null => {
    if (list.length === 0) return null;
    const total = list.reduce((a, b) => a + rarityWeight(b.rarity), 0);
    let roll = rng.next() * total;
    for (const b of list) {
      roll -= rarityWeight(b.rarity);
      if (roll <= 0) return b;
    }
    return list[list.length - 1];
  };
  const remaining = () => BOONS.filter((b) => !run.hasBoon(b.id) && !pool.includes(b));
  /* at least one favored option when available */
  if (favored.length > 0) pool.push(takeWeighted(favored)!);
  while (pool.length < count && remaining().length > 0) {
    const rest = remaining();
    const fromFavored = favored.filter((b) => !pool.includes(b));
    /* 65% favored patron fills remaining slots first */
    const list = fromFavored.length > 0 && rng.next() < 0.65 ? fromFavored : rest;
    const pick = takeWeighted(list);
    if (pick) pool.push(pick);
  }
  return pool.slice(0, count);
}
