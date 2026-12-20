// ============================================================
// merge.js — fewer draw calls (0.8, the frame-rate fix)
//   mergeByMaterial(root): every mesh under `root` that shares a material with others is baked into
//   ONE mesh (in root's space). Only use it on parts that never move on their own (stands, boots,
//   dugouts…): after merging, the separate pieces are gone.
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
function flipWinding(g) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; return; }
  for (const k of Object.keys(g.attributes)) {
    const at = g.attributes[k], n = at.itemSize, arr = at.array;
    for (let v = 0; v < at.count; v += 3) for (let j = 0; j < n; j++) { const t = arr[(v + 1) * n + j]; arr[(v + 1) * n + j] = arr[(v + 2) * n + j]; arr[(v + 2) * n + j] = t; }
    at.needsUpdate = true;
  }
}
export function mergeByMaterial(root, minCount = 2) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.userData.keep || o.morphTargetInfluences) return;
    if (!o.visible) return;
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(o);
  });
  let saved = 0;
  for (const [mat, list] of groups) {
    if (list.length < minCount) continue;
    let geos = list.map((o) => {
      const g = o.geometry.clone();
      _m.multiplyMatrices(_inv, o.matrixWorld);
      g.applyMatrix4(_m);
      if (_m.determinant() < 0) flipWinding(g);   // (mirrored parts keep facing the right way)
      g.clearGroups();
      return g;
    });
    // they must all have the same attributes: keep the ones every piece has
    const names = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k] && g.attributes[k].itemSize === geos[0].attributes[k].itemSize));
    for (const g of geos) { for (const k of Object.keys(g.attributes)) if (!names.includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; }
    if (!geos.every((g) => g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.renderOrder = list[0].renderOrder;
    root.add(mesh);
    for (const o of list) o.parent.remove(o);
    saved += list.length - 1;
  }
  return saved;
}
