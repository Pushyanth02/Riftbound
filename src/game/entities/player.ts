import { RiftThread, THREAD, type Weave } from '../thread';
import { cast } from '../casting';
import { spellInfo, type SpellId } from '../spells';
/* The player hero: movement, dodge, melee combo, spells, boons, damage, death. */
import * as Phaser from 'phaser';
import { MELEE, PLAYER_BASE, WEAPONS } from '../config';
import type { GameContext } from '../ctx';
import {
  ChargeTracker,
  MeleeTimeline,
  inMeleeSector,
  meleeCadenceFor,
  meleeSectorFor,
  type MeleeCadence,
  type MeleePhase,
} from '../combat';
import { Entity, dist2, gridLineOfSight, moveGrid } from './base';
import type { Enemy } from './enemy';

const BODY_HALF_W = 11;
const BODY_HALF_H = 7;

export class Player extends Entity {
  private ctx: GameContext;
  hp = 100;
  mana = 60;
  moveX = 0;
  moveY = 0;
  aimX = 1;
  aimY = 0;
  /** last movement heading in radians (minimap arrow) */
  heading = 0;
  private facingLeft = false;
  private moving = false;

  readonly thread = new RiftThread();
  marked = 0;

  updateThread() {
    if (this.dying || this.ctx.dungeon.rooms[0].cleared) this.thread.clear();
    return this.thread.update(this.ctx, this.ctx.now, this, THREAD.range + (this.ctx.run.bargains[2] === 'wear' ? 64 : 0));
  }

  private weave(action: Weave) {
    const { thread, ctx } = this;
    if (!this.updateThread() || (thread.bindOnly && action === 'cut')) return;
    const { weapon, stats, bargains } = ctx.run;
    // Snapshot before any knockback, summon or death can change the selection.
    const targets = ctx.enemies.filter(e => e.alive && e.activated && thread.touches(ctx, this, e));
    const cut = action === 'cut';
    if (!cut && bargains[1] === 'wear') ctx.dispelBolts();
    if (!thread.spend(action, ctx.now, weapon === 'knife' && targets.length > 0)) return;
    ctx.play(cut ? 'cut' : 'bind');
    ctx.fx.spawn(cut ? 'crit_hit' : 'frozen_chill', thread.x, thread.y, { scale: 0.65, tint: 0xc99aff });
    if (cut && bargains[0] === 'wear') {
      ctx.fx.spawn('shockwave', thread.x, thread.y, { scale: 0.65 });
      for (const e of ctx.enemies) {
        if (!e.alive || !e.activated || targets.includes(e) ||
          dist2(thread.x, thread.y, e.x, e.y) > (40 + e.radius) ** 2 ||
          !gridLineOfSight(ctx, thread.x, thread.y, e.x, e.y)) continue;
        e.takeDamage(stats.meleeDamage * 0.25 * (e.isBoss || e.isChampion ? stats.bossDmgMult : 1),
          { sourceX: thread.x, sourceY: thread.y, knockback: 0, crit: false });
      }
    }
    for (const e of targets) {
      const major = e.isBoss || e.isChampion;
      if (!cut && !major) e.applySlow(THREAD.slow, THREAD.slowMs);
      else {
        const damage = stats.meleeDamage * (cut ? THREAD.cut : THREAD.bossBind) * (major ? stats.bossDmgMult : 1);
        e.takeDamage(damage, { sourceX: this.x, sourceY: this.y, knockback: 0, crit: false, noStagger: !cut });
      }
      if (cut && weapon === 'cleaver' && e.alive && !major && e.def.behavior !== 'heavy') {
        const dx = thread.x - e.x, dy = thread.y - e.y;
        const k = Math.min(1, 32 / (Math.hypot(dx, dy) || 1));
        const pos = moveGrid(ctx, e.x, e.y, dx * k, dy * k, BODY_HALF_W, BODY_HALF_H);
        e.setPos(pos.x, pos.y);
      }
      ctx.fx.spawn(cut ? 'hit_spark' : 'frozen_chill', e.x, e.y - 10, { tint: cut ? 0xe4baff : 0x65d9d0 });
    }
  }

  /* dodge */
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private dodgeVX = 0;
  private dodgeVY = 0;
  private trailAt = 0;
  private dodgeChillAt = 0;

  /* melee + charge (deterministic core lives in src/game/combat.ts) */
  private readonly melee = new MeleeTimeline();
  private readonly charge = new ChargeTracker(PLAYER_BASE.boltChargeMs);
  private velocityX = 0;
  private velocityY = 0;

  /* cooldowns (timestamps) */
  private ready: Partial<Record<SpellId, number>> = {};
  charging: SpellId | null = null;
  private dashStrike = false;
  private struck = new Set<Enemy>();
  private castUntil = 0;
  private glowAt = 0;
  /* damage state */
  private invulnUntil = 0;
  private hurtUntil = 0;
  private deathAt = 0;
  private tempArmor = 0;
  private tempArmorUntil = 0;
  dying = false;

  constructor(ctx: GameContext, x: number, y: number) {
    super(ctx.add.sprite(x, y, 'char_player_idle', 0));
    this.ctx = ctx;
    this.radius = 12;
    this.hp = ctx.run.stats.maxHp;
    this.mana = ctx.run.stats.maxMana;
    this.setPos(x, y);
    this.attachShadow(26, 9, 0.3);
    this.sprite.setOrigin(0.5, 0.62).setScale(1.4);
    this.sprite.play('player_idle');
  }

  get invulnerable(): boolean {
    return this.ctx.now < this.invulnUntil || this.ctx.now < this.dodgeUntil || this.dying;
  }

  get aimAngle(): number {
    return Math.atan2(this.aimY - this.y, this.aimX - this.x);
  }

  /* ------------------------------ input hooks ------------------------------ */

  queueMelee(): void {
    if (this.dying) return;
    if (this.ctx.now < this.dodgeUntil) {
      if (!this.dashStrike) {
        this.dashStrike = true;
        this.ctx.play('whirl');
        this.ctx.fx.spawn('greatsword', this.x, this.y - 8, {
          duration: 220,
          angle: (Math.atan2(this.dodgeVY, this.dodgeVX) * 180) / Math.PI,
        });
      }
      return;
    }
    if (this.charge.active || this.ctx.now < this.castUntil) return;
    const ev = this.melee.queue(this.ctx.now, this.cadence(), this.ctx.run.stats.meleeCooldown, this.dodgeUntil);
    if (ev) this.onSwingStart();
  }

  private cadence(): MeleeCadence {
    return meleeCadenceFor(this.ctx.run.weapon);
  }

  /** Visual + movement payload fired the frame a swing begins. */
  private onSwingStart(): void {
    const combo = this.melee.comboIndex;
    const cad = this.cadence();
    this.sprite.play({ key: 'player_atk' + combo, duration: cad.activeMs + cad.windupMs + cad.recoverMs });
    this.sprite.chain('player_idle');
    /* small weighty lunge toward the aim */
    const angle = this.aimAngle;
    const lunge = combo === 3 ? MELEE.lungeFinisherPx : MELEE.lungePx;
    const moved = moveGrid(
      this.ctx,
      this.x,
      this.y,
      Math.cos(angle) * lunge,
      Math.sin(angle) * lunge,
      BODY_HALF_W,
      BODY_HALF_H,
    );
    this.setPos(moved.x, moved.y);
    this.faceByAngle(angle);
  }

  beginSpell(index: number) {
    const { run, now } = this.ctx;
    const id = run.slots[index];
    if (
      !id ||
      this.dying ||
      this.charge.active ||
      now < this.dodgeUntil ||
      now < this.castUntil ||
      now < (this.ready[id] ?? 0) ||
      this.mana < spellInfo(run, id).mana
    )
      return;
    this.melee.cancel();
    this.charging = id;
    this.charge.begin(now);
  }
  get progress() {
    return this.charge.progress(this.ctx.now);
  }
  cancelCharge() {
    this.charging = null;
    this.charge.cancel();
  }
  releaseSpell(index: number) {
    const { run, now } = this.ctx;
    const id = this.charging;
    if (!id || id !== run.slots[index]) return;
    const spell = spellInfo(run, id);
    const empowered = this.charge.fullyCharged(now) && this.mana >= spell.mana + PLAYER_BASE.boltChargeMana;
    this.cancelCharge();
    if (this.dying || this.mana < spell.mana) return;
    this.mana -= spell.mana + (empowered ? PLAYER_BASE.boltChargeMana : 0);
    this.ready[id] = now + spell.cooldown;
    this.castUntil = now + 145;
    this.sprite.play({ key: 'player_atk2', duration: 170 });
    if (empowered) this.weave('bind');
    cast(this.ctx, spell, empowered, this.onCrit.bind(this));
  }

  private onCrit(x: number, y: number, damage: number, target: Enemy): void {
    const stats = this.ctx.run.stats;
    if (stats.critBlastPct > 0) this.ctx.critBlast(x, y, damage * stats.critBlastPct);
    if (stats.chainLightningPct > 0)
      this.ctx.chainLightning(target.x, target.y, damage * stats.chainLightningPct, target);
  }

  dodge(): void {
    if (this.dying) return;
    const stats = this.ctx.run.stats;
    if (this.ctx.now < this.dodgeReadyAt || this.ctx.now < this.dodgeUntil) return;
    let dx = this.moveX;
    let dy = this.moveY;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.aimAngle);
      dy = Math.sin(this.aimAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    this.dodgeVX = (dx / len) * PLAYER_BASE.dodgeSpeed;
    this.dodgeVY = (dy / len) * PLAYER_BASE.dodgeSpeed;
    this.thread.start(this);
    this.dashStrike = false;
    this.struck.clear();
    this.dodgeUntil = this.ctx.now + PLAYER_BASE.dodgeMs;
    this.dodgeReadyAt = this.dodgeUntil + stats.dodgeCooldown;
    this.melee.cancel();
    this.cancelCharge();
    this.velocityX = 0;
    this.velocityY = 0;
    this.dodgeChillAt = 0;
    this.ctx.fx.spawn('blink_dash', this.x, this.y - 6, {
      angle: Phaser.Math.RadToDeg(Math.atan2(this.dodgeVY, this.dodgeVX)),
      scale: 0.9,
      depth: this.y,
    });
    this.ctx.play('dodge');
  }

  usePotion(kind: 'health' | 'mana'): boolean {
    if (this.dying) return false;
    const run = this.ctx.run;
    if (kind === 'health') {
      if (run.potions.health <= 0 || this.hp >= run.stats.maxHp) return false;
      run.potions.health--;
      this.heal(run.stats.maxHp * run.stats.healPotionPct);
    } else {
      if (run.potions.mana <= 0 || this.mana >= run.stats.maxMana) return false;
      run.potions.mana--;
      this.mana = Math.min(run.stats.maxMana, this.mana + run.stats.maxMana * run.stats.manaPotionPct);
      this.ctx.fx.spawn('mana_pickup', this.x, this.y - 10, { scale: 1.2 });
    }
    this.ctx.play('potion');
    return true;
  }

  heal(amount: number): void {
    if (this.dying) return;
    const before = this.hp;
    this.hp = Math.min(this.ctx.run.stats.maxHp, this.hp + amount);
    const gained = this.hp - before;
    if (gained >= 1) {
      this.ctx.fx.damageNumber(this.x, this.y - 30, gained, false, true);
      this.ctx.fx.spawn('holy_heal', this.x, this.y - 8, { scale: 0.8, depth: this.y - 1 });
    }
  }

  takeDamage(amount: number, sourceX: number, sourceY: number): void {
    if (this.invulnerable) return;
    this.cancelCharge();
    const stats = this.ctx.run.stats;
    let armor = stats.armor + (this.ctx.now < this.tempArmorUntil ? this.tempArmor : 0);
    let dealt = Math.max(1, amount - armor);
    /* Ashen Hide: softened below 35% health */
    if (stats.lowHpDamageCut > 0 && this.hp / stats.maxHp < 0.35) {
      dealt = Math.max(1, Math.round(dealt * (1 - stats.lowHpDamageCut)));
    }
    this.hp -= dealt;
    this.invulnUntil = this.ctx.now + stats.invulnMs;
    this.hurtUntil = this.ctx.now + 220;
    this.ctx.fx.damageNumber(this.x, this.y - 34, dealt, false);
    this.ctx.fx.spawn('blood_splat', this.x, this.y - 10, { scale: 0.7 });
    this.ctx.fx.shake(0.006, 160);
    this.ctx.fx.hitstop(45);
    this.ctx.play('hurt');
    /* Glacial Aegis: harden after a hit */
    if (stats.postHitArmor > 0) {
      this.tempArmor = stats.postHitArmor;
      this.tempArmorUntil = this.ctx.now + stats.postHitArmorMs;
      this.ctx.fx.spawn('frozen_chill', this.x, this.y - 12, { scale: 0.9, depth: this.y - 1 });
    }
    /* knockback away from the source */
    const ang = Math.atan2(this.y - sourceY, this.x - sourceX);
    const moved = moveGrid(this.ctx, this.x, this.y, Math.cos(ang) * 14, Math.sin(ang) * 14, BODY_HALF_W, BODY_HALF_H);
    this.setPos(moved.x, moved.y);
    this.flashHurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = true;
      this.deathAt = this.ctx.now;
      this.sprite.play('player_death');
      this.sprite.setDepth(this.y + 400);
      this.ctx.fx.shake(0.01, 400);
      this.ctx.play('death');
    }
  }

  private flashHurt(): void {
    this.sprite.setTintFill(0xe8dcc9);
    this.ctx.time.delayedCall(70, () => {
      if (this.sprite.active && !this.dying) this.sprite.clearTint();
    });
  }

  private faceByAngle(angle: number): void {
    const left = Math.cos(angle) < 0;
    if (left !== this.facingLeft) {
      this.facingLeft = left;
      this.sprite.setFlipX(left);
    }
  }

  /* ------------------------------ update ------------------------------ */

  update(dt: number): void {
    if (this.dying) {
      if (this.sprite.anims.currentAnim?.key !== 'player_death') this.sprite.play('player_death');
      return;
    }
    const stats = this.ctx.run.stats;
    this.mana = Math.min(stats.maxMana, this.mana + (stats.manaRegen * dt) / 1000);

    /* face the aim direction */
    this.faceByAngle(this.aimAngle);

    /* dodge movement */
    if (this.ctx.now < this.dodgeUntil) {
      const step = (PLAYER_BASE.dodgeSpeed * dt) / 1000;
      const moved = moveGrid(
        this.ctx,
        this.x,
        this.y,
        (this.dodgeVX / PLAYER_BASE.dodgeSpeed) * step,
        (this.dodgeVY / PLAYER_BASE.dodgeSpeed) * step,
        BODY_HALF_W,
        BODY_HALF_H,
      );
      this.setPos(moved.x, moved.y);
      /* Rime Veil: chill foes you dodge past */
      if (stats.dodgeChillMs > 0 && this.ctx.now > this.dodgeChillAt) {
        this.dodgeChillAt = this.ctx.now + 110;
        for (const e of this.ctx.enemies) {
          if (e.dead || !e.activated) continue;
          const r = 42 + e.radius;
          if (dist2(this.x, this.y, e.x, e.y) <= r * r && this.lineOfSightFrom(e.x, e.y)) {
            e.applySlow(0.5, stats.dodgeChillMs);
          }
        }
      }
      if (!this.ctx.reducedFx && this.ctx.now > this.trailAt) {
        this.trailAt = this.ctx.now + 45;
        const ghost = this.ctx.fx
          .acquire(this.x, this.y, this.sprite.texture.key)
          .setFrame(this.sprite.frame.name)
          .setScale(this.sprite.scaleX);
        ghost.setOrigin(0.5, 0.62);
        ghost.setFlipX(this.facingLeft);
        ghost.setAlpha(0.35);
        ghost.setTint(0x9868e8);
        ghost.setDepth(this.y - 1);
        this.ctx.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => this.ctx.fx.recycle(ghost) });
      }
      if (this.dashStrike) {
        for (const e of this.ctx.enemies) {
          if (!e.alive || !e.activated || this.struck.has(e) || !this.withinContact(e.x, e.y, 43)) continue;
          this.struck.add(e);
          e.takeDamage(stats.meleeDamage * 1.3 * (e.isBoss || e.isChampion ? stats.bossDmgMult : 1), {
            sourceX: this.x,
            sourceY: this.y,
            knockback: 135,
            crit: false,
          });
          this.mana = Math.min(stats.maxMana, this.mana + 4);
        }
      }
      this.updateAnim('dodge');
      return;
    }

    this.thread.finish(this.ctx.now, this, this.ctx.run.weapon === 'sword');
    if (this.charge.active && this.ctx.now >= this.glowAt) {
      this.glowAt = this.ctx.now + 125;
      this.ctx.fx.spawn('magic_circle', this.x, this.y, {
        depth: this.y - 1,
        scale: 0.28 + 0.45 * this.progress,
        tint: this.progress >= 1 ? 0xffce77 : 0xb691ff,
        duration: 165,
      });
    }
    /* melee phases */
    this.updateMeleePhase();

    /* movement */
    let vx = this.moveX;
    let vy = this.moveY;
    const len = Math.hypot(vx, vy);
    if (len > 0) {
      vx /= len;
      vy /= len;
      this.heading = Math.atan2(vy, vx);
    }
    const response = len > 0 ? PLAYER_BASE.accelerationMs : PLAYER_BASE.brakingMs;
    const targetX = vx * stats.moveSpeed;
    const targetY = vy * stats.moveSpeed;
    const difference = Math.hypot(targetX - this.velocityX, targetY - this.velocityY);
    const fraction = difference ? Math.min(1, (stats.moveSpeed * dt) / response / difference) : 1;
    this.velocityX += (targetX - this.velocityX) * fraction;
    this.velocityY += (targetY - this.velocityY) * fraction;
    this.moving = this.velocityX !== 0 || this.velocityY !== 0;
    if (this.moving) {
      const step = dt / 1000;
      const moved = moveGrid(
        this.ctx,
        this.x,
        this.y,
        this.velocityX * step,
        this.velocityY * step,
        BODY_HALF_W,
        BODY_HALF_H,
      );
      this.setPos(moved.x, moved.y);
    }

    if (this.ctx.now < this.castUntil) return;
    /* animation state */
    if (this.melee.phase === 'none' && this.ctx.now > this.hurtUntil) {
      this.updateAnim(this.moving ? 'walk' : 'idle');
    } else if (this.ctx.now <= this.hurtUntil && this.melee.phase === 'none') {
      this.updateAnim('hurt');
    }

    /* invulnerability blink */
    this.sprite.setAlpha(this.ctx.now < this.invulnUntil ? 0.55 + 0.45 * Math.abs(Math.sin(this.ctx.now / 60)) : 1);
  }

  private updateMeleePhase(): void {
    const now = this.ctx.now;
    const ev = this.melee.tick(now, this.cadence(), this.ctx.run.stats.meleeCooldown, this.aimAngle, this.dodgeUntil);
    if (ev?.type === 'active-start' && this.melee.comboIndex === 3) this.weave('cut');
    /* the active window keeps accepting targets that enter the arc */
    if (this.melee.phase === 'active' && now < this.melee.phaseUntil) this.resolveMeleeHits();
    if (!ev) return;
    if (ev.type === 'swing-start') {
      this.onSwingStart();
    } else if (ev.type === 'active-start') {
      this.resolveMeleeHits();
      /* deploy the slash VFX along the locked swing angle */
      const angle = ev.angle;
      const isThird = this.melee.comboIndex === 3;
      const fxKey = isThird ? 'greatsword' : 'melee_combo';
      const reach = meleeSectorFor(this.ctx.run.weapon, this.melee.comboIndex).reach;
      this.ctx.fx.spawn(fxKey, this.x + Math.cos(angle) * reach * 0.55, this.y - 8 + Math.sin(angle) * reach * 0.55, {
        angle: Phaser.Math.RadToDeg(angle),
        scale: (isThird ? 1.35 : 1.05) * WEAPONS[this.ctx.run.weapon].reach,
        flipY: Math.abs(Phaser.Math.Angle.Wrap(angle)) > Math.PI / 2,
        depth: this.y + 2,
      });
      this.ctx.play('swing');
    }
  }

  private resolveMeleeHits(): void {
    const stats = this.ctx.run.stats;
    const isThird = this.melee.comboIndex === 3;
    const sector = meleeSectorFor(this.ctx.run.weapon, this.melee.comboIndex);
    const aim = this.melee.swingAngle;
    for (const e of this.ctx.enemies) {
      if (e.dead || !e.activated || this.melee.hitSet.has(e)) continue;
      if (!inMeleeSector(this.x, this.y, aim, sector.reach, sector.arcRad, e.x, e.y, e.radius)) continue;
      if (!this.lineOfSightFrom(e.x, e.y)) continue;
      this.melee.hitSet.add(e);
      const crit = Math.random() < stats.critChance + (isThird && this.ctx.run.weapon === 'knife' ? 0.32 : 0);
      const weapon = this.ctx.run.weapon;
      this.mana = Math.min(stats.maxMana, this.mana + (isThird ? 7 : 3));
      const comboMult = isThird
        ? weapon === 'cleaver'
          ? 1.85
          : weapon === 'knife'
            ? 1.55
            : MELEE.finisherDamageMult
        : 1;
      let damage = stats.meleeDamage * comboMult * (crit ? stats.critMult : 1);
      if (e.isBoss || e.isChampion) damage *= stats.bossDmgMult;
      e.takeDamage(damage, {
        sourceX: this.x,
        sourceY: this.y,
        knockback: isThird && weapon !== 'knife' ? 235 : crit ? 170 : 110,
        crit,
      });
      if (crit) this.onCrit(this.x, this.y, damage, e);
      if (stats.lifesteal > 0) this.heal(damage * stats.lifesteal);
    }
  }

  private updateAnim(anim: 'idle' | 'walk' | 'hurt' | 'dodge'): void {
    const key = `player_${anim === 'dodge' ? 'walk' : anim}`;
    if (this.sprite.anims.currentAnim?.key !== key) {
      this.sprite.play(key);
    }
  }

  /** Distance from a point to the player's body (for enemy contact checks). */
  withinContact(x: number, y: number, radius: number): boolean {
    const d2 = dist2(this.x, this.y, x, y);
    const r = radius + this.radius;
    return d2 <= r * r && this.lineOfSightFrom(x, y);
  }

  /** Remaining cooldown fractions (0 = ready) for the HUD. */
  cooldownFractions() {
    const now = this.ctx.now;
    const stats = this.ctx.run.stats;
    const frac = (readyAt: number, cd: number): number => Math.max(0, Math.min(1, (readyAt - now) / Math.max(1, cd)));
    return {
      melee: frac(this.melee.readyAt, stats.meleeCooldown),
      spells: Object.fromEntries(
        this.ctx.run.slots.map((id) => [id, frac(this.ready[id] ?? 0, spellInfo(this.ctx.run, id).cooldown)]),
      ),
      dodge: frac(this.dodgeReadyAt, stats.dodgeCooldown),
    };
  }

  lineOfSightFrom(x: number, y: number): boolean {
    return gridLineOfSight(this.ctx, x, y, this.x, this.y);
  }

  /** F3 debug: live melee info for the sector overlay (null when idle). */
  debugMelee(): { phase: MeleePhase; angle: number; reach: number; arcRad: number; remainingMs: number } | null {
    const m = this.melee;
    if (m.phase === 'none') return null;
    const sector = meleeSectorFor(this.ctx.run.weapon, m.comboIndex);
    return {
      phase: m.phase,
      /* during windup show where the swing would lock if aimed now */
      angle: m.phase === 'windup' ? this.aimAngle : m.swingAngle,
      reach: sector.reach,
      arcRad: sector.arcRad,
      remainingMs: Math.max(0, m.phaseUntil - this.ctx.now),
    };
  }
}
