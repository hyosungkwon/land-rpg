/* kids-app/js/exhibit.js — 🖼️ 내 작품 전시관 (통합 앨범)
   그림 놀이가 모으는 앨범(yua-draw-gallery-v1)과 색칠하기가 모으는 앨범
   (kidsapp-color-gallery-v1)을 한 화면에 모아 보여 준다.
   · 크게 보기 · PNG 저장 · 지우기(두 번 확인) · 즐겨찾기 · 정렬 · 슬라이드쇼
   · 색칠하기는 art.js 가 저장할 때 Exhibit.addColor() 로 이 앨범에 담는다.
   저장 키는 예전 그림 놀이 앨범 키를 그대로 써서 기존에 모은 그림도 그대로 나온다.
   전시관은 보는 곳이라 난이도 단계가 없다. 대신 8~10살도 쓸 수 있게
   즐겨찾기·점수순 정렬·자동 넘김으로 작품을 관리하게 했다.
   새 세이브 필드: exFilter·exSort, 작품 항목의 fav(즐겨찾기). */
(function () {
  'use strict';

  var App = window.App;

  var DRAW_KEY = 'yua-draw-gallery-v1';        /* 그림 놀이(예전 yua-draw) 앨범 */
  var COLOR_KEY = 'kidsapp-color-gallery-v1';  /* 색칠하기 앨범(3단계에서 새로 생김) */
  var COLOR_MAX = 24;                          /* 색칠 작품은 최근 24개까지 */
  var filter = 'all';                          /* all | draw | color | fav */
  var sortMode = 'new';                        /* new | old | score */
  var viewing = null;
  var shownList = [];
  var slideTimer = null;

  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function isToday(ts) {
    if (!ts) return false;
    return todayKey(new Date(ts)) === todayKey();
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateLabel(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function readList(key) {
    try {
      var a = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function writeList(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch (e) { return false; }
  }

  /* ── 앨범 읽기 ─────────────────────────────────── */

  function drawEntries() {
    var out = [];
    readList(DRAW_KEY).forEach(function (it) {
      if (!it || !it.img) return;
      var free = !it.pct;
      out.push({
        type: 'draw', id: String(it.id || ''), emoji: it.emoji || '🎨',
        title: (it.word || '그림'), pct: free ? 0 : it.pct, free: free,
        duo: !!it.duo, stars: it.stars || 0, ts: it.ts || 0, img: it.img,
        fav: !!it.fav
      });
    });
    return out;
  }

  function colorEntries() {
    var out = [];
    readList(COLOR_KEY).forEach(function (it) {
      if (!it || !it.img) return;
      out.push({
        type: 'color', id: String(it.id || ''), emoji: it.emoji || '🖍️',
        title: (it.name || '색칠 작품'), pct: 0, free: false,
        stars: 0, ts: it.ts || 0, img: it.img, fav: !!it.fav
      });
    });
    return out;
  }

  function allEntries() {
    var list = drawEntries().concat(colorEntries());
    if (sortMode === 'old') list.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    else if (sortMode === 'score') list.sort(function (a, b) { return (b.pct || 0) - (a.pct || 0) || (b.ts || 0) - (a.ts || 0); });
    else list.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    return list;
  }

  function injectStyle() {
    if ($('exhibit-e-css')) return;
    var st = document.createElement('style');
    st.id = 'exhibit-e-css';
    var img = window.IMG_E || {};
    var css = [
      '.ex-sort-row{display:flex;gap:6px;margin:0 0 10px;flex-wrap:wrap;align-items:center;}',
      '.ex-sort-chip{font-family:Jua,sans-serif;font-size:.72rem;color:rgba(255,255,255,.85);background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:6px 11px;cursor:pointer;min-height:34px;}',
      '.ex-sort-chip.active{background:#FFD93D;color:#5a3e00;border-color:#FFD93D;}',
      '.ex-storage{margin-left:auto;font-family:Jua,sans-serif;font-size:.66rem;color:rgba(255,255,255,.6);}',
      '.ex-item img{height:calc(100% - 36px);}',
      '.ex-caption{position:absolute;left:0;right:0;bottom:0;height:36px;display:flex;flex-direction:column;justify-content:center;padding:2px 8px;background:rgba(255,255,255,.94);text-align:left;}',
      '.ex-caption b{font-family:Jua,sans-serif;font-weight:normal;font-size:.74rem;color:#3b2560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25;}',
      '.ex-caption span{font-size:.62rem;color:#8a7aa8;line-height:1.25;}',
      '.ex-fav{position:absolute;right:6px;top:6px;font-size:.95rem;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4));}',
      '.ex-kind{bottom:42px;}',
      '.exv-nav-row{display:flex;gap:6px;margin-bottom:8px;}',
      '.exv-nav-row .gbtn{flex:1;padding:8px 4px;font-size:.78rem;}'
    ];
    if (img.exhibit) css.push('#exhibit{background:linear-gradient(rgba(26,16,51,.62),rgba(43,35,80,.82)),url(' + img.exhibit + ') center/cover;}');
    st.textContent = css.join('\n');
    (document.head || document.body).appendChild(st);
  }

  function persistPrefs() {
    if (App && App.SD) {
      App.SD.exFilter = filter;
      App.SD.exSort = sortMode;
      App.writeSave();
    }
  }

  function counts() {
    var d = drawEntries().length, c = colorEntries().length;
    return { all: d + c, draw: d, color: c };
  }

  /* ── 색칠 작품 담기(art.js 가 부른다) ───────────── */

  function addColor(payload) {
    if (!payload || !payload.img) return null;
    var list = readList(COLOR_KEY);
    /* 같은 그림을 저장 버튼으로 반복해 담으면 앨범이 중복으로 찬다 */
    if (list.length && list[0].img === payload.img && list[0].name === (payload.name || '색칠 작품')) {
      return list[0].id;
    }
    var id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    list.unshift({
      id: id,
      name: payload.name || '색칠 작품',
      emoji: payload.emoji || '🖍️',
      img: payload.img,
      ts: Date.now()
    });
    if (list.length > COLOR_MAX) list = list.slice(0, COLOR_MAX);
    for (var i = 0; i < 4; i++) {
      if (writeList(COLOR_KEY, list)) { refreshCount(); return id; }
      if (list.length <= 1) return null;
      list = list.slice(0, Math.max(1, list.length - 4));   /* 저장 공간이 모자라면 오래된 것부터 */
    }
    return null;
  }

  /* ── 화면 ─────────────────────────────────────── */

  function itemBadge(it) {
    if (it.type === 'color') return '🖍️ 색칠';
    if (it.duo) return '🤝 같이';
    if (it.free) return '✏️ 자유';
    return it.pct + '%';
  }

  function buildItem(it) {
    var btn = document.createElement('button');
    btn.className = 'ex-item';
    btn.type = 'button';
    btn.setAttribute('aria-label', it.title + ' 크게 보기');

    var img = document.createElement('img');
    img.src = it.img;
    img.alt = it.title;
    img.loading = 'lazy';
    btn.appendChild(img);

    var badge = document.createElement('span');
    badge.className = 'ex-badge' + (it.type === 'color' ? ' color' : (it.duo ? ' duo' : (it.free ? ' free' : '')));
    badge.textContent = itemBadge(it);
    btn.appendChild(badge);

    var kind = document.createElement('span');
    kind.className = 'ex-kind';
    kind.textContent = it.emoji;
    btn.appendChild(kind);

    if (it.fav) {
      var fav = document.createElement('span');
      fav.className = 'ex-fav';
      fav.textContent = '⭐';
      btn.appendChild(fav);
    }
    var cap = document.createElement('span');
    cap.className = 'ex-caption';
    var d = it.ts ? new Date(it.ts) : null;
    var capTitle = document.createElement('b');
    capTitle.textContent = it.emoji + ' ' + it.title;
    var capSub = document.createElement('span');
    capSub.textContent = (d
      ? (isToday(it.ts) ? '오늘 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'
      : '') + (it.stars ? ' · ' + '★'.repeat(it.stars) : '');
    cap.appendChild(capTitle);
    cap.appendChild(capSub);
    btn.appendChild(cap);

    btn.addEventListener('click', function () { openView(it); });
    return btn;
  }

  function buildSortRow() {
    injectStyle();
    var grid = $('ex-grid');
    if (!grid || !grid.parentNode) return;
    /* 즐겨찾기 탭을 기존 탭 줄 끝에 붙인다 */
    var tabsBox = $('ex-tabs');
    if (tabsBox && !$('ex-tab-fav')) {
      var favTab = document.createElement('button');
      favTab.id = 'ex-tab-fav';
      favTab.className = 'ex-tab';
      favTab.setAttribute('data-filter', 'fav');
      favTab.innerHTML = '⭐ 즐겨찾기 <b id="ex-n-fav">0</b>';
      favTab.onclick = function () { setFilter('fav'); };
      tabsBox.appendChild(favTab);
    }
    var row = $('ex-sort-row');
    if (!row) {
      row = document.createElement('div');
      row.id = 'ex-sort-row';
      row.className = 'ex-sort-row';
      grid.parentNode.insertBefore(row, grid);
    }
    var sorts = [
      { id: 'new', label: '🆕 최신순' },
      { id: 'old', label: '📅 오래된순' },
      { id: 'score', label: '🏆 점수순' }
    ];
    row.innerHTML = '';
    sorts.forEach(function (so) {
      var b = document.createElement('button');
      b.className = 'ex-sort-chip' + (sortMode === so.id ? ' active' : '');
      b.textContent = so.label;
      b.onclick = function () {
        sortMode = so.id;
        persistPrefs();
        render();
      };
      row.appendChild(b);
    });
    var st = document.createElement('span');
    st.className = 'ex-storage';
    st.id = 'ex-storage';
    row.appendChild(st);
  }

  function render() {
    var grid = $('ex-grid');
    if (!grid) return;
    buildSortRow();
    var list = allEntries();
    var c = { all: list.length, draw: 0, color: 0, fav: 0 };
    list.forEach(function (it) { c[it.type]++; if (it.fav) c.fav++; });

    setText('ex-n-all', String(c.all));
    setText('ex-n-draw', String(c.draw));
    setText('ex-n-color', String(c.color));
    setText('ex-n-fav', String(c.fav));
    setText('ex-total', c.all + '개');
    setText('ex-count-chip', String(c.all));
    setText('ex-storage', '그림 최근 18개 · 색칠 최근 ' + COLOR_MAX + '개까지 보관돼요');

    var tabs = document.querySelectorAll('#ex-tabs .ex-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-filter') === filter);
    }

    var shown = filter === 'all' ? list
      : filter === 'fav' ? list.filter(function (it) { return it.fav; })
      : list.filter(function (it) { return it.type === filter; });
    shownList = shown;
    grid.innerHTML = '';
    if (!shown.length) {
      var empty = document.createElement('div');
      empty.className = 'ex-empty';
      empty.textContent = c.all
        ? (filter === 'draw' ? '🎨 그림 놀이 작품이 아직 없어요.\n그림을 그려 저장하면 여기에 모여요!'
          : filter === 'fav' ? '⭐ 즐겨찾기한 작품이 아직 없어요.\n작품을 크게 보고 ⭐를 눌러 봐요!'
          : '🖍️ 색칠 작품이 아직 없어요.\n색칠하고 💾 저장! 을 누르면 여기에 모여요!')
        : '아직 내 작품이 없어요.\n\n🎨 그림 놀이에서 그림을 그리거나\n🖍️ 색칠하기에서 저장하면\n한 앨범에 차곡차곡 모여요!';
      grid.appendChild(empty);
      return;
    }
    shown.forEach(function (it) { grid.appendChild(buildItem(it)); });
  }

  function open() {
    injectStyle();
    if (App && App.SD) {
      if (['all', 'draw', 'color', 'fav'].indexOf(App.SD.exFilter) >= 0) filter = App.SD.exFilter;
      if (['new', 'old', 'score'].indexOf(App.SD.exSort) >= 0) sortMode = App.SD.exSort;
    }
    render();
    note('');
    if (App) App.show('exhibit');
  }

  function close() { if (App) App.home(); }

  function setFilter(f) {
    filter = (f === 'draw' || f === 'color' || f === 'fav') ? f : 'all';
    persistPrefs();
    render();
  }

  var noteTid = null;
  function note(msg) {
    var n = $('ex-note');
    if (!n) return;
    n.textContent = msg || '';
    if (noteTid) clearTimeout(noteTid);
    if (msg) noteTid = setTimeout(function () { n.textContent = ''; }, 2200);
  }

  /* ── 크게 보기 ─────────────────────────────────── */

  function openView(it) {
    viewing = it;
    var card = $('exhibit-view').querySelector('.exv-card');
    if (card) card.classList.remove('shake');
    setText('exv-title', it.emoji + ' ' + it.title);
    var img = $('exv-img');
    if (img) { img.src = it.img; img.alt = it.title; }
    var meta = it.type === 'color'
      ? (dateLabel(it.ts) + ' · 색칠 작품')
      : (dateLabel(it.ts) + (it.duo ? ' · 🤝 둘이 같이 그린 그림' : (it.free ? ' · 자유 그림' : ' · 주제 일치율 ' + it.pct + '%')));
    setText('exv-meta', meta);
    cancelDelete();
    buildViewNav();
    var view = $('exhibit-view');
    if (view) view.classList.add('show');
  }

  function buildViewNav() {
    var actions = $('exv-actions');
    if (!actions || !actions.parentNode) return;
    var row = $('exv-nav');
    if (!row) {
      row = document.createElement('div');
      row.id = 'exv-nav';
      row.className = 'exv-nav-row';
      actions.parentNode.insertBefore(row, actions);
    }
    row.innerHTML = '';
    var mk = function (label, fn, cls) {
      var b = document.createElement('button');
      b.className = 'gbtn ' + (cls || 'gb');
      b.textContent = label;
      b.onclick = fn;
      row.appendChild(b);
      return b;
    };
    mk('◀ 이전', function () { stepView(-1); });
    mk(viewing && viewing.fav ? '⭐ 즐겨찾기 해제' : '☆ 즐겨찾기', toggleFav, 'go');
    mk(slideTimer ? '⏹ 자동 넘김 끄기' : '▶ 자동 넘김', toggleSlide, 'gg');
    mk('다음 ▶', function () { stepView(1); });
  }

  function stepView(dir) {
    if (!viewing || !shownList.length) return;
    var idx = -1;
    shownList.forEach(function (it, i) {
      if (it.type === viewing.type && it.id === viewing.id) idx = i;
    });
    if (idx < 0) idx = 0;
    var next = shownList[(idx + dir + shownList.length) % shownList.length];
    openView(next);
  }

  function toggleSlide() {
    if (slideTimer) {
      clearInterval(slideTimer);
      slideTimer = null;
    } else {
      slideTimer = setInterval(function () { stepView(1); }, 2600);
      note('▶ 작품을 자동으로 넘겨요');
    }
    buildViewNav();
  }

  function stopSlide() {
    if (slideTimer) { clearInterval(slideTimer); slideTimer = null; }
  }

  function toggleFav() {
    if (!viewing || !viewing.id) return;
    var key = viewing.type === 'draw' ? DRAW_KEY : COLOR_KEY;
    var list = readList(key);
    var found = false;
    list.forEach(function (x) {
      if (String(x.id) === viewing.id) { x.fav = !x.fav; found = true; viewing.fav = !!x.fav; }
    });
    if (found && writeList(key, list)) {
      note(viewing.fav ? '⭐ 즐겨찾기에 넣었어요!' : '즐겨찾기를 해제했어요.');
      buildViewNav();
      render();
    }
  }

  function closeView() {
    viewing = null;
    stopSlide();
    var view = $('exhibit-view');
    if (view) view.classList.remove('show');
  }

  function askDelete() {
    if (!viewing) return;
    var c = $('exv-confirm');
    if (c) c.classList.add('show');
    var a = $('exv-actions');
    if (a) a.style.display = 'none';
  }
  function cancelDelete() {
    var c = $('exv-confirm');
    if (c) c.classList.remove('show');
    var a = $('exv-actions');
    if (a) a.style.display = '';
  }

  function doDelete() {
    if (!viewing) return;
    var it = viewing;
    if (!it.id) { note('이 작품은 지울 수 없어요.'); return; }
    var ok = false;
    if (it.type === 'draw') {
      var dl = readList(DRAW_KEY).filter(function (x) { return String(x.id) !== it.id; });
      ok = writeList(DRAW_KEY, dl);
    } else {
      var cl = readList(COLOR_KEY).filter(function (x) { return String(x.id) !== it.id; });
      ok = writeList(COLOR_KEY, cl);
    }
    stopSlide();
    closeView();
    render();
    note(ok ? '🗑️ 작품을 지웠어요.' : '😢 지우지 못했어요. 잠시 뒤 다시 해 주세요.');
  }

  /* ── PNG 저장 ─────────────────────────────────── */

  function fileName(it) {
    var d = new Date(it.ts || Date.now());
    var stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
    var safe = String(it.title || '작품').replace(/[\\/:*?"<>|]/g, '').slice(0, 20);
    return '유아작품-' + safe + '-' + stamp + '.png';
  }

  function savePng() {
    if (!viewing || !viewing.img) return;
    var it = viewing;
    try {
      var head = it.img.slice(0, it.img.indexOf(','));
      var mime = (head.match(/:(.*?);/) || [])[1] || 'image/png';
      var bin = atob(it.img.slice(it.img.indexOf(',') + 1));
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: mime }));
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName(it).replace(/\.png$/, mime === 'image/png' ? '.png' : '.jpg');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      note('💾 ' + (it.title || '작품') + ' 이미지를 저장했어요.');
    } catch (e) {
      try {
        var b = document.createElement('a');
        b.href = it.img;
        b.download = fileName(it);
        document.body.appendChild(b);
        b.click();
        b.remove();
        note('💾 이미지를 저장했어요.');
      } catch (e2) {
        note('😢 저장하지 못했어요.');
      }
    }
  }

  /* ── 홈 카드 숫자 ─────────────────────────────── */

  function refreshCount() {
    var c = counts();
    setText('ex-count-chip', String(c.all));
    setText('ex-total', c.all + '개');
    setText('ex-n-all', String(c.all));
    setText('ex-n-draw', String(c.draw));
    setText('ex-n-color', String(c.color));
  }

  function refresh() {
    refreshCount();
    var screen = $('exhibit');
    if (screen && screen.classList.contains('active')) render();
  }

  /* ── 시작 ─────────────────────────────────────── */

  refreshCount();

  window.Exhibit = {
    open: open,
    close: close,
    filter: setFilter,
    render: render,
    refresh: refresh,
    refreshCount: refreshCount,
    addColor: addColor,
    view: openView,
    closeView: closeView,
    askDelete: askDelete,
    cancelDelete: cancelDelete,
    doDelete: doDelete,
    savePng: savePng,
    todayCount: function () {
      var n = 0;
      allEntries().forEach(function (it) { if (isToday(it.ts)) n++; });
      return n;
    },
    _qa: function () {
      var c = counts();
      var list = allEntries();
      return {
        total: c.all, draw: c.draw, color: c.color, filter: filter, sort: sortMode,
        fav: allEntries().filter(function (it) { return it.fav; }).length,
        today: window.Exhibit.todayCount(), viewing: viewing ? (viewing.type + ':' + viewing.id) : null,
        first: list.length ? { type: list[0].type, title: list[0].title, ts: list[0].ts } : null,
        keys: { draw: DRAW_KEY, color: COLOR_KEY }
      };
    }
  };
})();
