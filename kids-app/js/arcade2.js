/* kids-app/js/arcade2.js — 🕹️ 심플 게임 4종 추가
   🧱 블록 쌓기(테트리스 방식·이어하기) · 🚗 자동차 피하기
   🔢 순서대로 숫자 누르기 · 🐾 그림자 맞추기
   기존 아케이드(arcade.js)와 같은 #arcade 화면(캔버스 360×440 논리 좌표,
   오버레이·큰 터치 버튼·HUD)을 공유한다. 한 번에 한 게임만 돌도록
   서로의 stop()을 불러 주고, 🔊 안내 듣기는 현재 게임 안내를 읽는다.
   난이도는 쉬움(5~6살)/보통(7살·기본)/도전(8~10살) 3단계로 통일했다.
   최고 기록은 SD.arcadeBest[id], 난이도는 SD.arcadeDiff[id]에 쌓이고
   (숫자 누르기만 시간 기록이라 SD.numtapBest[난이도]에 따로 둔다),
   블록 쌓기 진행 중 판은 SD.resume['arc2-blocks']에 자동 저장된다. */
(function () {
  'use strict';
  var App = window.App, Util = window.Util;
  var $id = function (x) { return document.getElementById(x); };
  var W = 360, H = 440;

  var cur = null;        // 현재 게임 인스턴스
  var curId = '';
  var raf = null, lastT = 0;
  var keys = {};
  var overlayMode = '';  // 'start' | 'over' | ''

  function best(id) {
    if (!App.SD.arcadeBest) App.SD.arcadeBest = {};
    return App.SD.arcadeBest[id] || 0;
  }
  function saveBest(meta, v) {
    var id = meta.id;
    if (!App.SD.arcadeBest) App.SD.arcadeBest = {};
    if (App.SD.arcadeBest[id] === undefined) App.SD.arcadeBest[id] = 0;
    if (!App.SD.arcadeBestDiff) App.SD.arcadeBestDiff = {};
    if (!App.SD.arcadeBestDiff[id]) App.SD.arcadeBestDiff[id] = {};
    var d = curDiff(meta);
    if (v > (App.SD.arcadeBestDiff[id][d] || 0)) App.SD.arcadeBestDiff[id][d] = v;
    var isBest = v > App.SD.arcadeBest[id];
    if (isBest) App.SD.arcadeBest[id] = v;
    App.writeSave();
    return isBest;
  }
  function bestDiff(id, d) {
    var m = App.SD.arcadeBestDiff;
    return (m && m[id] && m[id][d]) || 0;
  }
  var DIFF_NAMES = { easy: '쉬움', normal: '보통', hard: '도전' };
  function diffOf(id, def) {
    if (!App.SD.arcadeDiff) App.SD.arcadeDiff = {};
    var d = App.SD.arcadeDiff[id];
    return (d === 'easy' || d === 'normal' || d === 'hard') ? d : (def || (window.Settings ? Settings.difficulty() : 'normal'));
  }
  function setDiff(id, d) {
    if (!App.SD.arcadeDiff) App.SD.arcadeDiff = {};
    App.SD.arcadeDiff[id] = d; App.writeSave();
  }
  function curDiff(meta) {
    var d = diffOf(meta.id, 'normal');
    if (meta.diffs && !meta.diffs.some(function (x) { return x.id === d; })) d = 'normal';
    return d;
  }
  /* 난이도 버튼 연령 힌트(<small>) 스타일 — 공통 CSS를 건드리지 않고 주입 */
  (function injectDiffStyle() {
    try {
      var st = document.createElement('style');
      st.textContent = '.arc-diff-btn small{display:block;font-size:.68rem;opacity:.85;margin-top:1px;}' +
        '.arc-diff-desc{color:rgba(255,255,255,.85);font-size:.85rem;max-width:300px;line-height:1.4;}';
      document.head.appendChild(st);
    } catch (e) {}
  })();

  function setHud(score, extra) {
    var meta = GAMES[curId];
    var s = $id('arc-sc'); if (s) s.textContent = String(score);
    var b = $id('arc-best');
    if (b) {
      b.textContent = (meta && meta.bestHud)
        ? meta.bestHud(score, curDiff(meta))
        : String(Math.max(best(curId), score));
    }
    var e = $id('arc-extra'); if (e) e.textContent = extra || '';
  }
  function setGuide(t) { var g = $id('arc-guide'); if (g) g.textContent = t; }

  /* 점수 팝업이 위로 떠오르며 사라지는 공용 연출 */
  function makePops() {
    var list = [];
    return {
      add: function (x, y, text, col) { list.push({ x: x, y: y, text: text, col: col || '#fff', t: 0.95 }); },
      update: function (dt) {
        list = list.filter(function (p) { p.t -= dt; p.y -= 44 * dt; return p.t > 0; });
      },
      draw: function (ctx) {
        list.forEach(function (p) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, p.t * 2.2);
          ctx.fillStyle = p.col; ctx.font = 'bold 20px Jua,sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3;
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillText(p.text, p.x, p.y);
          ctx.restore();
        });
      },
      count: function () { return list.length; }
    };
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function emoji(ctx, em, x, y, size, flip) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.font = size + 'px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(em, 0, 0);
    ctx.restore();
  }
  function bgGrad(ctx, c1, c2) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function text(ctx, t, x, y, size, col, align) {
    ctx.fillStyle = col || '#fff';
    ctx.font = 'bold ' + size + 'px Jua,sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y);
  }

  /* ── 오버레이(시작/게임오버) ── */
  function showOverlay(html) {
    var ov = $id('arc-overlay');
    ov.innerHTML = html;
    ov.style.display = 'flex';
  }
  function hideOverlay() { $id('arc-overlay').style.display = 'none'; overlayMode = ''; }

  function startOverlay(meta, resumeInfo) {
    overlayMode = 'start';
    var diffHtml = '';
    if (meta.diffs) {
      var curD = curDiff(meta);
      diffHtml = '<div class="arc-diff-row">' + meta.diffs.map(function (d) {
        return '<button class="arc-diff-btn' + (d.id === curD ? ' active' : '') +
          '" onclick="Arcade2.pickDiff(\'' + d.id + '\')">' + d.label + '</button>';
      }).join('') + '</div>' +
        (meta.diffDesc && meta.diffDesc[curD]
          ? '<div class="arc-diff-desc">' + DIFF_NAMES[curD] + ' · ' + meta.diffDesc[curD] + '</div>' : '');
    }
    var resumeHtml = resumeInfo
      ? '<button class="gbtn gg arc-big-btn" onclick="Arcade2.begin(true)">▶ 이어서 하기 · ' + resumeInfo + '</button>' +
        '<button class="gbtn go arc-big-btn" onclick="Arcade2.begin(false)">↻ 처음부터</button>'
      : '<button class="gbtn gg arc-big-btn" onclick="Arcade2.begin(false)">▶ 시작!</button>';
    var bd = bestDiff(meta.id, curDiff(meta));
    var bestLine = meta.bestText
      ? meta.bestText(curDiff(meta))
      : '🏆 최고 기록 ' + best(meta.id) + meta.unit +
        (bd && bd !== best(meta.id) ? ' · ' + DIFF_NAMES[curDiff(meta)] + ' ' + bd + meta.unit : '');
    showOverlay(
      '<div class="arc-ov-em">' + meta.em + '</div>' +
      '<div class="arc-ov-title">' + meta.name + '</div>' +
      '<div class="arc-ov-desc">' + meta.desc + '</div>' +
      '<div class="arc-ov-best">' + bestLine + '</div>' +
      diffHtml + resumeHtml
    );
  }

  /* opts(선택): {title, isBest, skipBestSave, rewarded, mission} — 시간 기록처럼
     "높을수록 좋은 점수"가 아닌 게임이 직접 계산해 넘긴다. */
  function gameOver(meta, score, msg, opts) {
    opts = opts || {};
    overlayMode = 'over';
    var isBest = opts.skipBestSave ? !!opts.isBest : saveBest(meta, score);
    setHud(score, '');
    var mission = opts.mission !== undefined
      ? opts.mission
      : (meta.missionAt && score >= meta.missionAt);
    if (mission && window.Mission) window.Mission.add(meta.id);
    var rewarded = opts.rewarded !== undefined
      ? opts.rewarded
      : (meta.rewardAt && score >= meta.rewardAt);
    var title = opts.title || (score + meta.unit);
    showOverlay(
      '<div class="arc-ov-em">' + (rewarded ? '🎉' : meta.em) + '</div>' +
      '<div class="arc-ov-title">' + title + (isBest && score > 0 ? ' 🏆 최고 기록!' : '') + '</div>' +
      '<div class="arc-ov-desc">' + msg + '</div>' +
      '<button class="gbtn gg arc-big-btn" onclick="Arcade2.begin(false)">↻ 한 번 더!</button>' +
      (meta.diffs ? '<button class="gbtn go arc-big-btn" onclick="Arcade2.toStart()">🎚️ 난이도 바꾸기</button>' : '') +
      '<button class="gbtn gb arc-big-btn" onclick="App.home()">🏠 홈으로</button>'
    );
    Util.beep(rewarded ? 'win' : 'ok');
    if (rewarded) {
      Util.doConfetti();
      setTimeout(function () {
        App.earnReward(meta.em, meta.name + ' ' + title + '! 대단해요! 🎉');
      }, 350);
    }
  }

  /* ── 엔진 ── */
  function drawOnce() {
    if (!cur || !cur.draw) return;
    var cv = $id('arc-cv');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    cur.draw(ctx);
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (t - lastT) / 1000 || 0.016));
    lastT = t;
    if (!cur) return;
    var scr = $id('arcade');
    if (scr && !scr.classList.contains('active')) return; // 다른 화면이면 멈춰 둔다
    if (!overlayMode && cur.update) cur.update(dt);
    drawOnce();
  }
  function startLoop() {
    if (raf) cancelAnimationFrame(raf);
    lastT = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    if (cur && cur.leave) cur.leave();
    cur = null; curId = ''; overlayMode = '';
    keys = {};
  }

  function buildControls(meta) {
    var box = $id('arc-controls');
    box.innerHTML = '';
    (meta.controls || []).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'arc-ctl-btn' + (c.wide ? ' wide' : '');
      b.innerHTML = c.label;
      b.setAttribute('aria-label', c.aria || c.label);
      var down = function (e) {
        e.preventDefault();
        b.classList.add('pressed');
        press(c.id, true);
      };
      var up = function (e) {
        if (e) e.preventDefault();
        b.classList.remove('pressed');
        press(c.id, false);
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointerleave', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      box.appendChild(b);
    });
  }

  function open(id) {
    var meta = GAMES[id];
    if (!meta) return;
    if (window.Arcade && window.Arcade.stop) window.Arcade.stop(); // 기존 아케이드와 겹치지 않게
    stop();
    curId = id;
    App.show('arcade');
    $id('arc-title').textContent = meta.em + ' ' + meta.name;
    setGuide(meta.guide);
    setHud(0, '');
    buildControls(meta);
    cur = meta.create(api(meta));
    drawOnce();
    var resumeInfo = cur.resumeInfo ? cur.resumeInfo() : null;
    startOverlay(meta, resumeInfo);
    startLoop();
  }

  function begin(resume) {
    if (!cur) return;
    hideOverlay();
    if (cur.begin) cur.begin(!!resume);
    drawOnce();
  }
  function toStart() {
    var meta = GAMES[curId];
    if (!meta || !cur) return;
    var resumeInfo = cur.resumeInfo ? cur.resumeInfo() : null;
    startOverlay(meta, resumeInfo);
    Util.beep('ok');
  }
  function pickDiff(d) {
    setDiff(curId, d);
    var meta = GAMES[curId];
    var resumeInfo = cur && cur.resumeInfo ? cur.resumeInfo() : null;
    startOverlay(meta, resumeInfo);
    Util.beep('ok');
  }
  function speakGuide() {
    var meta = GAMES[curId];
    if (!meta) return false;
    App.speak(meta.guide.replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s.,!?·]/g, '').replace(/\s+/g, ' '));
    return true;
  }

  /* 입력 진입점(버튼·캔버스·키보드·QA 공용) */
  function press(id, down) { if (cur && !overlayMode && cur.onBtn) cur.onBtn(id, !!down); }
  function tap(x, y) { if (cur && !overlayMode && cur.onTap) cur.onTap(x, y); }
  function drag(x, y) { if (cur && !overlayMode && cur.onDrag) cur.onDrag(x, y); }
  function swipe(dir) { if (cur && !overlayMode && cur.onSwipe) cur.onSwipe(dir); }
  function key(k, down) {
    if (!cur) return;
    if (down && keys[k] && !cur.repeatKeys) return;
    keys[k] = !!down;
    if (!overlayMode && cur.onKey) cur.onKey(k, !!down);
  }

  function api(meta) {
    return {
      meta: meta, W: W, H: H,
      hud: setHud, guide: setGuide,
      over: function (score, msg, opts) { gameOver(meta, score, msg, opts); },
      diff: function () { return curDiff(meta); },
      keys: keys, rr: rr, emoji: emoji, bg: bgGrad, text: text,
      beep: function (k) { Util.beep(k); },
      confetti: function () { Util.doConfetti(); },
      pops: makePops,
      speak: function (t) { App.speak(t); }
    };
  }

  /* 캔버스 터치/드래그/스와이프/키보드.
     탭은 손을 뗄 때 판정한다 — 스와이프(블록 이동)와 탭(회전)이 겹치지 않게. */
  function canvasPos(e) {
    var cv = $id('arc-cv');
    var r = cv.getBoundingClientRect();
    var cx = e.touches ? e.touches[0].clientX : e.clientX;
    var cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H };
  }
  function bindCanvas() {
    var cv = $id('arc-cv');
    if (!cv || cv._arc2Bound) return;
    cv._arc2Bound = true;
    var downPos = null, moved = false;
    cv.addEventListener('pointerdown', function (e) {
      if (!cur) return;
      e.preventDefault();
      downPos = canvasPos(e); moved = false;
      drag(downPos.x, downPos.y);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!downPos || !cur) return;
      e.preventDefault();
      var p = canvasPos(e);
      drag(p.x, p.y);
      var dx = p.x - downPos.x, dy = p.y - downPos.y;
      if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
        moved = true;
        swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        downPos = p;
      }
    });
    var end = function (e) {
      if (downPos && !moved && cur && e && e.clientX !== undefined) {
        var p = canvasPos(e);
        tap(p.x, p.y);
      }
      downPos = null; moved = false;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', function () { downPos = null; moved = false; });
    var KEYMAP = {
      ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
      ' ': 'space', Enter: 'enter',
      '1': '1', '2': '2', '3': '3', '4': '4'
    };
    document.addEventListener('keydown', function (e) {
      var scr = $id('arcade');
      if (!scr || !scr.classList.contains('active') || !cur) return;
      var k = KEYMAP[e.key];
      if (!k) return;
      e.preventDefault();
      key(k, true);
    });
    document.addEventListener('keyup', function (e) {
      var k = KEYMAP[e.key];
      if (k) key(k, false);
    });
  }

  var GAMES = {};
  function def(meta) { GAMES[meta.id] = meta; }
  var DIFFS3 = [
    { id: 'easy', label: '😊 쉬움<small>5~6살</small>' },
    { id: 'normal', label: '🤔 보통<small>7살</small>' },
    { id: 'hard', label: '🔥 도전<small>8~10살</small>' }
  ];

  /* ═════════ 🧱 블록 쌓기 (테트리스 방식) ═════════ */
  def({
    id: 'blocks', em: '🧱', name: '블록 쌓기', unit: '점',
    desc: '떨어지는 블록을 쌓아 한 줄을 가득 채우면 펑! 지워져요',
    diffDesc: {
      easy: '블록이 천천히 떨어지고, 바닥에서 잠깐 기다려 줘요',
      normal: '단계마다 조금씩 빨라져요',
      hard: '처음부터 빠르고 단계도 빨리 올라요!'
    },
    guide: '🧱 블록을 움직여 한 줄을 가득 채워요! 화면을 톡 누르면 돌아가요.',
    rewardAt: 500, missionAt: 300,
    diffs: DIFFS3,
    controls: [
      { id: 'left', label: '◀', aria: '왼쪽으로' },
      { id: 'right', label: '▶', aria: '오른쪽으로' },
      { id: 'rotate', label: '🔄 돌리기', aria: '블록 돌리기', wide: true },
      { id: 'down', label: '⬇ 내리기', aria: '빨리 내리기', wide: true },
      { id: 'drop', label: '⏬ 쿵!', aria: '한 번에 내리기', wide: true }
    ],
    create: function (A) {
      var COLS = 10, ROWS = 18, CELL = 21, OX = 14, OY = 34;
      var SHAPES = {
        I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
        O: [[1, 1], [1, 1]],
        T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
        S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
        Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
        J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
        L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
      };
      var COLORS = {
        I: '#4fc3f7', O: '#ffd93d', T: '#ba68c8', S: '#66bb6a',
        Z: '#ef5350', J: '#5c6bc0', L: '#ffa726'
      };
      var TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
      var LINE_PTS = [0, 100, 250, 450, 700];
      /* 도전은 8~10살이 해도 긴장되게 확실히 빠르게(0.55초/칸→단계마다 ×0.84) */
      var BASE = { easy: 1.2, normal: 0.85, hard: 0.55 };
      var LEVEL_F = { easy: 0.92, normal: 0.88, hard: 0.84 };
      var MIN_IV = { easy: 0.45, normal: 0.32, hard: 0.16 };

      var board = [], piece = null, nextType = null, bag = [];
      var score = 0, lines = 0, level = 1, playing = false;
      var fallT = 0, softHeld = false, curDiffId = 'normal', flashRows = [], flashT = 0, combo = 0;
      var pops = A.pops();
      /* 바닥에 닿은 뒤 잠깐 미끄러져 옮길 수 있는 시간(락 딜레이)과
         ◀▶ 버튼을 꾹 누르면 계속 움직이는 입력 반복 */
      var LOCK_DELAY = { easy: 0.5, normal: 0.4, hard: 0.3 };
      var lockT = 0, lockResets = 0, heldDir = 0, repeatT = 0;

      function emptyBoard() {
        var b = [];
        for (var y = 0; y < ROWS; y++) { var r = []; for (var x = 0; x < COLS; x++) r.push(''); b.push(r); }
        return b;
      }
      function cellsOf(type, rot) {
        var m = SHAPES[type], i;
        for (i = 0; i < rot; i++) {
          var n = m.length, out = [];
          for (var y = 0; y < n; y++) {
            var row = [];
            for (var x = 0; x < n; x++) row.push(m[n - 1 - x][y]);
            out.push(row);
          }
          m = out;
        }
        var cells = [];
        for (var yy = 0; yy < m.length; yy++)
          for (var xx = 0; xx < m[yy].length; xx++)
            if (m[yy][xx]) cells.push([xx, yy]);
        return cells;
      }
      function collide(type, rot, px, py) {
        var cells = cellsOf(type, rot);
        for (var i = 0; i < cells.length; i++) {
          var bx = px + cells[i][0], by = py + cells[i][1];
          if (bx < 0 || bx >= COLS || by >= ROWS) return true;
          if (by >= 0 && board[by][bx]) return true;
        }
        return false;
      }
      function drawFromBag() {
        if (!bag.length) bag = Util.shuffle(TYPES);
        return bag.pop();
      }
      function spawn() {
        var type = nextType || drawFromBag();
        nextType = drawFromBag();
        var cells = cellsOf(type, 0);
        var minDy = Math.min.apply(null, cells.map(function (c) { return c[1]; }));
        piece = { type: type, rot: 0, x: type === 'O' ? 4 : 3, y: -minDy };
        fallT = 0; lockT = 0; lockResets = 0;
        if (collide(piece.type, piece.rot, piece.x, piece.y)) {
          piece = null;
          finish();
          return false;
        }
        return true;
      }
      function interval() {
        var base = BASE[curDiffId] || BASE.easy;
        var iv = Math.max(MIN_IV[curDiffId] || 0.32,
          base * Math.pow(LEVEL_F[curDiffId] || 0.88, level - 1));
        if (softHeld || A.keys.down) iv = Math.min(iv, 0.045);
        return iv;
      }
      function hud() { A.hud(score, '🧱 ' + lines + '줄 · ' + level + '단계'); }
      function boardHas() {
        return board.some(function (r) { return r.some(function (c) { return !!c; }); });
      }
      function persist() {
        if (!playing || !piece) return;
        if (!score && !boardHas()) return; // 막 시작한 판은 이어하기를 묻지 않는다
        App.Resume.save('arc2-blocks', {
          board: board, piece: piece, nextType: nextType, bag: bag,
          score: score, lines: lines, level: level, diff: curDiffId, combo: combo
        });
      }
      function saved() {
        var d = App.Resume.get('arc2-blocks');
        if (!d || !Array.isArray(d.board) || d.board.length !== ROWS) return null;
        for (var y = 0; y < ROWS; y++) {
          if (!Array.isArray(d.board[y]) || d.board[y].length !== COLS) return null;
        }
        if (!d.piece || !SHAPES[d.piece.type] || !SHAPES[d.nextType]) return null;
        return d;
      }
      function finish() {
        playing = false;
        App.Resume.clear('arc2-blocks');
        A.beep('ng');
        A.over(score, lines + '줄을 지웠어요! 빈틈없이 쌓으면 오래 가요 🧱');
      }
      function lock() {
        var cells = cellsOf(piece.type, piece.rot), i, bx, by;
        for (i = 0; i < cells.length; i++) {
          bx = piece.x + cells[i][0]; by = piece.y + cells[i][1];
          if (by < 0) { finish(); return; }
          board[by][bx] = piece.type;
        }
        score += 10;
        var full = [];
        for (var y = 0; y < ROWS; y++) {
          if (board[y].every(function (c) { return !!c; })) full.push(y);
        }
        if (full.length) {
          combo++;
          var clearPts = LINE_PTS[Math.min(4, full.length)] + (combo >= 2 ? 50 * (combo - 1) : 0);
          pops.add(OX + COLS * CELL / 2, OY + full[0] * CELL, '+' + clearPts + (full.length >= 2 ? ' 🎉' + full.length + '줄!' : ' ✨'), '#ffd93d');
          if (combo >= 2) score += 50 * (combo - 1); /* 연속 지우기 콤보 보너스 */
          flashRows = full.slice(); flashT = 0.35;
          board = board.filter(function (_, yy) { return full.indexOf(yy) < 0; });
          while (board.length < ROWS) {
            var r = []; for (var x = 0; x < COLS; x++) r.push('');
            board.unshift(r);
          }
          lines += full.length;
          score += LINE_PTS[Math.min(4, full.length)];
          var newLevel = 1 + Math.floor(lines / (curDiffId === 'hard' ? 4 : 5));
          if (newLevel > level) {
            level = newLevel;
            A.guide('🎉 ' + level + '단계! 블록이 조금 빨라져요!');
          } else {
            A.guide(combo >= 2
              ? '🔥 ' + combo + '연속 콤보! 보너스 +' + (50 * (combo - 1)) + '점!'
              : full.length >= 2
                ? '🎉 한 번에 ' + full.length + '줄! 대단해요!'
                : '✨ 한 줄 지웠어요! 잘했어요!');
          }
          A.beep(full.length >= 3 ? 'win' : 'combo');
          if (full.length >= 3) A.confetti();
        } else {
          combo = 0;
          A.beep('ok');
        }
        hud();
        if (spawn()) persist();
      }
      function grounded() {
        return piece && collide(piece.type, piece.rot, piece.x, piece.y + 1);
      }
      function nudgeLock() {
        /* 바닥에서 옮기거나 돌리면 잠깐 더 기다려 주되, 무한히 미루지는 못한다 */
        if (grounded() && lockResets < 8) { lockT = 0; lockResets++; }
      }
      function stepDown() {
        if (!piece) return;
        if (!collide(piece.type, piece.rot, piece.x, piece.y + 1)) {
          piece.y++;
          if (softHeld || A.keys.down) { score += 1; hud(); }
        }
        /* 바닥에 닿으면 바로 굳지 않고 update의 락 타이머가 굳힌다 */
      }
      function move(dx) {
        if (!playing || !piece) return;
        if (!collide(piece.type, piece.rot, piece.x + dx, piece.y)) {
          piece.x += dx; A.beep('ok'); nudgeLock();
        }
      }
      function rotate() {
        if (!playing || !piece || piece.type === 'O') return;
        var nr = (piece.rot + 1) % 4;
        var kicks = [0, -1, 1, -2, 2];
        for (var i = 0; i < kicks.length; i++) {
          if (!collide(piece.type, nr, piece.x + kicks[i], piece.y)) {
            piece.rot = nr; piece.x += kicks[i]; A.beep('ok'); nudgeLock();
            return;
          }
        }
      }
      function hardDrop() {
        if (!playing || !piece) return;
        var d = 0;
        while (!collide(piece.type, piece.rot, piece.x, piece.y + 1)) { piece.y++; d++; }
        score += d;
        lock();
      }
      function ghostY() {
        var gy = piece.y;
        while (!collide(piece.type, piece.rot, piece.x, gy + 1)) gy++;
        return gy;
      }
      function drawCell(ctx, bx, by, type, ghost) {
        var x = OX + bx * CELL, y = OY + by * CELL;
        if (ghost) {
          ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
          A.rr(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 5); ctx.stroke();
          return;
        }
        ctx.fillStyle = COLORS[type];
        A.rr(ctx, x + 1, y + 1, CELL - 2, CELL - 2, 5); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        A.rr(ctx, x + 2, y + CELL - 6, CELL - 4, 4, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        A.rr(ctx, x + 3, y + 3, CELL - 6, 6, 3); ctx.fill();
        ctx.beginPath(); ctx.arc(x + CELL - 6, y + 6, 1.8, 0, 7); ctx.fill();
      }

      return {
        resumeInfo: function () {
          var d = saved();
          return d ? d.score + '점 · ' + d.lines + '줄' : null;
        },
        leave: function () { persist(); },
        begin: function (resume) {
          var d = resume ? saved() : null;
          softHeld = false; flashRows = []; flashT = 0; heldDir = 0; lockT = 0;
          if (d) {
            board = d.board.map(function (r) { return r.slice(); });
            piece = { type: d.piece.type, rot: d.piece.rot || 0, x: d.piece.x, y: d.piece.y };
            nextType = d.nextType;
            bag = Array.isArray(d.bag) ? d.bag.filter(function (t) { return SHAPES[t]; }) : [];
            score = d.score || 0; lines = d.lines || 0; level = d.level || 1; combo = d.combo || 0;
            curDiffId = BASE[d.diff] ? d.diff : A.diff();
            setDiff('blocks', curDiffId); /* 이어하기는 저장된 난이도로 */
            playing = true; fallT = 0;
            A.guide('🧱 이어서 쌓아요! ' + lines + '줄 지운 판이에요.');
          } else {
            App.Resume.clear('arc2-blocks');
            board = emptyBoard(); bag = []; nextType = null;
            score = 0; lines = 0; level = 1; combo = 0; curDiffId = A.diff();
            playing = true;
            spawn();
            A.guide('🧱 블록을 움직여 한 줄을 가득 채워요!');
          }
          hud();
        },
        onBtn: function (id, down) {
          if (id === 'down') { softHeld = down; return; }
          if (id === 'left' || id === 'right') {
            var dx = id === 'left' ? -1 : 1;
            if (down) { move(dx); heldDir = dx; repeatT = 0.22; }
            else if (heldDir === dx) heldDir = 0;
            return;
          }
          if (!down) return;
          if (id === 'rotate') rotate();
          else if (id === 'drop') hardDrop();
        },
        onTap: function () { rotate(); },
        onSwipe: function (dir) {
          if (dir === 'left') move(-1);
          else if (dir === 'right') move(1);
          else if (dir === 'down') hardDrop();
          else if (dir === 'up') rotate();
        },
        onKey: function (k, down) {
          if (k === 'down') { softHeld = down; return; }
          if (k === 'left' || k === 'right') { this.onBtn(k, down); return; }
          if (!down) return;
          if (k === 'up') rotate();
          else if (k === 'space') hardDrop();
        },
        update: function (dt) {
          if (flashT > 0) flashT -= dt;
          pops.update(dt);
          if (!playing || !piece) return;
          if (heldDir) { /* 꾹 누르면 계속 이동 */
            repeatT -= dt;
            if (repeatT <= 0) { move(heldDir); repeatT = 0.07; }
          }
          fallT += dt;
          var iv = interval();
          while (fallT >= iv && playing && piece) {
            fallT -= iv;
            stepDown();
            iv = interval();
          }
          if (playing && piece) {
            if (grounded()) {
              lockT += dt * (softHeld || A.keys.down ? 4 : 1);
              if (lockT >= (LOCK_DELAY[curDiffId] || 0.4)) { lockT = 0; lock(); }
            } else lockT = 0;
          }
        },
        draw: function (ctx) {
          A.bg(ctx, '#1a237e', '#3949ab');
          // 판
          ctx.fillStyle = 'rgba(255,255,255,.10)';
          A.rr(ctx, OX - 4, OY - 4, COLS * CELL + 8, ROWS * CELL + 8, 10); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
          A.rr(ctx, OX - 4, OY - 4, COLS * CELL + 8, ROWS * CELL + 8, 10); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,.07)';
          for (var gy = 0; gy < ROWS; gy++)
            for (var gx = 0; gx < COLS; gx++)
              if ((gx + gy) % 2 === 0) ctx.fillRect(OX + gx * CELL, OY + gy * CELL, CELL, CELL);
          for (var y = 0; y < ROWS; y++)
            for (var x = 0; x < COLS; x++)
              if (board[y] && board[y][x]) drawCell(ctx, x, y, board[y][x], false);
          if (flashT > 0) {
            ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.75, flashT * 2) + ')';
            flashRows.forEach(function (ry) { ctx.fillRect(OX, OY + ry * CELL, COLS * CELL, CELL); });
          }
          if (piece) {
            var cells = cellsOf(piece.type, piece.rot);
            var gyy = ghostY();
            if (gyy !== piece.y) {
              cells.forEach(function (c) { drawCell(ctx, piece.x + c[0], gyy + c[1], piece.type, true); });
            }
            cells.forEach(function (c) {
              if (piece.y + c[1] >= 0) drawCell(ctx, piece.x + c[0], piece.y + c[1], piece.type, false);
            });
          }
          // 옆 패널: 다음 블록·줄·단계
          var PX = 240;
          A.text(ctx, '다음 블록', PX + 52, 52, 16, '#ffe082');
          ctx.fillStyle = 'rgba(255,255,255,.12)';
          A.rr(ctx, PX, 66, 104, 84, 12); ctx.fill();
          if (nextType) {
            var nc = cellsOf(nextType, 0);
            var maxX = Math.max.apply(null, nc.map(function (c) { return c[0]; }));
            var maxY = Math.max.apply(null, nc.map(function (c) { return c[1]; }));
            var minX = Math.min.apply(null, nc.map(function (c) { return c[0]; }));
            var minY = Math.min.apply(null, nc.map(function (c) { return c[1]; }));
            var cs = 19;
            var ox = PX + 52 - (maxX - minX + 1) * cs / 2;
            var oy = 108 - (maxY - minY + 1) * cs / 2;
            nc.forEach(function (c) {
              ctx.fillStyle = COLORS[nextType];
              A.rr(ctx, ox + (c[0] - minX) * cs + 1, oy + (c[1] - minY) * cs + 1, cs - 2, cs - 2, 4); ctx.fill();
              ctx.fillStyle = 'rgba(255,255,255,.45)';
              A.rr(ctx, ox + (c[0] - minX) * cs + 3, oy + (c[1] - minY) * cs + 3, cs - 6, 5, 2); ctx.fill();
            });
          }
          A.text(ctx, '✨ ' + lines + '줄', PX + 52, 186, 20, '#fff');
          A.text(ctx, '⭐ ' + level + '단계', PX + 52, 222, 20, '#fff');
          A.text(ctx, '◀ ▶ 꾹 누르면 이동', PX + 52, 286, 13, 'rgba(255,255,255,.85)');
          A.text(ctx, '톡 누르면 돌리기', PX + 52, 312, 13, 'rgba(255,255,255,.85)');
          A.text(ctx, '쓱 내리면 쿵!', PX + 52, 338, 13, 'rgba(255,255,255,.85)');
          pops.draw(ctx);
          if (combo >= 2) A.text(ctx, '🔥 ' + combo + '콤보', PX + 52, 256, 18, '#ffcc80');
          if (!piece && !playing) A.emoji(ctx, '🧱', OX + COLS * CELL / 2, H / 2, 60);
        },
        _qa: function () {
          return {
            id: 'blocks', score: score, lines: lines, level: level, combo: combo, diff: curDiffId, playing: playing,
            board: board.map(function (r) { return r.slice(); }),
            piece: piece ? {
              type: piece.type, rot: piece.rot, x: piece.x, y: piece.y,
              cells: cellsOf(piece.type, piece.rot)
            } : null,
            next: nextType, lockT: Math.round(lockT * 100) / 100, heldDir: heldDir, pops: pops.count()
          };
        }
      };
    }
  });

  /* ═════════ 🚗 자동차 피하기 ═════════ */
  def({
    id: 'car', em: '🚗', name: '자동차 피하기', unit: '점',
    desc: '자동차를 움직여 다른 차를 피하고 별을 모아요',
    diffDesc: {
      easy: '천천히 달리고 목숨이 4개예요',
      normal: '단계마다 조금씩 빨라져요',
      hard: '빠르고, 두 대가 나란히 와요. 사이로 빠져나가요!'
    },
    guide: '🚗 손가락으로 끌거나 버튼으로 자동차를 움직여요! 별을 모아요.',
    rewardAt: 300, missionAt: 200,
    diffs: DIFFS3,
    controls: [
      { id: 'left', label: '◀ 왼쪽', aria: '왼쪽으로', wide: true },
      { id: 'right', label: '오른쪽 ▶', aria: '오른쪽으로', wide: true }
    ],
    create: function (A) {
      var RX = 42, RW = 276, PY = 382;
      /* 도전: 속도·출현 간격 상향 + 2단계부터 두 대가 나란히(사이로 빠져나가기) */
      var BASE = {
        easy: { speed: 135, spawn: 1.35, pair: false, lives: 4 },
        normal: { speed: 185, spawn: 0.95, pair: false, lives: 3 },
        hard: { speed: 250, spawn: 0.72, pair: true, lives: 3 }
      };
      /* 이모지 차는 기기마다 바라보는 방향이 달라(실기기 미확인) 위에서 본 차를 직접 그린다.
         앞유리·전조등이 앞쪽이라 방향이 항상 분명하다. */
      var OBS_KINDS = [
        { kind: 'car', col: '#42a5f5' }, { kind: 'taxi', col: '#fdd835' },
        { kind: 'truck', col: '#8d6e63' }, { kind: 'bus', col: '#66bb6a' },
        { kind: 'police', col: '#eceff1' }, { kind: 'car', col: '#ab47bc' }
      ];
      var px = 180, targetX = null, held = {};
      var obs = [], stars = [], pops = [];
      var score = 0, lives = 3, level = 1, elapsed = 0, playing = false;
      var spawnT = 0.6, starT = 1.6, inv = 0, scroll = 0, base = BASE.easy;
      var shake = 0, tilt = 0;

      function speed() { return base.speed + Math.min(200, (level - 1) * 28); }
      function hud() { A.hud(score, '❤️ ' + lives + ' · ' + level + '단계'); }
      function clampX(x) { return Math.max(RX + 26, Math.min(RX + RW - 26, x)); }
      function mkObs(x) {
        var k = OBS_KINDS[Math.floor(Math.random() * OBS_KINDS.length)];
        var big = k.kind === 'truck' || k.kind === 'bus';
        return { x: x, y: -52, kind: k.kind, col: k.col, w: big ? 48 : 44, h: big ? 86 : 72, passed: false };
      }
      function spawnObs() {
        // 막 나온 차와 겹치지 않게 낸다. 도전 2단계부터는 가끔 두 대가 나란히 오되
        // 가운데에 빠져나갈 틈(차 한 대 반 너비)을 꼭 남긴다.
        if (obs.some(function (o) { return o.y < 70; })) return;
        if (base.pair && level >= 2 && Math.random() < 0.45) {
          var gapC = RX + 78 + Math.random() * (RW - 156);
          obs.push(mkObs(gapC - 82), mkObs(gapC + 82));
        } else {
          obs.push(mkObs(RX + 32 + Math.random() * (RW - 64)));
        }
      }
      /* 위에서 본 자동차: up=true면 위쪽이 앞(내 차), false면 아래쪽이 앞(오는 차) */
      function drawCar(ctx, x, y, w, h, col, kind, up) {
        ctx.save();
        ctx.translate(x, y);
        if (!up) ctx.rotate(Math.PI);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        A.rr(ctx, -w / 2 + 2, -h / 2 + 4, w, h, 12); ctx.fill();
        ctx.fillStyle = '#263238'; /* 바퀴 */
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
          A.rr(ctx, s[0] * (w / 2 - 3) - 4, s[1] * (h / 2 - 16) - 8, 8, 16, 3); ctx.fill();
        });
        ctx.fillStyle = col; /* 차체 */
        A.rr(ctx, -w / 2, -h / 2, w, h, 13); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2;
        A.rr(ctx, -w / 2, -h / 2, w, h, 13); ctx.stroke();
        if (kind === 'truck') {
          ctx.fillStyle = '#fff8e1';
          A.rr(ctx, -w / 2 + 4, -h / 2 + 22, w - 8, h - 30, 5); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.2)';
          A.rr(ctx, -w / 2 + 4, -h / 2 + 22, w - 8, h - 30, 5); ctx.stroke();
        } else if (kind === 'bus') {
          ctx.fillStyle = '#b3e5fc';
          for (var i = 0; i < 4; i++) { A.rr(ctx, -w / 2 + 5, -h / 2 + 20 + i * 15, w - 10, 10, 3); ctx.fill(); }
        } else {
          ctx.fillStyle = '#b3e5fc'; /* 앞유리(앞쪽) */
          A.rr(ctx, -w / 2 + 6, -h / 2 + 13, w - 12, 15, 6); ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,.16)'; /* 지붕 */
          A.rr(ctx, -w / 2 + 6, -h / 2 + 31, w - 12, h - 52, 7); ctx.fill();
          ctx.fillStyle = '#90caf9'; /* 뒷유리 */
          A.rr(ctx, -w / 2 + 7, h / 2 - 19, w - 14, 10, 5); ctx.fill();
          if (kind === 'taxi') {
            ctx.fillStyle = '#fff59d';
            A.rr(ctx, -11, -8, 22, 13, 4); ctx.fill();
            A.text(ctx, '택시', 0, -1, 10, '#5d4037');
          } else if (kind === 'police') {
            ctx.fillStyle = '#283593';
            ctx.fillRect(-w / 2 + 3, -4, w - 6, 9);
            ctx.fillStyle = '#e53935'; A.rr(ctx, -14, -13, 12, 8, 3); ctx.fill();
            ctx.fillStyle = '#1e88e5'; A.rr(ctx, 2, -13, 12, 8, 3); ctx.fill();
          } else if (kind === 'player') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-4, -h / 2 + 4, 8, h - 8);
          }
        }
        ctx.fillStyle = '#fff9c4'; /* 전조등 = 앞쪽 표시 */
        ctx.beginPath();
        ctx.arc(-w / 2 + 9, -h / 2 + 5, 4, 0, 7);
        ctx.arc(w / 2 - 9, -h / 2 + 5, 4, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#ef5350'; /* 후미등 */
        ctx.fillRect(-w / 2 + 5, h / 2 - 5, 8, 4);
        ctx.fillRect(w / 2 - 13, h / 2 - 5, 8, 4);
        ctx.restore();
      }

      return {
        begin: function () {
          base = BASE[A.diff()] || BASE.easy;
          px = 180; targetX = null; held = {};
          obs = []; stars = []; pops = [];
          score = 0; lives = base.lives || 3; level = 1; elapsed = 0;
          spawnT = 0.7; starT = 1.8; inv = 0; scroll = 0; shake = 0; tilt = 0; playing = true;
          hud();
          A.guide('🚗 다른 차를 피하고 ⭐ 별을 모아요!');
        },
        onBtn: function (id, down) { held[id] = down; if (down) targetX = null; },
        onDrag: function (x) { targetX = clampX(x); },
        onKey: function (k, down) {
          if (k === 'left' || k === 'right') { held[k] = down; if (down) targetX = null; }
        },
        update: function (dt) {
          if (!playing) return;
          elapsed += dt;
          var newLevel = 1 + Math.floor(elapsed / 15);
          if (newLevel > level) {
            level = newLevel;
            A.guide('🎉 ' + level + '단계! 조금 빨라져요!');
            pops.push({ x: W / 2, y: 110, text: '🎉 ' + level + '단계!', col: '#ef6c00', t: 1 });
            A.beep('combo');
            hud();
          }
          shake = Math.max(0, shake - dt);
          var sp = speed();
          scroll += sp * dt;
          inv = Math.max(0, inv - dt);

          var mv = (held.right || A.keys.right ? 1 : 0) - (held.left || A.keys.left ? 1 : 0);
          var tiltTarget = 0;
          if (mv) { px = clampX(px + mv * 275 * dt); tiltTarget = mv * 0.09; }
          else if (targetX !== null) {
            var d = targetX - px;
            var step = Math.max(-560 * dt, Math.min(560 * dt, d));
            px = clampX(px + step);
            tiltTarget = Math.max(-0.09, Math.min(0.09, d * 0.0012));
          }
          tilt += (tiltTarget - tilt) * Math.min(1, dt * 10);

          spawnT -= dt;
          if (spawnT <= 0) {
            spawnObs();
            spawnT = base.spawn * (0.8 + Math.random() * 0.5) * Math.max(0.55, 1 - (level - 1) * 0.08);
          }
          starT -= dt;
          if (starT <= 0) {
            stars.push({ x: RX + 28 + Math.random() * (RW - 56), y: -30, t: Math.random() * 6 });
            starT = 2.4 + Math.random() * 1.8;
          }

          obs = obs.filter(function (o) {
            o.y += sp * dt;
            if (!o.passed && o.y > PY + 58) {
              o.passed = true;
              if (Math.abs(o.x - px) < 80) { /* 아슬아슬하게 피하면 보너스 */
                score += 15;
                pops.push({ x: px, y: PY - 58, text: '아슬아슬 +15!', col: '#ef6c00', t: 0.9 });
              } else {
                score += 10;
                pops.push({ x: o.x, y: PY - 58, text: '+10', col: '#fff59d', t: 0.7 });
              }
              hud();
            }
            if (inv <= 0 && Math.abs(o.x - px) < (o.w + 42) / 2 - 10 && Math.abs(o.y - PY) < (o.h + 70) / 2 - 14 /* 살짝 스치는 건 봐준다 */) {
              lives--; inv = 1.7; A.beep('ng'); shake = 0.45;
              pops.push({ x: px, y: PY - 56, text: '💥 쾅!', col: '#ff5252', t: 0.9 });
              hud();
              if (lives <= 0) {
                playing = false;
                A.over(score, level + '단계까지 달렸어요! 빈 곳으로 쓱 움직여요 🚗');
              } else {
                A.guide('💥 부딪혔어요! ❤️ ' + lives + '개 남았어요!');
              }
              return false;
            }
            return o.y < H + 60;
          });
          if (!playing) return;
          stars = stars.filter(function (s) {
            s.y += sp * dt; s.t += dt * 5;
            if (Math.abs(s.x - px) < 40 && Math.abs(s.y - PY) < 48) {
              score += 30; A.beep('combo');
              pops.push({ x: s.x, y: s.y - 26, text: '+30 ⭐', col: '#f9a825', t: 0.9 });
              hud();
              return false;
            }
            return s.y < H + 40;
          });
          pops = pops.filter(function (p) { p.t -= dt; p.y -= 40 * dt; return p.t > 0; });
        },
        draw: function (ctx) {
          ctx.save();
          if (shake > 0) ctx.translate((Math.random() - .5) * 12 * shake * 2.2, (Math.random() - .5) * 8 * shake * 2.2);
          A.bg(ctx, '#a5d6a7', '#66bb6a');
          // 길가 나무·꽃 (스크롤)
          for (var i = 0; i < 7; i++) {
            var ty = ((i * 76 + scroll * 0.92) % (H + 70)) - 35;
            A.emoji(ctx, i % 2 ? '🌳' : '🌲', 21, ty, 30);
            A.emoji(ctx, i % 2 ? '🌻' : '🌷', W - 21, ty + 34, 24);
          }
          // 도로
          ctx.fillStyle = '#546e7a';
          ctx.fillRect(RX, 0, RW, H);
          ctx.fillStyle = '#eceff1';
          ctx.fillRect(RX + 3, 0, 4, H);
          ctx.fillRect(RX + RW - 7, 0, 4, H);
          ctx.fillStyle = '#fff59d';
          [RX + RW / 3, RX + RW * 2 / 3].forEach(function (lx) {
            for (var y = -50; y < H + 50; y += 56) {
              var yy = y + (scroll % 56);
              A.rr(ctx, lx - 3, yy, 6, 30, 3); ctx.fill();
            }
          });
          stars.forEach(function (s) {
            A.emoji(ctx, '⭐', s.x, s.y + Math.sin(s.t) * 4, 34);
          });
          obs.forEach(function (o) { drawCar(ctx, o.x, o.y, o.w, o.h, o.col, o.kind, false); });
          if (!(inv > 0 && Math.floor(inv * 8) % 2 === 0)) {
            ctx.save();
            ctx.translate(px, PY); ctx.rotate(tilt); ctx.translate(-px, -PY);
            drawCar(ctx, px, PY, 46, 74, '#e53935', 'player', true);
            ctx.restore();
          }
          pops.forEach(function (p) { A.text(ctx, p.text, p.x, p.y, 19, p.col); });
          ctx.restore();
        },
        _qa: function () {
          return {
            id: 'car', score: score, lives: lives, level: level, x: Math.round(px),
            playing: playing,
            obs: obs.map(function (o) { return { x: Math.round(o.x), y: Math.round(o.y), kind: o.kind }; }),
            stars: stars.length, speed: Math.round(speed()), spawn: base.spawn, pops: pops.length
          };
        }
      };
    }
  });

  /* ═════════ 🔢 순서대로 숫자 누르기 ═════════ */
  def({
    id: 'numtap', em: '🔢', name: '순서대로 숫자 누르기', unit: '초',
    desc: '1부터 차례대로 콕콕 눌러요. 도전은 36개에 틀리면 +2초!',
    guide: '🔢 1부터 차례대로 숫자를 눌러요!',
    diffs: [
      { id: 'easy', label: '😊 쉬움<small>5~6살·9개</small>' },
      { id: 'normal', label: '🤔 보통<small>7살·16개</small>' },
      { id: 'hard', label: '🔥 도전<small>8~10살·36개</small>' }
    ],
    controls: [{ id: 'hint', label: '💡 다음 숫자 힌트', aria: '다음 숫자 힌트', wide: true }],
    bestText: function (d) {
      var b = numtapBest(d);
      return '🏆 최고 기록 ' + (b ? b + '초' : '아직 없어요');
    },
    bestHud: function (score, d) {
      var b = numtapBest(d);
      return b ? b + '초' : '-';
    },
    create: function (A) {
      var COUNT = { easy: 9, normal: 16, hard: 36 };
      var PAR = { easy: 20, normal: 38, hard: 95 };
      var HINT_MAX = { easy: 99, normal: 6, hard: 3 };
      var PALETTE = ['#ff8fab', '#ffb74d', '#ffd93d', '#aed581', '#4fc3f7', '#ba68c8', '#f48fb1'];
      var cells = [], n = 9, cols = 3, cell = 100, gap = 10, ox = 20, oy = 76;
      var next = 1, mistakes = 0, hints = 0, time = 0, playing = false;
      var shakeNum = 0, shakeT = 0, hintNum = 0, hintT = 0, popNum = 0, popT = 0;
      var pops = A.pops(), wrongNum = 0, wrongT = 0;
      var cursor = 0, cursorOn = false, lastSec = -1;

      function layout() {
        cols = Math.sqrt(n);
        if (cols === 3) { cell = 100; gap = 10; }
        else if (cols === 4) { cell = 78; gap = 8; }
        else { cell = 52; gap = 5; }
        ox = (W - (cols * cell + (cols - 1) * gap)) / 2;
        oy = cols === 6 ? 74 : 78;
      }
      function hud() {
        A.hud(Math.min(next - 1, n), '⏱ ' + Math.floor(time) + '초 · 다음 ' + Math.min(next, n));
      }
      function finish() {
        playing = false;
        var secs = Math.round(time * 10) / 10;
        var d = A.diff();
        var bk = numtapKey(d); /* 도전 36개 기록은 예전 25개 기록과 섞지 않는다 */
        if (!App.SD.numtapBest) App.SD.numtapBest = {};
        var prev = App.SD.numtapBest[bk];
        var isBest = !prev || secs < prev;
        if (isBest) { App.SD.numtapBest[bk] = secs; App.writeSave(); }
        var rewarded = secs <= (PAR[d] || 38) || mistakes === 0;
        A.over(secs,
          n + '개를 ' + secs + '초 만에 찾았어요!' +
          (mistakes ? ' 틀린 횟수 ' + mistakes + '번' : ' 한 번도 안 틀렸어요! 🌟'),
          {
            title: secs + '초 완성!', isBest: isBest, skipBestSave: true,
            rewarded: rewarded, mission: true
          });
      }
      function tapCell(c) {
        if (!playing || !c || c.done) return;
        if (c.num === next) {
          c.done = true;
          popNum = c.num; popT = 0.35;
          pops.add(c.cx, c.cy - cell / 2, '✨', '#f9a825');
          next++;
          A.beep(next % 5 === 1 ? 'combo' : 'ok');
          if (next > n) { hud(); finish(); return; }
          if (next === n) A.guide('🎉 마지막 하나! ' + n + '을 찾아요!');
          else if ((next - 1) % 5 === 0) A.guide('✨ 잘하고 있어요! 다음은 ' + next + '!');
          hud();
        } else {
          mistakes++;
          shakeNum = c.num; shakeT = 0.45;
          wrongNum = c.num; wrongT = 0.5;
          A.beep('ng');
          if (A.diff() === 'hard') {
            time += 2;
            pops.add(c.cx, c.cy - cell / 2, '+2초', '#e63946');
            A.guide('🙂 아니에요! +2초! ' + next + '을 찾아요!');
          } else {
            A.guide('🙂 아니에요! ' + next + '을 찾아요!');
          }
          hud();
        }
      }

      return {
        begin: function () {
          n = COUNT[A.diff()] || 9;
          layout();
          var nums = [];
          for (var i = 1; i <= n; i++) nums.push(i);
          nums = Util.shuffle(nums);
          cells = nums.map(function (num, idx) {
            var cx = ox + (idx % cols) * (cell + gap);
            var cy = oy + Math.floor(idx / cols) * (cell + gap);
            return { num: num, x: cx, y: cy, cx: cx + cell / 2, cy: cy + cell / 2, done: false };
          });
          next = 1; mistakes = 0; hints = 0; time = 0; playing = true;
          shakeT = 0; hintT = 0; popT = 0; wrongT = 0; cursor = 0; cursorOn = false; lastSec = -1;
          hud();
          A.guide('🔢 1부터 차례대로 눌러요! 먼저 1을 찾아요!');
        },
        onBtn: function (id, down) {
          if (!down || id !== 'hint' || !playing) return;
          var maxH = HINT_MAX[A.diff()] || 6;
          if (hints >= maxH) {
            A.beep('ng');
            A.guide('💡 힌트를 다 썼어요! 눈으로 찾아봐요!');
            return;
          }
          hintNum = next; hintT = 1.3; hints++;
          A.beep('ok');
          A.guide('💡 반짝이는 곳이 ' + next + '이에요!' +
            (maxH < 90 ? ' (힌트 ' + (maxH - hints) + '번 남음)' : ''));
        },
        onTap: function (x, y) {
          for (var i = 0; i < cells.length; i++) {
            var c = cells[i];
            if (x >= c.x && x <= c.x + cell && y >= c.y && y <= c.y + cell) { tapCell(c); return; }
          }
        },
        onKey: function (k, down) {
          if (!down || !playing) return;
          cursorOn = true;
          if (k === 'left') cursor = Math.max(0, cursor - 1);
          else if (k === 'right') cursor = Math.min(cells.length - 1, cursor + 1);
          else if (k === 'up') cursor = Math.max(0, cursor - cols);
          else if (k === 'down') cursor = Math.min(cells.length - 1, cursor + cols);
          else if (k === 'space' || k === 'enter') tapCell(cells[cursor]);
        },
        update: function (dt) {
          if (!playing) return;
          time += dt;
          shakeT = Math.max(0, shakeT - dt);
          hintT = Math.max(0, hintT - dt);
          popT = Math.max(0, popT - dt);
          wrongT = Math.max(0, wrongT - dt);
          pops.update(dt);
          if (Math.floor(time) !== lastSec) { lastSec = Math.floor(time); hud(); }
        },
        draw: function (ctx) {
          A.bg(ctx, '#fff3e0', '#ffe0b2');
          for (var di = 0; di < 26; di++) { /* 색종이 점 배경 */
            ctx.fillStyle = PALETTE[di % PALETTE.length] + '55';
            ctx.beginPath();
            ctx.arc((di * 137) % W, (di * 89) % H, 4 + (di % 3) * 2, 0, 7);
            ctx.fill();
          }
          /* 진행 막대 */
          ctx.fillStyle = 'rgba(0,0,0,.14)'; A.rr(ctx, 30, 6, W - 60, 9, 5); ctx.fill();
          ctx.fillStyle = '#66bb6a';
          A.rr(ctx, 30, 6, (W - 60) * Math.min(1, (next - 1) / Math.max(1, n)), 9, 5); ctx.fill();
          A.text(ctx, playing ? '다음 숫자: ' + Math.min(next, n) : '🔢 순서대로 눌러요!',
            W / 2, 36, 25, '#e65100');
          A.text(ctx, '⏱ ' + Math.floor(time) + '초', W / 2, 60, 16, '#8d6e63');
          cells.forEach(function (c, idx) {
            var dx = (shakeT > 0 && c.num === shakeNum) ? Math.sin(shakeT * 42) * 5 : 0;
            var grow = (popT > 0 && c.num === popNum) ? 1 + popT * 0.35 : 1;
            var w = cell * grow, x = c.cx - w / 2 + dx, y = c.cy - w / 2;
            ctx.fillStyle = c.done ? '#a5d6a7'
              : (wrongT > 0 && c.num === wrongNum) ? '#ef5350'
              : PALETTE[(c.num - 1) % PALETTE.length];
            A.rr(ctx, x, y, w, w, 16); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3;
            A.rr(ctx, x, y, w, w, 16); ctx.stroke();
            if (hintT > 0 && c.num === hintNum && !c.done) {
              ctx.strokeStyle = '#ff1744'; ctx.lineWidth = 4 + Math.sin(hintT * 14) * 1.6;
              A.rr(ctx, x - 3, y - 3, w + 6, w + 6, 18); ctx.stroke();
            }
            if (cursorOn && idx === cursor) {
              ctx.strokeStyle = '#283593'; ctx.lineWidth = 3.5;
              A.rr(ctx, x - 5, y - 5, w + 10, w + 10, 19); ctx.stroke();
            }
            A.text(ctx, c.done ? '✓' : String(c.num), c.cx + dx, c.cy + 1,
              Math.round(cell * 0.42), c.done ? '#2e7d32' : '#fff');
          });
          if (!cells.length) A.emoji(ctx, '🔢', W / 2, H / 2, 60);
          pops.draw(ctx);
        },
        _qa: function () {
          return {
            id: 'numtap', n: n, next: next, mistakes: mistakes, hints: hints,
            time: Math.round(time * 10) / 10, playing: playing, pops: pops.count(),
            cells: cells.map(function (c) {
              return { num: c.num, cx: c.cx, cy: c.cy, done: c.done };
            })
          };
        }
      };
    }
  });
  function numtapKey(d) { return d === 'hard' ? 'hard36' : d; }
  function numtapBest(d) {
    return (App.SD.numtapBest && App.SD.numtapBest[numtapKey(d)]) || 0;
  }

  /* ═════════ 🐾 그림자 맞추기 ═════════ */
  def({
    id: 'shadow', em: '🐾', name: '그림자 맞추기', unit: '점',
    desc: '검은 그림자를 보고 어떤 동물인지 골라요. 쉬움 8 · 보통 10 · 도전 12문제!',
    diffDesc: {
      easy: '보기 3개에 동물 이름도 보여요. 힌트 무제한!',
      normal: '보기 4개, 비슷한 동물도 섞여요',
      hard: '그림자가 좌우로 뒤집히고 비슷한 동물끼리 나와요!'
    },
    guide: '🐾 그림자를 보고 어떤 동물인지 골라요!',
    rewardAt: 80, missionAt: 80,
    diffs: DIFFS3,
    controls: [{ id: 'hint', label: '💡 힌트', aria: '힌트 듣기', wide: true }],
    create: function (A) {
      /* 얼굴만 있는 이모지(🐶🐱 등)는 실루엣이 동그란 덩어리라 서로 구분이 안 돼서
         몸 전체가 보이는 동물로 골랐다. */
      var ANIMALS = [
        { em: '🐕', name: '강아지', g: '집' }, { em: '🐈', name: '고양이', g: '집' },
        { em: '🐇', name: '토끼', g: '집' }, { em: '🦔', name: '고슴도치', g: '집' },
        { em: '🐁', name: '생쥐', g: '집' },
        { em: '🐖', name: '돼지', g: '농장' }, { em: '🐄', name: '소', g: '농장' },
        { em: '🐎', name: '말', g: '농장' }, { em: '🐑', name: '양', g: '농장' },
        { em: '🐓', name: '닭', g: '농장' }, { em: '🦆', name: '오리', g: '농장' },
        { em: '🐐', name: '염소', g: '농장' },
        { em: '🦁', name: '사자', g: '야생' }, { em: '🐅', name: '호랑이', g: '야생' },
        { em: '🐘', name: '코끼리', g: '야생' }, { em: '🦒', name: '기린', g: '야생' },
        { em: '🦊', name: '여우', g: '야생' }, { em: '🦓', name: '얼룩말', g: '야생' },
        { em: '🐆', name: '표범', g: '야생' }, { em: '🦌', name: '사슴', g: '야생' },
        { em: '🐠', name: '물고기', g: '바다' }, { em: '🐙', name: '문어', g: '바다' },
        { em: '🦀', name: '게', g: '바다' }, { em: '🐢', name: '거북이', g: '바다' },
        { em: '🐬', name: '돌고래', g: '바다' }, { em: '🦈', name: '상어', g: '바다' },
        { em: '🐳', name: '고래', g: '바다' }, { em: '🦭', name: '물범', g: '바다' },
        { em: '🦉', name: '부엉이', g: '새' }, { em: '🦅', name: '독수리', g: '새' },
        { em: '🐧', name: '펭귄', g: '새' }, { em: '🦩', name: '플라밍고', g: '새' },
        { em: '🦜', name: '앵무새', g: '새' }, { em: '🦢', name: '백조', g: '새' },
        { em: '🐝', name: '벌', g: '작은' }, { em: '🦋', name: '나비', g: '작은' },
        { em: '🐞', name: '무당벌레', g: '작은' }, { em: '🐌', name: '달팽이', g: '작은' },
        { em: '🐜', name: '개미', g: '작은' }, { em: '🕷️', name: '거미', g: '작은' }
      ];
      var TOTAL_BY = { easy: 8, normal: 10, hard: 12 };
      var HINT_MAX = { easy: 99, normal: 5, hard: 2 };
      var TOTAL = 10;
      var bgImg = null;
      if (window.KIDS_IMG && window.KIDS_IMG.shadowForest) {
        bgImg = new Image();
        bgImg.src = window.KIDS_IMG.shadowForest;
      }
      var questions = [], choices = [], answer = null;
      var pops = A.pops(), results = [];
      var qi = 0, correct = 0, streak = 0, playing = false;
      var feedback = null, lockT = 0, hintUsed = false, hintsLeft = 99;
      var silCache = {};

      /* 이모지를 오프스크린에 그려 검게 칠한 실루엣을 만든다
         (CSS filter보다 기기 호환이 좋다). 실패하면 null → filter로 대체. */
      function silhouette(em) {
        if (em in silCache) return silCache[em];
        var out = null;
        try {
          var c = document.createElement('canvas');
          c.width = 220; c.height = 220;
          var g = c.getContext('2d');
          g.font = '168px serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(em, 110, 118);
          g.globalCompositeOperation = 'source-in';
          g.fillStyle = '#263238';
          g.fillRect(0, 0, 220, 220);
          out = c;
        } catch (e) { out = null; }
        silCache[em] = out;
        return out;
      }
      function hud() {
        A.hud(correct * 10, '🐾 ' + Math.min(qi + 1, TOTAL) + '/' + TOTAL + ' · 맞힘 ' + correct +
          ' · 💡 ' + (hintsLeft > 90 ? '∞' : hintsLeft));
      }
      function choiceBoxes(count) {
        if (count === 3) {
          return [0, 1, 2].map(function (i) {
            return { x: 8 + i * 118, y: 262, w: 108, h: 118 };
          });
        }
        return [
          { x: 14, y: 222, w: 162, h: 98 }, { x: 184, y: 222, w: 162, h: 98 },
          { x: 14, y: 330, w: 162, h: 98 }, { x: 184, y: 330, w: 162, h: 98 }
        ];
      }
      function setupQ() {
        answer = questions[qi];
        var d = A.diff();
        var count = d === 'easy' ? 3 : 4;
        var same = Util.shuffle(ANIMALS.filter(function (a) { return a.em !== answer.em && a.g === answer.g; }));
        var other = Util.shuffle(ANIMALS.filter(function (a) { return a.em !== answer.em && a.g !== answer.g; }));
        /* 쉬움: 다른 무리만(모양이 확 다름) · 보통: 같은 무리 2 + 다른 무리 1
           도전: 전부 같은 무리(비슷한 동물끼리) */
        var picked;
        if (d === 'easy') picked = other.slice(0, count - 1);
        else if (d === 'hard') picked = same.concat(other).slice(0, count - 1);
        else picked = same.slice(0, 2).concat(other).slice(0, count - 1);
        var list = Util.shuffle([answer].concat(picked));
        var boxes = choiceBoxes(count);
        choices = list.map(function (a, i) {
          return {
            em: a.em, name: a.name,
            x: boxes[i].x, y: boxes[i].y, w: boxes[i].w, h: boxes[i].h,
            cx: boxes[i].x + boxes[i].w / 2, cy: boxes[i].y + boxes[i].h / 2
          };
        });
        feedback = null; lockT = 0; hintUsed = false;
        hud();
        A.guide('🐾 그림자는 어떤 동물일까요? (' + (qi + 1) + '/' + TOTAL + ')');
      }
      function finish() {
        playing = false;
        var pass = correct >= Math.ceil(TOTAL * 0.75); /* 쉬움 6/8 · 보통 8/10 · 도전 9/12 */
        A.over(correct * 10,
          TOTAL + '문제 중 ' + correct + '개를 맞혔어요!' +
          (pass ? ' 그림자 박사예요! 🎓' : ' 그림자 모양을 잘 살펴봐요 🐾'),
          { rewarded: pass, mission: pass });
      }
      function pick(idx) {
        if (!playing || lockT > 0 || !choices[idx]) return;
        var c = choices[idx];
        if (c.em === answer.em) {
          correct++; streak++; results.push(true);
          feedback = { idx: idx, ok: true };
          lockT = 0.95;
          pops.add(c.cx, c.y - 6, '+10 ✨', '#43a047');
          A.beep(streak >= 3 ? 'combo' : 'ok');
          A.guide(streak >= 3
            ? '🔥 ' + streak + '연속! 맞혔어요, ' + answer.name + '예요!'
            : '🎉 맞혔어요! ' + answer.name + '예요!');
          A.speak(answer.name + '! 맞혔어요!');
        } else {
          streak = 0; results.push(false);
          var ai = choices.map(function (x) { return x.em; }).indexOf(answer.em);
          feedback = { idx: idx, ok: false, answerIdx: ai };
          lockT = 1.3;
          A.beep('ng');
          A.guide('🙂 아쉬워요! 정답은 ' + answer.name + '예요.');
          A.speak('아쉬워요. 정답은 ' + answer.name + '예요.');
        }
        hud();
      }

      return {
        begin: function () {
          TOTAL = TOTAL_BY[A.diff()] || 10;
          hintsLeft = HINT_MAX[A.diff()] || 5;
          questions = Util.shuffle(ANIMALS).slice(0, TOTAL);
          qi = 0; correct = 0; streak = 0; results = []; playing = true;
          setupQ();
        },
        onBtn: function (id, down) {
          if (!down || id !== 'hint' || !playing || lockT > 0) return;
          if (hintsLeft <= 0) {
            A.beep('ng');
            A.guide('💡 힌트를 다 썼어요! 그림자를 잘 살펴봐요!');
            return;
          }
          hintsLeft--;
          hintUsed = true;
          var msg = A.diff() === 'hard'
            ? '힌트! ' + answer.g + '에서 볼 수 있는 동물이에요.'
            : '힌트! "' + answer.name.charAt(0) + '"(으)로 시작하는 동물이에요.';
          A.guide('💡 ' + msg);
          A.speak(msg);
          A.beep('ok');
        },
        onTap: function (x, y) {
          for (var i = 0; i < choices.length; i++) {
            var c = choices[i];
            if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { pick(i); return; }
          }
        },
        onKey: function (k, down) {
          if (!down) return;
          var idx = parseInt(k, 10) - 1;
          if (idx >= 0 && idx < choices.length) pick(idx);
        },
        update: function (dt) {
          pops.update(dt);
          if (!playing || lockT <= 0) return;
          lockT -= dt;
          if (lockT <= 0) {
            qi++;
            if (qi >= TOTAL) finish();
            else setupQ();
          }
        },
        draw: function (ctx) {
          if (bgImg && bgImg.complete && bgImg.naturalWidth) {
            ctx.drawImage(bgImg, 0, 0, W, H);
            ctx.fillStyle = 'rgba(255,255,255,.28)';
            ctx.fillRect(0, 0, W, H);
          } else {
            A.bg(ctx, '#ede7f6', '#d1c4e9');
          }
          // 진행 점
          for (var i = 0; i < TOTAL; i++) {
            ctx.beginPath();
            ctx.arc(W / 2 + (i - (TOTAL - 1) / 2) * 22, 20, 6, 0, 7);
            ctx.fillStyle = i < results.length ? (results[i] ? '#43a047' : '#e53935')
              : i === qi ? '#ffb300' : 'rgba(255,255,255,.75)';
            ctx.fill();
          }
          // 그림자 카드
          ctx.fillStyle = '#fff8e1';
          A.rr(ctx, 70, 36, 220, 168, 20); ctx.fill();
          ctx.strokeStyle = 'rgba(126,87,194,.45)'; ctx.lineWidth = 3;
          A.rr(ctx, 70, 36, 220, 168, 20); ctx.stroke();
          if (answer) {
            if (feedback) { /* 맞혀도 틀려도 진짜 동물을 보여 준다 */
              A.emoji(ctx, answer.em, W / 2, 118, 118);
              A.text(ctx, answer.name + '!', W / 2, 188, 20, feedback.ok ? '#5e35b1' : '#c62828');
            } else {
              var sil = silhouette(answer.em);
              var silSz = A.diff() === 'hard' ? 148 : 164;
              if (sil) {
                ctx.save();
                ctx.translate(W / 2, 118);
                if (A.diff() === 'hard') ctx.scale(-1, 1); /* 도전: 좌우 뒤집힌 그림자 */
                ctx.drawImage(sil, -silSz / 2, -silSz / 2, silSz, silSz);
                ctx.restore();
              } else {
                ctx.save();
                try { ctx.filter = 'brightness(0)'; } catch (e) {}
                ctx.font = '118px serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(answer.em, W / 2, 118);
                ctx.restore();
              }
              A.text(ctx, '누구일까요?', W / 2, 188, 17, '#8e7cc3');
            }
          }
          // 보기
          choices.forEach(function (c, idx) {
            var dx = (feedback && !feedback.ok && feedback.idx === idx && lockT > 0)
              ? Math.sin(lockT * 36) * 4 : 0;
            var isPicked = feedback && feedback.idx === idx;
            var isAnswer = feedback && !feedback.ok && feedback.answerIdx === idx;
            ctx.fillStyle = (isPicked && feedback.ok) || isAnswer ? '#c8e6c9'
              : isPicked ? '#ffcdd2' : '#ffffff';
            A.rr(ctx, c.x + dx, c.y, c.w, c.h, 18); ctx.fill();
            ctx.strokeStyle = (isPicked && feedback.ok) || isAnswer ? '#43a047'
              : isPicked ? '#e53935' : 'rgba(126,87,194,.4)';
            ctx.lineWidth = isPicked || isAnswer ? 4 : 2.5;
            A.rr(ctx, c.x + dx, c.y, c.w, c.h, 18); ctx.stroke();
            A.emoji(ctx, c.em, c.cx + dx, c.cy - 8, 54);
            /* 쉬움은 이름도 같이 보여 줘서 글자와 동물을 연결하게 한다 */
            if (feedback || A.diff() === 'easy') A.text(ctx, c.name, c.cx + dx, c.cy + 34, 16, '#4527a0');
          });
          if (!choices.length) A.emoji(ctx, '🐾', W / 2, H / 2, 60);
          pops.draw(ctx);
        },
        _qa: function () {
          return {
            id: 'shadow', qi: qi, total: TOTAL, correct: correct, score: correct * 10, hintsLeft: hintsLeft,
            results: results.slice(), pops: pops.count(),
            playing: playing, lock: lockT > 0, hintUsed: hintUsed,
            answer: answer ? answer.em : null,
            choices: choices.map(function (c) {
              return { em: c.em, name: c.name, cx: c.cx, cy: c.cy };
            })
          };
        }
      };
    }
  });

  /* ── 등록 ── */
  window.Arcade2 = {
    open: open, begin: begin, pickDiff: pickDiff, speakGuide: speakGuide, stop: stop, toStart: toStart,
    press: press, tap: tap, drag: drag, swipe: swipe, key: key,
    _qa: function () {
      var q = cur && cur._qa ? cur._qa() : { id: curId };
      q.overlay = overlayMode;
      return q;
    },
    _step: function (dt) { // QA: 한 프레임 진행(업데이트+그리기)
      if (cur && !overlayMode && cur.update) cur.update(dt);
      drawOnce();
    },
    _games: function () { return Object.keys(GAMES); }
  };
  App.openBlocks = function () { open('blocks'); };
  App.openCar = function () { open('car'); };
  App.openNumtap = function () { open('numtap'); };
  App.openShadow = function () { open('shadow'); };
  App.onLeave.push(stop);
  App.Resume.onFlush(function () { if (cur && cur.leave) cur.leave(); });

  /* 기존 아케이드와 #arcade 화면을 공유하므로 서로 멈춰 준다.
     🔊 버튼은 Arcade.speakGuide()를 부르니, 이쪽 게임이 돌 때는
     이쪽 안내를 읽도록 넘겨받는다. */
  if (window.Arcade) {
    var origSpeak = window.Arcade.speakGuide;
    window.Arcade.speakGuide = function () {
      if (curId) speakGuide();
      else if (origSpeak) origSpeak();
    };
    var origOpen = window.Arcade.open;
    if (origOpen) {
      window.Arcade.open = function (id) { stop(); origOpen(id); };
    }
    ['openBubble', 'openStairs', 'openBrick', 'openSnake', 'openCatch', 'openJump', 'openMole']
      .forEach(function (name) {
        var orig = App[name];
        if (!orig) return;
        App[name] = function () { stop(); orig(); };
      });
  }
  bindCanvas();
})();
