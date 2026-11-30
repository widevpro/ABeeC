import * as THREE from 'three';
import type { CharacterMood } from './types';

/**
 * Procedural animation for the rigged Pip model (Mixamo skeleton from Tripo).
 *
 * Pip has no animation clips: every pose is built here in code, sized for his short
 * legs and big head (stock Mixamo clips tear the scarf and push the mittens into
 * the belly). Each part of the mesh follows exactly one bone, see
 * assets-src/characters/reweight-pip.mjs.
 *
 * Angles are in Pip's own frame at rest: X = his left, Y = up, Z = forward.
 *   rotation about X: + tips the spine/head forward, + swings a leg or arm backward,
 *                     + bends a knee.
 *   rotation about Y: + turns toward his left.
 *   rotation about Z: + raises the left arm sideways, - raises the right arm.
 */

const BONES = [
  'Hips',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'LeftArm',
  'LeftForeArm',
  'RightArm',
  'RightForeArm',
] as const;
type BoneName = (typeof BONES)[number];
type Pose = Record<BoneName, [number, number, number]>;

/** World units per full walk cycle (two steps), and the fastest cadence allowed. */
const STRIDE = 1.25;
const MAX_CYCLES_PER_SEC = 2.9;
/** How quickly the pose follows its target (higher = snappier). */
const POSE_SHARPNESS = 16;

function emptyPose(): Pose {
  const pose = {} as Pose;
  for (const name of BONES) pose[name] = [0, 0, 0];
  return pose;
}

function blendInto(out: Pose, a: Pose, b: Pose, w: number): void {
  for (const name of BONES) {
    for (let i = 0; i < 3; i++) out[name][i] = a[name][i] + (b[name][i] - a[name][i]) * w;
  }
}

interface RigBone {
  bone: THREE.Bone;
  restLocal: THREE.Quaternion;
  restModel: THREE.Quaternion;
  restModelInv: THREE.Quaternion;
}

export interface PipRigFrame {
  mood: CharacterMood;
  /** Seconds since start. */
  time: number;
  delta: number;
  /** Ground speed in world units per second (measured from the root's movement). */
  speed: number;
  /** True while the root is moving along a walk route (or free-roam walking). */
  walking: boolean;
  /** 0..1 progress of a jump, or null when not jumping. */
  hopProgress: number | null;
}

export class PipRig {
  private bones = new Map<BoneName, RigBone>();
  private current = emptyPose();
  private target = emptyPose();
  private idle = emptyPose();
  private gait = emptyPose();
  private phase = 0;
  private gaitWeight = 0;
  private bob = 0;
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpE = new THREE.Euler();

  /** Returns null when the model has no Mixamo skeleton (e.g. the static Pip). */
  static create(scene: THREE.Object3D): PipRig | null {
    const rig = new PipRig(scene);
    return rig.bones.size === BONES.length ? rig : null;
  }

  private constructor(scene: THREE.Object3D) {
    scene.updateMatrixWorld(true);
    const sceneInv = new THREE.Quaternion();
    scene.getWorldQuaternion(sceneInv).invert();
    scene.traverse((obj) => {
      if (!(obj as THREE.Bone).isBone) return;
      // GLTFLoader strips the ':' from 'mixamorig:Hips'.
      const name = obj.name.replace(/^mixamorig:?/, '') as BoneName;
      if (!BONES.includes(name) || this.bones.has(name)) return;
      const restModel = sceneInv.clone().multiply(obj.getWorldQuaternion(new THREE.Quaternion()));
      this.bones.set(name, {
        bone: obj as THREE.Bone,
        restLocal: obj.quaternion.clone(),
        restModel,
        restModelInv: restModel.clone().invert(),
      });
    });
  }

  /** Vertical body offset (world units) to add to the model, e.g. bounce while walking. */
  get bodyOffsetY(): number {
    return this.bob;
  }

  update(frame: PipRigFrame): void {
    const { mood, time: t, delta, speed, walking, hopProgress } = frame;

    // Walk cycle advances with the distance actually covered, so feet match the ground.
    const cycles = Math.min(speed / STRIDE, MAX_CYCLES_PER_SEC);
    this.phase = (this.phase + cycles * Math.PI * 2 * delta) % (Math.PI * 200);
    const gaitTarget = walking ? THREE.MathUtils.smoothstep(speed, 0.15, 1.2) : 0;
    this.gaitWeight = THREE.MathUtils.damp(this.gaitWeight, gaitTarget, 10, delta);

    let bobTarget = 0;
    this.poseIdle(this.idle, t);
    if (hopProgress !== null) {
      bobTarget = this.poseHop(this.target, hopProgress);
    } else if (walking || mood === 'walking' || mood === 'idle' || mood === 'hopping') {
      const walkBob = this.poseWalk(this.gait, this.phase);
      blendInto(this.target, this.idle, this.gait, this.gaitWeight);
      bobTarget = THREE.MathUtils.lerp(Math.sin(t * 2.2) * 0.008, walkBob, this.gaitWeight);
    } else if (mood === 'excited') {
      bobTarget = this.poseExcited(this.target, t);
    } else if (mood === 'dancing') {
      bobTarget = this.poseDance(this.target, t);
    } else if (mood === 'bumping') {
      bobTarget = this.poseBump(this.target, t);
    } else if (mood === 'sailing') {
      bobTarget = this.poseSail(this.target, t);
    } else {
      blendInto(this.target, this.idle, this.idle, 0);
    }

    // Ease toward the target so mood changes never snap.
    const k = 1 - Math.exp(-POSE_SHARPNESS * delta);
    for (const name of BONES) {
      const c = this.current[name];
      const g = this.target[name];
      c[0] += (g[0] - c[0]) * k;
      c[1] += (g[1] - c[1]) * k;
      c[2] += (g[2] - c[2]) * k;
    }
    this.bob += (bobTarget - this.bob) * k;
    this.apply();
  }

  /** Writes the current pose onto the bones: local = rest * (restModel^-1 * R * restModel). */
  private apply(): void {
    for (const [name, rb] of this.bones) {
      const [x, y, z] = this.current[name];
      this.tmpQ.setFromEuler(this.tmpE.set(x, y, z, 'YXZ'));
      rb.bone.quaternion
        .copy(rb.restLocal)
        .multiply(rb.restModelInv)
        .multiply(this.tmpQ)
        .multiply(rb.restModel);
    }
  }

  private poseIdle(p: Pose, t: number): void {
    const breathe = Math.sin(t * 2.2);
    const shift = Math.sin(t * 0.8);
    p.Hips = [0, 0, shift * 0.025];
    p.Spine1 = [breathe * 0.025, 0, -shift * 0.02];
    p.Spine2 = [breathe * 0.015, 0, 0];
    p.Neck = [0, 0, 0];
    p.Head = [-0.03 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.45) * 0.2, Math.sin(t * 0.9) * 0.06];
    p.LeftUpLeg = [0, 0, -shift * 0.025];
    p.RightUpLeg = [0, 0, -shift * 0.025];
    p.LeftLeg = [0.04 * (1 + shift), 0, 0];
    p.RightLeg = [0.04 * (1 - shift), 0, 0];
    p.LeftFoot = [-0.02 * (1 + shift), 0, 0];
    p.RightFoot = [-0.02 * (1 - shift), 0, 0];
    p.LeftArm = [Math.sin(t * 1.1) * 0.05, 0, 0.06 + breathe * 0.03];
    p.RightArm = [-Math.sin(t * 1.1) * 0.05, 0, -0.06 - breathe * 0.03];
    p.LeftForeArm = [-0.1, 0, 0];
    p.RightForeArm = [-0.1, 0, 0];
  }

  /** Toddler walk: short quick steps, a waddle from side to side, arms swinging clear of the belly. */
  private poseWalk(p: Pose, phase: number): number {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const thighL = -0.55 * s;
    const thighR = 0.55 * s;
    const kneeL = 0.9 * Math.max(0, c);
    const kneeR = 0.9 * Math.max(0, -c);
    p.Hips = [0, -0.12 * s, 0.08 * c];
    p.Spine1 = [0.1, 0, -0.03 * c];
    p.Spine2 = [0.02, 0.18 * s, 0];
    p.Neck = [0, -0.06 * s, -0.05 * c];
    p.Head = [0.04 * Math.sin(phase * 2) - 0.02, 0, 0];
    p.LeftUpLeg = [thighL, 0, -0.08 * c];
    p.RightUpLeg = [thighR, 0, -0.08 * c];
    p.LeftLeg = [kneeL, 0, 0];
    p.RightLeg = [kneeR, 0, 0];
    p.LeftFoot = [-(thighL + kneeL) * 0.7, 0, 0];
    p.RightFoot = [-(thighR + kneeR) * 0.7, 0, 0];
    p.LeftArm = [0.55 * s, 0, 0.14];
    p.RightArm = [-0.55 * s, 0, -0.14];
    p.LeftForeArm = [-0.25 - 0.2 * Math.max(0, -s), 0, 0];
    p.RightForeArm = [-0.25 - 0.2 * Math.max(0, s), 0, 0];
    // Highest when the legs pass each other, lowest as each foot lands.
    return 0.05 * Math.abs(c) - 0.02;
  }

  /** Jump: crouch, tuck the legs and lift the arms in the air, squash on landing. */
  private poseHop(p: Pose, progress: number): number {
    const air = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
    const crouch = progress < 0.12 ? 1 - progress / 0.12 : progress > 0.88 ? (progress - 0.88) / 0.12 : 0;
    const knee = 1.0 * air + 0.5 * crouch;
    const thigh = -0.65 * air - 0.3 * crouch;
    p.Hips = [0, 0, 0];
    p.Spine1 = [0.12 * air + 0.15 * crouch, 0, 0];
    p.Spine2 = [0, 0, 0];
    p.Neck = [0, 0, 0];
    p.Head = [-0.18 * air, 0, 0];
    p.LeftUpLeg = [thigh, 0, 0.05 * air];
    p.RightUpLeg = [thigh, 0, -0.05 * air];
    p.LeftLeg = [knee, 0, 0];
    p.RightLeg = [knee, 0, 0];
    p.LeftFoot = [-(thigh + knee) * 0.6, 0, 0];
    p.RightFoot = [-(thigh + knee) * 0.6, 0, 0];
    p.LeftArm = [-0.3 * air, 0, 0.3 + 1.1 * air];
    p.RightArm = [-0.3 * air, 0, -0.3 - 1.1 * air];
    p.LeftForeArm = [-0.3 * air, 0, 0];
    p.RightForeArm = [-0.3 * air, 0, 0];
    return -0.06 * crouch;
  }

  /** Happy bouncing on the spot with both arms up. */
  private poseExcited(p: Pose, t: number): number {
    const b = Math.abs(Math.sin(t * 9));
    const low = 1 - b;
    p.Hips = [0, 0, 0];
    p.Spine1 = [0.06 * low, 0, 0];
    p.Spine2 = [0, 0, 0];
    p.Neck = [0, 0, 0];
    p.Head = [-0.12, 0, Math.sin(t * 9) * 0.08];
    p.LeftUpLeg = [-0.3 * low, 0, 0];
    p.RightUpLeg = [-0.3 * low, 0, 0];
    p.LeftLeg = [0.6 * low, 0, 0];
    p.RightLeg = [0.6 * low, 0, 0];
    p.LeftFoot = [-0.2 * low, 0, 0];
    p.RightFoot = [-0.2 * low, 0, 0];
    p.LeftArm = [-0.2, 0, 1.75 + Math.sin(t * 18) * 0.2];
    p.RightArm = [-0.2, 0, -1.75 - Math.sin(t * 18) * 0.2];
    p.LeftForeArm = [-0.2, 0, 0];
    p.RightForeArm = [-0.2, 0, 0];
    return b * 0.16 - 0.03 * low;
  }

  /** Celebration dance: hip sway, alternating arms and knees, head bop. */
  private poseDance(p: Pose, t: number): number {
    const w = Math.sin(t * 6);
    const half = Math.sin(t * 3);
    p.Hips = [0, 0.3 * half, 0.12 * w];
    p.Spine1 = [0.05, 0, -0.08 * w];
    p.Spine2 = [0, -0.15 * half, 0];
    p.Neck = [0, 0, 0];
    p.Head = [-0.05, 0.1 * half, 0.16 * w];
    p.LeftUpLeg = [-0.25 * Math.max(0, w), 0, -0.12 * w];
    p.RightUpLeg = [-0.25 * Math.max(0, -w), 0, -0.12 * w];
    p.LeftLeg = [0.5 * Math.max(0, w), 0, 0];
    p.RightLeg = [0.5 * Math.max(0, -w), 0, 0];
    p.LeftFoot = [-0.15 * Math.max(0, w), 0, 0];
    p.RightFoot = [-0.15 * Math.max(0, -w), 0, 0];
    p.LeftArm = [-0.2, 0, 1.2 + 0.55 * w];
    p.RightArm = [-0.2, 0, -1.2 + 0.55 * w];
    p.LeftForeArm = [-0.55, 0, 0];
    p.RightForeArm = [-0.55, 0, 0];
    return 0.06 * Math.abs(w);
  }

  /** Bonk: wobble with arms out. */
  private poseBump(p: Pose, t: number): number {
    const w = Math.sin(t * 14);
    p.Hips = [0, 0, 0.14 * w];
    p.Spine1 = [-0.08, 0, -0.06 * w];
    p.Spine2 = [0, 0, 0];
    p.Neck = [0, 0, 0];
    p.Head = [0.1, 0, -0.1 * w];
    p.LeftUpLeg = [0, 0, -0.1 * w];
    p.RightUpLeg = [0, 0, -0.1 * w];
    p.LeftLeg = [0.2, 0, 0];
    p.RightLeg = [0.2, 0, 0];
    p.LeftFoot = [-0.1, 0, 0];
    p.RightFoot = [-0.1, 0, 0];
    p.LeftArm = [-0.2, 0, 0.95 + 0.2 * w];
    p.RightArm = [-0.2, 0, -0.95 + 0.2 * w];
    p.LeftForeArm = [-0.2, 0, 0];
    p.RightForeArm = [-0.2, 0, 0];
    return 0.08 * Math.abs(Math.sin(t * 11));
  }

  /** On the raft: knees soft, arms out for balance, body rolling with the water. */
  private poseSail(p: Pose, t: number): number {
    const roll = Math.sin(t * 2.2);
    p.Hips = [0, 0, 0.05 * roll];
    p.Spine1 = [0.04, 0, 0.06 * roll];
    p.Spine2 = [0, 0, 0];
    p.Neck = [0, 0, 0];
    p.Head = [-0.04, Math.sin(t * 0.6) * 0.15, -0.08 * roll];
    p.LeftUpLeg = [-0.12, 0, -0.05 * roll];
    p.RightUpLeg = [-0.12, 0, -0.05 * roll];
    p.LeftLeg = [0.25, 0, 0];
    p.RightLeg = [0.25, 0, 0];
    p.LeftFoot = [-0.1, 0, 0];
    p.RightFoot = [-0.1, 0, 0];
    p.LeftArm = [-0.1, 0, 0.7 + Math.sin(t * 3) * 0.12];
    p.RightArm = [-0.1, 0, -0.7 + Math.sin(t * 3) * 0.12];
    p.LeftForeArm = [-0.15, 0, 0];
    p.RightForeArm = [-0.15, 0, 0];
    return Math.sin(t * 3.2) * 0.02;
  }
}
