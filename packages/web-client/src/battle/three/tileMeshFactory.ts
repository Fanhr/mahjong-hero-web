import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getOrLoadTileGlyphTexture } from './tileTextureAtlas.js';

/**
 * 《雀魂》比例圆润双色麻将牌 3D 尺寸常数（世界单位）：
 * - 略微饱满的圆角倒角 + 象牙白瓷面 + 翡翠玉背层压分色
 */
export const TILE_W = 0.66;
export const TILE_H = 0.44;
export const TILE_D = 0.88;
export const TILE_BEVEL_RADIUS = 0.068;
export const TILE_BEVEL_SEGMENTS = 4;

export interface TileMeshBundle {
  bodyGeometry: RoundedBoxGeometry;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  faceGeometry: THREE.PlaneGeometry;
  getFaceMaterial: (kindIndex: number, onReady?: () => void) => THREE.MeshStandardMaterial;
  dispose: () => void;
}

function buildTwoToneRoundedTileGeometry(): RoundedBoxGeometry {
  const geom = new RoundedBoxGeometry(
    TILE_W,
    TILE_H,
    TILE_D,
    TILE_BEVEL_SEGMENTS,
    TILE_BEVEL_RADIUS,
  );

  const pos = geom.attributes.position!;
  const colors = new Float32Array(pos.count * 3);

  const ivoryTop = new THREE.Color('#fcf7eb');
  const ivorySeam = new THREE.Color('#ece2cd');
  const jadeSeam = new THREE.Color('#258b6b');
  const jadeBack = new THREE.Color('#145642');
  const tmp = new THREE.Color();

  const seamY = -TILE_H * 0.14;
  const halfH = TILE_H * 0.5;
  const blendHalf = 0.014;

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= seamY + blendHalf) {
      const t = Math.max(0, Math.min(1, (y - seamY) / (halfH - seamY)));
      tmp.copy(ivorySeam).lerp(ivoryTop, t);
    } else if (y <= seamY - blendHalf) {
      const t = Math.max(0, Math.min(1, (seamY - y) / (halfH + seamY)));
      tmp.copy(jadeSeam).lerp(jadeBack, t);
    } else {
      const t = (y - (seamY - blendHalf)) / (blendHalf * 2);
      tmp.copy(jadeSeam).lerp(ivorySeam, t);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export function createTileMeshBundle(maxAnisotropy: number): TileMeshBundle {
  const bodyGeometry = buildTwoToneRoundedTileGeometry();
  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });

  const faceGeometry = new THREE.PlaneGeometry(
    TILE_W - TILE_BEVEL_RADIUS * 1.25,
    TILE_D - TILE_BEVEL_RADIUS * 1.25,
  );
  faceGeometry.rotateX(-Math.PI / 2);

  const faceMaterials = new Map<number, THREE.MeshStandardMaterial>();

  const getFaceMaterial = (kindIndex: number, onReady?: () => void): THREE.MeshStandardMaterial => {
    const safeKind = Math.max(0, Math.min(33, Math.floor(kindIndex)));
    const existing = faceMaterials.get(safeKind);
    if (existing) {
      const tex = getOrLoadTileGlyphTexture(safeKind, maxAnisotropy, () => {
        existing.map = getOrLoadTileGlyphTexture(safeKind, maxAnisotropy);
        existing.needsUpdate = true;
        onReady?.();
      });
      if (existing.map !== tex) {
        existing.map = tex;
        existing.needsUpdate = true;
      }
      return existing;
    }

    const mat = new THREE.MeshStandardMaterial({
      transparent: true,
      alphaTest: 0.03,
      roughness: 0.28,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    faceMaterials.set(safeKind, mat);

    const tex = getOrLoadTileGlyphTexture(safeKind, maxAnisotropy, () => {
      mat.map = getOrLoadTileGlyphTexture(safeKind, maxAnisotropy);
      mat.needsUpdate = true;
      onReady?.();
    });
    mat.map = tex;
    mat.needsUpdate = true;
    return mat;
  };

  return {
    bodyGeometry,
    bodyMaterial,
    faceGeometry,
    getFaceMaterial,
    dispose: () => {
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      faceGeometry.dispose();
      for (const m of faceMaterials.values()) m.dispose();
      faceMaterials.clear();
    },
  };
}
