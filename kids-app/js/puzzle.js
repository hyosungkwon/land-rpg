/* kids-app/js/puzzle.js — 🧩 퍼즐 (사진 30스테이지 + 보너스 그림책 일러스트 36종)
   조각을 끌어서(드래그) 또는 골라서 빈 칸에 놓는 놀이. 가까이 가면 칸이 반짝이며 붙는다.
   난이도 3단계: 쉬움(5~6살·큰 조각·흐린 미리보기) / 보통(7살) /
   도전(8~10살·작은 조각 최대 6×6·미리보기 끔·힌트 3번·점수 2배·조각 회전).
   보너스 그림(31~66)은 일러스트 36종. 옛 4종은 js/img-puzzle.js,
   나머지는 js/img-puzzle-<key>.js 를 그 그림을 고를 때만 불러온다. */
(function () {
  'use strict';

  var P_WORLDS = window.KD.P_WORLDS;
  var P_STAGES = window.KD.P_STAGES;
  var Util = window.Util;
  var App = window.App;

  var DIFFS = {
    easy:   { label: '쉬움', age: '5~6살',  delta: -1, ghost: true,  hints: 99, score: 10, desc: '큰 조각 · 흐린 그림 도움 · 보너스 그림 3×3(9조각)' },
    normal: { label: '보통', age: '7살',    delta: 0,  ghost: true,  hints: 99, score: 10, desc: '기본 조각 수 · 보너스 그림 4×4(16조각)' },
    hard:   { label: '도전', age: '8~10살', delta: 1,  ghost: false, hints: 3,  score: 20, desc: '작은 조각 · 미리보기 끔 · 힌트 3번 · 점수 2배 · 조각 회전 · 보너스 그림 6×6(36조각)' }
  };
  /* 보너스 그림책 일러스트 36종(31~66) — 잠금 없이 바로 고른다.
     31~34 옛 그림(img-puzzle.js), 35~66 그림별 파일(img-puzzle-<key>.js, 고를 때만 로드) */
  var EXTRA = [
    { n: 31, subject: '숲속 소풍', emoji: '🦊', imgKey: 'forest' },
    { n: 32, subject: '바닷속 성', emoji: '🐢', imgKey: 'sea' },
    { n: 33, subject: '우주 여행', emoji: '🚀', imgKey: 'space' },
    { n: 34, subject: '겨울 마을', emoji: '🐧', imgKey: 'winter' },
    { n: 35, subject: '기차 여행', emoji: '🚂', imgKey: 'train' },
    { n: 36, subject: '공룡 마을', emoji: '🦕', imgKey: 'dino' },
    { n: 37, subject: '마법 성', emoji: '🏰', imgKey: 'castle' },
    { n: 38, subject: '가을 숲', emoji: '🍂', imgKey: 'autumn' },
    { n: 39, subject: '동물원', emoji: '🦁', imgKey: 'zoo' },
    { n: 40, subject: '무지개 농장', emoji: '🐷', imgKey: 'farm' },
    { n: 41, subject: '놀이공원', emoji: '🎡', imgKey: 'fair' },
    { n: 42, subject: '봄꽃 정원', emoji: '🌸', imgKey: 'garden' },
    /* v20 추가 24종(43~66): 신규 생성 6종 + 틀린그림찾기 원본 크롭 18종.
       기존 31~42 뒤에 덧붙여 별·최고 기록(pStars 등 단계 번호 키) 호환 유지 */
    { n: 43, subject: '용 친구', emoji: '🐲', imgKey: 'dragon' },
    { n: 44, subject: '로봇 마을', emoji: '🤖', imgKey: 'robot' },
    { n: 45, subject: '인어 바다', emoji: '🧜', imgKey: 'mermaid' },
    { n: 46, subject: '열기구 여행', emoji: '🎈', imgKey: 'balloon' },
    { n: 47, subject: '해적선', emoji: '🏴‍☠️', imgKey: 'pirate' },
    { n: 48, subject: '펭귄 마을', emoji: '🐧', imgKey: 'penguin' },
    { n: 49, subject: '수족관', emoji: '🐠', imgKey: 'aquarium' },
    { n: 50, subject: '캠핑장', emoji: '🏕️', imgKey: 'camp' },
    { n: 51, subject: '빵집', emoji: '🧁', imgKey: 'bakery' },
    { n: 52, subject: '해변', emoji: '🏖️', imgKey: 'beach' },
    { n: 53, subject: '놀이터', emoji: '🛝', imgKey: 'playground' },
    { n: 54, subject: '아이 방', emoji: '🛏️', imgKey: 'kidsroom' },
    { n: 55, subject: '산', emoji: '🏔️', imgKey: 'mountain' },
    { n: 56, subject: '연못', emoji: '🦆', imgKey: 'pond' },
    { n: 57, subject: '과수원', emoji: '🍎', imgKey: 'orchard' },
    { n: 58, subject: '소방서', emoji: '🚒', imgKey: 'firehouse' },
    { n: 59, subject: '장난감 가게', emoji: '🧸', imgKey: 'toyshop' },
    { n: 60, subject: '아이스크림 가게', emoji: '🍦', imgKey: 'icecream' },
    { n: 61, subject: '공항', emoji: '✈️', imgKey: 'airport' },
    { n: 62, subject: '항구', emoji: '⛵', imgKey: 'harbor' },
    { n: 63, subject: '등대', emoji: '🗼', imgKey: 'lighthouse' },
    { n: 64, subject: '무지개 언덕', emoji: '🌈', imgKey: 'rainbow' },
    { n: 65, subject: '폭포', emoji: '💧', imgKey: 'waterfall' },
    { n: 66, subject: '서커스', emoji: '🎪', imgKey: 'circus' }
  ];
  var MAX_STAGE = 30 + EXTRA.length;
  var OLD_IMG_KEYS = { forest: 1, sea: 1, space: 1, winter: 1 };
  function stageOf(k) { return k <= 30 ? P_STAGES[k - 1] : EXTRA[k - 31]; }
  function diffOf() { return DIFFS[diff] || DIFFS.normal; }
  function gridFor(stage) {
    /* 보너스 그림은 난이도별 조각 수를 고정한다: 쉬움 3×3 · 보통 4×4 · 도전 6×6 */
    if (stage.imgKey) return diff === 'easy' ? 3 : diff === 'hard' ? 6 : 4;
    return Math.max(2, Math.min(6, stage.grid + diffOf().delta));
  }
  /* 난이도별 별/기록: pStarsDiff[단계][난이도], pBest[단계][난이도]={sec,err,sc}.
     옛 기록(pStars)은 난이도를 모르므로 보통 기록으로 이어서 보여 준다. */
  function starsFor(sn, d) {
    var SD = App.SD;
    var byDiff = SD.pStarsDiff && SD.pStarsDiff[sn] && SD.pStarsDiff[sn][d];
    if (byDiff) return byDiff;
    return d === 'normal' ? (SD.pStars && SD.pStars[sn]) || 0 : 0;
  }
  function bestFor(sn, d) {
    var SD = App.SD;
    return (SD.pBest && SD.pBest[sn] && SD.pBest[sn][d]) || null;
  }

  var curStage = 1, px = 80, sc = 0, el = 0, tid = null, sel = null, bd = [],
    hintUsed = false, big = null, errCnt = 0, n = 2, ghostOn = true;
  var pendingRestore = null, playing = false;
  var rot = [];            /* 도전: 조각별 회전(0~3, 90도 단위). 0이라야 제자리에 놓인다 */
  var hideUsed = true;     /* 맞춘 조각은 쟁반에서 숨겨 남은 조각을 찾기 쉽게 */
  var PRAISE = ['🎉 맞았어요!', '🌟 우와, 딱 맞아요!', '👏 잘했어요!', '✨ 반짝! 정답이에요!', '💪 멋져요, 계속해요!'];
  var diff = (App.SD.puzzleDiff && DIFFS[App.SD.puzzleDiff]) ? App.SD.puzzleDiff : 'normal';
  var hintLeft = 99;

  /* 난이도 선택 UI 스타일 (공통 style.css 를 건드리지 않고 주입) */
  (function injectStyle() {
    if (document.getElementById('puzzle-d-style')) return;
    var st = document.createElement('style');
    st.id = 'puzzle-d-style';
    st.textContent =
      '.p-diff-row{display:flex;gap:7px;justify-content:center;flex-wrap:wrap;margin:2px 0 4px;}' +
      '.p-diff-btn{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);' +
      'color:#fff;border-radius:14px;padding:8px 13px;font-size:.86rem;cursor:pointer;line-height:1.25;min-height:48px;}' +
      '.p-diff-btn small{display:block;font-size:.62rem;opacity:.75;}' +
      '.p-diff-btn.on{background:linear-gradient(135deg,#FFD93D,#FF9800);color:#5a3e00;border-color:#fff;}' +
      '.p-diff-desc{text-align:center;color:rgba(255,255,255,.65);font-size:.7rem;margin-bottom:6px;font-family:Jua,sans-serif;}' +
      '.p-stage-grid{font-size:.52rem;opacity:.75;}' +
      '.p-stage-btn{height:auto;min-height:64px;padding:5px 2px;}' +
      '.p-bonus-btn{width:78px;}' +
      '.p-stage-best{font-size:.52rem;opacity:.85;}' +
      '.p-bonus-sum{text-align:center;color:rgba(255,255,255,.7);font-size:.72rem;margin:-2px 0 8px;font-family:Jua,sans-serif;}' +
      '.ppiece{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}' +
      '.ppiece canvas{display:block;width:100%;height:100%;transition:transform .18s ease;pointer-events:none;}' +
      '.ppiece.p-used-hide{display:none;}' +
      '.pcell canvas{display:block;width:100%;height:100%;}' +
      '.pcell.p-snap{border:3px solid #FFD93D!important;background:rgba(255,217,61,.28);transform:scale(1.07);z-index:2;box-shadow:0 0 0 3px rgba(255,217,61,.45),0 6px 18px rgba(255,217,61,.5);}' +
      '.p-drag-clone{position:fixed;z-index:999;pointer-events:none;border-radius:9px;overflow:hidden;' +
      'border:3px solid #FFD93D;box-shadow:0 14px 34px rgba(0,0,0,.5);transform:translate(-50%,-58%) scale(1.1);}' +
      '.p-drag-clone canvas{display:block;width:100%;height:100%;}' +
      '.ppiece.p-drag-src{opacity:.25;}' +
      '#p-board.p-done{gap:0!important;animation:pWinGlow 1.1s ease-in-out 3;}' +
      '#p-board.p-done .pcell{border-color:transparent!important;border-radius:0;}' +
      '@keyframes pWinGlow{0%,100%{filter:brightness(1)}50%{filter:brightness(1.22) saturate(1.25)}}';
    document.head.appendChild(st);
  })();

  /* 그림 데이터는 고른 그림 것만 불러온다(옛 4종은 한 파일, 새 8종은 그림별 파일) */
  var imgLoading = {};
  function ensurePuzzleImg(key, cb) {
    if (window.PUZZLE_IMG && window.PUZZLE_IMG[key]) { cb(true); return; }
    var src = OLD_IMG_KEYS[key] ? 'js/img-puzzle.js' : 'js/img-puzzle-' + key + '.js';
    if (imgLoading[src]) { imgLoading[src].push(cb); return; }
    imgLoading[src] = [cb];
    var s = document.createElement('script');
    s.src = src;
    var done = function () {
      var q = imgLoading[src]; delete imgLoading[src];
      var ok = !!(window.PUZZLE_IMG && window.PUZZLE_IMG[key]);
      q.forEach(function (f) { f(ok); });
    };
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  }

  /* ── 💾 이어하기: 맞춘 조각·점수·시간을 자동 저장 ── */
  function placedCount() { return bd.filter(function (v) { return v !== -1; }).length; }
  function persistPuzzle() {
    if (!playing || placedCount() === 0) return;
    App.Resume.save('puzzle', {
      stage: curStage, bd: bd, sc: sc, err: errCnt, el: el, hintUsed: hintUsed,
      diff: diff, hintLeft: hintLeft, ghostOn: ghostOn, rot: rot, hideUsed: hideUsed
    });
  }
  function savedPuzzle() {
    var d = App.Resume.get('puzzle');
    if (!d || !Array.isArray(d.bd) || !d.bd.some(function (v) { return v !== -1; })) return null;
    return d;
  }

  function $id(x) { return document.getElementById(x); }
  function setText(x, v) { var e = $id(x); if (e) e.textContent = v; }

  function clearTimer() { clearInterval(tid); tid = null; }

  function showMap() {
    persistPuzzle();
    clearTimer();
    playing = false;
    $id('p-stage-map').style.display = 'flex';
    $id('p-loading').style.display = 'none';
    $id('p-game').style.display = 'none';
    buildMap();
  }

  function setDiff(d) {
    if (!DIFFS[d]) return;
    diff = d;
    App.SD.puzzleDiff = d;
    App.writeSave();
    buildMap();
  }

  function diffRow() {
    var wrap = document.createElement('div');
    var row = document.createElement('div');
    row.className = 'p-diff-row';
    Object.keys(DIFFS).forEach(function (key) {
      var d = DIFFS[key];
      var b = document.createElement('button');
      b.className = 'p-diff-btn' + (key === diff ? ' on' : '');
      b.innerHTML = (key === 'easy' ? '🌿 ' : key === 'normal' ? '🌊 ' : '🔥 ') + d.label +
        '<small>' + d.age + '</small>';
      b.onclick = function () { setDiff(key); };
      row.appendChild(b);
    });
    wrap.appendChild(row);
    var desc = document.createElement('div');
    desc.className = 'p-diff-desc';
    desc.textContent = diffOf().label + ' · ' + diffOf().desc;
    wrap.appendChild(desc);
    return wrap;
  }

  function buildMap() {
    var SD = App.SD;
    if (!SD.pCleared) SD.pCleared = {};
    if (!SD.pStars) SD.pStars = {};
    var map = $id('p-stage-map');
    map.innerHTML = '';
    setText('p-stage-title', '🧩 퍼즐');
    map.appendChild(diffRow());
    P_WORLDS.forEach(function (world) {
      var wl = document.createElement('div');
      wl.className = 'p-world-label';
      wl.style.color = world.color;
      wl.textContent = world.name;
      map.appendChild(wl);
      var row = document.createElement('div');
      row.className = 'p-stage-row';
      world.stages.forEach(function (stage, si) {
        var sn = stage.n;
        var cleared = SD.pCleared[sn];
        var unlocked = sn === 1 || SD.pCleared[sn - 1];
        var st = starsFor(sn, diff);
        var best = bestFor(sn, diff);
        var btn = document.createElement('button');
        btn.className = 'p-stage-btn ' + (cleared ? 'cleared' : unlocked ? 'available' : 'locked');
        if (!unlocked) {
          btn.innerHTML = '<span class="p-stage-lock">🔒</span><span class="p-stage-num">' + sn + '</span>';
          btn.disabled = true;
        } else {
          var ss = st ? Util.stars(st) : '';
          var g = gridFor(stage);
          btn.innerHTML = '<span class="p-stage-icon">' + stage.emoji + '</span><span class="p-stage-num">' + sn + '단계</span><span class="p-stage-grid">' + g + '×' + g + '</span><span class="p-stage-stars">' + ss + '</span>' +
            (best ? '<span class="p-stage-best">⏱' + best.sec + '초</span>' : '');
          btn.onclick = function () { selectStage(sn); };
        }
        row.appendChild(btn);
        if (si < world.stages.length - 1) {
          var c = document.createElement('div');
          c.style.cssText = 'width:16px;height:2px;background:rgba(255,255,255,.12);align-self:center;';
          row.appendChild(c);
        }
      });
      map.appendChild(row);
    });
    /* 🎁 보너스 그림: 잠금 없이 바로 고르는 그림책 일러스트 36종 */
    var bl = document.createElement('div');
    bl.className = 'p-world-label';
    bl.style.color = '#FFD93D';
    bl.textContent = '🎁 보너스 그림책 ' + EXTRA.length + '종';
    map.appendChild(bl);
    var doneCnt = 0, starCnt = 0;
    EXTRA.forEach(function (stage) {
      var st = starsFor(stage.n, diff);
      if (st) { doneCnt++; starCnt += st; }
    });
    var sum = document.createElement('div');
    sum.className = 'p-bonus-sum';
    sum.textContent = diffOf().label + ' 완성 ' + doneCnt + '/' + EXTRA.length + '종 · ⭐ ' + starCnt + '개' +
      (doneCnt === EXTRA.length ? ' · 전부 완성했어요! 🏆' : ' · 그림을 골라 맞춰요!');
    map.appendChild(sum);
    var brow = document.createElement('div');
    brow.className = 'p-stage-row';
    EXTRA.forEach(function (stage) {
      var sn = stage.n;
      var st = starsFor(sn, diff);
      var best = bestFor(sn, diff);
      var g = gridFor(stage);
      var btn = document.createElement('button');
      btn.className = 'p-stage-btn p-bonus-btn ' + (st ? 'cleared' : 'available');
      btn.innerHTML = '<span class="p-stage-icon">' + stage.emoji + '</span><span class="p-stage-num">' +
        stage.subject + '</span><span class="p-stage-grid">' + g + '×' + g + ' · ' + (g * g) + '조각</span><span class="p-stage-stars">' +
        (st ? Util.stars(st) : '☆☆☆') + '</span>' +
        (best ? '<span class="p-stage-best">⏱ 최고 ' + best.sec + '초</span>' : '');
      btn.onclick = function () { selectStage(sn); };
      brow.appendChild(btn);
    });
    map.appendChild(brow);
  }

  /* v3: 격자선을 굽지 않은 원본만 캐시한다(난이도마다 조각 수가 달라서) */
  function cacheKey(k) { return 'pimg_v3_' + k; }

  function selectStage(k, opts) {
    opts = opts || {};
    var d = savedPuzzle();
    if (d && !opts.force) {
      if (d.stage === k) { pendingRestore = d; }
      else {
        App.Resume.confirmNew({
          emoji: '🧩',
          summary: '저장된 퍼즐(' + d.stage + '단계, ' + d.bd.filter(function (v) { return v !== -1; }).length + '조각 맞춤)이 사라져요.',
          onConfirm: function () { App.Resume.clear('puzzle'); selectStage(k, { force: true }); }
        });
        return;
      }
    }
    if (!pendingRestore) App.Resume.clear('puzzle');
    /* 이어하기는 저장 당시 난이도 그대로 복원한다(조각 수가 맞아야 함) */
    if (pendingRestore && pendingRestore.diff && DIFFS[pendingRestore.diff]) {
      diff = pendingRestore.diff;
      App.SD.puzzleDiff = diff;
    }
    curStage = k;
    var stage = stageOf(k);
    n = gridFor(stage);
    if (pendingRestore && pendingRestore.bd.length !== n * n) {
      /* 예전 세이브처럼 조각 수가 안 맞으면 낡은 이어하기를 버리고 새로 시작 */
      pendingRestore = null;
      App.Resume.clear('puzzle');
    }
    ghostOn = diffOf().ghost;
    var T = Math.min(window.innerWidth, 420) - 32;
    $id('p-stage-map').style.display = 'none';
    $id('p-loading').style.display = 'flex';
    $id('p-game').style.display = 'none';
    $id('p-loading-sub').textContent = stage.subject + ' 이미지 불러오는 중...';
    var done = function () {
      $id('p-loading').style.display = 'none';
      $id('p-game').style.display = 'flex';
      setText('p-stage-title', (k <= 30 ? '스테이지 ' + k : '보너스') + ' — ' + stage.subject +
        ' · ' + diffOf().label + ' ' + n + '×' + n);
      startGame();
    };
    if (stage.imgKey) {
      ensurePuzzleImg(stage.imgKey, function (ok) {
        var uri = ok && window.PUZZLE_IMG[stage.imgKey];
        if (!uri) { drawFallback(stage, T); done(); return; }
        loadFromURL(uri, T, k).then(function (loaded) {
          if (!loaded) drawFallback(stage, T);
          done();
        }, function () { drawFallback(stage, T); done(); });
      });
      return;
    }
    var cached = null;
    try { cached = localStorage.getItem(cacheKey(k)); } catch (e) {}
    if (cached) {
      loadFromCache(cached, T).then(done, done);
    } else {
      loadFromURL(stage.img, T, k).then(function (ok) {
        if (!ok) drawFallback(stage, T);
        done();
      }, function () { drawFallback(stage, T); done(); });
    }
  }

  function loadFromURL(url, T, k) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      var timer = setTimeout(function () { resolve(false); }, 8000);
      img.onload = function () {
        clearTimeout(timer);
        big = document.createElement('canvas');
        big.width = T; big.height = T;
        var ctx = big.getContext('2d');
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        var ox = (img.naturalWidth - s) / 2, oy = (img.naturalHeight - s) / 2;
        ctx.drawImage(img, ox, oy, s, s, 0, 0, T, T);
        /* 격자선은 캐시에 굽지 않는다 — 난이도마다 조각 수가 다르다.
           보너스 그림(data URI)은 이미 로컬이라 캐시하지 않는다. */
        if (url.indexOf('data:') !== 0) {
          try { localStorage.setItem(cacheKey(k), big.toDataURL('image/jpeg', 0.85)); } catch (e) {}
        }
        resolve(true);
      };
      img.onerror = function () { clearTimeout(timer); resolve(false); };
      img.src = url;
    });
  }

  function loadFromCache(base64, T) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        big = document.createElement('canvas');
        big.width = T; big.height = T;
        var ctx = big.getContext('2d');
        ctx.drawImage(img, 0, 0, T, T);
        resolve();
      };
      img.onerror = resolve;
      img.src = base64;
    });
  }

  function drawFallback(stage, T) {
    big = document.createElement('canvas');
    big.width = T; big.height = T;
    var ctx = big.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, T, T);
    var cols = [['#ffe8cc', '#ffd0a0'], ['#d4f1d4', '#a8e4a8'], ['#e8eaf6', '#c5cae9'], ['#fce4ec', '#f8bbd0'], ['#e0f7fa', '#b2ebf2'], ['#fff9c4', '#fff176']];
    var pair = cols[stage.n % cols.length];
    g.addColorStop(0, pair[0]); g.addColorStop(1, pair[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, T, T);
    ctx.font = (T * 0.58) + 'px serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(stage.emoji, T / 2, T * 0.48);
    ctx.font = 'bold ' + (T * 0.07) + 'px Jua,sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillText(stage.subject, T / 2, T * 0.84);
    /* 격자선은 굽지 않는다 — 칸 테두리가 격자를 보여 주고, 완성하면 그림이 한 장으로 이어진다 */
  }

  function startGame() {
    hintUsed = false; sel = null; sc = 0; el = 0; errCnt = 0;
    hintLeft = diffOf().hints;
    clearTimer();
    ['p-tm', 'p-sc', 'p-err'].forEach(function (id) { setText(id, '0'); });
    tid = setInterval(function () { el++; setText('p-tm', String(el)); }, 1000);
    var vw = Math.min(window.innerWidth, 440), vh = window.innerHeight;
    /* 보드 + 조각 쟁반까지 한 화면에 들어가게 조각 크기를 줄여 맞춘다 */
    var boardAreaW = vw - 80 - 32;
    px = Math.min(Math.floor(boardAreaW / n), 92);
    function totalH(p) {
      var perRow = Math.max(1, Math.floor((vw - 34) / (p + 4)));
      var trayRows = Math.ceil(n * n / perRow);
      return 48 + (n * p + (n - 1) * 4 + 17) + 24 + (trayRows * (p + 4) + 17) + 44 + 20;
    }
    while (px > 30 && totalH(px) > vh) px -= 2;
    px = Math.max(30, px);
    var ghostBtn = $id('p-ghost-btn');
    if (ghostBtn) ghostBtn.textContent = ghostOn ? '👀미리보기 끄기' : '👀미리보기 켜기';
    var prevSz = Math.min(px * 1.1, 64);
    var pv = $id('p-prev-canvas');
    if (pv) {
      pv.width = prevSz; pv.height = prevSz;
      pv.style.width = prevSz + 'px'; pv.style.height = prevSz + 'px';
      pv.getContext('2d').drawImage(big, 0, 0, prevSz, prevSz);
    }
    var boardEl = $id('p-board');
    if (boardEl) boardEl.classList.remove('p-done');
    ensureExtraButtons();
    var restoring = pendingRestore && pendingRestore.stage === curStage &&
      pendingRestore.bd.length === n * n;
    /* 도전: 조각을 무작위 방향으로 돌려 둔다(이어하기면 저장된 방향 그대로) */
    rot = [];
    for (var ri = 0; ri < n * n; ri++) {
      rot.push(restoring && Array.isArray(pendingRestore.rot) && typeof pendingRestore.rot[ri] === 'number'
        ? ((pendingRestore.rot[ri] % 4) + 4) % 4
        : diff === 'hard' ? Math.floor(Math.random() * 4) : 0);
    }
    if (restoring && typeof pendingRestore.hideUsed === 'boolean') hideUsed = pendingRestore.hideUsed;
    syncExtraButtons();
    if (restoring && typeof pendingRestore.ghostOn === 'boolean') {
      ghostOn = pendingRestore.ghostOn;
      if (ghostBtn) ghostBtn.textContent = ghostOn ? '👀미리보기 끄기' : '👀미리보기 켜기';
    }
    mkBoard();
    mkTray();
    playing = true;
    if (restoring) {
      var d = pendingRestore;
      sc = d.sc || 0; errCnt = d.err || 0; el = d.el || 0; hintUsed = !!d.hintUsed;
      if (typeof d.hintLeft === 'number') hintLeft = d.hintLeft;
      setText('p-sc', String(sc)); setText('p-err', String(errCnt)); setText('p-tm', String(el));
      d.bd.forEach(function (pid, idx) { if (pid === idx) placeOn(idx, pid); });
      guide('💾 이어서 해요! ' + placedCount() + '/' + (n * n) + '조각 맞춘 곳부터예요.');
    } else {
      guide(diffOf().label + ' ' + n + '×' + n + ' · 조각을 끌어다 놓거나, 골라서 칸을 탭해요!' +
        (diff === 'hard' ? ' 조각을 다시 탭하면 돌아가요 🔄' : '') +
        (ghostOn ? '' : ' 미리보기 없이 도전! 💪'));
    }
    pendingRestore = null;
  }

  /* 쟁반 도구 버튼(돌리기·순서대로·쓴 조각 숨기기)은 공통 화면 파일을 건드리지 않고
     기존 버튼 줄(미리보기 버튼의 부모)에 끼워 넣는다. */
  function ensureExtraButtons() {
    var ghostBtn = $id('p-ghost-btn');
    if (!ghostBtn || !ghostBtn.parentNode || $id('p-sort-btn')) return;
    var row = ghostBtn.parentNode;
    function mk(id, label, fn) {
      var b = document.createElement('button');
      b.id = id;
      b.className = 'gbtn';
      b.style.cssText = 'background:rgba(255,255,255,.12);padding:7px 11px;font-size:.78rem;';
      b.textContent = label;
      b.onclick = fn;
      row.appendChild(b);
      return b;
    }
    mk('p-rot-btn', '🔄돌리기', rotateSel);
    mk('p-sort-btn', '↕순서대로', sortTray);
    mk('p-used-btn', '🧹쓴 조각 숨기기', toggleUsed);
  }
  function syncExtraButtons() {
    var rb = $id('p-rot-btn');
    if (rb) rb.style.display = diff === 'hard' ? '' : 'none';
    var ub = $id('p-used-btn');
    if (ub) ub.textContent = hideUsed ? '👀쓴 조각 보기' : '🧹쓴 조각 숨기기';
  }
  function rotateSel() {
    if (!playing) return;
    if (sel === null) { guide('🔄 먼저 돌릴 조각을 골라 주세요!'); return; }
    rotatePiece(sel);
  }
  function rotatePiece(pid) {
    rot[pid] = ((rot[pid] || 0) + 1) % 4;
    applyRot(pid);
    Util.beep('combo');
    guide('🔄 빙글! 방향이 맞으면 제자리에 놓여요.');
    persistPuzzle();
  }
  function applyRot(pid) {
    var pe = $id('ppiece-' + pid);
    if (!pe) return;
    var cv = pe.querySelector('canvas');
    if (cv) cv.style.transform = 'rotate(' + ((rot[pid] || 0) * 90) + 'deg)';
  }
  function sortTray() {
    var t = $id('p-tray');
    var kids = Array.prototype.slice.call(t.children);
    kids.sort(function (a, b) {
      return Number(a.id.replace('ppiece-', '')) - Number(b.id.replace('ppiece-', ''));
    });
    kids.forEach(function (k) { t.appendChild(k); });
    guide('↕ 위쪽 조각부터 순서대로 놓았어요. 남은 조각을 찾기 쉬워요!');
  }
  function toggleUsed() {
    hideUsed = !hideUsed;
    var used = document.querySelectorAll('#p-tray .ppiece.used');
    for (var i = 0; i < used.length; i++) used[i].classList.toggle('p-used-hide', hideUsed);
    syncExtraButtons();
    guide(hideUsed ? '🧹 맞춘 조각을 숨겼어요. 남은 조각만 보여요!' : '👀 맞춘 조각도 같이 보여요.');
    persistPuzzle();
  }

  function slice(pid) {
    var r = Math.floor(pid / n), c = pid % n;
    var pc = document.createElement('canvas');
    pc.width = px; pc.height = px;
    var srcSz = big.width / n;
    pc.getContext('2d').drawImage(big, c * srcSz, r * srcSz, srcSz, srcSz, 0, 0, px, px);
    return pc;
  }

  function mkBoard() {
    var e = $id('p-board');
    e.style.gridTemplateColumns = 'repeat(' + n + ',' + px + 'px)';
    e.innerHTML = '';
    bd = new Array(n * n).fill(-1);
    for (var i = 0; i < n * n; i++) {
      var c = document.createElement('div');
      c.className = 'pcell';
      c.id = 'pcell-' + i;
      c.style.width = px + 'px';
      c.style.height = px + 'px';
      if (ghostOn && big) {
        var gh = slice(i);
        gh.className = 'p-ghost';
        c.appendChild(gh);
      }
      c.onclick = (function (k) { return function () { tapCell(k); }; })(i);
      e.appendChild(c);
    }
  }

  function mkTray() {
    var e = $id('p-tray');
    e.innerHTML = '';
    sel = null;
    var ids = [];
    for (var i = 0; i < n * n; i++) ids.push(i);
    Util.shuffle(ids).forEach(function (pid) {
      var p = document.createElement('div');
      p.className = 'ppiece';
      p.id = 'ppiece-' + pid;
      p.style.width = px + 'px';
      p.style.height = px + 'px';
      p.appendChild(slice(pid));
      attachDrag(p, pid);
      e.appendChild(p);
      applyRot(pid);
    });
  }

  function tapPiece(pid) {
    var e = $id('ppiece-' + pid);
    if (!e || e.classList.contains('used')) return;
    if (sel === pid) {
      if (diff === 'hard') { rotatePiece(pid); return; }
      e.classList.remove('sel'); sel = null; clrHL();
      guide('조각을 골라 주세요!');
      return;
    }
    clrSel();
    e.classList.add('sel');
    sel = pid;
    hlCells();
    guide(diff === 'hard'
      ? '✅ 선택! 빈 칸을 탭하거나 끌어다 놓아요. 다시 탭하면 돌아가요 🔄'
      : '✅ 선택! 빈 칸을 탭하거나 끌어다 놓아요!');
  }

  function tapCell(idx) {
    if (sel === null) { flash('pcell-' + idx, 'wf'); guide('👆 먼저 조각을 골라 주세요!'); return; }
    tryPlace(sel, idx);
  }

  function tryPlace(pid, idx) {
    if (!playing || pid === null || pid === undefined) return false;
    if (bd[idx] !== -1) { flash('pcell-' + idx, 'wf'); guide('이미 채워진 칸이에요!'); return false; }
    if (pid === idx && (rot[pid] || 0) % 4 !== 0) {
      /* 자리는 맞고 방향만 틀린 경우 — 벌점 없이 돌리라고 알려 준다 */
      flash('pcell-' + idx, 'wf');
      Util.beep('ng');
      guide('🧭 자리는 맞아요! 조각을 탭해서 방향을 돌려 봐요 🔄');
      return false;
    }
    if (pid === idx) {
      placeOn(idx, pid);
      flash('pcell-' + idx, 'cf');
      sparkleCell(idx);
      sc += hintUsed ? Math.round(diffOf().score / 2) : diffOf().score;
      setText('p-sc', String(sc));
      Util.beep(placedCount() % 5 === 0 ? 'combo' : 'ok');
      clrSel(); clrHL();
      var left = n * n - placedCount();
      guide(left === 0 ? '🎉 마지막 조각까지 완성!'
        : left === 1 ? '🌟 딱 한 조각 남았어요!'
        : PRAISE[Math.floor(Math.random() * PRAISE.length)] + ' ' + placedCount() + '/' + (n * n) + '조각');
      persistPuzzle();
      chkWin();
      return true;
    }
    flash('pcell-' + idx, 'wf');
    errCnt++;
    setText('p-err', String(errCnt));
    sc = Math.max(0, sc - 2);
    setText('p-sc', String(sc));
    Util.beep('ng');
    guide(errCnt < 3 ? '❌ 앗, 여기가 아니에요. 다시 볼까요?' : '❌ 괜찮아요, 천천히 해봐요!');
    persistPuzzle();
    return false;
  }

  /* ── 🖐 드래그: 조각을 끌어다 놓기. 빈 칸 가까이 가면 칸이 반짝이며 붙을 자리를 알려 준다.
     짧게 탭하면 기존처럼 선택(도전에서는 다시 탭 = 회전). ── */
  function attachDrag(el, pid) {
    el.addEventListener('pointerdown', function (ev) {
      if (!playing || el.classList.contains('used')) return;
      ev.preventDefault();
      var startX = ev.clientX, startY = ev.clientY;
      var dragging = false, clone = null, snapIdx = -1;
      try { el.setPointerCapture(ev.pointerId); } catch (e) {}
      function nearestCell(x, y) {
        var best = -1, bestD = px * 0.85;
        for (var i = 0; i < n * n; i++) {
          if (bd[i] !== -1) continue;
          var ce = $id('pcell-' + i);
          if (!ce) continue;
          var r = ce.getBoundingClientRect();
          var d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
          if (d < bestD) { bestD = d; best = i; }
        }
        return best;
      }
      function setSnap(idx) {
        if (snapIdx === idx) return;
        if (snapIdx >= 0) { var o = $id('pcell-' + snapIdx); if (o) o.classList.remove('p-snap'); }
        snapIdx = idx;
        if (snapIdx >= 0) { var c = $id('pcell-' + snapIdx); if (c) c.classList.add('p-snap'); }
      }
      function move(e2) {
        if (!dragging) {
          if (Math.hypot(e2.clientX - startX, e2.clientY - startY) < 8) return;
          dragging = true;
          clone = document.createElement('div');
          clone.className = 'p-drag-clone';
          clone.style.width = px + 'px';
          clone.style.height = px + 'px';
          var cv = slice(pid);
          cv.style.transform = 'rotate(' + ((rot[pid] || 0) * 90) + 'deg)';
          clone.appendChild(cv);
          document.body.appendChild(clone);
          el.classList.add('p-drag-src');
          if (sel !== pid) tapPiece(pid);
        }
        clone.style.left = e2.clientX + 'px';
        clone.style.top = e2.clientY + 'px';
        setSnap(nearestCell(e2.clientX, e2.clientY - px * 0.08));
      }
      function up(e2) {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        var target = snapIdx;
        setSnap(-1);
        if (clone) clone.remove();
        el.classList.remove('p-drag-src');
        if (!dragging) { tapPiece(pid); return; }
        if (target >= 0) tryPlace(pid, target);
        else guide('조각을 빈 칸 가까이 끌어다 놓으면 붙어요! 🧩');
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }

  function placeOn(idx, pid) {
    bd[idx] = pid;
    var ce = $id('pcell-' + idx), pe = $id('ppiece-' + pid);
    ce.innerHTML = '';
    ce.className = 'pcell filled';
    ce.appendChild(slice(pid));
    pe.classList.add('used');
    if (hideUsed) pe.classList.add('p-used-hide');
    sel = null;
  }

  function sparkleCell(idx) {
    var ce = $id('pcell-' + idx);
    if (!ce) return;
    ce.classList.add('p-pop');
    setTimeout(function () { ce.classList.remove('p-pop'); }, 420);
    var board = $id('p-board');
    for (var i = 0; i < 6; i++) {
      var sp = document.createElement('span');
      sp.className = 'p-spark';
      sp.textContent = ['⭐', '✨', '💫'][i % 3];
      var ang = Math.random() * Math.PI * 2;
      sp.style.cssText = 'left:' + (ce.offsetLeft + ce.offsetWidth / 2) + 'px;top:' +
        (ce.offsetTop + ce.offsetHeight / 2) + 'px;--dx:' + Math.cos(ang) * 38 + 'px;--dy:' +
        (Math.sin(ang) * 32 - 16) + 'px;';
      board.appendChild(sp);
      (function (node) { setTimeout(function () { node.remove(); }, 750); })(sp);
    }
  }
  function toggleGhost() {
    ghostOn = !ghostOn;
    var btn = $id('p-ghost-btn');
    if (btn) btn.textContent = ghostOn ? '👀미리보기 끄기' : '👀미리보기 켜기';
    /* 맞춘 조각은 그대로 두고 빈 칸 미리보기만 다시 그린다 */
    for (var i = 0; i < n * n; i++) {
      if (bd[i] !== -1) continue;
      var ce = $id('pcell-' + i);
      if (!ce) continue;
      ce.innerHTML = '';
      if (ghostOn && big) {
        var gh = slice(i);
        gh.className = 'p-ghost';
        ce.appendChild(gh);
      }
    }
    guide(ghostOn ? '👀 흐린 그림을 보고 맞춰요!' : '💪 미리보기 없이 도전!');
    persistPuzzle();
  }

  function chkWin() {
    for (var i = 0; i < n * n; i++) if (bd[i] !== i) return;
    clearTimer();
    playing = false;
    App.Resume.clear('puzzle');
    var SD = App.SD;
    if (!SD.pCleared) SD.pCleared = {};
    if (!SD.pStars) SD.pStars = {};
    if (!SD.pTotalSc) SD.pTotalSc = 0;
    SD.pCleared[curStage] = true;
    /* 도전은 힌트를 아낄수록 별이 많다 */
    var st = diff === 'hard'
      ? (errCnt === 0 && !hintUsed ? 3 : errCnt <= 4 ? 2 : 1)
      : (errCnt === 0 ? 3 : errCnt <= 3 ? 2 : 1);
    if ((SD.pStars[curStage] || 0) < st) SD.pStars[curStage] = st;
    /* 난이도별 별·최고 기록(빠른 시간) */
    if (!SD.pStarsDiff) SD.pStarsDiff = {};
    if (!SD.pStarsDiff[curStage]) SD.pStarsDiff[curStage] = {};
    if ((SD.pStarsDiff[curStage][diff] || 0) < st) SD.pStarsDiff[curStage][diff] = st;
    if (!SD.pBest) SD.pBest = {};
    if (!SD.pBest[curStage]) SD.pBest[curStage] = {};
    var prevBest = SD.pBest[curStage][diff];
    if (!prevBest || el < prevBest.sec) SD.pBest[curStage][diff] = { sec: el, err: errCnt, sc: sc };
    SD.pTotalSc += sc;
    SD.puzzleDone = (SD.puzzleDone || 0) + 1;
    App.writeSave();
    App.checkAch();
    if (window.Mission) window.Mission.add('puzzle');

    /* 완성 연출: 격자가 사라져 그림 한 장이 되고, 전체가 반짝인 뒤 축하 창이 뜬다 */
    var boardEl = $id('p-board');
    if (boardEl) {
      boardEl.classList.add('p-done');
      for (var wi = 0; wi < n * n; wi++) sparkleCell(wi);
    }
    guide('🎉 완성! 그림 전체가 반짝반짝해요 ✨');
    setTimeout(function () {
      Util.doConfetti();
      Util.beep('win');
      setText('ov-e', '🎉');
      setText('ov-s', Util.stars(st));
      var stageName = curStage <= 30 ? '스테이지 ' + curStage : stageOf(curStage).subject;
      setText('ov-t', stageName + ' 완성!');
      setText('ov-m', diffOf().label + ' ' + n + '×' + n + ' · ' + el + '초 · 오류' + errCnt + '회 · ' + sc + '점');
      var btns = $id('ov-btns');
      btns.innerHTML = '';
      if (curStage < MAX_STAGE) {
        var b1 = document.createElement('button');
        b1.className = 'gbtn gg';
        b1.textContent = '다음 ▶';
        b1.onclick = function () { App.closeOverlay(); selectStage(curStage + 1); };
        btns.appendChild(b1);
      }
      var b2 = document.createElement('button');
      b2.className = 'gbtn go';
      b2.textContent = '다시 🔄';
      b2.onclick = function () { App.closeOverlay(); selectStage(curStage); };
      btns.appendChild(b2);
      var b3 = document.createElement('button');
      b3.className = 'gbtn gb';
      b3.textContent = '맵 🗺';
      b3.onclick = function () { App.closeOverlay(); showMap(); };
      btns.appendChild(b3);
      $id('overlay').classList.add('show');
      setTimeout(function () {
        App.earnReward('🧩', stageName + ' 완성! (' + diffOf().label + ') ' + Util.stars(st));
      }, 300);
    }, 1000);
  }

  function shuffleTray() {
    var t = $id('p-tray');
    var kids = Array.prototype.slice.call(t.children).filter(function (p) { return !p.classList.contains('used'); });
    Util.shuffle(kids).forEach(function (p) { t.appendChild(p); });
    clrSel();
    guide('섞었어요!');
  }

  function hint() {
    if (!playing) return;
    if (hintLeft <= 0) {
      guide('💡 힌트를 다 썼어요! 완성 그림을 보고 찾아봐요 💪');
      Util.beep('ng');
      return;
    }
    hintLeft--;
    hintUsed = true;
    persistPuzzle();
    for (var i = 0; i < n * n; i++) {
      if (bd[i] === -1) {
        var pe = $id('ppiece-' + i);
        if (pe && !pe.classList.contains('used')) {
          var on = true, cnt = 0;
          var t = setInterval(function () {
            pe.style.outline = on ? '3px solid #FFD93D' : 'none';
            on = !on; cnt++;
            if (cnt > 9) { clearInterval(t); pe.style.outline = ''; }
          }, 160);
          if (diff === 'hard' && (rot[i] || 0) % 4 !== 0) { rot[i] = 0; applyRot(i); }
          guide('💡 노란 테두리 조각이 힌트!' +
            (diff === 'hard' ? ' 방향도 맞춰 뒀어요.' : '') +
            (diffOf().hints < 99 ? ' (힌트 ' + hintLeft + '번 남음)' : ''));
        }
        break;
      }
    }
  }

  function guide(t) { setText('p-guide', t); }

  function clrSel() {
    if (sel !== null) {
      var e = $id('ppiece-' + sel);
      if (e) e.classList.remove('sel');
      sel = null;
    }
    clrHL();
  }
  function hlCells() {
    for (var i = 0; i < n * n; i++) {
      if (bd[i] === -1) {
        var e = $id('pcell-' + i);
        if (e) e.classList.add('hl');
      }
    }
  }
  function clrHL() {
    var els = document.querySelectorAll('.pcell.hl');
    for (var i = 0; i < els.length; i++) els[i].classList.remove('hl');
  }
  function flash(id, cls) {
    var e = $id(id);
    if (!e) return;
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
    setTimeout(function () { e.classList.remove(cls); }, 400);
  }

  function open() {
    App.show('puzzle');
    if (!App.SD.pCleared) App.SD.pCleared = {};
    var cur = 1;
    for (var i = 1; i <= 30; i++) if (App.SD.pCleared[i]) cur = Math.min(i + 1, 30);
    curStage = cur;
    clearTimer();
    playing = false;
    showMap();
    var d = savedPuzzle();
    if (d) {
      var stage = stageOf(d.stage);
      App.Resume.ask({
        emoji: '🧩', title: '이어서 할까요?',
        summary: '퍼즐 ' + (d.stage <= 30 ? d.stage + '단계' : '보너스') +
          (stage ? ' · ' + stage.subject : '') +
          (d.diff && DIFFS[d.diff] ? ' · ' + DIFFS[d.diff].label : '') + ' · ' +
          d.bd.filter(function (v) { return v !== -1; }).length + '/' + d.bd.length + '조각 맞췄어요',
        onResume: function () { selectStage(d.stage); },
        onNew: function () { App.Resume.clear('puzzle'); showMap(); }
      });
    }
  }
  function restart() {
    if (playing && placedCount() > 0) {
      App.Resume.confirmNew({
        emoji: '🧩', summary: '지금 맞춘 조각이 사라지고 이 단계를 처음부터 해요.',
        onConfirm: function () { App.Resume.clear('puzzle'); selectStage(curStage, { force: true }); }
      });
    } else { App.Resume.clear('puzzle'); selectStage(curStage, { force: true }); }
  }

  window.Puzzle = { open: open, showMap: showMap, hint: hint, shuffleTray: shuffleTray, restart: restart, toggleGhost: toggleGhost,
    setDiff: setDiff, sortTray: sortTray, toggleUsed: toggleUsed, rotateSel: rotateSel,
    _qa: function () {
      return { stage: curStage, placed: placedCount(), sc: sc, err: errCnt, playing: playing,
        diff: diff, n: n, px: px, hintLeft: hintLeft, ghostOn: ghostOn,
        rot: rot.slice(), hideUsed: hideUsed, extra: EXTRA.length, maxStage: MAX_STAGE,
        stars: starsFor(curStage, diff), best: bestFor(curStage, diff) };
    },
    _tryPlace: tryPlace, _tapPiece: tapPiece, _rotate: rotatePiece,
    _select: selectStage };
  App.openPuzzle = open;
  App.onLeave.push(clearTimer);
  App.Resume.onFlush(persistPuzzle);
})();
