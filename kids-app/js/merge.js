/* kids-app/js/merge.js — 🍉 과일 합치기 · 🔢 숫자 합치기 2048 · 🌈 순서 기억하기 · 🔷 패턴 완성하기
   네 게임 모두 난이도 3단계(쉬움 5~6살/보통 7살/도전 8~10살), 선택 난이도와 난이도별 최고기록을 저장한다.
   요즘 흔한 합치기 게임 두 가지와 머리 간단히 쓰는 게임 두 가지를 한 모듈에 모았다.
   기존에 이미 있는 기억력 카드(짝 찾기)·틀린그림찾기·미로와 겹치지 않게 골랐다.
   저장은 kidsapp4 에 fruitBest·numBest·simonBest·pattern* + *Diff·*BestDiff 필드만 더한다 → 예전 세이브와 호환.
   과일·동물 일러스트는 img-fruit.js(FRUIT_IMG)·img-simon.js(SIMON_IMG)가 있으면 쓰고 없으면 이모지로 폴백한다.
   물리·2048·패턴 핵심 로직은 순수 함수로 분리해 Node 테스트로 검증한다(module.exports). */
(function () {
  'use strict';

  /* ════════════════ 순수 로직 (Node 테스트 대상) ════════════════ */

  /* ── 🍉 과일 합치기 ── */
  var FRUITS = [
    { em: '🍒', name: '체리',     r: 16, color: '#e53935' },
    { em: '🍓', name: '딸기',     r: 21, color: '#ef5350' },
    { em: '🍇', name: '포도',     r: 26, color: '#8e24aa' },
    { em: '🍊', name: '귤',       r: 31, color: '#fb8c00' },
    { em: '🍎', name: '사과',     r: 37, color: '#c62828' },
    { em: '🍐', name: '배',       r: 44, color: '#9ccc65' },
    { em: '🍑', name: '복숭아',   r: 52, color: '#f8bbd0' },
    { em: '🍍', name: '파인애플', r: 62, color: '#fdd835' },
    { em: '🍈', name: '멜론',     r: 74, color: '#aed581' },
    { em: '🍉', name: '수박',     r: 88, color: '#2e7d32' }
  ];
  var MERGE_POINTS = [0, 10, 20, 40, 70, 110, 160, 220, 300, 400]; // 합쳐져서 생긴 단계별 점수
  var DROP_WEIGHTS = [3, 3, 2.5, 2, 1.2];                          // 보통: 떨어뜨릴 수 있는 건 사과까지
  /* 난이도 3단계: 과일 크기·넘침 선·떨어지는 과일 종류·속도가 실제로 달라진다 */
  var FRUIT_DIFFS = [
    { name: '🌱 쉬움', age: '5~6살', scale: 0.9, lineY: 74, gravity: 1250, weights: [3, 3, 2, 1], cool: 0.5, desc: '과일이 작고 선이 높아요' },
    { name: '🌿 보통', age: '7살', scale: 1, lineY: 96, gravity: 1500, weights: DROP_WEIGHTS, cool: 0.55, desc: '사과까지 떨어져요' },
    { name: '🌳 도전', age: '8~10살', scale: 1.09, lineY: 122, gravity: 1850, weights: [2, 2.5, 2.5, 2, 1.6, 1], cool: 0.45, desc: '배까지 떨어지고 선이 낮아요' }
  ];

  function fruitWorld(diff) {
    var d = FRUIT_DIFFS[diff] || FRUIT_DIFFS[1];
    return { w: 360, h: 520, lineY: d.lineY, scale: d.scale, gravity: d.gravity,
      diff: FRUIT_DIFFS[diff] ? diff : 1, fruits: [], score: 0, over: false, merges: 0, maxTier: 0 };
  }
  function randDropTier(rng, diff) {
    var weights = (FRUIT_DIFFS[diff] || FRUIT_DIFFS[1]).weights;
    var r = (rng || Math.random)(), sum = 0, i;
    for (i = 0; i < weights.length; i++) sum += weights[i];
    r *= sum;
    for (i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
    return 0;
  }
  function addFruit(w, tier, x, y) {
    var f = { t: tier, r: FRUITS[tier].r * (w.scale || 1), x: x, y: y, vx: 0, vy: 0, age: 0, pop: 0, overT: 0 };
    w.fruits.push(f);
    if (tier > w.maxTier) w.maxTier = tier;
    return f;
  }

  // 한 프레임 물리. dt(초)를 받아 서브스텝으로 쪼개 안정적으로 굴리고, 일어난 일(events)을 돌려준다.
  function fruitStep(w, dt) {
    var events = [];
    if (w.over || dt <= 0) return events;
    var n = Math.max(1, Math.ceil(dt / (1 / 120)));
    var h = dt / n;
    for (var s = 0; s < n; s++) {
      var i, j, f;
      for (i = 0; i < w.fruits.length; i++) {
        f = w.fruits[i];
        f.age += h;
        if (f.pop > 0) f.pop = Math.max(0, f.pop - h * 3);
        f.vy += (w.gravity || 1500) * h;
        var sp = Math.hypot(f.vx, f.vy);
        if (sp > 950) { f.vx *= 950 / sp; f.vy *= 950 / sp; }
        f.x += f.vx * h;
        f.y += f.vy * h;
      }
      // 충돌 해소 반복(끼임 방지)
      for (var it = 0; it < 3; it++) {
        for (i = 0; i < w.fruits.length; i++) {
          f = w.fruits[i];
          if (f.x < f.r) { f.x = f.r; if (f.vx < 0) f.vx = -f.vx * 0.15; }
          if (f.x > w.w - f.r) { f.x = w.w - f.r; if (f.vx > 0) f.vx = -f.vx * 0.15; }
          if (f.y > w.h - f.r) {
            f.y = w.h - f.r;
            if (f.vy > 0) f.vy = -f.vy * 0.12;
            f.vx *= 0.92;
            if (Math.abs(f.vy) < 28) f.vy = 0;
          }
        }
        for (i = 0; i < w.fruits.length; i++) {
          for (j = i + 1; j < w.fruits.length; j++) {
            var a = w.fruits[i], b = w.fruits[j];
            if (a.t === b.t) continue; // 같은 과일은 아래 합체 단계에서 처리
            var dx = b.x - a.x, dy = b.y - a.y;
            var min = a.r + b.r, d2 = dx * dx + dy * dy;
            if (d2 >= min * min || d2 === 0) continue;
            var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, overlap = min - d;
            var ma = a.r * a.r, mb = b.r * b.r, mt = ma + mb;
            a.x -= nx * overlap * (mb / mt); a.y -= ny * overlap * (mb / mt);
            b.x += nx * overlap * (ma / mt); b.y += ny * overlap * (ma / mt);
            var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
            var vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              var imp = -(1 + 0.12) * vn / (1 / ma + 1 / mb);
              a.vx -= imp * nx / ma; a.vy -= imp * ny / ma;
              b.vx += imp * nx / mb; b.vy += imp * ny / mb;
              // 접선 마찰(굴러다니며 폭발하지 않게)
              var tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
              var fimp = vt * 0.04 / (1 / ma + 1 / mb);
              a.vx += fimp * tx / ma; a.vy += fimp * ty / ma;
              b.vx -= fimp * tx / mb; b.vy -= fimp * ty / mb;
            }
          }
        }
      }
      // 합체: 같은 과일이 닿으면 다음 단계로 (연쇄 합체 허용)
      for (var guard = 0; guard < 12; guard++) {
        var bi = -1, bj = -1, bd = 1e9;
        for (i = 0; i < w.fruits.length; i++) {
          for (j = i + 1; j < w.fruits.length; j++) {
            var a2 = w.fruits[i], b2 = w.fruits[j];
            if (a2.t !== b2.t) continue;
            var dd = Math.hypot(b2.x - a2.x, b2.y - a2.y);
            if (dd < a2.r + b2.r + 2 && dd < bd) { bd = dd; bi = i; bj = j; }
          }
        }
        if (bi < 0) break;
        var A = w.fruits[bi], B = w.fruits[bj];
        var mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
        var mvx = (A.vx + B.vx) / 2, mvy = (A.vy + B.vy) / 2;
        w.fruits.splice(bj, 1);
        w.fruits.splice(bi, 1);
        w.merges++;
        if (A.t >= FRUITS.length - 1) {
          w.score += 1000;
          events.push({ type: 'melon2', x: mx, y: my, points: 1000 });
        } else {
          var nf = addFruit(w, A.t + 1, mx, my);
          nf.vx = mvx; nf.vy = Math.min(mvy, 0); nf.pop = 1; nf.age = Math.max(A.age, B.age);
          // 벽·바닥 밖으로 튀어나가지 않게 가둔다
          nf.x = Math.max(nf.r, Math.min(w.w - nf.r, nf.x));
          nf.y = Math.min(w.h - nf.r, nf.y);
          w.score += MERGE_POINTS[A.t + 1];
          events.push({ type: 'merge', tier: A.t + 1, x: mx, y: my, points: MERGE_POINTS[A.t + 1] });
        }
      }
    }
    // 넘침 판정: 떨어진 지 한참 된 과일이 느린 속도로 선 위에 머물면 게임 오버
    for (var k = 0; k < w.fruits.length; k++) {
      var g = w.fruits[k];
      var slow = Math.hypot(g.vx, g.vy) < 260;
      if (g.age > 1.4 && slow && g.y - g.r < w.lineY) {
        g.overT += dt;
        if (g.overT > 1.1 && !w.over) { w.over = true; events.push({ type: 'over' }); }
      } else g.overT = 0;
    }
    return events;
  }

  /* ── 🔢 숫자 합치기 2048 ── */
  /* 난이도: 쉬움은 5x5 넓은 판, 도전은 4가 자주 나오고 무르기가 적다 */
  var NUM_DIFFS = [
    { name: '🌱 쉬움', age: '5~6살', size: 5, p4: 0.05, undo: 20, goal: 512, desc: '5×5 넓은 판 · 목표 512' },
    { name: '🌿 보통', age: '7살', size: 4, p4: 0.1, undo: 10, goal: 2048, desc: '4×4 판 · 목표 2048' },
    { name: '🌳 도전', age: '8~10살', size: 4, p4: 0.25, undo: 3, goal: 4096, desc: '4가 자주 나와요 · 무르기 3번 · 목표 4096' }
  ];
  function slideLine(line) {
    var vals = line.filter(function (v) { return v !== 0; });
    var out = [], gained = 0, mergedAt = [];
    for (var i = 0; i < vals.length; i++) {
      if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
        var v = vals[i] * 2;
        out.push(v); gained += v; mergedAt.push(out.length - 1); i++;
      } else out.push(vals[i]);
    }
    while (out.length < line.length) out.push(0);
    return { line: out, gained: gained, mergedAt: mergedAt };
  }
  // dir: 0 왼쪽, 1 오른쪽, 2 위, 3 아래
  function move2048(board, dir, size) {
    size = size || Math.round(Math.sqrt(board.length)) || 4;
    var next = board.slice(), gained = 0, moved = false, mergedCells = [];
    for (var l = 0; l < size; l++) {
      var idx = [];
      for (var k = 0; k < size; k++) {
        var r, c;
        if (dir === 0) { r = l; c = k; }
        else if (dir === 1) { r = l; c = size - 1 - k; }
        else if (dir === 2) { r = k; c = l; }
        else { r = size - 1 - k; c = l; }
        idx.push(r * size + c);
      }
      var res = slideLine(idx.map(function (i) { return board[i]; }));
      gained += res.gained;
      res.mergedAt.forEach(function (p) { mergedCells.push(idx[p]); });
      idx.forEach(function (cell, p) {
        if (next[cell] !== res.line[p]) moved = true;
        next[cell] = res.line[p];
      });
    }
    return { board: next, gained: gained, moved: moved, mergedCells: mergedCells };
  }
  function spawn2048(board, rng, p4) {
    var empty = [];
    board.forEach(function (v, i) { if (!v) empty.push(i); });
    if (!empty.length) return -1;
    var r = rng || Math.random;
    var cell = empty[Math.floor(r() * empty.length)];
    board[cell] = r() < (typeof p4 === 'number' ? p4 : 0.1) ? 4 : 2;
    return cell;
  }
  function isOver2048(board, size) {
    size = size || Math.round(Math.sqrt(board.length)) || 4;
    for (var i = 0; i < board.length; i++) {
      if (!board[i]) return false;
      var r = Math.floor(i / size), c = i % size;
      if (c < size - 1 && board[i] === board[i + 1]) return false;
      if (r < size - 1 && board[i] === board[i + size]) return false;
    }
    return true;
  }
  function maxTile(board) { return Math.max.apply(null, board.concat([0])); }

  /* ── 🌈 순서 기억하기 ── */
  /* 난이도: 도전은 동물 6마리·빠른 속도·기회 1번이라 8~10세도 긴장감 있게 */
  var SIMON_DIFFS = [
    { name: '🌱 쉬움', age: '5~6살', speed: 780, start: 2, pads: 4, lives: 3, desc: '천천히 · 기회 3번' },
    { name: '🌿 보통', age: '7살', speed: 560, start: 3, pads: 4, lives: 2, desc: '동물 4마리 · 기회 2번' },
    { name: '🌳 도전', age: '8~10살', speed: 400, start: 4, pads: 6, lives: 1, desc: '동물 6마리 · 빠르게 · 기회 1번' }
  ];
  function simonCheck(seq, input) {
    for (var i = 0; i < input.length; i++) if (input[i] !== seq[i]) return 'wrong';
    return input.length >= seq.length ? 'done' : 'ok';
  }

  /* ── 🔷 패턴 완성하기 ── */
  var PAT_SETS = [
    ['🍎', '🍌', '🍇', '🍊', '🍓'],
    ['🐶', '🐱', '🐰', '🐸', '🐷'],
    ['🔴', '🔵', '🟡', '🟢', '🟣'],
    ['⭐', '🌙', '☀️', '☁️', '🌈'],
    ['🚗', '🚌', '🚲', '✈️', '🚢']
  ];
  function shufArr(a, rng) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  var PAT_DIFFS = [
    { name: '🌱 쉬움', age: '5~6살', desc: '두 그림 번갈아 · 보기 3개' },
    { name: '🌿 보통', age: '7살', desc: '세 그림 규칙 · 보기 4개 · 숫자 규칙' },
    { name: '🌳 도전', age: '8~10살', desc: '긴 규칙 · 두 배·거꾸로 숫자' }
  ];
  // level 1: 두 개 번갈아, 보기 3개 / level 2: 세 개 단위(AAB·ABB 포함)·숫자 규칙, 6개 제시 보기 4개
  // level 3: 네~다섯 개 단위(ABAC·AABBC)·두 배/거꾸로 숫자 규칙, 6개 제시 보기 4개
  function makePattern(level, rng) {
    rng = rng || Math.random;
    var shownLen = level === 1 ? 5 : 6;
    var nChoices = level === 1 ? 3 : 4;
    if (level >= 2 && rng() < (level === 2 ? 0.3 : 0.45)) {
      var vals = [], kind = rng(), i, step, start;
      if (level >= 3 && kind < 0.3) {           // 두 배씩 커지기
        start = [1, 2, 3][Math.floor(rng() * 3)];
        for (i = 0; i <= shownLen; i++) vals.push(start * Math.pow(2, i));
        step = vals[shownLen] - vals[shownLen - 1];
      } else if (level >= 3 && kind < 0.55) {   // 거꾸로 작아지기
        step = [2, 3, 5][Math.floor(rng() * 3)];
        start = step * shownLen + 1 + Math.floor(rng() * 9);
        for (i = 0; i <= shownLen; i++) vals.push(start - step * i);
      } else {                                   // 일정하게 커지기
        step = level === 2 ? [2, 5][Math.floor(rng() * 2)] : [3, 4, 5, 10][Math.floor(rng() * 4)];
        start = 1 + Math.floor(rng() * (level === 2 ? 9 : 20));
        for (i = 0; i <= shownLen; i++) vals.push(start + step * i);
      }
      var ans = vals[shownLen];
      var cand = [ans + step, ans - step, ans + 1, ans + 2, ans - 1, ans * 2, ans + 3, ans + 10, ans + step * 2]
        .filter(function (v, ix, a) { return v > 0 && v !== ans && a.indexOf(v) === ix && vals.indexOf(v) < 0; });
      for (var extra = ans + 4; cand.length < nChoices - 1; extra++)
        if (vals.indexOf(extra) < 0 && cand.indexOf(extra) < 0) cand.push(extra);
      var chN = shufArr([ans].concat(shufArr(cand, rng).slice(0, nChoices - 1)), rng).map(String);
      return { shown: vals.slice(0, shownLen).map(String), answer: String(ans), choices: chN, kind: 'num' };
    }
    var set = shufArr(PAT_SETS[Math.floor(rng() * PAT_SETS.length)], rng);
    var unit, r = rng();
    if (level === 1) unit = [set[0], set[1]];
    else if (level === 2) unit = r < 0.4 ? [set[0], set[1], set[2]]
      : r < 0.7 ? [set[0], set[0], set[1]] : [set[0], set[1], set[1]];
    else unit = r < 0.4 ? [set[0], set[1], set[2], set[3]]
      : r < 0.7 ? [set[0], set[1], set[0], set[2]]           // ABAC
      : [set[0], set[0], set[1], set[1], set[2]];            // AABBC
    var shown = [];
    for (var j = 0; j < shownLen; j++) shown.push(unit[j % unit.length]);
    var answer = unit[shownLen % unit.length];
    var others = shufArr(set.filter(function (e) { return e !== answer; }), rng).slice(0, nChoices - 1);
    return { shown: shown, answer: answer, choices: shufArr([answer].concat(others), rng), kind: 'em' };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      FRUITS: FRUITS, FRUIT_DIFFS: FRUIT_DIFFS, NUM_DIFFS: NUM_DIFFS,
      SIMON_DIFFS: SIMON_DIFFS, PAT_DIFFS: PAT_DIFFS,
      fruitWorld: fruitWorld, addFruit: addFruit, fruitStep: fruitStep,
      randDropTier: randDropTier, slideLine: slideLine, move2048: move2048,
      spawn2048: spawn2048, isOver2048: isOver2048, maxTile: maxTile,
      simonCheck: simonCheck, makePattern: makePattern
    };
  }
  if (typeof window === 'undefined' || !window.App) return;

  /* ════════════════ 화면(UI) ════════════════ */
  var App = window.App, SD = App.SD, U = window.Util;
  function $(id) { return document.getElementById(id); }
  function save() { App.writeSave(); }
  function mission(id) { if (window.Mission) window.Mission.add(id); }
  function guideHtml(id, text) {
    return '<div class="mg-guide"><span>' + text + '</span>' +
      '<button class="mg-say" onclick="MergeGames.say(\'' + id + '\')" aria-label="설명 듣기">🔊</button></div>';
  }
  var GUIDES = {
    fruit: '손가락을 움직여 과일을 떨어뜨려요. 같은 과일끼리 닿으면 더 큰 과일이 돼요. 수박을 만들어 보세요!',
    num: '손가락으로 쓱 밀거나 화살표 버튼을 눌러요. 같은 숫자가 만나면 더 큰 숫자가 돼요. 2048을 만들어 보세요!',
    simon: '반짝이는 순서를 잘 보고, 똑같은 순서로 눌러 보세요. 점점 길어져요!',
    pattern: '규칙을 찾아서 빈칸에 들어갈 그림을 골라 보세요!'
  };
  function say(id) { if (App.speak) App.speak(GUIDES[id]); }

  /* 난이도 선택 저장 (kidsapp4 새 필드만 추가 — 예전 세이브 호환) */
  function diffOf(key, dflt, max) {
    var v = SD[key];
    return (typeof v === 'number' && v >= 0 && v <= max) ? v : dflt;
  }
  function bestOf(key, diff) {
    var m = SD[key];
    return (m && typeof m === 'object' && m[diff]) || 0;
  }
  function putBest(key, diff, val) {
    if (!SD[key] || typeof SD[key] !== 'object') SD[key] = {};
    if (val > (SD[key][diff] || 0)) SD[key][diff] = val;
  }
  function diffChips(diffs, cur, fn) {
    return '<div class="mg-chips">' + diffs.map(function (d, i) {
      return '<button class="mg-diff' + (i === cur ? ' on' : '') + '" title="' + d.desc + '" ' +
        'onclick="MergeGames.' + fn + '(' + i + ')">' + d.name + ' <small>' + d.age + '</small></button>';
    }).join('') + '</div>' +
    '<div class="mg-diff-desc">' + diffs[cur].desc + '</div>';
  }
  /* 공통 CSS를 건드리지 않고 이 모듈 전용 스타일만 주입 */
  (function injectCss() {
    if (document.getElementById('mg-a-css')) return;
    var st = document.createElement('style');
    st.id = 'mg-a-css';
    st.textContent =
      '.mg-diff small{opacity:.75;font-size:.72em;}' +
      '.mg-diff-desc{color:rgba(255,255,255,.75);font-size:.8rem;text-align:center;margin-top:-4px;}' +
      '.mg-evo-fruit{display:inline-block;width:26px;height:26px;background-size:500% 200%;vertical-align:middle;}' +
      '#num-board.num5 .num-cell{font-size:1.2rem;border-radius:10px;}' +
      '#num-board.num5 .num-cell.num-sm{font-size:1rem;}' +
      '#num-board.num5 .num-cell.num-xs{font-size:.82rem;}' +
      '.sm-pads.six{grid-template-columns:repeat(3,1fr);width:min(88vw,330px);gap:10px;}' +
      '.sm-pad{display:flex;align-items:center;justify-content:center;padding:6px;}' +
      '.sm-face{width:88%;height:88%;border-radius:50%;background-size:300% 200%;' +
      'box-shadow:inset 0 0 0 3px rgba(255,255,255,.65);pointer-events:none;}' +
      '.pt-seq.many .pt-item{width:44px;height:44px;font-size:1.5rem;border-radius:12px;}' +
      '.pt-choices.four{gap:9px;}' +
      '.pt-choices.four .pt-choice{width:72px;height:72px;font-size:2.1rem;}' +
      '#pt-levels .mg-diff-desc{width:100%;}';
    document.head.appendChild(st);
  })();

  /* ── 🍉 과일 합치기 화면 ── */
  var F = { w: null, cur: 0, next: 0, aimX: 180, cool: 0, raf: 0, last: 0, rewarded: false, praise: '', praiseT: 0, drops: 0, pending: false, saveT: 0, diff: diffOf('fruitDiff', 1, 2) };
  var fruitImg = null, fruitImgReady = false;
  (function loadFruitImg() {
    if (!window.FRUIT_IMG || typeof Image === 'undefined') return;
    fruitImg = new Image();
    fruitImg.onload = function () { fruitImgReady = true; drawFruit(); };
    fruitImg.src = window.FRUIT_IMG;
  })();
  function openFruit() {
    App.show('fruit');
    var d = App.Resume.get('fruit');
    if (d && d.drops > 0 && Array.isArray(d.fruits)) {
      F.diff = (typeof d.diff === 'number' && FRUIT_DIFFS[d.diff]) ? d.diff : 1; /* 옛 저장은 보통 */
      renderFruit();
      F.pending = true;
      loadFruit(d); /* 선택 전 미리보기로 판을 보여 주되 물리는 멈춰 둔다 */
      drawFruit();
      App.Resume.ask({
        emoji: '🍉', title: '이어서 할까요?',
        summary: '과일 합치기 · ' + FRUIT_DIFFS[F.diff].name + ' · 점수 ' + d.score + '점 · 과일 ' + d.fruits.length + '개가 쌓여 있어요',
        onResume: function () { F.pending = false; F.last = 0; stopFruitLoop(); F.raf = requestAnimationFrame(fruitLoop); },
        onNew: function () { F.pending = false; App.Resume.clear('fruit'); newFruitGame(); }
      });
    } else { renderFruit(); newFruitGame(); }
  }
  function persistFruit() {
    if (F.pending || !F.w || F.w.over || F.drops === 0) return;
    App.Resume.save('fruit', {
      diff: F.diff,
      score: F.w.score, merges: F.w.merges, maxTier: F.w.maxTier,
      cur: F.cur, next: F.next, aimX: Math.round(F.aimX), drops: F.drops, rewarded: F.rewarded,
      fruits: F.w.fruits.map(function (f) {
        return { t: f.t, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10,
          vx: Math.round(f.vx), vy: Math.round(f.vy), age: Math.round(f.age * 10) / 10 };
      })
    });
  }
  function loadFruit(d) {
    F.w = fruitWorld(F.diff);
    F.w.score = d.score || 0; F.w.merges = d.merges || 0; F.w.maxTier = d.maxTier || 0;
    (d.fruits || []).forEach(function (fd) {
      if (fd.t < 0 || fd.t >= FRUITS.length) return;
      var f = addFruit(F.w, fd.t, fd.x, fd.y);
      f.vx = fd.vx || 0; f.vy = fd.vy || 0; f.age = fd.age || 0;
    });
    F.cur = d.cur || 0; F.next = d.next || 0; F.aimX = d.aimX || 180;
    F.drops = d.drops || 0; F.rewarded = !!d.rewarded; F.cool = 0.35; F.praise = '';
    var ov = $('fr-over'); if (ov) ov.style.display = 'none';
    updateFruitHud();
  }
  function renderFruit() {
    $('fruit-body').innerHTML =
      guideHtml('fruit', '👆 움직이고 떼면 떨어져요! 같은 과일끼리 합쳐요') +
      diffChips(FRUIT_DIFFS, F.diff, 'fruitDiff') +
      '<div class="mg-hud">' +
        '<span class="mg-chip">⭐ 점수 <b id="fr-score">0</b></span>' +
         '<span class="mg-chip">🏆 최고 <b id="fr-best">' + bestOf('fruitBestDiff', F.diff) + '</b></span>' +
        '<span class="mg-chip">다음 <b id="fr-next"></b></span>' +
        '<button class="mg-btn" onclick="MergeGames.fruitRestart()">↻ 새로 하기</button>' +
      '</div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>' +
      '<div class="mg-stage"><canvas id="fr-cv"></canvas>' +
        '<div class="mg-over" id="fr-over" style="display:none"></div></div>' +
      '<div class="mg-evo" aria-label="과일 진화표">' +
        FRUITS.map(function (f, i) {
          return window.FRUIT_IMG
            ? '<span class="mg-evo-fruit" title="' + f.name + '" style="background-image:url(' + window.FRUIT_IMG + ');' +
              'background-position:' + (i % 5) * 25 + '% ' + Math.floor(i / 5) * 100 + '%"></span>'
            : '<span title="' + f.name + '">' + f.em + '</span>';
        }).join('<i>›</i>') +
      '</div>';
    var cv = $('fr-cv');
    var availW = Math.min(window.innerWidth - 24, 400);
    var availH = Math.max(280, window.innerHeight - 395); /* 난이도 칩이 늘어난 만큼 캔버스 축소 */
    var scale = Math.min(availW / 360, availH / 520);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = 360 * scale * dpr; cv.height = 520 * scale * dpr;
    cv.style.width = (360 * scale) + 'px'; cv.style.height = (520 * scale) + 'px';
    cv._scale = scale * dpr;
    function aim(e) {
      var rect = cv.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width * 360;
      var r = FRUITS[F.cur].r * FRUIT_DIFFS[F.diff].scale;
      F.aimX = Math.max(r, Math.min(360 - r, x));
    }
    cv.addEventListener('pointerdown', function (e) { e.preventDefault(); aim(e); });
    cv.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') aim(e); });
    cv.addEventListener('pointerup', function (e) { e.preventDefault(); aim(e); dropFruit(); });
  }
  function newFruitGame() {
    App.Resume.clear('fruit');
    F.w = fruitWorld(F.diff); F.cur = randDropTier(null, F.diff); F.next = randDropTier(null, F.diff);
    F.aimX = 180; F.cool = 0; F.rewarded = false; F.praise = ''; F.drops = 0; F.saveT = 0;
    var ov = $('fr-over'); if (ov) ov.style.display = 'none';
    updateFruitHud();
    stopFruitLoop();
    F.last = 0;
    F.raf = requestAnimationFrame(fruitLoop);
  }
  function stopFruitLoop() { if (F.raf) cancelAnimationFrame(F.raf); F.raf = 0; }
  function dropFruit() {
    if (!F.w || F.w.over || F.cool > 0) return;
    if (F.pending) return;
    addFruit(F.w, F.cur, F.aimX, 48);
    F.drops++;
    U.tone(320, 0, 0.06, 'sine', 0.05);
    F.cur = F.next; F.next = randDropTier(null, F.diff); F.cool = FRUIT_DIFFS[F.diff].cool;
    var r = FRUITS[F.cur].r * FRUIT_DIFFS[F.diff].scale;
    F.aimX = Math.max(r, Math.min(360 - r, F.aimX));
    updateFruitHud();
    persistFruit();
  }
  function updateFruitHud() {
    var s = $('fr-score'); if (s) s.textContent = F.w ? F.w.score : 0;
    var b = $('fr-best'); if (b) b.textContent = bestOf('fruitBestDiff', F.diff);
    var nx = $('fr-next'); if (nx) nx.textContent = FRUITS[F.next].em;
  }
  function fruitLoop(ts) {
    F.raf = requestAnimationFrame(fruitLoop);
    if (!F.last) F.last = ts;
    var dt = Math.min(0.033, (ts - F.last) / 1000);
    F.last = ts;
    if (F.cool > 0) F.cool -= dt;
    if (F.praiseT > 0) F.praiseT -= dt;
    var events = fruitStep(F.w, dt);
    events.forEach(function (ev) {
      if (ev.type === 'merge') {
        U.tone(440 + ev.tier * 70, 0, 0.12, 'sine', 0.1);
        if (ev.tier >= 9 && !F.rewarded) {
          F.rewarded = true;
          U.doConfetti();
          App.earnReward('🍉', '수박을 만들었어요! 대단해요!');
        } else if (ev.tier >= 6) {
          F.praise = FRUITS[ev.tier].em + ' ' + FRUITS[ev.tier].name + ' 완성! 멋져요!';
          F.praiseT = 1.6;
        }
      } else if (ev.type === 'melon2') {
        U.doConfetti(); U.beep('win');
        F.praise = '🍉🍉 수박 두 개가 펑! +1000점'; F.praiseT = 2.2;
      } else if (ev.type === 'over') {
        fruitGameOver();
      }
    });
    if (events.length) { updateFruitHud(); persistFruit(); }
    F.saveT += dt;
    if (F.saveT > 2) { F.saveT = 0; persistFruit(); }
    drawFruit();
  }
  function drawFruit() {
    var cv = $('fr-cv');
    if (!cv || !F.w) return;
    var ctx = cv.getContext('2d');
    ctx.setTransform(cv._scale, 0, 0, cv._scale, 0, 0);
    ctx.clearRect(0, 0, 360, 520);
    var grad = ctx.createLinearGradient(0, 0, 0, 520);
    grad.addColorStop(0, '#fff8e1'); grad.addColorStop(1, '#ffe0b2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 360, 520);
    // 넘침 선
    ctx.strokeStyle = 'rgba(229,57,53,.65)';
    ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, F.w.lineY); ctx.lineTo(360, F.w.lineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(198,40,40,.8)';
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('이 선을 넘으면 끝!', 8, F.w.lineY - 6);
    // 조준선 + 떨어뜨릴 과일
    if (!F.w.over && F.cool <= 0) {
      ctx.strokeStyle = 'rgba(0,0,0,.25)';
      ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.moveTo(F.aimX, 48); ctx.lineTo(F.aimX, 520); ctx.stroke();
      ctx.setLineDash([]);
      drawOneFruit(ctx, F.cur, F.aimX, 48, 1);
    }
    F.w.fruits.forEach(function (f) {
      var sc = 1 + 0.28 * f.pop;
      if (f.overT > 0.15) { // 넘치기 직전 경고
        ctx.strokeStyle = 'rgba(229,57,53,' + Math.min(1, f.overT) + ')';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 4, 0, Math.PI * 2); ctx.stroke();
      }
      drawOneFruit(ctx, f.t, f.x, f.y, sc);
    });
    if (F.praiseT > 0 && F.praise) {
      ctx.fillStyle = 'rgba(46,125,50,.92)';
      ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(F.praise, 180, 150);
    }
  }
  function drawOneFruit(ctx, tier, x, y, sc) {
    var f = FRUITS[tier], r = f.r * FRUIT_DIFFS[F.diff].scale * sc;
    if (fruitImgReady && fruitImg) {
      var d = r * 2.18;
      ctx.save();
      ctx.fillStyle = 'rgba(120,70,20,.18)';
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.92, r * 0.78, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(fruitImg, (tier % 5) * 256, Math.floor(tier / 5) * 256, 256, 256,
        x - d / 2, y - d / 2, d, d);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.fillStyle = f.color;
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = Math.round(r * 1.3) + 'px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(f.em, x, y + r * 0.06);
    ctx.textBaseline = 'alphabetic';
  }
  function fruitGameOver() {
    App.Resume.clear('fruit');
    mission('fruit');
    var isBest = F.w.score > bestOf('fruitBestDiff', F.diff);
    putBest('fruitBestDiff', F.diff, F.w.score);
    if (F.w.score > (SD.fruitBest || 0)) SD.fruitBest = F.w.score;
    save();
    updateFruitHud();
    U.beep('ng');
    var big = FRUITS[F.w.maxTier];
    var ov = $('fr-over');
    ov.innerHTML =
      '<div class="mg-over-card"><div class="mg-over-em">' + big.em + '</div>' +
      '<div class="mg-over-title">가득 찼어요!</div>' +
      '<div class="mg-over-msg">점수 <b>' + F.w.score + '</b>점' +
        (isBest ? ' · 🏆 ' + FRUIT_DIFFS[F.diff].name + ' 최고 기록!' : ' · 최고 ' + bestOf('fruitBestDiff', F.diff) + '점') + '<br>' +
        '가장 큰 과일: ' + big.em + ' ' + big.name + '</div>' +
      '<div class="mg-over-btns"><button class="mg-big-btn" onclick="MergeGames.fruitRestart()">↻ 한 번 더</button>' +
      '<button class="mg-big-btn ghost" onclick="App.home()">🏠 홈으로</button></div></div>';
    ov.style.display = 'flex';
    if (isBest && F.w.score >= 200 && !F.rewarded) {
      F.rewarded = true;
      setTimeout(function () { App.earnReward('🍉', '과일 합치기 최고 기록 ' + F.w.score + '점!'); }, 500);
    }
  }

  /* ── 🔢 숫자 합치기 2048 화면 ── */
  var N = { board: [], score: 0, undo: [], wonGoal: false, over: false, missionDone: false, moves: 0, pending: false, diff: diffOf('numDiff', 1, 2) };
  function numCfg() { return NUM_DIFFS[N.diff]; }
  function openNum() {
    App.show('num2048');
    var d = App.Resume.get('num2048');
    var dDiff = d && typeof d.diff === 'number' && NUM_DIFFS[d.diff] ? d.diff : 1; /* 옛 저장은 보통 4x4 */
    if (d && d.moves > 0 && Array.isArray(d.board) && d.board.length === NUM_DIFFS[dDiff].size * NUM_DIFFS[dDiff].size) {
      N.diff = dDiff;
      renderNum();
      N.pending = true;
      loadNum(d);
      App.Resume.ask({
        emoji: '🔢', title: '이어서 할까요?',
        summary: '숫자 합치기 · ' + NUM_DIFFS[N.diff].name + ' · 점수 ' + d.score + '점 · 가장 큰 숫자 ' + maxTile(d.board),
        onResume: function () { N.pending = false; },
        onNew: function () { N.pending = false; App.Resume.clear('num2048'); newNumGame(); }
      });
    } else { renderNum(); newNumGame(); }
  }
  function persistNum() {
    if (N.pending || N.over || N.moves === 0) return;
    App.Resume.save('num2048', {
      diff: N.diff,
      board: N.board, score: N.score, undo: N.undo, moves: N.moves,
      wonGoal: N.wonGoal, missionDone: N.missionDone
    });
  }
  function loadNum(d) {
    N.board = d.board.slice(); N.score = d.score || 0;
    N.undo = Array.isArray(d.undo) ? d.undo : [];
    N.moves = d.moves || 0; N.over = false;
    N.wonGoal = !!d.wonGoal || !!d.won2048; N.missionDone = !!d.missionDone;
    var ov = $('num-over'); if (ov) ov.style.display = 'none';
    drawNum(-1, []);
  }
  function renderNum() {
    $('num-body').innerHTML =
      guideHtml('num', '👆 쓱 밀거나 화살표를 눌러요. 같은 숫자를 합쳐요! 목표 ' + numCfg().goal + '!') +
      diffChips(NUM_DIFFS, N.diff, 'numDiff') +
      '<div class="mg-hud">' +
        '<span class="mg-chip">⭐ 점수 <b id="num-score">0</b></span>' +
         '<span class="mg-chip">🏆 최고 <b id="num-best">' + bestOf('numBestDiff', N.diff) + '</b></span>' +
        '<button class="mg-btn" id="num-undo" onclick="MergeGames.numUndo()">↩ 무르기</button>' +
        '<button class="mg-btn" onclick="MergeGames.numRestart()">↻ 새로 하기</button>' +
      '</div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>' +
      '<div class="mg-stage"><div id="num-board"></div>' +
        '<div class="mg-over" id="num-over" style="display:none"></div></div>' +
      '<div class="num-pad">' +
        '<span></span><button onclick="MergeGames.numMove(2)" aria-label="위로">⬆️</button><span></span>' +
        '<button onclick="MergeGames.numMove(0)" aria-label="왼쪽으로">⬅️</button>' +
        '<button onclick="MergeGames.numMove(3)" aria-label="아래로">⬇️</button>' +
        '<button onclick="MergeGames.numMove(1)" aria-label="오른쪽으로">➡️</button>' +
      '</div>';
    var bd = $('num-board');
    var size = Math.min(window.innerWidth - 32, Math.max(260, window.innerHeight - 470), 380);
    bd.style.width = size + 'px'; bd.style.height = size + 'px';
    bd.style.gridTemplateColumns = 'repeat(' + numCfg().size + ',1fr)';
    bd.style.gridTemplateRows = 'repeat(' + numCfg().size + ',1fr)';
    bd.className = numCfg().size === 5 ? 'num5' : '';
    var sx = 0, sy = 0;
    bd.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; });
    bd.addEventListener('pointerup', function (e) {
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      numMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 0) : (dy > 0 ? 3 : 2));
    });
  }
  function newNumGame() {
    App.Resume.clear('num2048');
    N.board = new Array(numCfg().size * numCfg().size).fill(0);
    spawn2048(N.board, null, numCfg().p4); spawn2048(N.board, null, numCfg().p4);
    N.score = 0; N.undo = []; N.wonGoal = false; N.over = false; N.missionDone = false; N.moves = 0;
    var ov = $('num-over'); if (ov) ov.style.display = 'none';
    drawNum(-1, []);
  }
  function drawNum(spawnCell, mergedCells) {
    var bd = $('num-board');
    if (!bd) return;
    bd.innerHTML = N.board.map(function (v, i) {
      var cls = 'num-cell' + (v ? ' t' + Math.min(v, 4096) : '') +
        (i === spawnCell ? ' pop' : '') + (mergedCells.indexOf(i) >= 0 ? ' merged' : '');
      var fs = v >= 1000 ? ' num-xs' : (v >= 100 ? ' num-sm' : '');
      return '<div class="' + cls + fs + '">' + (v || '') + '</div>';
    }).join('');
    $('num-score').textContent = N.score;
    $('num-best').textContent = bestOf('numBestDiff', N.diff);
    $('num-undo').disabled = !N.undo.length;
    $('num-undo').textContent = '↩ 무르기' + (N.undo.length ? ' (' + N.undo.length + ')' : '');
  }
  function numMove(dir) {
    if (N.over || N.pending) return;
    var res = move2048(N.board, dir, numCfg().size);
    if (!res.moved) { U.beep('ng'); return; }
    N.undo.push({ board: N.board.slice(), score: N.score });
    if (N.undo.length > numCfg().undo) N.undo.shift();
    N.board = res.board;
    N.score += res.gained;
    N.moves++;
    var cell = spawn2048(N.board, null, numCfg().p4);
    putBest('numBestDiff', N.diff, N.score);
    if (N.score > (SD.numBest || 0)) SD.numBest = N.score;
    save();
    var mt = maxTile(N.board);
    if (mt > (SD.numBestTile || 0)) { SD.numBestTile = mt; save(); }
    U.tone(res.gained ? 660 : 440, 0, 0.08, 'sine', 0.08);
    drawNum(cell, res.mergedCells);
    if (!N.missionDone && mt >= 256) { N.missionDone = true; mission('num2048'); }
    if (mt >= numCfg().goal && !N.wonGoal) { N.wonGoal = true; numCelebrate(numCfg().goal); }
    else if (isOver2048(N.board, numCfg().size)) numGameOver();
    persistNum();
  }
  function numCelebrate(tile) {
    U.doConfetti(); U.beep('win');
    mission('num2048'); N.missionDone = true;
    var ov = $('num-over');
    ov.innerHTML =
      '<div class="mg-over-card"><div class="mg-over-em">🎉</div>' +
      '<div class="mg-over-title">' + tile + ' 완성!</div>' +
       '<div class="mg-over-msg">' + NUM_DIFFS[N.diff].name + ' 목표 달성! 계속 이어서 더 큰 숫자를 만들어 봐요!</div>' +
      '<div class="mg-over-btns"><button class="mg-big-btn" onclick="MergeGames.numContinue()">▶ 계속하기</button>' +
      '<button class="mg-big-btn ghost" onclick="MergeGames.numRestart()">↻ 다시 하기</button></div></div>';
    ov.style.display = 'flex';
    App.earnReward('🔢', '숫자 합치기 ' + tile + '을(를) 만들었어요!');
  }
  function numGameOver() {
    N.over = true;
    App.Resume.clear('num2048');
    mission('num2048');
    U.beep('ng');
    var ov = $('num-over');
    ov.innerHTML =
      '<div class="mg-over-card"><div class="mg-over-em">🧩</div>' +
      '<div class="mg-over-title">더 움직일 수 없어요</div>' +
      '<div class="mg-over-msg">점수 <b>' + N.score + '</b>점 · 가장 큰 숫자 <b>' + maxTile(N.board) + '</b></div>' +
      '<div class="mg-over-btns"><button class="mg-big-btn" onclick="MergeGames.numRestart()">↻ 한 번 더</button>' +
      '<button class="mg-big-btn ghost" onclick="App.home()">🏠 홈으로</button></div></div>';
    ov.style.display = 'flex';
  }
  function numUndo() {
    var prev = N.undo.pop();
    if (!prev) return;
    N.board = prev.board; N.score = prev.score; N.over = false;
    if (N.moves > 0) N.moves--;
    var ov = $('num-over'); if (ov) ov.style.display = 'none';
    drawNum(-1, []);
    if (N.moves === 0) App.Resume.clear('num2048'); else persistNum();
  }

  /* ── 🌈 순서 기억하기 화면 ── */
  var PADS = [
    { em: '🐶', name: '강아지', bg: '#ef5350', freq: 392 },
    { em: '🐱', name: '고양이', bg: '#42a5f5', freq: 494 },
    { em: '🐰', name: '토끼', bg: '#66bb6a', freq: 587 },
    { em: '🐸', name: '개구리', bg: '#ffee58', freq: 698 },
    { em: '🦊', name: '여우', bg: '#ab47bc', freq: 784 },
    { em: '🐼', name: '판다', bg: '#26a69a', freq: 880 }
  ];
  var DIFFS = SIMON_DIFFS;
  var SM = { diff: diffOf('simonDiff', 0, 2), seq: [], input: [], round: 0, phase: 'idle', mistakes: 0, timers: [], rewarded: false, playing: false, pending: false };
  function openSimon() {
    App.show('simon');
    var d = App.Resume.get('simon');
    if (d && d.round >= 2 && Array.isArray(d.seq) && d.seq.length &&
        d.seq.every(function (v) { return v >= 0 && v < DIFFS[d.diff || 0].pads; })) {
      SM.diff = d.diff || 0;
      renderSimon();
      SM.pending = true;
      $('sm-round').textContent = d.round;
      smStatus('💾 저장된 ' + d.round + '단계가 있어요!');
      App.Resume.ask({
        emoji: '🌈', title: '이어서 할까요?',
        summary: '순서 기억하기 · ' + DIFFS[d.diff || 0].name + ' · ' + d.round + '단계(순서 ' + d.seq.length + '개)까지 했어요',
        onResume: function () {
          SM.pending = false;
          SM.seq = d.seq.slice(); SM.round = d.round; SM.mistakes = d.mistakes || 0;
          SM.input = []; SM.playing = true; SM.rewarded = d.round >= 8;
          $('sm-round').textContent = SM.round;
          $('sm-actions').innerHTML = '';
          simonPlayback(); /* 순서를 다시 보여 주고 이어서 입력받는다 */
        },
        onNew: function () { SM.pending = false; App.Resume.clear('simon'); renderSimon(); }
      });
    } else renderSimon();
  }
  function persistSimon() {
    if (SM.pending || !SM.playing || SM.round < 2) return;
    App.Resume.save('simon', { diff: SM.diff, seq: SM.seq, round: SM.round, mistakes: SM.mistakes });
  }
  function renderSimon() {
    $('simon-body').innerHTML =
      guideHtml('simon', '👀 반짝이는 순서를 보고 똑같이 눌러요!') +
      '<div class="mg-hud">' +
        '<span class="mg-chip">🎯 <b id="sm-round">0</b>단계</span>' +
        '<span class="mg-chip">🏆 최고 <b id="sm-best">' + bestOf('simonBestDiff', SM.diff) + '</b>단계</span>' +
        '<span class="mg-chip">❤️ 기회 <b id="sm-lives">' + DIFFS[SM.diff].lives + '</b></span>' +
        '<button class="mg-btn" onclick="MergeGames.simonRestart()">↻ 새로 하기</button>' +
      '</div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>' +
      diffChips(DIFFS, SM.diff, 'simonDiff') +
      '<div class="mg-status" id="sm-status">시작 버튼을 눌러요!</div>' +
      '<div class="sm-pads' + (DIFFS[SM.diff].pads > 4 ? ' six' : '') + '">' +
        PADS.slice(0, DIFFS[SM.diff].pads).map(function (p, i) {
          var face = window.SIMON_IMG
            ? '<span class="sm-face" style="background-image:url(' + window.SIMON_IMG + ');' +
              'background-position:' + (i % 3) * 50 + '% ' + Math.floor(i / 3) * 100 + '%"></span>'
            : p.em;
          return '<button class="sm-pad" id="sm-pad-' + i + '" style="background:' + p.bg + '" ' +
            'onclick="MergeGames.simonTap(' + i + ')" aria-label="' + p.name + ' 버튼">' + face + '</button>';
        }).join('') +
      '</div>' +
      '<div class="mg-actions" id="sm-actions">' +
        '<button class="mg-big-btn" onclick="MergeGames.simonStart()">▶ 시작하기</button></div>';
  }
  function smLater(fn, ms) { SM.timers.push(setTimeout(fn, ms)); }
  function smClearTimers() { SM.timers.forEach(clearTimeout); SM.timers = []; }
  function smStatus(t) { var e = $('sm-status'); if (e) e.textContent = t; }
  function smFlash(i, ms) {
    var el = $('sm-pad-' + i);
    if (!el) return;
    el.classList.add('lit');
    U.tone(PADS[i].freq, 0, Math.min(0.35, ms / 1000), 'sine', 0.14);
    setTimeout(function () { el.classList.remove('lit'); }, ms);
  }
  function simonStart() {
    smClearTimers();
    App.Resume.clear('simon');
    SM.seq = []; SM.round = 0; SM.mistakes = 0; SM.rewarded = false; SM.playing = true;
    var lv0 = $('sm-lives'); if (lv0) lv0.textContent = DIFFS[SM.diff].lives;
    $('sm-actions').innerHTML = '';
    simonNextRound(true);
  }
  function simonNextRound(first) {
    SM.round++;
    var target = first ? DIFFS[SM.diff].start : SM.seq.length + 1;
    while (SM.seq.length < target) SM.seq.push(Math.floor(Math.random() * DIFFS[SM.diff].pads));
    SM.input = [];
    $('sm-round').textContent = SM.round;
    persistSimon();
    simonPlayback();
  }
  function simonPlayback() {
    SM.phase = 'watch';
    smStatus('👀 잘 보세요… (' + SM.seq.length + '개)');
    var speed = DIFFS[SM.diff].speed;
    SM.seq.forEach(function (p, i) {
      smLater(function () { smFlash(p, speed * 0.62); }, 450 + i * speed);
    });
    smLater(function () {
      SM.phase = 'input';
      smStatus('👆 이제 똑같이 눌러 보세요!');
    }, 450 + SM.seq.length * speed + 120);
  }
  function simonTap(i) {
    if (SM.phase !== 'input') { smFlash(i, 180); return; }
    smFlash(i, 220);
    SM.input.push(i);
    var res = simonCheck(SM.seq, SM.input);
    if (res === 'wrong') {
      SM.mistakes++;
      persistSimon();
      U.beep('ng');
      var lv = $('sm-lives'); if (lv) lv.textContent = Math.max(0, DIFFS[SM.diff].lives - SM.mistakes);
      if (SM.mistakes >= DIFFS[SM.diff].lives) { simonGameOver(); return; }
      SM.phase = 'idle';
      smStatus('앗, 순서가 달랐어요! 한 번 더 보여 줄게요 👀');
      $('sm-actions').innerHTML =
        '<button class="mg-big-btn" onclick="MergeGames.simonReplay()">👀 다시 보기</button>';
    } else if (res === 'done') {
      SM.phase = 'idle';
      U.beep('combo');
      putBest('simonBestDiff', SM.diff, SM.round);
      if (SM.round > (SD.simonBest || 0)) SD.simonBest = SM.round;
      save(); $('sm-best').textContent = bestOf('simonBestDiff', SM.diff);
      if (SM.round >= 4) mission('simon');
      if (SM.round >= 8 && !SM.rewarded) {
        SM.rewarded = true;
        App.earnReward('🌈', '순서 기억하기 ' + SM.round + '단계까지 성공했어요!');
      }
      smStatus('🎉 맞혔어요! 다음은 하나 더 길어져요');
      smLater(function () { simonNextRound(false); }, 950);
    }
  }
  function simonGameOver() {
    SM.phase = 'idle';
    SM.playing = false;
    App.Resume.clear('simon');
    if (SM.round >= 4) mission('simon');
    smStatus('🌈 ' + SM.round + '단계까지 했어요! ' +
      (SM.round >= 6 ? '기억력이 정말 좋아요!' : '조금씩 길어지니까 또 해 봐요!'));
    $('sm-actions').innerHTML =
      '<button class="mg-big-btn" onclick="MergeGames.simonStart()">↻ 한 번 더</button>' +
      '<button class="mg-big-btn ghost" onclick="App.home()">🏠 홈으로</button>';
  }

  /* ── 🔷 패턴 완성하기 화면 ── */
  var PT = { level: diffOf('patternDiff', 0, 2) + 1, q: 0, correct: 0, cur: null, lock: false, finished: false, pending: false };
  var PT_TOTAL = 8;
  function openPattern() {
    App.show('pattern'); renderPattern();
    var d = App.Resume.get('pattern');
    if (d && d.q > 0 && d.q < PT_TOTAL && d.cur) {
      PT.level = d.level || 1;
      PT.pending = true;
      patternLevels();
      $('pt-prog').textContent = (d.q + 1) + ' / ' + PT_TOTAL + ' 문제';
      $('pt-score').textContent = d.correct || 0;
      App.Resume.ask({
        emoji: '🔷', title: '이어서 할까요?',
        summary: '패턴 완성하기 · ' + PAT_DIFFS[(d.level || 1) - 1].name +
          ' · ' + d.q + '문제 풀고 ' + (d.correct || 0) + '개 맞혔어요',
        onResume: function () {
          PT.pending = false;
          PT.q = d.q; PT.correct = d.correct || 0; PT.finished = false;
          patternLevels();
          $('pt-actions').innerHTML = '';
          showPatternQ(d.cur); /* 풀던 문제를 그대로 다시 보여 준다 */
        },
        onNew: function () { PT.pending = false; App.Resume.clear('pattern'); patternStart(PT.level, true); }
      });
    } else patternStart(PT.level, true);
  }
  function persistPattern() {
    if (PT.pending || PT.finished || PT.q === 0 || PT.q >= PT_TOTAL || !PT.cur) return;
    App.Resume.save('pattern', { level: PT.level, q: PT.q, correct: PT.correct, cur: PT.cur });
  }
  function renderPattern() {
    $('pattern-body').innerHTML =
      guideHtml('pattern', '🔍 규칙을 찾아 빈칸에 들어갈 그림을 골라요!') +
      '<div class="mg-chips" id="pt-levels"></div>' +
      '<div class="mg-hud"><span class="mg-chip" id="pt-prog"></span>' +
      '<span class="mg-chip">⭐ 맞힌 개수 <b id="pt-score">0</b></span>' +
      '<button class="mg-btn" onclick="MergeGames.patternRestart()">↻ 새로 하기</button></div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>' +
      '<div class="mg-status" id="pt-status">다음에 올 그림은 무엇일까요?</div>' +
      '<div class="pt-seq" id="pt-seq"></div>' +
      '<div class="pt-choices" id="pt-choices"></div>' +
      '<div class="mg-actions" id="pt-actions"></div>';
  }
  function patternLevels() {
    $('pt-levels').innerHTML = [1, 2, 3].map(function (lv) {
      var cleared = (SD.patternCleared || []).indexOf(lv) >= 0;
      var d = PAT_DIFFS[lv - 1];
      return '<button class="mg-diff' + (lv === PT.level ? ' on' : '') + '" title="' + d.desc + '" ' +
        'onclick="MergeGames.patternStart(' + lv + ')">' +
        d.name + ' <small>' + d.age + '</small>' + (cleared ? ' ⭐' : '') + '</button>';
    }).join('') + '<div class="mg-diff-desc">' + PAT_DIFFS[PT.level - 1].desc + '</div>';
  }
  function patternStart(level, force) {
    if (!force && !PT.finished && PT.q > 0 && PT.q < PT_TOTAL) {
      App.Resume.confirmNew({
        emoji: '🔷', summary: '지금 풀던 세트(' + PT.q + '문제 진행)는 사라지고 처음부터 시작해요.',
        onConfirm: function () { patternStart(level, true); }
      });
      return;
    }
    App.Resume.clear('pattern');
    PT.level = level; PT.q = 0; PT.correct = 0; PT.finished = false;
    SD.patternDiff = level - 1; save();
    patternLevels();
    $('pt-actions').innerHTML = '';
    patternNext();
  }
  function patternNext() {
    if (PT.q >= PT_TOTAL) { patternFinish(); return; }
    showPatternQ(makePattern(PT.level));
  }
  function showPatternQ(cur) {
    PT.cur = cur;
    PT.lock = false;
    persistPattern();
    $('pt-prog').textContent = (PT.q + 1) + ' / ' + PT_TOTAL + ' 문제';
    $('pt-score').textContent = PT.correct;
    $('pt-status').textContent = PT.cur.kind === 'num' ? '숫자 규칙을 찾아요! 다음 숫자는?' : '다음에 올 그림은 무엇일까요?';
    $('pt-seq').className = 'pt-seq' + (PT.cur.shown.length > 5 ? ' many' : '');
    $('pt-seq').innerHTML = PT.cur.shown.map(function (e) {
      return '<span class="pt-item">' + e + '</span>';
    }).join('') + '<span class="pt-item blank">❓</span>';
    $('pt-choices').className = 'pt-choices' + (PT.cur.choices.length > 3 ? ' four' : '');
    $('pt-choices').innerHTML = PT.cur.choices.map(function (e, i) {
      return '<button class="pt-choice" onclick="MergeGames.patternAnswer(' + i + ')">' + e + '</button>';
    }).join('');
  }
  function patternAnswer(i) {
    if (PT.lock || !PT.cur) return;
    PT.lock = true;
    var picked = PT.cur.choices[i];
    var btns = $('pt-choices').children;
    for (var k = 0; k < btns.length; k++) {
      if (PT.cur.choices[k] === PT.cur.answer) btns[k].classList.add('right');
      else if (k === i) btns[k].classList.add('wrong');
      btns[k].disabled = true;
    }
    var blank = document.querySelector('#pt-seq .blank');
    if (blank) { blank.textContent = PT.cur.answer; blank.classList.add('filled'); }
    if (picked === PT.cur.answer) {
      PT.correct++;
      U.beep('ok');
      $('pt-status').textContent = ['🎉 정답이에요!', '👏 규칙을 찾았어요!', '⭐ 멋져요!'][PT.q % 3];
    } else {
      U.beep('ng');
      $('pt-status').textContent = '아쉬워요! 정답은 ' + PT.cur.answer + ' 이에요';
    }
    $('pt-score').textContent = PT.correct;
    PT.q++;
    if (PT.q < PT_TOTAL) { PT.cur = makePattern(PT.level); persistPattern(); }
    setTimeout(function () {
      if (PT.q >= PT_TOTAL) patternFinish();
      else showPatternQ(PT.cur);
    }, 1100);
  }
  function patternFinish() {
    PT.finished = true;
    App.Resume.clear('pattern');
    var stars = PT.correct >= 8 ? 3 : (PT.correct >= 6 ? 2 : (PT.correct >= 4 ? 1 : 0));
    mission('pattern');
    if (!SD.patternCleared) SD.patternCleared = [];
    var firstClear = stars > 0 && SD.patternCleared.indexOf(PT.level) < 0;
    if (stars > 0 && firstClear) SD.patternCleared.push(PT.level);
    if (PT.level > (SD.patternBest || 0) && stars > 0) SD.patternBest = PT.level;
    save();
    patternLevels();
    $('pt-prog').textContent = '끝!';
    $('pt-seq').innerHTML = '<span class="pt-item big">' + (stars ? '⭐'.repeat(stars) : '🌱') + '</span>';
    $('pt-choices').innerHTML = '';
    $('pt-status').textContent = PT.correct + '개 맞혔어요! ' +
      (stars === 3 ? '규칙 찾기 박사예요! 🎓' : stars ? '잘 했어요!' : '천천히 규칙을 살펴봐요!');
    if (stars) U.beep('win');
    $('pt-actions').innerHTML =
      '<button class="mg-big-btn" onclick="MergeGames.patternStart(' + PT.level + ')">↻ 한 번 더</button>' +
      (PT.level < 3 ? '<button class="mg-big-btn" onclick="MergeGames.patternStart(' + (PT.level + 1) + ')">▶ 다음 단계</button>' : '') +
      '<button class="mg-big-btn ghost" onclick="App.home()">🏠 홈으로</button>';
    if (firstClear) {
      setTimeout(function () {
        App.earnReward('🔷', '패턴 완성하기 ' + PAT_DIFFS[PT.level - 1].name + ' 단계를 깼어요!');
      }, 450);
    }
  }

  /* ── 등록 ── */
  window.MergeGames = {
    say: say,
    openFruit: openFruit,
    fruitDiff: function (i) {
      if (i === F.diff) return;
      var go = function () {
        F.diff = i; SD.fruitDiff = i; save(); F.pending = false;
        App.Resume.clear('fruit'); renderFruit(); newFruitGame();
      };
      if (F.w && !F.w.over && F.drops > 0) {
        App.Resume.confirmNew({ emoji: '🍉', summary: '난이도를 바꾸면 지금 판(점수 ' + F.w.score + '점)은 사라져요.', onConfirm: go });
      } else go();
    },
    fruitRestart: function () {
      if (F.w && !F.w.over && F.drops > 0) {
        App.Resume.confirmNew({
          emoji: '🍉', summary: '지금 판(점수 ' + F.w.score + '점)은 사라지고 처음부터 시작해요.',
          onConfirm: function () { newFruitGame(); }
        });
      } else newFruitGame();
    },
    openNum: openNum, numMove: numMove, numUndo: numUndo,
    numDiff: function (i) {
      if (i === N.diff) return;
      var go = function () {
        N.diff = i; SD.numDiff = i; save(); N.pending = false;
        App.Resume.clear('num2048'); renderNum(); newNumGame();
      };
      if (!N.over && N.moves > 0) {
        App.Resume.confirmNew({ emoji: '🔢', summary: '난이도를 바꾸면 지금 판(점수 ' + N.score + '점)은 사라져요.', onConfirm: go });
      } else go();
    },
    numRestart: function () {
      if (!N.over && N.moves > 0) {
        App.Resume.confirmNew({
          emoji: '🔢', summary: '지금 판(점수 ' + N.score + '점)은 사라지고 처음부터 시작해요.',
          onConfirm: function () { newNumGame(); }
        });
      } else newNumGame();
    },
    numContinue: function () { var ov = $('num-over'); if (ov) ov.style.display = 'none'; },
    openSimon: openSimon,
    simonDiff: function (i) {
      var go = function () { SM.diff = i; SD.simonDiff = i; save(); smClearTimers(); SM.phase = 'idle'; SM.playing = false; App.Resume.clear('simon'); renderSimon(); };
      if (SM.playing && SM.round >= 2) {
        App.Resume.confirmNew({ emoji: '🌈', summary: '난이도를 바꾸면 지금 판(' + SM.round + '단계)은 사라져요.', onConfirm: go });
      } else go();
    },
    simonRestart: function () {
      if (SM.playing && SM.round >= 2) {
        App.Resume.confirmNew({
          emoji: '🌈', summary: '지금 판(' + SM.round + '단계)은 사라지고 처음부터 시작해요.',
          onConfirm: function () { smClearTimers(); SM.phase = 'idle'; SM.playing = false; App.Resume.clear('simon'); renderSimon(); }
        });
      } else { smClearTimers(); SM.phase = 'idle'; SM.playing = false; renderSimon(); }
    },
    simonStart: simonStart, simonTap: simonTap,
    simonReplay: function () { SM.input = []; $('sm-actions').innerHTML = ''; simonPlayback(); },
    openPattern: openPattern, patternStart: patternStart, patternAnswer: patternAnswer,
    patternRestart: function () { patternStart(PT.level); },
    _qa: function () {
      return {
        fruit: { diff: F.diff, drops: F.drops, score: F.w ? F.w.score : 0, over: !!(F.w && F.w.over),
          fruits: F.w ? F.w.fruits.length : 0, lineY: F.w ? F.w.lineY : 0, img: fruitImgReady },
        num: { diff: N.diff, size: numCfg().size, moves: N.moves, score: N.score, over: N.over,
          board: N.board.slice(), undo: N.undo.length },
        simon: { diff: SM.diff, round: SM.round, phase: SM.phase, seq: SM.seq.slice(),
          mistakes: SM.mistakes, lives: DIFFS[SM.diff].lives, pads: DIFFS[SM.diff].pads },
        pattern: { level: PT.level, q: PT.q, correct: PT.correct, finished: PT.finished,
          cur: PT.cur ? { shown: PT.cur.shown.slice(), answer: PT.cur.answer, choices: PT.cur.choices.slice(), kind: PT.cur.kind } : null }
      };
    }
  };
  App.openFruit = openFruit;
  App.openNum2048 = openNum;
  App.openSimon = openSimon;
  App.openPattern = openPattern;
  App.onLeave.push(stopFruitLoop);
  App.onLeave.push(smClearTimers);
  App.Resume.onFlush(persistFruit);
  App.Resume.onFlush(persistNum);
  App.Resume.onFlush(persistSimon);
  App.Resume.onFlush(persistPattern);
})();
