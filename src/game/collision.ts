import type { Dungeon } from './dungeon/generator';
export interface GridWorld {
  dungeon: Dungeon;
  walkableAtPx(x: number, y: number): boolean;
}

/** True when the whole feet-rect (centered on x, y) stands on walkable tiles. */
export function feetWalkable(world: GridWorld, x: number, y: number, halfW: number, halfH: number): boolean {
  return (
    world.walkableAtPx(x - halfW, y - halfH) &&
    world.walkableAtPx(x + halfW, y - halfH) &&
    world.walkableAtPx(x - halfW, y + halfH) &&
    world.walkableAtPx(x + halfW, y + halfH)
  );
}

/** Shared scratch result for moveGrid. Every caller consumes the result
    immediately (setPos(moved.x, moved.y)), so one reusable object avoids a
    fresh allocation per entity per frame. */
const moveGridScratch = { x: 0, y: 0 };

/** Axis-separated movement against the walkable grid. Returns final position
    (a shared scratch object - copy the values out, do not retain it). */
export function moveGrid(
  world: GridWorld,
  x: number,
  y: number,
  dx: number,
  dy: number,
  halfW: number,
  halfH: number,
): { x: number; y: number } {
  let nx = x;
  let ny = y;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 6));
  dx /= steps;
  dy /= steps;
  for (let i = 0; i < steps; i++) {
    if (dx && feetWalkable(world, nx + dx, ny, halfW, halfH)) nx += dx;
    if (dy && feetWalkable(world, nx, ny + dy, halfW, halfH)) ny += dy;
  }
  moveGridScratch.x = nx;
  moveGridScratch.y = ny;
  return moveGridScratch;
}
