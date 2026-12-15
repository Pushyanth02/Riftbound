/* VFX spawner, floating damage numbers, camera feedback, hit-stop. */
import * as Phaser from 'phaser';
import { fxMeta, type EffectKey } from './assets';
import { gameAudio } from './audio';

export interface FxOptions {
  angle?: number;
  scale?: number;
  depth?: number;
  duration?: number; // overrides for looping effects
  flipY?: boolean;
  alpha?: number;
  tint?: number;
  onDone?: () => void;
}

export class FxSystem {
  private scene: Phaser.Scene;
  private active = 0;
  private free: Phaser.GameObjects.Sprite[] = [];
  private leased = new Set<Phaser.GameObjects.Sprite>();
  private warnings = new Set<Phaser.GameObjects.Graphics>();

  acquire(x: number, y: number, key: string) {
    const s = this.free.pop() ?? this.scene.add.sprite(x, y, key);
    s.setTexture(key, 0)
      .setPosition(x, y)
      .setActive(true)
      .setVisible(true)
      .setDepth(y)
      .setOrigin(0.5)
      .setScale(1)
      .clearTint()
      .setAlpha(1)
      .setRotation(0)
      .setFlip(false, false);
    s.anims.timeScale = 1;
    this.leased.add(s);
    return s;
  }
  recycle(s: Phaser.GameObjects.Sprite) {
    if (!this.leased.delete(s)) return;
    s.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
    s.stop();
    s.setActive(false).setVisible(false);
    if (this.free.length < 112) this.free.push(s);
    else s.destroy();
  }
  /** Hazard graphics are never dropped by the cosmetic effect budget. */
  warning(x: number, y: number, r: number, ms: number, live: () => boolean) {
    const ring = this.scene.add.graphics().setDepth(6600);
    this.warnings.add(ring);
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      onUpdate: (t) => {
        ring.clear();
        if (!live()) return;
        const k = t.getValue() ?? 0;
        ring.fillStyle(0xfb2742, 0.17 + k * 0.16);
        ring.fillCircle(x, y, r);
        ring.lineStyle(1.5, 0xff9f84);
        ring.strokeCircle(x, y, r);
        ring.lineStyle(2, 0xffecbe);
        ring.strokeCircle(x, y, r * k);
      },
      onComplete: () => {
        this.warnings.delete(ring);
        ring.destroy();
      },
    });
  }
  private maxActive = 46;
  private maxActiveReduced = 22;
  private numbers: Phaser.GameObjects.Text[] = [];
  private numberPool: Phaser.GameObjects.Text[] = [];
  private live = new Set<Phaser.GameObjects.Sprite>();
  hitstopUntil = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /** Destroy every live effect (used when a floor is torn down). */
  clearAll(): void {
    for (const s of this.leased) this.recycle(s);
    for (const w of this.warnings) w.destroy();
    this.warnings.clear();
    this.hitstopUntil = 0;
    this.live.clear();
    this.active = 0;
    for (const n of this.numbers) n.destroy();
    this.numbers = [];
  }

  get reduced(): boolean {
    return (this.scene.game as Phaser.Game & { riftReducedFx?: boolean }).riftReducedFx === true;
  }

  /** Spawn a one-shot (or timed loop) effect. Returns the sprite or null. */
  spawn(key: EffectKey, x: number, y: number, opts: FxOptions = {}): Phaser.GameObjects.Sprite | null {
    const meta = fxMeta[key];
    if (!meta) return null;
    const budget = this.reduced ? this.maxActiveReduced : this.maxActive;
    if (this.reduced && ['blood_splat', 'slime_splat', 'embers', 'magic_motes', 'dark_mist'].includes(key)) return null;
    if (this.active >= budget && opts.depth !== 9999) return null;

    const texKey = `fx_${key}`;
    const sprite = this.acquire(x, y, texKey);
    /* origin at the effect's authored pivot */
    sprite.setOrigin(meta.pivot[0] / meta.frameW, meta.pivot[1] / meta.frameH);
    if (opts.angle !== undefined) sprite.setRotation(Phaser.Math.DegToRad(opts.angle));
    if (opts.scale !== undefined) sprite.setScale(opts.scale);
    if (opts.alpha !== undefined) sprite.setAlpha(opts.alpha);
    if (opts.tint !== undefined) sprite.setTint(opts.tint);
    if (opts.flipY) sprite.setFlipY(true);
    sprite.setDepth(opts.depth ?? 4000);
    this.active++;
    this.live.add(sprite);

    const animKey = `fx_${key}`;
    const finish = () => {
      this.active = Math.max(0, this.active - 1);
      this.live.delete(sprite);
      this.recycle(sprite);
      opts.onDone?.();
    };
    const short = key === 'hit_spark' || key === 'crit_hit' || key === 'blood_splat' || key === 'slime_splat';
    const duration =
      opts.duration ??
      (short ? 190 : key === 'greatsword' || key === 'melee_combo' || key === 'blink_dash' ? 245 : undefined);
    if (meta.loop) {
      sprite.play(animKey);
      this.scene.time.delayedCall(duration ?? 2500, finish);
    } else {
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, finish);
      sprite.play(animKey);
      if (duration) sprite.anims.timeScale = meta.durations.reduce((a, b) => a + b, 0) / duration;
      else sprite.anims.timeScale = 1;
    }
    return sprite;
  }

  /** Ground-level effect that Y-sorts with entities. */
  spawnGround(key: EffectKey, x: number, y: number, opts: FxOptions = {}): Phaser.GameObjects.Sprite | null {
    return this.spawn(key, x, y, { ...opts, depth: opts.depth ?? y });
  }

  /** Floating damage number. */
  damageNumber(x: number, y: number, amount: number, crit: boolean, healed = false): void {
    let text = this.numberPool.pop();
    if (!text) {
      text = this.scene.add.text(x, y, '', {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: `${crit ? 22 : 16}px`,
        fontStyle: 'bold',
        color: '#E8DCC9',
        stroke: '#140E1D',
        strokeThickness: 3,
      });
      text.setOrigin(0.5);
      if (this.scene.game.renderer.type === Phaser.WEBGL) text.setResolution(2);
    }
    text.setText(healed ? `+${Math.round(amount)}` : `${Math.round(amount)}`);
    const style = text.style;
    style.setColor(healed ? '#65D9D0' : crit ? '#D9AD62' : '#E8DCC9');
    style.setFontSize(crit ? 22 : 16);
    text.setPosition(x + Phaser.Math.Between(-6, 6), y - 8);
    text.setAlpha(1);
    text.setScale(crit ? 1.25 : 1);
    text.setDepth(8000);
    text.setActive(true).setVisible(true);
    this.numbers.push(text);

    this.scene.tweens.add({
      targets: text,
      y: y - (crit ? 46 : 34),
      alpha: 0,
      duration: crit ? 760 : 620,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.numbers = this.numbers.filter((n) => n !== text);
        text.setActive(false).setVisible(false);
        this.numberPool.push(text);
      },
    });
  }

  shake(intensity = 0.004, duration = 120): void {
    if ((this.scene.game as Phaser.Game & { riftShake?: boolean }).riftShake === false) return;
    this.scene.cameras.main.shake(duration, intensity);
  }

  hitstop(ms: number): void {
    this.hitstopUntil = Math.max(this.hitstopUntil, this.scene.time.now + ms);
  }

  flashScreen(color = 0x9868e8, alpha = 0.18): void {
    if (this.reduced) return;
    const cam = this.scene.cameras.main;
    cam.flash(160, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff, false);
    void alpha;
  }

  /** Impact package: spark + shake + sound. */
  impact(x: number, y: number, crit: boolean): void {
    this.spawn(crit ? 'crit_hit' : 'hit_spark', x, y, { scale: crit ? 1.2 : 0.9 });
    if (crit) {
      this.hitstop(80);
      this.shake(0.006, 140);
      gameAudio.play('crit');
    } else {
      this.shake(0.0025, 90);
      gameAudio.play('hit');
    }
  }

  destroy(): void {
    for (const n of this.numbers) n.destroy();
    for (const n of this.numberPool) n.destroy();
    this.numbers = [];
    this.numberPool = [];
  }
}
