// Re-attach every part of Pip to the bone it belongs to (toy-style rigid skinning),
// with soft blends only where the overalls bend (hips -> legs -> knees, waist -> chest).
// Tripo's auto-rig tied the scarf to the head and the body to the arms and legs, which
// tore the mesh in motion. Part names (tripo_part_N) are specific to pip-rigged.glb.
//
// Run (needs @gltf-transform/core, /extensions and /cli, e.g. via npx):
//   node assets-src/characters/reweight-pip.mjs assets-src/characters/pip-rigged.glb /tmp/pip-fixed.glb
//   npx @gltf-transform/cli optimize /tmp/pip-fixed.glb public/assets/characters/pip.glb \
//     --compress meshopt --texture-compress webp --texture-size 512 \
//     --simplify false --join false --palette false
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [,, input, output] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const skin = doc.getRoot().listSkins()[0];
const joints = skin.listJoints();
const J = Object.fromEntries(joints.map((j, i) => [j.getName().replace('mixamorig:', ''), i]));

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

// Torso (overalls, backpack, straps, buttons): hips -> spine1 -> spine2 by height.
function torso(y) {
  const a = smooth(0.24, 0.31, y); // into Spine1
  const b = smooth(0.32, 0.40, y); // into Spine2
  return { Hips: 1 - a, Spine1: a * (1 - b), Spine2: a * b };
}
// Lower overalls: hips -> left/right upper leg -> knee. Left side is -Z.
function body(x, y, z) {
  const leg = smooth(0.215, 0.15, y);          // 0 at waist, 1 down the pant legs
  if (leg <= 0) return torso(y);
  const left = clamp(0.5 - z / 0.07);          // soft split across the crotch
  const knee = smooth(0.125, 0.09, y);         // lower pant cuff follows the shin
  const w = { ...torso(y) };
  for (const k in w) w[k] *= 1 - leg;
  w.LeftUpLeg = leg * left * (1 - knee);
  w.LeftLeg = leg * left * knee;
  w.RightUpLeg = leg * (1 - left) * (1 - knee);
  w.RightLeg = leg * (1 - left) * knee;
  return w;
}
const rigid = (name) => () => ({ [name]: 1 });

const PARTS = {
  tripo_part_0: body,                 // overalls + shirt
  tripo_part_2: rigid('Head'),        // head + hat
  tripo_part_8: rigid('Head'),        // pom-pom
  tripo_part_13: rigid('Head'), tripo_part_14: rigid('Head'), // eyes
  tripo_part_15: rigid('Head'), tripo_part_16: rigid('Head'), // nose, mouth
  tripo_part_3: rigid('Spine2'),      // scarf: sits on the shoulders, never splits from the head
  tripo_part_11: rigid('RightArm'),   // sleeves
  tripo_part_12: rigid('LeftArm'),
  tripo_part_1: rigid('RightForeArm'),// mittens
  tripo_part_6: rigid('LeftForeArm'),
  tripo_part_4: rigid('RightFoot'),   // shoes
  tripo_part_7: rigid('LeftFoot'),
};
// Everything else (backpack, straps, buckles, buttons) rides on the torso.
const fallback = (x, y) => torso(y);

let parts = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const fn = PARTS[node.getName()] ?? fallback;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const jAcc = prim.getAttribute('JOINTS_0'), wAcc = prim.getAttribute('WEIGHTS_0');
    const p = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      const w = fn(p[0], p[1], p[2]);
      let list = Object.entries(w).filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = list.reduce((s, [, v]) => s + v, 0);
      const jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
      list.forEach(([n, v], k) => { if (J[n] === undefined) throw new Error('no bone ' + n); jj[k] = J[n]; ww[k] = v / sum; });
      jAcc.setElement(i, jj); wAcc.setElement(i, ww);
    }
  }
  parts++;
}
await io.write(output, doc);
console.log('re-weighted parts:', parts);
