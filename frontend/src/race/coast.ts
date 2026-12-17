import * as T from 'three';
import { frame, length, bend, pads } from './race';
import { Model, label } from './models';

const white = '#fcffff',
  red = '#ff294e',
  ink = '#152749',
  gold = '#ffce29';
const rock = new T.DodecahedronGeometry(1, 0);
const round = new T.DodecahedronGeometry(1, 1);
const stem = new T.CylinderGeometry(0.65, 1, 1, 8);
const leaf = new T.ConeGeometry(1, 1, 5);

export function coast(scene: T.Scene) {
  let world = new Model();
  function flush() {
    scene.add(world.mesh());
    world = new Model();
  }
  let seed = 57;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = document.createElement('canvas');
  sky.width = 2;
  sky.height = 512;
  const ctx = sky.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#1476f9');
  gradient.addColorStop(0.44, '#4ecfff');
  gradient.addColorStop(0.54, '#d5fcff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 512);
  const map = new T.CanvasTexture(sky);
  map.colorSpace = T.SRGBColorSpace;
  scene.background = map;
  scene.fog = new T.Fog('#b7f3ff', 48, 300);
  scene.add(new T.HemisphereLight(0xfffaff, 0xabc4fc, 1.85));
  const sun = new T.DirectionalLight(0xfff2dc, 2.05);
  sun.position.set(-50, 84, 32);
  scene.add(sun);
  world.box('#0bbfd9', [150, -1, 0], [1400, 2, 1400]);
  for (let i = 0; i < 850; i++)
    world.box('#68effc', [random() * 800 - 240, 0.04, random() * 800 - 400], [1 + random() * 7, 0.04, 0.36]);
  for (let i = 0; i < 54; i++) {
    const a = i * 2.4,
      x = 145 + Math.cos(a) * (303 + random() * 85),
      z = Math.sin(a) * (328 + random() * 70);
    world.shape(rock, i % 2 ? '#36b9aa' : '#3498a9', [x, -5, z], [45, 26 + random() * 75, 40]);
    const y = 54 + random() * 42;
    for (let j = -1; j <= 1; j++)
      world.shape(
        round,
        white,
        [x * 0.87 + j * 11, y - Math.abs(j) * 4, z * 0.87],
        [16, 7 + random() * 8, 13]
      );
  }
  flush();
  // Resort skyline in the infield
  for (let i = 0; i < 35; i++) {
    const h = 13 + random() * 50,
      x = 57 + random() * 80,
      z = random() * 123 - 80;
    world.box(i % 3 ? '#499ddd' : '#a9edff', [x, h / 2, z], [11, h, 11]);
    for (let floor = 2; floor < h; floor += 4) world.box(white, [x, floor, z], [11.4, 0.85, 11.4]);
    world.box(white, [x, h, z], [12, 2, 12]);
  }
  function balloon(x: number, y: number, z: number, color: string) {
    world
      .shape(round, color, [x, y, z], [9, 11, 9])
      .shape(round, white, [x, y, z], [9.3, 6, 9.3])
      .shape(stem, color, [x, y - 9, z], [5, 7, 5], [Math.PI, 0, 0])
      .box('#e28c36', [x, y - 15, z], [3, 2.6, 3]);
    for (const s of [-1, 1]) world.box(ink, [x + s * 1.4, y - 13, z], [0.15, 4, 0.15]);
  }
  balloon(-43, 23, -54, red);
  balloon(35, 32, -127, gold);
  balloon(276, 36, 9, '#ff7732');
  balloon(120, 48, 211, red);

  flush();
  const n = Math.round(length / 2);
  const step = length / n;
  for (let i = 0; i < n; i++) {
    if (i && i % 40 === 0) flush();
    const d = i * step,
      a = frame(d),
      b = frame(d + step);
    function strip(c: string, x: number, u: number, y = 0, v = y) {
      world.face(c, a.at(x, y), a.at(u, v), b.at(u, v), b.at(x, y));
    }
    strip('#576585', -8, 8);
    for (const s of [-1, 1]) {
      strip('#465476', s * 7, s * 8, 0.01);
      strip(white, s * 6.94, s * 7.1, 0.018);
      strip(i % 4 < 2 ? white : red, s * 7.35, s * 8, 0.018);
      if (i % 5 < 2) strip('#c2d5e4', s * 2.38, s * 2.51, 0.018);
      strip(ink, s * 8, s * 8, -1, 0.8);
      strip('#70eaff', s * 7.98, s * 7.98, 0.49, 0.62);
      strip(white, s * 8, s * 8.55, 0.81);
      strip('#537195', s * 8.55, s * 8.55, 0.81, -1);
    }
    if (i % 10) continue;
    const f = frame(d);
    world.matrix.makeBasis(f.r, new T.Vector3(0, 1, 0), f.f.clone().negate()).setPosition(f.p);
    for (const s of [-1, 1]) {
      const corner = bend(d);
      if (corner * s < -0.008) {
        world.box(ink, [s * 8.32, 1.94, 0], [3, 1.85, 0.26], [0, -s * 0.72, 0]);
        for (const j of [-1, 1]) {
          for (const k of [-1, 1]) {
            const offset = j * 0.53;
            world.box(
              gold,
              [s * 8.32 + offset * 0.75 - s * 0.14, 1.94 + k * 0.3, 0.18 + s * offset * 0.66],
              [0.85, 0.24, 0.09],
              [0, -s * 0.72, k * s * 0.89]
            );
          }
        }
      }
      if (i % 30 === 0 && s === 1) {
        world.box(ink, [9, 3, 0], [0.16, 6, 0.16]).box(i % 60 ? red : gold, [9, 4.5, 0], [0.33, 3, 1.65]);
        continue;
      }
      if (i % 40 === 0 && i > 0) continue;
      const x = s * (14 + random() * 5),
        h = 5 + random() * 5;
      world
        .shape(rock, '#ffdd93', [x, -f.p.y, 0], [8, f.p.y, 10])
        .shape(rock, '#71cd46', [x, -f.p.y, 0], [7, f.p.y + 1, 9])
        .shape(stem, '#ab673e', [x, h * 0.5, 0], [0.4, h + 1, 0.4], [0, 0, s * 0.12]);
      for (let j = 0; j < 8; j++) {
        const t = j * 0.785;
        world.shape(
          leaf,
          j % 2 ? '#56ce49' : '#00a86c',
          [x - s * h * 0.06 + Math.sin(t) * 1.98, h + ((j % 2) - 0.5) * 0.62, Math.cos(t) * 1.98],
          [0.99, 5.2, 0.58],
          [j % 2 ? 1.31 : 1.94, t, 0]
        );
      }
    }
  }
  for (const [u, x] of pads) {
    for (let i = -4; i < 4; i++) {
      const d = length * u + i,
        a = frame(d),
        b = frame(d + 1);
      world.face('#00ccff', a.at(x - 2, 0.045), a.at(x + 2, 0.045), b.at(x + 2, 0.045), b.at(x - 2, 0.045));
      if (i % 2 === 0)
        for (const s of [-1, 1])
          world.face(
            white,
            a.at(x + s * 1.8, 0.066),
            frame(d + 0.68).at(x + s * 1.8, 0.066),
            frame(d + 1.54).at(x, 0.066),
            b.at(x, 0.066)
          );
    }
  }
  world.matrix.identity();
  const start = frame(0);
  for (let i = -10; i < 10; i++)
    for (let j = 0; j < 3; j++)
      world.box((i + j) % 2 ? white : ink, [i * 0.8 + 0.4, 5.026, -0.8 * j], [0.8, 0.02, 0.8]);
  for (const s of [-1, 1]) {
    world
      .box(ink, [s * 8.3, 9, 0], [1, 9, 1.45])
      .box(red, [s * 8.3, 12.1, 0], [1.3, 2.6, 1.7])
      .box(gold, [s * 7.78, 9, 0], [0.1, 4, 1.52]);
    for (let i = 0; i < 6; i++)
      world.box(i % 2 ? ink : white, [s * (5.3 + i * 0.49), 12.13, 0.81], [0.49, 1.5, 0.21]);
  }
  world.box(ink, [0, 12, 0], [17, 2, 0.94]).box(red, [0, 13, 0], [17, 0.23, 1.5]);
  const sign = label('HONGSHU   /   RUSH', ink, white, 10, 1.7);
  sign.position.copy(start.at(0, 7.1));
  sign.position.z = 0.88;
  scene.add(world.mesh(), sign);
}
