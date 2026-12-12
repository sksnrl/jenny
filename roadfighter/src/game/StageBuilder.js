import * as THREE from 'three';

export const STAGE_THEME_ENV = {
  alley: {
    sky: 0x0b1020,
    fog: 0x0b1020,
    sunColor: 0xfff1dc,
    sunIntensity: 1.55,
    rimColor: 0x38bdf8,
    hemiSky: 0x88b2ff,
    hemiGround: 0x261d30,
  },
  construction: {
    sky: 0x2b161b,
    fog: 0x381d1c,
    sunColor: 0xffb36b,
    sunIntensity: 1.7,
    rimColor: 0xf97316,
    hemiSky: 0xffc68a,
    hemiGround: 0x3b2418,
  },
  subway: {
    sky: 0x06161c,
    fog: 0x071a20,
    sunColor: 0xd8f8ff,
    sunIntensity: 1.45,
    rimColor: 0x2dd4bf,
    hemiSky: 0x7dd3fc,
    hemiGround: 0x10252b,
  },
  harbor: {
    sky: 0x081326,
    fog: 0x0b1c33,
    sunColor: 0xcbe3ff,
    sunIntensity: 1.5,
    rimColor: 0x60a5fa,
    hemiSky: 0x93c5fd,
    hemiGround: 0x162234,
  },
  nightclub: {
    sky: 0x14061f,
    fog: 0x190826,
    sunColor: 0xf9d5ff,
    sunIntensity: 1.45,
    rimColor: 0xec4899,
    hemiSky: 0xe879f9,
    hemiGround: 0x1e0b2e,
  },
  foundry: {
    sky: 0x240b06,
    fog: 0x2f1008,
    sunColor: 0xffa057,
    sunIntensity: 1.65,
    rimColor: 0xf97316,
    hemiSky: 0xfdba74,
    hemiGround: 0x3b1208,
  },
  highway: {
    sky: 0x070d1f,
    fog: 0x0a132c,
    sunColor: 0xdbeafe,
    sunIntensity: 1.45,
    rimColor: 0x38bdf8,
    hemiSky: 0x93c5fd,
    hemiGround: 0x171b2b,
  },
  chinatown: {
    sky: 0x1d090f,
    fog: 0x260d14,
    sunColor: 0xffdfb0,
    sunIntensity: 1.55,
    rimColor: 0xef4444,
    hemiSky: 0xfca5a5,
    hemiGround: 0x2b1214,
  },
  fortress: {
    sky: 0x120a1f,
    fog: 0x1a0e29,
    sunColor: 0xe9d5ff,
    sunIntensity: 1.45,
    rimColor: 0xa855f7,
    hemiSky: 0xc084fc,
    hemiGround: 0x1f0d1c,
  },
  final_sanctum: {
    sky: 0x1a050b,
    fog: 0x24070e,
    sunColor: 0xffe9a3,
    sunIntensity: 1.7,
    rimColor: 0xfacc15,
    hemiSky: 0xfde047,
    hemiGround: 0x360912,
  },
};

function createSignTexture(text, subText, bgColor, glowColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, 82);

  if (subText) {
    ctx.shadowBlur = 12;
    ctx.fillStyle = glowColor;
    ctx.font = 'bold 28px "Segoe UI", sans-serif';
    ctx.fillText(subText, canvas.width / 2, 142);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorTexture(theme = 'alley') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (theme === 'construction') {
    // 콘크리트 바닥 + 위아래 노랑/검정 공사 안전 사선
    ctx.fillStyle = '#4b4e54';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3500; i++) {
      const v = 64 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    // 상하 안전 띠
    [0, 472].forEach((yStart) => {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, yStart, 512, 40);
      ctx.fillStyle = '#18181b';
      for (let x = -40; x < 560; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, yStart);
        ctx.lineTo(x + 24, yStart);
        ctx.lineTo(x + 4, yStart + 40);
        ctx.lineTo(x - 20, yStart + 40);
        ctx.closePath();
        ctx.fill();
      }
    });
  } else if (theme === 'subway') {
    // 지하철 승강장 타일 + 노란 점자 안전선
    ctx.fillStyle = '#26343c';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, 512);
      ctx.moveTo(0, i); ctx.lineTo(512, i);
      ctx.stroke();
    }
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 46, 512, 32);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(0, 466, 512, 12);
  } else if (theme === 'harbor') {
    // 항구 부두 콘크리트 & 화물 구역 라인
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(0, y, 512, 4);
    }
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 32, 512, 10);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(36, 250, 160, 14);
    ctx.fillRect(290, 250, 160, 14);
  } else if (theme === 'nightclub') {
    // 네온 나이트클럽 LED 체크무늬 댄스 플로어!
    const tile = 64;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const even = (r + c) % 2 === 0;
        ctx.fillStyle = even ? '#1c1030' : '#2a1242';
        ctx.fillRect(c * tile, r * tile, tile, tile);
        ctx.strokeStyle = even ? 'rgba(236, 72, 153, 0.45)' : 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
      }
    }
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 14, 512, 8);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(0, 490, 512, 8);
  } else if (theme === 'foundry') {
    // R6 용광로 철판 바닥 + 붉은 용암 그레이팅
    ctx.fillStyle = '#241f1e';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#3f3835';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 22, 512, 22);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 28, 512, 8);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 474, 512, 16);
  } else if (theme === 'highway') {
    // R7 고속도로 다차선 아스팔트
    ctx.fillStyle = '#1e2433';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 22, 512, 10);
    ctx.fillRect(0, 480, 512, 10);
    ctx.fillStyle = '#e2e8f0';
    for (let x = 20; x < 512; x += 128) {
      ctx.fillRect(x, 168, 76, 10);
      ctx.fillRect(x, 334, 76, 10);
    }
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 248, 512, 14);
  } else if (theme === 'chinatown') {
    // R8 차이나타운 옥상 붉은 기와/석판 타일
    ctx.fillStyle = '#3b2422';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.strokeRect(x + 2, y + 2, 60, 60);
      }
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 18, 512, 18);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 478, 512, 12);
  } else if (theme === 'fortress') {
    // R9 드래곤 요새 흑요석 석판
    ctx.fillStyle = '#201b2c';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.28)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 512; i += 85) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 200, 512, 112);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 194, 512, 6);
    ctx.fillRect(0, 312, 512, 6);
  } else if (theme === 'final_sanctum') {
    // R10 최종 결전 황금 & 진홍 대리석 로열 카펫
    ctx.fillStyle = '#1f1218';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 130, 512, 252);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 122, 512, 10);
    ctx.fillRect(0, 380, 512, 10);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 128) {
      ctx.strokeRect(x + 16, 150, 96, 212);
    }
  } else {
    // 기본: R1 네온 뒷골목 아스팔트 도로
    ctx.fillStyle = '#252936';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) {
      const v = 32 + Math.floor(Math.random() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 26, 512, 8);
    ctx.fillRect(0, 478, 512, 8);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(40, 248, 175, 16);
    ctx.fillRect(295, 248, 175, 16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrickTexture(baseColor = '#4a2c2a', mortarColor = '#281817') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = mortarColor;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = baseColor;
      ctx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addNeonSign(stageGroup, x, y, z, text, subText, bg, glow, w = 4.6, h = 1.6) {
  const signTex = createSignTexture(text, subText, bg, glow);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissiveMap: signTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.92,
    roughness: 0.35,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.24), signMat);
  signBoard.position.set(x, y, z);
  stageGroup.add(signBoard);
}

// ==================== 테마별 배경 빌더 ====================

function buildAlleyBackdrop(stageGroup, stageLen) {
  const brickA = createBrickTexture('#5b3230', '#2b1817');
  const brickB = createBrickTexture('#354059', '#1c2333');
  const brickC = createBrickTexture('#4d3c2e', '#261e17');

  const buildings = [
    { x: -2, w: 8.5, h: 9.5, mat: brickA, sign: ['DRAGON DOJO', 'MARTIAL ARTS', '#120824', '#38bdf8'] },
    { x: 7.8, w: 9.2, h: 11.2, mat: brickB, sign: ['SLUM GARAGE', 'ROUND 01', '#1b0d14', '#f43f5e'] },
    { x: 17.8, w: 9.2, h: 10.2, mat: brickC, sign: ['NEON ARCADE', '24H OPEN', '#0c192c', '#22d3ee'] },
    { x: 27.6, w: 9.0, h: 11.8, mat: brickA, sign: ['RAMEN & BAR', 'TOKYO ALLEY', '#22100a', '#fb923c'] },
    { x: 37.4, w: 9.6, h: 12.6, mat: brickB, sign: ['ROPER GANG', 'MID-BOSS ZONE', '#12182b', '#22d3ee'] },
    { x: 47.6, w: 9.4, h: 10.6, mat: brickC, sign: ['BLACK WARRIORS', 'WAREHOUSE', '#210a0d', '#ef4444'] },
    { x: 57.6, w: 9.6, h: 11.5, mat: brickA, sign: ['FINAL GATE', 'DANGER AHEAD', '#17111a', '#f97316'] },
    { x: 68.4, w: 12.0, h: 13.4, mat: brickB, sign: ['IRON BOLO', 'BOSS TERRITORY', '#1e1605', '#facc15'] },
    { x: 80.2, w: 10.0, h: 11.2, mat: brickC, sign: ['ROUND 2 NEXT', 'STEEL ZONE', '#0f172a', '#fb923c'] },
  ];

  const windowOnMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.75 });
  const windowOffMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.45 });

  buildings.forEach((b, idx) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 4.4), new THREE.MeshStandardMaterial({ map: b.mat, roughness: 0.88 }));
    mesh.position.set(b.x, b.h / 2, -8.3);
    mesh.receiveShadow = true;
    stageGroup.add(mesh);

    const shutter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.7, 0.25), shutterMat);
    shutter.position.set(b.x - 1.5, 1.45, -6.05);
    stageGroup.add(shutter);

    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 1.45, 0.14),
          (idx + row + col) % 2 === 0 ? windowOnMat : windowOffMat
        );
        win.position.set(b.x + col * 2.2, 5.2 + row * 2.4, -6.08);
        stageGroup.add(win);
      }
    }

    if (b.sign) addNeonSign(stageGroup, b.x + 1.1, 3.65, -5.92, b.sign[0], b.sign[1], b.sign[2], b.sign[3]);
  });

  addStreetLamps(stageGroup, stageLen, 0xfbbf24);
}

function buildConstructionBackdrop(stageGroup, stageLen) {
  const beamMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.55, metalness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.65 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.35 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });

  // 철골 프레임 타워 & 건설 비계 구조물
  for (let x = -2; x <= stageLen + 8; x += 11) {
    // 콘크리트 교각
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11.5, 1.6), concreteMat);
    pillar.position.set(x, 5.75, -7.2);
    stageGroup.add(pillar);

    // 붉은 H-빔 수직/수평 트러스
    const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 12.5, 0.45), beamMat);
    vBeam.position.set(x + 5.2, 6.25, -7.5);
    stageGroup.add(vBeam);

    for (let h = 3.2; h <= 9.6; h += 3.2) {
      const hBeam = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.4, 0.5), beamMat);
      hBeam.position.set(x + 5.2, h, -7.3);
      stageGroup.add(hBeam);
    }

    // 대각선 철골 가새
    const brace = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 0.24), steelMat);
    brace.position.set(x + 2.6, 4.8, -7.1);
    brace.rotation.z = 0.52;
    stageGroup.add(brace);
  }

  // 노란 대형 타워 크레인 실루엣 2대
  [20, 56].forEach((cx) => {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.1, 15, 1.1), yellowMat);
    mast.position.set(cx, 7.5, -10.5);
    stageGroup.add(mast);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(18, 0.9, 0.9), yellowMat);
    jib.position.set(cx + 4, 13.8, -10.5);
    stageGroup.add(jib);
  });

  // 공사 안전 바리케이드
  for (let x = 2; x <= stageLen + 4; x += 8) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 0.25), yellowMat);
    barrier.position.set(x, 0.65, -3.7);
    stageGroup.add(barrier);
  }

  // 공사 현장 간판
  const signs = [
    [8, 'STEEL ZONE', 'ROUND 02', '#261408', '#f97316'],
    [24, 'HARD HAT AREA', 'CAUTION', '#261d05', '#facc15'],
    [38, 'FOREMAN REX', 'MID-BOSS SITE', '#261208', '#fb923c'],
    [54, 'HIGH VOLTAGE', 'DANGER', '#2b0f0f', '#ef4444'],
    [66, 'BULLDOZER GORO', 'BOSS CRANE', '#241805', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 4.2, -5.8, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xf97316);
}

function buildSubwayBackdrop(stageGroup, stageLen) {
  // 지하철 터널 벽면 (짙은 청록/타일)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x16242c, roughness: 0.72, metalness: 0.25 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(stageLen + 28, 12, 1.2), wallMat);
  backWall.position.set(stageLen / 2, 6, -9.8);
  stageGroup.add(backWall);

  // 지하철 열차 4량 정차!
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, emissive: 0x14b8a6, emissiveIntensity: 0.45 });
  const trainWinMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.95 });

  for (let x = 2; x <= stageLen + 6; x += 17.5) {
    const car = new THREE.Group();
    car.position.set(x, 0.3, -6.9);

    const body = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.6, 2.8), trainBodyMat);
    body.position.y = 2.0;
    car.add(body);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(15.3, 0.42, 2.86), trainStripeMat);
    stripe.position.y = 1.2;
    car.add(stripe);

    // 객차 창문 5개
    for (let wx = -5.6; wx <= 5.6; wx += 2.8) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 0.14), trainWinMat);
      win.position.set(wx, 2.35, 1.42);
      car.add(win);
    }
    stageGroup.add(car);
  }

  // 승강장 강철 기둥 & 청록 LED 천장 빔
  const colMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x99f6e4, emissive: 0x2dd4bf, emissiveIntensity: 1.8 });

  for (let x = 0; x <= stageLen + 4; x += 10) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), colMat);
    col.position.set(x, 4.25, -4.3);
    stageGroup.add(col);

    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.5, 0.14), ledMat);
    ledStrip.position.set(x, 3.2, -3.92);
    stageGroup.add(ledStrip);
  }

  const signs = [
    [8, 'METRO DEPOT', 'ROUND 03 · LINE 4', '#061f24', '#2dd4bf'],
    [23, 'EXPRESS TRACK', 'KEEP CLEAR', '#091b2b', '#38bdf8'],
    [37, 'RAIL PHANTOM', 'MID-BOSS PLATFORM', '#08202c', '#22d3ee'],
    [52, 'HIGH VOLTAGE', 'THIRD RAIL', '#141b29', '#a78bfa'],
    [66, 'CONDUCTOR VOLT', 'BOSS TERMINAL', '#06211e', '#2dd4bf'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 5.4, -4.8, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0x2dd4bf);
}

function buildHarborBackdrop(stageGroup, stageLen) {
  // 뒤쪽 밤바다 수면
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x0c2444,
    emissive: 0x071a33,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.75,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(stageLen + 40, 26), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(stageLen / 2, -0.35, -18);
  stageGroup.add(sea);

  // 알록달록한 거대 3D 화물 컨테이너 스택!
  const containerColors = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xc2410c, 0x0f766e, 0x4338ca];
  let ci = 0;
  for (let x = -1; x <= stageLen + 8; x += 9.4) {
    const c1Mat = new THREE.MeshStandardMaterial({
      color: containerColors[ci++ % containerColors.length],
      roughness: 0.58,
      metalness: 0.42,
    });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.0, 3.2), c1Mat);
    lower.position.set(x, 1.65, -7.2);
    lower.castShadow = true;
    stageGroup.add(lower);

    // 2단 컨테이너 적재 (일부 구간)
    if (ci % 3 !== 0) {
      const c2Mat = new THREE.MeshStandardMaterial({
        color: containerColors[(ci + 2) % containerColors.length],
        roughness: 0.58,
        metalness: 0.42,
      });
      const upper = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.0, 3.2), c2Mat);
      upper.position.set(x + 0.6, 4.65, -7.4);
      stageGroup.add(upper);
    }
  }

  // 부두 쇠말뚝(볼라드)
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
  for (let x = 2; x <= stageLen + 4; x += 7.5) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 10), bollardMat);
    bollard.position.set(x, 0.45, -3.5);
    stageGroup.add(bollard);
  }

  const signs = [
    [8, 'CARGO PIER 07', 'ROUND 04', '#08182e', '#60a5fa'],
    [23, 'SMUGGLER DOCK', 'CUSTOMS ZONE', '#1e130c', '#fb923c'],
    [37, 'ANCHOR JACK', 'MID-BOSS BERTH', '#0a1e33', '#38bdf8'],
    [52, 'HEAVY FREIGHT', 'KEEP OUT', '#1a120a', '#facc15'],
    [66, 'CAPTAIN KRAKEN', 'BOSS VESSEL', '#0b1930', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 4.4, -5.45, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0x60a5fa);
}

function buildNightclubBackdrop(stageGroup, stageLen) {
  // VIP 클럽 벽면 (딥 퍼플 벨벳)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x240b36, roughness: 0.65, metalness: 0.2 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(stageLen + 28, 12, 1.5), wallMat);
  wall.position.set(stageLen / 2, 6, -8.5);
  stageGroup.add(wall);

  // 대형 서브우퍼 스피커 월 + 네온 이퀄라이저 바
  const spkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.5 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
  const eqColors = [0xec4899, 0xa855f7, 0x38bdf8, 0xfacc15];

  for (let x = 0; x <= stageLen + 6; x += 11) {
    // 스피커 타워
    const spk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 5.4, 1.4), spkMat);
    spk.position.set(x, 2.85, -7.0);
    stageGroup.add(spk);

    [1.6, 3.8].forEach((sy) => {
      const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.2, 16), coneMat);
      woofer.rotation.x = Math.PI / 2;
      woofer.position.set(x, sy, -6.28);
      stageGroup.add(woofer);
    });

    // 네온 이퀄라이저 기둥
    for (let b = 0; b < 4; b++) {
      const h = 2.0 + ((x + b * 3) % 4) * 1.1;
      const barMat = new THREE.MeshStandardMaterial({
        color: eqColors[b],
        emissive: eqColors[b],
        emissiveIntensity: 1.4,
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.65, h, 0.25), barMat);
      bar.position.set(x + 3.4 + b * 1.05, h / 2 + 0.3, -7.5);
      stageGroup.add(bar);
    }

    // 빛나는 디스코 미러볼/천장 링
    const disco = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 1),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe879f9,
        emissiveIntensity: 0.9,
        metalness: 0.9,
        roughness: 0.1,
      })
    );
    disco.position.set(x + 5, 7.6, -3.5);
    stageGroup.add(disco);
  }

  const signs = [
    [8, 'CLUB DRAGON', 'ROUND 05 · VIP', '#24072b', '#ec4899'],
    [23, 'MIDNIGHT LOUNGE', 'MEMBERS ONLY', '#150a30', '#a855f7'],
    [37, 'DJ VIPER', 'MID-BOSS STAGE', '#0c1633', '#38bdf8'],
    [52, 'VELVET ROOM', 'HIGH ROLLERS', '#290724', '#f472b6'],
    [66, 'EMPEROR VEX', 'CLUB BOSS THRONE', '#241405', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 4.9, -6.1, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xec4899);
}

function buildFoundryBackdrop(stageGroup, stageLen) {
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.65, metalness: 0.6 });
  const lavaMat = new THREE.MeshStandardMaterial({ color: 0xff6b00, emissive: 0xf97316, emissiveIntensity: 2.0 });

  // 뒤쪽 흐르는 용암 수로
  const lavaTrench = new THREE.Mesh(new THREE.PlaneGeometry(stageLen + 30, 5.5), lavaMat);
  lavaTrench.rotation.x = -Math.PI / 2;
  lavaTrench.position.set(stageLen / 2, 0.04, -6.5);
  stageGroup.add(lavaTrench);

  // 거대 용광로 사일로 & 굴뚝 파이프
  for (let x = -2; x <= stageLen + 8; x += 11.5) {
    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 12.5, 14), ironMat);
    furnace.position.set(x, 6.25, -10.2);
    stageGroup.add(furnace);

    const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.0, 0.4), lavaMat);
    coreGlow.position.set(x, 3.0, -7.6);
    stageGroup.add(coreGlow);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 11.5, 10), ironMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(x + 5.7, 7.6, -8.5);
    stageGroup.add(pipe);
  }

  const signs = [
    [8, 'MOLTEN FOUNDRY', 'ROUND 06 · 1500°C', '#2b0d06', '#f97316'],
    [24, 'SMELTER LINE', 'EXTREME HEAT', '#2b1005', '#facc15'],
    [38, 'MAGMA FORGE', 'MID-BOSS FURNACE', '#2e0b08', '#ef4444'],
    [54, 'SLAG SECTOR', 'NO ENTRY', '#240f06', '#fb923c'],
    [66, 'IRON VULCAN', 'BOSS CRUCIBLE', '#2b1304', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 5.1, -6.0, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xf97316);
}

function buildHighwayBackdrop(stageGroup, stageLen) {
  // 고속도로 가드레일 + 야경 도시 실루엣
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.35 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(stageLen + 28, 0.48, 0.22), railMat);
  rail.position.set(stageLen / 2, 0.95, -3.55);
  stageGroup.add(rail);

  // 배경 차선의 3D 폭주 트럭 & 스포츠카 실루엣
  const carColors = [0xdc2626, 0x2563eb, 0xeab308, 0x16a34a, 0x9333ea];
  const headLightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 2.2 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xef4444, emissiveIntensity: 2.0 });

  for (let x = 2; x <= stageLen + 6; x += 14) {
    const car = new THREE.Group();
    car.position.set(x, 0.2, -6.4);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.35, 2.0),
      new THREE.MeshStandardMaterial({ color: carColors[Math.round(x) % carColors.length], metalness: 0.55, roughness: 0.35 })
    );
    body.position.y = 0.85;
    car.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 1.8), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
    cabin.position.set(-0.2, 1.85, 0);
    car.add(cabin);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.35, 1.6), headLightMat);
    hl.position.set(2.22, 0.85, 0);
    car.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.35, 1.6), tailLightMat);
    tl.position.set(-2.22, 0.85, 0);
    car.add(tl);
    stageGroup.add(car);
  }

  // 원경 고층 빌딩 스카이라인
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x111a33, roughness: 0.85 });
  for (let x = -4; x <= stageLen + 10; x += 8.5) {
    const h = 9 + ((Math.round(x) * 3) % 9);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(6.5, h, 3.5), skyMat);
    tower.position.set(x, h / 2 - 1, -13.5);
    stageGroup.add(tower);
  }

  const signs = [
    [8, 'HIGHWAY 99', 'ROUND 07 · EXPRESS', '#052e16', '#4ade80'],
    [24, 'EXIT 07 NORTH', 'NITRO LANE', '#052e16', '#38bdf8'],
    [38, 'TURBO KNIGHT', 'MID-BOSS JUNCTION', '#0c1c36', '#22d3ee'],
    [54, 'SPEED LIMIT NONE', 'BIKER ZONE', '#240b12', '#f43f5e'],
    [66, 'ROAD WARLORD', 'BOSS OVERPASS', '#241405', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 5.2, -5.8, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0x38bdf8);
}

function buildChinatownBackdrop(stageGroup, stageLen) {
  const redWoodMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.65 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 });
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff3b30, emissiveIntensity: 1.9 });

  // 동양 누각 지붕 & 붉은 기둥 + 빛나는 붉은 홍등!
  for (let x = -1; x <= stageLen + 8; x += 10.5) {
    const pavilion = new THREE.Mesh(new THREE.BoxGeometry(8.5, 6.2, 3.5), new THREE.MeshStandardMaterial({ color: 0x451a1a, roughness: 0.8 }));
    pavilion.position.set(x, 3.1, -8.5);
    stageGroup.add(pavilion);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 2.4, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 7.2, -8.5);
    stageGroup.add(roof);

    [-3.2, 3.2].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 6.2, 10), redWoodMat);
      col.position.set(x + px, 3.1, -6.5);
      stageGroup.add(col);
    });

    // 줄줄이 달린 홍등 2개
    [-1.6, 1.6].forEach((lx) => {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), lanternMat);
      lantern.scale.set(1, 1.25, 1);
      lantern.position.set(x + lx, 4.9, -4.6);
      stageGroup.add(lantern);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 10), goldMat);
      cap.position.set(x + lx, 5.45, -4.6);
      stageGroup.add(cap);
    });
  }

  const signs = [
    [8, 'GOLDEN DRAGON', 'ROUND 08 · ROOFTOP', '#2b0909', '#facc15'],
    [24, 'CRIMSON LOTUS', 'MARTIAL HALL', '#2b080e', '#ef4444'],
    [38, 'MASTER FANG', 'MID-BOSS PAVILION', '#2b1305', '#fb923c'],
    [54, 'CLOUD TEMPLE', 'SKY GATE', '#240b0b', '#facc15'],
    [66, 'GRANDMASTER LONG', 'BOSS SANCTUARY', '#2b0707', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 3.8, -6.2, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xef4444);
}

function buildFortressBackdrop(stageGroup, stageLen) {
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x262033, roughness: 0.85, metalness: 0.2 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 });
  const fireMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xff5500, emissiveIntensity: 2.2 });

  // 육중한 흑요석 요새 성벽 & 총안
  const wall = new THREE.Mesh(new THREE.BoxGeometry(stageLen + 28, 9.5, 3.5), stoneMat);
  wall.position.set(stageLen / 2, 4.75, -8.8);
  stageGroup.add(wall);

  for (let x = -2; x <= stageLen + 8; x += 9.5) {
    // 성벽 망루 기둥
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 12.2, 4.2), stoneMat);
    tower.position.set(x, 6.1, -8.2);
    stageGroup.add(tower);

    // 붉은 요새 깃발
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.2, 0.1), bannerMat);
    flag.position.set(x, 5.2, -6.0);
    stageGroup.add(flag);

    // 불타는 화로 기둥
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 1.8, 10), stoneMat);
    brazier.position.set(x + 4.7, 0.9, -4.1);
    stageGroup.add(brazier);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 8), fireMat);
    flame.position.set(x + 4.7, 2.25, -4.1);
    stageGroup.add(flame);
  }

  const signs = [
    [8, 'DRAGON FORTRESS', 'ROUND 09 · OUTER WALL', '#1c0c29', '#a855f7'],
    [24, 'OBSIDIAN KEEP', 'ELITE GUARD', '#240b18', '#f43f5e'],
    [38, 'DARK SHOGUN', 'MID-BOSS GATE', '#210b1c', '#facc15'],
    [54, 'INNER CITADEL', 'NO RETURN', '#1d0a26', '#c084fc'],
    [66, 'GATEKEEPER TITAN', 'BOSS BASTION', '#2b0909', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 5.0, -6.8, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xa855f7);
}

function buildFinalSanctumBackdrop(stageGroup, stageLen) {
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0x1c0d14, roughness: 0.32, metalness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.2 });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xf43f5e, emissiveIntensity: 1.9 });

  const wall = new THREE.Mesh(new THREE.BoxGeometry(stageLen + 28, 13, 2.5), marbleMat);
  wall.position.set(stageLen / 2, 6.5, -9.2);
  stageGroup.add(wall);

  for (let x = -1; x <= stageLen + 8; x += 10) {
    // 황금 장식 신전 기둥
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 11, 12), marbleMat);
    col.position.set(x, 5.5, -6.6);
    stageGroup.add(col);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.45, 12), goldMat);
    ring.position.set(x, 2.2, -6.6);
    stageGroup.add(ring);

    const ringTop = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.45, 12), goldMat);
    ringTop.position.set(x, 8.8, -6.6);
    stageGroup.add(ringTop);

    // 떠 있는 진홍 에너지 크리스탈
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), crystalMat);
    crystal.position.set(x + 5, 4.8, -6.8);
    stageGroup.add(crystal);
  }

  // 최종 보스 황금 옥좌 (x=68)
  const throneBase = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.4, 3.6), marbleMat);
  throneBase.position.set(67, 0.7, -6.5);
  stageGroup.add(throneBase);
  const throneBack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 0.8), goldMat);
  throneBack.position.set(67, 4.2, -7.6);
  stageGroup.add(throneBack);

  const signs = [
    [8, 'SHADOW EMPIRE', 'FINAL ROUND 10', '#2b060b', '#facc15'],
    [24, 'ROYAL SANCTUM', 'ULTIMATE TRIAL', '#29070e', '#ef4444'],
    [38, 'SHADOW GENERAL', 'FINAL MID-BOSS', '#2b0908', '#facc15'],
    [54, 'EMPEROR HALL', 'THE LAST FIGHT', '#24050a', '#f43f5e'],
    [66, 'SHADOW EMPEROR', 'FINAL BOSS THRONE', '#291504', '#facc15'],
  ];
  signs.forEach(([x, t, s, bg, gl]) => addNeonSign(stageGroup, x, 5.6, -7.2, t, s, bg, gl));
  addStreetLamps(stageGroup, stageLen, 0xfacc15);
}

function addStreetLamps(stageGroup, stageLen, glowHex) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: glowHex,
    emissiveIntensity: 2.0,
  });

  for (let x = 1; x <= stageLen + 4; x += 11) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.6, 8), poleMat);
    pole.position.set(x, 2.8, -3.55);
    pole.castShadow = true;
    stageGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 1.1), poleMat);
    arm.position.set(x, 5.55, -3.05);
    stageGroup.add(arm);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.32), lampGlowMat);
    lamp.position.set(x, 5.45, -2.55);
    stageGroup.add(lamp);

    if (Math.round(x) % 22 <= 2) {
      const light = new THREE.PointLight(glowHex, 8.5, 16.5, 1.65);
      light.position.set(x, 5.1, -2.2);
      stageGroup.add(light);
    }
  }
}

// ==================== 라운드 1~10 테마별 지형지물(장애물·파괴물·폭발물·기믹) 빌더 ====================

function buildObstacleMesh(kind, theme) {
  const g = new THREE.Group();
  let hx = 0.8;
  let hz = 0.5;
  let height = 0.95;

  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });

  if (kind === 'dumpster') {
    // R1 뒷골목 쓰레기 수거함
    hx = 1.05; hz = 0.58; height = 1.15;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.15), new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.65, metalness: 0.3 }));
    body.position.y = 0.525; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.14, 1.22), darkMetal);
    lid.position.y = 1.1; g.add(lid);
  } else if (kind === 'car_wreck') {
    // R1/R7 정차된 폐차/도로 차량
    hx = 1.55; hz = 0.72; height = 1.1;
    const carColor = theme === 'highway' ? 0xeab308 : 0x3b82f6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.72, 1.42), new THREE.MeshStandardMaterial({ color: carColor, roughness: 0.42, metalness: 0.55 }));
    body.position.y = 0.52; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.48, 1.24), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 }));
    roof.position.set(-0.15, 1.08, 0); roof.castShadow = true; g.add(roof);
    [-1.0, 1.0].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.52, 12), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
      wheel.rotation.x = Math.PI / 2; wheel.position.set(wx, 0.28, 0); g.add(wheel);
    });
  } else if (kind === 'concrete_barrier') {
    // R1/R2/R7 콘크리트 방호벽 (위험 띠 포함)
    hx = 1.15; hz = 0.4; height = 0.88;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.84, 0.78), concrete);
    base.position.y = 0.42; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.16, 0.8), yellow);
    stripe.position.y = 0.68; g.add(stripe);
  } else if (kind === 'steel_pipes') {
    // R2 건설 현장 철골 파이프 묶음
    hx = 1.25; hz = 0.5; height = 0.86;
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.65 });
    [[-0.22, 0.24], [0.22, 0.24], [0, 0.62]].forEach(([pz, py]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.5, 12), pipeMat);
      p.rotation.z = Math.PI / 2; p.position.set(0, py, pz); p.castShadow = true; g.add(p);
    });
  } else if (kind === 'subway_bench') {
    // R3 지하철 승강장 벤치
    hx = 1.15; hz = 0.42; height = 0.65;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 0.78), new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.45, metalness: 0.35 }));
    seat.position.y = 0.56; seat.castShadow = true; g.add(seat);
    [-0.9, 0.9].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, 0.66), darkMetal);
      leg.position.set(lx, 0.27, 0); g.add(leg);
    });
  } else if (kind === 'ticket_kiosk') {
    // R3 지하철 발권기/개찰구 기둥
    hx = 0.65; hz = 0.45; height = 1.45;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.45, 0.86), darkMetal);
    box.position.y = 0.725; box.castShadow = true; g.add(box);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 0.08), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.0 }));
    screen.position.set(0, 1.02, 0.44); g.add(screen);
  } else if (kind === 'cargo_pallet') {
    // R4 항구 화물 팔레트 상자 스택
    hx = 0.95; hz = 0.62; height = 1.05;
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.24), wood);
    pallet.position.y = 0.08; g.add(pallet);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.88, 1.1), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6, metalness: 0.25 }));
    cargo.position.y = 0.6; cargo.castShadow = true; cargo.receiveShadow = true; g.add(cargo);
  } else if (kind === 'anchor_coil') {
    // R4 항구 대형 쇠닻 & 밧줄 코일
    hx = 0.68; hz = 0.62; height = 0.85;
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.72, 14), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 }));
    coil.position.y = 0.36; coil.castShadow = true; g.add(coil);
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.95, 10), darkMetal);
    bollard.position.y = 0.475; g.add(bollard);
  } else if (kind === 'vip_sofa') {
    // R5 나이트클럽 VIP 벨벳 소파
    hx = 1.2; hz = 0.52; height = 0.82;
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x9d174d, roughness: 0.72 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.46, 0.96), sofaMat);
    seat.position.y = 0.23; seat.castShadow = true; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 0.24), sofaMat);
    back.position.set(0, 0.62, -0.36); g.add(back);
    const neonTrim = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.06, 0.98), new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 1.2 }));
    neonTrim.position.y = 0.06; g.add(neonTrim);
  } else if (kind === 'foundry_anvil') {
    // R6 용광로 거대 강철 모루 / 쇳물 가마
    hx = 0.85; hz = 0.55; height = 1.0;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.95, 1.05), new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.55, metalness: 0.75 }));
    base.position.y = 0.475; base.castShadow = true; g.add(base);
    const molten = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.72), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xff5500, emissiveIntensity: 1.8 }));
    molten.position.y = 0.98; g.add(molten);
  } else if (kind === 'rooftop_vent') {
    // R8 차이나타운 옥상 환기구/기와 석등
    hx = 0.88; hz = 0.58; height = 1.0;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 1.15), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.55 }));
    box.position.y = 0.475; box.castShadow = true; g.add(box);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), darkMetal);
    fan.position.y = 0.98; g.add(fan);
  } else if (kind === 'stone_lion') {
    // R8/R9 동양 돌사자 석상 / 요새 석조 받침대
    hx = 0.72; hz = 0.55; height = 1.25;
    const stone = new THREE.MeshStandardMaterial({ color: theme === 'fortress' ? 0x3b2f4d : 0x78716c, roughness: 0.85 });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 1.05), stone);
    ped.position.y = 0.375; ped.castShadow = true; g.add(ped);
    const statue = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.6 }));
    statue.position.y = 1.05; statue.castShadow = true; g.add(statue);
  } else if (kind === 'royal_obelisk') {
    // R10 최종 결전 황금·진홍 에너지 오벨리스크 제단
    hx = 0.75; hz = 0.6; height = 1.35;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.82, 1.15), new THREE.MeshStandardMaterial({ color: 0x261018, roughness: 0.35, metalness: 0.5 }));
    ped.position.y = 0.41; ped.castShadow = true; g.add(ped);
    const goldRing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.2), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
    goldRing.position.y = 0.82; g.add(goldRing);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xf43f5e, emissiveIntensity: 1.6 }));
    orb.position.y = 1.28; g.add(orb);
  } else {
    const fallback = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.0), concrete);
    fallback.position.y = 0.45; fallback.castShadow = true; g.add(fallback);
  }

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2.15, hz * 2.15), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  g.add(shadow);

  return { mesh: g, hx, hz, height };
}

function buildDestructibleMesh(kind, propMainColor, explosive = false) {
  const group = new THREE.Group();
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  let bodyMesh = null;

  if (explosive) {
    // 💥 폭발 드럼통 (강렬한 빨간 통 + 깜빡이는 경고 띠 & 위험 심볼!)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.45,
    });
    bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.08, 14), mat);
    bodyMesh.position.y = 0.54; bodyMesh.castShadow = true; group.add(bodyMesh);

    const warnMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.22, 14), warnMat);
    band.position.y = 0.56; group.add(band);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff3b30, emissiveIntensity: 2.0 }));
    cap.position.y = 1.12; group.add(cap);
  } else if (kind === 'crate') {
    // 나무 화물 상자
    bodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.88, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 })
    );
    bodyMesh.position.y = 0.44; bodyMesh.castShadow = true; group.add(bodyMesh);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.14, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
    );
    frame.position.y = 0.44; group.add(frame);
  } else if (kind === 'vending') {
    // 네온 자판기 / 보급 머신
    bodyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 1.38, 0.72),
      new THREE.MeshStandardMaterial({ color: propMainColor, roughness: 0.42, metalness: 0.35 })
    );
    bodyMesh.position.y = 0.69; bodyMesh.castShadow = true; group.add(bodyMesh);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.76, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.9 })
    );
    glass.position.set(0, 0.84, 0.36); group.add(glass);
  } else if (kind === 'table') {
    // 클럽 VIP 네온 칵테일 테이블
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xdb2777, emissiveIntensity: 0.55, roughness: 0.2 })
    );
    top.position.y = 0.85; top.castShadow = true; group.add(top);
    bodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 0.84, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 }));
    bodyMesh.position.y = 0.42; group.add(bodyMesh);
  } else if (kind === 'urn') {
    // 차이나타운/요새/신전 황금 장식 도자기 항아리
    bodyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 14, 12),
      new THREE.MeshStandardMaterial({ color: propMainColor, roughness: 0.32, metalness: 0.35 })
    );
    bodyMesh.scale.set(0.95, 1.25, 0.95);
    bodyMesh.position.y = 0.54; bodyMesh.castShadow = true; group.add(bodyMesh);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 }));
    rim.position.y = 1.08; group.add(rim);
  } else {
    // 기본 드럼통
    bodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.05, 14),
      new THREE.MeshStandardMaterial({ color: propMainColor, roughness: 0.5, metalness: 0.38 })
    );
    bodyMesh.position.y = 0.525; bodyMesh.castShadow = true; group.add(bodyMesh);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.435, 0.435, 0.18, 14),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    stripe.position.y = 0.54; group.add(stripe);
  }

  return { group, bodyMesh };
}

function buildHazardMesh(type) {
  const group = new THREE.Group();
  let radius = 0.95;

  if (type === 'jump_pad') {
    // 🚀 점프 패드 (밟으면 슈퍼 점프!)
    radius = 0.88;
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.86, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
    );
    base.position.y = 0.07; group.add(base);
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.65, 18),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.15; group.add(glow);
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.38, 6),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.4 })
    );
    arrow.position.y = 0.48; group.add(arrow);
    group.userData.animPart = arrow;
  } else if (type === 'hazard_lava') {
    // 🔥 용암/화염 균열 지대 (밟으면 화상 피해!)
    radius = 1.05;
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 18),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
    );
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.03; group.add(pool);
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 })
    );
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.04; group.add(inner);
    group.userData.animPart = inner;
  } else {
    // ⚡ 고압 감전 그릴 (밟으면 감전 스턴!)
    radius = 0.98;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.08, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.65, roughness: 0.35 })
    );
    plate.position.y = 0.04; group.add(plate);
    const sparkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.62, 16),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    sparkRing.rotation.x = -Math.PI / 2; sparkRing.position.y = 0.095; group.add(sparkRing);
    group.userData.animPart = sparkRing;
  }

  return { group, radius };
}

/**
 * 1~10라운드 각 테마에 맞춘 다양한 지형지물 배치 테이블 생성
 * (전투 구역 중앙 시야/동선을 막지 않으면서 전략적 엄폐·점프·폭발·기믹 재미를 제공!)
 */
function getThemeTerrainLayout(theme) {
  const map = {
    alley: {
      destructKind: 'vending',
      obstacles: [
        { kind: 'dumpster', x: 7.2, z: -2.05 },
        { kind: 'concrete_barrier', x: 21.5, z: 2.35 },
        { kind: 'car_wreck', x: 36.2, z: -2.05 },
        { kind: 'dumpster', x: 50.5, z: 2.4 },
        { kind: 'concrete_barrier', x: 63.5, z: -2.05 },
      ],
      explosives: [
        { x: 13.8, z: 2.2 },
        { x: 39.2, z: 2.25 },
        { x: 65.8, z: 2.2 },
      ],
      hazards: [
        { type: 'jump_pad', x: 10.5, z: 2.1 },
        { type: 'jump_pad', x: 33.0, z: 2.1 },
      ],
    },
    construction: {
      destructKind: 'crate',
      obstacles: [
        { kind: 'steel_pipes', x: 8.2, z: -2.0 },
        { kind: 'concrete_barrier', x: 20.5, z: 2.3 },
        { kind: 'steel_pipes', x: 34.5, z: -2.0 },
        { kind: 'concrete_barrier', x: 49.0, z: 2.35 },
        { kind: 'steel_pipes', x: 61.5, z: -2.0 },
      ],
      explosives: [
        { x: 14.0, z: 2.15 },
        { x: 38.5, z: 2.2 },
        { x: 65.5, z: 2.15 },
      ],
      hazards: [
        { type: 'jump_pad', x: 11.2, z: 0.2 },
        { type: 'hazard_electric', x: 36.5, z: 0.4 },
        { type: 'jump_pad', x: 59.5, z: 1.8 },
      ],
    },
    subway: {
      destructKind: 'vending',
      obstacles: [
        { kind: 'subway_bench', x: 8.0, z: -2.05 },
        { kind: 'ticket_kiosk', x: 21.5, z: -1.95 },
        { kind: 'subway_bench', x: 35.5, z: 2.4 },
        { kind: 'ticket_kiosk', x: 49.5, z: -1.95 },
        { kind: 'subway_bench', x: 62.5, z: -2.05 },
      ],
      explosives: [
        { x: 13.5, z: 2.2 },
        { x: 39.5, z: -1.6 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'hazard_electric', x: 11.0, z: 0.4 },
        { type: 'jump_pad', x: 32.5, z: 1.9 },
        { type: 'hazard_electric', x: 62.0, z: 0.5 },
      ],
    },
    harbor: {
      destructKind: 'crate',
      obstacles: [
        { kind: 'cargo_pallet', x: 8.5, z: -1.95 },
        { kind: 'anchor_coil', x: 22.0, z: 2.25 },
        { kind: 'cargo_pallet', x: 35.0, z: -1.95 },
        { kind: 'anchor_coil', x: 48.5, z: -1.9 },
        { kind: 'cargo_pallet', x: 62.0, z: 2.35 },
      ],
      explosives: [
        { x: 13.8, z: 2.2 },
        { x: 38.8, z: 2.15 },
        { x: 66.2, z: -1.6 },
      ],
      hazards: [
        { type: 'jump_pad', x: 11.5, z: 1.8 },
        { type: 'jump_pad', x: 37.0, z: -0.2 },
        { type: 'jump_pad', x: 59.5, z: 1.7 },
      ],
    },
    nightclub: {
      destructKind: 'table',
      obstacles: [
        { kind: 'vip_sofa', x: 8.2, z: -2.05 },
        { kind: 'vip_sofa', x: 22.0, z: 2.35 },
        { kind: 'vip_sofa', x: 35.5, z: -2.05 },
        { kind: 'vip_sofa', x: 49.5, z: 2.35 },
        { kind: 'vip_sofa', x: 62.5, z: -2.05 },
      ],
      explosives: [
        { x: 14.0, z: 2.15 },
        { x: 39.2, z: 2.2 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'jump_pad', x: 10.5, z: 0.3 },
        { type: 'hazard_electric', x: 36.0, z: 0.6 },
        { type: 'jump_pad', x: 61.5, z: 0.4 },
      ],
    },
    foundry: {
      destructKind: 'barrel',
      obstacles: [
        { kind: 'foundry_anvil', x: 8.2, z: -1.95 },
        { kind: 'steel_pipes', x: 21.8, z: 2.3 },
        { kind: 'foundry_anvil', x: 35.2, z: -1.95 },
        { kind: 'foundry_anvil', x: 49.5, z: 2.3 },
        { kind: 'foundry_anvil', x: 62.0, z: -1.95 },
      ],
      explosives: [
        { x: 13.8, z: 2.15 },
        { x: 39.0, z: 2.15 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'hazard_lava', x: 11.2, z: 0.5 },
        { type: 'hazard_lava', x: 36.2, z: 0.4 },
        { type: 'hazard_lava', x: 63.0, z: 0.4 },
      ],
    },
    highway: {
      destructKind: 'crate',
      obstacles: [
        { kind: 'car_wreck', x: 8.8, z: -2.0 },
        { kind: 'concrete_barrier', x: 22.0, z: 2.3 },
        { kind: 'car_wreck', x: 35.8, z: -2.0 },
        { kind: 'concrete_barrier', x: 49.0, z: -2.0 },
        { kind: 'car_wreck', x: 62.8, z: -2.0 },
      ],
      explosives: [
        { x: 14.0, z: 2.15 },
        { x: 39.2, z: 2.2 },
        { x: 66.2, z: 2.15 },
      ],
      hazards: [
        { type: 'jump_pad', x: 11.8, z: 1.5 },
        { type: 'jump_pad', x: 33.2, z: 1.8 },
        { type: 'hazard_electric', x: 61.2, z: 0.6 },
      ],
    },
    chinatown: {
      destructKind: 'urn',
      obstacles: [
        { kind: 'rooftop_vent', x: 8.2, z: -1.95 },
        { kind: 'stone_lion', x: 21.8, z: 2.3 },
        { kind: 'rooftop_vent', x: 35.2, z: -1.95 },
        { kind: 'stone_lion', x: 49.5, z: -1.95 },
        { kind: 'stone_lion', x: 62.5, z: -1.95 },
      ],
      explosives: [
        { x: 13.8, z: 2.15 },
        { x: 39.0, z: 2.2 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'jump_pad', x: 11.2, z: 0.4 },
        { type: 'jump_pad', x: 37.5, z: 0.4 },
        { type: 'hazard_lava', x: 61.0, z: 0.6 },
      ],
    },
    fortress: {
      destructKind: 'urn',
      obstacles: [
        { kind: 'stone_lion', x: 8.2, z: -1.95 },
        { kind: 'concrete_barrier', x: 21.8, z: 2.3 },
        { kind: 'stone_lion', x: 35.5, z: -1.95 },
        { kind: 'stone_lion', x: 49.5, z: 2.3 },
        { kind: 'stone_lion', x: 62.5, z: -1.95 },
      ],
      explosives: [
        { x: 13.8, z: 2.15 },
        { x: 39.0, z: 2.2 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'hazard_lava', x: 11.0, z: 0.5 },
        { type: 'jump_pad', x: 34.0, z: 1.9 },
        { type: 'hazard_lava', x: 62.5, z: 0.5 },
      ],
    },
    final_sanctum: {
      destructKind: 'urn',
      obstacles: [
        { kind: 'royal_obelisk', x: 8.4, z: -1.95 },
        { kind: 'royal_obelisk', x: 22.0, z: 2.3 },
        { kind: 'royal_obelisk', x: 35.5, z: -1.95 },
        { kind: 'royal_obelisk', x: 49.5, z: -1.95 },
        { kind: 'royal_obelisk', x: 62.5, z: -1.95 },
      ],
      explosives: [
        { x: 13.8, z: 2.15 },
        { x: 39.0, z: 2.2 },
        { x: 66.0, z: 2.15 },
      ],
      hazards: [
        { type: 'hazard_electric', x: 11.0, z: 0.4 },
        { type: 'jump_pad', x: 35.0, z: 1.8 },
        { type: 'hazard_lava', x: 61.5, z: 0.5 },
      ],
    },
  };
  return map[theme] || map.alley;
}

export function buildStageForRound(scene, roundData) {
  const theme = roundData.theme || 'alley';
  const stageGroup = new THREE.Group();
  stageGroup.name = `Round${roundData.round}Stage_${theme}`;
  scene.add(stageGroup);

  const stageLen = roundData.stageLength || 74;
  const totalWidth = stageLen + 26;
  const centerX = stageLen / 2;

  // 1. 전투 바닥
  const floorTex = createFloorTexture(theme);
  const roadMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: theme === 'nightclub' ? 0.42 : 0.86,
    metalness: theme === 'nightclub' ? 0.32 : 0.08,
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(totalWidth, 7.6), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(centerX, 0, 0.35);
  road.receiveShadow = true;
  stageGroup.add(road);

  // 2. 위/아래 경계 연석
  const sideColor = theme === 'nightclub' ? 0x2e1065 : theme === 'construction' ? 0x44403c : 0x3b4252;
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.88 });
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(totalWidth, 0.22, 3.4), sidewalkMat);
  sidewalk.position.set(centerX, 0.11, -4.6);
  sidewalk.receiveShadow = true;
  stageGroup.add(sidewalk);

  const curbMat = new THREE.MeshStandardMaterial({
    color: theme === 'nightclub' ? 0xec4899 : theme === 'construction' ? 0xfacc15 : 0x64748b,
    roughness: 0.65,
  });
  const curb = new THREE.Mesh(new THREE.BoxGeometry(totalWidth, 0.24, 0.28), curbMat);
  curb.position.set(centerX, 0.12, -3.0);
  stageGroup.add(curb);

  const frontEdge = new THREE.Mesh(new THREE.BoxGeometry(totalWidth, 0.16, 2.2), sidewalkMat);
  frontEdge.position.set(centerX, 0.05, 5.2);
  stageGroup.add(frontEdge);

  // 3. 라운드 테마별 배경 건축/구조물 (1~10라운드)
  if (theme === 'construction') {
    buildConstructionBackdrop(stageGroup, stageLen);
  } else if (theme === 'subway') {
    buildSubwayBackdrop(stageGroup, stageLen);
  } else if (theme === 'harbor') {
    buildHarborBackdrop(stageGroup, stageLen);
  } else if (theme === 'nightclub') {
    buildNightclubBackdrop(stageGroup, stageLen);
  } else if (theme === 'foundry') {
    buildFoundryBackdrop(stageGroup, stageLen);
  } else if (theme === 'highway') {
    buildHighwayBackdrop(stageGroup, stageLen);
  } else if (theme === 'chinatown') {
    buildChinatownBackdrop(stageGroup, stageLen);
  } else if (theme === 'fortress') {
    buildFortressBackdrop(stageGroup, stageLen);
  } else if (theme === 'final_sanctum') {
    buildFinalSanctumBackdrop(stageGroup, stageLen);
  } else {
    buildAlleyBackdrop(stageGroup, stageLen);
  }

  // 4. 테마별 지형지물 (충돌/점프 착지 장애물 + 테마별 파괴물 + 폭발 드럼통 + 점프패드/위험지대!)
  const layout = getThemeTerrainLayout(theme);
  const propMainColor =
    theme === 'construction' ? 0xea580c :
    theme === 'subway' ? 0x0f766e :
    theme === 'harbor' ? 0x1d4ed8 :
    theme === 'nightclub' ? 0xa21caf :
    theme === 'foundry' ? 0xc2410c :
    theme === 'highway' ? 0x0284c7 :
    theme === 'chinatown' ? 0xdc2626 :
    theme === 'fortress' ? 0x6b21a8 :
    theme === 'final_sanctum' ? 0xb45309 : 0xb91c1c;

  // 4-A) 충돌·점프 착지 가능한 입체 장애물
  const obstacles = [];
  layout.obstacles.forEach((def, idx) => {
    const built = buildObstacleMesh(def.kind, theme);
    built.mesh.position.set(def.x, 0, def.z);
    stageGroup.add(built.mesh);
    obstacles.push({
      id: `obs_${roundData.round}_${idx}`,
      kind: def.kind,
      mesh: built.mesh,
      x: def.x,
      z: def.z,
      hx: built.hx,
      hz: built.hz,
      height: built.height,
    });
  });

  // 4-B) 파괴 가능 보급 기물 (테마별 외형: 자판기/나무상자/VIP테이블/항아리/드럼통)
  const destructibles = [];
  for (const prop of roundData.props || []) {
    const kind = prop.kind || layout.destructKind || 'barrel';
    const { group, bodyMesh } = buildDestructibleMesh(kind, propMainColor, false);
    group.position.set(prop.x, 0, prop.z);
    stageGroup.add(group);
    destructibles.push({
      id: prop.id,
      mesh: group,
      bodyMesh,
      x: prop.x,
      z: prop.z,
      hp: prop.hp || 25,
      maxHp: prop.hp || 25,
      drop: prop.drop || 'meat',
      explosive: false,
      broken: false,
      hitShake: 0,
    });
  }

  // 4-C) 💥 폭발 위험 드럼통 (부수면 반경 3.6m 적에게 65 광역 폭발 데미지!)
  layout.explosives.forEach((exp, idx) => {
    const { group, bodyMesh } = buildDestructibleMesh('barrel', 0xdc2626, true);
    group.position.set(exp.x, 0, exp.z);
    stageGroup.add(group);
    destructibles.push({
      id: `exp_${roundData.round}_${idx}`,
      mesh: group,
      bodyMesh,
      x: exp.x,
      z: exp.z,
      hp: 20,
      maxHp: 20,
      drop: null,
      explosive: true,
      broken: false,
      hitShake: 0,
    });
  });

  // 4-D) 환경 기믹 (점프 패드 / 용암 화상 지대 / 감전 그릴)
  const hazards = [];
  layout.hazards.forEach((h, idx) => {
    const built = buildHazardMesh(h.type);
    built.group.position.set(h.x, 0, h.z);
    stageGroup.add(built.group);
    hazards.push({
      id: `haz_${roundData.round}_${idx}`,
      type: h.type,
      mesh: built.group,
      x: h.x,
      z: h.z,
      radius: built.radius,
      cooldowns: new Map(), // fighterId -> sec
    });
  });

  return {
    stageGroup,
    destructibles,
    obstacles,
    hazards,
    themeEnv: STAGE_THEME_ENV[theme] || STAGE_THEME_ENV.alley,
  };
}

export const ITEM_CATALOG = {
  meat: {
    name: '바비큐 고기',
    badge: '+110 HP',
    ringColor: 0x4ade80,
    popupType: 'heal',
  },
  ramen: {
    name: '특제 라면',
    badge: '팀 전원 +85 HP',
    ringColor: 0xfb923c,
    popupType: 'heal',
  },
  energy: {
    name: '네온 에너지',
    badge: 'SP 100% +50 HP',
    ringColor: 0x22d3ee,
    popupType: 'heal',
  },
  power_glove: {
    name: '파워 글러브',
    badge: '🔥 공격력 1.55배 (12s)',
    ringColor: 0xf43f5e,
    popupType: 'crit',
  },
  speed_boots: {
    name: '터보 부츠',
    badge: '⚡ 스피드 UP (12s)',
    ringColor: 0xfacc15,
    popupType: 'damage',
  },
  shield_orb: {
    name: '드래곤 배리어',
    badge: '🛡 슈퍼아머 & 방어 (8s)',
    ringColor: 0x60a5fa,
    popupType: 'guard',
  },
  absorb_shield: {
    name: '에너지 보호막',
    badge: '🫧 120 피해 완전 흡수!',
    ringColor: 0x38bdf8,
    popupType: 'guard',
  },
  shock_coil: {
    name: '감전 코일',
    badge: '⚡ 감전 스턴 & 번개 (12s)',
    ringColor: 0xa78bfa,
    popupType: 'callout',
  },
  counter_aura: {
    name: '반격의 인장',
    badge: '↩ 자동 카운터 반격 (12s)',
    ringColor: 0xf472b6,
    popupType: 'crit',
  },
  fire_spirit: {
    name: '드래곤 플레임',
    badge: '💥 화염 폭발 타격 (10s)',
    ringColor: 0xf97316,
    popupType: 'crit',
  },
  gold_bar: {
    name: '황금 골드바',
    badge: '💰 +1500 PTS & SP UP',
    ringColor: 0xfde047,
    popupType: 'callout',
  },
};

export function createPickupMesh(type = 'meat') {
  const group = new THREE.Group();
  const info = ITEM_CATALOG[type] || ITEM_CATALOG.meat;

  if (type === 'energy') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.4, 12),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x22d3ee, emissiveIntensity: 0.75, metalness: 0.55, roughness: 0.22 })
    );
    can.position.y = 0.36;
    group.add(can);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
    );
    cap.position.y = 0.57;
    group.add(cap);
  } else if (type === 'ramen') {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.16, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    bowl.position.y = 0.26;
    group.add(bowl);
    const broth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.3 })
    );
    broth.position.y = 0.37;
    group.add(broth);
    const chop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.04), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    chop.position.set(0.06, 0.42, 0);
    chop.rotation.z = 0.25;
    group.add(chop);
  } else if (type === 'power_glove') {
    const glove = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.3, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xf43f5e, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.25 })
    );
    glove.position.y = 0.38;
    group.add(glove);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.28), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 }));
    cuff.position.y = 0.2;
    group.add(cuff);
  } else if (type === 'speed_boots') {
    const bootMat = new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xfacc15, emissiveIntensity: 0.65, roughness: 0.32, metalness: 0.3 });
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.42), bootMat);
    sole.position.set(0, 0.25, 0.04);
    group.add(sole);
    const ankle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), bootMat);
    ankle.position.set(0, 0.42, -0.06);
    group.add(ankle);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 0.8 }));
    wing.position.set(0, 0.44, -0.15);
    group.add(wing);
  } else if (type === 'shield_orb') {
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 1),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x60a5fa, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.18 })
    );
    orb.position.y = 0.4;
    group.add(orb);
  } else if (type === 'absorb_shield') {
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.2 })
    );
    core.position.y = 0.42;
    group.add(core);
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.45, transparent: true, opacity: 0.42, roughness: 0.1 })
    );
    bubble.position.y = 0.42;
    group.add(bubble);
  } else if (type === 'shock_coil') {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, emissive: 0xa78bfa, emissiveIntensity: 0.9, metalness: 0.65, roughness: 0.2 })
    );
    rod.position.y = 0.36;
    group.add(rod);
    for (let r = 0; r < 2; r++) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.035, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x67e8f9, emissiveIntensity: 1.1 })
      );
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.28 + r * 0.16;
      group.add(coil);
    }
  } else if (type === 'counter_aura') {
    const crest = new THREE.Mesh(
      new THREE.TorusKnotGeometry(0.18, 0.05, 36, 8),
      new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xf472b6, emissiveIntensity: 0.95, metalness: 0.45, roughness: 0.22 })
    );
    crest.position.y = 0.42;
    group.add(crest);
  } else if (type === 'fire_spirit') {
    const flame = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0xf97316, emissiveIntensity: 1.15, roughness: 0.25 })
    );
    flame.position.y = 0.4;
    group.add(flame);
  } else if (type === 'gold_bar') {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.18, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.18 })
    );
    bar.position.y = 0.3;
    group.add(bar);
  } else {
    const meat = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, emissive: 0x9a3412, emissiveIntensity: 0.38, roughness: 0.45 })
    );
    meat.scale.set(1.25, 0.85, 0.9);
    meat.position.y = 0.32;
    group.add(meat);
    const bone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.6 })
    );
    bone.rotation.z = Math.PI / 2;
    bone.position.set(0.26, 0.32, 0);
    group.add(bone);
  }

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 20),
    new THREE.MeshBasicMaterial({ color: info.ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.03;
  group.add(glowRing);

  return group;
}
