import { EncounterState } from '../encounter';
import { route, rewards } from '../dungeon/route';
import { center, exits } from '../dungeon/generator';
import { draft, rollDrop } from '../rewards';
import { equip, learn, spellInfo, spellOffers, spellIds, type CastSlot, type SpellId } from '../spells';
/* GameScene: run lifecycle, floor construction, entity orchestration,
   input, HUD/minimap emission, room locks, boss + champion encounters,
   boon shrines, pacts, souls, optional routes (timed challenge, trap
   chamber, secret branch), chamber rewards, shop rerolls, persistence. */
import * as Phaser from 'phaser';
import { bus } from '../bus';
import {
  BOSS,
  CHAMPIONS,
  FLOORS,
  MAX_FLOOR,
  OPTIONAL_ROOMS,
  PATRONS,
  PLAYER_BASE,
  RELICS,
  ROOM_ENEMY_CAP,
  SHOP,
  TILE,
  UPGRADES,
  type EnemyKind,
  type RelicDef,
} from '../config';
import type {
  BoonChoice,
  BoonInfo,
  ChamberChoice,
  Command,
  HudState,
  PactId,
  PatronId,
  RelicInfo,
  RunStats,
  ShopWare,
  UiState,
  UpgradeChoice,
  WeaponId,
} from '../types';
import { FxSystem } from '../fx';
import { recordLedger } from '../ledger';
import { readCheckpoint, writeCheckpoint } from '../checkpoint';
import type { ShardPrompt } from '../shards';
import { drawThread } from '../threadView';
import { RunState, availableUpgrades, boonOffering, splitBounty } from '../run';
import { Rng, randomSeed } from '../rng';
import { gameAudio } from '../audio';
import { generateDungeon, type Dungeon } from '../dungeon/generator';
import { buildDungeon, type BuiltDungeon } from '../dungeon/builder';
import { gridLineOfSight } from '../sight';
import { Player } from '../entities/player';
import { Boss, Champion, Enemy, type TelegraphDebug } from '../entities/enemy';
import {
  Barrier,
  BoonShrine,
  Chest,
  CrackedWall,
  Merchant,
  Pickup,
  Portal,
  Projectile,
  Shrine,
  TrapPlate,
  type Interactable,
  type PickupKind,
} from '../entities/objects';
import type { GameContext, ProjectileSpawn } from '../ctx';



type SceneState = 'idle' | 'running' | 'paused' | 'transition' | 'over';

/** Concrete payoff preview for a relic offering (shop + chamber rewards). */
function relicPreview(def: RelicDef): string {
  const e = def.effect;
  if (e.goldMult) return `+${Math.round((e.goldMult - 1) * 100)}% gold from all sources`;
  if (e.bossDmgMult) return `+${Math.round((e.bossDmgMult - 1) * 100)}% damage to bosses and champions`;
  if (e.hpMult) return `+${Math.round((e.hpMult - 1) * 100)}% maximum health`;
  if (e.critAdd) return `+${Math.round(e.critAdd * 100)}% critical chance`;
  if (e.dodgeCharge) return `dodge recovers ${Math.round(e.dodgeCharge * 100)}% sooner`;
  if (e.xpMult) return `+${Math.round((e.xpMult - 1) * 100)}% experience`;
  if (e.manaRegenAdd) return `+${e.manaRegenAdd} mana per second`;
  if (e.armorAdd) return `damage taken -${e.armorAdd}`;
  return def.desc;
}

export class GameScene extends Phaser.Scene implements GameContext {
  /* GameContext */
  encounter = new EncounterState();
  private threadFx!: Phaser.GameObjects.Graphics;
  private warnings!: Phaser.GameObjects.Graphics;
  fx!: FxSystem;
  run!: RunState;
  dungeon!: Dungeon;
  player!: Player;
  enemies: Enemy[] = [];
  now = 0;
  private sealedTiles = new Set<number>();
  private debugHitboxes?: Phaser.GameObjects.Graphics;
  reducedFx = false;

  private state: SceneState = 'idle';
  private built: BuiltDungeon | null = null;
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private interactables: Interactable[] = [];
  private barriers: Barrier[] = [];
  private roomBarriers = new Map<number, number[]>();
  private ambientSprites: Phaser.GameObjects.GameObject[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private currentRoomId = -1;
  private hudTimer = 0;
  private pendingClear = -1;
  private clearAt = 0;
  private shardSerial = 0;
  private pendingShard: (ShardPrompt & { branch: number }) | null = null;
  private exitsReady = false;
  private loot = new Rng(1);
  private routeRows: ReturnType<typeof route> = [];
  private upcoming: Dungeon[] = [];
  private occluders: Phaser.GameObjects.Image[] = [];
  private inventoryOpen = false;
  private bossEmitTimer = 0;
  /* HUD payload caches: relics/boons are append-only during a run, so the
     mapped arrays keep a stable identity between 100 ms ticks and React
     rows skip re-rendering unless something was actually gained */
  private hudRelics: RelicInfo[] = [];
  private hudBoons: BoonInfo[] = [];
  private promptText: string | null = null;
  private bossRef: Boss | null = null;
  private championRef: Champion | null = null;
  private bossIntroUntil = 0;
  private toastId = 1;
  private levelupOpen = false;
  private shopWares: ShopWare[] = [];
  private boonOpen = false;
  private pendingBoonChoices: BoonChoice[] | null = null;
  private pendingBoonShrine: BoonShrine | null = null;
  /* chamber-reward choice (phase 4): offered after combat rooms clear */
  private chamberOpen = false;
  private pendingChamber: ChamberChoice[] | null = null;
  private pendingChamberRoom = -1;
  /* timed challenge state: -1 when idle, otherwise the room under trial */
  private challengeRoomId = -1;
  private challengeEndsAt = 0;
  private challengeResolved = false;
  /* trap plates + secret doors of the current floor */
  private trapPlates: TrapPlate[] = [];
  /* shop reroll stock: stable offers until purchased or rerolled */
  private shopRerolls = 0;
  private shopFloor = -1;
  private shopRolled = false;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.fx = new FxSystem(this);
    this.threadFx = this.add.graphics().setDepth(6400);
    this.warnings = this.add.graphics().setDepth(6500);
    this.cameras.main.setBackgroundColor('#0e0a14');

    /* input */
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,SPACE,ONE,TWO,THREE,Q,F,E,I,ESC') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.addCapture(['TAB', 'SPACE', 'ONE', 'TWO', 'THREE']);
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.state !== 'running' || this.now < this.bossIntroUntil) return;
      if (p.leftButtonDown()) this.player.queueMelee();
      else if (p.rightButtonDown()) this.player.beginSpell(0);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.state === 'running' && p.button === 2) this.player.releaseSpell(0);
    });
    const cancel = () => this.player?.cancelCharge();
    this.game.events.on(Phaser.Core.Events.BLUR, cancel);
    this.input.on('pointerupoutside', cancel);
    this.setupKeyEdges();

    /* bus commands from the UI - unsubscribed on shutdown so destroyed
       scenes never receive stale commands (HML safety). The bus is marked
       ready only while this scene can actually receive commands; anything
       emitted earlier was queued and is flushed by markReady(). */
    const offCmd = bus.on('cmd', (cmd: Command) => this.handleCommand(cmd));
    bus.markReady();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, cancel);
      offCmd();
      bus.markUnready();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      offCmd();
      bus.markUnready();
    });

    /* settings applied at boot */
    this.applyInitialSettings();

    /* idle menu backdrop */
    this.spawnIdleBackdrop();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.handleResize, this);
    });

    /* scripted-QA handle (dev only): lets headless browser runs drive the
       scene the same way the checkpoint builds did - controlled positioning,
       damage and state inspection. Stripped from production reasoning by
       NODE_ENV. */
    if (process.env.NODE_ENV === 'development') {
      (window as unknown as Record<string, unknown>).__riftbound = this;
    }
  }

  /* ------------------------------------------------------------------ */
  /* settings                                                            */
  /* ------------------------------------------------------------------ */

  private applyInitialSettings(): void {
    try {
      const raw = window.localStorage.getItem('riftbound.settings');
      if (raw) {
        const s = JSON.parse(raw) as {
          master: number;
          music: number;
          sfx: number;
          screenShake: boolean;
          reducedFx: boolean;
        };
        (this.game as Phaser.Game & { riftShake?: boolean }).riftShake = s.screenShake;
        this.reducedFx = s.reducedFx;
        (this.game as Phaser.Game & { riftReducedFx?: boolean }).riftReducedFx = s.reducedFx;
        gameAudio.setVolumes(s.master, s.music, s.sfx);
      }
    } catch {
      /* defaults */
    }
  }

  /* ------------------------------------------------------------------ */
  /* commands                                                            */
  /* ------------------------------------------------------------------ */

  private handleCommand(cmd: Command): void {
    switch (cmd.type) {
      case 'start':
        this.safeRun(() => this.newRun(cmd.seed ?? randomSeed(), cmd.pacts ?? [], cmd.weapon));
        break;
      case 'continue':
        this.safeRun(() => this.continueRun());
        break;
      case 'restart':
        this.safeRun(() => this.newRun(randomSeed(), this.run?.pacts ?? [], this.run?.weapon));
        break;
      case 'quit':
        this.quitToMenu();
        break;
      case 'pause':
        this.pauseGame();
        break;
      case 'resume':
        this.resumeGame();
        break;
      case 'upgrade':
        this.chooseUpgrade(cmd.index);
        break;
      case 'boon':
        this.chooseBoon(cmd.index);
        break;
      case 'shard': {
        const offer = this.pendingShard;
        if (!offer || this.state !== 'paused' || offer.id !== cmd.id) break;
        this.pendingShard = null;
        this.resumeGame();
        if (cmd.choice === 'cancel') break;
        this.run.bargains.push(cmd.choice);
        if (cmd.choice === 'seal') this.player.heal(offer.heal);
        this.advance(offer.branch);
        break;
      }
      case 'chamber':
        this.chooseChamber(cmd.index);
        break;
      case 'pacts:back':
        this.emitUiState('menu');
        break;
      case 'equip':
        if (this.inventoryOpen && this.state === 'paused' && this.isSafe() && equip(this.run, cmd.id, cmd.index)) {
          this.emitHud();
          this.play('chest');
        }
        break;
      case 'cast':
        this.handleCast(cmd.slot);
        break;
      case 'potion':
        if (this.state === 'running') this.player.usePotion(cmd.kind);
        break;
      case 'settings':
        (this.game as Phaser.Game & { riftShake?: boolean }).riftShake = cmd.settings.screenShake;
        this.reducedFx = cmd.settings.reducedFx;
        (this.game as Phaser.Game & { riftReducedFx?: boolean }).riftReducedFx = cmd.settings.reducedFx;
        gameAudio.setVolumes(cmd.settings.master, cmd.settings.music, cmd.settings.sfx);
        break;
      case 'inventory':
        if (cmd.open && this.state === 'running') {
          this.inventoryOpen = true;
          this.emitHud();
          this.pauseGame('inventory');
        } else if (!cmd.open && this.inventoryOpen) this.resumeGame();
        break;
      case 'shop:buy':
        this.buyWare(cmd.index);
        break;
      case 'shop:reroll':
        this.rerollWares();
        break;
      case 'shop:close':
        bus.emit('shop', null);
        if (this.state === 'paused') this.resumeGame();
        break;
      default:
        break;
    }
  }

  private isSafe() {
    return this.exitsReady && this.pendingClear < 0 && !this.enemies.some((e) => e.alive) && !this.player.dying;
  }
  private handleCast(slot: CastSlot) {
    if (this.state !== 'running' || this.now < this.bossIntroUntil) return;
    if (slot === 'melee') this.player.queueMelee();
    else if (slot === 'dodge') this.player.dodge();
    else {
      this.player.beginSpell(slot);
      this.player.releaseSpell(slot);
    }
  }
  /** Run starters are guarded: a thrown error must kick the UI back to
      the menu instead of leaving it on the loading screen forever. */
  private safeRun(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      console.error('[riftbound] run failed to start', err);
      this.state = 'idle';
      try {
        this.teardownFloor();
        this.spawnIdleBackdrop();
      } catch {
        /* best-effort cleanup */
      }
      this.emitUiState('menu');
      this.toast('The descent failed to begin. Please retry.');
    }
  }

  private setupKeyEdges(): void {
    const kb = this.input.keyboard!;
    if (process.env.NODE_ENV === 'development') {
      kb.on('keydown-F3', () => {
        if (this.debugHitboxes) {
          this.debugHitboxes.destroy();
          this.debugHitboxes = undefined;
        } else {
          this.debugHitboxes = this.add.graphics().setDepth(1e9);
        }
      });
    }
    kb.on('keydown-SPACE', () => {
      if (this.state === 'running' && this.now > this.bossIntroUntil) this.player.dodge();
    });
    ['ONE', 'TWO', 'THREE'].forEach((key, i) => {
      kb.on('keydown-' + key, (event: KeyboardEvent) => {
        if (!event.repeat && this.state === 'running' && this.now >= this.bossIntroUntil) this.player.beginSpell(i);
      });
      kb.on('keyup-' + key, () => {
        if (this.state === 'running') this.player.releaseSpell(i);
      });
    });
    kb.on('keydown-Q', () => {
      if (this.state === 'running') this.player.usePotion('health');
    });
    kb.on('keydown-F', () => {
      if (this.state === 'running') this.player.usePotion('mana');
    });
    kb.on('keydown-E', () => {
      if (this.state === 'running') this.tryInteract();
    });
    kb.on('keydown-I', () => {
      if (this.state === 'running') bus.command({ type: 'inventory', open: true });
      else if (this.state === 'paused') bus.command({ type: 'inventory', open: false });
    });
    kb.on('keydown-ESC', () => {
      if (this.state === 'running') this.pauseGame();
    });
  }

  private pauseGame(uiState: 'paused' | 'levelup' | 'inventory' | 'shop' | 'boon' | 'chamber' | 'shard' = 'paused'): void {
    if (this.state === 'running') {
      this.player.cancelCharge();
      this.state = 'paused';
      this.time.paused = true;
      this.anims.pauseAll();
      this.tweens.pauseAll();
    }
    this.emitUiState(uiState);
    gameAudio.setMusicMode('menu');
  }

  private resumeGame(): void {
    if (this.state !== 'paused') return;
    this.inventoryOpen = false;
    this.state = 'running';
    this.time.paused = false;
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.emitUiState('playing');
    gameAudio.setMusicMode(this.bossRef?.alive || this.championRef?.alive ? 'boss' : 'explore');
  }

  private emitUiState(state: UiState): void {
    bus.emit('ui:state', { state });
  }

  /* ------------------------------------------------------------------ */
  /* run lifecycle                                                       */
  /* ------------------------------------------------------------------ */

  private newRun(seed: number, pacts: PactId[], weapon: WeaponId = 'sword'): void {
    this.run = new RunState(seed, pacts, weapon);
    this.run.potions = { health: 2, mana: 1 };
    this.startFloor(1);
    bus.emit('run:start', { seed, floor: 1 });
    if (pacts.length > 0) {
      this.toast(
        `${pacts.length} oath${pacts.length > 1 ? 's' : ''} sworn — the dark takes notice`,
        '/assets/icons/relic_shield.png',
      );
    }
  }

  private continueRun(): void {
    const data = readCheckpoint();
    if (!data) {
      this.newRun(randomSeed(), []);
      return;
    }
    this.run = RunState.fromSave(data);
    this.startFloor(this.run.floor);
  }

  private startFloor(floor: number, prepared?: Dungeon): void {
    this.state = 'transition';
    this.teardownFloor();
    this.run.floor = floor;
    this.routeRows = route(this.run.seed, floor);
    const stage = this.run.stage;
    this.dungeon = prepared ?? generateDungeon(this.run.seed, floor, { stage, branch: this.run.branch });
    this.loot = new Rng(this.dungeon.seed ^ 991);
    this.encounter = new EncounterState();
    this.upcoming = (this.routeRows[stage + 1] ?? []).map((_, branch) =>
      generateDungeon(this.run.seed, floor, { stage: stage + 1, branch }),
    );
    this.pendingClear = -1;
    this.exitsReady = false;
    this.inventoryOpen = false;
    this.bossIntroUntil = 0;
    this.promptText = null;
    bus.emit('prompt', null);
    this.nearestInteractable = null;
    this.built = buildDungeon(this, this.dungeon);

    /* theme tint on the floor layer for deeper floors */
    const theme = FLOORS[Math.min(floor, FLOORS.length) - 1];
    /* player */
    this.player = new Player(this, this.dungeon.playerSpawn.x, this.dungeon.playerSpawn.y);
    this.player.hp = Math.min(this.run.hp, this.run.stats.maxHp);
    this.player.mana = Math.min(this.run.mana, this.run.stats.maxMana);

    /* optional-route state resets with the floor */
    this.challengeRoomId = -1;
    this.challengeEndsAt = 0;
    this.challengeResolved = false;
    this.trapPlates = [];
    this.shopRerolls = 0;
    this.shopFloor = floor;
    this.shopRolled = false;
    this.chamberOpen = false;
    this.pendingChamber = null;
    this.pendingChamberRoom = -1;

    /* enemies + props + interactables */
    for (const room of this.dungeon.rooms) {
      for (const sp of room.enemySpawns) {
        this.spawnEnemy(sp.kind, (sp.x + 0.5) * TILE, (sp.y + 0.5) * TILE, room.id, sp.elite === true);
      }
      if (room.type === 'boss') {
        /* Vashtamor awaits before his coronation altar */
        const boss = new Boss(this, (room.cx + 0.5) * TILE, (room.y + 5.5) * TILE);
        boss.roomId = room.id;
        this.enemies.push(boss);
      }
      if (room.type === 'encounter') {
        /* a shard-bearer champion guards each stratum's sanctum */
        const cdef = CHAMPIONS[floor];
        if (cdef) {
          const champ = new Champion(this, cdef, (room.cx + 0.5) * TILE, (room.cy + 0.5) * TILE);
          champ.roomId = room.id;
          this.enemies.push(champ);
        }
      }
      for (const prop of room.props) {
        this.placeProp(prop.kind, (prop.x + 0.5) * TILE, (prop.y + 0.5) * TILE, room.id);
      }
      /* trap chamber plates (armed while the player is inside) */
      for (const plate of room.trapPlates) {
        const tp = new TrapPlate(this, (plate.x + 0.5) * TILE, (plate.y + 0.5) * TILE, room.id);
        this.trapPlates.push(tp);
        this.interactables.push(tp);
      }
      /* secret doors: sealed mouths with an interaction cue */
      for (const door of this.dungeon.secretDoors) {
        if (door.fromRoom === room.id && !door.opened) {
          this.interactables.push(new CrackedWall(this, door.id, door.tiles));
        }
      }
      /* barriers per gate, indexed per room */
      const indices: number[] = [];
      for (const gate of room.gates) {
        indices.push(this.barriers.length);
        this.barriers.push(new Barrier(this, gate.tiles));
      }
      this.roomBarriers.set(room.id, indices);
    }
    this.spawnAmbient(theme.ambient);
    this.currentRoomId = -1;

    /* camera */
    const cam = this.cameras.main;
    this.applyZoom();

    cam.centerOn(this.player.x, this.player.y - 48);
    this.applyZoom();
    cam.startFollow(this.player.sprite, false, 0.12, 0.12, 0, 48);
    cam.setDeadzone(70, 50);
    cam.fadeIn(stage === 0 ? 650 : 280, 0, 0, 0);

    this.state = 'running';
    gameAudio.setMusicMode('explore');
    if (stage === 0) bus.emit('floor', { floor, name: theme.name });
    this.enterRoom(0, stage === 0);
    if (this.dungeon.rooms[0].cleared) this.showExits();

    this.emitHud();
    this.emitMinimap();
    this.persistSave();
    if (!recordLedger(this.run.bargains)) this.toast('Witness Ledger could not be saved');
    this.emitUiState('playing');
  }

  private teardownFloor(): void {
    this.pendingShard = null;
    this.time.removeAllEvents();
    this.threadFx.clear();
    this.warnings.clear();
    this.tweens.killAll();
    this.occluders = [];
    this.cameras.main.stopFollow();
    this.cameras.main.resetFX();
    this.time.paused = false;
    this.anims.resumeAll();
    this.tweens.resumeAll();
    this.levelupOpen = false;
    this.boonOpen = false;
    this.chamberOpen = false;
    this.pendingChoices = null;
    this.pendingBoonChoices = null;
    this.pendingBoonShrine = null;
    this.pendingChamber = null;
    this.pendingChamberRoom = -1;
    this.challengeRoomId = -1;
    this.challengeEndsAt = 0;
    this.challengeResolved = false;
    this.trapPlates = [];
    this.shopRolled = false;
    this.sealedTiles.clear();
    this.debugHitboxes?.clear();
    this.hudRelics = [];
    this.hudBoons = [];
    this.fx.clearAll();
    for (const e of this.enemies) e.destroy();

    for (const i of this.interactables) i.destroy?.();
    for (const b of this.barriers) b.destroy();
    for (const a of this.ambientSprites) {
      this.tweens.killTweensOf(a);
      a.destroy();
    }
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.interactables = [];
    this.barriers = [];
    this.roomBarriers.clear();
    this.ambientSprites = [];
    this.bossRef = null;
    this.championRef = null;
    this.bossIntroUntil = 0;
    this.bossEmitTimer = 0;
    /* clear any stale boss/champion bar left over from the previous run */
    bus.emit('boss', null);
    this.built?.destroy();
    this.built = null;
    this.player?.destroy();
    this.tweens.resumeAll();
  }

  private quitToMenu(): void {
    this.teardownFloor();
    this.state = 'idle';
    this.spawnIdleBackdrop();
    this.emitUiState('menu');
    gameAudio.setMusicMode('menu');
    bus.emit('boss', null);
    this.refreshSaveInfo();
  }

  /* ------------------------------------------------------------------ */
  /* spawning helpers                                                    */
  /* ------------------------------------------------------------------ */

  private spawnEnemy(kind: EnemyKind, x: number, y: number, roomId: number, elite = false): void {
    const enemy = new Enemy(this, kind, x, y, elite);
    enemy.roomId = roomId;
    this.enemies.push(enemy);
  }

  private placeProp(kind: string, x: number, y: number, roomId: number): void {
    switch (kind) {
      case 'chest':
        this.interactables.push(new Chest(this, x, y, roomId));
        break;
      case 'shrine':
        this.interactables.push(new Shrine(this, x, y));
        if (this.dungeon.rooms[roomId].type !== 'encounter') this.refreshMinimapIcon(roomId, 'shrine');
        break;
      case 'boonshrine':
        /* patron altar inside the secret branch (and champion sanctums) */
        this.interactables.push(new BoonShrine(this, x, y));
        this.refreshMinimapIcon(roomId, 'boon');
        break;
      case 'totem':
        /* trial totem: the timed challenge's staging anchor */
        {
          const totem = this.add.sprite(x, y, 'prop_altar');
          totem.setOrigin(0.5, 0.86);
          totem.setDepth(y);
          totem.setScale(0.34);
          this.ambientSprites.push(totem);
          const flame = this.add.sprite(x, y - 26, 'fx_candle_flame', 0);
          flame.play('fx_candle_flame');
          flame.setDepth(y + 2);
          flame.setScale(1.1);
          this.ambientSprites.push(flame);
          if (!this.reducedFx) {
            this.fx.spawn('magic_motes', x, y - 34, { scale: 0.55, duration: 100000, depth: y + 3 });
          }
        }
        break;
      case 'soulpile':
        this.spawnPickup('soul', x, y, 1);
        break;
      case 'merchant':
        this.interactables.push(new Merchant(this, x, y));
        this.refreshMinimapIcon(roomId, 'merchant');
        break;
      case 'brazier': {
        const flame = this.add.sprite(x, y - 14, 'fx_candle_flame', 0);
        flame.play('fx_candle_flame');
        flame.setDepth(y + 2);
        flame.setScale(1.7);
        this.ambientSprites.push(flame);
        if (!this.reducedFx) {
          this.fx.spawn('embers', x, y - 30, { scale: 0.5, duration: 100000, depth: y + 3 });
        }
        void roomId;
        break;
      }
      case 'altar': {
        const altar = this.add.sprite(x, y, 'prop_altar');
        altar.setOrigin(0.5, 0.86);
        altar.setDepth(y);
        altar.setScale(0.46).setAlpha(0.83);
        this.ambientSprites.push(altar);
        this.fx.spawn('magic_motes', x, y - 40, { scale: 0.8, duration: 100000, depth: y - 1 });
        void roomId;
        break;
      }
      case 'torch': {
        const torch = this.add.sprite(x, y - 6, 'fx_wall_torch', 0);
        torch.play('fx_wall_torch');
        torch.setDepth(y + TILE + 2);
        torch.setScale(1.1);
        this.ambientSprites.push(torch);
        if (!this.reducedFx) {
          this.fx.spawn('embers', x, y - 16, { scale: 0.55, duration: 100000, depth: y + TILE + 3 });
        }
        break;
      }
      case 'chalice': {
        const c = this.add.sprite(x, y, 'prop_chalice', 0);
        c.play('prop_chalice_anim');
        c.setDepth(y);
        c.setOrigin(0.5, 0.75);
        this.ambientSprites.push(c);
        break;
      }
      case 'arch': {
        const a = this.add.image(x, y, 'prop_arch');
        a.setDepth(y);
        a.setOrigin(0.5, 0.9);
        a.setScale(0.75);
        this.occluders.push(a);
        this.ambientSprites.push(a);
        break;
      }
      default:
        break;
    }
  }

  private spawnAmbient(kind: 'embers' | 'motes' | 'fog'): void {
    if (this.reducedFx) return;
    const rng = new Rng(this.run.seed ^ (this.run.floor * 31337));
    for (const room of this.dungeon.rooms) {
      const count = kind === 'fog' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const x = rng.range((room.x + 2) * TILE, (room.x + room.w - 2) * TILE);
        const y = rng.range((room.y + 2) * TILE, (room.y + room.h - 2) * TILE);
        const key = kind === 'embers' ? 'embers' : kind === 'motes' ? 'magic_motes' : 'fog_bank';
        const s = this.add.sprite(x, y, `fx_${key}`, 0);
        s.play(`fx_${key}`);
        s.setAlpha(kind === 'fog' ? 0.16 : 0.5);
        s.setDepth(-80);
        s.setScale(rng.range(0.8, 1.5));
        this.ambientSprites.push(s);
        this.tweens.add({
          targets: s,
          y: y + rng.range(-30, 30),
          x: x + rng.range(-40, 40),
          duration: rng.int(4000, 9000),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
    }
  }

  private spawnIdleBackdrop(): void {
    /* quiet drifting motes behind the main menu */
    for (let i = 0; i < 8; i++) {
      const x = this.loot.int(100, this.scale.width - 100);
      const y = this.loot.int(100, this.scale.height - 100);
      const s = this.add.sprite(x, y, 'fx_magic_motes', 0);
      s.play('fx_magic_motes');
      s.setAlpha(0.25);
      s.setScale(Phaser.Math.FloatBetween(0.6, 1.2));
      s.setScrollFactor(0);
      s.setDepth(-10);
      this.ambientSprites.push(s);
      this.tweens.add({
        targets: s,
        y: y + this.loot.int(-80, 80),
        duration: this.loot.int(5000, 10000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* GameContext implementation                                          */
  /* ------------------------------------------------------------------ */

  walkableAtPx(x: number, y: number): boolean {
    const d = this.dungeon;
    if (!d) return false;
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= d.width || ty >= d.height) return false;
    const index = ty * d.width + tx;
    return d.walkable[index] === 1 && !d.solids?.has(index) && !this.sealedTiles.has(index);
  }

  spawnProjectile(spawn: ProjectileSpawn): void {
    this.projectiles.push(new Projectile(this, spawn));
  }

  spawnPickup(kind: PickupKind, x: number, y: number, value = 1): void {
    if (!this.walkableAtPx(x, y)) {
      x = this.player.x;
      y = this.player.y;
    }
    this.pickups.push(new Pickup(this, kind, x, y, value));
  }

  private dropGold(x: number, y: number, base: number, piles: number): void {
    /* phase 4: gold modifiers apply exactly once to the rolled bounty,
       then the modified total is split into piles (Barren Halls and
       bonus-gold relics no longer compound per pile) */
    const values = splitBounty(base, piles, this.run.stats.goldMult);
    for (const value of values) this.spawnPickup('coin', x, y, value);
  }

  addXp(amount: number): void {
    this.run.addXp(amount);
  }

  dispelBolts() {
    let remaining = 3;
    for (const p of this.projectiles) {
      if (this.player.thread.touches(this, this.player, p) && p.dispel() && --remaining === 0) break;
    }
  }

  play(cue: string): void {
    gameAudio.play(cue as Parameters<typeof gameAudio.play>[0]);
  }

  toast(text: string, icon?: string): void {
    bus.emit('toast', { id: this.toastId++, text, icon });
  }

  grantRelic(def: RelicDef): void {
    const added = this.run.addRelic(def.id);
    if (added) {
      this.toast(`${added.name} — ${added.desc}`, added.icon);
      this.fx.spawn('level_up', this.player.x, this.player.y - 10, { scale: 0.9 });
      this.play('levelup');
      this.emitHud();
    }
  }

  /** Echoing Arc: crit chains to a nearby foe (no further chaining). */
  chainLightning(fromX: number, fromY: number, damage: number, exclude: Enemy): void {
    let best: Enemy | null = null;
    let bestD2 = 150 * 150;
    for (const e of this.enemies) {
      if (e === exclude || e.dead || !e.activated) continue;
      const d2 = (e.x - fromX) * (e.x - fromX) + (e.y - fromY) * (e.y - fromY);
      if (d2 < bestD2 && gridLineOfSight(this, fromX, fromY, e.x, e.y)) {
        bestD2 = d2;
        best = e;
      }
    }
    if (!best) return;
    this.fx.spawn('arcane_cast', best.x, best.y - 12, { scale: 0.8, depth: best.y - 1, tint: 0xb49ae8 });
    this.fx.spawn('arcane_burst', (fromX + best.x) / 2, (fromY + best.y) / 2 - 10, { scale: 0.5, tint: 0xb49ae8 });
    best.takeDamage(damage, { sourceX: fromX, sourceY: fromY, knockback: 50, crit: false });
    this.play('bolt');
  }

  /** Choir Detonation: ember burst around a crit point. */
  critBlast(x: number, y: number, damage: number): void {
    this.fx.spawn('fire_nova', x, y, { scale: 0.95, depth: y });
    this.play('fireImpact');
    for (const e of this.enemies) {
      if (e.dead || !e.activated) continue;
      const r = 55 + e.radius;
      const d2 = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d2 <= r * r && gridLineOfSight(this, x, y, e.x, e.y)) {
        e.takeDamage(damage, { sourceX: x, sourceY: y, knockback: 80, crit: false });
      }
    }
  }

  refreshMinimapIcon(
    roomId: number,
    icon: 'merchant' | 'champion' | 'boon' | 'shrine' | 'challenge' | 'trap' | 'secret' | 'chest' | null,
  ): void {
    const room = this.dungeon?.rooms[roomId];
    if (!room) return;
    room.icon = icon;
    this.emitMinimap();
  }

  /** Immediate boss-bar re-emit: phase transitions land on the frame they
      happen instead of waiting for the 180 ms tick. */
  refreshBossBar(): void {
    this.emitBossState();
  }

  /** Consumed-map-marker hook: chests clear their room's marker. */
  onRoomLooted(roomId: number): void {
    const room = this.dungeon?.rooms[roomId];
    if (!room) return;
    if (room.icon === 'trap' || room.icon === 'chest' || room.icon === 'secret') {
      this.refreshMinimapIcon(roomId, null);
    }
  }

  /** Secret door opening: flips walkable topology, reveals the hidden
      corridor + branch on the map (geometry cache invalidation happens via
      the minimap fingerprint) and swaps the '?' clue for the room itself. */
  openSecretDoor(doorId: number): void {
    const door = this.dungeon?.secretDoors[doorId];
    if (!door || door.opened) return;
    door.opened = true;
    for (const t of door.tiles) this.dungeon.walkable[t.y * this.dungeon.width + t.x] = 1;
    for (const c of this.dungeon.corridors) {
      if (c.roomA === door.fromRoom && c.roomB === door.secretRoom) c.hidden = false;
    }
    const secret = this.dungeon.rooms[door.secretRoom];
    secret.discovered = true;
    secret.hinted = false;
    this.toast('A hidden reliquary breathes open', '/assets/icons/portal.png');
    this.emitMinimap();
  }

  summonEcho(x: number, y: number): void {
    if (!this.walkableAtPx(x, y) || this.roomOfPoint(x, y) !== this.currentRoomId) return;
    const alive = this.enemies.filter(
      (e) => e.alive && e.roomId === this.currentRoomId && !e.isBoss && !e.isChampion,
    ).length;
    if (alive >= ROOM_ENEMY_CAP) return;
    const echo = new Enemy(this, BOSS.summonKind, x, y);
    echo.roomId = this.roomOfPoint(x, y);
    this.enemies.push(echo);
    this.fx.spawn('teleport_in', x, y - 8, { scale: 0.9 });
    echo.activate();
  }

  /** Generic minion summon (cantor casts) honoring the room-local cap. */
  summonEnemy(kind: EnemyKind, x: number, y: number): void {
    if (!this.walkableAtPx(x, y)) return;
    const roomId = this.roomOfPoint(x, y);
    const alive = this.enemies.filter((e) => e.alive && e.roomId === roomId && !e.isBoss && !e.isChampion).length;
    if (alive >= ROOM_ENEMY_CAP) return;
    const minion = new Enemy(this, kind, x, y);
    minion.roomId = roomId;
    this.enemies.push(minion);
    this.fx.spawn('teleport_in', x, y - 8, { scale: 0.8 });
    minion.activate();
  }

  private roomOfPoint(x: number, y: number): number {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    for (const room of this.dungeon.rooms) {
      if (tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h) return room.id;
    }
    return this.currentRoomId;
  }

  onEnemyKilled(enemy: Enemy): void {
    if (enemy.def.kind === 'echo' && !enemy.isChampion && !enemy.isBoss) {
      this.checkRoomCleared(enemy.roomId);
      return;
    }
    this.run.kills++;
    const elite = enemy.elite;
    const champ = enemy.isChampion ? (enemy as Champion) : null;
    /* Devouring Dark: kills restore health */
    if (this.run.stats.killHeal > 0) this.player.heal(this.run.stats.killHeal);

    if (enemy.isBoss) {
      this.addXp(BOSS.xp);
      const gold = this.loot.int(BOSS.gold[0], BOSS.gold[1]);
      this.dropGold(enemy.x, enemy.y, gold, 8);
      for (let i = 0; i < BOSS.souls; i++)
        this.spawnPickup('soul', enemy.x + this.loot.int(-40, 40), enemy.y + this.loot.int(-30, 30), 1);
      bus.emit('boss', null);
      this.bossRef = null;
      gameAudio.setMusicMode('explore');
    } else if (champ) {
      /* champion bounty: xp, gold, souls, guaranteed relic */
      const cdef = champ.cdef;
      this.addXp(cdef.xp);
      const gold = this.loot.int(cdef.gold[0], cdef.gold[1]);
      this.dropGold(enemy.x, enemy.y, gold, 6);
      for (let i = 0; i < cdef.souls; i++)
        this.spawnPickup('soul', enemy.x + this.loot.int(-36, 36), enemy.y + this.loot.int(-26, 26), 1);
      this.spawnPickup('potion-h', enemy.x - 30, enemy.y + 20, 1);
      this.championRef = null;
      bus.emit('boss', null);
      this.toast(`${cdef.name} falls`, '/assets/icons/skull.png');
      gameAudio.setMusicMode('explore');
    } else {
      const def = enemy.def;
      this.addXp(def.xp);
      const gold = this.loot.int(def.gold[0], def.gold[1]);
      const coins = Math.max(1, Math.round(gold / 3));
      this.dropGold(enemy.x, enemy.y, gold, coins);
      if (elite) this.spawnPickup('soul', enemy.x, enemy.y, 1);
      const drop = rollDrop(
        this.loot,
        this.run.floor,
        !!elite,
        this.player.hp / this.run.stats.maxHp,
        this.player.mana / this.run.stats.maxMana,
      );
      if (drop) this.spawnPickup(drop, enemy.x, enemy.y, drop === 'gem' ? 10 : 1);
    }
    this.checkRoomCleared(enemy.roomId);
  }

  onMerchantOpened(): void {
    /* offers are stable for the floor: regenerated only by an explicit
       reroll, so closing and reopening the shop changes nothing */
    if (!this.shopRolled || this.shopFloor !== this.run.floor) {
      this.buildWares(0);
      this.shopRolled = true;
      this.shopFloor = this.run.floor;
      this.shopRerolls = 0;
    }
    this.emitShop();
    this.pauseGame('shop');
  }

  /** Build (or rebuild after a reroll) the merchant's wares. The reroll
      offset changes the seeded relic pick; potion prices stay fixed. */
  private buildWares(reroll: number): void {
    const rng = new Rng((this.run.seed ^ (this.run.floor * 911)) + reroll * 7919);
    const relicPool = RELICS.filter((r) => !this.run.relics.some((own) => own.id === r.id));
    const relic = relicPool.length > 0 ? relicPool[rng.int(0, relicPool.length - 1)] : null;
    this.shopWares = [
      {
        id: 'ware-h',
        name: 'Health Potion',
        desc: 'Mends 40% of your health.',
        icon: '/assets/icons/health_potion.png',
        price: 25,
        kind: 'potion-h',
        sold: false,
        preview: `+${Math.round(this.run.stats.healPotionPct * 100)}% health now`,
      },
      {
        id: 'ware-m',
        name: 'Mana Potion',
        desc: 'Restores half your mana.',
        icon: '/assets/icons/mana_potion.png',
        price: 20,
        kind: 'potion-m',
        sold: false,
        preview: `+${Math.round(this.run.stats.manaPotionPct * 100)}% mana now`,
      },
    ];
    const offer = spellOffers(this.run, rng)[0];
    if (offer) this.shopWares.push({ ...offer, kind: 'spell', price: 38, sold: false });
    if (relic) {
      this.shopWares.push({
        id: `ware-${relic.id}`,
        name: relic.name,
        desc: relic.desc,
        icon: relic.icon,
        price: 60,
        kind: 'relic',
        sold: false,
        preview: relicPreview(relic),
      });
    }
  }

  private emitShop(): void {
    const rerollsLeft = SHOP.maxRerolls - this.shopRerolls;
    const price = SHOP.rerollBase + this.shopRerolls * SHOP.rerollStep;
    bus.emit('shop', {
      wares: this.shopWares.slice(),
      gold: this.run.gold,
      rerollPrice: rerollsLeft > 0 ? price : null,
    });
  }

  /** Limited reroll: visible price, offers stay stable until purchased
      or rerolled again; double activation is guarded by the stock check. */
  private rerollWares(): void {
    if (this.shopRerolls >= SHOP.maxRerolls) return;
    const price = SHOP.rerollBase + this.shopRerolls * SHOP.rerollStep;
    if (this.run.gold < price) return;
    this.run.gold -= price;
    this.shopRerolls++;
    this.buildWares(this.shopRerolls);
    this.play('coin');
    this.emitShop();
    this.emitHud();
  }

  private buyWare(index: number): void {
    const ware = this.shopWares[index];
    if (!ware || ware.sold || this.run.gold < ware.price) return;
    this.run.gold -= ware.price;
    ware.sold = true;
    if (ware.kind === 'potion-h') this.run.potions.health++;
    else if (ware.kind === 'potion-m') this.run.potions.mana++;
    else if (ware.kind === 'spell') {
      learn(this.run, ware.id.slice(6) as SpellId);
      this.toast(ware.name + ' · I to equip', ware.icon);
    } else if (ware.kind === 'relic') {
      const def = RELICS.find((r) => r.id === ware.id.replace('ware-', ''));
      if (def) this.grantRelic(def);
    }
    this.play('coin');
    this.emitShop();
    this.emitHud();
  }

  /* ------------------------------------------------------------------ */
  /* rooms                                                               */
  /* ------------------------------------------------------------------ */

  private roomOfPlayer(): number {
    return this.roomOfPoint(this.player.x, this.player.y);
  }

  private enterRoom(roomId: number, silent = false): void {
    if (roomId === this.currentRoomId) return;
    this.currentRoomId = roomId;
    const room = this.dungeon.rooms[roomId];
    room.discovered = true;
    for (const gate of room.gates) {
      const other = this.dungeon.rooms[gate.otherRoom];
      /* secret branches stay hidden behind their cracked wall; the hint
         marker (dashed outline) is already visible from here */
      if (other && other.type !== 'boss' && other.type !== 'secret') other.discovered = true;
    }
    if (!silent) {
      const champ = this.enemies.find((e) => e.isChampion && (e as Champion).roomId === roomId) as Champion | undefined;
      const sub =
        room.type === 'boss'
          ? BOSS.title
          : champ
            ? champ.cdef.title
            : room.type === 'challenge'
              ? 'The Hourglass Verdict'
              : room.type === 'trap'
                ? 'Mind the floor'
                : room.type === 'secret'
                  ? 'What the walls kept'
                  : undefined;
      bus.emit('room', { name: room.name, sub });
    }

    const hasLivingEnemies = this.enemies.some((e) => e.roomId === roomId && e.alive);
    const lockable = room.gates.length > 0;
    if (hasLivingEnemies) {
      if (lockable) this.lockRoom(roomId);
      /* activation cascade: a wave wakes over ~1.7 s so a packed room still
         leaves ground to dodge on the opening beat. The barrier opens after the last enemy falls. */
      const wave = this.enemies.filter((e) => e.roomId === roomId && e.alive && !e.isBoss && !e.isChampion);
      wave.forEach((e, i) => {
        this.time.delayedCall(120 + i * 340, () => {
          if (e.alive && !e.activated) e.activate();
        });
      });
      if (room.type === 'boss') this.startBossIntro();
      else if (room.type === 'encounter') this.startChampionIntro(roomId);
      else if (room.type === 'challenge') this.startChallenge(roomId);
    } else {
      room.cleared = true;
    }
    /* trap plates only cycle while the player stands in the chamber */
    for (const plate of this.trapPlates) plate.setArmed(plate.room === roomId);
    this.emitMinimap();
  }

  /* ------------------------------------------------------------------ */
  /* timed challenge (optional route)                                   */
  /* ------------------------------------------------------------------ */

  private startChallenge(roomId: number): void {
    this.challengeRoomId = roomId;
    this.challengeEndsAt = this.now + OPTIONAL_ROOMS.challenge.timeMs;
    this.challengeResolved = false;
    this.toast('The trial begins - clear the chamber before the sand runs out', '/assets/icons/skull.png');
    this.play('phase');
    this.emitHud();
  }

  /** Timer expiry: the trial fails open - gates release so the route
      continues, the reward is forfeit, the map marker is consumed. */
  private failChallenge(): void {
    const roomId = this.challengeRoomId;
    this.challengeRoomId = -1;
    this.challengeResolved = true;
    const room = this.dungeon.rooms[roomId];
    if (room) {
      room.cleared = true;
      this.unlockRoom(roomId);
      if (room.icon === 'challenge') this.refreshMinimapIcon(roomId, null);
    }
    this.showExits();
    this.toast('The sand ran out - the trial pays nothing', '/assets/icons/skull.png');
    this.emitHud();
  }

  /** Challenge cleared inside the window: guaranteed relic + gold + souls. */
  private completeChallenge(roomId: number): void {
    this.challengeRoomId = -1;
    const rng = new Rng(this.run.seed ^ (this.run.floor * 104729) ^ (roomId * 31));
    const [lo, hi] = OPTIONAL_ROOMS.challenge.rewardGold;
    const gold = rng.int(lo, hi);
    const room = this.dungeon.rooms[roomId];
    this.dropGold((room.cx + 0.5) * TILE, (room.cy + 0.5) * TILE, gold, 6);
    for (let i = 0; i < OPTIONAL_ROOMS.challenge.rewardSouls; i++) {
      this.spawnPickup('soul', room.cx * TILE + rng.int(-50, 50), room.cy * TILE + rng.int(-40, 40), 1);
    }
    const pool = RELICS.filter((r) => !this.run.relics.some((own) => own.id === r.id));
    if (pool.length > 0) {
      const pick = pool[rng.int(0, pool.length - 1)];
      this.grantRelic(pick);
    }
    if (room.icon === 'challenge') this.refreshMinimapIcon(roomId, null);
    this.toast('The trial is answered - the hourglass pays in full', '/assets/icons/relic_shield.png');
    this.play('levelup');
    this.emitHud();
  }

  private lockRoom(roomId: number): void {
    const room = this.dungeon.rooms[roomId];
    // Clear the threshold before sealing tiles under the trailing edge of the feet.
    this.player.setPos(
      Phaser.Math.Clamp(this.player.x, room.x * TILE + 12, (room.x + room.w) * TILE - 12),
      Phaser.Math.Clamp(this.player.y, room.y * TILE + 8, (room.y + room.h) * TILE - 8),
    );
    for (const gate of this.dungeon.rooms[roomId].gates) {
      for (const tile of gate.tiles) this.sealedTiles.add(tile.y * this.dungeon.width + tile.x);
    }
    const indices = this.roomBarriers.get(roomId) ?? [];
    for (const i of indices) this.barriers[i]?.lock();
    this.play('doorOpen');
  }

  private unlockRoom(roomId: number): void {
    for (const gate of this.dungeon.rooms[roomId].gates) {
      for (const tile of gate.tiles) this.sealedTiles.delete(tile.y * this.dungeon.width + tile.x);
    }
    const indices = this.roomBarriers.get(roomId) ?? [];
    for (const i of indices) this.barriers[i]?.unlock();
  }

  private checkRoomCleared(roomId: number): void {
    if (roomId === undefined || roomId < 0) return;
    const room = this.dungeon.rooms[roomId];
    if (!room || room.cleared) return;
    const hasLiving = this.enemies.some((e) => e.roomId === roomId && e.alive);
    if (hasLiving) return;
    room.cleared = true;
    this.unlockRoom(roomId);
    if (roomId !== 0) return;
    this.pendingClear = roomId;
    this.clearAt = this.now + 480;
    if (room.type === 'challenge') this.challengeEndsAt = Infinity;
  }

  private resolveClear() {
    const room = this.dungeon.rooms[0];
    this.pendingClear = -1;
    const node = this.routeRows[this.run.stage][this.run.branch];
    this.showExits();
    if (room.type === 'challenge') {
      this.addXp(18);
      this.completeChallenge(0);
    } else if (room.type === 'combat' || room.type === 'encounter') {
      this.addXp(12);
      if (node.reward === 'boon' || node.reward === 'champion') this.spawnBoonShrine(room);
      if (node.reward === 'gold') this.dropGold(this.player.x, this.player.y, 24 + this.run.floor * 10, 4);
      if (node.reward === 'spell' || node.reward === 'elite' || node.reward === 'champion')
        this.openChamberChoice(room);
    }
    this.emitHud();
  }

  /** Champion sanctums keep their patron altar at the room center. */
  private spawnBoonShrine(room: import('../dungeon/generator').Room): void {
    let sx = (room.cx + 0.5) * TILE;
    let sy = (room.cy + 0.5) * TILE;
    if (!this.walkableAtPx(sx, sy)) {
      outer: for (let r = 1; r <= 3; r++) {
        for (const [dx, dy] of [
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
          [r, r],
          [-r, -r],
          [r, -r],
          [-r, r],
        ]) {
          const tx = (room.cx + dx + 0.5) * TILE;
          const ty = (room.cy + dy + 0.5) * TILE;
          if (this.walkableAtPx(tx, ty)) {
            sx = tx;
            sy = ty;
            break outer;
          }
        }
      }
    }
    const shrine = new BoonShrine(this, sx, sy);
    this.interactables.push(shrine);
    this.refreshMinimapIcon(room.id, 'boon');
    this.toast('A patron marks this place', PATRONS.void.icon);
  }

  /* ------------------------------------------------------------------ */
  /* chamber reward choice (phase 4)                                    */
  /* ------------------------------------------------------------------ */

  /** Post-clear offering: immediate recovery, currency, or a build upgrade,
      each with its concrete payoff previewed before selection. */
  private openChamberChoice(room: import('../dungeon/generator').Room): void {
    const choices = draft(this.run, this.loot, room.type === 'encounter');
    this.chamberOpen = true;
    this.pendingChamber = choices;
    this.pendingChamberRoom = room.id;
    this.play('chest');
    bus.emit('chamber', { choices });
    this.pauseGame('chamber');
  }

  private chooseChamber(index: number): void {
    if (!this.chamberOpen) return;
    const choices = this.pendingChamber;
    const room = this.dungeon.rooms[this.pendingChamberRoom];
    this.chamberOpen = false;
    this.pendingChamber = null;
    this.pendingChamberRoom = -1;
    if (choices && index >= 0 && index < choices.length) {
      const choice = choices[index];
      if (choice.kind === 'spell') {
        learn(this.run, choice.id.slice(6) as SpellId);
        this.toast(choice.name + ' · Press I to equip', choice.icon);
      } else if (choice.kind === 'recovery') {
        this.player.heal(this.run.stats.maxHp * 0.25);
      } else if (choice.id.startsWith('relic-')) {
        const def = RELICS.find((r) => r.id === choice.id.replace('relic-', ''));
        if (def) this.grantRelic(def);
      }
      this.emitHud();
    }
    if (room && room.icon === 'chest') this.refreshMinimapIcon(room.id, null);
    if (this.state === 'paused' && !this.levelupOpen && !this.boonOpen) this.resumeGame();
  }

  private startBossIntro(): void {
    const boss = this.enemies.find((e) => e.isBoss);
    if (!boss || !(boss instanceof Boss)) return;
    this.bossRef = boss;
    this.bossIntroUntil = this.now + 2100;
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(boss.x, boss.y - 30, 750, 'Sine.easeInOut');
    this.time.delayedCall(850, () => {
      boss.activate();
      this.emitBossState();
      this.play('bossRoar');
      this.fx.spawn('bd_fire_sigil', boss.x, boss.y, { scale: 1.3, depth: boss.y - 1 });
    });
    this.time.delayedCall(1650, () => {
      cam.pan(this.player.x, this.player.y, 450, 'Sine.easeInOut');
    });
    this.time.delayedCall(2100, () => {
      cam.startFollow(this.player.sprite, false, 0.12, 0.12, 0, 48);
      cam.setDeadzone(70, 50);
      gameAudio.setMusicMode('boss');
    });
  }

  private startChampionIntro(roomId: number): void {
    const champ = this.enemies.find((e) => e.isChampion && e.roomId === roomId);
    if (!champ || !(champ instanceof Champion)) return;
    this.championRef = champ;
    this.bossIntroUntil = this.now + 1800;
    const cam = this.cameras.main;
    cam.stopFollow();
    cam.pan(champ.x, champ.y - 24, 650, 'Sine.easeInOut');
    this.time.delayedCall(750, () => {
      champ.activate();
      this.emitBossState();
    });
    this.time.delayedCall(1400, () => {
      cam.pan(this.player.x, this.player.y, 400, 'Sine.easeInOut');
    });
    this.time.delayedCall(1800, () => {
      cam.startFollow(this.player.sprite, false, 0.12, 0.12, 0, 48);
      cam.setDeadzone(70, 50);
      gameAudio.setMusicMode('boss');
    });
  }

  private emitBossState(): void {
    if (this.bossRef) {
      bus.emit('boss', {
        name: BOSS.name,
        title: BOSS.title,
        hp: Math.max(0, this.bossRef.hp),
        maxHp: this.bossRef.maxHp,
        phase: this.bossRef.phase,
        phases: this.bossRef.phases,
      });
    } else if (this.championRef) {
      const c = this.championRef;
      bus.emit('boss', {
        name: c.cdef.name,
        title: c.cdef.title,
        hp: Math.max(0, c.hp),
        maxHp: c.maxHp,
        phase: c.phase,
        phases: 2,
        champion: true,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* boon shrines                                                        */
  /* ------------------------------------------------------------------ */

  onBoonShrineOpened(shrine: BoonShrine): void {
    if (this.state !== 'running' || this.boonOpen) return;
    /* pick a patron, favoring whichever granted the fewest boons so far */
    const counts: Record<PatronId, number> = { ember: 0, frost: 0, void: 0 };
    for (const b of this.run.boons) counts[b.patron]++;
    const patrons: PatronId[] = ['ember', 'frost', 'void'];
    const min = Math.min(...patrons.map((p) => counts[p]));
    const favored = patrons.filter((p) => counts[p] === min);
    const patron = favored[this.loot.int(0, favored.length - 1)];
    const pool = boonOffering(this.run, patron, 3);
    if (pool.length === 0) {
      /* every boon owned: the patron pays in souls instead */
      shrine.consume();
      this.refreshMinimapIcon(this.roomOfPoint(shrine.x, shrine.y), null);
      const souls = 3 + this.run.floor;
      for (let i = 0; i < souls; i++)
        this.spawnPickup('soul', shrine.x + this.loot.int(-30, 30), shrine.y + this.loot.int(-20, 20), 1);
      this.toast('The patron pays tribute in souls', '/assets/icons/ghost.png');
      return;
    }
    this.boonOpen = true;
    this.pendingBoonShrine = shrine;
    this.pendingBoonChoices = pool.map((b) => ({
      id: b.id,
      name: b.name,
      desc: b.desc,
      icon: b.icon,
      patron: b.patron,
      rarity: b.rarity,
      owned: false,
    }));
    this.play('levelup');
    this.fx.spawn('level_up', shrine.x, shrine.y - 12, { scale: 1 });
    bus.emit('boon', { patron, choices: this.pendingBoonChoices });
    this.pauseGame('boon');
  }

  private chooseBoon(index: number): void {
    if (!this.boonOpen) return;
    const current = this.pendingBoonChoices;
    if (current && index >= 0 && index < current.length) {
      const choice = current[index];
      const added = this.run.addBoon(choice.id);
      if (added) {
        this.toast(`${added.name} — ${added.desc}`, added.icon);
        this.fx.spawn('level_up', this.player.x, this.player.y - 10, { scale: 1 });
      }
      this.emitHud();
    }
    const shrine = this.pendingBoonShrine;
    if (shrine) {
      shrine.consume();
      this.refreshMinimapIcon(this.roomOfPoint(shrine.x, shrine.y), null);
    }
    this.boonOpen = false;
    this.pendingBoonChoices = null;
    this.pendingBoonShrine = null;
    if (this.state === 'paused') this.resumeGame();
  }

  /* ------------------------------------------------------------------ */
  /* F3 debug overlay                                                    */
  /* ------------------------------------------------------------------ */

  /** Development overlay (F3): bodies, the live melee sector, projectile
      sweeps and enemy windup warning areas, so combat timing can be
      compared against the sprite, sound and effect on the same frame. */
  private drawDebugOverlay(gfx: Phaser.GameObjects.Graphics): void {
    gfx.clear();
    /* player body + feet */
    gfx.lineStyle(1, 0x65d9d0);
    gfx.strokeCircle(this.player.x, this.player.y, this.player.radius);
    gfx.strokeRect(this.player.x - 11, this.player.y - 7, 22, 14);

    /* enemy bodies */
    gfx.lineStyle(1, 0xd95252);
    for (const e of this.enemies) if (e.activated && !e.dead) gfx.strokeCircle(e.x, e.y, e.radius);

    /* projectile bodies + the swept capsule for this frame's travel */
    for (const p of this.projectiles) {
      gfx.lineStyle(1, 0xd9ad62, 0.85);
      gfx.lineBetween(p.sweptFromX, p.sweptFromY, p.x, p.y);
      gfx.strokeCircle(p.sweptFromX, p.sweptFromY, p.radius);
      gfx.strokeCircle(p.x, p.y, p.radius);
    }

    /* sealed gate tiles (barriers block movement and line of sight) */
    gfx.lineStyle(1, 0x9868e8, 0.9);
    for (const tile of this.sealedTiles) {
      gfx.strokeRect((tile % this.dungeon.width) * TILE, Math.floor(tile / this.dungeon.width) * TILE, TILE, TILE);
    }

    /* melee sector: gold while winding up (where the swing would lock),
       red while live (the locked arc), dim during recovery */
    const melee = this.player.debugMelee();
    if (melee) {
      const half = melee.arcRad / 2;
      const a0 = melee.angle - half;
      const a1 = melee.angle + half;
      const color = melee.phase === 'windup' ? 0xd9ad62 : melee.phase === 'active' ? 0xd95252 : 0x65d9d0;
      const alpha = melee.phase === 'active' ? 0.22 : melee.phase === 'windup' ? 0.1 : 0.05;
      const y = this.player.y - 8;
      gfx.fillStyle(color, alpha);
      gfx.slice(this.player.x, y, melee.reach, a0, a1, false);
      gfx.fillPath();
      gfx.lineStyle(1, color, 0.85);
      gfx.slice(this.player.x, y, melee.reach, a0, a1, false);
      gfx.strokePath();
      if (melee.remainingMs > 0) {
        gfx.lineStyle(2, color, 0.9);
        gfx.beginPath();
        gfx.arc(this.player.x, this.player.y, melee.reach + 6, melee.angle, melee.angle + half * 2, false);
        gfx.strokePath();
      }
    }

    /* enemy windup warning areas + a progress ring for the remaining windup */
    for (const e of this.enemies) {
      if (!e.activated || e.dead) continue;
      const t: TelegraphDebug | null = e.debugTelegraph();
      if (!t) continue;
      if (t.kind === 'lunge' || t.kind === 'aim') {
        gfx.lineStyle(3, 0xd95252, 0.3);
        gfx.lineBetween(t.x, t.y - 8, t.tx, t.ty - 8);
      }
      gfx.fillStyle(0xd95252, 0.14);
      gfx.fillCircle(t.tx, t.ty - 8, t.radius);
      gfx.lineStyle(1, 0xd95252, 0.75);
      gfx.strokeCircle(t.tx, t.ty - 8, t.radius);
      const total = Math.max(1, t.endsAt - t.startedAt);
      const progress = Math.min(1, Math.max(0, (this.now - t.startedAt) / total));
      gfx.lineStyle(2, 0xe8dcc9, 0.9);
      gfx.beginPath();
      gfx.arc(t.tx, t.ty - 8, t.radius + 5, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2, false);
      gfx.strokePath();
    }
  }

  update(_time: number, delta: number): void {
    if (this.state !== 'running' || !this.dungeon) {
      if (this.bossRef && !this.bossRef.alive) this.bossRef = null;
      return;
    }
    /* hit-stop freeze */
    if (_time < this.fx.hitstopUntil) return;

    const dt = Math.min(delta, 50);
    this.now += dt;
    this.run.timeMs += dt;
    const intro = this.now < this.bossIntroUntil;

    /* player input */
    if (!intro) {
      this.player.moveX = (this.keys.D.isDown ? 1 : 0) - (this.keys.A.isDown ? 1 : 0);
      this.player.moveY = (this.keys.S.isDown ? 1 : 0) - (this.keys.W.isDown ? 1 : 0);
      const pointer = this.input.activePointer;
      pointer.updateWorldPoint(this.cameras.main);
      this.player.aimX = pointer.worldX;
      this.player.aimY = pointer.worldY;
    } else {
      this.player.moveX = 0;
      this.player.moveY = 0;
    }

    this.player.update(dt);

    this.warnings.clear();
    /* enemies: activated ones tick fully */
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (!e.activated) continue;
      if (intro) continue;
      e.update(dt);
      const t = e.debugTelegraph();
      if (t) {
        const k = Phaser.Math.Clamp((this.now - t.startedAt) / (t.endsAt - t.startedAt), 0, 1);
        this.warnings.lineStyle(1.5, 0xffaa80, 0.95);
        if (t.kind !== 'strike') {
          this.warnings.lineBetween(t.x, t.y, t.tx, t.ty);
          this.warnings.lineStyle(5, 0xee4444, 0.38);
          this.warnings.lineBetween(t.x, t.y, t.tx, t.ty);
        }
        const radius = t.kind === 'strike' ? t.radius : 12;
        this.warnings.fillStyle(0xf32b48, 0.13 + k * 0.14);
        this.warnings.fillCircle(t.tx, t.ty, radius);
        this.warnings.lineStyle(1.5, 0xff906c, 0.9);
        this.warnings.strokeCircle(t.tx, t.ty, radius);
        this.warnings.lineStyle(2, 0xffdfab, 0.92);
        this.warnings.beginPath();
        this.warnings.arc(t.tx, t.ty, radius, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
        this.warnings.strokePath();
      }
    }
    /* compact corpses in place (swap-free write index) instead of allocating
       a fresh filtered array every frame */
    {
      let w = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead && e.sprite.alpha <= 0.01) {
          e.destroy();
        } else {
          this.enemies[w++] = e;
        }
      }
      this.enemies.length = w;
    }

    /* boss / champion bar emission (throttled) */
    this.bossEmitTimer -= dt;
    if (this.bossEmitTimer <= 0 && (this.bossRef?.alive || this.championRef?.alive)) {
      this.bossEmitTimer = 180;
      this.emitBossState();
    }
    if (this.bossRef && !this.bossRef.alive) this.bossRef = null;
    if (this.championRef && !this.championRef.alive) {
      this.championRef = null;
      bus.emit('boss', null);
    }

    this.player.updateThread();
    /* projectiles */
    for (const p of this.projectiles) p.update(dt);
    {
      let w = 0;
      for (let i = 0; i < this.projectiles.length; i++) {
        const p = this.projectiles[i];
        if (!p.dead) this.projectiles[w++] = p;
      }
      this.projectiles.length = w;
    }

    this.bossRef?.drawLane(this.warnings);
    /* redraw the F3 overlay once entities have settled this frame */
    if (this.debugHitboxes) this.drawDebugOverlay(this.debugHitboxes);

    /* pickups */
    for (const p of this.pickups) p.update(dt);
    {
      let w = 0;
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (!p.collected) this.pickups[w++] = p;
      }
      this.pickups.length = w;
    }

    /* room tracking */
    const rid = this.roomOfPlayer();
    if (rid !== this.currentRoomId && rid >= 0) this.enterRoom(rid);

    /* timed challenge countdown: fails open when the sand runs out */
    if (this.challengeRoomId >= 0 && this.now >= this.challengeEndsAt) {
      this.failChallenge();
    }

    /* trap plates: the warning fill animates every frame while armed */
    for (const plate of this.trapPlates) plate.tickWarning();

    /* interactables with per-frame behavior (trap plates et al.) */
    for (const it of this.interactables) it.update?.(dt);

    /* interaction prompt */
    this.updatePrompt();

    this.player.updateThread();
    drawThread(this, this.threadFx, this.debugHitboxes);
    /* death check */
    if (this.player.dying && this.state === 'running') {
      this.state = 'over';
      this.time.delayedCall(1500, () => this.finishRun(false));
      return;
    }

    if (this.state !== 'running') return;
    if (this.pendingClear >= 0 && this.now >= this.clearAt && !this.levelupOpen) {
      this.resolveClear();
      return;
    }
    /* level-up queue */
    if (
      !intro &&
      this.pendingClear < 0 &&
      this.run.pendingLevelUps > 0 &&
      !this.levelupOpen &&
      !this.boonOpen &&
      !this.chamberOpen
    ) {
      this.openLevelUp();
    }

    /* HUD + minimap emission */
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 100;
      this.emitHud();
    }
    for (const a of this.occluders)
      a.setAlpha(
        this.player.y < a.y &&
          this.player.y > a.y - a.displayHeight &&
          Math.abs(this.player.x - a.x) < a.displayWidth / 2
          ? 0.34
          : 1,
      );
  }

  private nearestInteractable: Interactable | null = null;
  private updatePrompt(): void {
    let best: Interactable | null = null;
    let bestD2 = PLAYER_BASE.interactRadius * PLAYER_BASE.interactRadius;
    for (const it of this.interactables) {
      if (!it.active || (!this.exitsReady && it instanceof CrackedWall)) continue;
      const dx = it.x - this.player.x;
      const dy = it.y - this.player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2 && this.player.lineOfSightFrom(it.x, it.y)) {
        bestD2 = d2;
        best = it;
      }
    }
    const text = best ? best.prompt : null;
    if (text !== this.promptText) {
      this.promptText = text;
      bus.emit('prompt', text ? { text } : null);
    }
    this.nearestInteractable = best;
  }

  private tryInteract(): void {
    const best = this.nearestInteractable;
    if (best && best.active) best.interact();
  }

  private showExits() {
    if (this.exitsReady) return;
    this.exitsReady = true;
    const next = this.routeRows[this.run.stage + 1];
    const pads = exits(next?.length ?? 1);
    pads.forEach((tile, i) => {
      const choice = next?.[i];
      const [label, icon] = choice
        ? rewards[choice.reward]
        : this.run.floor === MAX_FLOOR
          ? ['End the coronation', 'boss']
          : ['Descend', 'portal'];
      const x = center(tile),
        y = center(6);
      const portal = new Portal(this, x, y, label);
      portal.interact = () => this.advance(i);
      this.interactables.push(portal);
      const badge = this.add
        .image(x, y - 37, 'icon_' + icon)
        .setDisplaySize(20, 20)
        .setDepth(4001);
      const text = this.add
        .text(x, y - 61, label, {
          fontFamily: 'Georgia',
          fontStyle: 'bold',
          fontSize: '13px',
          color: '#ffe299',
          backgroundColor: '#1c1428',
          padding: { x: 7, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(4002);
      this.ambientSprites.push(badge, text);
    });
  }

  private advance(branch: number) {
    if (!this.exitsReady || this.state !== 'running' || this.run.pendingLevelUps > 0 || this.player.dying) return;
    if (this.dungeon.rooms[0].type === 'encounter' && this.run.bargains.length < this.run.floor) {
      const max = this.run.stats.maxHp;
      const heal = Math.max(0, Math.min(max - this.player.hp, Math.round(max * 0.15)));
      this.pendingShard = { id: ++this.shardSerial, floor: this.run.floor, heal, branch };
      bus.emit('shard', this.pendingShard);
      this.pauseGame('shard');
      return;
    }
    for (const p of this.pickups) p.bank();
    this.state = 'transition';
    if (!this.upcoming.length && this.run.floor === MAX_FLOOR) {
      this.finishRun(true);
      return;
    }
    this.play('doorOpen');
    this.cameras.main.fadeOut(260, 0, 0, 0);
    this.time.delayedCall(290, () => {
      this.run.hp = Math.max(1, this.player.hp);
      this.run.mana = this.player.mana;
      if (this.upcoming.length) {
        this.run.path.push(branch);
        this.startFloor(this.run.floor, this.upcoming[branch]);
      } else {
        this.run.path = [0];
        this.startFloor(this.run.floor + 1);
      }
    });
  }

  private finishRun(victory: boolean): void {
    this.state = 'over';
    const stats: RunStats = {
      bargains: this.run.bargains.slice(),
      spells: this.run.slots.map((id) => spellInfo(this.run, id)),
      seed: this.run.seed,
      floor: this.run.floor,
      level: this.run.level,
      gold: this.run.gold,
      kills: this.run.kills,
      timeMs: this.run.timeMs,
      victory,
      relics: this.run.relics.map((r) => ({ id: r.id, name: r.name, desc: r.desc, icon: r.icon })),
      boons: this.run.boons.map((b) => ({
        id: b.id,
        name: b.name,
        desc: b.desc,
        icon: b.icon,
        patron: b.patron,
        rarity: b.rarity,
      })),
      upgrades: Array.from(this.run.upgrades.entries()).map(([id, stacks]) => ({
        id,
        name: UPGRADES.find((u) => u.id === id)?.name ?? id,
        stacks,
      })),
      souls: this.run.souls,
      shards: this.run.shardReward,
      pacts: this.run.pacts.slice(),
    };
    if (!writeCheckpoint(null)) this.toast('Could not clear the saved run');
    this.refreshSaveInfo();
    if (victory) {
      this.play('victory');
      bus.emit('victory', stats);
    } else {
      bus.emit('gameover', stats);
    }
    gameAudio.setMusicMode('menu');
  }

  /* ------------------------------------------------------------------ */
  /* level-up                                                            */
  /* ------------------------------------------------------------------ */

  private openLevelUp(): void {
    const pool = availableUpgrades(this.run);
    if (pool.length === 0) {
      /* everything maxed: mend instead */
      this.run.pendingLevelUps = 0;
      this.player.heal(this.run.stats.maxHp * 0.5);
      this.toast('The dark grants pure vigor', '/assets/icons/relic_shield.png');
      return;
    }
    this.levelupOpen = true;
    const rng = new Rng(this.run.seed ^ (this.run.level - this.run.pendingLevelUps));
    const choices: UpgradeChoice[] = rng
      .shuffle(pool)
      .slice(0, Math.min(3, pool.length))
      .map((u) => ({
        id: u.id,
        name: u.name,
        desc: u.desc,
        icon: u.icon,
        stacks: this.run.stacks(u.id),
        maxStacks: u.maxStacks,
      }));
    this.pendingChoices = choices;
    this.play('levelup');
    this.fx.spawn('level_up', this.player.x, this.player.y - 10, { scale: 1.1 });
    this.emitHud();
    bus.emit('levelup', { level: this.run.level, choices });
    /* NOTE: emit the modal even if a shop/inventory pause is already open;
       otherwise the run would soft-lock with levelupOpen stuck true. */
    this.pauseGame('levelup');
  }

  private chooseUpgrade(index: number): void {
    if (!this.levelupOpen) return;
    const current = this.pendingChoices;
    if (current && index >= 0 && index < current.length) {
      this.run.hp = this.player.hp;
      this.run.mana = this.player.mana;
      this.run.addUpgrade(current[index].id);
      this.player.hp = this.run.hp;
      this.player.mana = this.run.mana;
      this.run.pendingLevelUps--;
      this.toast(`${current[index].name} accepted`, current[index].icon);
      this.emitHud();
    }
    this.levelupOpen = false;
    this.pendingChoices = null;
    if (this.run.pendingLevelUps > 0) {
      this.openLevelUp();
    } else if (this.state === 'paused' && !this.boonOpen) {
      this.resumeGame();
    }
  }

  private pendingChoices: UpgradeChoice[] | null = null;

  /* ------------------------------------------------------------------ */
  /* HUD + minimap                                                       */
  /* ------------------------------------------------------------------ */

  private emitHud(): void {
    if (!this.player || !this.run) return;
    /* rebuild the mapped relic/boon lists only when one was gained */
    if (this.hudRelics.length !== this.run.relics.length) {
      this.hudRelics = this.run.relics.map((r) => ({ id: r.id, name: r.name, desc: r.desc, icon: r.icon }));
    }
    if (this.hudBoons.length !== this.run.boons.length) {
      this.hudBoons = this.run.boons.map((b) => ({
        id: b.id,
        name: b.name,
        desc: b.desc,
        icon: b.icon,
        patron: b.patron,
        rarity: b.rarity,
      }));
    }
    const enemiesLeft = this.enemies.filter((e) => e.alive).length;
    const challengeLeft =
      this.challengeRoomId >= 0 && Number.isFinite(this.challengeEndsAt)
        ? Math.max(0, this.challengeEndsAt - this.now)
        : null;
    const hud: HudState = {
      bargains: this.run.bargains.slice(),
      thread: this.player.thread.remaining,
      marked: this.player.marked,
      bindOnly: this.player.thread.bindOnly,
      teachThread: this.run.floor === 1 && this.run.stage === 1 && enemiesLeft > 0,
      charge: this.player.progress,
      charging: this.player.charging,
      slots: [...this.run.slots],
      book: spellIds.filter((id) => this.run.ranks[id]).map((id) => spellInfo(this.run, id)),
      safe: this.isSafe(),
      objective:
        challengeLeft !== null
          ? 'Trial · ' + Math.ceil(challengeLeft / 1000) + 's'
          : enemiesLeft && !this.exitsReady
            ? 'Clear the arena · ' + enemiesLeft + ' remain'
            : this.run.stage === 0
              ? 'Move with WASD · Approach the gate and press E'
              : this.upcoming.length > 1
                ? 'Choose your next reward · E'
                : 'Approach the north gate · E',
      hp: this.player.hp,
      maxHp: this.run.stats.maxHp,
      mana: this.player.mana,
      maxMana: this.run.stats.maxMana,
      level: this.run.level,
      xp: this.run.xp,
      xpNeed: this.run.xpNeed,
      gold: this.run.gold,
      floor: this.run.floor,
      maxFloor: MAX_FLOOR,
      floorName: FLOORS[Math.min(this.run.floor, FLOORS.length) - 1].name,
      potions: { ...this.run.potions },
      challengeMs: challengeLeft,
      cooldowns: this.player.cooldownFractions(),
      relics: this.hudRelics,
      boons: this.hudBoons,
      souls: this.run.souls,
      pactCount: this.run.pacts.length,
    };
    bus.emit('hud', hud);
  }

  private emitMinimap() {
    if (this.run) bus.emit('minimap', { rows: this.routeRows, path: [...this.run.path] });
  }
  private persistSave(): void {
    if (!this.run) return;
    this.run.hp = Math.max(1, this.player?.hp ?? this.run.hp);
    this.run.mana = this.player?.mana ?? this.run.mana;
    if (!writeCheckpoint(this.run.toSave())) this.toast('Progress could not be saved on this device');
    this.refreshSaveInfo();
  }

  private refreshSaveInfo(): void {
    const data = readCheckpoint();
    if (data) {
      bus.emit('save:exists', {
        exists: true,
        info: { seed: data.seed, floor: data.floor, level: data.level, gold: data.gold, timeMs: data.timeMs },
      });
    } else {
      bus.emit('save:exists', { exists: false });
    }
  }

  /* ------------------------------------------------------------------ */
  /* camera / resize                                                     */
  /* ------------------------------------------------------------------ */

  private applyZoom(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    /* snapped to quarter steps to avoid subpixel tile seams */
    const zoom = Phaser.Math.Clamp(Math.round(Math.min(w / 760, h / 580) * 4) / 4, 1, 3);
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    if (this.dungeon) {
      const width = this.dungeon.width * TILE,
        height = this.dungeon.height * TILE;
      const padX = Math.max(0, (w / zoom - width) / 2),
        padY = Math.max(0, (h / zoom - height) / 2);
      cam.setBounds(-padX, -padY, width + padX * 2, height + padY * 2);
    }
  }

  private handleResize(): void {
    this.applyZoom();
  }
}
