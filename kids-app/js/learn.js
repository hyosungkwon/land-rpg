/* kids-app/js/learn.js — 📚 학습 놀이 6종 + 📅 영어·한글 하루 코스(10분)
   🔢 수학 카드 · 🔤 영어 카드 · 🕐 시계 읽기 · 📝 단어 퀴즈 · 🔊 받아쓰기 · ⚡ 빠른 덧셈
   하루 코스: 개념 카드 → 예제 → 문제 10개 → 틀린 것 복습 → 별·칭찬(연속 학습 기록·이어하기)
   2026-11-26: 음성(TTS) 보강·콤보·정답 효과음 통일·부드러운 오답 격려 */
(function () {
  'use strict';

  var App = window.App;
  var Util = window.Util;
  var KD = window.KD;
  var $id = function (x) { return document.getElementById(x); };
  var setText = function (x, v) { var e = $id(x); if (e) e.textContent = v; };
  var speak = Util.speak;
  // 🎯 오늘의 미션 진행(mission.js 가 없으면 그냥 넘어간다)
  function mis(ev, n) { if (window.Mission) window.Mission.add(ev, n || 1); }

  /* ── 단계(난이도) 공통: 쉬움/보통/어려움 선택 줄 ── */
  var LEVELS = ['easy', 'normal', 'hard'];
  function levelOf(key) {
    var v = App.SD[key];
    return LEVELS.indexOf(v) >= 0 ? v : 'easy';
  }
  function buildLevels(elId, key, subs, onPick) {
    var el = $id(elId);
    if (!el) return;
    var cur = levelOf(key);
    var labels = { easy: '😊 쉬움', normal: '🤔 보통', hard: '🔥 어려움' };
    el.innerHTML = '';
    LEVELS.forEach(function (lv) {
      var b = document.createElement('button');
      b.className = 'lv-btn' + (lv === cur ? ' active' : '');
      b.innerHTML = labels[lv] + '<small>' + (subs[lv] || '') + '</small>';
      b.onclick = function () {
        App.SD[key] = lv;
        App.writeSave();
        Util.beep('ok');
        buildLevels(elId, key, subs, onPick);
        onPick(lv);
      };
      el.appendChild(b);
    });
  }

  /* ══════════════════ 🔢 수학 카드 ══════════════════ */

  var MATH_CATS = KD.MATH_CATS;
  var MATH_LEVEL_CATS = {
    easy: ['덧셈➕', '숫자읽기🔢'],
    normal: ['덧셈➕', '뺄셈➖', '숫자읽기🔢'],
    hard: Object.keys(MATH_CATS)
  };
  var mKeys = MATH_LEVEL_CATS.easy, mCat = 0, mIdx = 0, mCards = [], mFlip = false;

  function buildMTabs() {
    var el = $id('math-tabs');
    el.innerHTML = '';
    mKeys.forEach(function (k, i) {
      var b = document.createElement('button');
      b.className = 'cat-tab' + (i === 0 ? ' active' : '');
      b.textContent = k;
      b.onclick = function () {
        mCat = i; mIdx = 0; mFlip = false;
        $id('math-card').classList.remove('flipped');
        loadMCat();
        var all = document.querySelectorAll('#math-tabs .cat-tab');
        for (var j = 0; j < all.length; j++) all[j].classList.toggle('active', j === i);
      };
      el.appendChild(b);
    });
  }

  function loadMCat() {
    mCards = MATH_CATS[mKeys[mCat]].slice();
    showMCard();
  }

  function showMCard() {
    var c = mCards[mIdx];
    setText('math-q', c.q);
    setText('math-a', c.a);
    setText('math-counter', (mIdx + 1) + '/' + mCards.length);
    var pr = $id('math-prog');
    if (pr) pr.style.width = ((mIdx + 1) / mCards.length * 100) + '%';
    mFlip = false;
    $id('math-card').classList.remove('flipped');
  }

  function mathInit() {
    mCat = 0; mIdx = 0; mFlip = false;
    mKeys = MATH_LEVEL_CATS[levelOf('mathCardLevel')];
    buildLevels('math-levels', 'mathCardLevel',
      { easy: '덧셈·숫자읽기', normal: '뺄셈까지', hard: '곱셈까지' },
      function () { mathInit(); });
    buildMTabs();
    loadMCat();
  }
  function mathFlip() {
    mFlip = !mFlip;
    $id('math-card').classList.toggle('flipped', mFlip);
    if (mFlip) { Util.beep('ok'); mis('math'); }
  }
  function mathNext() {
    if (mIdx < mCards.length - 1) { mIdx++; showMCard(); }
    else {
      App.SD.mathDone = (App.SD.mathDone || 0) + 1;
      App.writeSave();
      App.checkAch();
      App.earnReward('🔢', '수학 카드 완주! 정말 똑똑해요! 🧠');
      /* 완주 후에는 순서를 섞어 같은 순서로 외우지 않게 한다 */
      mCards = shuffleAvoidFirst(mCards, mCards[mIdx] ? mCards[mIdx].q : null, function (c) { return c.q; });
      mIdx = 0;
      showMCard();
    }
  }
  function mathPrev() { if (mIdx > 0) { mIdx--; showMCard(); } }
  function shuffleAvoidFirst(cards, prevKey, keyFn) {
    var out = Util.shuffle(cards);
    if (out.length > 1 && prevKey != null && keyFn(out[0]) === prevKey) {
      var t = out[0]; out[0] = out[1]; out[1] = t;
    }
    return out;
  }
  function mathShuffle() {
    var prev = mCards[mIdx] ? mCards[mIdx].q : null;
    mCards = shuffleAvoidFirst(MATH_CATS[mKeys[mCat]], prev, function (c) { return c.q; });
    mIdx = 0; showMCard();
  }

  /* ══════════════════ 🔤 영어 카드 ══════════════════ */

  var ENG_CATS = KD.ENG_CATS;
  var ENG_LEVEL_CATS = {
    easy: ['알파벳🔤', '색깔🎨'],
    normal: ['동물🐾', '숫자🔢'],
    hard: Object.keys(ENG_CATS)
  };
  var eKeys = ENG_LEVEL_CATS.easy, eCat = 0, eIdx = 0, eCards = [], eFlip = false;

  function buildETabs() {
    var el = $id('eng-tabs');
    el.innerHTML = '';
    eKeys.forEach(function (k, i) {
      var b = document.createElement('button');
      b.className = 'cat-tab' + (i === 0 ? ' active' : '');
      b.textContent = k;
      b.onclick = function () {
        eCat = i; eIdx = 0; eFlip = false;
        $id('eng-card').classList.remove('flipped');
        loadECat();
        var all = document.querySelectorAll('#eng-tabs .cat-tab');
        for (var j = 0; j < all.length; j++) all[j].classList.toggle('active', j === i);
      };
      el.appendChild(b);
    });
  }

  function loadECat() {
    eCards = ENG_CATS[eKeys[eCat]].slice();
    showECard();
  }

  function showECard() {
    var c = eCards[eIdx];
    setText('eng-emoji', c.emoji);
    setText('eng-word', c.word);
    setText('eng-emoji2', c.emoji);
    setText('eng-ko', c.ko);
    var ex = $id('eng-ex');
    if (ex) ex.innerHTML = c.ex.replace('\n', '<br>');
    setText('eng-counter', (eIdx + 1) + '/' + eCards.length);
    var pr = $id('eng-prog');
    if (pr) pr.style.width = ((eIdx + 1) / eCards.length * 100) + '%';
    eFlip = false;
    $id('eng-card').classList.remove('flipped');
  }

  function engInit() {
    eCat = 0; eIdx = 0; eFlip = false;
    eKeys = ENG_LEVEL_CATS[levelOf('engLevel')];
    buildLevels('eng-levels', 'engLevel',
      { easy: '알파벳·색깔', normal: '동물·숫자', hard: '전부 섞어 보기' },
      function () { engInit(); });
    buildETabs(); loadECat();
  }
  function engFlip() {
    eFlip = !eFlip;
    $id('eng-card').classList.toggle('flipped', eFlip);
    if (eFlip) {
      Util.beep('ok');
      // 뒤집으면 한국어 뜻을 읽어 준다
      var c = eCards[eIdx];
      speak(c.ko, 'ko-KR', { rate: 0.9 });
    }
  }
  function engNext() {
    if (eIdx < eCards.length - 1) { eIdx++; showECard(); }
    else {
      App.SD.engDone = (App.SD.engDone || 0) + 1;
      App.writeSave();
      App.checkAch();
      App.earnReward('🔤', '영어 카드 완주! 훌륭해요! 🌟');
      /* 알파벳은 순서가 공부라 그대로, 다른 카드는 섞어서 다시 시작 */
      if (eKeys[eCat].indexOf('알파벳') < 0) {
        eCards = shuffleAvoidFirst(eCards, eCards[eIdx] ? eCards[eIdx].word : null, function (c) { return c.word; });
      }
      eIdx = 0;
      showECard();
    }
  }
  function engPrev() { if (eIdx > 0) { eIdx--; showECard(); } }
  function engShuffle() {
    var prev = eCards[eIdx] ? eCards[eIdx].word : null;
    eCards = shuffleAvoidFirst(ENG_CATS[eKeys[eCat]], prev, function (c) { return c.word; });
    eIdx = 0; showECard();
  }

  function speakEng() {
    var c = eCards[eIdx];
    var word = c.word.replace(/\s+/g, ' ').trim();
    var ok = speak(word, 'en-US', { rate: 0.8 });
    if (!ok) speak(c.ko, 'ko-KR', { rate: 0.9 });
    Util.beep('ok');
  }

  /* ══════════════════ 🕐 시계 읽기 ══════════════════ */

  var ckQ = 0, ckSc = 0, ckEl = 0, ckTid = null, ckTotal = 10, ckAnswered = false;
  var ckPrevKey = '';
  var ckDiff = (['easy', 'normal', 'hard'].indexOf(App.SD.clockDiff) >= 0) ? App.SD.clockDiff : 'easy';

  function ckClear() { clearInterval(ckTid); ckTid = null; }

  // 😊 쉬움: 정시·30분 / 🤔 보통: 15분 단위 / 🔥 도전: 5분·10분 단위
  function clockSetDiff(d) {
    ckDiff = (['easy', 'normal', 'hard'].indexOf(d) >= 0) ? d : 'easy';
    App.SD.clockDiff = ckDiff;
    App.writeSave();
    clockInit();
    Util.beep('ok');
    speak(ckDiff === 'hard' ? '도전! 오 분 십 분 단위예요.' : ckDiff === 'normal' ? '보통! 십오 분 단위예요.' : '쉬움! 정각하고 삼십 분이에요.', 'ko-KR', { rate: 0.95 });
  }

  function clockDiffUI() {
    var e = $id('ck-diff-easy'), n = $id('ck-diff-normal'), h = $id('ck-diff-hard');
    if (e) e.classList.toggle('active', ckDiff === 'easy');
    if (n) n.classList.toggle('active', ckDiff === 'normal');
    if (h) h.classList.toggle('active', ckDiff === 'hard');
    var tip = $id('ck-diff-tip');
    if (tip) tip.textContent = ckDiff === 'hard' ? '5분·10분 단위까지 읽어 봐요'
      : ckDiff === 'normal' ? '15분, 30분, 45분을 읽어 봐요' : '정각과 30분을 먼저 익혀요';
  }

  function clockInit() {
    ckQ = 0; ckSc = 0; ckEl = 0; ckAnswered = false;
    ckClear();
    clockDiffUI();
    setText('ck-sc', '0'); setText('ck-tm', '0');
    $id('ck-next-btn').style.display = 'none';
    ckTid = setInterval(function () { ckEl++; setText('ck-tm', String(ckEl)); }, 1000);
    clockMakeQ();
  }

  // 난이도별 분 선택지
  function ckMinuteOpts() {
    if (ckDiff === 'hard') return [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    if (ckDiff === 'normal') return [0, 15, 30, 45];
    return [0, 30];
  }
  function ckLabel(h, m) { return m === 0 ? h + '시 정각' : h + '시 ' + m + '분'; }

  function clockMakeQ() {
    ckAnswered = false;
    $id('ck-next-btn').style.display = 'none';
    setText('ck-fb', '');
    setText('ck-num', String(ckQ + 1));
    var pr = $id('ck-prog');
    if (pr) pr.style.width = ((ckQ + 1) / ckTotal * 100) + '%';
    var mOpts = ckMinuteOpts();
    var m = mOpts[Util.randInt(mOpts.length)];
    var h = Util.randInt(12) + 1;
    var guardT = 0;
    while (h + ':' + m === ckPrevKey && guardT++ < 20) { /* 같은 시각 연속 출제 방지 */
      m = mOpts[Util.randInt(mOpts.length)];
      h = Util.randInt(12) + 1;
    }
    ckPrevKey = h + ':' + m;
    drawClock(h, m);
    /* 가끔은 거꾸로: 바늘이 가리키는 숫자/분만 묻는다 */
    var ckForm = Util.randInt(10);
    if (ckForm < 2 && ckDiff !== 'easy') {
      var askMin = ckForm === 0;
      setText('ck-q', askMin ? '긴바늘은 몇 분을 가리킬까요?' : '짧은바늘은 몇 시 근처일까요?');
      speak(askMin ? '긴바늘은 몇 분을 가리킬까요?' : '짧은바늘은 몇 시 근처일까요?', 'ko-KR', { rate: 0.95, pitch: 1.1 });
      var correct2 = askMin ? m + '분' : h + '시';
      var wrongSet = {};
      var guard2 = 0;
      while (Object.keys(wrongSet).length < 3 && guard2++ < 80) {
        var cand = askMin ? mOpts[Util.randInt(mOpts.length)] + '분' : (Util.randInt(12) + 1) + '시';
        if (cand !== correct2) wrongSet[cand] = 1;
      }
      var el2 = $id('ck-choices');
      el2.innerHTML = '';
      Util.shuffle([correct2].concat(Object.keys(wrongSet))).forEach(function (c) {
        var btn = document.createElement('button');
        btn.className = 'clock-choice';
        btn.textContent = c;
        btn.onclick = function () { clockAnswer(c, correct2, btn); };
        el2.appendChild(btn);
      });
      return;
    }
    setText('ck-q', '몇 시 몇 분일까요?');
    speak('몇 시 몇 분일까요?', 'ko-KR', { rate: 0.95, pitch: 1.1 });

    var correct = ckLabel(h, m);
    var wrongs = {};
    var guard = 0;
    while (Object.keys(wrongs).length < 3 && guard++ < 120) {
      var wh = Util.randInt(12) + 1;
      var wm = mOpts[Util.randInt(mOpts.length)];
      // 도전 난이도에서는 정답과 5분 차이 나는 보기를 하나 넣어 헷갈리게 한다.
      if (guard % 3 === 0 && ckDiff !== 'easy') {
        wm = (m + (Util.randInt(2) ? (ckDiff === 'hard' ? 5 : 15) : (ckDiff === 'hard' ? 55 : 45))) % 60;
        wh = h;
      }
      var t = ckLabel(wh, wm);
      if (t !== correct) wrongs[t] = 1;
    }
    var choices = Util.shuffle([correct].concat(Object.keys(wrongs)));
    var el = $id('ck-choices');
    el.innerHTML = '';
    choices.forEach(function (c) {
      var btn = document.createElement('button');
      btn.className = 'clock-choice';
      btn.textContent = c;
      btn.onclick = function () { clockAnswer(c, correct, btn); };
      el.appendChild(btn);
    });
  }

  function drawClock(h, m) {
    var svg = $id('clock-svg');
    var cx = 100, cy = 100, r = 92;
    var out = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#fff" stroke="#cfd8dc" stroke-width="3"/>';
    // 분 눈금 60개 (5분마다 굵게)
    for (var i = 0; i < 60; i++) {
      var a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      var major = i % 5 === 0;
      var r1 = major ? 76 : 84;
      out += '<line x1="' + (cx + Math.cos(a) * r1).toFixed(1) + '" y1="' + (cy + Math.sin(a) * r1).toFixed(1) + '" x2="' + (cx + Math.cos(a) * 89).toFixed(1) + '" y2="' + (cy + Math.sin(a) * 89).toFixed(1) + '" stroke="' + (major ? '#78909c' : '#cfd8dc') + '" stroke-width="' + (major ? 2.4 : 1) + '" stroke-linecap="round"/>';
    }
    // 보통·도전 난이도에서는 5·10·…·55 분 숫자를 작게 보여 준다
    if (ckDiff !== 'easy') {
      for (var q = 5; q <= 55; q += 5) {
        var aq = (q / 60) * Math.PI * 2 - Math.PI / 2;
        out += '<text x="' + (cx + Math.cos(aq) * 66).toFixed(1) + '" y="' + (cy + Math.sin(aq) * 66).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-family="Jua,sans-serif" fill="#b0bec5">' + q + '</text>';
      }
    }
    // 1~12 시 숫자 — 크고 또렷하게
    for (var n = 1; n <= 12; n++) {
      var an = (n / 12) * Math.PI * 2 - Math.PI / 2;
      out += '<text x="' + (cx + Math.cos(an) * 54).toFixed(1) + '" y="' + (cy + Math.sin(an) * 54).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="bold" font-family="Jua,sans-serif" fill="#37474f">' + n + '</text>';
    }
    var ha = ((h % 12 + m / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    var ma = (m / 60) * Math.PI * 2 - Math.PI / 2;
    // 시침(짧고 파랗게) · 분침(길고 빨갛게) — 한눈에 구분되도록
    out += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(ma) * 78).toFixed(1) + '" y2="' + (cy + Math.sin(ma) * 78).toFixed(1) + '" stroke="#e53935" stroke-width="5" stroke-linecap="round"/>';
    out += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + Math.cos(ha) * 46).toFixed(1) + '" y2="' + (cy + Math.sin(ha) * 46).toFixed(1) + '" stroke="#1565c0" stroke-width="8" stroke-linecap="round"/>';
    out += '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#263238"/>';
    svg.innerHTML = out;
  }

  function clockAnswer(chosen, correct, btn) {
    if (ckAnswered) return;
    ckAnswered = true;
    var all = document.querySelectorAll('.clock-choice');
    for (var i = 0; i < all.length; i++) all[i].onclick = null;
    if (chosen === correct) {
      btn.classList.add('correct');
      setText('ck-fb', '🎉 정답이에요!');
      ckSc += 10;
      setText('ck-sc', String(ckSc));
      App.SD.clockCorrect = (App.SD.clockCorrect || 0) + 1;
      App.writeSave();
      App.checkAch();
      mis('clock');
      Util.beep('combo');
      speak(correct + '! 정답이에요!', 'ko-KR', { rate: 0.95 });
    } else {
      btn.classList.add('wrong');
      setText('ck-fb', '괜찮아요! 정답은 "' + correct + '"');
      for (var j = 0; j < all.length; j++) if (all[j].textContent === correct) all[j].classList.add('correct');
      Util.beep('ng');
      speak('정답은 ' + correct + ' 예요', 'ko-KR', { rate: 0.92 });
    }
    ckQ++;
    if (ckQ >= ckTotal) {
      ckClear();
      setTimeout(function () {
        App.earnReward('🕐', '시계 퀴즈 완료! ' + ckSc + '점! ⏰');
        ckQ = 0;
      }, 900);
    } else {
      $id('ck-next-btn').style.display = 'inline-block';
    }
  }

  function clockNext() { clockMakeQ(); }
  function clockSpeakQ() { speak('몇 시 몇 분일까요?', 'ko-KR', { rate: 0.95 }); }
  /* ══════════════════ 📝 단어 퀴즈 ══════════════════ */

  var WQ_CATS = KD.WQ_CATS;
  var wqKeys = Object.keys(WQ_CATS), wqCat = 0, wqIdx = 0, wqCards = [], wqSc = 0, wqCombo = 0, wqAnswered = false;
  var wqPrevType = '', wqLastWord = '';

  /* 자음·모음/받침 힌트 — 한글 음절을 초성·종성으로 풀어 보여 준다 */
  var JAMO_CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  var JAMO_JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  function jamoOf(word) {
    var cho = [], jong = [];
    var w = String(word || '');
    for (var i = 0; i < w.length; i++) {
      var c = w.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        var n = c - 0xAC00;
        cho.push(JAMO_CHO.charAt(Math.floor(n / 588)));
        var j = JAMO_JONG[n % 28];
        if (j) jong.push(j);
      } else {
        cho.push(w.charAt(i));
      }
    }
    return {
      cho: cho.join(' '),
      jong: jong.length ? jong.join(' ') : '없어요'
    };
  }
  function jamoLine(word) {
    var j = jamoOf(word);
    return '🧩 초성 ' + j.cho + ' · 받침 ' + j.jong;
  }
  window._jamoHint = jamoLine;

  function buildWqTabs() {
    var el = $id('wq-tabs');
    el.innerHTML = '';
    wqKeys.forEach(function (k, i) {
      var b = document.createElement('button');
      b.className = 'wq-cat-tab' + (i === 0 ? ' active' : '');
      b.textContent = k;
      b.onclick = function () {
        wqCat = i; wqIdx = 0; wqSc = 0; wqCombo = 0; wqAnswered = false;
        loadWqCat();
        var all = document.querySelectorAll('.wq-cat-tab');
        for (var j = 0; j < all.length; j++) all[j].classList.toggle('active', j === i);
      };
      el.appendChild(b);
    });
  }

  function loadWqCat() {
    wqCards = shuffleAvoidFirst(WQ_CATS[wqKeys[wqCat]], wqLastWord || null, function (c) { return c.word; });
    setText('wq-sc', '0');
    setText('wq-combo', '0');
    showWqCard();
  }

  function showWqCard() {
    wqAnswered = false;
    $id('wq-next').style.display = 'none';
    setText('wq-fb', '');
    var c = wqCards[wqIdx];
    var tot = wqCards.length;
    setText('wq-num', String(wqIdx + 1));
    setText('wq-tot', String(tot));
    var pr = $id('wq-prog');
    if (pr) pr.style.width = ((wqIdx + 1) / tot * 100) + '%';
    var wqLv = levelOf('wordLevel');
    /* 묻는 방식을 카드마다 바꿔 같은 방식이 연속되지 않게 한다 */
    var wqTypes = wqLv === 'easy' ? ['pic', 'blank', 'pic', 'cho']
      : wqLv === 'normal' ? ['pic', 'cho', 'listen', 'blank']
      : ['cho', 'listen', 'blank', 'pic'];
    var wqType = wqTypes[Util.randInt(wqTypes.length)];
    var guardW = 0;
    while (wqType === wqPrevType && guardW++ < 10) wqType = wqTypes[Util.randInt(wqTypes.length)];
    wqPrevType = wqType;
    wqLastWord = c.word;
    if (wqType === 'listen') {
      setText('wq-emoji', '🔊');
      setText('wq-hint', '소리를 듣고 맞는 단어를 골라요!');
      setText('wq-blank', '_ '.repeat(c.word.length).trim());
      setText('wq-jamo', wqLv === 'hard' ? '' : jamoLine(c.word));
      setTimeout(function () {
        if (wqCards[wqIdx] === c && !wqAnswered) {
          if (!speak(c.word, 'ko-KR', { rate: 0.85 })) setText('wq-hint', '💡 ' + c.hint);
        }
      }, 280);
    } else if (wqType === 'cho') {
      setText('wq-emoji', jamoOf(c.word).cho);
      setText('wq-hint', wqLv === 'hard' ? '초성만 보고 맞혀 봐요!' : '초성과 힌트를 보고 맞혀 봐요! · ' + c.hint);
      setText('wq-blank', '_ '.repeat(c.word.length).trim());
      setText('wq-jamo', wqLv === 'hard' ? '' : '🧩 받침 ' + jamoOf(c.word).jong);
    } else if (wqType === 'blank') {
      setText('wq-emoji', c.em);
      setText('wq-hint', '빈칸 글자를 떠올려 단어를 완성해요! · ' + c.hint);
      setText('wq-blank', c.word.slice(0, c.word.length - 1) + ' _');
      setText('wq-jamo', wqLv === 'hard' ? '' : jamoLine(c.word));
    } else {
      setText('wq-emoji', c.em);
      // 쉬움: 힌트+첫 글자+초성 / 보통: 첫 글자+초성 / 어려움: 그림만
      setText('wq-hint', wqLv === 'easy' ? c.hint : wqLv === 'normal' ? '초성을 보고 맞혀 봐요!' : '그림만 보고 맞혀 봐요!');
      setText('wq-blank', wqLv === 'hard'
        ? '_ '.repeat(c.word.length).trim()
        : c.word[0] + ' _ '.repeat(c.word.length - 1).trim());
      setText('wq-jamo', wqLv === 'hard' ? '' : jamoLine(c.word));
    }
    var allWords = WQ_CATS[wqKeys[wqCat]].map(function (x) { return x.word; });
    var pool = allWords.filter(function (w) { return w !== c.word; });
    if (wqType === 'cho') { /* 초성이 같은 보기는 힌트 없이는 구분이 안 돼 제외 */
      var choPool = pool.filter(function (w) { return jamoOf(w).cho !== jamoOf(c.word).cho; });
      if (choPool.length >= 3) pool = choPool;
    }
    if (wqLv === 'hard') { /* 어려움: 글자 수가 같은 헷갈리는 보기 우선 */
      var sameLen = pool.filter(function (w) { return w.length === c.word.length; });
      if (sameLen.length >= 3) pool = sameLen;
    }
    var wrongs = Util.shuffle(pool).slice(0, 3);
    var choices = Util.shuffle([c.word].concat(wrongs));
    var el = $id('wq-choices');
    el.innerHTML = '';
    choices.forEach(function (ch) {
      var b = document.createElement('button');
      b.className = 'wq-choice';
      b.textContent = ch;
      b.onclick = function () { wqAnswer(ch, c.word, b); };
      el.appendChild(b);
    });
  }

  function wqAnswer(chosen, correct, btn) {
    if (wqAnswered) return;
    wqAnswered = true;
    var all = document.querySelectorAll('.wq-choice');
    for (var i = 0; i < all.length; i++) all[i].onclick = null;
    if (chosen === correct) {
      btn.classList.add('correct');
      wqCombo++;
      wqSc += wqCombo >= 3 ? 15 : 10;
      setText('wq-sc', String(wqSc));
      setText('wq-combo', String(wqCombo));
      setText('wq-fb', wqCombo >= 3 ? '🔥 ' + wqCombo + '연속! 멋져요!' : '🎉 정답!');
      setText('wq-blank', correct);
      mis('word');
      Util.beep(wqCombo >= 3 ? 'combo' : 'ok');
      speak(correct, 'ko-KR', { rate: 0.92 });
    } else {
      btn.classList.add('wrong');
      wqCombo = 0;
      setText('wq-combo', '0');
      for (var j = 0; j < all.length; j++) if (all[j].textContent === correct) all[j].classList.add('correct');
      setText('wq-fb', '아쉬워요! 정답은 "' + correct + '"');
      Util.beep('ng');
    }
    wqIdx++;
    if (wqIdx >= wqCards.length) {
      setTimeout(function () {
        App.earnReward('📝', '단어 퀴즈 완료! ' + wqSc + '점! 어휘왕! 📚');
        wqIdx = 0; wqSc = 0; wqCombo = 0;
        loadWqCat();
      }, 900);
    } else {
      $id('wq-next').style.display = 'inline-block';
    }
  }

  function wordNext() { if (wqIdx < wqCards.length) showWqCard(); }

  function wordSpeakHint() {
    var c = wqCards[wqIdx];
    if (!c) return;
    var ok = speak(c.hint, 'ko-KR', { rate: 0.9 });
    if (!ok) setText('wq-fb', '💡 ' + c.hint);
    Util.beep('ok');
  }

  /* ══════════════════ 🔊 받아쓰기 ══════════════════ */

  var DICT_CATS = KD.DICT_CATS;
  var dKeys = Object.keys(DICT_CATS), dCat = 0, dIdx = 0, dCards = [], dSc = 0, dCombo = 0, dAnswered = false;
  var dPrevType = '', dLastWord = '';

  function buildDictTabs() {
    var el = $id('dict-tabs');
    el.innerHTML = '';
    dKeys.forEach(function (k, i) {
      var b = document.createElement('button');
      b.className = 'cat-tab' + (i === 0 ? ' active' : '');
      b.textContent = k;
      b.onclick = function () {
        dCat = i; dIdx = 0; dSc = 0; dCombo = 0; dAnswered = false;
        loadDictCat();
        var all = document.querySelectorAll('#dict-tabs .cat-tab');
        for (var j = 0; j < all.length; j++) all[j].classList.toggle('active', j === i);
      };
      el.appendChild(b);
    });
  }

  function loadDictCat() {
    dCards = shuffleAvoidFirst(DICT_CATS[dKeys[dCat]], dLastWord || null, function (c) { return c.word; });
    setText('dict-sc', '0');
    setText('dict-combo', '0');
    showDictCard();
  }

  function showDictCard() {
    dAnswered = false;
    $id('dict-next').style.display = 'none';
    setText('dict-fb', '');
    setText('dict-hint', '버튼을 눌러 소리를 들어봐요!');
    var c = dCards[dIdx];
    var tot = dCards.length;
    setText('dict-num', String(dIdx + 1));
    setText('dict-tot', String(tot));
    var pr = $id('dict-prog');
    if (pr) pr.style.width = ((dIdx + 1) / tot * 100) + '%';
    var all = DICT_CATS[dKeys[dCat]];
    var dLv = levelOf('dictLevel');
    /* 듣기 위주이되 그림·초성으로 묻는 카드를 섞는다(연속 같은 방식 방지) */
    var dTypes = ['listen', 'listen', 'pic', 'cho'];
    var dType = dTypes[Util.randInt(dTypes.length)];
    var guardD = 0;
    while (dType === dPrevType && dType !== 'listen' && guardD++ < 10) dType = dTypes[Util.randInt(dTypes.length)];
    dPrevType = dType;
    dLastWord = c.word;
    if (dType === 'pic') setText('dict-hint', c.em + ' 그림의 이름은 무엇일까요? · ' + c.hint);
    else if (dType === 'cho') setText('dict-hint', '초성 ' + jamoOf(c.word).cho + ' · ' + c.hint);
    setText('dict-jamo', dLv === 'hard' ? '' : jamoLine(c.word));
    var dPool = all.filter(function (w) { return w.word !== c.word; });
    if (dLv === 'hard') { /* 어려움: 첫 글자나 길이가 같은 헷갈리는 보기 우선 */
      var similar = dPool.filter(function (w) { return w.word[0] === c.word[0] || w.word.length === c.word.length; });
      if (similar.length >= 3) dPool = similar;
    }
    var wrongs = Util.shuffle(dPool).slice(0, 3);
    var choices = Util.shuffle([c].concat(wrongs));
    var el = $id('dict-choices');
    el.innerHTML = '';
    choices.forEach(function (ch) {
      var b = document.createElement('button');
      b.className = 'dict-choice';
      // 쉬움만 그림 힌트를 함께 보여 준다
      b.innerHTML = (dLv === 'easy' ? '<span style="font-size:1.4rem;">' + ch.em + '</span><br>' : '') + ch.word;
      b.onclick = function () { dictAnswer(ch.word, c.word, b); };
      el.appendChild(b);
    });
    if (dType === 'listen') setTimeout(function () { dictSpeak(); }, 260);
  }

  function dictSpeak() {
    var c = dCards[dIdx];
    if (!c) return;
    var ok = speak(c.word, 'ko-KR', { rate: 0.85, pitch: 1.05 });
    if (!ok) {
      setText('dict-hint', '⚠️ 이 기기는 소리를 못 내요. 힌트: ' + c.hint);
      return;
    }
    Util.beep('ok');
    setTimeout(function () {
      if (!dAnswered) setText('dict-hint', '💡 힌트: ' + c.hint);
    }, levelOf('dictLevel') === 'hard' ? 2600 : 900);
  }

  function dictAnswer(chosen, correct, btn) {
    if (dAnswered) return;
    dAnswered = true;
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    var all = document.querySelectorAll('.dict-choice');
    for (var i = 0; i < all.length; i++) all[i].onclick = null;
    if (chosen === correct) {
      btn.classList.add('correct');
      dCombo++;
      dSc += dCombo >= 3 ? 15 : 10;
      setText('dict-sc', String(dSc));
      setText('dict-combo', String(dCombo));
      setText('dict-fb', dCombo >= 3 ? '🔥 ' + dCombo + '연속! 귀가 밝아요!' : '🎉 정답!');
      mis('dict');
      Util.beep(dCombo >= 3 ? 'combo' : 'ok');
      speak(correct, 'ko-KR', { rate: 0.9 });
    } else {
      btn.classList.add('wrong');
      dCombo = 0;
      setText('dict-combo', '0');
      for (var j = 0; j < all.length; j++) if (all[j].textContent.indexOf(correct) >= 0) all[j].classList.add('correct');
      setText('dict-fb', '괜찮아요! 정답은 "' + correct + '"');
      Util.beep('ng');
    }
    dIdx++;
    if (dIdx >= dCards.length) {
      setTimeout(function () {
        App.SD.engDone = (App.SD.engDone || 0) + 1;
        App.writeSave();
        App.checkAch();
        App.earnReward('🔊', '받아쓰기 완료! ' + dSc + '점! 👂');
        dIdx = 0; dSc = 0; dCombo = 0;
        loadDictCat();
      }, 900);
    } else {
      $id('dict-next').style.display = 'inline-block';
    }
  }

  function dictNext() { if (dIdx < dCards.length) showDictCard(); }

  /* ══════════════════ ⚡ 빠른 덧셈 ══════════════════ */

  var addqDiff = 'normal', addqSc = 0, addqCorrect = 0, addqTotal = 10, addqCombo = 0,
    addqLimit = 5000, addqTimer = null, addqStart = 0, addqAnim = null, addqDone = false,
    addqA = 0, addqB = 0, addqOp = '+', addqAns = 0, addqPrevKey = '';

  function addqStop() {
    clearTimeout(addqTimer); addqTimer = null;
    if (addqAnim) { cancelAnimationFrame(addqAnim); addqAnim = null; }
  }

  function addqDiffSel() {
    addqStop();
    $id('addq-diff-sel').style.display = 'flex';
    $id('addq-body').style.display = 'none';
  }

  function addqBegin(diff) {
    addqDiff = diff;
    addqSc = 0; addqCorrect = 0; addqCombo = 0; addqDone = false;
    addqLimit = diff === 'easy' ? 8000 : diff === 'normal' ? 5000 : 3000;
    addqTotal = 10;
    $id('addq-diff-sel').style.display = 'none';
    $id('addq-body').style.display = 'flex';
    ['addq-sc', 'addq-correct', 'addq-combo'].forEach(function (id) { setText(id, '0'); });
    setText('addq-total', String(addqTotal));
    setText('addq-combo-msg', '');
    setText('addq-fb', '');
    addqNext();
  }

  function addqNext() {
    if (addqCorrect >= addqTotal) {
      addqStop();
      App.earnReward('⚡', '덧셈 퀴즈 완료! ' + addqSc + '점! 수학 천재! 🧮');
      setTimeout(addqDiffSel, 1400);
      return;
    }
    addqDone = false;
    setText('addq-fb', '');
    var max = addqDiff === 'easy' ? 10 : addqDiff === 'normal' ? 20 : 50;
    var guardA = 0;
    do { /* 같은 식이 연속으로 나오지 않게 */
      addqA = Util.randInt(max) + 1;
      addqB = Util.randInt(Math.max(1, max - addqA)) + 1;
      if (addqDiff !== 'easy' && Math.random() < 0.4) {
        addqOp = '−';
        if (addqA < addqB) { var t = addqA; addqA = addqB; addqB = t; }
        addqAns = addqA - addqB;
      } else {
        addqOp = '+';
        addqAns = addqA + addqB;
      }
    } while (addqA + addqOp + addqB === addqPrevKey && guardA++ < 20);
    addqPrevKey = addqA + addqOp + addqB;
    /* 가끔 빈칸·거꾸로 묻기: 보기 정답은 □에 들어갈 수로 바꾼다 */
    var addqForm = Util.randInt(10);
    if (addqForm < 2) {
      setText('addq-q', addqA + ' ' + addqOp + ' □ = ' + addqAns);
      addqAns = addqB;
    } else if (addqForm < 3 && addqOp === '+') {
      setText('addq-q', addqAns + ' − ' + addqA + ' = ?');
      addqAns = addqB;
    } else {
      setText('addq-q', addqA + ' ' + addqOp + ' ' + addqB + ' = ?');
    }
    var wrongs = {};
    var guard = 0;
    while (Object.keys(wrongs).length < 3 && guard++ < 60) {
      var w = addqAns + Util.randInt(9) - 4;
      if (w !== addqAns && w >= 0) wrongs[w] = 1;
    }
    var choices = Util.shuffle([addqAns].concat(Object.keys(wrongs).map(Number)));
    var el = $id('addq-choices');
    el.innerHTML = '';
    choices.forEach(function (ch) {
      var b = document.createElement('button');
      b.className = 'addq-choice';
      b.textContent = ch;
      b.onclick = function () { addqAnswer(ch, b); };
      el.appendChild(b);
    });
    addqStop();
    addqStart = Date.now();
    animateBar();
    addqTimer = setTimeout(function () { if (!addqDone) addqAnswer(null, null); }, addqLimit);
  }

  function animateBar() {
    var pct = Math.max(0, 100 - ((Date.now() - addqStart) / addqLimit * 100));
    var fill = $id('addq-timefill');
    if (fill) {
      fill.style.width = pct + '%';
      fill.style.background = pct > 50 ? 'linear-gradient(90deg,#FFD93D,#FF9800)'
        : pct > 20 ? 'linear-gradient(90deg,#FF9800,#f44336)' : 'linear-gradient(90deg,#f44336,#b71c1c)';
    }
    if (pct > 0 && !addqDone) addqAnim = requestAnimationFrame(animateBar);
  }

  function addqAnswer(chosen, btn) {
    if (addqDone) return;
    addqDone = true;
    addqStop();
    var fill = $id('addq-timefill');
    if (fill) fill.style.width = '0%';
    var all = document.querySelectorAll('.addq-choice');
    for (var i = 0; i < all.length; i++) all[i].onclick = null;
    if (chosen === addqAns) {
      if (btn) btn.classList.add('correct');
      addqCombo++;
      addqCorrect++;
      var bonus = addqCombo >= 3 ? 5 : 0;
      addqSc += 10 + bonus;
      setText('addq-sc', String(addqSc));
      setText('addq-correct', String(addqCorrect));
      setText('addq-combo', String(addqCombo));
      setText('addq-combo-msg', addqCombo >= 3 ? '🔥 ' + addqCombo + '연속 +' + bonus + '보너스!' : '');
      setText('addq-fb', '🎉 정답!');
      mis('math');
      Util.beep(addqCombo >= 3 ? 'combo' : 'ok');
    } else {
      if (btn) btn.classList.add('wrong');
      for (var j = 0; j < all.length; j++) if (parseInt(all[j].textContent, 10) === addqAns) all[j].classList.add('correct');
      addqCombo = 0;
      setText('addq-combo', '0');
      setText('addq-combo-msg', '');
      setText('addq-fb', chosen === null ? '⏰ 시간 초과! 정답은 ' + addqAns : '괜찮아요! 정답은 ' + addqAns);
      Util.beep('ng');
    }
    setTimeout(addqNext, 900);
  }

  /* ══════════════════ 📅 영어·한글 하루 코스 (10분) ══════════════════
     수학 하루 코스(math.js)와 같은 흐름: 개념 카드 → 예제 따라 하기 →
     문제 10개 → 틀린 것 복습 → 별·칭찬 마무리.
     화면과 학습 탭 진입 카드는 이 파일이 동적 DOM으로 만든다(공통 파일 무변경).
     기록은 kidsapp4 세이브의 새 필드 langStudy 에만 쌓고(예전 세이브 호환),
     진행 중 코스는 App.Resume('langCourse')에 자동 저장해 이어하기를 지원한다.
     오늘의 단어는 날짜로 정해져 같은 날 다시 열어도 같은 세트, 다음 날 바뀐다. */

  var LC_SUBJECTS = {
    eng: {
      name: '영어', em: '🔤', title: '오늘의 10분 영어',
      bg: 'linear-gradient(160deg,#1a1040,#4a148c 55%,#6a1b9a)',
      cardBg: 'linear-gradient(135deg,#8e24aa,#4a148c)',
      levelSubs: { easy: '알파벳·색깔', normal: '동물·숫자', hard: '전부+문장 빈칸' },
      freeLabel: '🔤 영어 카드로 자유 연습', freeOpen: 'openEnglish',
      doneMis: 'eng10', rewardEm: '🔤'
    },
    kor: {
      name: '한글', em: '🇰🇷', title: '오늘의 10분 한글',
      bg: 'linear-gradient(160deg,#0d2137,#1565c0 55%,#283593)',
      cardBg: 'linear-gradient(135deg,#1e88e5,#283593)',
      levelSubs: { easy: '자음·모음·짧은 단어', normal: '받침·초성 퀴즈', hard: '긴 단어·헷갈리는 보기' },
      freeLabel: '📝 단어 퀴즈로 자유 연습', freeOpen: 'openWord',
      doneMis: 'kor10', rewardEm: '🇰🇷'
    }
  };
  var LC_LEVEL_LABELS = { easy: '😊 쉬움', normal: '🤔 보통', hard: '🔥 도전' };
  var lcView = 'home';        // home | session | result
  var lcSubject = 'eng';
  var lcS = null;             // 진행 중 코스 세션

  /* ── 기록 저장(langStudy 새 필드만 추가) ── */
  function lcStore() {
    if (!App.SD.langStudy || typeof App.SD.langStudy !== 'object') App.SD.langStudy = {};
    var root = App.SD.langStudy;
    ['eng', 'kor'].forEach(function (k) {
      if (!root[k] || typeof root[k] !== 'object') root[k] = {};
      var r = root[k];
      if (!r.days || typeof r.days !== 'object') r.days = {};
      if (typeof r.courseDone !== 'number') r.courseDone = 0;
      if (typeof r.best !== 'number') r.best = 0;
      if (typeof r.stars !== 'number') r.stars = 0;
      if (typeof r.last !== 'string') r.last = '';
      if (!Array.isArray(r.recent)) r.recent = []; /* 최근 출제 단어(반복 방지, 새 필드) */
      if (typeof r.runs !== 'number') r.runs = 0;  /* 코스 시작 횟수(같은 날 재시작 시 세트 변경) */
      if (LEVELS.indexOf(r.level) < 0) {
        // 처음엔 기존 카드/퀴즈 단계 설정을 이어받는다
        r.level = levelOf(k === 'eng' ? 'engLevel' : 'wordLevel');
      }
    });
    return root;
  }
  function lcRec(subject) { return lcStore()[subject]; }
  function lcTodayKey(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function lcStreak(subject) {
    var days = lcRec(subject).days, n = 0, off = days[lcTodayKey(0)] ? 0 : -1;
    while (days[lcTodayKey(off)]) { n++; off--; }
    return n;
  }
  function lcStarsHtml(n) { return '⭐'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n)); }
  function lcEsc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/"/g, '&quot;').replace(/\n/g, '<br>');
  }

  /* ── 날짜 기반 결정적 난수(같은 날 = 같은 오늘의 단어) ── */
  function lcHash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function lcRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function lcShuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function lcDayNumber(dateKey) {
    var p = String(dateKey).split('-');
    return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
  }

  /* ── 콘텐츠 풀(기존 영어 카드·한글 단어·받아쓰기 재사용) ── */
  function lcEngCats(level) { return ENG_LEVEL_CATS[level] || ENG_LEVEL_CATS.easy; }
  function lcEngPool(level) {
    var out = [];
    lcEngCats(level).forEach(function (cat) {
      (ENG_CATS[cat] || []).forEach(function (c) {
        out.push({ em: c.emoji, word: c.word, ko: c.ko, ex: c.ex || '', cat: cat });
      });
    });
    return out;
  }
  var lcKorPoolCache = null;
  function lcKorPool() {
    if (lcKorPoolCache) return lcKorPoolCache;
    var seen = {}, out = [];
    [WQ_CATS, DICT_CATS].forEach(function (cats) {
      Object.keys(cats).forEach(function (cat) {
        cats[cat].forEach(function (c) {
          if (seen[c.word]) return;
          seen[c.word] = 1;
          out.push({ em: c.em, word: c.word, hint: c.hint || '', cat: cat });
        });
      });
    });
    lcKorPoolCache = out;
    return out;
  }
  function lcKorCats() { return Object.keys(WQ_CATS); }
  function lcHasJong(word) {
    for (var i = 0; i < word.length; i++) {
      var c = word.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) return true;
    }
    return false;
  }
  function lcKorFits(word, level) {
    var len = word.length;
    if (level === 'easy') return len <= 2;
    if (level === 'normal') return len >= 2 && len <= 3;
    return len >= 3 || (len === 2 && lcHasJong(word)); // 도전: 긴 단어·받침 단어
  }
  /* 한글 음절 분해: 학교 → 학(ㅎ+ㅏ+ㄱ) · 교(ㄱ+ㅛ) */
  var JAMO_JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  function lcSyllableParts(word) {
    var parts = [];
    for (var i = 0; i < word.length; i++) {
      var c = word.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        var n = c - 0xAC00;
        var cho = JAMO_CHO.charAt(Math.floor(n / 588));
        var jung = JAMO_JUNG.charAt(Math.floor((n % 588) / 28));
        var jong = JAMO_JONG[n % 28];
        parts.push(word.charAt(i) + '(' + cho + '+' + jung + (jong ? '+' + jong : '') + ')');
      } else {
        parts.push(word.charAt(i));
      }
    }
    return parts.join(' · ');
  }
  function lcJongsOf(word) {
    var out = [];
    for (var i = 0; i < word.length; i++) {
      var c = word.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        var j = JAMO_JONG[(c - 0xAC00) % 28];
        if (j && out.indexOf(j) < 0) out.push(j);
      }
    }
    return out;
  }

  /* 오늘의 카테고리(날짜+시작 횟수로 돌아가며) + 개념 단어 5개 + 문제용 추가 5개.
     최근에 나온 단어는 뒤로 미뤄 같은 단어가 며칠 연속·같은 날 재시작에 반복되지 않게 한다. */
  function lcPickToday(subject, level, dateKey, rng, salt, recentWords) {
    var cats = subject === 'eng' ? lcEngCats(level) : lcKorCats();
    var cat = cats[Math.abs(lcDayNumber(dateKey) + (salt || 0)) % cats.length];
    var pool = subject === 'eng' ? lcEngPool(level) : lcKorPool();
    var recent = {};
    (recentWords || []).forEach(function (w) { recent[w] = 1; });
    var fits = function (x) { return subject === 'eng' || lcKorFits(x.word, level); };
    /* 섞은 뒤 최근 단어를 뒤로 보낸다(완전 배제는 하지 않아 풀이 작아도 채워진다) */
    var freshFirst = function (arr) {
      var sh = lcShuffle(arr, rng);
      return sh.filter(function (x) { return !recent[x.word]; })
        .concat(sh.filter(function (x) { return recent[x.word]; }));
    };
    var usedWord = {};
    var take = function (arr, n, out) {
      for (var i = 0; i < arr.length && out.length < n; i++) {
        if (usedWord[arr[i].word]) continue;
        usedWord[arr[i].word] = 1;
        out.push(arr[i]);
      }
      return out;
    };
    var inCat = pool.filter(function (x) { return x.cat === cat; });
    var concept = take(freshFirst(inCat.filter(fits)), 5, []);
    if (concept.length < 5) take(freshFirst(pool.filter(fits)), 5, concept);
    if (concept.length < 5) take(freshFirst(pool), 5, concept);
    var extra = take(freshFirst(pool.filter(fits)), 5, []);
    if (extra.length < 5) take(freshFirst(pool), 5, extra);
    return { cat: cat, concept: concept, extra: extra, pool: pool };
  }

  /* 보기 고르기: 같은 카테고리 우선, 도전 단계는 헷갈리는 보기(길이·첫 글자) 우선 */
  function lcDistractors(pool, item, keyFn, n, rng, hard, filterFn) {
    var ans = keyFn(item);
    var seen = {}, cand = [];
    pool.forEach(function (x) {
      var k = keyFn(x);
      if (k === ans || seen[k]) return;
      if (filterFn && !filterFn(x)) return; /* 그림·초성이 같아 헷갈리는 보기 제외용 */
      seen[k] = 1;
      cand.push(x);
    });
    cand = lcShuffle(cand, rng);
    cand.sort(function (a, b) {
      var sa = (a.cat === item.cat ? 2 : 0), sb = (b.cat === item.cat ? 2 : 0);
      if (hard) {
        if (String(keyFn(a)).length === String(ans).length) sa += 1;
        if (String(keyFn(b)).length === String(ans).length) sb += 1;
        if (String(keyFn(a)).charAt(0) === String(ans).charAt(0)) sa += 1;
        if (String(keyFn(b)).charAt(0) === String(ans).charAt(0)) sb += 1;
      }
      return sb - sa;
    });
    return cand.slice(0, n).map(keyFn);
  }
  function lcChoices(ans, wrongs, rng) { return lcShuffle([ans].concat(wrongs), rng); }

  /* ── 문제 만들기 ── */
  function lcEngQuestion(item, type, level, pool, rng) {
    var nWrong = level === 'easy' ? 2 : 3;
    var hard = level === 'hard';
    var explain = item.word + ' = ' + item.ko + (item.ex ? '\n' + item.ex.split('\n')[0] : '');
    var q = { type: type, word: item.word, visual: '', prompt: '', sub: '', speakText: '', speakLang: 'en-US',
      fallback: '', ans: '', choices: [], explain: explain, mission: 'eng' };
    var wordWrongs = function (filterFn) {
      return lcDistractors(pool, item, function (x) { return x.word; }, nWrong, rng, hard, filterFn);
    };
    if (type === 'spell' || type === 'order') {
      var letters = item.word.split('');
      if (!/^[a-z]{3,}$/.test(item.word)) type = q.type = 'kopick';
      else if (type === 'spell') {
        var cutAt = 1 + Math.floor(rng() * (letters.length - 2));
        var masked = letters.map(function (ch, j) { return j === cutAt ? '_' : ch; }).join(' ');
        q.visual = masked;
        q.prompt = '빈칸 글자를 떠올려 단어를 완성해요';
        q.sub = '힌트: ' + item.ko + ' ' + item.em;
        q.ans = item.word;
        q.choices = lcChoices(item.word, wordWrongs(function (x) {
          return !(x.word.length === item.word.length &&
            x.word.split('').every(function (ch, j) { return j === cutAt || ch === letters[j]; }));
        }), rng);
        return q;
      } else {
        var shuffledLetters = lcShuffle(letters, rng);
        if (shuffledLetters.join('') === item.word) shuffledLetters.reverse();
        q.visual = shuffledLetters.join(' · ');
        q.prompt = '글자를 순서대로 놓으면 어떤 단어일까요?';
        q.sub = '힌트: ' + item.ko + ' ' + item.em;
        q.ans = item.word;
        q.choices = lcChoices(item.word, wordWrongs(function (x) {
          return x.word.split('').sort().join('') !== letters.slice().sort().join('');
        }), rng);
        return q;
      }
    }
    if (type === 'picpick') { /* 거꾸로: 단어를 보고 그림 고르기 */
      q.visual = item.word;
      q.prompt = '이 단어의 그림은 무엇일까요?';
      q.speakText = item.word;
      q.ans = item.em + ' ' + item.ko;
      q.choices = lcChoices(q.ans, lcDistractors(pool, item,
        function (x) { return x.em + ' ' + x.ko; }, nWrong, rng, hard,
        function (x) { return x.em !== item.em && x.ko !== item.ko; }), rng);
      return q;
    }
    if (type === 'sentence') {
      var line = (item.ex || '').split('\n')[0];
      var idx = line.toLowerCase().indexOf(item.word.toLowerCase());
      if (idx < 0) type = q.type = 'kopick';
      else {
        q.visual = '✏️';
        q.prompt = line.slice(0, idx) + '_____' + line.slice(idx + item.word.length);
        q.sub = '빈칸에 알맞은 영어 단어는?';
        q.ans = item.word;
        q.choices = lcChoices(item.word,
          lcDistractors(pool, item, function (x) { return x.word; }, nWrong, rng, hard), rng);
        return q;
      }
    }
    if (type === 'listen') {
      q.visual = '🔊';
      q.prompt = '듣고 맞는 영어 단어를 골라요';
      q.speakText = item.word;
      q.fallback = '힌트: ' + item.ko + ' ' + item.em;
      if (level === 'easy') {
        q.ans = item.em + ' ' + item.word;
        q.choices = lcChoices(q.ans, lcDistractors(pool, item,
          function (x) { return x.em + ' ' + x.word; }, nWrong, rng, hard), rng);
      } else {
        q.ans = item.word;
        q.choices = lcChoices(item.word, lcDistractors(pool, item,
          function (x) { return x.word; }, nWrong, rng, hard), rng);
      }
    } else if (type === 'wordko') {
      q.visual = item.word;
      q.prompt = '이 단어의 뜻은 무엇일까요?';
      q.speakText = item.word;
      q.ans = item.ko;
      q.choices = lcChoices(item.ko, lcDistractors(pool, item,
        function (x) { return x.ko; }, nWrong, rng, hard), rng);
    } else if (type === 'kopick') {
      q.visual = level === 'hard' ? '❓' : item.em;
      q.prompt = '"' + item.ko + '"는 영어로 무엇일까요?';
      q.ans = item.word;
      q.choices = lcChoices(item.word, lcDistractors(pool, item,
        function (x) { return x.word; }, nWrong, rng, hard), rng);
    } else { // pic
      q.visual = item.em;
      q.prompt = '그림의 영어 단어는 무엇일까요?';
      q.sub = level === 'easy' ? '힌트: ' + item.ko : '';
      q.ans = item.word;
      q.choices = lcChoices(item.word, wordWrongs(function (x) { return x.em !== item.em; }), rng);
    }
    return q;
  }

  function lcKorQuestion(item, type, level, pool, rng) {
    var nWrong = level === 'easy' ? 2 : 3;
    var hard = level === 'hard';
    var explain = '"' + item.word + '" ' + item.em + ' · ' + lcSyllableParts(item.word);
    var q = { type: type, word: item.word, visual: '', prompt: '', sub: '', speakText: '', speakLang: 'ko-KR',
      fallback: '', ans: '', choices: [], explain: explain, mission: 'word' };
    var wordChoices = function (filterFn) {
      return lcChoices(item.word, lcDistractors(pool, item,
        function (x) { return x.word; }, nWrong, rng, hard, filterFn), rng);
    };
    if (type === 'order' && item.word.length >= 2) {
      var syls = item.word.split('');
      var shuffledSyls = lcShuffle(syls, rng);
      if (shuffledSyls.join('') === item.word) shuffledSyls.reverse();
      q.visual = shuffledSyls.join(' · ');
      q.prompt = '글자를 순서대로 놓으면 어떤 단어일까요?';
      q.sub = '힌트: ' + item.hint;
      q.ans = item.word;
      q.choices = wordChoices(function (x) {
        return x.word.split('').sort().join('') !== syls.slice().sort().join('');
      });
      return q;
    }
    if (type === 'syllable' && item.word.length >= 2) {
      var cutS = Math.floor(rng() * item.word.length);
      q.visual = item.word.split('').map(function (ch, j) { return j === cutS ? '□' : ch; }).join(' ');
      q.prompt = '□에 들어갈 글자는 무엇일까요?';
      q.sub = '힌트: ' + item.hint + ' ' + item.em;
      q.ans = item.word.charAt(cutS);
      var sylPool = [];
      pool.forEach(function (x) {
        x.word.split('').forEach(function (ch) { if (ch !== q.ans && sylPool.indexOf(ch) < 0) sylPool.push(ch); });
      });
      q.choices = lcChoices(q.ans, lcShuffle(sylPool, rng).slice(0, nWrong), rng);
      return q;
    }
    if (type === 'picpick') { /* 거꾸로: 단어를 보고 그림 고르기 */
      q.visual = item.word;
      q.prompt = '이 단어의 그림은 무엇일까요?';
      q.speakText = item.word;
      q.ans = item.em;
      q.choices = lcChoices(q.ans, lcDistractors(pool, item,
        function (x) { return x.em; }, nWrong, rng, hard,
        function (x) { return x.em !== item.em; }), rng);
      return q;
    }
    if (type === 'batchim') {
      var jongs = lcJongsOf(item.word);
      if (!jongs.length) type = q.type = 'cho';
      else {
        /* 받침이 여러 개면 어느 글자인지 지정해 답이 하나로 정해지게 한다 */
        var jongAt = 0;
        for (var ji = 0; ji < item.word.length; ji++) {
          var jc = item.word.charCodeAt(ji);
          if (jc >= 0xAC00 && jc <= 0xD7A3 && (jc - 0xAC00) % 28) { jongAt = ji; break; }
        }
        q.visual = item.word;
        q.prompt = '"' + item.word + '"에서 "' + item.word.charAt(jongAt) + '"의 받침은 무엇일까요?';
        q.sub = '글자 아래에 붙은 자음을 찾아요';
        q.ans = jongs[0];
        var jpool = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
          .filter(function (j) { return jongs.indexOf(j) < 0; });
        q.choices = lcChoices(q.ans, lcShuffle(jpool, rng).slice(0, nWrong), rng);
        q.explain = '"' + item.word + '"의 받침은 ' + jongs.join(', ') + '예요. ' + lcSyllableParts(item.word);
        return q;
      }
    }
    if (type === 'listen') {
      q.mission = 'dict';
      q.visual = '🔊';
      q.prompt = '듣고 맞는 단어를 골라요 (받아쓰기)';
      q.sub = level === 'easy' ? jamoLine(item.word) : '';
      q.speakText = item.word;
      q.fallback = '힌트: ' + item.hint + ' ' + item.em;
      if (level === 'easy') {
        q.ans = item.em + ' ' + item.word;
        q.choices = lcChoices(q.ans, lcDistractors(pool, item,
          function (x) { return x.em + ' ' + x.word; }, nWrong, rng, hard), rng);
      } else {
        q.ans = item.word;
        q.choices = wordChoices();
      }
    } else if (type === 'cho') {
      q.visual = jamoOf(item.word).cho;
      q.prompt = '초성을 보고 단어를 맞혀요';
      q.sub = level === 'hard' ? item.em + ' 그림 힌트만 있어요' : '힌트: ' + item.hint;
      q.ans = item.word;
      q.choices = wordChoices(function (x) { return jamoOf(x.word).cho !== jamoOf(item.word).cho; });
    } else if (type === 'blank') {
      var cut = item.word.length - 1;
      q.visual = item.word.slice(0, cut) + ' _';
      q.prompt = '빈칸 글자를 떠올려 단어를 완성해요';
      q.sub = '힌트: ' + item.hint;
      q.ans = item.word;
      q.choices = wordChoices(function (x) {
        return x.word.slice(0, cut) !== item.word.slice(0, cut) || x.word.length !== item.word.length;
      });
    } else { // pic
      q.visual = item.em;
      q.prompt = '그림의 이름은 무엇일까요?';
      q.sub = level === 'easy'
        ? '힌트: ' + item.hint + '\n' + item.word[0] + ' _'.repeat(Math.max(0, item.word.length - 1)) + ' · ' + jamoLine(item.word)
        : level === 'normal' ? jamoLine(item.word)
        : '_ '.repeat(item.word.length).trim();
      q.ans = item.word;
      q.choices = wordChoices(function (x) { return x.em !== item.em; });
    }
    return q;
  }

  function lcQuestionTypes(subject, level) {
    if (subject === 'eng') {
      if (level === 'easy') return ['pic', 'listen', 'picpick', 'wordko'];
      if (level === 'normal') return ['pic', 'listen', 'wordko', 'kopick', 'spell', 'picpick'];
      return ['listen', 'kopick', 'sentence', 'wordko', 'pic', 'spell', 'order'];
    }
    if (level === 'easy') return ['pic', 'listen', 'picpick', 'blank'];
    if (level === 'normal') return ['pic', 'listen', 'cho', 'batchim', 'syllable', 'order'];
    return ['listen', 'cho', 'batchim', 'blank', 'pic', 'syllable', 'order'];
  }
  var LC_TYPE_LABELS = {
    pic: '그림 보고 답하기', listen: '듣고 고르기', wordko: '뜻 고르기', kopick: '영어로 말하기',
    sentence: '문장 빈칸', spell: '철자 빈칸', order: '순서 맞추기', picpick: '그림 고르기',
    cho: '초성 퀴즈', batchim: '받침 찾기', blank: '빈칸 완성', syllable: '글자 빈칸'
  };
  /* 단어가 유형에 맞는지 미리 검사해 폴백으로 같은 유형이 연속되는 일을 막는다 */
  function lcTypeFits(subject, item, type) {
    if (subject === 'eng') {
      if (type === 'sentence') {
        return (item.ex || '').split('\n')[0].toLowerCase().indexOf(item.word.toLowerCase()) >= 0;
      }
      if (type === 'spell' || type === 'order') return /^[a-z]{3,}$/.test(item.word);
      return true;
    }
    if (type === 'batchim') return lcJongsOf(item.word).length > 0;
    if (type === 'order' || type === 'syllable' || type === 'blank') return item.word.length >= 2;
    return true;
  }

  /* 개념 카드: 안내 1장 + 오늘의 단어 5장 */
  function lcConceptCards(subject, level, pick) {
    var cards = [];
    if (subject === 'eng') {
      cards.push({
        em: '📅', title: '오늘의 영어: ' + pick.cat,
        body: '오늘 단어 5개를 먼저 만나요.\n🔊 버튼으로 소리를 듣고 따라 말해 봐요!',
        speakText: '', speakLang: 'ko-KR'
      });
      pick.concept.forEach(function (c) {
        cards.push({
          em: c.em, title: c.word,
          body: c.ko + (c.ex ? '\n' + c.ex : ''),
          speakText: c.word, speakLang: 'en-US',
          speak2Text: c.ko, speak2Lang: 'ko-KR', speak2Label: '🔊 뜻 듣기'
        });
      });
    } else {
      var intro = level === 'easy'
        ? '자음과 모음이 만나 글자가 돼요.\n예) ㄱ + ㅏ = 가, ㄴ + ㅏ + ㅁ = 남(받침 ㅁ)'
        : level === 'normal'
          ? '받침은 글자 아래에 붙는 자음이에요.\n예) 학 = ㅎ+ㅏ+ㄱ, 받침은 ㄱ!\n초성만 보고 단어를 맞히는 연습도 해요.'
          : '긴 단어와 헷갈리는 받침에 도전해요.\n글자를 자음·모음으로 나눠 보면 쉬워요.';
      cards.push({
        em: '📅', title: '오늘의 한글: ' + pick.cat,
        body: intro + '\n오늘 단어 5개를 먼저 만나요.',
        speakText: '', speakLang: 'ko-KR'
      });
      pick.concept.forEach(function (c) {
        cards.push({
          em: c.em, title: c.word,
          body: c.hint + '\n🧩 ' + lcSyllableParts(c.word) + '\n' + jamoLine(c.word),
          speakText: c.word, speakLang: 'ko-KR'
        });
      });
    }
    return cards;
  }

  /* 코스 세션 만들기(개념 6장 · 예제 2개 · 문제 10개).
     salt(시작 횟수)가 다르면 같은 날 다시 해도 다른 카테고리·단어·유형 순서가 되고,
     recentWords에 있는 단어는 뒤로 미룬다. */
  function lcBuildSession(subject, level, dateKey, salt, recentWords) {
    var rng = lcRng(lcHash('langcourse|' + subject + '|' + level + '|' + dateKey + '|' + (salt || 0)));
    var pick = lcPickToday(subject, level, dateKey, rng, salt || 0, recentWords || []);
    var makeQ = subject === 'eng' ? lcEngQuestion : lcKorQuestion;
    var types = lcQuestionTypes(subject, level);
    // 예제 2개: 개념 단어 중 2개로 가볍게 따라 하기(점수 없음)
    var examples = [
      makeQ(pick.concept[0], 'pic', level, pick.pool, rng),
      makeQ(pick.concept[1], 'listen', level, pick.pool, rng)
    ];
    /* 유형 배정: 직전과 같은 유형 금지, 예제에서 쓴 단어+유형 금지, 덜 쓴 유형 우선.
       유형 순서를 세션마다 섞어 같은 자리에서 같은 유형이 반복되지 않게 한다. */
    var typeOrder = lcShuffle(types, rng);
    var usedType = {}, usedWordType = {};
    examples.forEach(function (q) { usedWordType[q.word + '|' + q.type] = 1; });
    var prevType = examples[examples.length - 1].type;
    var targets = lcShuffle(pick.concept.concat(pick.extra), rng);
    var qs = targets.map(function (item) {
      var bestType = null, bestScore = Infinity;
      typeOrder.forEach(function (type, ti) {
        if (!lcTypeFits(subject, item, type)) return;
        var score = (usedType[type] || 0) * 10 + ti;
        if (type === prevType) score += 100;
        if (usedWordType[item.word + '|' + type]) score += 50;
        if (score < bestScore) { bestScore = score; bestType = type; }
      });
      var q = makeQ(item, bestType || 'pic', level, pick.pool, rng);
      usedType[q.type] = (usedType[q.type] || 0) + 1;
      usedWordType[q.word + '|' + q.type] = 1;
      prevType = q.type;
      return q;
    });
    examples.concat(qs).forEach(function (q) { q.formLabel = LC_TYPE_LABELS[q.type] || ''; });
    return {
      subject: subject, level: level, date: dateKey, cat: pick.cat,
      words: targets.map(function (x) { return x.word; }),
      stage: 'concept', cardIdx: 0, exIdx: 0,
      concept: lcConceptCards(subject, level, pick),
      examples: examples, qs: qs, idx: 0, correct: 0, wrong: [],
      reviewQs: [], reviewIdx: 0, reviewCorrect: 0,
      answeredChoice: null, finished: false, startedAt: Date.now()
    };
  }

  /* ── 이어하기 저장/복원 ── */
  function lcSaveSession() {
    if (lcS && !lcS.finished && App.Resume) App.Resume.save('langCourse', { session: lcS });
  }
  function lcClearSession() { if (App.Resume) App.Resume.clear('langCourse'); }
  function lcSavedSession() {
    if (!App.Resume) return null;
    var r = App.Resume.get('langCourse');
    var s = r && r.session;
    if (!s || !LC_SUBJECTS[s.subject] || LEVELS.indexOf(s.level) < 0) return null;
    if (['concept', 'example', 'quiz', 'review'].indexOf(s.stage) < 0) return null;
    if (!Array.isArray(s.concept) || !Array.isArray(s.examples) || !Array.isArray(s.qs)) return null;
    if (!s.concept.length || !s.qs.length || s.finished) return null;
    return s;
  }
  function lcStageLabel(s) {
    return s.stage === 'concept' ? '개념 배우기 중'
      : s.stage === 'example' ? '예제 따라 하기 중'
      : s.stage === 'review' ? '틀린 것 복습 중'
      : '문제 ' + Math.min(s.idx + 1, s.qs.length) + '/' + s.qs.length + ' 푸는 중';
  }

  /* ── 동적 DOM: 코스 화면 + 학습 탭 진입 카드 ── */
  function lcEnsureDom() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!$id('langcourse')) {
      var scr = document.createElement('div');
      scr.id = 'langcourse';
      scr.className = 'screen';
      scr.style.alignItems = 'center';
      scr.innerHTML =
        '<div class="sub-header" style="align-self:stretch;">' +
        '<button class="back-btn" onclick="LangCourse.back()">← 뒤로</button>' +
        '<span class="sub-title" id="lc-title">📅 오늘의 10분</span></div>' +
        '<div class="ms-body" id="lc-body"></div>';
      document.body.appendChild(scr);
    }
    var panel = $id('panel-study');
    var grid = panel ? panel.querySelector('.card-grid') : null;
    if (grid && !$id('lc-entry-eng')) {
      var anchor = grid.querySelector('.gc-math');
      ['eng', 'kor'].forEach(function (subject) {
        var meta = LC_SUBJECTS[subject];
        var b = document.createElement('button');
        b.id = 'lc-entry-' + subject;
        b.className = 'game-card';
        b.setAttribute('aria-label', meta.title + ' 열기');
        b.style.cssText = 'grid-column:1/-1;flex-direction:row;align-items:center;' +
          'justify-content:flex-start;text-align:left;gap:12px;padding:15px 16px;background:' + meta.cardBg + ';';
        b.innerHTML =
          '<span class="gc-icon" style="font-size:1.9rem;">📅</span>' +
          '<span class="duo-banner-info">' +
          '<span class="duo-banner-title">' + meta.title + ' ' + meta.em + '</span>' +
          '<span class="duo-banner-desc" id="lc-entry-desc-' + subject + '"></span></span>' +
          '<span class="duo-banner-badge" id="lc-entry-badge-' + subject + '">하루 10분</span>';
        b.onclick = function () { lcOpen(subject); };
        if (anchor) grid.insertBefore(b, anchor);
        else grid.appendChild(b);
      });
    }
    lcRefreshEntry();
  }
  function lcRefreshEntry() {
    var saved = lcSavedSession();
    ['eng', 'kor'].forEach(function (subject) {
      var desc = $id('lc-entry-desc-' + subject);
      var badge = $id('lc-entry-badge-' + subject);
      if (!desc && !badge) return;
      var rec = lcRec(subject);
      var doneToday = !!rec.days[lcTodayKey(0)];
      if (desc) {
        desc.textContent = '개념 + 예제 + 문제 10개 + 틀린 것 복습 · ' +
          LC_LEVEL_LABELS[rec.level] + ' · 🔥 연속 ' + lcStreak(subject) + '일' +
          (doneToday ? ' · 오늘 완료 🎉' : '');
      }
      if (badge) {
        badge.textContent = saved && saved.subject === subject ? '이어하기 ▶'
          : doneToday ? '오늘 완료 ✓' : '하루 10분';
      }
    });
  }

  /* ── 코스 홈: 기록 · 단계 고르기 · 시작/이어하기 ── */
  function lcBody(html) {
    var e = $id('lc-body');
    if (e) e.innerHTML = html;
    if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
  }
  function lcSetTitle(t) { setText('lc-title', t); }
  function lcRenderHome(subject) {
    lcSubject = subject;
    lcView = 'home';
    var meta = LC_SUBJECTS[subject];
    var scr = $id('langcourse');
    if (scr) scr.style.background = meta.bg;
    lcSetTitle('📅 ' + meta.title);
    var rec = lcRec(subject);
    var doneToday = !!rec.days[lcTodayKey(0)];
    var saved = lcSavedSession();
    var savedHere = saved && saved.subject === subject;
    var savedOther = saved && saved.subject !== subject;
    // 오늘 배울 카테고리 미리보기(세션을 만들지 않고 이름만 계산)
    var cats = subject === 'eng' ? lcEngCats(rec.level) : lcKorCats();
    var todayCat = cats[Math.abs(lcDayNumber(lcTodayKey(0)) + (rec.runs || 0)) % cats.length];
    var levelBtns = LEVELS.map(function (lv) {
      return '<button class="ms-diff' + (lv === rec.level ? ' active' : '') +
        '" onclick="LangCourse.setLevel(\'' + lv + '\')">' + LC_LEVEL_LABELS[lv] +
        '<small>' + meta.levelSubs[lv] + '</small></button>';
    }).join('');
    lcBody(
      '<div class="ms-rec-grid" style="margin-top:4px;">' +
      '<div class="ms-rec-tile"><b>🔥 ' + lcStreak(subject) + '일</b><span>연속 학습일</span></div>' +
      '<div class="ms-rec-tile"><b>' + (doneToday ? '완료 🎉' : '아직요') + '</b><span>오늘의 코스</span></div>' +
      '<div class="ms-rec-tile"><b>' + rec.courseDone + '번</b><span>코스 완료 횟수</span></div>' +
      '<div class="ms-rec-tile"><b>' + lcStarsHtml(rec.stars) + '</b><span>최고 별 · 최고 ' + rec.best + '점</span></div>' +
      '</div>' +
      (savedHere
        ? '<div class="ms-resume">💾 공부하던 코스가 있어요!<br><b>' + lcEsc(saved.cat) + '</b> · ' +
          LC_LEVEL_LABELS[saved.level] + ' · ' + lcStageLabel(saved) +
          '<div class="ms-resume-btns"><button class="gbtn gg" onclick="LangCourse.resumeSaved()">▶ 이어서 하기</button>' +
          '<button class="gbtn go" onclick="LangCourse.dropSaved()">↻ 새로 시작</button></div></div>'
        : savedOther
          ? '<div class="ms-resume">💾 ' + LC_SUBJECTS[saved.subject].name + ' 코스가 진행 중이에요 (' +
            lcStageLabel(saved) + ').<br>새 코스를 시작하면 그 기록은 사라져요.</div>'
          : '') +
      '<div class="ms-sec-title">단계를 골라요</div>' +
      '<div class="ms-diffs">' + levelBtns + '</div>' +
      '<button class="ms-course" style="background:' + meta.cardBg + ';" onclick="LangCourse.start()">' +
      '<span class="ms-course-em">' + meta.em + '</span><span class="ms-course-main">' +
      '<span class="ms-course-title">' + (savedHere ? '이어서 하기' : meta.title + ' 시작') + '</span>' +
      '<span class="ms-course-sub">오늘은 ' + lcEsc(todayCat) + ' · 개념 5단어 + 예제 2개 + 문제 10개 + 복습</span>' +
      '<span class="ms-course-sub">' + (doneToday ? '오늘 코스 완료! 🎉 또 해도 좋아요' : '하루 10분, 꾸준히 하면 실력이 쑥쑥!') +
      ' · 🔥 연속 ' + lcStreak(subject) + '일</span></span>' +
      '<span class="ms-course-go">시작 ▶</span></button>' +
      '<div class="ms-home-row">' +
      '<button class="ms-home-half record" onclick="LangCourse.freePractice()">' + meta.freeLabel +
      '<small>코스 말고 가볍게 연습해요</small></button>' +
      '<button class="ms-home-half wrong" onclick="LangCourse.openOther()">' +
      LC_SUBJECTS[subject === 'eng' ? 'kor' : 'eng'].em + ' ' +
      LC_SUBJECTS[subject === 'eng' ? 'kor' : 'eng'].title +
      '<small>다른 과목 코스도 해 봐요</small></button></div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
    lcRefreshEntry();
  }
  function lcSetLevel(lv) {
    if (LEVELS.indexOf(lv) < 0) return;
    lcRec(lcSubject).level = lv;
    App.writeSave();
    Util.beep('ok');
    lcRenderHome(lcSubject);
  }
  function lcOpen(subject) {
    lcEnsureDom();
    var saved = lcSavedSession();
    if (saved && saved.subject !== subject) {
      App.Resume.ask({
        emoji: '📅', title: '공부하던 코스가 있어요!',
        summary: LC_SUBJECTS[saved.subject].title + ' · ' + saved.cat + ' · ' + lcStageLabel(saved) + '예요.',
        onResume: function () { lcS = saved; App.show('langcourse'); lcRenderSession(); },
        onNew: function () { lcClearSession(); lcS = null; App.show('langcourse'); lcRenderHome(subject); },
        onHome: function () { App.show('langcourse'); lcRenderHome(subject); }
      });
      return;
    }
    App.show('langcourse');
    lcRenderHome(subject);
  }
  function lcStart() {
    var saved = lcSavedSession();
    if (saved && saved.subject === lcSubject) { lcResumeSaved(); return; }
    if (saved) { // 다른 과목 진행 중이면 먼저 확인(홈 배너로도 안내 중)
      App.Resume.confirmNew({
        emoji: '↻', title: '새 코스를 시작할까요?',
        summary: LC_SUBJECTS[saved.subject].name + ' 코스 진행 기록이 사라져요.',
        onConfirm: function () { lcClearSession(); lcBegin(); }
      });
      return;
    }
    lcBegin();
  }
  function lcBegin() {
    var rec = lcRec(lcSubject);
    lcS = lcBuildSession(lcSubject, rec.level, lcTodayKey(0), rec.runs || 0, rec.recent || []);
    rec.runs = (rec.runs || 0) + 1;
    rec.recent = (rec.recent || []).concat(lcS.words || []).slice(-40);
    App.writeSave();
    lcSaveSession();
    lcRefreshEntry();
    speak(LC_SUBJECTS[lcSubject].title + '! 오늘은 ' + lcS.cat + '을 배워 봐요.', 'ko-KR', { rate: 0.95 });
    lcRenderSession();
  }
  function lcResumeSaved() {
    var saved = lcSavedSession();
    if (!saved) { lcRenderHome(lcSubject); return; }
    lcS = saved;
    App.show('langcourse');
    lcRenderSession();
  }
  function lcDropSaved() {
    App.Resume.confirmNew({
      emoji: '↻', title: '새로 시작할까요?',
      summary: '저장된 코스는 사라져요.',
      onConfirm: function () { lcClearSession(); lcS = null; lcRenderHome(lcSubject); }
    });
  }
  function lcFreePractice() { App[LC_SUBJECTS[lcSubject].freeOpen](); }
  function lcOpenOther() { lcOpen(lcSubject === 'eng' ? 'kor' : 'eng'); }
  function lcBack() {
    if (lcView === 'session' || lcView === 'result') {
      lcSaveSession();
      lcRenderHome(lcSubject);
    } else {
      App.home();
      lcRefreshEntry();
    }
  }

  /* ── 세션 렌더링: 개념 → 예제 → 문제 → 복습 → 결과 ── */
  function lcProgressHtml(label, cur, total) {
    var pct = total ? Math.round(cur / total * 100) : 0;
    return '<div class="ms-prog-row"><span>' + label + '</span><span>' + cur + ' / ' + total + '</span></div>' +
      '<div class="ms-bar big"><i style="width:' + pct + '%"></i></div>';
  }
  function lcRenderSession() {
    if (!lcS) { lcRenderHome(lcSubject); return; }
    lcSubject = lcS.subject;
    lcView = 'session';
    var meta = LC_SUBJECTS[lcS.subject];
    var scr = $id('langcourse');
    if (scr) scr.style.background = meta.bg;
    lcSetTitle('📅 ' + meta.title + ' · ' + lcS.cat);
    if (lcS.stage === 'concept') return lcRenderConcept();
    if (lcS.stage === 'example') return lcRenderQuestion(lcS.examples[lcS.exIdx], 'example');
    if (lcS.stage === 'quiz') return lcRenderQuestion(lcS.qs[lcS.idx], 'quiz');
    if (lcS.stage === 'review') return lcRenderQuestion(lcS.reviewQs[lcS.reviewIdx], 'review');
    lcRenderHome(lcSubject);
  }
  function lcRenderConcept() {
    var card = lcS.concept[lcS.cardIdx];
    var total = lcS.concept.length + lcS.examples.length;
    lcBody(
      lcProgressHtml('📖 개념 배우기', lcS.cardIdx + 1, total) +
      '<div class="ms-card"><div class="ms-card-em">' + lcEsc(card.em) + '</div>' +
      '<div class="ms-card-title">' + lcEsc(card.title) + '</div>' +
      '<div class="ms-card-body">' + lcEsc(card.body) + '</div>' +
      (card.speakText
        ? '<button class="speak-btn" style="background:#ede7f6;color:#4a148c;" onclick="LangCourse.speakConcept()">🔊 읽어 주기</button>'
        : '') +
      (card.speak2Text
        ? ' <button class="speak-btn" style="background:#e3f2fd;color:#1565c0;" onclick="LangCourse.speakConcept2()">' +
          lcEsc(card.speak2Label || '🔊 듣기') + '</button>'
        : '') +
      '</div>' +
      '<div class="ms-nav">' +
      (lcS.cardIdx > 0
        ? '<button class="gbtn gb" onclick="LangCourse.conceptPrev()">◀ 이전</button>'
        : '<button class="gbtn gb" disabled style="opacity:.45" title="첫 카드예요">◀ 처음 카드</button>') +
      '<button class="gbtn gg" onclick="LangCourse.conceptNext()">' +
      (lcS.cardIdx < lcS.concept.length - 1 ? '다음 카드 ▶' : '예제 따라 하기 ▶') + '</button></div>' +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
  }
  function lcSpeakConcept() {
    var card = lcS.concept[lcS.cardIdx];
    if (card && card.speakText) speak(card.speakText, card.speakLang, { rate: 0.82 });
  }
  function lcSpeakConcept2() {
    var card = lcS.concept[lcS.cardIdx];
    if (card && card.speak2Text) speak(card.speak2Text, card.speak2Lang, { rate: 0.9 });
  }
  function lcConceptPrev() {
    if (lcS.cardIdx > 0) { lcS.cardIdx--; lcSaveSession(); lcRenderSession(); }
  }
  function lcConceptNext() {
    Util.beep('ok');
    if (lcS.cardIdx < lcS.concept.length - 1) lcS.cardIdx++;
    else { lcS.stage = 'example'; lcS.exIdx = 0; lcS.answeredChoice = null; }
    lcSaveSession();
    lcRenderSession();
  }
  function lcCurrentQ() {
    if (!lcS) return null;
    if (lcS.stage === 'example') return lcS.examples[lcS.exIdx];
    if (lcS.stage === 'quiz') return lcS.qs[lcS.idx];
    if (lcS.stage === 'review') return lcS.reviewQs[lcS.reviewIdx];
    return null;
  }
  function lcRenderQuestion(q, kind) {
    if (!q) { lcAdvance(); return; }
    var label, cur, total;
    if (kind === 'example') {
      label = '✏️ 예제 따라 하기';
      cur = lcS.concept.length + lcS.exIdx + 1;
      total = lcS.concept.length + lcS.examples.length;
    } else if (kind === 'quiz') {
      label = '📅 오늘의 문제'; cur = lcS.idx + 1; total = lcS.qs.length;
    } else {
      label = '🔁 틀린 것 다시 풀기'; cur = lcS.reviewIdx + 1; total = lcS.reviewQs.length;
    }
    if (q.formLabel) label += ' · ' + q.formLabel;
    var answered = lcS.answeredChoice != null;
    var choices = q.choices.map(function (ch) {
      var cls = 'ms-choice';
      if (answered && ch === q.ans) cls += ' correct';
      else if (answered && ch === lcS.answeredChoice) cls += ' wrong';
      return '<button class="' + cls + '" ' + (answered ? 'disabled' : '') +
        ' onclick="LangCourse.answer(this.dataset.v)" data-v="' + lcEsc(ch) + '">' + lcEsc(ch) + '</button>';
    }).join('');
    var fb = '';
    if (answered) {
      var ok = lcS.answeredChoice === q.ans;
      fb = '<div class="ms-feedback ' + (ok ? 'ok' : 'ng') + '">' +
        (ok ? '🎉 정답이에요! ' : '괜찮아요, 정답은 <b>' + lcEsc(q.ans) + '</b>예요. ') +
        lcEsc(q.explain) + '</div>' +
        '<button class="gbtn gg ms-next" onclick="LangCourse.next()">다음 ▶</button>';
    }
    lcBody(
      lcProgressHtml(label, cur, total) +
      (kind === 'quiz'
        ? '<div class="ms-remain">남은 문제 ' + (total - cur + (answered ? 0 : 1)) +
          '개 · 맞힌 문제 ' + lcS.correct + '개</div>'
        : kind === 'review'
          ? '<div class="ms-remain">아까 틀린 문제예요. 개념 카드를 떠올리며 다시 풀어 봐요!</div>'
          : '<div class="ms-remain">점수는 없어요. 편하게 따라 해 봐요!</div>') +
      '<div class="ms-qcard">' +
      '<div class="ms-visual" style="font-size:2.6rem;">' + lcEsc(q.visual) + '</div>' +
      '<div class="ms-question">' + lcEsc(q.prompt) + '</div>' +
      (q.sub ? '<div style="color:rgba(255,255,255,.85);font-size:.9rem;margin-bottom:10px;">' +
        lcEsc(q.sub) + '</div>' : '') +
      (q.speakText
        ? '<button class="speak-btn" onclick="LangCourse.speakQ()">🔊 ' +
          (q.type === 'listen' ? '다시 듣기' : '읽어 주기') + '</button>'
        : '') +
      '<div id="lc-speak-fb" style="color:#ffe082;font-size:.85rem;margin-top:8px;"></div>' +
      '</div>' +
      '<div class="ms-choices">' + choices + '</div>' + fb +
      '<div class="autosave-note js-autosave">💾 자동 저장됨 · 나가도 이어서 할 수 있어요</div>'
    );
    // 듣기 문제는 자동으로 한 번 읽어 준다(받아쓰기와 같은 방식)
    if (q.type === 'listen' && !answered) {
      setTimeout(function () { if (lcCurrentQ() === q && lcS.answeredChoice == null) lcSpeakQ(); }, 300);
    }
  }
  function lcSpeakQ() {
    var q = lcCurrentQ();
    if (!q || !q.speakText) return;
    var ok = speak(q.speakText, q.speakLang, { rate: 0.82 });
    if (!ok && q.fallback) setText('lc-speak-fb', '⚠️ 이 기기는 소리를 못 내요. ' + q.fallback);
    Util.beep('ok');
  }
  function lcAnswer(choice) {
    if (!lcS || lcS.answeredChoice != null) return;
    var q = lcCurrentQ();
    if (!q) return;
    lcS.answeredChoice = choice;
    var ok = choice === q.ans;
    if (lcS.stage === 'quiz') {
      if (ok) {
        lcS.correct++;
        if (q.mission) mis(q.mission); // 한글: word/dict 기존 미션, 영어: eng(신설 제안)
      } else {
        lcS.wrong.push(lcS.idx);
      }
    } else if (lcS.stage === 'review' && ok) {
      lcS.reviewCorrect++;
    }
    Util.beep(ok ? 'combo' : 'ng');
    if (ok) speak('정답이에요!', 'ko-KR', { rate: 0.95 });
    lcSaveSession();
    lcRenderSession();
  }
  function lcAdvance() {
    if (!lcS) return;
    lcS.answeredChoice = null;
    if (lcS.stage === 'example') {
      if (lcS.exIdx < lcS.examples.length - 1) lcS.exIdx++;
      else {
        lcS.stage = 'quiz'; lcS.idx = 0;
        speak('이제 문제를 풀어 봐요!', 'ko-KR', { rate: 0.95 });
      }
    } else if (lcS.stage === 'quiz') {
      if (lcS.idx < lcS.qs.length - 1) lcS.idx++;
      else if (lcS.wrong.length) {
        lcS.stage = 'review';
        lcS.reviewQs = lcS.wrong.map(function (i) {
          var q = lcS.qs[i];
          var copy = {};
          Object.keys(q).forEach(function (k) { copy[k] = q[k]; });
          copy.choices = Util.shuffle(q.choices);
          return copy;
        });
        lcS.reviewIdx = 0; lcS.reviewCorrect = 0;
        speak('틀린 것을 다시 풀어 봐요.', 'ko-KR', { rate: 0.95 });
      } else { lcFinish(); return; }
    } else if (lcS.stage === 'review') {
      if (lcS.reviewIdx < lcS.reviewQs.length - 1) lcS.reviewIdx++;
      else { lcFinish(); return; }
    }
    lcSaveSession();
    lcRenderSession();
  }
  function lcFinish() {
    var meta = LC_SUBJECTS[lcS.subject];
    var total = lcS.qs.length;
    var pct = Math.round(lcS.correct / total * 100);
    var stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 50 ? 1 : 0;
    var rec = lcRec(lcS.subject);
    rec.days[lcTodayKey(0)] = true;
    rec.courseDone = (rec.courseDone || 0) + 1;
    rec.last = lcTodayKey(0);
    rec.best = Math.max(rec.best || 0, pct);
    rec.stars = Math.max(rec.stars || 0, stars);
    if (lcS.subject === 'eng') App.SD.engDone = (App.SD.engDone || 0) + 1;
    App.writeSave();
    App.checkAch();
    mis(meta.doneMis); // eng10/kor10 미션(신설 제안, 없으면 무시됨)
    var reviewMsg = lcS.reviewQs.length
      ? '틀린 문제 ' + lcS.reviewQs.length + '개 중 ' + lcS.reviewCorrect + '개를 다시 맞혔어요! 🔁'
      : '틀린 문제가 하나도 없어요. 완벽해요! 💯';
    var praise = stars >= 3 ? '정말 대단해요! 🏆'
      : stars === 2 ? '아주 잘했어요! 🌟'
      : stars === 1 ? '잘했어요! 조금만 더 연습해 봐요 🌱'
      : '끝까지 해낸 게 멋져요! 내일 또 만나요 🌱';
    lcView = 'result';
    lcSetTitle('📅 ' + meta.title + ' 완료!');
    lcBody(
      '<div class="ms-result"><div class="ms-result-em">🏆</div>' +
      '<div class="ms-result-title">' + meta.title + ' 완료!</div>' +
      '<div class="ms-result-stars">' + lcStarsHtml(stars) + '</div>' +
      '<div class="ms-result-sub">' + lcEsc(lcS.cat) + ' · ' + LC_LEVEL_LABELS[lcS.level] +
      ' · ' + total + '문제 중 ' + lcS.correct + '개 정답 (' + pct + '점)<br>' +
      reviewMsg + '<br>' + praise + '<br>🔥 연속 학습 ' + lcStreak(lcS.subject) + '일째!</div>' +
      '<div class="ms-result-btns">' +
      '<button class="gbtn gg" onclick="LangCourse.start()">🔁 새 단어로 다시</button>' +
      '<button class="gbtn gg" onclick="LangCourse.home()">📅 코스 홈</button>' +
      '<button class="gbtn gb" onclick="LangCourse.openOther()">' +
      LC_SUBJECTS[lcS.subject === 'eng' ? 'kor' : 'eng'].title + '</button>' +
      '<button class="gbtn go" onclick="App.home()">🏠 홈으로</button></div></div>'
    );
    lcS.finished = true;
    lcClearSession();
    lcS = null;
    lcRefreshEntry();
    App.earnReward(meta.rewardEm, meta.title + ' 완료! 연속 ' + lcStreak(lcSubject) + '일! 🏆');
  }

  /* ══════════════════ 열기 ══════════════════ */

  App.openMath = function () { App.show('math'); mathInit(); };
  App.openEnglish = function () { App.show('english'); engInit(); };
  App.openClock = function () { App.show('clock-quiz'); clockInit(); };
  App.openWord = function () {
    App.show('wordquiz'); wqCat = 0; wqIdx = 0; wqSc = 0; wqCombo = 0;
    buildLevels('wq-levels', 'wordLevel',
      { easy: '힌트+초성', normal: '초성만', hard: '그림만 보고' },
      function () { wqIdx = 0; wqSc = 0; wqCombo = 0; loadWqCat(); });
    buildWqTabs(); loadWqCat();
  };
  App.openDict = function () {
    App.show('dictation'); dCat = 0; dIdx = 0; dSc = 0; dCombo = 0;
    buildLevels('dict-levels', 'dictLevel',
      { easy: '그림+소리', normal: '소리만', hard: '헷갈리는 보기' },
      function () { dIdx = 0; dSc = 0; dCombo = 0; loadDictCat(); });
    buildDictTabs(); loadDictCat();
  };
  App.openAddq = function () { App.show('addquiz'); addqDiffSel(); };
  App.openEngCourse = function () { lcOpen('eng'); };
  App.openKorCourse = function () { lcOpen('kor'); };
  App.openLangCourse = function (subject) { lcOpen(subject === 'kor' ? 'kor' : 'eng'); };

  window.Learn = {
    mathFlip: mathFlip, mathNext: mathNext, mathPrev: mathPrev, mathShuffle: mathShuffle,
    engFlip: engFlip, engNext: engNext, engPrev: engPrev, engShuffle: engShuffle, speakEng: speakEng
  };
  window.Clock = {
    next: clockNext, speakQuestion: clockSpeakQ, setDiff: clockSetDiff,
    _qa: function () { return { q: ckQ, score: ckSc, answered: ckAnswered, tts: App.ttsOk, diff: ckDiff }; }
  };
  window.Word = {
    next: wordNext, speakHint: wordSpeakHint,
    _qa: function () { return { idx: wqIdx, score: wqSc, combo: wqCombo, answered: wqAnswered, card: wqCards[wqIdx] }; }
  };
  window.Dict = {
    next: dictNext, speak: dictSpeak,
    _qa: function () { return { idx: dIdx, score: dSc, combo: dCombo, answered: dAnswered, card: dCards[dIdx], tts: App.ttsOk }; }
  };
  window.Addq = {
    begin: addqBegin, stop: addqStop, diffSel: addqDiffSel,
    _qa: function () { return { score: addqSc, correct: addqCorrect, combo: addqCombo, done: addqDone, ans: addqAns }; }
  };

  window.LangCourse = {
    open: lcOpen, home: function () { lcRenderHome(lcSubject); }, back: lcBack,
    setLevel: lcSetLevel, start: lcStart, resumeSaved: lcResumeSaved, dropSaved: lcDropSaved,
    freePractice: lcFreePractice, openOther: lcOpenOther,
    conceptPrev: lcConceptPrev, conceptNext: lcConceptNext,
    speakConcept: lcSpeakConcept, speakConcept2: lcSpeakConcept2,
    answer: lcAnswer, next: lcAdvance, speakQ: lcSpeakQ,
    refreshEntry: lcRefreshEntry,
    _qa: function () {
      return {
        view: lcView, subject: lcSubject,
        eng: { streak: lcStreak('eng'), courseDone: lcRec('eng').courseDone, level: lcRec('eng').level, last: lcRec('eng').last },
        kor: { streak: lcStreak('kor'), courseDone: lcRec('kor').courseDone, level: lcRec('kor').level, last: lcRec('kor').last },
        saved: (function () { var s = lcSavedSession(); return s ? { subject: s.subject, stage: s.stage, idx: s.idx } : null; })(),
        session: lcS ? { subject: lcS.subject, level: lcS.level, stage: lcS.stage, idx: lcS.idx, correct: lcS.correct, wrong: lcS.wrong.length } : null
      };
    },
    _build: lcBuildSession, _streak: lcStreak, _todayKey: lcTodayKey
  };

  App.onLeave.push(ckClear);
  App.onLeave.push(addqStop);
  App.onLeave.push(lcSaveSession);
  if (App.Resume && App.Resume.onFlush) App.Resume.onFlush(lcSaveSession);
  lcEnsureDom();
})();
