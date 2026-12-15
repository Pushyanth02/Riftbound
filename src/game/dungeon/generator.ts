/* One seeded arena at a time. Route nodes are linked through reward gates. */
import { Rng, subSeed } from '../rng';
import { route } from './route';
import { TILE, ENEMIES, FLOORS, FLOOR_ROOM_NAMES, ROOM_ENEMY_CAP, type EnemyKind } from '../config';
import type { RoomType } from '../types';

export interface Gate {
  tiles: { x: number; y: number }[];
  otherRoom: number;
}

/** A cracked-wall secret door: its tiles start solid and open on demand,
    changing dungeon topology at runtime. */
export interface SecretDoor {
  id: number;
  /** solid tiles forming the door (all become walkable when opened) */
  tiles: { x: number; y: number }[];
  /** room the corridor leads away from (the publicly reachable side) */
  fromRoom: number;
  /** hidden room behind the wall */
  secretRoom: number;
  /** corridor index connecting fromRoom -> secretRoom */
  corridor: number;
  opened: boolean;
}

export interface TrapPlate {
  x: number;
  y: number;
}

export interface Room {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  slot: { col: number; row: number };
  type: RoomType;
  name: string;
  discovered: boolean;
  cleared: boolean;
  gates: Gate[];
  enemySpawns: { x: number; y: number; kind: EnemyKind; elite?: boolean }[];
  props: { kind: string; x: number; y: number }[];
  /** pillars block movement via the walkable grid; rubble is visual only */
  obstacles: { x: number; y: number; kind: 'pillar' | 'rubble' }[];
  /** telegraphed floor plates in trap chambers */
  trapPlates: TrapPlate[];
  /** minimap marker; the scene may overwrite this at runtime */
  icon?: 'merchant' | 'champion' | 'boon' | 'shrine' | 'challenge' | 'trap' | 'secret' | 'chest' | null;
  /** reward clue: dashed outline on the map before the room is opened */
  hinted: boolean;
  /** template id used to dress this room (audit/debugging aid) */
  template: string;
}

export interface Corridor {
  x: number;
  y: number;
  w: number;
  h: number;
  roomA: number;
  roomB: number;
  /** true while the corridor passes through a still-sealed secret door */
  hidden?: boolean;
}

export interface Dungeon {
  seed: number;
  floor: number;
  width: number;
  height: number;
  rooms: Room[];
  corridors: Corridor[];
  solids?: Set<number>;
  walkable: Uint8Array;
  startRoom: number;
  bossRoom: number;
  exitRoom: number;
  playerSpawn: { x: number; y: number };
  secretDoors: SecretDoor[];
}

type Point = [number, number];
export interface ArenaTemplate {
  name: string;
  pillars: Point[];
  cut: number;
}
const layouts: ArenaTemplate[][] = [
  [
    {
      name: 'orchard',
      pillars: [
        [-5, -2],
        [5, 2],
      ],
      cut: 3,
    },
    {
      name: 'tombs',
      pillars: [
        [-5, 0],
        [5, 0],
      ],
      cut: 1,
    },
    {
      name: 'cairns',
      pillars: [
        [-4, -2],
        [4, -2],
        [0, 2],
      ],
      cut: 2,
    },
    {
      name: 'crossing',
      pillars: [
        [-6, 0],
        [0, -3],
        [6, 0],
        [0, 3],
      ],
      cut: 2,
    },
    {
      name: 'wake',
      pillars: [
        [-2, 0],
        [2, 0],
      ],
      cut: 4,
    },
    {
      name: 'hollow',
      pillars: [
        [-6, 2],
        [-6, -2],
        [6, 2],
        [6, -2],
      ],
      cut: 1,
    },
  ],
  [
    {
      name: 'nave',
      pillars: [
        [-4, -3],
        [-4, 0],
        [-4, 3],
        [4, -3],
        [4, 0],
        [4, 3],
      ],
      cut: 1,
    },
    {
      name: 'channel',
      pillars: [
        [-2, -2],
        [-2, 2],
        [2, -2],
        [2, 2],
      ],
      cut: 2,
    },
    {
      name: 'choir',
      pillars: [
        [-6, -1],
        [-3, -1],
        [3, -1],
        [6, -1],
      ],
      cut: 2,
    },
    {
      name: 'bells',
      pillars: [
        [-5, 0],
        [0, 2],
        [0, -2],
        [5, 0],
      ],
      cut: 3,
    },
    {
      name: 'cloister',
      pillars: [
        [-5, -2],
        [5, 2],
        [-2, 2],
        [2, -2],
      ],
      cut: 1,
    },
    {
      name: 'vigil',
      pillars: [
        [-5, 3],
        [-5, 0],
        [5, 0],
        [5, -3],
      ],
      cut: 2,
    },
  ],
  [
    {
      name: 'spire',
      pillars: [
        [-6, -2],
        [-3, 0],
        [3, 0],
        [6, 2],
      ],
      cut: 4,
    },
    {
      name: 'rift',
      pillars: [
        [-1, -2],
        [1, 2],
        [-6, 2],
        [6, -2],
      ],
      cut: 3,
    },
    {
      name: 'obsidian',
      pillars: [
        [-4, 0],
        [-4, 1],
        [4, 0],
        [4, -1],
      ],
      cut: 2,
    },
    {
      name: 'corona',
      pillars: [
        [-6, 0],
        [-3, -3],
        [3, -3],
        [6, 0],
      ],
      cut: 3,
    },
    {
      name: 'fracture',
      pillars: [
        [-5, 2],
        [-2, -1],
        [2, 1],
        [5, -2],
      ],
      cut: 4,
    },
    {
      name: 'vessel',
      pillars: [
        [-3, 2],
        [-3, -2],
        [3, 2],
        [3, -2],
      ],
      cut: 3,
    },
  ],
];
export const center = (n: number) => (n + 0.5) * TILE;
export function exits(count: number) {
  return count === 2 ? [8, 18] : [13];
}
export function generateDungeon(
  seed: number,
  floor: number,
  opts: { stage?: number; branch?: number; maxAttempts?: number } = {},
): Dungeon {
  const { stage = 0, branch = 0 } = opts;
  const rows = route(seed, floor);
  const node = rows[stage][branch];
  const key = subSeed(seed, floor * 1000 + stage * 7 + branch);
  const rng = new Rng(key);
  const secret = node.type === 'combat' && stage === 2;
  const width = secret ? 37 : 27,
    height = 21;
  const walkable = new Uint8Array(width * height);
  const makeRoom = (id: number, type: RoomType, cx: number, w: number, h: number): Room => ({
    id,
    type,
    cx,
    cy: 10,
    x: cx - (w >> 1),
    y: 10 - (h >> 1),
    w,
    h,
    slot: { row: 0, col: id },
    template: type,
    name: rng.pick(FLOOR_ROOM_NAMES[floor - 1][type]),
    cleared: false,
    discovered: false,
    hinted: id === 1,
    gates: [],
    props: [],
    enemySpawns: [],
    trapPlates: [],
    obstacles: [],
  });
  const room = makeRoom(0, node.type, 13, 21, 15);
  const d: Dungeon = {
    seed: key,
    floor,
    width,
    height,
    rooms: [room],
    corridors: [],
    startRoom: 0,
    bossRoom: 0,
    exitRoom: 0,
    walkable,
    secretDoors: [],
    playerSpawn: { x: center(13), y: center(15) },
  };
  const arena = ['combat', 'trap', 'challenge'].includes(node.type);
  const layout =
    arena && opts.maxAttempts !== 0
      ? rng.pick(layouts[floor - 1])
      : { name: node.type, pillars: [], cut: node.type === 'boss' ? 4 : 2 };
  room.template = layout.name;
  for (let y = -7; y <= 7; y++)
    for (let x = -10; x <= 10; x++)
      if (Math.abs(x) + Math.abs(y) <= 17 - layout.cut) walkable[(10 + y) * width + 13 + x] = 1;
  const prop = (kind: string, x: number, y: number) => room.props.push({ kind, x, y });
  const flip = rng.chance(0.5) ? 1 : -1;
  for (const [dx, dy] of layout.pillars) {
    const x = 13 + flip * dx,
      y = 10 + dy;
    room.obstacles.push({ x, y, kind: 'pillar' });
    walkable[y * width + x] = 0;
  }
  for (const x of [5, 21]) {
    prop('torch', x, 6);
    prop('brazier', x, 14);
  }
  // The portal pad is sealed during combat. A negative destination leaves this arena.
  if (arena || node.type === 'boss' || node.type === 'encounter') {
    for (const x of exits(rows[stage + 1]?.length ?? 1)) room.gates.push({ tiles: [{ x, y: 6 }], otherRoom: -1 });
  }
  if (arena) {
    const pool = FLOORS[floor - 1];
    const count = Math.min(ROOM_ENEMY_CAP, 2 + floor + Math.floor(stage / 2) + Number(node.type === 'challenge'));
    const cells: Point[] = [];
    for (let y = 6; y <= 11; y += 2)
      for (let x = 6; x <= 20; x += 3)
        if (
          walkable[y * width + x] &&
          !(x === 12 && y === 10) &&
          !room.gates.some((g) => g.tiles[0].x === x && y === 6)
        )
          cells.push([x, y]);
    for (const [i, [x, y]] of rng.shuffle(cells).slice(0, count).entries()) {
      let kind = rng.weighted(pool.enemyPool).kind;
      if (i === 0 && node.reward === 'elite') kind = floor === 1 ? 'hound' : floor === 2 ? 'adept' : 'stalker';
      room.enemySpawns.push({
        kind,
        x,
        y,
        elite: !ENEMIES[kind].major && ((i === 0 && node.reward === 'elite') || rng.chance(pool.eliteChance)),
      });
    }
    if (node.type === 'trap') {
      prop('chest', 13, 5);
      for (const x of [6, 10, 16, 20]) room.trapPlates.push({ x, y: 13 });
    }
    if (node.type === 'challenge') prop('totem', 13, 4);
  } else {
    if (node.type === 'rest') prop('shrine', 13, 9);
    if (node.type === 'treasure') prop('merchant', 13, 9);
    if (node.type === 'boss' || node.type === 'encounter') prop('altar', 13, 4);
    if (node.type === 'start') {
      prop('arch', 13, 6);
      prop('chalice', 9, 11);
      prop('chalice', 17, 11);
    }
  }
  if (secret) {
    const side = makeRoom(1, 'secret', 30, 9, 9);
    d.rooms.push(side);
    for (let y = 6; y <= 14; y++) for (let x = 26; x <= 34; x++) walkable[y * width + x] = 1;
    side.props.push({ kind: 'boonshrine', x: 30, y: 9 }, { kind: 'chest', x: 32, y: 12 });
    const tiles = [9, 10, 11].map((y) => ({ x: 24, y }));
    for (const { y } of tiles) walkable[y * width + 25] = 1;
    d.secretDoors.push({ id: 0, fromRoom: 0, secretRoom: 1, tiles, corridor: 0, opened: false });
    d.corridors.push({ x: 24, y: 9, w: 2, h: 3, roomA: 0, roomB: 1, hidden: true });
  }
  // Keep floor art beneath freestanding props. Collision uses their bases only.
  d.solids = new Set<number>();
  for (const r of d.rooms)
    for (const p of r.props) {
      if (['shrine', 'merchant', 'chest', 'boonshrine'].includes(p.kind)) d.solids.add((p.y - 1) * width + p.x);
      const offsets =
        p.kind === 'arch'
          ? [-2, 2]
          : p.kind === 'altar'
            ? [-1, 0, 1]
            : ['totem', 'torch', 'chalice', 'brazier'].includes(p.kind)
              ? [0]
              : [];
      for (const offset of offsets) d.solids.add(p.y * width + p.x + offset);
    }
  if (!validate(d)) {
    if (opts.maxAttempts === 0) throw new Error('Invalid sanctuary layout');
    return generateDungeon(seed, floor, { ...opts, maxAttempts: 0 });
  }
  return d;
}
function floodFill(
  d: { width: number; height: number; walkable: Uint8Array },
  sx: number,
  sy: number,
  walkable: Uint8Array,
): Set<number> {
  const { width, height } = d;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (walkable[i] === 1 && seen[i] === 0) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  push(sx, sy);
  while (stack.length > 0) {
    const i = stack.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  const reachable = new Set<number>();
  for (let i = 0; i < seen.length; i++) if (seen[i] === 1) reachable.add(i);
  return reachable;
}

/** A copy of the walkable grid with the secret doors opened (post-open
    topology: used to verify the hidden branch becomes reachable). */
export function walkableWithDoorsOpen(d: Dungeon): Uint8Array {
  const grid = d.walkable.slice();
  d.solids?.forEach((i) => (grid[i] = 0));
  for (const door of d.secretDoors) {
    for (const t of door.tiles) grid[t.y * d.width + t.x] = 1;
  }
  return grid;
}

function validate(d: Dungeon): boolean {
  const { width } = d;
  const walkable = d.walkable.slice();
  d.solids?.forEach((i) => (walkable[i] = 0));
  const s = d.rooms[d.startRoom];

  /* 1. doors closed: the main objective must be reachable even if the
     player skips or fails every optional encounter */
  const seen = floodFill(d, s.cx, s.cy, walkable);
  for (const r of d.rooms) {
    if (r.type === 'secret') continue;
    if (!seen.has(r.cy * width + r.cx)) return false;
  }
  /* spawn positions, interaction anchors and their approach tiles must be
     on reachable walkable tiles */
  for (const r of d.rooms) {
    const grid = r.type === 'secret' ? walkableWithDoorsOpen(d) : walkable;
    const reach = r.type === 'secret' ? floodFill(d, s.cx, s.cy, grid) : seen;
    for (const prop of r.props) {
      if (['chest', 'shrine', 'merchant', 'portal', 'boonshrine', 'soulpile'].includes(prop.kind)) {
        if (!reach.has(prop.y * width + prop.x)) return false;
        /* interaction approach tiles: at least one orthogonal neighbor of
           every interactable must be reachable walkable ground */
        const neighbors = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const;
        if (!neighbors.some(([dx, dy]) => reach.has((prop.y + dy) * width + (prop.x + dx)))) return false;
      }
    }
    for (const sp of r.enemySpawns) {
      if (!reach.has(sp.y * width + sp.x)) return false;
    }
    for (const plate of r.trapPlates) {
      if (!reach.has(plate.y * width + plate.x)) return false;
    }
  }
  /* gate clearance: every gate tile of every non-secret room is reachable;
     the gate toward a secret room is the cracked wall itself (still solid) */
  for (const r of d.rooms) {
    if (r.type === 'secret') continue;
    for (const g of r.gates) {
      if (d.rooms[g.otherRoom]?.type === 'secret') continue;
      for (const t of g.tiles) {
        if (!seen.has(t.y * width + t.x)) return false;
      }
    }
  }
  /* 2. doors open: the secret branch and its contents are reachable */
  if (d.secretDoors.length > 0) {
    const openGrid = walkableWithDoorsOpen(d);
    const openSeen = floodFill(d, s.cx, s.cy, openGrid);
    for (const door of d.secretDoors) {
      const secret = d.rooms[door.secretRoom];
      /* isolation invariant while closed: the branch is unreachable until
         the cracked wall breaks (no corridor bleed from the main network) */
      if (seen.has(secret.cy * width + secret.cx)) return false;
      if (!openSeen.has(secret.cy * width + secret.cx)) return false;
      for (const prop of secret.props) {
        if (['chest', 'shrine', 'merchant', 'portal', 'boonshrine', 'soulpile'].includes(prop.kind)) {
          if (!openSeen.has(prop.y * width + prop.x)) return false;
        }
      }
    }
  }
  /* reserved landing and exit pads */
  if (!seen.has(15 * width + 13) || ![8, 13, 18].every((x) => seen.has(6 * width + x))) return false;
  /* obstacles must live inside their room rect; pillars must be solid;
     entire solid footprints never sit on a gate tile or interactable */
  for (const r of d.rooms) {
    for (const ob of r.obstacles) {
      if (ob.x < r.x || ob.x >= r.x + r.w || ob.y < r.y || ob.y >= r.y + r.h) return false;
      if (ob.kind === 'pillar' && d.walkable[ob.y * d.width + ob.x] !== 0) return false;
      if (ob.kind === 'pillar') {
        for (const g of r.gates) {
          if (g.tiles.some((t) => t.x === ob.x && t.y === ob.y)) return false;
        }
        for (const p of r.props) {
          if (['chest', 'shrine', 'merchant', 'portal', 'boonshrine'].includes(p.kind) && p.x === ob.x && p.y === ob.y)
            return false;
        }
      }
    }
  }
  /* secret door tiles must currently be solid and inside the map */
  for (const door of d.secretDoors) {
    for (const t of door.tiles) {
      if (t.x < 0 || t.y < 0 || t.x >= d.width || t.y >= d.height) return false;
      if (d.walkable[t.y * width + t.x] !== 0) return false;
    }
  }
  return true;
}

/** Enemy stats scaled by floor depth. */
export function scaledEnemyStats(kind: EnemyKind, floor: number): { maxHp: number; damage: number } {
  const def = ENEMIES[kind];
  const mult = 1 + (floor - 1) * 0.22;
  return { maxHp: Math.round(def.maxHp * mult), damage: Math.round(def.damage * (1 + (floor - 1) * 0.15)) };
}
