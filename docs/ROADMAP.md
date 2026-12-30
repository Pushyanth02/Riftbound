# Riftbound development roadmap

**Proposal for the next release after Crownfall 3.0.0** · [Repository baseline](https://github.com/Pushyanth02/Riftbound/tree/eae1669280c75a000f3039eb097a4837c35e65d5) · [Craftpix shortlist](CRAFTPIX_INTAKE.csv)

**Build one playable encounter first.** A dash pins one end of a glowing thread to the floor. Walk to sweep the thread across pursuers, then finish a sword combo to cut them or charge a spell to slow them. Later, every champion offers a power that the final boss can also learn. The player should be able to point to both the line they drew and the choice that made their last fight harder.

Keep the fast room clears, readable attack warnings, branching rewards and story between attempts that make *Hades* and *Hades II* useful references. Develop Riftbound's own combat around positioning, its fiction around a disputed coronation, and its visual identity around the thread, three broken crown teeth and the existing pixel-art keep.

[Combat](#2-combat-prototype) · [Progression](#3-progression-and-story) · [Schedule](#4-delivery-plan) · [Engineering](#5-technical-plan-for-this-repository) · [Craftpix](#6-craftpix-art-plan) · [Release tests](#7-verification-and-release)

## 1. Scope and starting point

The [3.0 changelog](../CHANGELOG.md) and current code take precedence over the earlier [Descent roadmap](NEXT_PHASES.md). Carry forward its outstanding unassisted playtests. The current [route](../src/game/dungeon/route.ts) loads one arena at a time. A full run visits 7 + 7 + 8 nodes across the Embergrave Barrows, Drowned Cloister and Crownspire Sanctum, including sanctuaries and the King.

| Preserve | Add for this release | Defer until the core works |
|---|---|---|
| Three Riftblades, dash strikes, melee combos, eight spells, three equipped slots, ranks, patrons, relics and six Burdens | One thread, two ways to spend it, three hero variations and three shard bargains | More weapons, another spell tier, a fourth stratum |
| Seeded portals, secrets, trials, merchants, three champions and Vashtamor | Three champion lessons, three boss substitutions and a compact record of past decisions | A walkable hub, branching dialogue trees, daily leaderboards |
| Desktop browser, keyboard and mouse, local checkpoints, static Pages export, Canvas fallback | Keyboard-friendly choices, readable reduced-FX thread, tested save migration and selective art upgrades | Accounts, cloud sync, multiplayer, mobile controls, engine migration |

**Planning assumptions.** One full-time gameplay engineer, a half-time pixel artist/technical artist and a quarter-time designer/test lead. Target a 16-week release candidate, with two more weeks held for defects or art rework. Re-estimate after the first floor. The dates and balance values below are targets for validation.

## 2. Combat prototype

### Draw, cut or bind

1. **Draw.** Space starts the existing dodge. Record its starting foot position. When the dash ends, arm a thread if displacement reached 32 px. The other endpoint follows the player's feet for 2.4 seconds, up to 192 px. The next accepted dodge replaces it. A rejected input leaves it alone. Preserve the current left-click dash strike.
2. **Aim by moving.** Highlight active enemies whose collision circle touches a 12 px wide segment. Show a knot over each eligible enemy. The line cannot cross a wall, closed gate or pillar. Break it when sight is lost or range exceeded. Recheck visibility from the nearest point on the line to each target. Only targets touching the line at the instant of release are affected.
3. **Cut.** On the first active frame of melee swing three, snapshot the highlighted targets before knockback. Each takes one extra hit worth 45% of current melee damage. Keep the existing swing and its hit set independent. Apply normal guard and boss rules once. Thread damage cannot crit, refund mana, heal, chain or trigger another thread.
4. **Bind.** Release any fully empowered spell to slow highlighted ordinary foes by 50% for 1.2 seconds. Cast the original spell normally. Champions and bosses instead take one thread hit worth 20% of melee damage, with no interruption. The existing 650 ms charge and six extra mana pay for this choice. A tap, canceled charge or insufficient empowerment mana leaves the thread alone.
5. **Resolve once.** Either successful action consumes the thread even if it misses. Pause freezes its clock. Death, expiry, room clear and teardown erase it. Use scene time and one snapshot per action. Never serialize the active line.

**Example encounter.** In the Barrows, dash past two ghouls toward a pillar. Step sideways until both show knots. Finishing the combo cuts both, even if only the nearest is in sword range. If a hound is about to lunge, hold Frost Nova instead. Its area protects the player while the thread slows the distant ghouls. Ducking behind the pillar breaks the line, so taking cover costs an attack opportunity.

**Teach it through play.** In the first combat room, show “Dash past a foe. Move the line over it. Finish your combo to cut.” After the first cut, show the charge alternative once. Use a narrowing bone-white line with a violet border, visible knots, and distinct snap and binding sounds. Keep enemy windups above the line. Reduced effects retain the shape and remove trailing sparks. The normal door opens even if the player ignores the lesson.

| Hero | Variation after the common prototype passes | Intended decision |
|---|---|---|
| Serra, sword | The first ordinary hostile bullet touching an active thread is stopped. A hollow knot shows that the block is spent. Exclude boss hazards. | Spend the line immediately or hold it across a firing lane. |
| Kael, knife | A successful cut leaves its anchor for one more second. Only Bind can consume this second use. | Stay exposed long enough to follow a quick combo with a charged cast. |
| Brann, cleaver | Cut also pulls ordinary targets up to 32 px toward the anchor using swept collision. Heavy and boss targets resist. | Choose the anchor as a gathering point for the next swing. |

Prototype Serra without the block first. Tune line visibility, timing and reach before increasing damage. Count deliberate uses separately from accidental finishers by asking testers to repeat the move on demand.

## 3. Progression and story

### One bargain per stratum

On leaving a cleared champion arena, show two choices after the existing discovery and optional shrine interactions. **Seal** restores 15% of maximum health, capped at full, and leaves the King's corresponding move unchanged. **Wear** grants the listed effect through the rest of this attempt and lets Vashtamor borrow the champion's attack. Preview both outcomes and the actual healing amount. Confirm once with keyboard or mouse. Cancel returns to the arena. Do not add currency or replace existing champion loot.

| Bearer and lesson | Wear benefit | What Vashtamor learns |
|---|---|---|
| Maugrim charges down a marked lane. Cross behind him and cut during recovery. | Cut emits a second, 40 px pulse at the anchor for 25% melee damage. Exclude enemies already cut. | Replace the first phase-one fan of each cycle with a 900 ms marked charge. Preserve a side exit. |
| Cethlann fans out bolts before moving. Bind pursuers to keep a lane open. | Bind clears up to three ordinary hostile bullets touching the line at release. | Replace the phase-two fan with two offset half-fans sharing a marked safe lane. |
| Vethris marks the previous player position. Leave the anchor there and walk away. | Increase thread range by 64 px for the final arena. | Replace phase-two spikes with a delayed strike along a snapshot of the player's last dash. Fall back to spikes if no dash occurred. |

The third bargain must pay off immediately against the King. Never require a thread to dodge a borrowed attack. Substitute actions in the existing phase plan, retain recovery windows and leave The Third Coronation's extra phase intact. Show worn teeth beside the boss bar. Selecting one in the pause panel explains the attack it enabled.

**Example build.** Brann wears Maugrim's shard, pulls enemies toward the anchor and uses the pulse to catch an adjacent caster. He seals Cethlann's shard for health and wears Vethris's for reach. The King gains the charge and delayed dash strike. His phase-two fan stays familiar. The run summary names those two choices alongside the cause of death.

### What survives death

- **Inside a run** keep the guaranteed first discovery, subsequent spell ranks, upgrades, relics, gold and boons. The three decisions are fixed after departure and reset on death or victory. Display them on the Tab map so players can anticipate the finale.
- **Between runs** preserve the existing soul-shard calculation, Kael at 12 and Brann at 30 cumulative shards. Call the three story items *Ashen Shards* and the permanent total *soul shards* in every new panel. Never deduct one from the other.
- **The Witness Ledger** opens from the main menu. Each distinct bearer/outcome pair reveals one of six short accounts, even after death. For example, a sealed Maugrim remembers evacuating the gatehouse. A worn Maugrim remembers the King's order to lock it. Seeing both unlocks a practice encounter with that bearer and a preview of the borrowed move. Practice grants no loot, shards or records and cannot overwrite a live checkpoint.
- **Longer goal** reveal a short epilogue after all six accounts and one victory. Record a unique set of outcomes and a victory flag locally. Repeated outcomes never duplicate rewards. Keep the basic ending available on the first win.

## 4. Delivery plan

The first four weeks answer whether players can draw and spend a thread deliberately. The next three test whether the boss consequence makes a shard choice interesting. Delay content expansion until both answers are clear.

| Phase | Lead and timing | Playable result | Exit criteria |
|---|---|---|---|
| 0 · Baseline | Engineer + test lead, week 1 | Record three shared seeds, one unassisted descent per hero or a reproducible blocker, plus a Fury attempt. Photograph representative rooms and measure boot and frame times. Artist checks rights and style. | Store the seed, route, hero, Burdens, gear, room time, damage, missed inputs and death cause. Reproduce blockers before tuning. Select one hero, one room and one art candidate. |
| 1 · Combat | Engineer, weeks 2–4 | Serra, one Barrows fight, Cut and Bind, instructions, F3 geometry, sound and reduced effects. Existing art suffices. | At least 4 of 5 new testers can intentionally repeat both actions by the third fight without coaching. No through-wall hits, duplicate effects or lost dash strikes. If missed, simplify the cue and retest. |
| 2 · First playable slice | Engineer + artist, weeks 5–7 | Full first stratum, Maugrim decision, first Ledger entries, one approved Craftpix prop set and a developer shortcut to a test King fight. | Both decisions survive a reload in the next stratum. At least 4 of 5 testers predict the King's change from the preview. Confirm a normal route works without the shortcut. Keep the current art if clearance is pending. |
| 3 · Full run | Engineer + designer, weeks 8–11 | Add hero variations, Cethlann and Vethris lessons, remaining bargains, route and ending summaries. Artist differentiates the most confused enemy pair first. | All eight choice combinations pass with Fury on and off. Each hero completes the full route unassisted. Gaps remain dodgeable at base speed. |
| 4 · Replay and presentation | Designer + artist, weeks 12–13 | Six Ledger accounts, practice mode, epilogue, approved sprite and icon changes, keyboard paths and credits. | Practice leaves saves and rewards untouched. Testers identify shield, summoner and player at game zoom in 9 of 10 shuffled screenshots. No missing assets on Canvas or WebGL. |
| 5 · Release candidate | Engineer + test lead, weeks 14–16 | Balance, migration tests, repeated restarts, Pages deployment rehearsal, release notes and rollback drill. Freeze content. | Meet the release checklist below. Record unresolved low-severity defects. Block release on lost progress, soft locks, inaccessible required choices or unresolved rights for included art. |

**Capacity and cuts.** The schedule assumes about 80 engineering days, 40 art days and 20 design/QA days before contingency. A solo developer covering those roles has roughly 28 full-time person-weeks of work at the same scope, before overhead. If time slips, cut practice mode first, then extra character swaps and the epilogue. Remove only the acceptance checks for those cuts. Keep all three bargains, the six short accounts, save tests, accessibility and licensing checks. If combat repeatedly misses the week-four goal, ship a smaller experimental build for feedback before commissioning more art.

## 5. Technical plan for this repository

Retain the current [package stack](../package.json). Phaser 3.90 handles simulation and WebGL/Canvas rendering. Strict TypeScript 5 keeps combat rules testable without a renderer. Next.js 16, React 19, Tailwind and Zustand already serve menus and HUD at the Pages base path. Keep synthesized Web Audio, Zod-validated local storage, Bun tests and GitHub Actions. Add Python/Pillow tooling for repeatable art conversion and Playwright as a development-only browser check. The game can stay fully static. Prisma generation remains part of current CI.

### Proposed pull requests in dependency order

These are local planning IDs. Each row can become a GitHub issue. Branch from `main` using the [contribution workflow](../CONTRIBUTING.md). Paths below are relative to the repository root. Files labeled **new** are proposed.

| ID | Depends on | Work and verification |
|---|---|---|
| RB-01 | — | Add a baseline table to `docs/QUALITY_REPORT.md` and record browser, hardware and assist settings in `docs/PERFORMANCE.md`. Use the existing `cmdStart(seed, pacts, weapon)` store action in a development harness. Shared seeds reproduce layouts. Crit and blink rolls still use runtime randomness, so compare repeated attempts. |
| RB-02 | RB-01 | **New** `src/game/thread.ts` holds endpoints, lifetime, eligibility and consumption. Use `config.ts`, `combat.ts`, `sight.ts` and `collision.ts` for tuning, timing and obstacles. **New** `scripts/thread.test.ts` checks geometry, replacement and timing at 30, 60 and 144 Hz. |
| RB-03 | RB-02 | Wire accepted dodges, swing-three active start and successful empowered release in `src/game/entities/player.ts`. Resolve once outside the repeated melee hit scan and before base knockback. Keep multi-hit spell pulses in `casting.ts` from retriggering Bind. Use `scenes/game.ts`, `fx.ts` and `audio.ts` for cleanup and feedback. Pass the week-four test. |
| RB-04 | RB-01, parallel with combat | Make `scripts/asset-tools/build_assets.py` portable, add a single-pack import and validate approved output in CI and the deploy job. Compare original manifest hashes and test one prop on both renderers. See section 6. |
| RB-05 | RB-03 | **New** `src/game/shards.ts` defines choices and maps them to boss actions. Extend `run.ts` and the save tests first. In `scenes/game.ts`, intercept the champion exit before `advance()` banks drops or switches state. Commit one answer and resume the same branch exactly once. Test cancel, double-click and stale commands. |
| RB-06 | RB-05 | Type the prompt, answer, HUD and summary in `src/game/types.ts`. Use `bus.ts`, `src/lib/gameStore.ts`, `GameShell.tsx` and a **new** `ShardChoicePanel.tsx` under `src/components/game/`. Record the first two Ledger outcomes. Implement the charge Vashtamor learns from Maugrim in `src/game/entities/enemy.ts`. Validate the first full choice before extending the roster. |
| RB-07 | RB-06 | Extend `config.ts`, `entities/enemy.ts`, `entities/objects.ts` and `entities/player.ts` for the remaining bargains, projectile filtering and hero variations. Integrate the map and `RunSummary.tsx`. Preserve the existing room and route generators. |
| RB-08 | RB-07 | Add **new** `WitnessLedger.tsx` and a separate practice session mode. Implement non-rewarding exit and restart paths. Add keyboard focus return, reduced-motion tests and optional screen-reader prompts. |
| RB-09 | RB-04, RB-07, RB-08 or agreed cuts | Run the browser matrix against `out/`, audit assets, update README controls, changelog, license notes and test results. Attach a short before/after clip to each visual PR. |

### State boundaries and recovery

- Keep combat positions, timers and collision in Phaser. Draw one reusable line and pool knot markers. Extend the existing F3 overlay to show width, blocked sight and the last consumption reason. Emit discrete prompt events through the typed bus. React sends commands via `bus.command(...)`. Keep per-frame geometry out of Zustand.
- Add a three-slot decision record to `RunState` and save version 4. In [run.ts](../src/game/run.ts), both `parseSave` and `RunState.fromSave` currently check for exactly version 3. Update both paths to preserve route, ranks and slots for v3 and v4. Keep the v1/v2 sanctuary fallback. Mark previously passed champions in older saves as neutral with no retroactive rewards. Validate floor and stage against choices, including the final arena. Reject unknown versions safely.
- Keep chamber-entry checkpoints. A reload before departure replays the champion. Once the next chamber checkpoint is written, its choice is final. Derive Ledger discoveries from committed choices on entry and resume. Merge into a separate versioned local record by set union. On storage failure warn that progress is session-only. Preserve existing best, settings and soul-shard keys.
- Use a separate save key for v4 during rollout. Centralize the duplicate save-key logic from `scenes/game.ts` and `src/lib/gameStore.ts` in one storage adapter. Keep an untouched v3 backup and an explicit migration marker so a completed or abandoned run cannot reappear. Rehearse restoring the previous build with the pre-migration backup and explain that v4-only progress cannot resume in v3. Keep practice sessions out of all checkpoint, record and reward writers.

## 6. Craftpix art plan

Use the annual membership to compare related sets in the [full catalog](https://craftpix.net/all-game-assets/). Start with the [RPG Top-Down Pixel Art Assets Collection](https://craftpix.net/sets/rpg-top-down-pixel-art-assets-collection/) and the [Fantasy Pixel Art Icons Collection](https://craftpix.net/sets/fantasy-pixel-art-icons-collection/). Both links come from [Craftpix's public listings](https://opengameart.org/users/craftpixnet). The member catalog and current terms were inaccessible during planning. Pack contents, sizes and distribution rights for member downloads still need verification. Since planning, the first public OpenGameArt sheet has been integrated. See [asset licenses](ASSET_LICENSES.md) for details.

### Acquisition order

Use the [intake register](CRAFTPIX_INTAKE.csv) to track candidates. Blank fields mean unreviewed. Require affirmative clearance for each intended use before marking a row approved. The three linked OpenGameArt editions list **OGA-BY 3.0**. Record and comply with the license of the exact edition used. Do not transfer a public listing's grant to a membership download.

| Order | Candidate and intended use | Acceptance test and fallback |
|---|---|---|
| 1 · Barrows | [Pixel Art Objects for RPG Dungeon Asset Pack](https://opengameart.org/content/pixel-art-objects-for-rpg-dungeon-asset-pack). Try three nonblocking pieces near Maugrim's approach. | Fit the 32 px grid, preserve portal readability and leave the walkable mask identical. Reuse existing ruins if mismatched. |
| 2 · Combat silhouettes | Search the member collection for “top-down pixel shield knight” and “robed caster”. Prioritize distinguishing Tide Warden from Bell Cantor and Cethlann from Vethris. Evaluate [Vampire 4-direction Pixel Sprite](https://opengameart.org/content/vampire-4-direction-pixel-sprite) as a Vethris silhouette study. | Require idle, walk, two attacks, hurt and death before promotion to an enemy. The public listing establishes movement only. If attack frames are absent, use a permitted portrait or keep the existing actor and add a custom crest. |
| 3 · Heroes | Compare sword, knife and heavy axe characters from one member family. All three heroes currently use the player sheet. | Require three readable attack phases and matching foot scale. Retain the original player as fallback. Prefer distinct shoulder, cloak and weapon outlines over palette swaps. |
| 4 · Ledger and UI | Compare [Goblin Loot Icons 32x32 Pixel Art](https://opengameart.org/content/goblin-loot-icons-32x32-pixel-art) with the member icon family for mundane inventory items. | Check against the current Raven icons at game scale. Draw the three shard teeth and thread symbols specifically for Riftbound. Keep existing icons where styles conflict. |

### Rights, conversion and publication

1. **Clear each use.** Record exact URL, creator, edition, membership download date, license text, proof of entitlement, allowed edits, team access, credit requirements, post-expiry use and allowed distribution. Keep receipts and archives private. Check the terms for commercial releases, public repository copies and individually accessible PNGs on Pages separately. The repository's MIT code license does not cover third-party art.
2. **Separate source and output.** Use the already ignored `game-assets-raw/craftpix/<pack-id>/` on an authorized machine. Keep layered files, ZIPs, account data and full pack previews outside Git and build artifacts. If public source redistribution is disallowed but static game delivery is expressly allowed, generate the approved subset in a restricted release job with public placeholders for ordinary builds. If web delivery is unclear, obtain clarification or use a cleared fallback. Atlasing alone grants no rights.
3. **Make the importer portable.** Replace the hard-coded `/home/z/my-project` roots and eager legacy archive reads with repository-relative defaults, explicit input/output paths and per-pack adapters. Stage into a temporary output tree. Merge by stable key, fail on collisions and confirm unchanged legacy hashes. A new import must work without the old source archives. Commit only allowed generated outputs and non-sensitive metadata.
4. **Normalize to the current renderer.** Inspect a contact sheet at actual zoom. Use transparent PNG, nearest-neighbor filtering, integer offsets, a 32 px tile grid and 32 px icons. Match the existing 100 × 100 combat frames by padding around the feet, with origin (0.5, 0.62) and the player's 22 × 14 px collision footprint unchanged. Avoid stretching art. Test left/right mirroring before adding four-direction logic. Align visible impact frames with the existing hit windows. Retain the [art palette](ART_DIRECTION.md) and reserve red for danger.
5. **Connect the runtime.** Extend [assets.ts](../src/game/assets.ts) keys, animation lists and validation alongside `characters.json`, `effects.json`, `icons.json` and `asset-manifest.json`. Props currently use explicit loader calls and placement code. Update those bindings too. Replace hard-coded `player_*` animation names with a weapon-to-sprite lookup and extend the enemy sprite unions. Use Phaser's base URL and React's `assetPath()`. Keep the thread procedural so the line and collision always agree.
6. **Audit before publishing.** Compare staged dimensions, frame counts, pivots, checksums and license records. Inspect both Git changes and the generated `out/` tree against an allowlist. Update [asset licenses](ASSET_LICENSES.md), [manifest notes](ASSET_MANIFEST.md) and `CreditsPanel.tsx` with creator, source, license link and modifications. Run the check before artifact upload in [deploy-pages.yml](../.github/workflows/deploy-pages.yml) as well as [CI](../.github/workflows/ci.yml). The workflows run independently on pushes to main.

**Measured starting point.** At the baseline commit, `public/assets/` contains 117 files totaling 2,595,157 bytes before network compression. The 112 manifest entries match their recorded dimensions and checksum prefixes. Menu key art is a separate PNG. Measure browser transfer size separately. Target at most 500 KiB of additional cold-load transfers for the first slice. Measure in the browser with cache disabled. Trim unused frames before considering streamed asset loads.

## 7. Verification and release

Reproduce the existing CI order from the repository root with Bun and Node 20+.

```sh
bun install --frozen-lockfile
bun run db:generate
bun run lint
bun test scripts/
bun run build:pages
bun x tsc --noEmit
bun scripts/serve-pages.ts 4173
```

Check the export at `http://localhost:4173/Riftbound/`. The last command starts the local server. Use `bun run dev` for the root-path development build. The following checks are proposed release criteria.

| Area | Evidence required |
|---|---|
| Rules and routing | Retain the 1,000-seed-per-stratum sweep in `scripts/overhaul.test.ts`. Exercise diagonal corners, temporary seals, overlapping enemies, a dash into a wall, simultaneous expiry and release, interrupted charges, pause, death and restarts. Verify the same target set at the three test frame rates for identical sampled positions. |
| Boss and saves | Cover 3 heroes × 8 bargain combinations × 2 Fury settings in 48 scripted fixtures. Assert phase plans, safe gaps, canceled delayed actions, one final reward and correct v4 resume. Include v1, v2, v3, bad JSON, future versions and storage denied. |
| Human balance | Run one baseline and one candidate attempt per hero for each of five testers, alternating build order. Log room times, thread use, health before each decision, choice and death cause. Review a choice taken over 80% of the time after at least 20 offers for that bearer. Check low-health bias before changing numbers. |
| Accessibility and performance | Test keyboard-only modal use, focus restoration, reduced effects, muted sound, small windows and high contrast. On a recorded reference laptop target p95 frame time ≤20 ms on WebGL and ≤33 ms on Canvas in a 60-second crowded fight. Compare heap after ten restarts. Investigate sustained growth. |
| Deployment | Verify start, fork, discovery, merchant, champion choice, reload, death, win and practice exit in Chromium and Firefox. No console exceptions, missing assets or raw packs in the export. Restore the previous artifact in staging and verify migration recovery. |

**First work session.** Open RB-01 and RB-04 together. Capture the current Serra fight and choose three prop candidates. Then implement the geometry tests for RB-02. The first decision to make after playing is whether moving the line changes where the player stands. If it only adds incidental damage, revise the encounter and feedback before adding more powers.
