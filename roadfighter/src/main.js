import * as THREE from 'three';
import { AudioFX } from './engine/AudioFX.js';
import { CharacterRig, HERO_DEFAULT_PALETTE } from './engine/CharacterRig.js';
import { HELPER_ROSTER, HERO_ROSTER, ROUNDS } from './data/rounds.js';
import { GameEngine } from './game/GameEngine.js';

/**
 * 출격 준비 화면용 미니 3D 턴테이블 프리뷰어 (주인공 / 도우미 GLB 또는 임시 캐릭터 실시간 확인)
 */
class RigPreviewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(35, 1.4, 0.1, 30);
    this.camera.position.set(0, 1.35, 3.6);
    this.camera.lookAt(0, 0.95, 0);

    const hemi = new THREE.HemisphereLight(0xbbe1ff, 0x241d35, 1.15);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4e0, 1.5);
    key.position.set(2.5, 4, 3.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-2.5, 2.5, -3);
    this.scene.add(rim);

    // 바닥 링 플랫폼
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.92, 0.08, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    pad.position.y = -0.04;
    this.scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.86, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.scene.add(ring);

    this.rig = null;
    this.animState = 'idle';
    this.animTimer = 0;
    this.animDuration = 0.55;
    this.turnAngle = 0.35;
    this.active = true;
    this._last = performance.now();
    this._loop(this._last);
  }

  setRig(rig) {
    if (this.rig) {
      this.scene.remove(this.rig.container);
    }
    this.rig = rig;
    this.animState = 'idle';
    this.animTimer = 0;
    if (rig) {
      this.scene.add(rig.container);
    }
  }

  playAnim(animName) {
    this.animState = animName;
    this.animTimer = 0;
    this.animDuration = animName === 'special' ? 0.85 : animName === 'punch3' ? 0.62 : 0.52;
  }

  _resizeIfNeeded() {
    const w = this.canvas.clientWidth || 300;
    const h = this.canvas.clientHeight || 200;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) ||
        this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    if (!this.active) return;

    this._resizeIfNeeded();

    if (this.rig) {
      this.turnAngle += dt * 0.55;
      this.rig.container.rotation.y = Math.sin(this.turnAngle) * 0.55;

      let progress = 0;
      if (this.animState !== 'idle') {
        this.animTimer += dt;
        progress = Math.min(1, this.animTimer / this.animDuration);
        if (this.animTimer >= this.animDuration + 0.15) {
          this.animState = 'idle';
          this.animTimer = 0;
        }
      }
      this.rig.update(dt, this.animState, progress, 0);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

// ==================== 메인 애플리케이션 상태 & DOM 바인딩 ====================
const audio = new AudioFX();

const setupScreen = document.getElementById('setup-screen');
const hudEl = document.getElementById('hud');
const pauseModal = document.getElementById('pause-modal');
const resultModal = document.getElementById('result-modal');

const heroModelBadge = document.getElementById('hero-model-badge');
const helperModelBadge = document.getElementById('helper-model-badge');
const helperNameInput = document.getElementById('input-helper-name');

const heroPreview = new RigPreviewer(document.getElementById('hero-preview-canvas'));
const helperPreview = new RigPreviewer(document.getElementById('helper-preview-canvas'));

let selectedRoundNum = 1;
let currentRoundNum = 1;
let pendingNextRoundNum = null;
let lastClearedScore = 0;
let selectedHeroId = HERO_ROSTER[0].id;
let selectedHelperId = HELPER_ROSTER[0].id;
let customHelperName = localStorage.getItem('dd_helper_name') || '';
if (helperNameInput && customHelperName) {
  helperNameInput.value = customHelperName;
}
let heroCustomGlb = null;   // { url, name }
let helperCustomGlb = null; // { url, name }
let bannerTimer = null;

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function showBanner(title, sub) {
  const banner = document.getElementById('stage-banner');
  document.getElementById('banner-title').textContent = title;
  document.getElementById('banner-sub').textContent = sub || '';
  banner.classList.remove('hidden');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    banner.classList.add('hidden');
  }, 2400);
}

// 게임 엔진 초기화
const engine = new GameEngine({
  canvas: document.getElementById('game-canvas'),
  popupLayer: document.getElementById('popup-layer'),
  audio,
  callbacks: {
    onBanner: showBanner,
    onGoArrow: (visible) => {
      document.getElementById('go-arrow').classList.toggle('hidden', !visible);
    },
    onPauseChange: (paused) => {
      pauseModal.classList.toggle('hidden', !paused);
    },
    onHudUpdate: (data) => {
      document.getElementById('hud-round-text').textContent = `ROUND ${data.round} / ${data.totalRounds}`;
      document.getElementById('hud-wave-text').textContent = `WAVE ${data.zoneIndex} / ${data.totalZones}`;
      document.getElementById('hud-score').textContent = String(data.score).padStart(6, '0');

      // 주인공 바
      const heroPct = Math.max(0, (data.hero.hp / data.hero.maxHp) * 100);
      const spPct = Math.max(0, (data.hero.sp / data.hero.maxSp) * 100);
      document.getElementById('hud-hero-name').textContent = data.hero.name;
      document.getElementById('hud-hero-source').textContent = data.hero.source;
      document.getElementById('hud-hero-hp').style.width = `${heroPct}%`;
      document.getElementById('hud-hero-hp-text').textContent = `${Math.ceil(data.hero.hp)} / ${data.hero.maxHp}`;
      document.getElementById('hud-hero-sp').style.width = `${spPct}%`;
      document.getElementById('hud-hero-sp-text').textContent = `SP ${Math.floor(data.hero.sp)}% (L/C 필살기)`;

      // 활성 버프 & 보호막 표시
      const buffEl = document.getElementById('hud-buffs');
      if (buffEl && data.hero.buffs) {
        const chips = [];
        if (data.hero.shieldHp > 0) {
          chips.push(`<span class="buff-chip buff-absorb">🫧 보호막 ${Math.ceil(data.hero.shieldHp)}</span>`);
        }
        if (data.hero.buffs.shock > 0.1) {
          chips.push(`<span class="buff-chip buff-shock">⚡ 감전 ${Math.ceil(data.hero.buffs.shock)}s</span>`);
        }
        if (data.hero.buffs.counter > 0.1) {
          chips.push(`<span class="buff-chip buff-counter">↩ 반격 ${Math.ceil(data.hero.buffs.counter)}s</span>`);
        }
        if (data.hero.buffs.fire > 0.1) {
          chips.push(`<span class="buff-chip buff-fire">💥 화염 ${Math.ceil(data.hero.buffs.fire)}s</span>`);
        }
        if (data.hero.buffs.power > 0.1) {
          chips.push(`<span class="buff-chip buff-power">🔥 공격력 UP ${Math.ceil(data.hero.buffs.power)}s</span>`);
        }
        if (data.hero.buffs.speed > 0.1) {
          chips.push(`<span class="buff-chip buff-speed">⚡ 스피드 UP ${Math.ceil(data.hero.buffs.speed)}s</span>`);
        }
        if (data.hero.buffs.shield > 0.1) {
          chips.push(`<span class="buff-chip buff-shield">🛡 배리어 ${Math.ceil(data.hero.buffs.shield)}s</span>`);
        }
        const nextHtml = chips.join('');
        if (buffEl.innerHTML !== nextHtml) buffEl.innerHTML = nextHtml;
      }

      // 도우미 바 & 3생명 표시
      const helperCard = document.getElementById('hud-helper-card');
      if (data.helper) {
        helperCard.classList.remove('hidden');
        const hPct = Math.max(0, (data.helper.hp / data.helper.maxHp) * 100);
        document.getElementById('hud-helper-name').textContent = data.helper.name;
        document.getElementById('hud-helper-status').textContent = data.helper.status;
        document.getElementById('hud-helper-source').textContent = data.helper.source;
        document.getElementById('hud-helper-hp').style.width = `${hPct}%`;
        document.getElementById('hud-helper-hp-text').textContent = data.helper.waitingNextWaveRevive
          ? '0 (다음 웨이브 부활)'
          : `${Math.ceil(data.helper.hp)} / ${data.helper.maxHp}`;
        const livesEl = document.getElementById('hud-helper-lives');
        if (livesEl) {
          if (data.helper.waitingNextWaveRevive) {
            livesEl.textContent = '💀 다음 웨이브 부활 대기';
          } else {
            const full = '❤️'.repeat(Math.max(0, data.helper.lives));
            const empty = '🖤'.repeat(Math.max(0, data.helper.maxLives - data.helper.lives));
            livesEl.textContent = `생명 ${full}${empty}`;
          }
        }
      } else {
        helperCard.classList.add('hidden');
      }

      // 콤보
      const comboBox = document.getElementById('combo-box');
      if (data.combo >= 2) {
        comboBox.classList.remove('hidden');
        document.getElementById('hud-combo-num').textContent = String(data.combo);
      } else {
        comboBox.classList.add('hidden');
      }

      // 보스 바 (중간 보스 / 최종 보스 자동 구분)
      const bossHud = document.getElementById('boss-hud');
      if (data.boss) {
        bossHud.classList.remove('hidden');
        const bPct = Math.max(0, (data.boss.hp / data.boss.maxHp) * 100);
        document.querySelector('#boss-hud .boss-tag').textContent = data.boss.tag || 'ROUND 1 BOSS';
        document.getElementById('boss-name').textContent = data.boss.name;
        document.getElementById('boss-hp-fill').style.width = `${bPct}%`;
        document.getElementById('boss-hp-text').textContent = `${Math.ceil(data.boss.hp)} / ${data.boss.maxHp}`;
      } else {
        bossHud.classList.add('hidden');
      }
    },
    onRoundClear: (info) => {
      pendingNextRoundNum = info.nextRound ? info.nextRound.round : null;
      lastClearedScore = info.score;
      const nextBtn = document.getElementById('btn-next-round');
      const retryBtn = document.getElementById('btn-retry');

      document.getElementById('result-eyebrow').textContent = info.nextRound
        ? 'STAGE CLEARED!'
        : 'ALL 10 ROUNDS CONQUERED!!';
      document.getElementById('result-eyebrow').style.color = '#4ade80';
      document.getElementById('result-title').textContent = `ROUND ${info.round} CLEAR!`;
      document.getElementById('result-subtitle').textContent =
        `${info.heroName}와 도우미 [${info.helperName}]가 [${info.roundTitle}] 보스를 격파했습니다! (체력 보너스 +${info.hpBonus})`;
      document.getElementById('res-score').textContent = info.score.toLocaleString();
      document.getElementById('res-ko').textContent = `${info.koCount} 명`;
      document.getElementById('res-combo').textContent = `${info.maxCombo} HITS`;
      document.getElementById('res-time').textContent = formatTime(info.elapsedTime);

      if (info.nextRound) {
        nextBtn.classList.remove('hidden');
        nextBtn.textContent = `🔥 ROUND ${info.nextRound.round}: ${info.nextRound.title.split(' (')[0]} 출격!`;
        retryBtn.className = 'secondary-btn';
        retryBtn.textContent = `ROUND ${info.round} 다시 도전`;
        document.getElementById('result-round-note').innerHTML =
          `진행도: <strong>${info.round} / ${info.totalRounds} 라운드 클리어!</strong> 다음 스테이지: <strong>${info.nextRound.title}</strong>`;
      } else {
        nextBtn.classList.add('hidden');
        retryBtn.className = 'start-btn';
        retryBtn.textContent = 'ROUND 1부터 다시 도전';
        document.getElementById('result-round-note').innerHTML =
          `🏆 축하합니다! 허제니와 <strong>${info.helperName}</strong>가 전설의 <strong>10라운드 최종 결전</strong>까지 모두 정복했습니다!`;
      }
      resultModal.classList.remove('hidden');
    },
    onGameOver: (info) => {
      pendingNextRoundNum = null;
      const nextBtn = document.getElementById('btn-next-round');
      const retryBtn = document.getElementById('btn-retry');
      nextBtn.classList.add('hidden');
      retryBtn.className = 'start-btn';
      retryBtn.textContent = `ROUND ${currentRoundNum} 다시 도전`;

      document.getElementById('result-eyebrow').textContent = 'KNOCKED OUT';
      document.getElementById('result-eyebrow').style.color = '#f43f5e';
      document.getElementById('result-title').textContent = 'GAME OVER';
      document.getElementById('result-subtitle').textContent =
        `ROUND ${currentRoundNum}에서 쓰러졌습니다! 도우미 조합을 바꾸거나 다시 도전해보세요.`;
      document.getElementById('res-score').textContent = info.score.toLocaleString();
      document.getElementById('res-ko').textContent = `${info.koCount} 명`;
      document.getElementById('res-combo').textContent = `${info.maxCombo} HITS`;
      document.getElementById('res-time').textContent = formatTime(info.elapsedTime);
      document.getElementById('result-round-note').innerHTML =
        '팁: <strong>Shift</strong>로 적의 공격을 1/10 데미지로 막고, 보호막·감전·반격 아이템을 활용해 보세요!';
      resultModal.classList.remove('hidden');
    },
  },
});

// 10라운드 로드맵 렌더링 (1~5라운드 클릭 선택 가능!)
function renderRoadmap() {
  const container = document.getElementById('round-roadmap');
  container.innerHTML = '';
  for (const r of ROUNDS) {
    const el = document.createElement(r.playable ? 'button' : 'div');
    const isSel = r.round === selectedRoundNum;
    el.className = `roadmap-chip ${r.playable ? 'playable' : ''} ${isSel ? 'selected' : ''}`;
    el.title = `ROUND ${r.round}: ${r.title} (${r.subtitle || ''})`;
    el.textContent = r.playable ? `R${r.round} ${isSel ? '★' : '▶'}` : `R${r.round} 🔒`;
    if (r.playable) {
      el.type = 'button';
      el.addEventListener('click', () => {
        selectedRoundNum = r.round;
        renderRoadmap();
        updateSelectedRoundUI();
      });
    }
    container.appendChild(el);
  }
}

function updateSelectedRoundUI() {
  const r = ROUNDS.find((item) => item.round === selectedRoundNum) || ROUNDS[0];
  const descEl = document.getElementById('selected-round-desc');
  if (descEl) {
    descEl.innerHTML = `선택된 스테이지: <strong>ROUND ${r.round} · ${r.title}</strong> (${r.subtitle}) — 도우미 1명과 함께 출격하세요!`;
  }
  const startBtn = document.getElementById('btn-start-game');
  if (startBtn) {
    startBtn.textContent = `🔥 ROUND ${r.round} 출격하기 (START FIGHT)`;
  }
}

// 주인공 허제니 5인 카드 렌더링
function renderHeroCards() {
  const container = document.getElementById('hero-cards');
  container.innerHTML = '';
  for (const h of HERO_ROSTER) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `roster-option ${h.id === selectedHeroId ? 'selected-hero' : ''}`;
    btn.innerHTML = `
      <div class="roster-opt-name">${h.name}</div>
      <div class="roster-opt-file">${h.modelFile}</div>
    `;
    btn.addEventListener('click', () => {
      selectedHeroId = h.id;
      renderHeroCards();
      refreshHeroPreview();
    });
    container.appendChild(btn);
  }
}

function updateHeroDetail(profile) {
  document.getElementById('hero-detail-name').textContent = `허제니 · ${profile.name}`;
  document.getElementById('hero-detail-role').textContent = profile.role;
  document.getElementById('hero-detail-desc').textContent = profile.description;

  document.getElementById('hero-stat-hp').style.width = `${Math.min(100, (profile.stats.maxHp / 560) * 100)}%`;
  document.getElementById('hero-stat-spd').style.width = `${Math.min(100, (profile.stats.speed / 6.0) * 100)}%`;
  document.getElementById('hero-stat-atk').style.width = `${Math.min(100, (profile.stats.attackPower / 1.35) * 100)}%`;

  const hintEl = document.getElementById('hero-model-hint');
  if (hintEl) {
    hintEl.innerHTML = `같은 폴더의 <code>${profile.modelFile}</code>를 자동 불러옵니다.<br />파일이 없으면 임시 3D 리깅 캐릭터가 표시됩니다.`;
  }
}

// 도우미 5인 카드 렌더링
function renderHelperCards() {
  const container = document.getElementById('helper-cards');
  container.innerHTML = '';
  for (const h of HELPER_ROSTER) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `roster-option ${h.id === selectedHelperId ? 'selected-helper' : ''}`;
    btn.innerHTML = `
      <div class="roster-opt-name">${h.name}</div>
      <div class="roster-opt-file">${h.modelFile}</div>
    `;
    btn.addEventListener('click', () => {
      selectedHelperId = h.id;
      renderHelperCards();
      refreshHelperPreview();
    });
    container.appendChild(btn);
  }
}

function updateHelperDetail(profile) {
  const displayName = customHelperName.trim() || profile.name;
  document.getElementById('helper-detail-name').textContent = displayName;
  document.getElementById('helper-detail-role').textContent = `${profile.role} · 자동 전투 AI`;
  document.getElementById('helper-detail-desc').textContent = profile.description;

  document.getElementById('stat-hp').style.width = `${Math.min(100, (profile.stats.maxHp / 260) * 100)}%`;
  document.getElementById('stat-spd').style.width = `${Math.min(100, (profile.stats.speed / 6.0) * 100)}%`;
  document.getElementById('stat-atk').style.width = `${Math.min(100, (profile.stats.attackPower / 1.45) * 100)}%`;

  const hintEl = document.getElementById('helper-model-hint');
  if (hintEl) {
    hintEl.innerHTML = `같은 폴더의 <code>${profile.modelFile}</code>를 자동 불러옵니다.<br />파일이 없으면 임시 3D 리깅 도우미 캐릭터가 자동 전투합니다.`;
  }
}

async function refreshHeroPreview() {
  const profile = HERO_ROSTER.find((h) => h.id === selectedHeroId) || HERO_ROSTER[0];
  updateHeroDetail(profile);

  heroModelBadge.textContent = '로딩 중...';
  heroModelBadge.className = 'status-badge';
  const rig = await CharacterRig.create({
    candidates: profile.modelCandidates,
    customUrl: heroCustomGlb?.url || null,
    customFileName: heroCustomGlb?.name || null,
    palette: profile.palette || HERO_DEFAULT_PALETTE,
    scale: 1.0,
    style: profile.style || 'jenny_white',
    motionStyle: profile.motionStyle || 'jenny_white',
  });
  heroPreview.setRig(rig);
  if (rig.isProcedural) {
    heroModelBadge.textContent = `🎨 임시 3D (${profile.modelFile} 대기)`;
    heroModelBadge.className = 'status-badge is-fallback';
  } else {
    heroModelBadge.textContent = `✅ ${rig.sourceLabel} (리깅 본 ${rig.getBoneCount()}개)`;
    heroModelBadge.className = 'status-badge is-glb';
  }
}

async function refreshHelperPreview() {
  const profile = HELPER_ROSTER.find((h) => h.id === selectedHelperId) || HELPER_ROSTER[0];
  updateHelperDetail(profile);

  helperModelBadge.textContent = '로딩 중...';
  helperModelBadge.className = 'status-badge';
  const rig = await CharacterRig.create({
    candidates: profile.modelCandidates,
    customUrl: helperCustomGlb?.url || null,
    customFileName: helperCustomGlb?.name || null,
    palette: profile.palette,
    scale: profile.scale || 1.0,
    style: profile.style || 'default',
    motionStyle: profile.motionStyle || 'default',
  });
  helperPreview.setRig(rig);
  if (rig.isProcedural) {
    helperModelBadge.textContent = `🎨 임시 3D (${profile.modelFile} 대기)`;
    helperModelBadge.className = 'status-badge is-fallback';
  } else {
    helperModelBadge.textContent = `✅ ${rig.sourceLabel} (리깅 본 ${rig.getBoneCount()}개)`;
    helperModelBadge.className = 'status-badge is-glb';
  }
}

async function launchRound(roundNum = selectedRoundNum, carryScore = 0) {
  audio.init();
  currentRoundNum = roundNum;
  document.title = `DOUBLE DRAGON: NEON STREETS — Round ${roundNum} / 10`;
  const heroProfile = HERO_ROSTER.find((h) => h.id === selectedHeroId) || HERO_ROSTER[0];
  const helperProfile = HELPER_ROSTER.find((h) => h.id === selectedHelperId) || HELPER_ROSTER[0];
  setupScreen.classList.add('hidden');
  resultModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  hudEl.classList.remove('hidden');
  heroPreview.active = false;
  helperPreview.active = false;

  await engine.startRound({
    roundNumber: roundNum,
    heroProfile,
    helperProfile,
    helperCustomName: customHelperName.trim(),
    heroCustomGlb,
    helperCustomGlb,
    carryScore,
  });
}

function returnToSetup() {
  engine.running = false;
  engine.paused = false;
  audio.stopBgm();
  pauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  hudEl.classList.add('hidden');
  setupScreen.classList.remove('hidden');
  heroPreview.active = true;
  helperPreview.active = true;
}

// 도우미 이름 입력 이벤트
if (helperNameInput) {
  helperNameInput.addEventListener('input', (e) => {
    customHelperName = e.target.value;
    localStorage.setItem('dd_helper_name', customHelperName);
    const profile = HELPER_ROSTER.find((h) => h.id === selectedHelperId) || HELPER_ROSTER[0];
    updateHelperDetail(profile);
  });
}

// 프리뷰 동작 테스트 버튼 (주인공 펀치는 클릭할 때마다 1타 -> 2타 -> 3타 순환!)
let heroPreviewPunchStep = 0;
document.querySelectorAll('[data-preview]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.preview;
    let anim = btn.dataset.anim;
    if (target === 'hero') {
      if (anim === 'punch2') {
        const steps = ['punch1', 'punch2', 'punch3'];
        anim = steps[heroPreviewPunchStep % 3];
        heroPreviewPunchStep++;
      }
      heroPreview.playAnim(anim);
    }
    if (target === 'helper') helperPreview.playAnim(anim);
  });
});

// 로컬 GLB 테스트 파일 선택
document.getElementById('input-hero-glb').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (heroCustomGlb?.url) URL.revokeObjectURL(heroCustomGlb.url);
  heroCustomGlb = { url: URL.createObjectURL(file), name: file.name };
  refreshHeroPreview();
});

document.getElementById('input-helper-glb').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (helperCustomGlb?.url) URL.revokeObjectURL(helperCustomGlb.url);
  helperCustomGlb = { url: URL.createObjectURL(file), name: file.name };
  refreshHelperPreview();
});

// 버튼 이벤트
document.getElementById('btn-start-game').addEventListener('click', () => launchRound(selectedRoundNum, 0));
document.getElementById('btn-next-round').addEventListener('click', () => {
  if (pendingNextRoundNum) {
    selectedRoundNum = pendingNextRoundNum;
    renderRoadmap();
    updateSelectedRoundUI();
    launchRound(pendingNextRoundNum, lastClearedScore);
  }
});
document.getElementById('btn-resume').addEventListener('click', () => engine.togglePause());
document.getElementById('btn-pause').addEventListener('click', () => engine.togglePause());
document.getElementById('btn-back-setup').addEventListener('click', returnToSetup);
document.getElementById('btn-result-setup').addEventListener('click', returnToSetup);
document.getElementById('btn-retry').addEventListener('click', () => {
  const target = pendingNextRoundNum === null && currentRoundNum === 10 && document.getElementById('result-title').textContent.includes('CLEAR')
    ? 1
    : currentRoundNum;
  launchRound(target, 0);
});

document.getElementById('btn-bgm').addEventListener('click', (e) => {
  const on = audio.toggleBgm();
  e.currentTarget.textContent = on ? '🎵 BGM ON' : '🎵 BGM OFF';
});

document.getElementById('btn-mute').addEventListener('click', (e) => {
  audio.setMuted(!audio.muted);
  e.currentTarget.textContent = audio.muted ? '🔇 MUTE' : '🔊 SFX';
});

// 초기 렌더링
renderRoadmap();
updateSelectedRoundUI();
renderHeroCards();
renderHelperCards();
refreshHeroPreview();
refreshHelperPreview();
