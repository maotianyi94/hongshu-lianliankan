import { CatmullRomCurve3, Vector3 } from 'three';

const curve = new CatmullRomCurve3(
  [
    [0, 5, 0],
    [0, 5, -95],
    [55, 8, -173],
    [175, 15, -176],
    [235, 19, -108],
    [195, 14, -34],
    [226, 8, 35],
    [320, 6, 74],
    [335, 7, 154],
    [236, 10, 198],
    [104, 16, 148],
    [6, 10, 170],
    [-20, 5, 104],
  ].map((p) => new Vector3(...p)),
  true
);
curve.arcLengthDivisions = 2400;
export const length = curve.getLength();
export const laps = 2;
export const pads = [
  [0.17, -3.5],
  [0.39, 3.5],
  [0.61, 0],
  [0.825, -3.5],
];
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const wrap = (d: number) => ((d % length) + length) % length;
export function frame(d: number) {
  const t = wrap(d) / length;
  const p = curve.getPointAt(t);
  const f = curve.getTangentAt(t);
  const r = new Vector3(-f.z, 0, f.x).normalize();
  return {
    p,
    f,
    r,
    at: (x: number, y = 0) =>
      p
        .clone()
        .addScaledVector(r, x)
        .add(new Vector3(0, y, 0)),
  };
}

// Signed curvature per metre, sampled once for the handling model and AI.
const bends = Array.from({ length: Math.ceil(length) }, (_, i) => {
  const a = frame(i - 6),
    b = frame(i + 6);
  return b.f.dot(a.r) / 12;
});
export const bend = (d: number) => bends[Math.floor(wrap(d))];
export type Key = 'left' | 'right' | 'brake' | 'drift' | 'boost';
export const clock = (t: number) => {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const ticks = Math.round(t * 100);
  return pad(ticks / 6000) + ':' + pad((ticks / 100) % 60) + '.' + pad(ticks % 100);
};

export class Race {
  cars = [0, 1, 2, 3, 4, 5].map((i) => ({
    d: i ? 6 + Math.floor((i - 1) / 2) * 6 : 0,
    x: i ? (i % 2 ? -3 : 3) : 0,
    speed: 0,
    steer: 0,
    boost: 0,
    finish: 0,
  }));
  time = -3;
  charge = 100;
  slide = 0;
  lateral = 0;
  impact = 0;
  split = 0;
  padHit = -1;
  get player() {
    return this.cars[0];
  }
  get rank() {
    return (
      1 + this.cars.filter((c) => c.d > this.player.d || (c.finish && c.finish < this.player.finish)).length
    );
  }
  get lap() {
    return this.split ? 2 : 1;
  }

  step(dt: number, keys: Set<Key>) {
    const p = this.player;
    if (p.finish) return;
    this.time += dt;
    if (this.time < 0) return;
    const turn = Number(keys.has('right')) - Number(keys.has('left'));
    p.steer += (turn - p.steer) * (1 - Math.exp(-dt * 10));
    this.impact = Math.max(0, this.impact - dt);
    this.cars.forEach((c) => (c.boost = Math.max(0, c.boost - dt)));
    if (keys.delete('boost') && this.charge >= 100) {
      this.charge = 0;
      p.boost = 1.95;
    }
    if (turn && keys.has('drift') && p.speed > 17 && !this.impact) {
      this.slide += dt;
      this.charge = Math.min(100, this.charge + 46 * dt);
    } else {
      if (this.slide > 0.48 && !this.impact) p.boost = Math.max(p.boost, 0.44);
      this.slide = 0;
    }
    const limit = p.boost ? 75 : this.slide ? 42 : 49;
    const accel = p.boost ? 45 : this.impact ? 8 : 14;
    p.speed = keys.has('brake')
      ? Math.max(0, p.speed - 38 * dt)
      : p.speed + clamp(limit - p.speed, -18 * dt, accel * dt);
    // Front wheels steer relative to the tangent. Grip falls during a slide.
    const grip = this.slide ? 2.6 : 5;
    const force =
      p.steer * Math.min(p.speed * 2.5, this.slide ? 59 : 49) -
      bend(p.d) * p.speed ** 2 * (this.slide ? 0.48 : 0.72);
    this.lateral += (force - grip * this.lateral) * dt;
    this.lateral = clamp(this.lateral, -p.speed, p.speed);
    p.x += this.lateral * dt;
    if (Math.abs(p.x) > 7.15) {
      p.x = Math.sign(p.x) * 7.1;
      this.lateral = -Math.sign(p.x) * 7;
      if (!this.impact) p.speed *= 0.55;
      this.impact = 0.55;
      p.boost = 0;
    }
    pads.forEach(([u, lane], index) => {
      const id = this.lap * pads.length + index;
      if (this.padHit !== id && Math.abs(wrap(p.d) - u * length) < 4 && Math.abs(p.x - lane) < 2.2) {
        this.padHit = id;
        p.boost = Math.max(p.boost, 0.85);
        this.charge = Math.min(100, this.charge + 25);
      }
    });
    this.cars.forEach((c, i) => {
      if (c.finish) return;
      if (i) {
        const corner = bend(c.d + 22);
        const lane = (i % 2 ? -3 : 3) + Math.sin(i * 3 + c.d / 37) * 1.45 + corner * 65;
        const ahead = this.cars.find(
          (o) => o !== c && o.d >= c.d && o.d - c.d < 10 && Math.abs(c.x - o.x) < 2.45
        );
        const target = ahead ? ahead.x + (c.x >= ahead.x ? 3 : -3) : lane;
        c.steer = clamp(clamp(target, -6, 6) - c.x, -1, 1);
        c.x += c.steer * dt * Math.min(5, c.speed * 0.3);
        if (Math.sin(this.time * 0.85 + i * 3) > 0.99 && !c.boost) c.boost = 1;
        const top = 43 + i * 1.9 - Math.abs(corner) * 290 + (c.boost ? 15 : 0);
        c.speed += clamp(top - c.speed, -19 * dt, (11 + i) * dt);
        if (Math.abs(p.d - c.d) < 3.8 && Math.abs(p.x - c.x) < 2.15) {
          const side = p.x >= c.x ? 1 : -1;
          c.x = clamp(p.x - side * 2.16, -7, 7);
          this.lateral = clamp(this.lateral + side * 1.8, -13, 13);
        }
      }
      c.d += dt * c.speed * (1 + clamp(c.x * bend(c.d), -0.1, 0.1));
      if (c.d >= length * laps) {
        c.finish = this.time;
        c.d = length * laps;
      }
    });
    if (!this.split && p.d >= length) this.split = this.time;
  }
}
