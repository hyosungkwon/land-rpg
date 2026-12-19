/* kids-app/js/fishing.js — 🎣 낚시 게임 (물고기 20종·낚싯대 5단계·도감)
   배경·물고기 스프라이트는 생성 일러스트(js/img-fishing.js)를 필요할 때 불러온다.
   난이도 3단계: 쉬움(5~6살·느림·낚아채기 여유·쓰레기 없음) / 보통(7살) /
   도전(8~10살·빠름·짧은 시간·희귀어 확률↑·점수 1.5배).
   물 위를 탭하면 그 자리로 던진다(조준). 기다리는 동안 버튼은 줄 감기. */
(function () {
  'use strict';

  var App = window.App;
  var Util = window.Util;
  var KD = window.KD;
  var $id = function (x) { return document.getElementById(x); };
  var setText = function (x, v) { var e = $id(x); if (e) e.textContent = v; };

  var FISH_TYPES = KD.FISH_TYPES;
  var FISH_RARITY = KD.FISH_RARITY;
  var TRASH = KD.TRASH;
  var ROD_LEVELS = KD.ROD_LEVELS;

  var DIFFS = {
    easy:   { label: '쉬움', age: '5~6살',  time: 45, speed: 0.55, nibbleMul: 1.7, rareBoost: 2, trash: 0,    fishCount: 8, scoreMul: 1,   attractAfter: 90,  desc: '45초 · 느림 · 여유롭게 낚아채기' },
    normal: { label: '보통', age: '7살',    time: 30, speed: 1.1,  nibbleMul: 1.0, rareBoost: 0, trash: 0.08, fishCount: 7, scoreMul: 1,   attractAfter: 150, desc: '30초 · 보통 속도' },
    hard:   { label: '도전', age: '8~10살', time: 20, speed: 1.9,  nibbleMul: 0.65, rareBoost: 5, trash: 0.15, fishCount: 8, scoreMul: 1.5, attractAfter: 240, desc: '20초 · 빠름 · 희귀어↑ · 점수 1.5배' }
  };
  function diffOf() { return DIFFS[diff] || DIFFS.normal; }
  var SURF = 0.34; /* 배경 그림의 수면 높이 비율 */

  var cv = null, cx = null, raf = null;
  var fishes = [], hook = { x: 0, y: 0, vy: 0, state: 'idle', caughtEm: '', caughtId: '', caughtSize: 28, targetX: 0, targetY: 0, castT: 0, fromX: 0, fromY: 0 };
  var sc = 0, cnt = 0, tl = 30, countdown = null;
  var diff = (App.SD.fishDiff && DIFFS[App.SD.fishDiff]) ? App.SD.fishDiff : (window.Settings ? Settings.difficulty() : 'normal');
  var caughtArr = [], W = 0, H = 0;
  var ripple = [], nibbleTimer = null, combo = 0;
  var rodLv = 1, rodExp = 0, bubbles = [], time = 0, nibbleFish = null;
  var waitFrames = 0, aim = null;
  var bgImage = null, spriteImages = {}, imgLoading = null;

  function ensureFishImg(cb) {
    if (window.FISH_IMG) { loadImages(); if (cb) cb(true); return; }
    if (imgLoading) { if (cb) imgLoading.push(cb); return; }
    imgLoading = cb ? [cb] : [];
    var s = document.createElement('script');
    s.src = 'js/img-fishing.js';
    s.onload = function () {
      loadImages();
      var q = imgLoading; imgLoading = null;
      q.forEach(function (f) { f(true); });
      paintStartScreen();
    };
    s.onerror = function () { var q = imgLoading; imgLoading = null; q.forEach(function (f) { f(false); }); };
    document.head.appendChild(s);
  }
  function loadImages() {
    if (!window.FISH_IMG || bgImage) return;
    bgImage = new Image();
    bgImage.src = window.FISH_IMG.bg;
    Object.keys(window.FISH_IMG.sprites || {}).forEach(function (id) {
      var im = new Image();
      im.src = window.FISH_IMG.sprites[id];
      spriteImages[id] = im;
    });
  }
  function spriteReady(id) {
    var im = spriteImages[id];
    return im && im.complete && im.naturalWidth > 0 ? im : null;
  }

  function paintStartScreen() {
    var SD = App.SD;
    var screen = $id('fish-start-screen');
    if (!screen) return;
    /* 배경 일러스트를 시작 화면 맨 위에 */
    if (window.FISH_IMG && !$id('fish-hero-img')) {
      var img = document.createElement('img');
      img.id = 'fish-hero-img';
      img.src = window.FISH_IMG.bg;
      img.alt = '연못 그림';
      img.style.cssText = 'width:100%;max-width:360px;border-radius:16px;box-shadow:0 6px 20px rgba(0,0,0,.35);';
      if (screen.children[0]) screen.insertBefore(img, screen.children[0]);
      else screen.appendChild(img);
      var em = screen.children[1];
      if (em && em.textContent.indexOf('🎣') >= 0) em.style.display = 'none';
    }
    /* 난이도 버튼에 연령 힌트 + 마지막 선택 표시 */
    var btns = screen.querySelectorAll('button');
    ['easy', 'normal', 'hard'].forEach(function (key, i) {
      var b = btns[i];
      if (!b) return;
      var d = DIFFS[key];
      b.innerHTML = (key === 'easy' ? '🌿 ' : key === 'normal' ? '🌊 ' : '🔥 ') + d.label +
        '<br><small>' + d.age + ' · ' + d.desc + '</small>';
      b.style.outline = key === diff ? '3px solid #fff' : '';
      b.style.minHeight = '56px';
      b.onclick = function () { begin(key); };
    });
    /* 난이도별 최고 점수 */
    var best = SD.fishBestByDiff || {};
    var line = $id('fish-best-by-diff');
    if (!line) {
      line = document.createElement('div');
      line.id = 'fish-best-by-diff';
      line.style.cssText = 'font-size:.72rem;color:rgba(255,255,255,.7);text-align:center;font-family:Jua,sans-serif;';
      screen.appendChild(line);
    }
    line.textContent = '🏆 최고 점수 · 쉬움 ' + (best.easy || 0) + ' · 보통 ' +
      (best.normal || 0) + ' · 도전 ' + (best.hard || 0);
  }

  function fishInit() {
    var SD = App.SD;
    if (!SD.fishCodex) SD.fishCodex = [];
    rodLv = SD.fishRodLv || 1;
    rodExp = SD.fishRodExp || 0;
    $id('fish-start-screen').style.display = 'flex';
    $id('fish-game').style.display = 'none';
    var rod = ROD_LEVELS[rodLv - 1];
    setText('fish-start-rod', rod.em);
    setText('fish-start-rodname', rod.name + ' Lv.' + rodLv);
    setText('fish-best', String(SD.fishBestSc || 0));
    paintStartScreen();
    ensureFishImg();
    stop();
  }

  function diffSel() {
    $id('fish-start-screen').style.display = 'flex';
    $id('fish-game').style.display = 'none';
    paintStartScreen();
    stop();
  }

  function begin(d) {
    if (DIFFS[d]) {
      diff = d;
      App.SD.fishDiff = d;
      App.writeSave();
    }
    $id('fish-start-screen').style.display = 'none';
    $id('fish-game').style.display = 'flex';
    beginCur();
  }

  function beginCur() {
    stop();
    var SD = App.SD;
    sc = 0; cnt = 0; combo = 0; caughtArr = [];
    rodLv = SD.fishRodLv || 1;
    rodExp = SD.fishRodExp || 0;
    tl = diffOf().time;
    waitFrames = 0; aim = null; nibbleFish = null;
    ensureFishImg();
    ['fish-sc', 'fish-cnt', 'fish-combo'].forEach(function (id) { setText(id, '0'); });
    setText('fish-tm', String(tl));
    $id('fish-caught-list').innerHTML = '';
    setText('fish-msg', diffOf().label + ' · 물 위를 탭하면 그 자리로 던져요! 🎣');
    var btn = $id('fish-cast-btn');
    btn.textContent = '🎣 낚기!';
    btn.className = '';
    btn.disabled = false;
    updRodUI();

    cv = $id('fish-canvas');
    cx = cv.getContext('2d');
    var vw = Math.min(window.innerWidth, 440);
    W = vw - 20;
    var usedH = 48 + 35 + 30 + 42 + 28 + 56 + 46;
    H = Math.min(Math.floor(W * 0.62), window.innerHeight - usedH, 260);
    H = Math.max(160, H);
    cv.width = W;
    cv.height = H;

    bindCanvas();
    hook = { x: W * 0.65, y: H * SURF, vy: 0, state: 'idle', caughtEm: '', caughtId: '', caughtSize: 28, targetX: W * 0.5, targetY: H * 0.5, castT: 0, fromX: 0, fromY: 0 };
    fishes = []; ripple = []; bubbles = []; time = 0;
    for (var i = 0; i < diffOf().fishCount; i++) {
      spawnFish();
      /* 처음부터 화면 안에 골고루 보이게 흩어 놓는다 */
      fishes[i].x = W * (0.08 + 0.84 * (i + Math.random() * 0.7) / diffOf().fishCount);
    }

    countdown = setInterval(function () {
      tl--;
      setText('fish-tm', String(tl));
      if (tl <= 0) {
        stop();
        btn.disabled = true;
        btn.textContent = '⏰ 종료!';
        setText('fish-msg', '종료! ' + diffOf().label + ' ' + sc + '점 🏆');
        if (!SD.fishBestByDiff) SD.fishBestByDiff = {};
        if (SD.fishBestByDiff[diff] === undefined || sc > SD.fishBestByDiff[diff]) {
          SD.fishBestByDiff[diff] = sc;
        }
        if (SD.fishBestSc === undefined || sc > SD.fishBestSc) {
          SD.fishBestSc = sc;
          setText('fish-best', String(sc));
        }
        App.writeSave();
        if (cnt > 0) setTimeout(function () { App.earnReward('🎣', '낚시(' + diffOf().label + ') ' + cnt + '마리 ' + sc + '점! 🐠'); }, 400);
        else App.showTip('🎣', '다음엔 꼭 잡아봐요! 💪');
      }
    }, 1000);
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    clearInterval(countdown); countdown = null;
    clearTimeout(nibbleTimer); nibbleTimer = null;
  }

  function bindCanvas() {
    if (!cv || cv.dataset.bound) return;
    cv.dataset.bound = '1';
    cv.addEventListener('pointerdown', function (e) {
      if (tl <= 0) return;
      var r = cv.getBoundingClientRect();
      var x = (e.clientX - r.left) * (W / Math.max(1, r.width));
      var y = (e.clientY - r.top) * (H / Math.max(1, r.height));
      if (hook.state === 'idle') {
        aim = {
          x: Math.max(W * 0.08, Math.min(W * 0.92, x)),
          y: Math.max(H * (SURF + 0.08), Math.min(H * 0.9, y))
        };
        cast();
      } else if (hook.state === 'nibbling') {
        cast();
      }
    });
  }

  function spawnFish() {
    var rodBonus = rodLv - 1;
    var pool = [];
    FISH_TYPES.forEach(function (f) {
      var w = Math.max(1, f.w + (f.rare > 0 ? rodBonus * 2 + diffOf().rareBoost * f.rare : 0));
      for (var i = 0; i < w; i++) pool.push(f);
    });
    var type = pool[Math.floor(Math.random() * pool.length)];
    var dir = Math.random() < 0.5 ? 1 : -1;
    var spd = diffOf().speed * type.spd * (0.7 + Math.random() * 0.6);
    var size = type.rare === 3 ? 40 : type.rare === 2 ? 34 : type.rare === 1 ? 30 : 24 + Math.random() * 8;
    fishes.push({
      id: type.id, em: type.em, name: type.name, pts: type.pts, rare: type.rare,
      x: dir === 1 ? -50 : W + 50, y: H * (SURF + 0.08 + Math.random() * 0.48), dir: dir, spd: spd,
      size: size, bobOff: Math.random() * Math.PI * 2, hooked: false, glowPhase: Math.random() * Math.PI * 2
    });
  }

  function loop() {
    if (!cx) return;
    time += 0.016;
    draw();
    raf = requestAnimationFrame(loop);
  }

  function drawCreature(ctx, id, em, size, dir, t, phase) {
    var im = spriteReady(id);
    var wig = Math.sin(t * 6 + phase) * 0.06;
    ctx.save();
    ctx.rotate(wig);
    if (im) {
      /* 스프라이트는 오른쪽을 본다 */
      if (dir < 0) ctx.scale(-1, 1);
      var w = size * 2.0;
      var h = w * im.naturalHeight / im.naturalWidth;
      var pulse = 1 + Math.sin(t * 7 + phase) * 0.03;
      ctx.drawImage(im, -w / 2, -h / 2, w * pulse, h);
    } else {
      /* 이모지 물고기는 왼쪽을 보므로 반대 방향일 때 뒤집는다 */
      if (dir > 0) ctx.scale(-1, 1);
      ctx.font = size + 'px serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(em, 0, 0);
    }
    ctx.restore();
  }

  function draw() {
    var ctx = cx, t = time;
    var surfY = H * SURF;
    ctx.clearRect(0, 0, W, H);
    if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
      /* 배경 그림을 캔버스에 꽉 채우되 수면선이 SURF 에 오게 자른다 */
      var iw = bgImage.naturalWidth, ih = bgImage.naturalHeight;
      var scale = Math.max(W / iw, H / ih);
      var dw = iw * scale, dh = ih * scale;
      ctx.drawImage(bgImage, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      var sky = ctx.createLinearGradient(0, 0, 0, surfY);
      sky.addColorStop(0, '#7ec8f7'); sky.addColorStop(1, '#cdeffd');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, surfY);
      ctx.fillStyle = '#FFD93D';
      ctx.beginPath(); ctx.arc(0.12 * W, 0.12 * H, W * 0.045, 0, Math.PI * 2); ctx.fill();
      var sea = ctx.createLinearGradient(0, surfY, 0, H);
      sea.addColorStop(0, '#35b6d9'); sea.addColorStop(0.5, '#1d8fc4'); sea.addColorStop(1, '#0d5f96');
      ctx.fillStyle = sea; ctx.fillRect(0, surfY, W, H - surfY);
    }

    /* 수면 물결 */
    for (var layer = 0; layer < 2; layer++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 - layer * 0.15) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 4) {
        var y = surfY + Math.sin(x / W * Math.PI * 6 + t * (1.1 + layer * 0.4) + layer * 1.2) * (1.6 + layer);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    if (Math.random() < 0.03) bubbles.push({ x: Math.random() * W, y: H, r: 1 + Math.random() * 2.5, vy: 0.5 + Math.random() });
    bubbles = bubbles.filter(function (b) {
      b.y -= b.vy;
      b.x += Math.sin(t * 2 + b.y) * 0.3;
      if (b.y < surfY) return false;
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      return true;
    });

    /* 낚싯대: 오른쪽 나루터에서 뻗어 나온다 */
    var rodTipX = W * 0.72, rodTipY = H * 0.05;
    ctx.strokeStyle = '#8B5E3C'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(W * 0.94, H * 0.3); ctx.lineTo(rodTipX, rodTipY); ctx.stroke();
    ctx.fillStyle = '#5d3a1a';
    ctx.beginPath(); ctx.arc(W * 0.9, H * 0.26, 5, 0, Math.PI * 2); ctx.fill();

    var hookY = hook.state === 'idle' ? surfY : hook.y;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(rodTipX, rodTipY); ctx.lineTo(hook.x, hookY); ctx.stroke();

    if (hook.state === 'sinking' || hook.state === 'waiting' || hook.state === 'nibbling') {
      drawFloat(ctx, hook.x, surfY + Math.sin(t * 2.4) * 1.6, hook.state === 'nibbling');
    }

    if (hook.state === 'idle') {
      hook.y = surfY;
      hook.x = rodTipX - W * 0.1;
      drawFloat(ctx, hook.x, hook.y + Math.sin(t * 2) * 2, false);
    } else if (hook.state === 'casting') {
      hook.castT += 1 / 26;
      var ct = Math.min(1, hook.castT);
      hook.x = hook.fromX + (hook.targetX - hook.fromX) * ct;
      hook.y = hook.fromY + (surfY - hook.fromY) * ct - Math.sin(ct * Math.PI) * H * 0.16;
      if (ct >= 1) { hook.y = surfY; hook.state = 'sinking'; }
      drawFloat(ctx, hook.x, hook.y, false);
    } else if (hook.state === 'sinking') {
      hook.y += (hook.targetY - hook.y) * 0.05 + 0.7;
      if (hook.y >= hook.targetY) {
        hook.y = hook.targetY;
        hook.state = 'waiting';
        waitFrames = 0;
        var wbtn = $id('fish-cast-btn');
        wbtn.textContent = '↩ 줄 감기';
        setText('fish-msg', '🐟 물고기가 오길 기다려요…');
      }
      drawHook(ctx, hook.x, hook.y, false);
    } else if (hook.state === 'waiting') {
      waitFrames++;
      drawHook(ctx, hook.x, hook.y + Math.sin(t * 1.2) * 1.5, false);
    } else if (hook.state === 'nibbling') {
      var sh = Math.sin(t * 15) * 5;
      drawHook(ctx, hook.x + sh, hook.y + sh * 0.5, true);
    } else if (hook.state === 'reeling') {
      hook.y -= 7;
      hook.x += (rodTipX - hook.x) * 0.04;
      if (hook.y < H * 0.08) { hook.state = 'idle'; hook.y = surfY; }
      ctx.save();
      ctx.translate(hook.x, hook.y);
      ctx.rotate(Math.sin(t * 5) * 0.25);
      drawCreature(ctx, hook.caughtId, hook.caughtEm, hook.caughtSize, 1, t, 0);
      ctx.restore();
    }

    /* 오래 기다리면 가장 가까운 물고기가 미끼 쪽으로 다가온다(쉬움일수록 빨리) */
    var attracted = null;
    if (hook.state === 'waiting' && waitFrames > diffOf().attractAfter) {
      var bestD = 1e9;
      fishes.forEach(function (f) {
        if (f.hooked) return;
        var d = Math.abs(f.x - hook.x) + Math.abs(f.y - hook.y);
        if (d < bestD) { bestD = d; attracted = f; }
      });
    }

    fishes.forEach(function (f) {
      if (f.hooked) return;
      if (f === attracted) {
        f.dir = hook.x >= f.x ? 1 : -1;
        f.x += f.dir * Math.max(0.7, f.spd);
        f.y += Math.max(-0.9, Math.min(0.9, hook.y - f.y));
      } else {
        f.x += f.spd * f.dir;
      }
      var bob = Math.sin(t * 1.5 + f.bobOff) * 3;
      if (f.x > W + 80) { f.x = -60; f.y = H * (SURF + 0.08 + Math.random() * 0.48); }
      if (f.x < -80) { f.x = W + 60; f.y = H * (SURF + 0.08 + Math.random() * 0.48); }
      ctx.save();
      ctx.translate(f.x, f.y + bob);
      if (f.rare === 3) { ctx.shadowColor = 'rgba(255,215,61,.9)'; ctx.shadowBlur = 16 * (Math.sin(t * 3 + f.glowPhase) * 0.4 + 0.6); }
      else if (f.rare === 2) { ctx.shadowColor = 'rgba(190,130,255,.75)'; ctx.shadowBlur = 9; }
      else if (f.rare === 1) { ctx.shadowColor = 'rgba(140,230,255,.6)'; ctx.shadowBlur = 5; }
      drawCreature(ctx, f.id, f.em, f.size, f.dir, t, f.bobOff);
      ctx.shadowBlur = 0;
      ctx.restore();

      if (hook.state === 'waiting' || hook.state === 'sinking') {
        var dx = f.x - hook.x, dy = (f.y + bob) - hook.y;
        if (Math.sqrt(dx * dx + dy * dy) < f.size * 0.85) nibble(f);
      }
    });

    ripple = ripple.filter(function (r) {
      r.life--;
      r.y -= 1.5;
      ctx.globalAlpha = r.life / 25;
      ctx.fillStyle = r.rare === 3 ? '#FFD93D' : r.rare === 2 ? '#e3c2ff' : r.rare === 1 ? '#a7ffd9' : '#fff';
      ctx.strokeStyle = 'rgba(0,60,90,.55)';
      ctx.lineWidth = 3;
      ctx.font = 'bold ' + (r.rare >= 2 ? '1.15' : '0.95') + 'rem Jua,sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('+' + r.pts, r.x, r.y);
      ctx.fillText('+' + r.pts, r.x, r.y);
      ctx.globalAlpha = 1;
      return r.life > 0;
    });
  }
  function drawFloat(ctx, x, y, ex) {
    ctx.fillStyle = ex ? '#FFD93D' : '#FF5722';
    ctx.beginPath(); ctx.ellipse(x, y, 4, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(x, y - 5, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (ex) {
      for (var r = 1; r <= 2; r++) {
        ctx.strokeStyle = 'rgba(255,215,61,' + (0.4 / r) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(x, y, 10 * r, 3 * r, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawHook(ctx, x, y, ex) {
    ctx.strokeStyle = ex ? 'rgba(255,215,61,.9)' : 'rgba(200,220,255,.65)';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 4); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 3, y + 4, 3, Math.PI, Math.PI * 2); ctx.stroke();
    if (ex) {
      for (var r = 1; r <= 2; r++) {
        ctx.strokeStyle = 'rgba(255,215,61,' + (0.35 / r) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, 6 * r, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function nibble(f) {
    if (hook.state !== 'waiting' && hook.state !== 'sinking') return;
    hook.state = 'nibbling';
    nibbleFish = f;
    setText('fish-msg', f.rare === 3 ? '⚡⚡ 전설이다!! 지금!' : f.rare === 2 ? '💫 희귀어! 빨리!' : f.rare === 1 ? '✨ 왔어요! 탭!' : '🎣 지금! 탭!');
    var btn = $id('fish-cast-btn');
    btn.textContent = '⚡ 낚아채기!';
    btn.className = 'nibble';
    Util.beep('ok');
    var timeout = Math.round((f.rare === 3 ? 2500 : f.rare === 2 ? 2000 : 1500) * diffOf().nibbleMul);
    nibbleTimer = setTimeout(function () {
      if (hook.state === 'nibbling') {
        hook.state = 'waiting';
        waitFrames = 0;
        nibbleFish = null;
        btn.textContent = '↩ 줄 감기';
        btn.className = '';
        setText('fish-msg', '😢 놓쳤어요! 다시 기다려봐요');
        combo = 0;
        setText('fish-combo', '0');
      }
    }, timeout);
  }

  function cast() {
    if (tl <= 0) return;
    var state = hook.state;
    var btn = $id('fish-cast-btn');
    if (state === 'idle') {
      if (aim) {
        hook.targetX = aim.x;
        hook.targetY = aim.y;
        aim = null;
      } else {
        hook.targetX = W * (0.2 + Math.random() * 0.55);
        hook.targetY = H * (SURF + 0.1 + Math.random() * 0.45);
      }
      hook.fromX = hook.x;
      hook.fromY = hook.y;
      hook.castT = 0;
      hook.state = 'casting';
      var dp = Math.round((hook.targetY / H - SURF) / (0.92 - SURF) * 100);
      setText('fish-msg', '🎣 깊이 ' + Math.max(0, Math.min(100, dp)) + '%로 던져요!');
      btn.textContent = '⏳ 가라앉는 중...';
      btn.className = '';
    } else if (state === 'nibbling') {
      clearTimeout(nibbleTimer);
      var f = nibbleFish || fishes.filter(function (ff) { return !ff.hooked && Math.abs(ff.x - hook.x) < 100; })[0];
      if (!f) return;
      f.hooked = true;
      hook.caughtEm = f.em;
      hook.caughtId = f.id;
      hook.caughtSize = f.size;
      hook.state = 'reeling';
      combo++;
      var rod = ROD_LEVELS[rodLv - 1];
      var pts = Math.round((f.pts + rod.bonus + (combo >= 3 ? 10 : 0)) * diffOf().scoreMul);
      sc += pts;
      cnt++;
      var SD = App.SD;
      SD.fishCaught = (SD.fishCaught || 0) + 1;
      if (window.Mission) window.Mission.add('fish');
      SD.petTreats = Math.min(99, (SD.petTreats || 0) + 1); // 잠은 물고기 1마리 = 내 친구 간식 1개
      caughtArr.push(f.em);
      if (!SD.fishCodex) SD.fishCodex = [];
      if (SD.fishCodex.indexOf(f.id) < 0) SD.fishCodex.push(f.id);
      rodExp++;
      var curRod = ROD_LEVELS[rodLv - 1];
      if (rodExp >= curRod.needExp && rodLv < ROD_LEVELS.length) {
        rodLv++;
        rodExp = 0;
        SD.fishRodLv = rodLv;
        SD.fishRodExp = 0;
        App.showSp(ROD_LEVELS[rodLv - 1].em, '낚싯대 레벨업! ' + ROD_LEVELS[rodLv - 1].name + '! 🎉');
      } else {
        SD.fishRodLv = rodLv;
        SD.fishRodExp = rodExp;
      }
      updRodUI();
      setText('fish-sc', String(sc));
      setText('fish-cnt', String(cnt));
      setText('fish-combo', String(combo));
      var li = document.createElement('span');
      li.title = f.name;
      if (window.FISH_IMG && window.FISH_IMG.sprites[f.id]) {
        var cimg = document.createElement('img');
        cimg.src = window.FISH_IMG.sprites[f.id];
        cimg.alt = f.name;
        cimg.style.cssText = 'width:30px;height:24px;object-fit:contain;vertical-align:middle;';
        li.appendChild(cimg);
      } else {
        li.textContent = f.em;
      }
      if (f.rare >= 2) li.style.filter = 'drop-shadow(0 0 4px gold)';
      $id('fish-caught-list').appendChild(li);
      setText('fish-msg', (f.rare === 3 ? '🏆전설!' : f.rare === 2 ? '💫슈퍼레어!' : f.rare === 1 ? '✨희귀!' : '') + ' ' + f.name + ' +' + pts + '점! 🍎간식+1');
      btn.textContent = '🎣 낚기!';
      btn.className = '';
      ripple.push({ x: hook.x, y: hook.y, pts: pts, rare: f.rare, life: 25 });
      Util.beep('win');
      App.writeSave();
      App.checkAch();
      setTimeout(function () {
        /* 잡은 물고기는 반대편에서 다시 헤엄쳐 온다(마릿수 유지) */
        f.hooked = false;
        f.dir = Math.random() < 0.5 ? 1 : -1;
        f.x = f.dir === 1 ? -60 : W + 60;
        f.y = H * (SURF + 0.08 + Math.random() * 0.48);
      }, 2500);
    } else if (state === 'waiting') {
      /* 줄 감기: 가끔 쓰레기가 걸리고, 아니면 다른 자리로 다시 던질 수 있다 */
      if (Math.random() < diffOf().trash) {
        var tr = TRASH[Math.floor(Math.random() * TRASH.length)];
        hook.caughtEm = tr.em;
        hook.caughtId = '';
        hook.caughtSize = 24;
        hook.state = 'reeling';
        setText('fish-msg', '😅 ' + tr.name + '이 걸렸네요!');
        btn.textContent = '🎣 낚기!';
        btn.className = '';
        Util.beep('ng');
        combo = 0;
        setText('fish-combo', '0');
      } else {
        hook.state = 'idle';
        hook.y = H * SURF;
        btn.textContent = '🎣 낚기!';
        btn.className = '';
        setText('fish-msg', '↩ 줄을 감았어요. 물 위를 탭해 다른 자리로 던져요!');
      }
    } else if (state === 'reeling' || state === 'casting' || state === 'sinking') {
      setText('fish-msg', '🎣 끌어올리는 중!');
    }
  }

  function updRodUI() {
    var rod = ROD_LEVELS[rodLv - 1];
    var pct = rodLv >= ROD_LEVELS.length ? 100 : Math.round(rodExp / rod.needExp * 100);
    setText('fish-rod-icon', rod.em);
    setText('fish-rod-name', rod.name);
    setText('fish-rod-lv', 'Lv.' + rodLv);
    var f = $id('fish-rod-expfill');
    if (f) f.style.width = pct + '%';
  }

  function openCodex() {
    var hadImg = !!window.FISH_IMG;
    ensureFishImg(function () {
      if (!hadImg && $id('fish-codex').classList.contains('show')) openCodex();
    });
    var SD = App.SD;
    if (!SD.fishCodex) SD.fishCodex = [];
    var grid = $id('fish-codex-grid');
    grid.innerHTML = '';
    setText('fish-codex-count', SD.fishCodex.length + '/' + FISH_TYPES.length + ' 발견');
    FISH_TYPES.forEach(function (f) {
      var caught = SD.fishCodex.indexOf(f.id) >= 0;
      var item = document.createElement('div');
      item.className = 'fish-codex-item' + (caught ? ' caught' : '');
      var face = (window.FISH_IMG && window.FISH_IMG.sprites[f.id])
        ? '<img src="' + window.FISH_IMG.sprites[f.id] + '" alt="' + f.name +
          '" style="width:44px;height:34px;object-fit:contain;">'
        : '<span class="fish-codex-em">' + f.em + '</span>';
      item.innerHTML = caught
        ? face + '<div class="fish-codex-name">' + f.name + '</div><div class="fish-codex-pts">' + f.pts + 'pt</div><div class="fish-codex-rare">' + FISH_RARITY[f.rare] + '</div>'
        : '<span class="fish-codex-em" style="opacity:.3;">❓</span><div class="fish-codex-name">???</div>';
      grid.appendChild(item);
    });
    $id('fish-codex').classList.add('show');
  }

  function open() {
    App.show('fishing');
    fishInit();
  }

  window.Fishing = {
    begin: begin, beginCur: beginCur, stop: stop, cast: cast,
    diffSel: diffSel, openCodex: openCodex,
    _qa: function () {
      return { diff: diff, sc: sc, cnt: cnt, tl: tl, combo: combo,
        fishCount: fishes.length, hookState: hook.state,
        params: { time: diffOf().time, speed: diffOf().speed, nibbleMul: diffOf().nibbleMul,
          trash: diffOf().trash, scoreMul: diffOf().scoreMul },
        imgLoaded: !!window.FISH_IMG };
    },
    _aimCast: function (x, y) { aim = { x: x, y: y }; cast(); }
  };
  App.openFishing = open;
  App.onLeave.push(stop);
})();
