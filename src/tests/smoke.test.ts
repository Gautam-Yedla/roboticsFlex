import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';

describe('Phase 0 scaffold', () => {
  it('initializes deterministic Rapier3D physics world', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.1, 0.2), body);
    world.step();
    const pos = body.translation();
    expect(pos.y).toBeLessThan(1);
  });
});
