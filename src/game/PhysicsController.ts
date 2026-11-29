import type { ObstacleConfig } from './types';

export interface RaftPhysicsState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  roll: number;
  pitch: number;
  yaw: number;
}

export interface PondBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface StepPhysicsResult {
  bouncedObstacleId: string | null;
  reachedGoal: boolean;
  speed: number;
}

export class PhysicsController {
  public state: RaftPhysicsState;
  private lastObstacleBounceTime = -1;

  constructor(initialX = 0, initialZ = 2.15) {
    this.state = {
      x: initialX,
      z: initialZ,
      vx: 0,
      vz: 0,
      roll: 0,
      pitch: 0,
      yaw: 0,
    };
  }

  public reset(x: number, z: number): void {
    this.state.x = x;
    this.state.z = z;
    this.state.vx = 0;
    this.state.vz = 0;
    this.state.roll = 0;
    this.state.pitch = 0;
    this.state.yaw = 0;
    this.lastObstacleBounceTime = -1;
  }

  /**
   * Critically damped water-glide steering + tangential obstacle sliding.
   * Gives 4-5 year olds predictable, responsive finger control without jitter,
   * sticky collisions, or overshoot.
   */
  public step(
    dt: number,
    elapsed: number,
    dragTarget: [number, number] | null,
    bounds: PondBounds,
    raftRadius: number,
    obstacles: ObstacleConfig[],
    goalPos: [number, number],
    goalRadius: number,
  ): StepPhysicsResult {
    const clampedDt = Math.min(dt, 0.05);

    if (dragTarget) {
      // Critically damped spring toward finger target (zero wobble/overshoot)
      const dx = dragTarget[0] - this.state.x;
      const dz = dragTarget[1] - this.state.z;
      const omega = 8.5;
      const ax = omega * omega * dx - 2 * omega * this.state.vx;
      const az = omega * omega * dz - 2 * omega * this.state.vz;
      this.state.vx += ax * clampedDt;
      this.state.vz += az * clampedDt;
    } else {
      // Smooth water glide deceleration when finger lifts
      const coastDrag = Math.exp(-5.2 * clampedDt);
      this.state.vx *= coastDrag;
      this.state.vz *= coastDrag;
    }

    // Smooth preschool-friendly speed cap
    const maxSpeed = 5.4;
    const speedSq = this.state.vx * this.state.vx + this.state.vz * this.state.vz;
    if (speedSq > maxSpeed * maxSpeed) {
      const inv = maxSpeed / Math.sqrt(speedSq);
      this.state.vx *= inv;
      this.state.vz *= inv;
    }

    this.state.x += this.state.vx * clampedDt;
    this.state.z += this.state.vz * clampedDt;

    // Soft cushioned shore boundaries
    if (this.state.x < bounds.minX) {
      this.state.x = bounds.minX;
      if (this.state.vx < 0) this.state.vx *= -0.25;
    } else if (this.state.x > bounds.maxX) {
      this.state.x = bounds.maxX;
      if (this.state.vx > 0) this.state.vx *= -0.25;
    }

    if (this.state.z < bounds.minZ) {
      this.state.z = bounds.minZ;
      if (this.state.vz < 0) this.state.vz *= -0.25;
    } else if (this.state.z > bounds.maxZ) {
      this.state.z = bounds.maxZ;
      if (this.state.vz > 0) this.state.vz *= -0.25;
    }

    // Playful tangential sliding + soft bounce around floating pond obstacles
    let bouncedObstacleId: string | null = null;
    for (const obs of obstacles) {
      const driftX = obs.driftAmplitude
        ? Math.sin(elapsed * (obs.driftSpeed ?? 1) + obs.bobOffset) *
          obs.driftAmplitude[0]
        : 0;
      const driftZ = obs.driftAmplitude
        ? Math.cos(elapsed * (obs.driftSpeed ?? 1) + obs.bobOffset) *
          obs.driftAmplitude[1]
        : 0;

      const ox = obs.position[0] + driftX;
      const oz = obs.position[2] + driftZ;

      const dx = this.state.x - ox;
      const dz = this.state.z - oz;
      const minDist = raftRadius + obs.radius;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist) {
        const dist = Math.max(0.001, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        // Smoothly separate without teleporting
        this.state.x += nx * (overlap + 0.015);
        this.state.z += nz * (overlap + 0.015);

        // Preserve tangential velocity so the raft glides naturally around the buoy/duck
        const vn = this.state.vx * nx + this.state.vz * nz;
        if (vn < 0) {
          this.state.vx -= 1.35 * vn * nx;
          this.state.vz -= 1.35 * vn * nz;
        }

        // Cooldown prevents repeated buzzing if child holds finger past an obstacle
        if (elapsed - this.lastObstacleBounceTime > 0.22) {
          this.lastObstacleBounceTime = elapsed;
          this.state.vx += nx * 1.1;
          this.state.vz += nz * 1.1;
          bouncedObstacleId = obs.id;
        }
      }
    }

    // Gentle buoyant roll/pitch/yaw into turns
    const targetRoll = -this.state.vx * 0.045;
    const targetPitch = this.state.vz * 0.04;
    const tiltLerp = 1 - Math.exp(-9 * clampedDt);
    this.state.roll += (targetRoll - this.state.roll) * tiltLerp;
    this.state.pitch += (targetPitch - this.state.pitch) * tiltLerp;

    const speed = Math.sqrt(
      this.state.vx * this.state.vx + this.state.vz * this.state.vz,
    );
    if (speed > 0.22) {
      const targetYaw = Math.atan2(this.state.vx, -this.state.vz) * 0.2;
      this.state.yaw +=
        (targetYaw - this.state.yaw) * (1 - Math.exp(-5 * clampedDt));
    } else {
      this.state.yaw += (0 - this.state.yaw) * (1 - Math.exp(-3.5 * clampedDt));
    }

    // Check goal arrival at opposite shore pier
    const gdx = this.state.x - goalPos[0];
    const gdz = this.state.z - goalPos[1];
    const reachedGoal = gdx * gdx + gdz * gdz <= goalRadius * goalRadius;

    return {
      bouncedObstacleId,
      reachedGoal,
      speed,
    };
  }
}
