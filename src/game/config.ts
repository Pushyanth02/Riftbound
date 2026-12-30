/* RIFTBOUND: CROWNFALL - centralized, data-driven game configuration.
   v2.0.0 redesign: see docs/REDESIGN.md for the full design record. */
import type { WeaponId, BoonInfo, PactId, PactInfo, RelicInfo, RoomType, UpgradeChoice, UpgradeId } from './types';

/* The three Riftblades. Numeric profiles are unchanged from v1 (combat
   feel + tests); the identity, names and lore are new. */
export const WEAPONS = {
  sword: { name: 'Serra, the Ashen Warden', shards: 0, damage: 1, reach: 1, tempo: 1, arc: 1, desc: 'Keeper of the last gate. Balanced reach and recovery.' },
  knife: { name: 'Kael, the Nightblade', shards: 12, damage: 0.8, reach: 0.8, tempo: 0.72, arc: 0.85, desc: 'Cuts from the dark. Short, quick strokes - more chances to trigger critical effects.' },
  cleaver: { name: 'Brann, the Gravebreaker', shards: 30, damage: 1.45, reach: 1.12, tempo: 1.35, arc: 1.2, desc: 'Breaks barrow-doors and what hides behind them. Wide, heavy swings with a longer recovery.' },
} satisfies Record<WeaponId, { name: string; shards: number; damage: number; reach: number; tempo: number; arc: number; desc: string }>;

export const TILE = 32;
export const ZOOM_MIN = 2;
export const ZOOM_MAX = 3.2;

/* ------------------------------ melee cadence ------------------------------ */

/** Frame-tuned melee timing and hit-area shape (phase-1 tuning surface).
    Durations scale with the weapon tempo; these are the sword baseline.
    The windup is the gap between input and the first damaging frame, the
    active window is how long the arc keeps accepting new targets, and the
    recovery must expire before the next buffered swing can start. */
export const MELEE = {
  windupMs: 55,
  activeMs: 140,
  recoverMs: 75,
  /** forward lunge applied at swing start (px), swings 1-2 and finisher */
  lungePx: 9,
  lungeFinisherPx: 14,
  /** finisher (third combo hit) reach / arc / damage multipliers */
  finisherReachMult: 1.25,
  finisherArcMult: 1.3,
  finisherDamageMult: 1.35,
} as const;

export const PALETTE = {
  ink: 0x140e1d,
  stone: 0x25202f,
  shadow: 0x34243d,
  gold: 0xd9ad62,
  ember: 0xd95252,
  violet: 0x9868e8,
  cyan: 0x65d9d0,
  bone: 0xe8dcc9,
};

/* ------------------------------ player ------------------------------ */

export const PLAYER_BASE = {
  attackBufferMs: 160,
  comboResetMs: 600,
  boltChargeMs: 650,
  boltChargeMana: 6,
  boltChargeDamage: 1.65,
  accelerationMs: 65,
  brakingMs: 45,
  quenchedBurnFraction: 0.5,
  maxHp: 100,
  maxMana: 60,
  moveSpeed: 150, // px/s world space
  meleeDamage: 12,
  meleeCooldown: 355, // ms
  meleeRange: 58, // px from body center
  meleeArcDeg: 100,
  critChance: 0.06,
  critMult: 1.8,
  fireballDamage: 18,
  fireballMana: 12,
  fireballCooldown: 900,
  fireballSpeed: 300,
  frostDamage: 14,
  frostMana: 18,
  frostCooldown: 3200,
  frostRadius: 110,
  frostSlowFactor: 0.45,
  frostSlowMs: 2600,
  boltDamage: 9,
  boltMana: 6,
  boltCooldown: 650,
  boltSpeed: 420,
  whirlDamage: 16,
  whirlMana: 14,
  whirlCooldown: 2600,
  whirlRadius: 92,
  dodgeCooldown: 750,
  dodgeSpeed: 460,
  dodgeMs: 210,
  invulnMs: 650, // post-hit invulnerability
  manaRegen: 2.4, // per second
  healPotionPct: 0.4,
  manaPotionPct: 0.5,
  pickupRadius: 30,
  interactRadius: 64,
};

/* ------------------------------ upgrades ------------------------------ */

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  icon: string;
  maxStacks: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'maxhp', name: 'Oath of Iron', desc: '+20 maximum health, and mend 20.', icon: '/assets/icons/relic_shield.png', maxStacks: 8 },
  { id: 'meleeDmg', name: 'Sharpened Steel', desc: 'Blades bite 15% deeper.', icon: '/assets/icons/melee.png', maxStacks: 8 },
  { id: 'spellDmg', name: 'Deep Focus', desc: 'Spells strike 20% harder.', icon: '/assets/icons/arcane.png', maxStacks: 8 },
  { id: 'atkSpeed', name: 'Swift Blades', desc: 'Attack 12% faster.', icon: '/assets/icons/whirlwind.png', maxStacks: 6 },
  { id: 'crit', name: 'Keen Edge', desc: '+8% chance to strike a critical blow.', icon: '/assets/icons/shards.png', maxStacks: 6 },
  { id: 'moveSpeed', name: 'Fleetfoot', desc: 'Move 10% faster.', icon: '/assets/icons/dodge.png', maxStacks: 5 },
  { id: 'dodgeCd', name: 'Phantom Step', desc: 'Dodge recovers 25% sooner.', icon: '/assets/icons/dodge.png', maxStacks: 4 },
  { id: 'maxMana', name: 'Wellspring', desc: '+20 maximum mana.', icon: '/assets/icons/mana_potion.png', maxStacks: 8 },
  { id: 'fireSplash', name: 'Cinder Blast', desc: 'Fireballs burst wider and burn harder.', icon: '/assets/icons/fireball.png', maxStacks: 4 },
  { id: 'extraBolt', name: 'Splitting Bolt', desc: 'Arcane Bolt looses one additional missile.', icon: '/assets/icons/arcane.png', maxStacks: 3 },
  { id: 'frostRadius', name: 'Frozen Reach', desc: 'Frost Nova spreads 25% wider.', icon: '/assets/icons/frost.png', maxStacks: 4 },
  { id: 'healing', name: 'Mending Rite', desc: 'Potions and shrines heal 30% more.', icon: '/assets/icons/health_potion.png', maxStacks: 4 },
  { id: 'lifesteal', name: 'Sanguine Sigil', desc: 'Melee strikes return 6% of damage as health.', icon: '/assets/icons/gem_red.png', maxStacks: 3 },
  { id: 'armor', name: 'Gravewarden', desc: 'Reduce all damage taken by 2.', icon: '/assets/icons/relic_shield.png', maxStacks: 4 },
];

export function upgradeToChoice(def: UpgradeDef, stacks: number): UpgradeChoice {
  return { id: def.id, name: def.name, desc: def.desc, icon: def.icon, stacks, maxStacks: def.maxStacks };
}

/* ------------------------------ relics ------------------------------ */

export interface RelicDef extends RelicInfo {
  /** gameplay effect keys consumed by the run */
  effect: {
    goldMult?: number;
    bossDmgMult?: number;
    hpMult?: number;
    critAdd?: number;
    dodgeCharge?: number;
    xpMult?: number;
    manaRegenAdd?: number;
    armorAdd?: number;
  };
}

export const RELICS: RelicDef[] = [
  { id: 'grave_bell', name: 'Tollman\u2019s Bell', desc: 'The dead carry more coin. +25% gold.', icon: '/assets/icons/gold.png', effect: { goldMult: 1.25 } },
  { id: 'seal_fragment', name: 'Shard Splinter', desc: 'Cold to the touch. +15% damage against bosses.', icon: '/assets/icons/shards.png', effect: { bossDmgMult: 1.15 } },
  { id: 'cold_iron', name: 'Barrow Iron Charm', desc: 'Old ward against old things. +15% health.', icon: '/assets/icons/relic_shield.png', effect: { hpMult: 1.15 } },
  { id: 'echo_lens', name: 'Null Lens', desc: 'You see the flaw in every guard. +10% critical chance.', icon: '/assets/icons/gem_green.png', effect: { critAdd: 0.1 } },
  { id: 'rift_key', name: 'Rift Key', desc: 'A shortcut through the dark. Dodge recovers 20% faster.', icon: '/assets/icons/key.png', effect: { dodgeCharge: 0.2 } },
  { id: 'silent_tome', name: 'Drowned Tome', desc: 'Its pages turn themselves. +20% experience.', icon: '/assets/icons/tome.png', effect: { xpMult: 1.2 } },
  { id: 'void_sip', name: 'Chalice of the Deep', desc: 'It never runs dry. +1.5 mana per second.', icon: '/assets/icons/chalice.png', effect: { manaRegenAdd: 1.5 } },
  { id: 'bone_ring', name: 'Crown-Bone Ring', desc: 'Grave dirt under the band. Damage taken reduced by 1.', icon: '/assets/icons/ring.png', effect: { armorAdd: 1 } },
];

/* ------------------------------ boons ------------------------------ */

/** Patron boons: themed run modifiers offered at boon shrines.
    Effects are consumed by RunState.computeStats and player hooks. */
export type PatronName = 'The Ashen Chorus' | 'The Still Water' | 'The Hungering Dark';

export interface BoonDef extends BoonInfo {
  effect: {
    /* ember */
    fireBurnDps?: number; // burn damage per second applied by fireballs
    fireExtraProj?: number; // additional fireball per cast
    critBlastPct?: number; // crits detonate an ember burst for this fraction of damage
    lowHpDamageCut?: number; // fraction of damage removed while below 35% health
    /* frost */
    frostFreezeMs?: number; // frost nova stun duration
    frostRadiusMult?: number; // frost nova radius multiplier
    frostManaRefund?: number; // mana refunded per enemy hit by frost nova
    dodgeChillMs?: number; // enemies you dodge past are chilled
    postHitArmor?: number; // temporary armor after taking a hit
    postHitArmorMs?: number;
    /* void */
    killHeal?: number; // health restored on kill
    chainLightningPct?: number; // crits arc to a nearby enemy
    boltPierce?: number; // arcane bolt pierce count
    boltDmgMult?: number; // arcane bolt damage multiplier
    dodgeCdMult?: number; // dodge cooldown multiplier
    soulMult?: number; // souls dropped multiplier
  };
}

export const PATRONS: Record<import('./types').PatronId, { name: PatronName; color: string; icon: string }> = {
  ember: { name: 'The Ashen Chorus', color: '#d95252', icon: '/assets/icons/fireball.png' },
  frost: { name: 'The Still Water', color: '#65d9d0', icon: '/assets/icons/frost.png' },
  void: { name: 'The Hungering Dark', color: '#9868e8', icon: '/assets/icons/arcane.png' },
};

export const BOONS: BoonDef[] = [
  /* -------- the ashen chorus -------- */
  { id: 'ember_burn', patron: 'ember', rarity: 'common', name: 'Stoked Malice', desc: 'Fireballs ignite foes for 8 damage per second. Frost Nova consumes the burn for half its remaining damage.', icon: '/assets/icons/fireball.png', effect: { fireBurnDps: 8 } },
  { id: 'ember_fan', patron: 'ember', rarity: 'rare', name: 'Paired Cinders', desc: 'Each Fireball cast looses one extra searing missile.', icon: '/assets/icons/fireball.png', effect: { fireExtraProj: 1 } },
  { id: 'ember_blast', patron: 'ember', rarity: 'epic', name: 'Chorus Detonation', desc: 'Critical strikes burst into flame, dealing 40% damage to nearby foes.', icon: '/assets/icons/gem_red.png', effect: { critBlastPct: 0.4 } },
  { id: 'ember_skin', patron: 'ember', rarity: 'common', name: 'Ashen Hide', desc: 'While below 35% health, take 15% less damage.', icon: '/assets/icons/relic_shield.png', effect: { lowHpDamageCut: 0.15 } },
  /* -------- the still water -------- */
  { id: 'frost_pin', patron: 'frost', rarity: 'common', name: 'Drowned Grip', desc: 'Frost Nova briefly freezes foes solid.', icon: '/assets/icons/frost.png', effect: { frostFreezeMs: 800 } },
  { id: 'frost_core', patron: 'frost', rarity: 'rare', name: 'Deep Stillness', desc: 'Frost Nova spreads 40% wider and refunds 8 mana per foe struck.', icon: '/assets/icons/frost.png', effect: { frostRadiusMult: 1.4, frostManaRefund: 8 } },
  { id: 'frost_ward', patron: 'frost', rarity: 'rare', name: 'Rime Veil', desc: 'Foes you dodge past are chilled to the bone.', icon: '/assets/icons/dodge.png', effect: { dodgeChillMs: 1600 } },
  { id: 'frost_armor', patron: 'frost', rarity: 'epic', name: 'Glacial Aegis', desc: 'After taking a hit, harden into ice: +4 armor for 3 seconds.', icon: '/assets/icons/relic_shield.png', effect: { postHitArmor: 4, postHitArmorMs: 3000 } },
  /* -------- the hungering dark -------- */
  { id: 'void_leech', patron: 'void', rarity: 'common', name: 'Devouring Current', desc: 'Every foe slain returns 3 health.', icon: '/assets/icons/health_potion.png', effect: { killHeal: 3 } },
  { id: 'void_chain', patron: 'void', rarity: 'rare', name: 'Echoing Arc', desc: 'Critical strikes arc to a nearby foe for 55% damage.', icon: '/assets/icons/arcane.png', effect: { chainLightningPct: 0.55 } },
  { id: 'void_echo', patron: 'void', rarity: 'epic', name: 'Piercing Truth', desc: 'Arcane Bolts pierce through one extra foe and deal 20% more damage.', icon: '/assets/icons/shards.png', effect: { boltPierce: 1, boltDmgMult: 1.2 } },
  { id: 'void_step', patron: 'void', rarity: 'common', name: 'Between Places', desc: 'Dodge recovers 20% sooner.', icon: '/assets/icons/dodge.png', effect: { dodgeCdMult: 0.8 } },
];

/* ------------------------------ pacts ------------------------------ */

export interface PactDef extends PactInfo {
  effect: {
    enemyHpMult?: number;
    enemyDmgMult?: number;
    enemySpeedMult?: number;
    playerHpMult?: number;
    goldMult?: number;
    healMult?: number;
    eliteChanceAdd?: number;
    bossExtraPhase?: boolean;
  };
}

/* Burdens of the Crown: the renamed pact set. Same effect shapes and
   reward multipliers as the v1 pacts (ids unchanged, saves keep loading). */
export const PACTS: PactDef[] = [
  { id: 'hardened', name: 'Debt of Iron', desc: 'Enemies endure +35% more punishment.', rewardMult: 0.15, icon: '/assets/icons/relic_shield.png', effect: { enemyHpMult: 1.35 } },
  { id: 'relentless', name: 'Tithe of Blood', desc: 'Enemies strike 25% harder.', rewardMult: 0.15, icon: '/assets/icons/skull.png', effect: { enemyDmgMult: 1.25 } },
  { id: 'swift', name: "Hunger's Pace", desc: 'Enemies move 15% faster.', rewardMult: 0.1, icon: '/assets/icons/dodge.png', effect: { enemySpeedMult: 1.15 } },
  { id: 'frailty', name: 'Gaunt Vow', desc: 'You begin with 25% less health.', rewardMult: 0.2, icon: '/assets/icons/health_potion.png', effect: { playerHpMult: 0.75 } },
  { id: 'barren', name: 'Bleak Ledger', desc: 'Gold and healing are halved.', rewardMult: 0.2, icon: '/assets/icons/gold.png', effect: { goldMult: 0.5, healMult: 0.5 } },
  { id: 'fury', name: 'The Third Coronation', desc: 'Vashtamor crowns himself in rift-fire: a terrifying third phase.', rewardMult: 0.25, icon: '/assets/icons/boss.png', effect: { bossExtraPhase: true } },
];

export const PACT_MAP: Record<PactId, PactDef> = Object.fromEntries(PACTS.map((p) => [p.id, p])) as Record<PactId, PactDef>;

/** Total soul-shard reward multiplier for the chosen pacts. */
export function pactRewardMult(pacts: PactId[]): number {
  return pacts.reduce((acc, id) => acc + (PACT_MAP[id]?.rewardMult ?? 0), 1);
}

/* ------------------------------ elites ------------------------------ */

export interface EliteDef {
  id: string;
  suffix: string;
  tint: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
}

export const ELITES: EliteDef[] = [
  { id: 'quick', suffix: 'the Galedrift', tint: 0x9fe8d5, hpMult: 1.6, dmgMult: 1.1, speedMult: 1.45 },
  { id: 'armored', suffix: 'the Bulwark', tint: 0xc8b98a, hpMult: 2.3, dmgMult: 1.15, speedMult: 0.85 },
  { id: 'vampiric', suffix: 'the Sanguine', tint: 0xd98a9a, hpMult: 1.7, dmgMult: 1.2, speedMult: 1.05 },
];

/* ------------------------------ champions ------------------------------ */

export interface ChampionDef {
  id: string;
  name: string;
  title: string;
  sprite: 'orc' | 'bloodmon' | 'demon';
  scale: number;
  maxHp: number;
  damage: number;
  speed: number;
  radius: number;
  attacks: ('slam' | 'charge' | 'warcry' | 'fan' | 'blink' | 'curse')[];
  windup: number;
  cooldown: number;
  xp: number;
  gold: [number, number];
  souls: number;
}

/** The shard-bearers: one champion guards an encounter room of each
    stratum, holding one of the three Ashen Shards. */
export const CHAMPIONS: Record<number, ChampionDef> = {
  1: {
    id: 'maugrim', name: 'Maugrim, the Graveblind', title: 'First Bearer of the Ashen Shard',
    sprite: 'orc', scale: 1.55, maxHp: 230, damage: 16, speed: 60, radius: 24,
    attacks: ['slam', 'charge', 'warcry'], windup: 640, cooldown: 1700,
    xp: 55, gold: [26, 40], souls: 4,
  },
  2: {
    id: 'cethlann', name: 'Cethlann of the Drowned Choir', title: 'Second Bearer of the Ashen Shard',
    sprite: 'demon', scale: 1.45, maxHp: 330, damage: 13, speed: 66, radius: 24,
    attacks: ['fan', 'blink', 'curse'], windup: 560, cooldown: 1500,
    xp: 75, gold: [34, 52], souls: 6,
  },
  3: {
    id: 'vethris', name: 'Vethris, the Hollow Vessel', title: 'Last Bearer of the Ashen Shard',
    sprite: 'demon', scale: 1.5, maxHp: 420, damage: 15, speed: 70, radius: 24,
    attacks: ['fan', 'blink', 'curse'], windup: 520, cooldown: 1350,
    xp: 100, gold: [44, 66], souls: 8,
  },
};

/* ------------------------------ enemies ------------------------------ */

/* The Crownfall roster (v2.0.0). Six readable behaviors drive ten kinds
   plus the shared summon minion; `major` kinds never roll elite affixes
   and `summons` picks the minion for the summoner behavior. */
export type EnemyKind =
  | 'ghoul' | 'hound' | 'adept' | 'wretch' | 'tideWarden' | 'cantor'
  | 'colossus' | 'stalker' | 'sentinel' | 'choir' | 'echo';

export interface EnemyDef {
  kind: EnemyKind;
  sprite: 'orc' | 'bloodmon' | 'demon';
  name: string;
  intro: string;
  maxHp: number;
  damage: number;
  speed: number;
  size: number; // body diameter
  scale: number;
  xp: number;
  gold: [number, number];
  behavior: 'melee' | 'lunge' | 'ranged' | 'heavy' | 'guard' | 'summoner';
  attackRange: number;
  attackWindup: number; // ms telegraph
  attackCooldown: number;
  knockbackResist: number; // 0..1
  /** big commitments: never receive an elite affix roll */
  major?: boolean;
  /** summoner behavior: minion kind summoned by a completed cast */
  summons?: EnemyKind;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  ghoul: {
    kind: 'ghoul', sprite: 'orc', name: 'Barrow Ghoul', intro: 'It clawed out of a barrow bed.',
    maxHp: 34, damage: 9, speed: 72, size: 24, scale: 1, xp: 10, gold: [2, 6],
    behavior: 'melee', attackRange: 46, attackWindup: 520, attackCooldown: 1500, knockbackResist: 0.1,
  },
  hound: {
    kind: 'hound', sprite: 'bloodmon', name: 'Cinder Hound', intro: 'Ember-hearted. It hunts by scent.',
    maxHp: 24, damage: 11, speed: 42, size: 24, scale: 1, xp: 9, gold: [2, 5],
    behavior: 'lunge', attackRange: 190, attackWindup: 640, attackCooldown: 2100, knockbackResist: 0,
  },
  adept: {
    kind: 'adept', sprite: 'demon', name: 'Sepulchral Adept', intro: 'Keeper of grave-rites gone wrong.',
    maxHp: 28, damage: 8, speed: 62, size: 24, scale: 1, xp: 13, gold: [3, 8],
    behavior: 'ranged', attackRange: 260, attackWindup: 700, attackCooldown: 1900, knockbackResist: 0.1,
  },
  wretch: {
    kind: 'wretch', sprite: 'orc', name: 'Cloister Wretch', intro: 'Drowned, and still it sweeps the nave.',
    maxHp: 30, damage: 8, speed: 84, size: 24, scale: 0.95, xp: 11, gold: [2, 6],
    behavior: 'melee', attackRange: 44, attackWindup: 460, attackCooldown: 1350, knockbackResist: 0,
  },
  tideWarden: {
    kind: 'tideWarden', sprite: 'orc', name: 'Tide Warden', intro: 'Shield first. Regret later.',
    maxHp: 62, damage: 13, speed: 44, size: 28, scale: 1.2, xp: 22, gold: [6, 12],
    behavior: 'guard', attackRange: 78, attackWindup: 900, attackCooldown: 2600, knockbackResist: 0.45, major: true,
  },
  cantor: {
    kind: 'cantor', sprite: 'demon', name: 'Bell Cantor', intro: 'Its bell tolls more than it should.',
    maxHp: 30, damage: 9, speed: 52, size: 24, scale: 1.05, xp: 16, gold: [4, 9],
    behavior: 'summoner', attackRange: 250, attackWindup: 2400, attackCooldown: 4200, knockbackResist: 0, summons: 'echo',
  },
  colossus: {
    kind: 'colossus', sprite: 'orc', name: 'Charnel Colossus', intro: 'Walled in bone.',
    maxHp: 78, damage: 16, speed: 52, size: 30, scale: 1.3, xp: 30, gold: [8, 16],
    behavior: 'heavy', attackRange: 66, attackWindup: 780, attackCooldown: 2300, knockbackResist: 0.55, major: true,
  },
  stalker: {
    kind: 'stalker', sprite: 'bloodmon', name: 'Shard Stalker', intro: 'It wants what you carry.',
    maxHp: 26, damage: 12, speed: 48, size: 24, scale: 1, xp: 14, gold: [3, 8],
    behavior: 'lunge', attackRange: 200, attackWindup: 580, attackCooldown: 1850, knockbackResist: 0,
  },
  sentinel: {
    kind: 'sentinel', sprite: 'orc', name: 'Spire Sentinel', intro: 'The spire\u2019s last vow.',
    maxHp: 74, damage: 14, speed: 46, size: 28, scale: 1.25, xp: 26, gold: [7, 14],
    behavior: 'guard', attackRange: 84, attackWindup: 860, attackCooldown: 2500, knockbackResist: 0.5, major: true,
  },
  choir: {
    kind: 'choir', sprite: 'demon', name: 'Null Choir', intro: 'A hymn sung through a hole in the world.',
    maxHp: 30, damage: 9, speed: 68, size: 24, scale: 1, xp: 17, gold: [4, 9],
    behavior: 'ranged', attackRange: 280, attackWindup: 620, attackCooldown: 1650, knockbackResist: 0.05,
  },
  echo: {
    kind: 'echo', sprite: 'bloodmon', name: 'Sanguine Echo', intro: 'A memory with teeth.',
    maxHp: 20, damage: 8, speed: 66, size: 22, scale: 0.9, xp: 6, gold: [1, 3],
    behavior: 'melee', attackRange: 42, attackWindup: 480, attackCooldown: 1400, knockbackResist: 0,
  },
};

/* ------------------------------ counters ------------------------------ */

/** Guard counter (Tide Warden / Spire Sentinel): shielded defender whose
    flank opens after a committed bash. */
export const GUARD = {
  /** damage reduction from sources inside the frontal 100-degree arc */
  frontalDR: 0.65,
  /** how long the guard stays exposed after its bash (recovery window) */
  exposedMs: 1500,
  /** bonus damage taken while exposed */
  exposedBonus: 0.5,
  /** bash lunge travel (px) */
  bashDistance: 130,
  /** bash lunge speed (px/s) */
  bashSpeed: 340,
} as const;

/** Summoner counter (Bell Cantor): interruptible cast with a room-local
    summon cap. */
export const CHANTER = {
  /** stagger applied when the cast is interrupted */
  interruptStaggerMs: 620,
  /** retreat distance after an interrupted cast (px) */
  retreatDistance: 110,
  /** room-local cap on living summoned minions */
  roomSummonCap: 4,
  /** minions summoned per completed cast (clamped by the room cap) */
  perCast: 2,
  /** volley loosed instead of a cast while at the summon cap */
  volleyCount: 3,
  volleySpeed: 200,
} as const;

/** Hard cap on living enemies inside any one room (spawn budgets + summons). */
export const ROOM_ENEMY_CAP = 8;

/* ------------------------------ boss ------------------------------ */

/** Vashtamor, the Crownless King. Each phase has an authored action set;
   every delayed volley and ground hazard dies with the action that
   queued it (interrupts, phase changes, death). */
export const BOSS = {
  name: 'Vashtamor, the Crownless King',
  title: 'He Would Be Crowned Again',
  sprite: 'demon',
  scale: 1.8,
  maxHp: 560,
  phase2At: 0.55,
  phase3At: 0.25, // entered under The Third Coronation burden
  contactDamage: 14,
  boltDamage: 10,
  boltSpeed: 170,
  spikeDamage: 16,
  summonKind: 'echo' as EnemyKind,
  summonCount: [2, 3],
  xp: 120,
  gold: [60, 90],
  souls: 20,
  /* authored action queues per phase ('ring' is the new radial volley
     with three guaranteed gaps; 'storm' stays phase-3 exclusive) */
  phasePlan: {
    1: ['fan', 'walk', 'summon', 'burst', 'walk'],
    2: ['ring', 'teleport', 'fan', 'spikes', 'walk', 'summon', 'burst', 'teleport'],
    3: ['storm', 'teleport', 'ring', 'spikes', 'fan', 'storm', 'summon'],
  } as Record<number, BossAction[]>,
  /* ring volley: 12 spokes, 3 evenly-spaced gaps (9 bolts) */
  ringSpokes: 12,
  ringGaps: 3,
} as const;

export type BossAction = 'charge' | 'split' | 'echo' | 'fan' | 'spikes' | 'summon' | 'burst' | 'teleport' | 'walk' | 'storm' | 'ring';

/* ------------------------------ floors ------------------------------ */

export interface FloorTheme {
  name: string;
  roomCount: [number, number];
  enemyBudget: number;
  enemyPool: { kind: EnemyKind; weight: number }[];
  eliteChance: number;
  tint: number; // applied to tile layers
  ambient: 'embers' | 'motes' | 'fog';
}

export const FLOORS: FloorTheme[] = [
  {
    name: 'The Embergrave Barrows',
    roomCount: [6, 8],
    enemyBudget: 10,
    enemyPool: [
      { kind: 'ghoul', weight: 5 },
      { kind: 'hound', weight: 3 },
    ],
    eliteChance: 0.08,
    tint: 0xd9d3c2,
    ambient: 'motes',
  },
  {
    name: 'The Drowned Cloister',
    roomCount: [7, 9],
    enemyBudget: 14,
    enemyPool: [
      { kind: 'wretch', weight: 4 },
      { kind: 'hound', weight: 2 },
      { kind: 'adept', weight: 3 },
      { kind: 'tideWarden', weight: 2 },
      { kind: 'cantor', weight: 1 },
    ],
    eliteChance: 0.14,
    tint: 0xbdb6cf,
    ambient: 'fog',
  },
  {
    name: 'The Crownspire Sanctum',
    roomCount: [6, 8],
    enemyBudget: 18,
    enemyPool: [
      { kind: 'ghoul', weight: 2 },
      { kind: 'stalker', weight: 3 },
      { kind: 'choir', weight: 4 },
      { kind: 'colossus', weight: 2 },
      { kind: 'sentinel', weight: 3 },
      { kind: 'cantor', weight: 2 },
    ],
    eliteChance: 0.2,
    tint: 0xa89cc4,
    ambient: 'embers',
  },
];

export const MAX_FLOOR = 3;

/* ------------------------------ room names ------------------------------ */

/** Room-name pools, authored per stratum so each floor reads as its own
    place (index 0 = floor 1). */
export const FLOOR_ROOM_NAMES: Record<RoomType, string[]>[] = [
  /* floor 1 - The Embergrave Barrows */
  {
    start: ['The First Breach'],
    combat: ['Mound Row', 'The Ash Path', 'Wake Hollow', 'Bone Orchard', 'The Ember Gate', 'Grave-Walk'],
    rest: ['The Keeper\u2019s Vigil', 'Chapel of Ash'],
    treasure: ['Barrow Cache', 'The Locked Cairn', 'Reliquary of Mounds'],
    encounter: ['The Graveblind\u2019s Watch', 'Hollow Cairn'],
    boss: ['Chamber of the Seal'],
    exit: ['The Long Stair'],
    challenge: ['The Hourglass Verdict', 'Trial of the Bell'],
    trap: ['The Grinding Gallery', 'Spikebottom Hollow'],
    secret: ['The Sealed Barrow', 'What the Mounds Kept'],
  },
  /* floor 2 - The Drowned Cloister */
  {
    start: ['The Cold Landing'],
    combat: ['Flooded Nave', 'The Sunk Cloister', 'Refectory Pool', 'Drowned Ambulatory', 'The Tide Stair', 'Cell of Bells'],
    rest: ['The Still Water\u2019s Vigil', 'Shrine of Rungs'],
    treasure: ['Sunken Reliquary', 'The Locked Undercroft', 'Offering Pool'],
    encounter: ['The Choir\u2019s Landing', 'Cethlann\u2019s Alcove'],
    boss: ['Chamber of the Seal'],
    exit: ['The Drowned Stair'],
    challenge: ['The Hourglass Verdict', 'Trial of the Bell'],
    trap: ['The Grinding Gallery', 'Spikebottom Hollow'],
    secret: ['The Sealed Reliquary', 'What the Flood Kept'],
  },
  /* floor 3 - The Crownspire Sanctum */
  {
    start: ['The Black Landing'],
    combat: ['Obsidian Aisle', 'The Shard Walk', 'Vault of Eyes', 'Null Gallery', 'The King\u2019s Approach', 'Coronation Path'],
    rest: ['The Last Vigil', 'Chapel of Null'],
    treasure: ['Crown Reliquary', 'The Locked Spire', 'Vault of the Shards'],
    encounter: ['The Vessel\u2019s Rest', 'Hollowed Sanctum'],
    boss: ['The Coronation Floor'],
    exit: ['The Descent'],
    challenge: ['The Hourglass Verdict', 'Trial of the Bell'],
    trap: ['The Grinding Gallery', 'Spikebottom Hollow'],
    secret: ['The Sealed Reliquary', 'What the Spire Kept'],
  },
];

/** Shared fallback pool for types without a stratum entry. */
export const ROOM_NAMES: Record<RoomType, string[]> = FLOOR_ROOM_NAMES[0];

/* ------------------------------ optional rooms ------------------------------ */

/** Tuning for the authored optional encounters (phase 2). Each one has an
    entry cue, an exit condition, a reward budget and a route around it:
    the main objective never depends on them. */
export const OPTIONAL_ROOMS = {
  /** timed challenge: gate seals, timer starts; clear in time or it fails
      open (no reward, gates release) so the route always continues */
  challenge: {
    timeMs: 32_000,
    /** extra enemies added on top of the room budget */
    extraEnemies: 2,
    /** reward on success: guaranteed relic + this gold + souls */
    rewardGold: [40, 60] as [number, number],
    rewardSouls: 4,
  },
  /** trap chamber: telegraphed floor plates guard a rich chest; no gate
      lock, the player can leave at any time */
  trap: {
    plates: [4, 6] as [number, number],
    /** warning time before the plate fires (telegraph) */
    warnMs: 850,
    /** time the spikes stay out */
    fireMs: 300,
    /** plate cycle cooldown while armed */
    coolMs: 1500,
    plateDamage: 15,
    plateRadius: 34,
    /** guard enemies in the chamber */
    enemies: 1,
  },
  /** secret branch: cracked wall dead-end with a boon shrine + bounty;
    the wall is a map clue from the adjacent room until opened */
  secret: {
    gold: [35, 55] as [number, number],
    souls: 2,
  },
} as const;

/* ------------------------------ shop ------------------------------ */

export const SHOP = {
  /** reroll stock per merchant visit window (resets each floor) */
  maxRerolls: 2,
  /** first reroll price, then +escalation per use */
  rerollBase: 12,
  rerollStep: 8,
} as const;

/* ------------------------------ xp curve ------------------------------ */

export function xpForLevel(level: number): number {
  return Math.round(18 + level * 14 + level * level * 1.6);
}

/* ------------------------------ controls ------------------------------ */

export const CONTROLS: { keys: string; action: string }[] = [
  { keys: 'W A S D', action: 'Move' },
  { keys: 'Mouse', action: 'Aim' },
  { keys: 'Left Click', action: 'Melee attack' },
  { keys: 'Right Click', action: 'Spell slot 1' },
  { keys: 'Space', action: 'Dash · attack during dash to strike' },
  { keys: 'Space', action: 'Draw a thread. Move to line up enemies.' },
  { keys: 'LMB ×3', action: 'Cut all marked foes on swing three' },
  { keys: 'Hold 1/2/3', action: 'Release empowered to bind marked foes' },
  { keys: '1 2 3', action: 'Cast · hold to empower (+6 mana)' },
  { keys: 'Q', action: 'Drink health potion' },
  { keys: 'F', action: 'Drink mana potion' },
  { keys: 'E', action: 'Interact' },
  { keys: 'Tab', action: 'Hold for route map' },
  { keys: 'I', action: 'Spellbook and inventory' },
  { keys: 'Esc', action: 'Pause' },
];
