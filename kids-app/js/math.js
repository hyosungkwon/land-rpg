/* kids-app/js/math.js — 🎓 학년별 수학 + 📅 오늘의 15분 수학 (8단계, 2026-12-16)
   예비 초등부터 초등 6학년까지 학년별 단원(2022 개정 교육과정 취지)을
   ① 개념 배우기(카드+따라 풀기 예제) ② 단원 문제 풀기(난이도 3단계)로 나눴다.
   문제는 학년·단원·난이도에 맞는 생성기가 만들고, 틀린 문제는 해설과 함께 다시 푼다.
   오늘의 15분 코스는 개념→문제 12개→틀린 문제 복습→마무리로 자동 구성되며
   중간에 나가도 자동 저장(App.Resume)으로 이어서 할 수 있다.
   진도·별·연속 학습일은 kidsapp4 세이브의 mathStudy 필드에 저장한다(예전 세이브 호환).
   9단계: 📕 오답 노트(틀린 문제 모아 복습, 맞히면 제거) · 📚 학습 기록(부모용) · 모양/규칙/시계 조작형 보강
   v18: 도형 이동·대칭·합동·입체도형·전개도 SVG 조작형 문제, 오답 유형 태그·유형별 복습 */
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
  /* 문제 객체: {q, visual, ans, choices[4], explain}
     extra(선택): {visualSvg, choiceSvg{보기라벨:SVG}, tag, meta} — 도형 조작형 문제용.
     ans/choices는 기존과 같은 문자열이라 세이브·오답 노트 형식이 그대로 유지된다. */
  function mk(q, ans, wrongs, explain, visual, extra) {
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
    while (list.length < 4) {
      /* '85cm' 같은 정답은 단위를 붙인 숫자로 채운다('85cm·1' 같은 가짜 보기 방지) */
      var um = ans.match(/^(-?[\d,]+(?:\.\d+)?)(.*)$/);
      var f = um ? comma(parseFloat(um[1].replace(/,/g, '')) + k) + um[2] : ans + '·' + k;
      if (!seen[f]) { seen[f] = 1; list.push(f); }
      k++;
    }
    var out = { q: q, visual: visual || '', ans: ans, choices: Util.shuffle(list), explain: explain || '' };
    if (extra) for (var ek in extra) if (Object.prototype.hasOwnProperty.call(extra, ek)) out[ek] = extra[ek];
    return out;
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

      case 'count': { /* 수 세기: 세기 / 거꾸로(1개 적게·많게) / 더 사면 몇 개 */
        n = rr(2, [5, 10, 20][diff] || opt.max || 10);
        var em = pick(FRUITS.concat(ANIMALS));
        var cForm = ri(3);
        if (cForm === 1) {
          var less = Math.random() < 0.5;
          ans = less ? n - 1 : n + 1;
          return mk('그림보다 ' + (less ? '1개 적은' : '1개 많은') + ' 수는?', ans, numWrongs(ans),
            '그림은 ' + n + '개예요. ' + (less ? '1개 적으면 ' : '1개 많으면 ') + ans + '!', rep(em, n),
            { formLabel: '거꾸로 생각하기' });
        }
        if (cForm === 2 && diff > 0) {
          b = rr(1, 3); ans = n + b;
          return mk(em + '가 그림만큼 있어요. ' + b + '개를 더 사면 모두 몇 개일까요?', ans, numWrongs(ans),
            '그림은 ' + n + '개, ' + b + '개를 더하면 ' + ans + '개예요.', rep(em, n),
            { formLabel: '이야기 문제' });
        }
        return mk(em + '가 몇 개일까요?', n, numWrongs(n), '하나씩 짚으며 세면 ' + n + '개예요.', rep(em, n),
          { formLabel: '그림 세기' });
      }
      case 'order': { /* 수의 순서: 커지는/작아지는, 빈칸 위치도 바꿔 가며 */
        var step = [1, 2, pick([5, 10])][diff];
        var len = diff === 2 ? 5 : 4;
        var down = diff > 0 && Math.random() < 0.4;
        var start = down ? rr(step * len, step * len + 30) : rr(1, 30);
        var seq = [];
        for (i = 0; i < len; i++) seq.push(down ? start - step * i : start + step * i);
        var hole = ri(len);
        ans = seq[hole];
        var shown = seq.map(function (v, j) { return j === hole ? '□' : v; }).join(', ');
        return mk('□에 알맞은 수는?', ans, numWrongs(ans, step),
          step + '씩 ' + (down ? '작아지는' : '커지는') + ' 순서예요. □는 ' + ans + '!', shown,
          { formLabel: down ? '거꾸로 세기' : '순서 찾기' });
      }
      case 'compareNum': {
        var max = opt.max || [10, 50, 100][diff];
        a = rr(1, max); b = rr(1, max);
        if (a === b) b = b % max + 1;
        if (diff > 0 && Math.random() < 0.35) { /* 두 수 사이에 있는 수 고르기 */
          a = rr(2, Math.max(3, max - 12)); b = a + rr(4, 10);
          ans = rr(a + 1, b - 1);
          return mk(a + '보다 크고 ' + b + '보다 작은 수는?', ans,
            [a, b, b + rr(1, 5)], ans + '는 ' + a + '와 ' + b + ' 사이에 있어요.', a + '   □   ' + b,
            { formLabel: '사이의 수 찾기' });
        }
        var bigger = Math.random() < 0.5;
        ans = bigger ? Math.max(a, b) : Math.min(a, b);
        return mk('두 수 중 ' + (bigger ? '더 큰' : '더 작은') + ' 수는?', ans,
          [bigger ? Math.min(a, b) : Math.max(a, b)].concat(numWrongs(ans)),
          a + '와(과) ' + b + ' 중 ' + (bigger ? '큰' : '작은') + ' 수는 ' + ans + '예요.', a + '   ' + b,
          { formLabel: '크기 비교' });
      }
      case 'makeNum': { /* 모으기·가르기 */
        var target = opt.target || [5, 10, 10][diff];
        a = rr(1, target - 1); ans = target - a;
        var mForm = ri(3);
        if (mForm === 0) return mk(a + ' + □ = ' + target + '  □는?', ans, numWrongs(ans), a + '에 ' + ans + '를 더하면 ' + target + '이 돼요.', rep('🔵', a) + ' ' + rep('⚪', ans), { formLabel: '빈칸 문제' });
        if (mForm === 1) return mk(target + '은(는) ' + a + '와(과) □로 가를 수 있어요. □는?', ans, numWrongs(ans), target + ' = ' + a + ' + ' + ans + ' 예요.', rep('🔵', a) + ' ' + rep('⚪', ans), { formLabel: '가르기' });
        var thing = pick([['🍬', '사탕'], ['✏️', '연필'], ['🍓', '딸기'], ['⭐', '별 스티커']]);
        return mk(thing[1] + ' ' + target + '개 중 ' + a + '개를 먹었어요. 남은 ' + thing[1] + '은 몇 개일까요?', ans,
          numWrongs(ans), target + '개에서 ' + a + '개를 빼면 ' + ans + '개가 남아요.', rep(thing[0], target),
          { formLabel: '이야기 문제', tag: 'sub' });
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
        var shForm = ri(5);
        if (shForm === 2 && sh.sides > 0) {
          wrongs = Util.shuffle(SHAPES.filter(function (x) { return x.name !== sh.name; }))
            .slice(0, 3).map(function (x) { return x.name; });
          return mk('변이 ' + sh.sides + '개인 도형의 이름은?', sh.name, wrongs,
            '변이 ' + sh.sides + '개면 ' + sh.name + '이에요.', '', { formLabel: '거꾸로 생각하기' });
        }
        if (shForm === 3) {
          wrongs = Util.shuffle(SHAPES.filter(function (x) { return x.em !== sh.em; }))
            .slice(0, 3).map(function (x) { return x.em; });
          return mk(sh.name + ' 모양을 골라요.', sh.em, wrongs,
            sh.em + ' 이 모양이 ' + sh.name + '이에요.', '', { formLabel: '그림 고르기' });
        }
        if (shForm === 4 && sh.sides > 0) {
          ans = sh.sides + sh.verts;
          return mk(sh.name + '의 변과 꼭짓점을 모두 더하면 몇 개일까요?', ans, numWrongs(ans),
            '변 ' + sh.sides + '개 + 꼭짓점 ' + sh.verts + '개 = ' + ans + '개예요.', sh.em,
            { formLabel: '모두 세기' });
        }
        var askSides = shForm === 0;
        ans = askSides ? sh.sides : sh.verts;
        return mk(sh.name + '의 ' + (askSides ? '변' : '꼭짓점') + '은 몇 개일까요?', ans, numWrongs(ans),
          sh.name + '은 변 ' + sh.sides + '개, 꼭짓점 ' + sh.verts + '개예요.', sh.em,
          { formLabel: askSides ? '변 세기' : '꼭짓점 세기' });
      }
      case 'pattern': {
        var ems = Util.shuffle(FRUITS.concat(ANIMALS)).slice(0, 3);
        var pat = diff === 0 ? [ems[0], ems[1]]
          : diff === 1 ? pick([[ems[0], ems[0], ems[1]], [ems[0], ems[1], ems[1]]])
          : pick([[ems[0], ems[1], ems[2]], [ems[0], ems[1], ems[0], ems[2]]]);
        var seqE = [];
        for (i = 0; i < 7; i++) seqE.push(pat[i % pat.length]);
        wrongs = ems.filter(function (e) { return e !== ans; });
        if (Math.random() < 0.45) { /* 가운데 빈칸 채우기 */
          var holeAt = rr(2, 5);
          ans = pat[holeAt % pat.length];
          var shownE = seqE.map(function (e, j) { return j === holeAt ? '□' : e; });
          wrongs = ems.filter(function (e) { return e !== ans; })
            .concat([pick(FRUITS.concat(ANIMALS).filter(function (e) { return ems.indexOf(e) < 0; }))]);
          return mk('규칙을 찾아 □에 들어갈 그림을 골라요.', ans, wrongs,
            pat.join(' ') + ' 순서가 반복돼요. □는 ' + ans + '!', shownE.join(' '),
            { formLabel: '가운데 빈칸' });
        }
        ans = pat[7 % pat.length];
        wrongs = ems.filter(function (e) { return e !== ans; }).concat([pick(FRUITS.concat(ANIMALS).filter(function (e) { return ems.indexOf(e) < 0; }))]);
        return mk('규칙을 찾아 다음에 올 그림을 골라요.', ans, wrongs,
          pat.join(' ') + ' 순서가 반복돼요. 다음은 ' + ans + '!', seqE.join(' ') + ' → □\n규칙: ' + pat.join(' ') + ' 반복',
          { formLabel: '다음 그림 찾기' });
      }
      case 'compareUnit': { /* 길이·무게 비교 */
        var units = [['길이', 'cm', '더 긴', '더 짧은'], ['무게', 'kg', '더 무거운', '더 가벼운'], ['길이', 'm', '더 긴', '더 짧은']];
        var u = pick(units);
        a = rr(3, 90); b = rr(3, 90); if (a === b) b += 7;
        var wantBig = Math.random() < 0.6;
        var hi = Math.max(a, b), lo = Math.min(a, b);
        ans = (wantBig ? hi : lo) + u[1];
        wrongs = [(wantBig ? lo : hi) + u[1], (hi + 5) + u[1], Math.max(1, lo - 2) + u[1], (hi + 12) + u[1]];
        return mk(u[0] + '가 ' + (wantBig ? u[2] : u[3]) + ' 것은?', ans, wrongs,
          '수가 ' + (wantBig ? '클수록 ' + u[2].replace('더 ', '') : '작을수록 ' + u[3].replace('더 ', '')) +
          ' 거예요. ' + ans + '가 답!', a + u[1] + '   ' + b + u[1],
          { formLabel: wantBig ? '더 큰 것 찾기' : '거꾸로 비교하기' });
      }
      case 'place': { /* 자리값 */
        var digits = opt.digits || 2;
        var lo = Math.pow(10, digits - 1), hi = Math.pow(10, digits) - 1;
        n = rr(lo, hi);
        var names = ['일', '십', '백', '천', '만'];
        var pos = rr(0, digits - 1);
        ans = Math.floor(n / Math.pow(10, pos)) % 10;
        if (digits === 2 && Math.random() < 0.55) {
          var tens = Math.floor(n / 10), ones = n % 10;
          if (Math.random() < 0.5) { /* 거꾸로: 묶음을 보고 수 맞히기 */
            return mk('10개씩 ' + tens + '묶음과 낱개 ' + ones + '개는 얼마일까요?', n, numWrongs(n, 10),
              '10이 ' + tens + '개면 ' + (tens * 10) + ', 낱개 ' + ones + '개를 더하면 ' + n + '이에요.',
              rep('🟦', tens) + ' ' + rep('⬜', ones), { formLabel: '거꾸로 생각하기' });
          }
          return mk(n + '은(는) 10개씩 묶음 몇 개와 낱개 몇 개일까요?',
            tens + '묶음, ' + ones + '개',
            [(tens + 1) + '묶음, ' + ones + '개', tens + '묶음, ' + ((ones + 1) % 10) + '개',
             ones + '묶음, ' + tens + '개', (tens + 2) + '묶음, ' + ones + '개'],
            n + ' = 10이 ' + tens + '개, 1이 ' + ones + '개예요.', String(n), { formLabel: '묶어 세기' });
        }
        if (diff > 0 && Math.random() < 0.3) {
          var jump = pick([10, 100].slice(0, digits - 1));
          ans = n + jump;
          return mk(comma(n) + '보다 ' + jump + ' 큰 수는?', comma(ans),
            [comma(n + jump / 10), comma(n - jump), comma(ans + jump)],
            names[Math.log10(jump)] + '의 자리 숫자가 1 커져요. ' + comma(ans) + '!', comma(n),
            { formLabel: '자리값 활용' });
        }
        return mk(comma(n) + '에서 ' + names[pos] + '의 자리 숫자는?', ans, numWrongs(ans),
          comma(n) + '의 ' + names[pos] + '의 자리 숫자는 ' + ans + '이에요.', comma(n),
          { formLabel: '자리 찾기' });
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
        var explain = a + (sub ? '에서 ' + b + '를 빼면 ' : '에 ' + b + '를 더하면 ') + ans + '이에요.';
        var tag = sub ? 'sub' : 'add';
        var aForm = ri(10);
        if (aForm < 3) { /* 빈칸: 거꾸로 생각하기 */
          if (sub) {
            return Math.random() < 0.5
              ? mk(a + ' − □ = ' + ans + '  □는?', b, numWrongs(b), explain, '', { formLabel: '빈칸 문제', tag: tag })
              : mk('□ − ' + b + ' = ' + ans + '  □는?', a, numWrongs(a), explain, '', { formLabel: '빈칸 문제', tag: tag });
          }
          return Math.random() < 0.5
            ? mk(a + ' + □ = ' + ans + '  □는?', b, numWrongs(b), explain, '', { formLabel: '빈칸 문제', tag: tag })
            : mk('□ + ' + b + ' = ' + ans + '  □는?', a, numWrongs(a), explain, '', { formLabel: '빈칸 문제', tag: tag });
        }
        if (aForm < 5) { /* 이야기 문제 */
          var obj = pick([['🍬', '사탕'], ['✏️', '연필'], ['🍎', '사과'], ['📚', '책'], ['⭐', '별 스티커']]);
          var story = sub
            ? obj[1] + '가 ' + a + '개 있었는데 ' + b + '개를 친구에게 줬어요. 남은 ' + obj[1] + '은 몇 개일까요?'
            : obj[1] + '가 ' + a + '개 있는데 ' + b + '개를 더 샀어요. 모두 몇 개일까요?';
          return mk(story, ans, numWrongs(ans), explain,
            lv === 1 ? rep(obj[0], a) : obj[0], { formLabel: '이야기 문제', tag: tag });
        }
        return mk(a + (sub ? ' − ' : ' + ') + b + ' = ?', ans, numWrongs(ans), explain, '',
          { formLabel: '계산 문제', tag: tag });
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
          : m === 30 ? '🕜🕝🕞🕟🕠🕡🕢🕣🕤🕥🕦🕧'.match(/./gu)[h - 1] : '⏰';
        if (Math.random() < 0.35) { /* 거꾸로: 시각을 보고 바늘 위치 맞히기 */
          return mk(ans + '에는 긴바늘이 숫자 몇을 가리킬까요?', longPos,
            [String((Number(longPos) % 12) + 1), String(((Number(longPos) + 10) % 12) + 1),
             String(((Number(longPos) + 4) % 12) + 1)],
            '긴바늘은 5분마다 숫자 하나씩 움직여요. ' + ans + '에는 ' + longPos + '을(를) 가리켜요.', clockEm,
            { formLabel: '거꾸로 생각하기' });
        }
        return mk('긴바늘이 ' + longPos + '을(를) 가리키고, 짧은바늘이 ' + h + ' 근처예요. 몇 시 몇 분일까요?',
          ans, wrongs, '긴바늘은 분, 짧은바늘은 시를 나타내요. ' + ans + '!', clockEm,
          { formLabel: '시계 읽기' });
      }
      case 'graph': { /* 분류·표·그래프: 그림 개수 세기 */
        var cats = Util.shuffle(ANIMALS).slice(0, 3);
        /* 가장 많은/적은 동물이 하나로 정해지도록 개수를 모두 다르게 만든다(동점 방지) */
        var counts = Util.shuffle([2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, 5 + diff * 2)).slice(0, 3);
        var visual = cats.map(function (em, j) { return em + ' ' + rep('●', counts[j]); }).join('\n');
        var gForm = ri(10);
        if (gForm < 4) {
          var mi = counts.indexOf(Math.max.apply(null, counts));
          ans = cats[mi];
          return mk('가장 많은 동물은?', ans, cats.filter(function (e) { return e !== ans; }).concat([pick(FRUITS)]),
            '● 개수를 세면 ' + ans + '가 ' + counts[mi] + '개로 가장 많아요.', visual,
            { formLabel: '그래프 읽기' });
        }
        if (gForm < 6) {
          var li = counts.indexOf(Math.min.apply(null, counts));
          ans = cats[li];
          return mk('가장 적은 동물은?', ans, cats.filter(function (e) { return e !== ans; }).concat([pick(FRUITS)]),
            '● 개수를 세면 ' + ans + '가 ' + counts[li] + '개로 가장 적어요.', visual,
            { formLabel: '거꾸로 읽기' });
        }
        if (gForm < 8) {
          ans = counts[0] + counts[1] + counts[2];
          return mk('동물은 모두 몇 마리일까요?', ans, numWrongs(ans),
            counts.join(' + ') + ' = ' + ans + '마리예요.', visual, { formLabel: '모두 세기' });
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
        if (Math.random() < 0.35) {
          return mk(em2 + '가 ' + a + '개씩 □묶음이면 모두 ' + ans + '개예요. □는?', b, numWrongs(b),
            a + '×' + b + ' = ' + ans + '이므로 □는 ' + b + '예요.', groups.join('  '),
            { formLabel: '빈칸 문제' });
        }
        return mk(em2 + '가 ' + a + '개씩 ' + b + '묶음 있어요. 모두 몇 개일까요?', ans, numWrongs(ans, a),
          a + '씩 ' + b + '묶음은 ' + a + '×' + b + ' = ' + ans + '개예요.', groups.join('  '),
          { formLabel: '그림 보고 곱하기' });
      }
      case 'gugu': {
        a = rr(2, diff === 0 ? 5 : 9); b = rr(2, diff === 2 ? 9 : 6);
        ans = a * b;
        var gExplain = a + '단 구구단! ' + a + '×' + b + ' = ' + ans + '이에요.';
        var gForm2 = ri(10);
        if (gForm2 < 3) {
          return Math.random() < 0.5
            ? mk(a + ' × □ = ' + ans + '  □는?', b, numWrongs(b), gExplain, '', { formLabel: '빈칸 문제' })
            : mk('□ × ' + b + ' = ' + ans + '  □는?', a, numWrongs(a), gExplain, '', { formLabel: '빈칸 문제' });
        }
        if (gForm2 < 5) {
          return mk(ans + ' ÷ ' + a + ' = ?', b, numWrongs(b),
            a + '×' + b + ' = ' + ans + '이므로 ' + ans + '÷' + a + ' = ' + b + '예요.', '',
            { formLabel: '거꾸로 생각하기' });
        }
        if (gForm2 < 7) {
          var bag = pick([['🍬', '사탕'], ['🍪', '과자'], ['🖍️', '크레용']]);
          return mk(bag[1] + '가 한 봉지에 ' + a + '개씩, ' + b + '봉지 있어요. 모두 몇 개일까요?', ans,
            numWrongs(ans, a), gExplain, bag[0], { formLabel: '이야기 문제' });
        }
        return mk(a + ' × ' + b + ' = ?', ans, [ans + a, ans - a, ans + b, ans + 1].filter(function (x) { return x > 0; }),
          gExplain, '', { formLabel: '구구단' });
      }
      case 'mul': { /* opt.level: 1 두자리×한자리, 2 두자리×두자리, 3 세자리×두자리 */
        var mlv = opt.level || 1;
        if (mlv === 1) { a = rr(12, diff === 2 ? 98 : 59); b = rr(2, 9); }
        else if (mlv === 2) { a = rr(12, diff === 2 ? 89 : 49); b = rr(12, diff === 0 ? 29 : 79); }
        else { a = rr(120, 890); b = rr(12, diff === 0 ? 29 : 69); }
        ans = a * b;
        var mulForm = ri(10);
        if (mulForm < 3) { /* 답이 같은 식 고르기(교환법칙) */
          return mk(a + ' × ' + b + '와 답이 같은 식은?', b + ' × ' + a,
            [(a + 1) + ' × ' + b, a + ' × ' + (b + 1), (a - 1) + ' × ' + b],
            '곱하는 순서를 바꿔도 답은 같아요. ' + b + '×' + a + ' = ' + comma(ans) + '!', '',
            { formLabel: '같은 답 찾기' });
        }
        if (mulForm < 5) {
          var box = pick([['🍎', '사과'], ['📦', '상자 속 연필'], ['🍪', '과자']]);
          return mk(box[1] + '가 한 상자에 ' + a + '개씩, ' + b + '상자 있어요. 모두 몇 개일까요?', ans,
            [ans + a, ans - b, ans + 10].filter(function (x) { return x > 0; }),
            a + '×' + b + ' = ' + comma(ans) + '개예요.', box[0], { formLabel: '이야기 문제' });
        }
        return mk(a + ' × ' + b + ' = ?', ans, [ans + a, ans - b, ans + 10, ans - 10].filter(function (x) { return x > 0; }),
          '자리별로 나누어 곱하면 ' + comma(ans) + '이에요.', '', { formLabel: '계산 문제' });
      }
      case 'div': { /* opt.level: 1 구구 나눗셈, 2 두자리÷한자리, 3 세자리÷두자리 */
        var dlv = opt.level || 1, q;
        if (dlv === 1) { b = rr(2, 9); q = rr(2, 9); }
        else if (dlv === 2) { b = rr(2, 9); q = rr(11, diff === 2 ? 48 : 29); }
        else { b = rr(12, diff === 0 ? 29 : 68); q = rr(11, 39); }
        a = b * q; ans = q;
        var divExplain = b + '×' + q + ' = ' + a + '이므로 ' + a + '÷' + b + ' = ' + q + '예요.';
        var divForm = ri(10);
        if (divForm < 3) {
          return Math.random() < 0.5
            ? mk('□ ÷ ' + b + ' = ' + q + '  □는?', a, numWrongs(a, b), divExplain, '', { formLabel: '빈칸 문제' })
            : mk(a + ' ÷ □ = ' + q + '  □는?', b, numWrongs(b), divExplain, '', { formLabel: '빈칸 문제' });
        }
        if (divForm < 5) {
          var share = pick([['🍬', '사탕'], ['🍓', '딸기'], ['🖍️', '크레용']]);
          return mk(share[1] + ' ' + a + '개를 ' + b + '명에게 똑같이 나눠 주면 한 명에 몇 개일까요?', ans,
            numWrongs(ans), divExplain, share[0], { formLabel: '이야기 문제' });
        }
        return mk(a + ' ÷ ' + b + ' = ?', ans, numWrongs(ans), divExplain, '', { formLabel: '계산 문제' });
      }
      case 'length': { /* cm·m 변환과 길이 계산 */
        if (Math.random() < 0.5) {
          a = rr(1, 9); b = pick([0, 10, 25, 50, 75]);
          ans = a * 100 + b;
          return mk(a + 'm ' + (b ? b + 'cm' : '') + '는 몇 cm일까요?', ans, numWrongs(ans, 50),
            '1m = 100cm예요. ' + a + 'm는 ' + (a * 100) + 'cm' + (b ? ', 여기에 ' + b + 'cm를 더해요.' : '예요.'));
        }
        if (Math.random() < 0.25) {
          a = rr(1, 9); b = pick([10, 25, 50, 75]);
          return mk((a * 100 + b) + 'cm는 몇 m 몇 cm일까요?', a + 'm ' + b + 'cm',
            [a + 'm ' + (b + 10) + 'cm', (a + 1) + 'm ' + b + 'cm', b + 'm ' + a + 'cm'],
            '100cm가 1m예요. ' + (a * 100 + b) + 'cm = ' + a + 'm ' + b + 'cm!', '',
            { formLabel: '거꾸로 바꾸기' });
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
          var tForm = ri(3);
          if (tForm === 1) {
            return mk(ans + '분은 몇 시간일까요?', a + '시간',
              [(a + 1) + '시간', Math.max(1, a - 1) + '시간', (a + 2) + '시간'],
              '60분이 1시간이므로 ' + ans + '분 = ' + a + '시간이에요.', '⏰',
              { formLabel: '거꾸로 바꾸기' });
          }
          if (tForm === 2) {
            b = pick([5, 10, 15, 20, 25, 35, 40, 45, 50, 55]);
            if (Math.random() < 0.5) {
              return mk('1시간 ' + b + '분은 몇 분일까요?', 60 + b, numWrongs(60 + b, 10),
                '1시간은 60분이라서 60 + ' + b + ' = ' + (60 + b) + '분이에요.', '⏰',
                { formLabel: '시간 바꾸기' });
            }
            return mk('30분에 ' + b + '분을 더하면 몇 분일까요?', 30 + b, numWrongs(30 + b, 10),
              '30 + ' + b + ' = ' + (30 + b) + '분이에요.', '⏰', { formLabel: '분 더하기' });
          }
          return mk(a + '시간은 몇 분일까요?', ans, [ans + 10, ans - 10, a * 100, ans + 30],
            '1시간 = 60분이므로 ' + a + '시간 = ' + ans + '분이에요.', '⏰',
            { formLabel: '시간 바꾸기' });
        }
        var hh = rr(1, 10), mm = pick([0, 10, 20, 30, 40]);
        var add = pick([10, 20, 30, 40, 50]);
        var tot = hh * 60 + mm + add;
        var fmtT = function (t) { return Math.floor(t / 60) + '시 ' + (t % 60 === 0 ? '정각' : (t % 60) + '분'); };
        ans = fmtT(tot);
        wrongs = [fmtT(tot + 60), fmtT(Math.max(60, tot - 60)), fmtT(tot + 10), fmtT(tot - 10)];
        if (Math.random() < 0.3) { /* 거꾸로: 몇 분 지났는지 묻기 */
          return mk(hh + '시 ' + (mm === 0 ? '정각' : mm + '분') + '에서 ' + ans + '까지는 몇 분이 지났을까요?',
            add + '분', [(add + 10) + '분', Math.max(10, add - 10) + '분', (add + 30) + '분'],
            mm + '분에 ' + add + '분을 더하면 ' + ans + '이에요.', '⏰', { formLabel: '거꾸로 생각하기' });
        }
        return mk(hh + '시 ' + (mm === 0 ? '정각' : mm + '분') + '에서 ' + add + '분이 지나면 몇 시 몇 분일까요?',
          ans, wrongs, mm + '분에 ' + add + '분을 더하면 ' + ans + '이에요.', '⏰',
          { formLabel: '시간 계산' });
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
        if (Math.random() < 0.3) {
          n = rr(1, d - 1);
          ans = n + '/' + d;
          return mk(d + '분의 ' + n + '을 분수로 쓰면?', ans,
            [d + '/' + n, (n + 1) + '/' + d, n + '/' + (d + 1)],
            '아래에 ' + d + ', 위에 ' + n + '을 써서 ' + ans + '예요.', rep('🟦', n) + rep('⬜', d - n),
            { formLabel: '말을 분수로' });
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
          var bForm = ri(3);
          if (bForm === 1) {
            return mk(comma(ans) + '은(는) 몇 만일까요?', a + '만',
              [(a + 1) + '만', Math.max(1, a - 1) + '만', (a * 10) + '만'],
              '10,000이 1만이므로 ' + comma(ans) + '은(는) ' + a + '만이에요.', '',
              { formLabel: '거꾸로 생각하기' });
          }
          if (bForm === 2) {
            return mk(a + '만보다 1만 큰 수는?', (a + 1) + '만',
              [(a + 2) + '만', Math.max(1, a - 1) + '만', a + '만 1천'],
              a + '만에 1만을 더하면 ' + (a + 1) + '만이에요.', '', { formLabel: '큰 수 세기' });
          }
          return mk(a + '만은 얼마일까요?', comma(ans), [comma(a * 1000), comma(a * 100000), comma(ans + 10000)],
            '1만은 10,000이에요. ' + a + '만은 ' + comma(ans) + '!', '', { formLabel: '큰 수 읽기' });
        }
        var man = rr(12, 98), rest = rr(0, 9) * 1000;
        n = man * 10000 + rest;
        ans = man;
        var bigForm = ri(3);
        if (bigForm === 1) {
          return mk(man + '만 ' + (rest ? comma(rest) : '') + '은(는) 얼마일까요?', comma(n),
            [comma(n + 10000), comma(n - 10000), comma(man * 1000 + rest)],
            man + '만은 ' + comma(man * 10000) + (rest ? ', 여기에 ' + comma(rest) + '을 더해요.' : '이에요.'),
            '', { formLabel: '거꾸로 생각하기' });
        }
        if (bigForm === 2) {
          return mk(comma(n) + '보다 1만 큰 수는?', comma(n + 10000),
            [comma(n + 1000), comma(n - 10000), comma(n + 20000)],
            '만의 자리 숫자가 1 커져요. ' + comma(n + 10000) + '!', '', { formLabel: '자리값 활용' });
        }
        return mk(comma(n) + '에서 만의 자리까지의 수는 몇 만일까요?', ans + '만',
          [(man + 1) + '만', (man - 1) + '만', Math.floor(man / 10) + '만'],
          comma(n) + '은(는) ' + man + '만 ' + (rest ? comma(rest) : '') + '이에요.', '',
          { formLabel: '큰 수 읽기' });
      }
      case 'angle': {
        if (diff === 0) {
          if (Math.random() < 0.35) {
            var wantKind = pick(['예각', '둔각']);
            var degPool = Util.shuffle([20, 35, 50, 70, 85, 95, 110, 130, 160]);
            var okDeg2 = degPool.filter(function (x) { return wantKind === '예각' ? x < 90 : x > 90; })[0];
            var noDegs2 = degPool.filter(function (x) { return wantKind === '예각' ? x > 90 : x < 90; }).slice(0, 3);
            return mk(wantKind + '인 각은 몇 도일까요?', okDeg2 + '°',
              noDegs2.map(function (x) { return x + '°'; }),
              (wantKind === '예각' ? '90°보다 작으면 예각' : '90°보다 크면 둔각') + '이에요. ' + okDeg2 + '°!',
              '📐', { formLabel: '거꾸로 생각하기' });
          }
          var deg = pick([20, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180]);
          ans = deg < 90 ? '예각' : deg === 90 ? '직각' : deg === 180 ? '평각' : '둔각';
          return mk(deg + '°인 각은 무슨 각일까요?', ans, ['예각', '직각', '둔각', '평각'].filter(function (x) { return x !== ans; }),
            '90°보다 작으면 예각, 90°는 직각, 90°보다 크면 둔각이에요.', '📐',
            { formLabel: '각 이름 찾기' });
        }
        if (Math.random() < 0.35) {
          var bigger90 = Math.random() < 0.5;
          var degs = Util.shuffle([30, 45, 60, 75, 105, 120, 135, 150]);
          var okDeg = degs.filter(function (x) { return bigger90 ? x > 90 : x < 90; })[0];
          var noDegs = degs.filter(function (x) { return bigger90 ? x < 90 : x > 90; }).slice(0, 3);
          return mk('직각(90°)보다 ' + (bigger90 ? '큰' : '작은') + ' 각은?', okDeg + '°',
            noDegs.map(function (x) { return x + '°'; }),
            okDeg + '°는 90°보다 ' + (bigger90 ? '커서 둔각' : '작아서 예각') + '이에요.', '📐',
            { formLabel: '크기 비교' });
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
        if (bank.length >= 4 && Math.random() < 0.4) {
          /* 거꾸로: 이름을 보고 맞는 설명 고르기(같은 은행의 다른 설명이 보기) */
          var otherExplains = Util.shuffle(bank.filter(function (x) { return x !== item; }))
            .slice(0, 3).map(function (x) { return x[3]; });
          return mk('“' + item[1] + '”에 대한 설명으로 맞는 것은?', item[3], otherExplains,
            item[3], item[4] || '', { tag: tagForBank(opt.bank, item[0]), formLabel: '설명 고르기' });
        }
        return mk(item[0], item[1], item[2], item[3], item[4] || '',
          { tag: tagForBank(opt.bank, item[0]), formLabel: '개념 확인' });
      }
      case 'geoMove': return geoMove(diff);        /* 평면도형의 이동: 결과/움직임 고르기 */
      case 'geoSym': return geoSym(diff);          /* 합동과 대칭: 축·완성·합동 고르기 */
      case 'geoSolid': return geoSolid(diff);      /* 각기둥·각뿔: 입체 모양·전개도 */
      case 'geoCylinder': return geoCylinder(diff); /* 원기둥·원뿔·구: 모양·전개도 */
      case 'rule': {
        var type = ri(4);
        var s0, sStep, seqN = [];
        if (type === 0) { s0 = rr(2, 20); sStep = rr(2, 9); for (i = 0; i < 5; i++) seqN.push(s0 + sStep * i); }
        else if (type === 1) { s0 = rr(1, 5); for (i = 0; i < 5; i++) seqN.push(s0 * Math.pow(2, i)); }
        else if (type === 2) { s0 = rr(1, 10); seqN = [s0]; var inc = 1; for (i = 1; i < 5; i++) { seqN.push(seqN[i - 1] + inc); inc++; } }
        else { sStep = rr(2, 9); s0 = rr(sStep * 5, sStep * 5 + 30); for (i = 0; i < 5; i++) seqN.push(s0 - sStep * i); }
        var holeN = Math.random() < 0.45 ? rr(1, 3) : 4;
        ans = seqN[holeN];
        var shownN = seqN.map(function (v, j) { return j === holeN ? '□' : v; }).join(', ');
        return mk('수의 규칙을 찾아 □에 알맞은 수를 골라요.', ans, numWrongs(ans, 5),
          '규칙을 찾으면 □는 ' + ans + '이에요.', shownN,
          { formLabel: holeN === 4 ? '다음 수 찾기' : '가운데 빈칸' });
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
        if (Math.random() < 0.3) {
          return mk(a + '/' + fd + (fsub ? ' − □ = ' : ' + □ = ') + ans + '  □는?', b + '/' + fd,
            [fracStr(b + 1, fd), fracStr(Math.max(1, b - 1), fd), b + '/' + (fd + 1)],
            '분모가 같으면 분자끼리 ' + (fsub ? '빼요' : '더해요') + '. □는 ' + b + '/' + fd + '!',
            '', { formLabel: '빈칸 문제' });
        }
        return mk(a + '/' + fd + (fsub ? ' − ' : ' + ') + b + '/' + fd + ' = ?', ans, wrongs,
          '분모가 같으면 분자끼리 ' + (fsub ? '빼요' : '더해요') + '. 답은 ' + ans + '!',
          '', { formLabel: '계산 문제' });
      }
      case 'decAdd': {
        var places = diff === 2 ? 100 : 10;
        a = rr(11, 98) / 10; b = rr(11, 89) / 10;
        if (places === 100) { a = rr(101, 989) / 100; b = rr(101, 899) / 100; }
        var dsub = Math.random() < 0.5;
        if (dsub && a < b) { var t6 = a; a = b; b = t6; }
        var dans = Math.round((dsub ? a - b : a + b) * 100) / 100;
        ans = decStr(dans);
        if (Math.random() < 0.3) {
          return mk(decStr(a) + (dsub ? ' − □ = ' : ' + □ = ') + ans + '  □는?', decStr(b), decWrongs(b),
            '소수점 자리를 맞춰 계산하면 □는 ' + decStr(b) + '예요.', '', { formLabel: '빈칸 문제' });
        }
        return mk(decStr(a) + (dsub ? ' − ' : ' + ') + decStr(b) + ' = ?', ans, decWrongs(dans),
          '소수점 자리를 맞춰 계산하면 ' + ans + '이에요.', '', { formLabel: '계산 문제' });
      }
      case 'polygon': {
        var sides = rr(3, 8);
        var names2 = { 3: '삼각형', 4: '사각형', 5: '오각형', 6: '육각형', 7: '칠각형', 8: '팔각형' };
        if (Math.random() < 0.35) {
          var otherNames = Object.keys(names2).map(function (k) { return names2[k]; })
            .filter(function (x) { return x !== names2[sides]; });
          return mk('변이 ' + sides + '개인 다각형의 이름은?', names2[sides],
            Util.shuffle(otherNames).slice(0, 3),
            '변이 ' + sides + '개면 ' + names2[sides] + '이에요.', '', { formLabel: '거꾸로 생각하기' });
        }
        if (diff < 2 || Math.random() < 0.5) {
          var askV = Math.random() < 0.5;
          ans = sides;
          return mk(names2[sides] + '의 ' + (askV ? '꼭짓점' : '변') + '은 몇 개일까요?', ans, numWrongs(ans),
            names2[sides] + '은 변과 꼭짓점이 모두 ' + sides + '개예요.', '',
            { formLabel: askV ? '꼭짓점 세기' : '변 세기' });
        }
        if (Math.random() < 0.4) {
          ans = sides * (sides - 3) / 2;
          return mk(names2[sides] + '의 대각선은 모두 몇 개일까요?', ans, numWrongs(ans, sides),
            '한 꼭짓점에서 ' + (sides - 3) + '개씩, 겹치는 것을 빼면 모두 ' + ans + '개예요.', '',
            { formLabel: '대각선 세기' });
        }
        ans = sides - 3;
        return mk(names2[sides] + '의 한 꼭짓점에서 그을 수 있는 대각선은 몇 개일까요?', ans, numWrongs(ans),
          '자기 자신과 이웃한 두 꼭짓점을 빼면 ' + sides + ' − 3 = ' + ans + '개예요.', '',
          { formLabel: '대각선 세기' });
      }
      case 'mixed': { /* 자연수 혼합 계산 */
        a = rr(2, 15); b = rr(2, 9); c = rr(2, 9);
        var form = ri(3);
        if (form === 0) { ans = a + b * c; return mk(a + ' + ' + b + ' × ' + c + ' = ?', ans, numWrongs(ans, b), '곱셈을 먼저 해요. ' + b + '×' + c + '=' + (b * c) + ', ' + a + '+' + (b * c) + '=' + ans + '!'); }
        if (form === 1) { ans = (a + b) * c; return mk('(' + a + ' + ' + b + ') × ' + c + ' = ?', ans, numWrongs(ans, c), '괄호 안을 먼저 해요. ' + (a + b) + '×' + c + '=' + ans + '!'); }
        if (form === 2 && Math.random() < 0.5) {
          ans = (a + b) * c;
          return mk('(□ + ' + b + ') × ' + c + ' = ' + ans + '  □는?', a, numWrongs(a, c),
            '괄호 안은 ' + (a + b) + '이어야 해요. □는 ' + a + '!', '', { formLabel: '빈칸 문제' });
        }
        var dvd = b * c; ans = dvd / b + a;
        return mk(dvd + ' ÷ ' + b + ' + ' + a + ' = ?', ans, numWrongs(ans, b), '나눗셈을 먼저 해요. ' + dvd + '÷' + b + '=' + c + ', ' + c + '+' + a + '=' + ans + '!');
      }
      case 'factor': {
        if (diff === 0) {
          a = rr(2, 9); b = rr(2, 9); n = a * b;
          ans = a;
          wrongs = [a + 1, a + 2, Math.max(1, a - 1)].filter(function (x) { return n % x !== 0; });
          while (wrongs.length < 3) wrongs.push(n + wrongs.length + 2);
          if (Math.random() < 0.4) {
            var mult = a * rr(3, 6);
            var mWrongs = [mult + 1, mult + a - 1, mult - 1].filter(function (x) { return x % a !== 0; });
            while (mWrongs.length < 3) mWrongs.push(mult + mWrongs.length + 2);
            return mk(a + '의 배수인 수는?', mult, mWrongs,
              mult + '은(는) ' + a + '×' + (mult / a) + '이라서 ' + a + '의 배수예요.', '',
              { formLabel: '배수 찾기' });
          }
          return mk(n + '의 약수인 수는?', ans, wrongs, n + '은(는) ' + a + '로 나누어떨어져요. ' + a + '는 ' + n + '의 약수!',
            '', { formLabel: '약수 찾기' });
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
        if (Math.random() < 0.4) {
          return mk('△ = □ × ' + mul + ' 이에요. △가 ' + ans + '일 때 □는?', a, numWrongs(a),
            ans + '÷' + mul + ' = ' + a + '이므로 □는 ' + a + '예요.',
            '□ 1 2 3 □\n△ ' + mul + ' ' + (mul * 2) + ' ' + (mul * 3) + ' ' + ans,
            { formLabel: '거꾸로 생각하기' });
        }
        return mk('□가 1씩 커질 때 △는 ' + mul + '씩 커져요. □가 ' + a + '일 때 △는?', ans, numWrongs(ans, mul),
          '△ = □ × ' + mul + ' 이에요. ' + a + '×' + mul + ' = ' + ans + '!', '□ 1 2 3 ' + a + '\n△ ' + mul + ' ' + (mul * 2) + ' ' + (mul * 3) + ' □',
          { formLabel: '대응 찾기' });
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
        if (Math.random() < 0.35) {
          var eqN = base, eqD = base + rr(1, 4), eqK = rr(2, 5);
          ans = (eqN * eqK) + '/' + (eqD * eqK);
          return mk(eqN + '/' + eqD + '와 크기가 같은 분수는?', ans,
            [(eqN + 1) + '/' + eqD, eqN + '/' + (eqD + 1), (eqN * eqK) + '/' + eqD],
            '분자와 분모에 같은 수 ' + eqK + '를 곱하면 크기가 같아요. ' + ans + '!',
            '', { formLabel: '같은 크기 찾기' });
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
        if (Math.random() < 0.3) {
          return mk(a + '/' + dd[0] + ' + □ = ' + ans + '  □는?', b + '/' + dd[1],
            [fracStr(b + 1, dd[1]), fracStr(Math.max(1, b - 1), dd[1]), b + '/' + (dd[1] + 1)],
            '통분해서 더하면 ' + ans + '예요. □는 ' + b + '/' + dd[1] + '!', '',
            { formLabel: '빈칸 문제' });
        }
        return mk(a + '/' + dd[0] + ' + ' + b + '/' + dd[1] + ' = ?', ans, wrongs,
          '통분하면 ' + (a * (lcm / dd[0])) + '/' + lcm + ' + ' + (b * (lcm / dd[1])) + '/' + lcm + ' = ' + ans + '예요.',
          '', { formLabel: '계산 문제' });
      }
      case 'area': {
        var form2 = ri(3);
        a = rr(3, 15); b = rr(3, 12);
        if (form2 === 0) { ans = a * b; return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm인 직사각형의 넓이는 몇 cm²일까요?', ans, numWrongs(ans, a), '직사각형 넓이 = 가로 × 세로 = ' + a + '×' + b + ' = ' + ans + 'cm²!'); }
        if (form2 === 1) { ans = (a + b) * 2; return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm인 직사각형의 둘레는 몇 cm일까요?', ans, numWrongs(ans, 2), '둘레 = (가로+세로)×2 = ' + ans + 'cm!'); }
        if (form2 === 2 && Math.random() < 0.4) {
          ans = b;
          return mk('넓이가 ' + (a * b) + 'cm²이고 가로가 ' + a + 'cm인 직사각형의 세로는 몇 cm일까요?', ans,
            numWrongs(ans), (a * b) + '÷' + a + ' = ' + b + 'cm예요.', '',
            { formLabel: '거꾸로 생각하기' });
        }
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
        if (mode === '반올림' && Math.random() < 0.35) {
          var target100 = rr(2, 9) * 100;
          var okN = target100 + rr(-40, 40);
          return mk('백의 자리까지 반올림하면 ' + target100 + '이 되는 수는?', okN,
            [target100 + 60, target100 - 60, target100 + 90],
            okN + '은(는) ' + target100 + '에 가까워서 반올림하면 ' + target100 + '이에요.', '',
            { formLabel: '거꾸로 생각하기' });
        }
        return mk(n + '을(를) 백의 자리까지 ' + mode + '하면?', ans, wrongs,
          mode + '하면 ' + ans + '이에요. (십의 자리 숫자는 ' + tensDigit + ')', '',
          { formLabel: '어림하기' });
      }
      case 'fracMul': {
        var d3 = rr(2, 9), n3 = rr(1, d3 + 3);
        if (diff === 0 || Math.random() < 0.5) {
          var k2 = rr(2, 6);
          ans = fracStr(n3 * k2, d3);
          if (Math.random() < 0.3) {
            return mk(n3 + '/' + d3 + ' × □ = ' + ans + '  □는?', k2, numWrongs(k2),
              n3 + '/' + d3 + '×' + k2 + ' = ' + ans + '이므로 □는 ' + k2 + '예요.', '',
              { formLabel: '빈칸 문제' });
          }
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
          if (Math.random() < 0.3) {
            return mk(decStr(a) + ' × □ = ' + ans + '  □는?', b, numWrongs(b),
              decStr(a) + '×' + b + ' = ' + ans + '이므로 □는 ' + b + '예요.', '',
              { formLabel: '빈칸 문제' });
          }
          return mk(decStr(a) + ' × ' + b + ' = ?', ans, decWrongs(parseFloat(ans)),
            '자연수처럼 곱하고 소수점을 맞춰요. 답은 ' + ans + '!', '', { formLabel: '계산 문제' });
        }
        b = rr(11, 55) / 10;
        ans = decStr(Math.round(a * b * 100) / 100);
        if (Math.random() < 0.3) {
          return mk(decStr(a) + ' × □ = ' + ans + '  □는?', decStr(b), decWrongs(b),
            decStr(a) + '×' + decStr(b) + ' = ' + ans + '이므로 □는 ' + decStr(b) + '예요.', '',
            { formLabel: '빈칸 문제' });
        }
        return mk(decStr(a) + ' × ' + decStr(b) + ' = ?', ans, decWrongs(parseFloat(ans)),
          '소수점 아래 자리 수를 세어 찍으면 ' + ans + '예요.', '', { formLabel: '계산 문제' });
      }
      case 'cuboid': {
        /* 직육면체·부피 단원에도 전개도 조작형을 섞는다(겉넓이 이해와 연결) */
        if (Math.random() < (opt.volume ? 0.2 : 0.35)) return geoNetQuestion(diff);
        if (diff === 0) {
          var cForm2 = ri(3);
          if (cForm2 === 1) {
            return mk('면이 6개, 모서리가 12개, 꼭짓점이 8개인 입체도형은?', '직육면체',
              ['원기둥', '삼각기둥', '구'],
              '면 6개·모서리 12개·꼭짓점 8개는 직육면체예요.', '🧊', { formLabel: '거꾸로 생각하기' });
          }
          if (cForm2 === 2) {
            return mk('직육면체의 면과 꼭짓점을 모두 더하면 몇 개일까요?', 14, numWrongs(14, 2),
              '면 6개 + 꼭짓점 8개 = 14개예요.', '🧊', { formLabel: '모두 세기' });
          }
          var part = pick([['면', 6], ['모서리', 12], ['꼭짓점', 8]]);
          return mk('직육면체의 ' + part[0] + '은(는) 몇 개일까요?', part[1], numWrongs(part[1], 2),
            '직육면체는 면 6개, 모서리 12개, 꼭짓점 8개예요.', '🧊', { formLabel: '개념 확인' });
        }
        a = rr(2, 9); b = rr(2, 8); c = rr(2, 7);
        if (Math.random() < 0.3) {
          ans = a * b;
          return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm인 직육면체 한 면의 넓이는 몇 cm²일까요?', ans,
            numWrongs(ans, a), '한 면의 넓이 = 가로 × 세로 = ' + a + '×' + b + ' = ' + ans + 'cm²!',
            '🧊', { formLabel: '한 면 넓이' });
        }
        if (opt.volume) {
          ans = a * b * c;
          if (Math.random() < 0.4) {
            return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 상자에 물을 가득 채우면 몇 cm³일까요?', ans,
              numWrongs(ans, a * b), '부피 = 가로 × 세로 × 높이 = ' + ans + 'cm³!', '📦',
              { formLabel: '이야기 문제' });
          }
          return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 부피는 몇 cm³일까요?', ans, numWrongs(ans, a * b),
            '부피 = 가로 × 세로 × 높이 = ' + ans + 'cm³!', '', { formLabel: '부피 구하기' });
        }
        ans = 2 * (a * b + b * c + c * a);
        if (Math.random() < 0.4) {
          return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 상자를 포장지로 감싸려면 포장지가 몇 cm² 필요할까요?', ans,
            numWrongs(ans, 10), '여섯 면의 넓이를 모두 더하면 ' + ans + 'cm²예요!', '🎁',
            { formLabel: '이야기 문제' });
        }
        return mk('가로 ' + a + 'cm, 세로 ' + b + 'cm, 높이 ' + c + 'cm인 직육면체의 겉넓이는 몇 cm²일까요?', ans, numWrongs(ans, 10),
          '마주 보는 면끼리 같아요. 겉넓이는 ' + ans + 'cm²!', '', { formLabel: '겉넓이 구하기' });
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
        if (Math.random() < 0.35) {
          var shownVals = vals.slice(0, cnt - 1).join(', ') + ', □';
          return mk(shownVals + ' 의 평균이 ' + avg + '이에요. □는?', vals[cnt - 1], numWrongs(vals[cnt - 1]),
            '모두 더하면 ' + (avg * cnt) + '이어야 해요. □는 ' + vals[cnt - 1] + '!', '',
            { formLabel: '빈칸 문제' });
        }
        return mk(vals.join(', ') + ' 의 평균은?', ans, numWrongs(ans),
          '모두 더해 ' + (avg * cnt) + ', ' + cnt + '로 나누면 평균 ' + avg + '예요.', '',
          { formLabel: '평균 구하기' });
      }
      case 'fracDiv': {
        var d5 = rr(2, 9), n5 = rr(1, d5 + 2);
        var form3 = diff === 0 ? 0 : ri(3);
        if (form3 === 0) {
          var k3 = rr(2, 6);
          ans = fracStr(n5, d5 * k3);
          if (Math.random() < 0.3) {
            return mk(n5 + '/' + d5 + ' ÷ □ = ' + ans + '  □는?', k3, numWrongs(k3),
              n5 + '/' + d5 + '÷' + k3 + ' = ' + ans + '이므로 □는 ' + k3 + '예요.', '',
              { formLabel: '빈칸 문제' });
          }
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
          if (Math.random() < 0.3) {
            return mk(decStr(a) + ' ÷ □ = ' + ans + '  □는?', b, numWrongs(b),
              ans + '×' + b + ' = ' + decStr(a) + '이므로 □는 ' + b + '예요.', '',
              { formLabel: '빈칸 문제' });
          }
          return mk(decStr(a) + ' ÷ ' + b + ' = ?', ans, decWrongs(qq),
            '소수점을 맞춰 나누면 ' + ans + '예요.', '', { formLabel: '계산 문제' });
        }
        b = rr(2, 9) / 10; var qq2 = rr(3, 25);
        a = Math.round(b * qq2 * 100) / 100;
        ans = qq2;
        if (Math.random() < 0.3) {
          return mk('□ ÷ ' + decStr(b) + ' = ' + qq2 + '  □는?', decStr(a), decWrongs(a),
            decStr(b) + '×' + qq2 + ' = ' + decStr(a) + '이므로 □는 ' + decStr(a) + '예요.', '',
            { formLabel: '빈칸 문제' });
        }
        return mk(decStr(a) + ' ÷ ' + decStr(b) + ' = ?', ans, numWrongs(ans),
          '두 수에 10을 곱해 자연수 나눗셈으로 바꿔요. 답은 ' + ans + '!', '', { formLabel: '계산 문제' });
      }
      case 'ratio': {
        var total = pick([10, 20, 25, 50, 100, 200]);
        var part3 = rr(1, total - 1);
        var pct = part3 / total * 100;
        if (pct !== Math.floor(pct)) return gen('ratio', opt, diff);
        ans = pct + '%';
        wrongs = [(pct + 10) + '%', Math.max(0, pct - 10) + '%', part3 + '%'];
        if (Math.random() < 0.35) {
          return mk('전체 ' + total + '명의 ' + pct + '%는 몇 명일까요?', part3, numWrongs(part3, 5),
            total + '×' + (pct / 100) + ' = ' + part3 + '명이에요.', '', { formLabel: '거꾸로 생각하기' });
        }
        return mk('전체 ' + total + '명 중 ' + part3 + '명은 전체의 몇 %일까요?', ans, wrongs,
          part3 + '÷' + total + ' = ' + (pct / 100) + ' 이므로 ' + pct + '%예요.', '',
          { formLabel: '백분율 구하기' });
      }
      case 'graphPct': {
        var total2 = pick([20, 40, 50, 100, 200]);
        var pct2 = pick([10, 20, 25, 30, 40, 50, 60, 75, 80]);
        ans = total2 * pct2 / 100;
        if (ans !== Math.floor(ans)) return gen('graphPct', opt, diff);
        if (Math.random() < 0.35) {
          return mk('전체 ' + total2 + '명 중 어떤 항목이 ' + ans + '명이에요. 띠그래프에서 이 항목은 몇 %일까요?',
            pct2 + '%', [(pct2 + 10) + '%', Math.max(0, pct2 - 10) + '%', ans + '%'],
            ans + '÷' + total2 + ' = ' + (pct2 / 100) + ' 이므로 ' + pct2 + '%예요.', '📊',
            { formLabel: '거꾸로 읽기' });
        }
        return mk('띠그래프에서 어떤 항목이 ' + pct2 + '%예요. 전체가 ' + total2 + '명이라면 이 항목은 몇 명일까요?',
          ans, numWrongs(ans, 5), total2 + '의 ' + pct2 + '%는 ' + ans + '명이에요.', '📊',
          { formLabel: '그래프 읽기' });
      }
      case 'mixedFracDec': {
        var d7 = pick([2, 4, 5, 10, 20, 25]);
        n = rr(1, d7 - 1);
        ans = decStr(n / d7);
        if (Math.random() < 0.4) {
          return mk(ans + '을(를) 분수로 나타내면?', fracStr(n, d7),
            [fracStr(n + 1, d7), fracStr(n, d7 + 1), fracStr(d7, n + d7)],
            ans + ' = ' + n + '/' + d7 + ' = ' + fracStr(n, d7) + '이에요.', '',
            { formLabel: '거꾸로 바꾸기' });
        }
        return mk(n + '/' + d7 + '을(를) 소수로 나타내면?', ans, decWrongs(parseFloat(ans)),
          n + '÷' + d7 + ' = ' + ans + '예요.', '', { formLabel: '분수를 소수로' });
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
        if (Math.random() < 0.35) {
          ans = decStr(Math.round(2 * 3.14 * r2 * 100) / 100);
          return mk('지름이 ' + (r2 * 2) + 'cm인 원의 원주는 몇 cm일까요? (원주율 3.14)', ans, decWrongs(parseFloat(ans)),
            '원주 = 지름 × 3.14 = ' + (r2 * 2) + '×3.14 = ' + ans + 'cm!', '⭕',
            { formLabel: '지름으로 구하기' });
        }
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
      ['도형을 밀거나 뒤집거나 돌려도 변하지 않는 것은?', '모양과 크기', ['위치', '방향', '색깔만'], '움직여도 모양과 크기는 그대로예요.', '🔺'],
      ['오른쪽으로 쓱 옮기는 움직임은?', '밀기', ['뒤집기', '돌리기', '늘리기'], '모양 그대로 위치만 옮기면 밀기예요.', '➡️'],
      ['위아래가 바뀌어 거울처럼 보이는 움직임은?', '뒤집기', ['밀기', '돌리기', '줄이기'], '좌우나 위아래가 바뀌면 뒤집기예요.', '🪞'],
      ['시계 바늘처럼 빙글 도는 움직임은?', '돌리기', ['밀기', '뒤집기', '접기'], '중심을 기준으로 도는 것은 돌리기예요.', '🔄'],
      ['도형을 뒤집으면 달라지는 것은?', '방향', ['모양', '크기', '변의 길이'], '뒤집으면 방향만 바뀌고 모양·크기는 그대로예요.', '🔺']
    ],
    triangle: [
      ['두 변의 길이가 같은 삼각형은?', '이등변삼각형', ['정삼각형', '직각삼각형', '둔각삼각형'], '두 변이 같으면 이등변삼각형이에요.', '🔺'],
      ['세 변의 길이가 모두 같은 삼각형은?', '정삼각형', ['이등변삼각형', '직각삼각형', '예각삼각형'], '세 변이 모두 같으면 정삼각형이에요.', '🔺'],
      ['한 각이 직각(90°)인 삼각형은?', '직각삼각형', ['예각삼각형', '둔각삼각형', '정삼각형'], '직각이 하나 있으면 직각삼각형이에요.', '📐'],
      ['삼각형의 세 각의 합은 몇 도일까요?', '180°', ['90°', '270°', '360°'], '어떤 삼각형이든 세 각의 합은 180°예요.', '🔺'],
      ['세 각이 모두 예각인 삼각형은?', '예각삼각형', ['직각삼각형', '둔각삼각형', '정삼각형'], '세 각이 모두 90°보다 작으면 예각삼각형이에요.', '🔺'],
      ['한 각이 둔각(90°보다 큼)인 삼각형은?', '둔각삼각형', ['예각삼각형', '직각삼각형', '이등변삼각형'], '둔각이 하나 있으면 둔각삼각형이에요.', '🔺'],
      ['정삼각형의 한 각은 몇 도일까요?', '60°', ['90°', '45°', '30°'], '세 각이 같고 합이 180°라서 한 각은 60°예요.', '🔺'],
      ['이등변삼각형에서 길이가 같은 것은?', '두 변', ['세 변 모두', '한 변만', '변은 다 달라요'], '이등변삼각형은 두 변의 길이가 같아요.', '🔺']
    ],
    quad: [
      ['마주 보는 두 쌍의 변이 서로 평행한 사각형은?', '평행사변형', ['사다리꼴', '마름모', '직사각형'], '두 쌍 다 평행하면 평행사변형이에요.', '▱'],
      ['네 변의 길이가 모두 같은 사각형은?', '마름모', ['평행사변형', '사다리꼴', '직사각형'], '네 변이 모두 같으면 마름모예요.', '🔷'],
      ['한 쌍의 변만 서로 평행한 사각형은?', '사다리꼴', ['평행사변형', '마름모', '정사각형'], '한 쌍만 평행하면 사다리꼴이에요.', '⏢'],
      ['사각형의 네 각의 합은 몇 도일까요?', '360°', ['180°', '270°', '90°'], '사각형 네 각의 합은 360°예요.', '🟦'],
      ['네 각이 모두 직각인 사각형은?', '직사각형', ['마름모', '사다리꼴', '평행사변형'], '네 각이 모두 90°면 직사각형이에요.', '🟦'],
      ['네 변과 네 각이 모두 같은 사각형은?', '정사각형', ['직사각형', '마름모', '사다리꼴'], '변도 각도 모두 같으면 정사각형이에요.', '🟦'],
      ['평행사변형에서 마주 보는 변은?', '길이가 같아요', ['길이가 달라요', '항상 수직이에요', '만나서 만나요'], '평행사변형은 마주 보는 변의 길이가 같아요.', '▱'],
      ['마름모의 네 변은?', '길이가 모두 같아요', ['두 개만 같아요', '모두 달라요', '한 개만 길어요'], '마름모는 네 변의 길이가 모두 같아요.', '🔷']
    ],
    symmetry: [
      ['정사각형의 대칭축은 몇 개일까요?', '4개', ['2개', '3개', '1개'], '정사각형은 가로·세로·대각선 2개, 모두 4개예요.', '🟦'],
      ['원의 대칭축은 몇 개일까요?', '무수히 많아요', ['1개', '2개', '4개'], '원은 중심을 지나는 모든 직선이 대칭축이에요.', '⭕'],
      ['모양과 크기가 똑같아 포개어지는 두 도형은?', '합동', ['대칭', '평행', '수직'], '똑같이 포개어지면 합동이에요.', '🔺🔺'],
      ['접었을 때 완전히 겹치는 도형을 무엇이라고 할까요?', '선대칭도형', ['점대칭도형', '합동', '다각형'], '접어서 겹치면 선대칭도형이에요.', '🦋'],
      ['180° 돌렸을 때 처음과 겹치는 도형은?', '점대칭도형', ['선대칭도형', '합동', '다각형'], '반 바퀴 돌려 겹치면 점대칭도형이에요.', '🔄'],
      ['정삼각형의 대칭축은 몇 개일까요?', '3개', ['1개', '2개', '6개'], '정삼각형은 꼭짓점마다 하나씩, 대칭축이 3개예요.', '🔺'],
      ['합동인 두 도형에서 같은 것은?', '모양과 크기', ['위치', '방향만', '색깔만'], '합동은 모양과 크기가 똑같아요.', '🔺🔺'],
      ['대칭축을 따라 접으면 겹치는 부분은?', '모양과 크기가 같아요', ['한쪽이 더 커요', '색이 바뀌어요', '겹치지 않아요'], '선대칭도형은 접으면 두 부분이 똑같이 겹쳐요.', '🦋']
    ],
    cylinder: [
      ['원기둥의 밑면은 어떤 모양일까요?', '원', ['삼각형', '사각형', '직사각형'], '원기둥의 두 밑면은 똑같은 원이에요.', '🥫'],
      ['원뿔의 꼭짓점은 몇 개일까요?', '1개', ['0개', '2개', '3개'], '원뿔은 뾰족한 꼭짓점이 1개예요.', '🍦'],
      ['구의 중심에서 겉면까지의 거리는?', '어디서나 같아요', ['위쪽이 길어요', '아래쪽이 길어요', '잴 수 없어요'], '구는 중심에서 겉면까지 거리가 모두 같아요.', '⚽'],
      ['원기둥의 옆면을 펼치면 어떤 모양일까요?', '직사각형', ['원', '삼각형', '사다리꼴'], '원기둥 옆면은 펼치면 직사각형이 돼요.', '🥫'],
      ['원기둥의 밑면은 몇 개일까요?', '2개', ['1개', '3개', '0개'], '원기둥은 위아래에 똑같은 원 밑면이 2개예요.', '🥫'],
      ['원뿔의 밑면은 어떤 모양일까요?', '원', ['삼각형', '사각형', '직사각형'], '원뿔의 밑면은 원이에요.', '🍦'],
      ['공처럼 둥근 입체도형의 이름은?', '구', ['원기둥', '원뿔', '각기둥'], '어느 쪽에서 봐도 원으로 보이는 도형은 구예요.', '⚽'],
      ['원뿔의 옆면을 펼치면 어떤 모양일까요?', '부채꼴', ['직사각형', '원', '삼각형'], '원뿔 옆면은 펼치면 부채꼴이 돼요.', '🍦']
    ],
    chance: [
      ['주사위를 던져 7이 나올 가능성은?', '불가능해요', ['확실해요', '반반이에요', '아마도요'], '주사위 눈은 1~6이라 7은 나올 수 없어요.', '🎲'],
      ['해가 동쪽에서 뜰 가능성은?', '확실해요', ['불가능해요', '반반이에요', '모르겠어요'], '해는 매일 동쪽에서 떠요. 확실해요!', '🌅'],
      ['동전을 던져 앞면이 나올 가능성은?', '반반이에요', ['확실해요', '불가능해요', '조금이에요'], '앞면과 뒷면, 두 가지 중 하나라 반반이에요.', '🪙'],
      ['주사위를 던져 1부터 6 중 하나가 나올 가능성은?', '확실해요', ['불가능해요', '반반이에요', '아마도요'], '주사위 눈은 1~6이라 반드시 그중 하나가 나와요.', '🎲'],
      ['빨간 공만 든 주머니에서 파란 공을 뽑을 가능성은?', '불가능해요', ['확실해요', '반반이에요', '조금이에요'], '파란 공이 없으니 뽑을 수 없어요.', '🔴'],
      ['내일 비가 올 가능성은 어떻게 말하면 좋을까요?', '아마도요', ['확실해요', '불가능해요', '반반이에요'], '날씨는 확실하지 않으니 “아마도”라고 말해요.', '🌧️'],
      ['주사위를 던져 짝수가 나올 가능성은?', '반반이에요', ['확실해요', '불가능해요', '조금이에요'], '짝수는 2, 4, 6으로 여섯 개 중 세 개라 반반이에요.', '🎲']
    ]
  };

  /* ══════════ 🏷️ 오답 유형 태그 ══════════
     오답마다 단원/연산 종류 태그를 붙여 유형별 복습·부모 기록에 쓴다.
     예전 오답(태그 없음)은 단원 id와 문제 글자로 유형을 추정해 채운다. */
  var TAG_LABELS = {
    add: '덧셈', sub: '뺄셈', mul: '곱셈', div: '나눗셈', mixed: '혼합 계산',
    fraction: '분수', decimal: '소수', number: '수와 자리값', geometry: '평면도형',
    area: '둘레·넓이', 'geo-move': '도형 이동', 'geo-symmetry': '대칭',
    'geo-congruent': '합동', 'geo-solid': '입체도형', 'geo-net': '전개도',
    measure: '측정·단위', time: '시계·시간', graph: '표·그래프', average: '평균',
    pattern: '규칙 찾기', ratio: '비·백분율', chance: '가능성', etc: '기타'
  };
  function tagLabel(tag) { return TAG_LABELS[tag] || TAG_LABELS.etc; }
  function tagForBank(bank, qText) {
    if (bank === 'move') return 'geo-move';
    if (bank === 'symmetry') return /합동|포개어/.test(qText || '') ? 'geo-congruent' : 'geo-symmetry';
    if (bank === 'cylinder') return 'geo-solid';
    if (bank === 'chance') return 'chance';
    return 'geometry';
  }
  function tagForUnitKind(kind, opt, qText) {
    opt = opt || {}; qText = qText || '';
    switch (kind) {
      case 'addsub': return qText.indexOf('−') >= 0 ? 'sub' : 'add';
      case 'mulIntro': case 'gugu': case 'mul': return 'mul';
      case 'div': return 'div';
      case 'mixed': return 'mixed';
      case 'fracIntro': case 'fracAddSame': case 'fracReduce': case 'fracAddDiff':
      case 'fracMul': case 'fracDiv': return 'fraction';
      case 'decAdd': case 'decMul': case 'decDiv': case 'mixedFracDec': return 'decimal';
      case 'count': case 'order': case 'compareNum': case 'makeNum': case 'place':
      case 'bignum': case 'factor': case 'round': return 'number';
      case 'shape': case 'polygon': case 'angle': case 'circle': return 'geometry';
      case 'area': case 'circleArea': return 'area';
      case 'geoMove': return 'geo-move';
      case 'geoSym': return /합동/.test(qText) ? 'geo-congruent' : 'geo-symmetry';
      case 'geoSolid': case 'geoCylinder': case 'cuboid': case 'prism': return 'geo-solid';
      case 'compareUnit': case 'length': case 'unitConv': return 'measure';
      case 'clock': case 'timeCalc': return 'time';
      case 'graph': return 'graph';
      case 'graphPct': case 'ratio': case 'proportion': return 'ratio';
      case 'average': return 'average';
      case 'pattern': case 'rule': case 'correspond': return 'pattern';
      case 'concept': return tagForBank(opt.bank, qText);
      default: return 'etc';
    }
  }
  /* 예전 오답 데이터에서 유형 추정: 단원 → 문제 글자 순으로 본다 */
  function inferWrongTag(w) {
    if (!w || typeof w !== 'object') return 'etc';
    if (w.tag && TAG_LABELS[w.tag]) return w.tag;
    var unit = w.unitId ? unitOf(w.unitId) : null;
    if (unit) {
      var t = tagForUnitKind(unit.kind, unit.opt, w.q || '');
      /* 도형 단원의 예전 개념 문제도 글자로 세분한다(정답에만 단어가 있는 경우 포함) */
      var qt = String(w.q || '') + ' ' + String(w.ans || '');
      if (/전개도/.test(qt)) return 'geo-net';
      if (/합동|포개어/.test(qt)) return 'geo-congruent';
      if (/대칭/.test(qt)) return 'geo-symmetry';
      return t;
    }
    var q = String(w.q || '') + ' ' + String(w.ans || '');
    if (/전개도/.test(q)) return 'geo-net';
    if (/합동/.test(q)) return 'geo-congruent';
    if (/대칭/.test(q)) return 'geo-symmetry';
    if (/뒤집|돌리|밀기|거울/.test(q)) return 'geo-move';
    if (/각기둥|각뿔|원기둥|원뿔|직육면체|입체/.test(q)) return 'geo-solid';
    if (/\d+\s*\/\s*\d+/.test(q)) return 'fraction';
    if (q.indexOf('×') >= 0) return 'mul';
    if (q.indexOf('÷') >= 0) return 'div';
    if (q.indexOf('%') >= 0) return 'ratio';
    if (/몇 시|시계|시간은 몇 분/.test(q)) return 'time';
    if (q.indexOf('+') >= 0) return 'add';
    if (q.indexOf('−') >= 0 || /\d\s*-\s*\d/.test(q)) return 'sub';
    return 'etc';
  }
  /* 오답 목록 마이그레이션: 새 필드만 채우고 기존 값은 건드리지 않는다 */
  function migrateWrongs(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (w) {
      if (!w || typeof w !== 'object' || w.q == null || w.ans == null) return;
      if (!w.key) w.key = String(w.q) + '|' + String(w.ans);
      if (!Array.isArray(w.choices) || !w.choices.length) w.choices = [String(w.ans)];
      if (typeof w.explain !== 'string') w.explain = '';
      if (typeof w.visual !== 'string') w.visual = '';
      if (typeof w.tries !== 'number' || w.tries < 1) w.tries = 1;
      w.tag = inferWrongTag(w);
      w.tagLabel = tagLabel(w.tag);
      out.push(w);
    });
    return out;
  }
  function wrongTypeCounts(list) {
    var by = {}, order = [];
    migrateWrongs(list || []).forEach(function (w) {
      if (!by[w.tag]) { by[w.tag] = { tag: w.tag, label: w.tagLabel, count: 0 }; order.push(by[w.tag]); }
      by[w.tag].count++;
    });
    return order.sort(function (a, b) { return b.count - a.count || (a.label < b.label ? -1 : 1); });
  }

  /* ══════════ 🔷 도형 조작형 문제 (SVG) ══════════
     도형은 좌표로 정의하고 이동·대칭·합동·전개도를 좌표 계산으로 만들어
     정답이 계산으로 보장된다. 보기 라벨(ㄱㄴㄷㄹ)은 섞은 뒤에 붙여
     라벨 자체가 정답 힌트가 되지 않게 한다. */
  var GEO_LABELS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ'];
  var GEO_SHAPES = [
    { name: '깃발', pts: [[28, 84], [28, 16], [74, 30], [28, 46]], dot: [36, 30] },
    /* 화살표는 위아래 대칭이라 흰 점을 축에서 벗어나게 둬 뒤집기/돌리기를 구분한다 */
    { name: '화살표', pts: [[14, 38], [54, 38], [54, 18], [86, 50], [54, 82], [54, 62], [14, 62]], dot: [30, 45] },
    { name: 'ㄴ자', pts: [[24, 14], [46, 14], [46, 64], [80, 64], [80, 86], [24, 86]], dot: [35, 30] },
    { name: '계단', pts: [[14, 86], [14, 64], [38, 64], [38, 42], [62, 42], [62, 20], [86, 20], [86, 86]], dot: [26, 75] },
    { name: '삼각형', pts: [[22, 84], [34, 18], [84, 84]], dot: [40, 68] }
  ];
  function r1(v) { return Math.round(v * 10) / 10; }
  function scalePts(pts, s) { return pts.map(function (p) { return [r1(50 + (p[0] - 50) * s), r1(50 + (p[1] - 50) * s)]; }); }
  function scalePt(p, s) { return [r1(50 + (p[0] - 50) * s), r1(50 + (p[1] - 50) * s)]; }
  function ptsSig(pts) {
    return pts.map(function (p) { return r1(p[0]) + ',' + r1(p[1]); }).sort().join(' ');
  }
  function xformPt(p, op) {
    var x = p[0], y = p[1];
    switch (op) {
      case 'slideR': return [x + 16, y];
      case 'slideL': return [x - 16, y];
      case 'slideU': return [x, y - 16];
      case 'slideD': return [x, y + 16];
      case 'flipH': return [100 - x, y];
      case 'flipV': return [x, 100 - y];
      case 'rot90': return [100 - y, x];
      case 'rot180': return [100 - x, 100 - y];
      case 'rot270': return [y, 100 - x];
      default: return [x, y];
    }
  }
  function xformPts(pts, ops) {
    var out = pts;
    (Array.isArray(ops) ? ops : [ops]).forEach(function (op) {
      out = out.map(function (p) { return xformPt(p, op); });
    });
    return out.map(function (p) { return [r1(p[0]), r1(p[1])]; });
  }
  var OP_LABEL = {
    slideR: '오른쪽으로 밀기', slideL: '왼쪽으로 밀기', slideU: '위쪽으로 밀기', slideD: '아래쪽으로 밀기',
    flipH: '좌우로 뒤집기', flipV: '위아래로 뒤집기',
    rot90: '시계 방향으로 90° 돌리기', rot180: '180° 돌리기', rot270: '시계 방향으로 270° 돌리기'
  };
  function opCategory(op) {
    return op.indexOf('slide') === 0 ? '밀기' : op.indexOf('flip') === 0 ? '뒤집기' : '돌리기';
  }
  function ptsAttr(pts, dx, dy) {
    return pts.map(function (p) { return r1(p[0] + (dx || 0)) + ',' + r1(p[1] + (dy || 0)); }).join(' ');
  }
  /* 도형 한 개 SVG. extra는 축 점선·화살표 같은 덧그림 문자열 */
  function svgPoly(pts, dot, fill, maxW, extra) {
    return '<svg viewBox="0 0 100 100" style="width:100%;max-width:' + (maxW || 84) + 'px;height:auto;display:block;margin:0 auto" role="img" aria-label="도형 그림">' +
      '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>' +
      '<polygon points="' + ptsAttr(pts) + '" fill="' + (fill || '#ffd93d') + '" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
      (dot ? '<circle cx="' + r1(dot[0]) + '" cy="' + r1(dot[1]) + '" r="4.5" fill="#fff" stroke="#14532d" stroke-width="2.5"/>' : '') +
      (extra || '') + '</svg>';
  }
  /* 보기 그림 4개짜리 문제: 섞은 뒤 ㄱㄴㄷㄹ 라벨을 붙인다 */
  function mkSvgChoice(qText, items, explain, visualSvg, tag, meta) {
    var shuffled = Util.shuffle(items.slice());
    var choiceSvg = {}, ans = '', wrongs = [], choiceMeta = {};
    shuffled.forEach(function (it, i) {
      var label = GEO_LABELS[i];
      choiceSvg[label] = it.svg;
      if (it.meta !== undefined) choiceMeta[label] = it.meta;
      if (it.ok) ans = label; else wrongs.push(label);
    });
    if (meta) meta.choice = choiceMeta;
    var q = mk(qText, ans, wrongs, explain, '', { visualSvg: visualSvg || '', choiceSvg: choiceSvg, tag: tag, meta: meta || null });
    q.choices = GEO_LABELS.slice(0, items.length); /* 보기 순서는 ㄱㄴㄷㄹ 고정, 정답 위치만 무작위 */
    return q;
  }

  /* ── 평면도형의 이동 ── */
  function geoMove(diff) {
    var sh = pick(GEO_SHAPES);
    var base = scalePts(sh.pts, 0.72), dot = scalePt(sh.dot, 0.72);
    var type = pick(diff === 0 ? ['result', 'result', 'name']
      : diff === 1 ? ['result', 'result', 'result', 'name']
      : ['result', 'result', 'double', 'name']);
    if (type === 'name') {
      var ops = diff === 0 ? ['slideR', 'flipH', 'rot90'] : ['slideU', 'flipV', 'rot180', 'flipH', 'rot90'];
      var op = pick(ops), after = xformPts(base, op), afterDot = xformPts([dot], op)[0];
      var visual = '<svg viewBox="0 0 220 100" style="width:100%;max-width:260px;height:auto;display:block;margin:0 auto" role="img" aria-label="움직이기 전과 후">' +
        '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/><rect x="122" y="2" width="96" height="96" rx="14" fill="#fff8e1"/>' +
        '<polygon points="' + ptsAttr(base) + '" fill="#ffd93d" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
        '<circle cx="' + dot[0] + '" cy="' + dot[1] + '" r="4.5" fill="#fff" stroke="#14532d" stroke-width="2.5"/>' +
        '<text x="110" y="60" font-size="26" text-anchor="middle" fill="#ffffff">→</text>' +
        '<polygon points="' + ptsAttr(after, 120, 0) + '" fill="#ffb74d" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
        '<circle cx="' + (afterDot[0] + 120) + '" cy="' + afterDot[1] + '" r="4.5" fill="#fff" stroke="#14532d" stroke-width="2.5"/></svg>';
      var cat = opCategory(op);
      return mk('왼쪽 도형이 오른쪽처럼 움직였어요. 어떻게 움직인 걸까요?', cat,
        ['밀기', '뒤집기', '돌리기', '늘리기'].filter(function (x) { return x !== cat; }),
        OP_LABEL[op] + '를 했어요. 그래서 「' + cat + '」예요. 모양과 크기는 그대로예요.', '',
        { visualSvg: visual, tag: 'geo-move', meta: { t: 'move-name', base: base, dot: dot, after: after, op: op } });
    }
    var opPool = diff === 0 ? ['slideR', 'slideL', 'slideU', 'flipH', 'rot90']
      : diff === 1 ? ['slideR', 'slideL', 'slideU', 'slideD', 'flipH', 'flipV', 'rot90', 'rot180']
      : ['flipH', 'flipV', 'rot90', 'rot180', 'rot270', 'slideR', 'slideD'];
    var seq = [pick(opPool)], label = OP_LABEL[seq[0]];
    if (type === 'double') {
      seq = [pick(['flipH', 'flipV']), pick(['rot90', 'rot270'])];
      label = OP_LABEL[seq[0]] + '를 한 뒤 ' + OP_LABEL[seq[1]];
    }
    var correct = xformPts(base, seq), correctDot = xformPts([dot], seq)[0];
    var seen = {}; seen[ptsSig(correct)] = 1;
    var items = [{ svg: svgPoly(correct, correctDot, '#ffb74d', 84), ok: true, meta: correct }];
    var candOps = Util.shuffle(['slideR', 'slideL', 'slideU', 'slideD', 'flipH', 'flipV', 'rot90', 'rot180', 'rot270', 'same']
      .filter(function (o) { return seq.indexOf(o) < 0; }));
    if (type === 'double') candOps = [seq[1], seq[0]].concat(candOps);
    for (var i = 0; i < candOps.length && items.length < 4; i++) {
      var cand = xformPts(base, candOps[i]);
      if (seen[ptsSig(cand)]) continue;
      seen[ptsSig(cand)] = 1;
      items.push({ svg: svgPoly(cand, xformPts([dot], candOps[i])[0], '#ffb74d', 84), ok: false, meta: cand });
    }
    var hint = seq[0] === 'flipH' ? '<line x1="50" y1="4" x2="50" y2="96" stroke="#e53935" stroke-width="2.5" stroke-dasharray="6 5"/>'
      : seq[0] === 'flipV' ? '<line x1="4" y1="50" x2="96" y2="50" stroke="#e53935" stroke-width="2.5" stroke-dasharray="6 5"/>'
      : seq[0].indexOf('rot') === 0 ? '<text x="84" y="24" font-size="22" text-anchor="middle" fill="#e53935">↻</text>'
      : '<text x="84" y="24" font-size="20" text-anchor="middle" fill="#e53935">' +
        ({ slideR: '→', slideL: '←', slideU: '↑', slideD: '↓' })[seq[0]] + '</text>';
    return mkSvgChoice(sh.name + ' 도형을 ' + label + '를 하면 어떤 모습일까요? 흰 점의 자리도 살펴봐요.',
      items,
      label + '를 하면 흰 점이 정답 그림의 자리로 가요. 모양과 크기는 변하지 않아요.',
      svgPoly(base, dot, '#ffd93d', 124, hint), 'geo-move',
      { t: 'move', base: base, dot: dot, ops: seq });
  }

  /* ── 합동과 대칭 ── */
  var SYM_SHAPES = [
    { name: '이등변삼각형', pts: [[50, 14], [84, 84], [16, 84]], axis: 'v' },
    { name: '사다리꼴', pts: [[32, 24], [68, 24], [86, 80], [14, 80]], axis: 'v' },
    { name: '연 모양', pts: [[50, 10], [78, 42], [50, 90], [22, 42]], axis: 'v' },
    { name: '하트', pts: [[50, 88], [18, 54], [14, 32], [28, 16], [50, 30], [72, 16], [86, 32], [82, 54]], axis: 'v' },
    { name: '화살표', pts: [[14, 38], [54, 38], [54, 18], [88, 50], [54, 82], [54, 62], [14, 62]], axis: 'h' }
  ];
  var AXIS_LINES = {
    v: [50, 4, 50, 96], h: [4, 50, 96, 50], d1: [6, 6, 94, 94], d2: [94, 6, 6, 94],
    vOff: [32, 4, 32, 96], hOff: [4, 32, 96, 32]
  };
  function reflectLinePt(p, line) {
    var x = p[0], y = p[1];
    switch (line) {
      case 'v': return [100 - x, y];
      case 'h': return [x, 100 - y];
      case 'd1': return [y, x];
      case 'd2': return [100 - y, 100 - x];
      case 'vOff': return [64 - x, y];
      case 'hOff': return [x, 64 - y];
      default: return [x, y];
    }
  }
  function isSymmetryAxis(pts, line) {
    return ptsSig(pts.map(function (p) { return reflectLinePt(p, line); })) === ptsSig(pts);
  }
  function axisSvg(pts, line) {
    var L = AXIS_LINES[line];
    return svgPoly(pts, null, '#a5d6a7', 110,
      '<line x1="' + L[0] + '" y1="' + L[1] + '" x2="' + L[2] + '" y2="' + L[3] +
      '" stroke="#e53935" stroke-width="3" stroke-dasharray="7 5"/>');
  }
  var HALVES = [
    [[50, 12], [28, 28], [40, 44], [24, 62], [50, 88]],
    [[50, 16], [20, 16], [20, 44], [36, 44], [36, 70], [50, 70]],
    [[50, 14], [34, 34], [18, 30], [26, 58], [42, 66], [50, 84]]
  ];
  function regularPts(n, r) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n;
      pts.push([r1(50 + r * Math.cos(a)), r1(50 + r * Math.sin(a))]);
    }
    return pts;
  }
  function geoSym(diff) {
    var type = pick(diff === 0 ? ['axis', 'complete', 'congruent', 'bank']
      : diff === 1 ? ['axis', 'complete', 'congruent', 'axisCount', 'bank']
      : ['axis', 'complete', 'congruent', 'axisCount', 'point', 'bank']);
    if (type === 'bank') {
      var item = pick(CONCEPT_BANKS.symmetry);
      return mk(item[0], item[1], item[2], item[3], item[4] || '', { tag: tagForBank('symmetry', item[0]) });
    }
    if (type === 'axis') {
      var sh = pick(SYM_SHAPES);
      var items = [{ svg: axisSvg(sh.pts, sh.axis), ok: true, meta: sh.axis }];
      var lines = Util.shuffle(Object.keys(AXIS_LINES).filter(function (l) { return l !== sh.axis; }));
      for (var i = 0; i < lines.length && items.length < 4; i++) {
        if (isSymmetryAxis(sh.pts, lines[i])) continue; /* 우연히 대칭축인 선은 오답으로 쓰지 않는다 */
        items.push({ svg: axisSvg(sh.pts, lines[i]), ok: false, meta: lines[i] });
      }
      return mkSvgChoice(sh.name + ' 그림에서 빨간 점선이 대칭축인 것을 골라요. 점선을 따라 접으면 완전히 겹쳐야 해요.',
        items, '대칭축을 따라 접으면 양쪽이 완전히 겹쳐요. 다른 점선은 접으면 어긋나요.',
        '', 'geo-symmetry', { t: 'axis', pts: sh.pts, name: sh.name });
    }
    if (type === 'complete') {
      var left = pick(HALVES);
      var mirror = left.map(function (p) { return [100 - p[0], p[1]]; });
      var rot = left.map(function (p) { return [100 - p[0], 100 - p[1]]; });
      var dy = left[0][1] < 30 ? 14 : -14;
      var shifted = mirror.map(function (p) { return [p[0], Math.max(4, Math.min(96, p[1] + dy))]; });
      var bent = mirror.map(function (p, j) { return j === 2 ? [Math.min(94, p[0] + 14), p[1]] : p.slice(); });
      function fullSvg(right) {
        return '<svg viewBox="0 0 100 100" style="width:100%;max-width:84px;height:auto;display:block;margin:0 auto" role="img" aria-label="대칭 도형 보기">' +
          '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>' +
          '<polygon points="' + ptsAttr(left) + '" fill="#ffd93d" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
          '<polygon points="' + ptsAttr(right) + '" fill="#ffb74d" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
          '<line x1="50" y1="4" x2="50" y2="96" stroke="#e53935" stroke-width="2.5" stroke-dasharray="6 5"/></svg>';
      }
      var visual = '<svg viewBox="0 0 100 100" style="width:100%;max-width:124px;height:auto;display:block;margin:0 auto" role="img" aria-label="반쪽 도형">' +
        '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>' +
        '<polygon points="' + ptsAttr(left) + '" fill="#ffd93d" stroke="#14532d" stroke-width="3" stroke-linejoin="round"/>' +
        '<line x1="50" y1="4" x2="50" y2="96" stroke="#e53935" stroke-width="2.5" stroke-dasharray="6 5"/>' +
        '<text x="74" y="58" font-size="30" text-anchor="middle" fill="#90a4ae">?</text></svg>';
      return mkSvgChoice('빨간 점선을 따라 접으면 왼쪽 반쪽과 완전히 겹치도록, 오른쪽 반쪽을 완성한 그림은?',
        [{ svg: fullSvg(mirror), ok: true, meta: mirror },
         { svg: fullSvg(rot), ok: false, meta: rot },
         { svg: fullSvg(shifted), ok: false, meta: shifted },
         { svg: fullSvg(bent), ok: false, meta: bent }],
        '오른쪽 반쪽은 왼쪽을 거울에 비춘 모습이어야 접었을 때 겹쳐요.',
        visual, 'geo-symmetry', { t: 'complete', left: left });
    }
    if (type === 'congruent') {
      var base = scalePts(pick(GEO_SHAPES).pts, 0.72);
      var shapeDot = null;
      var okOp = pick(diff === 0 ? ['rot180', 'slideR', 'flipH'] : ['flipH', 'flipV', 'rot90', 'rot270']);
      var okPts = xformPts(base, okOp);
      var big = scalePts(base, diff === 2 ? 1.16 : 1.24);
      var small = scalePts(base, diff === 2 ? 0.86 : 0.78);
      var other = scalePts(pick(GEO_SHAPES.filter(function (s) { return ptsSig(scalePts(s.pts, 0.72)) !== ptsSig(base); })).pts, 0.72);
      return mkSvgChoice('위 도형과 모양과 크기가 똑같은 도형(합동인 도형)을 골라요. 뒤집거나 돌린 것도 괜찮아요.',
        [{ svg: svgPoly(okPts, shapeDot, '#a5d6a7', 84), ok: true, meta: okPts },
         { svg: svgPoly(big, shapeDot, '#a5d6a7', 84), ok: false, meta: big },
         { svg: svgPoly(small, shapeDot, '#a5d6a7', 84), ok: false, meta: small },
         { svg: svgPoly(other, shapeDot, '#a5d6a7', 84), ok: false, meta: other }],
        '합동인 도형은 포개면 완전히 겹쳐요. 크기가 다르거나 모양이 다르면 합동이 아니에요.',
        svgPoly(base, shapeDot, '#ffd93d', 118), 'geo-congruent', { t: 'congruent', base: base });
    }
    if (type === 'axisCount') {
      var table = [
        { name: '정삼각형', pts: regularPts(3, 38), count: 3 },
        { name: '정사각형', pts: regularPts(4, 38), count: 4 },
        { name: '정오각형', pts: regularPts(5, 38), count: 5 },
        { name: '직사각형', pts: [[18, 28], [82, 28], [82, 72], [18, 72]], count: 2 },
        { name: '이등변삼각형', pts: [[50, 14], [84, 84], [16, 84]], count: 1 }
      ];
      var t = pick(table);
      return mk('이 ' + t.name + '의 대칭축은 몇 개일까요?', t.count + '개',
        [1, 2, 3, 4, 5, 6].filter(function (n) { return n !== t.count; }).slice(0, 3)
          .map(function (n) { return n + '개'; }),
        t.name + '은(는) 접어서 겹치는 선이 ' + t.count + '개예요.', '',
        { visualSvg: svgPoly(t.pts, null, '#a5d6a7', 124), tag: 'geo-symmetry',
          meta: { t: 'axisCount', name: t.name, count: t.count, pts: t.pts } });
    }
    /* point: 점대칭도형 고르기 */
    var pointShapes = [
      [[20, 72], [36, 28], [80, 28], [64, 72]],
      [[28, 20], [72, 20], [72, 42], [56, 42], [56, 58], [72, 58], [72, 80], [28, 80], [28, 58], [44, 58], [44, 42], [28, 42]]
    ];
    var nonPoint = [
      [[50, 14], [84, 84], [16, 84]],
      [[32, 24], [68, 24], [86, 80], [14, 80]],
      [[50, 10], [78, 42], [50, 90], [22, 42]],
      [[22, 84], [34, 18], [84, 84]]
    ];
    var okShape = pick(pointShapes);
    var wrongShapes = Util.shuffle(nonPoint).slice(0, 3);
    var pItems = [{ svg: svgPoly(okShape, null, '#ce93d8', 84), ok: true, meta: okShape }]
      .concat(wrongShapes.map(function (p) { return { svg: svgPoly(p, null, '#ce93d8', 84), ok: false, meta: p }; }));
    return mkSvgChoice('180° 돌리면 처음과 똑같이 겹치는 도형(점대칭도형)을 골라요.',
      pItems, '점대칭도형은 중심을 기준으로 180° 돌리면 처음 모습과 겹쳐요.',
      '', 'geo-symmetry', { t: 'point' });
  }

  /* ── 입체도형 그리기·전개도 ── */
  function svgSolid(kind, maxW) {
    var head = '<svg viewBox="0 0 100 100" style="width:100%;max-width:' + (maxW || 84) +
      'px;height:auto;display:block;margin:0 auto" role="img" aria-label="입체도형 그림">' +
      '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>';
    var F = '#ffd93d', S = '#ffb74d', T = '#fff176', LN = ' stroke="#14532d" stroke-width="3" stroke-linejoin="round"';
    function poly(pts, fill) { return '<polygon points="' + ptsAttr(pts) + '" fill="' + fill + '"' + LN + '/>'; }
    var body = '';
    if (kind === 'cube' || kind === 'cuboid' || kind === 'sqPrism') {
      var w = kind === 'cuboid' ? 52 : 42, x = kind === 'cuboid' ? 16 : 24, y = 36, h = 42, dx = 18, dy = -16;
      body = poly([[x, y], [x + dx, y + dy], [x + w + dx, y + dy], [x + w, y]], T) +
        poly([[x + w, y], [x + w + dx, y + dy], [x + w + dx, y + h + dy], [x + w, y + h]], S) +
        poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], F);
    } else if (kind === 'triPrism' || kind === 'pentPrism') {
      var front = kind === 'triPrism' ? [[20, 78], [20, 30], [54, 78]]
        : regularPts(5, 26).map(function (p) { return [p[0] - 14, p[1] + 6]; });
      var back = front.map(function (p) { return [p[0] + 28, p[1] - 16]; });
      body = '';
      for (var i = 0; i < front.length; i++) {
        var j = (i + 1) % front.length;
        body += poly([front[i], front[j], back[j], back[i]], i % 2 ? S : T);
      }
      body += poly(front, F);
    } else if (kind === 'sqPyramid') {
      body = poly([[20, 76], [62, 76], [84, 56], [42, 56]], T) +
        poly([[52, 16], [20, 76], [62, 76]], F) + poly([[52, 16], [62, 76], [84, 56]], S);
    } else if (kind === 'triPyramid') {
      body = poly([[18, 80], [84, 80], [52, 58]], T) +
        poly([[52, 18], [18, 80], [84, 80]], F) +
        '<line x1="52" y1="18" x2="52" y2="58" stroke="#14532d" stroke-width="2.5"/>' +
        '<line x1="52" y1="58" x2="18" y2="80" stroke="#14532d" stroke-width="2.5"/>' +
        '<line x1="52" y1="58" x2="84" y2="80" stroke="#14532d" stroke-width="2.5"/>';
    } else if (kind === 'cylinder') {
      body = '<rect x="28" y="26" width="44" height="48" fill="' + F + '"/>' +
        '<line x1="28" y1="26" x2="28" y2="74" stroke="#14532d" stroke-width="3"/>' +
        '<line x1="72" y1="26" x2="72" y2="74" stroke="#14532d" stroke-width="3"/>' +
        '<ellipse cx="50" cy="74" rx="22" ry="9" fill="' + S + '" stroke="#14532d" stroke-width="3"/>' +
        '<ellipse cx="50" cy="26" rx="22" ry="9" fill="' + T + '" stroke="#14532d" stroke-width="3"/>';
    } else if (kind === 'cone') {
      body = poly([[50, 14], [24, 74], [76, 74]], F) +
        '<ellipse cx="50" cy="74" rx="26" ry="9" fill="' + S + '" stroke="#14532d" stroke-width="3"/>';
    } else if (kind === 'sphere') {
      body = '<circle cx="50" cy="50" r="32" fill="' + F + '" stroke="#14532d" stroke-width="3"/>' +
        '<ellipse cx="50" cy="50" rx="32" ry="11" fill="none" stroke="#14532d" stroke-width="2" stroke-dasharray="5 4"/>' +
        '<ellipse cx="50" cy="50" rx="11" ry="32" fill="none" stroke="#14532d" stroke-width="2"/>';
    }
    return head + body + '</svg>';
  }
  var SOLID_NAMES = {
    cube: '정육면체', cuboid: '직육면체', sqPrism: '사각기둥', triPrism: '삼각기둥',
    pentPrism: '오각기둥', triPyramid: '삼각뿔', sqPyramid: '사각뿔',
    cylinder: '원기둥', cone: '원뿔', sphere: '구'
  };
  /* 정육면체 전개도 접기: 각 칸이 향하는 방향(법선)을 구한다.
     겹치는 면이 생기거나 끊어져 있으면 전개도가 아니다. */
  function cubeNetNormals(cells) {
    if (!Array.isArray(cells) || cells.length !== 6) return null;
    var key = function (c) { return c[0] + ',' + c[1]; };
    var cellSet = {}; cells.forEach(function (c) { cellSet[key(c)] = c; });
    if (Object.keys(cellSet).length !== 6) return null;
    var neg = function (v) { return [-v[0], -v[1], -v[2]]; };
    var cross = function (a, b) {
      return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    };
    var start = cells[0];
    var info = {}; info[key(start)] = { n: [0, 0, 1], u: [0, -1, 0] };
    var queue = [start], seenNormals = { '0,0,1': 1 };
    while (queue.length) {
      var c = queue.shift(), cur = info[key(c)], r = cross(cur.n, cur.u);
      var dirs = [
        { d: [1, 0], n: r, u: cur.u }, { d: [-1, 0], n: neg(r), u: cur.u },
        { d: [0, -1], n: cur.u, u: neg(cur.n) }, { d: [0, 1], n: neg(cur.u), u: cur.n }
      ];
      for (var i = 0; i < dirs.length; i++) {
        var nc = [c[0] + dirs[i].d[0], c[1] + dirs[i].d[1]], nk = key(nc);
        if (!cellSet[nk]) continue;
        if (info[nk]) {
          if (info[nk].n.join(',') !== dirs[i].n.join(',')) return null;
          continue;
        }
        if (seenNormals[dirs[i].n.join(',')]) return null; /* 두 면이 같은 자리로 겹침 */
        seenNormals[dirs[i].n.join(',')] = 1;
        info[nk] = { n: dirs[i].n, u: dirs[i].u };
        queue.push(nc);
      }
    }
    return Object.keys(info).length === 6 ? info : null;
  }
  function cubeNetValid(cells) { return !!cubeNetNormals(cells); }
  var NET_CANDIDATES = [
    [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, -1]],
    [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2]],
    [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1], [3, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]],
    [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2]]
  ];
  function transformCells(cells) {
    var mode = ri(4), flip = Math.random() < 0.5;
    var out = cells.map(function (c) {
      var x = c[0], y = c[1], t;
      for (var i = 0; i < mode; i++) { t = x; x = -y; y = t; }
      if (flip) x = -x;
      return [x, y];
    });
    var minX = Math.min.apply(null, out.map(function (c) { return c[0]; }));
    var minY = Math.min.apply(null, out.map(function (c) { return c[1]; }));
    return out.map(function (c) { return [c[0] - minX, c[1] - minY]; });
  }
  function svgNet(cells, symbols, maxW) {
    var maxX = Math.max.apply(null, cells.map(function (c) { return c[0]; }));
    var maxY = Math.max.apply(null, cells.map(function (c) { return c[1]; }));
    var size = Math.min(24, 84 / Math.max(maxX + 1, maxY + 1));
    var ox = (100 - size * (maxX + 1)) / 2, oy = (100 - size * (maxY + 1)) / 2;
    var rects = cells.map(function (c, i) {
      var x = ox + c[0] * size, y = oy + c[1] * size;
      return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(size) + '" height="' + r1(size) +
        '" fill="' + (i % 2 ? '#ffe082' : '#ffd93d') + '" stroke="#14532d" stroke-width="2.5"/>' +
        (symbols && symbols[i]
          ? '<text x="' + r1(x + size / 2) + '" y="' + r1(y + size / 2 + size * 0.22) +
            '" font-size="' + r1(size * 0.62) + '" text-anchor="middle" fill="#14532d">' + symbols[i] + '</text>'
          : '');
    }).join('');
    return '<svg viewBox="0 0 100 100" style="width:100%;max-width:' + (maxW || 84) +
      'px;height:auto;display:block;margin:0 auto" role="img" aria-label="전개도 그림">' +
      '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>' + rects + '</svg>';
  }
  /* 전개도 문제: 접으면 정육면체 / 마주 보는 면 */
  function geoNetQuestion(diff) {
    var valid = NET_CANDIDATES.filter(cubeNetValid);
    var invalid = NET_CANDIDATES.filter(function (c) { return !cubeNetValid(c); });
    if (diff >= 1 && Math.random() < 0.5) {
      var cells = transformCells(pick(valid));
      var symbols = Util.shuffle(['●', '▲', '■', '★', '♥', '◆']);
      var normals = cubeNetNormals(cells);
      var askIdx = ri(6);
      var askN = normals[cells[askIdx][0] + ',' + cells[askIdx][1]].n;
      var oppIdx = -1;
      cells.forEach(function (c, i) {
        var n = normals[c[0] + ',' + c[1]].n;
        if (n[0] === -askN[0] && n[1] === -askN[1] && n[2] === -askN[2]) oppIdx = i;
      });
      var wrongSyms = symbols.filter(function (s, i) { return i !== oppIdx && i !== askIdx; }).slice(0, 3);
      return mk('정육면체 전개도예요. ' + symbols[askIdx] + ' 면과 마주 보는 면의 기호는?',
        symbols[oppIdx], wrongSyms,
        '접으면 ' + symbols[askIdx] + ' 면의 반대쪽에 ' + symbols[oppIdx] + ' 면이 와요. 마주 보는 면은 전개도에서 붙어 있지 않아요.', '',
        { visualSvg: svgNet(cells, symbols, 156), tag: 'geo-net',
          meta: { t: 'cube-opposite', cells: cells, symbols: symbols, askIdx: askIdx, oppIdx: oppIdx } });
    }
    var okCells = transformCells(pick(valid));
    var wrongCells = Util.shuffle(invalid).slice(0, 3).map(transformCells);
    var items = [{ svg: svgNet(okCells, null, 84), ok: true, meta: okCells }]
      .concat(wrongCells.map(function (c) { return { svg: svgNet(c, null, 84), ok: false, meta: c }; }));
    return mkSvgChoice('접으면 정육면체가 되는 전개도를 골라요. 면이 6개이고 겹치지 않아야 해요.',
      items, '정답 전개도는 접으면 여섯 면이 겹치지 않고 정육면체가 돼요. 다른 그림은 면이 겹치거나 모자라요.',
      '', 'geo-net', { t: 'cube-net' });
  }
  function solidIdentify(kinds, tag) {
    var kind = pick(kinds);
    var wrongKinds = Util.shuffle(kinds.filter(function (k) { return k !== kind; })).slice(0, 3);
    if (Math.random() < 0.5) {
      return mk('이 입체도형의 이름은?', SOLID_NAMES[kind],
        wrongKinds.map(function (k) { return SOLID_NAMES[k]; }),
        '이 도형은 ' + SOLID_NAMES[kind] + '이에요. 밑면과 옆면의 모양을 살펴봐요.', '',
        { visualSvg: svgSolid(kind, 132), tag: tag, meta: { t: 'solid-id', kind: kind } });
    }
    var items = [{ svg: svgSolid(kind, 84), ok: true, meta: kind }]
      .concat(wrongKinds.map(function (k) { return { svg: svgSolid(k, 84), ok: false, meta: k }; }));
    return mkSvgChoice(SOLID_NAMES[kind] + ' 모양을 골라요.', items,
      SOLID_NAMES[kind] + '은(는) 정답 그림처럼 생겼어요.', '', tag, { t: 'solid-name', kind: kind });
  }
  /* ── 각기둥과 각뿔 ── */
  function geoSolid(diff) {
    var type = pick(diff === 0 ? ['id', 'id', 'net', 'count']
      : ['id', 'id', 'net', 'count', 'count']);
    if (type === 'count') return gen('prism', {}, diff);
    if (type === 'net') return geoNetQuestion(diff);
    /* 사각기둥 그림은 직육면체와 닮아 같은 보기 묶음에 넣지 않는다(구분 불가 방지) */
    return solidIdentify(['triPrism', 'sqPrism', 'pentPrism', 'triPyramid', 'sqPyramid'], 'geo-solid');
  }
  /* ── 원기둥·원뿔·구 ── */
  function svgRoundNet(kind) {
    var head = '<svg viewBox="0 0 100 100" style="width:100%;max-width:84px;height:auto;display:block;margin:0 auto" role="img" aria-label="전개도 보기">' +
      '<rect x="2" y="2" width="96" height="96" rx="14" fill="#f4fbf4"/>';
    var LN = ' stroke="#14532d" stroke-width="3" stroke-linejoin="round"';
    var body = '';
    if (kind === 'cylinder') {
      body = '<circle cx="50" cy="18" r="13" fill="#fff176"' + LN + '/>' +
        '<rect x="24" y="34" width="52" height="34" fill="#ffd93d"' + LN + '/>' +
        '<circle cx="50" cy="84" r="13" fill="#ffb74d"' + LN + '/>';
    } else if (kind === 'cone') {
      body = '<path d="M50 62 L22 26 A40 40 0 0 1 78 26 Z" fill="#ffd93d"' + LN + '/>' +
        '<circle cx="50" cy="82" r="13" fill="#ffb74d"' + LN + '/>';
    } else if (kind === 'cubeNet') {
      return svgNet([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]], null, 84);
    } else { /* prismNet: 직사각형 + 삼각형 2개 */
      body = '<polygon points="50,8 36,30 64,30" fill="#fff176"' + LN + '/>' +
        '<rect x="28" y="30" width="44" height="38" fill="#ffd93d"' + LN + '/>' +
        '<polygon points="50,92 36,68 64,68" fill="#ffb74d"' + LN + '/>';
    }
    return head + body + '</svg>';
  }
  function geoCylinder(diff) {
    var type = pick(diff === 0 ? ['id', 'id', 'net', 'bank'] : ['id', 'net', 'net', 'bank']);
    if (type === 'bank') {
      var item = pick(CONCEPT_BANKS.cylinder);
      return mk(item[0], item[1], item[2], item[3], item[4] || '', { tag: 'geo-solid' });
    }
    if (type === 'net') {
      var kind = pick(['cylinder', 'cone']);
      var kinds = ['cylinder', 'cone', 'cubeNet', 'prismNet'];
      var items = kinds.map(function (k) {
        return { svg: svgRoundNet(k), ok: k === kind, meta: k };
      });
      return mkSvgChoice(SOLID_NAMES[kind] + '의 전개도를 골라요.', items,
        kind === 'cylinder'
          ? '원기둥 전개도는 직사각형 옆면에 원 두 개가 붙어 있어요.'
          : '원뿔 전개도는 부채꼴 옆면에 원 한 개가 붙어 있어요.',
        '', 'geo-net', { t: 'round-net', kind: kind });
    }
    return solidIdentify(['cylinder', 'cone', 'sphere', 'cube'], 'geo-solid');
  }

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
      U('평면도형의 이동', '🪞', 'geoMove', {}, ['밀기·뒤집기·돌리기', '도형을 밀거나 뒤집거나 돌려도 모양과 크기는 변하지 않아요.'], ['움직인 모습 상상하기', '거울에 비친 모습은 좌우가 바뀌어요.']),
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
      U('합동과 대칭', '🦋', 'geoSym', {}, ['합동', '모양과 크기가 같아 포개어지는 두 도형은 합동이에요.'], ['선대칭·점대칭', '접어 겹치면 선대칭, 180° 돌려 겹치면 점대칭이에요.']),
      U('소수의 곱셈', '🔢', 'decMul', {}, ['소수 × 자연수', '자연수처럼 곱하고 소수점을 맞춰 찍어요.'], ['소수 × 소수', '소수점 아래 자리 수를 모두 세어 찍어요.']),
      U('직육면체', '🧊', 'cuboid', {}, ['면·모서리·꼭짓점', '직육면체는 면 6개, 모서리 12개, 꼭짓점 8개예요.'], ['겉넓이', '여섯 면의 넓이를 모두 더하면 겉넓이예요.']),
      U('평균과 가능성', '📊', 'average', {}, ['평균 구하기', '모두 더한 뒤 개수로 나누면 평균이에요.'], ['가능성 말하기', '확실해요, 반반이에요, 불가능해요로 나타내요.'])
    ] },
    { g: 6, name: '초등 6학년', em: '🎓', units: [
      U('분수의 나눗셈', '➗', 'fracDiv', {}, ['분수 ÷ 자연수', '분모에 자연수를 곱해요.'], ['분수로 나누기', '나누는 분수를 뒤집어 곱하면 돼요.']),
      U('각기둥과 각뿔', '🏛️', 'geoSolid', {}, ['각기둥', '두 밑면이 합동이고 옆면이 직사각형인 입체도형이에요.'], ['각뿔', '밑면이 하나이고 옆면이 삼각형인 입체도형이에요.']),
      U('소수의 나눗셈', '🔢', 'decDiv', {}, ['소수 ÷ 자연수', '소수점 자리를 맞춰 나눠요.'], ['소수 ÷ 소수', '두 수에 같은 수를 곱해 자연수 나눗셈으로 바꿔요.']),
      U('비와 비율', '⚖️', 'ratio', {}, ['비와 비율', '두 양을 비교하는 것이 비, 기준량에 대한 비교하는 양이 비율이에요.'], ['백분율', '비율에 100을 곱하면 %로 나타낼 수 있어요.']),
      U('여러 가지 그래프', '📊', 'graphPct', {}, ['띠그래프·원그래프', '전체를 100%로 보고 각 항목의 비율을 나타내요.'], ['백분율로 개수 구하기', '전체 개수에 백분율을 곱하면 항목의 개수를 알 수 있어요.']),
      U('직육면체의 부피와 겉넓이', '🧊', 'cuboid', { volume: true }, ['부피', '부피 = 가로 × 세로 × 높이예요. 단위는 cm³!'], ['겉넓이', '여섯 면의 넓이의 합이에요.']),
      U('분수와 소수의 혼합 계산', '🧮', 'mixedFracDec', {}, ['분수를 소수로', '분자를 분모로 나누면 소수가 돼요.'], ['계산 순서 지키기', '괄호, 곱셈·나눗셈, 덧셈·뺄셈 순서를 지켜요.']),
      U('비례식과 비례배분', '⚖️', 'proportion', {}, ['비례식', '비율이 같은 두 비를 등식으로 나타낸 것이 비례식이에요.'], ['비례배분', '주어진 비대로 전체를 나누는 것이 비례배분이에요.']),
      U('원의 넓이', '⭕', 'circleArea', {}, ['원주율 3.14', '원주 ÷ 지름은 항상 약 3.14예요.'], ['원의 넓이', '원의 넓이 = 반지름 × 반지름 × 3.14예요.']),
      U('원기둥·원뿔·구', '🥫', 'geoCylinder', {}, ['원기둥과 원뿔', '밑면이 원인 입체도형이에요. 원뿔은 꼭짓점이 1개!'], ['구', '중심에서 겉면까지 거리가 모두 같은 입체도형이에요.'])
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
  var FORM_LABELS = {
    count: '그림 세기', order: '순서 찾기', compareNum: '크기 비교', makeNum: '모으기·가르기',
    shape: '모양 찾기', pattern: '규칙 찾기', compareUnit: '비교하기', place: '자리 찾기',
    addsub: '계산 문제', clock: '시계 읽기', graph: '그래프 읽기', mulIntro: '묶어 세기',
    gugu: '구구단', mul: '계산 문제', div: '계산 문제', length: '길이 계산', timeCalc: '시간 계산',
    fracIntro: '분수 알기', circle: '원 알기', unitConv: '단위 바꾸기', bignum: '큰 수',
    angle: '각도', concept: '개념 확인', geoMove: '그림 고르기', geoSym: '그림 고르기',
    geoSolid: '그림 고르기', geoCylinder: '그림 고르기', rule: '규칙 찾기',
    fracAddSame: '계산 문제', decAdd: '계산 문제', polygon: '개념 확인', mixed: '계산 순서',
    factor: '약수·배수', correspond: '대응 찾기', fracReduce: '약분·통분', fracAddDiff: '계산 문제',
    area: '둘레·넓이', round: '어림하기', fracMul: '계산 문제', decMul: '계산 문제',
    cuboid: '입체도형', average: '평균 구하기', fracDiv: '계산 문제', prism: '입체도형',
    decDiv: '계산 문제', ratio: '백분율', graphPct: '그래프 읽기', mixedFracDec: '분수와 소수',
    proportion: '비례식', circleArea: '원의 넓이'
  };
  function genForUnit(unit, diff) {
    var q = gen(unit.kind, unit.opt, diff);
    if (!q.tag || !TAG_LABELS[q.tag]) q.tag = tagForUnitKind(unit.kind, unit.opt, q.q);
    q.tagLabel = tagLabel(q.tag);
    if (!q.formLabel) q.formLabel = FORM_LABELS[unit.kind] || '문제 풀기';
    return q;
  }

  /* ── 반복 방지 세션 빌더 ──
     후보를 여러 개 만들어 점수가 가장 낮은 것을 고른다.
     같은 문제 재출제 > 최근 세션에서 본 문제 > 직전과 같은 형태 > 같은 정답 순으로 피한다.
     개념 은행처럼 풀 자체가 작은 단원은 중복을 허용하되 간격을 최대한 벌린다. */
  function formKey(q) {
    var holeAt = String(q.visual || '').indexOf('□');
    return String(q.q).replace(/[0-9]+(\.[0-9]+)?/g, '#')
      .replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, 'E') +
      '|' + (q.formLabel || '') + '|' + holeAt;
  }
  function qKeyOf(unit, q) { return unit.id + '|' + wrongKey(q); }
  function buildSessionQs(unit, diffs, avoidKeys, prevQ) {
    var avoid = {};
    (avoidKeys || []).forEach(function (k) { avoid[k] = 1; });
    var qs = [], usedKeys = {}, formCounts = {};
    var prev = prevQ || null;
    diffs.forEach(function (diff) {
      var best = null, bestScore = Infinity;
      for (var t = 0; t < 60; t++) {
        var cand = genForUnit(unit, diff);
        var key = qKeyOf(unit, cand), form = formKey(cand);
        var score = 0;
        if (usedKeys[key]) score += 100;
        if (avoid[key]) score += 45;
        for (var j = Math.max(0, qs.length - 3); j < qs.length; j++) {
          if (qKeyOf(unit, qs[j]) === key) score += 60;
        }
        if (prev && formKey(prev) === form) score += 12;
        if (prev && prev.formLabel === cand.formLabel) score += 5;
        if (prev && prev.ans === cand.ans) score += 4;
        score += (formCounts[form] || 0) * 2;
        if (score < bestScore) { bestScore = score; best = cand; }
        if (bestScore === 0) break;
        if (t >= 27 && bestScore < 45) break; /* 중복만 아니면 충분히 좋다 */
      }
      qs.push(best);
      usedKeys[qKeyOf(unit, best)] = 1;
      formCounts[formKey(best)] = (formCounts[formKey(best)] || 0) + 1;
      prev = best;
    });
    return qs;
  }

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
    m.wrongs = migrateWrongs(m.wrongs);            /* 예전 오답에 유형 태그 채우기(새 필드만) */
    if (typeof m.lastStudy !== 'string') m.lastStudy = '';
    if (!Array.isArray(m.recentQs)) m.recentQs = []; /* 최근 출제 문제 키(반복 방지, 새 필드) */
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
  function pickCourseUnit(grade, units, excludeId) {
    var gr = gradeOf(grade), i, p;
    for (i = 0; i < gr.units.length; i++) {
      if (gr.units[i].id === excludeId) continue;
      p = units[gr.units[i].id];
      if (!p || (p.stars || 0) < 2) return gr.units[i];
    }
    var weakest = null;
    for (i = 0; i < gr.units.length; i++) {
      if (gr.units[i].id === excludeId) continue;
      if (!weakest || (units[gr.units[i].id].best || 0) < (units[weakest.id].best || 0)) weakest = gr.units[i];
    }
    return weakest || gr.units[0];
  }
  /* 오늘 코스를 이미 끝냈으면 같은 날 다시 할 때 다른 단원으로 돌린다 */
  function courseUnitForToday(m) {
    var exclude = (m.days[todayKey(0)] && m.lastUnit) ? m.lastUnit : null;
    return pickCourseUnit(m.grade, m.units, exclude);
  }

  /* ══════════ 📕 오답 노트 ══════════
     틀린 문제를 모아 두고, 오답 복습에서 맞히면 노트에서 뺀다. */
  /* 그림 문제는 같은 질문·정답 라벨이어도 그림이 다르면 다른 오답으로 본다 */
  function wrongKey(q) {
    var base = q.q + '|' + q.ans;
    var svg = (q.visualSvg || '') + (q.choiceSvg ? (q.choiceSvg[q.ans] || '') : '');
    if (!svg) return base;
    var h = 0;
    for (var i = 0; i < svg.length; i++) h = ((h * 31) + svg.charCodeAt(i)) >>> 0;
    return base + '|svg' + h.toString(36);
  }
  function addWrong(q, unit, diff) {
    var m = MS(), key = wrongKey(q);
    var tag = (q.tag && TAG_LABELS[q.tag]) ? q.tag
      : unit ? tagForUnitKind(unit.kind, unit.opt, q.q) : inferWrongTag(q);
    for (var i = 0; i < m.wrongs.length; i++) {
      if (m.wrongs[i].key === key) {
        m.wrongs[i].tries = (m.wrongs[i].tries || 1) + 1; m.wrongs[i].at = todayKey(0);
        m.wrongs[i].tag = tag; m.wrongs[i].tagLabel = tagLabel(tag);
        return;
      }
    }
    m.wrongs.push({
      key: key, q: q.q, ans: q.ans, choices: q.choices.slice(), explain: q.explain, visual: q.visual || '',
      visualSvg: q.visualSvg || '', choiceSvg: q.choiceSvg || null, meta: q.meta || null,
      tag: tag, tagLabel: tagLabel(tag), formLabel: q.formLabel || '',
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
  /* 생성기가 만든 SVG만 그대로 넣는다(세이브에서 온 값도 같은 검사를 거친다) */
  function safeSvg(s) {
    if (typeof s !== 'string' || s.indexOf('<svg') !== 0) return '';
    if (/<script|on\w+\s*=|javascript:/i.test(s)) return '';
    return s;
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

  /* 유형별 오답 칩: 눌러서 그 유형 오답만 복습한다(공통 CSS 없이 인라인 스타일) */
  function wrongTypeChipsHtml() {
    var counts = wrongTypeCounts(MS().wrongs);
    if (!counts.length) return '';
    return '<div style="margin:2px 0 10px;color:#fff">' +
      '<div style="font-size:.82rem;opacity:.9;margin-bottom:6px">🏷️ 유형별로 골라 풀기</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
      counts.map(function (c) {
        return '<button onclick="MathStudy.startWrongNote(\'' + c.tag + '\')" ' +
          'style="border:1.5px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);color:#fff;' +
          'border-radius:999px;padding:7px 12px;font-size:.84rem;font-weight:700;cursor:pointer">' +
          esc(c.label) + ' ' + c.count + '개</button>';
      }).join('') + '</div></div>';
  }

  /* ── 수학 홈: 학년 선택 + 오늘의 코스 + 단원 목록 ── */
  function renderHome() {
    view = 'home'; curUnit = null;
    var m = MS(), gr = gradeOf(m.grade);
    setTitle('🎓 학년별 수학');
    var doneToday = !!m.days[todayKey(0)];
    var courseUnit = courseUnitForToday(m);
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
      wrongTypeChipsHtml() +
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
    var m = MS();
    var recent = m.recentQs || [];
    var examples = buildSessionQs(unit, [0, 0], recent);
    var avoid = recent.concat(examples.map(function (q) { return qKeyOf(unit, q); }));
    var diffs = mode === 'course' ? COURSE_DIFFS
      : [diff, diff, diff, diff, diff, diff, diff, diff, diff, diff, diff, diff];
    var qs = buildSessionQs(unit, diffs, avoid, examples[examples.length - 1]);
    if (mode !== 'concept' && App) {
      /* 다음 세션에서 같은 문제가 바로 나오지 않게 최근 출제를 기억한다 */
      m.recentQs = recent.concat(qs.map(function (q) { return qKeyOf(unit, q); })).slice(-48);
      App.writeSave();
    }
    return {
      mode: mode, unitId: unit.id, grade: unit.grade, diff: diff,
      stage: mode === 'course' ? 'concept' : 'quiz',
      cardIdx: 0, exIdx: 0, examples: examples,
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
    var unit = courseUnitForToday(m);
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
    setTitle(S.mode === 'wrong' ? '📕 오답 노트 복습' + (S.wrongTagLabel ? ' · ' + S.wrongTagLabel : '')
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
      (S.cardIdx > 0 ? '<button class="gbtn gb" onclick="MathStudy.conceptPrev()">◀ 이전</button>'
        : '<button class="gbtn gb" disabled style="opacity:.45" title="첫 카드예요">◀ 처음 카드</button>') +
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
    if (q.formLabel) label += ' · ' + q.formLabel;
    var answered = S.answeredChoice != null;
    /* 답한 뒤에는 그림을 줄여 해설·다음 버튼까지 한 화면에 들어오게 한다 */
    function shrink(svg) {
      return answered ? svg.replace(/max-width:(\d+)px/, function (m, n) {
        return 'max-width:' + Math.round(Number(n) * 0.7) + 'px';
      }) : svg;
    }
    var choices = q.choices.map(function (ch) {
      var cls = 'ms-choice';
      if (answered && ch === q.ans) cls += ' correct';
      else if (answered && ch === S.answeredChoice) cls += ' wrong';
      var svg = q.choiceSvg ? shrink(safeSvg(q.choiceSvg[ch])) : '';
      var inner = svg
        ? svg + '<span style="display:block;font-size:.82rem;margin-top:2px">' + esc(ch) + ' 보기</span>'
        : esc(ch);
      return '<button class="' + cls + '" ' + (answered ? 'disabled' : '') +
        (svg ? ' style="padding:8px 6px" aria-label="' + esc(ch) + ' 보기 그림"' : '') +
        ' onclick="MathStudy.answer(this.dataset.v)" data-v="' + esc(ch).replace(/"/g, '&quot;') + '">' + inner + '</button>';
    }).join('');
    var fb = '';
    if (answered) {
      var ok = S.answeredChoice === q.ans;
      fb = '<div class="ms-feedback ' + (ok ? 'ok' : 'ng') + '">' +
        (ok ? '🎉 정답이에요! ' : '괜찮아요, 정답은 <b>' + esc(q.ans) + (q.choiceSvg ? ' 보기' : '') + '</b>예요. ') +
        esc(q.explain) +
        (q.tagLabel ? '<div style="margin-top:5px;font-size:.78rem;opacity:.9">🏷️ ' + esc(q.tagLabel) + ' 문제</div>' : '') +
        '</div>' +
        '<button class="gbtn gg ms-next" onclick="MathStudy.next()">다음 ▶</button>';
    }
    body(
      progressHtml(label, cur, total) +
      (kind === 'quiz' ? '<div class="ms-remain">남은 문제 ' + (total - cur + (answered ? 0 : 1)) + '개 · 맞힌 문제 ' + S.correct + '개</div>' : '') +
      (kind === 'review' ? '<div class="ms-remain">아까 틀린 문제예요. 해설을 떠올리며 다시 풀어 봐요!</div>' : '') +
      '<div class="ms-qcard"' + (safeSvg(q.visualSvg) ? ' style="padding:14px 14px 12px"' : '') + '>' +
      (safeSvg(q.visualSvg) ? '<div style="margin-bottom:8px">' + shrink(safeSvg(q.visualSvg)) + '</div>'
        : q.visual ? '<div class="ms-visual">' + esc(q.visual) + '</div>' : '') +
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
      '<button class="gbtn gg" onclick="MathStudy.startQuizFromResult()">🔁 새 문제로 다시</button>' +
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
    if (isCourse) unitDiff = 1;
    S = null;
    curUnit = unit;
  }

  /* ── 📕 오답 복습 세션 ── */
  /* tag를 주면 그 유형 오답만, 없으면 전체 오답을 복습한다 */
  function startWrongNote(tag) {
    var m = MS();
    var pool = (tag && TAG_LABELS[tag])
      ? m.wrongs.filter(function (w) { return w.tag === tag; })
      : m.wrongs;
    if (!pool.length) { renderHome(); return; }
    /* 많이 틀린 문제를 먼저 고르되, 순서는 매번 섞어 같은 순서로 외우지 않게 한다 */
    var items = Util.shuffle(pool.slice().sort(function (x, y) {
      return (y.tries || 1) - (x.tries || 1);
    }).slice(0, 12));
    var unit = unitOf(items[0].unitId) || pickCourseUnit(m.grade, m.units);
    S = {
      mode: 'wrong', unitId: unit.id, grade: unit.grade, diff: 1,
      wrongTag: (tag && TAG_LABELS[tag]) ? tag : '',
      wrongTagLabel: (tag && TAG_LABELS[tag]) ? tagLabel(tag) : '',
      stage: 'quiz', cardIdx: 0, exIdx: 0, examples: [],
      qs: items.map(function (w) {
        var choices = w.choiceSvg ? GEO_LABELS.filter(function (l) { return w.choiceSvg[l]; })
          : Util.shuffle(w.choices.slice());
        return {
          q: w.q, ans: w.ans, choices: choices, explain: w.explain, visual: w.visual || '',
          visualSvg: w.visualSvg || '', choiceSvg: w.choiceSvg || null, meta: w.meta || null,
          tag: w.tag, tagLabel: w.tagLabel, formLabel: w.formLabel || ''
        };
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
    var tag = S.wrongTag || '', tagLeft = tag
      ? m.wrongs.filter(function (w) { return w.tag === tag; }).length : left;
    view = 'result';
    setTitle('📕 오답 노트 복습' + (S.wrongTagLabel ? ' · ' + S.wrongTagLabel : ''));
    body(
      '<div class="ms-result"><div class="ms-result-em">📕</div>' +
      '<div class="ms-result-title">오답 복습 완료!</div>' +
      '<div class="ms-result-sub">' + S.qs.length + '문제 중 ' + S.correct + '개를 맞혀서 오답 노트에서 ' + removed + '개가 지워졌어요.' +
      (tag
        ? (tagLeft ? '<br>' + esc(S.wrongTagLabel) + ' 오답이 ' + tagLeft + '개 남아 있어요.'
          : '<br>' + esc(S.wrongTagLabel) + ' 오답을 다 고쳤어요! 🎉') +
          (left && left !== tagLeft ? '<br>다른 유형 오답 ' + (left - tagLeft) + '개도 남아 있어요.' : '')
        : (left ? '<br>아직 ' + left + '개가 남아 있어요. 다음에 또 풀어 봐요!' : '<br>오답 노트가 깨끗해졌어요! 🎉')) + '</div>' +
      '<div class="ms-result-btns">' +
      (tagLeft ? '<button class="gbtn gg" onclick="MathStudy.startWrongNote(' + (tag ? "'" + tag + "'" : '') + ')">📕 남은 문제 풀기</button>' : '') +
      (tag && left && left !== tagLeft ? '<button class="gbtn gg" onclick="MathStudy.startWrongNote()">📕 다른 유형 풀기</button>' : '') +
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
      (m.wrongs.length
        ? '<div class="ms-sec-title">🏷️ 유형별 오답 <small>유형을 눌러 그 유형만 복습해요</small></div>' +
          wrongTypeCounts(m.wrongs).map(function (c) {
            return '<div class="ms-rec-unit"><span>🏷️ ' + esc(c.label) + '</span>' +
              '<span>' + c.count + '개 <button class="ms-rec-change" onclick="MathStudy.startWrongNote(\'' + c.tag + '\')">이 유형만 풀기</button></span></div>';
          }).join('')
        : '') +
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
      wrongTypeCounts: function () { return wrongTypeCounts(MS().wrongs); },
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
    module.exports = {
      GRADES: GRADES, gen: gen, genForUnit: genForUnit, unitOf: unitOf, gradeOf: gradeOf,
      buildSessionQs: buildSessionQs, formKey: formKey,
      pickCourseUnit: pickCourseUnit, CONCEPT_BANKS: CONCEPT_BANKS,
      TAG_LABELS: TAG_LABELS, tagForUnitKind: tagForUnitKind, inferWrongTag: inferWrongTag,
      migrateWrongs: migrateWrongs, wrongTypeCounts: wrongTypeCounts, wrongKey: wrongKey,
      _geo: {
        xformPts: xformPts, reflectLinePt: reflectLinePt, isSymmetryAxis: isSymmetryAxis,
        cubeNetValid: cubeNetValid, cubeNetNormals: cubeNetNormals, ptsSig: ptsSig
      }
    };
  }
})();
