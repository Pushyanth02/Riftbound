import { gridLineOfSight } from './sight';

type World = Parameters<typeof gridLineOfSight>[0];
interface Point { x: number; y: number }
interface Body extends Point { radius: number }
export type Weave = 'cut' | 'bind';
export const THREAD = {
  minDash: 32, range: 192, duration: 2400, radius: 6,
  cut: 0.45, bossBind: 0.2, slow: 0.5, slowMs: 1200,
} as const;

/** Circle vs finite segment, including end caps. Check cover at the closest point. */
export function touchesLine(world: World, a: Point, b: Point, body: Body, width: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((body.x - a.x) * dx + (body.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  const x = a.x + dx * t, y = a.y + dy * t;
  return (x - body.x) ** 2 + (y - body.y) ** 2 <= (width + body.radius) ** 2 &&
    gridLineOfSight(world, x, y, body.x, body.y);
}

/** Room-local, driven solely by scene time. The anchor also records the last dash. */
export class RiftThread {
  x = 0;
  y = 0;
  end: Point | null = null;
  private drawing = false;
  private expires = 0;
  remaining = 0;
  block = false;
  bindOnly = false;
  last: Weave | 'blocked' | 'expired' | 'range' | null = null;

  start(p: Point) {
    this.clear();
    this.x = p.x;
    this.y = p.y;
    this.drawing = true;
    this.end = null;
    this.last = null;
  }

  finish(now: number, p: Point, shield: boolean) {
    if (!this.drawing) return;
    this.drawing = false;
    this.end = { x: p.x, y: p.y };
    if (Math.hypot(p.x - this.x, p.y - this.y) < THREAD.minDash) return;
    this.block = shield;
    this.expires = now + THREAD.duration;
    this.remaining = 1;
  }

  clear() {
    this.drawing = this.block = this.bindOnly = false;
    this.remaining = this.expires = 0;
  }

  update(world: World, now: number, p: Point, range: number): boolean {
    if (!this.remaining) return false;
    if (now >= this.expires) this.last = 'expired';
    else if ((p.x - this.x) ** 2 + (p.y - this.y) ** 2 > range ** 2) this.last = 'range';
    else if (!gridLineOfSight(world, this.x, this.y, p.x, p.y)) this.last = 'blocked';
    else {
      this.remaining = (this.expires - now) / (this.bindOnly ? 1000 : THREAD.duration);
      return true;
    }
    this.clear();
    return false;
  }

  touches(world: World, p: Point, target: Body) {
    return this.remaining > 0 && touchesLine(world, this, p, target, THREAD.radius);
  }

  spend(action: Weave, now: number, followUp: boolean) {
    if (!this.remaining || now >= this.expires || (action === 'cut' && this.bindOnly)) return false;
    this.last = action;
    this.clear();
    if (followUp && action === 'cut') {
      this.bindOnly = true;
      this.expires = now + 1000;
      this.remaining = 1;
    }
    return true;
  }
}
