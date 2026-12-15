/* Entity base + grid collision helpers shared by all world entities. */
import * as Phaser from 'phaser';

export { gridLineOfSight } from '../sight';

export { moveGrid, feetWalkable, type GridWorld } from '../collision';
export type EntityState = 'idle' | 'active' | 'dead';

export abstract class Entity {
  sprite: Phaser.GameObjects.Sprite;
  x = 0;
  y = 0;
  radius = 12;
  state: EntityState = 'idle';
  dead = false;
  protected shadow: Phaser.GameObjects.Image | null = null;

  constructor(sprite: Phaser.GameObjects.Sprite) {
    this.sprite = sprite;
  }

  get pos(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /** Ground ellipse that keeps characters visually planted. */
  protected attachShadow(w: number, h: number, alpha = 0.34): void {
    if (this.shadow || !this.sprite.scene) return;
    this.shadow = this.sprite.scene.add.image(this.x, this.y, 'entity_shadow');
    this.shadow.setDisplaySize(w, h);
    this.shadow.setAlpha(alpha);
    this.shadow.setTint(0x0e0a14);
    this.shadow.setDepth(this.y - 2);
  }

  setPos(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.sprite.setPosition(x, y);
    /* skip redundant depth writes: setDepth dirties the display list and
       forces a full re-sort of every child, so only mark it when the
       Y-ordering actually changed */
    if (this.sprite.depth !== y) this.sprite.setDepth(y);
    if (this.shadow) {
      this.shadow.setPosition(x, y + 1);
      if (this.shadow.depth !== y - 2) this.shadow.setDepth(y - 2);
    }
  }

  abstract update(dt: number): void;

  destroy(): void {
    this.shadow?.destroy();
    this.shadow = null;
    this.sprite.destroy();
  }
}

/** Distance helper without allocations. */
export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
