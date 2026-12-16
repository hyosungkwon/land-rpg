/* kids-app/js/pet.js — 🐣 친구 교감: 말풍선 · 간식 주기 · 쓰다듬기 · 이름 짓기
   저장은 core.js 의 SD(kidsapp4) 하나를 그대로 쓴다.
   새로 쓰는 필드(기존 저장본에는 없어도 안전하게 기본값이 채워진다):
     petName     친구 이름 (기본 '꼬마친구')
     petHunger   배부름 0~100 (간식 주면 올라가고 시간이 지나면 천천히 내려간다)
     petHappy    친밀도 0~100 (쓰다듬기·간식으로 올라가고 시간이 지나면 조금 내려간다)
     petTreats   간식 재고 (매일 무료 3개 + 낚시에서 물고기를 잡을 때마다 1개)
     petTreatDate 마지막 무료 간식 지급 날짜
     petTickAt   마지막으로 배부름/친밀도를 계산한 시각
     petFed / petPets  지금까지 먹인 횟수 / 쓰다듬은 횟수
     petSound    말풍선을 소리로도 읽어줄지 (기본 true)
   단계·놀이 확장(새 필드, 없으면 기본값):
     petLevel    놀이 단계 easy(5~6살 쓰다듬기·간식)/normal(7살 +가위바위보)/
                 hard(8~10살 +오늘의 퀴즈)
     petSnack    고른 간식 apple/carrot/cake (효과가 조금씩 다르다)
     petRps      가위바위보 전적 {w,d,l}
     petQuizDate 오늘 퀴즈를 맞힌 날짜 · petQuizN 맞힌 횟수
     petVisitDate/petStreak 연속 방문 일수
   우정 단계는 교감 횟수(petFed+petPets)로 오르는 칭호다.
*/
(function () {
  'use strict';

  var App = window.App;
  var SD = App.SD;
  var U = window.Util;

  var DEFAULT_NAME = '꼬마친구';
  var MAX_NAME = 10;
  var FREE_TREATS = 3;          // 매일 기본 간식
  var HUNGER_DECAY = 2.5;       // 1시간에 배부름 -2.5
  var HAPPY_DECAY = 1.2;        // 1시간에 친밀도 -1.2
  var FEED_FULL = 25;           // 간식 1개 = 배부름 +25
  var FEED_HAPPY = 8;
  var PET_HAPPY = 6;
  var TAP_HAPPY = 2;

  var SNACKS = [
    { id: 'apple', em: '🍎', name: '사과', hunger: 25, happy: 8 },
    { id: 'carrot', em: '🥕', name: '당근', hunger: 18, happy: 12 },
    { id: 'cake', em: '🍰', name: '케이크', hunger: 35, happy: 4 }
  ];
  var LEVELS = [
    { id: 'easy', label: '😊 쉬움', sub: '5~6살' },
    { id: 'normal', label: '🤔 보통', sub: '7살 · 가위바위보' },
    { id: 'hard', label: '🔥 도전', sub: '8~10살 · 퀴즈' }
  ];
  var BOND = [
    { n: 0, name: '🌱 새 친구' }, { n: 10, name: '🌷 친해지는 중' },
    { n: 30, name: '💖 단짝 친구' }, { n: 70, name: '🌟 베스트 프렌드' },
    { n: 150, name: '🏠 가족 같은 사이' }
  ];
  var QUIZ = [
    { q: '친구가 넘어져서 울고 있어요. 어떻게 할까요?', a: ['괜찮아? 하고 도와줘요', '모른 척 지나가요', '웃어요'], c: 0, why: '다친 친구를 먼저 살펴 주는 게 최고예요!' },
    { q: '병아리가 자라면 무엇이 될까요?', a: ['오리', '닭', '펭귄'], c: 1, why: '병아리는 자라서 닭이 돼요 🐔' },
    { q: '무지개는 보통 언제 볼 수 있을까요?', a: ['비가 온 뒤 해가 날 때', '한밤중', '눈이 펑펑 올 때'], c: 0, why: '비 온 뒤 햇빛이 물방울에 비치면 무지개가 떠요 🌈' },
    { q: '손을 씻으면 좋은 때는 언제일까요?', a: ['밥 먹기 전', '잠자는 중', '그림 그리는 중'], c: 0, why: '밥 먹기 전과 놀다 들어온 뒤에 씻어요 🧼' },
    { q: '달팽이는 무엇을 등에 지고 다닐까요?', a: ['가방', '집(껍데기)', '우산'], c: 1, why: '달팽이는 껍데기 집을 지고 다녀요 🐌' },
    { q: '친구와 장난감을 나눠 쓰면 기분이 어떨까요?', a: ['둘 다 즐거워요', '항상 속상해요', '아무 느낌 없어요'], c: 0, why: '나눠 쓰면 놀이가 두 배로 재미있어져요!' },
    { q: '개구리는 어릴 때 무엇이었을까요?', a: ['올챙이', '병아리', '애벌레'], c: 0, why: '올챙이가 자라서 개구리가 돼요 🐸' },
    { q: '밤하늘에서 가장 밝게 빛나는 것은?', a: ['달', '구름', '비행기 불빛'], c: 0, why: '달이 밤하늘을 환하게 비춰요 🌙' },
    { q: '씨앗이 싹트려면 무엇이 필요할까요?', a: ['물과 햇빛', '얼음', '어둠만'], c: 0, why: '물과 햇빛이 있어야 싹이 자라요 🌱' },
    { q: '친구가 실수로 내 그림을 망쳤어요. 어떻게 말할까요?', a: ['속상하지만 같이 다시 그리자', '다시는 말 안 해', '친구 그림도 망쳐요'], c: 0, why: '마음을 말하고 같이 다시 그리면 더 친해져요 🎨' }
  ];

  var LINES = {
    hello: [
      '안녕! 오늘 뭐 하고 놀까? 🎈',
      '유아 최고! 💖',
      '그림 그리러 갈까? 🎨',
      '같이 낚시하러 갈래? 🎣',
      '퍼즐 맞추면 나도 신나! 🧩',
      '피아노 소리 들려줘~ 🎵',
      '우리 오늘도 사이좋게 놀자! 🌈',
      '톡톡! 간지러워~ 😆',
      '오늘은 어떤 코디가 어울릴까? 👗',
      '전시관에 새 작품이 생겼어? 🖼️',
      '색칠하기 도전 도안, 해 봤어? 🖍️',
      '가위바위보 한 판 어때? ✌️'
    ],
    hungry: ['배고파요~ 간식 주세요! 🍎', '간식 냄새가 나요… 냠냠! 🍎'],
    lonely: ['심심해요… 쓰다듬어 줘! 💖', '같이 놀아줘~ 💖'],
    feed: ['냠냠! 맛있다~ 고마워! 😋', '냠냠~ 최고의 간식이야! 🍎', '잘 먹었어요! 힘이 나요! 💪', '냠냠냠! 더 주세요~ 😆'],
    pet: ['히히, 좋아! 💖', '너무 좋아~ 💕', '또 쓰다듬어 줘! ✨', '기분이 최고예요! 🌈'],
    full: ['배불러요~ 나중에 먹을래요 😋'],
    noTreat: ['간식이 다 떨어졌어요! 낚시에서 물고기를 잡으면 간식이 생겨요 🎣'],
    maxHappy: ['너무 좋아! 나는 유아가 제일 좋아! 💖']
  };

  /* ── 작은 도구 ───────────────────────────────── */

  function clamp(v, lo, hi) {
    lo = (lo === undefined) ? 0 : lo;
    hi = (hi === undefined) ? 100 : hi;
    if (typeof v !== 'number' || !isFinite(v)) v = lo;
    return Math.max(lo, Math.min(hi, v));
  }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  // 소리로 읽을 때 이모지·기호는 빼고 읽는다.
  function plain(t) {
    try {
      return String(t)
        .replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    } catch (e) {
      return String(t).replace(/\s+/g, ' ').trim();
    }
  }

  /* ── 저장값 정리(예전 저장본 호환) ─────────────── */

  function normalize() {
    if (typeof SD.petName !== 'string' || !SD.petName.trim()) SD.petName = DEFAULT_NAME;
    SD.petName = SD.petName.trim().slice(0, MAX_NAME);
    SD.petHunger = clamp(num(SD.petHunger, 70));
    SD.petHappy = clamp(num(SD.petHappy, 60));
    SD.petTreats = clamp(Math.floor(num(SD.petTreats, FREE_TREATS)), 0, 99);
    SD.petFed = Math.max(0, Math.floor(num(SD.petFed, 0)));
    SD.petPets = Math.max(0, Math.floor(num(SD.petPets, 0)));
    if (typeof SD.petSound !== 'boolean') SD.petSound = true;
    if (!(SD.petTickAt > 0)) SD.petTickAt = Date.now();
    if (typeof SD.petTreatDate !== 'string') SD.petTreatDate = '';
    if (!LEVELS.some(function (l) { return l.id === SD.petLevel; })) SD.petLevel = 'normal';
    if (!SNACKS.some(function (x) { return x.id === SD.petSnack; })) SD.petSnack = 'apple';
    if (!SD.petRps || typeof SD.petRps !== 'object') SD.petRps = { w: 0, d: 0, l: 0 };
    SD.petQuizN = Math.max(0, Math.floor(num(SD.petQuizN, 0)));
    /* 연속 방문: 어제 왔으면 +1, 오늘 이미 셌으면 그대로, 그 외엔 1부터 */
    var today = todayKey();
    if (SD.petVisitDate !== today) {
      var y = new Date(); y.setDate(y.getDate() - 1);
      var yKey = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
      SD.petStreak = (SD.petVisitDate === yKey) ? Math.max(1, Math.floor(num(SD.petStreak, 0)) + 1) : 1;
      SD.petVisitDate = today;
    }
    refillFree();
  }

  function snackOf() {
    return SNACKS.filter(function (x) { return x.id === SD.petSnack; })[0] || SNACKS[0];
  }
  function bondOf() {
    var n = (SD.petFed || 0) + (SD.petPets || 0);
    var cur = BOND[0];
    BOND.forEach(function (b) { if (n >= b.n) cur = b; });
    var next = BOND.filter(function (b) { return b.n > n; })[0] || null;
    return { n: n, cur: cur, next: next };
  }

  // 하루에 한 번 무료 간식을 3개까지 채워 준다(모아 둔 간식이 더 많으면 그대로).
  function refillFree() {
    var k = todayKey();
    if (SD.petTreatDate === k) return false;
    SD.petTreatDate = k;
    SD.petTreats = Math.max(SD.petTreats || 0, FREE_TREATS);
    return true;
  }

  // 시간이 지난 만큼 배부름·친밀도를 조금씩 내린다(최대 3일치까지만).
  function tick() {
    var now = Date.now();
    var last = num(SD.petTickAt, now);
    var hours = (now - last) / 3600000;
    if (!(hours > 0)) { SD.petTickAt = now; return false; }
    if (hours > 72) hours = 72;
    SD.petHunger = clamp(SD.petHunger - HUNGER_DECAY * hours);
    SD.petHappy = clamp(SD.petHappy - HAPPY_DECAY * hours);
    SD.petTickAt = now;
    return true;
  }

  /* ── 화면 갱신 ───────────────────────────────── */

  function refresh() {
    var st = App.stageOf(SD.charLv);
    var h = Math.round(SD.petHunger);
    var p = Math.round(SD.petHappy);

    setText('pet-bar-name', SD.petName);
    setText('hc-nm', SD.petName);            // 홈 미니 프로필에도 친구 이름

    var fh = $('pg-fill-hunger');
    if (fh) fh.style.width = h + '%';
    var fp = $('pg-fill-happy');
    if (fp) fp.style.width = p + '%';
    setText('pg-val-hunger', String(h));
    setText('pg-val-happy', String(p));

    setText('pet-treat-n', String(SD.petTreats));
    var fb = $('pet-btn-feed');
    if (fb) fb.classList.toggle('empty', !(SD.petTreats > 0));

    // 🏠 내 방 카드
    setText('pet-room-em', st.emoji);
    setText('pet-room-name', SD.petName);
    setText('pet-room-hunger', String(h));
    setText('pet-room-happy', String(p));
    setText('pet-room-treats', String(SD.petTreats));
    setText('pet-room-fed', String(SD.petFed));

    var snd = $('home-snd');
    if (snd) snd.textContent = SD.petSound === false ? '🔇' : '🔊';
    buildPanel();
  }

  /* ── 우정 단계·놀이 패널(홈 교감 바 아래) ───────── */
  var quizOpen = false, quizIdx = 0;

  function injectStyle() {
    if ($('pet-e-css')) return;
    var st = document.createElement('style');
    st.id = 'pet-e-css';
    var img = window.IMG_E || {};
    var css = [
      '.pet-panel{position:relative;z-index:3;margin:0 14px 10px;padding:9px 11px;background:linear-gradient(135deg,rgba(255,255,255,.16),rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.2);border-radius:18px;box-shadow:0 4px 14px rgba(0,0,0,.22);}',
      '.pet-panel .pp-title{font-family:Jua,sans-serif;font-size:.8rem;color:#fff;text-align:center;line-height:1.5;}',
      '.pet-panel .pp-title b{color:#FFD93D;font-weight:normal;}',
      '.pp-track{height:9px;background:rgba(0,0,0,.3);border-radius:6px;overflow:hidden;margin:5px 0 7px;}',
      '.pp-fill{height:100%;background:linear-gradient(90deg,#FF8A65,#FF6B9D);transition:width .35s;}',
      '.pp-row{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin:4px 0;}',
      '.pp-btn{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);border-radius:999px;padding:6px 10px;font-size:.72rem;color:#fff;cursor:pointer;min-height:36px;}',
      '.pp-btn.active{background:#FFD93D;border-color:#FFD93D;color:#5a3e00;}',
      '.pp-btn:active{transform:scale(.95);}',
      '.pp-quiz{font-family:Jua,sans-serif;font-size:.8rem;color:#fff;text-align:center;line-height:1.55;background:rgba(0,0,0,.22);border-radius:14px;padding:8px 10px;margin-top:6px;}',
      '.pp-quiz .pp-row{margin-top:7px;}'
    ];
    if (img.garden) css.push(
      '.home-hero{margin:0 14px 10px;border-radius:26px;background:url(' + img.garden + ') center 68%/cover;box-shadow:0 8px 24px rgba(0,0,0,.3);overflow:hidden;}',
      '.home-hero .hero-greeting{color:#23401c;text-shadow:0 1px 0 rgba(255,255,255,.85),0 0 12px rgba(255,255,255,.7);}',
      '.home-hero .hero-sub{color:#33512a;text-shadow:0 1px 0 rgba(255,255,255,.85);}'
    );
    st.textContent = css.join('\n');
    (document.head || document.body).appendChild(st);
  }

  function buildPanel() {
    injectStyle();
    var bar = document.querySelector('.pet-bar');
    if (!bar || !bar.parentNode) return;
    var panel = $('pet-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'pet-panel';
      panel.className = 'pet-panel';
      if (bar.nextSibling) bar.parentNode.insertBefore(panel, bar.nextSibling);
      else bar.parentNode.appendChild(panel);
    }
    var bond = bondOf();
    var pct = bond.next
      ? Math.round((bond.n - bond.cur.n) / (bond.next.n - bond.cur.n) * 100)
      : 100;
    var lv = SD.petLevel || 'normal';
    var html = '<div class="pp-title">' + bond.cur.name + ' · 교감 <b>' + bond.n + '회</b>' +
      (bond.next ? ' (다음 단계까지 ' + (bond.next.n - bond.n) + '회)' : ' · 최고 단계!') +
      ' · 🔥 연속 <b>' + (SD.petStreak || 1) + '일</b></div>' +
      '<div class="pp-track"><div class="pp-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="pp-row">' + LEVELS.map(function (l) {
        return '<button class="pp-btn' + (lv === l.id ? ' active' : '') + '" data-lv="' + l.id + '">' +
          l.label + ' <small>' + l.sub + '</small></button>';
      }).join('') + '</div>' +
      '<div class="pp-row"><span style="font-family:Jua,sans-serif;font-size:.72rem;color:rgba(255,255,255,.85);align-self:center;">간식 고르기</span>' +
      SNACKS.map(function (x) {
        return '<button class="pp-btn' + (SD.petSnack === x.id ? ' active' : '') + '" data-snack="' + x.id + '">' +
          x.em + ' ' + x.name + '</button>';
      }).join('') + '</div>';
    if (lv !== 'easy') {
      var r = SD.petRps || { w: 0, d: 0, l: 0 };
      html += '<div class="pp-row"><span style="font-family:Jua,sans-serif;font-size:.72rem;color:rgba(255,255,255,.85);align-self:center;">✌️ 가위바위보 (' +
        r.w + '승 ' + r.d + '무 ' + r.l + '패)</span>' +
        ['✌️', '✊', '🖐️'].map(function (em, i) {
          return '<button class="pp-btn" data-rps="' + i + '" style="font-size:1.05rem;padding:4px 12px;">' + em + '</button>';
        }).join('') + '</div>';
    }
    if (lv === 'hard') {
      var doneToday = SD.petQuizDate === todayKey();
      html += '<div class="pp-row"><button class="pp-btn" id="pp-quiz-btn">' +
        (doneToday ? '✅ 오늘의 퀴즈 완료 (맞힌 횟수 ' + SD.petQuizN + ')' : '🧠 오늘의 퀴즈 풀기') +
        '</button></div>';
      if (quizOpen && !doneToday) {
        var q = QUIZ[quizIdx % QUIZ.length];
        html += '<div class="pp-quiz">' + q.q + '<div class="pp-row">' +
          q.a.map(function (a, i) {
            return '<button class="pp-btn" data-quiz="' + i + '">' + a + '</button>';
          }).join('') + '</div></div>';
      }
    }
    panel.innerHTML = html;
    var bind = function (sel, fn) {
      var els = panel.querySelectorAll(sel);
      for (var i = 0; i < els.length; i++) (function (el) { el.onclick = function () { fn(el); }; })(els[i]);
    };
    bind('[data-lv]', function (el) {
      SD.petLevel = el.getAttribute('data-lv');
      quizOpen = false;
      App.writeSave();
      buildPanel();
      U.beep('ok');
    });
    bind('[data-snack]', function (el) {
      SD.petSnack = el.getAttribute('data-snack');
      App.writeSave();
      buildPanel();
      say(snackOf().em + ' ' + snackOf().name + ' 좋아! 간식 버튼을 눌러 줘~', { silent: true });
    });
    bind('[data-rps]', function (el) { playRps(Number(el.getAttribute('data-rps'))); });
    bind('[data-quiz]', function (el) { answerQuiz(Number(el.getAttribute('data-quiz'))); });
    var qb = $('pp-quiz-btn');
    if (qb) qb.onclick = function () {
      if (SD.petQuizDate === todayKey()) { say('오늘 퀴즈는 다 풀었어! 내일 또 오자 🧠'); return; }
      var d = new Date();
      quizIdx = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) % QUIZ.length;
      quizOpen = !quizOpen;
      buildPanel();
    };
  }

  /* 가위(0)·바위(1)·보(2) */
  function playRps(mine) {
    var names = ['✌️ 가위', '✊ 바위', '🖐️ 보'];
    var theirs = Math.floor(Math.random() * 3);
    if (!SD.petRps) SD.petRps = { w: 0, d: 0, l: 0 };
    tick();
    var msg;
    if (mine === theirs) {
      SD.petRps.d++;
      msg = '나도 ' + names[theirs] + '! 비겼어~ 한 번 더? 😆';
      bounce();
    } else if ((mine - theirs + 3) % 3 === 1) {
      SD.petRps.w++;
      SD.petHappy = clamp(SD.petHappy + 4);
      msg = '나는 ' + names[theirs] + '… 졌다! 유아가 이겼어 🎉';
      burst(['🎉', '⭐', '✨'], 7);
      U.beep('win');
    } else {
      SD.petRps.l++;
      SD.petHappy = clamp(SD.petHappy + 2);
      msg = '나는 ' + names[theirs] + '! 내가 이겼지롱~ 😜';
      bounce();
      U.beep('ok');
    }
    App.writeSave();
    refresh();
    say(msg);
  }

  function answerQuiz(i) {
    var q = QUIZ[quizIdx % QUIZ.length];
    if (i === q.c) {
      SD.petQuizDate = todayKey();
      SD.petQuizN = (SD.petQuizN || 0) + 1;
      SD.petHappy = clamp(SD.petHappy + 6);
      quizOpen = false;
      App.writeSave();
      App.addExp(2);
      refresh();
      burst(['🧠', '⭐', '💖', '✨'], 8);
      U.beep('win');
      say('정답! ' + q.why + ' 경험치 +2!');
    } else {
      U.beep('ng');
      shakeChar();
      say('아쉬워~ 한 번 더 생각해 봐! 🤔', { silent: true });
    }
  }

  /* ── 말풍선 ──────────────────────────────────── */

  var bubTimer = null;
  var lastSpeakAt = 0;

  function say(text, opts) {
    opts = opts || {};
    var b = $('pet-bubble');
    setText('pet-bubble-tx', text);
    if (b) {
      b.classList.add('show');
      if (bubTimer) clearTimeout(bubTimer);
      bubTimer = setTimeout(function () { b.classList.remove('show'); }, opts.ms || Math.min(5500, 3000 + text.length * 60));
    }
    if (SD.petSound === false || opts.silent) return;
    var now = Date.now();
    if (now - lastSpeakAt < 1200) return;      // 말이 겹치지 않게
    lastSpeakAt = now;
    App.speak(plain(text), 'ko-KR', { rate: 0.95, pitch: 1.15 });
  }

  /* ── 움직임·파티클 ───────────────────────────── */

  function anim(cls, ms) {
    var w = document.querySelector('.hero-wrap');
    if (!w) return;
    w.classList.remove(cls);
    void w.offsetWidth;
    w.classList.add(cls);
    setTimeout(function () { w.classList.remove(cls); }, ms || 700);
  }
  function bounce() { anim('pop', 700); }
  function nom() { anim('nom', 720); }
  function shakeChar() { anim('shake', 420); }

  function burst(emojis, count) {
    var host = document.querySelector('.hero-wrap');
    if (!host) return;
    var n = count || 6;
    var made = [];
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'pet-fx';
      s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      s.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 130) + 'px');
      s.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 70) + 'deg');
      s.style.left = (50 + (Math.random() - 0.5) * 34) + '%';
      s.style.top = (34 + Math.random() * 26) + '%';
      s.style.fontSize = Math.round(15 + Math.random() * 13) + 'px';
      s.style.animationDelay = Math.round(i * 45) + 'ms';
      host.appendChild(s);
      made.push(s);
    }
    setTimeout(function () {
      for (var j = 0; j < made.length; j++) {
        if (made[j].parentNode) made[j].parentNode.removeChild(made[j]);
      }
    }, 1800);
  }

  /* ── 교감 동작 ───────────────────────────────── */

  var lastTapAt = 0;

  function tapLine() {
    if (SD.petHunger < 28) return pick(LINES.hungry);
    if (SD.petHappy < 28) return pick(LINES.lonely);
    return pick(LINES.hello);
  }

  // 히어로 캐릭터를 톡톡 눌렀을 때 (친밀도 아주 조금 + 말풍선 + 하트)
  function tap() {
    var now = Date.now();
    var gain = (now - lastTapAt > 2600) ? TAP_HAPPY : 0;
    if (gain) {
      lastTapAt = now;
      tick();
      SD.petHappy = clamp(SD.petHappy + gain);
      SD.petPets = (SD.petPets || 0) + 1;
      App.writeSave();
      refresh();
      if (SD.petHappy >= 100) { say(pick(LINES.maxHappy)); }
      else { say(tapLine()); }
    } else {
      say(tapLine(), { silent: true });
    }
    bounce();
    burst(['❤️', '💖', '⭐', '✨', '💫'], 6);
    U.beep('ok');
  }

  // 💖 쓰다듬기
  function pet() {
    tick();
    SD.petHappy = clamp(SD.petHappy + PET_HAPPY);
    SD.petPets = (SD.petPets || 0) + 1;
    App.writeSave();
    refresh();
    bounce();
    burst(['❤️', '💖', '✨', '⭐'], 7);
    U.beep('ok');
    say(SD.petHappy >= 100 ? pick(LINES.maxHappy) : pick(LINES.pet));
  }

  // 🍎 간식 주기
  function feed() {
    tick();
    refillFree();

    if (!(SD.petTreats > 0)) {
      App.writeSave();
      refresh();
      shakeChar();
      U.beep('ng');
      say(pick(LINES.noTreat));
      return;
    }
    if (SD.petHunger >= 97) {
      U.beep('ng');
      say(pick(LINES.full));
      return;
    }

    var snack = snackOf();
    SD.petTreats -= 1;
    SD.petHunger = clamp(SD.petHunger + snack.hunger);
    SD.petHappy = clamp(SD.petHappy + snack.happy);
    SD.petFed = (SD.petFed || 0) + 1;
    App.writeSave();
    refresh();

    nom();
    burst([snack.em, '😋', '❤️', '✨'], 7);
    U.beep('ok');
    say(pick(LINES.feed));

    // 교감하면 캐릭터도 조금씩 자란다(경험치 +1, 스티커는 그대로).
    App.addExp(1);
    if (window.Mission) window.Mission.add('feed');
  }

  /* ── 이름 짓기 ───────────────────────────────── */

  function rename() {
    var m = $('pet-name-modal');
    var i = $('pet-name-input');
    if (i) i.value = SD.petName;
    if (m) m.classList.add('show');
    setTimeout(function () {
      try { if (i) { i.focus(); i.select(); } } catch (e) {}
    }, 140);
  }

  function renameClose() {
    var m = $('pet-name-modal');
    if (m) m.classList.remove('show');
  }

  function renameSave() {
    var i = $('pet-name-input');
    var v = i ? String(i.value || '').trim().slice(0, MAX_NAME) : '';
    if (!v) v = SD.petName || DEFAULT_NAME;
    SD.petName = v;
    App.writeSave();
    renameClose();
    refresh();
    say('이제 내 이름은 ' + v + '! 반가워! 💖');
  }

  /* ── 소리 켜기/끄기 ──────────────────────────── */

  function toggleSound() {
    SD.petSound = (SD.petSound === false);
    App.writeSave();
    refresh();
    if (SD.petSound) {
      U.beep('ok');
      App.speak('소리를 켰어요. 안녕!', 'ko-KR', { rate: 0.95, pitch: 1.15 });
    } else if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  /* ── 시작 ────────────────────────────────────── */

  normalize();
  tick();
  App.writeSave();
  refresh();

  var ini = $('pet-name-input');
  if (ini) {
    ini.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); renameSave(); }
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      tick();
      if (refillFree()) App.writeSave();
      refresh();
    }
  });

  // 오래 놀지 못했으면 홈에 들어오자마자 살짝 알려 준다.
  setTimeout(function () {
    if (SD.petHunger < 28) say(pick(LINES.hungry));
  }, 1500);

  window.Pet = {
    refresh: refresh,
    tap: tap,
    feed: feed,
    pet: pet,
    rename: rename,
    renameSave: renameSave,
    renameClose: renameClose,
    toggleSound: toggleSound,
    playRps: playRps,
    answerQuiz: answerQuiz,
    _qa: function () {
      var bond = bondOf();
      return {
        name: SD.petName, hunger: Math.round(SD.petHunger), happy: Math.round(SD.petHappy),
        treats: SD.petTreats, fed: SD.petFed, pets: SD.petPets, sound: SD.petSound,
        level: SD.petLevel, snack: SD.petSnack, bond: bond.cur.name, bondN: bond.n,
        streak: SD.petStreak, rps: SD.petRps, quizN: SD.petQuizN
      };
    }
  };
})();
