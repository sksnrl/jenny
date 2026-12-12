import * as THREE from 'three';
import { AudioFX } from './engine/AudioFX.js';
import { CharacterRig, HERO_DEFAULT_PALETTE } from './engine/CharacterRig.js';
import { CoopNetwork } from './engine/CoopNetwork.js';
import { TouchControls } from './engine/TouchControls.js';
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
const joinModal = document.getElementById('join-modal');
const guestWaitBanner = document.getElementById('guest-wait-banner');

let heroPreview = null;
let helperPreview = null;

function ensurePreviewers() {
  if (!heroPreview) {
    heroPreview = new RigPreviewer(document.getElementById('hero-preview-canvas'));
  }
  if (!helperPreview) {
    helperPreview = new RigPreviewer(document.getElementById('helper-preview-canvas'));
  }
}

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

// 2P 도우미 직접하기(원격 협동) & 모바일 터치 상태
let helperDirectMode = false; // 호스트가 '도우미 직접하기' 선택 여부
let isGuest2P = false;        // 현재 브라우저가 2P 도우미 클라이언트인지 여부
let guestPadOnly = false;
let guestKeyState = new Set();
let guestTouchState = { ix: 0, iz: 0, dash: false, guard: false };
let lastSentGuestInputJson = '';
let lastGuestInputSentAt = 0;
let guestInputThrottleTimer = null;
let touchPadManualEnabled = TouchControls.isTouchDevice() || window.innerWidth <= 960;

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

const hudDom = {
  round: document.getElementById('hud-round-text'),
  wave: document.getElementById('hud-wave-text'),
  score: document.getElementById('hud-score'),
  heroName: document.getElementById('hud-hero-name'),
  heroSource: document.getElementById('hud-hero-source'),
  heroHp: document.getElementById('hud-hero-hp'),
  heroHpText: document.getElementById('hud-hero-hp-text'),
  heroSp: document.getElementById('hud-hero-sp'),
  heroSpText: document.getElementById('hud-hero-sp-text'),
  buffs: document.getElementById('hud-buffs'),
  helperCard: document.getElementById('hud-helper-card'),
  helperName: document.getElementById('hud-helper-name'),
  helperStatus: document.getElementById('hud-helper-status'),
  helperSource: document.getElementById('hud-helper-source'),
  helperHp: document.getElementById('hud-helper-hp'),
  helperHpText: document.getElementById('hud-helper-hp-text'),
  helperLives: document.getElementById('hud-helper-lives'),
  comboBox: document.getElementById('combo-box'),
  comboNum: document.getElementById('hud-combo-num'),
  bossHud: document.getElementById('boss-hud'),
  bossTag: document.querySelector('#boss-hud .boss-tag'),
  bossName: document.getElementById('boss-name'),
  bossHpFill: document.getElementById('boss-hp-fill'),
  bossHpText: document.getElementById('boss-hp-text'),
};

function setTextFast(el, text) {
  if (el && el._lastText !== text) {
    el._lastText = text;
    el.textContent = text;
  }
}

function setWidthFast(el, pct) {
  const w = `${Math.round(pct * 2) / 2}%`;
  if (el && el._lastWidth !== w) {
    el._lastWidth = w;
    el.style.width = w;
  }
}

// 게임 엔진 초기화
const engine = new GameEngine({
  canvas: document.getElementById('game-canvas'),
  popupLayer: document.getElementById('popup-layer'),
  audio,
  callbacks: {
    onBanner: (title, sub) => {
      showBanner(title, sub);
      if (!isGuest2P && coopNet.connected) {
        coopNet.send({ type: 'banner', title, sub });
      }
    },
    onGoArrow: (visible) => {
      document.getElementById('go-arrow').classList.toggle('hidden', !visible);
    },
    onPauseChange: (paused) => {
      pauseModal.classList.toggle('hidden', !paused);
    },
    onSyncSnapshot: (snap) => {
      if (!isGuest2P && coopNet.connected) {
        coopNet.send(snap, { unreliable: true });
      }
    },
    onHudUpdate: (data) => {
      setTextFast(hudDom.round, `ROUND ${data.round} / ${data.totalRounds}`);
      setTextFast(hudDom.wave, `WAVE ${data.zoneIndex} / ${data.totalZones}`);
      setTextFast(hudDom.score, String(data.score).padStart(6, '0'));

      // 주인공 바
      if (data.hero) {
        const heroPct = Math.max(0, (data.hero.hp / data.hero.maxHp) * 100);
        const spPct = Math.max(0, (data.hero.sp / data.hero.maxSp) * 100);
        setTextFast(hudDom.heroName, data.hero.name);
        setTextFast(hudDom.heroSource, data.hero.source);
        setWidthFast(hudDom.heroHp, heroPct);
        setTextFast(hudDom.heroHpText, `${Math.ceil(data.hero.hp)} / ${data.hero.maxHp}`);
        setWidthFast(hudDom.heroSp, spPct);
        setTextFast(hudDom.heroSpText, `SP ${Math.floor(data.hero.sp)}% (L/C 필살기)`);
      }

      // 터치패드 필살기 버튼 준비 하이라이트 (1P는 주인공 SP, 2P는 도우미 SP)
      const mySp = isGuest2P ? (data.helper?.sp || 0) : (data.hero?.sp || 0);
      touchControls.setSpecialReady(mySp >= 35);

      // 활성 버프 & 보호막 표시
      const buffEl = hudDom.buffs;
      if (buffEl && data.hero?.buffs) {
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
        if (buffEl._lastHtml !== nextHtml) {
          buffEl._lastHtml = nextHtml;
          buffEl.innerHTML = nextHtml;
        }
      }

      // 도우미 바 & 3생명 표시
      const helperCard = hudDom.helperCard;
      if (data.helper) {
        helperCard.classList.remove('hidden');
        const hPct = Math.max(0, (data.helper.hp / data.helper.maxHp) * 100);
        setTextFast(hudDom.helperName, data.helper.name);
        setTextFast(hudDom.helperStatus, data.helper.status);
        setTextFast(hudDom.helperSource, data.helper.source);
        setWidthFast(hudDom.helperHp, hPct);
        setTextFast(
          hudDom.helperHpText,
          data.helper.waitingNextWaveRevive
            ? '0 (다음 웨이브 부활)'
            : `${Math.ceil(data.helper.hp)} / ${data.helper.maxHp}`
        );
        if (hudDom.helperLives) {
          const livesText = data.helper.waitingNextWaveRevive
            ? '💀 다음 웨이브 부활 대기'
            : `생명 ${'❤️'.repeat(Math.max(0, data.helper.lives))}${'🖤'.repeat(Math.max(0, data.helper.maxLives - data.helper.lives))}`;
          setTextFast(hudDom.helperLives, livesText);
        }
      } else {
        helperCard.classList.add('hidden');
      }

      // 콤보
      if (data.combo >= 2) {
        hudDom.comboBox.classList.remove('hidden');
        setTextFast(hudDom.comboNum, String(data.combo));
      } else {
        hudDom.comboBox.classList.add('hidden');
      }

      // 보스 바 (중간 보스 / 최종 보스 자동 구분)
      if (data.boss) {
        hudDom.bossHud.classList.remove('hidden');
        const bPct = Math.max(0, (data.boss.hp / data.boss.maxHp) * 100);
        setTextFast(hudDom.bossTag, data.boss.tag || 'ROUND 1 BOSS');
        setTextFast(hudDom.bossName, data.boss.name);
        setWidthFast(hudDom.bossHpFill, bPct);
        setTextFast(hudDom.bossHpText, `${Math.ceil(data.boss.hp)} / ${data.boss.maxHp}`);
      } else {
        hudDom.bossHud.classList.add('hidden');
      }
    },
    onRoundClear: (info) => {
      if (!isGuest2P && coopNet.connected) {
        coopNet.send({ type: 'banner', title: `ROUND ${info.round} CLEAR!`, sub: `최종 점수 ${info.score.toLocaleString()}` });
      }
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
      if (!isGuest2P && coopNet.connected) {
        coopNet.send({ type: 'banner', title: 'GAME OVER', sub: '1P 호스트가 재도전할 때까지 대기 중...' });
      }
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

// ==================== 하이브리드 2P 원격 통신 & 멀티터치 컨트롤러 ====================

function setHostStatusUi(connected, text) {
  const el = document.getElementById('coop-host-status');
  if (!el) return;
  el.textContent = text;
  el.className = `coop-status ${connected ? 'connected' : 'waiting'}`;
}

const coopNet = new CoopNetwork({
  onPeerConnected: () => {
    if (!isGuest2P) {
      setHostStatusUi(true, '✅ 2P 도우미 연결됨!');
      if (helperDirectMode) {
        engine.setRemoteHelperMode(true);
        if (engine.running) {
          showBanner('2P 도우미 접속!', '이제 원격 플레이어가 도우미를 직접 조종합니다!');
          coopNet.send(engine.getSyncSnapshot());
        }
      }
    } else {
      document.getElementById('join-status-msg').textContent = '✅ 호스트 연결 성공!';
      if (!engine.guestMirrorMode) {
        enterGuest2PPlayScreen();
      }
    }
  },
  onPeerDisconnected: () => {
    if (!isGuest2P) {
      setHostStatusUi(false, '⏳ 2P 연결 끊김 (AI 자동 복귀)');
      engine.setRemoteHelperMode(false);
      if (engine.running) {
        showBanner('2P 연결 종료', '도우미가 AI 자동 전투로 전환되었습니다.');
      }
    } else {
      guestWaitBanner.classList.remove('hidden');
      document.querySelector('#guest-wait-banner .guest-wait-title').textContent = '⚠️ 호스트 연결이 끊어졌습니다';
      document.getElementById('guest-wait-sub').textContent = '1P 호스트가 다시 열거나 나가기 버튼으로 로비로 돌아가세요.';
    }
  },
  onLinkStats: (stats) => {
    const pingTxt = stats.rttMs > 0 ? ` ${stats.rttMs}ms` : '';
    if (!isGuest2P) {
      engine.setSyncRate(stats.mode === 'p2p' ? 30 : 20);
      if (coopNet.connected) {
        setHostStatusUi(
          true,
          stats.mode === 'p2p' ? `⚡ 2P P2P 직결 (${pingTxt.trim() || '초저지연'})` : `🌐 2P 연결됨${pingTxt}`
        );
      }
    } else {
      engine.setGuestLinkBadge(
        stats.mode === 'p2p' ? `⚡ P2P 직결${pingTxt}` : `🌐 릴레이${pingTxt}`
      );
    }
  },
  onStatus: (msg) => {
    if (isGuest2P) {
      const el = document.getElementById('join-status-msg');
      if (el) el.textContent = msg;
    }
  },
  onMessage: (msg) => {
    if (!msg) return;
    if (!isGuest2P) {
      // 호스트가 2P 입력 수신 -> 도우미 직접 조종!
      if (!helperDirectMode) return;
      if (msg.type === 'input') {
        engine.setRemoteHelperMode(true);
        engine.setRemoteHelperInput(msg);
      } else if (msg.type === 'action') {
        engine.setRemoteHelperMode(true);
        engine.triggerRemoteHelperAction(msg.action);
      }
    } else {
      // 2P 게스트가 호스트 상태 수신 -> 3D 미러링 & HUD 갱신!
      if (msg.t === 's' || msg.type === 'state') {
        guestWaitBanner.classList.add('hidden');
        engine.applySyncSnapshot(msg);
      } else if (msg.type === 'banner') {
        showBanner(msg.title, msg.sub);
      }
    }
  },
});

const touchControls = new TouchControls({
  rootEl: document.getElementById('touch-controls'),
  onStateChange: (st) => {
    if (isGuest2P) {
      guestTouchState = st;
      flushGuestCombinedInput();
    } else {
      engine.setHeroTouchInput(st);
    }
  },
  onAction: (action) => {
    audio.init();
    if (isGuest2P) {
      // 0ms 즉시 로컬 예측 재생 + 호스트 즉시 전송
      engine.triggerGuestLocalAction(action);
      coopNet.send({ type: 'action', action });
    } else {
      engine.triggerHeroAction(action);
    }
  },
});

function syncTouchPadVisibility(inPlay) {
  const show = inPlay && (touchPadManualEnabled || isGuest2P);
  touchControls.setVisible(show);
  document.body.classList.toggle('touch-active', show);
  const btn = document.getElementById('btn-touch-toggle');
  if (btn) btn.textContent = show ? '📱 터치 ON' : '📱 터치 OFF';
}

function flushGuestCombinedInput(forceImmediate = false) {
  if (!isGuest2P || !coopNet.connected) return;
  let ix = 0;
  let iz = 0;
  if (guestKeyState.has('KeyA') || guestKeyState.has('ArrowLeft')) ix -= 1;
  if (guestKeyState.has('KeyD') || guestKeyState.has('ArrowRight')) ix += 1;
  if (guestKeyState.has('KeyW') || guestKeyState.has('ArrowUp')) iz -= 1;
  if (guestKeyState.has('KeyS') || guestKeyState.has('ArrowDown')) iz += 1;
  const kLen = Math.hypot(ix, iz);
  if (kLen > 1) { ix /= kLen; iz /= kLen; }

  const useTouch = Math.hypot(guestTouchState.ix, guestTouchState.iz) > 0.1;
  const payload = {
    type: 'input',
    ix: Number((useTouch ? guestTouchState.ix : ix).toFixed(2)),
    iz: Number((useTouch ? guestTouchState.iz : iz).toFixed(2)),
    dash: Boolean(guestTouchState.dash),
    guard: Boolean(guestTouchState.guard || guestKeyState.has('ShiftLeft') || guestKeyState.has('ShiftRight')),
  };

  // 네트워크 지연 없이 2P 로컬 도우미 이동/가드 즉시 반영 (0ms 예측!)
  engine.applyGuestLocalInput(payload);

  const serialized = JSON.stringify(payload);
  if (serialized === lastSentGuestInputJson) return;

  const isStop = payload.ix === 0 && payload.iz === 0;
  const now = performance.now();
  const elapsed = now - lastGuestInputSentAt;

  // P2P 직결 시 33ms(30Hz), 릴레이 시 45ms(22Hz) 전송, 정지/가드/키입력은 0ms 즉시 전송
  const minInterval = coopNet.isDirectP2P() ? 33 : 45;
  if (forceImmediate || isStop || elapsed >= minInterval) {
    if (guestInputThrottleTimer) {
      clearTimeout(guestInputThrottleTimer);
      guestInputThrottleTimer = null;
    }
    lastSentGuestInputJson = serialized;
    lastGuestInputSentAt = now;
    coopNet.send(payload);
  } else if (!guestInputThrottleTimer) {
    guestInputThrottleTimer = setTimeout(() => {
      guestInputThrottleTimer = null;
      flushGuestCombinedInput(true);
    }, Math.max(8, minInterval - elapsed));
  }
}

// 2P 게스트 PC 키보드 조작 지원 (PC로 2P 접속해도 WASD/방향키 + J/K/Space/L/Shift로 도우미 조종!)
window.addEventListener('keydown', (e) => {
  if (!isGuest2P) return;
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    e.preventDefault();
  }
  const fresh = !guestKeyState.has(code);
  guestKeyState.add(code);
  flushGuestCombinedInput(true);

  if (fresh && coopNet.connected) {
    let act = '';
    if (code === 'KeyJ' || code === 'KeyZ') act = 'punch';
    else if (code === 'KeyK' || code === 'KeyX') act = 'kick';
    else if (code === 'Space') act = 'jump';
    else if (code === 'KeyL' || code === 'KeyC') act = 'special';
    if (act) {
      engine.triggerGuestLocalAction(act);
      coopNet.send({ type: 'action', action: act });
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (!isGuest2P) return;
  guestKeyState.delete(e.code);
  flushGuestCombinedInput(true);
});

function enterGuest2PPlayScreen() {
  joinModal.classList.add('hidden');
  setupScreen.classList.add('hidden');
  resultModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  hudEl.classList.remove('hidden');
  if (heroPreview) heroPreview.active = false;
  if (helperPreview) helperPreview.active = false;

  document.getElementById('btn-pause').classList.add('hidden');
  document.getElementById('btn-guest-pad-mode').classList.remove('hidden');
  document.getElementById('btn-guest-leave').classList.remove('hidden');

  // 이미 미러 모드가 실행 중이면 3D 씬을 중복 초기화하지 않음 (이중 진입 레이스 방지!)
  if (!engine.guestMirrorMode) {
    guestWaitBanner.classList.remove('hidden');
    document.querySelector('#guest-wait-banner .guest-wait-title').textContent = '🎮 2P 도우미로 접속 완료!';
    document.getElementById('guest-wait-sub').textContent =
      '1P(허제니) 호스트가 라운드를 시작하면 자동으로 전투에 합류합니다.';
    engine.startGuestMirror();
  }
  syncTouchPadVisibility(true);
}

async function setHelperControlMode(direct) {
  helperDirectMode = Boolean(direct);
  document.getElementById('btn-mode-ai').classList.toggle('active', !helperDirectMode);
  document.getElementById('btn-mode-direct').classList.toggle('active', helperDirectMode);
  const hostBox = document.getElementById('coop-host-box');
  hostBox.classList.toggle('hidden', !helperDirectMode);

  if (!helperDirectMode) {
    engine.setRemoteHelperMode(false);
    coopNet.disconnect();
    return;
  }

  setHostStatusUi(false, '🌐 인터넷 방 개설 중...');
  try {
    const info = await coopNet.hostRoom();
    document.getElementById('coop-room-code').textContent = info.code;
    document.getElementById('coop-join-url').value = info.joinUrl;
    const tipEl = document.getElementById('coop-host-tip');
    if (tipEl) {
      tipEl.textContent = info.isLocalHostPage
        ? `🌐 글로벌 인터넷 방(${info.brokerName}) 개설 완료! 외부 PC/모바일(LTE·5G)에서 위 공개 링크 또는 방 코드 [${info.code}]로 접속하면 도우미를 직접 조종합니다.`
        : `🌐 글로벌 인터넷 방(${info.brokerName}) 개설 완료! 서로 다른 네트워크(LTE·5G·다른 지역 PC)에서 위 초대 링크나 방 코드만 입력하면 바로 도우미를 조종합니다!`;
    }
    setHostStatusUi(false, '⏳ 인터넷 2P 접속 대기 중...');
  } catch (err) {
    setHostStatusUi(false, `⚠️ 인터넷 방 개설 실패: ${err.message || err}`);
  }
}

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
  ensurePreviewers();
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
  ensurePreviewers();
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
  isGuest2P = false;
  currentRoundNum = roundNum;
  document.title = `DOUBLE DRAGON: NEON STREETS — Round ${roundNum} / 10`;
  const heroProfile = HERO_ROSTER.find((h) => h.id === selectedHeroId) || HERO_ROSTER[0];
  const helperProfile = HELPER_ROSTER.find((h) => h.id === selectedHelperId) || HELPER_ROSTER[0];
  setupScreen.classList.add('hidden');
  resultModal.classList.add('hidden');
  pauseModal.classList.add('hidden');
  guestWaitBanner.classList.add('hidden');
  hudEl.classList.remove('hidden');
  document.getElementById('btn-pause').classList.remove('hidden');
  document.getElementById('btn-guest-pad-mode').classList.add('hidden');
  document.getElementById('btn-guest-leave').classList.add('hidden');
  if (heroPreview) heroPreview.active = false;
  if (helperPreview) helperPreview.active = false;

  engine.setRemoteHelperMode(helperDirectMode && coopNet.connected);
  await engine.startRound({
    roundNumber: roundNum,
    heroProfile,
    helperProfile,
    helperCustomName: customHelperName.trim(),
    heroCustomGlb,
    helperCustomGlb,
    carryScore,
  });
  syncTouchPadVisibility(true);
}

function returnToSetup() {
  engine.running = false;
  engine.paused = false;
  if (isGuest2P) {
    isGuest2P = false;
    guestPadOnly = false;
    document.body.classList.remove('pad-only-mode');
    engine.stopGuestMirror();
    coopNet.disconnect();
  }
  audio.stopBgm();
  pauseModal.classList.add('hidden');
  resultModal.classList.add('hidden');
  guestWaitBanner.classList.add('hidden');
  hudEl.classList.add('hidden');
  syncTouchPadVisibility(false);
  setupScreen.classList.remove('hidden');
  ensurePreviewers();
  heroPreview.active = true;
  helperPreview.active = true;
  if (!heroPreview.rig) refreshHeroPreview();
  if (!helperPreview.rig) refreshHelperPreview();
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
    if (target === 'hero' && heroPreview) {
      if (anim === 'punch2') {
        const steps = ['punch1', 'punch2', 'punch3'];
        anim = steps[heroPreviewPunchStep % 3];
        heroPreviewPunchStep++;
      }
      heroPreview.playAnim(anim);
    }
    if (target === 'helper' && helperPreview) helperPreview.playAnim(anim);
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

// 모바일 터치패드 토글 & 2P 도우미 직접하기 이벤트
document.getElementById('btn-touch-toggle').addEventListener('click', () => {
  touchPadManualEnabled = !touchPadManualEnabled;
  syncTouchPadVisibility(!hudEl.classList.contains('hidden'));
});

document.getElementById('btn-mode-ai').addEventListener('click', () => setHelperControlMode(false));
document.getElementById('btn-mode-direct').addEventListener('click', () => setHelperControlMode(true));

document.getElementById('btn-copy-invite').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const input = document.getElementById('coop-join-url');
  const text = input?.value || '';
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = '✅ 복사됨!';
    setTimeout(() => { btn.textContent = '📋 링크 복사'; }, 1600);
  } catch {
    input.select();
    document.execCommand('copy');
    btn.textContent = '✅ 복사됨!';
    setTimeout(() => { btn.textContent = '📋 링크 복사'; }, 1600);
  }
});

// 2P 도우미 참가 모달 이벤트
async function startJoinAs2P(code) {
  const cleanCode = (code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const statusEl = document.getElementById('join-status-msg');
  if (!cleanCode || cleanCode.length < 4) {
    statusEl.textContent = '⚠️ 1P 호스트의 6자리 방 코드를 입력해 주세요.';
    return;
  }
  audio.init();
  isGuest2P = true;
  statusEl.textContent = `🌐 인터넷 방 [${cleanCode}] 에 연결하는 중...`;
  try {
    await coopNet.joinRoom(cleanCode);
    if (!engine.guestMirrorMode) {
      enterGuest2PPlayScreen();
    }
  } catch (err) {
    isGuest2P = false;
    statusEl.textContent = `⚠️ 연결 실패: ${err.message || err}`;
  }
}

document.getElementById('btn-open-join').addEventListener('click', () => {
  document.getElementById('join-status-msg').textContent = '';
  joinModal.classList.remove('hidden');
  document.getElementById('input-join-code').focus();
});

document.getElementById('btn-cancel-join').addEventListener('click', () => {
  joinModal.classList.add('hidden');
});

document.getElementById('btn-confirm-join').addEventListener('click', () => {
  startJoinAs2P(document.getElementById('input-join-code').value);
});

document.getElementById('input-join-code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') startJoinAs2P(e.currentTarget.value);
});

document.getElementById('btn-guest-pad-mode').addEventListener('click', (e) => {
  guestPadOnly = !guestPadOnly;
  engine.setGuestPadOnlyMode(guestPadOnly);
  document.body.classList.toggle('pad-only-mode', guestPadOnly);
  e.currentTarget.textContent = guestPadOnly ? '📺 3D화면 켜기' : '🎮 패드전용';
});

document.getElementById('btn-guest-leave').addEventListener('click', returnToSetup);

// 초기 렌더링
renderRoadmap();
updateSelectedRoundUI();
renderHeroCards();
renderHelperCards();

// URL에 ?join=방코드 파라미터가 있으면 로비 3D WebGL 프리뷰 컨텍스트 자체를 생성하지 않고 즉시 2P 접속!
// (모바일에서 WebGL 컨텍스트 3개 동시 생성으로 인한 화면 블랙아웃/컨텍스트 손실 원천 차단)
const urlJoinCode = new URLSearchParams(window.location.search).get('join');
if (urlJoinCode) {
  document.getElementById('input-join-code').value = urlJoinCode.toUpperCase();
  joinModal.classList.remove('hidden');
  startJoinAs2P(urlJoinCode);
} else {
  ensurePreviewers();
  refreshHeroPreview();
  refreshHelperPreview();
}
