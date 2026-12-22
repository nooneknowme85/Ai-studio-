import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BossConfig, HeroConfig } from '../types/game';

export type FighterAnimState =
  | 'idle'
  | 'lunge'
  | 'special'
  | 'cleave'
  | 'finisher'
  | 'parry'
  | 'aegis'
  | 'hurt'
  | 'shield'
  | 'heal'
  | 'ko'
  | 'victory';

type HeroStyle = 'knight' | 'duelist' | 'monk' | 'champion';
type BossElement = BossConfig['element'];

interface ArticulatedRig {
  kind: 'hero' | 'boss';
  heroStyle?: HeroStyle;
  bossElement?: BossElement;
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
  weaponPivot: THREE.Group;
  shieldMesh: THREE.Mesh;
  auraRing: THREE.Mesh;
  baseX: number;
  facing: 1 | -1;
  // Optional character-specific articulated sub-parts
  wingLeft?: THREE.Group;
  wingRight?: THREE.Group;
  wingLeftOuter?: THREE.Group;
  wingRightOuter?: THREE.Group;
  neck?: THREE.Group;
  jaw?: THREE.Group;
  breathOrigin?: THREE.Object3D;
  mouthGlow?: THREE.Mesh;
  tail1?: THREE.Group;
  tail2?: THREE.Group;
  tail3?: THREE.Group;
  haloOuter?: THREE.Mesh;
  haloInner?: THREE.Mesh;
  monoliths?: THREE.Group;
  stormVortex?: THREE.Mesh;
  capeLeft?: THREE.Group;
  capeRight?: THREE.Group;
  shadowDisc: THREE.Mesh;
}

interface Spark3D {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface BreathParticle3D {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface RingWave3D {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface BeamFX3D {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface SlashArc3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  spinDir: number;
}

const _tmpVec = new THREE.Vector3();
const _tmpOrigin = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStoneFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#222834';
    ctx.fillRect(0, 0, 512, 512);
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const shade = 28 + Math.floor(Math.random() * 14);
        ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 14})`;
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        ctx.strokeStyle = 'rgba(240, 185, 73, 0.14)';
        ctx.strokeRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = 'rgba(240, 185, 73, 0.36)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 172, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 256, 128, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(obj: THREE.Object3D, skipGeometries?: Set<THREE.BufferGeometry>) {
  const disposedMats = new Set<THREE.Material>();
  const disposedGeos = new Set<THREE.BufferGeometry>();
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && (!skipGeometries || !skipGeometries.has(mesh.geometry))) {
      if (!disposedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
        disposedGeos.add(mesh.geometry);
      }
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!disposedMats.has(m)) {
          m.dispose();
          disposedMats.add(m);
        }
      }
    }
  });
}

function getHeroStyle(hero: HeroConfig): HeroStyle {
  if (hero.weaponType === 'dualsaber') return 'duelist';
  if (hero.weaponType === 'staff') return 'monk';
  if (hero.weaponType === 'greatsword') return 'champion';
  return 'knight';
}

function buildHeroRig(hero: HeroConfig): ArticulatedRig {
  const heroStyle = getHeroStyle(hero);
  const root = new THREE.Group();
  const baseX = -2.15;
  root.position.set(baseX, 0, 0);
  root.rotation.y = Math.PI * 0.5; // +Z local faces +X (toward Boss)

  const armorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hero.primaryHex),
    metalness: heroStyle === 'monk' ? 0.25 : 0.72,
    roughness: heroStyle === 'monk' ? 0.62 : 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hero.accentHex),
    metalness: 0.9,
    roughness: 0.18,
  });
  const darkClothMat = new THREE.MeshStandardMaterial({
    color: heroStyle === 'monk' ? 0x162b22 : 0x1b2230,
    metalness: 0.1,
    roughness: 0.84,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xeaf1fa,
    metalness: 0.94,
    roughness: 0.14,
  });

  // Grounded legs (y = 0 at boot soles)
  const legGeo = new THREE.CapsuleGeometry(0.135, 0.58, 6, 10);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.21, 0.82, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, darkClothMat);
  leftLegMesh.position.y = -0.38;
  leftLegMesh.castShadow = true;
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.34), armorMat);
  leftBoot.position.set(0, -0.74, 0.05);
  leftBoot.castShadow = true;
  leftLeg.add(leftLegMesh, leftBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.21, 0.82, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, darkClothMat);
  rightLegMesh.position.y = -0.38;
  rightLegMesh.castShadow = true;
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.34), armorMat);
  rightBoot.position.set(0, -0.74, 0.05);
  rightBoot.castShadow = true;
  rightLeg.add(rightLegMesh, rightBoot);
  root.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.9, 0);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.26, 12), trimMat);
  waist.position.y = 0.08;
  waist.castShadow = true;
  const chestWidthTop = heroStyle === 'duelist' ? 0.37 : heroStyle === 'champion' ? 0.44 : 0.41;
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(chestWidthTop, 0.28, 0.68, 12), armorMat);
  chest.position.y = 0.52;
  chest.castShadow = true;
  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), trimMat);
  chestCrest.position.set(0, 0.56, 0.34);
  chestCrest.scale.set(1, 1.3, 0.5);
  torso.add(waist, chest, chestCrest);

  // Pauldrons / Sash / Monk Beads
  const pauldronGeo = new THREE.SphereGeometry(
    heroStyle === 'duelist' ? 0.17 : 0.22,
    12,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.6
  );
  const leftPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  leftPauldron.position.set(-0.46, 0.78, 0);
  leftPauldron.rotation.z = 0.35;
  leftPauldron.castShadow = true;
  const rightPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  rightPauldron.position.set(0.46, 0.78, 0);
  rightPauldron.rotation.z = -0.35;
  rightPauldron.castShadow = true;
  torso.add(leftPauldron, rightPauldron);

  if (heroStyle === 'monk') {
    // Monk prayer beads collar
    for (let i = 0; i < 7; i++) {
      const a = -0.8 + (i / 6) * 1.6;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), trimMat);
      bead.position.set(Math.sin(a) * 0.32, 0.75 - Math.cos(a) * 0.12, Math.cos(a) * 0.28 + 0.08);
      torso.add(bead);
    }
  } else if (heroStyle === 'duelist') {
    // Agile twin crimson sash tails
    const sashMat = new THREE.MeshStandardMaterial({
      color: 0xd9384a,
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const sashL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.75, 0.03), sashMat);
    sashL.position.set(-0.18, -0.18, -0.26);
    sashL.rotation.set(0.28, 0, -0.12);
    const sashR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.75, 0.03), sashMat);
    sashR.position.set(0.18, -0.18, -0.26);
    sashR.rotation.set(0.28, 0, 0.12);
    torso.add(sashL, sashR);
  }

  // Champion (Aurelia) Celestial Back Wings
  let wingLeft: THREE.Group | undefined;
  let wingRight: THREE.Group | undefined;
  if (heroStyle === 'champion') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xffe38e,
      emissive: 0x9362e8,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.86,
      roughness: 0.22,
      metalness: 0.4,
      side: THREE.DoubleSide,
    });
    const makeAngelWing = (side: 1 | -1) => {
      const wg = new THREE.Group();
      wg.position.set(side * 0.22, 0.72, -0.25);
      for (let f = 0; f < 4; f++) {
        const feather = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.95 - f * 0.12, 4), wingMat);
        feather.position.set(side * (0.34 + f * 0.14), 0.15 - f * 0.14, -0.08);
        feather.rotation.z = -side * (0.85 + f * 0.18);
        wg.add(feather);
      }
      return wg;
    };
    wingLeft = makeAngelWing(-1);
    wingRight = makeAngelWing(1);
    torso.add(wingLeft, wingRight);
  }

  // Head + Helm / Crown
  const head = new THREE.Group();
  head.position.set(0, 1.05, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), armorMat);
  skull.castShadow = true;
  const visorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hero.accentHex),
    emissive: new THREE.Color(hero.accentHex),
    emissiveIntensity: 0.75,
    metalness: 0.4,
    roughness: 0.2,
  });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.22), visorMat);
  visor.position.set(0, 0.02, 0.15);
  head.add(skull, visor);

  if (heroStyle === 'champion') {
    const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 20), trimMat);
    crownHalo.position.set(0, 0.34, -0.06);
    crownHalo.rotation.x = 0.25;
    head.add(crownHalo);
  } else if (heroStyle === 'duelist') {
    const finL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 5), trimMat);
    finL.position.set(-0.2, 0.2, -0.06);
    finL.rotation.set(-0.4, 0, 0.42);
    const finR = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 5), trimMat);
    finR.position.set(0.2, 0.2, -0.06);
    finR.rotation.set(-0.4, 0, -0.42);
    head.add(finL, finR);
  } else if (heroStyle === 'monk') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 18), trimMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 0.08;
    head.add(band);
  } else {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 8), trimMat);
    crest.position.set(0, 0.28, -0.05);
    crest.rotation.x = -0.25;
    head.add(crest);
  }
  torso.add(head);

  // Left Arm (Dualist gets second saber; Knight gets Kite Shield; Monk/Champion get braced vambrace)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 0.74, 0.05);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.42, 6, 8), darkClothMat);
  lUpper.position.y = -0.22;
  lUpper.castShadow = true;
  leftArm.add(lUpper);

  if (heroStyle === 'duelist') {
    const offPivot = new THREE.Group();
    offPivot.position.set(0, -0.44, 0.14);
    offPivot.rotation.x = Math.PI * 0.36;
    const oHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), trimMat);
    const oGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.07), trimMat);
    oGuard.position.y = 0.14;
    const oBlade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.12, 0.04), steelMat);
    oBlade.position.y = 0.72;
    oBlade.castShadow = true;
    const oEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.06, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.65,
      })
    );
    oEdge.position.y = 0.7;
    offPivot.add(oHilt, oGuard, oBlade, oEdge);
    leftArm.add(offPivot);
  } else if (heroStyle === 'knight') {
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.25, 0.08, 6), armorMat);
    buckler.rotation.x = Math.PI * 0.5;
    buckler.rotation.z = Math.PI * 0.15;
    buckler.position.set(-0.1, -0.35, 0.22);
    buckler.castShadow = true;
    const bucklerRim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 8, 6), trimMat);
    bucklerRim.position.copy(buckler.position);
    leftArm.add(buckler, bucklerRim);
  } else {
    const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.28, 8), trimMat);
    vambrace.position.y = -0.34;
    leftArm.add(vambrace);
  }
  torso.add(leftArm);

  // Right Arm + Primary Weapon
  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 0.74, 0.05);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.42, 6, 8), darkClothMat);
  rUpper.position.y = -0.22;
  rUpper.castShadow = true;
  rightArm.add(rUpper);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.44, 0.15);
  weaponPivot.rotation.x = Math.PI * 0.36;

  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8), trimMat);
  weaponPivot.add(hilt);

  if (heroStyle === 'monk') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.1, 10), trimMat);
    pole.position.y = 0.55;
    pole.castShadow = true;
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x7ef2be,
      emissive: 0x2e9e6d,
      emissiveIntensity: 0.95,
      roughness: 0.14,
    });
    const topOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 1), orbMat);
    topOrb.position.y = 1.62;
    const botOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 1), orbMat);
    botOrb.position.y = -0.52;
    weaponPivot.add(pole, topOrb, botOrb);
  } else if (heroStyle === 'duelist') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.07), trimMat);
    guard.position.y = 0.15;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.15, 0.04), steelMat);
    blade.position.y = 0.74;
    blade.castShadow = true;
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.08, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xff9f1c,
        emissiveIntensity: 0.65,
      })
    );
    edge.position.y = 0.72;
    weaponPivot.add(guard, blade, edge);
  } else if (heroStyle === 'champion') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.11), trimMat);
    guard.position.y = 0.18;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.62, 0.055), steelMat);
    blade.position.y = 1.02;
    blade.castShadow = true;
    const fuller = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 1.4, 0.075),
      new THREE.MeshStandardMaterial({
        color: 0xffe38e,
        emissive: 0xa855f7,
        emissiveIntensity: 0.75,
      })
    );
    fuller.position.y = 0.98;
    weaponPivot.add(guard, blade, fuller);
  } else {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.09), trimMat);
    guard.position.y = 0.17;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.04), steelMat);
    blade.position.y = 0.82;
    blade.castShadow = true;
    weaponPivot.add(guard, blade);
  }
  rightArm.add(weaponPivot);
  torso.add(rightArm);
  root.add(torso);

  // Energy Shield Dome
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 18, 14, -Math.PI * 0.45, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({
      color: heroStyle === 'monk' ? 0x5ee0a4 : heroStyle === 'champion' ? 0xd8b4fe : 0x6cb4ff,
      emissive: heroStyle === 'monk' ? 0x228f61 : heroStyle === 'champion' ? 0x7e22ce : 0x3575b8,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0,
      roughness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shieldMesh.position.set(0, 1.15, 0.35);
  root.add(shieldMesh);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.84, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(hero.accentHex),
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.03;
  root.add(auraRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.76, 24),
    new THREE.MeshBasicMaterial({
      color: 0x05070b,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(baseX, 0.015, 0);

  return {
    kind: 'hero',
    heroStyle,
    root,
    torso,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    weaponPivot,
    shieldMesh,
    auraRing,
    baseX,
    facing: 1,
    wingLeft,
    wingRight,
    shadowDisc,
  };
}

function buildDragonBossRig(boss: BossConfig): ArticulatedRig {
  const root = new THREE.Group();
  const baseX = 2.28;
  root.position.set(baseX, 0, 0);
  root.rotation.y = -Math.PI * 0.5; // +Z local faces -X (toward Hero)

  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0x8d2716,
    metalness: 0.28,
    roughness: 0.48,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xc97b36,
    metalness: 0.2,
    roughness: 0.56,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x1c1512,
    metalness: 0.72,
    roughness: 0.25,
  });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xffa630,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.1,
  });
  const membraneMat = new THREE.MeshStandardMaterial({
    color: 0xb53417,
    emissive: 0x631505,
    emissiveIntensity: 0.32,
    roughness: 0.44,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  // Digitigrade Dragon Hind Legs (grounded at y=0)
  const makeDragonLeg = (side: 1 | -1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.42, 0.85, -0.08);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 6, 10), scaleMat);
    thigh.position.set(0, -0.22, 0.08);
    thigh.rotation.x = 0.42;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 6, 8), scaleMat);
    shin.position.set(0, -0.58, -0.02);
    shin.rotation.x = -0.3;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.36), hornMat);
    foot.position.set(0, -0.79, 0.1);
    foot.castShadow = true;
    leg.add(thigh, shin, foot);
    for (let t = -1; t <= 1; t++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 5), hornMat);
      talon.rotation.x = Math.PI * 0.5;
      talon.position.set(t * 0.08, -0.8, 0.32);
      leg.add(talon);
    }
    return leg;
  };
  const leftLeg = makeDragonLeg(-1);
  const rightLeg = makeDragonLeg(1);
  root.add(leftLeg, rightLeg);

  // Muscular Dragon Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.96, 0);

  const chestMesh = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), scaleMat);
  chestMesh.scale.set(0.92, 0.88, 1.48);
  chestMesh.position.set(0, 0.36, 0.08);
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Armored chest & belly plates
  for (let i = 0; i < 4; i++) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.4 - i * 0.04, 0.44 - i * 0.04, 0.18, 10), bellyMat);
    plate.rotation.x = Math.PI * 0.45 - i * 0.08;
    plate.position.set(0, 0.12 + i * 0.12, 0.45 - i * 0.24);
    torso.add(plate);
  }

  // Glowing dorsal spine ridges along the dragon back
  for (let s = 0; s < 4; s++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 5), emberMat);
    spine.position.set(0, 0.86 - s * 0.05, 0.32 - s * 0.28);
    spine.rotation.x = -0.45;
    torso.add(spine);
  }

  // Clawed Forelimbs (tucked under chest, swipe forward)
  const makeForelimb = (side: 1 | -1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.48, 0.35, 0.46);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.38, 6, 8), scaleMat);
    limb.position.set(0, -0.22, 0.08);
    limb.rotation.x = 0.25;
    limb.castShadow = true;
    arm.add(limb);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 5), hornMat);
      claw.rotation.x = Math.PI * 0.6;
      claw.position.set(c * 0.06, -0.42, 0.2);
      arm.add(claw);
    }
    return arm;
  };
  const leftArm = makeForelimb(-1);
  const rightArm = makeForelimb(1);
  torso.add(leftArm, rightArm);

  // Dummy weaponPivot (unused for dragon breath, kept for interface consistency)
  const weaponPivot = new THREE.Group();
  rightArm.add(weaponPivot);

  // Articulated 3-Segment Dragon Tail
  const tail1 = new THREE.Group();
  tail1.position.set(0, 0.18, -0.68);
  const t1Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.72, 10), scaleMat);
  t1Mesh.rotation.x = Math.PI * 0.5;
  t1Mesh.position.z = -0.32;
  t1Mesh.castShadow = true;
  const t1Spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), emberMat);
  t1Spike.position.set(0, 0.22, -0.32);
  t1Spike.rotation.x = -0.4;
  tail1.add(t1Mesh, t1Spike);

  const tail2 = new THREE.Group();
  tail2.position.set(0, 0, -0.65);
  const t2Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.72, 10), scaleMat);
  t2Mesh.rotation.x = Math.PI * 0.5;
  t2Mesh.position.z = -0.32;
  t2Mesh.castShadow = true;
  const t2Spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 4), emberMat);
  t2Spike.position.set(0, 0.16, -0.32);
  t2Spike.rotation.x = -0.4;
  tail2.add(t2Mesh, t2Spike);

  const tail3 = new THREE.Group();
  tail3.position.set(0, 0, -0.65);
  const t3Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.6, 8), scaleMat);
  t3Mesh.rotation.x = Math.PI * 0.5;
  t3Mesh.position.z = -0.26;
  const tailSpade = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emberMat);
  tailSpade.scale.set(1.2, 0.35, 1.8);
  tailSpade.position.set(0, 0, -0.58);
  tail3.add(t3Mesh, tailSpade);

  tail2.add(tail3);
  tail1.add(tail2);
  torso.add(tail1);

  // Arched Serpentine Dragon Neck + Head + Hinged Lower Jaw + Breath Origin
  const neck = new THREE.Group();
  neck.position.set(0, 0.52, 0.62);
  const neckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.58, 12), scaleMat);
  neckLower.position.set(0, 0.24, 0.1);
  neckLower.rotation.x = 0.28;
  neckLower.castShadow = true;
  const neckUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.45, 12), scaleMat);
  neckUpper.position.set(0, 0.6, 0.22);
  neckUpper.rotation.x = 0.18;
  neckUpper.castShadow = true;
  const throatGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.5, 8), bellyMat);
  throatGlow.position.set(0, 0.36, 0.24);
  throatGlow.rotation.x = 0.24;
  neck.add(neckLower, neckUpper, throatGlow);

  const head = new THREE.Group();
  head.position.set(0, 0.85, 0.28);

  // Upper Skull & Tapered Dragon Snout
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.42), scaleMat);
  skull.position.set(0, 0.08, 0.04);
  skull.castShadow = true;
  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.52), scaleMat);
  upperSnout.position.set(0, 0.04, 0.44);
  upperSnout.castShadow = true;
  const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), hornMat);
  noseHorn.position.set(0, 0.17, 0.62);
  noseHorn.rotation.x = 0.35;
  head.add(skull, upperSnout, noseHorn);

  // Glowing Amber Dragon Eyes
  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, emberMat);
  eyeL.position.set(-0.19, 0.12, 0.18);
  const eyeR = new THREE.Mesh(eyeGeo, emberMat);
  eyeR.position.set(0.19, 0.12, 0.18);
  head.add(eyeL, eyeR);

  // Swept-back Dragon Horns
  const hornGeo = new THREE.ConeGeometry(0.075, 0.56, 7);
  const hornL = new THREE.Mesh(hornGeo, hornMat);
  hornL.position.set(-0.17, 0.28, -0.2);
  hornL.rotation.set(-0.92, 0, 0.26);
  const hornR = new THREE.Mesh(hornGeo, hornMat);
  hornR.position.set(0.17, 0.28, -0.2);
  hornR.rotation.set(-0.92, 0, -0.26);
  head.add(hornL, hornR);

  // Upper Fangs
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xf6eedc, roughness: 0.25, metalness: 0.1 });
  const fangGeo = new THREE.ConeGeometry(0.025, 0.11, 5);
  for (const fx of [-0.09, 0.09]) {
    const f = new THREE.Mesh(fangGeo, fangMat);
    f.rotation.x = Math.PI;
    f.position.set(fx, -0.08, 0.62);
    head.add(f);
  }

  // Hinged Lower Jaw (opens wide along +rotation.x to unleash fire breath!)
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.04, 0.14);
  const lowerSnout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.5), bellyMat);
  lowerSnout.position.set(0, -0.04, 0.26);
  jaw.add(lowerSnout);
  for (const fx of [-0.07, 0.07]) {
    const lf = new THREE.Mesh(fangGeo, fangMat);
    lf.position.set(fx, 0.04, 0.44);
    jaw.add(lf);
  }
  head.add(jaw);

  // Mouth Fire Core & Breath Particle Emitter Origin
  const mouthGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.15 })
  );
  mouthGlow.position.set(0, -0.01, 0.38);
  head.add(mouthGlow);

  const breathOrigin = new THREE.Object3D();
  breathOrigin.position.set(0, -0.02, 0.66);
  head.add(breathOrigin);

  neck.add(head);
  torso.add(neck);

  // Articulated Bat-like Dragon Wings (each with inner arm, thumb claw, membrane, and outer folding tip)
  const wingShapeInner = new THREE.Shape();
  wingShapeInner.moveTo(0, 0.08);
  wingShapeInner.lineTo(0.88, 0.62);
  wingShapeInner.lineTo(0.95, -0.68);
  wingShapeInner.quadraticCurveTo(0.48, -0.45, 0.05, -0.78);
  wingShapeInner.closePath();
  const innerMembraneGeo = new THREE.ShapeGeometry(wingShapeInner);

  const wingShapeOuter = new THREE.Shape();
  wingShapeOuter.moveTo(0, 0);
  wingShapeOuter.lineTo(1.08, 0.32);
  wingShapeOuter.lineTo(0.86, -1.12);
  wingShapeOuter.quadraticCurveTo(0.44, -0.82, 0, -1.24);
  wingShapeOuter.closePath();
  const outerMembraneGeo = new THREE.ShapeGeometry(wingShapeOuter);

  const buildWing = (side: 1 | -1) => {
    // side = +1 extends toward +X; side = -1 mirrors via root scale.x = -1?
    // Wait: avoid negative scale lighting quirks by mirroring positions cleanly!
    const wing = new THREE.Group();
    wing.position.set(side * 0.34, 0.66, 0.08);

    const innerBone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.02, 7), scaleMat);
    innerBone.rotation.z = -side * Math.PI * 0.34;
    innerBone.position.set(side * 0.44, 0.3, 0);
    innerBone.castShadow = true;
    wing.add(innerBone);

    const thumbClaw = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 5), hornMat);
    thumbClaw.position.set(side * 0.88, 0.68, 0.04);
    thumbClaw.rotation.set(0.3, 0, -side * 0.3);
    wing.add(thumbClaw);

    const innerMem = new THREE.Mesh(innerMembraneGeo, membraneMat);
    if (side === -1) {
      innerMem.scale.x = -1;
    }
    wing.add(innerMem);

    // Outer Wing Tip Joint
    const outer = new THREE.Group();
    outer.position.set(side * 0.88, 0.62, 0);

    const leadSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, 1.12, 6), hornMat);
    leadSpar.rotation.z = -side * Math.PI * 0.41;
    leadSpar.position.set(side * 0.54, 0.16, 0);
    outer.add(leadSpar);

    const midSpar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.038, 1.24, 6), hornMat);
    midSpar.rotation.z = side * Math.PI * 0.2;
    midSpar.position.set(side * 0.38, -0.46, 0);
    outer.add(midSpar);

    const outerMem = new THREE.Mesh(outerMembraneGeo, membraneMat);
    if (side === -1) {
      outerMem.scale.x = -1;
    }
    outer.add(outerMem);

    wing.add(outer);
    return { wing, outer };
  };

  const wL = buildWing(-1);
  const wR = buildWing(1);
  torso.add(wL.wing, wR.wing);
  root.add(torso);

  // Subtle ember shield aura ring behind dragon wings during Shield
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 18, 14, -Math.PI * 0.45, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({
      color: 0xff8c2b,
      emissive: 0xd9480f,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0,
      roughness: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shieldMesh.position.set(0, 1.22, 0.45);
  root.add(shieldMesh);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.14, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(boss.accentHex),
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.03;
  root.add(auraRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 24),
    new THREE.MeshBasicMaterial({
      color: 0x05070b,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(baseX, 0.015, 0);

  return {
    kind: 'boss',
    bossElement: 'fire',
    root,
    torso,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    weaponPivot,
    shieldMesh,
    auraRing,
    baseX,
    facing: -1,
    wingLeft: wL.wing,
    wingRight: wR.wing,
    wingLeftOuter: wL.outer,
    wingRightOuter: wR.outer,
    neck,
    jaw,
    breathOrigin,
    mouthGlow,
    tail1,
    tail2,
    tail3,
    shadowDisc,
  };
}

function buildBossRig(boss: BossConfig): ArticulatedRig {
  if (boss.element === 'fire') {
    return buildDragonBossRig(boss);
  }

  const root = new THREE.Group();
  const baseX = 2.15;
  root.position.set(baseX, 0, 0);
  root.rotation.y = -Math.PI * 0.5; // +Z local faces -X toward Hero

  const el = boss.element;
  const scaleFactor = el === 'obsidian' ? 1.24 : el === 'earth' ? 1.18 : el === 'storm' ? 1.14 : 1.08;
  root.scale.setScalar(scaleFactor);

  const bodyColor =
    el === 'earth'
      ? 0x455442
      : el === 'astral'
        ? 0x223659
        : el === 'storm'
          ? 0x1d354a
          : 0x1a1326;

  const armorMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: el === 'earth' ? 0.32 : 0.72,
    roughness: el === 'earth' ? 0.68 : 0.28,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(boss.accentHex),
    emissive: new THREE.Color(boss.accentHex),
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x11141c,
    metalness: 0.35,
    roughness: 0.74,
  });

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.28, 0.9, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.28, 0.9, 0);

  if (el === 'astral') {
    // Seraphis floats with crystalline energy robe tails instead of heavy boots
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.92, 8), armorMat);
    robe.position.y = 0.52;
    robe.rotation.x = Math.PI;
    robe.castShadow = true;
    root.add(robe);
  } else {
    const legGeo =
      el === 'earth'
        ? new THREE.BoxGeometry(0.32, 0.78, 0.34)
        : new THREE.CapsuleGeometry(0.16, 0.62, 6, 10);
    const lLeg = new THREE.Mesh(legGeo, el === 'earth' ? armorMat : darkMat);
    lLeg.position.y = -0.44;
    lLeg.castShadow = true;
    leftLeg.add(lLeg);
    const rLeg = new THREE.Mesh(legGeo, el === 'earth' ? armorMat : darkMat);
    rLeg.position.y = -0.44;
    rLeg.castShadow = true;
    rightLeg.add(rLeg);
  }
  root.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, el === 'astral' ? 1.08 : 0.98, 0);
  const chestGeo =
    el === 'earth'
      ? new THREE.BoxGeometry(1.12, 0.84, 0.68)
      : new THREE.CylinderGeometry(0.5, 0.32, 0.82, 10);
  const chest = new THREE.Mesh(chestGeo, armorMat);
  chest.position.y = 0.55;
  chest.castShadow = true;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), accentMat);
  core.position.set(0, 0.58, 0.38);
  torso.add(chest, core);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.15, 0);
  const helm = new THREE.Mesh(
    el === 'earth' ? new THREE.BoxGeometry(0.46, 0.42, 0.44) : new THREE.DodecahedronGeometry(0.28, 0),
    armorMat
  );
  helm.castShadow = true;
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.2), accentMat);
  eyes.position.set(0, 0.03, 0.19);
  head.add(helm, eyes);

  // Boss-specific silhouette extras
  let haloOuter: THREE.Mesh | undefined;
  let haloInner: THREE.Mesh | undefined;
  let monoliths: THREE.Group | undefined;
  let stormVortex: THREE.Mesh | undefined;
  let capeLeft: THREE.Group | undefined;
  let capeRight: THREE.Group | undefined;

  if (el === 'earth') {
    // Mossy boulder shoulder slabs + orbiting stone guard monoliths
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x528246, roughness: 0.88, metalness: 0.05 });
    for (const s of [-1, 1]) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), armorMat);
      boulder.position.set(s * 0.68, 0.88, 0);
      boulder.castShadow = true;
      const mossCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mossMat);
      mossCap.scale.set(1.2, 0.5, 1.1);
      mossCap.position.set(s * 0.68, 1.08, 0);
      torso.add(boulder, mossCap);
    }
    monoliths = new THREE.Group();
    monoliths.position.set(0, 0.4, 0);
    for (let m = 0; m < 4; m++) {
      const angle = (m / 4) * Math.PI * 2;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.12), armorMat);
      slab.position.set(Math.cos(angle) * 1.15, -0.3, Math.sin(angle) * 1.15);
      slab.rotation.y = -angle + Math.PI * 0.5;
      monoliths.add(slab);
    }
    torso.add(monoliths);
  } else if (el === 'astral') {
    // Seraphis interlocking rotating brass astrolabe halos + crown prism
    const crownPrism = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), accentMat);
    crownPrism.position.set(0, 0.42, 0);
    head.add(crownPrism);

    haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.045, 8, 32), accentMat);
    haloOuter.position.set(0, 0.68, -0.2);
    haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 28), accentMat);
    haloInner.position.set(0, 0.68, -0.2);
    haloInner.rotation.y = Math.PI * 0.35;
    torso.add(haloOuter, haloInner);
  } else if (el === 'storm') {
    // Malakor thunder horns + storm fin pauldrons + cyclone vortex ring
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 5), accentMat);
      fin.position.set(s * 0.6, 0.86, -0.1);
      fin.rotation.set(-0.25, 0, -s * 0.65);
      torso.add(fin);

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 6), accentMat);
      horn.position.set(s * 0.24, 0.26, 0);
      horn.rotation.z = -s * 0.52;
      head.add(horn);
    }
    stormVortex = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.055, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 })
    );
    stormVortex.rotation.x = Math.PI * 0.5;
    stormVortex.position.y = 0.55;
    torso.add(stormVortex);
  } else if (el === 'obsidian') {
    // Valkorion 5-spire obsidian crown + armored folding void cape wings
    for (let c = -2; c <= 2; c++) {
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.42 - Math.abs(c) * 0.05, 4),
        accentMat
      );
      spire.position.set(c * 0.11, 0.38, -0.02);
      spire.rotation.z = -c * 0.16;
      head.add(spire);
    }
    const buildCape = (side: 1 | -1) => {
      const cg = new THREE.Group();
      cg.position.set(side * 0.38, 0.82, -0.22);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.38, 0.08), armorMat);
      plate.position.set(side * 0.22, -0.62, -0.06);
      plate.rotation.y = side * 0.2;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.36, 0.1), accentMat);
      trim.position.set(side * 0.48, -0.62, -0.04);
      cg.add(plate, trim);
      return cg;
    };
    capeLeft = buildCape(-1);
    capeRight = buildCape(1);
    torso.add(capeLeft, capeRight);
  }
  torso.add(head);

  // Arms & Boss Weapons
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.66, 0.8, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.66, 0.8, 0);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.5, 0.18);
  weaponPivot.rotation.x = Math.PI * 0.35;

  if (el === 'earth') {
    // Giant Stone Gauntlets on BOTH hands!
    for (const arm of [leftArm, rightArm]) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.48, 8), armorMat);
      upper.position.y = -0.22;
      upper.castShadow = true;
      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), armorMat);
      fist.position.set(0, -0.56, 0.06);
      fist.castShadow = true;
      const knuckleRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), accentMat);
      knuckleRune.position.set(0, -0.56, 0.28);
      arm.add(upper, fist, knuckleRune);
    }
  } else if (el === 'astral') {
    // Floating geometric crystal gauntlets + orb emitter
    for (const arm of [leftArm, rightArm]) {
      const sleeve = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 6), armorMat);
      sleeve.position.y = -0.26;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), accentMat);
      orb.position.set(0, -0.54, 0.12);
      arm.add(sleeve, orb);
    }
  } else {
    const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.48, 6, 8), armorMat);
    lArm.position.y = -0.26;
    lArm.castShadow = true;
    leftArm.add(lArm);

    const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.48, 6, 8), armorMat);
    rArm.position.y = -0.26;
    rArm.castShadow = true;
    rightArm.add(rArm);

    if (el === 'storm') {
      // Twin-bladed Storm Cleaver Battle-Axe
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.72, 8), darkMat);
      shaft.position.y = 0.6;
      const axeL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.58, 4), accentMat);
      axeL.rotation.z = Math.PI * 0.5;
      axeL.position.set(-0.26, 1.24, 0);
      axeL.scale.set(1, 1, 0.35);
      const axeR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.58, 4), accentMat);
      axeR.rotation.z = -Math.PI * 0.5;
      axeR.position.set(0.26, 1.24, 0);
      axeR.scale.set(1, 1, 0.35);
      weaponPivot.add(shaft, axeL, axeR);
    } else {
      // Valkorion Obsidian Greatsword
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), accentMat);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.12), accentMat);
      guard.position.y = 0.22;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.06), darkMat);
      blade.position.y = 1.08;
      blade.castShadow = true;
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.48, 0.08), accentMat);
      rune.position.y = 1.04;
      weaponPivot.add(hilt, guard, blade, rune);
    }
  }
  rightArm.add(weaponPivot);
  torso.add(leftArm, rightArm);
  root.add(torso);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.34, 18, 14, -Math.PI * 0.45, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(boss.accentHex),
      emissive: new THREE.Color(boss.accentHex),
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shieldMesh.position.set(0, 1.25, 0.38);
  root.add(shieldMesh);

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(boss.accentHex),
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.03;
  root.add(auraRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.95 * scaleFactor, 24),
    new THREE.MeshBasicMaterial({
      color: 0x05070b,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(baseX, 0.015, 0);

  return {
    kind: 'boss',
    bossElement: el,
    root,
    torso,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    weaponPivot,
    shieldMesh,
    auraRing,
    baseX,
    facing: -1,
    haloOuter,
    haloInner,
    monoliths,
    stormVortex,
    capeLeft,
    capeRight,
    shadowDisc,
  };
}

export interface TekkenStageController {
  setFighters: (hero: HeroConfig, boss: BossConfig) => void;
  setHeroAnim: (anim: FighterAnimState) => void;
  setBossAnim: (anim: FighterAnimState) => void;
  spawnSparks: (side: 'hero' | 'boss', colorHex: string, count?: number) => void;
  triggerShake: (amount: number) => void;
  dispose: () => void;
}

export function mountTekkenArena(
  container: HTMLElement,
  initialHero: HeroConfig,
  initialBoss: BossConfig,
  onContextLost: () => void
): TekkenStageController {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
    preserveDrawingBuffer: isSoftwareGl,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = Math.max(280, container.clientWidth);
  const height = Math.max(150, container.clientHeight);
  renderer.setSize(width, height);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d121a);
  scene.fog = new THREE.FogExp2(0x0d121a, 0.055);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const isCompactInit = height < 290;
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
  camera.position.set(0, isCompactInit ? 2.35 : 2.55, isCompactInit ? 8.0 : 6.9);
  camera.lookAt(0, isCompactInit ? 1.14 : 1.32, 0);

  const hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x261d14, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.1);
  keyLight.position.set(4.5, 7.5, 5.5);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6eb5ff, 1.05);
  rimLight.position.set(-4, 4.5, -5);
  scene.add(rimLight);

  const fireLight = new THREE.PointLight(0xff7722, 0, 7.5);
  fireLight.position.set(0, 1.4, 0.5);
  scene.add(fireLight);

  // Carved Stone Viaduct 3D Fighting Platform
  const floorTex = createStoneFloorTexture();
  floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const stageGeo = new THREE.CylinderGeometry(5.6, 6.1, 0.5, 36);
  const stageMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.18,
  });
  const stageFloor = new THREE.Mesh(stageGeo, stageMat);
  stageFloor.position.y = -0.25;
  stageFloor.receiveShadow = true;
  scene.add(stageFloor);

  const rimGeo = new THREE.TorusGeometry(5.45, 0.09, 10, 48);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.88,
    roughness: 0.24,
  });
  const stageRim = new THREE.Mesh(rimGeo, rimMat);
  stageRim.rotation.x = Math.PI / 2;
  stageRim.position.y = 0.02;
  scene.add(stageRim);

  const pillarGeo = new THREE.BoxGeometry(0.68, 4.2, 0.68);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x2a303d,
    roughness: 0.82,
    metalness: 0.1,
  });
  const brazierGeo = new THREE.CylinderGeometry(0.46, 0.28, 0.26, 12);
  const brazierMat = new THREE.MeshStandardMaterial({
    color: 0x4b3d28,
    metalness: 0.72,
    roughness: 0.36,
  });
  const emberCoreMat = new THREE.MeshBasicMaterial({ color: 0xff7b29 });
  const flameGeo = new THREE.ConeGeometry(0.22, 0.48, 7);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const torchFlames: THREE.Mesh[] = [];
  const pillarCoords: Array<[number, number]> = [
    [-4.3, -2.9],
    [-1.6, -3.7],
    [1.6, -3.7],
    [4.3, -2.9],
  ];
  for (const [px, pz] of pillarCoords) {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, 2.0, pz);
    pillar.receiveShadow = true;
    scene.add(pillar);

    const brazier = new THREE.Mesh(brazierGeo, brazierMat);
    brazier.position.set(px, 4.18, pz);
    scene.add(brazier);

    const emberCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), emberCoreMat);
    emberCore.position.set(px, 4.3, pz);
    scene.add(emberCore);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(px, 4.5, pz);
    scene.add(flame);
    torchFlames.push(flame);
  }

  // Rear stone viaduct parapet battlements framing the arena horizon
  const parapetGeo = new THREE.BoxGeometry(0.85, 0.56, 0.36);
  const parapetGroup = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const angle = Math.PI * 0.14 + (i / 8) * Math.PI * 0.72;
    const merlon = new THREE.Mesh(parapetGeo, pillarMat);
    merlon.position.set(Math.cos(angle) * 5.38, 0.28, -Math.sin(angle) * 5.38);
    merlon.rotation.y = angle + Math.PI * 0.5;
    merlon.receiveShadow = true;
    parapetGroup.add(merlon);
  }
  scene.add(parapetGroup);

  let heroRig = buildHeroRig(initialHero);
  let bossRig = buildBossRig(initialBoss);
  scene.add(heroRig.root, heroRig.shadowDisc, bossRig.root, bossRig.shadowDisc);

  let heroAnim: FighterAnimState = 'idle';
  let bossAnim: FighterAnimState = 'idle';
  let heroAnimTimer = 0;
  let bossAnimTimer = 0;
  let bossFxFiredThisAnim = false;
  let heroFxFiredThisAnim = false;
  let breathEmitAccum = 0;
  let shakeAmount = 0;
  let fovKick = 0;
  let camTargetX = 0;
  let camTargetZ = 6.9;

  const sparks: Spark3D[] = [];
  const breathParticles: BreathParticle3D[] = [];
  const ringWaves: RingWave3D[] = [];
  const beamFXs: BeamFX3D[] = [];
  const slashArcs: SlashArc3D[] = [];

  const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
  const breathGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const waveGeo = new THREE.RingGeometry(0.35, 0.52, 28);
  const slashGeo = new THREE.RingGeometry(0.62, 1.08, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
  const sharedGeos = new Set<THREE.BufferGeometry>([sparkGeo, breathGeo, waveGeo, slashGeo]);

  const spawnSlashArc = (
    x: number,
    y: number,
    colorHex: string,
    baseScale = 1.15,
    spinDir = 1
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(slashGeo, mat);
    mesh.position.set(x, y, 0.16);
    mesh.rotation.z = spinDir > 0 ? -0.35 : Math.PI + 0.35;
    mesh.rotation.x = 0.28;
    mesh.scale.setScalar(baseScale * 0.72);
    scene.add(mesh);
    slashArcs.push({ mesh, mat, life: 0, maxLife: 0.26, baseScale, spinDir });
  };

  const spawnShockwave = (x: number, colorHex: string, maxScale = 2.6, maxLife = 0.42) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(waveGeo, mat);
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, 0.05, 0);
    scene.add(mesh);
    ringWaves.push({ mesh, life: 0, maxLife, maxScale });
  };

  const spawnBeam = (startX: number, startY: number, endX: number, endY: number, colorHex: string) => {
    const len = Math.hypot(endX - startX, endY - startY);
    const group = new THREE.Group();
    group.position.set((startX + endX) * 0.5, (startY + endY) * 0.5, 0);
    group.rotation.z = Math.atan2(endY - startY, endX - startX) - Math.PI * 0.5;

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, len, 10), coreMat);
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, len, 10), haloMat);
    group.add(halo, core);
    scene.add(group);
    beamFXs.push({ group, coreMat, haloMat, life: 0, maxLife: 0.4 });
  };

  const spawnBreathPuff = () => {
    if (!bossRig.breathOrigin) return;
    if (breathParticles.length >= 36) {
      const oldest = breathParticles.shift();
      if (oldest) {
        scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    bossRig.breathOrigin.getWorldPosition(_tmpOrigin);
    _tmpTarget.set(heroRig.root.position.x, 1.15 + (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 0.32);
    const dir = _tmpTarget.sub(_tmpOrigin).normalize();

    const palette = [0xffe066, 0xff922b, 0xff5a1f];
    const color = palette[Math.floor(Math.random() * palette.length)];
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(breathGeo, mat);
    mesh.position.copy(_tmpOrigin);
    const baseScale = 0.75 + Math.random() * 0.7;
    mesh.scale.setScalar(baseScale * 0.5);
    scene.add(mesh);

    const speed = 11.2 + Math.random() * 2.5;
    breathParticles.push({
      mesh,
      vel: new THREE.Vector3(
        dir.x * speed,
        dir.y * speed + (Math.random() - 0.5) * 0.8,
        dir.z * speed + (Math.random() - 0.5) * 1.1
      ),
      life: 0,
      maxLife: 0.38 + Math.random() * 0.12,
      baseScale,
    });
  };

  const onLost = (e: Event) => {
    e.preventDefault();
    onContextLost();
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);

  const handleResize = () => {
    const w = Math.max(280, container.clientWidth);
    const h = Math.max(150, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.render(scene, camera);
  };
  const ro = new ResizeObserver(handleResize);
  ro.observe(container);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let disposed = false;
  let lastTime = performance.now();
  let elapsed = 0;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  const animateHero = (rig: ArticulatedRig, anim: FighterAnimState, animT: number, dt: number) => {
    const style = rig.heroStyle ?? 'knight';
    const idleBob = Math.sin(elapsed * 3.2) * 0.04;
    let targetX = rig.baseX;
    let targetY = 0;
    let targetRootRotY = Math.PI * 0.5;
    let targetTorsoX = 0.06;
    let targetTorsoY = 0;
    let targetRightArmX = -0.35 + Math.sin(elapsed * 3.2) * 0.08;
    let targetRightArmZ = 0;
    let targetLeftArmX = -0.45;
    let targetLeftArmZ = 0;
    let targetLeftLegX = Math.sin(elapsed * 3.2) * 0.04;
    let targetRightLegX = -Math.sin(elapsed * 3.2) * 0.04;
    let targetWeaponSpinZ = 0;
    let targetShieldOpacity = 0;
    let targetRotZ = 0;

    if (anim === 'lunge' || anim === 'special' || anim === 'cleave' || anim === 'finisher') {
      const isBig = anim === 'special' || anim === 'finisher';
      const swing = Math.min(1, animT / (isBig ? 0.34 : 0.24));
      const crouchAnticipation = swing < 0.16 ? -0.09 : 0;
      const stride = Math.sin(swing * Math.PI * 3.2);
      targetLeftLegX = -0.58 * Math.sin(swing * Math.PI) + stride * 0.42;
      targetRightLegX = 0.52 * Math.sin(swing * Math.PI) - stride * 0.42;
      targetX = rig.baseX + (isBig ? 2.45 : 1.95) * Math.sin(swing * Math.PI * 0.78);

      if (style === 'duelist') {
        targetY = (isBig ? Math.sin(swing * Math.PI) * 0.75 : Math.sin(swing * Math.PI) * 0.22) + crouchAnticipation;
        if (isBig) {
          targetRootRotY = Math.PI * 0.5 + swing * Math.PI * 2;
          targetRightArmX = -1.35;
          targetLeftArmX = -1.35;
          targetRightArmZ = -0.8;
          targetLeftArmZ = 0.8;
        } else {
          targetTorsoX = 0.34;
          targetTorsoY = swing < 0.5 ? 0.45 : -0.45;
          targetRightArmX = -1.55 + swing * 2.1;
          targetLeftArmX = -0.4 - swing * 1.1;
        }
      } else if (style === 'monk') {
        targetY = (isBig ? Math.sin(swing * Math.PI) * 0.85 : Math.sin(swing * Math.PI) * 0.32) + crouchAnticipation;
        targetTorsoX = 0.32;
        targetRightArmX = -1.4 + swing * 1.8;
        targetLeftArmX = -0.9;
        targetWeaponSpinZ = swing * Math.PI * (isBig ? 4 : 2);
      } else if (style === 'champion') {
        targetY = (isBig ? Math.sin(swing * Math.PI) * 1.0 : Math.sin(swing * Math.PI) * 0.25) + crouchAnticipation;
        targetTorsoX = swing < 0.45 ? -0.15 : 0.46;
        targetRightArmX = swing < 0.45 ? -2.35 : -2.35 + ((swing - 0.45) / 0.55) * 3.0;
        targetLeftArmX = -1.1;
      } else {
        targetY = (isBig ? Math.sin(swing * Math.PI) * 0.58 : 0.14) + crouchAnticipation;
        targetTorsoX = 0.36;
        targetRightArmX = -1.65 + swing * 2.1;
        targetRightArmZ = -0.35;
        targetLeftArmX = -0.9 + swing * 0.6;
      }

      if (!heroFxFiredThisAnim && animT >= (isBig ? 0.16 : 0.12)) {
        heroFxFiredThisAnim = true;
        const slashColor = style === 'champion' ? '#ffe38e' : style === 'monk' ? '#5ee0a4' : '#f0b949';
        spawnSlashArc(bossRig.root.position.x - 0.45, 1.32, slashColor, isBig ? 1.55 : 1.1, 1);
        if (isBig) {
          spawnShockwave(bossRig.root.position.x, slashColor, 2.4, 0.38);
          fovKick = Math.max(fovKick, 4.2);
        } else {
          fovKick = Math.max(fovKick, 2.0);
        }
      }
    } else if (anim === 'hurt') {
      targetX = rig.baseX - 0.55;
      targetTorsoX = -0.32;
      targetRightArmX = 0.45;
      targetLeftArmX = 0.45;
      targetLeftLegX = -0.25;
      targetRightLegX = 0.35;
    } else if (anim === 'shield' || anim === 'parry' || anim === 'aegis') {
      targetX = rig.baseX - 0.14;
      targetShieldOpacity = anim === 'aegis' ? 0.58 : 0.44;
      targetLeftLegX = -0.22;
      targetRightLegX = 0.28;
      if (style === 'duelist') {
        targetTorsoX = -0.06;
        targetRightArmX = -1.15;
        targetLeftArmX = -1.15;
        targetRightArmZ = 0.62;
        targetLeftArmZ = -0.62;
      } else if (style === 'monk') {
        targetTorsoX = -0.05;
        targetRightArmX = -1.1;
        targetLeftArmX = -0.9;
        targetWeaponSpinZ = elapsed * 14;
      } else if (style === 'champion') {
        targetTorsoX = 0.08;
        targetRightArmX = -0.85;
        targetLeftArmX = -0.85;
      } else {
        targetTorsoX = anim === 'parry' ? 0.12 : -0.06;
        targetLeftArmX = -1.32;
        targetLeftArmZ = 0.35;
        targetRightArmX = anim === 'parry' ? -1.45 : -0.68;
      }
    } else if (anim === 'heal') {
      targetY = 0.14 + Math.sin(elapsed * 6) * 0.05;
      targetLeftArmX = -1.15;
      targetRightArmX = -1.15;
    } else if (anim === 'ko') {
      // Topple onto the dais surface cleanly without clipping torso under y = 0
      targetRotZ = Math.PI * 0.45;
      targetY = 0.36;
      targetRightArmX = -0.9;
      targetLeftArmX = -0.6;
      targetLeftLegX = 0.18;
      targetRightLegX = -0.14;
    } else if (anim === 'victory') {
      targetRightArmX = -2.35;
      if (style === 'duelist') targetLeftArmX = -2.2;
      targetY = Math.abs(Math.sin(elapsed * 3.5)) * 0.09;
    }

    const k = 12;
    rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, k, dt);
    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, targetY + (anim === 'idle' ? idleBob : 0), k, dt);
    rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, targetRootRotY, 14, dt);
    rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, targetRotZ, 8, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, targetTorsoY, k, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, k + 4, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, k + 4, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, k + 2, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, k + 2, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, 14, dt);

    if (style === 'monk' && (anim === 'shield' || anim === 'parry' || anim === 'aegis')) {
      rig.weaponPivot.rotation.z = targetWeaponSpinZ;
    } else {
      rig.weaponPivot.rotation.z = THREE.MathUtils.damp(rig.weaponPivot.rotation.z, targetWeaponSpinZ, 12, dt);
    }

    if (rig.wingLeft && rig.wingRight) {
      const wingSpread = anim === 'shield' || anim === 'aegis' ? 0.55 : -0.18 + Math.sin(elapsed * 3.4) * 0.1;
      rig.wingLeft.rotation.y = THREE.MathUtils.damp(rig.wingLeft.rotation.y, wingSpread, 10, dt);
      rig.wingRight.rotation.y = THREE.MathUtils.damp(rig.wingRight.rotation.y, -wingSpread, 10, dt);
    }

    const shieldMat = rig.shieldMesh.material as THREE.MeshStandardMaterial;
    shieldMat.opacity = THREE.MathUtils.damp(shieldMat.opacity, targetShieldOpacity, 10, dt);
    rig.auraRing.rotation.z += dt * 0.9;

    // Grounded contact shadow follows X/Z and shrinks softly during aerial leaps
    rig.shadowDisc.position.set(rig.root.position.x, 0.015, rig.root.position.z);
    const heightScale = Math.max(0.42, 1 - Math.max(0, rig.root.position.y) * 0.28);
    rig.shadowDisc.scale.set(anim === 'ko' ? 1.45 : heightScale, anim === 'ko' ? 1.15 : heightScale, 1);
    (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.44 * heightScale;
  };

  const animateDragonBoss = (rig: ArticulatedRig, anim: FighterAnimState, animT: number, dt: number) => {
    const flap = Math.sin(elapsed * 3.1);
    let targetX = rig.baseX;
    let targetY = Math.sin(elapsed * 2.2) * 0.04;
    let targetTorsoX = 0.05;
    let targetNeckX = -0.05 + Math.sin(elapsed * 2.2) * 0.05;
    let targetJawX = 0.08 + Math.max(0, Math.sin(elapsed * 2.4)) * 0.06;
    let targetMouthOpacity = 0.2;
    let targetWingSweepY = 0.58; // Positive on wingRight sweeps back (-Z), negative on wingLeft sweeps back
    let targetWingFlapZ = flap * 0.28 + 0.15;
    let targetOuterFoldY = 0.18;
    let targetForearmX = -0.25;
    let targetShieldOpacity = 0;
    let targetRotZ = 0;
    let targetTailYaw = Math.sin(elapsed * 2.4) * 0.22;

    if (anim === 'lunge' || anim === 'special') {
      // Ignathar rears up, opens jaw wide, spreads wings, and breathes 3D fire jet!
      const windup = Math.min(1, animT / 0.18);
      targetX = rig.baseX - 0.35 * windup;
      targetY = 0.22 * windup;
      targetTorsoX = animT < 0.14 ? -0.28 : 0.14;
      targetNeckX = animT < 0.14 ? -0.35 : 0.28;
      targetJawX = 0.68; // Wide open dragon jaw
      targetMouthOpacity = 0.95;
      targetWingSweepY = 0.85; // Spread wings majestically wide back while blasting fire
      targetWingFlapZ = 0.45 + Math.sin(elapsed * 8) * 0.15;
      targetForearmX = -0.85;

      if (animT >= 0.06 && animT <= 0.46) {
        breathEmitAccum += dt;
        const interval = isSoftwareGl ? 0.055 : 0.028;
        while (breathEmitAccum >= interval) {
          breathEmitAccum -= interval;
          spawnBreathPuff();
          if (!isSoftwareGl) spawnBreathPuff();
        }
        fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 4.5, 18, dt);
        fireLight.position.set(0.15, 1.35, 0.4);
      } else {
        fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 0, 12, dt);
      }
    } else if (anim === 'shield') {
      // Ignathar folds and wraps BOTH massive wings forward over its torso & head to cover itself!
      targetX = rig.baseX + 0.12;
      targetY = -0.06;
      targetTorsoX = 0.16;
      targetNeckX = 0.36; // Tucks head down behind wing shield
      targetJawX = 0.02;
      targetWingSweepY = -1.24; // Sweeps wingRight (+X) forward toward +Z, wingLeft (-X) forward toward +Z!
      targetWingFlapZ = -0.14;
      targetOuterFoldY = -0.68; // Wraps wing tips inward across chest
      targetForearmX = -1.1;
      targetShieldOpacity = 0.28;
      targetTailYaw = 0.65; // Tail curls round side
      fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 0, 12, dt);
    } else if (anim === 'hurt') {
      targetX = rig.baseX + 0.55;
      targetTorsoX = -0.26;
      targetNeckX = -0.35;
      targetJawX = 0.45;
      targetWingSweepY = 0.9;
      targetWingFlapZ = 0.55;
      fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 0, 12, dt);
    } else if (anim === 'ko') {
      targetRotZ = -Math.PI * 0.42;
      targetY = 0.34;
      targetJawX = 0.3;
      targetWingSweepY = 0.15;
      targetWingFlapZ = -0.35;
      fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 0, 12, dt);
    } else {
      fireLight.intensity = THREE.MathUtils.damp(fireLight.intensity, 0, 12, dt);
    }

    const k = 11;
    rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, k, dt);
    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, targetY, k, dt);
    rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, targetRotZ, 8, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, k, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetForearmX, k, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetForearmX, k, dt);

    if (rig.neck) {
      rig.neck.rotation.x = THREE.MathUtils.damp(rig.neck.rotation.x, targetNeckX, k, dt);
    }
    if (rig.jaw) {
      rig.jaw.rotation.x = THREE.MathUtils.damp(rig.jaw.rotation.x, targetJawX, 16, dt);
    }
    if (rig.mouthGlow) {
      const mMat = rig.mouthGlow.material as THREE.MeshBasicMaterial;
      mMat.opacity = THREE.MathUtils.damp(mMat.opacity, targetMouthOpacity, 14, dt);
    }
    if (rig.wingRight && rig.wingLeft) {
      rig.wingRight.rotation.y = THREE.MathUtils.damp(rig.wingRight.rotation.y, targetWingSweepY, 10, dt);
      rig.wingLeft.rotation.y = THREE.MathUtils.damp(rig.wingLeft.rotation.y, -targetWingSweepY, 10, dt);
      rig.wingRight.rotation.z = THREE.MathUtils.damp(rig.wingRight.rotation.z, targetWingFlapZ, 10, dt);
      rig.wingLeft.rotation.z = THREE.MathUtils.damp(rig.wingLeft.rotation.z, -targetWingFlapZ, 10, dt);
    }
    if (rig.wingRightOuter && rig.wingLeftOuter) {
      rig.wingRightOuter.rotation.y = THREE.MathUtils.damp(rig.wingRightOuter.rotation.y, targetOuterFoldY, 10, dt);
      rig.wingLeftOuter.rotation.y = THREE.MathUtils.damp(rig.wingLeftOuter.rotation.y, -targetOuterFoldY, 10, dt);
    }
    if (rig.tail1 && rig.tail2 && rig.tail3) {
      rig.tail1.rotation.y = THREE.MathUtils.damp(rig.tail1.rotation.y, targetTailYaw, 8, dt);
      rig.tail2.rotation.y = THREE.MathUtils.damp(rig.tail2.rotation.y, targetTailYaw * 1.15, 8, dt);
      rig.tail3.rotation.y = THREE.MathUtils.damp(rig.tail3.rotation.y, targetTailYaw * 1.3, 8, dt);
    }

    const shieldMat = rig.shieldMesh.material as THREE.MeshStandardMaterial;
    shieldMat.opacity = THREE.MathUtils.damp(shieldMat.opacity, targetShieldOpacity, 10, dt);
    rig.auraRing.rotation.z -= dt * 0.9;

    rig.shadowDisc.position.set(rig.root.position.x, 0.015, rig.root.position.z);
    const heightScale = Math.max(0.42, 1 - Math.max(0, rig.root.position.y) * 0.24);
    rig.shadowDisc.scale.set(anim === 'ko' ? 1.38 : heightScale, anim === 'ko' ? 1.15 : heightScale, 1);
    (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.48 * heightScale;
  };

  const animateBoss = (rig: ArticulatedRig, anim: FighterAnimState, animT: number, dt: number) => {
    if (rig.bossElement === 'fire') {
      animateDragonBoss(rig, anim, animT, dt);
      return;
    }

    const el = rig.bossElement ?? 'earth';
    const floatOffset = el === 'astral' ? 0.24 + Math.sin(elapsed * 2.6) * 0.12 : Math.sin(elapsed * 2.8 + 1.4) * 0.04;
    let targetX = rig.baseX;
    let targetY = floatOffset;
    let targetRootRotY = -Math.PI * 0.5;
    let targetTorsoX = 0.06;
    let targetRightArmX = -0.35 + Math.sin(elapsed * 2.8 + 1.4) * 0.08;
    let targetRightArmZ = 0;
    let targetLeftArmX = -0.45;
    let targetLeftArmZ = 0;
    let targetShieldOpacity = 0;
    let targetRotZ = 0;
    let targetVortexOpacity = 0;

    let targetLeftLegX = Math.sin(elapsed * 2.8) * 0.04;
    let targetRightLegX = -Math.sin(elapsed * 2.8) * 0.04;

    if (anim === 'lunge' || anim === 'special') {
      const swing = Math.min(1, animT / 0.28);
      const stride = Math.sin(swing * Math.PI * 3.0);
      targetLeftLegX = -0.46 * Math.sin(swing * Math.PI) + stride * 0.35;
      targetRightLegX = 0.42 * Math.sin(swing * Math.PI) - stride * 0.35;
      if (el === 'earth') {
        targetX = rig.baseX - 1.55 * Math.sin(swing * Math.PI * 0.8);
        targetY = Math.sin(swing * Math.PI) * 0.72;
        targetTorsoX = swing < 0.4 ? -0.15 : 0.48;
        targetRightArmX = swing < 0.4 ? -2.4 : -2.4 + ((swing - 0.4) / 0.6) * 2.75;
        targetLeftArmX = targetRightArmX;
        if (!bossFxFiredThisAnim && animT >= 0.18) {
          bossFxFiredThisAnim = true;
          spawnShockwave(heroRig.root.position.x + 0.5, '#67a65c', 2.8, 0.44);
          fovKick = Math.max(fovKick, 3.8);
        }
      } else if (el === 'astral') {
        targetX = rig.baseX - 0.25;
        targetY = 0.58;
        targetTorsoX = 0.12;
        targetRightArmX = -1.45;
        targetLeftArmX = -1.45;
        if (!bossFxFiredThisAnim && animT >= 0.12) {
          bossFxFiredThisAnim = true;
          spawnBeam(rig.root.position.x - 0.5, 1.85, heroRig.root.position.x, 1.18, '#4f88d6');
          spawnShockwave(heroRig.root.position.x, '#93c5fd', 2.1, 0.36);
          fovKick = Math.max(fovKick, 3.2);
        }
      } else if (el === 'storm') {
        targetX = rig.baseX - 2.15 * Math.sin(swing * Math.PI * 0.75);
        targetY = Math.sin(swing * Math.PI) * 0.38;
        targetRootRotY = -Math.PI * 0.5 - swing * Math.PI * 2;
        targetTorsoX = 0.25;
        targetRightArmX = -1.35;
        targetRightArmZ = -0.75;
        targetVortexOpacity = 0.75;
        if (!bossFxFiredThisAnim && animT >= 0.16) {
          bossFxFiredThisAnim = true;
          spawnSlashArc(heroRig.root.position.x + 0.3, 1.25, '#38bdf8', 1.45, -1);
          spawnShockwave(heroRig.root.position.x + 0.2, '#38bdf8', 2.7, 0.4);
          fovKick = Math.max(fovKick, 3.6);
        }
      } else {
        targetX = rig.baseX - 1.45 * Math.sin(swing * Math.PI * 0.75);
        targetY = 0.65 * Math.sin(swing * Math.PI);
        targetTorsoX = swing < 0.45 ? -0.18 : 0.42;
        targetRightArmX = swing < 0.45 ? -2.45 : -2.45 + ((swing - 0.45) / 0.55) * 2.95;
        if (!bossFxFiredThisAnim && animT >= 0.18) {
          bossFxFiredThisAnim = true;
          spawnSlashArc(heroRig.root.position.x + 0.2, 1.35, '#a855f7', 1.6, -1);
          spawnBeam(heroRig.root.position.x, 3.8, heroRig.root.position.x, 0.05, '#a855f7');
          spawnShockwave(heroRig.root.position.x, '#a855f7', 2.9, 0.45);
          fovKick = Math.max(fovKick, 4.5);
        }
      }
    } else if (anim === 'hurt') {
      targetX = rig.baseX + 0.55;
      targetTorsoX = -0.32;
      targetRightArmX = 0.45;
      targetLeftArmX = 0.45;
      targetLeftLegX = -0.22;
      targetRightLegX = 0.28;
    } else if (anim === 'shield') {
      targetX = rig.baseX + 0.15;
      targetShieldOpacity = 0.46;
      targetLeftLegX = 0.24;
      targetRightLegX = -0.24;
      if (el === 'earth') {
        targetLeftArmX = -1.25;
        targetRightArmX = -1.25;
        targetLeftArmZ = 0.52;
        targetRightArmZ = -0.52;
      } else if (el === 'storm') {
        targetRightArmX = -1.2;
        targetLeftArmX = -0.85;
        targetVortexOpacity = 0.82;
      } else if (el === 'obsidian') {
        targetLeftArmX = -1.1;
        targetRightArmX = -1.1;
        targetShieldOpacity = 0.54;
      } else {
        targetLeftArmX = -1.2;
        targetRightArmX = -1.2;
      }
    } else if (anim === 'ko') {
      targetRotZ = -Math.PI * 0.44;
      targetY = 0.42;
      targetLeftLegX = 0.16;
      targetRightLegX = -0.14;
    }

    const k = 12;
    rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, k, dt);
    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, targetY, k, dt);
    rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, targetRootRotY, 14, dt);
    rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, targetRotZ, 8, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, k, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, k + 4, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, k + 4, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, k + 2, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, k + 2, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, 14, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, 14, dt);

    if (rig.haloOuter && rig.haloInner) {
      const spinMul = anim === 'shield' ? 5.2 : anim === 'lunge' ? 3.5 : 1.0;
      rig.haloOuter.rotation.z += dt * 0.9 * spinMul;
      rig.haloInner.rotation.x += dt * 1.3 * spinMul;
      rig.haloInner.rotation.y += dt * 0.8 * spinMul;
    }
    if (rig.monoliths) {
      rig.monoliths.rotation.y += dt * (anim === 'shield' ? 3.8 : 0.75);
      const liftY = anim === 'shield' ? 0.82 : 0.35;
      rig.monoliths.position.y = THREE.MathUtils.damp(rig.monoliths.position.y, liftY, 10, dt);
    }
    if (rig.stormVortex) {
      rig.stormVortex.rotation.z += dt * 10;
      const vMat = rig.stormVortex.material as THREE.MeshBasicMaterial;
      vMat.opacity = THREE.MathUtils.damp(vMat.opacity, targetVortexOpacity, 12, dt);
    }
    if (rig.capeLeft && rig.capeRight) {
      const capeAngle = anim === 'shield' ? -1.05 : 0.25 + Math.sin(elapsed * 2) * 0.08;
      rig.capeRight.rotation.y = THREE.MathUtils.damp(rig.capeRight.rotation.y, capeAngle, 10, dt);
      rig.capeLeft.rotation.y = THREE.MathUtils.damp(rig.capeLeft.rotation.y, -capeAngle, 10, dt);
    }

    const shieldMat = rig.shieldMesh.material as THREE.MeshStandardMaterial;
    shieldMat.opacity = THREE.MathUtils.damp(shieldMat.opacity, targetShieldOpacity, 10, dt);
    rig.auraRing.rotation.z -= dt * 0.9;

    rig.shadowDisc.position.set(rig.root.position.x, 0.015, rig.root.position.z);
    const heightScale = Math.max(0.42, 1 - Math.max(0, rig.root.position.y) * 0.24);
    rig.shadowDisc.scale.set(anim === 'ko' ? 1.4 : heightScale, anim === 'ko' ? 1.15 : heightScale, 1);
    (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = 0.46 * heightScale;
  };

  const tick = () => {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;
    heroAnimTimer += dt;
    bossAnimTimer += dt;

    animateHero(heroRig, heroAnim, heroAnimTimer, dt);
    animateBoss(bossRig, bossAnim, bossAnimTimer, dt);

    for (let i = 0; i < torchFlames.length; i++) {
      const f = torchFlames[i];
      f.rotation.y += dt * 2.2;
      f.scale.setScalar(0.9 + Math.sin(elapsed * 7 + i) * 0.14);
    }

    // Update Dragon Breath fire particles
    for (let i = breathParticles.length - 1; i >= 0; i--) {
      const bp = breathParticles[i];
      bp.life += dt;
      if (bp.life >= bp.maxLife) {
        scene.remove(bp.mesh);
        (bp.mesh.material as THREE.Material).dispose();
        breathParticles.splice(i, 1);
        continue;
      }
      const p = bp.life / bp.maxLife;
      bp.mesh.position.addScaledVector(bp.vel, dt);
      bp.vel.y += 1.4 * dt; // Slight fiery rise
      bp.mesh.scale.setScalar(bp.baseScale * (0.45 + p * 1.45));
      (bp.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92 * (1 - p);
    }

    // Update 3D shockwave rings
    for (let i = ringWaves.length - 1; i >= 0; i--) {
      const rw = ringWaves[i];
      rw.life += dt;
      if (rw.life >= rw.maxLife) {
        scene.remove(rw.mesh);
        (rw.mesh.material as THREE.Material).dispose();
        ringWaves.splice(i, 1);
        continue;
      }
      const p = rw.life / rw.maxLife;
      rw.mesh.scale.setScalar(0.4 + p * rw.maxScale);
      (rw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - p);
    }

    // Update 3D laser/verdict beams
    for (let i = beamFXs.length - 1; i >= 0; i--) {
      const bm = beamFXs[i];
      bm.life += dt;
      if (bm.life >= bm.maxLife) {
        scene.remove(bm.group);
        disposeObjectTree(bm.group);
        beamFXs.splice(i, 1);
        continue;
      }
      const p = bm.life / bm.maxLife;
      bm.coreMat.opacity = 0.95 * (1 - p);
      bm.haloMat.opacity = 0.65 * (1 - p);
      bm.group.scale.x = 1 - p * 0.45;
      bm.group.scale.z = 1 - p * 0.45;
    }

    // Update 3D crescent weapon slash arcs
    for (let i = slashArcs.length - 1; i >= 0; i--) {
      const sa = slashArcs[i];
      sa.life += dt;
      if (sa.life >= sa.maxLife) {
        scene.remove(sa.mesh);
        sa.mat.dispose();
        slashArcs.splice(i, 1);
        continue;
      }
      const p = sa.life / sa.maxLife;
      sa.mesh.rotation.z += dt * 11 * sa.spinDir;
      sa.mesh.scale.setScalar(sa.baseScale * (0.75 + p * 0.72));
      sa.mat.opacity = 0.9 * (1 - p);
    }

    // Update 3D impact sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        sparks.splice(i, 1);
        continue;
      }
      sp.vel.y -= 9.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      const t = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(Math.max(0.05, t));
    }

    const isCompactViewport = container.clientHeight > 0 && container.clientHeight < 290;
    const zPhoneOffset = isCompactViewport ? 0.95 : 0;

    // Tekken dynamic camera tracking + FOV kick
    if (heroAnim === 'lunge' || heroAnim === 'special' || heroAnim === 'cleave' || heroAnim === 'finisher') {
      camTargetX = 0.55;
      camTargetZ = (heroAnim === 'special' || heroAnim === 'finisher' ? 5.65 : 6.15) + zPhoneOffset;
    } else if (bossAnim === 'lunge' || bossAnim === 'special') {
      camTargetX = -0.35;
      camTargetZ = (bossRig.bossElement === 'fire' ? 6.45 : 6.1) + zPhoneOffset;
    } else if (heroAnim === 'ko' || bossAnim === 'ko') {
      camTargetX = bossAnim === 'ko' ? 1.1 : -1.1;
      camTargetZ = 5.8 + zPhoneOffset;
    } else {
      camTargetX = Math.sin(elapsed * 0.45) * 0.18;
      camTargetZ = 7.05 + zPhoneOffset;
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetX, 5.5, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetZ, 5.5, dt);
    if (fovKick > 0.05 || Math.abs(camera.fov - 42) > 0.05) {
      fovKick = THREE.MathUtils.damp(fovKick, 0, 10, dt);
      camera.fov = 42 - fovKick;
      camera.updateProjectionMatrix();
    }

    const baseCamY = isCompactViewport ? 2.35 : 2.55;
    if (shakeAmount > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shakeAmount;
      camera.position.y = baseCamY + (Math.random() - 0.5) * shakeAmount * 0.7;
      shakeAmount = THREE.MathUtils.damp(shakeAmount, 0, 14, dt);
    } else {
      camera.position.y = THREE.MathUtils.damp(camera.position.y, baseCamY, 6, dt);
    }
    _tmpVec.set(camTargetX * 0.45, isCompactViewport ? 1.14 : 1.32, 0);
    camera.lookAt(_tmpVec);

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  renderer.render(scene, camera);

  if (isSoftwareGl) {
    afterDraw(tick);
  } else {
    frameId = requestAnimationFrame(tick);
  }

  return {
    setFighters(hero: HeroConfig, boss: BossConfig) {
      scene.remove(heroRig.root, heroRig.shadowDisc, bossRig.root, bossRig.shadowDisc);
      disposeObjectTree(heroRig.root, sharedGeos);
      disposeObjectTree(heroRig.shadowDisc, sharedGeos);
      disposeObjectTree(bossRig.root, sharedGeos);
      disposeObjectTree(bossRig.shadowDisc, sharedGeos);
      heroRig = buildHeroRig(hero);
      bossRig = buildBossRig(boss);
      scene.add(heroRig.root, heroRig.shadowDisc, bossRig.root, bossRig.shadowDisc);
    },
    setHeroAnim(anim: FighterAnimState) {
      if (heroAnim !== anim) {
        heroAnim = anim;
        heroAnimTimer = 0;
        heroFxFiredThisAnim = false;
      }
    },
    setBossAnim(anim: FighterAnimState) {
      if (bossAnim !== anim) {
        bossAnim = anim;
        bossAnimTimer = 0;
        bossFxFiredThisAnim = false;
        breathEmitAccum = 0;
      }
    },
    spawnSparks(side: 'hero' | 'boss', colorHex: string, count = 22) {
      const originX = side === 'boss' ? bossRig.root.position.x : heroRig.root.position.x;
      const cap = isSoftwareGl ? 24 : 48;
      for (let i = 0; i < count; i++) {
        if (sparks.length >= cap) {
          const oldest = sparks.shift();
          if (oldest) {
            scene.remove(oldest.mesh);
            (oldest.mesh.material as THREE.Material).dispose();
          }
        }
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex) });
        const mesh = new THREE.Mesh(sparkGeo, mat);
        mesh.position.set(
          originX + (Math.random() - 0.5) * 0.5,
          1.25 + (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 0.5
        );
        scene.add(mesh);
        sparks.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 5.2,
            1.5 + Math.random() * 4.2,
            (Math.random() - 0.5) * 4.2
          ),
          life: 0,
          maxLife: 0.42 + Math.random() * 0.3,
        });
      }
      fovKick = Math.max(fovKick, 2.2);
    },
    triggerShake(amount: number) {
      shakeAmount = Math.max(shakeAmount, amount);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);

      for (const sp of sparks) {
        scene.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
      }
      for (const bp of breathParticles) {
        scene.remove(bp.mesh);
        (bp.mesh.material as THREE.Material).dispose();
      }
      for (const rw of ringWaves) {
        scene.remove(rw.mesh);
        (rw.mesh.material as THREE.Material).dispose();
      }
      for (const sa of slashArcs) {
        scene.remove(sa.mesh);
        sa.mat.dispose();
      }
      for (const bm of beamFXs) {
        scene.remove(bm.group);
        disposeObjectTree(bm.group);
      }

      disposeObjectTree(heroRig.root, sharedGeos);
      disposeObjectTree(heroRig.shadowDisc, sharedGeos);
      disposeObjectTree(bossRig.root, sharedGeos);
      disposeObjectTree(bossRig.shadowDisc, sharedGeos);
      disposeObjectTree(parapetGroup);
      envTex.dispose();
      floorTex.dispose();
      stageGeo.dispose();
      stageMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
      brazierGeo.dispose();
      brazierMat.dispose();
      emberCoreMat.dispose();
      flameGeo.dispose();
      flameMat.dispose();
      parapetGeo.dispose();
      sparkGeo.dispose();
      breathGeo.dispose();
      waveGeo.dispose();
      slashGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
