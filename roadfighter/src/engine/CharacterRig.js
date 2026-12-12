import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const gltfLoader = new GLTFLoader();

// 표준 휴머노이드 본 패턴 매칭 (Mixamo, ReadyPlayerMe, VRM, Blender, 임시 캐릭터)
const BONE_PATTERNS = {
  hips: /(hips|pelvis|root_?hip|j_bip_c_hips)/i,
  spine: /(spine1?$|spine_?01|torso|j_bip_c_spine)/i,
  chest: /(spine2|chest|upper_?chest|j_bip_c_chest|j_bip_c_upperchest)/i,
  neck: /(neck|j_bip_c_neck)/i,
  head: /(^head$|head_?0|mixamorig.*head$|j_bip_c_head)/i,

  leftArm: /(left.*(upper_?arm|arm)$|upper_?arm[\._]l|l_?upperarm|arm[\._]l|j_bip_l_upperarm)/i,
  leftForeArm: /(left.*(fore_?arm|lower_?arm)|fore_?arm[\._]l|lower_?arm[\._]l|l_?forearm|j_bip_l_lowerarm)/i,
  leftHand: /(left.*hand|hand[\._]l|j_bip_l_hand)/i,

  rightArm: /(right.*(upper_?arm|arm)$|upper_?arm[\._]r|r_?upperarm|arm[\._]r|j_bip_r_upperarm)/i,
  rightForeArm: /(right.*(fore_?arm|lower_?arm)|fore_?arm[\._]r|lower_?arm[\._]r|r_?forearm|j_bip_r_lowerarm)/i,
  rightHand: /(right.*hand|hand[\._]r|j_bip_r_hand)/i,

  leftUpLeg: /(left.*(up_?leg|thigh|upper_?leg)|thigh[\._]l|up_?leg[\._]l|j_bip_l_upperleg)/i,
  leftLeg: /(left.*(?<!up)(?<!upper_)leg$|left.*(shin|calf|lower_?leg)|shin[\._]l|calf[\._]l|leg[\._]l|j_bip_l_lowerleg)/i,
  leftFoot: /(left.*foot|foot[\._]l|j_bip_l_foot)/i,

  rightUpLeg: /(right.*(up_?leg|thigh|upper_?leg)|thigh[\._]r|up_?leg[\._]r|j_bip_r_upperleg)/i,
  rightLeg: /(right.*(?<!up)(?<!upper_)leg$|right.*(shin|calf|lower_?leg)|shin[\._]r|calf[\._]r|leg[\._]r|j_bip_r_lowerleg)/i,
  rightFoot: /(right.*foot|foot[\._]r|j_bip_r_foot)/i,
};

export const HERO_DEFAULT_PALETTE = {
  skin: 0xf4c7a1,
  hair: 0x261a12,
  headband: 0xe63946,
  jacket: 0x1d4ed8,
  shirt: 0xf8fafc,
  pants: 0x1e293b,
  shoes: 0x0f172a,
  gloves: 0xb91c1c,
  accent: 0x38bdf8,
};

function createMat(color, roughness = 0.65, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

// ==================== 보간 & 키프레임 유틸리티 ====================

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutQuad(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function lerpVec3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/**
 * 3단계 키프레임(예비동작 -> 임팩트 스냅 -> 홀드 -> 복귀) 보간기
 * frames: [{ t: 0..1, ease?: 'snap'|'smooth', pose: {...} }, ...]
 */
function samplePoseTrack(frames, p) {
  const clamped = Math.max(0, Math.min(1, p));
  let idx = 0;
  for (let i = 0; i < frames.length - 1; i++) {
    if (clamped >= frames[i].t) idx = i;
  }
  const fA = frames[idx];
  const fB = frames[Math.min(frames.length - 1, idx + 1)];
  const span = Math.max(0.0001, fB.t - fA.t);
  let alpha = Math.max(0, Math.min(1, (clamped - fA.t) / span));
  if (fB.ease === 'snap') alpha = easeOutCubic(alpha);
  else alpha = easeInOutQuad(alpha);

  const out = {};
  const keys = new Set([...Object.keys(fA.pose), ...Object.keys(fB.pose)]);
  for (const k of keys) {
    const va = fA.pose[k];
    const vb = fB.pose[k];
    if (va === undefined) out[k] = vb;
    else if (vb === undefined) out[k] = va;
    else if (Array.isArray(va) && Array.isArray(vb)) out[k] = lerpVec3(va, vb, alpha);
    else if (typeof va === 'number' && typeof vb === 'number') out[k] = lerpNum(va, vb, alpha);
    else out[k] = vb;
  }
  return out;
}

// ==================== 임시 3D 리깅 휴머노이드 캐릭터 빌더 ====================

export function buildProceduralHumanoid(palette = HERO_DEFAULT_PALETTE, options = {}) {
  const { isBoss = false, scale = 1.0, style = 'default' } = options;
  const root = new THREE.Group();
  root.name = 'ProceduralFighterRoot';

  const skinMat = createMat(palette.skin, 0.55, 0.04);
  const hairMat = createMat(palette.hair, 0.8, 0.05);
  const bandMat = createMat(palette.headband, 0.45, 0.1, palette.headband, 0.15);
  const jacketMat = createMat(palette.jacket, 0.55, 0.12);
  const shirtMat = createMat(palette.shirt, 0.72, 0.04);
  const pantsMat = createMat(palette.pants, 0.78, 0.05);
  const shoesMat = createMat(palette.shoes, 0.5, 0.15);
  const gloveMat = createMat(palette.gloves, 0.4, 0.18);
  const beltMat = createMat(0x16161d, 0.45, 0.25);
  const buckleMat = createMat(palette.accent || 0xfacc15, 0.25, 0.75, palette.accent || 0xfacc15, 0.15);
  const eyeMat = createMat(0x111111, 0.2, 0.1);

  const isChubby = style === 'chubby';
  const isMuscular = style === 'muscular';
  const shoulderWidth = isBoss ? 0.34 : isMuscular ? 0.33 : isChubby ? 0.31 : 0.255;
  const chestW = isBoss ? 0.54 : isMuscular ? 0.52 : isChubby ? 0.54 : 0.42;
  const limbThick = isBoss ? 1.24 : isMuscular ? 1.28 : isChubby ? 1.22 : 1.0;

  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.94, 0);
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    new THREE.BoxGeometry(chestW * (isChubby ? 0.98 : 0.84), 0.18, 0.24 * limbThick * (isChubby ? 1.25 : 1)),
    pantsMat
  );
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  hips.add(pelvisMesh);

  if (isChubby) {
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), shirtMat);
    belly.scale.set(1.1, 0.95, 0.92);
    belly.position.set(0, 0.17, 0.11);
    belly.castShadow = true;
    hips.add(belly);
  }

  if (['jenny_white', 'santa_hat', 'school_ribbon', 'maid_headband'].includes(style)) {
    const skirtColor = style === 'school_ribbon' ? 0x1e293b : style === 'maid_headband' ? 0x111827 : palette.jacket;
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(chestW * 0.44, chestW * 0.62, 0.28, 12),
      createMat(skirtColor, 0.65, 0.06)
    );
    skirt.position.set(0, -0.05, 0);
    skirt.castShadow = true;
    hips.add(skirt);
    if (style === 'maid_headband' || style === 'santa_hat') {
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(chestW * 0.59, chestW * 0.63, 0.06, 12), createMat(0xffffff, 0.7, 0.05));
      trim.position.set(0, -0.17, 0);
      hips.add(trim);
    }
  }

  const beltMesh = new THREE.Mesh(new THREE.BoxGeometry(chestW * 0.88, 0.065, 0.26 * limbThick), beltMat);
  beltMesh.position.y = 0.075;
  hips.add(beltMesh);

  const buckleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.04), buckleMat);
  buckleMesh.position.set(0, 0.075, 0.13 * limbThick);
  hips.add(buckleMesh);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.11, 0);
  hips.add(spine);

  const abdomenMesh = new THREE.Mesh(new THREE.BoxGeometry(chestW * 0.8, 0.22, 0.22 * limbThick), shirtMat);
  abdomenMesh.position.y = 0.11;
  abdomenMesh.castShadow = true;
  spine.add(abdomenMesh);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.22, 0);
  spine.add(chest);

  const chestMesh = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.34, 0.27 * limbThick), jacketMat);
  chestMesh.position.y = 0.17;
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  chest.add(chestMesh);

  const chestFront = new THREE.Mesh(new THREE.BoxGeometry(chestW * 0.36, 0.31, 0.285 * limbThick), shirtMat);
  chestFront.position.y = 0.16;
  chest.add(chestFront);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(chestW * 0.62, 0.08, 0.25 * limbThick), jacketMat);
  collar.position.set(0, 0.35, -0.02);
  chest.add(collar);

  if (style === 'hardhat') {
    const stripeMat = createMat(0xfde047, 0.3, 0.2, 0xfacc15, 0.45);
    [-0.12, 0.12].forEach((sx) => {
      const vStripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.29 * limbThick), stripeMat);
      vStripe.position.set(sx, 0.17, 0);
      chest.add(vStripe);
    });
    const hStripe = new THREE.Mesh(new THREE.BoxGeometry(chestW * 1.02, 0.045, 0.295 * limbThick), stripeMat);
    hStripe.position.set(0, 0.08, 0);
    chest.add(hStripe);
  } else if (['shades', 'crown', 'dandy_shades', 'kkondae_suit'].includes(style)) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.03), buckleMat);
    tie.position.set(0, 0.17, 0.15 * limbThick);
    chest.add(tie);
  } else if (style === 'school_ribbon') {
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), createMat(0xef4444, 0.45, 0.1));
    ribbon.position.set(0, 0.26, 0.15);
    chest.add(ribbon);
  } else if (style === 'maid_headband') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.04), createMat(0xffffff, 0.7, 0.05));
    apron.position.set(0, 0.15, 0.145);
    chest.add(apron);
  } else if (style === 'santa_hat') {
    const fur = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.04), createMat(0xffffff, 0.85, 0.02));
    fur.position.set(0, 0.17, 0.145);
    chest.add(fur);
  } else if (style === 'nerd_glasses') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.16), createMat(0x1e3a8a, 0.75, 0.08));
    pack.position.set(0, 0.16, -0.2);
    pack.castShadow = true;
    chest.add(pack);
  } else if (style === 'cyber_visor') {
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.04),
      createMat(palette.accent || 0x22d3ee, 0.2, 0.4, palette.accent || 0x22d3ee, 1.1)
    );
    core.position.set(0, 0.2, 0.145 * limbThick);
    chest.add(core);
  }

  if (isBoss || ['captain_hat', 'samurai_horn', 'gas_mask'].includes(style)) {
    [-1, 1].forEach((side) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.24), buckleMat);
      pad.position.set(side * (shoulderWidth + 0.02), 0.34, 0);
      pad.castShadow = true;
      chest.add(pad);
    });
  }

  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.36, 0);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), skinMat);
  neckMesh.position.y = 0.04;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.09, 0);
  neck.add(head);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  headMesh.position.y = 0.13;
  headMesh.castShadow = true;
  head.add(headMesh);

  if (style === 'mohawk') {
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.3), hairMat);
    crest.position.set(0, 0.31, -0.01); head.add(crest);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.04, 0.255), bandMat);
    band.position.set(0, 0.21, 0); head.add(band);
  } else if (style === 'hardhat') {
    const helmetMat = createMat(palette.headband || 0xfacc15, 0.35, 0.2, palette.headband || 0xfacc15, 0.1);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), helmetMat);
    dome.position.set(0, 0.19, 0); head.add(dome);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.34), helmetMat);
    brim.position.set(0, 0.21, 0.04); head.add(brim);
  } else if (style === 'cyber_visor') {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.11, 0.26), hairMat);
    hairTop.position.set(0, 0.25, -0.01); head.add(hairTop);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.075, 0.12), createMat(palette.headband || 0x22d3ee, 0.15, 0.6, palette.headband || 0x22d3ee, 1.25));
    visor.position.set(0, 0.15, 0.095); head.add(visor);
  } else if (style === 'beanie') {
    const beanieMat = createMat(palette.headband || 0x1d4ed8, 0.85, 0.05);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), beanieMat);
    cap.position.set(0, 0.2, -0.01); head.add(cap);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 12), beanieMat);
    cuff.position.set(0, 0.21, 0); head.add(cuff);
  } else if (style === 'captain_hat') {
    const hatMat = createMat(0x0f172a, 0.55, 0.15);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.12, 12), hatMat);
    top.position.set(0, 0.29, -0.01); head.add(top);
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), createMat(0x020617, 0.25, 0.4));
    peak.position.set(0, 0.225, 0.14); head.add(peak);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), buckleMat);
    emblem.position.set(0, 0.29, 0.17); head.add(emblem);
  } else if (style === 'shades' || style === 'crown') {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.27), hairMat);
    hairTop.position.set(0, 0.25, -0.02); head.add(hairTop);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.06, 0.06), createMat(0x09090b, 0.1, 0.9, palette.accent || 0xec4899, 0.35));
    shades.position.set(0, 0.145, 0.115); head.add(shades);
    if (style === 'crown') {
      const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.09, 8), buckleMat);
      crownBase.position.set(0, 0.33, 0); head.add(crownBase);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 5), buckleMat);
        spike.position.set(Math.cos(a) * 0.11, 0.41, Math.sin(a) * 0.11); head.add(spike);
      }
    }
  } else if (style === 'gas_mask') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.28, 0.27), createMat(0x27272a, 0.5, 0.45));
    helm.position.set(0, 0.15, 0); head.add(helm);
    const goggle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.06), createMat(palette.headband || 0xf97316, 0.15, 0.6, palette.headband || 0xf97316, 1.3));
    goggle.position.set(0, 0.17, 0.13); head.add(goggle);
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 10), createMat(0x52525b, 0.4, 0.7));
    filter.rotation.x = Math.PI / 2; filter.position.set(0, 0.07, 0.16); head.add(filter);
  } else if (style === 'biker_helmet') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), createMat(palette.headband || 0xef4444, 0.25, 0.45));
    shell.position.set(0, 0.16, 0); head.add(shell);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.13), createMat(0x09090b, 0.1, 0.9, palette.accent || 0x38bdf8, 0.45));
    visor.position.set(0, 0.16, 0.1); head.add(visor);
  } else if (style === 'bamboo_hat') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.19, 14), createMat(0xd4a359, 0.75, 0.08));
    cone.position.set(0, 0.31, 0); head.add(cone);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.26), bandMat);
    band.position.set(0, 0.21, 0); head.add(band);
  } else if (style === 'samurai_horn') {
    const kabutoMat = createMat(0x18181b, 0.35, 0.65);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), kabutoMat);
    dome.position.set(0, 0.2, 0); head.add(dome);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.24), kabutoMat);
    guard.position.set(0, 0.18, -0.04); head.add(guard);
    [-1, 1].forEach((side) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.22, 6), buckleMat);
      horn.position.set(side * 0.12, 0.34, 0.11);
      horn.rotation.z = -side * 0.45; horn.rotation.x = 0.25; head.add(horn);
    });
  } else if (style === 'shadow_mask') {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.275, 0.265), createMat(0x09090b, 0.65, 0.2));
    cowl.position.set(0, 0.145, 0); head.add(cowl);
    const eyeGlow = createMat(palette.accent || 0xef4444, 0.1, 0.5, palette.accent || 0xef4444, 1.8);
    [-0.06, 0.06].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 0.03), eyeGlow);
      eye.position.set(ex, 0.15, 0.13); head.add(eye);
    });
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.045, 0.275), bandMat);
    band.position.set(0, 0.22, 0); head.add(band);
  } else if (style === 'santa_hat') {
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.1), hairMat);
    hairBack.position.set(0, 0.14, -0.11); head.add(hairBack);
    const furRim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.17, 0.07, 12), createMat(0xffffff, 0.9, 0.02));
    furRim.position.set(0, 0.23, 0); head.add(furRim);
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 12), createMat(0xdc2626, 0.65, 0.05));
    hatCone.position.set(0, 0.37, -0.05); hatCone.rotation.x = -0.35; head.add(hatCone);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), createMat(0xffffff, 0.9, 0.02));
    pom.position.set(0, 0.49, -0.13); head.add(pom);
  } else if (style === 'school_ribbon') {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.12, 0.265), hairMat);
    hairTop.position.set(0, 0.25, -0.01); head.add(hairTop);
    const longHair = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.1), hairMat);
    longHair.position.set(0, 0.08, -0.11); head.add(longHair);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), createMat(0xef4444, 0.4, 0.1));
    pin.position.set(0.11, 0.23, 0.08); head.add(pin);
  } else if (style === 'maid_headband') {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.12, 0.265), hairMat);
    hairTop.position.set(0, 0.25, -0.01); head.add(hairTop);
    const longHair = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.3, 0.1), hairMat);
    longHair.position.set(0, 0.1, -0.11); head.add(longHair);
    const frill = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.06), createMat(0xffffff, 0.7, 0.05));
    frill.position.set(0, 0.3, 0.02); head.add(frill);
  } else if (style === 'nerd_glasses') {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.13, 0.27), hairMat);
    hairTop.position.set(0, 0.25, 0); head.add(hairTop);
    const frameMat = createMat(0x09090b, 0.3, 0.3);
    const lensMat = createMat(0xe0f2fe, 0.1, 0.5, 0x38bdf8, 0.45);
    [-0.065, 0.065].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.08, 0.03), frameMat);
      frame.position.set(gx, 0.145, 0.125); head.add(frame);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.035), lensMat);
      lens.position.set(gx, 0.145, 0.127); head.add(lens);
    });
  } else if (style === 'dandy_shades') {
    const pompadour = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.32), hairMat);
    pompadour.position.set(0, 0.28, 0.03); head.add(pompadour);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.06), createMat(0x18181b, 0.1, 0.9, 0xe879f9, 0.6));
    shades.position.set(0, 0.15, 0.12); head.add(shades);
  } else if (style === 'kkondae_suit') {
    const hairSide = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.09, 0.255), hairMat);
    hairSide.position.set(0, 0.24, -0.02); head.add(hairSide);
    const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.045, 0.04), createMat(0xfacc15, 0.2, 0.85));
    glasses.position.set(0, 0.145, 0.122); head.add(glasses);
  } else {
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), hairMat);
    hairTop.position.set(0, 0.25, -0.01); head.add(hairTop);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.17, 0.08), hairMat);
    hairBack.position.set(0, 0.16, -0.11); head.add(hairBack);
    const headband = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.055, 0.265), bandMat);
    headband.position.set(0, 0.2, 0); head.add(headband);
    const ribbonTail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.22), bandMat);
    ribbonTail.position.set(0.02, 0.18, -0.2); ribbonTail.rotation.x = -0.3; head.add(ribbonTail);
  }

  if (!['cyber_visor', 'shades', 'crown', 'gas_mask', 'biker_helmet', 'shadow_mask', 'nerd_glasses', 'dandy_shades'].includes(style)) {
    [-0.055, 0.055].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.02), eyeMat);
      eye.position.set(ex, 0.14, 0.12); head.add(eye);
    });
  }

  function buildArm(side) {
    const sx = side === 'Left' ? 1 : -1;
    const arm = new THREE.Group();
    arm.name = `${side}Arm`;
    arm.position.set(sx * shoulderWidth, 0.31, 0);
    chest.add(arm);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065 * limbThick, 0.056 * limbThick, 0.28, 8),
      isMuscular ? skinMat : jacketMat
    );
    upperArm.position.y = -0.14; upperArm.castShadow = true; arm.add(upperArm);

    const foreArm = new THREE.Group();
    foreArm.name = `${side}ForeArm`;
    foreArm.position.set(0, -0.28, 0);
    arm.add(foreArm);

    const foreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.054 * limbThick, 0.046 * limbThick, 0.25, 8), skinMat);
    foreMesh.position.y = -0.125; foreMesh.castShadow = true; foreArm.add(foreMesh);

    const hand = new THREE.Group();
    hand.name = `${side}Hand`;
    hand.position.set(0, -0.26, 0);
    foreArm.add(hand);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.105 * limbThick, 0.11 * limbThick, 0.115 * limbThick), gloveMat);
    fist.position.y = -0.04; fist.castShadow = true; hand.add(fist);
    return { arm, foreArm, hand };
  }

  function buildLeg(side) {
    const sx = side === 'Left' ? 1 : -1;
    const upLeg = new THREE.Group();
    upLeg.name = `${side}UpLeg`;
    upLeg.position.set(sx * (chestW * 0.26), -0.06, 0);
    hips.add(upLeg);

    const thighMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * limbThick, 0.072 * limbThick, 0.42, 8), pantsMat);
    thighMesh.position.y = -0.21; thighMesh.castShadow = true; upLeg.add(thighMesh);

    const leg = new THREE.Group();
    leg.name = `${side}Leg`;
    leg.position.set(0, -0.42, 0);
    upLeg.add(leg);

    const shinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * limbThick, 0.056 * limbThick, 0.39, 8), pantsMat);
    shinMesh.position.y = -0.195; shinMesh.castShadow = true; leg.add(shinMesh);

    const foot = new THREE.Group();
    foot.name = `${side}Foot`;
    foot.position.set(0, -0.4, 0);
    leg.add(foot);

    const shoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12 * limbThick, 0.09, 0.24 * limbThick), shoesMat);
    shoeMesh.position.set(0, -0.02, 0.045); shoeMesh.castShadow = true; foot.add(shoeMesh);
    return { upLeg, leg, foot };
  }

  const lArm = buildArm('Left');
  const rArm = buildArm('Right');
  const lLeg = buildLeg('Left');
  const rLeg = buildLeg('Right');
  root.scale.setScalar(scale);

  return {
    root,
    boneMap: {
      hips, spine, chest, neck, head,
      leftArm: lArm.arm, leftForeArm: lArm.foreArm, leftHand: lArm.hand,
      rightArm: rArm.arm, rightForeArm: rArm.foreArm, rightHand: rArm.hand,
      leftUpLeg: lLeg.upLeg, leftLeg: lLeg.leg, leftFoot: lLeg.foot,
      rightUpLeg: rLeg.upLeg, rightLeg: rLeg.leg, rightFoot: rLeg.foot,
    },
    isProcedural: true,
  };
}

function mapGlbBones(sceneRoot) {
  const boneMap = {};
  const allNodes = [];
  sceneRoot.traverse((obj) => { if (obj.isBone) allNodes.push(obj); });
  if (allNodes.length === 0) {
    sceneRoot.traverse((obj) => { if (obj.name) allNodes.push(obj); });
  }
  for (const [key, pattern] of Object.entries(BONE_PATTERNS)) {
    const match = allNodes.find((n) => pattern.test(n.name));
    if (match) boneMap[key] = match;
  }
  return boneMap;
}

function normalizeGlbTransform(modelRoot, targetScale = 1.0) {
  const wrapper = new THREE.Group();
  wrapper.name = 'GlbNormalizedWrapper';
  wrapper.add(modelRoot);

  modelRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelRoot);
  const size = new THREE.Vector3();
  box.getSize(size);

  const targetHeight = 1.82 * targetScale;
  const currentHeight = Math.max(size.y, 0.01);
  modelRoot.scale.multiplyScalar(targetHeight / currentHeight);
  modelRoot.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(modelRoot);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  modelRoot.position.x -= scaledCenter.x;
  modelRoot.position.z -= scaledCenter.z;
  modelRoot.position.y -= scaledBox.min.y;

  modelRoot.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
    }
  });
  return wrapper;
}

async function urlExists(url) {
  if (url.startsWith('blob:') || url.startsWith('data:')) return true;
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

function loadGltfAsync(url) {
  return new Promise((resolve, reject) => {
    gltfLoader.load(url, resolve, undefined, reject);
  });
}

// ==================== 해부학적 3D 격투 포즈 라이브러리 ====================
// 좌표계 (캐릭터 기준): +X = 캐릭터 왼쪽, +Y = 위, +Z = 정면(적 방향!)
// 모든 팔/다리 벡터는 "그 뼈가 캐릭터 공간에서 실제로 가리켜야 할 단위 방향 벡터"로 직관적으로 정의!

const BASE_GUARD_POSE = {
  // 정통 복싱/격투 가드: 몸을 살짝 측면(우측 뒤로 -0.35 rad)으로 틀고, 팔꿈치 갈비뼈 밀착, 주먹 턱/눈앞!
  spine: [0.06, -0.22, 0],
  chest: [0.04, -0.18, 0],
  head: [-0.04, 0.36, 0],
  lArm: [0.24, -0.78, 0.58],   // 왼팔꿈치 갈비뼈 앞쪽 아래
  lFore: [-0.14, 0.72, 0.68],  // 왼주먹 턱/눈앞 정면 가드!
  rArm: [-0.22, -0.82, 0.52],  // 오른팔꿈치 갈비뼈 밀착
  rFore: [0.22, 0.8, 0.55],    // 오른주먹 턱 바로 앞 밀착 가드!
  lUpLeg: [0.16, -0.9, 0.42],  // 왼발 앞 스탠스
  lLeg: [0.12, -0.98, 0.08],
  rUpLeg: [-0.18, -0.92, -0.34], // 오른발 뒤 지지발
  rLeg: [-0.16, -0.9, -0.4],
  rootY: -0.05,
  rootZ: 0,
  rootRX: 0,
  rootRY: 0,
  rootRZ: 0,
};

function makePose(overrides) {
  return { ...BASE_GUARD_POSE, ...overrides };
}

// 5명의 허제니 + 5명의 도우미 + 기본 캐릭터의 격투 포즈 생성기
function buildActionPose(ms, state, t, p, speedRatio) {
  const b = Math.sin(t * 5.2);
  const bFast = Math.sin(t * 9.5);

  // ==================== 1. 대기 자세 (IDLE) ====================
  if (state === 'idle') {
    if (ms === 'jenny_white') {
      // 화이트제니: 정통 가라테/복싱 파이팅 스탠스 (왼주먹 앞 견제, 오른주먹 턱 앞, 깔끔한 풋워크)
      return makePose({
        rootY: -0.05 + Math.abs(b) * 0.03,
        spine: [0.06, -0.26, 0],
        chest: [0.04, -0.2, 0],
        head: [-0.03, 0.42, 0],
        lArm: [0.22, -0.68 + b * 0.05, 0.7],
        lFore: [-0.12, 0.52 + b * 0.04, 0.85],
        rArm: [-0.22, -0.82 - b * 0.04, 0.52],
        rFore: [0.22, 0.82, 0.52],
        lUpLeg: [0.16, -0.89, 0.43],
        lLeg: [0.12, -0.98, 0.08],
        rUpLeg: [-0.18, -0.91, -0.36],
        rLeg: [-0.16, -0.89, -0.42],
      });
    }
    if (ms === 'jenny_pirate') {
      // 해적제니: 당당한 해적 선장 자세 (왼손 허리, 오른주먹 앞아래, 넓은 기마 스탠스 + 좌우 스웨이)
      return makePose({
        rootY: -0.06,
        rootRZ: b * 0.045,
        spine: [0.04, -0.32, b * 0.03],
        chest: [0.02, -0.18, 0],
        head: [-0.02, 0.44, 0],
        lArm: [0.58, -0.78, -0.15],
        lFore: [-0.62, -0.45, 0.62], // 왼손 허리 딱 짚기!
        rArm: [-0.34, -0.82, 0.46],
        rFore: [0.14, 0.32 + b * 0.08, 0.94],
        lUpLeg: [0.26, -0.91, 0.32],
        lLeg: [0.24, -0.97, 0.05],
        rUpLeg: [-0.26, -0.92, -0.28],
        rLeg: [-0.24, -0.94, -0.22],
      });
    }
    if (ms === 'jenny_santa') {
      // 산타제니: 발랄하게 통통 뛰는 홀리데이 가드 (양주먹 볼 옆에서 귀엽게 바운스)
      return makePose({
        rootY: -0.04 + Math.abs(Math.sin(t * 6.8)) * 0.09,
        spine: [0.04, b * 0.14, b * 0.04],
        chest: [0.02, b * 0.1, 0],
        head: [-0.04, -b * 0.15, b * 0.1],
        lArm: [0.32, -0.62 + bFast * 0.08, 0.72],
        lFore: [-0.22, 0.86, 0.45],
        rArm: [-0.32, -0.62 - bFast * 0.08, 0.72],
        rFore: [0.22, 0.86, 0.45],
        lUpLeg: [0.15, -0.92, 0.34],
        lLeg: [0.12, -0.98, 0.04],
        rUpLeg: [-0.15, -0.94, -0.28],
        rLeg: [-0.12, -0.95, -0.25],
      });
    }
    if (ms === 'jenny_school') {
      // 교복제니: 빠른 복싱/태권도 풋워크 + 눈앞 하이 가드!
      return makePose({
        rootY: -0.07 + Math.abs(Math.sin(t * 10.5)) * 0.075,
        spine: [0.12, -0.24, 0],
        chest: [0.06, -0.18, 0],
        head: [-0.12, 0.38, 0],
        lArm: [0.2, -0.64, 0.74],
        lFore: [-0.18, 0.85, 0.5],
        rArm: [-0.2, -0.68, 0.7],
        rFore: [0.2, 0.88, 0.44],
        lUpLeg: [0.14, -0.84, 0.52],
        lLeg: [0.12, -0.96, 0.14],
        rUpLeg: [-0.18, -0.88, -0.44],
        rLeg: [-0.16, -0.82, -0.54],
      });
    }
    if (ms === 'jenny_maid') {
      // 메이드제니: 양손을 배 앞에서 공손히 포개고 우아하게 측면 대기!
      return makePose({
        rootY: -0.02 + Math.sin(t * 3.8) * 0.015,
        spine: [0.03, -0.14, 0],
        chest: [0.02, -0.1, 0],
        head: [0.04, 0.2, Math.sin(t * 2.4) * 0.09],
        lArm: [0.28, -0.92, 0.26],
        lFore: [-0.62, -0.22, 0.75], // 왼손 배 앞 중앙으로 모음
        rArm: [-0.28, -0.92, 0.26],
        rFore: [0.62, -0.18, 0.76],  // 오른손 배 앞 중앙으로 모음
        lUpLeg: [0.1, -0.97, 0.22],
        lLeg: [0.08, -0.99, 0.04],
        rUpLeg: [-0.1, -0.98, -0.16],
        rLeg: [-0.08, -0.98, -0.16],
      });
    }
    if (ms === 'helper_nerd') {
      // 너드남: 구부정하게 서서 오른손으로 안경을 슥 추켜올리는 대기!
      const adj = Math.max(0, Math.sin(t * 2.8));
      return makePose({
        rootY: -0.04,
        spine: [0.16, -0.1, 0],
        chest: [0.1, -0.06, 0],
        head: [0.08, 0.14, 0],
        lArm: [0.24, -0.9, 0.35],
        lFore: [-0.2, 0.4, 0.88],
        rArm: [-0.22, -0.78 + adj * 0.45, 0.58 + adj * 0.3],
        rFore: [0.35, 0.85 + adj * 0.12, 0.4],
        lUpLeg: [0.14, -0.93, 0.32],
        lLeg: [0.12, -0.98, 0.08],
        rUpLeg: [-0.14, -0.95, -0.24],
        rLeg: [-0.12, -0.95, -0.26],
      });
    }
    if (ms === 'helper_jebi') {
      // 제비남: 리듬 타는 댄디 웨이브 + 오른손 머리 쓸어넘기기!
      const w = Math.sin(t * 5.6);
      return makePose({
        rootY: -0.03 + Math.abs(Math.cos(t * 5.6)) * 0.04,
        rootRZ: w * 0.06,
        spine: [-0.04, -0.2 + w * 0.22, w * 0.06],
        chest: [-0.03, w * 0.16, 0],
        head: [0.02, 0.22 - w * 0.2, 0],
        lArm: [0.46, -0.84, 0.28],
        lFore: [-0.4, 0.3, 0.86],
        rArm: [-0.45, 0.35 + Math.sin(t * 3.0) * 0.18, 0.78],
        rFore: [0.62, 0.72, 0.3],
        lUpLeg: [0.16, -0.93, 0.34],
        rUpLeg: [-0.18, -0.94, -0.26],
      });
    }
    if (ms === 'helper_chubby') {
      // 비만남: 배 내밀고 묵직하게 팔 벌려 씩씩대는 스모 탱커 스탠스!
      return makePose({
        rootY: -0.08 + Math.abs(Math.sin(t * 3.4)) * 0.035,
        spine: [-0.1, Math.sin(t * 2.5) * 0.1, 0],
        chest: [-0.06, 0, 0],
        head: [0.06, 0, 0],
        lArm: [0.52, -0.78, 0.36],
        lFore: [-0.18, 0.32, 0.92],
        rArm: [-0.52, -0.78, 0.36],
        rFore: [0.18, 0.32, 0.92],
        lUpLeg: [0.3, -0.88, 0.36],
        lLeg: [0.28, -0.96, 0.02],
        rUpLeg: [-0.3, -0.88, -0.32],
        rLeg: [-0.28, -0.94, -0.18],
      });
    }
    if (ms === 'helper_gymbro') {
      // 헬창남: 보디빌더 더블 바이셉스(양팔 이두근 플렉싱) 대기!
      const flex = Math.sin(t * 4.4) * 0.12;
      return makePose({
        rootY: -0.04,
        spine: [-0.08, -0.1, 0],
        chest: [-0.06, 0, 0],
        head: [0.04, 0.12, 0],
        lArm: [0.95, 0.12 + flex, 0.25],
        lFore: [-0.32, 0.92, 0.22], // 이두근 90도 꺾어 자랑!
        rArm: [-0.95, 0.12 - flex, 0.25],
        rFore: [0.32, 0.92, 0.22],
        lUpLeg: [0.22, -0.94, 0.24],
        rUpLeg: [-0.22, -0.94, -0.22],
      });
    }
    if (ms === 'helper_kkondae') {
      // 꼰대남: 양손을 등 뒤로 확실히 뒷짐 지고 고개 끄덕이며 훈계!
      return makePose({
        rootY: -0.02,
        spine: [-0.08, -0.12, 0],
        chest: [-0.04, 0, 0],
        head: [Math.sin(t * 3.8) * 0.14, 0.12 + Math.sin(t * 1.9) * 0.16, 0],
        lArm: [0.28, -0.86, -0.42],
        lFore: [-0.72, -0.35, -0.6], // 등 뒤 뒷짐!
        rArm: [-0.28, -0.86, -0.42],
        rFore: [0.72, -0.35, -0.6],  // 등 뒤 뒷짐!
        lUpLeg: [0.14, -0.97, 0.18],
        lLeg: [0.12, -0.99, 0.04],
        rUpLeg: [-0.14, -0.97, -0.18],
        rLeg: [-0.12, -0.99, -0.04],
      });
    }

    // 기본 적(Enemy) 파이팅 스탠스
    return makePose({
      rootY: -0.05 + Math.abs(b) * 0.028,
      lArm: [0.24, -0.78 + b * 0.05, 0.58],
      rArm: [-0.22, -0.82 - b * 0.05, 0.52],
    });
  }

  // ==================== 2. 걷기 / 달리기 ====================
  if (state === 'walk' || state === 'run') {
    const isRun = state === 'run' || speedRatio > 1.15;
    const freq = isRun ? 13.0 : 8.8;
    const s = Math.sin(t * freq);
    const c = Math.cos(t * freq);
    const stride = isRun ? 0.68 : 0.44;

    return makePose({
      rootY: -0.04 + Math.abs(c) * (isRun ? 0.07 : 0.035),
      spine: [isRun ? 0.2 : 0.09, s * 0.14, 0],
      chest: [isRun ? 0.1 : 0.04, s * 0.18, 0],
      head: [isRun ? -0.18 : -0.06, -s * 0.1, 0],
      lUpLeg: [0.08, -0.88, s * stride],
      lLeg: [0.06, -0.92, s * stride - (s < 0 ? 0.45 : 0.15)],
      rUpLeg: [-0.08, -0.88, -s * stride],
      rLeg: [-0.06, -0.92, -s * stride - (s > 0 ? 0.45 : 0.15)],
      lArm: [0.22, -0.82, -s * (isRun ? 0.55 : 0.28) + (isRun ? 0 : 0.35)],
      lFore: [-0.12, isRun ? 0.45 : 0.72, 0.85],
      rArm: [-0.22, -0.82, s * (isRun ? 0.55 : 0.28) + (isRun ? 0 : 0.35)],
      rFore: [0.12, isRun ? 0.45 : 0.72, 0.85],
    });
  }

  // ==================== 3. 펀치 1타 · 2타 · 3타 (캐릭터별 완전히 다른 기술 + 3단계 스냅!) ====================
  if (state === 'punch1' || state === 'punch2' || state === 'punch3') {
    // --- [1] 화이트제니: ① 정권 잽 -> ② 정권 크로스 스트레이트 -> ③ 수직 승룡 어퍼컷 ---
    if (ms === 'jenny_white' || ms === 'default') {
      if (state === 'punch1') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ spine: [0.08, -0.2, 0], lArm: [0.22, -0.78, 0.45], lFore: [-0.15, 0.72, 0.65] }) },
          {
            t: 0.28, ease: 'snap',
            pose: makePose({
              rootZ: 0.24, rootY: -0.07,
              spine: [0.1, -0.58, 0], chest: [0.06, -0.35, 0], head: [-0.06, 0.82, 0],
              lArm: [-0.02, 0.04, 1.0], lFore: [-0.04, 0.04, 1.0], // 왼손 직선 잽 일직선!
              rArm: [-0.24, -0.84, 0.42], rFore: [0.28, 0.86, 0.42], // 오른손 턱 가드!
              lUpLeg: [0.12, -0.82, 0.56], lLeg: [0.1, -0.98, 0.14],
              rUpLeg: [-0.18, -0.84, -0.52], rLeg: [-0.16, -0.84, -0.52],
            }),
          },
          { t: 0.62, pose: makePose({ rootZ: 0.22, rootY: -0.07, spine: [0.1, -0.54, 0], chest: [0.06, -0.32, 0], head: [-0.06, 0.78, 0], lArm: [-0.02, 0.04, 1.0], lFore: [-0.04, 0.04, 1.0], rArm: [-0.24, -0.84, 0.42], rFore: [0.28, 0.86, 0.42] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (state === 'punch2') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ spine: [0.1, -0.35, 0], rArm: [-0.32, -0.8, 0.1], rFore: [0.25, 0.65, 0.72] }) },
          {
            t: 0.3, ease: 'snap',
            pose: makePose({
              rootZ: 0.34, rootY: -0.09,
              spine: [0.14, 0.62, 0], chest: [0.08, 0.45, 0], head: [-0.08, -0.88, 0],
              rArm: [0.04, 0.06, 1.0], rFore: [0.06, 0.04, 1.0], // 오른손 풀파워 크로스 스트레이트!
              lArm: [0.3, -0.84, 0.3], lFore: [-0.28, 0.85, 0.45],
              lUpLeg: [0.14, -0.8, 0.58], lLeg: [0.12, -0.96, 0.18],
              rUpLeg: [-0.18, -0.82, -0.56], rLeg: [-0.16, -0.82, -0.56],
            }),
          },
          { t: 0.65, pose: makePose({ rootZ: 0.3, rootY: -0.08, spine: [0.14, 0.58, 0], chest: [0.08, 0.4, 0], head: [-0.08, -0.82, 0], rArm: [0.04, 0.06, 1.0], rFore: [0.06, 0.04, 1.0], lArm: [0.3, -0.84, 0.3], lFore: [-0.28, 0.85, 0.45] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      // punch3: 정통 승룡 어퍼컷! (허리 숙여 끌어올려 턱 밑 수직 강타!)
      return samplePoseTrack([
        {
          t: 0.0,
          pose: makePose({
            rootY: -0.18, spine: [0.24, -0.35, 0], chest: [0.14, -0.25, 0],
            rArm: [-0.32, -0.95, 0.05], rFore: [0.12, -0.15, 0.98],
            lUpLeg: [0.14, -0.72, 0.68], lLeg: [0.12, -0.9, -0.4],
          }),
        },
        {
          t: 0.36, ease: 'snap',
          pose: makePose({
            rootY: 0.24, rootZ: 0.32,
            spine: [-0.16, 0.55, 0], chest: [-0.12, 0.38, 0], head: [0.05, -0.72, 0],
            rArm: [-0.04, 0.45, 0.89], rFore: [0.14, 0.96, 0.22], // 팔꿈치 굽혀 수직 승룡 어퍼컷!
            lArm: [0.32, -0.78, 0.35], lFore: [-0.25, 0.82, 0.5],
            lUpLeg: [0.12, -0.96, 0.26], rUpLeg: [-0.14, -0.96, -0.26],
          }),
        },
        {
          t: 0.68,
          pose: makePose({
            rootY: 0.16, rootZ: 0.28,
            spine: [-0.12, 0.48, 0], chest: [-0.1, 0.32, 0], head: [0.04, -0.65, 0],
            rArm: [-0.04, 0.45, 0.89], rFore: [0.14, 0.96, 0.22],
          }),
        },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    // --- [2] 해적제니: ① 와일드 오버핸드 훅 -> ② 레프트 스윙 훅 -> ③ 양손 해머 슬램! ---
    if (ms === 'jenny_pirate') {
      if (state === 'punch1') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ spine: [0.08, -0.45, 0], rArm: [-0.92, -0.1, -0.35], rFore: [-0.4, 0.15, 0.9] }) },
          {
            t: 0.32, ease: 'snap',
            pose: makePose({
              rootZ: 0.32, rootY: -0.08,
              spine: [0.16, 0.72, 0.1], chest: [0.08, 0.48, 0], head: [-0.08, -0.92, 0],
              rArm: [-0.45, 0.12, 0.88], rFore: [0.88, 0.1, 0.45], // 옆에서 크게 안으로 후려치는 묵직한 훅!
              lArm: [0.45, -0.75, -0.25], lFore: [-0.2, 0.65, 0.72],
            }),
          },
          { t: 0.65, pose: makePose({ rootZ: 0.28, spine: [0.14, 0.65, 0.08], rArm: [-0.4, 0.1, 0.9], rFore: [0.88, 0.08, 0.45] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (state === 'punch2') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ spine: [0.08, 0.45, 0], lArm: [0.92, -0.1, -0.35], lFore: [0.4, 0.15, 0.9] }) },
          {
            t: 0.32, ease: 'snap',
            pose: makePose({
              rootZ: 0.34, rootY: -0.08,
              spine: [0.16, -0.74, -0.1], chest: [0.08, -0.48, 0], head: [-0.08, 0.92, 0],
              lArm: [0.45, 0.12, 0.88], lFore: [-0.88, 0.1, 0.45], // 왼팔 반대쪽 와일드 훅!
              rArm: [-0.45, -0.75, -0.25], rFore: [0.2, 0.65, 0.72],
            }),
          },
          { t: 0.65, pose: makePose({ rootZ: 0.28, spine: [0.14, -0.65, -0.08], lArm: [0.4, 0.1, 0.9], lFore: [-0.88, 0.08, 0.45] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      // punch3: 양손 해머 슬램! (두 주먹 하늘로 번쩍 들었다가 앞아래로 쾅!)
      return samplePoseTrack([
        {
          t: 0.0,
          pose: makePose({
            rootY: 0.16, spine: [-0.26, 0, 0], chest: [-0.14, 0, 0],
            lArm: [0.2, 0.92, 0.3], lFore: [-0.28, 0.94, 0.15],
            rArm: [-0.2, 0.92, 0.3], rFore: [0.28, 0.94, 0.15],
          }),
        },
        {
          t: 0.42, ease: 'snap',
          pose: makePose({
            rootY: -0.16, rootZ: 0.38,
            spine: [0.42, 0, 0], chest: [0.22, 0, 0], head: [-0.22, 0, 0],
            lArm: [0.1, -0.42, 0.9], lFore: [-0.16, -0.58, 0.8], // 양주먹 힘껏 내리찍기!
            rArm: [-0.1, -0.42, 0.9], rFore: [0.16, -0.58, 0.8],
            lUpLeg: [0.2, -0.78, 0.58], rUpLeg: [-0.2, -0.82, -0.52],
          }),
        },
        { t: 0.72, pose: makePose({ rootY: -0.14, rootZ: 0.34, spine: [0.38, 0, 0], lArm: [0.1, -0.42, 0.9], lFore: [-0.16, -0.58, 0.8], rArm: [-0.1, -0.42, 0.9], rFore: [0.16, -0.58, 0.8] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    // --- [3] 산타제니: ① 양손 더블 팜 -> ② 숄더 태클 -> ③ 점프 X자 크로스 스매시 ---
    if (ms === 'jenny_santa') {
      if (state === 'punch1') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ lArm: [0.35, -0.75, 0.25], lFore: [-0.2, 0.6, 0.78], rArm: [-0.35, -0.75, 0.25], rFore: [0.2, 0.6, 0.78] }) },
          {
            t: 0.3, ease: 'snap',
            pose: makePose({
              rootZ: 0.36, rootY: 0.04, spine: [0.16, 0, 0],
              lArm: [0.12, 0.08, 0.98], lFore: [0.06, 0.08, 0.99], // 양손바닥 정면 동시 팡!
              rArm: [-0.12, 0.08, 0.98], rFore: [-0.06, 0.08, 0.99],
            }),
          },
          { t: 0.65, pose: makePose({ rootZ: 0.32, spine: [0.14, 0, 0], lArm: [0.12, 0.08, 0.98], lFore: [0.06, 0.08, 0.99], rArm: [-0.12, 0.08, 0.98], rFore: [-0.06, 0.08, 0.99] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (state === 'punch2') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ rootRY: -0.6, spine: [0.14, -0.4, 0] }) },
          {
            t: 0.32, ease: 'snap',
            pose: makePose({
              rootZ: 0.44, rootY: -0.08, rootRY: -1.1, // 어깨 몸통 박치기 숄더 태클!
              spine: [0.2, -0.3, 0.16], head: [0, 0.9, 0],
              lArm: [0.22, -0.88, 0.4], lFore: [-0.5, 0.65, 0.56],
              rArm: [-0.35, -0.82, -0.42], rFore: [0.25, -0.45, -0.85],
            }),
          },
          { t: 0.68, pose: makePose({ rootZ: 0.38, rootRY: -1.0, spine: [0.18, -0.28, 0.14], head: [0, 0.82, 0] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      // punch3: 점프 양손 크로스 스매시!
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ rootY: -0.14, lArm: [0.82, 0.45, 0.25], rArm: [-0.82, 0.45, 0.25] }) },
        {
          t: 0.38, ease: 'snap',
          pose: makePose({
            rootY: 0.48, rootZ: 0.34, spine: [0.18, 0, 0],
            lArm: [0.18, 0.15, 0.96], lFore: [-0.62, -0.15, 0.76], // 양손 앞에서 크게 X자 교차 강타!
            rArm: [-0.18, 0.15, 0.96], rFore: [0.62, -0.15, 0.76],
            lUpLeg: [0.16, -0.65, 0.74], lLeg: [0.14, -0.85, -0.5],
          }),
        },
        { t: 0.7, pose: makePose({ rootY: 0.22, rootZ: 0.28, lArm: [0.18, 0.15, 0.96], lFore: [-0.62, -0.15, 0.76], rArm: [-0.18, 0.15, 0.96], rFore: [0.62, -0.15, 0.76] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    // --- [4] 교복제니: ① 초고속 원-투 잽 -> ② 저단 바디 블로우 -> ③ 3연타 라이트닝 러시 ---
    if (ms === 'jenny_school') {
      if (state === 'punch1') {
        return samplePoseTrack([
          { t: 0.0, pose: BASE_GUARD_POSE },
          { t: 0.22, ease: 'snap', pose: makePose({ rootZ: 0.22, spine: [0.1, -0.5, 0], lArm: [0, 0.05, 1], lFore: [0, 0.05, 1], rArm: [-0.22, -0.8, 0.5], rFore: [0.25, 0.85, 0.45] }) },
          { t: 0.55, ease: 'snap', pose: makePose({ rootZ: 0.3, spine: [0.12, 0.55, 0], rArm: [0, 0.05, 1], rFore: [0, 0.05, 1], lArm: [0.22, -0.8, 0.5], lFore: [-0.25, 0.85, 0.45] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (state === 'punch2') {
        // 무릎 낮춰 파고드는 저단 복부 바디 블로우!
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ rootY: -0.16, spine: [0.25, -0.35, 0] }) },
          {
            t: 0.32, ease: 'snap',
            pose: makePose({
              rootY: -0.22, rootZ: 0.36,
              spine: [0.3, 0.62, 0], chest: [0.12, 0.36, 0], head: [-0.24, -0.78, 0],
              rArm: [-0.35, -0.52, 0.78], rFore: [0.72, 0.22, 0.66], // 복부 파고드는 로우 훅!
              lArm: [0.24, -0.75, 0.55], lFore: [-0.22, 0.85, 0.48],
              lUpLeg: [0.16, -0.68, 0.72], lLeg: [0.12, -0.94, -0.25],
            }),
          },
          { t: 0.68, pose: makePose({ rootY: -0.2, rootZ: 0.32, spine: [0.28, 0.58, 0], rArm: [-0.35, -0.52, 0.78], rFore: [0.72, 0.22, 0.66] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      // punch3: 3연타 라이트닝 러시!
      return samplePoseTrack([
        { t: 0.0, pose: BASE_GUARD_POSE },
        { t: 0.2, ease: 'snap', pose: makePose({ rootZ: 0.24, spine: [0.12, -0.5, 0], lArm: [0, 0.08, 1], lFore: [0, 0.08, 1] }) },
        { t: 0.45, ease: 'snap', pose: makePose({ rootZ: 0.3, spine: [0.12, 0.55, 0], rArm: [0, 0.08, 1], rFore: [0, 0.08, 1] }) },
        { t: 0.7, ease: 'snap', pose: makePose({ rootZ: 0.36, spine: [0.14, -0.6, 0], lArm: [0, 0.14, 0.99], lFore: [0, 0.14, 0.99] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    // --- [5] 메이드제니: ① 사선 손날 촙 -> ② 360° 백피스트 -> ③ 스핀 엘보우 ---
    if (ms === 'jenny_maid') {
      if (state === 'punch1') {
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ spine: [0.05, -0.3, 0], rArm: [-0.45, 0.82, 0.35], rFore: [-0.2, 0.85, 0.48] }) },
          {
            t: 0.32, ease: 'snap',
            pose: makePose({
              rootZ: 0.28, spine: [0.14, 0.52, 0], chest: [0.08, 0.32, 0], head: [-0.08, -0.7, 0],
              rArm: [0.12, -0.22, 0.96], rFore: [0.22, -0.28, 0.93], // 사선 위→아래 날카로운 손날 촙!
              lArm: [0.3, -0.88, 0.25], lFore: [-0.55, 0.2, 0.8],
            }),
          },
          { t: 0.65, pose: makePose({ rootZ: 0.24, spine: [0.12, 0.46, 0], rArm: [0.12, -0.22, 0.96], rFore: [0.22, -0.28, 0.93] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (state === 'punch2') {
        // 360도 빙글 돌며 손등으로 치는 백피스트!
        return makePose({
          rootRY: -p * Math.PI * 2,
          rootZ: Math.sin(p * Math.PI) * 0.3,
          spine: [0.08, 0.2, 0],
          rArm: [-0.88, 0.12, 0.45],
          rFore: [-0.92, 0.12, 0.36],
          lArm: [0.32, -0.82, 0.4],
          lFore: [-0.45, 0.65, 0.62],
        });
      }
      // punch3: 스핀 엘보우 치명타!
      return makePose({
        rootRY: p * Math.PI * 2,
        rootZ: Math.sin(p * Math.PI) * 0.34,
        spine: [0.14, 0.3, 0],
        rArm: [-0.35, 0.08, 0.92],
        rFore: [0.95, 0.12, -0.22], // 팔꿈치를 정면 수평으로 꽂는 엘보우!
        lArm: [0.4, -0.75, 0.45],
        lFore: [-0.4, 0.72, 0.56],
      });
    }

    // --- [6~10] 도우미 5인 어퍼컷(punch3) 및 기본 펀치 ---
    if (state === 'punch3') {
      if (ms === 'helper_nerd') {
        // 너드남: 고개 숙이고 양손 번쩍 올려치는 패닉 럭키 어퍼컷!
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ rootY: -0.14, head: [0.32, 0, 0], lArm: [0.22, -0.9, 0.35], rArm: [-0.22, -0.9, 0.35] }) },
          {
            t: 0.38, ease: 'snap',
            pose: makePose({
              rootY: 0.22, rootZ: 0.28, head: [0.35, 0, 0],
              lArm: [0.22, 0.62, 0.75], lFore: [0.05, 0.96, 0.28],
              rArm: [-0.22, 0.65, 0.72], rFore: [-0.05, 0.96, 0.28],
            }),
          },
          { t: 0.72, pose: makePose({ rootY: 0.15, rootZ: 0.24, head: [0.3, 0, 0], lArm: [0.22, 0.62, 0.75], lFore: [0.05, 0.96, 0.28], rArm: [-0.22, 0.65, 0.72], rFore: [-0.05, 0.96, 0.28] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (ms === 'helper_jebi') {
        // 제비남: 360° 턴하며 날카롭게 턱을 올려치는 댄디 스핀 어퍼컷!
        return makePose({
          rootRY: p * Math.PI * 2,
          rootY: Math.sin(p * Math.PI) * 0.28,
          rootZ: Math.sin(p * Math.PI) * 0.24,
          rArm: [-0.15, 0.65, 0.74],
          rFore: [0.15, 0.96, 0.24],
          lArm: [0.68, -0.45, 0.56],
          lFore: [-0.2, 0.75, 0.62],
        });
      }
      if (ms === 'helper_chubby') {
        // 비만남: 깊게 웅크렸다 배와 양손을 폭발시키는 어스퀘이크 양손 어퍼컷!
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ rootY: -0.24, spine: [0.3, 0, 0], lArm: [0.45, -0.88, 0.15], rArm: [-0.45, -0.88, 0.15] }) },
          {
            t: 0.4, ease: 'snap',
            pose: makePose({
              rootY: 0.26, rootZ: 0.34, spine: [-0.22, 0, 0],
              lArm: [0.32, 0.58, 0.74], lFore: [-0.08, 0.95, 0.28],
              rArm: [-0.32, 0.58, 0.74], rFore: [0.08, 0.95, 0.28],
            }),
          },
          { t: 0.72, pose: makePose({ rootY: 0.18, rootZ: 0.3, spine: [-0.18, 0, 0], lArm: [0.32, 0.58, 0.74], lFore: [-0.08, 0.95, 0.28], rArm: [-0.32, 0.58, 0.74], rFore: [0.08, 0.95, 0.28] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (ms === 'helper_gymbro') {
        // 헬창남: 풀 스쿼트 도약 + 하늘을 뚫는 3대 600 프로틴 메가 어퍼컷!
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ rootY: -0.26, spine: [0.22, -0.3, 0], rArm: [-0.3, -0.95, 0.1], rFore: [0.15, -0.1, 0.98], lUpLeg: [0.22, -0.62, 0.75], rUpLeg: [-0.22, -0.62, 0.75] }) },
          {
            t: 0.38, ease: 'snap',
            pose: makePose({
              rootY: 0.42, rootZ: 0.34, spine: [-0.2, 0.48, 0],
              rArm: [-0.05, 0.85, 0.52], rFore: [0.05, 0.98, 0.16], // 하늘 수직 뚫기!
              lArm: [0.9, 0.12, 0.35], lFore: [-0.25, 0.92, 0.25], // 왼팔 근육 포즈 유지!
            }),
          },
          { t: 0.72, pose: makePose({ rootY: 0.28, rootZ: 0.3, spine: [-0.16, 0.4, 0], rArm: [-0.05, 0.85, 0.52], rFore: [0.05, 0.98, 0.16], lArm: [0.9, 0.12, 0.35], lFore: [-0.25, 0.92, 0.25] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
      if (ms === 'helper_kkondae') {
        // 꼰대남: 왼손 삿대질("어허!") + 오른주먹 호통 어퍼컷!
        return samplePoseTrack([
          { t: 0.0, pose: makePose({ lArm: [0.05, 0.08, 0.99], lFore: [0.02, 0.08, 0.99], rArm: [-0.28, -0.92, 0.1] }) },
          {
            t: 0.36, ease: 'snap',
            pose: makePose({
              rootY: 0.12, rootZ: 0.28, spine: [-0.1, 0.45, 0],
              lArm: [0.08, 0.12, 0.98], lFore: [0.05, 0.12, 0.99], // 왼손 앞 삿대질!
              rArm: [-0.08, 0.52, 0.84], rFore: [0.16, 0.95, 0.26], // 오른주먹 호통 어퍼컷!
            }),
          },
          { t: 0.7, pose: makePose({ rootY: 0.08, rootZ: 0.24, lArm: [0.08, 0.12, 0.98], lFore: [0.05, 0.12, 0.99], rArm: [-0.08, 0.52, 0.84], rFore: [0.16, 0.95, 0.26] }) },
          { t: 1.0, pose: BASE_GUARD_POSE },
        ], p);
      }
    }

    // 도우미 기본 punch1 / punch2
    if (state === 'punch1') {
      return samplePoseTrack([
        { t: 0.0, pose: BASE_GUARD_POSE },
        { t: 0.28, ease: 'snap', pose: makePose({ rootZ: 0.22, spine: [0.1, -0.5, 0], lArm: [0, 0.05, 1], lFore: [0, 0.05, 1] }) },
        { t: 0.65, pose: makePose({ rootZ: 0.18, spine: [0.08, -0.42, 0], lArm: [0, 0.05, 1], lFore: [0, 0.05, 1] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }
    return samplePoseTrack([
      { t: 0.0, pose: BASE_GUARD_POSE },
      { t: 0.3, ease: 'snap', pose: makePose({ rootZ: 0.3, spine: [0.14, 0.55, 0], rArm: [0, 0.05, 1], rFore: [0, 0.05, 1] }) },
      { t: 0.65, pose: makePose({ rootZ: 0.26, spine: [0.12, 0.48, 0], rArm: [0, 0.05, 1], rFore: [0, 0.05, 1] }) },
      { t: 1.0, pose: BASE_GUARD_POSE },
    ], p);
  }

  // ==================== 4. 발차기 (KICK — 10인 전원 완전히 다른 발차기!) ====================
  if (state === 'kick') {
    if (ms === 'jenny_pirate') {
      // 해적제니: 챔버(무릎 바짝) -> 발바닥 정면 밀어차기 (프런트 푸시 킥!)
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ rUpLeg: [-0.08, 0.45, 0.88], rLeg: [-0.08, -0.92, -0.38] }) },
        {
          t: 0.36, ease: 'snap',
          pose: makePose({
            rootZ: 0.36, rootRX: -0.14, spine: [-0.16, 0.18, 0],
            lUpLeg: [0.12, -0.98, -0.1], lLeg: [0.1, -0.99, -0.05],
            rUpLeg: [-0.06, 0.22, 0.97], rLeg: [-0.04, 0.22, 0.97], // 발바닥 정면 직선 밀어차기!
            lArm: [0.55, -0.55, 0.62], rArm: [-0.45, -0.78, -0.4],
          }),
        },
        { t: 0.68, pose: makePose({ rootZ: 0.3, rootRX: -0.12, rUpLeg: [-0.06, 0.22, 0.97], rLeg: [-0.04, 0.22, 0.97] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'jenny_santa') {
      // 산타제니: 점프 가위(시저스) 2단 킥!
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ rootY: -0.12 }) },
        {
          t: 0.28, ease: 'snap',
          pose: makePose({
            rootY: 0.52, rootZ: 0.22,
            lArm: [0.55, 0.78, 0.28], lFore: [0.35, 0.9, 0.22],
            rArm: [-0.55, 0.78, 0.28], rFore: [-0.35, 0.9, 0.22],
            lUpLeg: [0.1, 0.35, 0.93], lLeg: [0.08, 0.32, 0.94],
            rUpLeg: [-0.12, -0.68, -0.72], rLeg: [-0.1, -0.88, -0.46],
          }),
        },
        {
          t: 0.62, ease: 'snap',
          pose: makePose({
            rootY: 0.44, rootZ: 0.32,
            lArm: [0.55, 0.78, 0.28], rArm: [-0.55, 0.78, 0.28],
            rUpLeg: [-0.1, 0.42, 0.9], rLeg: [-0.08, 0.4, 0.91],
            lUpLeg: [0.12, -0.68, -0.72], lLeg: [0.1, -0.88, -0.46],
          }),
        },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'jenny_school') {
      // 교복제니: 하늘 70°까지 치켜들었다가 정면 수직 내려찍는 태권도 도끼킥 (액스 킥)!
      return samplePoseTrack([
        {
          t: 0.0,
          pose: makePose({
            rootY: 0.05, spine: [-0.15, -0.2, 0],
            rUpLeg: [-0.1, 0.85, 0.52], rLeg: [-0.08, 0.86, 0.5], // 머리 위 높이까지 수직 거상!
            lUpLeg: [0.1, -0.99, 0], lLeg: [0.08, -0.99, 0],
            lArm: [0.45, -0.6, 0.65], rArm: [-0.45, -0.6, 0.65],
          }),
        },
        {
          t: 0.38, ease: 'snap',
          pose: makePose({
            rootY: 0.14, spine: [-0.24, -0.15, 0],
            rUpLeg: [-0.08, 0.92, 0.38], rLeg: [-0.06, 0.92, 0.38], // 정점!
            lUpLeg: [0.1, -0.99, 0], lLeg: [0.08, -0.99, 0],
          }),
        },
        {
          t: 0.66, ease: 'snap',
          pose: makePose({
            rootY: -0.06, rootZ: 0.28, spine: [0.28, 0.15, 0],
            rUpLeg: [-0.05, -0.12, 0.99], rLeg: [-0.04, -0.22, 0.97], // 날카롭게 수직 내려찍기!
            lUpLeg: [0.12, -0.96, -0.16], lLeg: [0.1, -0.98, -0.1],
          }),
        },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'jenny_maid') {
      // 메이드제니: 왼팔 우아하게 하늘로 + 오른다리 머리 위까지 수직 발레 하이킥!
      return samplePoseTrack([
        { t: 0.0, pose: BASE_GUARD_POSE },
        {
          t: 0.34, ease: 'snap',
          pose: makePose({
            rootRZ: 0.24, rootRX: -0.18,
            spine: [-0.14, -0.35, 0.18], head: [0.08, 0.45, 0],
            lArm: [0.42, 0.88, 0.2], lFore: [0.22, 0.95, 0.2],   // 왼팔 발레 포즈로 하늘!
            rArm: [-0.94, 0.22, 0.24], rFore: [-0.96, 0.18, 0.2], // 오른팔 옆으로 우아하게!
            lUpLeg: [0.14, -0.98, 0], lLeg: [0.12, -0.99, 0],
            rUpLeg: [-0.32, 0.78, 0.54], rLeg: [-0.3, 0.8, 0.52], // 180° 수직 발레 하이킥!
          }),
        },
        {
          t: 0.7,
          pose: makePose({
            rootRZ: 0.22, rootRX: -0.16, spine: [-0.12, -0.3, 0.16],
            lArm: [0.42, 0.88, 0.2], lFore: [0.22, 0.95, 0.2],
            rArm: [-0.94, 0.22, 0.24], rFore: [-0.96, 0.18, 0.2],
            rUpLeg: [-0.32, 0.78, 0.54], rLeg: [-0.3, 0.8, 0.52],
          }),
        },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'helper_nerd') {
      // 너드남: 뒤로 크게 젖혀지며 어정쩡하지만 빠르게 차는 정강이 킥!
      return samplePoseTrack([
        { t: 0.0, pose: BASE_GUARD_POSE },
        {
          t: 0.34, ease: 'snap',
          pose: makePose({
            rootRX: -0.34, spine: [-0.28, 0, 0],
            lArm: [0.85, 0.2, 0.45], rArm: [-0.85, 0.2, 0.45],
            rUpLeg: [-0.08, -0.12, 0.98], rLeg: [-0.06, -0.25, 0.96],
            lUpLeg: [0.1, -0.97, -0.18],
          }),
        },
        { t: 0.68, pose: makePose({ rootRX: -0.3, rUpLeg: [-0.08, -0.12, 0.98], rLeg: [-0.06, -0.25, 0.96] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'helper_jebi') {
      // 제비남: 180° 턴하며 옆으로 멋지게 꽂는 댄스 사이드 킥!
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ rootRY: 0.4 }) },
        {
          t: 0.34, ease: 'snap',
          pose: makePose({
            rootRY: 1.25, rootY: 0.12, rootRZ: 0.28,
            rUpLeg: [-0.88, 0.35, 0.32], rLeg: [-0.9, 0.35, 0.28], // 멋진 측면 사이드 킥!
            lArm: [0.55, 0.65, 0.52], rArm: [-0.35, -0.78, 0.52],
          }),
        },
        { t: 0.68, pose: makePose({ rootRY: 1.15, rootY: 0.1, rootRZ: 0.24, rUpLeg: [-0.88, 0.35, 0.32], rLeg: [-0.9, 0.35, 0.28] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'helper_chubby') {
      // 비만남: 다리 옆으로 높이 들어 쾅! 찍는 스모 시코 스톰프 킥!
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ rootY: 0.08, rUpLeg: [-0.75, 0.45, 0.48], rLeg: [-0.45, -0.82, 0.35] }) },
        {
          t: 0.38, ease: 'snap',
          pose: makePose({
            rootZ: 0.3, rootY: -0.06,
            rUpLeg: [-0.32, 0.05, 0.94], rLeg: [-0.28, -0.15, 0.94],
            lArm: [0.65, 0.1, 0.74], rArm: [-0.65, 0.1, 0.74],
          }),
        },
        { t: 0.7, pose: makePose({ rootZ: 0.26, rUpLeg: [-0.32, 0.05, 0.94], rLeg: [-0.28, -0.15, 0.94] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'helper_gymbro') {
      // 헬창남: 왼팔 이두근 포즈 유지 + 강철 다리 수평 중량 하이킥!
      return samplePoseTrack([
        { t: 0.0, pose: BASE_GUARD_POSE },
        {
          t: 0.32, ease: 'snap',
          pose: makePose({
            rootZ: 0.28, rootRZ: 0.2,
            lArm: [0.92, 0.15, 0.3], lFore: [-0.25, 0.94, 0.2],
            rArm: [-0.45, -0.75, 0.48],
            rUpLeg: [-0.15, 0.38, 0.91], rLeg: [-0.12, 0.38, 0.91],
          }),
        },
        { t: 0.68, pose: makePose({ rootZ: 0.24, rootRZ: 0.18, lArm: [0.92, 0.15, 0.3], lFore: [-0.25, 0.94, 0.2], rUpLeg: [-0.15, 0.38, 0.91], rLeg: [-0.12, 0.38, 0.91] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    if (ms === 'helper_kkondae') {
      // 꼰대남: 왼손 뒷짐 그대로 유지하고 오른발로 건방지게 호통 킥!
      return samplePoseTrack([
        { t: 0.0, pose: makePose({ lArm: [0.28, -0.86, -0.42], lFore: [-0.72, -0.35, -0.6] }) },
        {
          t: 0.34, ease: 'snap',
          pose: makePose({
            rootZ: 0.24,
            lArm: [0.28, -0.86, -0.42], lFore: [-0.72, -0.35, -0.6], // 뒷짐 고정!
            rArm: [-0.1, 0.15, 0.98], rFore: [0.05, 0.15, 0.98],     // 오른손 삿대질!
            rUpLeg: [-0.08, 0.18, 0.98], rLeg: [-0.06, 0.16, 0.98],
          }),
        },
        { t: 0.68, pose: makePose({ rootZ: 0.2, lArm: [0.28, -0.86, -0.42], lFore: [-0.72, -0.35, -0.6], rArm: [-0.1, 0.15, 0.98], rFore: [0.05, 0.15, 0.98], rUpLeg: [-0.08, 0.18, 0.98], rLeg: [-0.06, 0.16, 0.98] }) },
        { t: 1.0, pose: BASE_GUARD_POSE },
      ], p);
    }

    // 화이트제니 & 기본 정통 라운드하우스 하이킥!
    return samplePoseTrack([
      { t: 0.0, pose: makePose({ spine: [-0.08, -0.35, 0.12], rUpLeg: [-0.25, 0.35, 0.9], rLeg: [-0.2, -0.85, -0.48] }) },
      {
        t: 0.32, ease: 'snap',
        pose: makePose({
          rootZ: 0.24, rootRZ: 0.26, rootRX: -0.14,
          spine: [-0.14, -0.58, 0.22], chest: [-0.08, -0.32, 0.12], head: [0.08, 0.72, 0],
          lUpLeg: [0.12, -0.98, 0], lLeg: [0.1, -0.99, 0],
          rUpLeg: [-0.2, 0.42, 0.88], rLeg: [-0.16, 0.44, 0.88], // 정통 라운드하우스 하이킥!
          lArm: [0.35, -0.62, 0.7], lFore: [-0.2, 0.78, 0.58],
          rArm: [-0.62, -0.65, -0.42], rFore: [0.1, -0.35, 0.92],
        }),
      },
      { t: 0.68, pose: makePose({ rootZ: 0.2, rootRZ: 0.22, rootRX: -0.12, spine: [-0.12, -0.52, 0.2], rUpLeg: [-0.2, 0.42, 0.88], rLeg: [-0.16, 0.44, 0.88] }) },
      { t: 1.0, pose: BASE_GUARD_POSE },
    ], p);
  }

  // ==================== 5. 점프 & 공중 점프킥 (도우미 5인 + 주인공 차별화!) ====================
  if (state === 'jump') {
    return makePose({
      spine: [0.14, 0, 0],
      lArm: [0.38, -0.45, 0.8], lFore: [-0.15, 0.82, 0.55],
      rArm: [-0.38, -0.45, 0.8], rFore: [0.15, 0.82, 0.55],
      lUpLeg: [0.14, -0.2, 0.96], lLeg: [0.12, -0.92, -0.38],
      rUpLeg: [-0.14, -0.55, 0.82], rLeg: [-0.12, -0.82, -0.56],
    });
  }

  if (state === 'jumpKick') {
    if (ms === 'helper_nerd') {
      // 너드남: 양팔 만세로 휘저으며 두 발 뻗는 코믹 다이브 점프킥!
      return makePose({
        rootRX: -0.48,
        lArm: [0.45, 0.85, 0.2 + Math.sin(t * 20) * 0.3], lFore: [0.2, 0.95, 0.2],
        rArm: [-0.45, 0.85, 0.2 - Math.sin(t * 20) * 0.3], rFore: [-0.2, 0.95, 0.2],
        lUpLeg: [0.14, 0.12, 0.98], lLeg: [0.12, 0.1, 0.98],
        rUpLeg: [-0.14, 0.16, 0.98], rLeg: [-0.12, 0.14, 0.98],
      });
    }
    if (ms === 'helper_jebi') {
      // 제비남: 공중 180° 다리 찢기 댄스 스플릿 점프킥!
      return makePose({
        rootRX: -0.15, rootRY: 0.45,
        rUpLeg: [-0.2, 0.32, 0.92], rLeg: [-0.18, 0.32, 0.93],
        lUpLeg: [0.22, -0.15, -0.96], lLeg: [0.2, -0.18, -0.96], // 뒤로 180도 다리 찢기!
        rArm: [-0.35, 0.88, 0.32], rFore: [-0.15, 0.96, 0.22],
        lArm: [0.65, -0.35, 0.66],
      });
    }
    if (ms === 'helper_chubby') {
      // 비만남: 몸을 앞으로 수평 다이브해 배로 덮치는 100kg 바디프레스!
      return makePose({
        rootRX: 1.05,
        lArm: [0.85, -0.1, 0.5], lFore: [0.75, -0.1, 0.65],
        rArm: [-0.85, -0.1, 0.5], rFore: [-0.75, -0.1, 0.65],
        lUpLeg: [0.3, -0.82, -0.48], lLeg: [0.28, -0.82, -0.48],
        rUpLeg: [-0.3, -0.82, -0.48], rLeg: [-0.28, -0.82, -0.48],
      });
    }
    if (ms === 'helper_gymbro') {
      // 헬창남: 양발을 동시에 정면으로 꽂는 강철 트윈 드롭킥!
      return makePose({
        rootRX: -0.62,
        lUpLeg: [0.1, 0.25, 0.96], lLeg: [0.08, 0.24, 0.96],
        rUpLeg: [-0.1, 0.25, 0.96], rLeg: [-0.08, 0.24, 0.96],
        lArm: [0.92, 0.15, 0.3], lFore: [-0.25, 0.92, 0.22],
        rArm: [-0.92, 0.15, 0.3], rFore: [0.25, 0.92, 0.22],
      });
    }
    if (ms === 'helper_kkondae') {
      // 꼰대남: 왼손 뒷짐 + 오른손 삿대질하며 날아차는 라떼 플라잉 킥!
      return makePose({
        rootRX: -0.28,
        lArm: [0.28, -0.86, -0.42], lFore: [-0.72, -0.35, -0.6],
        rArm: [-0.08, 0.15, 0.98], rFore: [0.04, 0.15, 0.98],
        rUpLeg: [-0.06, 0.18, 0.98], rLeg: [-0.05, 0.16, 0.98],
        lUpLeg: [0.16, -0.45, 0.88], lLeg: [0.14, -0.9, -0.42],
      });
    }

    // 기본(주인공) 클래식 더블 드래곤 플라잉 점프킥!
    return makePose({
      rootRX: -0.34, spine: [-0.2, -0.4, 0], head: [0.2, 0.4, 0],
      rUpLeg: [-0.08, 0.24, 0.96], rLeg: [-0.06, 0.24, 0.96],
      lUpLeg: [0.18, -0.35, 0.92], lLeg: [0.15, -0.86, -0.48],
      lArm: [0.45, -0.42, 0.78], lFore: [-0.15, 0.82, 0.55],
      rArm: [-0.55, -0.68, -0.48], rFore: [0.1, -0.45, 0.88],
    });
  }

  // ==================== 6. 주인공 5인 고유 필살기 (SPECIAL) ====================
  if (state === 'special') {
    if (ms === 'jenny_pirate') {
      // 해적제니: 양팔 대짜로 뻗고 3바퀴 고속 회전하는 파이럿 데몰리션 휠윈드!
      return makePose({
        rootRY: p * Math.PI * 6,
        rootY: Math.sin(p * Math.PI) * 0.36,
        spine: [0.16, 0, 0],
        lArm: [0.98, 0.08, 0.18], lFore: [0.98, 0.08, 0.15],
        rArm: [-0.98, 0.08, 0.18], rFore: [-0.98, 0.08, 0.15],
        lUpLeg: [0.24, -0.88, 0.4], rUpLeg: [-0.24, -0.88, -0.4],
      });
    }
    if (ms === 'jenny_santa') {
      // 산타제니: 하늘 높이 점프해 별 모양(대짜!)으로 돌다가 바닥으로 쾅 내려찍는 스노우 스톰 폭발!
      const inAir = p < 0.72;
      const airY = inAir ? Math.sin((p / 0.72) * Math.PI) * 1.15 : -0.14;
      return makePose({
        rootY: airY,
        rootRY: inAir ? (p / 0.72) * Math.PI * 4 : Math.PI * 4,
        spine: [inAir ? -0.12 : 0.45, 0, 0],
        lArm: inAir ? [0.68, 0.72, 0.12] : [0.22, -0.48, 0.85],
        lFore: inAir ? [0.62, 0.76, 0.12] : [-0.12, -0.62, 0.78],
        rArm: inAir ? [-0.68, 0.72, 0.12] : [-0.22, -0.48, 0.85],
        rFore: inAir ? [-0.62, 0.76, 0.12] : [0.12, -0.62, 0.78],
        lUpLeg: inAir ? [0.55, -0.82, 0.15] : [0.22, -0.72, 0.66],
        lLeg: inAir ? [0.55, -0.82, 0.15] : [0.2, -0.94, -0.2],
        rUpLeg: inAir ? [-0.55, -0.82, 0.15] : [-0.22, -0.72, 0.66],
        rLeg: inAir ? [-0.55, -0.82, 0.15] : [-0.2, -0.94, -0.2],
      });
    }
    if (ms === 'jenny_school') {
      // 교복제니: 공중 전진 도약하며 왼발·오른발 4연속 초고속 라이트닝 킥 난사!
      const alt = Math.sin(p * Math.PI * 8);
      const air = Math.sin(p * Math.PI);
      return makePose({
        rootY: air * 0.68,
        rootZ: air * 0.45,
        rootRX: -0.2 * air,
        spine: [-0.16, alt * 0.35, 0],
        rUpLeg: alt > 0 ? [-0.08, 0.28, 0.95] : [-0.14, -0.42, 0.88],
        rLeg: alt > 0 ? [-0.06, 0.28, 0.95] : [-0.12, -0.88, -0.45],
        lUpLeg: alt <= 0 ? [0.08, 0.28, 0.95] : [0.14, -0.42, 0.88],
        lLeg: alt <= 0 ? [0.06, 0.28, 0.95] : [0.12, -0.88, -0.45],
        lArm: [0.35, -0.58, 0.74], lFore: [-0.2, 0.82, 0.54],
        rArm: [-0.35, -0.58, 0.74], rFore: [0.2, 0.82, 0.54],
      });
    }
    if (ms === 'jenny_maid') {
      // 메이드제니: 한 발로 서서 다리를 높게 든 4바퀴 우아한 발레 피루엣 스핀!
      return makePose({
        rootRY: p * Math.PI * 8,
        rootY: 0.06 + Math.sin(p * Math.PI) * 0.14,
        spine: [-0.08, 0, 0.14],
        lUpLeg: [0.06, -0.99, 0], lLeg: [0.04, -0.99, 0],
        rUpLeg: [-0.62, 0.68, 0.4], rLeg: [-0.62, 0.68, 0.4],
        lArm: [0.38, 0.9, 0.2], lFore: [0.15, 0.96, 0.2],
        rArm: [-0.95, 0.2, 0.22], rFore: [-0.96, 0.18, 0.2],
      });
    }

    // 화이트제니 & 기본: 공중 720° 드래곤 회오리 선풍각!
    return makePose({
      rootRY: p * Math.PI * 4,
      rootY: Math.sin(p * Math.PI) * 0.52,
      spine: [-0.14, 0, 0.18],
      rUpLeg: [-0.32, 0.24, 0.92], rLeg: [-0.3, 0.24, 0.92],
      lUpLeg: [0.18, -0.42, 0.88], lLeg: [0.16, -0.88, -0.45],
      lArm: [0.42, -0.52, 0.74], lFore: [-0.18, 0.8, 0.56],
      rArm: [-0.42, -0.52, 0.74], rFore: [0.18, 0.8, 0.56],
    });
  }

  // ==================== 7. 가드 / 피격 / 넉다운 / 기상 / 승리 ====================
  if (state === 'guard') {
    return makePose({
      rootY: -0.12,
      spine: [0.16, 0, 0], chest: [0.1, 0, 0], head: [0.08, 0, 0],
      lArm: [0.22, -0.52, 0.82], lFore: [-0.45, 0.82, 0.34], // 얼굴 앞 단단한 크로스 가드!
      rArm: [-0.22, -0.52, 0.82], rFore: [0.45, 0.82, 0.34],
      lUpLeg: [0.18, -0.78, 0.58], lLeg: [0.14, -0.96, 0.18],
      rUpLeg: [-0.18, -0.82, -0.52], rLeg: [-0.14, -0.82, -0.52],
    });
  }

  if (state === 'hit') {
    const recoil = Math.sin(Math.min(1, p * 1.4) * Math.PI);
    return makePose({
      rootZ: -0.24 * recoil, rootRX: -0.24 * recoil,
      spine: [-0.3 * recoil, 0.22 * recoil, 0], head: [-0.35 * recoil, -0.18 * recoil, 0],
      lArm: [0.75 * recoil + 0.2, -0.55, 0.3], lFore: [0.4, 0.2, 0.88],
      rArm: [-0.75 * recoil - 0.2, -0.55, 0.3], rFore: [-0.4, 0.2, 0.88],
    });
  }

  if (state === 'knockdown' || state === 'ko') {
    const fall = Math.min(1, Math.max(p * 2.2, t * 3.0));
    return makePose({
      rootRX: -Math.PI * 0.49 * fall,
      rootY: 0.14 * fall,
      spine: [-0.1, 0, 0], head: [0.18, 0.12, 0],
      lArm: [0.78, -0.55, 0.2], lFore: [0.72, -0.45, 0.5],
      rArm: [-0.78, -0.55, 0.2], rFore: [-0.72, -0.45, 0.5],
      lUpLeg: [0.18, -0.96, 0.18], lLeg: [0.16, -0.96, -0.15],
      rUpLeg: [-0.18, -0.96, 0.1], rLeg: [-0.16, -0.96, -0.12],
    });
  }

  if (state === 'getup') {
    const rise = 1 - p;
    return makePose({
      rootRX: -Math.PI * 0.45 * rise,
      rootY: 0.1 * rise,
      spine: [0.34 * (1 - rise), 0, 0],
      lUpLeg: [0.14, -0.65, 0.72], lLeg: [0.12, -0.94, -0.2],
    });
  }

  if (state === 'victory') {
    const pulse = Math.sin(t * 5.0) * 0.12;
    return makePose({
      rootY: Math.max(0, Math.sin(t * 5.0)) * 0.08,
      spine: [-0.1, 0, 0], head: [-0.12, 0, 0],
      lArm: [0.45, 0.86 + pulse, 0.22], lFore: [0.22, 0.95, 0.2],
      rArm: [-0.45, 0.86 - pulse, 0.22], rFore: [-0.22, 0.95, 0.2],
      lUpLeg: [0.16, -0.96, 0.18], rUpLeg: [-0.16, -0.96, -0.18],
    });
  }

  return BASE_GUARD_POSE;
}

// ==================== CharacterRig (해부학적 2-Bone Aim 솔버) ====================

export class CharacterRig {
  constructor({
    root,
    boneMap,
    isProcedural = true,
    sourceLabel = '임시 캐릭터',
    motionStyle = 'default',
  }) {
    this.container = new THREE.Group();
    this.container.name = 'CharacterRigContainer';
    this.modelRoot = root;
    this.container.add(this.modelRoot);

    this.boneMap = boneMap || {};
    this.isProcedural = isProcedural;
    this.sourceLabel = sourceLabel;
    this.motionStyle = motionStyle;

    // 1. 모델 루트 기준 초기 Rest Pose 로컬 회전 / 월드 회전 / 본 축 방향 캐싱!
    this.container.updateMatrixWorld(true);
    this.restLocalQuats = {};
    this.restWorldQuats = {};
    this.parentRestWorldQuats = {};
    this.parentRestWorldInv = {};
    this.restLimbDirWorld = {}; // 본 -> 자식 본 초기 월드 방향 (캐릭터 공간 기준)

    for (const [key, bone] of Object.entries(this.boneMap)) {
      if (!bone) continue;
      this.restLocalQuats[key] = bone.quaternion.clone();
      this.restWorldQuats[key] = bone.getWorldQuaternion(new THREE.Quaternion());
      const pq = new THREE.Quaternion();
      if (bone.parent) bone.parent.getWorldQuaternion(pq);
      this.parentRestWorldQuats[key] = pq;
      this.parentRestWorldInv[key] = pq.clone().invert();
    }

    // 팔·다리 본 체인의 초기 Rest 월드 방향(부모->자식) 측정
    const limbPairs = [
      ['leftArm', 'leftForeArm'],
      ['leftForeArm', 'leftHand'],
      ['rightArm', 'rightForeArm'],
      ['rightForeArm', 'rightHand'],
      ['leftUpLeg', 'leftLeg'],
      ['leftLeg', 'leftFoot'],
      ['rightUpLeg', 'rightLeg'],
      ['rightLeg', 'rightFoot'],
    ];
    for (const [a, b] of limbPairs) {
      if (this.boneMap[a] && this.boneMap[b]) {
        const p1 = new THREE.Vector3();
        const p2 = new THREE.Vector3();
        this.boneMap[a].getWorldPosition(p1);
        this.boneMap[b].getWorldPosition(p2);
        const dir = p2.sub(p1);
        if (dir.lengthSq() > 1e-6) {
          this.restLimbDirWorld[a] = dir.normalize();
        }
      }
    }

    // 피격 플래시 머티리얼 캐시
    this._flashMaterials = [];
    this.modelRoot.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.emissive) {
            this._flashMaterials.push({
              mat: m,
              baseEmissive: m.emissive.clone(),
              baseIntensity: m.emissiveIntensity ?? 0,
            });
          }
        });
      }
    });

    this.currentState = 'idle';
    this.stateTime = 0;
    this.hitFlashTimer = 0;

    // 재사용 임시 객체
    this._tmpEuler = new THREE.Euler();
    this._tmpQ1 = new THREE.Quaternion();
    this._tmpQ2 = new THREE.Quaternion();
    this._tmpQ3 = new THREE.Quaternion();
    this._tmpV1 = new THREE.Vector3();
    this._tmpRootInv = new THREE.Quaternion();
    this._tmpParentCharQ = new THREE.Quaternion();
  }

  static async create({
    candidates = [],
    customUrl = null,
    customFileName = null,
    palette = HERO_DEFAULT_PALETTE,
    scale = 1.0,
    isBoss = false,
    style = 'default',
    motionStyle = 'default',
  } = {}) {
    const urlsToTry = [];
    if (customUrl) urlsToTry.push({ url: customUrl, label: customFileName || '사용자 지정 GLB' });
    for (const c of candidates) urlsToTry.push({ url: c, label: c.replace(/^\.\//, '') });

    for (const item of urlsToTry) {
      const exists = await urlExists(item.url);
      if (!exists) continue;
      try {
        const gltf = await loadGltfAsync(item.url);
        const normalized = normalizeGlbTransform(gltf.scene, scale);
        const boneMap = mapGlbBones(gltf.scene);
        return new CharacterRig({
          root: normalized,
          boneMap,
          isProcedural: false,
          sourceLabel: item.label,
          motionStyle,
        });
      } catch (err) {
        console.warn(`[CharacterRig] GLB 로드 실패 (${item.url}), 폴백 전환:`, err);
      }
    }

    const proc = buildProceduralHumanoid(palette, { isBoss, scale, style });
    return new CharacterRig({
      root: proc.root,
      boneMap: proc.boneMap,
      isProcedural: true,
      sourceLabel: '임시 리깅 캐릭터 (GLB 미배치)',
      motionStyle,
    });
  }

  getBoneCount() {
    return Object.keys(this.boneMap).length;
  }

  triggerHitFlash(duration = 0.14) {
    this.hitFlashTimer = duration;
  }

  setState(stateName) {
    if (this.currentState !== stateName) {
      this.currentState = stateName;
      this.stateTime = 0;
    }
  }

  /**
   * 척추·가슴·머리 등 중심축 본: 캐릭터 공간 Euler 상대 회전 적용
   */
  _poseCoreBone(key, rotArr, lerpFactor) {
    const bone = this.boneMap[key];
    const restLocal = this.restLocalQuats[key];
    const p0 = this.parentRestWorldQuats[key];
    const p0Inv = this.parentRestWorldInv[key];
    if (!bone || !restLocal || !p0 || !p0Inv || !rotArr) return;

    this._tmpEuler.set(rotArr[0], rotArr[1], rotArr[2], 'XYZ');
    this._tmpQ1.setFromEuler(this._tmpEuler);
    this._tmpQ2.copy(p0Inv).multiply(this._tmpQ1).multiply(p0).multiply(restLocal);
    bone.quaternion.slerp(this._tmpQ2, lerpFactor);
  }

  /**
   * 해부학적 Limb Aiming Solver!
   * - 부모 본의 최신 회전을 반영해, 이 뼈(예: 상완 또는 전완, 허벅지 또는 정강이)가
   *   캐릭터 공간(+X 왼쪽, +Y 위, +Z 정면)에서 정확히 targetDirArr 방향을 가리키도록 로컬 회전 계산!
   * - Mixamo, VRM, Blender 등 본 축이 어떻게 회전·반전되어 있어도 1mm 오차 없이 완벽 조준!
   */
  _aimLimbBone(key, targetDirArr, lerpFactor) {
    const bone = this.boneMap[key];
    const restDir = this.restLimbDirWorld[key];
    const w0 = this.restWorldQuats[key];
    if (!bone || !restDir || !w0 || !targetDirArr) return;

    // 1. 목표 방향 정규화
    this._tmpV1.set(targetDirArr[0], targetDirArr[1], targetDirArr[2]);
    if (this._tmpV1.lengthSq() < 1e-6) return;
    this._tmpV1.normalize();

    // 2. Rest 월드 방향(restDir) -> 목표 캐릭터 공간 방향(_tmpV1)으로 돌리는 최단 회전 Q_aim
    this._tmpQ1.setFromUnitVectors(restDir, this._tmpV1);
    // 목표 캐릭터 공간 월드 회전: W_target_char = Q_aim * W0
    this._tmpQ2.copy(this._tmpQ1).multiply(w0);

    // 3. 부모 본의 "현재" 캐릭터 공간 회전 P_curr_char = inv(W_modelRoot) * W_parent
    bone.parent.updateMatrixWorld(true);
    bone.parent.getWorldQuaternion(this._tmpParentCharQ);
    this._tmpParentCharQ.premultiply(this._tmpRootInv);

    // 4. 로컬 목표 회전 L_target = inv(P_curr_char) * W_target_char
    this._tmpQ3.copy(this._tmpParentCharQ).invert().multiply(this._tmpQ2);
    bone.quaternion.slerp(this._tmpQ3, lerpFactor);
    bone.updateMatrixWorld(true);
  }

  update(dt, state = 'idle', progress = 0, speedRatio = 0) {
    this.setState(state);
    this.stateTime += dt;

    // 피격 플래시 처리
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const flashOn = this.hitFlashTimer > 0;
      for (const entry of this._flashMaterials) {
        if (flashOn) {
          entry.mat.emissive.setHex(0xff5544);
          entry.mat.emissiveIntensity = 0.65;
        } else {
          entry.mat.emissive.copy(entry.baseEmissive);
          entry.mat.emissiveIntensity = entry.baseIntensity;
        }
      }
    }

    const t = this.stateTime;
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const lerp = Math.min(1, dt * 20);

    // 현재 상태 + 캐릭터 스타일에 맞는 해부학적 포즈 계산
    const pose = buildActionPose(this.motionStyle, state, t, p, speedRatio);

    // 1. 루트 오프셋/회전 먼저 적용
    const snapSpin =
      state === 'special' ||
      (this.motionStyle === 'jenny_maid' && (state === 'punch2' || state === 'punch3')) ||
      (this.motionStyle === 'helper_jebi' && state === 'punch3');

    this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, pose.rootY || 0, lerp);
    this.modelRoot.position.z = THREE.MathUtils.lerp(this.modelRoot.position.z, pose.rootZ || 0, lerp);
    this.modelRoot.rotation.x = THREE.MathUtils.lerp(this.modelRoot.rotation.x, pose.rootRX || 0, lerp);
    this.modelRoot.rotation.y = snapSpin
      ? (pose.rootRY || 0)
      : THREE.MathUtils.lerp(this.modelRoot.rotation.y, pose.rootRY || 0, lerp);
    this.modelRoot.rotation.z = THREE.MathUtils.lerp(this.modelRoot.rotation.z, pose.rootRZ || 0, lerp);

    // 2. 모델 루트 월드 회전의 역행렬 캐싱 (계층 변환 기준점)
    this.modelRoot.updateMatrixWorld(true);
    this.modelRoot.getWorldQuaternion(this._tmpRootInv).invert();

    // 3. 중심축(척추 -> 가슴 -> 머리) 먼저 적용
    this._poseCoreBone('spine', pose.spine, lerp);
    this._poseCoreBone('chest', pose.chest, lerp);
    this._poseCoreBone('head', pose.head, lerp);
    this.modelRoot.updateMatrixWorld(true);

    // 4. 팔·다리 체인을 부모 -> 자식 순서대로 정확히 조준! (절대 꺾임/비틀림 없음!)
    this._aimLimbBone('leftArm', pose.lArm, lerp);
    this._aimLimbBone('leftForeArm', pose.lFore, lerp);
    this._aimLimbBone('rightArm', pose.rArm, lerp);
    this._aimLimbBone('rightForeArm', pose.rFore, lerp);

    this._aimLimbBone('leftUpLeg', pose.lUpLeg, lerp);
    this._aimLimbBone('leftLeg', pose.lLeg, lerp);
    this._aimLimbBone('rightUpLeg', pose.rUpLeg, lerp);
    this._aimLimbBone('rightLeg', pose.rLeg, lerp);
  }
}
