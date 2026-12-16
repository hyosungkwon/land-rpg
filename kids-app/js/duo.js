/* kids-app/js/duo.js — 🤝 둘이 같이하기 (아빠랑 2인 같이하기 모드)
   폰 하나로 유아(1P · 분홍)와 아빠(2P · 파랑)가 함께 노는 3가지 놀이.
     ① 🃏 기억력 턴제 대결 — 번갈아 카드를 뒤집어 짝 맞추기, 맞추면 한 번 더!
     ② ⚡ 마주 보고 덧셈 대결 — 위쪽(아빠)은 180도 돌려 놓은 스플릿 화면, 먼저 정답!
     ③ 🎨 둘이 이어 그리기 — 번갈아 릴레이로 이어 그려 🖼️ 전시관에 저장(자동 저장·이어하기)
   세 놀이 모두 난이도 3단계(쉬움 5~6살 / 보통 7살 / 도전 8~10살), 선택은 놀이별로 저장한다.
   히어로 그림·카드 뒷면은 생성 일러스트(js/img-duo.js)를 필요할 때 불러온다.
   승패로 기분 상하지 않게 결과는 늘 둘 다 칭찬하고, 끝나면 App.earnReward 로 스티커·경험치를 준다.
   저장: kidsapp4 기존 필드는 그대로 두고 duoMemDiff·duoAddDiff·duoDrawDiff 만 더한다. */
(function () {
  'use strict';

  var App = window.App, SD = App.SD, U = window.Util;
  var $ = function (id) { return document.getElementById(id); };
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }
  function show(id, d) { var e = $(id); if (e) e.style.display = d; }

  var NAMES = ['유아', '아빠'];
  var TAGS = ['1P', '2P'];
  var COLORS = ['#FF6B9D', '#42A5F5'];        /* 1P 분홍 · 2P 파랑 */
  var SIDE_ID = ['b', 't'];                   /* 0=아래(유아) · 1=위(아빠) */

  ['duoMem', 'duoAdd', 'duoDraw'].forEach(function (k) { if (typeof SD[k] !== 'number') SD[k] = 0; });

  function duoTotal() { return (SD.duoMem || 0) + (SD.duoAdd || 0) + (SD.duoDraw || 0); }

  var DIFF_LABEL = {
    easy:   { label: '쉬움', age: '5~6살',  icon: '🌿' },
    normal: { label: '보통', age: '7살',    icon: '🌊' },
    hard:   { label: '도전', age: '8~10살', icon: '🔥' }
  };
  function savedDiff(key) {
    return (SD[key] && DIFF_LABEL[SD[key]]) ? SD[key] : 'normal';
  }

  /* 난이도 선택 UI 스타일 (공통 style.css 를 건드리지 않고 주입) */
  (function injectStyle() {
    if (document.getElementById('duo-d-style')) return;
    var st = document.createElement('style');
    st.id = 'duo-d-style';
    st.textContent =
      '.duo-diff-row{display:flex;gap:7px;justify-content:center;flex-wrap:wrap;}' +
      '.duo-diff-btn{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);' +
      'color:#fff;border-radius:14px;padding:8px 13px;font-size:.86rem;cursor:pointer;line-height:1.25;min-height:52px;}' +
      '.duo-diff-btn small{display:block;font-size:.6rem;opacity:.78;}' +
      '.duo-diff-btn.on{background:linear-gradient(135deg,#FFD93D,#FF9800);color:#5a3e00;border-color:#fff;}' +
      '.duo-diff-desc{font-family:Jua,sans-serif;font-size:.68rem;color:rgba(255,255,255,.65);text-align:center;}' +
      '.duo-hero-img{width:100%;border-radius:18px;max-height:190px;object-fit:cover;' +
      'box-shadow:0 6px 20px rgba(0,0,0,.35);display:block;}' +
      '.duo-intro-img{width:170px;height:104px;object-fit:cover;border-radius:16px;' +
      'box-shadow:0 6px 18px rgba(0,0,0,.35);}';
    document.head.appendChild(st);
  })();

  /* 난이도 선택 줄을 만든다. defs: {easy:{desc},...}, cur: 현재 키, onPick(key) */
  function diffSelector(defs, cur, onPick) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:5px;align-items:center;';
    var row = document.createElement('div');
    row.className = 'duo-diff-row';
    Object.keys(DIFF_LABEL).forEach(function (key) {
      var d = DIFF_LABEL[key];
      var b = document.createElement('button');
      b.className = 'duo-diff-btn' + (key === cur ? ' on' : '');
      b.innerHTML = d.icon + ' ' + d.label + '<small>' + d.age + '</small>';
      b.onclick = function () { onPick(key); };
      row.appendChild(b);
    });
    wrap.appendChild(row);
    var desc = document.createElement('div');
    desc.className = 'duo-diff-desc';
    desc.textContent = DIFF_LABEL[cur].label + ' · ' + defs[cur].desc;
    wrap.appendChild(desc);
    return wrap;
  }

  /* ── 히어로 그림 · 카드 뒷면 (생성 일러스트) ── */
  var imgLoading = null;
  function ensureDuoImg(cb) {
    if (window.DUO_IMG) { paintHero(); if (cb) cb(true); return; }
    if (imgLoading) { if (cb) imgLoading.push(cb); return; }
    imgLoading = cb ? [cb] : [];
    var s = document.createElement('script');
    s.src = 'js/img-duo.js';
    s.onload = function () {
      paintHero();
      var q = imgLoading; imgLoading = null;
      q.forEach(function (f) { f(true); });
    };
    s.onerror = function () { var q = imgLoading; imgLoading = null; q.forEach(function (f) { f(false); }); };
    document.head.appendChild(s);
  }
  function paintHero() {
    if (!window.DUO_IMG) return;
    var body = document.querySelector('.duo-body');
    if (body && !$('duo-hero-img')) {
      var img = document.createElement('img');
      img.id = 'duo-hero-img';
      img.className = 'duo-hero-img';
      img.src = window.DUO_IMG.hero;
      img.alt = '아빠와 딸이 카드 놀이를 하는 그림';
      if (body.children[1]) body.insertBefore(img, body.children[1]);
      else body.appendChild(img);
    }
    ['dm-intro', 'da-intro', 'dd-intro'].forEach(function (id) {
      var intro = $(id);
      if (!intro) return;
      var em = intro.querySelector('.dm-intro-em, .da-intro-em, .dd-intro-em');
      if (em && !em.querySelector('img')) {
        em.innerHTML = '';
        var im = document.createElement('img');
        im.className = 'duo-intro-img';
        im.src = window.DUO_IMG.hero;
        im.alt = '';
        em.appendChild(im);
      }
    });
    if (window.DUO_IMG.cardBack && !$('duo-cardback-style')) {
      var st = document.createElement('style');
      st.id = 'duo-cardback-style';
      st.textContent = '.dm-card .mem-back{background-image:url(' + window.DUO_IMG.cardBack + ');' +
        'background-size:cover;background-position:center;color:transparent;}';
      document.head.appendChild(st);
    }
  }

  /* ══════════════════ 🤝 허브 ══════════════════ */

  function renderHub() {
    setText('duo-count', '지금까지 같이 놀기 ' + duoTotal() + '판 · 🃏 ' + (SD.duoMem || 0) +
      ' · ⚡ ' + (SD.duoAdd || 0) + ' · 🎨 ' + (SD.duoDraw || 0));
  }

  function openHub() {
    App.show('duo');
    renderHub();
    ensureDuoImg();
  }

  function stopAll() {
    stopDA(true);
    DA.started = false;
    ddStopTimer();
    if (DD.started) ddAutosave();
    DD.started = false;
    DM.lock = false;
    DM.started = false;
    DM.token++;
  }

  function toHub() { stopAll(); openHub(); }
  function backHome() { stopAll(); App.home(); }

  /* ══════════════════ ① 🃏 기억력 턴제 대결 ══════════════════ */

  var DM_THEMES = [
    { id: 'animal', name: '동물', list: ['🐱', '🐶', '🐸', '🦊', '🐼', '🦁', '🐮', '🐧'] },
    { id: 'fruit', name: '과일', list: ['🍎', '🍌', '🍇', '🍓', '🍊', '🍉', '🍋', '🍑'] },
    { id: 'car', name: '탈것', list: ['🚗', '🚌', '🚂', '✈️', '🚢', '🚲', '🚀', '🚁'] },
    { id: 'food', name: '음식', list: ['🍕', '🍔', '🌭', '🍟', '🍦', '🍩', '🍰', '🍿'] }
  ];
  var DM_COLS = 4;
  var DM_DIFFS = {
    easy:   { pairs: 4, peek: 2200, flipBack: 1400, desc: '4쌍(8장) · 처음에 카드 미리 보기' },
    normal: { pairs: 6, peek: 0,    flipBack: 1000, desc: '6쌍(12장)' },
    hard:   { pairs: 8, peek: 0,    flipBack: 650,  desc: '8쌍(16장) · 빨리 뒤집혀요' }
  };
  var dmDiff = savedDiff('duoMemDiff');

  var DM = {
    cards: [], open: [], lock: false, turn: 0, score: [0, 0],
    pairs: 6, matched: 0, theme: 0, started: false, done: false, token: 0
  };

  function dmIntro() {
    DM.started = false;
    DM.done = false;
    DM.token++;
    show('dm-intro', 'flex');
    show('dm-game', 'none');
    show('dm-result', 'none');
    ensureDuoImg();
    var intro = $('dm-intro');
    var old = $('dm-diff-box');
    if (old) old.remove();
    var box = diffSelector(DM_DIFFS, dmDiff, function (key) {
      dmDiff = key;
      SD.duoMemDiff = key;
      App.writeSave();
      dmIntro();
    });
    box.id = 'dm-diff-box';
    var themes = $('dm-themes');
    if (intro && themes) intro.insertBefore(box, themes);
    else if (intro) intro.appendChild(box);
    dmThemes();
  }

  function dmThemes() {
    var box = $('dm-themes');
    if (!box) return;
    box.innerHTML = '';
    DM_THEMES.forEach(function (t, i) {
      var b = document.createElement('button');
      b.className = 'gbtn ' + (i === DM.theme ? 'gp' : 'gb');
      b.style.padding = '7px 15px';
      b.style.fontSize = '.82rem';
      b.textContent = (i === DM.theme ? '✅ ' : '') + t.name;
      b.onclick = function () { DM.theme = i; dmThemes(); };
      box.appendChild(b);
    });
  }

  function dmStart() {
    var def = DM_DIFFS[dmDiff];
    DM.pairs = def.pairs;
    DM.matched = 0;
    DM.score = [0, 0];
    DM.open = [];
    DM.turn = 0;
    DM.lock = false;
    DM.done = false;
    DM.started = true;
    DM.token++;
    var token = DM.token;

    var pool = U.shuffle(DM_THEMES[DM.theme].list.slice()).slice(0, DM.pairs);
    DM.cards = U.shuffle(pool.concat(pool));

    show('dm-intro', 'none');
    show('dm-result', 'none');
    show('dm-game', 'flex');
    dmBuild();
    dmScores();
    if (def.peek > 0) {
      /* 쉬움: 시작 전에 카드를 잠깐 보여 준다 */
      DM.lock = true;
      DM.cards.forEach(function (_, i) {
        var c = dmCardEl(i);
        if (c) c.classList.add('flipped');
      });
      dmStatus('👀 카드를 잘 봐요! 곧 뒤집혀요');
      setTimeout(function () {
        if (token !== DM.token || !DM.started) return;
        DM.cards.forEach(function (_, i) {
          var c = dmCardEl(i);
          if (c && !c.classList.contains('matched')) c.classList.remove('flipped');
        });
        DM.lock = false;
        dmStatus(NAMES[0] + '부터 시작! 카드를 두 장 뒤집어요 🃏');
      }, def.peek);
    } else {
      dmStatus(NAMES[0] + '부터 시작! 카드를 두 장 뒤집어요 🃏');
    }
  }

  function dmBuild() {
    var grid = $('dm-grid');
    if (!grid) return;
    var cols = DM_COLS, gap = 8;
    var vw = Math.min(window.innerWidth || 390, 440);
    var rows = Math.ceil(DM.cards.length / cols);
    var sz = Math.floor((vw - 26 - (cols - 1) * gap) / cols);
    /* 도전 16장(4줄)도 점수판·버튼까지 한 화면에 들어가게 */
    var byH = Math.floor(((window.innerHeight || 844) - 270 - (rows - 1) * gap) / rows);
    sz = Math.max(48, Math.min(sz, byH, 86));
    grid.style.gridTemplateColumns = 'repeat(' + cols + ',' + sz + 'px)';
    grid.style.gap = gap + 'px';
    grid.innerHTML = '';
    DM.cards.forEach(function (em, i) {
      var c = document.createElement('div');
      c.className = 'mem-card dm-card';
      c.dataset.i = String(i);
      c.style.width = sz + 'px';
      c.style.height = sz + 'px';
      c.innerHTML = '<div class="mem-inner"><div class="mem-face mem-back">?</div>' +
        '<div class="mem-face mem-front" style="font-size:' + Math.round(sz * 0.5) + 'px">' + em + '</div></div>';
      c.onclick = function () { dmFlip(i); };
      grid.appendChild(c);
    });
  }

  function dmCardEl(i) { return document.querySelector('#dm-grid .mem-card[data-i="' + i + '"]'); }

  function dmFlip(i) {
    if (!DM.started || DM.done || DM.lock) return;
    var card = dmCardEl(i);
    if (!card || card.classList.contains('matched') || DM.open.indexOf(i) >= 0) return;
    card.classList.add('flipped');
    DM.open.push(i);
    U.beep('ok');
    if (DM.open.length < 2) {
      dmStatus(NAMES[DM.turn] + ' 차례 · 한 장 더! 🃏');
      return;
    }
    var a = DM.open[0], b = DM.open[1];
    if (DM.cards[a] === DM.cards[b]) {
      DM.matched++;
      DM.score[DM.turn]++;
      DM.open = [];
      var ca = dmCardEl(a), cb = dmCardEl(b);
      if (ca) ca.classList.add('matched');
      if (cb) cb.classList.add('matched');
      U.beep('combo');
      dmScores();
      dmStatus('짝! ' + NAMES[DM.turn] + ' +1점 · 한 번 더! 🎉', 'good');
      if (DM.matched >= DM.pairs) dmFinish();
      return;
    }
    DM.lock = true;
    var wa = dmCardEl(a), wb = dmCardEl(b);
    var token = DM.token;
    setTimeout(function () {
      if (token !== DM.token || !DM.started) return;
      if (wa) wa.classList.remove('flipped');
      if (wb) wb.classList.remove('flipped');
      DM.open = [];
      DM.lock = false;
      DM.turn = 1 - DM.turn;
      dmScores();
      dmStatus('아쉬워요! 이제 ' + NAMES[DM.turn] + ' 차례 👐');
    }, DM_DIFFS[dmDiff].flipBack);
  }

  function dmScores() {
    setText('dm-sc-0', String(DM.score[0]));
    setText('dm-sc-1', String(DM.score[1]));
    var p0 = $('dm-p0'), p1 = $('dm-p1');
    if (p0) p0.classList.toggle('active', DM.started && !DM.done && DM.turn === 0);
    if (p1) p1.classList.toggle('active', DM.started && !DM.done && DM.turn === 1);
  }

  function dmStatus(msg, kind) {
    var e = $('dm-status');
    if (!e) return;
    e.textContent = msg;
    e.className = 'dm-status' + (kind ? ' ' + kind : '');
  }

  function dmFinish() {
    DM.done = true;
    DM.started = false;
    DM.lock = false;
    SD.duoMem = (SD.duoMem || 0) + 1;
    App.writeSave();
    if (window.Mission) window.Mission.add('memory');

    var s = DM.score;
    var em, title, sub;
    if (s[0] === s[1]) {
      em = '🤝'; title = '무승부! 둘이 똑같아요';
      sub = '둘 다 똑같이 잘했어요! 오늘은 진짜 짝꿍이네요 ✨';
    } else if (s[0] > s[1]) {
      em = '🎉'; title = '유아 승리!';
      sub = '유아는 기억력이 반짝반짝! · 아빠도 끝까지 같이해 줘서 고마워요 💙';
    } else {
      em = '🎉'; title = '아빠 승리!';
      sub = '아빠는 기억력 왕! · 유아도 끝까지 최선을 다했어요 💗';
    }
    setText('dm-r-em', em);
    setText('dm-r-title', title);
    setText('dm-r-score', '유아 ' + s[0] + ' : ' + s[1] + ' 아빠');
    setText('dm-r-sub', sub);
    show('dm-game', 'none');
    show('dm-result', 'flex');
    dmScores();
    renderHub();
    U.doConfetti();
    U.beep('win');
    setTimeout(function () {
      App.earnReward('🤝', '같이 기억력 대결! 유아 ' + s[0] + ' : ' + s[1] + ' 아빠 · 둘 다 최고!');
    }, 420);
  }

  /* ══════════════════ ② ⚡ 마주 보고 덧셈 대결 ══════════════════ */

  /* 아빠 핸디캡: 쉬움 0.9초 · 보통 0.6초 · 도전 0.3초만 참는다 */
  var DA_DIFFS = {
    easy:   { total: 5,  handicap: 900, limit: 10000, retry: true,  desc: '5문제 · 합 10 이하 · 틀려도 다시 골라요 · 아빠 0.9초 참기' },
    normal: { total: 7,  handicap: 600, limit: 8000,  retry: false, desc: '7문제 · 합 20 이하(받아올림) · 아빠 0.6초 참기' },
    hard:   { total: 10, handicap: 300, limit: 6000,  retry: false, desc: '10문제 · 두 자리 덧셈·뺄셈 · 아빠 0.3초 참기' }
  };
  var daDiff = savedDiff('duoAddDiff');
  function daDef() { return DA_DIFFS[daDiff]; }

  var DA = {
    total: 5, round: 0, a: 0, b: 0, ans: 0, op: '+', order: [[], []], score: [0, 0],
    locked: [false, false], roundDone: false, started: false, done: false,
    tid: null, left: 0, nextTimer: null, handicapTimer: null, token: 0
  };

  function daIntro() {
    stopDA(true);
    DA.started = false;
    DA.done = false;
    show('da-intro', 'flex');
    show('da-game', 'none');
    show('da-result', 'none');
    ensureDuoImg();
    var intro = $('da-intro');
    if (!intro) return;
    var desc = intro.querySelector('.da-intro-d');
    if (desc) {
      desc.innerHTML = '위쪽은 아빠 자리(글자가 180도 돌아가요). 같은 문제가 동시에 뜨고, ' +
        '<b>먼저 정답을 누른 쪽이 +1점!</b> 아빠는 ' + (daDef().handicap / 1000) + '초만 참아요 🙌';
    }
    var oldRow = intro.querySelector('.da-intro-row');
    if (oldRow) oldRow.style.display = 'none';
    var old = $('da-diff-box');
    if (old) old.remove();
    var box = diffSelector(DA_DIFFS, daDiff, function (key) {
      daDiff = key;
      SD.duoAddDiff = key;
      App.writeSave();
      daIntro();
    });
    box.id = 'da-diff-box';
    intro.appendChild(box);
    var startBtn = document.createElement('button');
    startBtn.className = 'gbtn gpk';
    startBtn.style.cssText = 'padding:13px 30px;font-size:1rem;';
    startBtn.textContent = '시작! ⚡ ' + DIFF_LABEL[daDiff].label + ' ' + daDef().total + '문제';
    startBtn.onclick = function () { daStart(daDiff); };
    box.appendChild(startBtn);
  }

  /* arg: 'easy'|'normal'|'hard' 또는 예전 버튼의 5/7/10 */
  function daStart(arg) {
    var key = DIFF_LABEL[arg] ? arg : arg === 7 ? 'normal' : arg === 10 ? 'hard' : arg === 5 ? 'easy' : daDiff;
    daDiff = key;
    SD.duoAddDiff = key;
    App.writeSave();
    stopDA(true);
    DA.token++;
    DA.total = daDef().total;
    DA.round = 0;
    DA.score = [0, 0];
    DA.locked = [false, false];
    DA.roundDone = false;
    DA.done = false;
    DA.started = true;
    show('da-intro', 'none');
    show('da-result', 'none');
    show('da-game', 'flex');
    daScores();
    daNext();
  }

  function daScores() {
    setText('da-sc-b', String(DA.score[0]));
    setText('da-sc-t', String(DA.score[1]));
    setText('da-mid-0', String(DA.score[0]));
    setText('da-mid-1', String(DA.score[1]));
  }

  function daFb(side, msg, kind) {
    var e = $('da-fb-' + SIDE_ID[side]);
    if (!e) return;
    e.textContent = msg || '';
    e.className = 'da-fb' + (kind ? ' ' + kind : '');
  }

  function daLockSide(side, on) {
    DA.locked[side] = !!on;
    var box = $('da-ch-' + SIDE_ID[side]);
    if (box) box.classList.toggle('wait', !!on);
  }

  function daRenderChoices(side) {
    var box = $('da-ch-' + SIDE_ID[side]);
    if (!box) return;
    box.innerHTML = '';
    DA.order[side].forEach(function (v) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'da-choice';
      btn.textContent = String(v);
      btn.onclick = function () { daAnswer(side, v, btn); };
      box.appendChild(btn);
    });
  }

  function daNext() {
    if (!DA.started) return;
    if (DA.round >= DA.total) { daFinish(); return; }
    DA.round++;
    DA.roundDone = false;
    setText('da-round', '문제 ' + DA.round + ' / ' + DA.total);

    if (daDiff === 'easy') {
      DA.op = '+';
      DA.a = 1 + U.randInt(5);
      DA.b = 1 + U.randInt(Math.max(1, 10 - DA.a));
      DA.ans = DA.a + DA.b;
    } else if (daDiff === 'normal') {
      DA.op = '+';
      DA.a = 3 + U.randInt(10);                       /* 3~12, 받아올림 포함 합 20 이하 */
      DA.b = 3 + U.randInt(Math.max(1, 20 - DA.a - 2));
      DA.ans = DA.a + DA.b;
    } else if (Math.random() < 0.5) {
      DA.op = '+';
      DA.a = 11 + U.randInt(29);                      /* 두 자리 덧셈, 합 70 이하 */
      DA.b = 11 + U.randInt(Math.max(1, 70 - DA.a - 10));
      DA.ans = DA.a + DA.b;
    } else {
      DA.op = '−';
      DA.a = 21 + U.randInt(49);                      /* 두 자리 뺄셈 */
      DA.b = 11 + U.randInt(Math.max(1, DA.a - 15));
      DA.ans = DA.a - DA.b;
    }

    var offsets = daDiff === 'hard' ? [1, -1, 2, -2, 10, -10] : [1, -1, 2, -2, 3, -3];
    U.shuffle(offsets);
    var wrongs = [];
    offsets.forEach(function (off) {
      var d = DA.ans + off;
      if (wrongs.length < 3 && d >= 0 && wrongs.indexOf(d) < 0) wrongs.push(d);
    });
    var guard = 0;
    while (wrongs.length < 3 && guard++ < 90) {
      var d2 = DA.ans + guard + 1;
      if (wrongs.indexOf(d2) < 0) wrongs.push(d2);
    }
    DA.order = [U.shuffle([DA.ans].concat(wrongs)), U.shuffle([DA.ans].concat(wrongs))];

    var q = DA.a + ' ' + DA.op + ' ' + DA.b + ' = ?';
    setText('da-q-b', q);
    setText('da-q-t', q);
    daRenderChoices(0);
    daRenderChoices(1);
    daScores();

    daLockSide(0, false);
    daLockSide(1, true);
    daFb(0, '먼저 눌러요! ⚡', '');
    daFb(1, '🙌 아빠는 ' + (daDef().handicap / 1000) + '초만 참아요', '');

    DA.left = daDef().limit;
    daPaintTime();

    clearTimeout(DA.handicapTimer);
    var token = DA.token, round = DA.round;
    DA.handicapTimer = setTimeout(function () {
      if (token !== DA.token || round !== DA.round || DA.roundDone || !DA.started) return;
      daLockSide(1, false);
      daFb(1, '이제 눌러요! ⚡', '');
    }, daDef().handicap);

    clearInterval(DA.tid);
    DA.tid = setInterval(function () {
      DA.left -= 100;
      daPaintTime();
      if (DA.left <= 0) { clearInterval(DA.tid); DA.tid = null; daTimeout(); }
    }, 100);
  }

  function daPaintTime() {
    var f = $('da-timefill');
    if (!f) return;
    var pct = Math.max(0, Math.min(100, DA.left / daDef().limit * 100));
    f.style.width = pct + '%';
    f.style.background = pct > 50 ? 'linear-gradient(90deg,#FFD93D,#FF9800)'
      : pct > 20 ? 'linear-gradient(90deg,#FF9800,#f44336)'
        : 'linear-gradient(90deg,#f44336,#b71c1c)';
  }

  function daReveal() {
    ['b', 't'].forEach(function (k) {
      var box = $('da-ch-' + k);
      if (!box) return;
      var bs = box.querySelectorAll('.da-choice');
      for (var i = 0; i < bs.length; i++) {
        if (parseInt(bs[i].textContent, 10) === DA.ans) bs[i].classList.add('correct');
      }
    });
  }

  function daScheduleNext(ms) {
    clearTimeout(DA.nextTimer);
    var token = DA.token;
    DA.nextTimer = setTimeout(function () {
      if (token === DA.token && DA.started) daNext();
    }, ms);
  }

  function daAnswer(side, v, btn) {
    if (!DA.started || DA.done || DA.roundDone || DA.locked[side]) return;
    if (btn && btn.classList.contains('wrong')) return;
    if (v === DA.ans) {
      DA.roundDone = true;
      stopDA();
      DA.score[side]++;
      daLockSide(0, true);
      daLockSide(1, true);
      if (btn) btn.classList.add('correct');
      var other = 1 - side;
      daFb(side, '🎉 정답! +1점', 'good');
      daFb(other, '😮 아차! 다음엔 잡아요', 'bad');
      daScores();
      U.beep('combo');
      if (window.Mission) window.Mission.add('math');
      daScheduleNext(1300);
      return;
    }
    if (btn) btn.classList.add('wrong');
    U.beep('ng');
    if (daDef().retry) {
      /* 쉬움: 틀린 보기만 지우고 다시 고를 수 있다 */
      daFb(side, '괜찮아요! 다른 답을 골라봐요 💪', 'bad');
      return;
    }
    DA.locked[side] = true;
    var box = $('da-ch-' + SIDE_ID[side]);
    if (box) box.classList.add('wait');
    daFb(side, '아쉬워요! 이번 문제는 상대 차례예요', 'bad');
    if (DA.locked[0] && DA.locked[1]) {
      /* 둘 다 틀리면 제한 시간까지 기다리지 않고 바로 다음 문제로 */
      DA.roundDone = true;
      stopDA();
      daReveal();
      daFb(0, '둘 다 아쉬워요! 정답은 ' + DA.ans, 'bad');
      daFb(1, '둘 다 아쉬워요! 정답은 ' + DA.ans, 'bad');
      daScheduleNext(1400);
    }
  }

  function daTimeout() {
    if (DA.roundDone || !DA.started || DA.done) return;
    DA.roundDone = true;
    daLockSide(0, true);
    daLockSide(1, true);
    daReveal();
    daFb(0, '⏰ 아쉬워요! 정답은 ' + DA.ans, 'bad');
    daFb(1, '⏰ 아쉬워요! 정답은 ' + DA.ans, 'bad');
    U.beep('ng');
    daScheduleNext(1500);
  }

  function daFinish() {
    stopDA(true);
    DA.started = false;
    DA.done = true;
    SD.duoAdd = (SD.duoAdd || 0) + 1;
    App.writeSave();

    var s = DA.score;
    var em, title, sub;
    if (s[0] === s[1]) {
      em = '🤝'; title = '무승부! 둘이 똑같아요';
      sub = '둘 다 똑같이 빨랐어요! 오늘은 진짜 짝꿍이네요 ✨';
    } else if (s[0] > s[1]) {
      em = '🎉'; title = '유아 승리!';
      sub = '유아는 손가락이 번개 같아요! · 아빠도 끝까지 같이해 줘서 고마워요 💙';
    } else {
      em = '🎉'; title = '아빠 승리!';
      sub = '아빠는 ' + (daDef().handicap / 1000) + '초 참고도 빨랐어요! · 유아도 끝까지 씩씩하게 했어요 💗';
    }
    setText('da-r-em', em);
    setText('da-r-title', title + ' (' + DIFF_LABEL[daDiff].label + ')');
    setText('da-r-score', '유아 ' + s[0] + ' : ' + s[1] + ' 아빠');
    setText('da-r-sub', sub);
    show('da-game', 'none');
    show('da-result', 'flex');
    /* 결과 버튼을 현재 난이도 기준으로 다시 연결 */
    var rbtns = $('da-result') ? $('da-result').querySelectorAll('button') : [];
    if (rbtns[0]) {
      rbtns[0].textContent = '🔁 한 번 더 (' + DIFF_LABEL[daDiff].label + ')';
      rbtns[0].onclick = function () { daStart(daDiff); };
    }
    if (rbtns[1]) {
      rbtns[1].textContent = '🎚 난이도 바꾸기';
      rbtns[1].onclick = function () { daIntro(); };
    }
    if (rbtns[2]) rbtns[2].onclick = function () { backHome(); };
    renderHub();
    U.doConfetti();
    U.beep('win');
    setTimeout(function () {
      App.earnReward('⚡', '마주 보고 덧셈 대결! 유아 ' + s[0] + ' : ' + s[1] + ' 아빠 · 둘 다 최고!');
    }, 420);
  }

  function stopDA(clearPending) {
    clearInterval(DA.tid);
    DA.tid = null;
    clearTimeout(DA.handicapTimer);
    DA.handicapTimer = null;
    if (clearPending) {
      clearTimeout(DA.nextTimer);
      DA.nextTimer = null;
      DA.token++;
    }
  }

  /* ══════════════════ ③ 🎨 둘이 이어 그리기 ══════════════════ */

  var DD_TOPICS = [
    { em: '🐉', word: '공룡' }, { em: '👨‍👧', word: '우리 가족' }, { em: '🌈', word: '무지개' },
    { em: '🍰', word: '케이크' }, { em: '🚀', word: '로켓' }, { em: '🐙', word: '문어' },
    { em: '🏰', word: '성' }, { em: '🌻', word: '해바라기' }, { em: '🐟', word: '물고기' },
    { em: '🛰️', word: '우주 정거장', hard: true }, { em: '🎡', word: '관람차', hard: true },
    { em: '🏴‍☠️', word: '해적선', hard: true }, { em: '🤖', word: '로봇', hard: true },
    { em: '🌉', word: '무지개 다리', hard: true }, { em: '⛄', word: '눈사람 가족', hard: true }
  ];
  var DD_SIZES = [5, 10, 18];
  var DD_DIFFS = {
    easy:   { sec: 15, strokes: 7, desc: '15초씩 또는 7획씩 · 쉬운 주제' },
    normal: { sec: 10, strokes: 5, desc: '10초씩 또는 5획씩' },
    hard:   { sec: 6,  strokes: 3, desc: '6초씩 또는 3획씩 · 어려운 주제도 나와요' }
  };
  var ddDiff = savedDiff('duoDrawDiff');
  function ddDef() { return DD_DIFFS[ddDiff]; }
  function ddTopicPool() {
    if (ddDiff === 'easy') return DD_TOPICS.slice(0, 6);
    if (ddDiff === 'hard') return DD_TOPICS;
    return DD_TOPICS.filter(function (t) { return !t.hard; });
  }
  var DRAW_KEY = 'yua-draw-gallery-v1';   /* 그림 놀이·전시관과 같은 앨범 */
  var DD_SAVE_KEY = 'kids-duo-draw-autosave-v1';

  var DD = {
    topic: 0, turn: 0, mode: 'time', strokes: [], cur: null, drawing: false,
    left: 10, tid: null, strokesTurn: 0, waiting: false, saved: false,
    size: 1, started: false, w: 0, h: 0, dpr: 1, ctx: null, clearArm: 0
  };

  /* ── 자동 저장 · 이어 그리기 ── */
  function ddAutosave() {
    if (!DD.strokes.length) { ddClearAutosave(); return; }
    try {
      var strokes = DD.strokes.map(function (s) {
        var pts = s.pts;
        if (pts.length > 300) pts = pts.filter(function (_, i) { return i % 2 === 0 || i === pts.length - 1; });
        return { c: s.c, w: s.w, pts: pts.map(function (p) {
          return { x: Math.round(p.x), y: Math.round(p.y) };
        }) };
      });
      localStorage.setItem(DD_SAVE_KEY, JSON.stringify({
        topic: DD.topic, turn: DD.turn, mode: DD.mode, diff: ddDiff,
        strokes: strokes, strokesTurn: DD.strokesTurn, waiting: DD.waiting,
        size: DD.size, at: Date.now()
      }));
    } catch (e) { /* 저장 공간이 모자라도 놀이는 계속 */ }
  }
  function ddClearAutosave() {
    try { localStorage.removeItem(DD_SAVE_KEY); } catch (e) {}
  }
  function ddSavedDraw() {
    try {
      var d = JSON.parse(localStorage.getItem(DD_SAVE_KEY) || 'null');
      if (d && Array.isArray(d.strokes) && d.strokes.length) return d;
    } catch (e) {}
    return null;
  }

  function ddIntro() {
    ddStopTimer();
    if (DD.started) ddAutosave();
    DD.started = false;
    DD.waiting = false;
    show('dd-intro', 'flex');
    show('dd-game', 'none');
    ensureDuoImg();
    var intro = $('dd-intro');
    if (!intro) return;
    var old = $('dd-diff-box');
    if (old) old.remove();
    var box = diffSelector(DD_DIFFS, ddDiff, function (key) {
      ddDiff = key;
      SD.duoDrawDiff = key;
      App.writeSave();
      ddIntro();
    });
    box.id = 'dd-diff-box';
    var row = intro.querySelector('.da-intro-row');
    if (row) intro.insertBefore(box, row);
    else intro.appendChild(box);
    /* 모드 버튼 문구를 현재 난이도 수치로 */
    if (row) {
      var btns = row.querySelectorAll('button');
      if (btns[0]) {
        btns[0].innerHTML = '⏱ ' + ddDef().sec + '초씩<br><small>시간이 다 되면 교대</small>';
        btns[0].onclick = function () { ddStart('time'); };
      }
      if (btns[1]) {
        btns[1].innerHTML = '✏️ ' + ddDef().strokes + '획씩<br><small>' + ddDef().strokes + '획을 그으면 교대</small>';
        btns[1].onclick = function () { ddStart('stroke'); };
      }
    }
    var saved = ddSavedDraw();
    if (saved) {
      var rb = document.createElement('button');
      rb.className = 'gbtn gg';
      rb.style.cssText = 'padding:11px 20px;font-size:.92rem;';
      rb.textContent = '💾 이어 그리기 (' + saved.strokes.length + '획 그렸어요)';
      rb.onclick = function () { ddResume(saved); };
      box.appendChild(rb);
    }
  }

  function ddResume(saved) {
    if (saved.diff && DIFF_LABEL[saved.diff]) {
      ddDiff = saved.diff;
      SD.duoDrawDiff = ddDiff;
      App.writeSave();
    }
    DD.mode = saved.mode === 'stroke' ? 'stroke' : 'time';
    DD.turn = saved.turn === 1 ? 1 : 0;
    DD.topic = (typeof saved.topic === 'number' && DD_TOPICS[saved.topic]) ? saved.topic : 0;
    DD.strokes = saved.strokes;
    DD.cur = null;
    DD.drawing = false;
    DD.strokesTurn = saved.strokesTurn || 0;
    DD.waiting = !!saved.waiting;
    DD.saved = false;
    DD.size = (typeof saved.size === 'number') ? saved.size : 1;
    DD.left = ddDef().sec;
    DD.started = true;
    DD.clearArm = 0;
    show('dd-intro', 'none');
    show('dd-game', 'flex');
    setText('dd-topic', DD_TOPICS[DD.topic].em + ' ' + DD_TOPICS[DD.topic].word);
    setText('dd-saved', '💾 이어서 그려요!');
    ddPaintSizes();
    ddBind();
    ddTurnUI();
    updateCount();
    if (DD.waiting) {
      var next = 1 - DD.turn;
      setText('dd-banner-title', '다음 사람 차례!');
      setText('dd-banner-sub', NAMES[next] + '가 ' + (next === 0 ? '분홍색' : '파란색') + '으로 이어서 그려요.');
      var b = $('dd-banner');
      if (b) b.classList.add('show');
    } else hideBanner();
    setTimeout(function () {
      ddResize();
      ddRepaint();
      if (DD.mode === 'time' && !DD.waiting) ddStartTimer();
    }, 30);
  }

  function ddStart(mode) {
    ddClearAutosave();
    DD.mode = (mode === 'stroke') ? 'stroke' : 'time';
    DD.turn = 0;
    DD.strokes = [];
    DD.cur = null;
    DD.drawing = false;
    DD.strokesTurn = 0;
    DD.waiting = false;
    DD.saved = false;
    DD.left = ddDef().sec;
    DD.started = true;
    DD.topic = DD_TOPICS.indexOf(ddTopicPool()[U.randInt(ddTopicPool().length)]);
    DD.clearArm = 0;
    var cb = $('dd-clear');
    if (cb) cb.textContent = '🧹 처음부터';
    hideBanner();
    show('dd-intro', 'none');
    show('dd-game', 'flex');
    setText('dd-topic', DD_TOPICS[DD.topic].em + ' ' + DD_TOPICS[DD.topic].word);
    setText('dd-saved', '');
    ddPaintSizes();
    ddBind();
    ddTurnUI();
    updateCount();
    setTimeout(function () {
      ddResize();
      ddRepaint();
      if (DD.mode === 'time') ddStartTimer();
    }, 30);
  }

  function ddBind() {
    var cv = $('dd-canvas');
    if (!cv || cv.dataset.bound) return;
    cv.dataset.bound = '1';
    cv.addEventListener('pointerdown', ddDown);
    cv.addEventListener('pointermove', ddMove);
    cv.addEventListener('pointerup', ddUp);
    cv.addEventListener('pointercancel', ddUp);
    window.addEventListener('pointerup', ddUp);
  }

  function ddResize() {
    var wrap = $('dd-wrap'), cv = $('dd-canvas');
    if (!wrap || !cv) return;
    var r = wrap.getBoundingClientRect();
    DD.w = Math.max(1, Math.floor(r.width));
    DD.h = Math.max(1, Math.floor(r.height));
    DD.dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.floor(DD.w * DD.dpr);
    cv.height = Math.floor(DD.h * DD.dpr);
    DD.ctx = cv.getContext('2d');
  }

  function ddRepaint() {
    var ctx = DD.ctx;
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, DD.w * DD.dpr, DD.h * DD.dpr);
    ctx.setTransform(DD.dpr, 0, 0, DD.dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    DD.strokes.forEach(function (s) {
      if (!s.pts.length) return;
      ctx.strokeStyle = s.c;
      ctx.fillStyle = s.c;
      ctx.lineWidth = s.w;
      if (s.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(s.pts[0].x, s.pts[0].y, s.w / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(s.pts[0].x, s.pts[0].y);
      for (var i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
      ctx.stroke();
    });
  }

  function ddPoint(e) {
    var cv = $('dd-canvas');
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function ddDown(e) {
    if (!DD.started || DD.waiting) return;
    e.preventDefault();
    var p = ddPoint(e);
    DD.cur = { c: COLORS[DD.turn], w: DD_SIZES[DD.size], pts: [p] };
    DD.strokes.push(DD.cur);
    DD.drawing = true;
    try { $('dd-canvas').setPointerCapture(e.pointerId); } catch (_) {}
    var ctx = DD.ctx;
    if (ctx && p) {
      ctx.save();
      ctx.setTransform(DD.dpr, 0, 0, DD.dpr, 0, 0);
      ctx.fillStyle = DD.cur.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, DD.cur.w / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function ddMove(e) {
    if (!DD.drawing || !DD.cur) return;
    e.preventDefault();
    var p = ddPoint(e);
    var pts = DD.cur.pts;
    var last = pts[pts.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 1.2) return;
    pts.push(p);
    var ctx = DD.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(DD.dpr, 0, 0, DD.dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = DD.cur.c;
    ctx.lineWidth = DD.cur.w;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }

  function ddUp() {
    if (!DD.drawing) return;
    DD.drawing = false;
    DD.cur = null;
    if (DD.mode === 'stroke') {
      DD.strokesTurn++;
      updateCount();
      if (DD.strokesTurn >= ddDef().strokes) ddEndTurn(ddDef().strokes + '획을 다 그렸어요!');
    }
    ddAutosave();
  }

  function ddStartTimer() {
    ddStopTimer();
    DD.left = ddDef().sec;
    updateCount();
    DD.tid = setInterval(function () {
      DD.left--;
      updateCount();
      if (DD.left <= 0) {
        ddStopTimer();
        ddEndTurn(ddDef().sec + '초가 지났어요!');
      }
    }, 1000);
  }

  function ddStopTimer() {
    clearInterval(DD.tid);
    DD.tid = null;
  }

  function updateCount() {
    if (DD.mode === 'time') setText('dd-count', '⏱ ' + Math.max(0, DD.left));
    else setText('dd-count', '✏️ ' + DD.strokesTurn + '/' + ddDef().strokes);
  }

  function ddTurnUI() {
    var p0 = $('dd-p0'), p1 = $('dd-p1');
    if (p0) p0.classList.toggle('active', DD.turn === 0);
    if (p1) p1.classList.toggle('active', DD.turn === 1);
    setText('dd-hint', NAMES[DD.turn] + '가 ' + (DD.turn === 0 ? '분홍색' : '파란색') + '으로 그려요 · ' +
      (DD.mode === 'time' ? ddDef().sec + '초 안에!' : ddDef().strokes + '획까지!'));
  }

  function ddPaintSizes() {
    var box = $('dd-sizes');
    if (!box) return;
    box.innerHTML = '';
    DD_SIZES.forEach(function (sz, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'dd-size' + (i === DD.size ? ' sel' : '');
      var dot = document.createElement('i');
      var d = Math.max(4, Math.min(16, sz));
      dot.style.width = d + 'px';
      dot.style.height = d + 'px';
      b.appendChild(dot);
      b.onclick = function () { DD.size = i; ddPaintSizes(); };
      box.appendChild(b);
    });
  }

  function ddEndTurn(reason) {
    if (!DD.started || DD.waiting) return;
    DD.waiting = true;
    DD.drawing = false;
    DD.cur = null;
    ddStopTimer();
    var next = 1 - DD.turn;
    setText('dd-banner-title', '다음 사람 차례!');
    setText('dd-banner-sub', reason + ' ' + NAMES[next] + '가 ' +
      (next === 0 ? '분홍색' : '파란색') + '으로 이어서 그려요.');
    var b = $('dd-banner');
    if (b) b.classList.add('show');
    U.beep('ok');
    ddAutosave();
  }

  function ddNextTurn() {
    hideBanner();
    DD.turn = 1 - DD.turn;
    DD.strokesTurn = 0;
    DD.waiting = false;
    ddTurnUI();
    if (DD.mode === 'time') ddStartTimer();
    else updateCount();
    ddAutosave();
  }

  function hideBanner() {
    var b = $('dd-banner');
    if (b) b.classList.remove('show');
  }

  function ddTopic() {
    var pool = ddTopicPool();
    var n = DD.topic;
    var guard = 0;
    while (n === DD.topic && guard++ < 20) {
      n = DD_TOPICS.indexOf(pool[U.randInt(pool.length)]);
    }
    DD.topic = n;
    setText('dd-topic', DD_TOPICS[n].em + ' ' + DD_TOPICS[n].word);
    U.beep('ok');
    ddAutosave();
  }

  function ddUndo() {
    if (!DD.strokes.length) return;
    DD.strokes.pop();
    if (DD.mode === 'stroke' && DD.strokesTurn > 0) {
      DD.strokesTurn--;
      updateCount();
    }
    ddRepaint();
    U.beep('ok');
    ddAutosave();
  }

  function ddClear() {
    var btn = $('dd-clear');
    if (!DD.clearArm) {
      DD.clearArm = 1;
      if (btn) btn.textContent = '정말 지울까요?';
      setTimeout(function () {
        DD.clearArm = 0;
        if (btn) btn.textContent = '🧹 처음부터';
      }, 2500);
      return;
    }
    DD.clearArm = 0;
    if (btn) btn.textContent = '🧹 처음부터';
    DD.strokes = [];
    DD.strokesTurn = 0;
    DD.waiting = false;
    hideBanner();
    ddClearAutosave();
    ddRepaint();
    updateCount();
  }

  function saveToGallery(entry) {
    var list = [];
    try {
      var raw = JSON.parse(localStorage.getItem(DRAW_KEY) || '[]');
      if (Array.isArray(raw)) list = raw;
    } catch (e) { list = []; }
    list.unshift(entry);
    list = list.slice(0, 18);
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        localStorage.setItem(DRAW_KEY, JSON.stringify(list));
        return true;
      } catch (e) {
        if (list.length <= 1) return false;
        list = list.slice(0, Math.max(1, list.length - 3));
      }
    }
    return false;
  }

  function ddSave() {
    if (!DD.strokes.length) {
      App.showTip('🖌️', '먼저 둘이 조금 그려 볼까요?');
      return;
    }
    var cv = $('dd-canvas');
    var W = 720;
    var H = Math.max(1, Math.round(W * DD.h / Math.max(1, DD.w)));
    var exp = document.createElement('canvas');
    exp.width = W;
    exp.height = H;
    var g = exp.getContext('2d');
    g.fillStyle = '#fffdf7';
    g.fillRect(0, 0, W, H);
    g.drawImage(cv, 0, 0, W, H);

    var thumb = '';
    try {
      var th = document.createElement('canvas');
      th.width = 340;
      th.height = Math.max(1, Math.round(340 * H / W));
      var tg = th.getContext('2d');
      tg.fillStyle = '#fffdf7';
      tg.fillRect(0, 0, th.width, th.height);
      tg.drawImage(exp, 0, 0, th.width, th.height);
      thumb = th.toDataURL('image/jpeg', 0.82);
    } catch (e) { thumb = ''; }
    if (!thumb) {
      App.showTip('😢', '그림을 담지 못했어요. 잠시 뒤 다시 해 볼까요?');
      return;
    }

    var word = DD_TOPICS[DD.topic].word;
    var ok = saveToGallery({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      emoji: '🤝', word: '같이 그린 ' + word, pct: 0, stars: 0, ts: Date.now(), img: thumb, duo: true
    });
    if (!ok) {
      App.showTip('😢', '저장 공간이 모자라요. 전시관에서 오래된 작품을 지우고 다시 해요.');
      return;
    }
    DD.saved = true;
    ddClearAutosave();
    SD.duoDraw = (SD.duoDraw || 0) + 1;
    App.writeSave();
    if (window.Exhibit && window.Exhibit.refreshCount) window.Exhibit.refreshCount();
    renderHub();
    setText('dd-saved', '🖼️ 내 작품 전시관에 담았어요! 크게 보기·PNG 저장도 할 수 있어요.');
    U.beep('win');
    setTimeout(function () {
      App.earnReward('🖼️', '둘이 같이 그린 ' + word + '! 전시관에 담았어요 🖼️');
    }, 260);
  }

  /* ══════════════════ 열기 · 전역 API ══════════════════ */

  function openMem() { App.show('duo-mem'); dmIntro(); }
  function openAdd() { App.show('duo-add'); daIntro(); }
  function openDraw() { App.show('duo-draw'); ddIntro(); }

  window.addEventListener('resize', function () {
    var scr = $('duo-draw');
    if (scr && scr.classList.contains('active') && DD.started) {
      ddResize();
      ddRepaint();
    }
  });

  window.Duo = {
    open: openHub,
    toHub: toHub,
    back: backHome,
    leave: stopAll,
    openMem: openMem,
    openAdd: openAdd,
    openDraw: openDraw,
    /* 🃏 기억력 */
    memStart: dmStart,
    memIntro: dmIntro,
    /* ⚡ 덧셈 */
    addStart: daStart,
    addIntro: daIntro,
    /* 🎨 이어 그리기 */
    drawStart: ddStart,
    drawIntro: ddIntro,
    drawTopic: ddTopic,
    drawUndo: ddUndo,
    drawClear: ddClear,
    drawSave: ddSave,
    drawNextTurn: ddNextTurn,
    drawResize: function () { ddResize(); ddRepaint(); },
    /* 자체 점검용(화면에는 영향 없음) */
    _qa: function () {
      var active = document.querySelector('.screen.active');
      return {
        screen: active ? active.id : '',
        mem: {
          started: DM.started, done: DM.done, turn: DM.turn, score: DM.score.slice(),
          matched: DM.matched, pairs: DM.pairs, open: DM.open.slice(), lock: DM.lock,
          cards: DM.cards.slice(), theme: DM.theme, diff: dmDiff
        },
        add: {
          started: DA.started, done: DA.done, round: DA.round, total: DA.total,
          score: DA.score.slice(), ans: DA.ans, a: DA.a, b: DA.b, op: DA.op,
          roundDone: DA.roundDone, locked: DA.locked.slice(), left: DA.left,
          handicap: daDef().handicap, limit: daDef().limit, diff: daDiff
        },
        draw: {
          started: DD.started, turn: DD.turn, mode: DD.mode, strokes: DD.strokes.length,
          strokesTurn: DD.strokesTurn, left: DD.left, waiting: DD.waiting, saved: DD.saved,
          topic: DD_TOPICS[DD.topic].word, size: DD.size, sizePx: DD_SIZES[DD.size],
          diff: ddDiff, sec: ddDef().sec, strokesPerTurn: ddDef().strokes,
          autosaved: !!ddSavedDraw(),
          canvas: { w: DD.w, h: DD.h }
        },
        imgLoaded: !!window.DUO_IMG,
        save: { duoMem: SD.duoMem, duoAdd: SD.duoAdd, duoDraw: SD.duoDraw, total: duoTotal(),
          duoMemDiff: SD.duoMemDiff, duoAddDiff: SD.duoAddDiff, duoDrawDiff: SD.duoDrawDiff }
      };
    },
    _memFlip: dmFlip,
    _addAnswer: daAnswer,
    _drawEndTurn: ddEndTurn,
    /* 자체 점검용: 좌표 목록으로 한 획(손가락 드래그와 같은 ddDown→ddMove→ddUp 경로)을 그린다 */
    _stroke: function (pts) {
      if (!pts || !pts.length) return false;
      var cv = $('dd-canvas');
      if (!cv) return false;
      var r = cv.getBoundingClientRect();
      function ev(p) {
        return { clientX: r.left + p.x, clientY: r.top + p.y, pointerId: 9, preventDefault: function () {} };
      }
      ddDown(ev(pts[0]));
      for (var i = 1; i < pts.length; i++) ddMove(ev(pts[i]));
      ddUp();
      return DD.strokes.length ? DD.strokes[DD.strokes.length - 1].pts.length : 0;
    },
    _topics: DD_TOPICS
  };

  /* 화면을 떠날 때 타이머 정리 */
  App.onLeave.push(stopAll);
})();
