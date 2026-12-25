import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CommonProto, formatX10, GameStateProto, tileKindFromSuitRank, windName } from '@mahjong-web/shared';
import { BACKGROUNDS, BATTLE_UI } from '../../assets/assetMap.js';
import { calcMeldStripLayout, type MeldRailSide } from '../meldLayout.js';
import { calcRiverScale, layoutDiscardRiver } from '../riverLayout.js';
import {
  buildCompassKey,
  drawCenterCompassCanvas,
  type CenterCompassData,
} from './compassTexture.js';
import {
  createTileMeshBundle,
  TILE_D,
  TILE_H,
  TILE_W,
  type TileMeshBundle,
} from './tileMeshFactory.js';

export interface ProjectedPoint {
  xPct: number;
  yPct: number;
}

export interface TableProjectionSnapshot {
  centerWell: ProjectedPoint;
  centerWellWidthPct: number;
  centerWellHeightPct: number;
  /** 将某位相对座位弃牌河上的某个索引位置映射到容器百分比坐标 */
  projectRiverTile: (relSeat: 0 | 1 | 2 | 3, discardIndex: number, riverCount: number) => ProjectedPoint;
  /** 已淘汰对手牌背提示位置 */
  oppHandAnchor: Record<'top' | 'left' | 'right', ProjectedPoint>;
}

export interface MahjongTable3DCanvasProps {
  stateSync: GameStateProto.StateSync;
  countdownSec?: number | null;
  onWebGLFailed?: () => void;
  onProjectionReady?: (proj: TableProjectionSnapshot) => void;
}

const FELT_SIZE = 13.6;
const RAIL_WIDTH = 0.72;
const RAIL_HEIGHT = 0.62;
const RIVER_GAP_X = 0.032;
const RIVER_GAP_Z = 0.038;
const RIVER_PITCH_X = TILE_W + RIVER_GAP_X;
const RIVER_PITCH_Z = TILE_D + RIVER_GAP_Z;
const RIVER_INNER_DIST = 2.02;

const STAND_TILE_SCALE = 0.88;
const STAND_TILT_RAD = -0.12; // 翡翠绿背朝向桌面中央/摄像机，微向后仰 7°
const STAND_PITCH = TILE_W * STAND_TILE_SCALE + 0.02;

const WALL_TILE_SCALE = 0.82;
const WALL_PITCH = TILE_W * WALL_TILE_SCALE + 0.015;
const WALL_RADIUS = 4.62;

const MELD_SCALE = 0.78;
const MELD_GAP = 0.16;

function computeRiverTileWorldPos(
  relSeat: 0 | 1 | 2 | 3,
  row: number,
  col: number,
  riverScale: number,
): { x: number; z: number; rotY: number } {
  const s = riverScale;
  const localX = (-2.5 + col) * RIVER_PITCH_X * s;
  const localZ = (row + 0.5) * RIVER_PITCH_Z * s;

  if (relSeat === 0) {
    // 自家（南）
    return { x: localX, z: RIVER_INNER_DIST + localZ, rotY: 0 };
  }
  if (relSeat === 1) {
    // 下家（东/右）
    return { x: RIVER_INNER_DIST + localZ, z: -localX, rotY: Math.PI / 2 };
  }
  if (relSeat === 2) {
    // 对家（北/上）
    return { x: -localX, z: -(RIVER_INNER_DIST + localZ), rotY: Math.PI };
  }
  // 上家（西/左）
  return { x: -(RIVER_INNER_DIST + localZ), z: localX, rotY: -Math.PI / 2 };
}

function projectWorld(vec: THREE.Vector3, camera: THREE.PerspectiveCamera): ProjectedPoint {
  const p = vec.clone().project(camera);
  return {
    xPct: (p.x * 0.5 + 0.5) * 100,
    yPct: (-p.y * 0.5 + 0.5) * 100,
  };
}

function createCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 100);
  cam.position.set(0, 14.4, 13.4);
  cam.lookAt(0, -0.35, 0.45);
  return cam;
}

/**
 * 《雀魂》级实时 WebGL 3D 牌桌渲染器（Three.js）：
 * - 圆润双色倒角 3D 麻将牌（象牙白瓷面 + 翡翠玉背 + clearcoat 清漆高光 + PCFSoft 柔影）
 * - 实时渲染 4 面双层 3D 牌山、3 家立牌手牌、4 家 3D 弃牌河、4 家 3D 副露区与最新弃牌悬浮光标
 * - 自动将中宫风盘与切牌动画锚点投影为精准百分比坐标，确保任何宽高比零错位
 */
export function MahjongTable3DCanvas({
  stateSync,
  countdownSec = null,
  onWebGLFailed,
  onProjectionReady,
}: MahjongTable3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [textureRevision, setTextureRevision] = useState(0);

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    bundle: TileMeshBundle;
    tilesGroup: THREE.Group;
    beaconGroup: THREE.Group;
    feltMaterial: THREE.MeshStandardMaterial;
    compassCtx: CanvasRenderingContext2D | null;
    compassTex: THREE.CanvasTexture;
    compassSize: number;
    compassBezelImg: HTMLImageElement;
    lastCompassKey: string;
    disposables: Array<{ dispose: () => void }>;
    beaconTarget: THREE.Vector3 | null;
    rafId: number | null;
    needsRender: boolean;
  } | null>(null);

  // 计算 4 家座位快照（以自家为相对座位 0）
  const tableData = useMemo(() => {
    const self = stateSync.self!;
    const selfSeat = self.seat;
    const opp = (offset: 1 | 2 | 3) =>
      stateSync.opponents.find((o) => o.seat === (selfSeat + offset) % 4);
    return {
      self,
      rightOpp: opp(1),
      acrossOpp: opp(2),
      leftOpp: opp(3),
      curSeat: stateSync.currentSeat,
      wallRemaining: stateSync.wallRemaining,
    };
  }, [stateSync]);

  const compassData = useMemo<CenterCompassData>(
    () => ({
      roundTitle: `${windName(stateSync.prevalentWind)} ${stateSync.roundInWind} 局`,
      wallRemaining: tableData.wallRemaining,
      countdownSec: countdownSec ?? null,
      self: {
        wind: windName(tableData.self.seatWind),
        hpText: formatX10(tableData.self.hpX10),
        isTurn: tableData.curSeat === tableData.self.seat,
        present: true,
      },
      across: {
        wind: tableData.acrossOpp ? windName(tableData.acrossOpp.seatWind) : '',
        hpText: tableData.acrossOpp ? formatX10(tableData.acrossOpp.hpX10) : '',
        isTurn: tableData.acrossOpp ? tableData.curSeat === tableData.acrossOpp.seat : false,
        present: Boolean(tableData.acrossOpp),
      },
      left: {
        wind: tableData.leftOpp ? windName(tableData.leftOpp.seatWind) : '',
        hpText: tableData.leftOpp ? formatX10(tableData.leftOpp.hpX10) : '',
        isTurn: tableData.leftOpp ? tableData.curSeat === tableData.leftOpp.seat : false,
        present: Boolean(tableData.leftOpp),
      },
      right: {
        wind: tableData.rightOpp ? windName(tableData.rightOpp.seatWind) : '',
        hpText: tableData.rightOpp ? formatX10(tableData.rightOpp.hpX10) : '',
        isTurn: tableData.rightOpp ? tableData.curSeat === tableData.rightOpp.seat : false,
        present: Boolean(tableData.rightOpp),
      },
    }),
    [tableData, stateSync.prevalentWind, stateSync.roundInWind, countdownSec],
  );
  const compassDataRef = useRef<CenterCompassData>(compassData);
  compassDataRef.current = compassData;

  // 初始化 WebGL 场景与灯光（仅挂载执行一次）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLFailed?.();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'block h-full w-full pointer-events-none';
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    const camera = createCamera();

    // 三点摄影棚灯光 + 柔影
    const hemiLight = new THREE.HemisphereLight(0xfff9ee, 0x1a4d3d, 1.08);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e3, 1.48);
    keyLight.position.set(-4.5, 16.5, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 36;
    const d = 10.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 3;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd7f5ec, 0.58);
    rimLight.position.set(8.5, 9.5, -8.5);
    scene.add(rimLight);

    // 1. 桌面翡翠竹影绒布（复用方案 A 桌面贴图并裁剪外框，避免双层木边框）
    const feltGeo = new THREE.PlaneGeometry(FELT_SIZE, FELT_SIZE);
    feltGeo.rotateX(-Math.PI / 2);
    const feltMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02,
    });
    const feltMesh = new THREE.Mesh(feltGeo, feltMaterial);
    feltMesh.receiveShadow = true;
    scene.add(feltMesh);
    disposables.push(feltGeo, feltMaterial);

    const texLoader = new THREE.TextureLoader();
    const feltTex = texLoader.load(BACKGROUNDS.tabletopConceptA, () => {
      if (sceneRef.current) sceneRef.current.needsRender = true;
    });
    feltTex.colorSpace = THREE.SRGBColorSpace;
    feltTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    feltTex.repeat.set(0.82, 0.82);
    feltTex.offset.set(0.09, 0.09);
    feltMaterial.map = feltTex;
    feltMaterial.color.setHex(0xffffff);
    feltMaterial.needsUpdate = true;
    disposables.push(feltTex);

    // fallback 底色（贴图加载完成前仍显深邃翡翠绿）
    feltMaterial.color.setHex(0xe8f5ee);

    // 2. 四面圆角实木红木边框 + 内嵌复古拉丝黄铜细条
    const woodMat = new THREE.MeshPhysicalMaterial({
      color: 0x4b2413,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.48,
      clearcoatRoughness: 0.25,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc99b56,
      roughness: 0.32,
      metalness: 0.82,
    });
    disposables.push(woodMat, brassMat);

    const outerSpan = FELT_SIZE + RAIL_WIDTH * 2;
    const hRailGeo = new RoundedBoxGeometry(outerSpan, RAIL_HEIGHT, RAIL_WIDTH, 3, 0.09);
    const vRailGeo = new RoundedBoxGeometry(RAIL_WIDTH, RAIL_HEIGHT, FELT_SIZE + 0.14, 3, 0.09);
    const hBrassGeo = new THREE.BoxGeometry(FELT_SIZE + 0.16, 0.07, 0.08);
    const vBrassGeo = new THREE.BoxGeometry(0.08, 0.07, FELT_SIZE + 0.16);
    disposables.push(hRailGeo, vRailGeo, hBrassGeo, vBrassGeo);

    const railOffset = FELT_SIZE / 2 + RAIL_WIDTH / 2 - 0.05;
    const brassOffset = FELT_SIZE / 2 - 0.03;

    const addRail = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    };

    addRail(hRailGeo, woodMat, 0, RAIL_HEIGHT / 2 - 0.12, -railOffset);
    addRail(hRailGeo, woodMat, 0, RAIL_HEIGHT / 2 - 0.12, railOffset);
    addRail(vRailGeo, woodMat, -railOffset, RAIL_HEIGHT / 2 - 0.12, 0);
    addRail(vRailGeo, woodMat, railOffset, RAIL_HEIGHT / 2 - 0.12, 0);

    addRail(hBrassGeo, brassMat, 0, 0.14, -brassOffset);
    addRail(hBrassGeo, brassMat, 0, 0.14, brassOffset);
    addRail(vBrassGeo, brassMat, -brassOffset, 0.14, 0);
    addRail(vBrassGeo, brassMat, brassOffset, 0.14, 0);

    // 3. 中央黑曜石内嵌凹盘底座 + 真实 3D 透视电子风盘贴图（与牌桌共享同一透视相机）
    const wellGeo = new RoundedBoxGeometry(3.32, 0.08, 3.32, 3, 0.03);
    const wellMat = new THREE.MeshStandardMaterial({
      color: 0x101312,
      roughness: 0.45,
      metalness: 0.45,
    });
    const wellMesh = new THREE.Mesh(wellGeo, wellMat);
    wellMesh.position.set(0, 0.02, 0);
    wellMesh.castShadow = true;
    wellMesh.receiveShadow = true;
    scene.add(wellMesh);
    disposables.push(wellGeo, wellMat);

    const compassSize = 768;
    const compassCanvas = document.createElement('canvas');
    compassCanvas.width = compassSize;
    compassCanvas.height = compassSize;
    const compassCtx = compassCanvas.getContext('2d');
    const compassBezelImg = new Image();
    const initialCompassData = compassDataRef.current;
    if (compassCtx) {
      drawCenterCompassCanvas(compassCtx, compassSize, initialCompassData, null);
    }
    const compassTex = new THREE.CanvasTexture(compassCanvas);
    compassTex.colorSpace = THREE.SRGBColorSpace;
    compassTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    compassTex.minFilter = THREE.LinearMipmapLinearFilter;
    compassTex.magFilter = THREE.LinearFilter;
    compassTex.generateMipmaps = true;
    compassTex.needsUpdate = true;

    const compassGeo = new THREE.PlaneGeometry(3.52, 3.52);
    compassGeo.rotateX(-Math.PI / 2);
    const compassMat = new THREE.MeshStandardMaterial({
      map: compassTex,
      transparent: true,
      alphaTest: 0.04,
      roughness: 0.42,
      metalness: 0.16,
      emissiveMap: compassTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.34,
    });
    const compassMesh = new THREE.Mesh(compassGeo, compassMat);
    compassMesh.position.set(0, 0.064, 0);
    compassMesh.receiveShadow = false;
    scene.add(compassMesh);
    disposables.push(compassGeo, compassMat, compassTex);

    // 4. 桌底阴影裙边（增强悬空立体实木感）
    const apronGeo = new RoundedBoxGeometry(outerSpan - 0.25, 0.85, outerSpan - 0.25, 2, 0.06);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x261209, roughness: 0.72 });
    const apronMesh = new THREE.Mesh(apronGeo, apronMat);
    apronMesh.position.set(0, -0.46, 0);
    scene.add(apronMesh);
    disposables.push(apronGeo, apronMat);

    // 5. 动态牌面组 & 最新弃牌悬浮菱形光标
    const tilesGroup = new THREE.Group();
    scene.add(tilesGroup);

    const beaconGroup = new THREE.Group();
    beaconGroup.visible = false;
    const beaconGeo = new THREE.OctahedronGeometry(0.14, 0);
    beaconGeo.scale(1, 1.5, 1);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.3,
    });
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconGroup.add(beaconMesh);
    scene.add(beaconGroup);
    disposables.push(beaconGeo, beaconMat);

    const bundle = createTileMeshBundle(renderer.capabilities.getMaxAnisotropy());

    const handleResize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // 略微按宽长比微调机位距离，保障 16:9 ~ 18:9 四边实木边框完整呈现在画面内
      const fovScale = w / h < 1.55 ? 1.12 : w / h > 1.95 ? 0.96 : 1;
      camera.position.set(0, 14.4 * fovScale, 13.4 * fovScale);
      camera.lookAt(0, -0.35, 0.45);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();

      if (onProjectionReady) {
        const c = projectWorld(new THREE.Vector3(0, 0.06, 0), camera);
        const tl = projectWorld(new THREE.Vector3(-1.7, 0.06, -1.7), camera);
        const br = projectWorld(new THREE.Vector3(1.7, 0.06, 1.7), camera);
        onProjectionReady({
          centerWell: c,
          centerWellWidthPct: Math.abs(br.xPct - tl.xPct),
          centerWellHeightPct: Math.abs(br.yPct - tl.yPct),
          projectRiverTile: (relSeat, discardIndex, riverCount) => {
            const initialCount = 12;
            const row = discardIndex < initialCount ? Math.floor(discardIndex / 6) : 2 + Math.floor((discardIndex - initialCount) / 12);
            const col = discardIndex < initialCount ? discardIndex % 6 : (discardIndex - initialCount) % 12;
            const scale = calcRiverScale(riverCount);
            const pos = computeRiverTileWorldPos(relSeat, row, col, scale);
            return projectWorld(new THREE.Vector3(pos.x, TILE_H, pos.z), camera);
          },
          oppHandAnchor: {
            top: projectWorld(new THREE.Vector3(0, 0.42, -5.85), camera),
            left: projectWorld(new THREE.Vector3(-5.85, 0.42, 0), camera),
            right: projectWorld(new THREE.Vector3(5.85, 0.42, 0), camera),
          },
        });
      }

      if (sceneRef.current) sceneRef.current.needsRender = true;
    };

    const refObj = {
      renderer,
      scene,
      camera,
      bundle,
      tilesGroup,
      beaconGroup,
      feltMaterial,
      compassCtx,
      compassTex,
      compassSize,
      compassBezelImg,
      lastCompassKey: buildCompassKey(initialCompassData),
      disposables,
      beaconTarget: null as THREE.Vector3 | null,
      rafId: null as number | null,
      needsRender: true,
    };
    sceneRef.current = refObj;

    compassBezelImg.onload = () => {
      if (sceneRef.current !== refObj || !refObj.compassCtx) return;
      const latest = compassDataRef.current;
      drawCenterCompassCanvas(refObj.compassCtx, refObj.compassSize, latest, compassBezelImg);
      refObj.lastCompassKey = buildCompassKey(latest);
      refObj.compassTex.needsUpdate = true;
      refObj.needsRender = true;
    };
    compassBezelImg.src = BATTLE_UI.compassBezel;

    handleResize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(container);
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    const tick = () => {
      if (!sceneRef.current) return;
      refObj.rafId = window.requestAnimationFrame(tick);

      if (refObj.beaconTarget) {
        const t = clock.getElapsedTime();
        refObj.beaconGroup.visible = true;
        refObj.beaconGroup.position.set(
          refObj.beaconTarget.x,
          refObj.beaconTarget.y + 0.38 + Math.sin(t * 5.2) * 0.08,
          refObj.beaconTarget.z,
        );
        refObj.beaconGroup.rotation.y = t * 2.4;
        refObj.needsRender = true;
      } else {
        refObj.beaconGroup.visible = false;
      }

      if (refObj.needsRender) {
        renderer.render(scene, camera);
        refObj.needsRender = false;
      }
    };
    refObj.rafId = window.requestAnimationFrame(tick);

    return () => {
      compassBezelImg.onload = null;
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      if (refObj.rafId !== null) window.cancelAnimationFrame(refObj.rafId);
      while (tilesGroup.children.length > 0) {
        tilesGroup.remove(tilesGroup.children[0]!);
      }
      bundle.dispose();
      for (const item of disposables) item.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 根据牌局状态重建所有 3D 麻将牌实例（牌山、三家立牌、四家弃牌河、四家副露）
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const { tilesGroup, bundle } = ctx;
    // 清空上一帧的 InstancedMesh 与临时 Group
    while (tilesGroup.children.length > 0) {
      const child = tilesGroup.children[0]!;
      if (child instanceof THREE.InstancedMesh) {
        child.dispose();
      }
      tilesGroup.remove(child);
    }

    const dummy = new THREE.Object3D();
    const bodyMatrices: THREE.Matrix4[] = [];
    const faceBuckets = new Map<number, THREE.Matrix4[]>();

    const pushBodyOnly = (
      x: number,
      y: number,
      z: number,
      rotX: number,
      rotY: number,
      rotZ: number,
      scale = 1,
    ) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rotX, rotY, rotZ, 'YXZ');
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      bodyMatrices.push(dummy.matrix.clone());
    };

    const pushFaceUpTile = (
      kind: number,
      x: number,
      y: number,
      z: number,
      rotY: number,
      scale = 1,
    ) => {
      pushBodyOnly(x, y, z, 0, rotY, 0, scale);
      dummy.position.set(x, y + (TILE_H * 0.5 + 0.004) * scale, z);
      dummy.rotation.set(0, rotY, 0, 'YXZ');
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      const arr = faceBuckets.get(kind);
      if (arr) {
        arr.push(dummy.matrix.clone());
      } else {
        faceBuckets.set(kind, [dummy.matrix.clone()]);
      }
    };

    // 1. 四面双层 3D 牌山（每面 11 墩×2=22 张，开局余 83 张时四面完整对称环绕中宫风盘）
    const stacksPerSide = 11;
    const totalWallTiles = Math.max(0, Math.min(stacksPerSide * 8, tableData.wallRemaining));
    let placedWall = 0;
    const sidesOrder: Array<'top' | 'right' | 'bottom' | 'left'> = ['bottom', 'right', 'top', 'left'];
    for (const s of sidesOrder) {
      for (let i = 0; i < stacksPerSide; i++) {
        const offset = (-(stacksPerSide - 1) / 2 + i) * WALL_PITCH;
        for (let layer = 0; layer < 2; layer++) {
          if (placedWall >= totalWallTiles) break;
          placedWall++;
          const wy = (TILE_H * 0.5 + layer * TILE_H * 1.01) * WALL_TILE_SCALE;
          if (s === 'bottom') {
            pushBodyOnly(offset, wy, WALL_RADIUS, Math.PI, 0, 0, WALL_TILE_SCALE);
          } else if (s === 'top') {
            pushBodyOnly(-offset, wy, -WALL_RADIUS, Math.PI, Math.PI, 0, WALL_TILE_SCALE);
          } else if (s === 'right') {
            pushBodyOnly(WALL_RADIUS, wy, -offset, Math.PI, Math.PI / 2, 0, WALL_TILE_SCALE);
          } else {
            pushBodyOnly(-WALL_RADIUS, wy, offset, Math.PI, -Math.PI / 2, 0, WALL_TILE_SCALE);
          }
        }
      }
    }

    // 2. 三家对手直立 3D 翡翠立牌手牌（有副露时自动侧移让位）
    const addStandingHand = (
      side: 'top' | 'left' | 'right',
      count: number,
      hasMelds: boolean,
      eliminated: boolean,
    ) => {
      if (eliminated) return;
      const clamped = Math.max(0, Math.min(14, count));
      const y = (TILE_D * 0.5) * STAND_TILE_SCALE;
      const shift = hasMelds ? 1.15 : 0;
      const railDist = 5.95;

      for (let i = 0; i < clamped; i++) {
        const idxOffset = (-(clamped - 1) / 2 + i) * STAND_PITCH;
        // 牌体局部 -Y 为翡翠玉背，+Y 为象牙白瓷面；Rx(-Math.PI/2 + STAND_TILT_RAD) 让绿背严格朝向中央/摄像机
        if (side === 'top') {
          pushBodyOnly(
            idxOffset + shift,
            y,
            -railDist,
            -Math.PI / 2 + STAND_TILT_RAD,
            0,
            0,
            STAND_TILE_SCALE,
          );
        } else if (side === 'left') {
          pushBodyOnly(
            -railDist,
            y,
            idxOffset - shift,
            -Math.PI / 2 + STAND_TILT_RAD,
            Math.PI / 2,
            0,
            STAND_TILE_SCALE,
          );
        } else {
          pushBodyOnly(
            railDist,
            y,
            idxOffset + shift,
            -Math.PI / 2 + STAND_TILT_RAD,
            -Math.PI / 2,
            0,
            STAND_TILE_SCALE,
          );
        }
      }
    };

    if (tableData.acrossOpp) {
      addStandingHand(
        'top',
        tableData.acrossOpp.handCount,
        tableData.acrossOpp.melds.length > 0,
        tableData.acrossOpp.eliminated,
      );
    }
    if (tableData.leftOpp) {
      addStandingHand(
        'left',
        tableData.leftOpp.handCount,
        tableData.leftOpp.melds.length > 0,
        tableData.leftOpp.eliminated,
      );
    }
    if (tableData.rightOpp) {
      addStandingHand(
        'right',
        tableData.rightOpp.handCount,
        tableData.rightOpp.melds.length > 0,
        tableData.rightOpp.eliminated,
      );
    }

    // 3. 四家 3D 弃牌河（复用 riverLayout.ts 6→12 列扩展与缩放算法）
    let latestBeaconPos: THREE.Vector3 | null = null;
    const addRiver = (
      relSeat: 0 | 1 | 2 | 3,
      tiles: readonly CommonProto.Tile[],
      isTurn: boolean,
    ) => {
      if (tiles.length === 0) return;
      const rows = layoutDiscardRiver(tiles);
      const scale = calcRiverScale(tiles.length);
      const y = (TILE_H * 0.5) * scale;
      for (const row of rows) {
        for (let ci = 0; ci < row.tiles.length; ci++) {
          const item = row.tiles[ci]!;
          const pos = computeRiverTileWorldPos(relSeat, row.rowIndex, ci, scale);
          pushFaceUpTile(tileKindFromSuitRank(item.tile.suit, item.tile.rank), pos.x, y, pos.z, pos.rotY, scale);
          if (isTurn && item.flatIndex === tiles.length - 1) {
            latestBeaconPos = new THREE.Vector3(pos.x, TILE_H * scale, pos.z);
          }
        }
      }
    };

    addRiver(0, tableData.self.discardTiles, tableData.curSeat === tableData.self.seat);
    if (tableData.rightOpp) {
      addRiver(1, tableData.rightOpp.discardTiles, tableData.curSeat === tableData.rightOpp.seat);
    }
    if (tableData.acrossOpp) {
      addRiver(2, tableData.acrossOpp.discardTiles, tableData.curSeat === tableData.acrossOpp.seat);
    }
    if (tableData.leftOpp) {
      addRiver(3, tableData.leftOpp.discardTiles, tableData.curSeat === tableData.leftOpp.seat);
    }

    // 4. 四家 3D 副露区（复用 meldLayout.ts 横置被鸣张与暗杠盖牌逻辑）
    const addMelds = (
      side: MeldRailSide,
      melds: CommonProto.Meld[],
      ownerSeat: number,
    ) => {
      if (melds.length === 0) return;
      const layout = calcMeldStripLayout(melds, ownerSeat, side);
      const s = MELD_SCALE * Math.min(1, layout.scale);
      const y = (TILE_H * 0.5) * s;
      const cornerDist = 5.95;

      let cursor = 0;
      for (const meld of layout.melds) {
        for (const mt of meld.tiles) {
          const span = (mt.sideways ? TILE_D : TILE_W) * s;
          const centerOffset = cursor + span * 0.5;
          cursor += span + 0.025;

          const extraRotY = mt.sideways ? Math.PI / 2 : 0;
          const zShift = mt.sideways ? (TILE_D - TILE_W) * 0.5 * s : 0;

          let wx = 0;
          let wz = 0;
          let baseRotY = 0;

          if (side === 'bottom') {
            wx = 5.2 - centerOffset;
            wz = cornerDist - zShift;
            baseRotY = 0;
          } else if (side === 'top') {
            wx = -5.2 + centerOffset;
            wz = -cornerDist + zShift;
            baseRotY = Math.PI;
          } else if (side === 'right') {
            wx = cornerDist - zShift;
            wz = -4.9 + centerOffset;
            baseRotY = Math.PI / 2;
          } else {
            wx = -cornerDist + zShift;
            wz = 4.9 - centerOffset;
            baseRotY = -Math.PI / 2;
          }

          if (mt.faceDown) {
            pushBodyOnly(wx, y, wz, Math.PI, baseRotY + extraRotY, 0, s);
          } else {
            pushFaceUpTile(tileKindFromSuitRank(mt.tile.suit, mt.tile.rank), wx, y, wz, baseRotY + extraRotY, s);
          }
        }
        cursor += MELD_GAP;
      }
    };

    addMelds('bottom', tableData.self.melds, tableData.self.seat);
    if (tableData.acrossOpp) addMelds('top', tableData.acrossOpp.melds, tableData.acrossOpp.seat);
    if (tableData.rightOpp) addMelds('right', tableData.rightOpp.melds, tableData.rightOpp.seat);
    if (tableData.leftOpp) addMelds('left', tableData.leftOpp.melds, tableData.leftOpp.seat);

    // 批量构建牌体 InstancedMesh（单次 Draw Call 渲染全部圆润双色牌身！）
    if (bodyMatrices.length > 0) {
      const bodyInst = new THREE.InstancedMesh(
        bundle.bodyGeometry,
        bundle.bodyMaterial,
        bodyMatrices.length,
      );
      bodyInst.castShadow = true;
      bodyInst.receiveShadow = true;
      for (let i = 0; i < bodyMatrices.length; i++) {
        bodyInst.setMatrixAt(i, bodyMatrices[i]!);
      }
      bodyInst.instanceMatrix.needsUpdate = true;
      tilesGroup.add(bodyInst);
    }

    // 按花色桶构建牌面字迹 InstancedMesh
    for (const [kind, mats] of faceBuckets.entries()) {
      const mat = bundle.getFaceMaterial(kind, () => {
        setTextureRevision((r) => r + 1);
      });
      const faceInst = new THREE.InstancedMesh(bundle.faceGeometry, mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        faceInst.setMatrixAt(i, mats[i]!);
      }
      faceInst.instanceMatrix.needsUpdate = true;
      tilesGroup.add(faceInst);
    }

    ctx.beaconTarget = latestBeaconPos;
    ctx.needsRender = true;
  }, [tableData, textureRevision]);

  // 仅当风位 / 血量 / 局次 / 余牌 / 倒计时发生变化时重绘 3D 风盘贴图
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !ctx.compassCtx) return;
    const nextKey = buildCompassKey(compassData);
    if (nextKey === ctx.lastCompassKey) return;
    ctx.lastCompassKey = nextKey;
    drawCenterCompassCanvas(ctx.compassCtx, ctx.compassSize, compassData, ctx.compassBezelImg);
    ctx.compassTex.needsUpdate = true;
    ctx.needsRender = true;
  }, [compassData]);

  return <div ref={containerRef} className="pointer-events-none absolute inset-0 h-full w-full" />;
}
