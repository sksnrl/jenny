import * as THREE from 'three';

/**
 * 3D 타격 이펙트 (히트 스파크, 충격파 링, 먼지, 회복 이펙트) + 2D 오버레이 데미지 팝업 관리
 */
export class EffectsManager {
  constructor(scene, camera, overlayEl) {
    this.scene = scene;
    this.camera = camera;
    this.overlayEl = overlayEl;
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.speechBubbles = new Map(); // fighterId -> { el, target, life, maxLife, yOffset }
    this.itemLabels = new Map(); // pickupObj -> el

    this._sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    this._ringGeo = new THREE.RingGeometry(0.18, 0.32, 20);
  }

  spawnHitSpark(position, { heavy = false, color = 0xffd166 } = {}) {
    const count = heavy ? 14 : 8;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? color : 0xffffff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this._sparkGeo, mat);
      mesh.position.copy(position);
      const speed = (heavy ? 5.6 : 3.8) * (0.6 + Math.random() * 0.7);
      const angle = Math.random() * Math.PI * 2;
      const up = (Math.random() - 0.2) * (heavy ? 4.2 : 2.8);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * speed, up, Math.sin(angle) * speed * 0.5),
        life: 0,
        maxLife: heavy ? 0.34 : 0.24,
        gravity: 9.5,
        scale: heavy ? 1.35 : 0.95,
      });
    }

    // 충격파 링
    const ringMat = new THREE.MeshBasicMaterial({
      color: heavy ? 0xff4d6d : color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.position.copy(position);
    ring.lookAt(this.camera.position);
    this.scene.add(ring);
    this.rings.push({
      mesh: ring,
      life: 0,
      maxLife: heavy ? 0.28 : 0.2,
      maxScale: heavy ? 3.2 : 2.0,
    });
  }

  spawnDust(position, count = 5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.55,
      });
      const mesh = new THREE.Mesh(this._sparkGeo, mat);
      mesh.position.set(
        position.x + (Math.random() - 0.5) * 0.4,
        0.08,
        position.z + (Math.random() - 0.5) * 0.35
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2),
        life: 0,
        maxLife: 0.32,
        gravity: 1.5,
        scale: 1.4,
      });
    }
  }

  spawnHealBurst(position, colorA = 0x4ade80, colorB = 0xbbf7d0) {
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorA : colorB,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this._sparkGeo, mat);
      const angle = (i / 12) * Math.PI * 2;
      mesh.position.set(
        position.x + Math.cos(angle) * 0.45,
        0.4 + Math.random() * 0.7,
        position.z + Math.sin(angle) * 0.45
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * 0.6, 2.2 + Math.random() * 1.1, Math.sin(angle) * 0.6),
        life: 0,
        maxLife: 0.55,
        gravity: -0.5,
        scale: 1.0,
      });
    }
  }

  /**
   * 캐릭터 머리 위를 따라다니는 실시간 말풍선 표시
   */
  showSpeech(fighter, { speakerName, text, variant = 'hero', accentColor = '#38bdf8', duration = 2.6 }) {
    if (!this.overlayEl || !fighter || !text) return;

    const existing = this.speechBubbles.get(fighter.id);
    if (existing) {
      existing.el.remove();
      this.speechBubbles.delete(fighter.id);
    }

    const el = document.createElement('div');
    el.className = `speech-bubble speech-${variant}`;
    el.style.setProperty('--speech-accent', accentColor);
    el.innerHTML = `<span class="speech-speaker">${speakerName}</span><span class="speech-text"></span>`;
    el.querySelector('.speech-text').textContent = text;
    this.overlayEl.appendChild(el);

    this.speechBubbles.set(fighter.id, {
      el,
      fighter,
      life: 0,
      maxLife: duration,
      yOffset: fighter.role === 'helper' ? 2.75 : 2.2,
    });
  }

  registerItemLabel(pickup, text, colorHex = '#fde047') {
    if (!this.overlayEl) return;
    const el = document.createElement('div');
    el.className = 'item-ground-label';
    el.style.borderColor = colorHex;
    el.style.color = colorHex;
    el.textContent = text;
    this.overlayEl.appendChild(el);
    this.itemLabels.set(pickup, el);
  }

  removeItemLabel(pickup) {
    const el = this.itemLabels.get(pickup);
    if (el) {
      el.remove();
      this.itemLabels.delete(pickup);
    }
  }

  spawnPopup(worldPos, text, type = 'damage') {
    if (!this.overlayEl) return;
    const el = document.createElement('div');
    el.className = `floating-popup popup-${type}`;
    el.textContent = text;
    this.overlayEl.appendChild(el);
    this.popups.push({
      el,
      worldPos: worldPos.clone(),
      life: 0,
      maxLife: type === 'callout' ? 0.95 : 0.72,
    });
  }

  update(dt) {
    // 3D 파티클
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 8;
      p.mesh.rotation.y += dt * 10;
      const s = p.scale * (1 - ratio * 0.8);
      p.mesh.scale.setScalar(Math.max(0.01, s));
      p.mesh.material.opacity = 1 - ratio;
    }

    // 충격파 링
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const ratio = r.life / r.maxLife;
      const s = 0.5 + ratio * r.maxScale;
      r.mesh.scale.setScalar(s);
      r.mesh.material.opacity = (1 - ratio) * 0.9;
      r.mesh.lookAt(this.camera.position);
    }

    // 2D 데미지 팝업 투영
    const width = window.innerWidth;
    const height = window.innerHeight;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        pop.el.remove();
        this.popups.splice(i, 1);
        continue;
      }
      pop.worldPos.y += dt * 1.25;
      const projected = pop.worldPos.clone().project(this.camera);
      const rawX = (projected.x * 0.5 + 0.5) * width;
      const rawY = (-projected.y * 0.5 + 0.5) * height;
      const x = Math.max(110, Math.min(width - 150, rawX));
      const y = Math.max(60, Math.min(height - 60, rawY));
      const ratio = pop.life / pop.maxLife;
      pop.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${1 + Math.sin(ratio * Math.PI) * 0.2})`;
      pop.el.style.opacity = String(1 - Math.pow(ratio, 2));
    }

    // 캐릭터 말풍선 위치 추적
    for (const [id, bubble] of this.speechBubbles.entries()) {
      bubble.life += dt;
      if (bubble.life >= bubble.maxLife || !bubble.fighter || bubble.fighter.removed) {
        bubble.el.remove();
        this.speechBubbles.delete(id);
        continue;
      }
      const f = bubble.fighter;
      const worldPos = new THREE.Vector3(f.x, f.y + bubble.yOffset, f.z);
      const projected = worldPos.project(this.camera);
      const rawX = (projected.x * 0.5 + 0.5) * width;
      const rawY = (-projected.y * 0.5 + 0.5) * height;
      // 화면 밖으로 잘리지 않게 클램프
      const x = Math.max(120, Math.min(width - 120, rawX));
      const y = Math.max(90, Math.min(height - 90, rawY));
      const fadeOut = bubble.life > bubble.maxLife - 0.35
        ? Math.max(0, (bubble.maxLife - bubble.life) / 0.35)
        : 1;
      const popIn = bubble.life < 0.14 ? 0.82 + (bubble.life / 0.14) * 0.18 : 1;
      bubble.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%) scale(${popIn})`;
      bubble.el.style.opacity = String(fadeOut);
    }

    // 바닥 아이템 이름 라벨 투영
    for (const [pickup, el] of this.itemLabels.entries()) {
      const worldPos = new THREE.Vector3(pickup.x, 0.95, pickup.z);
      const projected = worldPos.project(this.camera);
      if (projected.z > 1) {
        el.style.opacity = '0';
        continue;
      }
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
      el.style.opacity = '0.95';
    }
  }

  clear() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.material.dispose();
    }
    for (const pop of this.popups) {
      pop.el.remove();
    }
    for (const bubble of this.speechBubbles.values()) {
      bubble.el.remove();
    }
    for (const el of this.itemLabels.values()) {
      el.remove();
    }
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.speechBubbles.clear();
    this.itemLabels.clear();
  }
}
