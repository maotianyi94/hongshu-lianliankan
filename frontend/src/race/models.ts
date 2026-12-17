import * as T from 'three';

export const paints = ['#ff243f', '#158cff', '#ffb700', '#853bfc', '#02dbb0', '#ff5ca8'];
const ink = '#101936',
  white = '#faffff';
type Vec = [number, number, number];

// Bake the individual shapes into a single vertex-coloured mesh per model.
export class Model {
  pos: number[] = [];
  colors: number[] = [];
  matrix = new T.Matrix4();
  private color = new T.Color();
  private vertex = new T.Vector3();

  face(color: string, ...points: T.Vector3[]) {
    this.color.set(color);
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [points[0], points[i], points[i + 1]]) {
        this.pos.push(p.x, p.y, p.z);
        this.colors.push(this.color.r, this.color.g, this.color.b);
      }
    }
  }

  shape(g: T.BufferGeometry, color: string, at: Vec, size: Vec, rotate: Vec = [0, 0, 0]) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotate));
    m.scale(new T.Vector3(...size))
      .setPosition(...at)
      .premultiply(this.matrix);
    const a = g.getAttribute('position');
    this.color.set(color);
    for (let i = 0; i < (g.index || a).count; i++) {
      const v = this.vertex.fromBufferAttribute(a, g.index ? g.index.getX(i) : i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
    return this;
  }
  box(color: string, at: Vec, size: Vec, rotation?: Vec) {
    return this.shape(cube, color, at, size, rotation);
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  }
}
const cube = new T.BoxGeometry();
const cylinder = new T.CylinderGeometry(1, 1, 1, 24);
const rounded = new T.DodecahedronGeometry(1, 1);

export function label(text: string, bg: string, fg: string, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round((1024 * h) / w);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, canvas.height);
  ctx.fillStyle = fg;
  ctx.font = 'italic 1000 ' + canvas.height * 0.8 + 'px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, canvas.height * 0.54, 980);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
}

export function car(paint: string, hero: boolean) {
  const group = new T.Group();
  const m = new Model();
  // Each section is [height, half width, nose, tail].
  function shell(rows: [number, number, number, number][], colors: string[]) {
    const rings = rows.map(([y, x, a, b]) =>
      [
        [-x + 0.16, a],
        [x - 0.16, a],
        [x, a + 0.24],
        [x, b - 0.21],
        [x - 0.16, b],
        [-x + 0.16, b],
        [-x, b - 0.21],
        [-x, a + 0.24],
      ].map(([u, v]) => new T.Vector3(u, y, v))
    );
    rings.slice(1).forEach((ring, i) =>
      ring.forEach((p, j) => {
        const k = (j + 1) % ring.length;
        m.face(colors[i], rings[i][j], p, ring[k], rings[i][k]);
      })
    );
    m.face(colors[colors.length - 1], ...rings[rings.length - 1].reverse());
  }
  shell(
    [
      [0.13, 1, -2.13, 2.08],
      [0.27, 1.12, -2.19, 2.14],
      [0.68, 1.14, -2.13, 2.16],
      [0.86, 1.09, -1.94, 2.07],
      [0.95, 0.96, -1.55, 1.96],
    ],
    [ink, paint, paint, paint]
  );
  shell(
    [
      [0.94, 0.98, -1.2, 1.53],
      [1.37, 0.79, -0.48, 0.82],
      [1.44, 0.72, -0.39, 0.72],
    ],
    ['#153759', paint]
  );
  m.box('#08203e', [0, 0.64, 2.14], [1.91, 0.31, 0.07])
    .box(ink, [0, 0.29, 2.11], [1.88, 0.23, 0.1])
    .box('#ff0055', [0, 0.68, 2.18], [1.72, 0.052, 0.02])
    .box(ink, [0, 1.25, 1.94], [2.52, 0.073, 0.35], [-0.14, 0, 0])
    .box(paint, [0, 1.295, 2.1], [2.48, 0.045, 0.05]);
  for (const s of [-1, 1]) {
    m.box(white, [s * 0.145, 1.445, 0.165], [0.18, 0.012, 1.1])
      .box(white, [s * 0.15, 0.957, 1.72], [0.18, 0.015, 0.47])
      .box(white, [s * 0.15, 0.957, -1.37], [0.18, 0.015, 0.36])
      .box(ink, [s * 0.68, 1.09, 1.88], [0.075, 0.35, 0.16], [0.34, 0, 0])
      .box(paint, [s * 1.235, 1.25, 1.93], [0.065, 0.25, 0.48], [-0.2, 0, 0])
      .box('#ff2146', [s * 0.675, 0.66, 2.185], [0.49, 0.164, 0.03])
      .box('#ffe1ce', [s * 0.69, 0.69, 2.205], [0.4, 0.048, 0.017])
      .box(white, [s * 0.72, 0.71, -2.11], [0.38, 0.12, 0.09])
      .box(paint, [s * 1.08, 1.06, -0.69], [0.32, 0.13, 0.21])
      .box(ink, [s * 0.88, 1.16, 0.32], [0.125, 0.5, 0.08], [0, 0, s * 0.42])
      .box(white, [s * 1.15, 0.44, 0], [0.02, 0.09, 1.95])
      .box(ink, [s * 1.14, 0.22, 0], [0.12, 0.16, 2.1])
      .shape(cylinder, '#95b4cf', [s * 0.69, 0.31, 2.17], [0.138, 0.17, 0.138], [1.57, 0, 0])
      .shape(cylinder, ink, [s * 0.69, 0.31, 2.23], [0.105, 0.09, 0.105], [1.57, 0, 0]);
    for (const z of [-1.34, 1.36]) {
      m.shape(cylinder, '#10142a', [s * 1.06, 0.43, z], [0.435, 0.33, 0.435], [0, 0, 1.57])
        .shape(cylinder, '#596583', [s * 1.225, 0.43, z], [0.315, 0.02, 0.315], [0, 0, 1.57])
        .shape(cylinder, ink, [s * 1.24, 0.43, z], [0.26, 0.02, 0.26], [0, 0, 1.57])
        .shape(cylinder, paint, [s * 1.26, 0.43, z], [0.095, 0.03, 0.095], [0, 0, 1.57]);
      for (let i = 0; i < 4; i++)
        m.box('#e7faff', [s * 1.255, 0.43, z], [0.01, 0.54, 0.045], [(i * Math.PI) / 4, 0, 0]);
    }
  }
  const body = m.mesh();
  const plate = label(hero ? 'HS • 07' : 'RUSH', white, ink, 0.53, 0.16);
  plate.position.set(0, 0.46, 2.195);
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 32),
    new T.MeshBasicMaterial({ color: 0x06122e, transparent: true, opacity: 0.52, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.045;
  shadow.scale.set(1.58, 2.72, 1);
  group.add(body, plate, shadow);
  const flame = new Model();
  for (const s of [-1, 1]) {
    flame
      .shape(rounded, '#00ceff', [s * 0.69, 0, 1], [0.15, 0.15, 1.12])
      .shape(rounded, white, [s * 0.69, 0, 0.46], [0.17, 0.17, 0.54]);
  }
  const jet = flame.mesh();
  jet.position.set(0, 0.31, 2.26);
  group.add(jet);
  return { group, jet, body };
}
