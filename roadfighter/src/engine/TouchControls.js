/**
 * 모바일 & 태블릿용 멀티터치 아케이드 컨트롤러 (TouchControls)
 * - 왼쪽: 360° 가상 아날로그 조이스틱 (끝까지 밀면 자동 달리기 대시)
 * - 오른쪽: 펀치 / 킥 / 점프 / 필살기 / 가드(홀드) 5버튼
 * - 1P 모바일 직접 플레이 및 2P 원격 도우미 조종 공용
 */
export class TouchControls {
  constructor({ rootEl, onStateChange, onAction }) {
    this.rootEl = rootEl;
    this.onStateChange = onStateChange;
    this.onAction = onAction;

    this.joyBase = rootEl.querySelector('#touch-joy-base');
    this.joyKnob = rootEl.querySelector('#touch-joy-knob');
    this.specialBtn = rootEl.querySelector('[data-touch-action="special"]');

    this.state = {
      ix: 0,
      iz: 0,
      dash: false,
      guard: false,
    };

    this.joyPointerId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyMaxRadius = 48;
    this.guardPointerIds = new Set();
    this.visible = false;

    this._bindJoystick();
    this._bindButtons();
  }

  static isTouchDevice() {
    return (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  }

  setVisible(show) {
    this.visible = Boolean(show);
    this.rootEl.classList.toggle('hidden', !this.visible);
    if (!this.visible) {
      this.reset();
    }
  }

  setSpecialReady(ready) {
    if (this.specialBtn) {
      this.specialBtn.classList.toggle('sp-ready', Boolean(ready));
    }
  }

  reset() {
    this.joyPointerId = null;
    this.guardPointerIds.clear();
    this.state = { ix: 0, iz: 0, dash: false, guard: false };
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate(-50%, -50%)';
    }
    this.onStateChange?.({ ...this.state });
  }

  _emitState() {
    this.onStateChange?.({ ...this.state });
  }

  _bindJoystick() {
    if (!this.joyBase || !this.joyKnob) return;

    const updateStick = (clientX, clientY) => {
      const dx = clientX - this.joyOrigin.x;
      const dy = clientY - this.joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      const maxR = this.joyMaxRadius;
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;

      this.joyKnob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;

      const norm = dist / maxR;
      if (norm < 0.18) {
        this.state.ix = 0;
        this.state.iz = 0;
        this.state.dash = false;
      } else {
        this.state.ix = Number((Math.cos(angle) * Math.min(1, norm)).toFixed(2));
        this.state.iz = Number((Math.sin(angle) * Math.min(1, norm)).toFixed(2));
        this.state.dash = norm >= 0.88 && Math.abs(this.state.ix) > 0.65;
      }
      this._emitState();
    };

    this.joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      this.joyBase.setPointerCapture?.(e.pointerId);
      const rect = this.joyBase.getBoundingClientRect();
      this.joyOrigin.x = rect.left + rect.width / 2;
      this.joyOrigin.y = rect.top + rect.height / 2;
      this.joyMaxRadius = rect.width * 0.38;
      updateStick(e.clientX, e.clientY);
    });

    this.joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateStick(e.clientX, e.clientY);
    });

    const endStick = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.joyPointerId = null;
      this.joyKnob.style.transform = 'translate(-50%, -50%)';
      this.state.ix = 0;
      this.state.iz = 0;
      this.state.dash = false;
      this._emitState();
    };

    this.joyBase.addEventListener('pointerup', endStick);
    this.joyBase.addEventListener('pointercancel', endStick);
  }

  _bindButtons() {
    const buttons = this.rootEl.querySelectorAll('[data-touch-action]');
    buttons.forEach((btn) => {
      const action = btn.dataset.touchAction;

      if (action === 'guard') {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.guardPointerIds.add(e.pointerId);
          btn.setPointerCapture?.(e.pointerId);
          btn.classList.add('active');
          this.state.guard = true;
          this._emitState();
        });
        const releaseGuard = (e) => {
          if (!this.guardPointerIds.has(e.pointerId)) return;
          e.preventDefault();
          this.guardPointerIds.delete(e.pointerId);
          if (this.guardPointerIds.size === 0) {
            btn.classList.remove('active');
            this.state.guard = false;
            this._emitState();
          }
        };
        btn.addEventListener('pointerup', releaseGuard);
        btn.addEventListener('pointercancel', releaseGuard);
      } else {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          btn.classList.add('active');
          this.onAction?.(action);
        });
        const clearActive = () => btn.classList.remove('active');
        btn.addEventListener('pointerup', clearActive);
        btn.addEventListener('pointercancel', clearActive);
        btn.addEventListener('pointerleave', clearActive);
      }
    });
  }
}
