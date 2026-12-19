/* kids-app/js/arcade.js — 🕹️ 심플 아케이드 7종 (14단계)
   🫧 거품 몬스터(버블버블 방식) · 🪜 계단 오르기 · 🧱 벽돌깨기 · 🐍 지렁이
   🍎 과일 받기 · 🦖 점프 달리기 · 🔨 두더지 잡기
   공용 셸: 캔버스 360×440 논리 좌표, 큰 터치 버튼, 최고 기록·난이도 저장,
   오래 걸리는 판(거품·벽돌)은 스테이지 자동 저장·이어하기.
   난이도 3단계 통일: 쉬움(5~6살)/보통(7살, 기본)/도전(8~10살).
   저장 키는 기존 arcadeDiff[id]='easy|normal|hard' 그대로(세이브 호환),
   난이도별 최고 기록은 새 필드 arcadeBestDiff[id][diff]에 따로 쌓는다.
   배경 일러스트는 js/img-arcade-bg.js(window.ARCADE_BG)가 있으면 쓰고,
   없으면 기존 그라디언트로 폴백한다(등록 전에도 깨지지 않음). */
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
  function saveBest(id, v) {
    if (!App.SD.arcadeBest) App.SD.arcadeBest = {};
    if (App.SD.arcadeBest[id] === undefined) App.SD.arcadeBest[id] = 0;
    var d = diffOf(id), isBest = false;
    if (!App.SD.arcadeBestDiff) App.SD.arcadeBestDiff = {};
    if (!App.SD.arcadeBestDiff[id]) App.SD.arcadeBestDiff[id] = {};
    if (v > (App.SD.arcadeBestDiff[id][d] || 0)) App.SD.arcadeBestDiff[id][d] = v;
    if (v > App.SD.arcadeBest[id]) { App.SD.arcadeBest[id] = v; isBest = true; }
    App.writeSave();
    return isBest;
  }
  var DIFFS = [
    { id: 'easy', label: '😊 쉬움<br><small>5~6살</small>', name: '쉬움' },
    { id: 'normal', label: '🙂 보통<br><small>7살</small>', name: '보통' },
    { id: 'hard', label: '🔥 도전<br><small>8~10살</small>', name: '도전' }
  ];
  function diffOf(id, def) {
    if (!App.SD.arcadeDiff) App.SD.arcadeDiff = {};
    var d = App.SD.arcadeDiff[id];
    return (d === 'easy' || d === 'normal' || d === 'hard') ? d : (def || (window.Settings ? Settings.difficulty() : 'normal'));
  }
  function diffName(d) {
    for (var i = 0; i < DIFFS.length; i++) if (DIFFS[i].id === d) return DIFFS[i].name;
    return '보통';
  }
  function bestDiff(id, d) {
    var m = App.SD.arcadeBestDiff;
    return (m && m[id] && m[id][d]) || 0;
  }
  function setDiff(id, d) {
    if (!App.SD.arcadeDiff) App.SD.arcadeDiff = {};
    App.SD.arcadeDiff[id] = d; App.writeSave();
  }

  function setHud(score, extra) {
    var s = $id('arc-sc'); if (s) s.textContent = String(score);
    var b = $id('arc-best'); if (b) b.textContent = String(Math.max(best(curId), score));
    var e = $id('arc-extra'); if (e) e.textContent = extra || '';
  }
  function setGuide(t) { var g = $id('arc-guide'); if (g) g.textContent = t; }

  /* 점수 팝업(+10, ✨ 등)이 위로 떠오르며 사라지는 공용 연출 */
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
  var bgImgs = {};
  function bgImg(ctx, key, c1, c2) {
    var src = (typeof window !== 'undefined' && window.ARCADE_BG) ? window.ARCADE_BG[key] : null;
    if (src && typeof Image !== 'undefined') {
      if (!bgImgs[key]) { var im = new Image(); im.src = src; bgImgs[key] = im; }
      var img = bgImgs[key];
      if (img.complete && img.naturalWidth) { ctx.drawImage(img, 0, 0, W, H); return true; }
    }
    bgGrad(ctx, c1, c2);
    return false;
  }
  (function injectStyle() {
    try {
      var st = document.createElement('style');
      st.textContent =
        '#arc-overlay{gap:7px;padding:12px;overflow-y:auto;}' +
        '.arc-ov-em{font-size:42px;}' +
        '.arc-big-btn{padding:11px 24px;}' +
        '.arc-diff-row{flex-wrap:wrap;justify-content:center;}' +
        '.arc-diff-btn{line-height:1.2;padding:7px 10px;min-width:76px;}' +
        '.arc-diff-btn small{font-size:.72rem;opacity:.85;font-weight:normal;}' +
        '.arc-diff-desc{color:rgba(255,255,255,.85);font-size:.85rem;max-width:300px;line-height:1.4;}';
      document.head.appendChild(st);
    } catch (e) {}
  })();
  function bgGrad(ctx, c1, c2) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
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
    var curD = diffOf(meta.id);
    var diffHtml = '<div class="arc-diff-row">' + DIFFS.map(function (d) {
      return '<button class="arc-diff-btn' + (d.id === curD ? ' active' : '') +
        '" onclick="Arcade.pickDiff(\'' + d.id + '\')">' + d.label + '</button>';
    }).join('') + '</div>' +
      (meta.diffDesc && meta.diffDesc[curD]
        ? '<div class="arc-diff-desc">' + diffName(curD) + ' · ' + meta.diffDesc[curD] + '</div>' : '');
    var resumeHtml = resumeInfo
      ? '<button class="gbtn gg arc-big-btn" onclick="Arcade.begin(true)">▶ 이어서 하기 · ' + resumeInfo + '</button>' +
        '<button class="gbtn go arc-big-btn" onclick="Arcade.begin(false)">↻ 처음부터</button>'
      : '<button class="gbtn gg arc-big-btn" onclick="Arcade.begin(false)">▶ 시작!</button>';
    showOverlay(
      '<div class="arc-ov-em">' + meta.em + '</div>' +
      '<div class="arc-ov-title">' + meta.name + '</div>' +
      '<div class="arc-ov-desc">' + meta.desc + '</div>' +
      '<div class="arc-ov-best">🏆 최고 기록 ' + best(meta.id) + meta.unit +
        (bestDiff(meta.id, curD) ? ' · ' + diffName(curD) + ' ' + bestDiff(meta.id, curD) + meta.unit : '') + '</div>' +
      diffHtml + resumeHtml
    );
  }

  function gameOver(meta, score, msg) {
    overlayMode = 'over';
    var isBest = saveBest(meta.id, score);
    setHud(score, '');
    if (meta.missionAt && score >= meta.missionAt && window.Mission) window.Mission.add(meta.id);
    var rewarded = meta.rewardAt && score >= meta.rewardAt;
    showOverlay(
      '<div class="arc-ov-em">' + (rewarded ? '🎉' : meta.em) + '</div>' +
      '<div class="arc-ov-title">' + score + meta.unit + (isBest && score > 0 ? ' 🏆 최고 기록!' : '') + '</div>' +
      '<div class="arc-ov-desc">' + msg + '<br>(' + diffName(diffOf(meta.id)) + ' 단계)</div>' +
      '<button class="gbtn gg arc-big-btn" onclick="Arcade.begin(false)">↻ 한 번 더!</button>' +
      '<button class="gbtn go arc-big-btn" onclick="Arcade.toStart()">🎚️ 난이도 바꾸기</button>' +
      '<button class="gbtn gb arc-big-btn" onclick="App.home()">🏠 홈으로</button>'
    );
    Util.beep(rewarded ? 'win' : 'ok');
    if (rewarded) {
      Util.doConfetti();
      setTimeout(function () { App.earnReward(meta.em, meta.name + ' ' + score + meta.unit + '! 대단해요! 🎉'); }, 350);
    }
  }

  /* ── 엔진 ── */
  function loop(t) {
    raf = requestAnimationFrame(loop);
    var dt = Math.max(0, Math.min(0.05, (t - lastT) / 1000 || 0.016));
    lastT = t;
    var cv = $id('arc-cv');
    if (!cv || !cur) return;
    var ctx = cv.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    if (!overlayMode && cur.update) cur.update(dt);
    if (cur.draw) cur.draw(ctx);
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
        if (cur && cur.onBtn) cur.onBtn(c.id, true);
      };
      var up = function (e) {
        if (e) e.preventDefault();
        b.classList.remove('pressed');
        if (cur && cur.onBtn) cur.onBtn(c.id, false);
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
    stop();
    curId = id;
    App.show('arcade');
    $id('arc-title').textContent = meta.em + ' ' + meta.name;
    setGuide(meta.guide);
    setHud(0, '');
    buildControls(meta);
    cur = meta.create(api(meta));
    if (cur.draw) {
      var ctx = $id('arc-cv').getContext('2d');
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      cur.draw(ctx);
    }
    var resumeInfo = cur.resumeInfo ? cur.resumeInfo() : null;
    startOverlay(meta, resumeInfo);
    startLoop();
  }

  function begin(resume) {
    if (!cur) return;
    hideOverlay();
    if (cur.begin) cur.begin(!!resume);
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
    if (meta) App.speak(meta.guide.replace(/[🫧🪜🧱🐍🍎🦖🔨👆▶◀]/g, ''));
  }

  function api(meta) {
    return {
      meta: meta, W: W, H: H,
      hud: setHud, guide: setGuide,
      over: function (score, msg) { gameOver(meta, score, msg); },
      diff: function () { return diffOf(meta.id); },
      keys: keys, rr: rr, emoji: emoji, bg: bgGrad, bgImg: bgImg,
      beep: function (k) { Util.beep(k); },
      confetti: function () { Util.doConfetti(); },
      pops: makePops
    };
  }

  /* 캔버스 터치/드래그/키보드 */
  function canvasPos(e) {
    var cv = $id('arc-cv');
    var r = cv.getBoundingClientRect();
    var cx = e.touches ? e.touches[0].clientX : e.clientX;
    var cy = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H };
  }
  function bindCanvas() {
    var cv = $id('arc-cv');
    if (!cv || cv._arcBound) return;
    cv._arcBound = true;
    var downPos = null;
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      downPos = canvasPos(e);
      if (cur && !overlayMode && cur.onTap) cur.onTap(downPos.x, downPos.y, true);
      if (cur && !overlayMode && cur.onDrag) cur.onDrag(downPos.x, downPos.y);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!downPos) return;
      e.preventDefault();
      var p = canvasPos(e);
      if (cur && !overlayMode && cur.onDrag) cur.onDrag(p.x, p.y);
      if (cur && !overlayMode && cur.onSwipe) {
        var dx = p.x - downPos.x, dy = p.y - downPos.y;
        if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
          cur.onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
          downPos = p;
        }
      }
    });
    var end = function () { downPos = null; };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    document.addEventListener('keydown', function (e) {
      var scr = $id('arcade');
      if (!scr || !scr.classList.contains('active') || !cur) return;
      var map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'space' };
      var k = map[e.key];
      if (!k) return;
      e.preventDefault();
      if (!keys[k] && cur.onKey && !overlayMode) cur.onKey(k, true);
      keys[k] = true;
    });
    document.addEventListener('keyup', function (e) {
      var map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', ' ': 'space' };
      var k = map[e.key];
      if (k) { keys[k] = false; if (cur && cur.onKey) cur.onKey(k, false); }
    });
  }

  var GAMES = {};
  function def(meta) { GAMES[meta.id] = meta; }

  /* ═════════ 🫧 거품 몬스터 (버블버블 방식) ═════════ */
  def({
    id: 'bubble', em: '🫧', name: '거품 몬스터', unit: '점',
    desc: '거품을 쏘아 몬스터를 가두고, 닿아서 펑! 터뜨려요',
    diffDesc: {
      easy: '몬스터가 적고 느려요. 거품에 오래 갇혀요',
      normal: '몬스터 3마리부터, 단계마다 늘어나요',
      hard: '몬스터가 많고 빠르며 점프해요. 점수 1.5배!'
    },
    guide: '🫧 거품으로 몬스터를 가두고 닿아서 터뜨려요!',
    rewardAt: 300, missionAt: 200,
    controls: [
      { id: 'left', label: '◀', aria: '왼쪽' },
      { id: 'right', label: '▶', aria: '오른쪽' },
      { id: 'jump', label: '⬆ 점프', aria: '점프' },
      { id: 'shoot', label: '🫧 거품!', aria: '거품 쏘기', wide: true }
    ],
    create: function (A) {
      var FLOOR = H - 26;
      var plats = [], player = null, mons = [], bubbles = [], parts = [];
      var stage = 1, score = 0, lives = 5, inv = 0, shootCd = 0, clearT = 0, playing = false;
      var pops = A.pops();
      var held = {};
      var P = null;
      var PARAMS = {
        easy:   { mons: 2, cap: 5, speed: 0.62, trap: 11, trapMin: 7,   lives: 6, shootCd: 0.26, scoreMul: 1,   hop: 0, inv: 2.6 },
        normal: { mons: 3, cap: 6, speed: 1,    trap: 8,  trapMin: 4.5, lives: 5, shootCd: 0.34, scoreMul: 1,   hop: 0, inv: 2.2 },
        hard:   { mons: 4, cap: 7, speed: 1.5,  trap: 6,  trapMin: 3.2, lives: 4, shootCd: 0.34, scoreMul: 1.5, hop: 0.35, inv: 1.8 }
      };
      function trapLimit() { return Math.max(P.trapMin, P.trap - stage * 0.5); }
      var LAYOUTS = [
        [[30, 348, 130], [200, 348, 130], [95, 258, 170], [30, 168, 120], [210, 168, 120]],
        [[20, 348, 110], [230, 348, 110], [110, 262, 140], [20, 176, 130], [210, 176, 130], [120, 92, 120]],
        [[60, 352, 240], [20, 266, 130], [210, 266, 130], [90, 180, 180], [20, 96, 110], [230, 96, 110]]
      ];
      var MON_EM = ['👾', '🦖', '🐙', '👻', '🦀', '🐸'];
      function saved() { var d = App.Resume.get('arc-bubble'); return (d && d.stage > 1) ? d : null; }
      function persist() {
        if (stage > 1) App.Resume.save('arc-bubble', { stage: stage, score: score, lives: lives, diff: A.diff() });
      }
      function setupStage() {
        var lay = LAYOUTS[(stage - 1) % LAYOUTS.length];
        plats = lay.map(function (p) { return { x: p[0], y: p[1], w: p[2] }; });
        player = { x: 50, y: FLOOR - 20, vx: 0, vy: 0, dir: 1, ground: true };
        mons = []; bubbles = []; parts = []; clearT = 0;
        var n = Math.min(P.mons + stage - 1, P.cap);
        for (var i = 0; i < n; i++) {
          var p = plats[i % plats.length];
          mons.push({
            x: p.x + 24 + (i * 53) % Math.max(30, p.w - 48), y: p.y - 18,
            vx: (i % 2 ? -1 : 1) * (26 + stage * 5) * P.speed, vy: 0, hopT: 1.5 + Math.random() * 2,
            em: MON_EM[(stage + i) % MON_EM.length], trapped: 0, angry: false, wob: Math.random() * 6
          });
        }
        A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
        A.guide('🫧 ' + stage + '단계! 몬스터 ' + n + '마리를 거품에 가둬요!' +
          (stage === 1 ? ' ⬆ 점프로 발판에 올라 같은 높이에서 쏘세요!' : '') +
          (P.hop ? ' 점프하는 몬스터 조심!' : ''));
      }
      function burst(x, y, em) {
        for (var i = 0; i < 8; i++) {
          parts.push({ x: x, y: y, vx: (Math.random() - .5) * 190, vy: -Math.random() * 170 - 30, em: em, t: .8 });
        }
      }
      function landOn(e, prevBottom) {
        // 바닥/발판 착지
        if (e.vy >= 0) {
          for (var i = 0; i < plats.length; i++) {
            var p = plats[i];
            if (e.x > p.x - 8 && e.x < p.x + p.w + 8 && prevBottom <= p.y + 6 && e.y + 18 >= p.y) {
              e.y = p.y - 18; e.vy = 0; return true;
            }
          }
          if (e.y + 18 >= FLOOR) { e.y = FLOOR - 18; e.vy = 0; return true; }
        }
        return false;
      }
      return {
        resumeInfo: function () { var d = saved(); return d ? d.stage + '단계 · ' + d.score + '점' : null; },
        leave: function () { if (playing) persist(); playing = false; },
        begin: function (resume) {
          var d = resume ? saved() : null;
          if (d && d.diff && PARAMS[d.diff]) setDiff('bubble', d.diff); /* 이어하기는 저장된 난이도로 */
          P = PARAMS[A.diff()];
          stage = d ? d.stage : 1; score = d ? d.score : 0; lives = d ? Math.max(3, d.lives) : P.lives;
          if (!resume) App.Resume.clear('arc-bubble');
          inv = 0; playing = true;
          setupStage();
        },
        onBtn: function (id, down) {
          held[id] = down;
          if (!down || !playing) return;
          if (id === 'jump' && player.ground) { player.vy = -430; player.ground = false; A.beep('ok'); }
          if (id === 'shoot' && shootCd <= 0) {
            shootCd = P.shootCd;
            bubbles.push({ x: player.x + player.dir * 24, y: player.y, vx: player.dir * 235, t: 0, mon: null });
            A.beep('combo');
          }
        },
        onKey: function (k, down) {
          if (k === 'left') this.onBtn('left', down);
          else if (k === 'right') this.onBtn('right', down);
          else if (k === 'up') this.onBtn('jump', down);
          else if (k === 'space') this.onBtn('shoot', down);
        },
        update: function (dt) {
          if (!playing) return;
          pops.update(dt);
          if (clearT > 0) {
            clearT -= dt;
            parts = parts.filter(function (p) {
              p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
              return p.t > 0;
            });
            if (clearT <= 0) { stage++; lives = Math.min(P.lives, lives + 1); persist(); setupStage(); }
            return;
          }
          shootCd -= dt; inv -= dt;
          var move = (held.right || A.keys.right ? 1 : 0) - (held.left || A.keys.left ? 1 : 0);
          player.vx = move * 175;
          if (move) player.dir = move;
          var prevB = player.y + 18;
          player.x = Math.max(18, Math.min(W - 18, player.x + player.vx * dt));
          player.vy += 1050 * dt;
          player.y += player.vy * dt;
          player.ground = landOn(player, prevB);
          if (player.ground && held.jump) { player.vy = -430; player.ground = false; }
          if (player.y < 24) { player.y = 24; player.vy = Math.max(player.vy, 0); }

          bubbles = bubbles.filter(function (b) {
            b.t += dt;
            if (b.mon) {
              b.y -= 42 * dt; b.x += Math.sin(b.t * 5) * 14 * dt;
              b.mon.x = b.x; b.mon.y = b.y;
              if (b.y < 40) b.y = 40;
              if (b.t > trapLimit()) { // 탈출!
                b.mon.trapped = 0; b.mon.angry = true;
                b.mon.vx = (b.mon.vx < 0 ? -1 : 1) * (55 + stage * 7) * P.speed;
                b.mon.vy = 0;
                A.guide('😡 몬스터가 거품에서 빠져나왔어요! 다시 가둬요!');
                return false;
              }
              if (Math.hypot(player.x - b.x, player.y - b.y) < 42) { // 터뜨리기!
                var pts = Math.round(100 * P.scoreMul);
                score += pts; burst(b.x, b.y, '⭐'); A.beep('combo');
                pops.add(b.x, b.y - 34, '+' + pts + ' 펑!', '#ffd93d');
                mons.splice(mons.indexOf(b.mon), 1);
                A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
                if (!mons.length) {
                  score += 50 * stage; clearT = 1.6;
                  pops.add(W / 2, 140, '단계 보너스 +' + (50 * stage), '#a5d6a7');
                  A.confetti(); A.beep('win');
                  A.guide('🎉 ' + stage + '단계 완료! 다음 단계로 가요!');
                  A.hud(score, '⭐ ' + stage + '단계 완료!');
                }
                return false;
              }
              return true;
            }
            /* 거품이 살짝 위로 휘어 올라가 위 발판 몬스터도 가둘 수 있다 */
            if (b.t < 0.85) { b.x += b.vx * dt * (b.t < 0.35 ? 1 : 0.55); if (b.t > 0.3) b.y -= 38 * dt; }
            else b.y -= 55 * dt;
            if (b.x < 14 || b.x > W - 14) b.vx = 0;
            for (var i = 0; i < mons.length; i++) {
              var m = mons[i];
              if (!m.trapped && Math.hypot(m.x - b.x, m.y - b.y) < 40) {
                m.trapped = 1; b.mon = m; b.t = 0; b.vx = 0;
                A.beep('ok'); A.guide('🫧 가뒀어요! 닿아서 펑 터뜨려요!');
                return true;
              }
            }
            return b.t < 2.6 && b.y > 16;
          });

          mons.forEach(function (m) {
            if (m.trapped) return;
            m.wob += dt * 6;
            if (P.hop) {
              m.hopT -= dt;
              if (m.hopT <= 0) {
                m.hopT = 1.6 + Math.random() * 2.2;
                if (Math.random() < P.hop && m.vy === 0) m.vy = -400;
              }
            }
            var pb = m.y + 18;
            m.x += m.vx * dt;
            m.vy += 1050 * dt; m.y += m.vy * dt;
            var on = landOn(m, pb);
            if (m.x < 18) { m.x = 18; m.vx = Math.abs(m.vx); }
            if (m.x > W - 18) { m.x = W - 18; m.vx = -Math.abs(m.vx); }
            if (on) {
              // 발판 끝에서 방향 전환
              var support = m.y + 18 >= FLOOR - 1;
              if (!support) {
                for (var i = 0; i < plats.length; i++) {
                  var p = plats[i];
                  if (Math.abs(m.y + 18 - p.y) < 3 && m.x > p.x - 4 && m.x < p.x + p.w + 4) {
                    support = true;
                    if (m.x < p.x + 14) m.vx = Math.abs(m.vx);
                    if (m.x > p.x + p.w - 14) m.vx = -Math.abs(m.vx);
                  }
                }
              }
            }
            if (inv <= 0 && Math.hypot(player.x - m.x, player.y - m.y) < 30) {
              lives--; inv = P.inv || 2.2; A.beep('ng');
              burst(player.x, player.y, '💫');
              player.x = 50; player.y = FLOOR - 20; player.vy = 0;
              A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
              if (lives <= 0) {
                playing = false; App.Resume.clear('arc-bubble');
                A.over(score, stage + '단계까지 갔어요! 거품으로 먼저 가두면 안전해요 🫧');
              } else A.guide('💫 앗! ❤️ ' + lives + '개 남았어요. 거품부터 쏘세요!');
            }
          });
          parts = parts.filter(function (p) {
            p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
            return p.t > 0;
          });
        },
        draw: function (ctx) {
          var hasBg = A.bgImg(ctx, 'bubble', '#1a2a6c', '#3a7bd5');
          if (!hasBg) {
            ctx.fillStyle = 'rgba(255,255,255,.14)';
            for (var i = 0; i < 26; i++) {
              ctx.beginPath();
              ctx.arc((i * 67) % W, (i * 113) % (H - 60), 2.2, 0, 7); ctx.fill();
            }
          }
          plats.forEach(function (p) {
            ctx.fillStyle = 'rgba(0,0,0,.25)'; A.rr(ctx, p.x + 2, p.y + 4, p.w, 13, 6); ctx.fill();
            ctx.fillStyle = '#ff8fab'; A.rr(ctx, p.x, p.y, p.w, 13, 6); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.55)'; A.rr(ctx, p.x, p.y, p.w, 5, 3); ctx.fill();
          });
          if (!hasBg) {
            ctx.fillStyle = '#2d6a4f'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
            ctx.fillStyle = '#40916c'; ctx.fillRect(0, FLOOR, W, 6);
          } else {
            ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(0, FLOOR, W, 3);
          }
          if (!player) { A.emoji(ctx, '🐲', W / 2, H / 2, 64); return; }
          bubbles.forEach(function (b) {
            ctx.beginPath(); ctx.arc(b.x, b.y, b.mon ? 27 : 17, 0, 7);
            ctx.fillStyle = 'rgba(173,232,255,.42)'; ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.4; ctx.stroke();
            ctx.beginPath(); ctx.arc(b.x - 7, b.y - 8, 5, 0, 7);
            ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
          });
          mons.forEach(function (m) {
            var bob = m.trapped ? Math.sin(m.wob) * 2 : Math.abs(Math.sin(m.wob)) * -3;
            var warn = 0;
            if (m.trapped && P) {
              var wb = bubbles.filter(function (x) { return x.mon === m; })[0];
              if (wb && wb.t / trapLimit() > 0.7) warn = Math.sin(wb.t * 40) * 2.5; /* 탈출 임박 흔들림 */
            }
            A.emoji(ctx, m.angry && !m.trapped ? '😡' : m.em, m.x + warn, m.y + bob, 36, m.vx > 0);
            if (m.trapped && P) {
              var limit = trapLimit();
              var b = bubbles.filter(function (x) { return x.mon === m; })[0];
              if (b) {
                ctx.fillStyle = 'rgba(255,255,255,.35)';
                A.rr(ctx, m.x - 20, m.y - 38, 40, 6, 3); ctx.fill();
                ctx.fillStyle = b.t / limit > 0.7 ? '#ff5252' : '#ffd93d';
                A.rr(ctx, m.x - 20, m.y - 38, 40 * Math.max(0, 1 - b.t / limit), 6, 3); ctx.fill();
              }
            }
          });
          if (!(inv > 0 && Math.floor(inv * 8) % 2 === 0)) {
            A.emoji(ctx, '🐲', player.x, player.y, 40, player.dir < 0);
          }
          parts.forEach(function (p) { A.emoji(ctx, p.em, p.x, p.y, 17); });
          pops.draw(ctx);
          if (clearT > 0) {
            ctx.fillStyle = '#fff'; ctx.font = 'bold 30px Jua,sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('🎉 단계 완료!', W / 2, 90);
          }
        },
        _qa: function () { return { stage: stage, score: score, lives: lives, mons: mons.length, trapped: mons.filter(function(m){return m.trapped;}).length, px: player ? Math.round(player.x) : 0, py: player ? Math.round(player.y) : 0, playing: playing, diff: A.diff(), monSpeed: P ? Math.round((26 + stage * 5) * P.speed) : 0, trapLimit: P ? trapLimit() : 0,
          monList: mons.map(function (m) { return { x: Math.round(m.x), y: Math.round(m.y), trapped: !!m.trapped }; }),
          pops: pops.count() }; }
      };
    }
  });

  /* ═════════ 🪜 계단 오르기 ═════════ */
  def({
    id: 'stairs', em: '🪜', name: '계단 오르기', unit: '층',
    desc: '계단 방향에 맞춰 버튼을 눌러 계속 올라가요',
    diffDesc: {
      easy: '시간이 천천히 줄고, 실수 1번은 봐줘요',
      normal: '꺾이는 계단을 잘 보고 눌러요',
      hard: '시간이 빨리 줄고 자주 꺾여요. 25층부터 화살표가 사라져요!'
    },
    guide: '🪜 계단이 꺾이면 방향 바꿔 오르기 버튼을 눌러요!',
    rewardAt: 30, missionAt: 20,
    controls: [
      { id: 'turn', label: '↩ 방향 바꿔 오르기', aria: '방향 바꿔 오르기', wide: true },
      { id: 'go', label: '⬆ 그대로 오르기', aria: '그대로 오르기', wide: true }
    ],
    create: function (A) {
      var steps = [], idx = 0, dir = 1, floor = 0, gauge = 100, playing = false, hop = 0, shake = 0, forgiven = false;
      var pops = A.pops(), t = 0;
      var P = null;
      var PARAMS = {
        easy:   { turnP: 0.18, drain: 2.4, grow: 0.03,  gain: 10, forgive: true,  hintUntil: 9999 },
        normal: { turnP: 0.32, drain: 4.2, grow: 0.055, gain: 7,  forgive: false, hintUntil: 9999 },
        hard:   { turnP: 0.46, drain: 6.4, grow: 0.09,  gain: 5.5, forgive: false, hintUntil: 25 }
      };
      function gen() {
        steps = [{ x: 0, y: 0 }];
        var d = 1, x = 0;
        for (var i = 1; i < 400; i++) {
          if (Math.random() < P.turnP) d = -d;
          x += d;
          steps.push({ x: x, y: i, dir: d });
        }
      }
      function stepOnce(turn) {
        if (!playing) return;
        var next = steps[idx + 1];
        var wantTurn = next.dir !== dir;
        if (turn !== wantTurn) {
          if (P.forgive && !forgiven) {
            forgiven = true; shake = 1; gauge = Math.max(20, gauge - 14); A.beep('ng');
            pops.add(W / 2, 120, '😅 한 번 봐줄게요!', '#ffd93d');
            A.guide('😅 괜찮아요! 한 번 봐줄게요. 계단 방향을 다시 봐요!');
            return;
          }
          playing = false; shake = 1; A.beep('ng');
          A.over(floor, floor + '층까지 올랐어요! 계단이 꺾이는 곳을 잘 봐요 🪜');
          return;
        }
        dir = next.dir; idx++; floor++; hop = 1;
        gauge = Math.min(100, gauge + P.gain);
        A.beep(floor % 10 === 0 ? 'combo' : 'ok');
        if (floor % 10 === 0) {
          A.guide('🎉 ' + floor + '층! 계속 올라가요!');
          pops.add(W / 2, 110, '⭐ ' + floor + '층!', '#ffd93d');
        }
        A.hud(floor, '🪜 ' + floor + '층');
        if (idx > steps.length - 60) gen2();
      }
      function gen2() {
        var last = steps[steps.length - 1], d = last.dir || dir, x = last.x;
        for (var i = 0; i < 200; i++) {
          if (Math.random() < P.turnP) d = -d;
          x += d;
          steps.push({ x: x, y: steps.length, dir: d });
        }
      }
      return {
        begin: function () {
          P = PARAMS[A.diff()];
          gen(); idx = 0; dir = steps[1].dir; floor = 0; gauge = 100; playing = true; hop = 0; forgiven = false;
          A.hud(0, '🪜 0층');
          A.guide('🪜 계단 방향을 보고 버튼을 눌러요!');
        },
        onBtn: function (id, down) { if (down) stepOnce(id === 'turn'); },
        onKey: function (k, down) {
          if (!down) return;
          if (k === 'up' || k === 'space') stepOnce(false);
          if (k === 'left' || k === 'right') stepOnce(true);
        },
        onTap: function (x) { stepOnce(x < W / 2); },
        update: function (dt) {
          t += dt; pops.update(dt);
          hop = Math.max(0, hop - dt * 5);
          shake = Math.max(0, shake - dt * 3);
          if (!playing) return;
          gauge -= dt * (P.drain + floor * P.grow);
          if (gauge <= 0) {
            playing = false; A.beep('ng');
            A.over(floor, '시간이 다 됐어요! ' + floor + '층까지 올랐어요 🪜');
          }
        },
        draw: function (ctx) {
          var hasBg = A.bgImg(ctx, 'stairs', '#87ceeb', '#e0f6ff');
          if (!hasBg) {
            ctx.fillStyle = 'rgba(255,255,255,.85)';
            for (var i = 0; i < 5; i++) {
              var cy = ((i * 97 + floor * 14) % (H + 60)) - 30;
              var cx = (i * 83 + 30) % W;
              ctx.beginPath(); ctx.ellipse(cx, cy, 34, 14, 0, 0, 7); ctx.fill();
              ctx.beginPath(); ctx.ellipse(cx + 22, cy + 4, 24, 11, 0, 0, 7); ctx.fill();
            }
          }
          if (!steps.length) { A.emoji(ctx, '🐰', W / 2, H / 2, 60); return; }
          var curS = steps[idx];
          var ox = W / 2 - curS.x * 40 + (shake ? (Math.random() - .5) * 8 * shake : 0);
          var oy = H - 110 + idx * 34;
          for (var j = Math.max(0, idx - 3); j < Math.min(steps.length, idx + 11); j++) {
            var s = steps[j];
            var sx = ox + s.x * 40, sy = oy - s.y * 34;
            if (sy < -50 || sy > H + 40) continue;
            ctx.fillStyle = 'rgba(90,120,180,.28)';
            A.rr(ctx, sx - 28, sy + 5, 60, 16, 5); ctx.fill();
            ctx.fillStyle = j === idx ? '#ffd93d' : j < idx ? '#b8b8d0' : '#ff8fab';
            A.rr(ctx, sx - 30, sy, 60, 16, 5); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.5)';
            A.rr(ctx, sx - 30, sy, 60, 5, 3); ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,.18)';
            A.rr(ctx, sx - 30, sy + 11, 60, 5, 3); ctx.fill();
            if (j > 0 && j % 10 === 0) A.emoji(ctx, '⭐', sx + 24, sy - 8, 15);
            if (j === idx + 1 && (!P || floor < P.hintUntil)) {
              ctx.fillStyle = '#e63946'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
              ctx.fillText(s.dir > 0 ? '↗' : '↖', sx, sy - 16 + Math.sin(t * 6) * 3);
            }
          }
          var px = ox + curS.x * 40, py = oy - curS.y * 34 - 22 - Math.sin(hop * Math.PI) * 14;
          A.emoji(ctx, '🐰', px, py, 42, dir < 0);
          // 시간 게이지
          ctx.fillStyle = 'rgba(0,0,0,.22)'; A.rr(ctx, 30, 16, W - 60, 16, 8); ctx.fill();
          ctx.fillStyle = gauge < 28 ? '#ff5252' : '#51cf66';
          A.rr(ctx, 30, 16, (W - 60) * Math.max(0, gauge) / 100, 16, 8); ctx.fill();
          if (gauge < 28 && playing) { /* 시간 부족 경고 테두리 */
            ctx.strokeStyle = 'rgba(255,60,60,' + (0.45 + Math.sin(t * 10) * 0.35) + ')';
            ctx.lineWidth = 4; A.rr(ctx, 4, 4, W - 8, H - 8, 14); ctx.stroke();
          }
          ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Jua,sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⏱ ' + floor + '층', W / 2, 29);
          if (floor < 8 && playing) { /* 캔버스 탭 영역 안내 (처음에만) */
            ctx.fillStyle = 'rgba(40,60,120,.55)';
            A.rr(ctx, 14, H - 44, 150, 30, 15); ctx.fill();
            A.rr(ctx, W - 164, H - 44, 150, 30, 15); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Jua,sans-serif';
            ctx.fillText('↩ 왼쪽 탭: 방향 바꾸기', 89, H - 28);
            ctx.fillText('오른쪽 탭: 그대로 ⬆', W - 89, H - 28);
          }
          pops.draw(ctx);
        },
        _qa: function () { return { floor: floor, gauge: Math.round(gauge), playing: playing, dir: dir, nextDir: steps[idx + 1] ? steps[idx + 1].dir : dir, diff: A.diff(), turnP: P ? P.turnP : 0, drain: P ? P.drain : 0, forgiven: forgiven }; }
      };
    }
  });

  /* ═════════ 🧱 벽돌깨기 ═════════ */
  def({
    id: 'brick', em: '🧱', name: '벽돌깨기', unit: '점',
    desc: '막대를 움직여 공을 튕기고 벽돌을 모두 깨요',
    diffDesc: {
      easy: '막대가 넓고 공이 느려요. 목숨 4개!',
      normal: '단계마다 벽돌이 늘고 공이 빨라져요',
      hard: '막대가 좁고 공이 빨라요. 단단한 벽돌이 많아요!'
    },
    guide: '🧱 손가락으로 막대를 움직여 공을 받아요!',
    rewardAt: 300, missionAt: 200,
    controls: [
      { id: 'left', label: '◀', aria: '왼쪽' },
      { id: 'launch', label: '🚀 공 쏘기', aria: '공 쏘기', wide: true },
      { id: 'right', label: '▶', aria: '오른쪽' }
    ],
    create: function (A) {
      var paddle = { x: W / 2, w: 84 }, ball = null, bricks = [], stage = 1, score = 0, lives = 3, playing = false, held = {};
      var pops = A.pops(), parts = [], paddleFlash = 0, t = 0;
      var P = null;
      var PARAMS = {
        easy:   { paddleW: 106, ballSp: 212, ballGrow: 16, cap: 370, lives: 4, rowBase: 2, rowCap: 6, hpStage: 5, hpRows: 1, shrink: 0 },
        normal: { paddleW: 84,  ballSp: 255, ballGrow: 22, cap: 430, lives: 3, rowBase: 3, rowCap: 7, hpStage: 3, hpRows: 1, shrink: 0 },
        hard:   { paddleW: 66,  ballSp: 318, ballGrow: 26, cap: 540, lives: 3, rowBase: 4, rowCap: 8, hpStage: 2, hpRows: 2, shrink: 3 }
      };
      var COLS = 6, BW = 54, BH = 24, BX = (W - COLS * BW) / 2, BY = 56;
      var COLORS = ['#ff595e', '#ff924c', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'];
      function saved() { var d = App.Resume.get('arc-brick'); return (d && d.stage > 1) ? d : null; }
      function persist() { if (stage > 1) App.Resume.save('arc-brick', { stage: stage, score: score, lives: lives, diff: A.diff() }); }
      function setup() {
        bricks = [];
        paddle.w = Math.max(52, P.paddleW - (stage - 1) * P.shrink);
        paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, paddle.x));
        var rows = Math.min(P.rowBase + stage, P.rowCap);
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < COLS; c++) {
            var pattern = (stage - 1) % 3;
            if (pattern === 1 && (r + c) % 2 === 0 && r > 0) continue;
            if (pattern === 2 && c === 2 && r < rows - 1) continue;
            var hp = (stage >= P.hpStage && r < P.hpRows) ? 2 : 1;
            bricks.push({
              x: BX + c * BW, y: BY + r * (BH + 5), hp: hp, maxHp: hp,
              col: COLORS[r % COLORS.length], em: ['⭐', '🍎', '🌸', '🍋', '🍇', '🍊'][c]
            });
          }
        }
        ball = { x: paddle.x, y: H - 64, vx: 0, vy: 0, stuck: true };
        A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
        A.guide('🧱 ' + stage + '단계! 공 쏘기를 눌러요!');
      }
      function launch() {
        if (!ball || !ball.stuck) return;
        var sp = P.ballSp + stage * P.ballGrow;
        var ang = -Math.PI / 2 + (Math.random() - .5) * 0.7;
        ball.vx = Math.cos(ang) * sp; ball.vy = Math.sin(ang) * sp; ball.stuck = false;
        A.beep('ok');
      }
      return {
        resumeInfo: function () { var d = saved(); return d ? d.stage + '단계 · ' + d.score + '점' : null; },
        leave: function () { if (playing) persist(); playing = false; },
        begin: function (resume) {
          var d = resume ? saved() : null;
          if (d && d.diff && PARAMS[d.diff]) setDiff('brick', d.diff); /* 이어하기는 저장된 난이도로 */
          P = PARAMS[A.diff()];
          stage = d ? d.stage : 1; score = d ? d.score : 0; lives = d ? Math.max(2, d.lives) : P.lives;
          if (!resume) App.Resume.clear('arc-brick');
          paddle.x = W / 2; playing = true; setup();
        },
        onBtn: function (id, down) {
          held[id] = down;
          if (id === 'launch' && down) launch();
        },
        onDrag: function (x) { paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, x)); },
        onTap: function () { launch(); },
        onKey: function (k, down) {
          if (k === 'left') held.left = down;
          if (k === 'right') held.right = down;
          if (k === 'space' && down) launch();
        },
        update: function (dt) {
          /* 프레임이 느려도 공이 막대를 뚫고 지나가지 않게 잘게 쪼개 계산 */
          if (dt > 0.009) {
            var n = Math.ceil(dt / 0.008);
            for (var si = 0; si < n; si++) this.update(dt / n);
            return;
          }
          if (!playing || !ball) return;
          t += dt; pops.update(dt); paddleFlash = Math.max(0, paddleFlash - dt);
          parts = parts.filter(function (p) {
            p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
            return p.t > 0;
          });
          var mv = (held.right || A.keys.right ? 1 : 0) - (held.left || A.keys.left ? 1 : 0);
          paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, paddle.x + mv * 330 * dt));
          if (ball.stuck) { ball.x = paddle.x; ball.y = H - 64; return; }
          ball.x += ball.vx * dt; ball.y += ball.vy * dt;
          if (ball.x < 11) { ball.x = 11; ball.vx = Math.abs(ball.vx); }
          if (ball.x > W - 11) { ball.x = W - 11; ball.vx = -Math.abs(ball.vx); }
          if (ball.y < 11) { ball.y = 11; ball.vy = Math.abs(ball.vy); }
          // 패들
          if (ball.vy > 0 && ball.y > H - 58 && ball.y < H - 34 && Math.abs(ball.x - paddle.x) < paddle.w / 2 + 8) {
            var rel = (ball.x - paddle.x) / (paddle.w / 2);
            var sp = Math.min(P.cap, Math.hypot(ball.vx, ball.vy) * 1.012);
            var ang = -Math.PI / 2 + rel * 1.05;
            ball.vx = Math.cos(ang) * sp; ball.vy = Math.sin(ang) * sp;
            ball.y = H - 58; A.beep('ok'); paddleFlash = 0.16;
          }
          // 벽돌
          for (var i = bricks.length - 1; i >= 0; i--) {
            var b = bricks[i];
            if (ball.x > b.x - 9 && ball.x < b.x + BW - 4 + 9 && ball.y > b.y - 9 && ball.y < b.y + BH + 9) {
              var overlapTop = (ball.y + 9) - b.y, overlapBot = (b.y + BH) - (ball.y - 9);
              var overlapL = (ball.x + 9) - b.x, overlapR = (b.x + BW - 4) - (ball.x - 9);
              var minO = Math.min(overlapTop, overlapBot, overlapL, overlapR);
              if (minO === overlapTop || minO === overlapBot) ball.vy = -ball.vy;
              else ball.vx = -ball.vx;
              b.hp--;
              if (b.hp <= 0) {
                bricks.splice(i, 1); score += 20; A.beep('combo');
                pops.add(b.x + (BW - 4) / 2, b.y, '+20', '#ffd93d');
                for (var pi = 0; pi < 6; pi++) {
                  parts.push({ x: b.x + (BW - 4) / 2, y: b.y + BH / 2,
                    vx: (Math.random() - .5) * 170, vy: -Math.random() * 130 - 20,
                    col: b.col, t: 0.55 });
                }
              } else {
                score += 10; A.beep('ok');
                pops.add(b.x + (BW - 4) / 2, b.y, '+10 💎', '#b3e5fc');
              }
              A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
              break;
            }
          }
          if (!bricks.length) {
            score += 50 * stage; stage++; lives = Math.min(4, lives + 1);
            A.confetti(); A.beep('win'); persist(); setup();
            A.guide('🎉 벽돌을 다 깼어요! ' + stage + '단계예요!');
            return;
          }
          if (ball.y > H + 16) {
            lives--; A.beep('ng');
            if (lives <= 0) {
              playing = false; App.Resume.clear('arc-brick');
              A.over(score, stage + '단계까지 갔어요! 막대를 공 아래로 움직여요 🧱');
            } else {
              ball = { x: paddle.x, y: H - 64, vx: 0, vy: 0, stuck: true };
              A.hud(score, '⭐ ' + stage + '단계 · ❤️ ' + lives);
              A.guide('💫 공을 놓쳤어요. ❤️ ' + lives + '개 남았어요!');
            }
          }
        },
        draw: function (ctx) {
          A.bg(ctx, '#23234d', '#4a4e8f');
          ctx.fillStyle = 'rgba(255,255,255,.5)';
          for (var si = 0; si < 34; si++) {
            var sx2 = (si * 53 + 17) % W, sy2 = (si * 89 + 11) % H;
            ctx.beginPath(); ctx.arc(sx2, sy2, si % 5 === 0 ? 2 : 1.2, 0, 7); ctx.fill();
          }
          A.emoji(ctx, '🌙', W - 34, 30, 30);
          bricks.forEach(function (b) {
            ctx.fillStyle = 'rgba(0,0,0,.3)'; A.rr(ctx, b.x + 2, b.y + 3, BW - 4, BH, 6); ctx.fill();
            ctx.fillStyle = b.col; A.rr(ctx, b.x, b.y, BW - 4, BH, 6); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.35)'; A.rr(ctx, b.x, b.y, BW - 4, 8, 4); ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,.16)'; A.rr(ctx, b.x, b.y + BH - 5, BW - 4, 5, 3); ctx.fill();
            if (b.hp > 1) A.emoji(ctx, '💎', b.x + (BW - 4) / 2, b.y + BH / 2, 15);
            else A.emoji(ctx, b.em, b.x + (BW - 4) / 2, b.y + BH / 2, 14);
            if (b.maxHp > 1 && b.hp < b.maxHp) {
              ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(b.x + 12, b.y + 3); ctx.lineTo(b.x + 22, b.y + 12); ctx.lineTo(b.x + 16, b.y + BH - 3);
              ctx.moveTo(b.x + BW - 16, b.y + 4); ctx.lineTo(b.x + BW - 24, b.y + 14);
              ctx.stroke();
            }
          });
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          A.rr(ctx, paddle.x - paddle.w / 2 + 2, H - 42, paddle.w, 15, 8); ctx.fill();
          ctx.fillStyle = paddleFlash > 0 ? '#fff9c4' : '#ffd93d';
          A.rr(ctx, paddle.x - paddle.w / 2, H - 46, paddle.w, 15, 8); ctx.fill();
          parts.forEach(function (p) {
            ctx.fillStyle = p.col;
            ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill();
          });
          ctx.fillStyle = '#ff8fab';
          A.rr(ctx, paddle.x - paddle.w / 2, H - 46, paddle.w, 6, 3); ctx.fill();
          ctx.fillStyle = '#5d4037';
          ctx.beginPath(); ctx.arc(paddle.x - 9, H - 36, 2.2, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(paddle.x + 9, H - 36, 2.2, 0, 7); ctx.fill();
          ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(paddle.x, H - 37, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
          if (ball) {
            ctx.beginPath(); ctx.arc(ball.x, ball.y, 10, 0, 7);
            ctx.fillStyle = '#fff'; ctx.fill();
            ctx.strokeStyle = '#ff595e'; ctx.lineWidth = 2.5; ctx.stroke();
            ctx.beginPath(); ctx.arc(ball.x - 3, ball.y - 3, 3, 0, 7);
            ctx.fillStyle = 'rgba(255,89,94,.5)'; ctx.fill();
            if (ball.stuck) {
              ctx.fillStyle = '#fff'; ctx.font = 'bold 16px Jua,sans-serif'; ctx.textAlign = 'center';
              ctx.fillText('🚀 공 쏘기를 눌러요!', W / 2, H - 92 + Math.sin(t * 5) * 3);
            }
          }
          pops.draw(ctx);
        },
        _qa: function () { return { stage: stage, score: score, lives: lives, bricks: bricks.length, ballX: ball ? Math.round(ball.x) : 0, ballY: ball ? Math.round(ball.y) : 0, stuck: ball ? ball.stuck : true, playing: playing, diff: A.diff(), paddleW: paddle.w, ballSpeed: P ? P.ballSp + stage * P.ballGrow : 0, pops: pops.count() }; }
      };
    }
  });

  /* ═════════ 🐍 지렁이 게임 ═════════ */
  def({
    id: 'snake', em: '🐍', name: '지렁이 게임', unit: '점',
    desc: '사과를 먹고 길어져요. 몸통에 닿으면 안 돼요!',
    diffDesc: {
      easy: '천천히 움직이고 벽을 통과해요',
      normal: '벽과 몸통에 닿으면 끝나요',
      hard: '빠르고 바위 장애물이 있어요. 사과 점수 2배!'
    },
    guide: '🐍 손가락으로 쓱 밀거나 버튼으로 방향을 바꿔요!',
    rewardAt: 100, missionAt: 50,
    controls: [
      { id: 'left', label: '◀', aria: '왼쪽' },
      { id: 'up', label: '⬆', aria: '위' },
      { id: 'down', label: '⬇', aria: '아래' },
      { id: 'right', label: '▶', aria: '오른쪽' }
    ],
    create: function (A) {
      var COLS = 15, ROWS = 18, CELL = 24, OX = (W - COLS * CELL) / 2, OY = 8;
      var snake = [], dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 }, food = null, bonus = null;
      var score = 0, eaten = 0, tick = 0, interval = 0.22, playing = false, wrap = true, rocks = [], pulse = 0;
      var pops = A.pops(), dirQueue = [];
      var P = null;
      var PARAMS = {
        easy:   { interval: 0.27, minInt: 0.17, wrap: true,  rocks: 0, scoreMul: 1 },
        normal: { interval: 0.17, minInt: 0.10, wrap: false, rocks: 0, scoreMul: 1 },
        hard:   { interval: 0.115, minInt: 0.07, wrap: false, rocks: 5, scoreMul: 2 }
      };
      function occupied(x, y) {
        return snake.some(function (s) { return s.x === x && s.y === y; }) ||
          rocks.some(function (r) { return r.x === x && r.y === y; }) ||
          (food && food.x === x && food.y === y) ||
          (bonus && bonus.x === x && bonus.y === y);
      }
      function placeFood() {
        while (true) {
          var f = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
          if (!occupied(f.x, f.y)) return f;
        }
      }
      function placeRock() {
        for (var i = 0; i < 60; i++) {
          var r = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
          if (!occupied(r.x, r.y) && Math.abs(r.x - snake[0].x) + Math.abs(r.y - snake[0].y) > 4) return r;
        }
        return null;
      }
      function setDir(x, y) {
        /* 빠르게 두 번 꺾어도 입력이 씹히지 않게 방향을 2개까지 줄 세운다 */
        var last = dirQueue.length ? dirQueue[dirQueue.length - 1] : dir;
        if ((last.x === -x && last.y === -y) || (last.x === x && last.y === y)) return;
        if (dirQueue.length < 2) dirQueue.push({ x: x, y: y });
        nextDir = dirQueue[dirQueue.length - 1];
      }
      return {
        begin: function () {
          P = PARAMS[A.diff()];
          interval = P.interval;
          wrap = P.wrap;
          snake = [{ x: 7, y: 9 }, { x: 6, y: 9 }, { x: 5, y: 9 }];
          dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 };
          score = 0; eaten = 0; tick = 0; bonus = null; playing = true; rocks = []; food = null; dirQueue = [];
          for (var i = 0; i < P.rocks; i++) { var r = placeRock(); if (r) rocks.push(r); }
          food = placeFood();
          A.hud(0, '🍎 0개');
          A.guide(wrap ? '🐍 쉬움은 벽을 통과해요! 사과를 먹어요!'
            : P.rocks ? '🐍 바위와 벽, 몸통을 조심해요!' : '🐍 벽과 몸통을 조심해요!');
        },
        onBtn: function (id, down) {
          if (!down) return;
          if (id === 'left') setDir(-1, 0);
          if (id === 'right') setDir(1, 0);
          if (id === 'up') setDir(0, -1);
          if (id === 'down') setDir(0, 1);
        },
        onSwipe: function (d) {
          if (d === 'left') setDir(-1, 0);
          if (d === 'right') setDir(1, 0);
          if (d === 'up') setDir(0, -1);
          if (d === 'down') setDir(0, 1);
        },
        onKey: function (k, down) { if (down) this.onBtn(k, true); },
        update: function (dt) {
          pulse += dt; pops.update(dt);
          if (!playing) return;
          if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; } /* 황금 별은 8초만 */
          tick += dt;
          if (tick < interval) return;
          tick = 0;
          if (dirQueue.length) dir = dirQueue.shift();
          nextDir = dir;
          var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
          if (wrap) {
            head.x = (head.x + COLS) % COLS;
            head.y = (head.y + ROWS) % ROWS;
          } else if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
            playing = false; A.beep('ng');
            A.over(score, '벽에 부딪혔어요! 사과 ' + eaten + '개를 먹었어요 🐍');
            return;
          }
          /* 꼬리가 빠져나갈 자리는 밟아도 죽지 않는다 (먹을 때만 꼬리가 남음) */
          var willEat = (food && head.x === food.x && head.y === food.y) ||
            (bonus && head.x === bonus.x && head.y === bonus.y);
          var bodyCheck = willEat ? snake : snake.slice(0, -1);
          if (bodyCheck.some(function (s) { return s.x === head.x && s.y === head.y; })) {
            playing = false; A.beep('ng');
            A.over(score, '몸통에 닿았어요! 사과 ' + eaten + '개를 먹었어요 🐍');
            return;
          }
          if (rocks.some(function (r) { return r.x === head.x && r.y === head.y; })) {
            playing = false; A.beep('ng');
            A.over(score, '바위에 부딪혔어요! 사과 ' + eaten + '개를 먹었어요 🐍');
            return;
          }
          snake.unshift(head);
          if (food && head.x === food.x && head.y === food.y) {
            eaten++; score += 10 * P.scoreMul; A.beep('combo');
            pops.add(OX + head.x * CELL + CELL / 2, OY + head.y * CELL - 6,
              '+' + (10 * P.scoreMul) + ' 🍎', '#2d6a4f');
            if (eaten % 5 === 0) {
              bonus = placeFood(); bonus.t = 8; A.guide('⭐ 황금 별이 나타났어요! 8초 안에 먹어요!');
              if (P.rocks) { var nr = placeRock(); if (nr) rocks.push(nr); }
            }
            food = placeFood();
            interval = Math.max(P.minInt, interval * 0.985);
            A.hud(score, '🍎 ' + eaten + '개');
          } else if (bonus && head.x === bonus.x && head.y === bonus.y) {
            score += 30; bonus = null; A.beep('win'); A.confetti();
            pops.add(OX + head.x * CELL + CELL / 2, OY + head.y * CELL - 6, '+30 ⭐', '#f9a825');
            A.hud(score, '🍎 ' + eaten + '개');
          } else {
            snake.pop();
          }
        },
        draw: function (ctx) {
          A.bg(ctx, '#d8f3dc', '#b7e4c7');
          ctx.fillStyle = 'rgba(255,255,255,.45)';
          for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
            if ((x + y) % 2 === 0) ctx.fillRect(OX + x * CELL, OY + y * CELL, CELL, CELL);
          }
          ctx.strokeStyle = '#40916c'; ctx.lineWidth = 4;
          ctx.strokeRect(OX - 2, OY - 2, COLS * CELL + 4, ROWS * CELL + 4);
          rocks.forEach(function (r) {
            A.emoji(ctx, '🪨', OX + r.x * CELL + CELL / 2, OY + r.y * CELL + CELL / 2, 22);
          });
          if (food) A.emoji(ctx, '🍎', OX + food.x * CELL + CELL / 2, OY + food.y * CELL + CELL / 2, 21 + Math.sin(pulse * 6) * 2.5);
          if (bonus && !(bonus.t < 2 && Math.floor(pulse * 6) % 2 === 0)) {
            A.emoji(ctx, '⭐', OX + bonus.x * CELL + CELL / 2, OY + bonus.y * CELL + CELL / 2, 22 + Math.sin(pulse * 8) * 3);
          }
          for (var i = snake.length - 1; i >= 0; i--) {
            var s = snake[i];
            var cx = OX + s.x * CELL + CELL / 2, cy = OY + s.y * CELL + CELL / 2;
            ctx.beginPath(); ctx.arc(cx, cy, i === 0 ? 12 : Math.max(6, 10.5 - i * 0.12), 0, 7);
            ctx.fillStyle = i === 0 ? '#2d6a4f' : (i % 2 ? '#40916c' : '#52b788');
            ctx.fill();
            if (i > 0 && i % 3 === 0) {
              ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, 7);
              ctx.fillStyle = 'rgba(255,240,180,.75)'; ctx.fill();
            }
            if (i === 0) {
              ctx.fillStyle = '#fff';
              ctx.beginPath(); ctx.arc(cx - 4 + dir.x * 3, cy - 4 + dir.y * 3, 3.4, 0, 7); ctx.fill();
              ctx.beginPath(); ctx.arc(cx + 4 + dir.x * 3, cy - 4 + dir.y * 3, 3.4, 0, 7); ctx.fill();
              ctx.fillStyle = '#1b4332';
              ctx.beginPath(); ctx.arc(cx - 4 + dir.x * 4, cy - 4 + dir.y * 4, 1.8, 0, 7); ctx.fill();
              ctx.beginPath(); ctx.arc(cx + 4 + dir.x * 4, cy - 4 + dir.y * 4, 1.8, 0, 7); ctx.fill();
              if (Math.sin(pulse * 5) > 0.55) {
                ctx.strokeStyle = '#e63946'; ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(cx + dir.x * 11, cy + dir.y * 11 + 3);
                ctx.lineTo(cx + dir.x * 17, cy + dir.y * 17 + 3);
                ctx.stroke();
              }
            }
          }
          if (!snake.length) A.emoji(ctx, '🐍', W / 2, H / 2, 60);
          pops.draw(ctx);
        },
        _qa: function () { return { score: score, eaten: eaten, len: snake.length, playing: playing, diff: A.diff(), interval: interval, wrap: wrap, rocks: rocks.length, rockList: rocks, head: snake[0] || null, body: snake, dir: dir, food: food,
          bonus: bonus ? { x: bonus.x, y: bonus.y, t: Math.round(bonus.t * 10) / 10 } : null,
          queue: dirQueue.length, pops: pops.count() }; }
      };
    }
  });

  /* ═════════ 🍎 과일 받기 ═════════ */
  def({
    id: 'catch', em: '🍎', name: '과일 받기', unit: '점',
    desc: '바구니로 과일을 받고 폭탄은 피하세요',
    diffDesc: {
      easy: '과일이 천천히 떨어지고 폭탄이 적어요. 목숨 4개!',
      normal: '과일과 폭탄이 섞여 떨어져요',
      hard: '빠르고 폭탄이 많아요. 바람에 과일이 흔들려요!'
    },
    guide: '🍎 바구니를 움직여 과일을 받고 💣은 피하세요!',
    rewardAt: 200, missionAt: 120,
    controls: [
      { id: 'left', label: '◀', aria: '왼쪽', wide: true },
      { id: 'right', label: '▶', aria: '오른쪽', wide: true }
    ],
    create: function (A) {
      var basket = { x: W / 2 }, items = [], score = 0, lives = 3, time = 45, spawnT = 0, playing = false, held = {}, combo = 0, t = 0;
      var pops = A.pops(), shake = 0, squash = 0, warned = false;
      var FRUITS = ['🍎', '🍊', '🍇', '🍓', '🍌', '🍑', '🍉'];
      var base = { spawn: 0.95, speed: 135, bomb: 0.16, lives: 3, basketW: 88, wind: 0, scoreMul: 1 };
      var PARAMS = {
        easy:   { spawn: 1.12, speed: 112, bomb: 0.08, lives: 4, basketW: 100, wind: 0,  scoreMul: 1 },
        normal: { spawn: 0.85, speed: 160, bomb: 0.16, lives: 3, basketW: 88,  wind: 0,  scoreMul: 1 },
        hard:   { spawn: 0.56, speed: 228, bomb: 0.24, lives: 3, basketW: 74,  wind: 26, scoreMul: 1.5 }
      };
      return {
        begin: function () {
          base = PARAMS[A.diff()];
          items = []; score = 0; lives = base.lives; time = 45; spawnT = 0.4; combo = 0; t = 0; playing = true;
          shake = 0; squash = 0; warned = false;
          basket.x = W / 2;
          A.hud(0, '❤️ ' + lives + ' · ⏱ 45');
          A.guide(base.wind ? '🍎 바람이 불어요! 과일이 흔들려요 💨' : '🍎 과일을 받고 💣 폭탄은 피하세요!');
        },
        onBtn: function (id, down) { held[id] = down; },
        onDrag: function (x) { basket.x = Math.max(36, Math.min(W - 36, x)); },
        onKey: function (k, down) { if (k === 'left' || k === 'right') held[k] = down; },
        update: function (dt) {
          if (!playing) return;
          t += dt; time -= dt;
          pops.update(dt); shake = Math.max(0, shake - dt); squash = Math.max(0, squash - dt);
          if (time <= 5 && time > 0 && !warned) {
            warned = true; A.beep('combo'); A.guide('⏱ 5초 남았어요! 마지막까지 받아요!');
          }
          var mv = (held.right || A.keys.right ? 1 : 0) - (held.left || A.keys.left ? 1 : 0);
          basket.x = Math.max(36, Math.min(W - 36, basket.x + mv * 340 * dt));
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = base.spawn * (0.75 + Math.random() * 0.5) * Math.max(0.55, 1 - t / 90);
            var r = Math.random();
            items.push({
              x: 26 + Math.random() * (W - 52), y: -24,
              vy: base.speed * (0.85 + Math.random() * 0.5) * (1 + t / 75),
              em: r < base.bomb ? '💣' : r < base.bomb + 0.08 ? '⭐' : FRUITS[Math.floor(Math.random() * FRUITS.length)],
              rot: (Math.random() - .5) * 1.6, a: 0, ph: Math.random() * 6.28
            });
          }
          var by = H - 52;
          items = items.filter(function (it) {
            it.y += it.vy * dt; it.a += it.rot * dt;
            if (base.wind) it.x = Math.max(20, Math.min(W - 20, it.x + Math.sin(t * 2.6 + it.ph) * base.wind * dt));
            if (it.y > by - 18 && it.y < by + 22 && Math.abs(it.x - basket.x) < base.basketW / 2) {
              if (it.em === '💣') {
                lives--; combo = 0; A.beep('ng'); shake = 0.4;
                pops.add(basket.x, by - 56, '💣 펑! -❤️', '#e63946');
                A.guide('💣 펑! ❤️ ' + lives + '개 남았어요!');
                if (lives <= 0) {
                  playing = false;
                  A.over(score, '폭탄에 맞았어요! 과일은 잘 받았어요 🍎');
                }
              } else {
                combo++;
                var pts = Math.round((it.em === '⭐' ? 30 : 10 + (combo >= 5 ? 5 : 0)) * base.scoreMul);
                score += pts; squash = 0.18;
                pops.add(it.x, by - 52, '+' + pts + (it.em === '⭐' ? ' ⭐' : ''), '#2d6a4f');
                A.beep(combo % 5 === 0 ? 'combo' : 'ok');
                if (combo === 5) A.guide('🔥 5콤보! 보너스 점수예요!');
              }
              A.hud(score, '❤️ ' + lives + ' · ⏱ ' + Math.ceil(Math.max(0, time)));
              return false;
            }
            if (it.y > H + 26) {
              if (it.em !== '💣' && it.em !== '⭐') combo = 0;
              return false;
            }
            return true;
          });
          if (Math.ceil(time) !== Math.ceil(time + dt)) {
            A.hud(score, '❤️ ' + lives + ' · ⏱ ' + Math.ceil(Math.max(0, time)));
          }
          if (time <= 0 && playing) {
            playing = false;
            A.over(score, '시간 끝! 과일 바구니가 가득 찼어요 🧺');
          }
        },
        draw: function (ctx) {
          ctx.save();
          if (shake > 0) ctx.translate((Math.random() - .5) * 10 * shake * 2.5, (Math.random() - .5) * 6 * shake * 2.5);
          A.bg(ctx, '#aee7ff', '#fef9c3');
          A.emoji(ctx, '☀️', 42, 42, 40);
          ctx.fillStyle = 'rgba(255,255,255,.92)';
          [[110, 52], [255, 36], [315, 78]].forEach(function (c) {
            ctx.beginPath(); ctx.ellipse(c[0], c[1], 32, 13, 0, 0, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(c[0] + 20, c[1] + 5, 22, 10, 0, 0, 7); ctx.fill();
          });
          // 과수원: 양쪽 사과나무 + 울타리 + 잔디
          ctx.fillStyle = '#7fbf5f'; ctx.fillRect(0, H - 58, W, 58);
          ctx.fillStyle = '#95d977'; ctx.fillRect(0, H - 58, W, 8);
          ctx.fillStyle = '#c98d5e';
          for (var fi = 0; fi < 9; fi++) ctx.fillRect(8 + fi * 42, H - 76, 7, 26);
          ctx.fillRect(0, H - 70, W, 5); ctx.fillRect(0, H - 58, W, 5);
          [[30, 1], [W - 30, -1]].forEach(function (tr) {
            ctx.fillStyle = '#8d5a33';
            ctx.fillRect(tr[0] - 6, H - 168, 12, 96);
            ctx.fillStyle = '#4e9b47';
            [[0, -196, 44], [-30, -168, 32], [30, -168, 32], [0, -158, 36]].forEach(function (lf) {
              ctx.beginPath(); ctx.arc(tr[0] + lf[0], H + lf[1], lf[2], 0, 7); ctx.fill();
            });
            ctx.fillStyle = '#66bb5a';
            ctx.beginPath(); ctx.arc(tr[0] - 12, H - 204, 26, 0, 7); ctx.fill();
            A.emoji(ctx, '🍎', tr[0] - 22, H - 182, 17);
            A.emoji(ctx, '🍎', tr[0] + 20, H - 196, 17);
            A.emoji(ctx, '🍎', tr[0] + 4, H - 160, 17);
          });
          items.forEach(function (it) {
            var sh = Math.max(0, 1 - (H - 60 - it.y) / 380);
            ctx.fillStyle = 'rgba(60,90,40,' + (0.08 + sh * 0.2) + ')';
            ctx.beginPath(); ctx.ellipse(it.x, H - 44, 8 + sh * 14, 4 + sh * 3, 0, 0, 7); ctx.fill();
            ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.a);
            ctx.font = '32px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(it.em, 0, 0); ctx.restore();
          });
          A.emoji(ctx, '🧺', basket.x, H - 48, base.basketW * 0.72 * (1 + squash * 0.7));
          if (combo >= 3) {
            ctx.fillStyle = '#e63946'; ctx.font = 'bold 19px Jua,sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('🔥 ' + combo + '콤보', basket.x, H - 96);
          }
          pops.draw(ctx);
          ctx.restore();
        },
        _qa: function () { return { score: score, lives: lives, time: Math.ceil(time), items: items.map(function(i){return {x:Math.round(i.x),y:Math.round(i.y),em:i.em};}), playing: playing, diff: A.diff(), speed: base.speed, bombP: base.bomb, basketW: base.basketW, pops: pops.count() }; }
      };
    }
  });

  /* ═════════ 🦖 점프 달리기 ═════════ */
  def({
    id: 'jump', em: '🦖', name: '점프 달리기', unit: 'm',
    diffDesc: {
      easy: '천천히 달리고 장애물이 적어요',
      normal: '멀리 갈수록 빨라져요. 두 번 탭하면 더 높이!',
      hard: '처음부터 빠르고 장애물이 연달아 와요. 독수리 조심!'
    },
    desc: '탭해서 점프! 장애물을 넘어 멀리 달려요',
    guide: '🦖 화면을 탭하면 점프해요. 두 번 탭하면 더 높이!',
    rewardAt: 400, missionAt: 250,
    controls: [{ id: 'jump', label: '⬆ 점프!', aria: '점프', wide: true }],
    create: function (A) {
      var GROUND = H - 62;
      var py = 0, vy = 0, jumps = 0, obs = [], dist = 0, speed = 235, spawnT = 1.1, playing = false, t = 0, dead = 0, dust = [];
      var pops = A.pops(), rings = [], lastMile = 0, jumpBuf = 0;
      var P = null;
      var PARAMS = {
        easy:   { speed0: 188, accel: 0.10, gap: 1.6,  gapMin: 0.95, flyFrom: 450, flyP: 0.15, doubleP: 0 },
        normal: { speed0: 235, accel: 0.16, gap: 1.35, gapMin: 0.72, flyFrom: 350, flyP: 0.30, doubleP: 0.08 },
        hard:   { speed0: 302, accel: 0.24, gap: 1.08, gapMin: 0.60, flyFrom: 120, flyP: 0.45, doubleP: 0.32 }
      };
      function jump() {
        if (!playing) return;
        if (jumps >= 2) { jumpBuf = 0.16; return; } /* 착지 직전 입력은 기억해 둔다 */
        if (jumps < 2) {
          vy = jumps === 0 ? -560 : -500;
          if (jumps === 1) rings.push({ x: 74, y: py + 26, r: 8, t: 0.35 }); /* 2단 점프 링 */
          jumps++; A.beep('ok');
        }
      }
      return {
        begin: function () {
          P = PARAMS[A.diff()];
          py = GROUND; vy = 0; jumps = 0; obs = []; dist = 0; speed = P.speed0; spawnT = 1.2; t = 0; dead = 0; dust = []; rings = []; lastMile = 0; jumpBuf = 0; playing = true;
          A.hud(0, '🏃 0m');
          A.guide('🦖 탭해서 장애물을 넘어요!');
        },
        onBtn: function (id, down) { if (down) jump(); },
        onTap: function () { jump(); },
        onKey: function (k, down) { if (down && (k === 'space' || k === 'up')) jump(); },
        update: function (dt) {
          if (!playing) return;
          t += dt; pops.update(dt);
          rings = rings.filter(function (r) { r.t -= dt; r.r += 90 * dt; return r.t > 0; });
          var mile = Math.floor(dist / 100);
          if (mile > lastMile) {
            lastMile = mile;
            pops.add(W / 2, 96, '🎉 ' + (mile * 100) + 'm!', '#e65100');
            A.guide('🎉 ' + (mile * 100) + 'm 돌파! 계속 달려요!');
            A.beep('combo');
          }
          speed = P.speed0 + dist * P.accel;
          dist += speed * dt / 22;
          var wasAir = py < GROUND;
          vy += 1500 * dt; py += vy * dt;
          if (py >= GROUND) {
            if (wasAir && vy > 260) {
              for (var di = 0; di < 5; di++) dust.push({ x: 74 + (Math.random() - .5) * 30, y: GROUND + 22, vx: -40 - Math.random() * 60, t: 0.45 });
            }
            py = GROUND; vy = 0; jumps = 0;
            if (jumpBuf > 0) { jumpBuf = 0; jump(); }
          }
          jumpBuf = Math.max(0, jumpBuf - dt);
          if (py >= GROUND && Math.random() < dt * 14) {
            dust.push({ x: 56, y: GROUND + 24, vx: -speed * 0.55, t: 0.4 });
          }
          dust = dust.filter(function (d) { d.t -= dt; d.x += d.vx * dt; return d.t > 0 && d.x > -20; });
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = Math.max(P.gapMin, P.gap - dist / 1600) * (0.85 + Math.random() * 0.5);
            var kind = Math.random();
            obs.push({
              x: W + 36, em: kind < 0.45 ? '🌵' : kind < 0.75 ? '🪨' : '🦔',
              w: kind < 0.45 ? 30 : 38, h: kind < 0.45 ? 46 : 34, fly: false
            });
            if (Math.random() < P.doubleP) {
              var k2 = Math.random();
              obs.push({
                x: W + 36 + 104 + Math.random() * 44, em: k2 < 0.5 ? '🌵' : '🪨', /* 2단 점프로 넘을 수 있는 간격 */
                w: k2 < 0.5 ? 30 : 38, h: k2 < 0.5 ? 46 : 34, fly: false
              });
            }
            if (dist > P.flyFrom && Math.random() < P.flyP) {
              obs.push({ x: W + 150, em: '🦅', w: 38, h: 30, fly: true });
            }
          }
          var px = 74;
          for (var i = 0; i < obs.length; i++) {
            var o = obs[i];
            o.x -= speed * dt;
            if (!o.passed && o.x < 40) {
              o.passed = true;
              if (!o.fly && py < GROUND - 12) pops.add(74, py - 44, '✨ 넘었어요!', '#2d6a4f');
            }
            var oy = o.fly ? GROUND - 78 : GROUND - o.h / 2 + 8;
            var hitX = Math.abs(o.x - px) < (o.w / 2 + 17);
            var hitY = o.fly ? (py < GROUND - 42 && py > GROUND - 118) : (py > GROUND - o.h + 14);
            if (hitX && hitY) {
              playing = false; dead = 1; A.beep('ng');
              A.over(Math.floor(dist), Math.floor(dist) + 'm 달렸어요! 장애물 앞에서 점프해요 🦖');
              return;
            }
          }
          obs = obs.filter(function (o) { return o.x > -50; });
          if (Math.floor(dist) % 10 === 0) A.hud(Math.floor(dist), '🏃 ' + Math.floor(dist) + 'm');
        },
        draw: function (ctx) {
          var hasBg = A.bgImg(ctx, 'jump', '#ffe8d6', '#fff3e0');
          if (!hasBg) {
            A.emoji(ctx, '☀️', W - 48, 48, 44);
            ctx.fillStyle = 'rgba(255,255,255,.9)';
            for (var i = 0; i < 4; i++) {
              var cx = ((i * 127 - dist * 6) % (W + 90) + W + 90) % (W + 90) - 45;
              ctx.beginPath(); ctx.ellipse(cx, 52 + i * 26, 30, 12, 0, 0, 7); ctx.fill();
            }
            ctx.fillStyle = '#a7c957';
            ctx.beginPath(); ctx.ellipse(60 - (dist * 3 % 180), GROUND + 26, 130, 34, 0, Math.PI, 7); ctx.fill();
            ctx.beginPath(); ctx.ellipse(300 - (dist * 3 % 180), GROUND + 26, 130, 34, 0, Math.PI, 7); ctx.fill();
            ctx.fillStyle = '#dda15e'; ctx.fillRect(0, GROUND + 22, W, H - GROUND - 22);
          }
          ctx.fillStyle = hasBg ? 'rgba(160,90,40,.5)' : '#bc6c25';
          for (var j = 0; j < 12; j++) {
            var gx = ((j * 41 - dist * 22) % (W + 40) + W + 40) % (W + 40) - 20;
            A.rr(ctx, gx, GROUND + 30 + (j % 3) * 12, 20, 4, 2); ctx.fill();
          }
          dust.forEach(function (d) {
            ctx.fillStyle = 'rgba(210,170,120,' + Math.max(0, d.t) + ')';
            ctx.beginPath(); ctx.arc(d.x, d.y, 5 + (0.45 - d.t) * 12, 0, 7); ctx.fill();
          });
          rings.forEach(function (r) {
            ctx.strokeStyle = 'rgba(255,160,60,' + Math.max(0, r.t * 2.2) + ')';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.38, 0, 0, 7); ctx.stroke();
          });
          obs.forEach(function (o) {
            A.emoji(ctx, o.em, o.x, o.fly ? GROUND - 78 + Math.sin(t * 7 + o.x) * 5 : GROUND - o.h / 2 + 10, o.fly ? 36 : o.h + 12);
          });
          var bob = py >= GROUND && playing ? Math.abs(Math.sin(t * 13)) * -4 : 0;
          ctx.fillStyle = 'rgba(120,70,30,.28)';
          ctx.beginPath();
          ctx.ellipse(74, GROUND + 26, Math.max(10, 26 - (GROUND - py) * 0.09), 5, 0, 0, 7);
          ctx.fill();
          ctx.save();
          ctx.translate(74, py + bob);
          if (dead) ctx.rotate(0.5);
          else if (py < GROUND) ctx.rotate(Math.max(-0.22, Math.min(0.3, vy / 2600)));
          ctx.scale(-1, 1); // 🦖 이모지는 왼쪽을 보므로 뒤집어 오른쪽으로 달리게
          ctx.font = '48px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('🦖', 0, 0);
          ctx.restore();
          pops.draw(ctx);
        },
        _qa: function () { return { dist: Math.floor(dist), obs: obs.map(function(o){return Math.round(o.x);}), obsFly: obs.map(function(o){return !!o.fly;}), playing: playing, diff: A.diff(), speed: Math.round(speed), pops: pops.count(), py: Math.round(py), ground: Math.round(GROUND) }; }
      };
    }
  });

  /* ═════════ 🔨 두더지 잡기 ═════════ */
  def({
    id: 'mole', em: '🔨', name: '두더지 잡기', unit: '점',
    desc: '쏙 나오는 두더지를 탭! 폭탄 두더지는 조심해요',
    diffDesc: {
      easy: '두더지가 오래 나와 있고 폭탄이 적어요',
      normal: '빠르게 콕콕 눌러요. 폭탄 조심!',
      hard: '엄청 빨리 사라져요. 황금 두더지는 50점!'
    },
    guide: '🔨 두더지가 나오면 콕 눌러요! 💣은 누르지 마세요!',
    rewardAt: 200, missionAt: 120,
    controls: [],
    create: function (A) {
      var holes = [], score = 0, time = 30, playing = false, combo = 0, spawnT = 0, pops = [], hammer = null;
      var base = { up: 1.15, gap: 0.75, max: 2, bomb: 0.14, gold: 0.12, scoreMul: 1 };
      var PARAMS = {
        easy:   { up: 1.55, gap: 0.95, max: 2, bomb: 0.08, gold: 0.10, scoreMul: 1 },
        normal: { up: 1.05, gap: 0.65, max: 3, bomb: 0.14, gold: 0.12, scoreMul: 1 },
        hard:   { up: 0.68, gap: 0.42, max: 4, bomb: 0.20, gold: 0.10, scoreMul: 1.5 }
      };
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        holes.push({ x: 62 + c * 118, y: 108 + r * 118, mole: null });
      }
      function spawn() {
        var empty = holes.filter(function (h) { return !h.mole; });
        var active = holes.filter(function (h) { return h.mole; }).length;
        if (!empty.length || active >= base.max) return;
        var h = empty[Math.floor(Math.random() * empty.length)];
        var r = Math.random();
        var em = r < base.bomb ? '💣' : r < base.bomb + base.gold ? '🌟' : '🐹';
        h.mole = {
          em: em,
          t: 0, up: base.up * (em === '🌟' ? 0.72 : 1) * (0.85 + Math.random() * 0.4), hit: false
        };
      }
      return {
        begin: function () {
          base = PARAMS[A.diff()];
          hammer = null;
          holes.forEach(function (h) { h.mole = null; });
          score = 0; time = 30; combo = 0; spawnT = 0.3; pops = []; playing = true;
          A.hud(0, '⏱ 30');
          A.guide('🔨 두더지가 나오면 콕! 💣은 피하세요!');
        },
        onTap: function (x, y) {
          if (!playing) return;
          for (var i = 0; i < holes.length; i++) {
            var h = holes[i];
            if (Math.hypot(x - h.x, y - h.y) < 52 && h.mole && !h.mole.hit && h.mole.t > 0.08) {
              h.mole.hit = true;
              hammer = { x: h.x + 30, y: h.y - 34, t: 0.28 };
              if (h.mole.em === '💣') {
                score = Math.max(0, score - 20); combo = 0; A.beep('ng');
                pops.push({ x: h.x, y: h.y - 44, text: '-20 💣', col: '#ff5252', t: 0.9 });
                A.guide('💣 폭탄이었어요! 조심해요!');
              } else {
                combo++;
                var pts = Math.round((h.mole.em === '🌟' ? (base.scoreMul > 1 ? 50 : 30) : 10 + (combo >= 5 ? 5 : 0)) * (h.mole.em === '🌟' ? 1 : base.scoreMul));
                score += pts; A.beep(combo % 5 === 0 ? 'combo' : 'ok');
                pops.push({ x: h.x, y: h.y - 44, text: '+' + pts, col: '#2d6a4f', t: 0.9 });
                pops.push({ x: h.x - 30, y: h.y - 30, text: '✨', col: '#f9a825', t: 0.7 });
                if (combo === 5) A.guide('🔥 5콤보! 손이 빨라요!');
              }
              A.hud(score, '⏱ ' + Math.ceil(Math.max(0, time)));
              h.mole = null;
              return;
            }
          }
          /* 빈 곳을 눌러도 망치와 반응을 보여 준다 (벌점은 없음) */
          hammer = { x: x + 24, y: y - 30, t: 0.25 };
          pops.push({ x: x, y: y - 34, text: '앗!', col: '#8d6e63', t: 0.6 });
        },
        update: function (dt) {
          if (!playing) return;
          time -= dt;
          spawnT -= dt;
          if (spawnT <= 0) { spawn(); spawnT = base.gap * (0.7 + Math.random() * 0.6); }
          holes.forEach(function (h) {
            if (!h.mole) return;
            h.mole.t += dt;
            if (h.mole.t > h.mole.up) {
              if (h.mole.em === '🐹') combo = 0;
              h.mole = null;
            }
          });
          pops = pops.filter(function (p) { p.t -= dt; p.y -= 42 * dt; return p.t > 0; });
          if (hammer) { hammer.t -= dt; if (hammer.t <= 0) hammer = null; }
          if (Math.ceil(time) !== Math.ceil(time + dt)) A.hud(score, '⏱ ' + Math.ceil(Math.max(0, time)));
          if (time <= 0) {
            playing = false;
            A.over(score, '두더지를 ' + score + '점 잡았어요! 🔨');
          }
        },
        draw: function (ctx) {
          var hasBg = A.bgImg(ctx, 'mole', '#b7e4c7', '#74c69d');
          /* 남은 시간 막대 */
          ctx.fillStyle = 'rgba(0,0,0,.22)'; A.rr(ctx, 30, 10, W - 60, 13, 7); ctx.fill();
          ctx.fillStyle = time < 5 ? (Math.floor(time * 4) % 2 ? '#ff5252' : '#ff8a80') : '#51cf66';
          A.rr(ctx, 30, 10, (W - 60) * Math.max(0, Math.min(1, time / 30)), 13, 7); ctx.fill();
          if (!hasBg) {
            A.emoji(ctx, '🌳', 34, 40, 44);
            A.emoji(ctx, '🌻', W - 36, 42, 40);
            A.emoji(ctx, '☀️', W / 2, 36, 38);
          }
          holes.forEach(function (h) {
            ctx.fillStyle = '#8d6e63';
            ctx.beginPath(); ctx.ellipse(h.x, h.y + 26, 52, 20, 0, 0, 7); ctx.fill();
            ctx.fillStyle = '#5d4037';
            ctx.beginPath(); ctx.ellipse(h.x, h.y + 22, 42, 15, 0, 0, 7); ctx.fill();
            if (h.mole) {
              var p = Math.min(1, h.mole.t / 0.16);
              var down = h.mole.t > h.mole.up - 0.16 ? Math.max(0, (h.mole.up - h.mole.t) / 0.16) : 1;
              var lift = Math.min(p, down);
              ctx.save();
              ctx.beginPath(); ctx.rect(h.x - 54, h.y - 62, 108, 88); ctx.clip();
              A.emoji(ctx, h.mole.em, h.x, h.y + 30 - lift * 46, 56);
              ctx.restore();
            }
            ctx.fillStyle = '#6d4c41';
            ctx.beginPath(); ctx.ellipse(h.x, h.y + 34, 52, 13, 0, 0, Math.PI); ctx.fill();
            ctx.strokeStyle = '#4e9b47'; ctx.lineWidth = 2.4;
            [-40, -28, 30, 42].forEach(function (gx2) {
              ctx.beginPath();
              ctx.moveTo(h.x + gx2, h.y + 40);
              ctx.quadraticCurveTo(h.x + gx2 + 3, h.y + 30, h.x + gx2 + 7, h.y + 27);
              ctx.stroke();
            });
          });
          if (hammer) {
            ctx.save();
            ctx.translate(hammer.x, hammer.y);
            ctx.rotate(-0.7 + (0.28 - hammer.t) * 2.4);
            ctx.font = '40px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🔨', 0, 0);
            ctx.restore();
          }
          pops.forEach(function (p) {
            ctx.fillStyle = p.col; ctx.font = 'bold 20px Jua,sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(p.text, p.x, p.y);
          });
        },
        _qa: function () { return { score: score, time: Math.ceil(time), moles: holes.filter(function(h){return h.mole;}).map(function(h){return {x:h.x,y:h.y,em:h.mole.em};}), playing: playing, diff: A.diff(), up: base.up, gap: base.gap, max: base.max, bombP: base.bomb, pops: pops.length }; }
      };
    }
  });

  /* ── 등록 ── */
  window.Arcade = {
    open: open, begin: begin, pickDiff: pickDiff, speakGuide: speakGuide, stop: stop, toStart: toStart,
    _qa: function () { return cur && cur._qa ? cur._qa() : { id: curId }; },
    _games: function () { return Object.keys(GAMES); }
  };
  App.openBubble = function () { open('bubble'); };
  App.openStairs = function () { open('stairs'); };
  App.openBrick = function () { open('brick'); };
  App.openSnake = function () { open('snake'); };
  App.openCatch = function () { open('catch'); };
  App.openJump = function () { open('jump'); };
  App.openMole = function () { open('mole'); };
  App.onLeave.push(stop);
  App.Resume.onFlush(function () { if (cur && cur.leave) cur.leave(); });
  bindCanvas();
})();
