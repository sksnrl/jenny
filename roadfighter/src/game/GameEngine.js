import * as THREE from 'three';
import { CharacterRig, HERO_DEFAULT_PALETTE } from '../engine/CharacterRig.js';
import { EffectsManager } from '../engine/Effects.js';
import { ENEMY_ARCHETYPES, HELPER_ROSTER, HERO_ROSTER, ROUNDS, TOTAL_ROUNDS } from '../data/rounds.js';
import { HELPER_DIALOGUES, HERO_DIALOGUES_BY_ID, pickHeroLine, pickHelperLine } from '../data/dialogues.js';
import { buildStageForRound, createPickupMesh, ITEM_CATALOG } from './StageBuilder.js';
import { Fighter } from './Fighter.js';
import { updateEnemyAI } from './EnemyAI.js';
import { HelperAI } from './HelperAI.js';

export class GameEngine {
  constructor({ canvas, popupLayer, audio, callbacks }) {
    this.canvas = canvas;
    this.popupLayer = popupLayer;
    this.audio = audio;
    this.callbacks = callbacks || {};

    this.isMobileDevice =
      'ontouchstart' in window ||
      (navigator.maxTouchPoints || 0) > 0 ||
      window.innerWidth <= 960;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobileDevice ? 1.15 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isMobileDevice;
    this.renderer.shadowMap.type = this.isMobileDevice ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1020);
    this.scene.fog = new THREE.Fog(0x0b1020, 18, 46);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(3.5, 5.4, 11.4);
    this.camera.lookAt(3.5, 1.35, 0);

    this.effects = new EffectsManager(this.scene, this.camera, this.popupLayer);

    this._setupLights();

    // 게임 런타임 상태
    this.running = false;
    this.paused = false;
    this.roundData = ROUNDS[0];
    this.stageGroup = null;
    this.destructibles = [];
    this.obstacles = [];
    this.hazards = [];
    this.pickups = [];

    this.hero = null;
    this.heroProfile = HERO_ROSTER[0];
    this.helper = null;
    this.helperAI = null;
    this.helperProfile = null;
    this.enemies = [];

    this.currentZoneIndex = 0;
    this.zoneActive = false;
    this.zoneLockedBounds = null;
    this.pendingSpawns = [];
    this.spawningInFlight = 0;
    this.spawnCounter = 0;

    this.cameraX = 3.5;
    this.cameraShake = 0;
    this.hitstopTimer = 0;

    this.score = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.koCount = 0;
    this.elapsedTime = 0;
    this.resultTriggered = false;

    // 말풍선 쿨다운 및 상태 추적
    this.speechCooldowns = { hero: 0, helper: 0 };
    this.scheduledSpeeches = [];
    this.heroLowHpWarned = false;
    this.helperWasDown = false;
    this.lastComboMilestone = 0;
    this.helperLastSpecialTime = 0;

    // 입력 상태 (1P 키보드 + 1P 모바일 터치)
    this.keys = new Set();
    this.lastTapKey = '';
    this.lastTapTime = 0;
    this.isDashing = false;
    this.heroTouchInput = { ix: 0, iz: 0, dash: false, guard: false };

    // 2P 원격 도우미 직접 조종 & 게스트 3D 미러 모드
    this.remoteHelperMode = false;
    this.remoteHelperInput = { ix: 0, iz: 0, dash: false, guard: false };
    this.syncBroadcastAccum = 0;
    this.syncInterval = 0.05; // 기본 20Hz(릴레이), P2P 직결 시 30Hz(0.033s)로 자동 상승
    this.goArrowVisible = false;

    this.guestMirrorMode = false;
    this.guestPadOnlyMode = false;
    this.guestRoundNum = 0;
    this.guestHeroId = '';
    this.guestHelperId = '';
    this.guestSceneBuildToken = 0;
    this.guestEnemyMap = new Map();
    this.guestEnemySpawning = new Set();
    this.guestPickupMeshes = [];
    this.guestLatestSnap = null;
    this.guestSnapReceivedAt = 0;
    this.guestLocalInput = { ix: 0, iz: 0, dash: false, guard: false };
    this.guestLocalActionUntil = 0;
    this.guestLocalJumpVy = 0;
    this.guestLinkBadge = '🎮 내 캐릭터 (2P)';

    // 모바일 WebGL 컨텍스트 손실 대비
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this._bindEvents();
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0x88b2ff, 0x261d30, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    this.sunLight.position.set(10, 16, 11);
    this.sunLight.castShadow = !this.isMobileDevice;
    const shadowRes = this.isMobileDevice ? 512 : 1536;
    this.sunLight.shadow.mapSize.width = shadowRes;
    this.sunLight.shadow.mapSize.height = shadowRes;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 45;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 12;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 네온 리어 림 라이트
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    this.rimLight.position.set(-6, 6, -10);
    this.scene.add(this.rimLight);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.running) return;
      const code = e.code;

      if (code === 'KeyP' || code === 'Escape') {
        this.togglePause();
        return;
      }

      if (this.paused || this.resultTriggered) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }

      // 더블탭 대시 판정 (좌/우)
      if (!this.keys.has(code) && (code === 'KeyD' || code === 'ArrowRight' || code === 'KeyA' || code === 'ArrowLeft')) {
        const now = performance.now();
        if (this.lastTapKey === code && now - this.lastTapTime < 260) {
          this.isDashing = true;
        }
        this.lastTapKey = code;
        this.lastTapTime = now;
      }

      const freshPress = !this.keys.has(code);
      this.keys.add(code);

      if (freshPress && this.hero && !this.guestMirrorMode) {
        if (code === 'KeyJ' || code === 'KeyZ') {
          this.triggerHeroAction('punch');
        } else if (code === 'KeyK' || code === 'KeyX') {
          this.triggerHeroAction('kick');
        } else if (code === 'Space') {
          this.triggerHeroAction('jump');
        } else if (code === 'KeyL' || code === 'KeyC') {
          this.triggerHeroAction('special');
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (
        !this.keys.has('KeyD') &&
        !this.keys.has('ArrowRight') &&
        !this.keys.has('KeyA') &&
        !this.keys.has('ArrowLeft')
      ) {
        this.isDashing = false;
      }
    });
  }

  setHeroTouchInput(input) {
    this.heroTouchInput = {
      ix: Number(input?.ix || 0),
      iz: Number(input?.iz || 0),
      dash: Boolean(input?.dash),
      guard: Boolean(input?.guard),
    };
  }

  triggerHeroAction(action) {
    if (!this.running || this.paused || this.resultTriggered || !this.hero || this.guestMirrorMode) return;
    if (action === 'punch') {
      const atk = this.hero.startPunch();
      if (atk) this.audio?.playSwing(atk.heavy);
    } else if (action === 'kick') {
      const atk = this.hero.startKick();
      if (atk) this.audio?.playSwing(true);
    } else if (action === 'jump') {
      if (this.hero.startJump()) {
        this.audio?.playJump();
        this.effects.spawnDust(new THREE.Vector3(this.hero.x, 0, this.hero.z), 5);
      }
    } else if (action === 'special') {
      const sp = this.hero.startSpecial();
      if (sp) {
        this.audio?.playSpecial();
        const spNames = {
          jenny_white: '화이트 드래곤 선풍각!!',
          jenny_pirate: '파이럿 데몰리션 휠윈드!!',
          jenny_santa: '스노우 스톰 스타 점프!!',
          jenny_school: '라이트닝 연속 발차기!!',
          jenny_maid: '로열 피루엣 스핀!!',
        };
        const spColors = {
          jenny_white: 0x38bdf8,
          jenny_pirate: 0xf43f5e,
          jenny_santa: 0xfef08a,
          jenny_school: 0x60a5fa,
          jenny_maid: 0xe879f9,
        };
        const hid = this.heroProfile?.id || 'jenny_white';
        this.effects.spawnHitSpark(new THREE.Vector3(this.hero.x, 1.1, this.hero.z), {
          heavy: true,
          color: spColors[hid] || 0x38bdf8,
        });
        this.effects.spawnPopup(
          new THREE.Vector3(this.hero.x, 2.15, this.hero.z),
          spNames[hid] || 'DRAGON SPIN!',
          'callout'
        );
        this._sayHero('special', true, 2.0);
        this.cameraShake = 0.24;
      }
    }
  }

  setSyncRate(hz) {
    const clamped = Math.max(12, Math.min(35, Number(hz) || 20));
    this.syncInterval = 1 / clamped;
  }

  setGuestLinkBadge(label) {
    this.guestLinkBadge = label || '🎮 내 캐릭터 (2P)';
  }

  setRemoteHelperMode(enabled) {
    this.remoteHelperMode = Boolean(enabled);
    if (!enabled) {
      this.remoteHelperInput = { ix: 0, iz: 0, dash: false, guard: false };
    }
    if (this.helper && this.helper.alive) {
      this.helper.aiStatusLabel = enabled ? '🎮 2P 직접 조종' : 'AI 자동 전투';
    }
  }

  setRemoteHelperInput(input) {
    this.remoteHelperInput = {
      ix: Math.max(-1, Math.min(1, Number(input?.ix || 0))),
      iz: Math.max(-1, Math.min(1, Number(input?.iz || 0))),
      dash: Boolean(input?.dash),
      guard: Boolean(input?.guard),
    };
  }

  triggerRemoteHelperAction(action) {
    if (!this.running || this.paused || this.resultTriggered || !this.helper || !this.helper.alive) return;
    if (!this.remoteHelperMode) return;

    let triggered = false;
    if (action === 'punch') {
      const atk = this.helper.startPunch();
      if (atk) {
        this.audio?.playSwing(atk.heavy);
        this.helper.aiStatusLabel = '🎮 2P 펀치!';
        triggered = true;
      }
    } else if (action === 'kick') {
      const atk = this.helper.startKick();
      if (atk) {
        this.audio?.playSwing(true);
        this.helper.aiStatusLabel = '🎮 2P 발차기!';
        triggered = true;
      }
    } else if (action === 'jump') {
      if (this.helper.startJump()) {
        this.audio?.playJump();
        this.effects.spawnDust(new THREE.Vector3(this.helper.x, 0, this.helper.z), 5);
        this.helper.aiStatusLabel = '🎮 2P 점프!';
        triggered = true;
      }
    } else if (action === 'special') {
      const sp = this.helper.startSpecial();
      if (sp) {
        this.audio?.playSpecial();
        this.effects.spawnHitSpark(new THREE.Vector3(this.helper.x, 1.1, this.helper.z), {
          heavy: true,
          color: 0x4ade80,
        });
        this.effects.spawnPopup(new THREE.Vector3(this.helper.x, 2.1, this.helper.z), '2P SPECIAL!!', 'callout');
        this._sayHelper('special', true, 2.0);
        this.helper.aiStatusLabel = '🎮 2P 필살기!';
        this.cameraShake = Math.max(this.cameraShake, 0.2);
        triggered = true;
      }
    }

    // 2P 액션 직후 다음 프레임에 즉시 스냅샷 플러시 (체감 지연 최소화)
    if (triggered) {
      this.syncBroadcastAccum = this.syncInterval;
    }
  }

  _updateRemoteHelperControls() {
    const helper = this.helper;
    if (!helper || !helper.alive) return;
    if (!helper.canAct()) return;

    const inp = this.remoteHelperInput;
    if (inp.guard && helper.isGrounded() && helper.state !== 'attack') {
      helper.state = 'guard';
      helper.vx = 0;
      helper.vz = 0;
      helper.aiStatusLabel = '🎮 2P 가드';
      return;
    } else if (helper.state === 'guard' && !inp.guard) {
      helper.state = 'idle';
    }

    if (helper.state === 'attack' && helper.isGrounded()) return;

    let ix = inp.ix;
    let iz = inp.iz;
    const mag = Math.hypot(ix, iz);
    if (mag > 0.12) {
      if (mag > 1) {
        ix /= mag;
        iz /= mag;
      }
      const runMult = inp.dash ? 1.38 : 1.0;
      const moveSpd = helper.getEffectiveSpeed();
      helper.vx = ix * moveSpd * runMult;
      helper.vz = iz * (moveSpd * 0.74) * runMult;
      if (Math.abs(ix) > 0.08) helper.facing = ix > 0 ? 1 : -1;
      if (helper.isGrounded() && helper.state !== 'attack') {
        helper.state = inp.dash ? 'run' : 'walk';
      }
      helper.aiStatusLabel = inp.dash ? '🎮 2P 대시' : '🎮 2P 직접 조종';
    } else if (helper.isGrounded() && helper.state !== 'attack') {
      helper.vx = 0;
      helper.vz = 0;
      helper.state = 'idle';
      helper.aiStatusLabel = '🎮 2P 직접 조종';
    }
  }

  togglePause() {
    if (!this.running || this.resultTriggered) return;
    this.paused = !this.paused;
    this.callbacks.onPauseChange?.(this.paused);
  }

  _clearSceneEntities() {
    if (this.stageGroup) {
      this.scene.remove(this.stageGroup);
      this.stageGroup = null;
    }
    if (this.hero) {
      this.scene.remove(this.hero.group);
      this.hero = null;
    }
    if (this.helper) {
      this.scene.remove(this.helper.group);
      this.helper = null;
    }
    for (const enemy of this.enemies) {
      this.scene.remove(enemy.group);
    }
    for (const item of this.pickups) {
      this.scene.remove(item.mesh);
    }
    for (const m of this.guestEnemyMap.values()) {
      this.scene.remove(m.group);
    }
    for (const m of this.guestPickupMeshes) {
      this.scene.remove(m);
    }
    this.guestEnemyMap.clear();
    this.guestEnemySpawning.clear();
    this.guestPickupMeshes = [];
    this.enemies = [];
    this.destructibles = [];
    this.obstacles = [];
    this.hazards = [];
    this.pickups = [];
    this.pendingSpawns = [];
    this.spawningInFlight = 0;
    this.effects.clear();
  }

  async startRound({
    roundNumber = 1,
    heroProfile = HERO_ROSTER[0],
    helperProfile,
    helperCustomName = '',
    heroCustomGlb = null,
    helperCustomGlb = null,
    carryScore = 0,
  }) {
    this.running = false;
    this.guestMirrorMode = false;
    this.paused = false;
    this.resultTriggered = false;
    this.keys.clear();
    this.heroTouchInput = { ix: 0, iz: 0, dash: false, guard: false };
    this._clearSceneEntities();

    const foundRound = ROUNDS.find((r) => r.round === roundNumber && r.playable) || ROUNDS[0];
    this.roundData = foundRound;
    this.heroProfile = heroProfile || HERO_ROSTER[0];
    this.helperProfile = helperProfile;
    this.helperCustomName = (helperCustomName || '').trim();
    this.helperAI = helperProfile ? new HelperAI(helperProfile) : null;

    // 1. 라운드 테마별 3D 스테이지 구성 및 조명/안개 분위기 전환
    const stage = buildStageForRound(this.scene, this.roundData);
    this.stageGroup = stage.stageGroup;
    this.destructibles = stage.destructibles;
    this.obstacles = stage.obstacles || [];
    this.hazards = stage.hazards || [];

    if (stage.themeEnv) {
      this.scene.background = new THREE.Color(stage.themeEnv.sky);
      this.scene.fog = new THREE.Fog(stage.themeEnv.fog, 18, 48);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(stage.themeEnv.hemiSky);
        this.hemiLight.groundColor.setHex(stage.themeEnv.hemiGround);
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(stage.themeEnv.sunColor);
        this.sunLight.intensity = stage.themeEnv.sunIntensity;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(stage.themeEnv.rimColor);
      }
    }

    // 2. 주인공 로드 (jenny.glb ~ jenny5.glb -> 없으면 해당 컨셉 임시 리깅 캐릭터)
    const hp = this.heroProfile;
    const heroRig = await CharacterRig.create({
      candidates: hp.modelCandidates || ['./jenny.glb'],
      customUrl: heroCustomGlb?.url || null,
      customFileName: heroCustomGlb?.name || null,
      palette: hp.palette || HERO_DEFAULT_PALETTE,
      scale: 1.0,
      style: hp.style || 'jenny_white',
      motionStyle: hp.motionStyle || 'jenny_white',
    });

    this.hero = new Fighter({
      id: 'hero',
      name: `허제니 (${hp.name})`,
      team: 'ally',
      role: 'hero',
      rig: heroRig,
      x: 1.6,
      z: 0.4,
      maxHp: hp.stats?.maxHp || 450,
      speed: hp.stats?.speed || 4.8,
      attackMultiplier: hp.stats?.attackPower || 1.0,
      ringColor: hp.palette?.accent || 0x38bdf8,
    });
    this.scene.add(this.hero.group);

    // 3. 도우미 로드 (helper.glb ~ helper5.glb -> 없으면 해당 컨셉 임시 리깅 캐릭터)
    if (helperProfile) {
      const helperRig = await CharacterRig.create({
        candidates: helperProfile.modelCandidates,
        customUrl: helperCustomGlb?.url || null,
        customFileName: helperCustomGlb?.name || null,
        palette: helperProfile.palette,
        scale: helperProfile.scale || 1.0,
        style: helperProfile.style || 'default',
        motionStyle: helperProfile.motionStyle || 'default',
      });

      const resolvedHelperName = this.helperCustomName || helperProfile.name;
      this.helper = new Fighter({
        id: 'helper',
        name: resolvedHelperName,
        team: 'ally',
        role: 'helper',
        rig: helperRig,
        x: 0.1,
        z: -0.6,
        maxHp: helperProfile.stats.maxHp,
        speed: helperProfile.stats.speed,
        attackMultiplier: helperProfile.stats.attackPower,
        ringColor: helperProfile.palette.accent || 0x4ade80,
      });
      this.helper.aiStatusLabel = this.remoteHelperMode ? '🎮 2P 직접 조종' : '출격 완료!';
      this.scene.add(this.helper.group);
    }

    // 4. 진행 상태 초기화
    this.currentZoneIndex = 0;
    this.zoneActive = false;
    this.zoneLockedBounds = null;
    this.cameraX = 3.5;
    this.score = carryScore;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.koCount = 0;
    this.elapsedTime = 0;
    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.speechCooldowns = { hero: 0, helper: 0 };
    this.scheduledSpeeches = [];
    this.heroLowHpWarned = false;
    this.helperWasDown = false;
    this.lastComboMilestone = 0;
    this.helperLastSpecialTime = 0;

    this.running = true;
    this.goArrowVisible = true;
    this.audio?.startBgm();
    this.callbacks.onBanner?.(`ROUND ${this.roundData.round} / ${TOTAL_ROUNDS}`, this.roundData.title);
    this.callbacks.onGoArrow?.(true);
    this._sayHero('stageStart', true, 2.8);
    this._scheduleSpeech(1.35, () => this._sayHelper('stageStart', true, 2.8));
    this._emitHud();

    return {
      heroSource: heroRig.sourceLabel,
      heroIsGlb: !heroRig.isProcedural,
      helperSource: this.helper ? this.helper.rig.sourceLabel : '미선택',
      helperIsGlb: this.helper ? !this.helper.rig.isProcedural : false,
    };
  }

  _spawnEnemy(spawnDef) {
    const arch = ENEMY_ARCHETYPES[spawnDef.type] || ENEMY_ARCHETYPES.punk;
    const diff = this.roundData.difficulty || { hpMult: 1, atkMult: 1, spdMult: 1 };
    const id = `enemy_${++this.spawnCounter}`;
    this.spawningInFlight++;

    // 라운드별 고유 생김새(style)와 난이도 미세 배율을 적용해 적 스폰
    CharacterRig.create({
      candidates: [],
      palette: arch.palette,
      scale: arch.scale,
      isBoss: Boolean(arch.isBoss),
      style: arch.style || 'default',
    }).then((rig) => {
      this.spawningInFlight = Math.max(0, this.spawningInFlight - 1);
      if (!this.running) return;
      const enemy = new Fighter({
        id,
        name: arch.name,
        team: 'enemy',
        role: arch.isBoss ? 'boss' : 'enemy',
        rig,
        x: spawnDef.x,
        z: spawnDef.z,
        maxHp: Math.round(arch.maxHp * diff.hpMult),
        speed: Number((arch.speed * diff.spdMult).toFixed(2)),
        attackMultiplier: (arch.attackPower * diff.atkMult) / 13,
        isBoss: Boolean(arch.isBoss),
        superArmor: Boolean(arch.superArmor),
        scoreValue: arch.score,
        ringColor: arch.isBoss ? 0xfacc15 : 0xf43f5e,
      });
      enemy.enemyType = spawnDef.type;
      enemy.preferKick = Boolean(arch.preferKick);
      enemy.baseAttackCooldown = arch.attackCooldown;
      enemy.comboChance = arch.comboChance ?? 0.25;
      enemy.guardChance = arch.guardChance ?? 0.12;
      enemy.bossTag = arch.bossTag || `ROUND ${this.roundData.round} BOSS`;
      enemy.pendingComboLeft = 0;
      enemy.guardTimer = 0;
      enemy.facing = enemy.x > (this.hero?.x || 0) ? -1 : 1;
      this.enemies.push(enemy);
      this.scene.add(enemy.group);
    }).catch(() => {
      this.spawningInFlight = Math.max(0, this.spawningInFlight - 1);
    });
  }

  _updateZones(dt) {
    // 대기 중인 시간차 / 잔여 인원 연동 증원 스폰 처리
    let activeCount = this.enemies.filter((e) => e.alive).length + this.spawningInFlight;
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      const pending = this.pendingSpawns[i];
      const condMet = pending.whenAliveAtMost == null || activeCount <= pending.whenAliveAtMost;
      if (condMet) {
        pending.delay -= dt;
      }
      if (pending.delay <= 0 && condMet) {
        const def = this.pendingSpawns.splice(i, 1)[0];
        this._spawnEnemy(def);
        activeCount++;
      }
    }

    const zones = this.roundData.zones;
    if (this.currentZoneIndex >= zones.length) return;

    const zone = zones[this.currentZoneIndex];

    // 아직 존에 진입하지 않았고, 주인공이 트리거 X를 넘으면 웨이브 시작!
    if (!this.zoneActive && this.hero.x >= zone.triggerX) {
      this.zoneActive = true;
      this._restoreHelperBetweenWaves(false);
      this.zoneLockedBounds = {
        minX: zone.minX,
        maxX: zone.maxX,
        zMin: this.roundData.zMin,
        zMax: this.roundData.zMax,
      };
      this.goArrowVisible = false;
      this.callbacks.onGoArrow?.(false);
      this.callbacks.onBanner?.(
        zone.banner,
        zone.isBossZone ? `보스를 격파하여 라운드 ${this.roundData.round}을 돌파하세요!` : '모든 적을 제압하세요!'
      );
      if (zone.isBossZone) {
        this.audio?.playSpecial();
        this._sayHero('bossAppear', true, 2.8);
        this._scheduleSpeech(1.3, () => this._sayHelper('bossAppear', true, 2.8));
      } else {
        if (this.currentZoneIndex % 2 === 0) {
          this._sayHero('waveStart', false, 2.4);
        } else {
          this._sayHelper('waveStart', false, 2.4);
        }
      }

      for (const e of zone.enemies) {
        if (e.delay && e.delay > 0) {
          this.pendingSpawns.push({ ...e });
        } else {
          this._spawnEnemy(e);
        }
      }
    }

    // 존 클리어 체크
    if (this.zoneActive && this.pendingSpawns.length === 0 && this.spawningInFlight === 0) {
      const aliveEnemies = this.enemies.filter((e) => e.alive);
      if (aliveEnemies.length === 0) {
        this.zoneActive = false;
        this.zoneLockedBounds = null;
        this.currentZoneIndex++;

        if (this.currentZoneIndex >= zones.length) {
          // 라운드 1 클리어!
          this._triggerRoundClear();
        } else {
          this.audio?.playGoCue();
          this.goArrowVisible = true;
          this.callbacks.onGoArrow?.(true);
          this.callbacks.onBanner?.('WAVE CLEAR!', '주인공 체력 60% 회복 · 도우미 생명 3개 완충!');
          this._healHeroBetweenWaves();
          this._restoreHelperBetweenWaves(true);
          this._sayHero('areaClear', true, 2.5);
          this._scheduleSpeech(1.25, () => this._sayHelper('areaClear', true, 2.5));
        }
      }
    }
  }

  _updateHeroControls() {
    const hero = this.hero;
    if (!hero || !hero.canAct()) return;

    // 가드 (Shift 키 또는 모바일 터치 가드 버튼)
    const holdingGuard =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.heroTouchInput.guard;
    if (holdingGuard && hero.isGrounded() && hero.state !== 'attack') {
      hero.state = 'guard';
      hero.vx = 0;
      hero.vz = 0;
      return;
    } else if (hero.state === 'guard' && !holdingGuard) {
      hero.state = 'idle';
    }

    if (hero.state === 'attack' && hero.isGrounded()) return;

    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

    // 모바일 터치 조이스틱 입력 합산
    if (Math.hypot(this.heroTouchInput.ix, this.heroTouchInput.iz) > 0.1) {
      ix = this.heroTouchInput.ix;
      iz = this.heroTouchInput.iz;
    }

    const len = Math.hypot(ix, iz);
    if (len > 0.1) {
      if (len > 1) {
        ix /= len;
        iz /= len;
      }
      const dashActive = this.isDashing || this.heroTouchInput.dash;
      const runMult = dashActive ? 1.42 : 1.0;
      const moveSpd = hero.getEffectiveSpeed();
      hero.vx = ix * moveSpd * runMult;
      hero.vz = iz * (moveSpd * 0.72) * runMult;
      if (Math.abs(ix) > 0.08) hero.facing = ix > 0 ? 1 : -1;
      if (hero.isGrounded() && hero.state !== 'attack') {
        hero.state = dashActive ? 'run' : 'walk';
      }
    } else if (hero.isGrounded() && hero.state !== 'attack') {
      hero.vx = 0;
      hero.vz = 0;
      hero.state = 'idle';
    }
  }

  _processCombat() {
    const allFighters = [this.hero, this.helper, ...this.enemies].filter(Boolean);

    for (const attacker of allFighters) {
      if (!attacker.alive || !attacker.isAttackActive()) continue;
      const atk = attacker.currentAttack;

      // 1. 상대 캐릭터 타격 판정
      for (const target of allFighters) {
        if (target === attacker || target.team === attacker.team || !target.alive) continue;
        if (attacker.attackHitTargets.has(target.id)) continue;

        const dx = target.x - attacker.x;
        const dz = Math.abs(target.z - attacker.z);
        const dy = Math.abs(target.y - attacker.y);

        const inFront = atk.is360 ? Math.abs(dx) <= atk.rangeX : dx * attacker.facing >= -0.35 && dx * attacker.facing <= atk.rangeX;
        if (inFront && dz <= atk.rangeZ && dy <= 1.25) {
          attacker.attackHitTargets.add(target.id);

          const rawDamage = atk.damage * attacker.getEffectiveAttackMultiplier();
          const strikeDir = atk.is360 ? (dx >= 0 ? 1 : -1) : attacker.facing;
          const res = target.takeDamage({
            damage: rawDamage,
            attackerFacing: strikeDir,
            knockbackX: atk.knockbackX,
            knockbackY: atk.knockbackY || 0,
            knockdown: atk.knockdown,
          });

          if (res.hit) {
            const impactPos = new THREE.Vector3(
              (attacker.x + target.x) * 0.5,
              target.y + 1.22,
              (attacker.z + target.z) * 0.5
            );

            if (res.guarded) {
              this.audio?.playGuard();
              this.effects.spawnHitSpark(impactPos, { heavy: false, color: 0x38bdf8 });
              this.effects.spawnPopup(impactPos, `GUARD! (-${res.damage})`, 'guard');
              if (res.counterTriggered) {
                this._executeCounterStrike(target, attacker);
              }
            } else if (res.shieldAbsorbed) {
              this.audio?.playGuard();
              this.effects.spawnHitSpark(impactPos, { heavy: res.shieldBroken, color: 0x38bdf8 });
              this.effects.spawnPopup(
                impactPos,
                res.shieldBroken ? 'SHIELD BREAK!' : '🫧 SHIELD!',
                'guard'
              );
              if (res.counterTriggered) {
                this._executeCounterStrike(target, attacker);
              }
            } else {
              this.audio?.playHit(atk.heavy);
              this.effects.spawnHitSpark(impactPos, {
                heavy: atk.heavy,
                color: attacker.buffs.shock > 0
                  ? 0xa78bfa
                  : attacker.buffs.fire > 0
                    ? 0xf97316
                    : attacker.role === 'helper'
                      ? 0x4ade80
                      : 0xffd166,
              });
              this.effects.spawnPopup(
                impactPos,
                `-${res.damage}`,
                attacker.team === 'ally' ? (atk.heavy ? 'crit' : 'damage') : 'enemyHit'
              );

              if (res.counterTriggered) {
                this._executeCounterStrike(target, attacker);
              }

              // 감전 코일 버프: 타격 시 적 감전 스턴 + 추가 번개 피해!
              if (attacker.team === 'ally' && attacker.buffs.shock > 0 && target.alive && !res.ko) {
                target.applyShockStun(1.45);
                this.effects.spawnHitSpark(impactPos, { heavy: true, color: 0xa78bfa });
                this.effects.spawnPopup(
                  new THREE.Vector3(target.x, target.y + 1.85, target.z),
                  '⚡ 감전!',
                  'guard'
                );
              }

              // 드래곤 플레임 버프: 타격 시 주변 광역 화염 폭발 추가 피해!
              if (attacker.team === 'ally' && attacker.buffs.fire > 0) {
                this._triggerFlameSplash(attacker, target, impactPos);
              }

              attacker.sp = Math.min(attacker.maxSp, attacker.sp + (atk.spGain || 8));

              if (attacker.team === 'ally') {
                this.comboCount++;
                this.comboTimer = 2.4;
                this.maxCombo = Math.max(this.maxCombo, this.comboCount);
                this.score += res.damage * 4 + (atk.heavy ? 40 : 15);

                // 콤보 마일스톤 달성 시 말풍선 반응!
                if (this.comboCount >= 6 && this.comboCount >= this.lastComboMilestone + 6) {
                  this.lastComboMilestone = this.comboCount;
                  if (attacker.role === 'helper') {
                    this._sayHelper('comboHigh', false, 2.2);
                  } else {
                    this._sayHero('comboHigh', false, 2.2);
                  }
                }
              }

              if (atk.heavy || res.ko) {
                this.hitstopTimer = res.ko ? 0.085 : 0.05;
                this.cameraShake = Math.max(this.cameraShake, res.ko ? 0.28 : 0.14);
              }

              if (res.ko && target.team === 'enemy') {
                this.audio?.playKO();
                this.koCount++;
                this.score += target.scoreValue;
                this.effects.spawnPopup(
                  new THREE.Vector3(target.x, 1.9, target.z),
                  target.isBoss ? 'BOSS K.O.!!' : 'K.O.!',
                  'callout'
                );
                // 적 처치 시 확률적 아이템 드랍!
                this._maybeDropFromEnemy(target);
                // 처치 대사 (쿨다운 내 자연스럽게 출력)
                if (attacker.role === 'helper') {
                  this._sayHelper('enemyKO', false, 2.1);
                } else {
                  this._sayHero('enemyKO', false, 2.1);
                }
              } else if (res.helperOutOfLives) {
                this.effects.spawnPopup(
                  new THREE.Vector3(target.x, 2.05, target.z),
                  '도우미 생명 소진! 다음 웨이브 부활',
                  'callout'
                );
                this._sayHelper('helperOutOfLives', true, 3.0);
                this._scheduleSpeech(1.15, () => this._sayHero('helperOutOfLives', true, 2.8));
              } else if (res.helperDown) {
                this.helperWasDown = true;
                this.effects.spawnPopup(
                  new THREE.Vector3(target.x, 2.0, target.z),
                  `도우미 기절! 남은 생명 ${res.helperRemainingLives}`,
                  'callout'
                );
                this._sayHelper('helperDown', true, 2.6);
                this._scheduleSpeech(1.1, () => this._sayHero('helperDown', true, 2.4));
              } else if (target.role === 'hero' && target.hp > 0 && target.hp <= target.maxHp * 0.35 && !this.heroLowHpWarned) {
                this.heroLowHpWarned = true;
                this._sayHero('lowHp', true, 2.6);
                this._scheduleSpeech(1.15, () => this._sayHelper('heroLowHp', true, 2.8));
              } else if (target.role === 'helper' && target.hp > 0 && target.hp <= target.maxHp * 0.3) {
                this._sayHelper('lowHp', false, 2.3);
              }
            }
          }
        }
      }

      // 2. 드럼통 오브젝트 타격 판정 (아군만 파괴 가능)
      if (attacker.team === 'ally') {
        for (const prop of this.destructibles) {
          if (prop.broken || attacker.attackHitTargets.has(prop.id)) continue;
          const dx = prop.x - attacker.x;
          const dz = Math.abs(prop.z - attacker.z);
          const inFront = atk.is360 ? Math.abs(dx) <= atk.rangeX : dx * attacker.facing >= -0.3 && dx * attacker.facing <= atk.rangeX;
          if (inFront && dz <= atk.rangeZ + 0.2) {
            attacker.attackHitTargets.add(prop.id);
            prop.hp -= atk.damage;
            prop.hitShake = 0.2;
            const pos = new THREE.Vector3(prop.x, 0.8, prop.z);
            this.audio?.playHit(true);
            this.effects.spawnHitSpark(pos, { heavy: true, color: 0xfb923c });

            if (prop.hp <= 0) {
              prop.broken = true;
              prop.mesh.visible = false;
              this.score += prop.explosive ? 300 : 150;
              this.effects.spawnDust(pos, 10);
              if (prop.explosive) {
                this._triggerExplosiveBarrel(prop);
              } else if (prop.drop) {
                this._spawnPickup(prop.drop, prop.x, prop.z);
              }
            }
          }
        }
      }
    }
  }

  _scheduleSpeech(delaySec, fn) {
    this.scheduledSpeeches.push({ delay: delaySec, fn });
  }

  _sayHero(key, force = false, duration = 2.5) {
    if (!this.hero || !this.hero.alive || !this.heroProfile) return;
    if (!force && this.speechCooldowns.hero > 0) return;
    const text = pickHeroLine(this.heroProfile.id, key);
    if (!text) return;
    const bank = HERO_DIALOGUES_BY_ID[this.heroProfile.id];
    this.speechCooldowns.hero = force ? 2.4 : 4.6;
    this.effects.showSpeech(this.hero, {
      speakerName: this.heroProfile.name,
      text,
      variant: 'hero',
      accentColor: bank?.color || this.heroProfile.accentColor || '#38bdf8',
      duration,
    });
  }

  _sayHelper(key, force = false, duration = 2.5) {
    if (!this.helper || !this.helperProfile) return;
    if (!force && this.speechCooldowns.helper > 0) return;
    const bank = HELPER_DIALOGUES[this.helperProfile.id] || HELPER_DIALOGUES.nerd;
    const text = pickHelperLine(this.helperProfile.id, key);
    if (!text) return;
    this.speechCooldowns.helper = force ? 2.4 : 4.4;
    this.effects.showSpeech(this.helper, {
      speakerName: this.helperCustomName || bank.shortName,
      text,
      variant: 'helper',
      accentColor: bank.color,
      duration,
    });
  }

  _healHeroBetweenWaves() {
    if (!this.hero || !this.hero.alive) return;
    const missing = Math.max(0, this.hero.maxHp - this.hero.hp);
    if (missing <= 0.1) return;
    const healAmount = Math.round(missing * 0.6);
    if (healAmount <= 0) return;
    this.hero.heal(healAmount);
    if (this.hero.hp > this.hero.maxHp * 0.5) {
      this.heroLowHpWarned = false;
    }
    this.audio?.playPickup();
    this.effects.spawnHealBurst(new THREE.Vector3(this.hero.x, 0.3, this.hero.z), 0x4ade80, 0xbbf7d0);
    this.effects.spawnPopup(
      new THREE.Vector3(this.hero.x, this.hero.y + 2.1, this.hero.z),
      `WAVE 회복! +${healAmount} HP`,
      'heal'
    );
  }

  _restoreHelperBetweenWaves(refillAlive = true) {
    if (!this.helper || !this.hero) return;
    const spawnX = Math.max(this.hero.x - this.hero.facing * 1.6, 0.5);
    const spawnZ = Math.max(this.roundData.zMin + 0.3, Math.min(this.roundData.zMax - 0.3, this.hero.z - 0.5));

    // 생명을 다 써서 쓰러져 있던 경우: 완전 부활 + 생명 3개 완충
    if (this.helper.waitingNextWaveRevive) {
      if (this.helper.reviveForNextWave(spawnX, spawnZ)) {
        this.audio?.playPickup();
        this.effects.spawnHealBurst(new THREE.Vector3(spawnX, 0.3, spawnZ), 0x4ade80, 0x38bdf8);
        this.effects.spawnPopup(new THREE.Vector3(spawnX, 2.1, spawnZ), '도우미 완전 부활! ❤️❤️❤️', 'heal');
        this._sayHelper('helperRevive', true, 2.8);
        this._scheduleSpeech(1.1, () => this._sayHero('helperRevive', true, 2.4));
      }
      return;
    }

    // 살아있는 상태여도 웨이브 전환 시 생명 3개 완충 + 줄어든 체력 60% 회복!
    if (refillAlive && this.helper.alive) {
      const livesRestored = this.helper.lives < this.helper.maxLives;
      this.helper.lives = this.helper.maxLives;
      const missing = Math.max(0, this.helper.maxHp - this.helper.hp);
      if (missing > 0.1) {
        this.helper.heal(Math.round(missing * 0.6));
      }
      if (livesRestored || missing > 1) {
        this.effects.spawnHealBurst(new THREE.Vector3(this.helper.x, 0.3, this.helper.z), 0x4ade80, 0xfda4af);
        this.effects.spawnPopup(
          new THREE.Vector3(this.helper.x, this.helper.y + 2.05, this.helper.z),
          '도우미 생명 ❤️❤️❤️ 완충!',
          'heal'
        );
      }
    }
  }

  _executeCounterStrike(defender, originalAttacker) {
    if (!defender || defender.team !== 'ally') return;
    const origin = new THREE.Vector3(defender.x, defender.y + 1.15, defender.z);
    this.audio?.playSpecial();
    this.effects.spawnHitSpark(origin, { heavy: true, color: 0xf472b6 });
    this.effects.spawnPopup(new THREE.Vector3(defender.x, defender.y + 2.1, defender.z), '↩ COUNTER!!', 'callout');
    this.cameraShake = Math.max(this.cameraShake, 0.2);

    if (defender.role === 'helper') {
      this._sayHelper('counterTrigger', false, 2.0);
    } else {
      this._sayHero('counterTrigger', false, 2.0);
    }

    // 공격자 및 주변 2.4m 적에게 즉각 카운터 반격!
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - defender.x, enemy.z - defender.z);
      if (enemy === originalAttacker || dist <= 2.4) {
        const dir = enemy.x >= defender.x ? 1 : -1;
        const cRes = enemy.takeDamage({
          damage: 38,
          attackerFacing: dir,
          knockbackX: 6.2,
          knockbackY: 4.5,
          knockdown: true,
        });
        if (cRes.hit) {
          const ePos = new THREE.Vector3(enemy.x, enemy.y + 1.25, enemy.z);
          this.effects.spawnHitSpark(ePos, { heavy: true, color: 0xf472b6 });
          this.effects.spawnPopup(ePos, `-${cRes.damage}`, 'crit');
          this.score += cRes.damage * 5;
          if (cRes.ko) {
            this.audio?.playKO();
            this.koCount++;
            this.score += enemy.scoreValue;
            this._maybeDropFromEnemy(enemy);
          }
        }
      }
    }
  }

  _triggerFlameSplash(attacker, primaryTarget, impactPos) {
    this.effects.spawnHitSpark(impactPos, { heavy: true, color: 0xf97316 });
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy === primaryTarget) continue;
      if (Math.hypot(enemy.x - primaryTarget.x, enemy.z - primaryTarget.z) <= 2.1) {
        const dir = enemy.x >= primaryTarget.x ? 1 : -1;
        const fRes = enemy.takeDamage({
          damage: 16,
          attackerFacing: dir,
          knockbackX: 2.8,
          knockdown: false,
        });
        if (fRes.hit) {
          const ePos = new THREE.Vector3(enemy.x, enemy.y + 1.2, enemy.z);
          this.effects.spawnHitSpark(ePos, { heavy: false, color: 0xf97316 });
          this.effects.spawnPopup(ePos, `🔥-${fRes.damage}`, 'crit');
          if (fRes.ko) {
            this.audio?.playKO();
            this.koCount++;
            this.score += enemy.scoreValue;
            this._maybeDropFromEnemy(enemy);
          }
        }
      }
    }
  }

  _triggerExplosiveBarrel(prop) {
    const origin = new THREE.Vector3(prop.x, 0.9, prop.z);
    this.audio?.playSpecial();
    this.audio?.playKO();
    this.cameraShake = Math.max(this.cameraShake, 0.36);
    this.effects.spawnHitSpark(origin, { heavy: true, color: 0xf97316 });
    this.effects.spawnHitSpark(origin, { heavy: true, color: 0xfacc15 });
    this.effects.spawnPopup(new THREE.Vector3(prop.x, 1.9, prop.z), '💥 BOOM!!', 'callout');

    // 반경 3.8m 이내 적에게 65 광역 폭발 피해 + 강력 넉다운!
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - prop.x, enemy.z - prop.z);
      if (dist <= 3.8) {
        const dir = enemy.x >= prop.x ? 1 : -1;
        const eRes = enemy.takeDamage({
          damage: 65,
          attackerFacing: dir,
          knockbackX: 7.2,
          knockbackY: 5.5,
          knockdown: true,
        });
        if (eRes.hit) {
          const ePos = new THREE.Vector3(enemy.x, enemy.y + 1.35, enemy.z);
          this.effects.spawnHitSpark(ePos, { heavy: true, color: 0xf97316 });
          this.effects.spawnPopup(ePos, `💥-${eRes.damage}`, 'crit');
          this.score += eRes.damage * 5;
          if (eRes.ko) {
            this.koCount++;
            this.score += enemy.scoreValue;
            this._maybeDropFromEnemy(enemy);
          }
        }
      }
    }
  }

  _updateHazards(dt) {
    if (!this.hazards || this.hazards.length === 0) return;
    const allFighters = [this.hero, this.helper, ...this.enemies].filter((f) => f && f.alive);

    for (const h of this.hazards) {
      // 기믹 비주얼 애니메이션
      const animPart = h.mesh.userData?.animPart;
      if (animPart) {
        if (h.type === 'jump_pad') {
          animPart.position.y = 0.45 + Math.sin(this.elapsedTime * 6) * 0.14;
          animPart.rotation.y += dt * 3;
        } else {
          const s = 0.88 + Math.sin(this.elapsedTime * 5.5) * 0.14;
          animPart.scale.setScalar(s);
        }
      }

      // 쿨다운 감소
      for (const [fid, rem] of h.cooldowns.entries()) {
        if (rem - dt <= 0) h.cooldowns.delete(fid);
        else h.cooldowns.set(fid, rem - dt);
      }

      for (const f of allFighters) {
        if (f.y > 0.35 || h.cooldowns.has(f.id)) continue;
        const dist = Math.hypot(f.x - h.x, f.z - h.z);
        if (dist > h.radius) continue;

        if (h.type === 'jump_pad') {
          if (f.team === 'ally' && f.canAct()) {
            f.vy = 11.8;
            f.y = 0.1;
            f.state = 'jump';
            f.stateTimer = 0;
            h.cooldowns.set(f.id, 1.0);
            this.audio?.playJump();
            this.effects.spawnHitSpark(new THREE.Vector3(h.x, 0.3, h.z), { heavy: false, color: 0x22d3ee });
            this.effects.spawnPopup(new THREE.Vector3(f.x, 1.8, f.z), '🚀 SUPER JUMP!', 'guard');
          }
        } else if (h.type === 'hazard_lava') {
          // 용암 균열: 적은 큰 화상 피해(22), 아군은 가벼운 경고 피해(7)
          const dmg = f.team === 'enemy' ? 22 : 7;
          const res = f.takeDamage({
            damage: dmg,
            attackerFacing: -f.facing,
            knockbackX: 2.6,
            knockbackY: 2.2,
            knockdown: f.team === 'enemy',
          });
          h.cooldowns.set(f.id, 1.35);
          if (res.hit && !res.shieldAbsorbed) {
            this.audio?.playHit(false);
            const pos = new THREE.Vector3(f.x, f.y + 1.1, f.z);
            this.effects.spawnHitSpark(pos, { heavy: false, color: 0xf97316 });
            this.effects.spawnPopup(pos, `🔥-${res.damage}`, f.team === 'enemy' ? 'crit' : 'enemyHit');
            if (res.ko && f.team === 'enemy') {
              this.koCount++;
              this.score += f.scoreValue;
              this._maybeDropFromEnemy(f);
            }
          }
        } else if (h.type === 'hazard_electric') {
          // 고압 감전 그릴: 적 감전 스턴 + 피해(18), 아군은 가벼운 피해(6)
          const dmg = f.team === 'enemy' ? 18 : 6;
          const res = f.takeDamage({
            damage: dmg,
            attackerFacing: -f.facing,
            knockbackX: 1.4,
            knockdown: false,
          });
          h.cooldowns.set(f.id, 1.5);
          if (res.hit && !res.shieldAbsorbed) {
            if (f.team === 'enemy' && f.alive) f.applyShockStun(1.2);
            this.audio?.playGuard();
            const pos = new THREE.Vector3(f.x, f.y + 1.15, f.z);
            this.effects.spawnHitSpark(pos, { heavy: false, color: 0xa78bfa });
            this.effects.spawnPopup(pos, `⚡-${res.damage}`, 'guard');
            if (res.ko && f.team === 'enemy') {
              this.koCount++;
              this.score += f.scoreValue;
              this._maybeDropFromEnemy(f);
            }
          }
        }
      }
    }
  }

  _updateShockAura(dt) {
    const allies = [this.hero, this.helper].filter((a) => a && a.alive && a.buffs.shock > 0);
    for (const ally of allies) {
      ally.shockAuraTick -= dt;
      if (ally.shockAuraTick <= 0) {
        ally.shockAuraTick = 1.15;
        for (const enemy of this.enemies) {
          if (!enemy.alive) continue;
          if (Math.hypot(enemy.x - ally.x, enemy.z - ally.z) <= 2.55) {
            const dir = enemy.x >= ally.x ? 1 : -1;
            const sRes = enemy.takeDamage({
              damage: 14,
              attackerFacing: dir,
              knockbackX: 1.2,
              knockdown: false,
            });
            if (sRes.hit) {
              enemy.applyShockStun(0.85);
              const ePos = new THREE.Vector3(enemy.x, enemy.y + 1.25, enemy.z);
              this.effects.spawnHitSpark(ePos, { heavy: false, color: 0xa78bfa });
              this.effects.spawnPopup(ePos, `⚡-${sRes.damage}`, 'guard');
              if (sRes.ko) {
                this.audio?.playKO();
                this.koCount++;
                this.score += enemy.scoreValue;
                this._maybeDropFromEnemy(enemy);
              }
            }
          }
        }
      }
    }
  }

  _pickEnemyDropType(enemy) {
    const heroLow = this.hero && this.hero.hp < this.hero.maxHp * 0.45;
    const pool = heroLow
      ? [
          { type: 'meat', w: 20 },
          { type: 'ramen', w: 18 },
          { type: 'absorb_shield', w: 16 },
          { type: 'counter_aura', w: 12 },
          { type: 'shock_coil', w: 11 },
          { type: 'shield_orb', w: 9 },
          { type: 'energy', w: 6 },
          { type: 'fire_spirit', w: 4 },
          { type: 'power_glove', w: 2 },
          { type: 'speed_boots', w: 1 },
          { type: 'gold_bar', w: 1 },
        ]
      : [
          { type: 'absorb_shield', w: 15 },
          { type: 'shock_coil', w: 15 },
          { type: 'counter_aura', w: 14 },
          { type: 'fire_spirit', w: 11 },
          { type: 'power_glove', w: 9 },
          { type: 'speed_boots', w: 9 },
          { type: 'shield_orb', w: 7 },
          { type: 'meat', w: 6 },
          { type: 'ramen', w: 6 },
          { type: 'energy', w: 4 },
          { type: 'gold_bar', w: 4 },
        ];

    if (enemy.isBoss) {
      return heroLow ? 'absorb_shield' : 'shock_coil';
    }

    const total = pool.reduce((sum, item) => sum + item.w, 0);
    let r = Math.random() * total;
    for (const item of pool) {
      r -= item.w;
      if (r <= 0) return item.type;
    }
    return 'absorb_shield';
  }

  _maybeDropFromEnemy(enemy) {
    const dropChance = enemy.isBoss ? 1.0 : enemy.scoreValue >= 500 ? 0.48 : 0.28;
    if (Math.random() > dropChance) return;
    const type = this._pickEnemyDropType(enemy);
    this._spawnPickup(type, enemy.x, enemy.z);
  }

  _spawnPickup(type, x, z) {
    const mesh = createPickupMesh(type);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    const pickup = { type, x, z, mesh, age: 0 };
    this.pickups.push(pickup);
    const info = ITEM_CATALOG[type] || ITEM_CATALOG.meat;
    const hexStr = '#' + info.ringColor.toString(16).padStart(6, '0');
    this.effects.registerItemLabel(pickup, info.name, hexStr);
  }

  _updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.position.y = Math.sin(p.age * 4) * 0.08;

      const allies = [this.hero, this.helper].filter((a) => a && a.alive);
      let pickedBy = null;
      for (const ally of allies) {
        if (Math.hypot(ally.x - p.x, ally.z - p.z) < 1.15) {
          pickedBy = ally;
          break;
        }
      }

      if (pickedBy) {
        this.audio?.playPickup();
        const info = ITEM_CATALOG[p.type] || ITEM_CATALOG.meat;
        const pos = new THREE.Vector3(p.x, 1.55, p.z);
        let speechCategory = 'pickupHeal';

        switch (p.type) {
          case 'ramen':
            this.hero?.heal(85);
            this.helper?.heal(85);
            if (this.hero && this.hero.hp > this.hero.maxHp * 0.5) this.heroLowHpWarned = false;
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xfb923c, 0xfef3c7);
            speechCategory = 'pickupHeal';
            break;
          case 'energy':
            if (this.hero) {
              this.hero.sp = this.hero.maxSp;
              this.hero.heal(50);
            }
            if (this.helper) {
              this.helper.sp = this.helper.maxSp;
              this.helper.heal(50);
            }
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0x22d3ee, 0xe0f2fe);
            speechCategory = 'pickupBuff';
            break;
          case 'power_glove':
            this.hero?.applyBuff('power', 12);
            this.helper?.applyBuff('power', 12);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xf43f5e, 0xfda4af);
            speechCategory = 'pickupBuff';
            break;
          case 'speed_boots':
            this.hero?.applyBuff('speed', 12);
            this.helper?.applyBuff('speed', 12);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xfacc15, 0xfef9c3);
            speechCategory = 'pickupBuff';
            break;
          case 'shield_orb':
            this.hero?.applyBuff('shield', 8);
            this.helper?.applyBuff('shield', 8);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0x60a5fa, 0xdbeafe);
            speechCategory = 'pickupShield';
            break;
          case 'absorb_shield':
            this.hero?.grantAbsorbShield(120);
            this.helper?.grantAbsorbShield(120);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0x38bdf8, 0xe0f2fe);
            speechCategory = 'pickupShield';
            break;
          case 'shock_coil':
            this.hero?.applyBuff('shock', 12);
            this.helper?.applyBuff('shock', 12);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xa78bfa, 0x22d3ee);
            speechCategory = 'pickupShock';
            break;
          case 'counter_aura':
            this.hero?.applyBuff('counter', 12);
            this.helper?.applyBuff('counter', 12);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xf472b6, 0xfef08a);
            speechCategory = 'pickupCounter';
            break;
          case 'fire_spirit':
            this.hero?.applyBuff('fire', 10);
            this.helper?.applyBuff('fire', 10);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xf97316, 0xfef08a);
            speechCategory = 'pickupBuff';
            break;
          case 'gold_bar':
            this.score += 1500;
            if (this.hero) this.hero.sp = Math.min(this.hero.maxSp, this.hero.sp + 30);
            if (this.helper) this.helper.sp = Math.min(this.helper.maxSp, this.helper.sp + 30);
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0xfde047, 0xffffff);
            speechCategory = 'pickupGold';
            break;
          case 'meat':
          default:
            pickedBy.heal(110);
            if (this.hero && this.hero.hp > this.hero.maxHp * 0.5) this.heroLowHpWarned = false;
            this.effects.spawnHealBurst(new THREE.Vector3(p.x, 0.2, p.z), 0x4ade80, 0xbbf7d0);
            speechCategory = 'pickupHeal';
            break;
        }

        this.effects.spawnPopup(pos, `${info.name}! ${info.badge}`, info.popupType);
        if (pickedBy.role === 'helper') {
          this._sayHelper(speechCategory, true, 2.3);
        } else {
          this._sayHero(speechCategory, true, 2.3);
        }

        this.effects.removeItemLabel(p);
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  _updateCamera(dt) {
    if (!this.hero) return;

    let targetX = this.hero.x + 2.2;
    if (this.zoneActive && this.roundData.zones[this.currentZoneIndex]) {
      targetX = this.roundData.zones[this.currentZoneIndex].lockCameraX;
    }
    targetX = THREE.MathUtils.clamp(targetX, 3.2, this.roundData.stageLength - 4.2);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, targetX, Math.min(1, dt * 4.5));

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      shakeX = (Math.random() - 0.5) * this.cameraShake;
      shakeY = (Math.random() - 0.5) * this.cameraShake;
    }

    this.camera.position.set(this.cameraX + shakeX, 5.25 + shakeY, 11.4);
    this.camera.lookAt(this.cameraX, 1.28, -0.35);

    // 디렉셔널 라이트 그림자 영역도 카메라 따라 이동
    this.sunLight.position.set(this.cameraX + 6, 16, 11);
    this.sunLight.target.position.set(this.cameraX, 0, 0);
  }

  _triggerRoundClear() {
    if (this.resultTriggered) return;
    this.resultTriggered = true;
    this.audio?.stopBgm();
    this.audio?.playVictory();

    if (this.hero) {
      this.hero.state = 'victory';
      this.hero.vx = 0;
      this.hero.vz = 0;
    }
    if (this.helper) {
      this.helper.state = 'victory';
      this.helper.vx = 0;
      this.helper.vz = 0;
      this.helper.aiStatusLabel = '승리!';
    }

    const hpBonus = Math.round((this.hero?.hp || 0) * 10);
    const totalScore = this.score + hpBonus;
    this.score = totalScore;
    const nextRoundObj = ROUNDS.find((r) => r.round === this.roundData.round + 1);

    this.callbacks.onGoArrow?.(false);
    this._sayHero('victory', true, 3.6);
    this._scheduleSpeech(1.1, () => this._sayHelper('victory', true, 3.6));
    this.callbacks.onRoundClear?.({
      round: this.roundData.round,
      roundTitle: this.roundData.title,
      totalRounds: TOTAL_ROUNDS,
      nextRound: nextRoundObj?.playable ? nextRoundObj : null,
      score: totalScore,
      hpBonus,
      maxCombo: this.maxCombo,
      koCount: this.koCount,
      elapsedTime: this.elapsedTime,
      heroName: this.heroProfile?.name || '허제니',
      helperName: this.helper?.name || '없음',
    });
  }

  _triggerGameOver() {
    if (this.resultTriggered) return;
    this.resultTriggered = true;
    this.audio?.stopBgm();
    this.audio?.playKO();
    this.callbacks.onGoArrow?.(false);
    this.callbacks.onGameOver?.({
      score: this.score,
      maxCombo: this.maxCombo,
      koCount: this.koCount,
      elapsedTime: this.elapsedTime,
    });
  }

  _emitHud() {
    if (!this.hero) return;
    const boss = this.enemies.find((e) => e.isBoss && e.alive) || null;
    this.callbacks.onHudUpdate?.({
      round: this.roundData.round,
      totalRounds: TOTAL_ROUNDS,
      zoneIndex: Math.min(this.currentZoneIndex + 1, this.roundData.zones.length),
      totalZones: this.roundData.zones.length,
      score: this.score,
      combo: this.comboCount,
      hero: {
        name: this.hero.name,
        hp: this.hero.hp,
        maxHp: this.hero.maxHp,
        sp: this.hero.sp,
        maxSp: this.hero.maxSp,
        shieldHp: this.hero.shieldHp,
        maxShieldHp: this.hero.maxShieldHp,
        source: this.hero.rig.sourceLabel,
        buffs: { ...this.hero.buffs },
      },
      helper: this.helper
        ? {
            name: this.helper.name,
            hp: this.helper.hp,
            maxHp: this.helper.maxHp,
            sp: this.helper.sp,
            maxSp: this.helper.maxSp,
            lives: this.helper.lives,
            maxLives: this.helper.maxLives,
            waitingNextWaveRevive: this.helper.waitingNextWaveRevive,
            shieldHp: this.helper.shieldHp,
            status: this.helper.aiStatusLabel,
            source: this.helper.rig.sourceLabel,
          }
        : null,
      boss: boss
        ? {
            name: boss.name,
            tag: boss.bossTag || 'ROUND 1 BOSS',
            hp: boss.hp,
            maxHp: boss.maxHp,
          }
        : null,
    });
  }

  _loop(now) {
    this._rafId = requestAnimationFrame((t) => this._loop(t));
    const rawDt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;

    if (this.guestMirrorMode) {
      this._updateGuestMirrorFrame(rawDt);
      return;
    }

    if (!this.running || this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // 히트스톱 처리 (강타 타격감!)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      this.effects.update(rawDt * 0.25);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = rawDt;
    if (!this.resultTriggered) {
      this.elapsedTime += dt;
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.lastComboMilestone = 0;
      }
    }

    // 말풍선 쿨다운 및 예약 대사 실행
    if (this.speechCooldowns.hero > 0) this.speechCooldowns.hero = Math.max(0, this.speechCooldowns.hero - dt);
    if (this.speechCooldowns.helper > 0) this.speechCooldowns.helper = Math.max(0, this.speechCooldowns.helper - dt);
    for (let i = this.scheduledSpeeches.length - 1; i >= 0; i--) {
      this.scheduledSpeeches[i].delay -= dt;
      if (this.scheduledSpeeches[i].delay <= 0) {
        const job = this.scheduledSpeeches.splice(i, 1)[0];
        job.fn();
      }
    }

    // 도우미 기절 후 투혼 부활 감지 -> 말풍선 티키타카
    if (this.helperWasDown && this.helper && this.helper.hp > 0 && this.helper.state === 'getup') {
      this.helperWasDown = false;
      this._sayHelper('helperRevive', true, 2.6);
      this._scheduleSpeech(1.1, () => this._sayHero('helperRevive', true, 2.4));
    }

    // 도우미 필살기 시전 감지 -> 말풍선 외침
    if (
      this.helper &&
      this.helper.state === 'attack' &&
      this.helper.currentAttack?.id === 'special' &&
      this.elapsedTime - this.helperLastSpecialTime > 1.5
    ) {
      this.helperLastSpecialTime = this.elapsedTime;
      this._sayHelper('special', true, 2.0);
    }

    // 이동 경계 계산
    const bounds = this.zoneLockedBounds || {
      minX: Math.max(-1.2, this.cameraX - 7.8),
      maxX: this.roundData.stageLength - 0.8,
      zMin: this.roundData.zMin,
      zMax: this.roundData.zMax,
    };

    if (!this.resultTriggered) {
      this._updateZones(dt);
      this._updateHeroControls();

      // 도우미 제어 (2P 원격 직접 조종 vs AI 자동 전투)
      if (this.helper) {
        if (this.remoteHelperMode) {
          this._updateRemoteHelperControls();
        } else if (this.helperAI) {
          this.helperAI.update(this.helper, dt, this.hero, this.enemies, this.audio);
        }
      }

      // 적 AI 업데이트
      const allies = [this.hero, this.helper].filter(Boolean);
      for (const enemy of this.enemies) {
        updateEnemyAI(enemy, dt, allies, this.enemies, this.audio);
      }
    }

    // 모든 캐릭터 물리/애니메이션 업데이트 (장애물 충돌 및 상단 점프 착지 포함!)
    if (this.hero) this.hero.update(dt, bounds, this.camera, this.obstacles);
    if (this.helper) this.helper.update(dt, bounds, this.camera, this.obstacles);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(dt, bounds, this.camera, this.obstacles);
      if (e.removed) {
        this.scene.remove(e.group);
        this.enemies.splice(i, 1);
      }
    }

    // 드럼통 피격 흔들림
    for (const prop of this.destructibles) {
      if (!prop.broken && prop.hitShake > 0) {
        prop.hitShake = Math.max(0, prop.hitShake - dt);
        prop.mesh.position.x = prop.x + Math.sin(prop.hitShake * 90) * 0.08;
      } else if (!prop.broken) {
        prop.mesh.position.x = prop.x;
      }
    }

    if (!this.resultTriggered) {
      this._processCombat();
      this._updateShockAura(dt);
      this._updateHazards(dt);
      this._updatePickups(dt);

      // 주인공 사망 체크
      if (this.hero && !this.hero.alive && this.hero.deadTimer > 1.2) {
        this._triggerGameOver();
      }
    }

    this._updateCamera(dt);
    this.effects.update(dt);
    this._emitHud();

    // 2P 원격 도우미 연결 시 초경량 상태 스냅샷 전송 (P2P 30Hz / 릴레이 20Hz)
    if (this.remoteHelperMode && this.callbacks.onSyncSnapshot) {
      this.syncBroadcastAccum += dt;
      if (this.syncBroadcastAccum >= this.syncInterval) {
        this.syncBroadcastAccum = 0;
        this.callbacks.onSyncSnapshot(this.getSyncSnapshot());
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  // ==================== 2P 원격 동기화 (초경량 스냅샷 & 0ms 클라이언트 예측 + 60fps 보간) ====================

  getSyncSnapshot() {
    const r2 = (n) => Math.round((n || 0) * 100) / 100;
    const r1 = (n) => Math.round((n || 0) * 10) / 10;

    const packActiveBuffs = (buffs) => {
      if (!buffs) return null;
      let out = null;
      for (const k of ['power', 'speed', 'shield', 'shock', 'counter', 'fire']) {
        if (buffs[k] > 0.1) {
          if (!out) out = {};
          out[k] = Math.ceil(buffs[k]);
        }
      }
      return out;
    };

    const packHero = (f) => {
      if (!f) return null;
      const anim = f.state === 'attack' && f.currentAttack ? f.currentAttack.anim : f.state;
      const prog = f.stateDuration > 0 ? Math.min(1, f.stateTimer / f.stateDuration) : 0;
      return {
        x: r2(f.x), y: r2(f.y), z: r2(f.z),
        vx: r1(f.vx), vz: r1(f.vz),
        f: f.facing, a: anim, p: r2(prog),
        hp: r1(f.hp), mh: f.maxHp,
        sp: Math.round(f.sp), sh: Math.round(f.shieldHp || 0),
        al: f.alive ? 1 : 0,
        bf: packActiveBuffs(f.buffs),
      };
    };

    const packHelper = (f) => {
      if (!f) return null;
      const anim = f.state === 'attack' && f.currentAttack ? f.currentAttack.anim : f.state;
      const prog = f.stateDuration > 0 ? Math.min(1, f.stateTimer / f.stateDuration) : 0;
      return {
        x: r2(f.x), y: r2(f.y), z: r2(f.z),
        vx: r1(f.vx), vz: r1(f.vz),
        f: f.facing, a: anim, p: r2(prog),
        hp: r1(f.hp), mh: f.maxHp,
        sp: Math.round(f.sp), sh: Math.round(f.shieldHp || 0),
        lv: f.lives, ml: f.maxLives,
        wr: f.waitingNextWaveRevive ? 1 : 0,
        al: f.alive ? 1 : 0,
      };
    };

    const packEnemy = (e) => {
      const anim = e.state === 'attack' && e.currentAttack ? e.currentAttack.anim : e.state;
      const prog = e.stateDuration > 0 ? Math.min(1, e.stateTimer / e.stateDuration) : 0;
      return [
        e.id, e.enemyType || 'punk',
        r2(e.x), r2(e.y), r2(e.z),
        r1(e.vx), r1(e.vz),
        e.facing, anim, r2(prog),
        r1(e.hp), e.maxHp,
        e.alive ? 1 : 0,
        e.isBoss ? 1 : 0,
      ];
    };

    const boss = this.enemies.find((e) => e.isBoss && e.alive) || null;
    const broken = [];
    for (const d of this.destructibles) {
      if (d.broken) broken.push(d.id);
    }

    const snap = {
      t: 's',
      r: this.roundData.round,
      z: [Math.min(this.currentZoneIndex + 1, this.roundData.zones.length), this.roundData.zones.length],
      hi: this.heroProfile?.id || HERO_ROSTER[0].id,
      pi: this.helperProfile?.id || HELPER_ROSTER[0].id,
      pn: this.helper?.name || '도우미',
      cx: r2(this.cameraX),
      sc: this.score,
      cb: this.comboCount,
      ga: this.goArrowVisible ? 1 : 0,
      h: packHero(this.hero),
      p: packHelper(this.helper),
      e: this.enemies.filter((e) => !e.removed).map(packEnemy),
    };
    if (boss) {
      snap.b = { n: boss.name, tg: boss.bossTag || `ROUND ${this.roundData.round} BOSS`, hp: r1(boss.hp), mh: boss.maxHp };
    }
    if (broken.length > 0) snap.bp = broken;
    if (this.pickups.length > 0) {
      snap.pk = this.pickups.map((p) => [p.type, r2(p.x), r2(p.z)]);
    }
    return snap;
  }

  /**
   * 2P 클라이언트 즉시 예측 입력 (네트워크 왕복을 기다리지 않고 0ms 즉각 반응!)
   */
  applyGuestLocalInput(input) {
    this.guestLocalInput = {
      ix: Math.max(-1, Math.min(1, Number(input?.ix || 0))),
      iz: Math.max(-1, Math.min(1, Number(input?.iz || 0))),
      dash: Boolean(input?.dash),
      guard: Boolean(input?.guard),
    };
  }

  triggerGuestLocalAction(action) {
    if (!this.guestMirrorMode || !this.helper || !this.helper.alive) return;
    const h = this.helper;
    const now = performance.now();

    if (action === 'punch') {
      const atk = h.startPunch();
      if (atk) {
        this.audio?.playSwing(atk.heavy);
        this.guestLocalActionUntil = now + 260;
      }
    } else if (action === 'kick') {
      const atk = h.startKick();
      if (atk) {
        this.audio?.playSwing(true);
        this.guestLocalActionUntil = now + 280;
      }
    } else if (action === 'jump') {
      if (h.y <= 0.05) {
        h.y = 0.06;
        this.guestLocalJumpVy = 9.4;
        h.state = 'jump';
        h.stateTimer = 0;
        h.stateDuration = 0.65;
        this.audio?.playJump();
        this.guestLocalActionUntil = now + 240;
      }
    } else if (action === 'special') {
      if ((this.guestLatestSnap?.p?.sp || 0) >= 35) {
        const sp = h.startSpecial();
        if (sp) {
          this.audio?.playSpecial();
          this.guestLocalActionUntil = now + 420;
        }
      }
    }
  }

  setGuestPadOnlyMode(padOnly) {
    this.guestPadOnlyMode = Boolean(padOnly);
  }

  startGuestMirror() {
    this.running = false;
    this.guestMirrorMode = true;
    this.paused = false;
    this.resultTriggered = false;
    this.guestRoundNum = 0;
    this.guestHeroId = '';
    this.guestHelperId = '';
    this.guestSceneBuildToken++;
    this.guestLatestSnap = null;
    this.guestSnapReceivedAt = 0;
    this.guestLocalInput = { ix: 0, iz: 0, dash: false, guard: false };
    this.guestLocalActionUntil = 0;
    this.guestLocalJumpVy = 0;

    // 2P 미러 화면에서는 GPU 부하를 낮춰 모바일/노트북에서도 60fps 확보
    const targetDpr = Math.min(window.devicePixelRatio || 1, this.isMobileDevice ? 1.05 : 1.35);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    if (this.isMobileDevice) {
      this.renderer.shadowMap.enabled = false;
      if (this.sunLight) this.sunLight.castShadow = false;
    }

    this._clearSceneEntities();
  }

  stopGuestMirror() {
    this.guestMirrorMode = false;
    this.guestSceneBuildToken++;
    this.guestLatestSnap = null;
    this._clearSceneEntities();
  }

  /**
   * 2P 3D 스테이지 즉시 구축:
   * - 27MB GLB 다운로드 완료까지 화면을 검게 막지 않고, 0.05초 내에 3D 스테이지 + 임시 리깅 캐릭터를 즉시 렌더링!
   * - 이후 백그라운드에서 주인공/도우미 GLB를 병렬 로드해 완료 즉시 자연스럽게 모델만 교체(Hot-swap)합니다.
   */
  _ensureGuestScene(snap) {
    const roundNum = snap.r || snap.round || 1;
    const heroId = snap.hi || snap.heroId || HERO_ROSTER[0].id;
    const helperId = snap.pi || snap.helperId || HELPER_ROSTER[0].id;
    const needRebuild =
      !this.stageGroup ||
      this.guestRoundNum !== roundNum ||
      this.guestHeroId !== heroId ||
      this.guestHelperId !== helperId;
    if (!needRebuild) return;

    const token = ++this.guestSceneBuildToken;
    this._clearSceneEntities();

    const roundObj = ROUNDS.find((r) => r.round === roundNum) || ROUNDS[0];
    this.roundData = roundObj;
    this.guestRoundNum = roundObj.round;
    this.guestHeroId = heroId;
    this.guestHelperId = helperId;

    // 1) 3D 스테이지 즉시 동기 생성 (0ms!)
    const stage = buildStageForRound(this.scene, roundObj);
    this.stageGroup = stage.stageGroup;
    this.destructibles = stage.destructibles;
    this.obstacles = stage.obstacles || [];
    this.hazards = stage.hazards || [];

    if (stage.themeEnv) {
      this.scene.background = new THREE.Color(stage.themeEnv.sky);
      this.scene.fog = new THREE.Fog(stage.themeEnv.fog, 18, 48);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(stage.themeEnv.hemiSky);
        this.hemiLight.groundColor.setHex(stage.themeEnv.hemiGround);
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(stage.themeEnv.sunColor);
        this.sunLight.intensity = stage.themeEnv.sunIntensity;
      }
      if (this.rimLight) this.rimLight.color.setHex(stage.themeEnv.rimColor);
    }

    // 카메라 즉시 정렬
    this.cameraX = snap.cx ?? 3.5;
    this.camera.position.set(this.cameraX, 5.25, 11.4);
    this.camera.lookAt(this.cameraX, 1.28, -0.35);

    const hp = HERO_ROSTER.find((h) => h.id === heroId) || HERO_ROSTER[0];
    const helperProf = HELPER_ROSTER.find((h) => h.id === helperId) || HELPER_ROSTER[0];

    const swapFighterRig = (fighter, newRig) => {
      if (!fighter || !newRig) return;
      if (fighter.rig?.container) {
        fighter.modelPivot.remove(fighter.rig.container);
      }
      fighter.rig = newRig;
      fighter.modelPivot.add(newRig.container);
    };

    // 2) 임시 3D 리깅 캐릭터 즉시 생성 (다운로드 0바이트 -> 즉시 화면 표시!)
    CharacterRig.create({
      candidates: [],
      palette: hp.palette,
      scale: 1.0,
      style: hp.style,
      motionStyle: hp.motionStyle,
    }).then((fastHeroRig) => {
      if (!this.guestMirrorMode || this.guestSceneBuildToken !== token) return;
      if (!this.hero) {
        this.hero = new Fighter({
          id: 'hero',
          name: `허제니 (${hp.name})`,
          team: 'ally',
          role: 'hero',
          rig: fastHeroRig,
          x: snap.h?.x ?? 1.6,
          z: snap.h?.z ?? 0.4,
          maxHp: hp.stats.maxHp,
          speed: hp.stats.speed,
          ringColor: hp.palette.accent || 0x38bdf8,
        });
        this.scene.add(this.hero.group);
      }
    });

    CharacterRig.create({
      candidates: [],
      palette: helperProf.palette,
      scale: helperProf.scale || 1.0,
      style: helperProf.style,
      motionStyle: helperProf.motionStyle,
    }).then((fastHelperRig) => {
      if (!this.guestMirrorMode || this.guestSceneBuildToken !== token) return;
      if (!this.helper) {
        this.helper = new Fighter({
          id: 'helper',
          name: snap.pn || helperProf.name,
          team: 'ally',
          role: 'helper',
          rig: fastHelperRig,
          x: snap.p?.x ?? 0.2,
          z: snap.p?.z ?? -0.5,
          maxHp: helperProf.stats.maxHp,
          speed: helperProf.stats.speed,
          ringColor: 0x4ade80,
        });
        this.scene.add(this.helper.group);
      }
    });

    // 3) 실제 GLB 모델은 백그라운드에서 병렬 다운로드 후 준비되면 자연스럽게 교체!
    Promise.allSettled([
      CharacterRig.create({
        candidates: hp.modelCandidates,
        palette: hp.palette,
        scale: 1.0,
        style: hp.style,
        motionStyle: hp.motionStyle,
      }),
      CharacterRig.create({
        candidates: helperProf.modelCandidates,
        palette: helperProf.palette,
        scale: helperProf.scale || 1.0,
        style: helperProf.style,
        motionStyle: helperProf.motionStyle,
      }),
    ]).then(([heroRes, helperRes]) => {
      if (!this.guestMirrorMode || this.guestSceneBuildToken !== token) return;
      if (heroRes.status === 'fulfilled' && heroRes.value && !heroRes.value.isProcedural) {
        if (this.hero) {
          swapFighterRig(this.hero, heroRes.value);
        } else {
          this.hero = new Fighter({
            id: 'hero',
            name: `허제니 (${hp.name})`,
            team: 'ally',
            role: 'hero',
            rig: heroRes.value,
            x: snap.h?.x ?? 1.6,
            z: snap.h?.z ?? 0.4,
            maxHp: hp.stats.maxHp,
            speed: hp.stats.speed,
            ringColor: hp.palette.accent || 0x38bdf8,
          });
          this.scene.add(this.hero.group);
        }
      }
      if (helperRes.status === 'fulfilled' && helperRes.value && !helperRes.value.isProcedural) {
        if (this.helper) {
          swapFighterRig(this.helper, helperRes.value);
        } else {
          this.helper = new Fighter({
            id: 'helper',
            name: snap.pn || helperProf.name,
            team: 'ally',
            role: 'helper',
            rig: helperRes.value,
            x: snap.p?.x ?? 0.2,
            z: snap.p?.z ?? -0.5,
            maxHp: helperProf.stats.maxHp,
            speed: helperProf.stats.speed,
            ringColor: 0x4ade80,
          });
          this.scene.add(this.helper.group);
        }
      }
    });
  }

  /**
   * 구버전 스냅샷(type:'state')과 신규 경량 스냅샷(t:'s')을 모두 지원하도록 자동 정규화
   * (브라우저 캐시 차이로 1P/2P 버전이 일시적으로 달라도 화면이 정상 표시되도록 보장!)
   */
  _normalizeSnapshot(raw) {
    if (!raw) return null;
    if (raw.t === 's') return raw;
    // 레거시 포맷 변환
    const convFighter = (f) => {
      if (!f) return null;
      return {
        x: f.x ?? 0, y: f.y ?? 0, z: f.z ?? 0,
        vx: f.vx ?? 0, vz: f.vz ?? 0,
        f: f.facing ?? 1, a: f.anim || f.state || 'idle', p: f.progress || 0,
        hp: f.hp ?? 100, mh: f.maxHp ?? 100,
        sp: f.sp ?? 0, sh: f.shieldHp ?? 0,
        lv: f.lives ?? 3, ml: f.maxLives ?? 3,
        wr: f.waitingNextWaveRevive ? 1 : 0,
        al: f.alive === false ? 0 : 1,
        bf: f.buffs || null,
      };
    };
    return {
      t: 's',
      r: raw.round || 1,
      z: [raw.zoneIndex || 1, raw.totalZones || 3],
      hi: raw.heroId || HERO_ROSTER[0].id,
      pi: raw.helperId || HELPER_ROSTER[0].id,
      pn: raw.helperName || raw.helper?.name || '도우미',
      cx: raw.cameraX ?? 3.5,
      sc: raw.score || 0,
      cb: raw.combo || 0,
      ga: raw.goArrow ? 1 : 0,
      h: convFighter(raw.hero),
      p: convFighter(raw.helper),
      b: raw.boss ? { n: raw.boss.name, tg: raw.boss.tag, hp: raw.boss.hp, mh: raw.boss.maxHp } : null,
      e: (raw.enemies || []).map((e) => [
        e.id, e.type || 'punk',
        e.x ?? 0, e.y ?? 0, e.z ?? 0,
        e.vx ?? 0, e.vz ?? 0,
        e.facing ?? -1, e.anim || e.state || 'idle', e.progress || 0,
        e.hp ?? 50, e.maxHp ?? 50, e.alive === false ? 0 : 1, e.isBoss ? 1 : 0,
      ]),
      bp: raw.brokenProps || [],
      pk: (raw.pickups || []).map((p) => (Array.isArray(p) ? p : [p.type, p.x, p.z])),
    };
  }

  applySyncSnapshot(rawSnap) {
    if (!this.guestMirrorMode || !rawSnap) return;
    const snap = this._normalizeSnapshot(rawSnap);
    if (!snap) return;
    this.guestLatestSnap = snap;
    this.guestSnapReceivedAt = performance.now();

    const hpProf = HERO_ROSTER.find((h) => h.id === snap.hi) || HERO_ROSTER[0];
    const h = snap.h;
    const p = snap.p;
    const zInfo = Array.isArray(snap.z) ? snap.z : [1, 3];

    // HUD는 패드 전용 모드에서도 즉시 갱신
    this.callbacks.onGoArrow?.(Boolean(snap.ga));
    this.callbacks.onHudUpdate?.({
      round: snap.r || 1,
      totalRounds: TOTAL_ROUNDS,
      zoneIndex: zInfo[0],
      totalZones: zInfo[1],
      score: snap.sc || 0,
      combo: snap.cb || 0,
      hero: h
        ? {
            name: `허제니 (${hpProf.name})`,
            hp: h.hp,
            maxHp: h.mh,
            sp: h.sp,
            maxSp: 100,
            shieldHp: h.sh || 0,
            maxShieldHp: 120,
            source: '1P 호스트',
            buffs: h.bf || {},
          }
        : null,
      helper: p
        ? {
            name: snap.pn || '도우미',
            hp: p.hp,
            maxHp: p.mh,
            sp: p.sp,
            maxSp: 100,
            lives: p.lv,
            maxLives: p.ml,
            waitingNextWaveRevive: Boolean(p.wr),
            shieldHp: p.sh || 0,
            status: this.guestLinkBadge,
            source: '2P 직접 조종',
          }
        : null,
      boss: snap.b
        ? { name: snap.b.n, tag: snap.b.tg, hp: snap.b.hp, maxHp: snap.b.mh }
        : null,
    });

    if (!this.guestPadOnlyMode) {
      this._ensureGuestScene(snap);

      // 파괴된 기물 & 픽업 아이템 동기화는 스냅샷 도착 시에만 1회 처리 (60fps 루프 부하 제거!)
      if (this.destructibles.length > 0) {
        const brokenList = snap.bp || [];
        if (brokenList.length === 0) {
          for (const prop of this.destructibles) prop.mesh.visible = true;
        } else {
          const brokenSet = new Set(brokenList);
          for (const prop of this.destructibles) prop.mesh.visible = !brokenSet.has(prop.id);
        }
      }

      const pkList = snap.pk || [];
      while (this.guestPickupMeshes.length < pkList.length) {
        const idx = this.guestPickupMeshes.length;
        const m = createPickupMesh(pkList[idx][0]);
        m.userData.pickupType = pkList[idx][0];
        this.scene.add(m);
        this.guestPickupMeshes.push(m);
      }
      while (this.guestPickupMeshes.length > pkList.length) {
        const m = this.guestPickupMeshes.pop();
        this.scene.remove(m);
      }
      for (let i = 0; i < pkList.length; i++) {
        const m = this.guestPickupMeshes[i];
        m.position.x = pkList[i][1];
        m.position.z = pkList[i][2];
      }
    }
  }

  _updateGuestMirrorFrame(dt) {
    if (this.guestPadOnlyMode) return;
    const snap = this.guestLatestSnap;
    if (!snap) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const now = performance.now();
    // 마지막 스냅샷 이후 경과 시간(최대 0.14초까지만 속도 외삽하여 오버슈트 방지)
    const snapAge = Math.min(0.14, Math.max(0, (now - this.guestSnapReceivedAt) / 1000));
    const smoothFast = 1 - Math.exp(-15 * dt);
    const smoothCam = 1 - Math.exp(-10 * dt);

    this.cameraX = THREE.MathUtils.lerp(this.cameraX, snap.cx ?? 3.5, smoothCam);
    this.camera.position.set(this.cameraX, 5.25, 11.4);
    this.camera.lookAt(this.cameraX, 1.28, -0.35);
    this.sunLight.position.set(this.cameraX + 6, 16, 11);
    this.sunLight.target.position.set(this.cameraX, 0, 0);

    // 1) 원격 액터(1P 주인공 & 적들): 속도 기반 외삽 + 60fps 부드러운 애니메이션 진행
    const syncRemoteActor = (actor, d) => {
      if (!actor || !d) return;
      const targetX = d.x + (d.vx || 0) * snapAge;
      const targetZ = d.z + (d.vz || 0) * snapAge;
      const dist = Math.hypot(targetX - actor.x, targetZ - actor.z);
      if (dist > 3.5) {
        actor.x = targetX;
        actor.z = targetZ;
      } else {
        actor.x = THREE.MathUtils.lerp(actor.x, targetX, smoothFast);
        actor.z = THREE.MathUtils.lerp(actor.z, targetZ, smoothFast);
      }
      actor.y = THREE.MathUtils.lerp(actor.y, d.y || 0, smoothFast);
      actor.facing = d.f ?? 1;
      actor.hp = d.hp;
      actor.maxHp = d.mh;
      actor.alive = Boolean(d.al);

      // 스냅샷 사이 프레임에서도 애니메이션 진행도를 60fps로 자연스럽게 보간!
      const anim = d.a || 'idle';
      if (actor._mAnim !== anim || (d.p < (actor._mSnapP ?? 0) - 0.2)) {
        actor._mAnim = anim;
        actor._mProg = d.p || 0;
      } else {
        const rate = anim === 'special' ? 1.15 : anim.startsWith('punch') || anim.includes('kick') ? 2.4 : 1.5;
        actor._mProg = Math.min(1, (actor._mProg ?? 0) + dt * rate);
        // 호스트 진행도가 더 앞서면 동기화
        if ((d.p || 0) > actor._mProg) actor._mProg = d.p;
      }
      actor._mSnapP = d.p || 0;

      actor.group.position.set(actor.x, 0, actor.z);
      actor.modelPivot.position.y = actor.y;
      const targetYaw = actor.facing >= 0 ? Math.PI / 2 - 0.16 : -Math.PI / 2 + 0.16;
      actor.modelPivot.rotation.y = THREE.MathUtils.lerp(actor.modelPivot.rotation.y, targetYaw, smoothFast);
      if (actor.shieldBubbleMesh) actor.shieldBubbleMesh.visible = Boolean(d.al && (d.sh || 0) > 0);
      if (actor.overheadBar) {
        actor.overheadBar.group.visible = Boolean(d.al && d.hp < d.mh);
        actor.overheadBar.fill.scale.x = Math.max(0.001, d.hp / Math.max(1, d.mh));
        actor.overheadBar.group.lookAt(this.camera.position);
      }
      const speedMag = Math.hypot(d.vx || 0, d.vz || 0);
      actor.rig.update(dt, anim, actor._mProg || 0, anim === 'run' ? 1.35 : speedMag > 0.3 ? 0.9 : 0);
    };

    // 2) 2P 본인 캐릭터(도우미): 0ms 로컬 즉시 예측 + 호스트 권위 스냅샷 부드러운 보정!
    const syncMyHelper = (helper, d) => {
      if (!helper || !d) return;
      helper.hp = d.hp;
      helper.maxHp = d.mh;
      helper.sp = d.sp ?? helper.sp;
      helper.alive = Boolean(d.al);
      if (helper.attackCooldown > 0) helper.attackCooldown = Math.max(0, helper.attackCooldown - dt);
      if (helper.comboWindowTimer > 0) {
        helper.comboWindowTimer = Math.max(0, helper.comboWindowTimer - dt);
        if (helper.comboWindowTimer === 0) helper.comboStep = 0;
      }

      const hostForced = !d.al || d.a === 'hit' || d.a === 'knockdown' || d.a === 'ko';
      const inp = this.guestLocalInput;
      const mag = Math.hypot(inp.ix, inp.iz);
      const localActionActive = now < this.guestLocalActionUntil;

      if (hostForced) {
        // 피격/다운/사망은 호스트 판정을 즉시 따름
        this.guestLocalJumpVy = 0;
        helper.state = d.a || 'ko';
        helper.currentAttack = null;
        syncRemoteActor(helper, d);
        return;
      }
      if (helper.state === 'hit' || helper.state === 'knockdown' || helper.state === 'ko') {
        helper.state = 'idle';
      }

      // 로컬 공격 타이머 진행
      if (helper.state === 'attack') {
        helper.stateTimer += dt;
        if (helper.stateTimer >= helper.stateDuration) {
          helper.state = 'idle';
          helper.currentAttack = null;
          helper.stateTimer = 0;
        }
      }

      // 로컬 점프 중력 시뮬레이션
      if (helper.y > 0 || this.guestLocalJumpVy > 0) {
        helper.y += this.guestLocalJumpVy * dt;
        this.guestLocalJumpVy -= 23.5 * dt;
        if (helper.y <= 0) {
          helper.y = 0;
          this.guestLocalJumpVy = 0;
          if (helper.state === 'jump') helper.state = 'idle';
        }
      } else {
        helper.y = THREE.MathUtils.lerp(helper.y, d.y || 0, smoothFast);
      }

      // 로컬 이동 즉시 예측 (0ms 반응!)
      const isGroundedAttack = helper.state === 'attack' && helper.y <= 0.05;
      if (inp.guard && helper.y <= 0.05 && !isGroundedAttack) {
        helper.state = 'guard';
      } else if (!isGroundedAttack) {
        if (helper.state === 'guard' && !inp.guard) helper.state = 'idle';
        if (mag > 0.12) {
          const nx = mag > 1 ? inp.ix / mag : inp.ix;
          const nz = mag > 1 ? inp.iz / mag : inp.iz;
          const runMult = inp.dash ? 1.38 : 1.0;
          const spd = (helper.speed || 4.8) * runMult;
          helper.x += nx * spd * dt;
          helper.z = THREE.MathUtils.clamp(helper.z + nz * (spd * 0.74) * dt, -2.55, 2.55);
          if (Math.abs(nx) > 0.08) helper.facing = nx > 0 ? 1 : -1;
          if (helper.y <= 0.05 && helper.state !== 'attack') {
            helper.state = inp.dash ? 'run' : 'walk';
          }
        } else if (helper.y <= 0.05 && helper.state !== 'attack') {
          helper.state = 'idle';
        }
      }

      // 호스트 권위 위치와 부드럽게 보정 (이동 중에는 잔떨림 없도록 약하게, 정지/큰 오차 시 빠르게)
      const hostTargetX = d.x + (d.vx || 0) * snapAge;
      const hostTargetZ = d.z + (d.vz || 0) * snapAge;
      const drift = Math.hypot(hostTargetX - helper.x, hostTargetZ - helper.z);
      if (drift > 2.4) {
        helper.x = hostTargetX;
        helper.z = hostTargetZ;
      } else {
        const blend = mag > 0.12 ? 1 - Math.exp(-3.8 * dt) : 1 - Math.exp(-9.5 * dt);
        helper.x = THREE.MathUtils.lerp(helper.x, hostTargetX, blend);
        helper.z = THREE.MathUtils.lerp(helper.z, hostTargetZ, blend);
      }

      // 표시할 애니메이션 결정 (로컬 즉시 액션 우선, 아니면 호스트/로컬 상태 자연 조합)
      let anim = helper.state === 'attack' && helper.currentAttack ? helper.currentAttack.anim : helper.state;
      let prog = helper.stateDuration > 0 ? Math.min(1, helper.stateTimer / helper.stateDuration) : 0;
      if (!localActionActive && helper.state !== 'attack' && d.a && (d.a.startsWith('punch') || d.a.includes('kick') || d.a === 'special')) {
        anim = d.a;
        prog = d.p || 0;
      }

      helper.group.position.set(helper.x, 0, helper.z);
      helper.modelPivot.position.y = helper.y;
      const targetYaw = helper.facing >= 0 ? Math.PI / 2 - 0.16 : -Math.PI / 2 + 0.16;
      helper.modelPivot.rotation.y = THREE.MathUtils.lerp(helper.modelPivot.rotation.y, targetYaw, smoothFast);
      if (helper.shieldBubbleMesh) helper.shieldBubbleMesh.visible = Boolean(d.al && (d.sh || 0) > 0);
      if (helper.overheadBar) {
        helper.overheadBar.group.visible = Boolean(d.al && d.hp < d.mh);
        helper.overheadBar.fill.scale.x = Math.max(0.001, d.hp / Math.max(1, d.mh));
        helper.overheadBar.group.lookAt(this.camera.position);
      }
      helper.rig.update(dt, anim, prog, anim === 'run' ? 1.35 : mag > 0.12 ? 0.95 : 0);
    };

    syncRemoteActor(this.hero, snap.h);
    syncMyHelper(this.helper, snap.p);

    // 3) 적 3D 미러링 동기화 (압축 배열 포맷)
    const aliveIds = new Set();
    const enemies = snap.e || [];
    for (let i = 0; i < enemies.length; i++) {
      const row = enemies[i];
      const id = row[0];
      aliveIds.add(id);
      const existing = this.guestEnemyMap.get(id);
      if (existing) {
        syncRemoteActor(existing, {
          x: row[2], y: row[3], z: row[4],
          vx: row[5], vz: row[6],
          f: row[7], a: row[8], p: row[9],
          hp: row[10], mh: row[11], al: row[12],
        });
      } else if (!this.guestEnemySpawning.has(id)) {
        this.guestEnemySpawning.add(id);
        const enemyType = row[1];
        const arch = ENEMY_ARCHETYPES[enemyType] || ENEMY_ARCHETYPES.punk;
        const isBoss = Boolean(row[13]);
        const spawnX = row[2];
        const spawnZ = row[4];
        const maxHp = row[11];
        CharacterRig.create({
          candidates: [],
          palette: arch.palette,
          scale: arch.scale,
          isBoss,
          style: arch.style || 'default',
        }).then((rig) => {
          this.guestEnemySpawning.delete(id);
          if (!this.guestMirrorMode) return;
          const f = new Fighter({
            id,
            name: arch.name || enemyType,
            team: 'enemy',
            role: isBoss ? 'boss' : 'enemy',
            rig,
            x: spawnX,
            z: spawnZ,
            maxHp,
            isBoss,
            ringColor: isBoss ? 0xfacc15 : 0xf43f5e,
          });
          this.guestEnemyMap.set(id, f);
          this.scene.add(f.group);
        });
      }
    }

    for (const [id, actor] of this.guestEnemyMap.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(actor.group);
        this.guestEnemyMap.delete(id);
      }
    }

    // 픽업 회전 애니메이션 (위치/생성은 applySyncSnapshot에서 1회 처리)
    const bob = Math.sin(now * 0.004) * 0.08;
    for (let i = 0; i < this.guestPickupMeshes.length; i++) {
      const m = this.guestPickupMeshes[i];
      m.position.y = bob;
      m.rotation.y += dt * 2.2;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
