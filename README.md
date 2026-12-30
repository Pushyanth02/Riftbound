<p align="center">
  <img src="docs/assets/banner.svg" alt="RIFTBOUND: Crownfall" width="880" />
</p>

<h3 align="center">A dark-fantasy pixel-art action roguelike that runs entirely in your browser.</h3>

<p align="center">
  <a href="https://pushyanth02.github.io/Riftbound/">Play it now</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#quick-start">Quick Start</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#features">Features</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#controls">Controls</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#burdens-of-the-crown">Burdens</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#project-structure">Structure</a>&nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#documentation">Docs</a>
</p>

<p align="center">
  <a href="https://nextjs.org"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-14161a?style=flat-square&logo=nextdotjs"></a>
  <a href="https://phaser.io"><img alt="Phaser 3.90" src="https://img.shields.io/badge/Phaser-3.90-8b2f8b?style=flat-square&logo=javascript"></a>
  <a href="#"><img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-2f74c0?style=flat-square&logo=typescript&logoColor=white"></a>
  <a href="#"><img alt="React 19" src="https://img.shields.io/badge/React-19-1b2a3a?style=flat-square&logo=react"></a>
  <a href="#"><img alt="Platform" src="https://img.shields.io/badge/platform-web%20browser-3d7a4f?style=flat-square"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-d9ad62?style=flat-square"></a>
  <a href="https://github.com/Pushyanth02/Riftbound/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Pushyanth02/Riftbound/ci.yml?branch=main&style=flat-square&label=ci"></a>
</p>

<p align="center">
  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=Courier+Prime&size=17&duration=2800&pause=900&color=D9AD62&center=true&vCenter=true&width=640&lines=Descend+the+rift-torn+keep+of+a+dead+king...;Claim+the+three+Ashen+Shards+from+their+bearers...;Swear+burdens+for+a+richer+harvest+of+souls...;End+the+coronation+of+the+Crownless+King." alt="Typing animation"></a>
</p>

---

## Crownfall

The rift swallowed the keep of **Vashtamor**, a dead king who refused to stay
buried. His crown shattered into three **Ashen Shards**, and each shard found a
bearer somewhere below. While the shards are held, the King's echo re-crowns
itself a little more each night. You are a **Riftblade** - bound to the rift,
sworn to carry the shards out before the coronation completes.

A full run crosses 22 chambers in three strata. Step into the first portal,
clear the arena, and choose one of three new spells. Once the enemies fall,
open **I**, select a spell from the book, and choose the slot to replace.
Choose the next chamber by walking to a reward-marked portal and pressing
**E**. Hold **Tab** to inspect the route ahead.

![The first arena with sealed gates](docs/assets/screenshots/arena.png)

![Picking a spell after combat](docs/assets/screenshots/discovery.png)

## Features

| System | What you get |
|---|---|
| **Procedural dungeon** | Seeded routes, six combat layouts per stratum, hidden reliquaries, trials, traps, merchants and healing shrines |
| **Combat** | 3-hit melee combo with arc hitboxes, crits, hit-stop, knockback, invulnerable dashes and dash strikes |
| **Rift Thread** | Dash past foes, then align the line with their feet. Cut on the third swing or slow them with an empowered spell. Serra stops one ordinary bolt, Kael can bind after a successful cut, and Brann pulls lighter foes toward the anchor. |
| **Ashen Shards** | At the exit after each champion, seal for up to 15% health or wear a power that also changes the King’s attacks. Hold Tab to see bargains. Read the six accounts in the Witness Ledger across runs. |
| **Riftblades** | Three heroes - Serra the Ashen Warden, Kael the Nightblade, Brann the Gravebreaker - each with its own reach, tempo and crit profile |
| **Spellbook** | Three equipped spells, eight discoveries and three ranks per spell. Fireball, Frost Nova, Arcane Bolt, Whirlwind, Void Rift, Shadow Spikes, Soul Drain and Ember Sigil |
| **Boons** | Patron offerings from The Ashen Chorus, The Still Water and The Hungering Dark in three rarities, offered at boon shrines |
| **Relics & loot** | 15+ relics, gold, souls, potions, chests, and weighted drop tables |
| **Progression** | Level-ups with upgrade drafting, persistent meta shard rewards |
| **Burdens of the Crown** | Six stackable difficulty burdens that raise the danger and the shard harvest |
| **Enemies** | A ten-kind roster across six readable behaviors - rushers, lungers, ranged skirmishers, heavies, shielded guard counters and interruptible summoners |
| **Bosses** | Three shard-bearer champions and Vashtamor, the Crownless King - with a third phase under The Third Coronation |
| **HUD & route map** | Reward previews, current path, boss bars, charge meter and cooldowns |
| **Persistence** | Local chamber-entry checkpoints. Version 3 saves preserve the current room and spellbook. Versions 1 and 2 resume at the saved sanctuary. Previously passed champions grant no retroactive powers |
| **Audio** | Fully synthesized Web Audio soundtrack and SFX - zero audio assets, zero loading |
| **Accessibility** | Reduced-FX mode, adjustable mix, keyboard remap-ready controls, ARIA-labelled UI |
| **QA** | 50 deterministic gameplay/combat tests, CI on every push, F3 combat-timing debug overlay |

## Quick Start

```bash
# install dependencies
bun install

# run the dev server on http://localhost:3000
bun run dev
```

The game lives at `/` - the only route. Use a desktop browser with a keyboard and mouse. The renderer selects Canvas when hardware WebGL is unavailable.

```bash
# production build (standalone server bundle)
bun run build
bun run start

# static export for GitHub Pages (also what CI builds)
bun run build:pages   # emits ./out with the /Riftbound base path

# lint / typecheck / deterministic tests
bun run lint
bun x tsc --noEmit
bun test
```

Every push to `main` runs CI (lint, typecheck, tests, Pages build) and deploys
the static export to [GitHub Pages](https://pushyanth02.github.io/Riftbound/).
To serve a Pages build locally exactly as deployed:

```bash
bun run build:pages
bun scripts/serve-pages.ts 4173   # http://localhost:4173/Riftbound/
```

## Controls

| Input | Action |
|---|---|
| **W A S D** | Move |
| **Mouse** | Aim |
| **Left click** | Melee attack (3-hit combo) |
| **Space** | Dash along movement or aim. Left click during the dash to strike. Travel one tile to anchor a thread for 2.4 seconds |
| **1 / 2 / 3** | Tap to cast an equipped spell. Hold for 650 ms and release for an empowered cast costing 6 extra mana |
| **Right click** | Alternate cast or charge for slot 1 |
| **Third melee swing** | Cut marked enemies. Moving behind cover, going beyond six tiles, or dashing again breaks the old thread |
| **Empowered cast** | Bind marked enemies for 1.2 seconds. Bosses and champions take thread damage instead |
| **Q / F** | Health / mana potion |
| **E** | Interact - chests, shrines, portals, merchant |
| **Tab** (hold) | View the full route |
| **I** | Inspect the inventory and spellbook. Change spells between fights |
| **Esc** | Pause |

## Burdens of the Crown

Sworn before each run, stackable for a richer soul-shard harvest:

| Burden | Shard bonus | Effect |
|---|---|---|
| Debt of Iron | +15% | Enemies endure +35% more punishment |
| Tithe of Blood | +15% | Enemies strike 25% harder |
| Hunger's Pace | +10% | Enemies move 15% faster |
| Gaunt Vow | +20% | You begin with 25% less health |
| Bleak Ledger | +20% | Gold and healing are halved |
| The Third Coronation | +25% | Vashtamor crowns himself in rift-fire: a terrifying third phase |

## Project Structure

```
src/game/              Phaser core - scenes, entities, dungeon, combat, audio
  combat.ts           Pure, deterministic combat core (shared with the tests)
  scenes/              BootScene (asset pipeline) + GameScene (the run)
  entities/            Player, enemies, champions, boss, pickups, props
  dungeon/             Seeded routes, arena templates and baked terrain
  spells.ts            Spell definitions, ranks, offers and equipping
  casting.ts           Charged casts, delayed effects and targeting
  encounter.ts         Navigation and attack timing
  rewards.ts           Drop weighting and chamber choices
src/components/game/   React UI overlays - menu, HUD, modals, end screens
src/lib/gameStore.ts   Zustand store bridging the game event bus to React
src/lib/assetPath.ts   Deployment base-path mapping for public assets
public/assets/         Processed sprites + machine-readable manifests
scripts/               Tests, asset pipeline, Pages build helpers
.github/workflows/     CI + GitHub Pages deploy
docs/                  Design docs, QA reports, performance notes
```

## Architecture

The game renders on a **Phaser 3** WebGL or Canvas surface while every menu and HUD element
is a **React** overlay - the two sides never touch. A typed event bus carries
game state into a Zustand store, and commands flow back the same way:

```
Phaser scene  --(bus.emit)-->  Zustand mirror  --(selectors)-->  React overlays
React UI      --(bus.cmd)---->  GameScene command handler
```

The game layer boots behind a timeout watchdog and a boot-error surface, so an
engine failure degrades to a retry screen instead of an infinite loader.

The same build ships as a standalone server bundle or a fully static export:
public asset URLs resolve through a deployment base path
(`src/lib/assetPath.ts` for the React overlays, the Phaser loader baseURL for
textures and manifests), so the static export works under GitHub Pages'
`/Riftbound` sub-path without a special asset fork.

## Asset Pipeline

The reviewed [Craftpix dungeon pack](https://opengameart.org/content/pixel-art-objects-for-rpg-dungeon-asset-pack) uses the public OGA-BY 3.0 edition. Save its ZIP at `game-assets-raw/craftpix/objects.zip` and run `python3 scripts/asset-tools/craftpix.py` to import the one approved sheet. Without the ZIP this command verifies and reuses the tracked sheet. No member credentials or legacy packs are needed for this operation.


`python3 scripts/asset-tools/build_assets.py` inspects the source sprite packs,
normalizes them into `public/assets/`, and emits manifests
(`effects.json`, `characters.json`, `icons.json`, `asset-manifest.json`) that
drive loading and per-frame animation durations at runtime. Re-run it after
changing the source packs. See [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md)
for attribution.

## Documentation

| Doc | Contents |
|---|---|
| [Redesign record](docs/REDESIGN.md) | The v2.0.0 Crownfall redesign: premise, heroes, roster, bosses, strata |
| [Development roadmap](docs/ROADMAP.md) | Proposed combat, progression, implementation phases and Craftpix integration after v3 |
| [Earlier phases](docs/NEXT_PHASES.md) | Descent and Crownfall milestones and outstanding playtests |
| [Development state](docs/DEVELOPMENT_STATE.md) | Checkpoints: what shipped, how it was verified, what is open |
| [Art direction](docs/ART_DIRECTION.md) | Palette, typography, UI language |
| [Asset licenses](docs/ASSET_LICENSES.md) | Attribution for every shipped sprite pack |
| [Asset manifest](docs/ASSET_MANIFEST.md) | How the pipeline output maps into the game |
| [Performance](docs/PERFORMANCE.md) | Optimization passes, budgets and profiling notes |
| [Quality report](docs/QUALITY_REPORT.md) | QA matrix and known-good scenarios |
| [Implementation status](docs/IMPLEMENTATION_STATUS.md) | Feature checklist |
| [Contributing](CONTRIBUTING.md) | Workflow, conventions, PR checklist |
| [Changelog](CHANGELOG.md) | Release history |

## License

Code is released under the [MIT License](LICENSE). Sprite assets are covered by
their own licenses - see [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md)
before redistributing them.

<p align="center">
  <sub>The dead do not rest here. Neither should you.</sub>
</p>