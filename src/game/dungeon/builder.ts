import type * as Phaser from 'phaser';
import { TILE } from '../config';
import { Rng } from '../rng';
import type { Dungeon } from './generator';

export interface BuiltDungeon {
  destroy: () => void;
}

/** Bake the terrain, parapets, lighting and inlaid stone once per chamber.
 * Freestanding columns keep their own foot depth for moving actors. */
export function buildDungeon(scene: Phaser.Scene, d: Dungeon): BuiltDungeon {
  const { width: w, height: h, floor } = d;
  const rng = new Rng(d.seed);
  const texture = scene.textures.createCanvas('arena', w * TILE, h * TILE)!;
  const g = texture.getContext();
  g.imageSmoothingEnabled = false;
  const source = scene.textures.get('tiles_terrain').getSourceImage() as HTMLImageElement;
  const tile = (id: number, x: number, y: number) =>
    g.drawImage(source, (id % 36) * 32, Math.floor(id / 36) * 32, 32, 32, x, y, 32, 32);
  const palette = [
    { wash: '#24132399', rim: '#b58455', light: '#ffad49', inlay: '#eac48b' },
    { wash: '#122139bb', rim: '#607e9b', light: '#56efee', inlay: '#aae9e7' },
    { wash: '#1b0926d4', rim: '#815797', light: '#c273ff', inlay: '#deb4ff' },
  ][floor - 1];
  const pillars = d.rooms.flatMap((r) => r.obstacles.filter((o) => o.kind === 'pillar'));
  const base = d.walkable.slice();
  for (const o of pillars) base[o.y * w + o.x] = 1;
  for (const door of d.secretDoors) for (const p of door.tiles) base[p.y * w + p.x] = 1;
  // First pass creates a continuous silhouette behind the entire walkable surface.
  for (let i = 0; i < base.length; i++) {
    if (!base[i]) continue;
    const x = (i % w) * 32,
      y = Math.floor(i / w) * 32;
    for (const offset of [-w, -1, 1, w]) {
      if (base[i + offset]) continue;
      const a = x + (offset === 1 ? 32 : offset === -1 ? -32 : 0),
        b = y + (offset === w ? 32 : offset === -w ? -32 : 0);
      // Bevel the masonry and recess each face into the outer shadow.
      g.fillStyle = '#120d1d';
      g.fillRect(a, b, 32, 41);
      tile(329, a, b);
      g.fillStyle = palette.wash;
      g.fillRect(a, b, 32, 32);
      g.fillStyle = '#130d2199';
      g.fillRect(a, b, 32, 32);
      g.fillStyle = '#120d1d';
      g.fillRect(a + 2, b + 10, 28, 18);
      g.fillStyle = '#292132';
      g.fillRect(a + 3, b + 12, 26, 16);
      g.fillStyle = palette.rim;
      g.fillRect(a, b + 1, 31, 2);
      g.globalAlpha = 0.38;
      g.fillRect(a, b + 3, 31, 5);
      g.fillRect(a + 4, b + 13, 1, 14);
      g.fillRect(a + 27, b + 13, 1, 14);
      g.fillStyle = palette.inlay;
      g.fillRect(a + 1, b + 1, 29, 1);
      g.globalAlpha = 1;
      if (offset === -w) {
        g.fillStyle = '#181123a0';
        g.fillRect(a, b + 26, 32, 6);
      }
    }
  }
  const path = new Path2D();
  for (let i = 0; i < base.length; i++) {
    if (!base[i]) continue;
    const x = i % w,
      y = Math.floor(i / w);
    const edge = !base[i - w] || !base[i + w] || !base[i - 1] || !base[i + 1];
    const grass = floor === 1 && edge && Math.abs(x - 13) > 5;
    tile(grass ? rng.pick([198, 199, 200, 234, 235]) : rng.pick([455, 456, 457, 491, 492, 493, 494]), x * 32, y * 32);
    if (edge && rng.chance(0.35)) tile(rng.pick([451, 452, 453]), x * 32, y * 32);
    path.rect(x * 32, y * 32, 32, 32);
  }
  g.save();
  g.clip(path);
  g.fillStyle = palette.wash;
  g.fillRect(0, 0, w * 32, h * 32);
  // Staggered pavers, with a narrow band around the playable edge.
  for (let i = 0; i < base.length; i++) {
    if (!base[i]) continue;
    const x = (i % w) * 32,
      y = Math.floor(i / w) * 32;
    g.fillStyle = '#0d061c21';
    g.fillRect(x, y, 32, 1);
    g.fillRect(x, y, 1, 16);
    g.fillRect(x, y + 16, 32, 1);
    g.fillRect(x + 16, y + 16, 1, 16);
    g.fillStyle = '#ffe6c011';
    g.fillRect(x + 1, y + 1, 30, 1);
    g.fillRect(x + 1, y + 17, 30, 1);
    g.fillStyle = palette.rim;
    g.globalAlpha = 0.5;
    if (!base[i - w]) g.fillRect(x, y + 2, 32, 2);
    if (!base[i + w]) g.fillRect(x, y + 28, 32, 2);
    if (!base[i - 1]) g.fillRect(x + 2, y, 2, 32);
    if (!base[i + 1]) g.fillRect(x + 28, y, 2, 32);
    g.globalAlpha = 1;
  }
  const cx = 432,
    cy = 336;
  const shade = g.createRadialGradient(cx, cy, 85, cx, cy, 385);
  shade.addColorStop(0, '#11081c00');
  shade.addColorStop(1, '#0c071abe');
  g.fillStyle = shade;
  g.fillRect(0, 0, w * 32, h * 32);
  g.strokeStyle = palette.inlay;
  g.globalAlpha = 0.22;
  for (const r of [86, 91, 123, 127]) {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.save();
  g.translate(cx, cy);
  for (let j = 0; j < 16; j++) {
    g.rotate(Math.PI / 8);
    g.beginPath();
    g.moveTo(0, 93);
    g.lineTo(4, 106);
    g.lineTo(0, 121);
    g.lineTo(-4, 106);
    g.closePath();
    g.stroke();
    if (j % 4 === 3) {
      g.fillStyle = palette.rim;
      g.globalAlpha = 0.075;
      g.fillRect(-38, 127, 76, 280);
      g.globalAlpha = 0.27;
      g.strokeRect(-38, 127, 76, 280);
      g.strokeRect(-33, 130, 66, 280);
      for (let k = 144; k < 300; k += 24) {
        g.fillRect(-37, k, 4, 4);
        g.fillRect(33, k, 4, 4);
      }
    }
  }
  g.rotate(Math.PI / 4);
  g.strokeRect(-58, -58, 116, 116);
  g.rotate(Math.PI / 4);
  g.strokeRect(-58, -58, 116, 116);
  g.restore();
  for (const o of pillars) {
    g.fillStyle = '#0c061b';
    g.beginPath();
    g.ellipse(o.x * 32 + 17, o.y * 32 + 26, 25, 13, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.6;
  for (const p of d.rooms[0].props) {
    if (!['torch', 'brazier', 'altar', 'arch'].includes(p.kind)) continue;
    const x = p.x * 32 + 16,
      y = p.y * 32 + 16;
    const glow = g.createRadialGradient(x, y, 0, x, y, 108);
    glow.addColorStop(0, palette.light);
    glow.addColorStop(1, palette.light + '00');
    g.fillStyle = glow;
    g.fillRect(x - 108, y - 108, 216, 216);
  }
  g.globalAlpha = 1;
  for (const p of d.rooms[0].props) {
    if (p.kind !== 'brazier' && p.kind !== 'torch') continue;
    const x = p.x * 32,
      y = p.y * 32;
    g.fillStyle = '#140f1bcc';
    g.fillRect(x + 1, y + 10, 30, 17);
    g.fillStyle = '#342435';
    g.fillRect(x + 3, y + 7, 26, 17);
    g.fillStyle = palette.rim;
    g.fillRect(x + 3, y + 22, 26, 2);
    g.fillRect(x + 3, y + 5, 26, 3);
    g.fillStyle = '#180d1a';
    g.fillRect(x + 6, y + 9, 20, 9);
    g.fillStyle = palette.light;
    g.fillRect(x + 9, y + 10, 14, 4);
  }
  g.restore();
  // Hang the ornaments on the parapet. Keep the combat grid and seeded rolls unchanged.
  const props = scene.textures.get('craftpix_dungeon').getSourceImage() as HTMLImageElement;
  const boss = d.rooms[0].type === 'boss';
  for (const direction of [-1, 1]) {
    for (const offset of [3, 6]) {
      const x = cx + direction * offset * TILE;
      const top = 64;
      g.fillStyle = '#120b1b';
      g.fillRect(x - 21, top - 29, 42, 67);
      g.fillStyle = '#33263e';
      g.fillRect(x - 18, top - 27, 36, 61);
      for (const y of [top - 29, top - 23, top + 27, top + 33]) {
        g.fillStyle = palette.rim;
        g.fillRect(x - 21, y, 42, 2);
        g.fillStyle = '#1a1426';
        g.fillRect(x - 21, y + 2, 42, 4);
      }
      if (offset === 3) {
        // Two colors of hanging standard, with a custom gold crown stitched onto the cloth.
        g.drawImage(props, floor === 2 ? 192 : 160, 64, 32, 32, x - 32, top - 20, 64, 64);
        g.strokeStyle = '#edd092';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x - 8, top - 2);
        g.lineTo(x - 6, top + 9);
        g.lineTo(x + 6, top + 9);
        g.lineTo(x + 8, top - 2);
        g.moveTo(x, top - 6);
        g.lineTo(x, top + 9);
        g.stroke();
      } else {
        g.drawImage(props, 0, 0, 48, 48, x - 24, top - 20, 48, 48);
      }
    }
    for (const row of [8, 12]) {
      const x = cx + direction * 11 * TILE;
      g.drawImage(props, boss ? 128 : 64, 48, 32, 48, x - 16, row * TILE - 7, 32, 48);
    }
  }
  texture.refresh();
  const layer = scene.add.image(0, 0, 'arena').setOrigin(0).setDepth(-100);
  const columns = pillars.map((o) => {
    const x = o.x * 32,
      y = o.y * 32;
    const column = scene.add
      .graphics()
      .setPosition(x, y)
      .setDepth(y + 31);
    column.fillStyle(0x1b1425);
    column.fillRect(0, -24, 32, 56);
    const rim = parseInt(palette.rim.slice(1), 16);
    for (const [top, height, opacity] of [
      [-21, 48, 0.36],
      [21, 9, 0.6],
      [-23, 11, 0.8],
      [-30, 10, 1],
    ]) {
      column.fillStyle(rim, opacity);
      column.fillRect(1, top, 30, height);
      column.lineStyle(1, 0x201529);
      column.strokeRect(1, top, 30, height);
    }
    column.fillStyle(0x150e21, 0.65);
    column.fillRect(3, -26, 26, 4);
    column.lineStyle(1, rim, 0.8);
    column.strokePoints(
      [
        { x: 16, y: -7 },
        { x: 20, y: 1 },
        { x: 16, y: 9 },
        { x: 12, y: 1 },
      ],
      true,
    );
    column.fillStyle(rim);
    column.fillRect(15, -1, 2, 4);
    column.fillStyle(0xffffff, 0.17);
    column.fillRect(5, -11, 4, 31);
    column.fillStyle(0x10081f, 0.34);
    column.fillRect(21, -11, 9, 31);
    column.lineStyle(1, rim);
    column.strokeRect(4, 18, 24, 3);
    return column;
  });
  return {
    destroy() {
      layer.destroy();
      columns.forEach((o) => o.destroy());
      scene.textures.remove('arena');
    },
  };
}
