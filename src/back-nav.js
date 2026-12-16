// land-rpg / src/back-nav.js
// 안드로이드(크롬·삼성인터넷) 하단/제스처 뒤로가기 네비게이션 가드.
// 우선순위: (1) 열린 오버레이/모달 닫기 → (2) 하위 탭·서브 화면에서 기본 사냥 탭 복귀 → (3) 메인에서 2초 내 재입력 시 이탈.

const EXIT_WINDOW_MS = 2000;
const NAV_DEBOUNCE_MS = 250;
const EXIT_TOAST_TEXT = '한 번 더 누르면 나갑니다';

export class BackNav {
  constructor(app) {
    this.app = app;
    this._bound = false;
    this._exiting = false;
    this._inPop = false;
    this._lastDepth = 0;
    this._lastNavBackAt = 0;
    this._exitArmedUntil = 0;
    this._toastEl = null;
    this._toastTimer = 0;
    this._onPopState = this._onPopState.bind(this);
  }

  /** 첫 렌더 직후 1회 초기화: 가드 엔트리 1개를 쌓고 단일 popstate 리스너를 등록한다. */
  init() {
    if (this._bound) return;
    if (typeof window === 'undefined' || !window.history || typeof window.history.pushState !== 'function') return;
    this._bound = true;

    const cur = window.history.state;
    if (cur && cur.__backGuard && typeof cur.__backDepth === 'number') {
      // 새로고침 시 기존 가드 엔트리를 유지해 중복 push 방지
      this._lastDepth = cur.__backDepth;
    } else {
      const rootState = (cur && typeof cur === 'object') ? { ...cur, __backRoot: true, __backDepth: 0 } : { __backRoot: true, __backDepth: 0 };
      this._replace(rootState);
      this._push({ __backGuard: true, __backKind: 'guard', __backDepth: 1 });
      this._lastDepth = 1;
    }

    // 딥링크(?tab=land 등)로 메인 외 화면에서 시작한 경우 현재 UI 깊이에 맞춘다
    if (this._desiredDepth() > this._curDepth()) {
      this.sync(this._desiredKind(), { keepArmed: false });
    }

    window.addEventListener('popstate', this._onPopState);
  }

  /** 현재 UI 상태(모달/절전 오버레이/탭/서브탭)에 맞춰 히스토리 엔트리를 동기화한다. */
  sync(kind, { keepArmed = false } = {}) {
    if (!this._bound || this._exiting || this._inPop) return;
    if (!keepArmed && this._exitArmedUntil) {
      this._exitArmedUntil = 0;
      this._hideExitToast();
    }
    const want = this._desiredDepth();
    const cur = this._curDepth();
    const resolvedKind = kind || this._desiredKind();

    if (cur < want) {
      const nextDepth = cur + 1;
      this._push({ __backGuard: true, __backKind: resolvedKind, __backDepth: nextDepth });
      this._lastDepth = nextDepth;
    } else {
      const keepDepth = Math.max(1, cur);
      this._replace({ __backGuard: true, __backKind: resolvedKind, __backDepth: keepDepth });
      this._lastDepth = keepDepth;
    }
  }

  _hasOverlay() {
    if (this.app.sleepMode) return true;
    const ui = this.app.ui;
    return !!(ui && typeof ui.isModalOpen === 'function' && ui.isModalOpen());
  }

  _isMainHome() {
    const ui = this.app.ui;
    if (!ui) return true;
    return ui.tab === 'hunt' && ui.huntSub === 'battle';
  }

  _desiredDepth() {
    const overlay = this._hasOverlay();
    const home = this._isMainHome();
    if (overlay && !home) return 3;
    if (overlay || !home) return 2;
    return 1;
  }

  _desiredKind() {
    if (this._hasOverlay()) return 'modal';
    if (!this._isMainHome()) return 'tab';
    return 'guard';
  }

  _curDepth() {
    const st = window.history.state;
    return st && typeof st.__backDepth === 'number' ? st.__backDepth : 0;
  }

  _push(state) {
    try {
      window.history.pushState(state, '', window.location.href);
    } catch (e) { /* file:// 등 제한 환경 무시 */ }
  }

  _replace(state) {
    try {
      window.history.replaceState(state, '', window.location.href);
    } catch (e) { /* ignore */ }
  }

  _showExitToast() {
    if (typeof document === 'undefined' || !document.body) return;
    this._hideExitToast();
    const el = document.createElement('div');
    el.className = 'back-exit-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = EXIT_TOAST_TEXT;
    document.body.appendChild(el);
    this._toastEl = el;
    this._toastTimer = window.setTimeout(() => this._hideExitToast(), EXIT_WINDOW_MS);
  }

  _hideExitToast() {
    if (this._toastTimer) {
      window.clearTimeout(this._toastTimer);
      this._toastTimer = 0;
    }
    if (this._toastEl) {
      if (this._toastEl.parentNode) this._toastEl.remove();
      this._toastEl = null;
    }
  }

  _onPopState(ev) {
    if (this._exiting) return;
    const now = Date.now();
    const st = ev && ev.state;
    const depth = st && typeof st.__backDepth === 'number' ? st.__backDepth : 0;

    // 브라우저 앞으로가기(Forward)는 뒤로가기로 가로채지 않는다
    if (depth > this._lastDepth) {
      this._lastDepth = depth;
      return;
    }
    this._lastDepth = depth;

    // 1) 이미 메인 화면에서 종료 대기 중(2초 이내 재입력) → 실제 이탈
    if (!this._hasOverlay() && this._isMainHome() && this._exitArmedUntil > 0 && now <= this._exitArmedUntil) {
      this._exiting = true;
      this._exitArmedUntil = 0;
      this._hideExitToast();
      try {
        if (depth > 0) window.history.go(-(depth + 1));
        else window.history.back();
      } catch (e) { /* ignore */ }
      return;
    }

    // 2) 모달 닫기·탭 이동 직후 250ms 이내 중복 뒤로가기 방지
    if (now - this._lastNavBackAt < NAV_DEBOUNCE_MS) {
      if (this._curDepth() < this._desiredDepth()) {
        this.sync(this._desiredKind(), { keepArmed: true });
      }
      return;
    }

    // 우선순위 (1): 열린 오버레이(절전 모드 → 모달/시트) 닫기
    if (this.app.sleepMode) {
      this._lastNavBackAt = now;
      this._exitArmedUntil = 0;
      this._hideExitToast();
      this._inPop = true;
      try { this.app.toggleSleep(false); } finally { this._inPop = false; }
      if (this._curDepth() < this._desiredDepth()) {
        this.sync(this._desiredKind(), { keepArmed: false });
      }
      return;
    }
    if (this.app.ui && typeof this.app.ui.isModalOpen === 'function' && this.app.ui.isModalOpen()) {
      this._lastNavBackAt = now;
      this._exitArmedUntil = 0;
      this._hideExitToast();
      this._inPop = true;
      try { this.app.ui.closeModal(); } finally { this._inPop = false; }
      if (this._curDepth() < this._desiredDepth()) {
        this.sync(this._desiredKind(), { keepArmed: false });
      }
      return;
    }

    // 우선순위 (2): 하위 탭 또는 사냥 서브 탭 → 기본 사냥(전투) 홈 복귀
    if (!this._isMainHome() && this.app.ui) {
      this._lastNavBackAt = now;
      this._exitArmedUntil = 0;
      this._hideExitToast();
      this._inPop = true;
      try {
        if (this.app.ui.tab !== 'hunt') {
          this.app.ui.huntSub = 'battle';
          this.app.ui.setTab('hunt');
        } else {
          this.app.ui.setHuntSub('battle');
        }
      } finally {
        this._inPop = false;
      }
      if (this._curDepth() < this._desiredDepth()) {
        this.sync('guard', { keepArmed: false });
      }
      return;
    }

    // 우선순위 (3): 메인 화면 초기 상태 → 2초 안내 토스트 + 가드 재적재
    this._exitArmedUntil = now + EXIT_WINDOW_MS;
    this._showExitToast();
    if (this._curDepth() < 1) {
      this._push({ __backGuard: true, __backKind: 'guard', __backDepth: 1 });
      this._lastDepth = 1;
    }
  }
}
