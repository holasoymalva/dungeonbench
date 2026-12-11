import Phaser from 'phaser';
import type { Frame } from '../replays.js';
import { cellId } from '../replays.js';
import { cloakColor, fireColors, flame, knight, sprite } from './sprites.js';

type RGB = [number, number, number];
const W = 18,
  H = 9;
const noise = (x: number, y: number, n = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + n * 73.3) * 43758.5453;
  return v - Math.floor(v);
};
function ink(base: RGB, light: number, v = 0) {
  return (
    'rgb(' +
    base
      .map((b, i) =>
        Math.round(
          Math.max(0, Math.min(255, b + v + light * [121, 69, 19][i]!)),
        ),
      )
      .join(',') +
    ')'
  );
}
function polygon(
  ctx: CanvasRenderingContext2D,
  color: string,
  points: number[][],
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!)));
  ctx.closePath();
  ctx.fill();
}
function iso(x: number, y: number) {
  return { x: (x - y) * W, y: (x + y) * H };
}
function tile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  h: number,
  light: number,
  depth: number,
) {
  const wall = h > 0;
  // Draw on the native pixel grid. Each face has its own masonry courses.
  for (let u = -W; u < W; u++) {
    const top = Math.floor(Math.abs(u + 0.5) / 2) - H - h;
    const edge = H - Math.ceil(Math.abs(u + 0.5) / 2) - h;
    const a = (u / W + 1) / 2;
    for (let v = top; v <= edge; v++) {
      const b = (v + h) / H;
      const tx = Math.floor((a + b / 2) * 24),
        ty = Math.floor((1 - a + b / 2) * 24);
      const row = Math.floor(ty / (wall ? 9 : 12)),
        col = Math.floor((tx + (row % 2) * 7) / (wall ? 13 : 16));
      const seam =
        (ty + 48) % (wall ? 9 : 12) === 0 ||
        (tx + (row % 2) * 7 + 312) % (wall ? 13 : 16) === 0;
      const rim = v === top || v === edge;
      const jitter = noise(gx + col, gy + row) * 13 + noise(u >> 1, v >> 1) * 3;
      const moss = noise(tx >> 2, ty >> 2, gx * 10 + gy) > 0.91;
      ctx.fillStyle = ink(
        moss ? [51, 61, 49] : wall ? [69, 72, 79] : [56, 60, 66],
        light,
        jitter + (seam ? -23 : 0) + (rim ? 6 : 0),
      );
      ctx.fillRect(u, v, 1, 1);
    }
    const end = edge + h + depth;
    for (let v = edge + 1; v <= end; v++) {
      const z = v - edge - 1;
      const course = Math.floor(z / 5);
      const join = z % 5 === 4 || (u + W + (course % 2) * 4) % 10 === 0;
      const val = z >= h ? -10 - (z - h) * 1.2 : 2;
      ctx.fillStyle = ink(
        u < 0 ? [54, 50, 55] : [44, 42, 48],
        light * (u < 0 ? 0.68 : 0.49),
        val + (join ? -12 : 0) + noise(gx + u, gy + course) * 9,
      );
      ctx.fillRect(u, v, 1, 1);
    }
  }
}
function pier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  light: number,
) {
  for (let dx = -5; dx < 5; dx++) {
    const dy = Math.floor(Math.abs(dx) / 2);
    ctx.fillStyle = ink([115, 112, 105], light);
    ctx.fillRect(x + dx, y + dy - 10, 1, 5 - dy * 2);
    ctx.fillStyle = ink(dx < 0 ? [82, 80, 79] : [58, 59, 66], light);
    ctx.fillRect(x + dx, y - 5 - dy, 1, 7);
    ctx.fillStyle = '#42424b';
    ctx.fillRect(x + dx, y - 2 - dy, 1, 1);
  }
}
function standard(ctx: CanvasRenderingContext2D, reverse: boolean) {
  ctx.save();
  if (reverse) ctx.scale(-1, 1);
  for (let u = 0; u < 10; u++) {
    const y = -6 + Math.floor(u / 2);
    ctx.fillStyle =
      u === 0 || u === 9 ? '#b59656' : u % 4 === 0 ? '#573233' : '#884638';
    ctx.fillRect(-14 + u, y, 1, 14 + Math.min(u, 9 - u));
    ctx.fillStyle = '#d0ac67';
    ctx.fillRect(-14 + u, y - 1, 1, 1);
    if (u > 2 && u < 7) ctx.fillRect(-14 + u, y + 5 + Math.abs(5 - u), 1, 3);
  }
  ctx.restore();
}
function torch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tick: number,
) {
  ctx.fillStyle = '#241e22';
  ctx.fillRect(x - 2, y - 7, 5, 10);
  ctx.fillStyle = '#775537';
  ctx.fillRect(x - 1, y - 7, 2, 9);
  ctx.fillStyle = '#a7844f';
  ctx.fillRect(x - 2, y - 7, 4, 2);
  sprite(
    ctx,
    flame,
    fireColors,
    x - 3 + (tick % 3 === 0 ? 1 : 0),
    y - 13 - (tick % 2),
  );
  ctx.fillStyle = '#ffd77d';
  ctx.fillRect(x + (tick % 3) - 1, y - 16 - (tick % 4), 1, 1);
}
function object(
  ctx: CanvasRenderingContext2D,
  type: string,
  x: number,
  y: number,
) {
  if (type === 'key') {
    ctx.fillStyle = '#3a2c26';
    ctx.fillRect(x - 7, y, 14, 3);
    ctx.fillStyle = '#9a682b';
    ctx.fillRect(x - 6, y - 5, 6, 6);
    ctx.fillRect(x, y - 3, 8, 3);
    ctx.fillStyle = '#f4cb6e';
    ctx.fillRect(x - 6, y - 6, 6, 2);
    ctx.fillRect(x - 6, y - 5, 2, 4);
    ctx.fillRect(x - 2, y - 5, 2, 4);
    ctx.fillRect(x - 5, y - 1, 4, 1);
    ctx.fillRect(x, y - 4, 8, 2);
    ctx.fillRect(x + 4, y - 3, 2, 3);
    ctx.fillRect(x + 7, y - 3, 1, 2);
  } else if (type === 'door') {
    polygon(ctx, '#2c2325', [
      [x - 8, y - 2],
      [x - 8, y - 14],
      [x - 4, y - 18],
      [x + 2, y - 18],
      [x + 8, y - 15],
      [x + 8, y + 1],
      [x + 4, y + 3],
    ]);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#8f6036' : '#765033';
      ctx.fillRect(x - 6 + i * 3, y - 13 - Math.min(i, 3 - i) * 2, 2, 14);
    }
    ctx.fillStyle = '#c09759';
    ctx.fillRect(x - 6, y - 10, 12, 2);
    ctx.fillRect(x - 6, y - 3, 12, 2);
    ctx.fillStyle = '#f2c65b';
    ctx.fillRect(x + 2, y - 7, 3, 3);
  } else if (type === 'exit') {
    // Lit stone arch marks the escape tile even behind the low parapet.
    for (const dx of [-7, 4]) {
      ctx.fillStyle = '#324f4b';
      ctx.fillRect(x + dx, y - 14, 4, 15);
      ctx.fillStyle = '#719786';
      ctx.fillRect(x + dx, y - 14, 1, 14);
    }
    ctx.fillStyle = '#517768';
    ctx.fillRect(x - 6, y - 17, 12, 4);
    ctx.fillStyle = '#a3c6a6';
    ctx.fillRect(x - 2, y - 19, 4, 4);
    for (let i = 0; i < 4; i++)
      polygon(ctx, i % 2 ? '#619b89' : '#335f59', [
        [x - 9 + i * 2, y],
        [x, y - 5 + i],
        [x + 9 - i * 2, y],
        [x, y + 4 - i],
      ]);
    ctx.fillStyle = '#a8f2c9';
    ctx.fillRect(x - 1, y - 8, 2, 4);
    ctx.fillRect(x - 3, y - 6, 6, 1);
  } else if (type === 'trap') {
    for (const d of [-4, 0, 4])
      polygon(ctx, '#ad7862', [
        [x + d - 2, y],
        [x + d, y - 4],
        [x + d + 1, y],
      ]);
  }
}
type View = { frame: Frame; fog: boolean; model: string | null };
interface MapLayer {
  canvas: HTMLCanvasElement;
  torches: { x: number; y: number }[];
  offset: { x: number; y: number };
}
function layer(view: View): MapLayer {
  const { frame, fog } = view;
  const { map } = frame.state;
  const canvas = document.createElement('canvas');
  canvas.width = (map.width + map.height) * W + 24;
  canvas.height = (map.width + map.height) * H + 62;
  const offset = { x: map.height * W + 12, y: 42 };
  const c = canvas.getContext('2d')!;
  const torches: { x: number; y: number }[] = [];
  const cells = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      const seen = frame.memory.get(cellId(x, y));
      if (fog && !seen) continue;
      const terrain = fog
        ? seen!.tile
        : frame.state.openedDoors.includes(i)
          ? 'floor'
          : map.tiles[i];
      const pos = iso(x, y);
      const px = pos.x + offset.x,
        py = pos.y + offset.y;
      const sconce =
        terrain === 'wall' &&
        ((y === 0 && x % 5 === 1) ||
          (x === 0 && y % 5 === 3) ||
          (x === map.width - 1 && y % 6 === 2) ||
          (y === map.height - 1 && x % 7 === 3));
      const backWall = x === 0 || y === 0;
      const height = terrain !== 'wall' ? 0 : backWall ? 17 : 8;
      if (sconce) torches.push({ x: px, y: py - height });
      cells.push({ x, y, i, px, py, terrain, sconce, seen, height });
    }
  cells.sort((a, b) => a.py - b.py || a.px - b.px);
  for (const { x, y, i, px, py, terrain, sconce, seen, height } of cells) {
    const lit = torches.reduce(
      (val, t) =>
        Math.max(
          val,
          Math.max(0, 1 - Math.hypot((px - t.x) / 56, (py - t.y) / 33)) ** 2,
        ),
      0,
    );
    c.save();
    c.translate(px, py);
    tile(c, x, y, height, lit, 14 + Math.floor(noise(x, y) * 5));
    if (height && (x === 0 || y === 0) && (x + y) % 3 === 0) {
      // Crenellated piers along the high, rear curtain wall.
      pier(c, -5, -height, lit);
      if ((x + y) % 6 === 0) pier(c, 4, -height - 2, lit);
    }
    if (
      height &&
      ((y === map.height - 1 && x % 5 === 1) ||
        (x === map.width - 1 && y % 4 === 0))
    ) {
      standard(c, x === map.width - 1);
    }
    const key = fog
      ? seen!.key
      : map.keys.includes(i) && !frame.state.collectedKeys.includes(i);
    if (key) object(c, 'key', 0, 0);
    if (terrain === 'door' || terrain === 'exit') object(c, terrain, 0, 0);
    if (
      fog
        ? seen?.trap
        : map.traps.includes(i) && !frame.state.triggeredTraps.includes(i)
    )
      object(c, 'trap', 0, 0);
    if (sconce) torch(c, 0, -height, 0);
    c.restore();
  }
  return { canvas, torches, offset };
}
export class DungeonScene extends Phaser.Scene {
  private current: View;
  private surface: Phaser.Textures.CanvasTexture | undefined;
  private art?: MapLayer;
  private start = 0;
  private oldPosition: { x: number; y: number } | undefined;
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    .matches;
  constructor(
    view: View,
    private readonly onReady: () => void,
  ) {
    super('dungeon');
    this.current = view;
  }
  create() {
    this.surface = this.textures.createCanvas('table', 460, 234) ?? undefined;
    this.add.image(230, 117, 'table');
    this.setFrame(this.current);
    this.game.canvas.setAttribute('aria-hidden', 'true');
    this.onReady();
  }
  setFrame(view: View) {
    this.oldPosition =
      !this.reduced &&
      view.frame.state.steps === this.current.frame.state.steps + 1
        ? this.current.frame.state.player
        : undefined;
    this.current = view;
    this.start = this.time?.now ?? 0;
    if (this.surface) {
      this.art = layer(view);
      this.draw(this.start);
    }
  }
  update(time: number) {
    if (!this.reduced) this.draw(time);
  }
  private draw(time: number) {
    if (!this.surface || !this.art) return;
    const ctx = this.surface.context;
    const { frame, model } = this.current;
    const { canvas, torches, offset } = this.art;
    ctx.clearRect(0, 0, 460, 234);
    ctx.imageSmoothingEnabled = false;
    const scale = Math.min(445 / canvas.width, 231 / canvas.height, 1.45);
    ctx.save();
    ctx.translate(
      Math.round((460 - canvas.width * scale) / 2),
      Math.round((234 - canvas.height * scale) / 2) + 4,
    );
    ctx.scale(scale, scale);
    ctx.drawImage(canvas, 0, 0);
    const tick = this.reduced ? 0 : Math.floor(time / 145);
    for (const [i, t] of torches.entries()) {
      const g = ctx.createRadialGradient(t.x, t.y - 10, 0, t.x, t.y - 10, 21);
      g.addColorStop(0, 'rgba(255,163,58,.38)');
      g.addColorStop(0.45, 'rgba(255,122,37,.13)');
      g.addColorStop(1, 'rgba(250,105,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(t.x - 21, t.y - 31, 42, 42);
      torch(ctx, t.x, t.y, tick + i);
    }
    const pos = frame.state.player;
    const previous = this.oldPosition ?? pos;
    const fraction = Math.min(1, Math.max(0, (time - this.start) / 200));
    const p = iso(
      previous.x + (pos.x - previous.x) * fraction,
      previous.y + (pos.y - previous.y) * fraction,
    );
    const x = Math.round(offset.x + p.x),
      y = Math.round(offset.y + p.y);
    polygon(ctx, 'rgba(3,6,9,.62)', [
      [x - 9, y],
      [x, y - 4],
      [x + 9, y],
      [x, y + 4],
    ]);
    polygon(ctx, '#bc9d5c', [
      [x - 10, y + 1],
      [x, y + 5],
      [x + 10, y + 1],
      [x, y + 7],
    ]);
    const flash = !this.reduced && time - this.start < 340;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.35, 1.35);
    sprite(ctx, knight, cloakColor(model), -8, -16 - (fraction < 1 ? 1 : 0));
    ctx.restore();
    if (
      flash &&
      frame.events.some(
        (e) =>
          e.type === 'trap_triggered' ||
          e.type === 'key_picked_up' ||
          e.type === 'won',
      )
    ) {
      ctx.fillStyle = frame.kind === 'error' ? '#f58b77' : '#f4d98b';
      for (let i = 0; i < 6; i++)
        ctx.fillRect(
          x - 10 + i * 4,
          y - 20 - Math.round(noise(i, 3) * 6 + fraction * 3),
          1,
          2,
        );
    }
    ctx.restore();
    this.surface.refresh();
  }
}
