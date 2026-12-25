/**
 * Soft round "contact" shadows (V3 1.4): on the low tier the sun's shadow map is off (its pass cost as many
 * draws as the scene itself), and a dark soft disc under each big thing keeps it standing on the ground.
 * Every disc is one instance of a single mesh, so all of them together are one draw call.
 */
import { float, smoothstep, uv, vec3 } from 'three/tsl';
import { CircleGeometry, InstancedMesh, MeshBasicNodeMaterial, Object3D, Vector3 } from 'three/webgpu';

interface Spot {
  target: Object3D | null;
  at: Vector3;
  radius: number;
  y: number;
}

const tmp = new Object3D();
const wp = new Vector3();

export class ContactShadows {
  readonly mesh: InstancedMesh;
  private spots: Spot[] = [];

  constructor(max: number, strength = 0.3) {
    const geo = new CircleGeometry(1, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    mat.colorNode = vec3(0.08, 0.12, 0.2);
    // dark in the middle, fading to nothing at the rim
    const d = uv().sub(0.5).length().mul(2);
    mat.opacityNode = float(1)
      .sub(smoothstep(0.25, 1, d))
      .mul(strength);
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    this.mesh = new InstancedMesh(geo, mat, max);
    this.mesh.count = 0;
    this.mesh.name = 'contact-shadows';
    this.mesh.renderOrder = -1;
  }

  /** A disc of `radius` at height `y` under `target` (followed every frame) or at a fixed point. */
  add(target: Object3D | Vector3, radius: number, y: number) {
    if (this.spots.length >= this.mesh.instanceMatrix.count) return;
    this.spots.push(
      target instanceof Vector3
        ? { target: null, at: target.clone(), radius, y }
        : { target, at: new Vector3(), radius, y },
    );
    this.mesh.count = this.spots.length;
    this.update();
  }

  update() {
    this.spots.forEach((s, i) => {
      if (s.target) s.target.getWorldPosition(wp);
      else wp.copy(s.at);
      tmp.position.set(wp.x, s.y, wp.z);
      tmp.scale.setScalar(s.radius);
      tmp.updateMatrix();
      this.mesh.setMatrixAt(i, tmp.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
