import * as THREE from 'three';
import { getMapById, type MapDefinition, type TileDefinition } from '@/data/maps';
import { getGlobalEventById } from '@/data/global-events';
import { BOARD_THEMES, DICE_SKINS } from '@/data/cosmetics';
import type { GameState, PlayerState } from '@/engine/types';
import type { PlayerCosmetics } from '@/db/schema';

export type CameraPreset = 'isometric' | 'topdown' | 'follow';

const DICE_ROTATIONS: Record<number, THREE.Euler> = {
  // Face orientations matching BoxGeometry face order: +x(1), -x(6), +y(2), -y(5), +z(3), -z(4)
  1: new THREE.Euler(0, 0, Math.PI / 2),
  2: new THREE.Euler(0, 0, 0),
  3: new THREE.Euler(-Math.PI / 2, 0, 0),
  4: new THREE.Euler(Math.PI / 2, 0, 0),
  5: new THREE.Euler(Math.PI, 0, 0),
  6: new THREE.Euler(0, 0, -Math.PI / 2),
};

function makePipTexture(value: number, bgHex: string, pipHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  const pips: Record<number, Array<[number, number]>> = {
    1: [[64, 64]],
    2: [[36, 36], [92, 92]],
    3: [[36, 36], [64, 64], [92, 92]],
    4: [[36, 36], [92, 36], [36, 92], [92, 92]],
    5: [[36, 36], [92, 36], [64, 64], [36, 92], [92, 92]],
    6: [[36, 30], [92, 30], [36, 64], [92, 64], [36, 98], [92, 98]],
  };
  ctx.fillStyle = pipHex;
  for (const [x, y] of pips[value] ?? pips[1]) {
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTileTexture(
  tile: TileDefinition,
  isVi: boolean,
  themeSurface: string,
  isDarkTheme: boolean,
  mortgaged: boolean,
  sealed = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const isCorner = tile.type === 'go' || tile.type === 'jail' || tile.type === 'vacation' || tile.type === 'go-to-jail';
  c.width = isCorner ? 256 : 192;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  if (sealed) {
    ctx.fillStyle = '#262930';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#e3000f';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(c.width - 16, c.height - 16);
    ctx.moveTo(c.width - 16, 16);
    ctx.lineTo(16, c.height - 16);
    ctx.stroke();
    ctx.fillStyle = '#e3000f';
    ctx.fillRect(16, c.height / 2 - 28, c.width - 32, 56);
    ctx.fillStyle = '#faf8f3';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SEALED', c.width / 2, c.height / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.fillStyle = mortgaged ? (isDarkTheme ? '#334155' : '#cbd5e1') : themeSurface;
  ctx.fillRect(0, 0, c.width, c.height);

  // Inner border
  ctx.strokeStyle = isDarkTheme ? 'rgba(248,250,252,0.14)' : 'rgba(15,23,42,0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);

  const ink = isDarkTheme ? '#f8fafc' : '#0f172a';
  const subInk = isDarkTheme ? '#cbd5e1' : '#475569';

  if (tile.groupColor) {
    ctx.fillStyle = tile.groupColor;
    ctx.fillRect(0, 0, c.width, 56);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(0, 50, c.width, 6);
  } else if (tile.type === 'station') {
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, c.width, 36);
  } else if (tile.type === 'utility') {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, c.width, 36);
  } else if (tile.type === 'go') {
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, 0, c.width, 44);
  } else if (tile.type === 'go-to-jail') {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 0, c.width, 44);
  } else if (tile.type === 'vacation') {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, c.width, 44);
  } else if (tile.type === 'jail') {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, c.width, 44);
  }

  // Tile icon / glyph
  const iconMap: Record<string, string> = {
    go: '➔',
    jail: '⛓',
    vacation: '☀',
    'go-to-jail': '⚠',
    chance: '?',
    community: '✦',
    tax: '$',
    station: '🚆',
    utility: '⚡',
  };
  if (iconMap[tile.type]) {
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tile.type === 'chance' ? '#f59e0b' : tile.type === 'community' ? '#0ea5e9' : ink;
    ctx.fillText(iconMap[tile.type], c.width / 2, 108);
  }

  // Tile Name (word-wrapped)
  const label = (isVi ? tile.nameVi ?? tile.name : tile.name).toUpperCase();
  ctx.fillStyle = ink;
  ctx.font = isCorner ? 'bold 26px sans-serif' : 'bold 21px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const words = label.split(/\s+/);
  let line = '';
  let y = tile.groupColor ? 76 : 148;
  const maxWidth = c.width - 20;
  let lineCount = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, c.width / 2, y);
      line = w;
      y += 26;
      lineCount += 1;
      if (lineCount >= 2) break;
    } else {
      line = test;
    }
  }
  if (line && lineCount < 3) ctx.fillText(line, c.width / 2, y);

  // Price badge
  if (tile.price) {
    ctx.fillStyle = subInk;
    ctx.font = 'bold 26px sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`$${tile.price}`, c.width / 2, c.height - 16);
  } else if (tile.taxAmount) {
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 24px sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`-$${tile.taxAmount}`, c.width / 2, c.height - 16);
  }

  if (mortgaged) {
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(-0.45);
    ctx.fillStyle = 'rgba(239,68,68,0.88)';
    ctx.fillRect(-100, -24, 200, 48);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MORTG.', 0, 0);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCenterTexture(
  map: MapDefinition,
  round: number,
  vacationPot: number,
  eventTitle: string | null,
  eventColor: string,
  centerHex: string,
  accentHex: string,
  isBauhaus = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  if (isBauhaus) {
    ctx.fillStyle = '#f2eee3';
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 10;
    ctx.strokeRect(28, 28, 968, 968);
    ctx.lineWidth = 3;
    ctx.strokeRect(52, 52, 920, 920);

    ctx.save();
    ctx.translate(512, 512);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#141414';
    ctx.fillRect(-380, -8, 760, 16);
    ctx.restore();

    ctx.fillStyle = '#e3000f';
    ctx.fillRect(230, 390, 210, 210);
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 6;
    ctx.strokeRect(230, 390, 210, 210);

    ctx.beginPath();
    ctx.arc(640, 495, 118, 0, Math.PI * 2);
    ctx.fillStyle = '#0057a8';
    ctx.fill();
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(512, 345);
    ctx.lineTo(625, 575);
    ctx.lineTo(399, 575);
    ctx.closePath();
    ctx.fillStyle = '#ffd300';
    ctx.fill();
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#141414';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MONETA', 512, 185);

    ctx.fillStyle = '#141414';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(map.nameVi.toUpperCase(), 512, 260);

    ctx.fillStyle = '#52504a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${map.nameEn.toUpperCase()} · ${map.boardSize} TILES`, 512, 306);

    if (vacationPot > 0) {
      ctx.fillStyle = '#ffd300';
      ctx.fillRect(272, 680, 480, 82);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 6;
      ctx.strokeRect(272, 680, 480, 82);
      ctx.fillStyle = '#141414';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(`VACATION POT: $${vacationPot.toLocaleString()}`, 512, 733);
    }

    ctx.fillStyle = '#141414';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(`ROUND ${round}`, 512, 825);

    if (eventTitle) {
      ctx.fillStyle = '#e3000f';
      ctx.fillRect(190, 855, 644, 72);
      ctx.strokeStyle = '#141414';
      ctx.lineWidth = 5;
      ctx.strokeRect(190, 855, 644, 72);
      ctx.fillStyle = '#faf8f3';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(`⚡ ${eventTitle}`, 512, 901);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const grad = ctx.createRadialGradient(512, 512, 60, 512, 512, 620);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(1, centerHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle decorative compass rings
  ctx.strokeStyle = `${accentHex}44`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(512, 512, 390, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 512, 340, 0, Math.PI * 2);
  ctx.stroke();

  // Brand emblem
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MONETA', 512, 230);

  // Map Name
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(map.nameVi.toUpperCase(), 512, 305);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '28px sans-serif';
  ctx.fillText(`${map.nameEn} • ${map.boardSize} Tiles`, 512, 355);

  // Vacation Cash Pot badge
  if (vacationPot > 0) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.fillRect(312, 680, 400, 86);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(312, 680, 400, 86);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(`VACATION POT: $${vacationPot.toLocaleString()}`, 512, 735);
  }

  // Round pill
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`ROUND ${round}`, 512, 825);

  // Active global event banner
  if (eventTitle) {
    ctx.fillStyle = `${eventColor}28`;
    ctx.fillRect(190, 860, 644, 68);
    ctx.strokeStyle = eventColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(190, 860, 644, 68);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`⚡ ${eventTitle}`, 512, 905);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTokenMesh(model: PlayerCosmetics['tokenModel'], colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.48,
    roughness: 0.25,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.65,
    roughness: 0.3,
  });

  // Pedestal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 20), baseMat);
  base.position.y = 0.08;
  base.castShadow = true;
  g.add(base);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 24), mat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  g.add(ring);

  switch (model) {
    case 'crown': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.42, 8), mat);
      body.position.y = 0.38;
      body.castShadow = true;
      g.add(body);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), mat);
        spire.position.set(Math.cos(a) * 0.22, 0.68, Math.sin(a) * 0.22);
        spire.castShadow = true;
        g.add(spire);
      }
      break;
    }
    case 'gem': {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), mat);
      gem.position.y = 0.56;
      gem.scale.set(0.95, 1.25, 0.95);
      gem.castShadow = true;
      g.add(gem);
      break;
    }
    case 'rocket': {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 14), mat);
      hull.position.y = 0.48;
      hull.castShadow = true;
      g.add(hull);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 14), mat);
      cone.position.y = 0.94;
      g.add(cone);
      break;
    }
    case 'tower': {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.42), mat);
      b1.position.y = 0.5;
      b1.castShadow = true;
      g.add(b1);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 4), mat);
      spire.position.y = 0.98;
      spire.rotation.y = Math.PI / 4;
      g.add(spire);
      break;
    }
    case 'ship': {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.72), mat);
      hull.position.y = 0.28;
      hull.castShadow = true;
      g.add(hull);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 4), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      sail.position.y = 0.68;
      g.add(sail);
      break;
    }
    default: {
      const pawn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 16), mat);
      pawn.position.y = 0.5;
      pawn.castShadow = true;
      g.add(pawn);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), mat);
      head.position.y = 0.88;
      head.castShadow = true;
      g.add(head);
    }
  }
  return g;
}

interface TileTransform {
  x: number;
  z: number;
  rotY: number;
  isCorner: boolean;
  w: number;
  d: number;
}

function computeTileTransform(index: number, sideLen: number, tileW: number, cornerW: number): TileTransform {
  const perSide = sideLen - 1;
  const side = Math.floor(index / perSide);
  const offset = index % perSide;
  const innerCount = perSide - 1;
  const boardHalf = cornerW / 2 + (innerCount * tileW) / 2 + cornerW / 2;
  const edgePos = boardHalf - cornerW / 2;

  const isCorner = offset === 0;
  const posAlong = (i: number) => {
    // goes from +boardHalf - cornerW/2 down to -boardHalf + cornerW/2
    if (i === 0) return edgePos;
    return boardHalf - cornerW - (i - 0.5) * tileW;
  };

  const p = posAlong(offset);
  if (side === 0) {
    // Bottom edge: GO (+x,+z) -> Jail (-x,+z)
    return { x: p, z: edgePos, rotY: 0, isCorner, w: isCorner ? cornerW : tileW, d: cornerW };
  }
  if (side === 1) {
    // Left edge: Jail (-x,+z) -> Vacation (-x,-z)
    return { x: -edgePos, z: p, rotY: -Math.PI / 2, isCorner, w: isCorner ? cornerW : tileW, d: cornerW };
  }
  if (side === 2) {
    // Top edge: Vacation (-x,-z) -> GoToJail (+x,-z)
    return { x: -p, z: -edgePos, rotY: Math.PI, isCorner, w: isCorner ? cornerW : tileW, d: cornerW };
  }
  // Right edge: GoToJail (+x,-z) -> GO (+x,+z)
  return { x: edgePos, z: -p, rotY: Math.PI / 2, isCorner, w: isCorner ? cornerW : tileW, d: cornerW };
}

export class Board3DEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private animFrameId = 0;

  private tileMeshes = new Map<number, THREE.Mesh>();
  private ownerStrips = new Map<number, THREE.Mesh>();
  private buildingsGroup = new Map<number, THREE.Group>();
  private tileTransforms = new Map<number, TileTransform>();
  private mortgagedFlags = new Map<number, boolean>();
  private tokenMeshes = new Map<string, { group: THREE.Group; pos: THREE.Vector3; target: THREE.Vector3; hopStart: number; hopFrom: THREE.Vector3; modelKey: string }>();

  private centerMesh: THREE.Mesh | null = null;
  private die1: THREE.Mesh | null = null;
  private die2: THREE.Mesh | null = null;
  private diceRollStart = 0;
  private diceAnimating = false;
  private lastDiceRolledAt = 0;
  private targetDie1 = 1;
  private targetDie2 = 1;
  private particles: THREE.Points | null = null;

  private currentMapId = '';
  private currentThemeId = 'bauhaus-studio';
  private currentIsVi = true;
  private lastCenterKey = '';

  // Orbit control state
  private orbitYaw = 0.72;
  private orbitPitch = 0.78;
  private orbitDist = 28;
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private didDrag = false;
  private cameraTarget = new THREE.Vector3(0, 0, 0);
  private cameraPreset: CameraPreset = 'isometric';

  private onTileClick?: (tileIndex: number) => void;
  private resizeObserver: ResizeObserver;
  private clock = new THREE.Clock();

  constructor(container: HTMLElement, onTileClick?: (tileIndex: number) => void) {
    this.container = container;
    this.onTileClick = onTileClick;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e8e2d4');
    this.scene.fog = new THREE.FogExp2('#070b14', 0.014);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(320, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 160);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    container.appendChild(this.renderer.domElement);

    // Rich Tabletop Lighting
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x0f172a, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7ed, 1.55);
    key.position.set(16, 28, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 70;
    const d = 16;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-18, 14, -16);
    this.scene.add(rim);

    // Ambient atmosphere dust particles
    const partGeo = new THREE.BufferGeometry();
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      positions[i * 3 + 1] = 1 + Math.random() * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    partGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const partMat = new THREE.PointsMaterial({ color: 0xfbbf24, size: 0.14, transparent: true, opacity: 0.4 });
    this.particles = new THREE.Points(partGeo, partMat);
    this.scene.add(this.particles);

    // Events
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('wheel', this.handleWheel, { passive: false });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.updateCamera();
    this.animate();
  }

  private handleResize() {
    const w = Math.max(200, this.container.clientWidth);
    const h = Math.max(200, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.didDrag = false;
    this.dragStart = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.dragStart.x;
    const dy = e.clientY - this.dragStart.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) this.didDrag = true;
    this.orbitYaw -= dx * 0.0065;
    this.orbitPitch = Math.max(0.32, Math.min(1.48, this.orbitPitch + dy * 0.006));
    this.dragStart = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.dragging = false;
    if (!this.didDrag && this.onTileClick) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects([...this.tileMeshes.values()], false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.tileIndex;
        if (typeof idx === 'number') this.onTileClick(idx);
      }
    }
  };

  private handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.orbitDist = Math.max(11, Math.min(44, this.orbitDist + e.deltaY * 0.015));
  };

  setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
    if (preset === 'topdown') {
      this.orbitYaw = 0;
      this.orbitPitch = 1.46;
      this.orbitDist = 28;
      this.cameraTarget.set(0, 0, 0);
    } else if (preset === 'isometric') {
      this.orbitYaw = 0.72;
      this.orbitPitch = 0.78;
      this.orbitDist = 28;
      this.cameraTarget.set(0, 0, 0);
    }
  }

  private buildDice(diceSkinId: PlayerCosmetics['diceSkin']) {
    if (this.die1) this.scene.remove(this.die1);
    if (this.die2) this.scene.remove(this.die2);
    const skin = DICE_SKINS.find((s) => s.id === diceSkinId) ?? DICE_SKINS[0];
    const order = [1, 6, 2, 5, 3, 4];
    const mats = order.map(
      (v) =>
        new THREE.MeshStandardMaterial({
          map: makePipTexture(v, skin.bg, skin.pip),
          roughness: 0.35,
          metalness: 0.15,
        }),
    );
    const geo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    this.die1 = new THREE.Mesh(geo, mats);
    this.die2 = new THREE.Mesh(geo, mats);
    this.die1.castShadow = true;
    this.die2.castShadow = true;
    this.die1.position.set(-1.1, 0.65, 0);
    this.die2.position.set(1.1, 0.65, 0);
    this.scene.add(this.die1, this.die2);
  }

  private buildBoard(map: MapDefinition, themeId: string, isVi: boolean) {
    // Clear previous board objects
    for (const m of this.tileMeshes.values()) this.scene.remove(m);
    for (const s of this.ownerStrips.values()) this.scene.remove(s);
    for (const b of this.buildingsGroup.values()) this.scene.remove(b);
    this.tileMeshes.clear();
    this.ownerStrips.clear();
    this.buildingsGroup.clear();
    this.tileTransforms.clear();
    this.mortgagedFlags.clear();
    if (this.centerMesh) this.scene.remove(this.centerMesh);

    const theme = BOARD_THEMES.find((t) => t.id === themeId) ?? BOARD_THEMES[1];
    const isDarkTheme = themeId === 'obsidian-gold';
    const sideLen = map.sideLength;
    const tileW = sideLen === 13 ? 1.48 : 1.72;
    const cornerW = sideLen === 13 ? 2.35 : 2.6;
    const innerSpan = (sideLen - 2) * tileW;
    const totalSize = innerSpan + cornerW * 2;

    // Beveled table plinth
    const oldPlinth = this.scene.getObjectByName('board_plinth');
    if (oldPlinth) this.scene.remove(oldPlinth);
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(totalSize + 0.9, 0.55, totalSize + 0.9),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.border),
        metalness: 0.45,
        roughness: 0.38,
      }),
    );
    plinth.name = 'board_plinth';
    plinth.position.y = -0.32;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // Center court
    const centerGeo = new THREE.PlaneGeometry(innerSpan, innerSpan);
    const centerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.08,
    });
    this.centerMesh = new THREE.Mesh(centerGeo, centerMat);
    this.centerMesh.rotation.x = -Math.PI / 2;
    this.centerMesh.position.y = 0.02;
    this.centerMesh.receiveShadow = true;
    this.scene.add(this.centerMesh);

    // Build all tiles around perimeter
    for (const tile of map.tiles) {
      const tr = computeTileTransform(tile.index, sideLen, tileW, cornerW);
      this.tileTransforms.set(tile.index, tr);
      this.mortgagedFlags.set(tile.index, false);

      const topTex = makeTileTexture(tile, isVi, theme.surface, isDarkTheme, false);
      const sideMat = new THREE.MeshStandardMaterial({ color: isDarkTheme ? 0x1e293b : 0xd6d3d1, roughness: 0.6 });
      const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.55, metalness: 0.05 });

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(tr.w - 0.04, 0.22, tr.d - 0.04),
        [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
      );
      mesh.position.set(tr.x, 0.06, tr.z);
      mesh.rotation.y = tr.rotY;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      mesh.userData.tileIndex = tile.index;
      this.scene.add(mesh);
      this.tileMeshes.set(tile.index, mesh);

      // Owner edge strip
      if (tile.type === 'property' || tile.type === 'station' || tile.type === 'utility') {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(tr.w - 0.1, 0.08, 0.24),
          new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000, roughness: 0.3 }),
        );
        strip.visible = false;
        const localOffset = new THREE.Vector3(0, 0.2, tr.d / 2 - 0.14);
        localOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), tr.rotY);
        strip.position.set(tr.x + localOffset.x, localOffset.y, tr.z + localOffset.z);
        strip.rotation.y = tr.rotY;
        this.scene.add(strip);
        this.ownerStrips.set(tile.index, strip);

        const bGroup = new THREE.Group();
        bGroup.position.set(tr.x, 0.18, tr.z);
        bGroup.rotation.y = tr.rotY;
        this.scene.add(bGroup);
        this.buildingsGroup.set(tile.index, bGroup);
      }
    }

    this.buildDice('ivory');
    this.currentMapId = map.id;
    this.currentThemeId = themeId;
    this.currentIsVi = isVi;
    this.lastCenterKey = '';
  }

  private rebuildTileBuildings(tileIndex: number, houses: number) {
    const grp = this.buildingsGroup.get(tileIndex);
    if (!grp) return;
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
    if (houses <= 0) return;

    if (houses >= 5) {
      // Hotel: glowing crimson/gold skyscraper
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.65, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.25 }),
      );
      body.position.set(0, 0.32, -0.92);
      body.castShadow = true;
      grp.add(body);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(0.54, 0.34, 4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.25 }),
      );
      roof.position.set(0, 0.82, -0.92);
      roof.rotation.y = Math.PI / 4;
      grp.add(roof);
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35, metalness: 0.15 });
      const spacing = 0.34;
      const startX = -((houses - 1) * spacing) / 2;
      for (let i = 0; i < houses; i++) {
        const house = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.26), mat);
        house.position.set(startX + i * spacing, 0.12, -0.95);
        house.castShadow = true;
        grp.add(house);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.16, 4),
          new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.4 }),
        );
        roof.position.set(startX + i * spacing, 0.32, -0.95);
        roof.rotation.y = Math.PI / 4;
        grp.add(roof);
      }
    }
  }

  syncState(state: GameState, themeId: string, isVi: boolean) {
    const map = getMapById(state.mapId);
    if (this.currentMapId !== map.id || this.currentThemeId !== themeId || this.currentIsVi !== isVi) {
      this.buildBoard(map, themeId, isVi);
    }

    const theme = BOARD_THEMES.find((t) => t.id === themeId) ?? BOARD_THEMES[0];
    const isBauhaus = theme.id === 'bauhaus-studio';
    const isDarkTheme = themeId === 'obsidian-gold';
    this.scene.background = new THREE.Color(isBauhaus ? '#e8e2d4' : '#080d1a');
    const evt = state.activeGlobalEvent ? getGlobalEventById(state.activeGlobalEvent.eventId) : null;
    const chaos = state.settings.mode === 'chaos' ? state.activeChaosDecree : null;
    const evtTitle = chaos
      ? `${chaos.reverseDirection ? '↺ ' : ''}${isVi ? chaos.titleVi : chaos.titleEn}`
      : evt
        ? map.era === 'ancient'
          ? isVi
            ? evt.ancientTitleVi
            : evt.ancientTitleEn
          : isVi
            ? evt.titleVi
            : evt.titleEn
        : null;

    // Update center texture only when values change
    const centerKey = `${theme.id}-${state.round}-${state.vacationPot}-${evtTitle ?? ''}`;
    if (centerKey !== this.lastCenterKey && this.centerMesh) {
      this.lastCenterKey = centerKey;
      const mat = this.centerMesh.material as THREE.MeshStandardMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = makeCenterTexture(
        map,
        state.round,
        state.vacationPot,
        evtTitle,
        evt?.color ?? theme.accent,
        theme.center,
        theme.accent,
        isBauhaus,
      );
      mat.needsUpdate = true;
    }

    // Update Global Event atmosphere particles
    if (this.particles) {
      const pMat = this.particles.material as THREE.PointsMaterial;
      pMat.color.set(evt?.color ?? theme.accent);
      pMat.opacity = evt?.isCrisis ? 0.65 : 0.35;
    }

    const playerById = new Map<string, PlayerState>();
    for (const p of state.players) playerById.set(p.id, p);

    // Sync ownership strips, buildings, sealed/sunken tiles, and mortgaged textures
    const sealedSet = new Set(state.sealedTiles ?? []);
    for (const [idxStr, prop] of Object.entries(state.properties)) {
      const idx = Number(idxStr);
      const isSealed = sealedSet.has(idx);
      const strip = this.ownerStrips.get(idx);
      if (strip) {
        if (!isSealed && prop.ownerId && playerById.has(prop.ownerId)) {
          const ownerColor = playerById.get(prop.ownerId)!.cosmetics.tokenColor;
          const mat = strip.material as THREE.MeshStandardMaterial;
          mat.color.set(ownerColor);
          mat.emissive.set(ownerColor);
          mat.emissiveIntensity = prop.mortgaged ? 0.1 : 0.45;
          strip.visible = true;
        } else {
          strip.visible = false;
        }
      }
      const grp = this.buildingsGroup.get(idx);
      if (grp) {
        grp.visible = !isSealed;
        if (grp.userData.houses !== prop.houses) {
          grp.userData.houses = prop.houses;
          this.rebuildTileBuildings(idx, prop.houses);
        }
      }
      const tileMesh = this.tileMeshes.get(idx);
      if (tileMesh) {
        tileMesh.position.y = isSealed ? -0.18 : 0;
      }
      const texKey = prop.mortgaged ? 1 : 0;
      const combinedKey = texKey + (isSealed ? 2 : 0);
      if ((this.mortgagedFlags.get(idx) as unknown as number) !== combinedKey) {
        this.mortgagedFlags.set(idx, combinedKey as unknown as boolean);
        if (tileMesh) {
          const mats = tileMesh.material as THREE.MeshStandardMaterial[];
          const newTex = makeTileTexture(map.tiles[idx], isVi, theme.surface, isDarkTheme, prop.mortgaged, isSealed);
          if (mats[2].map) mats[2].map.dispose();
          mats[2].map = newTex;
          mats[2].needsUpdate = true;
        }
      }
    }

    // Sync player 3D tokens with hop animation targets
    const seen = new Set<string>();
    const activePlayer = state.players[state.currentPlayerIndex];
    for (const p of state.players) {
      if (p.bankrupt) continue;
      seen.add(p.id);
      const tr = this.tileTransforms.get(p.position);
      if (!tr) continue;

      const angle = (p.seatIndex / Math.max(1, state.players.length)) * Math.PI * 2;
      const spread = 0.42;
      const tx = tr.x + Math.cos(angle) * spread;
      const tz = tr.z + Math.sin(angle) * spread;
      const ty = 0.2;

      const modelKey = `${p.cosmetics.tokenModel}-${p.cosmetics.tokenColor}`;
      let entry = this.tokenMeshes.get(p.id);
      if (!entry || entry.modelKey !== modelKey) {
        if (entry) this.scene.remove(entry.group);
        const grp = createTokenMesh(p.cosmetics.tokenModel, p.cosmetics.tokenColor);
        grp.position.set(tx, ty, tz);
        this.scene.add(grp);
        entry = {
          group: grp,
          pos: new THREE.Vector3(tx, ty, tz),
          target: new THREE.Vector3(tx, ty, tz),
          hopStart: 0,
          hopFrom: new THREE.Vector3(tx, ty, tz),
          modelKey,
        };
        this.tokenMeshes.set(p.id, entry);
      } else if (entry.target.distanceTo(new THREE.Vector3(tx, ty, tz)) > 0.08) {
        entry.hopFrom.copy(entry.group.position);
        entry.target.set(tx, ty, tz);
        entry.hopStart = performance.now();
      }

      if (this.cameraPreset === 'follow' && activePlayer?.id === p.id) {
        this.cameraTarget.lerp(new THREE.Vector3(tr.x * 0.45, 0, tr.z * 0.45), 0.12);
      }
    }

    for (const [pid, entry] of this.tokenMeshes.entries()) {
      if (!seen.has(pid)) {
        this.scene.remove(entry.group);
        this.tokenMeshes.delete(pid);
      }
    }

    // Trigger 3D tumbling dice roll when server pushes a new roll
    if (state.lastDice && state.lastDice.rolledAt !== this.lastDiceRolledAt) {
      this.lastDiceRolledAt = state.lastDice.rolledAt;
      this.targetDie1 = Math.max(1, Math.min(6, state.lastDice.d1));
      this.targetDie2 = Math.max(1, Math.min(6, state.lastDice.d2));
      this.diceRollStart = performance.now();
      this.diceAnimating = true;
    }
  }

  private updateCamera() {
    const x = this.cameraTarget.x + this.orbitDist * Math.cos(this.orbitPitch) * Math.sin(this.orbitYaw);
    const y = this.cameraTarget.y + this.orbitDist * Math.sin(this.orbitPitch);
    const z = this.cameraTarget.z + this.orbitDist * Math.cos(this.orbitPitch) * Math.cos(this.orbitYaw);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.cameraTarget);
  }

  private animate = () => {
    this.animFrameId = requestAnimationFrame(this.animate);
    const t = this.clock.getElapsedTime();
    const now = performance.now();

    this.updateCamera();

    // Token hop interpolation
    for (const entry of this.tokenMeshes.values()) {
      if (entry.hopStart > 0) {
        const p = Math.min(1, (now - entry.hopStart) / 480);
        entry.group.position.lerpVectors(entry.hopFrom, entry.target, p);
        entry.group.position.y = entry.target.y + Math.sin(p * Math.PI) * 1.45;
        if (p >= 1) entry.hopStart = 0;
      }
      entry.group.rotation.y = Math.sin(t * 1.4) * 0.12;
    }

    // Dice tumbling animation
    if (this.die1 && this.die2) {
      if (this.diceAnimating) {
        const elapsed = (now - this.diceRollStart) / 720;
        if (elapsed < 1) {
          const bounce = Math.abs(Math.sin(elapsed * Math.PI * 3)) * (1 - elapsed) * 3.2;
          this.die1.position.set(-1.1 + Math.sin(elapsed * 8) * 0.5 * (1 - elapsed), 0.65 + bounce, Math.cos(elapsed * 7) * 0.4 * (1 - elapsed));
          this.die2.position.set(1.1 - Math.sin(elapsed * 9) * 0.5 * (1 - elapsed), 0.65 + bounce * 0.9, -Math.cos(elapsed * 6) * 0.4 * (1 - elapsed));
          this.die1.rotation.set(elapsed * 14, elapsed * 11, elapsed * 9);
          this.die2.rotation.set(elapsed * 12, elapsed * 15, elapsed * 8);
        } else {
          this.diceAnimating = false;
          this.die1.position.set(-1.1, 0.65, 0);
          this.die2.position.set(1.1, 0.65, 0);
          this.die1.rotation.copy(DICE_ROTATIONS[this.targetDie1] ?? DICE_ROTATIONS[1]);
          this.die2.rotation.copy(DICE_ROTATIONS[this.targetDie2] ?? DICE_ROTATIONS[1]);
        }
      }
    }

    // Gently float ambient particles
    if (this.particles) {
      this.particles.rotation.y = t * 0.03;
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('wheel', this.handleWheel);
    this.renderer.dispose();
    if (el.parentElement) el.parentElement.removeChild(el);
  }
}
