import * as THREE from 'three';
import { getHeadGeometry, type FloraMaterials, type Buildable } from '../botany/build';

/** Plain three.js group for one flower head (used by the contact sheet and thumbnail renderer). */
export function headGroup(def: Buildable, color: string, mats: FloraMaterials, detail = 1, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const geo = getHeadGeometry(def, color, variant, detail);
  if (geo.petals) g.add(new THREE.Mesh(geo.petals, mats.petal));
  if (geo.center) g.add(new THREE.Mesh(geo.center, mats.center));
  if (geo.green) g.add(new THREE.Mesh(geo.green, mats.green));
  return g;
}

/** Fits a camera to a group's bounding sphere, looking from a 3/4 front-above angle. */
export function frameGroup(cam: THREE.PerspectiveCamera, obj: THREE.Object3D, elev = 0.55, azim = 0.35, pad = 1.15) {
  const box = new THREE.Box3().setFromObject(obj);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const dist = (sphere.radius * pad) / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2));
  const dir = new THREE.Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev));
  cam.position.copy(sphere.center).addScaledVector(dir, dist);
  cam.near = dist / 50;
  cam.far = dist * 10;
  cam.lookAt(sphere.center);
  cam.updateProjectionMatrix();
}
