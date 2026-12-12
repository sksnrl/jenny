import * as THREE from 'three';

export const ATTACK_TABLE = {
  punch1: {
    anim: 'punch1',
    duration: 0.28,
    activeStart: 0.07,
    activeEnd: 0.18,
    damage: 13,
    rangeX: 1.55,
    rangeZ: 0.72,
    knockbackX: 1.6,
    knockdown: false,
    heavy: false,
    spGain: 8,
  },
  punch2: {
    anim: 'punch2',
    duration: 0.32,
    activeStart: 0.09,
    activeEnd: 0.21,
    damage: 17,
    rangeX: 1.65,
    rangeZ: 0.75,
    knockbackX: 2.3,
    knockdown: false,
    heavy: false,
    spGain: 10,
  },
  punch3: {
    anim: 'punch3',
    duration: 0.46,
    activeStart: 0.14,
    activeEnd: 0.31,
    damage: 27,
    rangeX: 1.75,
    rangeZ: 0.85,
    knockbackX: 5.4,
    knockbackY: 4.5,
    knockdown: true,
    heavy: true,
    spGain: 15,
  },
  kick: {
    anim: 'kick',
    duration: 0.42,
    activeStart: 0.12,
    activeEnd: 0.27,
    damage: 22,
    rangeX: 1.9,
    rangeZ: 0.8,
    knockbackX: 4.9,
    knockbackY: 3.1,
    knockdown: true,
    heavy: true,
    spGain: 12,
  },
  jumpKick: {
    anim: 'jumpKick',
    duration: 0.42,
    activeStart: 0.04,
    activeEnd: 0.34,
    damage: 24,
    rangeX: 1.85,
    rangeZ: 0.85,
    knockbackX: 5.2,
    knockbackY: 3.4,
    knockdown: true,
    heavy: true,
    spGain: 12,
  },
  special: {
    anim: 'special',
    duration: 0.62,
    activeStart: 0.08,
    activeEnd: 0.52,
    damage: 34,
    rangeX: 2.35,
    rangeZ: 1.55,
    knockbackX: 6.4,
    knockbackY: 4.8,
    knockdown: true,
    heavy: true,
    is360: true,
    spGain: 0,
  },
};

export class Fighter {
  constructor({
    id,
    name,
    team, // 'ally' | 'enemy'
    role = 'enemy', // 'hero' | 'helper' | 'enemy' | 'boss'
    rig,
    x = 0,
    z = 0,
    maxHp = 120,
    speed = 4.6,
    attackMultiplier = 1.0,
    isBoss = false,
    superArmor = false,
    scoreValue = 250,
    ringColor = 0x38bdf8,
  }) {
    this.id = id;
    this.name = name;
    this.team = team;
    this.role = role;
    this.rig = rig;
    this.isBoss = isBoss;
    this.superArmor = superArmor;
    this.scoreValue = scoreValue;

    // 월드 그룹 (위치 + 그림자 + 발밑 팀 링 + 리깅 모델)
    this.group = new THREE.Group();
    this.group.position.set(x, 0, z);

    this.modelPivot = new THREE.Group();
    this.modelPivot.add(rig.container);
    this.group.add(this.modelPivot);

    // 바닥 그림자 (점프 높이 시각화용)
    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(isBoss ? 0.72 : 0.52, 20),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      })
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.025;
    this.group.add(this.shadowMesh);

    // 발밑 팀 식별 링
    this.ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(isBoss ? 0.68 : 0.48, isBoss ? 0.8 : 0.58, 24),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: role === 'enemy' ? 0.42 : 0.85,
        depthWrite: false,
      })
    );
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.032;
    this.group.add(this.ringMesh);

    // 에너지 보호막 3D 구체 (absorb_shield 아이템 획득 시 활성화)
    this.shieldBubbleMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isBoss ? 1.25 : 0.98, 20, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        depthWrite: false,
      })
    );
    this.shieldBubbleMesh.position.y = 1.02;
    this.shieldBubbleMesh.visible = false;
    this.group.add(this.shieldBubbleMesh);

    // 적 체력바(머리 위 3D 게이지)
    this.overheadBar = null;
    if (team === 'enemy' && !isBoss) {
      const barGroup = new THREE.Group();
      barGroup.position.set(0, 2.22, 0);
      const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 0.13),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      const fillGeo = new THREE.PlaneGeometry(1.0, 0.085);
      fillGeo.translate(0.5, 0, 0);
      const fill = new THREE.Mesh(
        fillGeo,
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
      );
      fill.position.set(-0.5, 0, 0.005);
      barGroup.add(bg, fill);
      this.group.add(barGroup);
      this.overheadBar = { group: barGroup, fill };
    }

    // 물리 & 상태
    this.x = x;
    this.y = 0;
    this.groundY = 0;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.facing = team === 'ally' ? 1 : -1; // 1 = 오른쪽, -1 = 왼쪽

    this.maxHp = maxHp;
    this.hp = maxHp;
    this.maxSp = 100;
    this.sp = role === 'hero' ? 40 : 30;
    this.speed = speed;
    this.attackMultiplier = attackMultiplier;
    this.baseRingColor = ringColor;

    // 아이템 버프 타이머 (초) & 보호막/감전/생명 상태
    this.buffs = {
      power: 0,   // 공격력 1.55배
      speed: 0,   // 이동속도 1.35배
      shield: 0,  // 받는 데미지 65% 감소 + 슈퍼아머
      shock: 0,   // 타격 시 감전 스턴 + 주변 번개 방전
      counter: 0, // 피격/가드 시 즉시 광역 카운터 반격
      fire: 0,    // 타격 시 화염 폭발 추가 피해
    };
    this.shieldHp = 0;
    this.maxShieldHp = 120;
    this.counterCooldown = 0;
    this.shockAuraTick = 0;
    this.shockStunTimer = 0;

    // 도우미 3생명 시스템 (3번 죽으면 다음 웨이브 시작 시 부활)
    this.maxLives = role === 'helper' ? 3 : 1;
    this.lives = this.maxLives;
    this.waitingNextWaveRevive = false;

    this.state = 'idle'; // idle, walk, run, attack, jump, guard, hit, knockdown, getup, ko, victory
    this.stateTimer = 0;
    this.stateDuration = 0;

    // 콤보 & 공격 상태
    this.currentAttack = null;
    this.attackHitTargets = new Set();
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    this.attackCooldown = 0;

    // 무적/피격/사망 처리
    this.invincibleTimer = 0;
    this.blinkTimer = 0;
    this.alive = true;
    this.deadTimer = 0;
    this.removed = false;

    // AI 메타 상태
    this.aiStatusLabel = '대기';
    this.aiCooldown = 0;
  }

  isGrounded() {
    return this.y <= (this.groundY || 0) + 0.02;
  }

  canAct() {
    return (
      this.alive &&
      this.shockStunTimer <= 0 &&
      this.state !== 'hit' &&
      this.state !== 'knockdown' &&
      this.state !== 'getup' &&
      this.state !== 'ko' &&
      this.state !== 'victory'
    );
  }

  isBusyAttacking() {
    return this.state === 'attack';
  }

  startJump() {
    if (!this.canAct() || !this.isGrounded() || this.state === 'attack') return false;
    this.vy = 9.2;
    this.y = (this.groundY || 0) + 0.03;
    this.state = 'jump';
    this.stateTimer = 0;
    return true;
  }

  startPunch() {
    if (!this.canAct()) return null;

    // 공중에서 공격 시 날아차기 점프킥!
    if (!this.isGrounded()) {
      if (this.currentAttack) return null;
      return this.startAttack('jumpKick');
    }

    if (this.state === 'attack') {
      // 콤보 연계 허용 (현재 공격이 후반부에 접어들었을 때)
      const atk = this.currentAttack;
      if (atk && (atk.id === 'punch1' || atk.id === 'punch2') && this.stateTimer >= atk.activeStart + 0.06) {
        const nextId = atk.id === 'punch1' ? 'punch2' : 'punch3';
        return this.startAttack(nextId);
      }
      return null;
    }

    const nextStep = this.comboWindowTimer > 0 ? Math.min(2, this.comboStep) : 0;
    const map = ['punch1', 'punch2', 'punch3'];
    const attackId = map[nextStep];
    this.comboStep = (nextStep + 1) % 3;
    this.comboWindowTimer = 0.72;
    return this.startAttack(attackId);
  }

  startKick() {
    if (!this.canAct()) return null;
    if (!this.isGrounded()) {
      if (this.currentAttack) return null;
      return this.startAttack('jumpKick');
    }
    if (this.state === 'attack') return null;
    this.comboStep = 0;
    this.comboWindowTimer = 0;
    return this.startAttack('kick');
  }

  startSpecial() {
    if (!this.canAct()) return null;
    if (this.state === 'attack') return null;
    if (this.sp < 35) return null;

    this.sp = Math.max(0, this.sp - 35);
    this.invincibleTimer = Math.max(this.invincibleTimer, 0.55);
    return this.startAttack('special');
  }

  startAttack(attackId) {
    const def = ATTACK_TABLE[attackId];
    if (!def) return null;

    this.state = 'attack';
    this.stateTimer = 0;
    this.stateDuration = def.duration;
    this.currentAttack = { id: attackId, ...def };
    this.attackHitTargets.clear();

    // 공격 시 약간의 전진 관성
    if (this.isGrounded() && attackId !== 'special') {
      this.vx = this.facing * (attackId === 'punch3' || attackId === 'kick' ? 2.4 : 1.3);
      this.vz *= 0.25;
    }
    return this.currentAttack;
  }

  isAttackActive() {
    if (this.state !== 'attack' || !this.currentAttack) return false;
    return (
      this.stateTimer >= this.currentAttack.activeStart &&
      this.stateTimer <= this.currentAttack.activeEnd
    );
  }

  heal(amount) {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  applyBuff(type, duration) {
    if (!this.buffs) return;
    this.buffs[type] = Math.max(this.buffs[type] || 0, duration);
  }

  getEffectiveSpeed() {
    return this.speed * (this.buffs.speed > 0 ? 1.35 : 1.0);
  }

  getEffectiveAttackMultiplier() {
    return this.attackMultiplier * (this.buffs.power > 0 ? 1.55 : 1.0);
  }

  hasShieldBuff() {
    return this.buffs.shield > 0;
  }

  grantAbsorbShield(amount = 120) {
    this.shieldHp = Math.min(this.maxShieldHp, this.shieldHp + amount);
  }

  applyShockStun(duration = 1.45) {
    if (!this.alive || this.state === 'ko') return;
    const actual = this.isBoss ? duration * 0.55 : duration;
    this.shockStunTimer = Math.max(this.shockStunTimer, actual);
    this.currentAttack = null;
    if (this.state !== 'knockdown') {
      this.state = 'hit';
      this.stateTimer = 0;
      this.stateDuration = Math.max(this.stateDuration, actual);
    }
    this.vx = 0;
    this.vz = 0;
    this.rig.triggerHitFlash(0.2);
  }

  reviveForNextWave(spawnX, spawnZ) {
    if (this.role !== 'helper') return false;
    this.lives = this.maxLives;
    this.hp = this.maxHp;
    this.sp = Math.max(this.sp, 40);
    this.alive = true;
    this.waitingNextWaveRevive = false;
    this.removed = false;
    this.x = spawnX;
    this.z = spawnZ;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.state = 'getup';
    this.stateTimer = 0;
    this.stateDuration = 0.45;
    this.invincibleTimer = 1.6;
    this.modelPivot.visible = true;
    this.aiStatusLabel = '다음 웨이브 완전 부활!';
    return true;
  }

  takeDamage({
    damage,
    attackerFacing,
    knockbackX = 2.0,
    knockbackY = 0,
    knockdown = false,
  }) {
    if (!this.alive || this.invincibleTimer > 0 || this.state === 'knockdown' || this.state === 'ko') {
      return { hit: false, guarded: false };
    }

    const canCounter = this.buffs.counter > 0 && this.counterCooldown <= 0;

    // 1. 가드 판정 (정면 공격 방어 — 기존 대비 1/10 데미지!)
    const facingAttacker = attackerFacing !== this.facing;
    if (this.state === 'guard' && facingAttacker && this.isGrounded()) {
      const legacyChip = Math.max(2, Math.round(damage * 0.22));
      const chip = Number((legacyChip * 0.1).toFixed(1));
      this.hp = Math.max(1, Number((this.hp - chip).toFixed(1)));
      this.vx = attackerFacing * (knockbackX * 0.28);
      this.sp = Math.min(this.maxSp, this.sp + 7);
      if (canCounter) this.counterCooldown = 0.65;
      return {
        hit: true,
        guarded: true,
        damage: chip,
        counterTriggered: canCounter,
      };
    }

    // 2. 에너지 보호막(absorb_shield) 흡수 판정!
    if (this.shieldHp > 0) {
      const absorbDmg = Math.max(1, Math.round(damage));
      if (this.shieldHp >= absorbDmg) {
        this.shieldHp -= absorbDmg;
        if (canCounter) this.counterCooldown = 0.65;
        return {
          hit: true,
          guarded: false,
          shieldAbsorbed: true,
          shieldBroken: this.shieldHp <= 0,
          damage: 0,
          counterTriggered: canCounter,
        };
      } else {
        // 남은 보호막을 깨고 초과분만 체력에 반영
        damage = absorbDmg - this.shieldHp;
        this.shieldHp = 0;
      }
    }

    let dmgScale = this.hasShieldBuff() ? 0.35 : 1.0;
    if (canCounter) {
      dmgScale *= 0.3; // 반격 발동 시 피해 70% 추가 경감
      this.counterCooldown = 0.65;
    }
    const finalDmg = Math.max(1, Math.round(damage * dmgScale));
    this.hp = Math.max(0, Number((this.hp - finalDmg).toFixed(1)));
    this.sp = Math.min(this.maxSp, this.sp + 7);
    this.rig.triggerHitFlash(0.14);

    // 사망 처리
    if (this.hp <= 0) {
      if (this.role === 'helper') {
        // 도우미 3생명 시스템!
        if (this.lives > 1) {
          this.lives--;
          this.state = 'knockdown';
          this.stateTimer = 0;
          this.stateDuration = 2.4;
          this.currentAttack = null;
          this.vx = attackerFacing * 4.2;
          this.vy = 4.0;
          this.y = Math.max(this.y, 0.05);
          this.invincibleTimer = 2.9;
          this.aiStatusLabel = `기절 (남은 생명 ${this.lives})`;
          return {
            hit: true,
            guarded: false,
            damage: finalDmg,
            helperDown: true,
            helperRemainingLives: this.lives,
            counterTriggered: canCounter,
          };
        } else {
          // 3번 모두 사망 -> 쓰러진 상태로 다음 웨이브 진입 시까지 대기!
          this.lives = 0;
          this.alive = false;
          this.waitingNextWaveRevive = true;
          this.state = 'ko';
          this.stateTimer = 0;
          this.stateDuration = 0.65;
          this.currentAttack = null;
          this.vx = attackerFacing * 4.8;
          this.vy = 4.5;
          this.y = Math.max(this.y, 0.05);
          this.aiStatusLabel = '다음 웨이브 부활 대기';
          return {
            hit: true,
            guarded: false,
            damage: finalDmg,
            helperOutOfLives: true,
          };
        }
      }

      this.alive = false;
      this.state = 'ko';
      this.stateTimer = 0;
      this.stateDuration = 2.4;
      this.currentAttack = null;
      this.vx = attackerFacing * Math.max(4.5, knockbackX);
      this.vy = Math.max(4.5, knockbackY || 4.0);
      this.y = Math.max(this.y, 0.05);
      return { hit: true, guarded: false, damage: finalDmg, ko: true };
    }

    // 보스 슈퍼아머 또는 드래곤 배리어/반격 발동 시 경직 무시!
    if (canCounter || this.hasShieldBuff() || (this.superArmor && !knockdown && this.state === 'attack')) {
      return {
        hit: true,
        guarded: false,
        damage: finalDmg,
        armorAbsorbed: true,
        counterTriggered: canCounter,
      };
    }

    this.currentAttack = null;
    if (knockdown || !this.isGrounded()) {
      this.state = 'knockdown';
      this.stateTimer = 0;
      this.stateDuration = 1.15;
      this.vx = attackerFacing * Math.max(4.2, knockbackX);
      this.vy = Math.max(3.6, knockbackY);
      this.y = Math.max(this.y, 0.05);
      this.invincibleTimer = 0.9;
    } else {
      this.state = 'hit';
      this.stateTimer = 0;
      this.stateDuration = 0.28;
      this.vx = attackerFacing * knockbackX;
    }

    return { hit: true, guarded: false, damage: finalDmg, knockdown };
  }

  update(dt, bounds, camera, obstacles = []) {
    this.stateTimer += dt;
    if (this.comboWindowTimer > 0) this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.aiCooldown > 0) this.aiCooldown = Math.max(0, this.aiCooldown - dt);

    // 아이템 버프 타이머 감소 & 발밑 오라 링 / 3D 보호막 시각화
    for (const k of Object.keys(this.buffs)) {
      if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    }
    if (this.counterCooldown > 0) this.counterCooldown = Math.max(0, this.counterCooldown - dt);
    if (this.shockStunTimer > 0) {
      this.shockStunTimer = Math.max(0, this.shockStunTimer - dt);
    }

    if (this.shieldBubbleMesh) {
      this.shieldBubbleMesh.visible = this.alive && this.shieldHp > 0;
      if (this.shieldBubbleMesh.visible) {
        this.shieldBubbleMesh.rotation.y += dt * 1.4;
        const pulse = 1 + Math.sin(this.stateTimer * 7) * 0.04;
        this.shieldBubbleMesh.scale.setScalar(pulse);
      }
    }

    if (this.ringMesh) {
      if (this.buffs.shock > 0) {
        this.ringMesh.material.color.setHex(0xa78bfa);
      } else if (this.buffs.counter > 0) {
        this.ringMesh.material.color.setHex(0xf472b6);
      } else if (this.buffs.fire > 0) {
        this.ringMesh.material.color.setHex(0xf97316);
      } else if (this.shieldHp > 0 || this.buffs.shield > 0) {
        this.ringMesh.material.color.setHex(0x38bdf8);
      } else if (this.buffs.power > 0) {
        this.ringMesh.material.color.setHex(0xf43f5e);
      } else if (this.buffs.speed > 0) {
        this.ringMesh.material.color.setHex(0xfacc15);
      } else {
        this.ringMesh.material.color.setHex(this.baseRingColor);
      }
    }

    // 기력 자연 회복 (주인공/도우미)
    if (this.team === 'ally' && this.alive) {
      this.sp = Math.min(this.maxSp, this.sp + dt * 4.5);
    }

    // 1. 수평 이동 먼저 적용 후 장애물 옆면 충돌 & 상단 플랫폼 높이(groundY) 계산!
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    let supportY = 0;
    const bodyRadius = 0.36;
    if (obstacles && obstacles.length > 0) {
      for (const obs of obstacles) {
        const dx = this.x - obs.x;
        const dz = this.z - obs.z;
        const overlapX = obs.hx + bodyRadius - Math.abs(dx);
        const overlapZ = obs.hz + bodyRadius - Math.abs(dz);
        if (overlapX > 0 && overlapZ > 0) {
          // 캐릭터가 장애물 위쪽에 있으면 플랫폼 착지 후보로 인정!
          if (this.y >= obs.height - 0.28) {
            supportY = Math.max(supportY, obs.height);
          } else {
            // 옆면 충돌: 덜 겹친 축으로 부드럽게 밀어냄 (끼임 방지)
            if (overlapX < overlapZ) {
              this.x += dx >= 0 ? overlapX : -overlapX;
              this.vx *= 0.2;
            } else {
              this.z += dz >= 0 ? overlapZ : -overlapZ;
              this.vz *= 0.2;
            }
          }
        }
      }
    }
    this.groundY = supportY;

    // 2. 중력 및 지면/장애물 플랫폼 착지 처리
    if (this.y > this.groundY || this.vy > 0) {
      this.vy -= 24.0 * dt;
      this.y += this.vy * dt;
      if (this.y <= this.groundY) {
        this.y = this.groundY;
        this.vy = 0;
        if (this.state === 'jump' || (this.state === 'attack' && this.currentAttack?.id === 'jumpKick')) {
          this.state = 'idle';
          this.currentAttack = null;
          this.stateTimer = 0;
        }
      }
    } else if (this.y < this.groundY) {
      this.y = this.groundY;
      this.vy = 0;
    }

    // 지면 마찰
    const friction = this.isGrounded() ? (this.state === 'knockdown' || this.state === 'ko' ? 5.5 : 12.0) : 1.5;
    if (this.state !== 'walk' && this.state !== 'run') {
      this.vx = THREE.MathUtils.lerp(this.vx, 0, Math.min(1, dt * friction));
      this.vz = THREE.MathUtils.lerp(this.vz, 0, Math.min(1, dt * friction));
    }

    // 이동 경계 클램프
    if (bounds) {
      this.x = THREE.MathUtils.clamp(this.x, bounds.minX, bounds.maxX);
      this.z = THREE.MathUtils.clamp(this.z, bounds.zMin, bounds.zMax);
    }

    // 상태 전이 처리
    if (this.state === 'attack' && this.stateTimer >= this.stateDuration) {
      this.currentAttack = null;
      this.state = this.isGrounded() ? 'idle' : 'jump';
      this.stateTimer = 0;
    } else if (this.state === 'hit' && this.stateTimer >= this.stateDuration && this.shockStunTimer <= 0) {
      this.state = 'idle';
      this.stateTimer = 0;
    } else if (this.state === 'knockdown' && this.isGrounded() && this.stateTimer >= this.stateDuration) {
      // 도우미 남은 생명이 있으면 풀체력으로 기상!
      if (this.role === 'helper' && this.hp <= 0 && this.lives > 0) {
        this.hp = this.maxHp;
        this.aiStatusLabel = `투혼 기상! (생명 ${this.lives})`;
      }
      this.state = 'getup';
      this.stateTimer = 0;
      this.stateDuration = 0.42;
      this.invincibleTimer = Math.max(this.invincibleTimer, 0.95);
    } else if (this.state === 'getup' && this.stateTimer >= this.stateDuration) {
      this.state = 'idle';
      this.stateTimer = 0;
    } else if (this.state === 'ko') {
      this.deadTimer += dt;
      // 쓰러진 적은 깜빡이며 퇴장
      if (this.team === 'enemy' && this.deadTimer > 1.2) {
        this.blinkTimer += dt * 22;
        this.modelPivot.visible = Math.floor(this.blinkTimer) % 2 === 0;
        if (this.deadTimer > 2.2) {
          this.removed = true;
        }
      }
    }

    // 무적 깜빡임 (아군 기상 후)
    if (this.team === 'ally' && this.invincibleTimer > 0 && this.state !== 'attack') {
      this.blinkTimer += dt * 18;
      this.modelPivot.visible = Math.floor(this.blinkTimer) % 2 === 0;
    } else if (this.state !== 'ko') {
      this.modelPivot.visible = true;
    }

    // 3D 위치 및 방향 반영 (감전 스턴 중에는 지직거리며 미세 떨림!)
    const shockJitter = this.shockStunTimer > 0 ? (Math.random() - 0.5) * 0.14 : 0;
    this.group.position.set(this.x + shockJitter, 0, this.z);
    this.modelPivot.position.y = this.y;

    // 2.5D 시점에서 살짝 카메라 쪽(+Z)으로 틀어 입체감 강조
    const targetYaw = this.facing >= 0 ? Math.PI / 2 - 0.16 : -Math.PI / 2 + 0.16;
    this.modelPivot.rotation.y = THREE.MathUtils.lerp(
      this.modelPivot.rotation.y,
      targetYaw,
      Math.min(1, dt * 18)
    );

    // 그림자 위치(플랫폼 위면 플랫폼 높이에, 점프할수록 작아지고 옅어짐)
    const airHeight = Math.max(0, this.y - this.groundY);
    const shadowScale = Math.max(0.45, 1 - airHeight * 0.22);
    this.shadowMesh.position.y = this.groundY + 0.025;
    this.ringMesh.position.y = this.groundY + 0.032;
    this.shadowMesh.scale.setScalar(shadowScale);
    this.shadowMesh.material.opacity = 0.44 * shadowScale;

    // 적 머리 위 체력바 업데이트
    if (this.overheadBar) {
      this.overheadBar.group.visible = this.alive && this.hp < this.maxHp;
      const ratio = Math.max(0, this.hp / this.maxHp);
      this.overheadBar.fill.scale.x = Math.max(0.001, ratio);
      if (camera) {
        this.overheadBar.group.lookAt(camera.position);
      }
    }

    // 리깅 애니메이션 업데이트
    const animState = this.state === 'attack' && this.currentAttack ? this.currentAttack.anim : this.state;
    const progress = this.stateDuration > 0 ? Math.min(1, this.stateTimer / this.stateDuration) : 0;
    const speedRatio = Math.hypot(this.vx, this.vz) / Math.max(0.1, this.speed);
    this.rig.update(dt, animState, progress, speedRatio);
  }
}
