import { TILE } from './config';
import type { GridWorld } from './collision';

/** One reverse breadth-first search serves every pursuer, including reinforcements. */
export class EncounterState {
  private field = new Int16Array(0);
  private queue = new Int32Array(0);
  private target = -1;
  private refreshAt = 0;
  private nextAttack = 0;
  private lastImpact = -1000;
  private waypoint = { x: 0, y: 0 };
  reserve(now: number, windup: number) {
    const impact = now + windup;
    if (now < this.nextAttack || Math.abs(impact - this.lastImpact) < 210) return false;
    this.nextAttack = now + 265;
    this.lastImpact = impact;
    return true;
  }
  steer(world: GridWorld, now: number, x: number, y: number, tx: number, ty: number) {
    const { width: w, height: h } = world.dungeon;
    const index = Math.floor(y / TILE) * w + Math.floor(x / TILE);
    const target = Math.floor(ty / TILE) * w + Math.floor(tx / TILE);
    if (this.field.length !== w * h) {
      this.field = new Int16Array(w * h);
      this.queue = new Int32Array(w * h);
      this.target = -1;
    }
    const field = this.field;
    if (target !== this.target || now >= this.refreshAt) {
      this.target = target;
      this.refreshAt = now + 300;
      field.fill(-1);
      field[target] = 0;
      this.queue[0] = target;
      let end = 1;
      const offsets = [-1, 1, -w, w];
      for (let i = 0; i < end; i++) {
        const at = this.queue[i];
        for (const off of offsets) {
          const next = at + off;
          if (field[next] !== -1 || !world.walkableAtPx(((next % w) + 0.5) * TILE, (Math.floor(next / w) + 0.5) * TILE))
            continue;
          field[next] = field[at] + 1;
          this.queue[end++] = next;
        }
      }
    }
    let best = index;
    for (let i = 0; i < 4; i++) {
      const next = index + (i === 0 ? 1 : i === 1 ? -1 : i === 2 ? w : -w);
      if (field[next] >= 0 && field[next] < field[best]) best = next;
    }
    this.waypoint.x = ((best % w) + 0.5) * TILE;
    this.waypoint.y = (Math.floor(best / w) + 0.5) * TILE;
    return this.waypoint;
  }
}
