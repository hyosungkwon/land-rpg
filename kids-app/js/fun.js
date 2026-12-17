/* kids-app/js/fun.js — 🃏 기억력 카드 · 🎈 풍선 · 🔍 틀린그림찾기 · 🌀 미로
   난이도는 쉬움(5~6살)/보통(7살)/도전(8~10살) 3단계로 통일하고 게임별로 저장한다
   (SD.memDiff·balDiff·diffLevel·mazeLevel — 새 필드만 추가, kidsapp4 호환).
   생성 일러스트(img-*.js)가 등록돼 있으면 배경·카드 뒷면에 쓰고, 없으면 기존 색으로 간다. */
(function () {
  'use strict';

  var App = window.App;
  var Util = window.Util;
  var $id = function (x) { return document.getElementById(x); };
  var setText = function (x, v) { var e = $id(x); if (e) e.textContent = v; };

  /* 공통 CSS를 건드리지 않고 이 파일 전용 스타일만 주입한다 */
  function injectFunStyle() {
    if (document.getElementById('fun-c-style')) return;
    try {
      var img = window.KIDS_IMG || {};
      var css = '.fun-diff-sel{outline:3px solid #FFD93D!important;outline-offset:2px;}' +
        '.fun-age{display:block;font-size:.68rem;opacity:.85;margin-top:1px;}';
      if (img.memoryCardback) {
        css += '.mem-back{background-image:url("' + img.memoryCardback + '")!important;' +
          'background-size:cover!important;background-position:center!important;color:transparent!important;}';
      }
      if (img.balloonSky) {
        css += '#bal-field{background-image:url("' + img.balloonSky + '");' +
          'background-size:cover;background-position:center bottom;border-radius:14px;}';
      }
      var st = document.createElement('style');
      st.id = 'fun-c-style';
      st.textContent = css;
      document.head.appendChild(st);
    } catch (e) {}
  }
  /* 시작 화면 난이도 버튼(공통 index.html 소유)에 연령 힌트·선택 표시를 입힌다 */
  function paintDiffButtons(container, labels, selIdx) {
    var box = typeof container === 'string' ? $id(container) : container;
    if (!box) return;
    var btns = box.querySelectorAll ? box.querySelectorAll('button') : [];
    for (var i = 0; i < btns.length && i < labels.length; i++) {
      btns[i].innerHTML = labels[i];
      if (i === selIdx) btns[i].classList.add('fun-diff-sel');
      else btns[i].classList.remove('fun-diff-sel');
    }
  }

  /* ══════════════════ 🃏 기억력 카드 ══════════════════ */

  var MEM_THEMES = [
    { id: 'animal', name: '동물', list: ['🐱', '🐶', '🐸', '🦊', '🐼', '🦁', '🐮', '🐧', '🦋', '🐠', '🦔', '🐢', '🦉', '🐙', '🦀', '🐰'] },
    { id: 'fruit', name: '과일', list: ['🍎', '🍌', '🍇', '🍓', '🍊', '🍉', '🍋', '🍑', '🥝', '🍒', '🍐', '🥭', '🍍', '🫐', '🍈', '🥥'] },
    { id: 'car', name: '탈것', list: ['🚗', '🚌', '🚂', '✈️', '🚢', '🚲', '🚀', '🚁', '🚒', '🚑', '🚕', '🚚', '🚓', '⛵', '🛴', '🚜'] }
  ];
  /* 도전 6×5=15쌍: 8~10살도 외울 맛이 나게. peek=처음 보여 주는 시간, flip=틀렸을 때 뒤집히기까지 */
  var MEM_DIFFS = [
    { cols: 4, rows: 3, label: '쉬움', age: '5~6살', peek: 2400, flip: 900 },
    { cols: 4, rows: 4, label: '보통', age: '7살', peek: 1600, flip: 800 },
    { cols: 6, rows: 5, label: '도전', age: '8~10살', peek: 1300, flip: 600 }
  ];

  var memTheme = 0, memDiff = 1, memPairs = 8, memCards = [], memOpen = [], memMatched = 0,
    memTries = 0, memTid = null, memEl = 0, memLocked = false;
  var memMatchedIdx = [], memPlaying = false;

  /* ── 💾 이어하기 ── */
  function memProgress() { return memMatched > 0 || memTries >= 3; }
  function persistMemory() {
    if (!memPlaying || !memProgress()) return;
    App.Resume.save('memory', {
      theme: memTheme, diff: memDiff, cards: memCards, matchedIdx: memMatchedIdx,
      matched: memMatched, tries: memTries, el: memEl
    });
  }
  function savedMemory() {
    var d = App.Resume.get('memory');
    if (!d || !Array.isArray(d.cards) || !d.cards.length) return null;
    if (!(d.matched > 0 || d.tries >= 3)) return null;
    return d;
  }

  function memClear() { clearInterval(memTid); memTid = null; }

  function buildThemes() {
    var box = $id('mem-themes');
    if (!box) return;
    box.innerHTML = '';
    MEM_THEMES.forEach(function (t, i) {
      var b = document.createElement('button');
      b.className = 'gbtn ' + (i === memTheme ? 'gp' : 'gb');
      b.style.padding = '8px 16px';
      b.textContent = (i === memTheme ? '✅ ' : '') + t.name;
      b.onclick = function () {
        memTheme = i;
        App.SD.memTheme = i; App.writeSave();
        buildThemes();
      };
      box.appendChild(b);
    });
  }

  function memDiffSel() {
    injectFunStyle();
    $id('mem-diff-sel').style.display = 'flex';
    $id('mem-game').style.display = 'none';
    memClear();
    buildThemes();
    var best = App.SD.memBest || {};
    var diffRow = $id('mem-diff-sel').querySelector('.mem-diff-row');
    paintDiffButtons(diffRow, MEM_DIFFS.map(function (d, i) {
      var pairs = Math.floor(d.cols * d.rows / 2);
      var em = ['😊', '🤔', '🔥'][i];
      return em + ' ' + d.label + '<small class="fun-age">' + d.age + '·' + pairs + '쌍' +
        (best[i] ? '·최고 ' + best[i].tries + '회' : '') + '</small>';
    }), memDiff);
  }

  function memBegin(d, force) {
    if (!force && memPlaying && memProgress()) {
      App.Resume.confirmNew({
        emoji: '🃏', summary: '지금 판(맞춘 쌍 ' + memMatched + '개)은 사라지고 새로 시작해요.',
        onConfirm: function () { memBegin(d, true); }
      });
      return;
    }
    memDiff = d;
    App.SD.memDiff = d; App.SD.memTheme = memTheme; App.writeSave();
    $id('mem-diff-sel').style.display = 'none';
    $id('mem-game').style.display = 'flex';
    memBeginCur();
  }
  function memRestart() {
    if (memPlaying && memProgress()) {
      App.Resume.confirmNew({
        emoji: '🃏', summary: '지금 판(맞춘 쌍 ' + memMatched + '개)은 사라지고 처음부터 해요.',
        onConfirm: function () { memBeginCur(); }
      });
    } else memBeginCur();
  }

  function memBeginCur() {
    App.Resume.clear('memory');
    var d = MEM_DIFFS[memDiff];
    var cells = d.cols * d.rows;
    memPairs = Math.floor(cells / 2);
    memOpen = []; memMatched = 0; memMatchedIdx = []; memTries = 0; memEl = 0; memLocked = false;
    var pool = Util.shuffle(MEM_THEMES[memTheme].list).slice(0, memPairs);
    memCards = Util.shuffle(pool.concat(pool));
    memBuildGrid();
  }
  function memRestore(d) {
    memTheme = d.theme || 0; memDiff = d.diff || 0;
    /* 예전 도전(5×4=10쌍) 저장본도 카드 수 기준으로 이어서 할 수 있게 */
    memPairs = Math.floor(d.cards.length / 2);
    memCards = d.cards.slice();
    memMatchedIdx = (d.matchedIdx || []).slice();
    memMatched = d.matched || 0; memTries = d.tries || 0; memEl = d.el || 0;
    memOpen = []; memLocked = false;
    $id('mem-diff-sel').style.display = 'none';
    $id('mem-game').style.display = 'flex';
    memBuildGrid();
  }
  function memBuildGrid() {
    var d = MEM_DIFFS[memDiff];
    memClear();
    memPlaying = true;
    setText('mem-tries', String(memTries)); setText('mem-matched', String(memMatched)); setText('mem-tm', String(memEl));
    memTid = setInterval(function () { memEl++; setText('mem-tm', String(memEl)); }, 1000);

    var vw = Math.min(window.innerWidth, 440);
    var gap = d.cols >= 6 ? 5 : 7;
    var cardSz = Math.floor((vw - 34 - (d.cols - 1) * gap) / d.cols);
    cardSz = Math.max(40, Math.min(cardSz, 84));

    var grid = $id('mem-grid');
    grid.style.gridTemplateColumns = 'repeat(' + d.cols + ',' + cardSz + 'px)';
    grid.style.gap = gap + 'px';
    grid.innerHTML = '';
    memCards.forEach(function (em, i) {
      var c = document.createElement('div');
      c.className = 'mem-card';
      c.dataset.i = String(i);
      c.style.width = cardSz + 'px';
      c.style.height = cardSz + 'px';
      c.innerHTML = '<div class="mem-inner"><div class="mem-face mem-back">⭐</div>' +
        '<div class="mem-face mem-front" style="font-size:' + Math.round(cardSz * 0.52) + 'px">' + em + '</div></div>';
      if (memMatchedIdx.indexOf(i) >= 0) c.classList.add('matched', 'flipped');
      c.onclick = function () { memFlip(c, i); };
      grid.appendChild(c);
    });
    /* 처음에 잠깐 보여 주는 미리보기 — 외울 시간을 준다 */
    if (memMatched === 0 && memTries === 0) {
      memLocked = true;
      setText('mem-guide', '👀 잘 외워요! 곧 뒤집혀요!');
      var cards = grid.querySelectorAll('.mem-card');
      cards.forEach(function (c) { c.classList.add('flipped'); });
      var peekMs = MEM_DIFFS[memDiff].peek;
      setTimeout(function () {
        cards.forEach(function (c) { if (!c.classList.contains('matched')) c.classList.remove('flipped'); });
        memLocked = false;
        setText('mem-guide', '🃏 같은 그림 두 장을 찾아요!');
      }, peekMs);
    } else {
      setText('mem-guide', '🃏 같은 그림 두 장을 찾아요!');
    }
  }
  function memBurst(card) {
    if (!card) return;
    var grid = $id('mem-grid');
    for (var i = 0; i < 6; i++) {
      var sp = document.createElement('span');
      sp.className = 'mem-spark';
      sp.textContent = ['⭐', '✨', '💫'][i % 3];
      var ang = Math.random() * Math.PI * 2;
      sp.style.cssText = 'left:' + (card.offsetLeft + card.offsetWidth / 2) + 'px;top:' +
        (card.offsetTop + card.offsetHeight / 2) + 'px;--dx:' + Math.cos(ang) * 36 + 'px;--dy:' +
        (Math.sin(ang) * 30 - 14) + 'px;';
      grid.appendChild(sp);
      (function (n) { setTimeout(function () { n.remove(); }, 750); })(sp);
    }
  }

  function memFlip(card, idx) {
    if (memLocked || card.classList.contains('matched')) return;
    if (memOpen.indexOf(idx) >= 0) return;
    card.classList.add('flipped');
    memOpen.push(idx);
    Util.beep('ok');
    if (memOpen.length === 2) {
      memTries++;
      setText('mem-tries', String(memTries));
      var a = memOpen[0], b = memOpen[1];
      if (memCards[a] === memCards[b]) {
        memMatched++;
        setText('mem-matched', String(memMatched));
        var ca = document.querySelector('.mem-card[data-i="' + a + '"]');
        var cb = document.querySelector('.mem-card[data-i="' + b + '"]');
        if (ca) ca.classList.add('matched');
        if (cb) cb.classList.add('matched');
        memBurst(ca); memBurst(cb);
        setText('mem-guide', '🎉 짝을 찾았어요! ' + (memPairs - memMatched) + '쌍 남았어요!');
        memMatchedIdx.push(a, b);
        memOpen = [];
        Util.beep('combo');
        persistMemory();
        if (memMatched === memPairs) memWin();
      } else {
        memLocked = true;
        persistMemory();
        var wa = document.querySelector('.mem-card[data-i="' + a + '"]');
        var wb = document.querySelector('.mem-card[data-i="' + b + '"]');
        if (wa) wa.classList.add('shake');
        if (wb) wb.classList.add('shake');
        setText('mem-guide', '🤔 다른 그림이에요. 위치를 기억해요!');
        setTimeout(function () {
          if (wa) wa.classList.remove('shake');
          if (wb) wb.classList.remove('shake');
          if (wa) wa.classList.remove('flipped');
          if (wb) wb.classList.remove('flipped');
          memOpen = [];
          memLocked = false;
        }, MEM_DIFFS[memDiff].flip);
      }
    }
  }

  function memWin() {
    memClear();
    memPlaying = false;
    App.Resume.clear('memory');
    App.SD.memDone = (App.SD.memDone || 0) + 1;
    if (!App.SD.memBest) App.SD.memBest = {};
    var prevBest = App.SD.memBest[memDiff];
    var isBest = !prevBest || memTries < prevBest.tries ||
      (memTries === prevBest.tries && memEl < prevBest.el);
    if (isBest) App.SD.memBest[memDiff] = { tries: memTries, el: memEl };
    App.writeSave();
    App.checkAch();
    if (window.Mission) window.Mission.add('memory');
    setTimeout(function () {
      App.earnReward('🃏', '기억력 ' + MEM_DIFFS[memDiff].label + ' 완료! ' + memTries + '번 만에 ' +
        memEl + '초!' + (isBest ? ' 🏆 최고 기록!' : '') + ' 두뇌왕 🧠');
    }, 420);
  }

  /* ══════════════════ 🎈 풍선 터뜨리기 ══════════════════ */

  var BAL_COLORS = ['#FF6B6B', '#FF9800', '#FFD93D', '#4ECDC4', '#A78BFA', '#FF6B9D', '#4CAF50', '#42a5f5'];
  var BAL_EMOJIS = ['🎈', '🎀', '⭐', '🌟', '❤️', '🌈', '🦋', '🌸'];

  var balSc = 0, balMiss = 0, balCombo = 0, balBoost = 0, balTid = null, balSpawn = null,
    balCountdown = null, balTimeLeft = 30, balDiff = 'normal', balBubbles = [], balRaf = null;
  /* 도전: 작고 빠르게, 폭탄 많게, 놓칠 수 있는 개수는 적게. reward=스티커·미션 기준 */
  var BAL_PARAMS = {
    easy:   { time: 45, spawnMs: 1500, speed: 0.95, sizeMin: 58, sizeMax: 86, missMax: 12, bomb: 0.06, reward: 50 },
    normal: { time: 30, spawnMs: 1000, speed: 1.6,  sizeMin: 50, sizeMax: 78, missMax: 10, bomb: 0.10, reward: 70 },
    hard:   { time: 25, spawnMs: 650,  speed: 2.6,  sizeMin: 44, sizeMax: 62, missMax: 8,  bomb: 0.16, reward: 90 }
  };
  function balParam() { return BAL_PARAMS[balDiff] || BAL_PARAMS.normal; }

  function balClearAll() {
    clearInterval(balTid); balTid = null;
    clearInterval(balSpawn); balSpawn = null;
    clearInterval(balCountdown); balCountdown = null;
    if (balRaf) { cancelAnimationFrame(balRaf); balRaf = null; }
  }

  function balloonInit() {
    injectFunStyle();
    balClearAll();
    balBubbles = [];
    var f = $id('bal-field');
    if (f) f.innerHTML = '';
    $id('bal-start-screen').style.display = 'flex';
    $id('bal-game').style.display = 'none';
    var best = App.SD.balBest || {};
    var order = ['easy', 'normal', 'hard'];
    paintDiffButtons('bal-start-screen', order.map(function (d, i) {
      var em = ['😊 쉬움', '🤔 보통', '🔥 도전'][i];
      var age = ['5~6살', '7살', '8~10살'][i];
      return em + '<small class="fun-age">' + age + '·' + BAL_PARAMS[d].time + '초' +
        (best[d] ? '·최고 ' + best[d] + '점' : '') + '</small>';
    }), order.indexOf(balDiff));
  }

  function balloonBegin(diff) {
    balDiff = BAL_PARAMS[diff] ? diff : 'normal';
    App.SD.balDiff = balDiff; App.writeSave();
    var P = balParam();
    balSc = 0; balMiss = 0; balCombo = 0; balBoost = 0;
    balTimeLeft = P.time;
    setText('bal-sc', '0'); setText('bal-combo', '0');
    setText('bal-tm', String(balTimeLeft));
    var missEl = $id('bal-miss');
    if (missEl && missEl.parentNode) {
      missEl.parentNode.innerHTML = '💥 <span id="bal-miss">0</span>/' + P.missMax;
    }
    $id('bal-start-screen').style.display = 'none';
    $id('bal-game').style.display = 'flex';
    var field = $id('bal-field');
    field.innerHTML = '';
    balBubbles = [];
    balClearAll();

    var spawnMs = P.spawnMs;
    var speed = P.speed;

    balCountdown = setInterval(function () {
      balTimeLeft--;
      setText('bal-tm', String(balTimeLeft));
      if (balTimeLeft <= 0) balloonEnd();
    }, 1000);
    balSpawn = setInterval(function () { spawnBalloon(speed); }, spawnMs);
    spawnBalloon(speed);
    balRaf = requestAnimationFrame(moveBalloons);
  }

  function balloonEnd() {
    balClearAll();
    if (!App.SD.balBest) App.SD.balBest = {};
    var isBest = balSc > (App.SD.balBest[balDiff] || 0);
    if (isBest) { App.SD.balBest[balDiff] = balSc; App.writeSave(); }
    if (balSc >= balParam().reward) {
      if (window.Mission) window.Mission.add('balloon');
      App.earnReward('🎈', '풍선 ' + balSc + '점!' + (isBest ? ' 🏆 최고 기록!' : '') + ' 정말 대단해요! 💥');
    }
    else if (balSc >= 20) App.showTip('🎈', balSc + '점! 잘했어요! 한 번 더?');
    else App.showTip('🎈', balSc + '점! 다시 해봐요! 💪');
    balloonInit();
  }

  function balloonStop() { balClearAll(); }

  function pickType() {
    var bomb = balParam().bomb;
    var r = Math.random();
    if (r < bomb) return 'bomb';
    if (r < bomb + 0.10) return 'gold';
    if (r < bomb + 0.20) return 'rainbow';
    return 'normal';
  }

  function spawnBalloon(speed) {
    var field = $id('bal-field');
    if (!field) return;
    var W = field.clientWidth || 320;
    var type = pickType();
    var P = balParam();
    var size = type === 'bomb'
      ? P.sizeMin + 4 + Math.random() * 10
      : P.sizeMin + Math.random() * (P.sizeMax - P.sizeMin);
    var x = Math.random() * Math.max(10, W - size);
    var col = BAL_COLORS[Math.floor(Math.random() * BAL_COLORS.length)];
    var em = type === 'bomb' ? '💣' : type === 'gold' ? '⭐' : type === 'rainbow' ? '🌈' : BAL_EMOJIS[Math.floor(Math.random() * BAL_EMOJIS.length)];
    var el = document.createElement('div');
    el.className = 'bal-bubble' + (type === 'gold' ? ' gold' : type === 'rainbow' ? ' rainbow' : type === 'bomb' ? ' bomb' : '');
    var bg = type === 'bomb' ? 'radial-gradient(circle at 35% 30%,#555,#111)'
      : type === 'gold' ? 'radial-gradient(circle at 35% 30%,#fff3b0,#FFB300)'
        : type === 'rainbow' ? 'linear-gradient(135deg,#ff9a9e,#fad0c4,#a1c4fd,#c2e9fb)'
          : 'radial-gradient(circle at 32% 28%,rgba(255,255,255,.95),rgba(255,255,255,.25) 34%,' + col + ' 62%)';
    el.style.cssText = 'width:' + size + 'px;height:' + size + 'px;left:' + x + 'px;bottom:-' + size + 'px;background:' + bg + ';font-size:' + (size * 0.44) + 'px;';
    el.textContent = em;
    var obj = { el: el, x: x, y: -size, vx: (Math.random() - 0.5) * 1.2, vy: speed + Math.random() * speed * 0.7, size: size, type: type, popped: false, phase: Math.random() * 6.28 };
    el.addEventListener('touchstart', function (e) { e.preventDefault(); popBalloon(obj); }, { passive: false });
    el.addEventListener('mousedown', function () { popBalloon(obj); });
    balBubbles.push(obj);
    field.appendChild(el);
  }

  function moveBalloons() {
    var field = $id('bal-field');
    if (!field) { balRaf = null; return; }
    var H = field.clientHeight || 400;
    var W = field.clientWidth || 320;
    var alive = [];
    for (var i = 0; i < balBubbles.length; i++) {
      var b = balBubbles[i];
      if (b.popped) continue;
      b.y += b.vy;
      b.x += b.vx + Math.sin(b.y / 46 + b.phase) * 0.55; /* 살랑살랑 흔들리며 올라간다 */
      if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx); }
      if (b.x > W - b.size) { b.x = W - b.size; b.vx = -Math.abs(b.vx); }
      /* y는 바닥에서 올라온 거리(bottom 값). 예전에는 위에서 떨어져 내렸다. */
      b.el.style.bottom = b.y + 'px';
      b.el.style.left = b.x + 'px';
      if (b.y > H + b.size) {
        b.el.remove();
        if (b.type !== 'bomb') {
          balMiss++;
          setText('bal-miss', String(balMiss));
          balCombo = 0;
          setText('bal-combo', '0');
          Util.beep('ng');
          if (balMiss >= balParam().missMax) { balloonEnd(); return; }
        }
        continue;
      }
      alive.push(b);
    }
    balBubbles = alive;
    balRaf = requestAnimationFrame(moveBalloons);
  }

  function popBalloon(b) {
    if (b.popped) return;
    b.popped = true;
    var field = $id('bal-field');
    b.el.classList.add('bal-pop');
    var ring = document.createElement('div');
    ring.className = 'bal-ring';
    ring.style.cssText = 'left:' + (b.x + b.size / 2) + 'px;bottom:' +
      (parseFloat(b.el.style.bottom || '0') + b.size / 2) + 'px;width:' + b.size + 'px;height:' + b.size + 'px;';
    field.appendChild(ring);
    setTimeout(function () { ring.remove(); }, 480);

    if (b.type === 'bomb') {
      balSc = Math.max(0, balSc - 10);
      balCombo = 0; balBoost = 0;
      setText('bal-sc', String(balSc));
      setText('bal-combo', '0');
      Util.beep('ng');
      var flash = document.createElement('div');
      flash.className = 'bal-flash';
      field.appendChild(flash);
      setTimeout(function () { flash.remove(); }, 420);
      floatText(b, '-10 💣', '#ff5252');
    } else {
      var pts;
      if (b.type === 'gold') pts = 30;
      else if (b.type === 'rainbow') pts = 20;
      else pts = 10;
      balCombo++;
      if (b.type === 'rainbow') { balBoost = 3; }
      var mult = balBoost > 0 ? 2 : 1;
      if (balBoost > 0) balBoost--;
      var gained = pts * mult;
      if (balCombo > 0 && balCombo % 5 === 0) gained += 10;
      balSc += gained;
      setText('bal-sc', String(balSc));
      setText('bal-combo', String(balCombo));
      Util.beep(balCombo % 5 === 0 ? 'combo' : 'ok');
      floatText(b, '+' + gained + (mult > 1 ? ' ×2' : ''), b.type === 'gold' ? '#FFD93D' : '#fff');
      if (balCombo % 3 === 0) comboText(balCombo + ' 콤보!');
      starBurst(b);
    }
    setTimeout(function () {
      b.el.remove();
      var idx = balBubbles.indexOf(b);
      if (idx >= 0) balBubbles.splice(idx, 1);
    }, 320);
  }

  function floatText(b, text, color) {
    var field = $id('bal-field');
    if (!field) return;
    var t = document.createElement('div');
    t.style.cssText = 'position:absolute;left:' + b.x + 'px;bottom:' + (parseFloat(b.el.style.bottom || '0') + b.size) + 'px;color:' + color +
      ';font-size:1rem;font-family:Jua,sans-serif;font-weight:bold;pointer-events:none;animation:balPop .9s ease forwards;z-index:10;';
    t.textContent = text;
    field.appendChild(t);
    setTimeout(function () { t.remove(); }, 700);
  }

  function comboText(text) {
    var field = $id('bal-field');
    if (!field) return;
    var t = document.createElement('div');
    t.className = 'bal-combo';
    t.textContent = text;
    field.appendChild(t);
    setTimeout(function () { t.remove(); }, 720);
  }

  function starBurst(b) {
    var field = $id('bal-field');
    if (!field) return;
    for (var i = 0; i < 5; i++) {
      var s = document.createElement('span');
      s.className = 'bal-star';
      var ang = Math.random() * Math.PI * 2;
      s.style.cssText = 'left:' + (b.x + b.size / 2) + 'px;bottom:' + (parseFloat(b.el.style.bottom || '0') + b.size / 2) + 'px;--dx:' +
        Math.cos(ang) * 30 + 'px;--dy:' + (Math.sin(ang) * 24 - 12) + 'px;';
      s.textContent = ['⭐', '✨', '💫'][i % 3];
      field.appendChild(s);
      (function (node) { setTimeout(function () { node.remove(); }, 700); })(s);
    }
  }

  /* ══════════════════ 🔍 틀린그림찾기 (그림책 장면 9종 · 난이도 3단계) ══════════════════
     장면 이미지는 생성 일러스트 원본 1장을 기준으로 국소 수정(색 바꾸기·추가·제거)한 쌍.
     쉬움 3개 · 보통 5개 · 어려움 7개. 이미지 데이터는 js/diff-img-<장면>.js 를
     장면 선택 시에만 불러온다(초기 로딩 가볍게). */

  var DIFF_SCENES = [
    { id: 'zoo', em: '🦁', name: '동물원 친구들', spots: [[0.723,0.105,0.085],[0.485,0.185,0.085],[0.042,0.855,0.085],[0.402,0.905,0.072],[0.635,0.275,0.072],[0.545,0.565,0.062],[0.758,0.85,0.062]] },
    { id: 'sea', em: '🐙', name: '바닷속 친구들', spots: [[0.705,0.42,0.085],[0.5,0.17,0.085],[0.08,0.445,0.085],[0.355,0.5,0.072],[0.515,0.765,0.072],[0.475,0.935,0.062],[0.205,0.615,0.062]] },
    { id: 'picnic', em: '🧺', name: '공원 소풍', spots: [[0.672,0.085,0.085],[0.5,0.14,0.085],[0.87,0.815,0.085],[0.235,0.565,0.072],[0.52,0.33,0.072],[0.042,0.85,0.062],[0.135,0.935,0.062]] },
    { id: 'farm', em: '🐮', name: '즐거운 농장', spots: [[0.215,0.365,0.085],[0.545,0.165,0.085],[0.76,0.89,0.085],[0.83,0.57,0.072],[0.46,0.735,0.072],[0.615,0.285,0.062],[0.705,0.945,0.062]] },
    { id: 'space', em: '🚀', name: '우주 여행', spots: [[0.525,0.305,0.085],[0.3,0.88,0.085],[0.885,0.145,0.085],[0.64,0.775,0.072],[0.425,0.72,0.072],[0.765,0.555,0.062],[0.765,0.725,0.062]] },
    { id: 'winter', em: '⛄', name: '겨울 마을', spots: [[0.415,0.57,0.085],[0.5,0.135,0.085],[0.185,0.86,0.085],[0.855,0.505,0.072],[0.565,0.885,0.072],[0.665,0.825,0.062],[0.545,0.545,0.062]] },
    { id: 'fair', em: '🎡', name: '신나는 놀이공원', spots: [[0.333,0.55,0.085],[0.245,0.242,0.085],[0.781,0.8,0.085],[0.815,0.914,0.072],[0.455,0.25,0.072],[0.125,0.844,0.062],[0.627,0.138,0.062]] },
    { id: 'market', em: '🍎', name: '활기찬 시장', spots: [[0.133,0.284,0.085],[0.88,0.781,0.085],[0.065,0.097,0.085],[0.675,0.528,0.072],[0.531,0.711,0.072],[0.216,0.645,0.062],[0.456,0.344,0.062]] },
    { id: 'garden', em: '🌸', name: '봄 정원', spots: [[0.285,0.884,0.085],[0.846,0.684,0.085],[0.465,0.316,0.085],[0.355,0.725,0.072],[0.677,0.528,0.072],[0.315,0.416,0.062],[0.526,0.356,0.062]] }
  ];
  var DIFF_LEVELS = [
    { id: 'easy', label: '😊 쉬움', age: '5~6살', count: 3, hintMax: 99 },
    { id: 'normal', label: '🤔 보통', age: '7살', count: 5, hintMax: 5 },
    { id: 'hard', label: '🔥 도전', age: '8~10살', count: 7, hintMax: 3 }
  ];

  var dfSceneIdx = 0, dfLevel = 'easy', dfFoundSet = [], dfHints = 0, dfWrong = 0,
    dfTid = null, dfEl = 0, dfDone = false, dfPlaying = false, dfLoading = false;

  function dfScene() { return DIFF_SCENES[dfSceneIdx]; }
  function dfTotal() {
    for (var i = 0; i < DIFF_LEVELS.length; i++) if (DIFF_LEVELS[i].id === dfLevel) return DIFF_LEVELS[i].count;
    return 3;
  }
  function dfLevelLabel() {
    for (var i = 0; i < DIFF_LEVELS.length; i++) if (DIFF_LEVELS[i].id === dfLevel) return DIFF_LEVELS[i].label;
    return '';
  }

  /* ── 💾 이어하기 (v2: 장면·난이도·찾은 번호. 예전 이모지판 저장본은 버린다) ── */
  function persistDiff() {
    if (!dfPlaying || dfDone || !dfFoundSet.length) return;
    App.Resume.save('diff', {
      v: 2, scene: dfSceneIdx, level: dfLevel,
      found: dfFoundSet.slice(), hints: dfHints, wrong: dfWrong, el: dfEl
    });
  }
  function savedDiff() {
    var d = App.Resume.get('diff');
    if (!d) return null;
    if (d.v !== 2 || !Array.isArray(d.found) || !d.found.length) {
      App.Resume.clear('diff'); /* 예전 틀린그림찾기 저장본 마이그레이션: 새 그림으로 시작 */
      return null;
    }
    var total = 3;
    DIFF_LEVELS.forEach(function (l) { if (l.id === d.level) total = l.count; });
    if (d.found.length >= total) { App.Resume.clear('diff'); return null; }
    return d;
  }
  function dfClear() { clearInterval(dfTid); dfTid = null; }

  function loadSceneImg(id, cb) {
    if (window.DIFF_IMG && window.DIFF_IMG[id]) { cb(true); return; }
    var s = document.createElement('script');
    s.src = 'js/diff-img-' + id + '.js';
    s.onload = function () { cb(!!(window.DIFF_IMG && window.DIFF_IMG[id])); };
    s.onerror = function () { cb(false); };
    document.head.appendChild(s);
  }

  function buildDiffRows() {
    var row = $id('df-stages');
    if (row) {
      row.innerHTML = '';
      var cleared = App.SD.diffCleared || {};
      DIFF_SCENES.forEach(function (sc, i) {
        var b = document.createElement('button');
        b.className = 'diff-stage-btn' + (i === dfSceneIdx ? ' active' : '');
        var done = cleared[sc.id + '_easy'] || cleared[sc.id + '_normal'] || cleared[sc.id + '_hard'];
        b.textContent = sc.em + ' ' + sc.name + (done ? ' ⭐' : '');
        b.onclick = function () { dfPick(i, dfLevel); };
        row.appendChild(b);
      });
    }
    var lrow = $id('df-levels');
    if (lrow) {
      lrow.innerHTML = '';
      DIFF_LEVELS.forEach(function (l) {
        var b = document.createElement('button');
        b.className = 'diff-level-btn' + (l.id === dfLevel ? ' active' : '');
        b.innerHTML = l.label + '<small>' + l.age + '·' + l.count + '개·힌트 ' +
          (l.hintMax > 90 ? '무제한' : l.hintMax + '번') + '</small>';
        b.onclick = function () { dfPick(dfSceneIdx, l.id); };
        lrow.appendChild(b);
      });
    }
  }

  function dfPick(sceneIdx, level) {
    if (dfPlaying && dfFoundSet.length && !dfDone && (sceneIdx !== dfSceneIdx || level !== dfLevel)) {
      App.Resume.confirmNew({
        emoji: '🔍',
        summary: '지금 그림에서 찾은 ' + dfFoundSet.length + '개가 사라지고 새 그림으로 가요.',
        onConfirm: function () {
          dfSceneIdx = sceneIdx; dfLevel = level;
          App.SD.diffLevel = level; App.writeSave();
          newScene();
        }
      });
      return;
    }
    dfSceneIdx = sceneIdx; dfLevel = level;
    App.SD.diffLevel = level; App.writeSave();
    newScene();
  }

  function dfMark(spotIdx, cls) {
    var s = dfScene().spots[spotIdx];
    ['df-marks-a', 'df-marks-b'].forEach(function (layerId) {
      var layer = $id(layerId);
      if (!layer) return;
      var mark = document.createElement('div');
      mark.className = cls || 'diff-mark';
      var size = Math.max(13, s[2] * 2 * 100);
      mark.style.width = size + '%';
      mark.style.paddingTop = size + '%';
      mark.style.left = 'calc(' + (s[0] * 100) + '% - ' + (size / 2) + '%)';
      mark.style.top = 'calc(' + (s[1] * 100) + '% - ' + (size / 2 * 0.666) + '%)';
      layer.appendChild(mark);
      if (cls === 'diff-ring2') setTimeout(function () { mark.remove(); }, 2100);
    });
  }

  function newScene(restore) {
    if (!restore) App.Resume.clear('diff');
    if (restore) {
      dfSceneIdx = Math.min(DIFF_SCENES.length - 1, Math.max(0, restore.scene || 0));
      dfLevel = restore.level || 'easy';
    } else if (App.SD.diffLevel) {
      dfLevel = App.SD.diffLevel;
    }
    buildDiffRows();
    dfClear();
    dfDone = false;
    dfPlaying = true;
    dfHints = restore ? (restore.hints || 0) : 0;
    dfWrong = restore ? (restore.wrong || 0) : 0;
    dfEl = restore ? (restore.el || 0) : 0;
    dfFoundSet = restore ? (restore.found || []).slice() : [];
    var total = dfTotal();
    setText('df-tm', String(dfEl));
    setText('df-hints', String(dfHints));
    setText('df-found', String(dfFoundSet.length));
    setText('df-total', String(total));
    var nextBtn = $id('df-next');
    if (nextBtn) nextBtn.style.display = 'none';
    var dots = $id('df-found-dots');
    dots.innerHTML = '';
    for (var j = 0; j < total; j++) {
      var d = document.createElement('div');
      d.className = 'diff-found-dot' + (j < dfFoundSet.length ? ' found' : '');
      dots.appendChild(d);
    }
    $id('df-marks-a').innerHTML = '';
    $id('df-marks-b').innerHTML = '';
    dfFoundSet.forEach(function (idx) { dfMark(idx); });
    setText('df-guide', '🖼️ 그림을 불러오고 있어요…');
    dfTid = setInterval(function () { dfEl++; setText('df-tm', String(dfEl)); }, 1000);

    var scene = dfScene(), level = dfLevel;
    dfLoading = true;
    loadSceneImg(scene.id, function (ok) {
      if (dfScene().id !== scene.id || dfLevel !== level) return;
      dfLoading = false;
      if (!ok) { setText('df-guide', '😢 그림을 불러오지 못했어요. 다른 그림을 골라봐요.'); return; }
      var img = window.DIFF_IMG[scene.id];
      $id('df-img-a').src = img.a;
      $id('df-img-b').src = img[level];
      setText('df-guide', restore
        ? '💾 이어서 해요! ' + (total - dfFoundSet.length) + '개 남았어요!'
        : '👆 위아래 그림에서 다른 곳을 콕 눌러요! (' + total + '개)');
    });
  }

  function dfTap(e, wrap) {
    if (dfDone || dfLoading || !dfPlaying) return;
    var rect = wrap.getBoundingClientRect();
    var sx = (e.clientX - rect.left) / rect.width;
    var sy = (e.clientY - rect.top) / rect.height;
    var total = dfTotal();
    var hit = -1, minD = 999;
    for (var i = 0; i < total; i++) {
      if (dfFoundSet.indexOf(i) >= 0) continue;
      var s = dfScene().spots[i];
      var dx = (s[0] - sx), dy = (s[1] - sy) * 0.666;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < s[2] + 0.018 && dist < minD) { minD = dist; hit = i; }
    }
    if (hit >= 0) {
      dfFoundSet.push(hit);
      setText('df-found', String(dfFoundSet.length));
      var dotEls = $id('df-found-dots').children;
      if (dotEls[dfFoundSet.length - 1]) dotEls[dfFoundSet.length - 1].classList.add('found');
      Util.beep('combo');
      dfMark(hit);
      persistDiff();
      if (dfFoundSet.length >= total) diffWin();
      else setText('df-guide', '👍 찾았어요! ' + (total - dfFoundSet.length) + '개 남았어요!');
    } else {
      dfWrong++;
      Util.beep('ng');
      setText('df-guide', '❌ 여기가 아니에요. 천천히 다시 찾아볼까요?');
      var x = document.createElement('div');
      x.className = 'diff-wrong-x';
      x.textContent = '✕';
      x.style.left = (sx * 100) + '%';
      x.style.top = (sy * 100) + '%';
      wrap.appendChild(x);
      setTimeout(function () { x.remove(); }, 750);
      var panels = $id('df-panels');
      panels.classList.remove('shake');
      void panels.offsetWidth;
      panels.classList.add('shake');
      persistDiff();
    }
  }

  function diffWin() {
    dfDone = true;
    dfPlaying = false;
    App.Resume.clear('diff');
    dfClear();
    var stars = (dfWrong <= 1 && dfHints <= 1) ? 3 : (dfWrong <= 4 && dfHints <= 3) ? 2 : 1;
    setText('df-guide', '🎉 모두 찾았어요! ' + Util.stars(stars) + ' ' + dfEl + '초!');
    if (!App.SD.diffCleared) App.SD.diffCleared = {};
    var ck = dfScene().id + '_' + dfLevel;
    if (stars > (App.SD.diffCleared[ck] || 0)) App.SD.diffCleared[ck] = stars; /* 별은 최고 기록만 남긴다 */
    if (!App.SD.diffBest) App.SD.diffBest = {};
    if (!App.SD.diffBest[ck] || dfEl < App.SD.diffBest[ck]) App.SD.diffBest[ck] = dfEl;
    App.SD.diffDone = (App.SD.diffDone || 0) + 1;
    App.writeSave();
    App.checkAch();
    if (window.Mission) window.Mission.add('diff');
    Util.doConfetti();
    Util.beep('win');
    buildDiffRows();
    var nextBtn = $id('df-next');
    if (nextBtn) nextBtn.style.display = '';
    setTimeout(function () {
      App.earnReward('🔍', dfScene().name + ' ' + dfLevelLabel() + ' 완료! ' + Util.stars(stars) + ' 매의 눈! 👁️');
    }, 400);
  }

  function diffHint() {
    if (dfDone || dfLoading) return;
    var lv = DIFF_LEVELS.filter(function (l) { return l.id === dfLevel; })[0];
    if (lv && dfHints >= lv.hintMax) {
      Util.beep('ng');
      setText('df-guide', '💡 힌트를 다 썼어요! 천천히 살펴봐요!');
      return;
    }
    var total = dfTotal(), rest = [];
    for (var i = 0; i < total; i++) if (dfFoundSet.indexOf(i) < 0) rest.push(i);
    if (!rest.length) return;
    var h = rest[Math.floor(Math.random() * rest.length)];
    dfHints++;
    setText('df-hints', String(dfHints));
    persistDiff();
    dfMark(h, 'diff-ring2');
    setText('df-guide', '💡 반짝이는 곳을 잘 봐요!' +
      (lv && lv.hintMax < 90 ? ' (힌트 ' + (lv.hintMax - dfHints) + '번 남음)' : ''));
  }

  function diffNext() {
    dfSceneIdx = (dfSceneIdx + 1) % DIFF_SCENES.length;
    newScene();
  }

  /* ══════════════════ 🌀 미로 탈출 ══════════════════ */

  /* 도전 19×19 + 별 6개 + 지름길 없음 + 발자국이 조금만 남는다 */
  var MZ_SIZES = [9, 13, 19];
  var MZ_STARS = [3, 4, 6];
  var MZ_LOOPS = [6, 2, 0]; /* 쉬움·보통은 벽을 몇 개 뚫어 지름길을 만든다 */
  var mzLevel = 0, mzSize = 9, mzGrid = [], mzCv = null, mzCtx = null, mzCell = 0,
    mzPlayer = { x: 1.5, y: 1.5 }, mzGoal = { x: 1, y: 1 }, mzTid = null, mzEl = 0,
    mzDone = false, mzTarget = null, mzRaf = null, mzTrail = [], mzLastCell = '',
    mzStars = [], mzDir = 1, mzT = 0;
  var mzPlaying = false;

  /* ── 💾 이어하기 ── */
  function persistMaze() {
    if (!mzPlaying || mzDone || mzTrail.length <= 3) return;
    App.Resume.save('maze', {
      level: mzLevel, size: mzSize,
      grid: mzGrid.map(function (row) { return row.join(''); }),
      player: { x: Math.round(mzPlayer.x * 100) / 100, y: Math.round(mzPlayer.y * 100) / 100 },
      trail: mzTrail, el: mzEl, stars: mzStars
    });
  }
  function savedMaze() {
    var d = App.Resume.get('maze');
    if (!d || !Array.isArray(d.grid) || !d.player || !(d.trail && d.trail.length > 3)) return null;
    return d;
  }

  function mzClear() {
    clearInterval(mzTid); mzTid = null;
    if (mzRaf) { cancelAnimationFrame(mzRaf); mzRaf = null; }
  }

  function mzStartScreen() {
    injectFunStyle();
    $id('maze-start-screen').style.display = 'flex';
    $id('maze-game').style.display = 'none';
    mzClear();
    /* 난이도 변경으로 나간 경우에도 저장된 미로는 그대로 둔다 */
    mzPlaying = false;
    paintDiffButtons('maze-start-screen', MZ_SIZES.map(function (sz, i) {
      var em = ['😊 쉬움', '🤔 보통', '🔥 도전'][i];
      var age = ['5~6살', '7살', '8~10살'][i];
      var best = App.SD['mazeBest_' + sz];
      return em + '<small class="fun-age">' + age + '·' + sz + '×' + sz +
        (best ? '·최고 ' + best + '초' : '') + '</small>';
    }), mzLevel);
  }

  function mazeBegin(level, force) {
    var d = savedMaze();
    if (!force && d) {
      App.Resume.confirmNew({
        emoji: '🌀', summary: '저장된 미로(' + d.size + '×' + d.size + ')가 사라지고 새 미로로 시작해요.',
        onConfirm: function () { App.Resume.clear('maze'); mazeBegin(level, true); }
      });
      return;
    }
    mzLevel = level;
    mzSize = MZ_SIZES[level];
    App.SD.mazeLevel = level; App.writeSave();
    $id('maze-start-screen').style.display = 'none';
    $id('maze-game').style.display = 'flex';
    newMaze();
  }
  function mzRestart() {
    if (mzPlaying && mzTrail.length > 3) {
      App.Resume.confirmNew({
        emoji: '🌀', summary: '지금 가던 미로는 사라지고 새 미로로 시작해요.',
        onConfirm: function () { newMaze(); }
      });
    } else newMaze();
  }

  function newMaze(restore) {
    if (!restore) App.Resume.clear('maze');
    mzClear();
    mzDone = false;
    mzPlaying = true;
    mzTrail = restore ? (restore.trail || []).slice() : [];
    mzLastCell = '';
    mzTarget = null;
    setText('maze-msg', restore ? '💾 이어서 가요!' : '');
    setText('maze-size-badge', mzSize + '×' + mzSize);
    var best = App.SD['mazeBest_' + mzSize];
    setText('maze-best', best ? best + '초' : '-');

    mzCv = $id('maze-canvas');
    mzCtx = mzCv.getContext('2d');
    var vw = Math.min(window.innerWidth, 420);
    mzCell = Math.floor((vw - 26) / mzSize);
    mzCv.width = mzCell * mzSize;
    mzCv.height = mzCell * mzSize;

    if (restore) {
      mzGrid = restore.grid.map(function (row) { return row.split('').map(Number); });
      mzPlayer = { x: restore.player.x, y: restore.player.y };
    } else {
      generateMaze();
      mzPlayer = { x: 1.5, y: 1.5 };
    }
    mzGoal = { x: mzSize - 1.5, y: mzSize - 1.5 };
    if (restore && Array.isArray(restore.stars)) {
      mzStars = restore.stars;
    } else {
      /* 길 곳곳에 별 숨기기 (쉬움 3 · 보통 4 · 도전 6) */
      mzStars = [];
      var openCells = [];
      for (var sy = 1; sy < mzSize - 1; sy++) for (var sx = 1; sx < mzSize - 1; sx++) {
        if (mzGrid[sy][sx] === 1 && Math.abs(sx - 1) + Math.abs(sy - 1) > 4 &&
            Math.abs(sx - (mzSize - 2)) + Math.abs(sy - (mzSize - 2)) > 2) openCells.push({ x: sx, y: sy });
      }
      Util.shuffle(openCells).slice(0, MZ_STARS[mzLevel] || 3).forEach(function (c) {
        mzStars.push({ x: c.x + 0.5, y: c.y + 0.5, got: false });
      });
    }
    markTrail();

    mzEl = restore ? (restore.el || 0) : 0;
    setText('maze-tm', String(mzEl));
    mzTid = setInterval(function () { mzEl++; setText('maze-tm', String(mzEl)); }, 1000);
    drawMaze();
    bindMazeInput();
    loopMaze();
  }

  function generateMaze() {
    mzGrid = [];
    for (var y = 0; y < mzSize; y++) {
      var row = [];
      for (var x = 0; x < mzSize; x++) row.push(0);
      mzGrid.push(row);
    }
    var dirs = [[0, -2], [0, 2], [-2, 0], [2, 0]];
    function carve(x, y) {
      mzGrid[y][x] = 1;
      var order = Util.shuffle(dirs);
      for (var i = 0; i < order.length; i++) {
        var nx = x + order[i][0], ny = y + order[i][1];
        if (nx > 0 && nx < mzSize - 1 && ny > 0 && ny < mzSize - 1 && mzGrid[ny][nx] === 0) {
          mzGrid[y + order[i][1] / 2][x + order[i][0] / 2] = 1;
          carve(nx, ny);
        }
      }
    }
    carve(1, 1);
    mzGrid[mzSize - 2][mzSize - 2] = 1;
    mzGrid[mzSize - 3][mzSize - 2] = 1;
    /* 지름길 뚫기: 양쪽이 길인 벽을 골라 연다 (도전은 0개 = 막다른 길만) */
    var loops = MZ_LOOPS[mzLevel] || 0;
    if (loops > 0) {
      var walls = [];
      for (var wy = 1; wy < mzSize - 1; wy++) for (var wx = 1; wx < mzSize - 1; wx++) {
        if (mzGrid[wy][wx] !== 0) continue;
        var horiz = mzGrid[wy][wx - 1] === 1 && mzGrid[wy][wx + 1] === 1;
        var vert = mzGrid[wy - 1][wx] === 1 && mzGrid[wy + 1][wx] === 1;
        if (horiz !== vert) walls.push([wx, wy]);
      }
      Util.shuffle(walls).slice(0, loops).forEach(function (w) { mzGrid[w[1]][w[0]] = 1; });
    }
  }

  function openCell(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= mzSize || cy >= mzSize) return false;
    return mzGrid[cy][cx] === 1;
  }

  function canStand(px, py) {
    var r = 0.30;
    var cells = [[px - r, py - r], [px + r, py - r], [px - r, py + r], [px + r, py + r]];
    for (var i = 0; i < cells.length; i++) {
      var cx = Math.floor(cells[i][0]);
      var cy = Math.floor(cells[i][1]);
      if (!openCell(cx, cy)) return false;
    }
    return true;
  }

  function drawMaze() {
    if (!mzCtx) return;
    var s = mzCell, ctx = mzCtx;
    /* 길 바닥 */
    var g = ctx.createLinearGradient(0, 0, 0, mzCv.height);
    g.addColorStop(0, '#fff8e1'); g.addColorStop(1, '#ffecb3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, mzCv.width, mzCv.height);
    /* 울타리(벽) — 둥근 덤불 */
    for (var y = 0; y < mzSize; y++) {
      for (var x = 0; x < mzSize; x++) {
        if (mzGrid[y][x] !== 0) continue;
        ctx.fillStyle = '#2d6a4f';
        ctx.beginPath();
        var r = Math.min(9, s * 0.32);
        var bx = x * s, by = y * s;
        ctx.moveTo(bx + r, by);
        ctx.arcTo(bx + s, by, bx + s, by + s, r);
        ctx.arcTo(bx + s, by + s, bx, by + s, r);
        ctx.arcTo(bx, by + s, bx, by, r);
        ctx.arcTo(bx, by, bx + s, by, r);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(116,198,157,.8)';
        ctx.beginPath();
        ctx.arc(bx + s * 0.32, by + s * 0.30, Math.max(2, s * 0.13), 0, 7);
        ctx.arc(bx + s * 0.68, by + s * 0.24, Math.max(1.6, s * 0.10), 0, 7);
        ctx.fill();
      }
    }
    /* 발자국 — 도전은 최근 40칸만 보여 줘서 길을 기억해야 한다 */
    ctx.fillStyle = 'rgba(230,126,34,.5)';
    var trailShow = mzLevel === 2 ? mzTrail.slice(-40) : mzTrail;
    trailShow.forEach(function (c) {
      ctx.beginPath();
      ctx.arc(c.x * s + s / 2, c.y * s + s / 2, Math.max(2, s * 0.11), 0, 7);
      ctx.fill();
    });
    /* 별 */
    mzStars.forEach(function (st) {
      if (st.got) return;
      var tw = 1 + Math.sin(mzT * 5 + st.x * 3) * 0.14;
      ctx.font = (s * 0.72 * tw) + 'px serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⭐', st.x * s, st.y * s);
    });
    /* 도착 집 — 반짝이는 후광 */
    var pulse = 0.55 + Math.sin(mzT * 4) * 0.2;
    ctx.beginPath();
    ctx.arc(mzGoal.x * s, mzGoal.y * s, s * (0.62 + pulse * 0.16), 0, 7);
    ctx.fillStyle = 'rgba(255,217,61,' + (0.30 + pulse * 0.22) + ')';
    ctx.fill();
    ctx.font = (s * 0.92) + 'px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏠', mzGoal.x * s, mzGoal.y * s);
    /* 고양이 — 통통 튀며 이동 방향 보기 */
    var bob = mzTarget ? Math.abs(Math.sin(mzT * 11)) * -s * 0.10 : Math.sin(mzT * 2.4) * s * 0.03;
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath();
    ctx.ellipse(mzPlayer.x * s, mzPlayer.y * s + s * 0.34, s * 0.30, s * 0.12, 0, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.translate(mzPlayer.x * s, mzPlayer.y * s + bob);
    if (mzDir < 0) ctx.scale(-1, 1);
    ctx.font = (s * 0.95) + 'px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🐱', 0, 0);
    ctx.restore();
  }

  function markTrail() {
    var key = Math.floor(mzPlayer.x) + ',' + Math.floor(mzPlayer.y);
    if (key === mzLastCell) return;
    mzLastCell = key;
    mzTrail.push({ x: Math.floor(mzPlayer.x), y: Math.floor(mzPlayer.y) });
    if (mzTrail.length > 400) mzTrail.shift();
    persistMaze();
  }

  function loopMaze() {
    if (!mzCtx) return;
    mzT += 0.016;
    if (!mzDone && mzTarget) {
      var dx = mzTarget.x - mzPlayer.x;
      var dy = mzTarget.y - mzPlayer.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 0.04) {
        var step = Math.min(0.16, dist);
        var ux = dx / dist * step;
        var uy = dy / dist * step;
        if (Math.abs(dx) > 0.05) mzDir = dx > 0 ? 1 : -1;
        // 벽에 닿으면 축별로 나눠서 미끄러진다
        if (canStand(mzPlayer.x + ux, mzPlayer.y)) mzPlayer.x += ux;
        if (canStand(mzPlayer.x, mzPlayer.y + uy)) mzPlayer.y += uy;
        markTrail();
        collectStars();
        checkGoal();
      }
    }
    drawMaze();
    mzRaf = requestAnimationFrame(loopMaze);
  }

  function collectStars() {
    mzStars.forEach(function (st) {
      if (!st.got && Math.hypot(mzPlayer.x - st.x, mzPlayer.y - st.y) < 0.55) {
        st.got = true;
        Util.beep('combo');
        var got = mzStars.filter(function (x) { return x.got; }).length;
        setText('maze-msg', '⭐ 별 ' + got + '/' + mzStars.length + '개 찾았어요!');
        persistMaze();
      }
    });
  }

  function checkGoal() {
    if (mzDone) return;
    if (Math.hypot(mzPlayer.x - mzGoal.x, mzPlayer.y - mzGoal.y) < 0.55) mazeWin();
  }

  function mazeWin() {
    mzDone = true;
    mzPlaying = false;
    App.Resume.clear('maze');
    mzTarget = null;
    mzClear();
    var key = 'mazeBest_' + mzSize;
    var elSec = Math.max(1, mzEl);
    if (!App.SD[key] || elSec < App.SD[key]) App.SD[key] = elSec;
    App.SD.mazeDone = (App.SD.mazeDone || 0) + 1;
    App.writeSave();
    App.checkAch();
    if (window.Mission) window.Mission.add('maze');
    setText('maze-best', App.SD[key] + '초');
    var starGot = mzStars.filter(function (x) { return x.got; }).length;
    setText('maze-msg', '🎉 탈출 성공! ' + mzEl + '초 · ⭐ ' + starGot + '/' + mzStars.length);
    Util.doConfetti();
    Util.beep('win');
    drawMaze();
    setTimeout(function () {
      App.earnReward('🌀', '미로 탈출 성공! ' + mzEl + '초! 🏆');
    }, 500);
  }

  function canvasPoint(e, cv) {
    var r = cv.getBoundingClientRect();
    var cx = (e.touches ? e.touches[0].clientX : e.clientX);
    var cy = (e.touches ? e.touches[0].clientY : e.clientY);
    return { x: (cx - r.left) / r.width * mzSize, y: (cy - r.top) / r.height * mzSize };
  }

  function bindMazeInput() {
    if (!mzCv) return;
    var move = function (e) {
      if (mzDone) return;
      e.preventDefault();
      mzTarget = canvasPoint(e, mzCv);
    };
    mzCv.ontouchstart = move;
    mzCv.ontouchmove = move;
    mzCv.ontouchend = function () { mzTarget = null; };
    mzCv.onmousedown = function (e) { mzTarget = canvasPoint(e, mzCv); };
    mzCv.onmousemove = function (e) { if (e.buttons) mzTarget = canvasPoint(e, mzCv); };
    mzCv.onmouseup = function () { mzTarget = null; };
    mzCv.onmouseleave = function () { mzTarget = null; };
  }

  document.addEventListener('keydown', function (e) {
    var scr = $id('maze');
    if (!scr || !scr.classList.contains('active') || mzDone) return;
    var step = 1;
    var d = null;
    if (e.key === 'ArrowUp') d = [0, -step];
    else if (e.key === 'ArrowDown') d = [0, step];
    else if (e.key === 'ArrowLeft') d = [-step, 0];
    else if (e.key === 'ArrowRight') d = [step, 0];
    if (!d) return;
    e.preventDefault();
    var nx = Math.floor(mzPlayer.x) + d[0] + 0.5;
    var ny = Math.floor(mzPlayer.y) + d[1] + 0.5;
    if (canStand(nx, ny)) { mzPlayer.x = nx; mzPlayer.y = ny; markTrail(); collectStars(); drawMaze(); checkGoal(); }
  });

  /* ══════════════════ 열기 ══════════════════ */

  function openMemory() {
    App.show('memory');
    if (App.SD.memDiff !== undefined && MEM_DIFFS[App.SD.memDiff]) memDiff = App.SD.memDiff;
    if (App.SD.memTheme !== undefined && MEM_THEMES[App.SD.memTheme]) memTheme = App.SD.memTheme;
    memPlaying = false;
    memDiffSel();
    var d = savedMemory();
    if (d) {
      App.Resume.ask({
        emoji: '🃏', title: '이어서 할까요?',
        summary: '기억력 카드 · ' + MEM_THEMES[d.theme || 0].name + ' · ' + MEM_DIFFS[d.diff || 0].label +
          ' · ' + (d.matched || 0) + '쌍 맞췄어요',
        onResume: function () { memRestore(d); },
        onNew: function () { App.Resume.clear('memory'); memDiffSel(); }
      });
    }
  }
  function openBalloon() {
    App.show('balloon');
    if (App.SD.balDiff && BAL_PARAMS[App.SD.balDiff]) balDiff = App.SD.balDiff;
    balloonInit();
  }
  function openDiff() {
    App.show('diff-game');
    dfPlaying = false;
    var d = savedDiff();
    if (d) {
      newScene(d); /* 뒤에 저장된 그림을 보여 주되 선택 전에는 타이머를 멈춘다 */
      dfClear();
      dfPlaying = false;
      var total = 3;
      DIFF_LEVELS.forEach(function (l) { if (l.id === d.level) total = l.count; });
      App.Resume.ask({
        emoji: '🔍', title: '이어서 할까요?',
        summary: '틀린그림찾기 · ' + DIFF_SCENES[dfSceneIdx].name + ' · ' + total + '개 중 ' + d.found.length + '개 찾았어요',
        onResume: function () {
          dfPlaying = true;
          dfTid = setInterval(function () { dfEl++; setText('df-tm', String(dfEl)); }, 1000);
        },
        onNew: function () { App.Resume.clear('diff'); newScene(); }
      });
    } else newScene();
  }
  function diffRestart() {
    if (dfPlaying && dfFoundSet.length && !dfDone) {
      App.Resume.confirmNew({
        emoji: '🔍', summary: '찾은 ' + dfFoundSet.length + '개가 사라지고 처음부터 찾아요.',
        onConfirm: function () { newScene(); }
      });
    } else newScene();
  }
  function openMaze() {
    App.show('maze');
    if (App.SD.mazeLevel !== undefined && MZ_SIZES[App.SD.mazeLevel]) mzLevel = App.SD.mazeLevel;
    mzStartScreen();
    var d = savedMaze();
    if (d) {
      mzLevel = d.level || 0;
      mzSize = d.size || MZ_SIZES[mzLevel];
      $id('maze-start-screen').style.display = 'none';
      $id('maze-game').style.display = 'flex';
      newMaze(d); /* 뒤에 저장된 미로를 보여 주되 선택 전에는 멈춰 둔다 */
      mzClear();
      mzPlaying = false;
      drawMaze();
      App.Resume.ask({
        emoji: '🌀', title: '이어서 할까요?',
        summary: '미로 탈출 · ' + d.size + '×' + d.size + ' · ' + (d.el || 0) + '초 동안 갔어요',
        onResume: function () {
          mzPlaying = true;
          mzTid = setInterval(function () { mzEl++; setText('maze-tm', String(mzEl)); }, 1000);
          loopMaze();
        },
        onNew: function () { App.Resume.clear('maze'); mzStartScreen(); }
      });
    }
  }

  window.Memory = {
    begin: memBegin, beginCur: memBeginCur, diffSel: memDiffSel, restart: memRestart,
    // 자체 점검용(화면에는 영향 없음)
    _qa: function () { return { pairs: memPairs, matched: memMatched, tries: memTries, cards: memCards.length, theme: memTheme, diff: memDiff }; }
  };
  window.Balloon = {
    begin: balloonBegin, stop: balloonStop,
    _qa: function () { return { score: balSc, miss: balMiss, combo: balCombo, left: balTimeLeft, live: balBubbles.length, diff: balDiff, missMax: balParam().missMax }; }
  };
  window.DiffGame = {
    newScene: newScene, hint: diffHint, restart: diffRestart, next: diffNext, tap: dfTap,
    _qa: function () { return { scene: dfScene().id, level: dfLevel, found: dfFoundSet.slice(), total: dfTotal(), hints: dfHints, wrong: dfWrong, spots: dfScene().spots.slice(0, dfTotal()) }; }
  };
  window.Maze = {
    begin: mazeBegin, newMaze: newMaze, diffSel: mzStartScreen, restart: mzRestart,
    leave: function () { mzClear(); mzTarget = null; },
    _qa: function () { return { size: mzSize, level: mzLevel, player: { x: mzPlayer.x, y: mzPlayer.y }, goal: { x: mzGoal.x, y: mzGoal.y }, done: mzDone, cell: mzCell, trail: mzTrail.length, stars: mzStars.length, starsGot: mzStars.filter(function (x) { return x.got; }).length }; },
    // 자체 점검용: 손가락 위치(칸 좌표)를 지정해 미끄러짐 이동을 확인한다
    _grid: function () { return mzGrid; },
    _drag: function (x, y) { mzTarget = { x: x, y: y }; },
    _release: function () { mzTarget = null; }
  };

  App.openMemory = openMemory;
  App.openBalloon = openBalloon;
  App.openDiff = openDiff;
  App.openMaze = openMaze;

  App.onLeave.push(memClear);
  App.onLeave.push(balloonStop);
  App.onLeave.push(dfClear);
  App.onLeave.push(function () { mzClear(); mzTarget = null; });
  App.Resume.onFlush(persistMemory);
  App.Resume.onFlush(persistDiff);
  App.Resume.onFlush(persistMaze);
})();
