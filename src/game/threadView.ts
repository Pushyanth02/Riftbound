import type { GameContext } from './ctx';
import { THREAD } from './thread';
import type Phaser from 'phaser';

/** Reuse one graphics object for the tether, its countdown and the marked foes. */
export function drawThread(ctx: GameContext, g: Phaser.GameObjects.Graphics, debug?: Phaser.GameObjects.Graphics) {
  g.clear();
  const p = ctx.player, a = p.thread;
  p.marked = 0;
  if (!a.remaining) return;
  const color = a.bindOnly ? 0x65d9d0 : 0xb05aff;
  const white = 0xffeeff;
  if (debug) debug.lineStyle(THREAD.radius * 2, 0x65d9d0, 0.35).lineBetween(a.x, a.y, p.x, p.y);
  if (!ctx.reducedFx) g.lineStyle(8, color, 0.24).lineBetween(a.x, a.y, p.x, p.y);
  g.lineStyle(3, color).lineBetween(a.x, a.y, p.x, p.y);
  g.lineStyle(1, white).lineBetween(a.x, a.y, p.x, p.y);
  g.fillStyle(0x21102d, 0.95).fillCircle(a.x, a.y, 9);
  g.lineStyle(1, color).strokeCircle(a.x, a.y, 10);
  g.lineStyle(2, white).beginPath().arc(a.x, a.y, 10, -Math.PI / 2, Math.PI * (2 * a.remaining - 0.5)).strokePath();
  g.lineStyle(1.5, white).strokeTriangle(a.x, a.y - 7, a.x + 4, a.y, a.x - 4, a.y);
  g.strokeTriangle(a.x, a.y + 7, a.x + 4, a.y, a.x - 4, a.y);
  if (a.block) g.fillStyle(0xffdf81).fillCircle(a.x, a.y, 3);
  for (const e of ctx.enemies) {
    if (!e.alive || !e.activated || !a.touches(ctx, p, e)) continue;
    p.marked++;
    const x = e.x, y = e.y + 2;
    g.fillStyle(0x210e36, 0.9).fillCircle(x, y, 9);
    for (let i = 0; i < 2; i++) {
      g.lineStyle(i ? 1.5 : 4, i ? white : color);
      g.beginPath().moveTo(x, y).lineTo(x - 5, y - 5).lineTo(x - 8, y)
        .lineTo(x - 5, y + 5).lineTo(x + 5, y - 5).lineTo(x + 8, y)
        .lineTo(x + 5, y + 5).closePath().strokePath();
    }
  }
}
