/* kids-app/js/baduk.js — ⚫⚪ 바둑 놀이 (7~10세까지 이어지는 단계 구성)
   ① 🌱 배우기 9단계: 돌 놓기 → 활로 → 따내기 → 살리기 → 패 → 집 → 계가 → 두 눈으로 살기 → 축·끊기
   ② 🤖 급수별 AI 대전: 30급 새싹부터 3급 바둑왕 도전까지, 9·13·19줄 · 접바둑 · 힌트
   ③ 🧩 바둑 문제 5단계 60문제: 따내기부터 축·패·두 눈 고수 문제까지(정답 수순 1~6수, 별·진행도 저장)
   ④ 🤝 함께하기: 폰 하나로 둘이 번갈아 두기(캐릭터 선택 · 무르기 · 기권 · 계가)
   ⑤ 🔁 복기: 끝난 대국·저장된 대국을 처음부터 한 수씩 앞뒤로 넘겨 보기(접바둑·패스·기권 포함)
   규칙: 따내기 · 자살수 금지 · 패(슈퍼패) · 패스 · 종국 계가(집+따낸 돌, 덤 포함) 정식 구현.
   AI는 외부 엔진 없이 휴리스틱(따내기/단수 방어/활로/영향력) + 급수별 실수율·수읽기 흔들림·판세 평가로 동작한다.
   저장: kidsapp4 에 baduk* 필드만 더한다 → 예전 세이브와 그대로 호환. 백엔드 없음(온라인 대전 없음). */
(function () {
  'use strict';

  /* ═══════════════ 규칙 엔진 (순수 로직 — Node 테스트 가능) ═══════════════ */
  var EMPTY = 0, BLACK = 1, WHITE = 2;
  function opp(c) { return c === BLACK ? WHITE : BLACK; }
  function idx(size, x, y) { return y * size + x; }
  function inB(size, x, y) { return x >= 0 && y >= 0 && x < size && y < size; }
  function neighbors(size, i) {
    var x = i % size, y = (i / size) | 0, out = [];
    if (x > 0) out.push(i - 1);
    if (x < size - 1) out.push(i + 1);
    if (y > 0) out.push(i - size);
    if (y < size - 1) out.push(i + size);
    return out;
  }
  function groupOf(board, size, start) {
    var color = board[start], stones = [], libs = {}, seen = {}, stack = [start];
    seen[start] = true;
    while (stack.length) {
      var i = stack.pop();
      stones.push(i);
      neighbors(size, i).forEach(function (n) {
        if (board[n] === EMPTY) libs[n] = true;
        else if (board[n] === color && !seen[n]) { seen[n] = true; stack.push(n); }
      });
    }
    return { stones: stones, liberties: Object.keys(libs).map(Number), color: color };
  }
  function boardKey(board, turn) { return board.join('') + '|' + turn; }

  function handicapPoints(size, n) {
    var lo = size >= 13 ? 3 : 2, hi = size - 1 - lo, mid = (size - 1) / 2;
    var pts = [
      [hi, lo], [lo, hi], [hi, hi], [lo, lo],           /* 네 귀 */
      [mid, mid],                                        /* 천원 */
      [lo, mid], [hi, mid], [mid, lo], [mid, hi]         /* 변 */
    ];
    var order = { 2: [0, 1], 3: [0, 1, 2], 4: [0, 1, 2, 3], 5: [0, 1, 2, 3, 4],
      6: [0, 1, 2, 3, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6], 8: [0, 1, 2, 3, 5, 6, 7, 8],
      9: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
    return (order[n] || []).map(function (k) { return pts[k]; });
  }

  function createGame(size, opts) {
    opts = opts || {};
    var handicap = opts.handicap || 0;
    var board = new Array(size * size).fill(EMPTY);
    if (handicap >= 2) handicapPoints(size, handicap).forEach(function (p) { board[idx(size, p[0], p[1])] = BLACK; });
    var st = {
      size: size, board: board,
      turn: handicap >= 2 ? WHITE : BLACK,
      captures: { 1: 0, 2: 0 },
      komi: typeof opts.komi === 'number' ? opts.komi : (handicap >= 2 ? 0.5 : 6.5),
      handicap: handicap, passes: 0, over: false, resigned: 0,
      lastMove: -1, moveNo: 0, history: [], moves: []
    };
    st.history.push(boardKey(board, st.turn));
    return st;
  }
  function clone(st) {
    return {
      size: st.size, board: st.board.slice(), turn: st.turn,
      captures: { 1: st.captures[1], 2: st.captures[2] },
      komi: st.komi, handicap: st.handicap, passes: st.passes, over: st.over,
      resigned: st.resigned, lastMove: st.lastMove, moveNo: st.moveNo,
      history: st.history.slice(), moves: st.moves.slice()
    };
  }
  /* 착수 시도 → {state, captured:[idx]} 또는 {error:'occupied'|'suicide'|'ko'|'over'|'turn'} */
  function play(st, color, x, y) {
    if (st.over) return { error: 'over' };
    if (color !== st.turn) return { error: 'turn' };
    if (!inB(st.size, x, y)) return { error: 'outside' };
    var i = idx(st.size, x, y);
    if (st.board[i] !== EMPTY) return { error: 'occupied' };
    var ns = clone(st), size = st.size;
    ns.board[i] = color;
    var captured = [], checked = {};
    neighbors(size, i).forEach(function (n) {
      if (ns.board[n] === opp(color) && !checked[n]) {
        var g = groupOf(ns.board, size, n);
        g.stones.forEach(function (s) { checked[s] = true; });
        if (g.liberties.length === 0) captured = captured.concat(g.stones);
      }
    });
    captured.forEach(function (s) { ns.board[s] = EMPTY; });
    var mine = groupOf(ns.board, size, i);
    if (mine.liberties.length === 0) return { error: 'suicide' };
    ns.turn = opp(color);
    var key = boardKey(ns.board, ns.turn);
    if (ns.history.indexOf(key) >= 0) return { error: 'ko' };
    ns.history.push(key);
    ns.captures[color] += captured.length;
    ns.passes = 0; ns.lastMove = i; ns.moveNo++;
    ns.moves.push({ color: color, x: x, y: y, captured: captured.length });
    return { state: ns, captured: captured };
  }
  function pass(st, color) {
    if (st.over || color !== st.turn) return { error: 'turn' };
    var ns = clone(st);
    ns.passes++; ns.turn = opp(color); ns.lastMove = -1; ns.moveNo++;
    ns.moves.push({ color: color, pass: true });
    if (ns.passes >= 2) ns.over = true;
    return { state: ns };
  }
  function resign(st, color) {
    var ns = clone(st);
    ns.over = true; ns.resigned = color;
    ns.moves.push({ color: color, resign: true });
    return ns;
  }
  /* 한국식 계가: 집 + 따낸 돌 (+백 덤). 죽은 돌 제거는 scoreWithDead가 맡는다. */
  function score(st) {
    var size = st.size, seen = {}, terr = { 1: 0, 2: 0 }, neutral = 0, owner = new Array(size * size).fill(0);
    for (var i = 0; i < size * size; i++) {
      if (st.board[i] !== EMPTY || seen[i]) continue;
      var region = [], border = {}, stack = [i];
      seen[i] = true;
      while (stack.length) {
        var c = stack.pop();
        region.push(c);
        neighbors(size, c).forEach(function (n) {
          if (st.board[n] === EMPTY && !seen[n]) { seen[n] = true; stack.push(n); }
          else if (st.board[n] !== EMPTY) border[st.board[n]] = true;
        });
      }
      var cols = Object.keys(border);
      if (cols.length === 1) {
        terr[cols[0]] += region.length;
        region.forEach(function (r) { owner[r] = +cols[0]; });
      } else neutral += region.length;
    }
    var black = terr[1] + st.captures[1];
    var white = terr[2] + st.captures[2] + st.komi;
    return {
      blackTerritory: terr[1], whiteTerritory: terr[2], neutral: neutral, owner: owner,
      blackCaptures: st.captures[1], whiteCaptures: st.captures[2], komi: st.komi,
      black: black, white: white, diff: black - white,
      winner: black > white ? BLACK : WHITE
    };
  }
  /* ── 죽은 돌 자동 제안 ─────────────────────────────
     판정: 그룹이 두 눈(자기 돌로만 둘러싼 빈 구역 2개 이상)도, 눈/집으로 쓸
     자기 구역(3칸 이상)도 없고, 닿은 빈 구역이 전부 상대 집으로 보이는 곳
     (경계 돌이 상대 쪽이 더 많음)이거나 작은 눈 1개뿐이며 상대 돌에 둘러싸인
     그룹을 죽은 돌로 제안한다. 세키·패싸움 같은 경계 상황은 오판할 수 있어
     화면에서 그룹 단위로 눌러 켜고 끌 수 있게 한다. 제안 후에는 죽은 돌을
     뺀 판으로 다시 판정해 안에 갇힌 돌까지 단계적으로 찾는다. */
  function proposeDead(board, size) {
    var dead = {};
    for (var round = 0; round < 6; round++) {
      var eff = board.map(function (c, i) { return dead[i] ? EMPTY : c; });
      /* 빈 구역 나누기 */
      var regionOf = new Array(size * size).fill(-1), regions = [];
      for (var i = 0; i < size * size; i++) {
        if (eff[i] !== EMPTY || regionOf[i] >= 0) continue;
        var cells = [], border = { 1: 0, 2: 0 }, stack = [i];
        regionOf[i] = regions.length;
        while (stack.length) {
          var c = stack.pop();
          cells.push(c);
          neighbors(size, c).forEach(function (n) {
            if (eff[n] === EMPTY && regionOf[n] < 0) { regionOf[n] = regions.length; stack.push(n); }
            else if (eff[n] !== EMPTY) border[eff[n]]++;
          });
        }
        regions.push({ cells: cells, border: border,
          owner: border[1] > border[2] ? BLACK : border[2] > border[1] ? WHITE : 0 });
      }
      /* 그룹 나누기 */
      var seenG = {}, groups = [];
      for (var j = 0; j < size * size; j++) {
        if (eff[j] === EMPTY || seenG[j]) continue;
        var g = groupOf(eff, size, j);
        g.stones.forEach(function (s) { seenG[s] = true; });
        var adjRegions = {}, adjOpp = false;
        g.stones.forEach(function (s) {
          neighbors(size, s).forEach(function (n) {
            if (eff[n] === EMPTY) adjRegions[regionOf[n]] = true;
            else if (eff[n] === opp(g.color)) adjOpp = true;
          });
        });
        g.adjRegions = Object.keys(adjRegions).map(Number);
        g.adjOpp = adjOpp;
        groups.push(g);
      }
      var found = [];
      groups.forEach(function (g) {
        /* 상대 돌에 닿지 않아도 상대 집 안에 갇힌 돌은 죽은 돌이다(adjOpp로 거르지 않음) */
        if (!g.adjRegions.length) return;
        var priv = [], other = [];
        g.adjRegions.forEach(function (ri) {
          var r = regions[ri];
          if (r.border[opp(g.color)] === 0) priv.push(r); else other.push(r);
        });
        if (priv.length >= 2) return;                              /* 두 눈 → 삶 */
        if (priv.some(function (r) { return r.cells.length >= 3; })) return; /* 집/눈 공간 */
        var enclosed = other.every(function (r) {
          return r.owner === opp(g.color) && r.cells.length <= size * size * 0.45;
        });
        if (enclosed) found.push(g);
      });
      /* 세키·수상전 보호: 빈 구역을 공유하는 양쪽 그룹이 함께 제안되면 둘 다 뺀다 */
      found = found.filter(function (g) {
        return !found.some(function (h) {
          return h.color !== g.color && h.adjRegions.some(function (ri) { return g.adjRegions.indexOf(ri) >= 0; });
        });
      });
      var added = 0;
      found.forEach(function (g) {
        g.stones.forEach(function (s) { if (!dead[s]) { dead[s] = true; added++; } });
      });
      if (!added) break;
    }
    return Object.keys(dead).map(Number);
  }
  /* 죽은 돌을 빼고 계가: 죽은 돌 자리는 상대 집이 되고, 죽은 돌 수는 상대 잡은 돌에 더한다. */
  function scoreWithDead(st, deadList) {
    var ns = clone(st), deadBlack = 0, deadWhite = 0;
    (deadList || []).forEach(function (i) {
      if (ns.board[i] === BLACK) { deadBlack++; ns.captures[WHITE]++; }
      else if (ns.board[i] === WHITE) { deadWhite++; ns.captures[BLACK]++; }
      ns.board[i] = EMPTY;
    });
    var r = score(ns);
    r.deadBlack = deadBlack; r.deadWhite = deadWhite;
    return r;
  }
  function legalMoves(st, color) {
    var out = [];
    for (var y = 0; y < st.size; y++) for (var x = 0; x < st.size; x++)
      if (st.board[idx(st.size, x, y)] === EMPTY && play(st, color, x, y).state) out.push([x, y]);
    return out;
  }

  /* ── AI 휴리스틱 ─────────────────────────────────── */
  function isOwnEye(board, size, i, color) {
    return neighbors(size, i).every(function (n) { return board[n] === color; });
  }
  function evaluateMove(st, color, x, y) {
    var r = play(st, color, x, y);
    if (!r.state) return -Infinity;
    var ns = r.state, size = st.size, i = idx(size, x, y), s = 0;
    s += r.captured.length * 14;                                   /* 따내기 */
    var mine = groupOf(ns.board, size, i);
    if (mine.liberties.length === 1 && r.captured.length === 0) s -= 9 + mine.stones.length * 5; /* 자충 */
    s += Math.min(mine.liberties.length, 6) * 0.7;
    var seenG = {};
    neighbors(size, i).forEach(function (n) {
      if (st.board[n] === color && !seenG[n]) {                    /* 단수인 내 돌 살리기 */
        var g = groupOf(st.board, size, n);
        g.stones.forEach(function (q) { seenG[q] = true; });
        if (g.liberties.length === 1) s += 8 + g.stones.length * 9;
        else if (g.liberties.length === 2) s += 1.5;
        s += 1.2;                                                  /* 연결 */
      } else if (ns.board[n] === opp(color) && !seenG[n]) {        /* 상대 단수 몰기 */
        var og = groupOf(ns.board, size, n);
        og.stones.forEach(function (q) { seenG[q] = true; });
        if (og.liberties.length === 1) s += 5 + og.stones.length * 7;
        else if (og.liberties.length === 2) s += 1 + og.stones.length * 0.8;
      } else if (st.board[n] === EMPTY) s += 0.35;                 /* 영향력 */
    });
    /* 자리 값: 3·4선 선호, 1선 기피(따내기/방어 제외), 초반 귀·변 */
    var line = Math.min(x, y, size - 1 - x, size - 1 - y);
    if (r.captured.length === 0) {
      if (line === 0) s -= 4; else if (line === 1) s -= 1.2;
      else if (line === 2 || line === 3) s += 1.6;
    }
    var stones = st.moveNo;
    if (stones < size * 2) {
      var cornerDist = Math.min(
        Math.abs(x - 2) + Math.abs(y - 2), Math.abs(x - (size - 3)) + Math.abs(y - 2),
        Math.abs(x - 2) + Math.abs(y - (size - 3)), Math.abs(x - (size - 3)) + Math.abs(y - (size - 3)));
      s += Math.max(0, 3 - cornerDist) * 0.9;
    }
    /* 상대 돌 근처에서 싸우기 / 멀리 혼자 두기 기피(중반 이후) */
    var near = 0;
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
      if (inB(size, x + dx, y + dy) && st.board[idx(size, x + dx, y + dy)] !== EMPTY) near++;
    }
    s += Math.min(near, 6) * 0.55;
    if (stones > 6 && near === 0) s -= 2.5;
    if (isOwnEye(st.board, size, i, color) && r.captured.length === 0) s -= 25; /* 내 눈 메우기 금지 */
    /* 종반: 상대 돌과 닿지 않은 내 집/공배 메우기는 가치 없음 → 패스로 이어지게 */
    var touchesOpp = neighbors(size, i).some(function (n) { return st.board[n] === opp(color); });
    if (!touchesOpp && r.captured.length === 0 && st.moveNo / (size * size) > 0.45) s -= 6;
    return s;
  }
  /* 상대의 다음 한 수 이득(따내기/단수) 근사 — 상위 급수용 1수 읽기 */
  function opponentBest(st, color) {
    var best = null, size = st.size;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var i = idx(size, x, y);
      if (st.board[i] !== EMPTY) continue;
      var adj = neighbors(size, i).some(function (n) { return st.board[n] !== EMPTY; });
      if (!adj) continue;
      var v = evaluateMove(st, color, x, y);
      if (v !== -Infinity && (!best || v > best.v)) best = { x: x, y: y, v: v };
    }
    return best;
  }
  function opponentThreat(st, color) {
    var b = opponentBest(st, color);
    return b ? Math.max(0, b.v) : 0;
  }
  /* 판세 어림값(color 쪽이 앞선 정도): 빈 곳은 가까운 돌 쪽 집으로 어림하고
     잡은 돌·덤·단수인 돌을 더한다. 상위 급수가 수읽기 뒤 판을 비교할 때 쓴다. */
  function boardEval(st, color) {
    var size = st.size, n = size * size;
    var dist = { 1: new Array(n).fill(99), 2: new Array(n).fill(99) };
    [BLACK, WHITE].forEach(function (c) {
      var q = [];
      for (var i = 0; i < n; i++) if (st.board[i] === c) { dist[c][i] = 0; q.push(i); }
      for (var h = 0; h < q.length; h++) {
        var cur = q[h];
        neighbors(size, cur).forEach(function (nb) {
          if (st.board[nb] === EMPTY && dist[c][nb] > dist[c][cur] + 1) {
            dist[c][nb] = dist[c][cur] + 1; q.push(nb);
          }
        });
      }
    });
    var est = { 1: st.captures[1], 2: st.captures[2] + st.komi };
    for (var i = 0; i < n; i++) {
      if (st.board[i] !== EMPTY) continue;
      var db = dist[1][i], dw = dist[2][i];
      if (db < dw) est[1] += db + 1 < dw ? 0.85 : 0.45;
      else if (dw < db) est[2] += dw + 1 < db ? 0.85 : 0.45;
      if (isOwnEye(st.board, size, i, BLACK)) est[1] += 0.6;
      else if (isOwnEye(st.board, size, i, WHITE)) est[2] += 0.6;
    }
    var seen = {};
    for (var j = 0; j < n; j++) {
      if (st.board[j] === EMPTY || seen[j]) continue;
      var g = groupOf(st.board, size, j);
      g.stones.forEach(function (s) { seen[s] = true; });
      if (g.liberties.length === 1) est[g.color] -= g.stones.length * 1.1;
      else if (g.liberties.length === 2) est[g.color] -= g.stones.length * 0.15;
    }
    return est[color] - est[opp(color)];
  }
  /* 급수별 강함은 네 가지로 나눈다(자가대국으로 인접 급수 승률을 맞춰 조정):
     blunder 실수 확률 · noise 수 선택의 흔들림(하위급일수록 큼) ·
     reply 상대 응수 읽기 · look 둔 뒤 판세까지 보는 정도(deep=상대 응수까지 두고 비교) */
  var LEVELS = [
    { kyu: 30, em: '🌱', name: '새싹', age: '5~6살 처음', size: 9, blunder: 0.45, topN: 8, reply: 0, noise: 6, look: 0, hint: true, desc: '처음 두는 친구용' },
    { kyu: 25, em: '🌿', name: '풀잎', age: '5~6살', size: 9, blunder: 0.35, topN: 6, reply: 0, noise: 4.5, look: 0, hint: true, desc: '돌 잡기를 배우는 중' },
    { kyu: 20, em: '🐣', name: '병아리', age: '6~7살', size: 9, blunder: 0.28, topN: 5, reply: 0, noise: 3.4, look: 0, hint: true, desc: '활로를 세기 시작해요' },
    { kyu: 18, em: '🐥', name: '아기 닭', age: '6~7살', size: 9, blunder: 0.16, topN: 4, reply: 0, noise: 1.7, look: 0, hint: true, desc: '단수를 잘 봐요' },
    { kyu: 15, em: '🐰', name: '토끼', age: '7살', size: 9, blunder: 0.13, topN: 3, reply: 0.3, noise: 1.3, look: 0.05, hint: true, desc: '집을 만들기 시작해요' },
    { kyu: 12, em: '🦊', name: '여우', age: '7~8살', size: 9, blunder: 0.07, topN: 2, reply: 0.5, noise: 0.55, look: 0.12, hint: false, desc: '꾀가 많아요' },
    { kyu: 10, em: '🐯', name: '호랑이', age: '8살', size: 13, blunder: 0.03, topN: 2, reply: 0.75, noise: 0.2, look: 0.25, hint: false, desc: '13줄 대결!' },
    { kyu: 7, em: '🦅', name: '독수리', age: '8~9살', size: 13, blunder: 0.015, topN: 1, reply: 0.85, noise: 0.1, look: 0.45, hint: false, desc: '멀리까지 봐요' },
    { kyu: 5, em: '🐉', name: '작은 용', age: '9살', size: 13, blunder: 0, topN: 1, reply: 1, noise: 0.05, look: 0.65, check: 8, hint: false, desc: '정말 강해요' },
    { kyu: 3, em: '👑', name: '바둑왕 도전', age: '9~10살 도전', size: 19, blunder: 0, topN: 1, reply: 1, noise: 0.03, look: 0.5, check: 8, deep: true, hint: false, desc: '19줄 큰 바둑판' }
  ];
  function chooseMove(st, color, level, rnd) {
    rnd = rnd || Math.random;
    var cands = [];
    for (var y = 0; y < st.size; y++) for (var x = 0; x < st.size; x++) {
      var i = idx(st.size, x, y);
      if (st.board[i] !== EMPTY) continue;
      var v = evaluateMove(st, color, x, y);
      if (v === -Infinity) continue;
      cands.push({ x: x, y: y, v: v });
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) { return b.v - a.v; });
    /* 종반: 둘 만한 곳이 없으면 패스(판이 찰수록 일찍 패스해 대국이 늘어지지 않게) */
    var fill = st.moveNo / (st.size * st.size);
    if (cands[0].v < (fill > 0.7 ? 2.2 : 1.2) && fill > 0.45) return null;
    if (cands[0].v < -6) return null;
    if (rnd() < level.blunder) {
      /* 실수는 최선수보다 확실히 못한 수 중에서 고른다(그래야 급수 차이가 난다) */
      var bestV = cands[0].v;
      var pool = cands.filter(function (c) { return c.v > -8 && c.v < bestV - 1.5; });
      if (!pool.length) pool = cands.filter(function (c) { return c.v > -8; });
      if (!pool.length) pool = cands;
      return pool[Math.floor(rnd() * pool.length)];
    }
    /* 하위급일수록 수읽기가 흔들린다 */
    if (level.noise) cands.forEach(function (c) { c.v += (rnd() * 2 - 1) * level.noise; });
    cands.sort(function (a, b) { return b.v - a.v; });
    var top = cands.slice(0, Math.max(1, level.topN));
    if (level.reply > 0 || level.look > 0) {
      var check = cands.slice(0, Math.min(level.check || 6, cands.length));
      var baseEval = level.look > 0 ? boardEval(st, color) : 0;
      check.forEach(function (c) {
        var ns = play(st, color, c.x, c.y).state;
        /* deep은 응수 뒤 판세로 이미 상대 이득을 반영하므로 위협 차감을 겹치지 않는다 */
        c.v2 = c.v - (level.deep ? 0 : (level.reply || 0) * 0.55 * opponentThreat(ns, opp(color)));
        if (level.look > 0) {
          var after = ns;
          if (level.deep) { /* 상대의 가장 좋은 응수까지 두고 난 판으로 비교 */
            var ob = opponentBest(ns, opp(color));
            if (ob && ob.v > 0) { var or = play(ns, opp(color), ob.x, ob.y); if (or.state) after = or.state; }
          }
          c.v2 += level.look * (boardEval(after, color) - baseEval);
        }
      });
      check.sort(function (a, b) { return b.v2 - a.v2; });
      top = check.slice(0, Math.max(1, level.topN));
    }
    /* 상위 급수는 최선수, 하위는 상위권에서 무작위 */
    if (top.length === 1 || rnd() < 0.55) return top[0];
    return top[Math.floor(rnd() * top.length)];
  }
  function coordName(size, x, y) {
    var cols = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
    return cols[x] + (size - y);
  }

  var Engine = {
    EMPTY: EMPTY, BLACK: BLACK, WHITE: WHITE, opp: opp, idx: idx,
    groupOf: groupOf, createGame: createGame, play: play, pass: pass, resign: resign,
    score: score, scoreWithDead: scoreWithDead, proposeDead: proposeDead,
    legalMoves: legalMoves, evaluateMove: evaluateMove, boardEval: boardEval,
    chooseMove: chooseMove, handicapPoints: handicapPoints, coordName: coordName, LEVELS: LEVELS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof window === 'undefined') return;
  window.BadukEngine = Engine;

  /* ═══════════════ 배우기 레슨 데이터 ═══════════════ */
  /* board: 행 문자열(. 빈칸 B 흑 W 백), answer: 정답 좌표들(any=아무 빈 곳, tap=집 칸 모두 누르기) */
  var LESSONS = [
    { id: 'place', em: '⚫', title: '돌 놓기', desc: '줄이 만나는 곳에 돌을 놓아요', tasks: [
      { size: 5, board: ['.....', '.....', '.....', '.....', '.....'], say: '바둑돌은 줄과 줄이 만나는 곳에 놓아요. 가운데 반짝이는 곳을 눌러 봐요!', mark: [[2, 2]], answer: [[2, 2]], praise: '잘했어요! 흑돌을 놓았어요 ⚫' },
      { size: 5, board: ['.....', '.....', '..B..', '.....', '.....'], turn: 2, say: '이번엔 백돌 차례! 아무 빈 곳이나 눌러서 백돌을 놓아 봐요.', any: true, praise: '좋아요! 흑과 백이 번갈아 둬요 ⚫⚪' },
      { size: 5, board: ['.....', '.B...', '.....', '...W.', '.....'], say: '흑 차례예요. 백돌 옆자리(위·아래·왼쪽·오른쪽 중 하나)에 놓아 봐요.', answer: [[3, 2], [2, 3], [4, 3], [3, 4]], praise: '딱 붙였어요! 이제 돌들이 이웃이 됐어요' }
    ] },
    { id: 'liberty', em: '🫧', title: '활로(숨구멍)', desc: '돌이 숨 쉬는 빈자리를 세어 봐요', tasks: [
      { size: 5, board: ['.....', '.....', '..W..', '.....', '.....'], say: '백돌의 숨구멍을 활로라고 해요. 반짝이는 숨구멍 중 하나를 눌러 봐요.', mark: [[2, 1], [1, 2], [3, 2], [2, 3]], answer: [[2, 1], [1, 2], [3, 2], [2, 3]], praise: '맞아요! 가운데 돌은 활로가 4개예요 🫧' },
      { size: 5, board: ['.....', '.....', '.....', '.....', 'W....'], say: '구석에 있는 백돌의 숨구멍은 몇 개일까요? 숨구멍 중 하나를 눌러 봐요.', answer: [[1, 4], [0, 3]], praise: '구석 돌은 활로가 2개뿐! 그래서 조심해야 해요' },
      { size: 5, board: ['.....', '..BW.', '..B..', '.....', '.....'], say: '흑돌 두 개가 붙었어요. 붙은 돌은 한 몸! 숨구멍 중 하나를 눌러 봐요.', answer: [[1, 1], [2, 0], [1, 2], [3, 2], [2, 3]], praise: '붙은 돌은 활로를 함께 써요. 활로 5개!' }
    ] },
    { id: 'capture', em: '🎯', title: '따내기(돌 잡기)', desc: '숨구멍을 다 막으면 돌을 잡아요', tasks: [
      { size: 5, board: ['.....', '..B..', '.BWB.', '.....', '.....'], say: '백돌 숨구멍이 하나 남았어요! 마지막 숨구멍을 막아서 잡아 봐요.', answer: [[2, 3]], praise: '잡았다! 숨구멍이 없어진 백돌은 사라져요 🎯' },
      { size: 5, board: ['.....', '.BB..', 'BWW..', '.BB..', '.....'], say: '백돌 두 개가 한 몸이에요. 마지막 숨구멍 하나를 막으면 둘 다 잡아요!', answer: [[3, 2]], praise: '두 개를 한 번에 잡았어요! 대단해요 🎉' },
      { size: 5, board: ['WB...', '.....', '.....', '.....', '.....'], say: '구석 백돌은 숨구멍이 2개뿐이에요. 하나는 막혔으니 마지막 하나를 막아 잡아 봐요!', answer: [[0, 1]], praise: '구석 돌 잡기 성공! 숨구멍이 적어 잡기 쉬워요' }
    ] },
    { id: 'save', em: '🛟', title: '내 돌 살리기', desc: '위험한 돌을 도망가게 해요', tasks: [
      { size: 5, board: ['.....', '..W..', '.WBW.', '.....', '.....'], say: '내 흑돌이 위험해요(단수)! 숨구멍 쪽으로 이어서 도망가 봐요.', answer: [[2, 3]], praise: '살았다! 활로가 늘어서 안 잡혀요 🛟' },
      { size: 5, board: ['.....', '.WW..', 'WBBW.', '.W...', '.....'], say: '흑돌 두 개가 위험해요. 마지막 숨구멍에 이어서 살려 봐요.', answer: [[2, 3]], praise: '둘 다 살렸어요! 단수일 땐 얼른 이어요' },
      { size: 5, board: ['.....', '.WBW.', '.BWB.', '.....', '.....'], say: '위쪽 흑돌이 위험해요. 가운데 백돌을 잡으면 내 돌도 살아요. 백돌의 마지막 숨구멍을 막아 봐요!', answer: [[2, 3]], praise: '잡으면서 살리기! 고수 같은 수예요 ⭐' }
    ] },
    { id: 'ko', em: '🔁', title: '패', desc: '같은 모양이 반복되면 안 돼요', tasks: [
      { size: 5, board: ['.....', '.BW..', 'BW.W.', '.BW..', '.....'], say: '빈 곳에 흑돌을 놓으면 백돌 하나를 잡아요. 반짝이는 곳을 눌러 봐요!', mark: [[2, 2]], answer: [[2, 2]], praise: '잡았어요! 그런데 백이 바로 되잡으면 같은 모양이 반복돼요' },
      { size: 5, board: ['.....', '.BW..', 'B.WW.', '.BW..', '.....'], turn: 2, say: '백 차례! 방금 잡힌 자리는 바로 되잡을 수 없어요(패). 다른 빈 곳에 둬 봐요.', forbid: [[1, 2]], any: true, praise: '맞아요! 한 수 쉬었다가 되잡을 수 있어요 🔁' }
    ] },
    { id: 'territory', em: '🏠', title: '집 만들기', desc: '내 돌로 둘러싼 빈 곳이 집이에요', tasks: [
      { size: 5, board: ['.....', '.BBB.', '.B.B.', '.B.B.', '.....'], say: '흑돌 울타리에 구멍이 하나 있어요. 막아서 집을 완성해 봐요!', answer: [[2, 4]], praise: '집 완성! 안에 빈 곳 2칸이 내 집이에요 🏠' },
      { size: 5, board: ['BB...', 'B.B..', 'BB...', '.....', '.....'], say: '구석 집 울타리에 구멍이 있어요. 막아서 집을 완성해 봐요!', answer: [[2, 2]], praise: '맞아요! 구석은 적은 돌로 집을 만들어요' }
    ] },
    { id: 'score', em: '🧮', title: '끝내기·계가', desc: '집을 세어서 승부를 정해요', tasks: [
      { size: 5, board: ['BBBWW', 'B.BW.', 'BBBWW', '.....', '.....'], tap: [[1, 1]], say: '흑 집을 찾아 눌러 봐요. 흑돌로 둘러싸인 빈 곳이에요!', praise: '흑 집 1칸을 찾았어요!' },
      { size: 5, board: ['BBBWW', 'B.BW.', 'BBBWW', '.....', '.....'], tap: [[4, 1]], say: '이번엔 백 집을 눌러 봐요. 백돌로 둘러싸인 빈 곳이에요.', praise: '백 집도 1칸! 집이 많은 쪽이 이겨요 🧮' },
      { size: 5, board: ['.....', '.....', '..B..', '.....', '.....'], say: '둘 다 둘 곳이 없으면 번갈아 패스해요. 아래 패스 버튼을 눌러 봐요!', passTask: true, praise: '패스! 둘 다 패스하면 죽은 돌을 고른 뒤 집을 세어요(계가)' }
    ] },
    { id: 'twoeyes', em: '👁️', title: '두 눈으로 살기', desc: '눈이 두 개면 절대 안 잡혀요', tasks: [
      { size: 5, board: ['.....', '.BBB.', '.B.B.', '.BB..', '.....'], say: '흑 울타리 안에 눈이 하나 있어요. 아래쪽 구멍을 막아서 눈을 지켜 봐요!', answer: [[3, 3]], praise: '눈 하나 완성! 그런데 눈이 하나뿐이면 아직 위험해요' },
      { size: 7, board: ['.......', '.BBBBB.', '.B...B.', '.BBBBB.', '.......', '.......', '.......'], say: '긴 집 가운데를 나눠서 눈을 두 개로 만들어 봐요. 가운데 빈 곳을 눌러요!', answer: [[3, 2]], praise: '두 눈 완성! 눈이 두 개면 이 돌들은 절대 안 잡혀요 👁️👁️' },
      { size: 5, board: ['.....', '.BBB.', '.BWB.', '.BBB.', '.....'], tap: [[2, 2]], say: '흑 집 안에 갇힌 백돌은 죽은 돌이에요. 갇힌 백돌을 눌러 봐요!', praise: '맞아요! 두 눈이 없는 돌은 집 안에서 죽은 돌이 돼요' }
    ] },
    { id: 'ladder', em: '🪜', title: '축·끊기·연결', desc: '몰아서 잡고, 끊고, 이어요', tasks: [
      { size: 7, board: ['.......', '.......', '.BB....', 'BW.....', 'B......', '.......', '.......'], say: '백돌 숨구멍이 2개예요. 오른쪽을 막아서 단수로 몰아 봐요! 도망가면 따라가며 계속 단수예요(축).', answer: [[2, 3]], praise: '단수! 이렇게 계단처럼 몰면 끝에서 잡을 수 있어요 🪜' },
      { size: 5, board: ['.....', '.....', '..BW.', '...W.', '.....'], say: '백돌 두 개가 대각선으로 붙으려고 해요. 사이 빈 곳에 두어 끊어 봐요!', answer: [[2, 3]], praise: '끊었다! 대각선 돌은 사이를 막으면 끊어져요 ✂️' },
      { size: 5, board: ['.....', '.....', '..BW.', '...B.', '.....'], say: '이번엔 내 흑돌이 대각선이에요. 백이 끊기 전에 사이를 이어 봐요!', answer: [[2, 3]], praise: '연결 성공! 끊길 곳은 먼저 이어요 🔗' }
    ] }
  ];
  var LESSON_AGES = ['5~6살', '5~6살', '6~7살', '6~7살', '7~8살', '7살', '7~8살', '8~9살', '9~10살 도전'];

  /* ═══════════════ 🧩 바둑 문제 데이터 (5단계 × 12문제 = 60문제) ═══════════════ */
  /* seq: 흑(아이)·백(상대) 순으로 번갈아 두는 정답 수순. alts: 첫 수 다른 정답. goal: capture/atari/save/connect/eye/house/point */
  var PROBLEMS = [
    { id: "prob-capture", em: "🎯", title: "따내기 문제", desc: "한 수로 백돌을 잡아요", problems: [
      { size: 5, board: [".....", "..B..", ".BWB.", ".....", "....."], say: "백돌 숨구멍이 하나 남았어요. 막아서 잡아 봐요!", seq: [[2, 3]], goal: "capture", hint: "백돌 아래쪽 빈 곳을 봐요.", praise: "잡았다! 따내기 성공 🎯" },
      { size: 5, board: ["WB...", ".....", ".....", ".....", "....."], say: "구석 백돌을 잡아 봐요. 숨구멍이 하나 남았어요!", seq: [[0, 1]], goal: "capture", hint: "구석 돌은 숨구멍이 2개뿐이에요.", praise: "구석 돌 잡기 성공! 🎉" },
      { size: 5, board: [".....", "..BB.", ".BWW.", "..BB.", "....."], say: "백돌 두 개가 한 몸이에요. 마지막 숨구멍을 막아요!", seq: [[4, 2]], goal: "capture", hint: "백돌 오른쪽 끝을 봐요.", praise: "두 개를 한 번에 잡았어요! ⭐" },
      { size: 5, board: [".BWB.", ".....", ".....", ".....", "....."], say: "가장자리 백돌을 잡아 봐요!", seq: [[2, 1]], goal: "capture", hint: "백돌 바로 아래가 마지막 숨구멍이에요.", praise: "가장자리 돌도 잡았어요! 🎯" },
      { size: 5, board: [".....", ".BBB.", ".BWWB", "..B..", "....."], say: "백돌 두 개의 마지막 숨구멍을 찾아 잡아요!", seq: [[3, 3]], goal: "capture", hint: "아래쪽에서 막히지 않은 곳이 하나 있어요.", praise: "숨구멍을 정확히 찾았어요! 🎉" },
      { size: 5, board: ["..B..", ".BWB.", ".BWB.", ".....", "....."], say: "세로로 붙은 백돌 두 개를 잡아 봐요!", seq: [[2, 3]], goal: "capture", hint: "백돌 아래쪽 끝을 막아요.", praise: "세로 돌도 한 번에! 대단해요 ⭐" },
      { size: 5, board: [".....", ".BBB.", "BWWWB", ".B.B.", "....."], say: "백돌 세 개가 둘러싸였어요. 마지막 숨구멍을 막아 한 번에 잡아요!", seq: [[2, 3]], goal: "capture", cap: 3, hint: "백돌 아래쪽 가운데가 마지막 숨구멍이에요.", praise: "세 개를 한 번에 잡았어요! 🎉" },
      { size: 5, board: ["WWB..", "W.B..", "BBB..", ".....", "....."], say: "구석에 모인 백돌 세 개를 잡아 봐요. 숨구멍이 하나 남았어요!", seq: [[1, 1]], goal: "capture", cap: 3, hint: "백돌 사이 빈 곳이 마지막 숨구멍이에요.", praise: "구석 백돌 세 개 잡기 성공! 🎯" },
      { size: 5, board: ["..B..", ".BWB.", ".BWB.", ".BWB.", "....."], say: "세로로 길게 붙은 백돌 세 개를 잡아 봐요!", seq: [[2, 4]], goal: "capture", cap: 3, hint: "백돌 아래쪽 끝을 막아요.", praise: "긴 백돌도 한 번에! 대단해요 ⭐" },
      { size: 5, board: [".....", ".BBB.", ".BWB.", ".BW..", "..B.."], say: "백돌 두 개가 꺾여 있어요. 마지막 숨구멍을 찾아 잡아요!", seq: [[3, 3]], goal: "capture", cap: 2, hint: "아래쪽 백돌 오른쪽이 마지막 숨구멍이에요.", praise: "꺾인 백돌도 잡았어요! 🎯" },
      { size: 7, board: [".......", ".BBBB..", "BWWWB..", "BW.BB..", ".BBB...", ".......", "......."], say: "백돌 네 개가 한 몸이에요. 가운데 숨구멍 하나를 막으면 전부 잡아요!", seq: [[2, 3]], goal: "capture", cap: 4, hint: "백돌 안쪽 빈 곳을 봐요.", praise: "네 개를 한 번에! 멋져요 🎉" },
      { size: 7, board: [".......", ".BBBBB.", ".BWWWB.", ".BW.WB.", ".BWWWB.", ".BBBBB.", "......."], say: "마지막 따내기! 백돌 고리 가운데 숨구멍 하나를 막으면 고리가 전부 사라져요!", seq: [[3, 3]], goal: "capture", cap: 8, hint: "고리 한가운데 빈 곳이에요.", praise: "여덟 개를 한 번에 잡았어요! 최고예요 👑" },
    ] },
    { id: "prob-atari", em: "⚠️", title: "단수·살리기 문제", desc: "단수를 걸거나 내 돌을 살려요", problems: [
      { size: 5, board: [".....", "..B..", ".BW..", ".....", "....."], say: "백돌 숨구멍이 2개예요. 하나를 막아서 단수로 만들어 봐요!", seq: [[3, 2]], alts: [[2, 3]], goal: "atari", hint: "백돌 옆 빈 곳 중 하나를 막아요.", praise: "단수! 백돌이 위험해졌어요 ⚠️" },
      { size: 5, board: [".....", "..W..", ".WBW.", ".....", "....."], say: "내 흑돌이 단수예요! 숨구멍 쪽으로 이어서 살려 봐요.", seq: [[2, 3]], goal: "save", hint: "흑돌 아래쪽으로 도망가요.", praise: "살았다! 활로가 늘었어요 🛟" },
      { size: 5, board: [".....", "..BB.", ".BWW.", "..B..", "....."], say: "백돌 두 개에 단수를 걸어 봐요. 숨구멍이 2개 남았어요!", seq: [[4, 2]], alts: [[3, 3]], goal: "atari", hint: "오른쪽이나 아래쪽 숨구멍을 막아요.", praise: "두 개에 단수! 멋져요 ⚠️" },
      { size: 5, board: [".....", ".W...", "WB.B.", ".W...", "....."], say: "위험한 흑돌을 옆 친구와 이어서 살려 봐요!", seq: [[2, 2]], goal: "connect", hint: "두 흑돌 사이 빈 곳을 이어요.", praise: "이어서 살렸어요! 친구와 붙으면 강해요 🛟" },
      { size: 5, board: ["WB...", "W....", ".....", ".....", "....."], say: "구석 백돌 두 개에 단수를 걸어 봐요!", seq: [[1, 1]], alts: [[0, 2]], goal: "atari", hint: "백돌 숨구멍 2개 중 하나를 막아요.", praise: "구석에서 단수! 잡을 준비 완료 ⚠️" },
      { size: 5, board: [".....", "..W..", ".WBW.", ".WBW.", "....."], say: "흑돌 두 개가 위험해요. 아래로 이어서 숨구멍을 늘려 봐요!", seq: [[2, 4]], goal: "save", hint: "흑돌 아래쪽 끝으로 이어요.", praise: "숨구멍이 늘었어요! 잘 도망갔어요 🛟" },
      { size: 5, board: [".....", ".BBB.", ".BWW.", "..B..", "....."], say: "백돌 두 개 숨구멍이 2개예요. 하나를 막아서 단수로 만들어 봐요!", seq: [[4, 2]], alts: [[3, 3]], goal: "atari", hint: "오른쪽이나 아래쪽 숨구멍을 막아요.", praise: "단수! 다음 수에 잡을 수 있어요 ⚠️" },
      { size: 5, board: [".....", ".WW..", "WBBW.", ".....", "....."], say: "흑돌 두 개 숨구멍이 2개뿐이에요. 아래로 이어서 숨구멍을 늘려 봐요!", seq: [[2, 3]], alts: [[1, 3]], goal: "save", hint: "흑돌 아래쪽 빈 곳으로 이어요.", praise: "숨구멍이 늘었어요! 안전해요 🛟" },
      { size: 5, board: [".....", ".B.B.", "BW.WB", ".....", "....."], say: "백돌 두 개를 한 번에 단수로 만들 수 있어요. 가운데를 막아 봐요!", seq: [[2, 2]], goal: "atari", atariCount: 2, hint: "두 백돌 사이 빈 곳이 공통 숨구멍이에요.", praise: "양쪽 단수! 백이 둘 다 살릴 수 없어요 ⚠️⚠️" },
      { size: 7, board: [".......", ".WW....", "WBB.B..", ".WW....", ".......", ".......", "......."], say: "흑돌 두 개가 단수예요! 오른쪽 친구와 이어서 살려 봐요.", seq: [[3, 2]], goal: "connect", hint: "위험한 돌과 친구 사이를 이어요.", praise: "이어서 살렸어요! 친구와 붙으면 강해요 🔗" },
      { size: 7, board: [".......", ".BBBB..", "BWWWW..", ".BBB...", ".......", ".......", "......."], say: "길게 붙은 백돌 네 개에 단수를 걸어 봐요. 숨구멍이 2개 남았어요!", seq: [[5, 2]], alts: [[4, 3]], goal: "atari", hint: "오른쪽 끝이나 아래쪽 숨구멍을 막아요.", praise: "네 개에 단수! 잡을 준비 완료 ⚠️" },
      { size: 5, board: [".....", ".WWW.", "WBBBW", "..W..", "....."], say: "흑돌 세 개 숨구멍이 2개예요. 아래로 이어서 숨구멍을 늘려 봐요!", seq: [[1, 3]], alts: [[3, 3]], goal: "save", hint: "아래쪽 빈 곳 중 하나로 이어요.", praise: "세 개 다 안전해졌어요! 🛟" },
    ] },
    { id: "prob-two", em: "🧠", title: "두 수 문제", desc: "상대가 도망가도 따라가서 단수!", problems: [
      { size: 5, board: [".....", ".BB..", "WB...", ".....", "....."], say: "백돌에 단수를 걸면 도망갈 거예요. 따라가서 다시 단수를 걸어 봐요!", seq: [[1, 3], [2, 2], [2, 3]], goal: "atari", hint: "먼저 아래쪽 숨구멍을 막아요.", praise: "계속 단수! 축으로 몰았어요 🧠" },
      { size: 5, board: [".....", ".....", "...B.", "..BW.", "....."], say: "구석 쪽 백돌을 몰아 봐요. 단수 → 도망 → 다시 단수!", seq: [[4, 3], [3, 4], [2, 4]], goal: "atari", hint: "백돌 오른쪽을 먼저 막아요.", praise: "구석으로 몰아서 단수! ⭐" },
      { size: 5, board: [".....", "..WW.", ".WBB.", ".....", "....."], say: "내 흑돌을 두 수로 살려 봐요. 먼저 아래로 이어요!", seq: [[3, 3], [4, 2], [2, 3]], goal: "save", hint: "오른쪽 흑돌 아래로 먼저 이어요.", praise: "두 수로 살렸어요! 숨구멍이 많아요 🛟" },
      { size: 5, board: [".....", "..B..", ".BW..", "...B.", "....."], say: "백돌을 몰아 봐요. 단수를 걸면 아래로 도망갈 거예요!", seq: [[3, 2], [2, 3], [2, 4]], goal: "atari", hint: "백돌 오른쪽 숨구멍부터 막아요.", praise: "따라가서 다시 단수! 고수 같아요 🧠" },
      { size: 5, board: [".....", ".BBB.", ".B.B.", ".....", "....."], say: "집 문을 닫아요! 백이 들어오려고 하면 단수를 걸어 쫓아내 봐요.", seq: [[2, 3], [1, 3], [0, 3]], goal: "atari", hint: "먼저 집 아래쪽 문을 닫아요.", praise: "집을 지켰어요! 들어온 백돌이 단수예요 🏠" },
      { size: 5, board: [".....", ".BBB.", ".B.B.", ".B...", "....."], say: "두 수로 눈을 만들어 봐요. 울타리를 완성하면 가운데가 눈이 돼요!", seq: [[3, 3], [0, 4], [2, 3]], goal: "eye", eye: [2, 2], hint: "울타리 오른쪽 아래부터 채워요.", praise: "눈 완성! 이 돌들은 안 잡혀요 👁️" },
      { size: 7, board: [".......", ".......", ".......", ".......", ".......", ".BBB...", "..WW..."], say: "아래쪽 백돌을 몰아 봐요. 단수를 걸면 왼쪽으로 도망갈 거예요. 따라가서 잡아요!", seq: [[4, 6], [1, 6], [0, 6]], goal: "capture", cap: 3, hint: "먼저 백돌 오른쪽을 막아 단수로 만들어요.", praise: "구석까지 몰아서 잡았어요! 🧠" },
      { size: 5, board: [".....", ".WW..", "WBBW.", ".W...", "...B."], say: "흑돌이 단수예요. 아래로 도망가면 백이 따라와요. 친구와 이어서 살려 봐요!", seq: [[2, 3], [3, 3], [2, 4]], goal: "connect", hint: "먼저 아래쪽으로 이어서 도망가요.", praise: "친구와 연결! 이제 안 잡혀요 🔗" },
      { size: 7, board: [".......", "......B", ".......", ".....BW", ".....BW", ".......", "......."], say: "오른쪽 가장자리 백돌을 몰아 봐요. 단수 → 도망 → 잡기 순서예요!", seq: [[6, 5], [6, 2], [5, 2]], goal: "capture", cap: 3, hint: "먼저 백돌 아래쪽을 막아 단수로 만들어요.", praise: "가장자리에서 잡았어요! ⭐" },
      { size: 5, board: [".....", ".....", ".B...", "BW...", "....."], say: "백돌에 단수를 걸면 아래로 도망갈 거예요. 따라가서 다시 단수를 걸어 봐요!", seq: [[2, 3], [1, 4], [0, 4]], goal: "atari", hint: "먼저 백돌 오른쪽 숨구멍을 막아요.", praise: "계속 단수! 백돌이 구석에 몰렸어요 ⚠️" },
      { size: 7, board: ["...W...", ".BB.BB.", ".B...B.", ".BBBBB.", ".......", ".......", "......."], say: "두 눈을 만들어 살아 봐요. 백이 위에서 들어오려고 해요. 먼저 문을 닫고 가운데를 나눠요!", seq: [[3, 1], [2, 0], [3, 2]], goal: "eye", eye: [2, 2], eyes: [[2, 2], [4, 2]], hint: "위쪽 문 닫기 → 가운데 나누기 순서예요.", praise: "두 눈 완성! 이 돌들은 절대 안 잡혀요 👁️👁️" },
      { size: 7, board: ["..WW...", ".BBB...", ".......", ".......", ".......", ".......", "......."], say: "위쪽 백돌을 몰아 봐요. 단수를 걸면 왼쪽으로 도망갈 거예요. 구석에서 잡아요!", seq: [[4, 0], [1, 0], [0, 0]], goal: "capture", cap: 3, hint: "먼저 백돌 오른쪽을 막아 단수로 만들어요.", praise: "위쪽 구석에서도 잡았어요! 🧠" },
    ] },
    { id: "prob-house", em: "🏠", title: "집·눈·연결 문제", desc: "집을 완성하고 돌을 이어요", problems: [
      { size: 5, board: [".....", ".BBB.", ".B.B.", ".B.B.", "....."], say: "울타리를 완성해서 눈을 만들어 봐요!", seq: [[2, 3]], goal: "eye", eye: [2, 2], hint: "아래쪽 가운데 빈 곳을 채워요.", praise: "눈 완성! 가운데 빈 곳이 눈이에요 👁️" },
      { size: 5, board: [".....", "..W..", ".B.B.", "..W..", "....."], say: "백이 끊으려고 해요. 두 흑돌을 이어 봐요!", seq: [[2, 2]], goal: "connect", hint: "두 흑돌 사이를 이어요.", praise: "연결 성공! 끊기지 않았어요 🔗" },
      { size: 5, board: [".....", ".WWW.", ".W.W.", ".W.W.", "....."], say: "백이 눈을 만들려고 해요. 울타리 빈 곳에 들어가 막아 봐요!", seq: [[2, 3]], alts: [[2, 2]], goal: "point", hint: "백 울타리 아래쪽 빈 곳이에요.", praise: "상대 눈을 막았어요! 똑똑해요 🧠" },
      { size: 7, board: [".......", ".BBBBB.", ".B.B.B.", ".BBWBB.", ".B...B.", ".BBBBB.", "......."], say: "내 집 안에 들어온 백돌을 잡아 봐요!", seq: [[3, 4]], goal: "capture", hint: "백돌 바로 아래가 마지막 숨구멍이에요.", praise: "집 안 백돌을 잡았어요! 🏠" },
      { size: 7, board: [".......", ".BBBBB.", ".B...B.", ".B...B.", ".BB.BB.", ".......", "......."], say: "집 문을 닫아서 큰 집을 완성해 봐요!", seq: [[3, 4]], alts: [[3, 5]], goal: "house", house: [3, 2], houseSize: 6, hint: "아래쪽 울타리 빈 곳을 채워요.", praise: "큰 집 완성! 안쪽이 전부 내 집이에요 🏠" },
      { size: 7, board: [".......", ".BBBBB.", ".B...B.", ".BB.BB.", ".BBBBB.", ".......", "......."], say: "한 수로 눈을 두 개 만들어 봐요! 가운데를 이어요.", seq: [[3, 2]], goal: "eye", eye: [2, 2], eyes: [[2, 2], [4, 2]], hint: "가운데 빈 곳을 채우면 양쪽에 눈이 생겨요.", praise: "두 눈 완성! 이 돌들은 절대 안 잡혀요 👁️👁️" },
      { size: 5, board: ["BBB..", "B..B.", "B..B.", "BB.B.", "....."], say: "구석 집 문이 열렸어요. 닫아서 큰 집을 완성해 봐요!", seq: [[2, 3]], alts: [[2, 4]], goal: "house", house: [1, 1], houseSize: 4, hint: "아래쪽 울타리 빈 곳을 채워요.", praise: "구석 큰 집 완성! 🏠" },
      { size: 5, board: [".....", ".....", ".WB..", ".B...", "....."], say: "흑돌 두 개가 대각선이에요. 백이 끊기 전에 사이를 이어 봐요!", seq: [[2, 3]], goal: "connect", hint: "두 흑돌 사이 빈 곳을 이어요.", praise: "연결 성공! 끊기지 않았어요 🔗" },
      { size: 5, board: ["WW...", "W....", "WW...", ".....", "....."], say: "백이 구석에 눈을 만들려고 해요. 눈 자리에 들어가 막아 봐요!", seq: [[1, 1]], goal: "point", hint: "백돌로 둘러싸인 빈 곳이 눈 자리예요.", praise: "상대 눈을 막았어요! 똑똑해요 🧠" },
      { size: 7, board: [".......", ".BBB...", ".B.B...", ".B.B...", ".B.B...", ".BBB...", "......."], say: "세로로 긴 집 가운데를 나눠서 눈을 두 개로 만들어 봐요!", seq: [[2, 3]], goal: "eye", eye: [2, 2], eyes: [[2, 2], [2, 4]], hint: "가운데 빈 곳을 채우면 위아래에 눈이 생겨요.", praise: "세로 두 눈 완성! 절대 안 잡혀요 👁️👁️" },
      { size: 7, board: [".......", ".BBBBB.", ".BWW.B.", ".BBBBB.", ".......", ".......", "......."], say: "내 집 안에 들어온 백돌 두 개를 잡아 봐요!", seq: [[4, 2]], goal: "capture", cap: 2, hint: "백돌 오른쪽이 마지막 숨구멍이에요.", praise: "집 안 백돌을 잡았어요! 🏠" },
      { size: 7, board: ["..B.B..", ".B...B.", ".B...B.", ".BBBBB.", ".......", ".......", "......."], say: "집 위쪽 문이 열렸어요. 닫아서 큰 집을 완성해 봐요!", seq: [[3, 0]], goal: "house", house: [3, 1], houseSize: 6, hint: "위쪽 울타리 가운데 빈 곳을 채워요.", praise: "큰 집 완성! 안쪽이 전부 내 집이에요 🏠" },
    ] },
    { id: "prob-master", em: "👑", title: "고수 문제", desc: "축·패·두 눈, 세 수 앞을 봐요", problems: [
      { size: 7, board: [".......", "..BBBB.", "..BWWB.", "..B.WB.", "..BB.B.", "..BB.B.", "......."], say: "백돌 네 개를 두 수로 잡아 봐요. 왼쪽 빈 곳부터 막아요!", seq: [[3, 3], [4, 4], [4, 5]], goal: "capture", hint: "먼저 안쪽 빈 곳을 막아 단수로 만들어요.", praise: "네 개를 한 번에 잡았어요! 고수예요 👑" },
      { size: 7, board: [".......", ".......", ".BB....", "BW.....", "B......", ".......", "......."], say: "축으로 몰아서 잡아 봐요! 오른쪽을 막아 단수, 도망가면 따라가서 또 단수예요.", seq: [[2, 3], [1, 4], [1, 5], [2, 4], [3, 4], [2, 5], [2, 6], [3, 5], [4, 5], [3, 6], [4, 6]], goal: "capture", hint: "계속 단수만 걸면 바둑판 끝에서 잡혀요.", praise: "축으로 여섯 개 잡기 성공! 대단해요 🪜" },
      { size: 7, board: [".......", ".BBBBB.", ".B...B.", ".BB.BB.", ".......", ".......", "......."], say: "두 눈을 만들어 살아 봐요. 먼저 아래쪽 문을 닫고, 백이 두는 동안 가운데를 나눠요!", seq: [[3, 3], [3, 4], [3, 2]], goal: "eye", eye: [2, 2], eyes: [[2, 2], [4, 2]], hint: "문 닫기 → 가운데 나누기 순서예요.", praise: "두 눈 완성! 이 돌들은 절대 안 잡혀요 👁️👁️" },
      { size: 5, board: [".....", ".BW..", "BW.W.", ".BW..", "....."], say: "패 싸움이에요! 먼저 백돌을 잡고, 백이 다른 곳에 두면 잡은 자리를 메워 이겨 봐요.", seq: [[2, 2], [3, 1], [1, 2]], goal: "connect", hint: "빈 곳에 두면 백돌 하나를 잡아요.", praise: "패를 이겼어요! 메우면 더는 못 되잡아요 🔁" },
      { size: 7, board: [".......", ".BBBBB.", ".B...B.", ".B...B.", ".B.B.B.", ".......", "......."], say: "큰 집 문이 두 개 열렸어요. 왼쪽 문부터 닫아요. 백이 오른쪽으로 들어오면 단수를 걸어요!", seq: [[2, 4], [4, 4], [4, 5]], goal: "atari", hint: "들어온 백돌 아래쪽을 막아요.", praise: "들어온 백돌에 단수! 집을 지켰어요 🏠" },
      { size: 7, board: [".......", "..BBB..", "..BWWB.", "..BWWB.", "..B..B.", "..BB...", "......."], say: "마지막 문제! 백돌 다섯 개를 두 수로 잡아 봐요. 아래쪽 빈 곳부터 막아요!", seq: [[3, 4], [4, 4], [4, 5]], goal: "capture", hint: "단수를 걸면 백이 도망갈 곳이 하나뿐이에요.", praise: "다섯 개 잡기 성공! 바둑 고수 인정 👑" },
      { size: 7, board: [".......", ".......", "....BB.", ".....WB", "......B", ".......", "......."], say: "축으로 몰아서 잡아 봐요! 왼쪽을 막아 단수, 도망가면 따라가서 또 단수예요.", seq: [[4, 3], [5, 4], [5, 5], [4, 4], [3, 4], [4, 5], [4, 6], [3, 5], [2, 5], [3, 6], [2, 6]], goal: "capture", cap: 6, hint: "계속 단수만 걸면 바둑판 끝에서 잡혀요.", praise: "축으로 여섯 개 잡기 성공! 대단해요 🪜" },
      { size: 5, board: [".....", "..WB.", ".W.WB", "..WB.", "....."], say: "패 싸움이에요! 먼저 백돌을 잡고, 백이 다른 곳에 두면 잡은 자리를 메워 이겨 봐요.", seq: [[2, 2], [1, 1], [3, 2]], goal: "connect", hint: "빈 곳에 두면 백돌 하나를 잡아요.", praise: "패를 이겼어요! 메우면 더는 못 되잡아요 🔁" },
      { size: 7, board: [".......", ".BBBBB.", ".B...B.", ".BB.BB.", "...W...", ".......", "......."], say: "두 눈을 만들어 살아 봐요. 백이 아래에서 들어오려고 해요. 먼저 문을 닫고 가운데를 나눠요!", seq: [[3, 3], [2, 4], [3, 2]], goal: "eye", eye: [2, 2], eyes: [[2, 2], [4, 2]], hint: "문 닫기 → 가운데 나누기 순서예요.", praise: "두 눈 완성! 이 돌들은 절대 안 잡혀요 👁️👁️" },
      { size: 7, board: [".......", ".......", ".......", ".......", ".......", ".BBBB..", "..WWW.."], say: "아래쪽 백돌 세 개를 두 수로 잡아 봐요. 단수를 걸면 왼쪽으로 도망갈 거예요!", seq: [[5, 6], [1, 6], [0, 6]], goal: "capture", cap: 4, hint: "먼저 백돌 오른쪽을 막아 단수로 만들어요.", praise: "네 개를 한 번에 잡았어요! 고수예요 👑" },
      { size: 7, board: ["...BB..", ".BBWW..", "B.BW.W.", ".BBWW..", "...BB..", ".......", "......."], say: "수상전이에요! 서로 숨구멍을 줄이는 싸움, 백 숨구멍부터 막아서 먼저 잡아 봐요.", seq: [[5, 1], [0, 1], [5, 3], [0, 3], [4, 2]], goal: "capture", cap: 5, hint: "백 바깥 숨구멍을 하나씩 막아요. 마지막은 안쪽이에요.", praise: "수상전 승리! 다섯 개를 잡았어요 👑" },
      { size: 7, board: ["BBBBBBB", "BWWWWWB", "BW...WB", "BWWWWWB", "BBBBBBB", ".......", "......."], say: "마지막 문제! 백 집 급소는 가운데예요. 가운데부터 두고, 백이 막으면 반대쪽을 둬서 전부 잡아요!", seq: [[3, 2], [2, 2], [4, 2]], goal: "capture", cap: 13, hint: "백 집 안쪽 가운데 빈 곳이 급소예요.", praise: "급소를 찔러 열세 개 잡기 성공! 바둑 고수 인정 👑" },
    ] },
  ];
  var PROB_AGES = ['5~6살', '6~7살', '7~8살', '8~9살', '9~10살 도전'];

  /* ═══════════════ 화면 로직 ═══════════════ */
  var App = window.App, SD = App.SD, U = window.Util;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  if (!SD.badukLearn || typeof SD.badukLearn !== 'object') SD.badukLearn = {};
  if (!SD.badukWins || typeof SD.badukWins !== 'object') SD.badukWins = {};
  if (!SD.badukProb || typeof SD.badukProb !== 'object') SD.badukProb = {};   /* 🧩 문제 단계별 별 */
  if (!SD.badukProbAt || typeof SD.badukProbAt !== 'object') SD.badukProbAt = {}; /* 단계별 풀던 문제 번호 */
  ['badukGames', 'badukDuo', 'badukAiWins'].forEach(function (k) { if (typeof SD[k] !== 'number') SD[k] = 0; });
  if (typeof SD.badukLevel !== 'number') SD.badukLevel = 0;

  var CHARS = ['🐣', '🐰', '🦊', '🐼', '🦁', '🐸', '🦄', '🐯'];
  var S = {
    view: 'menu',            /* menu | learn | setup-ai | setup-duo | play | lesson */
    mode: 'ai',              /* ai | duo */
    level: Math.min(SD.badukLevel || 0, LEVELS.length - 1),
    size: 9, myColor: BLACK, handicap: 0,
    duoSize: 9, duoHandicap: 0, duoChars: [0, 1],
    game: null, undoStack: [], busy: false, over: false, result: null,
    deadPhase: false, deadSet: {}, finalDead: {},
    hint: null, preview: null, confirmAction: '', showTerritory: false,
    lesson: null, task: 0, wrong: 0, lessonState: null, lessonDone: false, tapFound: {},
    probStage: null, probIdx: 0, probStep: 0, probWrong: 0, probState: null, probDone: false, probMsg: null, probBusy: false,
    replay: null            /* 🔁 복기 {moves, states, idx, names, returnTo, finalDead, result} */
  };
  var aiTimer = null, animStart = 0, animCell = -1, rafId = 0;

  function save() { App.writeSave(); }
  /* 공통 CSS를 건드리지 않고 연령·추천 배지 스타일만 주입 */
  (function injectCss() {
    if (document.getElementById('bd-a-css')) return;
    var st = document.createElement('style');
    st.id = 'bd-a-css';
    st.textContent =
      '.bd-age{display:inline-block;background:rgba(255,217,61,.22);color:#ffd93d;border-radius:999px;' +
      'padding:1px 8px;font-size:.72rem;margin-left:6px;vertical-align:middle;white-space:nowrap;}' +
      '.bd-rec{display:inline-block;background:#ff6b9d;color:#fff;border-radius:999px;' +
      'padding:1px 8px;font-size:.72rem;margin-left:6px;vertical-align:middle;white-space:nowrap;}' +
      '.bd-level{position:relative;}' +
      '.bd-level-age{display:block;font-size:.68rem;opacity:.75;}' +
      '.bd-replay .bd-board-wrap{width:min(96vw,540px,calc(100dvh - 400px));}' +
      '.bd-replay-controls .gbtn{padding:9px 11px;font-size:.85rem;}' +
      '.bd-result-replay{margin-top:12px;}' +
      '.bd-levels{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}' +
      '.bd-controls .gbtn{min-width:0;}' +
      '.bd-pick-badge{min-width:0;overflow:hidden;text-overflow:ellipsis;}';
    document.head.appendChild(st);
  })();
  /* 추천 급수: 아직 못 이긴 가장 낮은 급수 (다 이겼으면 최고 급수) */
  function recommendedLevel() {
    for (var i = 0; i < LEVELS.length; i++) if (!SD.badukWins[LEVELS[i].kyu]) return i;
    return LEVELS.length - 1;
  }

  /* ── 💾 이어하기: 대국 상태를 자동 저장한다 ──────────
     판·패 판정·무르기 스택은 수순(moves)을 다시 두어 정확히 복원하므로
     저장본에는 설정과 수순, 죽은 돌 고르기 상태만 넣는다. */
  function persistGame() {
    if (S.view !== 'play' || !S.game || S.result) return;
    if (!S.deadPhase && (S.over || S.game.over)) return;
    if (!S.deadPhase && S.game.moveNo === 0) return;
    App.Resume.save('baduk', {
      mode: S.mode, level: S.level, size: S.game.size, myColor: S.myColor,
      handicap: S.game.handicap, duoChars: S.duoChars.slice(),
      moves: S.game.moves, deadPhase: S.deadPhase,
      dead: Object.keys(S.deadSet).filter(function (k) { return S.deadSet[k]; }).map(Number),
      msg: S.msg || ''
    });
  }
  function savedGame() {
    var d = App.Resume.get('baduk');
    if (!d || !Array.isArray(d.moves) || (!d.moves.length && !d.deadPhase)) return null;
    return d;
  }
  function savedSummary(d) {
    var who = d.mode === 'duo' ? '🤝 함께하기' : '🤖 ' + LEVELS[Math.min(d.level || 0, LEVELS.length - 1)].kyu + '급 AI 대전';
    return who + ' · ' + d.size + '줄' + (d.handicap >= 2 ? ' · 접바둑 ' + d.handicap + '점' : '') +
      '<br>' + d.moves.length + '수까지 뒀어요' + (d.deadPhase ? ' · ✕ 죽은 돌 고르는 중' : '');
  }
  /* 저장된 수순을 다시 두어 판·무르기 스택·패 이력을 복원한다. 실패하면 null */
  function rebuildGame(d) {
    var g = createGame(d.size, { handicap: d.handicap || 0 });
    var undo = [];
    for (var i = 0; i < d.moves.length; i++) {
      var m = d.moves[i], r;
      undo.push(g);
      if (m.pass) r = pass(g, m.color);
      else if (m.resign) return null;
      else r = play(g, m.color, m.x, m.y);
      if (!r.state) return null;
      g = r.state;
    }
    return { game: g, undoStack: undo };
  }
  function resumeSaved() {
    var d = savedGame();
    if (!d) { render(); return; }
    var rebuilt = rebuildGame(d);
    if (!rebuilt) { App.Resume.clear('baduk'); S.view = 'menu'; render(); return; }
    stopAi();
    S.mode = d.mode === 'duo' ? 'duo' : 'ai';
    S.level = Math.min(d.level || 0, LEVELS.length - 1);
    S.size = d.size; S.myColor = d.myColor === WHITE ? WHITE : BLACK;
    S.handicap = d.handicap || 0;
    S.duoSize = d.size; S.duoHandicap = d.handicap || 0;
    if (Array.isArray(d.duoChars) && d.duoChars.length === 2) S.duoChars = d.duoChars.slice();
    S.game = rebuilt.game; S.undoStack = rebuilt.undoStack;
    S.result = null; S.hint = null; S.preview = null; S.confirmAction = '';
    S.finalDead = {}; S.showTerritory = false;
    S.deadPhase = !!d.deadPhase && S.game.over;
    S.over = S.deadPhase;
    S.deadSet = {};
    if (S.deadPhase) (d.dead || []).forEach(function (i) { S.deadSet[i] = true; });
    S.msg = S.deadPhase ? '' : '이어서 둬요! ' + names()[S.game.turn] + ' 차례예요.';
    S.view = 'play';
    render();
    maybeAi();
  }
  function discardSaved() {
    App.Resume.clear('baduk');
    S.view = 'menu';
    render();
  }
  function askDiscardSaved() {
    var d = savedGame();
    if (!d) return;
    App.Resume.confirmNew({
      emoji: '⚫⚪', title: '새로 할까요?',
      summary: '저장된 대국(' + d.moves.length + '수)이 사라져요.',
      onConfirm: discardSaved
    });
  }
  function stoneSound(capture) {
    if (U.tone) { U.tone(capture ? 520 : 190, 0, 0.07, 'triangle', 0.16); if (capture) U.tone(880, 0.07, 0.12, 'sine', 0.12); }
  }
  function namesFor(mode, level, myColor, duoChars) {
    if (mode === 'duo') return { 1: CHARS[duoChars[0]] + ' 흑', 2: CHARS[duoChars[1]] + ' 백' };
    var lv = LEVELS[Math.min(level || 0, LEVELS.length - 1)];
    var me = '나', ai = lv.em + ' ' + lv.kyu + '급 ' + lv.name;
    return myColor === BLACK ? { 1: me + '(흑)', 2: ai + '(백)' } : { 1: ai + '(흑)', 2: me + '(백)' };
  }
  function names() { return namesFor(S.mode, S.level, S.myColor, S.duoChars); }
  function isAiTurn() { return S.mode === 'ai' && S.game && !S.over && S.game.turn !== S.myColor; }

  /* ── 진입/메뉴 ─────────────────────────────────── */
  function open() { S.view = 'menu'; S.replay = null; App.show('baduk'); render(); }
  function back() {
    if (S.view === 'replay') { exitReplay(); return; }
    persistGame();
    if (S.view === 'problem') { S.view = 'problems'; render(); }
    else if (S.view === 'play' || S.view === 'lesson' || S.view.indexOf('setup') === 0 || S.view === 'learn' || S.view === 'problems') { S.view = 'menu'; stopAi(); render(); }
    else App.home();
  }
  function stopAi() { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } S.busy = false; }
  function learnDoneCount() { return LESSONS.filter(function (l) { return SD.badukLearn[l.id]; }).length; }

  function render() {
    var body = $('bd-body');
    if (!body) return;
    $('bd-title').textContent = S.view === 'menu' ? '⚫⚪ 바둑 놀이'
      : S.view === 'learn' ? '🌱 바둑 배우기'
      : S.view === 'lesson' ? LESSONS[S.lesson].em + ' ' + LESSONS[S.lesson].title
      : S.view === 'problems' ? '🧩 바둑 문제'
      : S.view === 'problem' ? PROBLEMS[S.probStage].em + ' ' + PROBLEMS[S.probStage].title
      : S.view === 'setup-ai' ? '🤖 급수별 AI 대전'
      : S.view === 'setup-duo' ? '🤝 함께하기 바둑'
      : S.view === 'replay' ? '🔁 대국 복기'
      : (S.mode === 'ai' ? '🤖 ' + LEVELS[S.level].kyu + '급 ' + LEVELS[S.level].name + '와 대결' : '🤝 둘이 바둑');
    if (S.view === 'menu') body.innerHTML = menuHtml();
    else if (S.view === 'learn') body.innerHTML = learnHtml();
    else if (S.view === 'problems') body.innerHTML = problemsHtml();
    else if (S.view === 'problem') { body.innerHTML = problemHtml(); drawBoard(); }
    else if (S.view === 'setup-ai') body.innerHTML = setupAiHtml();
    else if (S.view === 'setup-duo') body.innerHTML = setupDuoHtml();
    else if (S.view === 'lesson') { body.innerHTML = lessonHtml(); drawBoard(); }
    else if (S.view === 'play') { body.innerHTML = playHtml(); drawBoard(); }
    else if (S.view === 'replay') { body.innerHTML = replayHtml(); drawBoard(); }
  }
  function menuHtml() {
    var lv = LEVELS[S.level];
    var d = savedGame();
    return '<div class="bd-menu">' +
      (d ? '<button class="bd-pick bd-resume" onclick="Baduk.resumeSaved()"><span class="bd-pick-em">💾</span><span class="bd-pick-main">' +
        '<span class="bd-pick-t">이어서 하기</span><span class="bd-pick-d">' + savedSummary(d) + '</span></span>' +
        '<span class="bd-pick-badge">▶ 계속</span></button>' +
        '<button class="bd-pick" onclick="Baduk.askDiscardSaved()"><span class="bd-pick-em">↻</span><span class="bd-pick-main">' +
        '<span class="bd-pick-t">새로 하기</span><span class="bd-pick-d">저장된 대국을 지우고 처음부터 골라요</span></span></button>' +
        '<button class="bd-pick" onclick="Baduk.startSavedReplay()"><span class="bd-pick-em">🔁</span><span class="bd-pick-main">' +
        '<span class="bd-pick-t">저장된 대국 복기</span><span class="bd-pick-d">처음부터 한 수씩 넘겨 봐요 · 저장된 대국은 그대로예요</span></span></button>' : '') +
      '<div class="bd-hero"><span class="bd-hero-stones"><i class="bd-stone-b"></i><i class="bd-stone-w"></i></span>' +
      '<div><div class="bd-hero-t">집을 많이 만들면 이겨요!</div><div class="bd-hero-s">배운 단계 ' + learnDoneCount() + '/' + LESSONS.length +
      ' · AI 대결 ' + SD.badukGames + '판 · 이긴 판 ' + SD.badukAiWins + '판</div></div></div>' +
      '<button class="bd-pick learn" onclick="Baduk.goLearn()"><span class="bd-pick-em">🌱</span><span class="bd-pick-main">' +
      '<span class="bd-pick-t">처음부터 배우기</span><span class="bd-pick-d">돌 놓기부터 집 세기까지, 눌러 보면서 배워요</span></span>' +
      '<span class="bd-pick-badge">' + learnDoneCount() + '/' + LESSONS.length + ' 완료</span></button>' +
      '<button class="bd-pick prob" onclick="Baduk.goProblems()"><span class="bd-pick-em">🧩</span><span class="bd-pick-main">' +
      '<span class="bd-pick-t">바둑 문제</span><span class="bd-pick-d">따내기부터 축·패 고수 문제까지 총 60문제, 실력 쑥쑥!</span></span>' +
      '<span class="bd-pick-badge">' + probDoneCount() + '/' + PROBLEMS.length + '단계</span></button>' +
      '<button class="bd-pick ai" onclick="Baduk.goSetupAi()"><span class="bd-pick-em">🤖</span><span class="bd-pick-main">' +
      '<span class="bd-pick-t">급수별 AI 대전</span><span class="bd-pick-d">30급 새싹부터 3급 바둑왕까지 단계별로 도전!</span></span>' +
      '<span class="bd-pick-badge">⭐ 추천 ' + LEVELS[recommendedLevel()].kyu + '급</span></button>' +
      '<button class="bd-pick duo" onclick="Baduk.goSetupDuo()"><span class="bd-pick-em">🤝</span><span class="bd-pick-main">' +
      '<span class="bd-pick-t">함께하기</span><span class="bd-pick-d">폰 하나로 둘이 번갈아 둬요 · 아빠랑 같이!</span></span>' +
      '<span class="bd-pick-badge">' + SD.badukDuo + '판</span></button>' +
      '<div class="bd-tip">💡 처음이라면 <b>배우기</b>부터! 배운 뒤에는 <b>바둑 문제</b>로 연습하고, 추천 급수 AI와 대결해 봐요. 단계마다 추천 나이가 붙어 있어요.</div></div>';
  }
  function learnHtml() {
    var rows = LESSONS.map(function (l, i) {
      var stars = SD.badukLearn[l.id] || 0;
      var locked = i > 0 && !SD.badukLearn[LESSONS[i - 1].id] && !stars;
      return '<button class="bd-lesson' + (locked ? ' locked' : '') + '" onclick="Baduk.startLesson(' + i + ')">' +
        '<span class="bd-lesson-em">' + l.em + '</span><span class="bd-pick-main">' +
        '<span class="bd-pick-t">' + (i + 1) + '단계 · ' + l.title + '<span class="bd-age">' + LESSON_AGES[i] + '</span></span>' +
        '<span class="bd-pick-d">' + l.desc + (locked ? ' · 앞 단계를 먼저 해 봐요' : '') + '</span></span>' +
        '<span class="bd-lesson-stars">' + (stars ? '⭐'.repeat(stars) : (locked ? '🔒' : '▶')) + '</span></button>';
    }).join('');
    return '<div class="bd-menu"><div class="bd-tip">순서대로 한 단계씩! 틀려도 괜찮아요, 다시 눌러 보면 돼요 😊</div>' + rows + '</div>';
  }
  function chipRow(label, items, cur, fn) {
    return '<div class="bd-set-label">' + label + '</div><div class="bd-chips">' + items.map(function (it) {
      return '<button class="bd-chip' + (it.v === cur ? ' sel' : '') + '" onclick="Baduk.' + fn + '(' + (typeof it.v === 'string' ? "'" + it.v + "'" : it.v) + ')">' + it.t + '</button>';
    }).join('') + '</div>';
  }
  function setupAiHtml() {
    var rec = recommendedLevel();
    var levels = LEVELS.map(function (l, i) {
      var wins = SD.badukWins[l.kyu] || 0;
      return '<button class="bd-level' + (i === S.level ? ' sel' : '') + '" onclick="Baduk.pickLevel(' + i + ')">' +
        '<span class="bd-level-em">' + l.em + '</span><span class="bd-level-kyu">' + l.kyu + '급</span>' +
        (i === rec ? '<span class="bd-rec">⭐ 추천</span>' : '') +
        '<span class="bd-level-name">' + l.name + '</span><span class="bd-level-desc">' + l.desc + ' · ' + l.size + '줄</span>' +
        '<span class="bd-level-age">추천 나이 ' + l.age + '</span>' +
        (wins ? '<span class="bd-level-win">🏆 ' + wins + '승</span>' : '') + '</button>';
    }).join('');
    return '<div class="bd-setup"><div class="bd-set-label">🤖 상대 급수를 골라요 (숫자가 작을수록 강해요) · ⭐ 추천은 아직 못 이긴 급수예요</div>' +
      '<div class="bd-levels">' + levels + '</div>' +
      chipRow('바둑판 크기', [{ v: 9, t: '9줄 · 작아요' }, { v: 13, t: '13줄 · 보통' }, { v: 19, t: '19줄 · 커요' }], S.size, 'pickSize') +
      chipRow('내 돌 색', [{ v: 1, t: '⚫ 흑 · 먼저 둬요' }, { v: 2, t: '⚪ 백 · 나중에 둬요' }], S.myColor, 'pickColor') +
      chipRow('접바둑 (흑돌을 미리 놓아요)', [{ v: 0, t: '없음' }, { v: 2, t: '2점' }, { v: 3, t: '3점' }, { v: 4, t: '4점' }, { v: 5, t: '5점' }, { v: 9, t: '9점' }], S.handicap, 'pickHandicap') +
      (S.handicap >= 2 ? '<div class="bd-tip">접바둑이면 백이 먼저 두고, 덤은 0.5집이에요.</div>' : '<div class="bd-tip">덤 6.5집: 나중에 두는 백에게 주는 보너스예요.</div>') +
      '<button class="gbtn gpk bd-start" onclick="Baduk.startAi()">대결 시작! ⚫⚪</button></div>';
  }
  function setupDuoHtml() {
    function charRow(side) {
      return '<div class="bd-set-label">' + (side === 0 ? '⚫ 흑 친구' : '⚪ 백 친구') + '</div><div class="bd-chips">' +
        CHARS.map(function (c, i) {
          return '<button class="bd-chip bd-char' + (S.duoChars[side] === i ? ' sel' : '') + '" onclick="Baduk.pickChar(' + side + ',' + i + ')">' + c + '</button>';
        }).join('') + '</div>';
    }
    return '<div class="bd-setup">' + charRow(0) + charRow(1) +
      chipRow('바둑판 크기', [{ v: 9, t: '9줄 · 작아요' }, { v: 13, t: '13줄 · 보통' }, { v: 19, t: '19줄 · 커요' }], S.duoSize, 'pickDuoSize') +
      chipRow('접바둑 (흑돌 미리 놓기)', [{ v: 0, t: '없음' }, { v: 2, t: '2점' }, { v: 3, t: '3점' }, { v: 4, t: '4점' }, { v: 5, t: '5점' }, { v: 9, t: '9점' }], S.duoHandicap, 'pickDuoHandicap') +
      '<div class="bd-tip">폰을 가운데 놓고 번갈아 눌러요. 무르기·힌트도 있어요!</div>' +
      '<button class="gbtn gpk bd-start" onclick="Baduk.startDuo()">함께 시작! 🤝</button></div>';
  }

  /* ── 배우기 ────────────────────────────────────── */
  function taskState(task) {
    var st = createGame(task.size, { komi: 6.5 });
    task.board.forEach(function (row, y) {
      row.split('').forEach(function (ch, x) {
        if (ch === 'B') st.board[idx(task.size, x, y)] = BLACK;
        if (ch === 'W') st.board[idx(task.size, x, y)] = WHITE;
      });
    });
    st.turn = task.turn || BLACK;
    st.history = [boardKey(st.board, st.turn)];
    return st;
  }
  function startLesson(i) {
    if (i > 0 && !SD.badukLearn[LESSONS[i - 1].id] && !SD.badukLearn[LESSONS[i].id]) {
      App.showTip('🔒', '앞 단계를 먼저 해 봐요!'); return;
    }
    S.lesson = i; S.task = 0; S.wrong = 0; S.lessonDone = false; S.lessonBusy = false; S.lessonMsg = null;
    S.lessonState = taskState(LESSONS[i].tasks[0]);
    S.tapFound = {}; S.view = 'lesson'; S.hint = null; S.preview = null;
    render();
  }
  function lessonHtml() {
    var l = LESSONS[S.lesson], t = l.tasks[S.task];
    var dots = l.tasks.map(function (_, i) {
      return '<i class="' + (i < S.task || S.lessonDone ? 'done' : i === S.task ? 'cur' : '') + '"></i>';
    }).join('');
    return '<div class="bd-play">' +
      '<div class="bd-say"><span>' + esc(S.lessonMsg || t.say) + '</span>' +
      '<button class="bd-say-btn" onclick="Baduk.speakSay()" aria-label="설명 듣기">🔊</button></div>' +
      '<div class="bd-dots">' + dots + '</div>' +
      '<div class="bd-board-wrap"><canvas id="bd-canvas" class="bd-canvas" onclick="Baduk.tap(event)"></canvas></div>' +
      '<div class="bd-controls">' +
      (t.passTask && !S.lessonDone ? '<button class="gbtn gg" onclick="Baduk.lessonPass()">✋ 패스</button>' : '') +
      '<button class="gbtn gb" onclick="Baduk.lessonHint()" ' + (S.lessonDone || S.lessonBusy ? 'disabled title="다 했어요"' : '') + '>💡 힌트</button>' +
      '<button class="gbtn go" onclick="Baduk.startLesson(' + S.lesson + ')">🔄 처음부터</button>' +
      (S.lessonDone ? (S.lesson + 1 < LESSONS.length
        ? '<button class="gbtn gpk" onclick="Baduk.startLesson(' + (S.lesson + 1) + ')">다음 단계 ▶</button>'
        : '<button class="gbtn gpk" onclick="Baduk.goSetupAi()">30급 도전! 🤖</button>') : '') +
      '</div></div>';
  }
  function speakSay() {
    var t = LESSONS[S.lesson].tasks[S.task];
    if (App.speak) App.speak(S.lessonMsg || t.say);
  }
  function lessonHint() {
    if (S.lessonDone || S.lessonBusy) return;
    var t = LESSONS[S.lesson].tasks[S.task];
    var target = t.answer && t.answer[0] || t.tap && t.tap[0] || t.mark && t.mark[0];
    if (target) { S.hint = target; drawBoard(); }
    else { S.lessonMsg = t.any ? '빈 곳 아무 데나 눌러 봐요!' : '반짝이는 곳을 잘 봐요!'; render(); }
    U.beep('ok');
  }
  function lessonPass() {
    var t = LESSONS[S.lesson].tasks[S.task];
    if (!t.passTask || S.lessonDone) return;
    lessonCorrect(t);
  }
  function lessonCorrect(t) {
    S.lessonBusy = true;
    stoneSound(false); U.beep('ok');
    S.hint = null;
    var l = LESSONS[S.lesson];
    if (S.task + 1 < l.tasks.length) {
      S.lessonMsg = t.praise;
      render();
      setTimeout(function () {
        if (S.view !== 'lesson') return;
        S.task++; S.lessonMsg = null; S.tapFound = {}; S.lessonBusy = false;
        S.lessonState = taskState(l.tasks[S.task]);
        render();
      }, 1400);
    } else {
      S.lessonDone = true;
      var stars = S.wrong === 0 ? 3 : S.wrong <= 2 ? 2 : 1;
      var first = !SD.badukLearn[l.id];
      if (stars > (SD.badukLearn[l.id] || 0)) SD.badukLearn[l.id] = stars;
      save();
      S.lessonMsg = t.praise + ' ' + '⭐'.repeat(stars) + ' ' + l.title + ' 완료!';
      render();
      if (window.Mission) window.Mission.add('baduk');
      if (first) App.earnReward(l.em, l.title + ' 단계를 배웠어요!');
      else App.showTip(l.em, l.title + ' 복습 완료! 잘했어요');
    }
  }
  function lessonTap(x, y) {
    if (S.lessonDone || S.lessonBusy) return;
    var t = LESSONS[S.lesson].tasks[S.task], st = S.lessonState;
    if (t.passTask) { S.lessonMsg = '아래 ✋ 패스 버튼을 눌러 봐요!'; render(); return; }
    if (t.tap) {
      var hit = t.tap.some(function (p) { return p[0] === x && p[1] === y; });
      if (hit) { S.tapFound[x + ',' + y] = true; lessonCorrect(t); }
      else lessonWrong('여기는 집이 아니에요. 돌로 둘러싸인 빈 곳을 찾아 봐요!');
      return;
    }
    if (st.board[idx(st.size, x, y)] !== EMPTY) { lessonWrong('거긴 이미 돌이 있어요. 빈 곳을 눌러 봐요!'); return; }
    if (t.forbid && t.forbid.some(function (p) { return p[0] === x && p[1] === y; })) {
      lessonWrong('패! 방금 잡힌 자리는 바로 되잡을 수 없어요. 다른 곳에 둬 봐요.'); return;
    }
    var ok = t.any || (t.answer || []).some(function (p) { return p[0] === x && p[1] === y; });
    if (!ok) { lessonWrong('아쉬워요! 설명을 다시 읽고 눌러 봐요. 💡 힌트도 있어요.'); return; }
    var r = play(st, st.turn, x, y);
    if (!r.state) { lessonWrong(r.error === 'suicide' ? '거긴 숨구멍이 없어서 놓을 수 없어요!' : '거긴 놓을 수 없어요. 다른 곳을 눌러 봐요!'); return; }
    S.lessonState = r.state;
    animCell = idx(st.size, x, y); animStart = Date.now();
    lessonCorrect(t);
  }
  function lessonWrong(msg) {
    S.wrong++; U.beep('ng'); S.lessonMsg = msg; render();
  }


  /* ── 🧩 바둑 문제 ──────────────────────────────── */
  function probDoneCount() { return PROBLEMS.filter(function (st) { return SD.badukProb[st.id]; }).length; }
  function problemsHtml() {
    var rows = PROBLEMS.map(function (st, i) {
      var stars = SD.badukProb[st.id] || 0;
      var at = SD.badukProbAt[st.id] || 0;
      var locked = i > 0 && !SD.badukProb[PROBLEMS[i - 1].id] && !stars;
      return '<button class="bd-lesson' + (locked ? ' locked' : '') + '" onclick="Baduk.startProbStage(' + i + ')">' +
        '<span class="bd-lesson-em">' + st.em + '</span><span class="bd-pick-main">' +
        '<span class="bd-pick-t">' + (i + 1) + '단계 · ' + st.title + ' (' + st.problems.length + '문제)<span class="bd-age">' + PROB_AGES[i] + '</span></span>' +
        '<span class="bd-pick-d">' + st.desc + (locked ? ' · 앞 단계를 먼저 풀어 봐요' : (at > 0 && !stars ? ' · ' + (at + 1) + '번 문제부터 이어서' : '')) + '</span></span>' +
        '<span class="bd-lesson-stars">' + (stars ? '⭐'.repeat(stars) : (locked ? '🔒' : '▶')) + '</span></button>';
    }).join('');
    return '<div class="bd-menu"><div class="bd-tip">흑돌 차례예요. 단계마다 12문제! 정답인 곳을 눌러 봐요. 틀려도 괜찮아요, 힌트가 있어요 😊</div>' + rows + '</div>';
  }
  function startProbStage(i, restart) {
    var st = PROBLEMS[i];
    if (i > 0 && !SD.badukProb[PROBLEMS[i - 1].id] && !SD.badukProb[st.id]) {
      App.showTip('🔒', '앞 단계를 먼저 풀어 봐요!'); return;
    }
    S.probStage = i;
    S.probIdx = restart ? 0 : Math.min(SD.badukProbAt[st.id] || 0, st.problems.length - 1);
    if (SD.badukProb[st.id] && !restart) S.probIdx = 0; /* 다 푼 단계는 처음부터 복습 */
    S.probWrong = 0; S.probDone = false;
    loadProblem();
  }
  function loadProblem() {
    var p = PROBLEMS[S.probStage].problems[S.probIdx];
    S.probStep = 0; S.probMsg = null; S.probBusy = false; S.hint = null; S.preview = null;
    S.probState = taskState(p);
    S.view = 'problem';
    render();
  }
  function problemHtml() {
    var st = PROBLEMS[S.probStage], p = st.problems[S.probIdx];
    var dots = st.problems.map(function (_, i) {
      return '<i class="' + (i < S.probIdx || S.probDone ? 'done' : i === S.probIdx ? 'cur' : '') + '"></i>';
    }).join('');
    return '<div class="bd-play">' +
      '<div class="bd-say"><span>' + esc(S.probMsg || p.say) + '</span>' +
      '<button class="bd-say-btn" onclick="Baduk.speakProb()" aria-label="문제 듣기">🔊</button></div>' +
      '<div class="bd-dots">' + dots + '</div>' +
      '<div class="bd-msg">' + st.title + ' · ' + (S.probIdx + 1) + ' / ' + st.problems.length + '번 문제 · ⚫ 흑 차례</div>' +
      '<div class="bd-board-wrap"><canvas id="bd-canvas" class="bd-canvas" onclick="Baduk.tap(event)"></canvas></div>' +
      '<div class="bd-controls">' +
      '<button class="gbtn gb" onclick="Baduk.probHint()" ' + (S.probDone || S.probBusy ? 'disabled title="상대 차례예요"' : '') + '>💡 힌트</button>' +
      '<button class="gbtn go" onclick="Baduk.loadProblem()">🔄 이 문제 처음부터</button>' +
      (S.probDone ? (S.probStage + 1 < PROBLEMS.length
        ? '<button class="gbtn gpk" onclick="Baduk.startProbStage(' + (S.probStage + 1) + ')">다음 단계 ▶</button>'
        : '<button class="gbtn gpk" onclick="Baduk.goSetupAi()">급수 대전 도전! 🤖</button>') : '') +
      '</div></div>';
  }
  function speakProb() {
    var p = PROBLEMS[S.probStage].problems[S.probIdx];
    if (App.speak) App.speak(S.probMsg || p.say);
  }
  function probHint() {
    var p = PROBLEMS[S.probStage].problems[S.probIdx];
    if (S.probDone || S.probBusy) return; /* 상대 응수 중에는 내 다음 수가 아직 없다 */
    S.hint = p.seq[S.probStep];
    S.probMsg = '💡 ' + p.hint;
    U.beep('ok');
    render();
  }
  function problemTap(x, y) {
    if (S.probDone || S.probBusy) return;
    var st = PROBLEMS[S.probStage], p = st.problems[S.probIdx], state = S.probState;
    if (state.board[idx(state.size, x, y)] !== EMPTY) { probWrong('거긴 이미 돌이 있어요. 빈 곳을 눌러 봐요!'); return; }
    var want = p.seq[S.probStep];
    var ok = (want[0] === x && want[1] === y) ||
      (S.probStep === 0 && (p.alts || []).some(function (a) { return a[0] === x && a[1] === y; }));
    if (!ok) {
      S.probWrong++;
      if (S.probWrong >= 2) { S.hint = want; probWrong('아쉬워요! 💡 ' + p.hint + ' 반짝이는 곳을 봐요.'); }
      else probWrong('아쉬워요! 설명을 다시 읽고 눌러 봐요. 💡 힌트도 있어요.');
      return;
    }
    var r = play(state, BLACK, x, y);
    if (!r.state) { probWrong('거긴 놓을 수 없어요. 다른 곳을 눌러 봐요!'); return; }
    S.probState = r.state;
    animCell = idx(state.size, x, y); animStart = Date.now();
    S.hint = null;
    stoneSound(r.captured.length > 0);
    if (S.probStep + 1 >= p.seq.length) { problemSolved(); return; }
    /* 상대(백) 응수 */
    S.probBusy = true;
    S.probMsg = '좋은 수예요! 상대가 어떻게 둘까요? 👀';
    render();
    setTimeout(function () {
      if (S.view !== 'problem') { S.probBusy = false; return; }
      var om = p.seq[S.probStep + 1];
      var or = play(S.probState, WHITE, om[0], om[1]);
      if (or.state) {
        S.probState = or.state;
        animCell = idx(S.probState.size, om[0], om[1]); animStart = Date.now();
        stoneSound(or.captured.length > 0);
      }
      S.probStep += 2;
      S.probBusy = false;
      S.probMsg = '상대가 뒀어요! 다음 수를 눌러 봐요 ⚫';
      render();
    }, 750);
  }
  function probWrong(msg) { U.beep('ng'); S.probMsg = msg; render(); }
  function problemSolved() {
    var st = PROBLEMS[S.probStage], p = st.problems[S.probIdx];
    U.beep('ok');
    if (S.probIdx + 1 < st.problems.length) {
      S.probMsg = p.praise;
      SD.badukProbAt[st.id] = S.probIdx + 1;
      save();
      S.probBusy = true;
      render();
      setTimeout(function () {
        if (S.view !== 'problem') { S.probBusy = false; return; }
        S.probIdx++; S.probBusy = false;
        loadProblem();
      }, 1400);
    } else {
      S.probDone = true;
      var stars = S.probWrong === 0 ? 3 : S.probWrong <= 3 ? 2 : 1;
      var first = !SD.badukProb[st.id];
      if (stars > (SD.badukProb[st.id] || 0)) SD.badukProb[st.id] = stars;
      SD.badukProbAt[st.id] = 0;
      save();
      S.probMsg = p.praise + ' ' + '⭐'.repeat(stars) + ' ' + st.title + ' 완료!';
      render();
      if (window.Mission) window.Mission.add('baduk');
      if (first) App.earnReward(st.em, st.title + ' 단계를 다 풀었어요!');
      else App.showTip(st.em, st.title + ' 복습 완료! 잘했어요');
    }
  }

  /* ── 대국 ──────────────────────────────────────── */
  function startAi(force) {
    if (!force && savedGame()) {
      App.Resume.confirmNew({
        emoji: '⚫⚪', summary: '저장된 대국이 사라지고 새 대결을 시작해요.',
        onConfirm: function () { startAi(true); }
      });
      return;
    }
    S.mode = 'ai'; SD.badukLevel = S.level; save();
    newGame(S.size, S.handicap);
  }
  function startDuo(force) {
    if (!force && savedGame()) {
      App.Resume.confirmNew({
        emoji: '⚫⚪', summary: '저장된 대국이 사라지고 새 대국을 시작해요.',
        onConfirm: function () { startDuo(true); }
      });
      return;
    }
    S.mode = 'duo'; newGame(S.duoSize, S.duoHandicap);
  }
  /* 대국 화면 안 새로 하기: 같은 설정으로 처음부터 */
  function restartGame() {
    App.Resume.confirmNew({
      emoji: '⚫⚪', summary: '지금 대국은 사라지고 같은 설정으로 처음부터 둬요.',
      onConfirm: function () {
        App.Resume.clear('baduk');
        if (S.mode === 'ai') startAi(true); else startDuo(true);
      }
    });
  }
  function newGame(size, handicap) {
    stopAi();
    App.Resume.clear('baduk'); /* 새 판 시작 → 예전 저장 판은 지운다 */
    S.game = createGame(size, { handicap: handicap });
    S.undoStack = []; S.over = false; S.result = null; S.hint = null; S.preview = null;
    S.deadPhase = false; S.deadSet = {}; S.finalDead = {};
    S.confirmAction = ''; S.showTerritory = false; S.view = 'play';
    S.msg = handicap >= 2 ? '접바둑 ' + handicap + '점! 백부터 둬요.' : '흑부터 둬요. 집을 많이 만들어 봐요!';
    render();
    maybeAi();
  }
  function deadGuideText() {
    return '집 안에 갇힌 돌은 죽은 돌이에요. ✕ 표시된 돌이 맞는지 보고, 틀리면 그 돌을 눌러서 바꿔요.';
  }
  function deadPreviewText() {
    var dead = Object.keys(S.deadSet).filter(function (k) { return S.deadSet[k]; }).map(Number);
    var r = scoreWithDead(S.game, dead);
    return '죽은 돌 ' + dead.length + '개 · 지금 세면 ⚫ 흑 ' + r.black + '집 · ⚪ 백 ' + r.white + '집';
  }
  function playHtml() {
    var g = S.game, nm = names();
    var turnTxt = S.deadPhase ? '✕ 죽은 돌 고르기'
      : S.over ? '대국이 끝났어요' : (isAiTurn() ? '🤖 상대가 생각 중…' : nm[g.turn] + ' 차례!');
    var hintOk = S.mode === 'duo' || LEVELS[S.level].hint;
    /* AI가 먼저 둔 한 수만 있으면 무르면 AI가 바로 다시 둬서 무르기가 안 된다 */
    var canUndo = S.undoStack.length > 0 && !S.busy &&
      !(S.mode === 'ai' && S.game.turn === S.myColor && S.undoStack.length < 2);
    var moveList = g.moves.map(function (m, i) {
      return (i + 1) + '.' + (m.color === BLACK ? '⚫' : '⚪') + (m.pass ? '패스' : m.resign ? '기권' : coordName(g.size, m.x, m.y));
    });
    var moves = (moveList.length > 12 ? '… ' : '') + moveList.slice(-12).join('  ');
    return '<div class="bd-play' + (S.deadPhase ? ' bd-dead' : '') + '">' +
      '<div class="bd-status">' +
      '<span class="bd-player' + (!S.over && g.turn === BLACK ? ' turn' : '') + '"><i class="bd-stone-b sm"></i><span class="bd-pname">' + esc(nm[1]) + '</span><b>잡음 ' + g.captures[1] + '</b></span>' +
      '<span class="bd-turn">' + esc(turnTxt) + '</span>' +
      '<span class="bd-player' + (!S.over && g.turn === WHITE ? ' turn' : '') + '"><i class="bd-stone-w sm"></i><span class="bd-pname">' + esc(nm[2]) + '</span><b>잡음 ' + g.captures[2] + '</b></span></div>' +
      (S.deadPhase
        ? '<div class="bd-say bd-dead-guide"><span>' + esc(S.deadMsg || deadGuideText()) + '<br><b>' + esc(deadPreviewText()) + '</b></span>' +
          '<button class="bd-say-btn" onclick="Baduk.speakDead()" aria-label="설명 듣기">🔊</button></div>'
        : '<div class="bd-msg" id="bd-msg">' + esc(S.msg || '') + '</div>') +
      '<div class="bd-board-wrap"><canvas id="bd-canvas" class="bd-canvas" onclick="Baduk.tap(event)"></canvas>' +
      (S.result ? resultHtml() : '') + '</div>' +
      '<div class="bd-controls">' +
      (S.deadPhase
        ? '<button class="gbtn gpk" onclick="Baduk.confirmDead()">🧮 이대로 집 세기</button>' +
          '<button class="gbtn gb" onclick="Baduk.resumeGame()">↩ 다시 두기</button>' +
          '<button class="gbtn go" onclick="Baduk.restartGame()">↻ 새로 하기</button>'
        : S.over
        ? '<button class="gbtn gpk" onclick="Baduk.rematch()">🔄 한 판 더</button>' +
          '<button class="gbtn gyd" onclick="Baduk.startReplay()">🔁 복기하기</button>' +
          '<button class="gbtn gb" onclick="Baduk.open()">메뉴</button>'
        : '<button class="gbtn gb" onclick="Baduk.undo()" ' + (canUndo ? '' : 'disabled title="아직 무를 수가 없어요"') + '>↩ 무르기' + (canUndo ? '' : ' (아직 없어요)') + '</button>' +
          (hintOk
            ? '<button class="gbtn gyd" onclick="Baduk.showHint()" ' + (S.busy ? 'disabled title="상대가 생각 중이에요"' : '') + '>💡 힌트</button>'
            : '<button class="gbtn gyd" disabled title="힌트는 15급까지예요">💡 힌트 (15급까지)</button>') +
          '<button class="gbtn gg" onclick="Baduk.doPass()" ' + (S.busy ? 'disabled title="상대가 생각 중이에요"' : '') + '>✋ 패스</button>' +
          '<button class="gbtn go" onclick="Baduk.countScore()" ' + (S.busy ? 'disabled title="상대가 생각 중이에요"' : '') + '>🧮 집 세기</button>' +
          '<button class="gbtn gr" onclick="Baduk.doResign()" ' + (S.busy ? 'disabled title="상대가 생각 중이에요"' : '') + '>' + (S.confirmAction === 'resign' ? '정말 기권?' : '🏳 기권') + '</button>' +
          '<button class="gbtn go" onclick="Baduk.restartGame()">↻ 새로 하기</button>') +
      '</div>' +
      (!S.over || S.deadPhase ? '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>' : '') +
      '<div class="bd-moves" id="bd-moves">' + (moves || '아직 둔 수가 없어요') + '</div></div>';
  }
  function resultHtml() {
    var r = S.result, nm = names();
    var title, sub;
    if (r.resigned) {
      title = nm[opp(r.resigned)] + ' 승리!';
      sub = nm[r.resigned] + '이(가) 기권했어요. 다음 판엔 더 잘할 수 있어요!';
    } else {
      title = nm[r.winner] + ' 승리! 🎉';
      sub = '⚫ 흑 집 ' + r.blackTerritory + ' + 잡은 돌 ' + r.blackCaptures +
        (r.deadWhite ? ' (죽은 백 ' + r.deadWhite + '개 포함)' : '') + ' = ' + r.black + '집<br>' +
        '⚪ 백 집 ' + r.whiteTerritory + ' + 잡은 돌 ' + r.whiteCaptures +
        (r.deadBlack ? ' (죽은 흑 ' + r.deadBlack + '개 포함)' : '') + ' + 덤 ' + r.komi + ' = ' + r.white + '집<br>' +
        Math.abs(r.diff).toFixed(1).replace('.0', '') + '집 차이로 이겼어요!';
    }
    return '<div class="bd-result"><div class="bd-result-card"><div class="bd-result-t">' + esc(title) + '</div>' +
      '<div class="bd-result-s">' + sub + '</div><div class="bd-result-praise">둘 다 최고예요! 👏</div>' +
      '<button class="gbtn gyd bd-result-replay" onclick="Baduk.startReplay()">🔁 처음부터 복기하기</button></div></div>';
  }
  function rematch() { if (S.mode === 'ai') startAi(); else startDuo(); }
  function refreshPlay() { render(); var mv = $('bd-moves'); if (mv) mv.scrollLeft = mv.scrollWidth; }

  function applyMove(color, x, y) {
    var r = play(S.game, color, x, y);
    if (!r.state) return r;
    S.undoStack.push(S.game);
    S.game = r.state; S.hint = null; S.preview = null; S.confirmAction = ''; S.showTerritory = false;
    animCell = idx(S.game.size, x, y); animStart = Date.now();
    stoneSound(r.captured.length > 0);
    if (r.captured.length) S.msg = names()[color] + '이(가) 돌 ' + r.captured.length + '개를 잡았어요! 🎯';
    else S.msg = atariWarning() || '';
    persistGame();
    return r;
  }
  function atariWarning() {
    if (S.mode !== 'ai' || S.game.turn !== S.myColor) return '';
    var g = S.game, seen = {}, danger = 0;
    for (var i = 0; i < g.size * g.size; i++) {
      if (g.board[i] === S.myColor && !seen[i]) {
        var grp = groupOf(g.board, g.size, i);
        grp.stones.forEach(function (s) { seen[s] = true; });
        if (grp.liberties.length === 1) danger += grp.stones.length;
      }
    }
    return danger ? '⚠️ 내 돌 ' + danger + '개가 위험해요(단수)! 살리거나 잡아 봐요.' : '';
  }
  function playTap(x, y) {
    var g = S.game;
    if (S.deadPhase) {
      var di = idx(g.size, x, y);
      if (g.board[di] === EMPTY) { S.deadMsg = '빈 곳이에요. 죽은 돌이라고 생각하는 돌을 눌러 봐요!'; refreshPlay(); return; }
      S.deadMsg = '';
      var grp = groupOf(g.board, g.size, di);
      var turnOn = !S.deadSet[di];
      grp.stones.forEach(function (s) { S.deadSet[s] = turnOn; });
      stoneSound(false); U.beep('ok');
      persistGame();
      refreshPlay();
      return;
    }
    if (S.over || S.busy || isAiTurn()) return;
    if (g.board[idx(g.size, x, y)] !== EMPTY) { S.msg = '거긴 이미 돌이 있어요.'; refreshPlay(); return; }
    /* 13·19줄은 오터치 방지: 한 번 누르면 미리보기, 같은 곳을 또 누르면 착수 */
    if (g.size >= 13 && !(S.preview && S.preview[0] === x && S.preview[1] === y)) {
      S.preview = [x, y]; S.msg = coordName(g.size, x, y) + ' — 한 번 더 누르면 놓아요.'; refreshPlay(); return;
    }
    var r = applyMove(g.turn, x, y);
    if (!r.state) {
      S.msg = r.error === 'suicide' ? '거긴 숨구멍이 없어서 놓을 수 없어요(자살수)!'
        : r.error === 'ko' ? '패! 바로 되잡을 수는 없어요. 다른 곳에 먼저 둬 봐요.'
        : '거긴 놓을 수 없어요.';
      U.beep('ng'); refreshPlay(); return;
    }
    refreshPlay();
    maybeAi();
  }
  function maybeAi() {
    if (!isAiTurn()) return;
    S.busy = true; refreshPlay();
    aiTimer = setTimeout(function () {
      aiTimer = null;
      if (S.view !== 'play' || S.over) { S.busy = false; return; }
      var lv = LEVELS[S.level], g = S.game;
      var mv = chooseMove(g, g.turn, lv);
      S.busy = false;
      if (!mv) { doPass(true); return; }
      applyMove(g.turn, mv.x, mv.y);
      if (!S.msg) S.msg = lv.em + ' 상대가 ' + coordName(g.size, mv.x, mv.y) + '에 뒀어요.';
      refreshPlay();
    }, 450 + Math.random() * 500);
  }
  function doPass(fromAi) {
    if (S.over || (S.busy && !fromAi) || (isAiTurn() && !fromAi)) return;
    var color = S.game.turn;
    var r = pass(S.game, color);
    if (!r.state) return;
    S.undoStack.push(S.game);
    S.game = r.state; S.hint = null; S.preview = null; S.confirmAction = ''; S.showTerritory = false;
    S.msg = names()[color] + ' 패스! ' + (S.game.over ? '둘 다 패스했어요. 죽은 돌을 골라요.' : '상대 차례예요.');
    stoneSound(false);
    persistGame();
    if (S.game.over) enterDeadPhase();
    else { refreshPlay(); maybeAi(); }
  }
  function doResign() {
    if (S.over || S.busy || isAiTurn()) return;
    if (S.confirmAction !== 'resign') { S.confirmAction = 'resign'; S.msg = names()[S.game.turn] + '이(가) 정말 기권할까요? 한 번 더 누르면 끝나요.'; refreshPlay(); return; }
    S.game = resign(S.game, S.game.turn);
    finishGame();
  }
  function undo() {
    if (S.busy || S.deadPhase || !S.undoStack.length) return;
    if (S.mode === 'ai' && S.game.turn === S.myColor && S.undoStack.length < 2) return;
    stopAi();
    S.game = S.undoStack.pop();
    if (S.mode === 'ai' && S.game.turn !== S.myColor && S.undoStack.length) S.game = S.undoStack.pop();
    S.over = false; S.result = null; S.hint = null; S.preview = null; S.confirmAction = ''; S.showTerritory = false;
    S.msg = '무르기! 다시 생각해 봐요.';
    if (S.game.moveNo === 0) App.Resume.clear('baduk'); else persistGame();
    refreshPlay();
    maybeAi();
  }
  function showHint() {
    if (S.over || S.busy || isAiTurn()) return;
    S.confirmAction = ''; S.preview = null;
    var base = LEVELS[LEVELS.length - 1]; /* 힌트는 가장 강한 수읽기로 */
    var lv = { kyu: base.kyu, blunder: 0, topN: 1, reply: 1, noise: 0, look: base.look, check: base.check, deep: true };
    var mv = chooseMove(S.game, S.game.turn, lv, function () { return 0.99; });
    if (!mv) { S.msg = '💡 둘 곳이 마땅치 않아요. 패스해도 좋아요!'; }
    else { S.hint = [mv.x, mv.y]; S.msg = '💡 반짝이는 곳(' + coordName(S.game.size, mv.x, mv.y) + ')에 둬 봐요!'; }
    U.beep('ok'); refreshPlay();
  }
  function countScore() {
    if (S.over || S.busy) return;
    S.confirmAction = '';
    var r = scoreWithDead(S.game, proposeDead(S.game.board, S.game.size));
    S.showTerritory = !S.showTerritory;
    S.msg = '🧮 지금 세면 ⚫ 흑 ' + r.black + '집 · ⚪ 백 ' + r.white + '집 (덤 ' + r.komi + ' 포함)' +
      (S.showTerritory ? ' · 색 점이 집이에요. 둘 다 패스하면 죽은 돌을 골라서 세어요!' : '');
    refreshPlay();
  }
  /* 양쪽 패스 → 바로 계가하지 않고 죽은 돌 고르기 단계로 */
  function enterDeadPhase() {
    S.over = true; S.deadPhase = true; stopAi();
    S.deadSet = {}; S.deadMsg = ''; S.confirmAction = '';
    proposeDead(S.game.board, S.game.size).forEach(function (i) { S.deadSet[i] = true; });
    S.showTerritory = false; S.hint = null; S.preview = null;
    persistGame();
    refreshPlay();
    if (App.speak) App.speak(deadGuideText());
  }
  function speakDead() { if (App.speak) App.speak(deadGuideText()); }
  function confirmDead() {
    if (!S.deadPhase) return;
    var dead = Object.keys(S.deadSet).filter(function (k) { return S.deadSet[k]; }).map(Number);
    S.finalDead = {};
    dead.forEach(function (i) { S.finalDead[i] = true; });
    S.deadPhase = false;
    finishGame(scoreWithDead(S.game, dead));
  }
  function resumeGame() {
    if (!S.deadPhase) return;
    S.deadPhase = false; S.deadSet = {}; S.deadMsg = ''; S.over = false; S.result = null;
    /* 두 번의 패스 전으로 되돌려 다시 둔다 */
    if (S.undoStack.length >= 2) { S.undoStack.pop(); S.game = S.undoStack.pop(); }
    else { S.game = clone(S.game); S.game.over = false; S.game.passes = 0; }
    S.msg = '다시 둬요! ' + names()[S.game.turn] + ' 차례예요.';
    persistGame();
    refreshPlay();
    maybeAi();
  }
  function finishGame(result) {
    S.over = true; stopAi();
    App.Resume.clear('baduk'); /* 끝난 판은 이어하기라고 묻지 않는다 */
    var g = S.game;
    S.result = result || score(g);
    S.result.resigned = g.resigned;
    if (g.resigned) S.result.winner = opp(g.resigned);
    S.showTerritory = !g.resigned;
    var nm = names();
    S.msg = nm[S.result.winner] + ' 승리! 수고했어요 👏';
    refreshPlay();
    if (U.doConfetti) U.doConfetti();
    U.beep('win');
    if (window.Mission) window.Mission.add('baduk');
    if (S.mode === 'ai') {
      SD.badukGames++;
      if (S.result.winner === S.myColor) {
        SD.badukAiWins++;
        var kyu = LEVELS[S.level].kyu, first = !SD.badukWins[kyu];
        SD.badukWins[kyu] = (SD.badukWins[kyu] || 0) + 1;
        save();
        App.earnReward('🏆', kyu + '급 ' + LEVELS[S.level].name + '을(를) 이겼어요!' + (first && S.level + 1 < LEVELS.length ? ' 다음은 ' + LEVELS[S.level + 1].kyu + '급 도전!' : ''));
      } else {
        save();
        App.showTip('💪', '아쉬워요! 힌트를 쓰거나 접바둑으로 다시 도전해 봐요.');
      }
    } else {
      SD.badukDuo++; save();
      App.earnReward('🤝', '둘이 바둑 한 판 완료! 둘 다 최고예요');
    }
  }

  /* ── 🔁 대국 복기 ────────────────────────────────
     수순을 처음부터 다시 두어 수마다의 판을 미리 만든다. 접바둑 돌은
     0수 화면에 보이고, 패스·기권도 한 수로 표시한다. 복기 중에는
     바둑판을 눌러도 착수되지 않는다(tap이 replay를 처리하지 않음). */
  function buildReplay(moves, size, handicap) {
    var g = createGame(size, { handicap: handicap || 0 });
    var states = [g], list = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], r;
      if (m.pass) r = pass(g, m.color);
      else if (m.resign) { g = resign(g, m.color); g.lastMove = -1; r = { state: g }; }
      else r = play(g, m.color, m.x, m.y);
      if (!r.state) break; /* 깨진 수순이면 여기까지만 복기 */
      g = r.state;
      list.push({ color: m.color, x: m.x, y: m.y, pass: !!m.pass, resign: !!m.resign,
        captured: r.captured ? r.captured.length : 0 });
      states.push(g);
    }
    return { moves: list, states: states };
  }
  function startReplay() {
    if (!S.game || !S.game.moves.length) { App.showTip('🔁', '복기할 수순이 없어요.'); return; }
    stopAi();
    var built = buildReplay(S.game.moves, S.game.size, S.game.handicap);
    S.replay = { moves: built.moves, states: built.states, idx: 0, size: S.game.size,
      handicap: S.game.handicap, names: names(), returnTo: 'play',
      finalDead: S.finalDead || {}, result: S.result };
    S.hint = null; S.preview = null; S.view = 'replay';
    render();
  }
  function startSavedReplay() {
    var d = savedGame();
    if (!d || !d.moves.length) { App.showTip('🔁', '복기할 저장된 대국이 없어요.'); return; }
    stopAi();
    var built = buildReplay(d.moves, d.size, d.handicap || 0);
    var dead = {};
    if (d.deadPhase) (d.dead || []).forEach(function (i) { dead[i] = true; });
    S.replay = { moves: built.moves, states: built.states, idx: 0, size: d.size,
      handicap: d.handicap || 0,
      names: namesFor(d.mode, d.level, d.myColor === WHITE ? WHITE : BLACK,
        Array.isArray(d.duoChars) && d.duoChars.length === 2 ? d.duoChars : [0, 1]),
      returnTo: 'menu', finalDead: dead, result: null };
    S.hint = null; S.preview = null; S.view = 'replay';
    render();
  }
  function replayTo(i) {
    if (!S.replay) return;
    var total = S.replay.moves.length;
    S.replay.idx = Math.max(0, Math.min(total, i));
    var st = S.replay.states[S.replay.idx];
    animCell = st.lastMove; animStart = Date.now();
    stoneSound(false);
    render();
  }
  function replayGo(delta) { if (S.replay) replayTo(S.replay.idx + delta); }
  function exitReplay() {
    var to = S.replay ? S.replay.returnTo : 'menu';
    S.replay = null;
    S.view = to;
    render();
  }
  function replayHtml() {
    var rp = S.replay, st = rp.states[rp.idx], total = rp.moves.length, nm = rp.names;
    var last = rp.idx > 0 ? rp.moves[rp.idx - 1] : null;
    var desc = !last
      ? (rp.handicap >= 2 ? '접바둑 ' + rp.handicap + '점부터 시작해요.' : '빈 바둑판이에요.') + ' ▶ 다음을 눌러 한 수씩 봐요!'
      : rp.idx + '수 · ' + nm[last.color] + (last.pass ? ' 패스했어요 ✋'
        : last.resign ? ' 기권했어요 🏳'
        : ' ' + coordName(rp.size, last.x, last.y) + '에 뒀어요' +
          (last.captured ? ' · 돌 ' + last.captured + '개 잡았어요 🎯' : ''));
    var nextTxt = rp.idx < total
      ? '다음은 ' + nm[rp.moves[rp.idx].color] + ' 차례예요'
      : '마지막 수까지 봤어요 🎉';
    var from = Math.max(0, Math.min(rp.idx - 5, total - 11));
    var list = rp.moves.slice(from, from + 11).map(function (m, k) {
      var n = from + k + 1;
      var t = n + '.' + (m.color === BLACK ? '⚫' : '⚪') +
        (m.pass ? '패스' : m.resign ? '기권' : coordName(rp.size, m.x, m.y));
      return n === rp.idx ? '【' + t + '】' : t;
    }).join('  ');
    var turnColor = rp.idx < total ? rp.moves[rp.idx].color : 0;
    return '<div class="bd-play bd-replay">' +
      '<div class="bd-status">' +
      '<span class="bd-player' + (turnColor === BLACK ? ' turn' : '') + '"><i class="bd-stone-b sm"></i><span class="bd-pname">' + esc(nm[1]) + '</span><b>잡음 ' + st.captures[1] + '</b></span>' +
      '<span class="bd-turn">🔁 ' + rp.idx + ' / ' + total + '수</span>' +
      '<span class="bd-player' + (turnColor === WHITE ? ' turn' : '') + '"><i class="bd-stone-w sm"></i><span class="bd-pname">' + esc(nm[2]) + '</span><b>잡음 ' + st.captures[2] + '</b></span></div>' +
      '<div class="bd-msg">' + esc(desc) + '<br>' + esc(nextTxt) + ' · 복기 중에는 돌을 놓을 수 없어요</div>' +
      '<div class="bd-board-wrap"><canvas id="bd-canvas" class="bd-canvas" onclick="Baduk.tap(event)"></canvas></div>' +
      '<div class="bd-controls bd-replay-controls">' +
      '<button class="gbtn gb" onclick="Baduk.replayTo(0)" ' + (rp.idx === 0 ? 'disabled title="이미 처음이에요"' : '') + '>⏮ 처음</button>' +
      '<button class="gbtn gb" onclick="Baduk.replayGo(-1)" ' + (rp.idx === 0 ? 'disabled title="이미 처음이에요"' : '') + '>◀ 이전</button>' +
      '<button class="gbtn gpk" onclick="Baduk.replayGo(1)" ' + (rp.idx >= total ? 'disabled title="이미 마지막 수예요"' : '') + '>다음 ▶</button>' +
      '<button class="gbtn gb" onclick="Baduk.replayTo(' + total + ')" ' + (rp.idx >= total ? 'disabled title="이미 마지막 수예요"' : '') + '>끝 ⏭</button>' +
      '<button class="gbtn go" onclick="Baduk.exitReplay()">' + (rp.returnTo === 'play' ? '↩ 결과로' : '↩ 메뉴로') + '</button>' +
      '</div>' +
      '<div class="bd-moves">' + (from > 0 ? '… ' : '') + esc(list) + (from + 11 < total ? ' …' : '') + '</div></div>';
  }

  /* ── 바둑판 그리기 ─────────────────────────────── */
  function currentBoard() {
    if (S.view === 'lesson') return S.lessonState;
    if (S.view === 'problem') return S.probState;
    if (S.view === 'replay' && S.replay) return S.replay.states[S.replay.idx];
    return S.game;
  }
  function drawBoard() {
    var cv = $('bd-canvas'), st = currentBoard();
    if (!cv || !st) return;
    var size = st.size;
    var wrap = cv.parentElement;
    var availW = Math.min(wrap.clientWidth || 360, 540);
    var px = Math.max(250, availW);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = px * dpr; cv.height = px * dpr;
    cv.style.width = px + 'px'; cv.style.height = px + 'px';
    var ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    var pad = px / (size + 1), cell = (px - pad * 2) / (size - 1);
    cv._geom = { pad: pad, cell: cell, px: px };
    var grad = ctx.createLinearGradient(0, 0, px, px);
    grad.addColorStop(0, '#f3cf8e'); grad.addColorStop(1, '#e0aa5e');
    ctx.fillStyle = grad;
    roundRect(ctx, 0, 0, px, px, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,10,.75)'; ctx.lineWidth = 1;
    for (var i = 0; i < size; i++) {
      var p = pad + i * cell;
      ctx.beginPath(); ctx.moveTo(pad, p); ctx.lineTo(px - pad, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, pad); ctx.lineTo(p, px - pad); ctx.stroke();
    }
    /* 화점 */
    var hoshi = size === 9 ? [2, 4, 6] : size === 13 ? [3, 6, 9] : size === 19 ? [3, 9, 15] : [];
    ctx.fillStyle = 'rgba(90,55,10,.9)';
    hoshi.forEach(function (hx) { hoshi.forEach(function (hy) {
      ctx.beginPath(); ctx.arc(pad + hx * cell, pad + hy * cell, Math.max(2, cell * 0.09), 0, 7); ctx.fill();
    }); });
    /* 좌표 */
    if (size >= 9) {
      ctx.fillStyle = 'rgba(90,55,10,.65)';
      ctx.font = Math.max(8, cell * 0.34) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var c = 0; c < size; c++) {
        ctx.fillText('ABCDEFGHJKLMNOPQRSTUVWXYZ'[c], pad + c * cell, pad * 0.45);
        ctx.fillText(String(size - c), pad * 0.45, pad + c * cell);
      }
    }
    /* 집 표시 (종국 확정 후에는 죽은 돌을 뺀 계가 기준) */
    var replayEnd = S.view === 'replay' && S.replay && S.replay.idx >= S.replay.moves.length;
    if ((S.view === 'play' && S.showTerritory && S.game) || (replayEnd && S.replay.result && S.replay.result.owner)) {
      var sc = S.view === 'replay' ? S.replay.result
        : (S.result && S.result.owner ? S.result : score(S.game));
      for (var t = 0; t < size * size; t++) {
        if (!sc.owner[t] || st.board[t] !== EMPTY) continue;
        var tx = pad + (t % size) * cell, ty = pad + ((t / size) | 0) * cell;
        ctx.fillStyle = sc.owner[t] === BLACK ? 'rgba(20,20,30,.75)' : 'rgba(255,255,255,.9)';
        ctx.fillRect(tx - cell * 0.16, ty - cell * 0.16, cell * 0.32, cell * 0.32);
      }
    }
    /* 레슨 표시점 */
    if (S.view === 'lesson') {
      var task = LESSONS[S.lesson].tasks[S.task];
      (task.mark || []).forEach(function (p) { marker(ctx, pad + p[0] * cell, pad + p[1] * cell, cell, '#e91e63'); });
      Object.keys(S.tapFound).forEach(function (k) {
        var p = k.split(',').map(Number);
        marker(ctx, pad + p[0] * cell, pad + p[1] * cell, cell, '#2e7d32');
      });
    }
    if (S.hint) marker(ctx, pad + S.hint[0] * cell, pad + S.hint[1] * cell, cell, '#e91e63');
    /* 돌 */
    var now = Date.now();
    for (var j = 0; j < size * size; j++) {
      if (st.board[j] === EMPTY) continue;
      var x = pad + (j % size) * cell, y = pad + ((j / size) | 0) * cell;
      var scale = 1;
      if (j === animCell && now - animStart < 200) scale = 0.6 + 0.4 * ((now - animStart) / 200);
      var isDead = (S.view === 'play' && ((S.deadPhase && S.deadSet[j]) || S.finalDead[j])) ||
        (replayEnd && S.replay.finalDead && S.replay.finalDead[j]);
      if (isDead) ctx.globalAlpha = 0.45;
      stone(ctx, x, y, cell * 0.48 * scale, st.board[j]);
      if (isDead) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#e91e63'; ctx.lineWidth = Math.max(2, cell * 0.09); ctx.lineCap = 'round';
        var m = cell * 0.26;
        ctx.beginPath();
        ctx.moveTo(x - m, y - m); ctx.lineTo(x + m, y + m);
        ctx.moveTo(x + m, y - m); ctx.lineTo(x - m, y + m);
        ctx.stroke();
      }
      if (j === st.lastMove) {
        ctx.strokeStyle = st.board[j] === BLACK ? '#ffd93d' : '#e91e63';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, cell * 0.3, 0, 7); ctx.stroke();
      }
    }
    if (S.preview && S.view === 'play') {
      ctx.globalAlpha = 0.55;
      stone(ctx, pad + S.preview[0] * cell, pad + S.preview[1] * cell, cell * 0.48, S.game.turn);
      ctx.globalAlpha = 1;
    }
    if (animCell >= 0 && now - animStart < 200) {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(drawBoard);
    }
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function marker(ctx, x, y, cell, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, cell * 0.34, 0, 7); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, cell * 0.1, 0, 7); ctx.fill();
    ctx.restore();
  }
  function stone(ctx, x, y, r, color) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 2;
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
    if (color === BLACK) { g.addColorStop(0, '#6b7280'); g.addColorStop(0.45, '#23232e'); g.addColorStop(1, '#05050a'); }
    else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f1f1ea'); g.addColorStop(1, '#c9c9bd'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.restore();
  }
  function tap(ev) {
    var cv = $('bd-canvas'), st = currentBoard();
    if (!cv || !st || !cv._geom) return;
    var rect = cv.getBoundingClientRect();
    var px = (ev.clientX - rect.left) * (cv._geom.px / rect.width);
    var py = (ev.clientY - rect.top) * (cv._geom.px / rect.height);
    var x = Math.round((px - cv._geom.pad) / cv._geom.cell);
    var y = Math.round((py - cv._geom.pad) / cv._geom.cell);
    if (!inB(st.size, x, y)) return;
    if (Math.abs(px - (cv._geom.pad + x * cv._geom.cell)) > cv._geom.cell * 0.55) return;
    if (Math.abs(py - (cv._geom.pad + y * cv._geom.cell)) > cv._geom.cell * 0.55) return;
    if (S.view === 'lesson') lessonTap(x, y);
    else if (S.view === 'problem') problemTap(x, y);
    else if (S.view === 'play') playTap(x, y);
  }
  window.addEventListener('resize', function () {
    if (S.view === 'play' || S.view === 'lesson' || S.view === 'problem' || S.view === 'replay') drawBoard();
  });

  App.openBaduk = open;
  App.onLeave.push(stopAi);
  App.Resume.onFlush(persistGame);
  window.Baduk = {
    open: open, back: back,
    goLearn: function () { S.view = 'learn'; render(); },
    goProblems: function () { S.view = 'problems'; render(); },
    startProbStage: startProbStage, loadProblem: loadProblem, probHint: probHint, speakProb: speakProb,
    goSetupAi: function () { S.view = 'setup-ai'; render(); },
    goSetupDuo: function () { S.view = 'setup-duo'; render(); },
    pickLevel: function (i) { S.level = i; S.size = LEVELS[i].size; render(); },
    pickSize: function (v) { S.size = v; render(); },
    pickColor: function (v) { S.myColor = v; render(); },
    pickHandicap: function (v) { S.handicap = v; render(); },
    pickDuoSize: function (v) { S.duoSize = v; render(); },
    pickDuoHandicap: function (v) { S.duoHandicap = v; render(); },
    pickChar: function (side, i) { S.duoChars[side] = i; render(); },
    startLesson: startLesson, lessonHint: lessonHint, lessonPass: lessonPass, speakSay: speakSay,
    startAi: startAi, startDuo: startDuo, rematch: rematch,
    resumeSaved: resumeSaved, askDiscardSaved: askDiscardSaved, restartGame: restartGame,
    tap: tap, undo: undo, showHint: showHint,
    doPass: function () { doPass(false); }, doResign: doResign, countScore: countScore,
    confirmDead: confirmDead, resumeGame: resumeGame, speakDead: speakDead,
    startReplay: startReplay, startSavedReplay: startSavedReplay,
    replayGo: replayGo, replayTo: replayTo, exitReplay: exitReplay,
    _qa: function () {
      return {
        view: S.view, mode: S.mode, level: LEVELS[S.level].kyu, over: S.over, busy: S.busy,
        deadPhase: S.deadPhase,
        deadCount: Object.keys(S.deadSet).filter(function (k) { return S.deadSet[k]; }).length,
        result: S.result ? { winner: S.result.winner, black: S.result.black, white: S.result.white,
          deadBlack: S.result.deadBlack || 0, deadWhite: S.result.deadWhite || 0 } : null,
        moveNo: S.game ? S.game.moveNo : 0, turn: S.game ? S.game.turn : 0,
        captures: S.game ? { black: S.game.captures[1], white: S.game.captures[2] } : null,
        lesson: S.lesson, task: S.task, learnDone: learnDoneCount(),
        probStage: S.probStage, probIdx: S.probIdx, probDone: probDoneCount(),
        probTotal: PROBLEMS.reduce(function (a, st) { return a + st.problems.length; }, 0),
        replay: S.replay ? { idx: S.replay.idx, total: S.replay.moves.length, returnTo: S.replay.returnTo } : null,
        save: { games: SD.badukGames, wins: SD.badukAiWins, duo: SD.badukDuo }
      };
    },
    _tapCell: function (x, y) { if (S.view === 'lesson') lessonTap(x, y); else if (S.view === 'problem') problemTap(x, y); else if (S.view === 'play') playTap(x, y); },
    _engine: Engine, _lessons: LESSONS, _levels: LEVELS, _problems: PROBLEMS
  };
})();
