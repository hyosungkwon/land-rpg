/* kids-app/js/math.js — 🎓 학년별 수학 + 📅 오늘의 15분 수학 (8단계, 2026-12-16)
   예비 초등부터 초등 6학년까지 학년별 단원(2022 개정 교육과정 취지)을
   ① 개념 배우기(카드+따라 풀기 예제) ② 단원 문제 풀기(난이도 3단계)로 나눴다.
   문제는 학년·단원·난이도에 맞는 생성기가 만들고, 틀린 문제는 해설과 함께 다시 푼다.
   오늘의 15분 코스는 개념→문제 12개→틀린 문제 복습→마무리로 자동 구성되며
   중간에 나가도 자동 저장(App.Resume)으로 이어서 할 수 있다.
   진도·별·연속 학습일은 kidsapp4 세이브의 mathStudy 필드에 저장한다(예전 세이브 호환).
   9단계: 📕 오답 노트(틀린 문제 모아 복습, 맞히면 제거) · 📚 학습 기록(부모용) · 모양/규칙/시계 조작형 보강 */
(function () {
  'use strict';

  var App = (typeof window !== 'undefined') ? window.App : null;
  var Util = (typeof window !== 'undefined' && window.Util) ? window.Util : {
    shuffle: function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    randInt: function (n) { return Math.floor(Math.random() * n); },
    beep: function () {}, speak: function () { return false; }
  };
  var speak = Util.speak;
  function mis(ev, n) { if (typeof window !== 'undefined' && window.Mission) window.Mission.add(ev, n || 1); }

  /* ══════════ 문제 생성 도구 ══════════ */
  function ri(n) { return Util.randInt(n); }
  function rr(a, b) { return a + ri(b - a + 1); }           // a~b 정수
  function pick(a) { return a[ri(a.length)]; }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function fracStr(n, d) { var g = gcd(n, d); return (n / g) + '/' + (d / g); }
  function decStr(x) { return String(Math.round(x * 10000) / 10000); }
  function comma(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function rep(em, n) { var s = ''; for (var i = 0; i < n; i++) s += em; return s; }

  /* 숫자 정답의 그럴듯한 오답 만들기 */
  function numWrongs(ans, step) {
    var cands = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 10, ans - 10, ans + (step || 3), ans - (step || 3), ans + 5, ans * 2, Math.floor(ans / 2)];
    var out = [], seen = {};
    seen[ans] = 1;
    Util.shuffle(cands).forEach(function (c) {
      if (out.length < 3 && c >= 0 && !seen[c] && isFinite(c)) { seen[c] = 1; out.push(c); }
    });
    var k = 3;
    while (out.length < 3) { var c2 = ans + k; if (!seen[c2]) { seen[c2] = 1; out.push(c2); } k++; }
    return out;
  }
  function decWrongs(ans) {
    var cands = [ans + 0.1, ans - 0.1, ans + 1, ans - 1, ans + 0.01, ans * 10, ans / 10, ans + 0.2];
    var out = [], seen = {};
    seen[decStr(ans)] = 1;
    Util.shuffle(cands).forEach(function (c) {
      var s = decStr(c);
      if (out.length < 3 && c >= 0 && !seen[s]) { seen[s] = 1; out.push(s); }
    });
    return out;
  }
  /* 문제 객체: {q, visual, ans, choices[4], explain} */
  function mk(q, ans, wrongs, explain, visual) {
    ans = String(ans);
    var seen = {}, list = [ans];
    seen[ans] = 1;
    (wrongs || []).forEach(function (w) {
      w = String(w);
      if (list.length < 4 && !seen[w]) { seen[w] = 1; list.push(w); }
    });
    var num = parseFloat(ans);
    if (list.length < 4 && isFinite(num) && String(num) === ans) {
      numWrongs(num).forEach(function (w) {
        if (list.length < 4 && !seen[String(w)]) { seen[String(w)] = 1; list.push(String(w)); }
      });
    }
    var k = 1;
    while (list.length < 4) { var f = ans + '·' + k; if (!seen[f]) { seen[f] = 1; list.push(f); } k++; }
    return { q: q, visual: visual || '', ans: ans, choices: Util.shuffle(list), explain: explain || '' };
  }

  var SHAPES = [
    { name: '동그라미(원)', em: '⭕', sides: 0, verts: 0 },
    { name: '세모(삼각형)', em: '🔺', sides: 3, verts: 3 },
    { name: '네모(사각형)', em: '🟦', sides: 4, verts: 4 },
    { name: '다섯모(오각형)', em: '⬟', sides: 5, verts: 5 },
    { name: '여섯모(육각형)', em: '⬢', sides: 6, verts: 6 }
  ];
  var FRUITS = ['🍎', '🍓', '🍊', '🍇', '🍌', '🍑', '🍐', '🍒'];
  var ANIMALS = ['🐶', '🐱', '🐰', '🐸', '🐼', '🦊', '🐷', '🐵'];

  /* ══════════ 단원별 문제 생성기 ══════════
     kind: 생성기 종류, opt: 단원별 범위, diff: 0 쉬움 / 1 보통 / 2 어려움 */
  function gen(kind, opt, diff) {
    opt = opt || {};
    var a, b, c, n, i, ans, wrongs;
    switch (kind) {

      case 'count': { /* 수 세기 */
        n = rr(2, [5, 10, 20][diff] || opt.max || 10);
        var em = pick(FRUITS.concat(ANIMALS));
        return mk(em + '가 몇 개일까요?', n, numWrongs(n), '하나씩 짚으며 세면 ' + n + '개예요.', rep(em, n));
      }
      case 'order': { /* 수의 순서 */
        var step = [1, 2, pick([5, 10])][diff];
        var start = rr(1, 30);
        var seq = [start, start + step, start + step * 2, start + step * 3];
        var hole = rr(1, 2);
        ans = seq[hole];
        var shown = seq.map(function (v, j) { return j === hole ? '□' : v; }).join(', ');
        return mk('□에 알맞은 수는?', ans, numWrongs(ans, step), step + '씩 커지는 순서예요. □는 ' + ans + '!', shown);
      }
      case 'compareNum': {
        var max = opt.max || [10, 50, 100][diff];
        a = rr(1, max); b = rr(1, max);
        if (a === b) b = b % max + 1;
        var bigger = Math.random() < 0.5;
        ans = bigger ? Math.max(a, b) : Math.min(a, b);
        return mk('두 수 중 ' + (bigger ? '더 큰' : '더 작은') + ' 수는?', ans,
          [bigger ? Math.min(a, b) : Math.max(a, b)].concat(numWrongs(ans)),
          a + '와(과) ' + b + ' 중 ' + (bigger ? '큰' : '작은') + ' 수는 ' + ans + '예요.', a + '   ' + b);
      }
      case 'makeNum': { /* 모으기·가르기 */
        var target = opt.target || [5, 10, 10][diff];
        a = rr(1, target - 1); ans = target - a;
        if (Math.random() < 0.5) return mk(a + ' + □ = ' + target + '  □는?', ans, numWrongs(ans), a + '에 ' + ans + '를 더하면 ' + target + '이 돼요.', rep('🔵', a) + ' ' + rep('⚪', ans));
        return mk(target + '은(는) ' + a + '와(과) □로 가를 수 있어요. □는?', ans, numWrongs(ans), target + ' = ' + a + ' + ' + ans + ' 예요.', rep('🔵', a) + ' ' + rep('⚪', ans));
      }
      case 'shape': {
        var sh = pick(SHAPES.slice(0, diff === 0 ? 3 : 5));
        if (diff === 0 && Math.random() < 0.7) {
          /* 조작형: 모양이 섞인 그림에서 골라내기·개수 세기 */
          var kinds = Util.shuffle(SHAPES.slice(0, 3));
          var target = kinds[0], grid = [], tCount = 0;
          for (i = 0; i < 9; i++) {
            var cellShape = (i === 0 || Math.random() < 0.4) ? target : kinds[rr(1, 2)];
            if (cellShape === target) tCount++;
            grid.push(cellShape.em);
          }
          var gridText = grid.slice(0, 3).join(' ') + '\n' + grid.slice(3, 6).join(' ') + '\n' + grid.slice(6, 9).join(' ');
          if (Math.random() < 0.5) {
            return mk('그림에서 ' + target.name + ' 모양은 몇 개일까요?', tCount, numWrongs(tCount),
              '하나씩 짚으며 세면 ' + target.name + '은(는) ' + tCount + '개예요.', gridText);
          }
          wrongs = SHAPES.filter(function (x) { return x !== target; }).slice(0, 3).map(function (x) { return x.em; });
          return mk(target.name + ' 모양을 골라요. 그림에도 숨어 있어요!', target.em, wrongs,
            target.em + ' 이 모양이 ' + target.name + '이에요. 그림에서 ' + tCount + '개 찾았나요?', gridText);
        }
        if (diff === 0) {
          wrongs = Util.shuffle(SHAPES.filter(function (s) { return s.name !== sh.name; })).slice(0, 3).map(function (s) { return s.name; });
          return mk('이 모양의 이름은?', sh.name, wrongs, '이 모양은 ' + sh.name + '이에요.', sh.em);
        }
        var askSides = Math.random() < 0.5;
        ans = askSides ? sh.sides : sh.verts;
        return mk(sh.name + '의 ' + (askSides ? '변' : '꼭짓점') + '은 몇 개일까요?', ans, numWrongs(ans),
          sh.name + '은 변 ' + sh.sides + '개, 꼭짓점 ' + sh.verts + '개예요.', sh.em);
      }
      case 'pattern': {
        var ems = Util.shuffle(FRUITS.concat(ANIMALS)).slice(0, 3);
        var pat = diff === 0 ? [ems[0], ems[1]] : diff === 1 ? [ems[0], ems[0], ems[1]] : [ems[0], ems[1], ems[2]];
        var seqE = [];
        for (i = 0; i < 7; i++) seqE.push(pat[i % pat.length]);
        ans = pat[7 % pat.length];
        wrongs = ems.filter(function (e) { return e !== ans; }).concat([pick(FRUITS.concat(ANIMALS).filter(function (e) { return ems.indexOf(e) < 0; }))]);
        return mk('규칙을 찾아 다음에 올 그림을 골라요.', ans, wrongs,
          pat.join(' ') + ' 순서가 반복돼요. 다음은 ' + ans + '!', seqE.join(' ') + ' → □\n규칙: ' + pat.join(' ') + ' 반복');
      }
      case 'compareUnit': { /* 길이·무게 비교 */
        var units = [['길이', 'cm', '더 긴'], ['무게', 'kg', '더 무거운'], ['길이', 'm', '더 긴']];
        var u = pick(units);
        a = rr(3, 90); b = rr(3, 90); if (a === b) b += 7;
        ans = Math.max(a, b) + u[1];
        return mk(u[0] + '가 ' + u[2] + ' 것은?', ans,
          [Math.min(a, b) + u[1], (Math.max(a, b) + 5) + u[1], (Math.max(a, b) - 3) + u[1]],
          '수가 클수록 ' + u[2].replace('더 ', '') + ' 거예요. ' + ans + '가 답!', a + u[1] + '   ' + b + u[1]);
      }
      case 'place': { /* 자리값 */
        var digits = opt.digits || 2;
        var lo = Math.pow(10, digits - 1), hi = Math.pow(10, digits) - 1;
        n = rr(lo, hi);
        var names = ['일', '십', '백', '천', '만'];
        var pos = rr(0, digits - 1);
        ans = Math.floor(n / Math.pow(10, pos)) % 10;
        if (diff === 0 && digits === 2 && Math.random() < 0.5) {
          var tens = Math.floor(n / 10), ones = n % 10;
          return mk(n + '은(는) 10개씩 묶음 몇 개와 낱개 몇 개일까요?',
            tens + '묶음, ' + ones + '개',
            [(tens + 1) + '묶음, ' + ones + '개', tens + '묶음, ' + ((ones + 1) % 10) + '개', ones + '묶음, ' + tens + '개'],
            n + ' = 10이 ' + tens + '개, 1이 ' + ones + '개예요.', String(n));
        }
        return mk(comma(n) + '에서 ' + names[pos] + '의 자리 숫자는?', ans, numWrongs(ans),
          comma(n) + '의 ' + names[pos] + '의 자리 숫자는 ' + ans + '이에요.', comma(n));
      }
      case 'addsub': { /* 덧셈·뺄셈 (opt.level 1~4) */
        var lv = opt.level || 1;
        var sub = Math.random() < 0.45;
        if (lv === 1) { /* 한 자리 */
          if (diff === 0) { a = rr(1, 8); b = rr(1, 9 - a); }
          else { a = rr(4, 9); b = rr(3, 9); }
          if (sub && a < b) { var t1 = a; a = b; b = t1; }
        } else if (lv === 2) { /* 두 자리 ± 한 자리 */
          a = rr(11, diff === 2 ? 89 : 59); b = rr(2, 9);
          if (diff === 0) { /* 받아올림·내림 없음 */
            if (sub) b = rr(1, Math.max(1, a % 10)); else b = rr(1, Math.max(1, 9 - (a % 10)));
          }
        } else if (lv === 3) { /* 두 자리 ± 두 자리 */
          a = rr(15, 89); b = rr(12, 79);
          if (diff === 0) { a = rr(2, 8) * 10 + rr(0, 4); b = rr(1, 4) * 10 + rr(0, 4); }
          if (sub && a < b) { var t2 = a; a = b; b = t2; }
        } else { /* 세 자리 */
          a = rr(120, diff === 2 ? 980 : 690); b = rr(110, 590);
          if (diff === 0) { a = rr(2, 8) * 100 + rr(0, 4) * 10; b = rr(1, 4) * 100 + rr(0, 4) * 10; }
          if (sub && a < b) { var t3 = a; a = b; b = t3; }
        }
        ans = sub ? a - b : a + b;
        return mk(a + (sub ? ' − ' : ' + ') + b + ' = ?', ans, numWrongs(ans),
          a + (sub ? '에서 ' + b + '를 빼면 ' : '에 ' + b + '를 더하면 ') + ans + '이에요.');
      }
      case 'clock': {
        var h = rr(1, 12);
        var mins = opt.mode === 'min5' ? [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] : [0, 30];
        var m = pick(mins.slice(0, diff === 0 ? Math.min(2, mins.length) : mins.length));
        ans = m === 0 ? h + '시 정각' : h + '시 ' + m + '분';
        var longPos = m === 0 ? '12' : String(m / 5);
        wrongs = [(h % 12 + 1) + '시 ' + (m === 0 ? '정각' : m + '분'),
          h + '시 ' + ((m + 30) % 60 === 0 ? '정각' : ((m + 30) % 60) + '분'),
          ((h + 10) % 12 + 1) + '시 ' + (m === 0 ? '30분' : '정각')];
        var clockEm = m === 0 ? '🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛'.match(/./gu)[h - 1]
          : m === 30 ? '🕜🕝🕞🕟🕠🕡🕢🕣🕤🕥🕦🕧'.match(/./gu)[h - 1] : '🕐';
        return mk('긴바늘이 ' + longPos + '을(를) 가리키고, 짧은바늘이 ' + h + ' 근처예요. 몇 시 몇 분일까요?',
          ans, wrongs, '긴바늘은 분, 짧은바늘은 시를 나타내요. ' + ans + '!', clockEm);
      }
      case 'graph': { /* 분류·표·그래프: 그림 개수 세기 */
        var cats = Util.shuffle(ANIMALS).slice(0, 3);
        var counts = cats.map(function () { return rr(2, 4 + diff * 3); });
        var visual = cats.map(function (em, j) { return em + ' ' + rep('●', counts[j]); }).join('\n');
        if (diff === 0 || Math.random() < 0.5) {
          var mi = counts.indexOf(Math.max.apply(null, counts));
          ans = cats[mi];
          return mk('가장 많은 동물은?', ans, cats.filter(function (e) { return e !== ans; }).concat([pick(FRUITS)]),
            '● 개수를 세면 ' + ans + '가 ' + counts[mi] + '개로 가장 많아요.', visual);
        }
        a = counts[0]; b = counts[1];
        ans = Math.abs(a - b);
        return mk(cats[0] + '와(과) ' + cats[1] + '는 몇 개 차이일까요?', ans, numWrongs(ans),
          cats[0] + ' ' + a + '개, ' + cats[1] + ' ' + b + '개라서 ' + ans + '개 차이예요.', visual);
      }
      case 'mulIntro': { /* 몇씩 몇 묶음 */
        a = rr(2, diff === 0 ? 5 : 9); b = rr(2, diff === 2 ? 9 : 5);
        ans = a * b;
        var em2 = pick(FRUITS);
        var groups = [];
        for (i = 0; i < b; i++) groups.push(rep(em2, a));
        return mk(em2 + '가 ' + a + '개씩 ' + b + '묶음 있어요. 모두 몇 개일까요?', ans, numWrongs(ans, a),
          a + '씩 ' + b + '묶음은 ' + a + '×' + b + ' = ' + ans + '개예요.', groups.join('  '));
      }
      case 'gugu': {
        a = rr(2, diff === 0 ? 5 : 9); b = rr(2, diff === 2 ? 9 : 6);
        ans = a * b;
        return mk(a + ' × ' + b + ' = ?', ans, [ans + a, ans - a, ans + b, ans + 1].filter(function (x) { return x > 0; }),
          a + '단 구구단! ' + a + '×' + b + ' = ' + ans + '이에요.');
      }
      case 'mul': { /* opt.level: 1 두자리×한자리, 2 두자리×두자리, 3 세자리×두자리 */
        var mlv = opt.level || 1;
        if (mlv === 1) { a = rr(12, diff === 2 ? 98 : 59); b = rr(2, 9); }
        else if (mlv === 2) { a = rr(12, diff === 2 ? 89 : 49); b = rr(12, diff === 0 ? 29 : 79); }
        else { a = rr(120, 890); b = rr(12, diff === 0 ? 29 : 69); }
        ans = a * b;
        return mk(a + ' × ' + b + ' = ?', ans, [ans + a, ans - b, ans + 10, ans - 10].filter(function (x) { return x > 0; }),
          '자리별로 나누어 곱하면 ' + comma(ans) + '이에요.');
      }
      case 'div': { /* opt.level: 1 구구 나눗셈, 2 두자리÷한자리, 3 세자리÷두자리 */
        var dlv = opt.level || 1, q;
        if (dlv === 1) { b = rr(2, 9); q = rr(2, 9); }
        else if (dlv === 2) { b = rr(2, 9); q = rr(11, diff === 2 ? 48 : 29); }
        else { b = rr(12, diff === 0 ? 29 : 68); q = rr(11, 39); }
        a = b * q; ans = q;
        return mk(a + ' ÷ ' + b + ' = ?', ans, numWrongs(ans),
          b + '×' + q + ' = ' + a + '이므로 ' + a + '÷' + b + ' = ' + q + '예요.');
      }
      case 'length': { /* cm·m 변환과 길이 계산 */
        if (Math.random() < 0.5) {
          a = rr(1, 9); b = pick([0, 10, 25, 50, 75]);
          ans = a * 100 + b;
          return mk(a + 'm ' + (b ? b + 'cm' : '') + '는 몇 cm일까요?', ans, numWrongs(ans, 50),
            '1m = 100cm예요. ' + a + 'm는 ' + (a * 100) + 'cm' + (b ? ', 여기에 ' + b + 'cm를 더해요.' : '예요.'));
        }
        a = rr(15, 90); b = rr(10, 80);
        var lsub = Math.random() < 0.5;
        if (lsub && a < b) { var t4 = a; a = b; b = t4; }
        ans = lsub ? a - b : a + b;
        return mk('리본이 ' + a + 'cm와 ' + b + 'cm 있어요. ' + (lsub ? '길이 차이는' : '이어 붙이면 모두') + ' 몇 cm일까요?',
          ans, numWrongs(ans), a + (lsub ? ' − ' : ' + ') + b + ' = ' + ans + 'cm예요.');
      }
      case 'timeCalc': {
        if (diff === 0 || Math.random() < 0.4) {
          a = pick([1, 2, 3]); ans = a * 60;
          return mk(a + '시간은 몇 분일까요?', ans, [ans + 10, ans - 10, a * 100, ans + 30],
            '1시간 = 60분이므로 ' + a + '시간 = ' + ans + '분이에요.');
        }
        var hh = rr(1, 10), mm = pick([0, 10, 20, 30, 40]);
        var add = pick([10, 20, 30, 40, 50]);
        var tot = hh * 60 + mm + add;
        ans = Math.floor(tot / 60) + '시 ' + (tot % 60 === 0 ? '정각' : (tot % 60) + '분');
        wrongs = [hh + '시 ' + ((mm + add) % 60) + '분', (Math.floor(tot / 60) + 1) + '시 ' + (tot % 60) + '분', hh + '시 정각'];
        return mk(hh + '시 ' + (mm === 0 ? '정각' : mm + '분') + '에서 ' + add + '분이 지나면 몇 시 몇 분일까요?',
          ans, wrongs, mm + '분에 ' + add + '분을 더하면 ' + ans + '이에요.', '⏰');
      }
      case 'fracIntro': {
        var d = rr(2, diff === 2 ? 9 : 6);
        if (Math.random() < 0.5) {
          n = rr(1, d - 1);
          ans = n + '/' + d;
          return mk('전체를 똑같이 ' + d + '로 나눈 것 중 ' + n + '만큼을 분수로 쓰면?', ans,
            [d + '/' + n, (n + 1) + '/' + d, n + '/' + (d + 1)],
            d + '분의 ' + n + ', 즉 ' + ans + '라고 써요.', rep('🟦', n) + rep('⬜', d - n));
        }
        var d2 = d + rr(1, 4);
        ans = '1/' + d;
        return mk('1/' + d + '와 1/' + d2 + ' 중 더 큰 분수는?', ans,
          ['1/' + d2, '1/' + (d + d2), '똑같아요'],
          '똑같이 나눈 수가 적을수록 한 조각이 커요. 1/' + d + '가 더 커요.');
      }
      case 'circle': {
        var r = rr(2, diff === 2 ? 30 : 15);
        if (Math.random() < 0.5) {
          ans = r * 2;
          return mk('반지름이 ' + r + 'cm인 원의 지름은 몇 cm일까요?', ans, numWrongs(ans, r),
            '지름은 반지름의 2배예요. ' + r + '×2 = ' + ans + 'cm!', '⭕');
        }
        ans = r;
        return mk('지름이 ' + (r * 2) + 'cm인 원의 반지름은 몇 cm일까요?', ans, numWrongs(ans, r),
          '반지름은 지름의 절반이에요. ' + (r * 2) + '÷2 = ' + r + 'cm!', '⭕');
      }
      case 'unitConv': { /* 들이·무게·길이 단위 변환 opt.pair */
        var pairs = {
          volume: ['L', 'mL', 1000], weight: ['kg', 'g', 1000], dist: ['km', 'm', 1000]
        };
        var pr = pairs[opt.pair || 'volume'];
        a = rr(1, 9);
        if (Math.random() < 0.5) {
          ans = a * pr[2];
          return mk(a + pr[0] + '는 몇 ' + pr[1] + '일까요?', comma(ans),
            [comma(a * 100), comma(ans + pr[2]), comma(a * 10)],
            '1' + pr[0] + ' = ' + comma(pr[2]) + pr[1] + '예요.');
        }
        ans = a;
        return mk(comma(a * pr[2]) + pr[1] + '는 몇 ' + pr[0] + '일까요?', ans, numWrongs(ans),
          comma(pr[2]) + pr[1] + '가 1' + pr[0] + '이므로 ' + ans + pr[0] + '예요.');
      }
      case 'bignum': {
        a = rr(2, 9);
        if (diff === 0) {
          ans = a * 10000;
          return mk(a + '만은 얼마일까요?', comma(ans), [comma(a * 1000), comma(a * 100000), comma(ans + 10000)],
            '1만은 10,000이에요. ' + a + '만은 ' + comma(ans) + '!');
        }
        var man = rr(12, 98), rest = rr(0, 9) * 1000;
        n = man * 10000 + rest;
        ans = man;
        return mk(comma(n) + '에서 만의 자리까지의 수는 몇 만일까요?', ans + '만',
          [(man + 1) + '만', (man - 1) + '만', Math.floor(man / 10) + '만'],
          comma(n) + '은(는) ' + man + '만 ' + (rest ? comma(rest) : '') + '이에요.');
      }
      case 'angle': {
        if (diff === 0) {
          var deg = pick([30, 45, 60, 90, 120, 150, 180]);
          ans = deg < 90 ? '예각' : deg === 90 ? '직각' : deg === 180 ? '평각' : '둔각';
          return mk(deg + '°인 각은 무슨 각일까요?', ans, ['예각', '직각', '둔각', '평각'].filter(function (x) { return x !== ans; }),
            '90°보다 작으면 예각, 90°는 직각, 90°보다 크면 둔각이에요.', '📐');
        }
        a = rr(25, 80); b = rr(25, 80);
        if (a + b >= 170) b = 160 - a;
        ans = 180 - a - b;
        return mk('삼각형의 두 각이 ' + a + '°와 ' + b + '°예요. 나머지 한 각은 몇 도일까요?', ans + '°',
          [(ans + 10) + '°', (ans - 10) + '°', (180 - a) + '°'],
          '삼각형 세 각의 합은 180°예요. 180 − ' + a + ' − ' + b + ' = ' + ans + '°!', '🔺');
      }
      case 'concept': { /* 개념 확인 문제 은행 opt.bank */
        var bank = CONCEPT_BANKS[opt.bank] || [];
        var item = pick(bank);
        return mk(item[0], item[1], item[2], item[3], item[4] || '');
      }
      case 'rule': {
        var type = ri(3);
        var s0, sStep, seqN = [];
        if (type === 0) { s0 = rr(2, 20); sStep = rr(2, 9); for (i = 0; i < 4; i++) seqN.push(s0 + sStep * i); ans = s0 + sStep * 4; }
        else if (type === 1) { s0 = rr(1, 5); for (i = 0; i < 4; i++) seqN.push(s0 * Math.pow(2, i)); ans = s0 * 16; }
        else { s0 = rr(1, 10); seqN = [s0]; var inc = 1; for (i = 1; i < 4; i++) { seqN.push(seqN[i - 1] + inc); inc++; } ans = seqN[3] + inc; }
        return mk('수의 규칙을 찾아 □에 알맞은 수를 골라요.', ans, numWrongs(ans, 5),
          '규칙을 찾으면 다음 수는 ' + ans + '이에요.', seqN.join(', ') + ', □');
      }
      case 'fracAddSame': {
        var fd = rr(3, diff === 2 ? 12 : 9);
        a = rr(1, fd - 1); b = rr(1, fd - 1);
        var fsub = Math.random() < 0.5;
        if (fsub && a < b) { var t5 = a; a = b; b = t5; }
        if (fsub && a === b) a += 1;
        var rn = fsub ? a - b : a + b;
        ans = fracStr(rn, fd);
        wrongs = [fracStr(rn + 1, fd), fracStr(Math.abs(rn - 1) || 1, fd), fracStr(rn, fd + 1)];
        return mk(a + '/' + fd + (fsub ? ' − ' : ' + ') + b + '/' + fd + ' = ?', ans, wrongs,
          '분모가 같으면 분자끼리 ' + (fsub ? '빼요' : '더해요') + '. 답은 ' + ans + '!');
      }
      case 'decAdd': {
        var places = diff === 2 ? 100 : 10;
        a = rr(11, 98) / 10; b = rr(11, 89) / 10;
        if (places === 100) { a = rr(101, 989) / 100; b = rr(101, 899) / 100; }
        var dsub = Math.random() < 0.5;
        if (dsub && a < b) { var t6 = a; a = b; b = t6; }
        var dans = Math.round((dsub ? a - b : a + b) * 100) / 100;
        ans = decStr(dans);
        return mk(decStr(a) + (dsub ? ' − ' : ' + ') + decStr(b) + ' = ?', ans, decWrongs(dans),
          '소수점 자리를 맞춰 계산하면 ' + ans + '이에요.');
      }
      case 'polygon': {
        var sides = rr(3, 8);
        var names2 = { 3: '삼각형', 4: '사각형', 5: '오각형', 6: '육각형', 7: '칠각형', 8: '팔각형' };
        if (diff < 2 || Math.random() < 0.5) {
          ans = sides;
          return mk(names2[sides] + '의 변은 몇 개일까요?', ans, numWrongs(ans),
            names2[sides] + '은 변이 ' + sides + '개예요.');
        }
        ans = sides - 3;
        return mk(names2[sides] + '의 한 꼭짓점에서 그을 수 있는 대각선은 몇 개일까요?', ans, numWrongs(ans),
          '자기 자신과 이웃한 두 꼭짓점을 빼면 ' + sides + ' − 3 = ' + ans + '개예요.');
      }
      case 'mixed': { /* 자연수 혼합 계산 */
        a = rr(2, 15); b = rr(2, 9); c = rr(2, 9);
        var form = ri(3);
        if (form === 0) { ans = a + b * c; return mk(a + ' + ' + b + ' × ' + c + ' = ?', ans, numWrongs(ans, b), '곱셈을 먼저 해요. ' + b + '×' + c + '=' + (b * c) + ', ' + a + '+' + (b * c) + '=' + ans + '!'); }
        if (form === 1) { ans = (a + b) * c; return mk('(' + a + ' + ' + b + ') × ' + c + ' = ?', ans, numWrongs(ans, c), '괄호 안을 먼저 해요. ' + (a + b) + '×' + c + '=' + ans + '!'); }
        var dvd = b * c; ans = dvd / b + a;
        return mk(dvd + ' ÷ ' + b + ' + ' + a + ' = ?', ans, numWrongs(ans, b), '나눗셈을 먼저 해요. ' + dvd + '÷' + b + '=' + c + ', ' + c + '+' + a + '=' + ans + '!');
      }
      case 'factor': {
        if (diff === 0) {
          a = rr(2, 9); b = rr(2, 9); n = a * b;
          ans = a;
          wrongs = [a + 1, a + 2, Math.max(1, a - 1)].filter(function (x) { return n % x !== 0; });
          while (wrongs.length < 3) wrongs.push(n + wrongs.length + 2);
          return mk(n + '의 약수인 수는?', ans, wrongs, n + '은(는) ' + a + '로 나누어떨어져요. ' + a + '는 ' + n + '의 약수!');
        }
        a = rr(3, 12); b = rr(3, 12);
        if (Math.random() < 0.5) {
          ans = gcd(a * 2, b * 2);
          return mk((a * 2) + '와(과) ' + (b * 2) + '의 최대공약수는?', ans, numWrongs(ans),
            '두 수의 공통 약수 중 가장 큰 수는 ' + ans + '이에요.');
        }
        ans = (a * b) / gcd(a, b);
        return mk(a + '와(과) ' + b + '의 최소공배수는?', ans, numWrongs(ans, a),
          '두 수의 공통 배수 중 가장 작은 수는 ' + ans + '이에요.');
      }
      case 'correspond': {
        var mul = rr(2, 9); a = rr(2, 9);
        ans = a * mul;
        return mk('□가 1씩 커질 때 △는 ' + mul + '씩 커져요. □가 ' + a + '일 때 △는?', ans, numWrongs(ans, mul),
          '△ = □ × ' + mul + ' 이에요. ' + a + '×' + mul + ' = ' + ans + '!', '□ 1 2 3 ' + a + '\n△ ' + mul + ' ' + (mul * 2) + ' ' + (mul * 3) + ' □');
      }
      case 'fracReduce': {
        var base = rr(2, 8), g = rr(2, 6);
        var fn = base * g, fd2 = (base + rr(1, 5)) * g;
        if (Math.random() < 0.6) {
          ans = fracStr(fn, fd2);
          wrongs = [fracStr(fn + g, fd2), fracStr(fn, fd2 + g), (fn / g) + '/' + fd2];
          return mk(fn + '/' + fd2 + '을(를) 약분하면?', ans, wrongs,
            '분자와 분모를 ' + g + '로 나누면 ' + ans + '이에요.');
        }
        var dA = pick([2, 3, 4, 6]), dB = pick([3, 4, 6, 8]);
        ans = (dA * dB) / gcd(dA, dB);
        return mk('1/' + dA + '와 1/' + dB + '를 통분할 때 공통분모로 알맞은 것은?', ans, numWrongs(ans, dA),
          dA + '와 ' + dB + '의 최소공배수 ' + ans + '를 공통분모로 써요.');
      }
      case 'fracAddDiff': {
        var dens = [[2, 3], [2, 4], [3, 4], [2, 5], [3, 6], [4, 6], [2, 6], [3, 5]];
        var dd = pick(dens.slice(0, diff === 0 ? 4 : dens.length));
        a = rr(1, dd[0] - 1); b = rr(1, dd[1] - 1);
        var lcm = (dd[0] * dd[1]) / gcd(dd[0], dd[1]);
        var sumN = a * (lcm / dd[0]) + b * (lcm / dd[1]);
        ans = fracStr(sumN, lcm);
        wrongs = [fracStr(a + b, dd[0] + dd[1]), fracStr(sumN + 1, lcm), fracStr(sumN, lcm + 1)];
        return mk(a + '/' + dd[0] + ' + ' + b + '/' + dd[1] + ' = ?', ans, wrongs,
          '통분하면 ' + (a * (lcm / dd[0])) + '/' + lcm + ' + ' + (b * (lcm / dd[1])) + '/' + lcm + ' = ' + ans + '예요.');
      }
      case 'area': {
        var form2 = ri(3);
        a = rr(3, 15); b = rr(3, 12);
        if (form2 === 0) { ans = a * b; return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm인 직사각형의 넓이는 몇 cm²일까요?', ans, numWrongs(ans, a), '직사각형 넓이 = 가로 × 세로 = ' + a + '×' + b + ' = ' + ans + 'cm²!'); }
        if (form2 === 1) { ans = (a + b) * 2; return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm인 직사각형의 둘레는 몇 cm일까요?', ans, numWrongs(ans, 2), '둘레 = (가로+세로)×2 = ' + ans + 'cm!'); }
        var base2 = pick([4, 6, 8, 10, 12]); var ht = rr(3, 12);
        ans = base2 * ht / 2;
        return mk('밑변 ' + base2 + 'cm, 높이 ' + ht + 'cm인 삼각형의 넓이는 몇 cm²일까요?', ans, numWrongs(ans, ht), '삼각형 넓이 = 밑변 × 높이 ÷ 2 = ' + ans + 'cm²!', '🔺');
      }
      case 'round': {
        n = rr(120, 980);
        var mode = pick(['반올림', '올림', '버림']);
        var tensDigit = Math.floor(n / 10) % 10;
        ans = mode === '버림' ? Math.floor(n / 100) * 100
          : mode === '올림' ? (n % 100 === 0 ? n : (Math.floor(n / 100) + 1) * 100)
            : (tensDigit >= 5 ? (Math.floor(n / 100) + 1) * 100 : Math.floor(n / 100) * 100);
        wrongs = [ans + 100, ans - 100, Math.floor(n / 10) * 10].filter(function (x) { return x >= 0; });
        return mk(n + '을(를) 백의 자리까지 ' + mode + '하면?', ans, wrongs,
          mode + '하면 ' + ans + '이에요. (십의 자리 숫자는 ' + tensDigit + ')');
      }
      case 'fracMul': {
        var d3 = rr(2, 9), n3 = rr(1, d3 + 3);
        if (diff === 0 || Math.random() < 0.5) {
          var k2 = rr(2, 6);
          ans = fracStr(n3 * k2, d3);
          return mk(n3 + '/' + d3 + ' × ' + k2 + ' = ?', ans,
            [fracStr(n3 * k2, d3 * k2), fracStr(n3 + k2, d3), fracStr(n3 * k2 + 1, d3)],
            '분자에만 곱해요. ' + (n3 * k2) + '/' + d3 + ' = ' + ans + '!');
        }
        var d4 = rr(2, 8), n4 = rr(1, d4 - 1);
        ans = fracStr(n3 * n4, d3 * d4);
        return mk(n3 + '/' + d3 + ' × ' + n4 + '/' + d4 + ' = ?', ans,
          [fracStr(n3 + n4, d3 + d4), fracStr(n3 * n4 + 1, d3 * d4), fracStr(n3 * n4, d3 * d4 + 1)],
          '분자는 분자끼리, 분모는 분모끼리 곱해요. 답은 ' + ans + '!');
      }
      case 'decMul': {
        a = rr(11, 95) / 10;
        if (diff === 0 || Math.random() < 0.5) {
          b = rr(2, 9);
          ans = decStr(Math.round(a * b * 100) / 100);
          return mk(decStr(a) + ' × ' + b + ' = ?', ans, decWrongs(parseFloat(ans)),
            '자연수처럼 곱하고 소수점을 맞춰요. 답은 ' + ans + '!');
        }
        b = rr(11, 55) / 10;
        ans = decStr(Math.round(a * b * 100) / 100);
        return mk(decStr(a) + ' × ' + decStr(b) + ' = ?', ans, decWrongs(parseFloat(ans)),
          '소수점 아래 자리 수를 세어 찍으면 ' + ans + '예요.');
      }
      case 'cuboid': {
        if (diff === 0) {
          var part = pick([['면', 6], ['모서리', 12], ['꼭짓점', 8]]);
          return mk('직육면체의 ' + part[0] + '은(는) 몇 개일까요?', part[1], numWrongs(part[1], 2),
            '직육면체는 면 6개, 모서리 12개, 꼭짓점 8개예요.', '🧊');
        }
        a = rr(2, 9); b = rr(2, 8); c = rr(2, 7);
        if (opt.volume) {
          ans = a * b * c;
          return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 부피는 몇 cm³일까요?', ans, numWrongs(ans, a * b),
            '부피 = 가로 × 세로 × 높이 = ' + ans + 'cm³!');
        }
        ans = 2 * (a * b + b * c + c * a);
        return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 겉넓이는 몇 cm²일까요?', ans, numWrongs(ans, 10),
          '마주 보는 면끼리 같아요. 겉넓이는 ' + ans + 'cm²!');
      }
      case 'average': {
        var cnt = pick([3, 4, 5]);
        var avg = rr(4, 20);
        var vals = [];
        var sum = 0;
        for (i = 0; i < cnt - 1; i++) { var v = Math.max(1, avg + rr(-3, 3)); vals.push(v); sum += v; }
        vals.push(avg * cnt - sum);
        if (vals[cnt - 1] <= 0) return gen('average', opt, diff);
        ans = avg;
        return mk(vals.join(', ') + ' 의 평균은?', ans, numWrongs(ans),
          '모두 더해 ' + (avg * cnt) + ', ' + cnt + '로 나누면 평균 ' + avg + '예요.');
      }
      case 'fracDiv': {
        var d5 = rr(2, 9), n5 = rr(1, d5 + 2);
        var form3 = diff === 0 ? 0 : ri(3);
        if (form3 === 0) {
          var k3 = rr(2, 6);
          ans = fracStr(n5, d5 * k3);
          return mk(n5 + '/' + d5 + ' ÷ ' + k3 + ' = ?', ans,
            [fracStr(n5 * k3, d5), fracStr(n5, d5 + k3), fracStr(n5 + 1, d5 * k3)],
            '자연수로 나누면 분모에 곱해요. 답은 ' + ans + '!');
        }
        if (form3 === 1) {
          var whole = rr(2, 8);
          ans = fracStr(whole * d5, n5);
          return mk(whole + ' ÷ ' + n5 + '/' + d5 + ' = ?', ans,
            [fracStr(whole * n5, d5), fracStr(whole, n5), fracStr(whole * d5 + 1, n5)],
            '나누는 분수를 뒤집어 곱해요. ' + whole + '×' + d5 + '/' + n5 + ' = ' + ans + '!');
        }
        var d6 = rr(2, 8), n6 = rr(1, d6 - 1);
        ans = fracStr(n5 * d6, d5 * n6);
        return mk(n5 + '/' + d5 + ' ÷ ' + n6 + '/' + d6 + ' = ?', ans,
          [fracStr(n5 * n6, d5 * d6), fracStr(n5 * d6 + 1, d5 * n6), fracStr(n5 + n6, d5 + d6)],
          '뒤의 분수를 뒤집어 곱하면 ' + ans + '예요.');
      }
      case 'prism': {
        var nn = rr(3, 6);
        var names3 = { 3: '삼각', 4: '사각', 5: '오각', 6: '육각' };
        var isPrism = Math.random() < 0.5;
        var part2 = pick(['면', '모서리', '꼭짓점']);
        ans = isPrism
          ? (part2 === '면' ? nn + 2 : part2 === '모서리' ? nn * 3 : nn * 2)
          : (part2 === '면' ? nn + 1 : part2 === '모서리' ? nn * 2 : nn + 1);
        return mk(names3[nn] + (isPrism ? '기둥' : '뿔') + '의 ' + part2 + '은(는) 몇 개일까요?', ans, numWrongs(ans, 2),
          names3[nn] + (isPrism ? '기둥은 면 ' + (nn + 2) + '개, 모서리 ' + (nn * 3) + '개, 꼭짓점 ' + (nn * 2) + '개예요.'
            : '뿔은 면 ' + (nn + 1) + '개, 모서리 ' + (nn * 2) + '개, 꼭짓점 ' + (nn + 1) + '개예요.'));
      }
      case 'decDiv': {
        if (diff === 0 || Math.random() < 0.5) {
          b = rr(2, 9); var qq = rr(11, 95) / 10;
          a = Math.round(b * qq * 10) / 10;
          ans = decStr(qq);
          return mk(decStr(a) + ' ÷ ' + b + ' = ?', ans, decWrongs(qq),
            '소수점을 맞춰 나누면 ' + ans + '예요.');
        }
        b = rr(2, 9) / 10; var qq2 = rr(3, 25);
        a = Math.round(b * qq2 * 100) / 100;
        ans = qq2;
        return mk(decStr(a) + ' ÷ ' + decStr(b) + ' = ?', ans, numWrongs(ans),
          '두 수에 10을 곱해 자연수 나눗셈으로 바꿔요. 답은 ' + ans + '!');
      }
      case 'ratio': {
        var total = pick([10, 20, 25, 50, 100, 200]);
        var part3 = rr(1, total - 1);
        var pct = part3 / total * 100;
        if (pct !== Math.floor(pct)) return gen('ratio', opt, diff);
        ans = pct + '%';
        wrongs = [(pct + 10) + '%', Math.max(0, pct - 10) + '%', part3 + '%'];
        return mk('전체 ' + total + '명 중 ' + part3 + '명은 전체의 몇 %일까요?', ans, wrongs,
          part3 + '÷' + total + ' = ' + (pct / 100) + ' 이므로 ' + pct + '%예요.');
      }
      case 'graphPct': {
        var total2 = pick([20, 40, 50, 100, 200]);
        var pct2 = pick([10, 20, 25, 30, 40, 50, 60, 75, 80]);
        ans = total2 * pct2 / 100;
        if (ans !== Math.floor(ans)) return gen('graphPct', opt, diff);
        return mk('띠그래프에서 어떤 항목이 ' + pct2 + '%예요. 전체가 ' + total2 + '명이라면 이 항목은 몇 명일까요?',
          ans, numWrongs(ans, 5), total2 + '의 ' + pct2 + '%는 ' + ans + '명이에요.', '📊');
      }
      case 'mixedFracDec': {
        var d7 = pick([2, 4, 5, 10, 20, 25]);
        n = rr(1, d7 - 1);
        ans = decStr(n / d7);
        return mk(n + '/' + d7 + '을(를) 소수로 나타내면?', ans, decWrongs(parseFloat(ans)),
          n + '÷' + d7 + ' = ' + ans + '예요.');
      }
      case 'proportion': {
        var baseA = rr(2, 9), baseB = rr(2, 9), k4 = rr(2, 6);
        if (Math.random() < 0.5) {
          ans = baseB * k4;
          return mk(baseA + ' : ' + baseB + ' = ' + (baseA * k4) + ' : □  □는?', ans, numWrongs(ans, baseB),
            '앞의 비에 ' + k4 + '를 곱했으니 뒤도 ' + k4 + '배! □ = ' + ans + '예요.');
        }
        var ratioA = rr(1, 5), ratioB = rr(1, 5);
        if (ratioA === ratioB) ratioB += 1;
        var unitVal = rr(2, 9);
        var totVal = (ratioA + ratioB) * unitVal;
        ans = ratioA * unitVal;
        return mk(totVal + '개를 ' + ratioA + ' : ' + ratioB + '로 나누면 앞사람은 몇 개를 받을까요?', ans, numWrongs(ans, unitVal),
          '전체를 ' + (ratioA + ratioB) + '로 나누면 한 몫이 ' + unitVal + '개, 앞사람은 ' + ratioA + '몫이라 ' + ans + '개예요.');
      }
      case 'circleArea': {
        var r2 = rr(2, 15);
        if (Math.random() < 0.5) {
          ans = decStr(Math.round(2 * 3.14 * r2 * 100) / 100);
          return mk('반지름이 ' + r2 + 'cm인 원의 원주는 몇 cm일까요? (원주율 3.14)', ans, decWrongs(parseFloat(ans)),
            '원주 = 지름 × 3.14 = ' + (r2 * 2) + '×3.14 = ' + ans + 'cm!', '⭕');
        }
        ans = decStr(Math.round(3.14 * r2 * r2 * 100) / 100);
        return mk('반지름이 ' + r2 + 'cm인 원의 넓이는 몇 cm²일까요? (원주율 3.14)', ans, decWrongs(parseFloat(ans)),
          '원의 넓이 = 반지름 × 반지름 × 3.14 = ' + ans + 'cm²!', '⭕');
      }
      default:
        return mk('1 + 1 = ?', 2, [1, 3, 4], '1에 1을 더하면 2예요.');
    }
  }

  /* 개념 확인 문제 은행: [문제, 정답, 오답들, 해설, 그림] */
  var CONCEPT_BANKS = {
    move: [
      ['모양을 바꾸지 않고 위치만 옮기는 것을 무엇이라고 할까요?', '밀기', ['뒤집기', '돌리기', '늘리기'], '그대로 쓱 옮기면 밀기예요.', '➡️'],
      ['거울에 비친 것처럼 좌우가 바뀌는 것은?', '뒤집기', ['밀기', '돌리기', '접기'], '좌우나 위아래가 바뀌면 뒤집기예요.', '🪞'],
      ['중심을 기준으로 빙글 도는 것은?', '돌리기', ['밀기', '뒤집기', '늘리기'], '시계 바늘처럼 도는 것은 돌리기예요.', '🔄'],
      ['도형을 밀거나 뒤집거나 돌려도 변하지 않는 것은?', '모양과 크기', ['위치', '방향', '색깔만'], '움직여도 모양과 크기는 그대로예요.', '🔺']
    ],
    triangle: [
      ['두 변의 길이가 같은 삼각형은?', '이등변삼각형', ['정삼각형', '직각삼각형', '둔각삼각형'], '두 변이 같으면 이등변삼각형이에요.', '🔺'],
      ['세 변의 길이가 모두 같은 삼각형은?', '정삼각형', ['이등변삼각형', '직각삼각형', '예각삼각형'], '세 변이 모두 같으면 정삼각형이에요.', '🔺'],
      ['한 각이 직각(90°)인 삼각형은?', '직각삼각형', ['예각삼각형', '둔각삼각형', '정삼각형'], '직각이 하나 있으면 직각삼각형이에요.', '📐'],
      ['삼각형의 세 각의 합은 몇 도일까요?', '180°', ['90°', '270°', '360°'], '어떤 삼각형이든 세 각의 합은 180°예요.', '🔺']
    ],
    quad: [
      ['마주 보는 두 쌍의 변이 서로 평행한 사각형은?', '평행사변형', ['사다리꼴', '마름모', '직사각형'], '두 쌍 다 평행하면 평행사변형이에요.', '▱'],
      ['네 변의 길이가 모두 같은 사각형은?', '마름모', ['평행사변형', '사다리꼴', '직사각형'], '네 변이 모두 같으면 마름모예요.', '🔷'],
      ['한 쌍의 변만 서로 평행한 사각형은?', '사다리꼴', ['평행사변형', '마름모', '정사각형'], '한 쌍만 평행하면 사다리꼴이에요.', '⏢'],
      ['사각형의 네 각의 합은 몇 도일까요?', '360°', ['180°', '270°', '90°'], '사각형 네 각의 합은 360°예요.', '🟦']
    ],
    symmetry: [
      ['정사각형의 대칭축은 몇 개일까요?', '4개', ['2개', '3개', '1개'], '정사각형은 가로·세로·대각선 2개, 모두 4개예요.', '🟦'],
      ['원의 대칭축은 몇 개일까요?', '무수히 많아요', ['1개', '2개', '4개'], '원은 중심을 지나는 모든 직선이 대칭축이에요.', '⭕'],
      ['모양과 크기가 똑같아 포개어지는 두 도형은?', '합동', ['대칭', '평행', '수직'], '똑같이 포개어지면 합동이에요.', '🔺🔺'],
      ['접었을 때 완전히 겹치는 도형을 무엇이라고 할까요?', '선대칭도형', ['점대칭도형', '합동', '다각형'], '접어서 겹치면 선대칭도형이에요.', '🦋']
    ],
    cylinder: [
      ['원기둥의 밑면은 어떤 모양일까요?', '원', ['삼각형', '사각형', '직사각형'], '원기둥의 두 밑면은 똑같은 원이에요.', '🥫'],
      ['원뿔의 꼭짓점은 몇 개일까요?', '1개', ['0개', '2개', '3개'], '원뿔은 뾰족한 꼭짓점이 1개예요.', '🍦'],
      ['구의 중심에서 겉면까지의 거리는?', '어디서나 같아요', ['위쪽이 길어요', '아래쪽이 길어요', '잴 수 없어요'], '구는 중심에서 겉면까지 거리가 모두 같아요.', '⚽'],
      ['원기둥의 옆면을 펼치면 어떤 모양일까요?', '직사각형', ['원', '삼각형', '사다리꼴'], '원기둥 옆면은 펼치면 직사각형이 돼요.', '🥫']
    ],
    chance: [
      ['주사위를 던져 7이 나올 가능성은?', '불가능해요', ['확실해요', '반반이에요', '아마도요'], '주사위 눈은 1~6이라 7은 나올 수 없어요.', '🎲'],
      ['해가 동쪽에서 뜰 가능성은?', '확실해요', ['불가능해요', '반반이에요', '모르겠어요'], '해는 매일 동쪽에서 떠요. 확실해요!', '🌅'],
      ['동전을 던져 앞면이 나올 가능성은?', '반반이에요', ['확실해요', '불가능해요', '조금이에요'], '앞면과 뒷면, 두 가지 중 하나라 반반이에요.', '🪙']
    ]
  };

  /* ══════════ 학년별 단원 (2022 개정 교육과정 취지) ══════════
     concept: 개념 카드 2장 [제목, 설명]. 예제는 생성기로 따라 풀기를 만든다. */
  function U(name, em, kind, opt, c1, c2) {
    return { name: name, em: em, kind: kind, opt: opt || {}, concept: [c1, c2] };
  }
  var GRADES = [
    { g: 0, name: '예비 초등', em: '🐣', units: [
      U('10까지 수 세기', '🍎', 'count', {}, ['하나씩 짚으며 세요', '그림을 하나씩 짚으면서 1, 2, 3… 소리 내어 세어 봐요. 마지막에 말한 수가 전체 개수예요.'], ['10까지 셀 수 있어요', '손가락이 10개예요. 1부터 10까지 순서대로 말해 볼까요?']),
      U('수의 순서와 크기', '🔢', 'order', {}, ['수는 순서가 있어요', '1, 2, 3, 4… 수는 정해진 순서대로 커져요. 3 다음은 4예요.'], ['큰 수, 작은 수', '뒤에 오는 수일수록 더 커요. 7은 5보다 뒤에 오니 더 커요.']),
      U('모으기와 가르기', '🧩', 'makeNum', {}, ['모으면 몇 개?', '3개와 2개를 모으면 5개가 돼요. 모으기는 덧셈의 시작이에요.'], ['10을 만들어요', '7과 3을 모으면 10! 10을 만드는 짝꿍 수를 외워 두면 계산이 빨라져요.']),
      U('모양 찾기', '🔺', 'shape', {}, ['동그라미·세모·네모', '굴러가는 동그라미, 뾰족한 세모, 반듯한 네모. 주변에서 찾아봐요.'], ['변과 꼭짓점', '세모는 변이 3개, 네모는 변이 4개예요. 모서리가 뾰족한 곳이 꼭짓점이에요.']),
      U('규칙 찾기', '🌈', 'pattern', {}, ['반복되는 규칙', '🍎🍌🍎🍌…처럼 같은 순서가 반복되면 다음에 올 것을 알 수 있어요.'], ['규칙을 말해 봐요', '“사과, 바나나, 사과, 바나나” 소리 내어 읽으면 규칙이 들려요.']),
      U('길이와 무게 비교', '⚖️', 'compareUnit', {}, ['더 긴 것, 더 무거운 것', '두 개를 나란히 놓고 비교해요. 수가 클수록 더 길고 더 무거워요.'], ['cm와 kg', '길이는 cm(센티미터), 무게는 kg(킬로그램)으로 나타내요.'])
    ] },
    { g: 1, name: '초등 1학년', em: '🌱', units: [
      U('9까지의 수', '🔢', 'count', {}, ['1부터 9까지', '수를 세고, 읽고, 쓸 수 있어요. 0은 “없다”는 뜻이에요.'], ['순서대로 놓아요', '수는 1, 2, 3… 순서가 있어요. 빠진 수를 찾아봐요.']),
      U('여러 가지 모양', '🟦', 'shape', {}, ['모양의 이름', '동그라미(원), 세모(삼각형), 네모(사각형)의 이름을 알아요.'], ['변과 꼭짓점 세기', '삼각형은 변 3개·꼭짓점 3개, 사각형은 변 4개·꼭짓점 4개예요.']),
      U('덧셈과 뺄셈', '➕', 'addsub', { level: 1 }, ['모으면 덧셈', '3개에 2개를 더하면 5개. 3+2=5라고 써요.'], ['덜어내면 뺄셈', '5개에서 2개를 빼면 3개. 5−2=3이라고 써요. 10을 만드는 짝을 이용하면 쉬워요.']),
      U('비교하기', '📏', 'compareUnit', {}, ['길이·무게·넓이 비교', '더 긴 것, 더 무거운 것, 더 넓은 것을 골라요.'], ['수로 비교해요', '길이를 수로 나타내면 수가 큰 쪽이 더 길어요.']),
      U('50까지의 수', '🔟', 'place', { digits: 2 }, ['10개씩 묶어요', '10개씩 묶음이 3개면 30, 낱개 4개가 있으면 34예요.'], ['십몇 읽기', '34는 “삼십사”라고 읽어요. 십의 자리와 일의 자리를 봐요.']),
      U('100까지의 수', '💯', 'place', { digits: 2 }, ['99 다음은 100', '10개씩 묶음이 10개면 100이에요.'], ['자리의 값', '56에서 5는 50을, 6은 6을 나타내요. 자리가 다르면 값도 달라요.']),
      U('덧셈과 뺄셈 (2)', '🧮', 'addsub', { level: 2 }, ['두 자리 수 계산', '23+5는 일의 자리끼리 먼저 더해요. 3+5=8이라서 28!'], ['받아올림이 있어요', '28+5는 8+5=13이라 10을 십의 자리로 올려요. 답은 33!']),
      U('시계 보기와 규칙 찾기', '🕐', 'clock', {}, ['긴바늘은 분, 짧은바늘은 시', '긴바늘이 12를 가리키면 정각, 6을 가리키면 30분이에요.'], ['규칙 찾기', '수나 그림이 반복되는 규칙을 찾으면 다음을 알 수 있어요.'])
    ] },
    { g: 2, name: '초등 2학년', em: '🌿', units: [
      U('세 자리 수', '🔢', 'place', { digits: 3 }, ['백의 자리', '100이 3개면 300. 345는 300과 40과 5로 이루어져 있어요.'], ['자리값 알기', '345에서 4는 40을 나타내요.']),
      U('여러 가지 도형', '🔺', 'shape', {}, ['삼각형·사각형·원', '변과 꼭짓점의 개수로 도형을 구분해요. 원은 변이 없어요.'], ['오각형·육각형', '변이 5개면 오각형, 6개면 육각형이에요.']),
      U('덧셈과 뺄셈', '➕', 'addsub', { level: 3 }, ['두 자리끼리 더해요', '일의 자리부터 더하고, 10이 넘으면 십의 자리로 올려요.'], ['받아내림 뺄셈', '일의 자리에서 뺄 수 없으면 십의 자리에서 10을 빌려와요.']),
      U('길이 재기', '📏', 'length', {}, ['cm와 m', '1m = 100cm예요. 키는 m, 연필은 cm로 재요.'], ['길이의 합과 차', '길이도 수처럼 더하고 뺄 수 있어요. 단위를 꼭 붙여요.']),
      U('분류하기', '🗂️', 'graph', {}, ['기준을 정해 나눠요', '동물별로, 색깔별로 기준을 정해 나누고 개수를 세요.'], ['가장 많은 것 찾기', '개수를 세어 비교하면 가장 많은 것을 알 수 있어요.']),
      U('곱셈', '✖️', 'mulIntro', {}, ['몇씩 몇 묶음', '3개씩 4묶음은 3+3+3+3, 곱셈으로 3×4라고 써요.'], ['곱셈으로 나타내요', '같은 수를 여러 번 더하는 것을 곱셈으로 간단히 써요.']),
      U('네 자리 수', '🔢', 'place', { digits: 4 }, ['천의 자리', '1000이 2개면 2000. 2345는 2000과 300과 40과 5예요.'], ['수의 크기 비교', '천의 자리부터 차례로 비교하면 큰 수를 알 수 있어요.']),
      U('곱셈구구', '🎵', 'gugu', {}, ['구구단을 외워요', '2단부터 9단까지! 3×4=12처럼 외워 두면 계산이 빨라져요.'], ['곱셈구구 활용', '사탕 6개씩 7봉지는 6×7=42개예요.']),
      U('시각과 시간', '⏰', 'timeCalc', {}, ['1시간 = 60분', '긴바늘이 한 바퀴 돌면 1시간, 60분이 지나요.'], ['몇 분 후 구하기', '분끼리 더하고 60분이 넘으면 1시간으로 바꿔요.']),
      U('표와 그래프', '📊', 'graph', {}, ['표로 정리해요', '조사한 것을 표에 적으면 한눈에 볼 수 있어요.'], ['그래프로 나타내요', '●나 그림으로 개수를 나타내면 비교하기 쉬워요.'])
    ] },
    { g: 3, name: '초등 3학년', em: '🌳', units: [
      U('덧셈과 뺄셈', '➕', 'addsub', { level: 4 }, ['세 자리 수 계산', '일의 자리부터 차례로, 받아올림과 받아내림에 주의해요.'], ['어림해서 검산해요', '대충 얼마쯤인지 어림하면 답이 맞는지 확인할 수 있어요.']),
      U('평면도형', '📐', 'shape', {}, ['직각', '종이 모서리처럼 반듯한 각이 직각(90°)이에요.'], ['변과 꼭짓점', '도형의 변과 꼭짓점 개수를 세어 이름을 붙여요.']),
      U('나눗셈', '➗', 'div', { level: 1 }, ['똑같이 나눠요', '12개를 3명에게 똑같이 나누면 한 명에 4개. 12÷3=4예요.'], ['곱셈으로 확인해요', '3×4=12이므로 12÷3=4예요. 나눗셈은 곱셈의 반대!']),
      U('곱셈', '✖️', 'mul', { level: 1 }, ['두 자리 × 한 자리', '23×4는 20×4와 3×4를 더해요. 80+12=92!'], ['자리별로 곱해요', '일의 자리부터 곱하고 받아올림을 잊지 않아요.']),
      U('길이와 시간', '🛣️', 'unitConv', { pair: 'dist' }, ['km 알기', '1km = 1000m예요. 먼 거리는 km로 나타내요.'], ['시간 계산', '1시간=60분, 1분=60초예요.']),
      U('분수와 소수', '🍕', 'fracIntro', {}, ['똑같이 나눈 것 중 몇', '전체를 4로 똑같이 나눈 것 중 1은 1/4, 3은 3/4예요.'], ['단위분수의 크기', '똑같이 나눈 수가 적을수록 한 조각이 커요. 1/2 > 1/3!']),
      U('원', '⭕', 'circle', {}, ['중심·반지름·지름', '원의 가운데가 중심, 중심에서 원까지가 반지름이에요.'], ['지름은 반지름의 2배', '지름 = 반지름 × 2예요.']),
      U('나눗셈 (2)', '➗', 'div', { level: 2 }, ['두 자리 ÷ 한 자리', '48÷4는 40÷4와 8÷4를 더해요. 10+2=12!'], ['몫 구하기', '나누는 수의 구구단을 떠올리면 몫을 찾을 수 있어요.']),
      U('들이와 무게', '🧴', 'unitConv', { pair: 'volume' }, ['L와 mL', '1L = 1000mL예요. 우유 한 팩이 1L쯤 돼요.'], ['kg과 g', '1kg = 1000g이에요. 무게도 단위를 바꿀 수 있어요.']),
      U('자료의 정리', '📊', 'graph', {}, ['그림그래프', '그림 하나로 몇 개를 나타내는지 정해 그려요.'], ['자료 읽고 비교하기', '가장 많은 것, 차이 나는 개수를 그래프에서 찾아요.'])
    ] },
    { g: 4, name: '초등 4학년', em: '🍀', units: [
      U('큰 수', '🌏', 'bignum', {}, ['만·억', '10000이 1만, 1만이 10000개면 1억이에요. 네 자리씩 끊어 읽어요.'], ['큰 수의 자리값', '자리가 하나 올라갈 때마다 값은 10배가 돼요.']),
      U('각도', '📐', 'angle', {}, ['예각·직각·둔각', '90°보다 작으면 예각, 90°는 직각, 90°보다 크면 둔각이에요.'], ['삼각형 각의 합', '삼각형 세 각을 모두 더하면 항상 180°예요.']),
      U('곱셈과 나눗셈', '✖️', 'mul', { level: 2 }, ['두 자리 × 두 자리', '23×14는 23×10과 23×4를 더해요.'], ['세 자리 ÷ 두 자리', '몫을 어림하고 곱해서 확인하며 나눠요.']),
      U('평면도형의 이동', '🪞', 'concept', { bank: 'move' }, ['밀기·뒤집기·돌리기', '도형을 밀거나 뒤집거나 돌려도 모양과 크기는 변하지 않아요.'], ['움직인 모습 상상하기', '거울에 비친 모습은 좌우가 바뀌어요.']),
      U('막대그래프', '📊', 'graph', {}, ['막대로 나타내요', '막대가 길수록 개수가 많아요. 눈금 한 칸의 크기를 봐요.'], ['그래프 읽고 해석하기', '가장 많은 항목과 차이를 그래프에서 찾아요.']),
      U('규칙 찾기', '🔍', 'rule', {}, ['수의 배열 규칙', '2, 4, 6, 8…은 2씩 커지는 규칙이에요.'], ['규칙으로 다음 수 찾기', '얼마씩 커지는지, 몇 배가 되는지 살펴봐요.']),
      U('분수의 덧셈과 뺄셈', '🍕', 'fracAddSame', {}, ['분모가 같은 분수', '분모는 그대로, 분자끼리 더하고 빼요.'], ['약분해서 간단히', '답이 나오면 분자와 분모를 같은 수로 나눠 간단히 해요.']),
      U('소수의 덧셈과 뺄셈', '🔢', 'decAdd', {}, ['소수점 맞추기', '소수점 자리를 맞춰 세로로 쓰고 계산해요.'], ['0.1이 몇 개?', '0.3은 0.1이 3개예요. 자리값을 생각하면 쉬워요.']),
      U('삼각형', '🔺', 'concept', { bank: 'triangle' }, ['삼각형의 종류', '변의 길이와 각의 크기로 삼각형을 나눠요.'], ['이등변·정삼각형', '두 변이 같으면 이등변, 세 변이 같으면 정삼각형이에요.']),
      U('사각형', '🟦', 'concept', { bank: 'quad' }, ['사다리꼴·평행사변형', '평행한 변이 몇 쌍인지로 사각형을 구분해요.'], ['마름모·직사각형·정사각형', '변과 각의 성질을 비교해 봐요. 네 각의 합은 360°!']),
      U('다각형', '⬟', 'polygon', {}, ['변의 수로 이름 붙이기', '변이 5개면 오각형, 6개면 육각형이에요.'], ['대각선', '이웃하지 않은 두 꼭짓점을 잇는 선분이 대각선이에요.'])
    ] },
    { g: 5, name: '초등 5학년', em: '🌻', units: [
      U('자연수의 혼합 계산', '🧮', 'mixed', {}, ['계산 순서', '괄호 안 → 곱셈·나눗셈 → 덧셈·뺄셈 순서로 계산해요.'], ['순서를 지키면 답이 달라져요', '3+2×4는 2×4를 먼저 해서 11이에요.']),
      U('약수와 배수', '🔢', 'factor', {}, ['약수와 배수', '12를 나누어떨어지게 하는 수가 약수, 3을 곱해 만든 수가 배수예요.'], ['공약수·공배수', '두 수에 공통인 약수 중 가장 큰 것이 최대공약수예요.']),
      U('규칙과 대응', '🔗', 'correspond', {}, ['대응 관계', '한 수가 변하면 다른 수도 규칙대로 변해요.'], ['식으로 나타내기', '△ = □ × 3처럼 식으로 쓰면 어떤 수든 구할 수 있어요.']),
      U('약분과 통분', '🍕', 'fracReduce', {}, ['약분', '분자와 분모를 같은 수로 나누어 간단히 만들어요.'], ['통분', '분모를 같게 만들면 분수의 크기를 비교하고 더할 수 있어요.']),
      U('분수의 덧셈과 뺄셈', '➕', 'fracAddDiff', {}, ['이분모 분수 더하기', '통분해서 분모를 같게 만든 뒤 분자끼리 더해요.'], ['답은 약분해서', '계산 결과는 가장 간단한 분수로 나타내요.']),
      U('다각형의 둘레와 넓이', '📐', 'area', {}, ['둘레와 넓이', '둘레는 테두리 길이, 넓이는 덮인 면의 크기예요.'], ['넓이 구하는 식', '직사각형은 가로×세로, 삼각형은 밑변×높이÷2예요.']),
      U('수의 범위와 어림하기', '🎯', 'round', {}, ['올림·버림·반올림', '필요에 따라 수를 어림해서 나타내요.'], ['반올림 규칙', '구하려는 자리 아래 숫자가 5 이상이면 올리고, 4 이하면 버려요.']),
      U('분수의 곱셈', '✖️', 'fracMul', {}, ['분수 × 자연수', '분자에 자연수를 곱해요.'], ['분수 × 분수', '분자는 분자끼리, 분모는 분모끼리 곱해요.']),
      U('합동과 대칭', '🦋', 'concept', { bank: 'symmetry' }, ['합동', '모양과 크기가 같아 포개어지는 두 도형은 합동이에요.'], ['선대칭·점대칭', '접어 겹치면 선대칭, 180° 돌려 겹치면 점대칭이에요.']),
      U('소수의 곱셈', '🔢', 'decMul', {}, ['소수 × 자연수', '자연수처럼 곱하고 소수점을 맞춰 찍어요.'], ['소수 × 소수', '소수점 아래 자리 수를 모두 세어 찍어요.']),
      U('직육면체', '🧊', 'cuboid', {}, ['면·모서리·꼭짓점', '직육면체는 면 6개, 모서리 12개, 꼭짓점 8개예요.'], ['겉넓이', '여섯 면의 넓이를 모두 더하면 겉넓이예요.']),
      U('평균과 가능성', '📊', 'average', {}, ['평균 구하기', '모두 더한 뒤 개수로 나누면 평균이에요.'], ['가능성 말하기', '확실해요, 반반이에요, 불가능해요로 나타내요.'])
    ] },
    { g: 6, name: '초등 6학년', em: '🎓', units: [
      U('분수의 나눗셈', '➗', 'fracDiv', {}, ['분수 ÷ 자연수', '분모에 자연수를 곱해요.'], ['분수로 나누기', '나누는 분수를 뒤집어 곱하면 돼요.']),
      U('각기둥과 각뿔', '🏛️', 'prism', {}, ['각기둥', '두 밑면이 합동이고 옆면이 직사각형인 입체도형이에요.'], ['각뿔', '밑면이 하나이고 옆면이 삼각형인 입체도형이에요.']),
      U('소수의 나눗셈', '🔢', 'decDiv', {}, ['소수 ÷ 자연수', '소수점 자리를 맞춰 나눠요.'], ['소수 ÷ 소수', '두 수에 같은 수를 곱해 자연수 나눗셈으로 바꿔요.']),
      U('비와 비율', '⚖️', 'ratio', {}, ['비와 비율', '두 양을 비교하는 것이 비, 기준량에 대한 비교하는 양이 비율이에요.'], ['백분율', '비율에 100을 곱하면 %로 나타낼 수 있어요.']),
      U('여러 가지 그래프', '📊', 'graphPct', {}, ['띠그래프·원그래프', '전체를 100%로 보고 각 항목의 비율을 나타내요.'], ['백분율로 개수 구하기', '전체 개수에 백분율을 곱하면 항목의 개수를 알 수 있어요.']),
      U('직육면체의 부피와 겉넓이', '🧊', 'cuboid', { volume: true }, ['부피', '부피 = 가로 × 세로 × 높이예요. 단위는 cm³!'], ['겉넓이', '여섯 면의 넓이의 합이에요.']),
      U('분수와 소수의 혼합 계산', '🧮', 'mixedFracDec', {}, ['분수를 소수로', '분자를 분모로 나누면 소수가 돼요.'], ['계산 순서 지키기', '괄호, 곱셈·나눗셈, 덧셈·뺄셈 순서를 지켜요.']),
      U('비례식과 비례배분', '⚖️', 'proportion', {}, ['비례식', '비율이 같은 두 비를 등식으로 나타낸 것이 비례식이에요.'], ['비례배분', '주어진 비대로 전체를 나누는 것이 비례배분이에요.']),
      U('원의 넓이', '⭕', 'circleArea', {}, ['원주율 3.14', '원주 ÷ 지름은 항상 약 3.14예요.'], ['원의 넓이', '원의 넓이 = 반지름 × 반지름 × 3.14예요.']),
      U('원기둥·원뿔·구', '🥫', 'concept', { bank: 'cylinder' }, ['원기둥과 원뿔', '밑면이 원인 입체도형이에요. 원뿔은 꼭짓점이 1개!'], ['구', '중심에서 겉면까지 거리가 모두 같은 입체도형이에요.'])
    ] }
  ];
  GRADES.forEach(function (gr) {
    gr.units.forEach(function (u, i) { u.id = 'g' + gr.g + 'u' + (i + 1); u.grade = gr.g; });
  });
  function gradeOf(g) {
    for (var i = 0; i < GRADES.length; i++) if (GRADES[i].g === g) return GRADES[i];
    return GRADES[0];
  }
  function unitOf(id) {
    for (var i = 0; i < GRADES.length; i++) {
      var us = GRADES[i].units;
      for (var j = 0; j < us.length; j++) if (us[j].id === id) return us[j];
    }
    return null;
  }
  function genForUnit(unit, diff) { return gen(unit.kind, unit.opt, diff); }

  /* ══════════ 진도 저장 ══════════ */
  function MS() {
    if (!App) return { grade: 0, units: {}, days: {}, courseDone: 0 };
    var sd = App.SD;
    if (!sd.mathStudy || typeof sd.mathStudy !== 'object') sd.mathStudy = {};
    var m = sd.mathStudy;
    if (typeof m.grade !== 'number' || !gradeOf(m.grade)) m.grade = 0;
    if (!m.units || typeof m.units !== 'object') m.units = {};
    if (!m.days || typeof m.days !== 'object') m.days = {};
    if (typeof m.courseDone !== 'number') m.courseDone = 0;
    if (!Array.isArray(m.wrongs)) m.wrongs = [];   /* 📕 오답 노트 */
    if (typeof m.lastStudy !== 'string') m.lastStudy = '';
    return m;
  }
  function unitProg(id) {
    var m = MS();
    if (!m.units[id]) m.units[id] = { stars: 0, best: 0, plays: 0, concept: false };
    return m.units[id];
  }
  function todayKey(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function streak() {
    var days = MS().days, n = 0, off = days[todayKey(0)] ? 0 : -1;
    while (days[todayKey(off)]) { n++; off--; }
    return n;
  }
  /* 오늘의 코스 단원: 아직 별 2개 미만인 첫 단원, 다 했으면 가장 약한 단원 복습 */
  function pickCourseUnit(grade, units) {
    var gr = gradeOf(grade), i, p;
    for (i = 0; i < gr.units.length; i++) {
      p = units[gr.units[i].id];
      if (!p || (p.stars || 0) < 2) return gr.units[i];
    }
    var weakest = gr.units[0];
    for (i = 1; i < gr.units.length; i++) {
      if ((units[gr.units[i].id].best || 0) < (units[weakest.id].best || 0)) weakest = gr.units[i];
    }
    return weakest;
  }

  /* ══════════ 📕 오답 노트 ══════════
     틀린 문제를 모아 두고, 오답 복습에서 맞히면 노트에서 뺀다. */
  function wrongKey(q) { return q.q + '|' + q.ans; }
  function addWrong(q, unit, diff) {
    var m = MS(), key = wrongKey(q);
    for (var i = 0; i < m.wrongs.length; i++) {
      if (m.wrongs[i].key === key) { m.wrongs[i].tries = (m.wrongs[i].tries || 1) + 1; m.wrongs[i].at = todayKey(0); return; }
    }
    m.wrongs.push({
      key: key, q: q.q, ans: q.ans, choices: q.choices.slice(), explain: q.explain, visual: q.visual || '',
      unitId: unit ? unit.id : '', unitName: unit ? unit.name : '', grade: unit ? unit.grade : m.grade,
      diff: diff || 0, at: todayKey(0), tries: 1
    });
    if (m.wrongs.length > 50) m.wrongs = m.wrongs.slice(-50);
  }
  function removeWrong(key) {
    var m = MS();
    var before = m.wrongs.length;
    m.wrongs = m.wrongs.filter(function (w) { return w.key !== key; });
    return m.wrongs.length < before;
  }
  function lastStudyDay() {
    var m = MS(), best = m.lastStudy || '';
    Object.keys(m.days).forEach(function (k) { if (k > best) best = k; });
    return best;
  }
  function fmtDay(k) {
    if (!k) return '아직 없어요';
    var p = k.split('-');
    return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일' + (k === todayKey(0) ? ' (오늘)' : k === todayKey(-1) ? ' (어제)' : '');
  }

  /* ══════════ 화면 ══════════ */
  var view = 'home';           // home | unit | session | result
  var curUnit = null;          // 단원 화면에서 보고 있는 단원
  var unitDiff = 0;            // 단원 문제 난이도 0/1/2
  var S = null;                // 진행 중 세션(코스/단원 문제)
  var DIFFS = [
    { label: '😊 쉬움', sub: '개념 확인' },
    { label: '🤔 보통', sub: '학교 수준' },
    { label: '🔥 어려움', sub: '도전 문제' }
  ];
  var COURSE_DIFFS = [0, 0, 1, 0, 1, 1, 2, 1, 0, 1, 2, 2]; /* 문제 12개 난이도 배합 */

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
  }
  function setTitle(t) { var e = el('ms-title'); if (e) e.textContent = t; }
  function body(html) { var e = el('ms-body'); if (e) e.innerHTML = html; window.scrollTo(0, 0); }
  function starsHtml(n) { return '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n)); }

  function saveSession() {
    if (S && !S.finished && App && App.Resume) App.Resume.save('mathStudy', { session: S });
  }
  function clearSessionSave() { if (App && App.Resume) App.Resume.clear('mathStudy'); }
  function savedSession() {
    if (!App || !App.Resume) return null;
    var r = App.Resume.get('mathStudy');
    return (r && r.session && r.session.unitId && unitOf(r.session.unitId)) ? r.session : null;
  }

  /* ── 수학 홈: 학년 선택 + 오늘의 코스 + 단원 목록 ── */
  function renderHome() {
    view = 'home'; curUnit = null;
    var m = MS(), gr = gradeOf(m.grade);
    setTitle('🎓 학년별 수학');
    var courseUnit = pickCourseUnit(m.grade, m.units);
    var doneToday = !!m.days[todayKey(0)];
    var saved = savedSession();

    var gradeChips = GRADES.map(function (g) {
      return '<button class="ms-grade' + (g.g === m.grade ? ' active' : '') + '" onclick="MathStudy.setGrade(' + g.g + ')">' +
        g.em + '<span>' + g.name + '</span></button>';
    }).join('');

    var unitRows = gr.units.map(function (u, i) {
      var p = m.units[u.id] || { stars: 0, best: 0, concept: false };
      var pct = p.best || 0;
      return '<button class="ms-unit" onclick="MathStudy.openUnit(\'' + u.id + '\')">' +
        '<span class="ms-unit-em">' + u.em + '</span>' +
        '<span class="ms-unit-main"><span class="ms-unit-name">' + (i + 1) + '. ' + esc(u.name) + '</span>' +
        '<span class="ms-unit-sub">' + (p.concept ? '개념 완료 ✓ · ' : '개념부터 배워요 · ') +
        (p.plays ? '최고 ' + pct + '점' : '아직 안 풀었어요') + '</span>' +
        '<span class="ms-bar"><i style="width:' + pct + '%"></i></span></span>' +
        '<span class="ms-unit-stars">' + starsHtml(p.stars || 0) + '</span></button>';
    }).join('');

    body(
      '<div class="ms-sec-title">학년을 골라요</div>' +
      '<div class="ms-grades">' + gradeChips + '</div>' +
      (saved
        ? '<div class="ms-resume">💾 공부하던 게 있어요!<br><b>' + esc(unitOf(saved.unitId).name) + '</b> · ' +
          (saved.mode === 'course' ? '오늘의 15분 코스' : saved.mode === 'wrong' ? '오답 노트 복습' : '단원 문제') + ' 진행 중' +
          '<div class="ms-resume-btns"><button class="gbtn gg" onclick="MathStudy.resumeSaved()">▶ 이어서 하기</button>' +
          '<button class="gbtn go" onclick="MathStudy.dropSaved()">↻ 새로 시작</button></div></div>'
        : '') +
      '<button class="ms-course" onclick="MathStudy.openCourse()">' +
      '<span class="ms-course-em">📅</span><span class="ms-course-main">' +
      '<span class="ms-course-title">오늘의 15분 수학</span>' +
      '<span class="ms-course-sub">' + gr.name + ' · ' + esc(courseUnit.name) + ' · 개념 + 문제 12개 + 복습</span>' +
      '<span class="ms-course-sub">' + (doneToday ? '오늘 코스 완료! 🎉 또 해도 좋아요' : '하루 15분, 꾸준히 하면 실력이 쑥쑥!') +
      ' · 🔥 연속 ' + streak() + '일</span></span>' +
      '<span class="ms-course-go">시작 ▶</span></button>' +
      '<div class="ms-home-row">' +
      (m.wrongs.length
        ? '<button class="ms-home-half wrong" onclick="MathStudy.startWrongNote()">📕 오답 노트<small>틀린 문제 ' + m.wrongs.length + '개 · 맞히면 지워져요</small></button>'
        : '<button class="ms-home-half wrong" disabled title="틀린 문제가 생기면 여기에 모여요">📕 오답 노트<small>아직 없어요 · 틀린 문제가 모여요</small></button>') +
      '<button class="ms-home-half record" onclick="MathStudy.openRecord()">📚 학습 기록<small>연속 ' + streak() + '일 · 단원별 별 보기</small></button>' +
      '</div>' +
      '<div class="ms-sec-title">' + gr.em + ' ' + gr.name + ' 단원 <small>단원을 골라 개념부터 배워요</small></div>' +
      '<div class="ms-units">' + unitRows + '</div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
  }

  function setGrade(g) {
    MS().grade = g;
    App.writeSave();
    Util.beep('ok');
    renderHome();
  }

  /* ── 단원 화면: 개념 배우기 / 문제 풀기 분리 ── */
  function openUnit(id) {
    curUnit = unitOf(id);
    if (!curUnit) return;
    view = 'unit';
    var p = unitProg(id);
    setTitle(curUnit.em + ' ' + curUnit.name);
    var diffBtns = DIFFS.map(function (d, i) {
      return '<button class="ms-diff' + (i === unitDiff ? ' active' : '') + '" onclick="MathStudy.setDiff(' + i + ')">' +
        d.label + '<small>' + d.sub + '</small></button>';
    }).join('');
    body(
      '<div class="ms-unit-head"><span class="ms-unit-head-em">' + curUnit.em + '</span>' +
      '<div><div class="ms-unit-head-name">' + esc(curUnit.name) + '</div>' +
      '<div class="ms-unit-head-sub">' + gradeOf(curUnit.grade).name + ' · ' + starsHtml(p.stars || 0) +
      (p.plays ? ' · 최고 ' + (p.best || 0) + '점' : '') + '</div></div></div>' +
      '<button class="ms-big-btn concept" onclick="MathStudy.startConcept()">' +
      '<span class="ms-big-em">📖</span><span class="ms-big-main"><b>개념 배우기</b>' +
      '<small>그림 카드로 이해하고 예제 2개를 따라 풀어요' + (p.concept ? ' · 완료 ✓' : '') + '</small></span></button>' +
      '<div class="ms-sec-title">문제 난이도</div>' +
      '<div class="ms-diffs">' + diffBtns + '</div>' +
      '<button class="ms-big-btn quiz" onclick="MathStudy.startQuiz()">' +
      '<span class="ms-big-em">✏️</span><span class="ms-big-main"><b>단원 문제 풀기</b>' +
      '<small>문제 12개 · 틀린 문제는 해설과 함께 다시 풀어요</small></span></button>' +
      '<button class="gbtn gb ms-back-list" onclick="MathStudy.home()">📚 단원 목록으로</button>'
    );
  }
  function setDiff(d) { unitDiff = d; Util.beep('ok'); if (curUnit) openUnit(curUnit.id); }

  /* ── 세션 시작 ── */
  function newSession(mode, unit, diff) {
    var qs = [];
    if (mode === 'course') {
      qs = COURSE_DIFFS.map(function (d) { return genForUnit(unit, d); });
    } else {
      for (var i = 0; i < 12; i++) qs.push(genForUnit(unit, diff));
    }
    return {
      mode: mode, unitId: unit.id, grade: unit.grade, diff: diff,
      stage: mode === 'course' ? 'concept' : 'quiz',
      cardIdx: 0, exIdx: 0, examples: [genForUnit(unit, 0), genForUnit(unit, 0)],
      qs: qs, idx: 0, correct: 0, wrong: [],
      reviewQs: [], reviewIdx: 0, reviewCorrect: 0,
      answeredChoice: null, finished: false, startedAt: Date.now()
    };
  }
  function startConcept() {
    if (!curUnit) return;
    S = newSession('concept', curUnit, 0);
    S.stage = 'concept';
    saveSession();
    renderSession();
  }
  function startQuiz() {
    if (!curUnit) return;
    S = newSession('unit', curUnit, unitDiff);
    saveSession();
    renderSession();
  }
  function openCourse() {
    var saved = savedSession();
    if (saved) {
      var u = unitOf(saved.unitId);
      App.Resume.ask({
        emoji: '📅', title: '공부하던 게 있어요!',
        summary: u.name + ' · ' + (saved.mode === 'course' ? '오늘의 15분 코스' : saved.mode === 'wrong' ? '오답 노트 복습' : '단원 문제') + '가 진행 중이에요.',
        onResume: function () { S = saved; App.show('mathstudy'); renderSession(); },
        onNew: function () { clearSessionSave(); startCourse(); },
        onHome: function () { App.show('mathstudy'); renderHome(); }
      });
      return;
    }
    startCourse();
  }
  function startCourse() {
    var m = MS();
    var unit = pickCourseUnit(m.grade, m.units);
    S = newSession('course', unit, 1);
    App.show('mathstudy');
    saveSession();
    speak('오늘의 십오 분 수학! ' + unit.name + '을 배워 봐요.', 'ko-KR', { rate: 0.95 });
    renderSession();
  }
  function resumeSaved() {
    var saved = savedSession();
    if (!saved) { renderHome(); return; }
    S = saved;
    renderSession();
  }
  function dropSaved() {
    App.Resume.confirmNew({
      emoji: '↻', title: '새로 시작할까요?',
      summary: '저장된 공부는 사라져요.',
      onConfirm: function () { clearSessionSave(); S = null; renderHome(); }
    });
  }

  /* ── 세션 렌더링: 개념 → 예제 → 문제 → 복습 → 결과 ── */
  function progressHtml(label, cur, total) {
    var pct = total ? Math.round(cur / total * 100) : 0;
    return '<div class="ms-prog-row"><span>' + label + '</span><span>' + cur + ' / ' + total + '</span></div>' +
      '<div class="ms-bar big"><i style="width:' + pct + '%"></i></div>';
  }
  function renderSession() {
    if (!S) { renderHome(); return; }
    view = 'session';
    var unit = unitOf(S.unitId);
    setTitle(S.mode === 'wrong' ? '📕 오답 노트 복습'
      : (S.mode === 'course' ? '📅 오늘의 15분 · ' + gradeOf(unit.grade).name + ' · ' : unit.em + ' ') + unit.name);
    if (S.stage === 'concept') return renderConcept(unit);
    if (S.stage === 'example') return renderQuestion(unit, S.examples[S.exIdx], 'example');
    if (S.stage === 'quiz') return renderQuestion(unit, S.qs[S.idx], 'quiz');
    if (S.stage === 'review') return renderQuestion(unit, S.reviewQs[S.reviewIdx], 'review');
    renderHome();
  }

  function renderConcept(unit) {
    var card = unit.concept[S.cardIdx];
    var totalSteps = unit.concept.length + S.examples.length;
    body(
      progressHtml('📖 개념 배우기', S.cardIdx + 1, totalSteps) +
      '<div class="ms-card"><div class="ms-card-em">' + unit.em + '</div>' +
      '<div class="ms-card-title">' + esc(card[0]) + '</div>' +
      '<div class="ms-card-body">' + esc(card[1]) + '</div>' +
      '<button class="speak-btn" onclick="MathStudy.speakConcept()">🔊 읽어 주기</button></div>' +
      '<div class="ms-nav">' +
      (S.cardIdx > 0 ? '<button class="gbtn gb" onclick="MathStudy.conceptPrev()">◀ 이전</button>' : '<span></span>') +
      '<button class="gbtn gg" onclick="MathStudy.conceptNext()">' +
      (S.cardIdx < unit.concept.length - 1 ? '다음 카드 ▶' : '예제 따라 풀기 ▶') + '</button></div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
  }
  function speakConcept() {
    var unit = unitOf(S.unitId), card = unit.concept[S.cardIdx];
    speak(card[0] + '. ' + card[1], 'ko-KR', { rate: 0.92 });
  }
  function conceptPrev() { if (S.cardIdx > 0) { S.cardIdx--; saveSession(); renderSession(); } }
  function conceptNext() {
    var unit = unitOf(S.unitId);
    Util.beep('ok');
    if (S.cardIdx < unit.concept.length - 1) { S.cardIdx++; }
    else { S.stage = 'example'; S.exIdx = 0; S.answeredChoice = null; }
    saveSession();
    renderSession();
  }

  function renderQuestion(unit, q, kind) {
    if (!q) { advance(); return; }
    var label, cur, total;
    if (kind === 'example') {
      label = '✏️ 예제 따라 풀기'; cur = unit.concept.length + S.exIdx + 1; total = unit.concept.length + S.examples.length;
    } else if (kind === 'quiz') {
      label = S.mode === 'wrong' ? '📕 오답 다시 풀기' : S.mode === 'course' ? '📅 오늘의 문제' : '✏️ 단원 문제'; cur = S.idx + 1; total = S.qs.length;
    } else {
      label = '🔁 틀린 문제 다시 풀기'; cur = S.reviewIdx + 1; total = S.reviewQs.length;
    }
    var answered = S.answeredChoice != null;
    var choices = q.choices.map(function (ch) {
      var cls = 'ms-choice';
      if (answered && ch === q.ans) cls += ' correct';
      else if (answered && ch === S.answeredChoice) cls += ' wrong';
      return '<button class="' + cls + '" ' + (answered ? 'disabled' : '') +
        ' onclick="MathStudy.answer(this.dataset.v)" data-v="' + esc(ch).replace(/"/g, '&quot;') + '">' + esc(ch) + '</button>';
    }).join('');
    var fb = '';
    if (answered) {
      var ok = S.answeredChoice === q.ans;
      fb = '<div class="ms-feedback ' + (ok ? 'ok' : 'ng') + '">' +
        (ok ? '🎉 정답이에요! ' : '괜찮아요, 정답은 <b>' + esc(q.ans) + '</b>예요. ') + esc(q.explain) + '</div>' +
        '<button class="gbtn gg ms-next" onclick="MathStudy.next()">다음 ▶</button>';
    }
    body(
      progressHtml(label, cur, total) +
      (kind === 'quiz' ? '<div class="ms-remain">남은 문제 ' + (total - cur + (answered ? 0 : 1)) + '개 · 맞힌 문제 ' + S.correct + '개</div>' : '') +
      (kind === 'review' ? '<div class="ms-remain">아까 틀린 문제예요. 해설을 떠올리며 다시 풀어 봐요!</div>' : '') +
      '<div class="ms-qcard">' +
      (q.visual ? '<div class="ms-visual">' + esc(q.visual) + '</div>' : '') +
      '<div class="ms-question">' + esc(q.q) + '</div>' +
      '<button class="speak-btn" onclick="MathStudy.speakQ()">🔊 문제 듣기</button></div>' +
      '<div class="ms-choices">' + choices + '</div>' + fb +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
  }
  function currentQ() {
    if (!S) return null;
    if (S.stage === 'example') return S.examples[S.exIdx];
    if (S.stage === 'quiz') return S.qs[S.idx];
    if (S.stage === 'review') return S.reviewQs[S.reviewIdx];
    return null;
  }
  function speakQ() {
    var q = currentQ();
    if (q) speak(q.q.replace(/□/g, '네모'), 'ko-KR', { rate: 0.92 });
  }
  function answer(choice) {
    if (!S || S.answeredChoice != null) return;
    var q = currentQ();
    if (!q) return;
    S.answeredChoice = choice;
    var ok = choice === q.ans;
    if (S.stage === 'quiz') {
      if (ok) {
        S.correct++; mis('math');
        if (S.mode === 'wrong' && S.wrongKeys && removeWrong(S.wrongKeys[S.idx])) S.removed = (S.removed || 0) + 1;
      } else {
        S.wrong.push(S.idx);
        if (S.mode !== 'wrong') addWrong(q, unitOf(S.unitId), S.diff);
        else { var m2 = MS(); m2.wrongs.forEach(function (w) { if (S.wrongKeys && w.key === S.wrongKeys[S.idx]) w.tries = (w.tries || 1) + 1; }); }
      }
      App.writeSave();
    } else if (S.stage === 'review' && ok) {
      S.reviewCorrect++;
    }
    Util.beep(ok ? 'combo' : 'ng');
    if (ok) speak('정답이에요!', 'ko-KR', { rate: 0.95 });
    saveSession();
    renderSession();
  }
  function next() { advance(); }
  function advance() {
    if (!S) return;
    S.answeredChoice = null;
    var unit = unitOf(S.unitId);
    if (S.stage === 'example') {
      if (S.exIdx < S.examples.length - 1) { S.exIdx++; }
      else {
        unitProg(S.unitId).concept = true;
        App.writeSave();
        if (S.mode === 'concept') { finishConceptOnly(unit); return; }
        S.stage = 'quiz'; S.idx = 0;
        speak('이제 문제를 풀어 봐요!', 'ko-KR', { rate: 0.95 });
      }
    } else if (S.stage === 'quiz') {
      if (S.idx < S.qs.length - 1) { S.idx++; }
      else if (S.mode === 'wrong') { finishWrongNote(); return; }
      else if (S.wrong.length) {
        S.stage = 'review';
        S.reviewQs = S.wrong.map(function (i) { return S.qs[i]; });
        S.reviewIdx = 0; S.reviewCorrect = 0;
        speak('틀린 문제를 다시 풀어 봐요.', 'ko-KR', { rate: 0.95 });
      } else { finishSession(unit); return; }
    } else if (S.stage === 'review') {
      if (S.reviewIdx < S.reviewQs.length - 1) { S.reviewIdx++; }
      else { finishSession(unit); return; }
    }
    saveSession();
    renderSession();
  }

  function finishConceptOnly(unit) {
    S.finished = true;
    clearSessionSave();
    view = 'result';
    setTitle(unit.em + ' ' + unit.name);
    body(
      '<div class="ms-result"><div class="ms-result-em">📖</div>' +
      '<div class="ms-result-title">개념 배우기 완료!</div>' +
      '<div class="ms-result-sub">' + esc(unit.name) + ' 개념을 다 배웠어요. 이제 문제로 확인해 볼까요?</div>' +
      '<div class="ms-result-btns"><button class="gbtn gg" onclick="MathStudy.startQuizFromResult()">✏️ 문제 풀기</button>' +
      '<button class="gbtn gb" onclick="MathStudy.home()">📚 단원 목록</button></div></div>'
    );
    App.earnReward('📖', unit.name + ' 개념 완료! 잘했어요! 🌟');
    S = null;
    curUnit = unit;
  }

  function finishSession(unit) {
    S.finished = true;
    clearSessionSave();
    var total = S.qs.length;
    var pct = Math.round(S.correct / total * 100);
    var stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 50 ? 1 : 0;
    var p = unitProg(S.unitId);
    p.plays = (p.plays || 0) + 1;
    p.best = Math.max(p.best || 0, pct);
    p.stars = Math.max(p.stars || 0, stars);
    if (S.mode === 'course') {
      var m = MS();
      m.days[todayKey(0)] = true;
      m.courseDone = (m.courseDone || 0) + 1;
      m.lastUnit = S.unitId;
    }
    MS().lastStudy = todayKey(0);
    App.writeSave();
    var isCourse = S.mode === 'course';
    var reviewMsg = S.reviewQs.length
      ? '틀린 문제 ' + S.reviewQs.length + '개 중 ' + S.reviewCorrect + '개를 다시 맞혔어요! 🔁'
      : '틀린 문제가 하나도 없어요. 완벽해요! 💯';
    view = 'result';
    setTitle(isCourse ? '📅 오늘의 15분 완료!' : unit.em + ' ' + unit.name);
    body(
      '<div class="ms-result"><div class="ms-result-em">' + (isCourse ? '🏆' : '🎉') + '</div>' +
      '<div class="ms-result-title">' + (isCourse ? '오늘의 15분 수학 완료!' : '문제 풀기 완료!') + '</div>' +
      '<div class="ms-result-stars">' + starsHtml(stars) + '</div>' +
      '<div class="ms-result-sub">' + esc(unit.name) + ' · ' + total + '문제 중 ' + S.correct + '개 정답 (' + pct + '점)<br>' +
      reviewMsg + (isCourse ? '<br>🔥 연속 학습 ' + streak() + '일째!' : '') + '</div>' +
      '<div class="ms-result-btns">' +
      (MS().wrongs.length ? '<button class="gbtn gg" onclick="MathStudy.startWrongNote()">📕 오답 노트 ' + MS().wrongs.length + '개</button>' : '') +
      '<button class="gbtn gg" onclick="MathStudy.home()">📚 단원 목록</button>' +
      '<button class="gbtn gb" onclick="App.home()">🏠 홈으로</button></div></div>'
    );
    if (isCourse) {
      mis('math15');
      App.earnReward('📅', '오늘의 15분 수학 완료! 연속 ' + streak() + '일! 🏆');
    } else if (stars >= 2) {
      App.earnReward('✏️', unit.name + ' ' + stars + '별! 정말 잘했어요! 🌟');
    } else {
      App.showTip('🌱', '개념을 한 번 더 보고 다시 도전해 봐요!');
    }
    S = null;
    curUnit = unit;
  }

  /* ── 📕 오답 복습 세션 ── */
  function startWrongNote() {
    var m = MS();
    if (!m.wrongs.length) { renderHome(); return; }
    var items = m.wrongs.slice(0, 12);
    var unit = unitOf(items[0].unitId) || pickCourseUnit(m.grade, m.units);
    S = {
      mode: 'wrong', unitId: unit.id, grade: unit.grade, diff: 1,
      stage: 'quiz', cardIdx: 0, exIdx: 0, examples: [],
      qs: items.map(function (w) {
        return { q: w.q, ans: w.ans, choices: Util.shuffle(w.choices.slice()), explain: w.explain, visual: w.visual || '' };
      }),
      wrongKeys: items.map(function (w) { return w.key; }),
      idx: 0, correct: 0, wrong: [], reviewQs: [], reviewIdx: 0, reviewCorrect: 0,
      removed: 0, answeredChoice: null, finished: false, startedAt: Date.now()
    };
    App.show('mathstudy');
    saveSession();
    renderSession();
  }
  function finishWrongNote() {
    S.finished = true;
    clearSessionSave();
    var m = MS();
    m.lastStudy = todayKey(0);
    App.writeSave();
    var removed = S.removed || 0, left = m.wrongs.length;
    view = 'result';
    setTitle('📕 오답 노트 복습');
    body(
      '<div class="ms-result"><div class="ms-result-em">📕</div>' +
      '<div class="ms-result-title">오답 복습 완료!</div>' +
      '<div class="ms-result-sub">' + S.qs.length + '문제 중 ' + S.correct + '개를 맞혀서 오답 노트에서 ' + removed + '개가 지워졌어요.' +
      (left ? '<br>아직 ' + left + '개가 남아 있어요. 다음에 또 풀어 봐요!' : '<br>오답 노트가 깨끗해졌어요! 🎉') + '</div>' +
      '<div class="ms-result-btns">' +
      (left ? '<button class="gbtn gg" onclick="MathStudy.startWrongNote()">📕 남은 문제 풀기</button>' : '') +
      '<button class="gbtn gb" onclick="MathStudy.home()">📚 단원 목록</button></div></div>'
    );
    if (removed) App.earnReward('📕', '오답 ' + removed + '개를 고쳤어요! 대단해요 🌟');
    S = null;
  }

  /* ── 📚 학습 기록 (부모용) ── */
  function openRecord() {
    App.show('mathstudy');
    renderRecord();
  }
  function renderRecord() {
    view = 'record';
    var m = MS(), gr = gradeOf(m.grade);
    setTitle('📚 학습 기록');
    var doneToday = !!m.days[todayKey(0)];
    var gradeRows = GRADES.map(function (g) {
      var stars = 0, done = 0, bestSum = 0, played = 0;
      g.units.forEach(function (u) {
        var p = m.units[u.id];
        if (p) { stars += p.stars || 0; if (p.stars > 0) done++; if (p.plays) { bestSum += p.best || 0; played++; } }
      });
      var pct = Math.round(done / g.units.length * 100);
      return '<div class="ms-rec-row' + (g.g === m.grade ? ' cur' : '') + '">' +
        '<span class="ms-rec-grade">' + g.em + ' ' + g.name + (g.g === m.grade ? ' (지금 학년)' : '') + '</span>' +
        '<span class="ms-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="ms-rec-val">단원 ' + done + '/' + g.units.length + ' · ⭐' + stars +
        (played ? ' · 평균 최고 ' + Math.round(bestSum / played) + '점' : '') + '</span></div>';
    }).join('');
    var unitRows = gr.units.map(function (u, i) {
      var p = m.units[u.id] || { stars: 0, best: 0, plays: 0, concept: false };
      return '<div class="ms-rec-unit"><span>' + u.em + ' ' + (i + 1) + '. ' + esc(u.name) + '</span>' +
        '<span>' + starsHtml(p.stars || 0) + (p.plays ? ' · 최고 ' + (p.best || 0) + '점 · ' + p.plays + '번' : ' · 아직 안 풀었어요') +
        (p.concept ? ' · 개념 ✓' : '') + '</span></div>';
    }).join('');
    body(
      '<div class="ms-rec-grid">' +
      '<div class="ms-rec-tile"><b>🔥 ' + streak() + '일</b><span>연속 학습일</span></div>' +
      '<div class="ms-rec-tile"><b>' + (doneToday ? '완료 🎉' : '아직요') + '</b><span>오늘의 15분 코스</span></div>' +
      '<div class="ms-rec-tile"><b>' + (m.courseDone || 0) + '번</b><span>코스 완료 횟수</span></div>' +
      '<div class="ms-rec-tile"><b>📕 ' + m.wrongs.length + '개</b><span>오답 노트</span></div>' +
      '</div>' +
      '<div class="ms-rec-line">최근 학습: ' + fmtDay(lastStudyDay()) + ' · 지금 학년: ' + gr.em + ' ' + gr.name +
      ' <button class="ms-rec-change" onclick="MathStudy.home()">학년 바꾸기</button></div>' +
      (m.wrongs.length
        ? '<button class="ms-big-btn quiz" onclick="MathStudy.startWrongNote()"><span class="ms-big-em">📕</span>' +
          '<span class="ms-big-main"><b>오답 노트 복습하기</b><small>틀린 문제 ' + Math.min(m.wrongs.length, 12) + '개 · 맞히면 노트에서 지워져요</small></span></button>'
        : '<div class="ms-rec-line">📕 오답 노트가 비어 있어요. 틀린 문제가 생기면 여기에 모여요.</div>') +
      '<div class="ms-sec-title">학년별 진도</div>' + gradeRows +
      '<div class="ms-sec-title">' + gr.em + ' ' + gr.name + ' 단원별 기록</div>' + unitRows +
      '<button class="gbtn gb ms-back-list" onclick="MathStudy.home()">📚 단원 목록으로</button>'
    );
  }

  /* ── 열기/뒤로 ── */
  function open() {
    App.show('mathstudy');
    renderHome();
  }
  function back() {
    if (view === 'session' || view === 'unit' || view === 'result' || view === 'record') {
      saveSession();
      renderHome();
    } else {
      App.home();
    }
  }
  function home() { saveSession(); renderHome(); }
  function startQuizFromResult() {
    if (curUnit) { S = newSession('unit', curUnit, unitDiff); saveSession(); renderSession(); }
  }

  if (App) {
    App.openMathStudy = open;
    if (App.Resume) App.Resume.onFlush(saveSession);
  }
  if (typeof window !== 'undefined') {
    window.MathStudy = {
      open: open, openCourse: openCourse, back: back, home: home,
      setGrade: setGrade, openUnit: openUnit, setDiff: setDiff,
      startConcept: startConcept, startQuiz: startQuiz, startQuizFromResult: startQuizFromResult,
      conceptPrev: conceptPrev, conceptNext: conceptNext, speakConcept: speakConcept,
      answer: answer, next: next, speakQ: speakQ,
      resumeSaved: resumeSaved, dropSaved: dropSaved,
      openRecord: openRecord, startWrongNote: startWrongNote,
      _qa: function () {
        return {
          grade: MS().grade, streak: streak(), courseDone: MS().courseDone, wrongs: MS().wrongs.length, lastStudy: lastStudyDay(),
          view: view, session: S ? { mode: S.mode, unitId: S.unitId, stage: S.stage, idx: S.idx, correct: S.correct } : null,
          grades: GRADES.map(function (g) { return { g: g.g, name: g.name, units: g.units.length }; })
        };
      }
    };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GRADES: GRADES, gen: gen, genForUnit: genForUnit, unitOf: unitOf, gradeOf: gradeOf, pickCourseUnit: pickCourseUnit, CONCEPT_BANKS: CONCEPT_BANKS };
  }
})();
