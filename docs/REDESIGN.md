# RIFTBOUND: CROWNFALL — the v2.0.0 full redesign

This document records the complete redesign of the game design, characters,
enemies, bosses and maps shipped as **Riftbound v2.0.0**. It replaces the
original "Echoes of the Fallen" premise (descend the ruined keep, break the
seal, slay the Fallen Necromancer) with **Crownfall**.

The combat engine (deterministic core, counters, paces, interrupt-safe boss
callbacks, room budgets) is unchanged; every redesign change lives in the
data-driven configuration, the generator's authored templates, and a small
number of engine extensions. Identifiers (`WeaponId`, upgrade/relic/boon/pact
ids) are unchanged so existing v2 saves keep loading.

## The new premise

The rift swallowed the keep of **Vashtamor**, a dead king who refused to stay
buried. His crown shattered into three **Ashen Shards**, and each shard found a
bearer in a lower stratum of the ruin. While the shards are held, the King's
echo re-crowns itself a little more each night. You are a **Riftblade** — bound
to the rift, sworn to carry the shards out before the coronation completes.

Every run is a freshly generated descent through three strata of the sunken
keep: barrow mounds, a drowned cloister, and an obsidian crown spire. Claim the
shards from their bearers, trade with the Tollman, swear Burdens for a richer
harvest of shards, and at the bottom, end the coronation of **Vashtamor, the
Crownless King**.

## Characters — the three Riftblades

The three weapons become three named heroes. Numeric profiles (damage, reach,
tempo, arc) are unchanged — the identity is what is new:

| Hero | Blade | Profile |
|---|---|---|
| **Serra, the Ashen Warden** | Warden Sword | Balanced reach and recovery. The last gate's keeper. |
| **Kael, the Nightblade** | Vigil Knife | Short, quick cuts; more chances to trigger critical effects. |
| **Brann, the Gravebreaker** | Ossuary Cleaver | Wide, heavy swings with a longer recovery. |

Support cast:

- **The Tollman** — the merchant who keeps his promises, now framed as a
  ferryman of the drowned cloister. Same stable offers, reroll stock and
  preview-driven wares.
- **Patrons** — **The Ashen Chorus** (ember), **The Still Water** (frost) and
  **The Hungering Dark** (void) offer the redesigned boon sets.

## Enemies — the new roster (10 kinds)

Six readable behaviors (melee, lunge, ranged, heavy, shielded guard,
interruptible summoner) drive the roster; each kind now has its own name,
stat line and lore. `major` kinds are excluded from elite rolls; `echo`
is the shared summon minion.

| Kind | Name | Sprite | Behavior | Floor | Notes |
|---|---|---|---|---|---|
| `ghoul` | Barrow Ghoul | orc | melee | 1 | The baseline rusher. |
| `hound` | Cinder Hound | bloodmon | lunge | 1, 2 | Charge-dash with a readable windup. |
| `adept` | Sepulchral Adept | demon | ranged | 2 | Shadow-bolt skirmisher. |
| `wretch` | Cloister Wretch | orc | melee | 2 | Faster, lighter rusher. |
| `tideWarden` | Tide Warden | orc | guard | 2 | Shielded counter: frontal 65% damage reduction, bash, exposed flank (+50% taken). |
| `cantor` | Bell Cantor | demon | summoner | 2, 3 | Interruptible cast (2.4 s), room-local summon cap, volley at cap. |
| `colossus` | Charnel Colossus | orc | heavy | 3 | Wide committed slam; major (never an elite). |
| `stalker` | Shard Stalker | bloodmon | lunge | 3 | Quicker lunges, hits harder. |
| `sentinel` | Spire Sentinel | orc | guard | 3 | Tougher guard counter; major. |
| `choir` | Null Choir | demon | ranged | 3 | Faster ranged cadence. |
| `echo` | Sanguine Echo | bloodmon | melee | — | Summon minion for cantors, champions and the King. |

Elite affixes were renamed (the Galedrift / the Bulwark / the Sanguine) with
the same tint/stat multipliers.

## Bosses

### Champions — the shard-bearers

| Floor | Champion | Sprite | Attacks |
|---|---|---|---|
| 1 | **Maugrim, the Graveblind** — *First Bearer of the Ashen Shard* | orc | slam, charge, warcry |
| 2 | **Cethlann of the Drowned Choir** — *Second Bearer of the Ashen Shard* | demon | fan, blink, curse |
| 3 | **Vethris, the Hollow Vessel** — *Last Bearer of the Ashen Shard* | demon | fan, blink, curse, faster cadence |

Each keeps the readable tell / commitment / recovery contract: every delayed
volley and ground hazard still dies with the action that queued it.

### Vashtamor, the Crownless King — the final boss

The Necromancer is replaced by **Vashtamor** ("He Would Be Crowned Again",
demon sprite, scale 1.8, 560 HP). Phase thresholds move to **55% / 25%**, and
every phase now has an authored action set, driven from `BOSS.phasePlan`:

| Phase | Name | Actions |
|---|---|---|
| 1 | The Hollow Court | fan, walk, summon, burst, walk |
| 2 | Rust of Crowns | ring, teleport, fan, spikes, walk, summon, burst |
| 3 | The Riftstorm Coronation (Burdens only) | storm, teleport, ring, spikes, fan, summon |

The new **`ring`** action fires a radial volley with three guaranteed gaps
(nine bolts of twelve, spaced evenly) so safe ground is always a dodge away.
Phase 2 gains `ring` + `teleport` earlier, making the mid-fight more mobile
than the old "fan + spikes" loop. The Fury-equivalent Burden
(*The Third Coronation*) unlocks phase 3 with the orbiting bolt storm.

## Maps — three redesigned strata

| Floor | Stratum | Rooms | Budget | Pool | Ambient |
|---|---|---|---|---|---|
| 1 | **The Embergrave Barrows** | 6–8 | 10 | ghoul 5, hound 3 | motes |
| 2 | **The Drowned Cloister** | 7–9 | 14 | wretch 4, hound 2, adept 3, tideWarden 2, cantor 1 | fog |
| 3 | **The Crownspire Sanctum** | 6–8 | 18 | ghoul 2, stalker 3, choir 4, colossus 2, sentinel 3, cantor 2 | embers |

Authored room templates were rebuilt with barrow/cloister/spire identities
(`mound-pair`, `cairn-stagger`, `wake-pillar`, `bellcote`, `sanctum`,
`trial-ring`, `spike-gallery`, `vault`, `reliquary`). All keep the
reservation contract: gate thresholds, the boss landing and interaction
approach tiles are reserved before dressing. Room-name pools are now per
stratum. The optional routes (timed trial, telegraphed trap chamber, cracked-
wall secret) remain one-per-floor and fail open.

## Game-design systems

- **Burdens (pacts)** — renamed, same effect shapes and reward multipliers:
  Debt of Iron, Tithe of Blood, Hunger's Pace, Gaunt Vow, Bleak Ledger, and
  The Third Coronation (the boss extra phase).
- **Boons** — all thirteen renamed around the three redesigned patrons; ids
  and effect values unchanged (saves keep working).
- **Chamber choices** — recovery / currency / build payoffs re-flavored
  (Still Water's Mercy, Sunken Cache, Last Rites fallback).
- **Objectives** — *Claim the shard · find the way down* on the upper floors,
  *Find the Crownless King* / *End the coronation* on the last.
- **Economy, saves, shop, reroll and XP curve** — untouched (see
  [DEVELOPMENT_STATE.md](DEVELOPMENT_STATE.md) for the delivered QA).

## What intentionally did not change

- The deterministic combat core, its 24 tests, and the gameplay test suite.
- Counter values (guard 65% DR / +50% exposure; chanter 2.4 s interruptible
  cast, room cap 4), room-local budgets (`ROOM_ENEMY_CAP`), and the
  interrupt-safe action sequencing.
- Save schema v2 and all persistent identifiers.

## Verification for this redesign

`bun test`, `bun run lint`, `bun x tsc --noEmit` and `bun run build:pages`
must all pass; the static export was served under `/Riftbound/` and driven
headlessly (menu → burden → run → chamber → champion → death/victory paths).
See CHANGELOG.md for the shipped notes.
