/* kids-app/js/backnav.js — 안드로이드(크롬·삼성인터넷) 뒤로가기(pushState/popstate) 가드
   우선순위:
   (1) 열려 있는 팝업·모달·오버레이가 있으면 맨 위 하나만 닫는다(기존 닫기 함수 재사용)
   (2) 서브 화면 또는 홈의 다른 탭에 있으면 홈(기본 놀이 탭)으로 돌아간다
   (3) 홈 초기 상태면 "한 번 더 누르면 나가요" 토스트를 2초 띄우고, 2초 내 재입력 시 실제 이탈 */
(function () {
  'use strict';

  var EXIT_WINDOW_MS = 2000;
  var NAV_DEBOUNCE_MS = 250;
  var EXIT_TOAST_TEXT = '한 번 더 누르면 나가요';

  var MODAL_IDS = [
    'pgate', 'parent-modal', 'exhibit-view', 'mis-clear', 'lup', 'sp',
    'mission-modal', 'fish-codex', 'overlay', 'pet-name-modal',
    'confirmModal', 'resultModal', 'galleryModal', 'stampTray'
  ];

  var _bound = false;
  var _exiting = false;
  var _inPop = false;
  var _lastDepth = 0;
  var _lastNavBackAt = 0;
  var _exitArmedUntil = 0;
  var _toastEl = null;
  var _toastTimer = 0;
  var _syncQueued = false;

  function $id(id) {
    return document.getElementById(id);
  }

  function hasShow(id) {
    var el = $id(id);
    return !!(el && el.classList.contains('show'));
  }

  function isUnhidden(id) {
    var el = $id(id);
    return !!(el && !el.hidden);
  }

  function isYdrawActive() {
    var el = $id('ydraw');
    return !!(el && el.classList.contains('active'));
  }

  function isRestLocked() {
    return hasShow('rest-overlay');
  }

  function getActiveScreenId() {
    var el = document.querySelector('.screen.active');
    return el ? el.id : 'home';
  }

  function getActiveHomeTab() {
    var order = ['game', 'study', 'create', 'myroom'];
    for (var i = 0; i < order.length; i++) {
      var p = $id('panel-' + order[i]);
      if (p && p.classList.contains('active')) return order[i];
    }
    return 'game';
  }

  function isMainHome() {
    return getActiveScreenId() === 'home' && getActiveHomeTab() === 'game';
  }

  /* 닫을 수 있는 팝업/모달/오버레이가 열려 있는지 확인 (부모님 휴식 잠금 #rest-overlay 제외) */
  function hasOpenModal() {
    if (hasShow('pgate')) return true;
    if (hasShow('parent-modal')) return true;
    if ($id('resume-modal')) return true;
    if (hasShow('exhibit-view')) return true;
    if (hasShow('mis-clear')) return true;
    if (hasShow('lup')) return true;
    if (hasShow('sp')) return true;
    if (hasShow('mission-modal')) return true;
    if (hasShow('fish-codex')) return true;
    if (hasShow('overlay')) return true;
    if (hasShow('pet-name-modal')) return true;
    if (isUnhidden('confirmModal')) return true;
    if (isUnhidden('resultModal')) return true;
    if (isUnhidden('galleryModal')) return true;
    if (isYdrawActive() && isUnhidden('stampTray')) return true;
    return false;
  }

  /* 시각적 z-index 순으로 맨 위 팝업/모달 하나만 닫는다 */
  function closeTopModal() {
    var el;
    if (hasShow('pgate')) {
      if (window.Parent && typeof window.Parent.gateCancel === 'function') window.Parent.gateCancel();
      else $id('pgate').classList.remove('show');
      return true;
    }
    if (hasShow('parent-modal')) {
      if (window.Parent && typeof window.Parent.closeMenu === 'function') window.Parent.closeMenu();
      else $id('parent-modal').classList.remove('show');
      return true;
    }
    el = $id('resume-modal');
    if (el) {
      var keepBtn = el.querySelector('[data-act="keep"]');
      var homeBtn = el.querySelector('[data-act="home"]');
      if (keepBtn) keepBtn.click();
      else if (homeBtn) homeBtn.click();
      else el.remove();
      return true;
    }
    if (hasShow('exhibit-view')) {
      var exvConf = $id('exv-confirm');
      if (exvConf && exvConf.classList.contains('show') && window.Exhibit && typeof window.Exhibit.cancelDelete === 'function') {
        window.Exhibit.cancelDelete();
      } else if (window.Exhibit && typeof window.Exhibit.closeView === 'function') {
        window.Exhibit.closeView();
      } else {
        $id('exhibit-view').classList.remove('show');
      }
      return true;
    }
    if (hasShow('mis-clear')) {
      if (window.Mission && typeof window.Mission.closeClear === 'function') window.Mission.closeClear();
      else $id('mis-clear').classList.remove('show');
      return true;
    }
    if (hasShow('lup')) {
      if (window.App && typeof window.App.closeLup === 'function') window.App.closeLup();
      else $id('lup').classList.remove('show');
      return true;
    }
    if (hasShow('sp')) {
      if (window.App && typeof window.App.closeSp === 'function') window.App.closeSp();
      else $id('sp').classList.remove('show');
      return true;
    }
    if (hasShow('mission-modal')) {
      if (window.Mission && typeof window.Mission.close === 'function') window.Mission.close();
      else $id('mission-modal').classList.remove('show');
      return true;
    }
    if (hasShow('fish-codex')) {
      $id('fish-codex').classList.remove('show');
      return true;
    }
    if (hasShow('overlay')) {
      if (window.App && typeof window.App.closeOverlay === 'function') window.App.closeOverlay();
      else $id('overlay').classList.remove('show');
      return true;
    }
    if (hasShow('pet-name-modal')) {
      if (window.Pet && typeof window.Pet.renameClose === 'function') window.Pet.renameClose();
      else $id('pet-name-modal').classList.remove('show');
      return true;
    }
    if (isUnhidden('confirmModal')) {
      var noBtn = $id('btnConfirmNo');
      if (noBtn) noBtn.click();
      else $id('confirmModal').hidden = true;
      return true;
    }
    if (isUnhidden('resultModal')) {
      var resClose = $id('btnResultClose');
      if (resClose) resClose.click();
      else $id('resultModal').hidden = true;
      return true;
    }
    if (isUnhidden('galleryModal')) {
      var galClose = $id('btnGalleryClose');
      if (galClose) galClose.click();
      else $id('galleryModal').hidden = true;
      return true;
    }
    if (isYdrawActive() && isUnhidden('stampTray')) {
      $id('stampTray').hidden = true;
      return true;
    }
    return false;
  }

  function desiredDepth() {
    var modal = hasOpenModal();
    if (isRestLocked() && !modal) return 1;
    var home = isMainHome();
    if (modal && !home) return 3;
    if (modal || !home) return 2;
    return 1;
  }

  function desiredKind() {
    if (hasOpenModal()) return 'modal';
    if (!isMainHome()) return getActiveScreenId() !== 'home' ? 'screen' : 'tab';
    return 'guard';
  }

  function curDepth() {
    var st = window.history.state;
    return (st && typeof st.__backDepth === 'number') ? st.__backDepth : 0;
  }

  function push(state) {
    try {
      window.history.pushState(state, '', window.location.href);
    } catch (e) { /* file:// 등 제한 환경 무시 */ }
  }

  function replace(state) {
    try {
      window.history.replaceState(state, '', window.location.href);
    } catch (e) { /* ignore */ }
  }

  function showExitToast() {
    if (typeof document === 'undefined' || !document.body) return;
    hideExitToast();
    var el = document.createElement('div');
    el.id = 'back-exit-toast';
    el.className = 'back-exit-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.textContent = EXIT_TOAST_TEXT;
    document.body.appendChild(el);
    _toastEl = el;
    _toastTimer = window.setTimeout(hideExitToast, EXIT_WINDOW_MS);
  }

  function hideExitToast() {
    if (_toastTimer) {
      window.clearTimeout(_toastTimer);
      _toastTimer = 0;
    }
    if (_toastEl) {
      if (_toastEl.parentNode) _toastEl.parentNode.removeChild(_toastEl);
      _toastEl = null;
    }
  }

  function sync(kind, opts) {
    if (!_bound || _exiting || _inPop) return;
    var keepArmed = !!(opts && opts.keepArmed);
    if (!keepArmed && _exitArmedUntil) {
      _exitArmedUntil = 0;
      hideExitToast();
    }
    var want = desiredDepth();
    var cur = curDepth();
    var resolvedKind = kind || desiredKind();

    if (cur < want) {
      var nextDepth = cur + 1;
      push({ __backGuard: true, __backKind: resolvedKind, __backDepth: nextDepth });
      _lastDepth = nextDepth;
    } else {
      var keepDepth = Math.max(1, cur);
      replace({ __backGuard: true, __backKind: resolvedKind, __backDepth: keepDepth });
      _lastDepth = keepDepth;
    }
  }

  function queueSync() {
    if (_syncQueued || !_bound || _exiting || _inPop) return;
    _syncQueued = true;
    setTimeout(function () {
      _syncQueued = false;
      if (!_inPop && !_exiting && curDepth() < desiredDepth()) {
        sync(desiredKind(), { keepArmed: false });
      }
    }, 0);
  }

  function onPopState(ev) {
    if (_exiting) return;
    var now = Date.now();
    var st = ev && ev.state;
    var depth = (st && typeof st.__backDepth === 'number') ? st.__backDepth : 0;

    // 브라우저 앞으로가기(Forward)는 뒤로가기로 가로채지 않는다
    if (depth > _lastDepth) {
      _lastDepth = depth;
      return;
    }
    _lastDepth = depth;

    var modalOpen = hasOpenModal();
    var restLocked = isRestLocked();
    var atExitSurface = !modalOpen && (isMainHome() || restLocked);

    // 1) 홈 초기 상태(또는 휴식 잠금)에서 2초 내 재입력 → 실제 이탈
    if (atExitSurface && _exitArmedUntil > 0 && now <= _exitArmedUntil) {
      _exiting = true;
      _exitArmedUntil = 0;
      hideExitToast();
      try {
        if (depth > 0) window.history.go(-(depth + 1));
        else window.history.back();
      } catch (e) { /* ignore */ }
      return;
    }

    // 2) 모달 닫기·화면 전환 직후 250ms 이내 중복 뒤로가기 방지
    if (now - _lastNavBackAt < NAV_DEBOUNCE_MS) {
      if (curDepth() < desiredDepth()) {
        sync(desiredKind(), { keepArmed: true });
      }
      return;
    }

    // 우선순위 (1): 열려 있는 팝업·모달·오버레이 맨 위 1개 닫기
    if (modalOpen) {
      _lastNavBackAt = now;
      _exitArmedUntil = 0;
      hideExitToast();
      _inPop = true;
      try { closeTopModal(); } finally { _inPop = false; }
      if (curDepth() < desiredDepth()) {
        sync(desiredKind(), { keepArmed: false });
      }
      return;
    }

    // 우선순위 (2): 서브 화면 또는 홈의 다른 탭 → 홈(기본 놀이 탭) 복귀
    if (!restLocked && !isMainHome()) {
      _lastNavBackAt = now;
      _exitArmedUntil = 0;
      hideExitToast();
      _inPop = true;
      try {
        if (getActiveScreenId() !== 'home') {
          if (window.App && typeof window.App.home === 'function') window.App.home();
        } else {
          if (window.App && typeof window.App.tab === 'function') window.App.tab('game');
        }
      } finally {
        _inPop = false;
      }
      if (curDepth() < desiredDepth()) {
        sync(desiredKind(), { keepArmed: false });
      }
      return;
    }

    // 우선순위 (3): 홈 초기 상태(또는 휴식 잠금) → 2초 안내 토스트 + 가드 재적재
    _exitArmedUntil = now + EXIT_WINDOW_MS;
    showExitToast();
    if (curDepth() < 1) {
      push({ __backGuard: true, __backKind: 'guard', __backDepth: 1 });
      _lastDepth = 1;
    }
  }

  function observeModals() {
    if (typeof MutationObserver !== 'function') return;
    var attrObs = new MutationObserver(function () {
      if (!_inPop && hasOpenModal()) queueSync();
    });
    for (var i = 0; i < MODAL_IDS.length; i++) {
      var el = $id(MODAL_IDS[i]);
      if (el) attrObs.observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
    }
    if (document.body) {
      var bodyObs = new MutationObserver(function (muts) {
        if (_inPop) return;
        for (var j = 0; j < muts.length; j++) {
          var added = muts[j].addedNodes;
          for (var k = 0; k < added.length; k++) {
            if (added[k] && added[k].id === 'resume-modal') {
              queueSync();
              return;
            }
          }
        }
      });
      bodyObs.observe(document.body, { childList: true });
    }
  }

  function init() {
    if (_bound) return;
    if (typeof window === 'undefined' || !window.history || typeof window.history.pushState !== 'function') return;
    _bound = true;

    var cur = window.history.state;
    if (cur && cur.__backGuard && typeof cur.__backDepth === 'number') {
      // 새로고침 시 기존 가드 엔트리를 유지해 중복 push 방지
      _lastDepth = cur.__backDepth;
    } else {
      var rootState = { __backRoot: true, __backDepth: 0 };
      if (cur && typeof cur === 'object') {
        Object.keys(cur).forEach(function (k) { rootState[k] = cur[k]; });
        rootState.__backRoot = true;
        rootState.__backDepth = 0;
      }
      replace(rootState);
      push({ __backGuard: true, __backKind: 'guard', __backDepth: 1 });
      _lastDepth = 1;
    }

    if (desiredDepth() > curDepth()) {
      sync(desiredKind(), { keepArmed: false });
    }

    observeModals();
    window.addEventListener('popstate', onPopState);
  }

  window.BackNav = {
    init: init,
    sync: sync,
    hasOpenModal: hasOpenModal,
    closeTopModal: closeTopModal,
    isMainHome: isMainHome
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
