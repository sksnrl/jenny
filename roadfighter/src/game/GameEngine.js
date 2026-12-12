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

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.goArrowVisible = false;

    this.guestMirrorMode = false;
    this.guestPadOnlyMode = false;
    this.guestRoundNum = 0;
    this.guestHeroId = '';
    this.guestHelperId = '';
    this.guestLoadingStage = false;
    this.guestEnemyMap = new Map();
    this.guestEnemySpawning = new Set();
    this.guestPickupMeshes = [];
    this.guestLatestSnap = null;

    this._bindEvents();
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame((t) => this._loop(t));
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0x88b2ff, 0x261d30, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    this.sunLight.position.set(10, 16, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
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

    if (action === 'punch') {
      const atk = this.helper.startPunch();
      if (atk) {
        this.audio?.playSwing(atk.heavy);
        this.helper.aiStatusLabel = '🎮 2P 펀치!';
      }
    } else if (action === 'kick') {
      const atk = this.helper.startKick();
      if (atk) {
        this.audio?.playSwing(true);
        this.helper.aiStatusLabel = '🎮 2P 발차기!';
      }
    } else if (action === 'jump') {
      if (this.helper.startJump()) {
        this.audio?.playJump();
        this.effects.spawnDust(new THREE.Vector3(this.helper.x, 0, this.helper.z), 5);
        this.helper.aiStatusLabel = '🎮 2P 점프!';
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
      }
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

    // 2P 원격 도우미 연결 시 15Hz 경량 상태 스냅샷 전송 (모바일 LTE/5G 인터넷 최적화)
    if (this.remoteHelperMode && this.callbacks.onSyncSnapshot) {
      this.syncBroadcastAccum += dt;
      if (this.syncBroadcastAccum >= 0.066) {
        this.syncBroadcastAccum = 0;
        this.callbacks.onSyncSnapshot(this.getSyncSnapshot());
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  // ==================== 2P 원격 동기화 (호스트 스냅샷 생성 & 게스트 3D 미러링) ====================

  getSyncSnapshot() {
    const packFighter = (f) => {
      if (!f) return null;
      const anim = f.state === 'attack' && f.currentAttack ? f.currentAttack.anim : f.state;
      const progress = f.stateDuration > 0 ? Math.min(1, f.stateTimer / f.stateDuration) : 0;
      return {
        id: f.id,
        type: f.enemyType || 'punk',
        name: f.name,
        isBoss: Boolean(f.isBoss),
        bossTag: f.bossTag || '',
        x: Number(f.x.toFixed(2)),
        y: Number(f.y.toFixed(2)),
        z: Number(f.z.toFixed(2)),
        facing: f.facing,
        state: f.state,
        anim,
        progress: Number(progress.toFixed(2)),
        hp: Number(f.hp.toFixed(1)),
        maxHp: f.maxHp,
        sp: Math.round(f.sp),
        maxSp: f.maxSp,
        lives: f.lives,
        maxLives: f.maxLives,
        waitingNextWaveRevive: Boolean(f.waitingNextWaveRevive),
        shieldHp: Math.round(f.shieldHp || 0),
        buffs: f.buffs ? { ...f.buffs } : null,
        status: f.aiStatusLabel || '',
        alive: f.alive,
      };
    };

    const boss = this.enemies.find((e) => e.isBoss && e.alive) || null;
    return {
      type: 'state',
      round: this.roundData.round,
      totalRounds: TOTAL_ROUNDS,
      heroId: this.heroProfile?.id || HERO_ROSTER[0].id,
      helperId: this.helperProfile?.id || HELPER_ROSTER[0].id,
      helperName: this.helper?.name || '도우미',
      zoneIndex: Math.min(this.currentZoneIndex + 1, this.roundData.zones.length),
      totalZones: this.roundData.zones.length,
      cameraX: Number(this.cameraX.toFixed(2)),
      score: this.score,
      combo: this.comboCount,
      goArrow: this.goArrowVisible,
      hero: packFighter(this.hero),
      helper: packFighter(this.helper),
      boss: boss ? { name: boss.name, tag: boss.bossTag || `ROUND ${this.roundData.round} BOSS`, hp: boss.hp, maxHp: boss.maxHp } : null,
      enemies: this.enemies.filter((e) => !e.removed).map(packFighter),
      brokenProps: this.destructibles.filter((d) => d.broken).map((d) => d.id),
      pickups: this.pickups.map((p) => ({ type: p.type, x: Number(p.x.toFixed(2)), z: Number(p.z.toFixed(2)) })),
    };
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
    this.guestLatestSnap = null;
    this._clearSceneEntities();
  }

  stopGuestMirror() {
    this.guestMirrorMode = false;
    this.guestLatestSnap = null;
    this._clearSceneEntities();
  }

  async _ensureGuestScene(snap) {
    if (this.guestLoadingStage) return;
    const needRebuild =
      this.guestRoundNum !== snap.round ||
      this.guestHeroId !== snap.heroId ||
      this.guestHelperId !== snap.helperId;
    if (!needRebuild) return;

    this.guestLoadingStage = true;
    try {
      this._clearSceneEntities();
      const roundObj = ROUNDS.find((r) => r.round === snap.round) || ROUNDS[0];
      this.roundData = roundObj;
      this.guestRoundNum = roundObj.round;
      this.guestHeroId = snap.heroId;
      this.guestHelperId = snap.helperId;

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

      const hp = HERO_ROSTER.find((h) => h.id === snap.heroId) || HERO_ROSTER[0];
      const heroRig = await CharacterRig.create({
        candidates: hp.modelCandidates,
        palette: hp.palette,
        scale: 1.0,
        style: hp.style,
        motionStyle: hp.motionStyle,
      });
      this.hero = new Fighter({
        id: 'hero',
        name: `허제니 (${hp.name})`,
        team: 'ally',
        role: 'hero',
        rig: heroRig,
        x: snap.hero?.x || 1.6,
        z: snap.hero?.z || 0.4,
        maxHp: hp.stats.maxHp,
        ringColor: hp.palette.accent || 0x38bdf8,
      });
      this.scene.add(this.hero.group);

      const helperProf = HELPER_ROSTER.find((h) => h.id === snap.helperId) || HELPER_ROSTER[0];
      const helperRig = await CharacterRig.create({
        candidates: helperProf.modelCandidates,
        palette: helperProf.palette,
        scale: helperProf.scale || 1.0,
        style: helperProf.style,
        motionStyle: helperProf.motionStyle,
      });
      this.helper = new Fighter({
        id: 'helper',
        name: snap.helperName || helperProf.name,
        team: 'ally',
        role: 'helper',
        rig: helperRig,
        x: snap.helper?.x || 0.2,
        z: snap.helper?.z || -0.5,
        maxHp: helperProf.stats.maxHp,
        ringColor: 0x4ade80,
      });
      this.scene.add(this.helper.group);
    } finally {
      this.guestLoadingStage = false;
    }
  }

  applySyncSnapshot(snap) {
    if (!this.guestMirrorMode || !snap) return;
    this.guestLatestSnap = snap;

    // HUD는 패드 전용 모드에서도 항상 즉시 갱신!
    this.callbacks.onGoArrow?.(Boolean(snap.goArrow));
    this.callbacks.onHudUpdate?.({
      round: snap.round,
      totalRounds: snap.totalRounds || TOTAL_ROUNDS,
      zoneIndex: snap.zoneIndex,
      totalZones: snap.totalZones,
      score: snap.score,
      combo: snap.combo,
      hero: snap.hero
        ? {
            name: snap.hero.name,
            hp: snap.hero.hp,
            maxHp: snap.hero.maxHp,
            sp: snap.hero.sp,
            maxSp: snap.hero.maxSp,
            shieldHp: snap.hero.shieldHp || 0,
            maxShieldHp: 120,
            source: '1P 호스트',
            buffs: snap.hero.buffs || {},
          }
        : null,
      helper: snap.helper
        ? {
            name: snap.helper.name,
            hp: snap.helper.hp,
            maxHp: snap.helper.maxHp,
            sp: snap.helper.sp,
            maxSp: snap.helper.maxSp,
            lives: snap.helper.lives,
            maxLives: snap.helper.maxLives,
            waitingNextWaveRevive: snap.helper.waitingNextWaveRevive,
            shieldHp: snap.helper.shieldHp || 0,
            status: '🎮 내 캐릭터 (2P)',
            source: '2P 직접 조종',
          }
        : null,
      boss: snap.boss || null,
    });

    if (!this.guestPadOnlyMode) {
      this._ensureGuestScene(snap);
    }
  }

  _updateGuestMirrorFrame(dt) {
    if (this.guestPadOnlyMode) return;
    const snap = this.guestLatestSnap;
    if (!snap || this.guestLoadingStage) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const lerp = Math.min(1, dt * 16);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, snap.cameraX || 3.5, lerp);
    this.camera.position.set(this.cameraX, 5.25, 11.4);
    this.camera.lookAt(this.cameraX, 1.28, -0.35);
    this.sunLight.position.set(this.cameraX + 6, 16, 11);
    this.sunLight.target.position.set(this.cameraX, 0, 0);

    const syncActor = (actor, data) => {
      if (!actor || !data) return;
      actor.x = THREE.MathUtils.lerp(actor.x, data.x, lerp);
      actor.y = THREE.MathUtils.lerp(actor.y, data.y, lerp);
      actor.z = THREE.MathUtils.lerp(actor.z, data.z, lerp);
      actor.facing = data.facing;
      actor.hp = data.hp;
      actor.maxHp = data.maxHp;
      actor.alive = data.alive;
      actor.group.position.set(actor.x, 0, actor.z);
      actor.modelPivot.position.y = actor.y;
      const targetYaw = actor.facing >= 0 ? Math.PI / 2 - 0.16 : -Math.PI / 2 + 0.16;
      actor.modelPivot.rotation.y = THREE.MathUtils.lerp(actor.modelPivot.rotation.y, targetYaw, lerp);
      if (actor.shieldBubbleMesh) actor.shieldBubbleMesh.visible = Boolean(data.alive && (data.shieldHp || 0) > 0);
      if (actor.overheadBar) {
        actor.overheadBar.group.visible = data.alive && data.hp < data.maxHp;
        actor.overheadBar.fill.scale.x = Math.max(0.001, data.hp / Math.max(1, data.maxHp));
        actor.overheadBar.group.lookAt(this.camera.position);
      }
      actor.rig.update(dt, data.anim || 'idle', data.progress || 0, data.anim === 'run' ? 1.3 : 0.8);
    };

    syncActor(this.hero, snap.hero);
    syncActor(this.helper, snap.helper);

    // 적 3D 미러링 동기화
    const aliveIds = new Set();
    for (const ed of snap.enemies || []) {
      aliveIds.add(ed.id);
      const existing = this.guestEnemyMap.get(ed.id);
      if (existing) {
        syncActor(existing, ed);
      } else if (!this.guestEnemySpawning.has(ed.id)) {
        this.guestEnemySpawning.add(ed.id);
        const arch = ENEMY_ARCHETYPES[ed.type] || ENEMY_ARCHETYPES.punk;
        CharacterRig.create({
          candidates: [],
          palette: arch.palette,
          scale: arch.scale,
          isBoss: Boolean(arch.isBoss),
          style: arch.style || 'default',
        }).then((rig) => {
          this.guestEnemySpawning.delete(ed.id);
          if (!this.guestMirrorMode) return;
          const f = new Fighter({
            id: ed.id,
            name: ed.name,
            team: 'enemy',
            role: ed.isBoss ? 'boss' : 'enemy',
            rig,
            x: ed.x,
            z: ed.z,
            maxHp: ed.maxHp,
            isBoss: Boolean(ed.isBoss),
            ringColor: ed.isBoss ? 0xfacc15 : 0xf43f5e,
          });
          this.guestEnemyMap.set(ed.id, f);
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

    // 파괴된 기물 동기화
    const brokenSet = new Set(snap.brokenProps || []);
    for (const prop of this.destructibles) {
      prop.mesh.visible = !brokenSet.has(prop.id);
    }

    // 픽업 아이템 위치 동기화
    while (this.guestPickupMeshes.length < (snap.pickups?.length || 0)) {
      const idx = this.guestPickupMeshes.length;
      const m = createPickupMesh(snap.pickups[idx].type);
      this.scene.add(m);
      this.guestPickupMeshes.push(m);
    }
    while (this.guestPickupMeshes.length > (snap.pickups?.length || 0)) {
      const m = this.guestPickupMeshes.pop();
      this.scene.remove(m);
    }
    (snap.pickups || []).forEach((p, idx) => {
      const m = this.guestPickupMeshes[idx];
      if (m) {
        m.position.set(p.x, Math.sin(performance.now() * 0.004) * 0.08, p.z);
        m.rotation.y += dt * 2.2;
      }
    });

    this.renderer.render(this.scene, this.camera);
  }
}
