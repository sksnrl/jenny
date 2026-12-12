/**
 * 강화된 적 캐릭터 AI (더블 드래곤 스타일 벨트스크롤 전투)
 * - 동시 공격자 최대 3명(보스는 별도 즉시 압박)
 * - 정예 적/보스는 연속 콤보(펀치->펀치/킥) 및 가드 방어 수행
 * - 보스/중간보스는 체력 60% 이하에서 분노 모드(속도 증가 + 광역 스핀 필살기) 발동
 */
export function updateEnemyAI(enemy, dt, allies, allEnemies, audio) {
  if (!enemy.alive || enemy.shockStunTimer > 0) return;

  // 가드 유지 타이머 처리
  if (enemy.guardTimer && enemy.guardTimer > 0) {
    enemy.guardTimer -= dt;
    if (enemy.guardTimer <= 0 && enemy.state === 'guard') {
      enemy.state = 'idle';
    } else if (enemy.state === 'guard') {
      enemy.vx = 0;
      enemy.vz = 0;
      return;
    }
  }

  // 정예 적 / 보스 연속 콤보 연계 (1타 적중/진행 후 2타로 이어서 강하게 압박!)
  if (enemy.state === 'attack') {
    if (
      enemy.pendingComboLeft > 0 &&
      enemy.currentAttack &&
      (enemy.currentAttack.id === 'punch1' || enemy.currentAttack.id === 'punch2') &&
      enemy.stateTimer >= enemy.currentAttack.activeStart + 0.085
    ) {
      const nextAtk = enemy.startPunch();
      if (nextAtk) {
        enemy.pendingComboLeft--;
        audio?.playSwing(nextAtk.heavy);
      }
    }
    return;
  }

  if (!enemy.canAct()) return;

  const liveAllies = allies.filter((a) => a.alive && a.hp > 0);
  if (liveAllies.length === 0) {
    enemy.state = 'idle';
    enemy.vx = 0;
    enemy.vz = 0;
    return;
  }

  // 가장 가까운 아군(주인공 또는 도우미) 타겟팅
  let target = liveAllies[0];
  let bestDist = Infinity;
  for (const ally of liveAllies) {
    const d = Math.hypot(ally.x - enemy.x, (ally.z - enemy.z) * 1.35);
    const weight = ally.role === 'helper' ? 0.96 : 1.0;
    if (d * weight < bestDist) {
      bestDist = d * weight;
      target = ally;
    }
  }

  const dx = target.x - enemy.x;
  const dz = target.z - enemy.z;
  const absX = Math.abs(dx);
  const absZ = Math.abs(dz);
  enemy.facing = dx >= 0 ? 1 : -1;

  // 아군이 바로 앞에서 공격 중일 때 일정 확률로 가드(방어) 올려 긴장감 추가!
  if (
    target.state === 'attack' &&
    absX < 2.25 &&
    absZ < 0.85 &&
    enemy.isGrounded() &&
    enemy.aiCooldown <= 0 &&
    Math.random() < (enemy.guardChance || 0.14)
  ) {
    enemy.state = 'guard';
    enemy.guardTimer = 0.42;
    enemy.aiCooldown = 1.4;
    enemy.vx = 0;
    enemy.vz = 0;
    return;
  }

  // 동시 공격자 수 제한 (최대 3명 동시 압박 + 보스는 제한 없음)
  const attackersCount = allEnemies.filter(
    (other) => other !== enemy && other.alive && other.state === 'attack'
  ).length;

  const attackRangeX = enemy.isBoss ? 1.95 : 1.6;
  const attackRangeZ = enemy.isBoss ? 0.72 : 0.62;

  if (absX <= attackRangeX && absZ <= attackRangeZ) {
    enemy.vx = 0;
    enemy.vz = 0;

    if (enemy.attackCooldown <= 0 && (attackersCount < 3 || enemy.isBoss)) {
      const rage = enemy.isBoss && enemy.hp < enemy.maxHp * 0.6;
      if (enemy.isBoss && Math.random() < (rage ? 0.42 : 0.18)) {
        enemy.sp = 100;
        const atk = enemy.startSpecial();
        if (atk) {
          audio?.playSpecial();
          enemy.attackCooldown = rage ? 1.15 : 1.5;
          return;
        }
      }

      const roll = Math.random();
      let atk = null;
      if (enemy.preferKick && roll < 0.5) {
        atk = enemy.startKick();
        audio?.playSwing(true);
      } else if (roll < 0.32) {
        atk = enemy.startKick();
        audio?.playSwing(true);
      } else {
        atk = enemy.startPunch();
        audio?.playSwing(false);
        if (atk && Math.random() < (enemy.comboChance || 0.25)) {
          enemy.pendingComboLeft = enemy.isBoss ? 2 : 1;
        } else {
          enemy.pendingComboLeft = 0;
        }
      }
      if (atk) {
        const rageSpeedup = rage ? 0.78 : 1.0;
        enemy.attackCooldown = (enemy.baseAttackCooldown || 1.0) * rageSpeedup * (0.8 + Math.random() * 0.35);
      }
    } else {
      enemy.state = 'idle';
    }
    return;
  }

  // 타겟의 양측면으로 적극적으로 레인 정렬하며 압박
  const idNum = enemy.id.charCodeAt(enemy.id.length - 1);
  const preferredSide = idNum % 2 === 0 ? 1 : -1;
  const goalX = target.x + preferredSide * (attackRangeX * 0.82);
  const goalZ = target.z + ((idNum % 3) - 1) * 0.18;

  const moveX = goalX - enemy.x;
  const moveZ = goalZ - enemy.z;
  const len = Math.hypot(moveX, moveZ);

  if (len > 0.1) {
    const rageBoost = enemy.isBoss && enemy.hp < enemy.maxHp * 0.6 ? 1.25 : 1.0;
    const sprint = len > 4.2 ? 1.15 : 1.0;
    const spd = enemy.speed * rageBoost * sprint;
    enemy.vx = (moveX / len) * spd;
    enemy.vz = (moveZ / len) * (spd * 0.82);
    enemy.state = sprint > 1.05 ? 'run' : 'walk';
  } else {
    enemy.vx = 0;
    enemy.vz = 0;
    enemy.state = 'idle';
  }
}
