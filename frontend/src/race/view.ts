import * as T from 'three';
import { coast } from './coast';
import { car, paints } from './models';
import { frame, Race, wrap, length } from './race';

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(58, 1, 0.08, 650);
  coast(scene);
  const cars = paints.map((color, i) => car(color, i === 0));
  cars.forEach((c) => scene.add(c.group));
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(0.055, 0.055, 0.56),
    new T.MeshBasicMaterial({ color: 0xffdf4b }),
    36
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const dummy = new T.Object3D();
  const up = new T.Vector3(0, 1, 0);
  const bodies = cars.map((c) => c.body.geometry);
  let width = 0,
    height = 0,
    selected = 0;

  function draw(race: Race, garage: boolean, paint: number, now: number) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7, Math.sqrt(2200000 / (w * h))));
      renderer.setSize(w, h, false);
    }
    if (selected !== paint) {
      // Keep the player's plate and swap only the painted chassis.
      cars[selected].body.geometry = bodies[selected];
      cars[0].body.geometry = bodies[paint];
      if (paint) cars[paint].body.geometry = bodies[0];
      selected = paint;
    }
    const p = race.player;
    const distance = garage ? -16 : p.d;
    const road = frame(distance);
    const pos = road.at(p.x);
    race.cars.forEach((c, i) => {
      const { group, jet } = cars[i];
      const gap = wrap(c.d - p.d + length / 2) - length / 2;
      group.visible = !i || (!garage && !c.finish && gap > -4 && gap < 185);
      if (!group.visible) return;
      const f = i ? frame(c.d) : road;
      group.position.copy(f.at(c.x, 0.035));
      group.quaternion.setFromRotationMatrix(
        new T.Matrix4().makeBasis(f.r, f.r.clone().cross(f.f), f.f.clone().negate())
      );
      group.rotateY(-c.steer * (!i && race.slide ? 0.47 : 0.105));
      group.rotateZ(c.steer * 0.038);
      jet.visible = !!c.boost;
      jet.scale.z = 0.86 + 0.21 * Math.sin(now * 0.051);
    });
    sparks.visible = !!(race.slide || race.impact);
    if (sparks.visible) {
      for (let i = 0; i < sparks.count; i++) {
        const t = (race.time * 3 + i * 0.379) % 1;
        dummy.position
          .copy(pos)
          .addScaledVector(road.f, -1.4 - t * 4)
          .addScaledVector(road.r, (i % 2 ? 1 : -1) * (1 + t * 0.55) + Math.sin(i) * 0.22 + p.steer * 0.68);
        dummy.position.y += 0.15 + t * (0.5 + Math.sin(i) * 0.39);
        dummy.quaternion.copy(cars[0].group.quaternion);
        dummy.scale.setScalar(1 - t);
        dummy.updateMatrix();
        sparks.setMatrixAt(i, dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    }
    camera.aspect = w / h;
    camera.clearViewOffset();
    if (garage) {
      const portrait = w / h < 1;
      const angle = 0.73 + Math.sin(now * 0.00042) * 0.09;
      const radius = portrait ? 6.1 : 5.55;
      camera.fov = portrait
        ? (2 * Math.atan((0.49 * h) / w) * 180) / Math.PI
        : Math.max(31, (2 * Math.atan((0.87 * h) / w) * 180) / Math.PI);
      camera.position
        .copy(pos)
        .addScaledVector(road.r, Math.sin(angle) * radius)
        .addScaledVector(road.f, -Math.cos(angle) * radius)
        .addScaledVector(up, 2.12);
      camera.lookAt(pos.clone().addScaledVector(up, 0.77));
      camera.setViewOffset(w, h, portrait ? 0 : -w * 0.182, portrait ? -h * 0.032 : -h * 0.095, w, h);
    } else {
      camera.fov = (w / h < 1 ? 68 : 56) + p.speed * 0.068 + (p.boost ? 6 : 0);
      camera.position
        .copy(pos)
        .addScaledVector(road.f, w / h < 1 ? -8.1 : -8.25)
        .addScaledVector(up, 3.55);
      camera.lookAt(frame(distance + 11).at(p.x * 0.73, 0.62));
      camera.rotateZ(p.steer * 0.023 + (race.impact ? Math.sin(now * 0.1) * 0.013 : 0));
      camera.setViewOffset(w, h, 0, h * (w / h < 1 ? 0.075 : 0.1), w, h);
    }
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  return {
    draw,
    dispose() {
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose();
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      sparks.dispose();
      if (scene.background instanceof T.Texture) scene.background.dispose();
      renderer.dispose();
    },
  };
}
