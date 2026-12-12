/**
 * 도우미(PARTNER) 자동 전투 AI
 * - 게임 시작 전 선택한 도우미가 스스로 적을 찾아 이동, 콤보, 킥, 점프킥, 필살기, 회피, 주인공 엄호를 수행!
 */
export class HelperAI {
  constructor(profile) {
    this.profile = profile;
    this.comboBurstLeft = 0;
    this.repositionTimer = 0;
    this.repositionDir = { x: 0, z: 0 };
  }

  update(helper, dt, hero, enemies, audio) {
    if (!helper || !helper.alive) return;

    if (helper.state === 'knockdown' || helper.state === 'ko' || helper.state === 'hit' || helper.state === 'getup') {
      if (helper.hp > 0) {
        helper.aiStatusLabel = helper.state === 'getup' ? '기상 반격!' : '피격 대응';
      }
      return;
    }

    const stats = this.profile.stats;
    const effSpeed = helper.getEffectiveSpeed();

    // 콤보 연타 진행 중이라면 1->2->3타 자연스럽게 연계!
    if (helper.state === 'attack') {
      if (
        this.comboBurstLeft > 0 &&
        helper.currentAttack &&
        (helper.currentAttack.id === 'punch1' || helper.currentAttack.id === 'punch2') &&
        helper.stateTimer >= helper.currentAttack.activeStart + 0.08
      ) {
        const nextAtk = helper.startPunch();
        if (nextAtk) {
          this.comboBurstLeft--;
          audio?.playSwing(nextAtk.heavy);
          helper.aiStatusLabel = '콤보 연타!';
        }
      }
      return;
    }

    // 회피/재배치 기동 중
    if (this.repositionTimer > 0) {
      this.repositionTimer -= dt;
      helper.vx = this.repositionDir.x * effSpeed * 1.05;
      helper.vz = this.repositionDir.z * effSpeed * 0.85;
      helper.state = 'run';
      helper.aiStatusLabel = '측면 회피';
      return;
    }

    const activeEnemies = enemies.filter((e) => e.alive && e.state !== 'ko');

    // 적이 없으면 주인공 곁으로 편대 호위 이동
    if (activeEnemies.length === 0) {
      const escortX = hero.x - hero.facing * 1.75;
      const escortZ = Math.max(-2.1, Math.min(2.6, hero.z - 0.85));
      const dx = escortX - helper.x;
      const dz = escortZ - helper.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.35) {
        const moveSpd = dist > 2.8 ? effSpeed * 1.18 : effSpeed * 0.92;
        helper.vx = (dx / dist) * moveSpd;
        helper.vz = (dz / dist) * (moveSpd * 0.78);
        helper.facing = dx >= 0 ? 1 : -1;
        helper.state = dist > 2.8 ? 'run' : 'walk';
        helper.aiStatusLabel = '주인공 엄호 이동';
      } else {
        helper.vx = 0;
        helper.vz = 0;
        helper.facing = hero.facing;
        helper.state = 'idle';
        helper.aiStatusLabel = '대기 (전투 준비)';
      }
      return;
    }

    // 주변 적 포위 감지 -> 체력이 낮거나 적이 3명 이상 붙어있으면 필살기 또는 측면 회피!
    const closeEnemies = activeEnemies.filter(
      (e) => Math.hypot(e.x - helper.x, e.z - helper.z) < 2.1
    );
    if (closeEnemies.length >= 2 && helper.sp >= 45 && Math.random() < stats.specialChance * 0.14) {
      const spAtk = helper.startSpecial();
      if (spAtk) {
        audio?.playSpecial();
        helper.aiStatusLabel = '필살기 발동!';
        return;
      }
    }

    // 가장 우선순위가 높은 타겟 선택 (주인공을 위협하는 적 가중치 + 가까운 적)
    let target = activeEnemies[0];
    let bestScore = Infinity;
    for (const enemy of activeEnemies) {
      const dSelf = Math.hypot(enemy.x - helper.x, (enemy.z - helper.z) * 1.35);
      const dHero = Math.hypot(enemy.x - hero.x, enemy.z - hero.z);
      // 주인공에게 너무 가까이 붙은 적을 우선 견제!
      const threatBonus = dHero < 2.2 ? -1.4 : 0;
      const score = dSelf + threatBonus;
      if (score < bestScore) {
        bestScore = score;
        target = enemy;
      }
    }

    const dx = target.x - helper.x;
    const dz = target.z - helper.z;
    const absX = Math.abs(dx);
    const absZ = Math.abs(dz);
    helper.facing = dx >= 0 ? 1 : -1;

    // 기동형/코믹형 도우미(제비남, 너드남, 꼰대남)는 중거리에서 점프킥 적극 시전!
    const jumpKickRate =
      this.profile.id === 'jebi' ? 0.065 :
      this.profile.id === 'nerd' ? 0.05 :
      this.profile.id === 'chubby' ? 0.045 : 0.032;

    if (
      helper.isGrounded() &&
      helper.attackCooldown <= 0 &&
      absX > 2.0 &&
      absX < 3.5 &&
      absZ < 0.7 &&
      Math.random() < jumpKickRate
    ) {
      if (helper.startJump()) {
        helper.vx = helper.facing * effSpeed * 1.15;
        audio?.playJump();
        helper.startAttack('jumpKick');
        helper.attackCooldown = 0.85;
        helper.aiStatusLabel = this.profile.id === 'chubby' ? '바디프레스 다이브!' : '플라잉 킥!';
        return;
      }
    }

    // 공중에 떠 있고 적이 가까우면 점프킥
    if (!helper.isGrounded() && absX < 2.1 && absZ < 0.85) {
      helper.startAttack('jumpKick');
      helper.aiStatusLabel = '공중 발차기!';
      return;
    }

    // 사거리 내 진입 시 공격 결정
    const rangeX = stats.preferredRange + (target.isBoss ? 0.25 : 0);
    if (absX <= rangeX && absZ <= 0.62) {
      helper.vx = 0;
      helper.vz = 0;

      if (helper.attackCooldown <= 0) {
        // 적의 공격이 임박하면 일정 확률로 가드/회피
        if (target.state === 'attack' && Math.random() < 0.28) {
          this.repositionTimer = 0.34;
          this.repositionDir = {
            x: -helper.facing * 0.7,
            z: helper.z > 0 ? -0.9 : 0.9,
          };
          helper.aiStatusLabel = '회피 기동';
          return;
        }

        const roll = Math.random();
        if (helper.sp >= 55 && (target.isBoss || closeEnemies.length >= 2) && roll < stats.specialChance) {
          const sp = helper.startSpecial();
          if (sp) {
            audio?.playSpecial();
            helper.attackCooldown = 0.75;
            helper.aiStatusLabel = '드래곤 스핀!';
            return;
          }
        }

        if (
          (this.profile.id === 'jebi' && roll < 0.52) ||
          (this.profile.id === 'kkondae' && roll < 0.38) ||
          (this.profile.id === 'chubby' && roll < 0.42) ||
          roll < 0.28
        ) {
          const kick = helper.startKick();
          if (kick) {
            audio?.playSwing(true);
            helper.attackCooldown = 0.55;
            helper.aiStatusLabel = '강력 발차기!';
            return;
          }
        } else {
          const p1 = helper.startPunch();
          if (p1) {
            this.comboBurstLeft = Math.random() < stats.aggression ? 2 : 1;
            audio?.playSwing(false);
            helper.attackCooldown = 0.42;
            helper.aiStatusLabel = this.profile.id === 'gymbro' ? '프로틴 어퍼컷 연타!' : '자동 전투 (콤보)';
            return;
          }
        }
      } else {
        helper.state = 'idle';
        helper.aiStatusLabel = '공격 타이밍 포착';
      }
      return;
    }

    // 적에게 접근 (주인공과 반대편에서 협공하도록 측면 선정!)
    const heroIsLeft = hero.x < target.x;
    const flankSide = heroIsLeft ? 1 : -1;
    const goalX = target.x + flankSide * (stats.preferredRange * 0.78);
    const goalZ = target.z;

    const moveX = goalX - helper.x;
    const moveZ = goalZ - helper.z;
    const len = Math.hypot(moveX, moveZ);

    if (len > 0.15) {
      const sprint = len > 3.2;
      const spd = effSpeed * (sprint ? 1.15 : 0.98);
      helper.vx = (moveX / len) * spd;
      helper.vz = (moveZ / len) * (spd * 0.78);
      helper.facing = dx >= 0 ? 1 : -1;
      helper.state = sprint ? 'run' : 'walk';
      helper.aiStatusLabel = '협공 접근 중';
    } else {
      helper.vx = 0;
      helper.vz = 0;
      helper.state = 'idle';
    }
  }
}
