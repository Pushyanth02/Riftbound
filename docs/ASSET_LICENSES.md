# Asset Licenses and Attribution

The MIT license covers code. Game art retains the individual terms below.

## Packs used

### 1. Tiny RPG Character Asset Pack 01 v2.0 (free) — Zerie
- Source: https://zerie.itch.io/tiny-rpg-character-asset-pack
- Used: Soldier (player Riftblades), Orc (orc-sprite enemies: Barrow Ghoul, Cloister Wretch, Tide Warden, Charnel Colossus, Spire Sentinel, champions, elites)
- Files: `public/assets/characters/player/*`, `public/assets/characters/orc/*`
- License: free pack (no license file shipped); credit appreciated.

### 2. Tiny RPG Character Asset Pack 02 v1.01 (free) — Zerie
- Source: https://zerie.itch.io/tiny-rpg-character-asset-pack-02
- Used: Demon_A (demon-sprite enemies: Sepulchral Adept, Bell Cantor, Null Choir, the shard-bearer champions and Vashtamor), Blood Monster_A (Cinder Hound, Shard Stalker, Sanguine Echo summons)
- Files: `public/assets/characters/demon/*`, `public/assets/characters/bloodmon/*`
- License: free pack (no license file shipped); credit appreciated.

### 3. Epic RPG World Pack — Ancient Ruins (free demo) — Rafael Matos
- Source: https://rafaelmatos.itch.io/epic-rpg-world-pack-free-demo-ancient-ruins-asset-tileset
- Used: Tileset-Terrain2 (floors, moss, rubble decals), wall-8 2-tile-tall set (walls),
  altar, shrine/fountain, golden chalice, ruin structure (props), NPC Merchant,
  atmospheric nature particles
- Files: `public/assets/tilesets/*`, `public/assets/props/*`, `public/assets/characters/merchant/*`
- License: free demo pack; credit appreciated.
- Tile dimensions verified against the shipped Tiled `.tsx` files (32x32,
  36 columns for terrain, 10 columns for walls).

### 4. PVFX Foundry v1.2 — nerijs
- Source: https://nerijs.itch.io/pvfx-foundry
- Used: 46 effect families (melee arcs, projectiles, impacts, explosions,
  shadow/arcane/holy/ice families, ambient loops, UI pickups). Exact per-frame
  durations are read from the shipped export manifests.
- Files: `public/assets/effects/*` (grid sheets), metadata in `public/assets/manifests/effects.json`
- License: **CC0 1.0** for the sprite sheets and manifests (per the pack's
  LICENSE.txt). The dedication does not cover the Pixel VFX Studio software.

### 5. 750 Effect and FX Pixel All Free — BDragon1727
- Source: https://bdragon1727.itch.io/750-effect-and-fx-pixel-all
- Used: 6 strips (fire bloom, flame jets, fire sigil, vortex, fire spiral,
  flame dash) for high-impact moments (elite telegraphs, boss abilities).
- Files: `public/assets/fx/*`
- License: free pack; credit appreciated.

### 6. Raven Fantasy Icons (free) — ClockworkRaven
- Source: https://clockworkraven.itch.io/raven-fantasy-icons
- Used: 26 icons (verified against the 32x32 full spritesheet grid:
  separated files map 1:1 to sheet positions). Ability icons, potion icons,
  relic icons, HUD indicators.
- Files: `public/assets/icons/*`
- License: free pack ("Special Note to the Dev.txt" was empty of license
  terms); credit appreciated.

### 7. Pixel Art Objects for RPG Dungeon Asset Pack — CraftPix.net 2D Game Assets

- [Original OpenGameArt listing](https://opengameart.org/content/pixel-art-objects-for-rpg-dungeon-asset-pack) · [OGA-BY 3.0 license](https://static.opengameart.org/OGA-BY-3.0.txt)
- The file `public/assets/props/craftpix_dungeon.png` is an unchanged copy of `PNG/Other_objects.png` from the public edition. The arena renderer selects, scales and positions standards, trophies and wall decorations, and draws a gold crown on the standards. Credit is also displayed in the game.
- Source archive SHA-256 is pinned in `scripts/asset-tools/craftpix.py`. This grant applies to the linked edition. Membership downloads require their own license review.

## Generated / procedural elements (not art assets)

- **Main menu key art** (`public/assets/menu/keyart.png`): AI-generated via
  the platform's image-generation tool, prompted for the game's art direction.
- **Ground shadow ellipses**: generated at boot via Phaser Graphics.
- **Rift barriers (combat locks)**: drawn with Phaser Graphics.
- **All audio**: original Web Audio API synthesis (no audio files supplied
  with any pack).

## Notes

- Original artist palettes are preserved; per-floor tinting is applied at
  runtime as scene lighting (non-destructive).
- Nearest-neighbor filtering and snapped camera zoom keep pixels crisp.
- Full per-file provenance (source path, dimensions, frame counts, checksums)
  is recorded in `public/assets/manifests/asset-manifest.json`.
