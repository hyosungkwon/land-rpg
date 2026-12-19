/* kids-app/js/stats.js — 📈 플레이 통계 · ⭐ 별점 · ⚙️ 부모 설정
   · 게임별 실행 횟수 / 플레이 시간 / 다시 연 횟수 / 별점(1~3)을 로컬에만 기록한다.
     외부 전송 없음. 저장은 core.js 의 SD(kidsapp4)에 새 필드만 추가한다:
       playStats      { v:1, games:{ [id]: {starts, ends, reopens, totalMs,
                        todayDate, todayStarts, todayReopens, todayMs,
                        lastStartAt, lastEndAt, name, emoji,
                        stars:{count, sum, last, lastAt, lastDate} } } }
       parentSettings { difficulty:'easy|normal|hard', dailyLimitMin:0,
                        sound:true, tts:true }
       dailyAlert     { date, shown, snoozes, snoozeUntilDayMs, rested }
     예전 저장본에는 없어도 기본값으로 채워지므로 세이브 호환이 유지된다.
   · "다시 연 횟수" 정의: 같은 날, 같은 게임을 두 번째부터 다시 시작한 횟수.
     (오늘 첫 실행은 세지 않고, 그날의 재실행마다 1씩 쌓인다.)
   · 하루 사용 시간 알림: parent.js 가 재는 오늘 놀이 시간(SD.dayMs)이
     설정한 분에 닿으면 부드러운 쉬는 시간 팝업을 띄운다. 강제 차단이 아니며
     "10분 더 놀고 쉴래요"(연장, 반복 가능) / "지금 쉴래요"(그날은 다시 안 띄움)
     중 고를 수 있다. 기존 세션 타이머(parent.js)와는 별개로 동작한다.
   · 효과음/읽어주기: 이 파일이 core.js 뒤에 로드되면 Util.beep·Util.tone·
     App.speak·Util.speak 를 감싸 설정이 꺼져 있으면 소리를 내지 않는다.
     피아노 연주(music.js, Util.getAC 직접 사용)는 효과음이 아니므로 그대로 둔다.
   통합 방법(코디네이터):
     1) index.html: core.js 다음, parent.js 앞에 <script src="js/stats.js?v=...">
        sw.js CORE 에 './js/stats.js' 추가 + 캐시 버전 올리기.
     2) 게임 시작/종료: 모든 게임 스크립트가 로드된 뒤(본문 끝 인라인 스크립트)
        Stats.installAutoHooks();  한 줄이면 App.open*·Duo/Baduk/MergeGames 열기와
        App.home()/App.stopAll() 종료가 자동으로 기록된다.
        수동으로 하려면 Stats.gameStart('memory') / Stats.gameEnd('memory').
     3) 별점: 종료 팝업에서 StarRating.mountReward() 또는
        StarRating.mount(컨테이너, 'memory') / StarRating.show('memory').
     4) 난이도: 게임이 저장된 난이도가 없을 때 Settings.defaultDiff(저장값) 사용.
*/
(function () {
  'use strict';

  var MIN = 60 * 1000;
  var MAX_SESSION_MS = 4 * 60 * MIN;   // 깨진 값·켜 둔 채 방치 방지 상한
  var SNOOZE_MIN = 10;
  var DIFFS = ['easy', 'normal', 'hard'];
  var DIFF_LABEL = { easy: '😊 쉬움', normal: '🙂 보통', hard: '🔥 도전' };

  /* 게임 id → 표시 이름. 코디네이터가 다른 id 를 쓰면 Stats.register 로 등록하거나
     gameStart(id, '이름', '이모지') 로 넘기면 그 이름이 저장돼 표에 나온다. */
  var NAMES = {
    duo: ['둘이 같이하기', '🤝'], baduk: ['바둑 놀이', '⚫⚪'],
    fruit: ['과일 합치기', '🍉'], num2048: ['숫자 합치기', '🔢'],
    simon: ['순서 기억하기', '🌈'], pattern: ['패턴 완성하기', '🔷'],
    puzzle: ['그림 퍼즐', '🧩'], memory: ['기억력 카드', '🃏'],
    balloon: ['풍선 터뜨리기', '🎈'], diff: ['틀린그림찾기', '🔍'],
    maze: ['미로 탈출', '🌀'], bubble: ['거품 몬스터', '🫧'],
    stairs: ['계단 오르기', '🪜'], brick: ['벽돌깨기', '🧱'],
    snake: ['지렁이 게임', '🐍'], catch: ['과일 받기', '🍎'],
    jump: ['점프 달리기', '🦖'], mole: ['두더지 잡기', '🔨'],
    blocks: ['블록 쌓기', '🧱'], car: ['자동차 피하기', '🚗'],
    numtap: ['순서대로 숫자 누르기', '🔢'], shadow: ['그림자 맞추기', '🐾'],
    mathstudy: ['수학 공부방', '📚'], math: ['수학 카드', '🔢'],
    english: ['영어 카드', '🔤'], clock: ['시계 퀴즈', '🕐'],
    word: ['단어 퀴즈', '📝'], dict: ['받아쓰기', '✏️'],
    addq: ['덧셈 퀴즈', '➕'], life: ['생활 퀴즈', '🏠'],
    exhibit: ['전시관', '🖼️'], draw: ['그림 그리기', '🎨'],
    coloring: ['색칠하기', '🖍️'], piano: ['피아노', '🎹'],
    dress: ['옷 입히기', '👗'], fishing: ['낚시', '🎣']
  };

  var nowFn = function () { return Date.now(); };
  function now() { return nowFn(); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c;
    });
  }
  function todayKey(t) {
    var d = new Date(t == null ? now() : t);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* ── 저장 접근 (core.js 로드 순서와 무관하게 항상 같은 SD 를 본다) ── */
  var fallbackSD = {};
  function sd() {
    if (typeof window !== 'undefined') {
      if (window.App && isObj(window.App.SD)) return window.App.SD;
      if (isObj(window.SD)) return window.SD;
    }
    return fallbackSD;
  }
  function save() {
    try {
      if (typeof window !== 'undefined' && window.App && window.App.writeSave) {
        window.App.writeSave();
        return;
      }
    } catch (e) { /* 아래 폴백으로 */ }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('kidsapp4', JSON.stringify(sd()));
      }
    } catch (e) { /* 저장 실패해도 놀이는 계속 */ }
  }

  function ensureSettings() {
    var s = sd();
    if (!isObj(s.parentSettings)) s.parentSettings = {};
    var p = s.parentSettings;
    if (DIFFS.indexOf(p.difficulty) < 0) p.difficulty = 'normal';
    p.dailyLimitMin = clamp(Math.round(num(p.dailyLimitMin, 0)), 0, 600);
    if (typeof p.sound !== 'boolean') p.sound = true;
    if (typeof p.tts !== 'boolean') p.tts = true;
    return p;
  }
  function ensureStats() {
    var s = sd();
    if (!isObj(s.playStats)) s.playStats = { v: 1, games: {} };
    if (!isObj(s.playStats.games)) s.playStats.games = {};
    s.playStats.v = 1;
    return s.playStats;
  }
  function ensureDaily() {
    var s = sd();
    if (!isObj(s.dailyAlert)) s.dailyAlert = {};
    var d = s.dailyAlert, k = todayKey();
    if (d.date !== k) {
      d.date = k; d.shown = 0; d.snoozes = 0; d.snoozeUntilDayMs = 0; d.rested = false;
    }
    d.shown = Math.max(0, Math.floor(num(d.shown, 0)));
    d.snoozes = Math.max(0, Math.floor(num(d.snoozes, 0)));
    d.snoozeUntilDayMs = Math.max(0, num(d.snoozeUntilDayMs, 0));
    d.rested = !!d.rested;
    return d;
  }
  function cleanId(id) {
    id = String(id == null ? '' : id).trim().slice(0, 40);
    return id || null;
  }
  function entry(id, create) {
    var games = ensureStats().games;
    var g = games[id];
    if (!isObj(g)) {
      if (!create) return null;
      g = games[id] = {};
    }
    g.starts = Math.max(0, Math.floor(num(g.starts, 0)));
    g.ends = Math.max(0, Math.floor(num(g.ends, 0)));
    g.reopens = Math.max(0, Math.floor(num(g.reopens, 0)));
    g.totalMs = clamp(num(g.totalMs, 0), 0, 100000 * MIN);
    if (typeof g.todayDate !== 'string') g.todayDate = '';
    g.todayStarts = Math.max(0, Math.floor(num(g.todayStarts, 0)));
    g.todayReopens = Math.max(0, Math.floor(num(g.todayReopens, 0)));
    g.todayMs = clamp(num(g.todayMs, 0), 0, 24 * 60 * MIN);
    g.lastStartAt = Math.max(0, num(g.lastStartAt, 0));
    g.lastEndAt = Math.max(0, num(g.lastEndAt, 0));
    if (typeof g.name !== 'string') g.name = '';
    if (typeof g.emoji !== 'string') g.emoji = '';
    if (!isObj(g.stars)) g.stars = {};
    g.stars.count = Math.max(0, Math.floor(num(g.stars.count, 0)));
    g.stars.sum = clamp(num(g.stars.sum, 0), 0, g.stars.count * 3);
    g.stars.last = clamp(Math.floor(num(g.stars.last, 0)), 0, 3);
    g.stars.lastAt = Math.max(0, num(g.stars.lastAt, 0));
    if (typeof g.stars.lastDate !== 'string') g.stars.lastDate = '';
    return g;
  }
  function rollToday(g) {
    var k = todayKey();
    if (g.todayDate !== k) {
      g.todayDate = k; g.todayStarts = 0; g.todayReopens = 0; g.todayMs = 0;
    }
  }
  function nameOf(id, g) {
    if (g && g.name) return { name: g.name, emoji: g.emoji || '🎮' };
    var n = NAMES[id];
    return n ? { name: n[0], emoji: n[1] } : { name: id, emoji: '🎮' };
  }

  /* ── 플레이 세션 ─────────────────────────────────── */
  var session = null;   // {id, startedAt, segmentAt(null=일시정지), accumMs}
  function segmentMs() {
    if (!session || session.segmentAt == null) return 0;
    return clamp(now() - session.segmentAt, 0, MAX_SESSION_MS);
  }
  function sessionMs() {
    return session ? clamp(session.accumMs + segmentMs(), 0, MAX_SESSION_MS) : 0;
  }
  function pauseSession() {
    if (session && session.segmentAt != null) {
      session.accumMs = sessionMs();
      session.segmentAt = null;
    }
  }
  function resumeSession() {
    if (session && session.segmentAt == null) session.segmentAt = now();
  }

  function gameStart(id, name, emoji) {
    id = cleanId(id);
    if (!id) return null;
    /* 같은 게임이 이미 돌고 있으면 중복 호출(자동 훅+수동 훅)로 보고 무시.
       단, 3초 넘게 지난 재진입은 "다시 연" 것으로 기록한다. */
    if (session && session.id === id && now() - session.startedAt < 3000) {
      return snapshot(id);
    }
    if (session) gameEnd(session.id);
    var g = entry(id, true);
    rollToday(g);
    if (name) g.name = String(name).slice(0, 30);
    if (emoji) g.emoji = String(emoji).slice(0, 8);
    var reopen = g.todayStarts >= 1;
    g.starts += 1;
    g.todayStarts += 1;
    if (reopen) { g.reopens += 1; g.todayReopens += 1; }
    g.lastStartAt = now();
    session = { id: id, startedAt: now(), segmentAt: now(), accumMs: 0 };
    if (typeof document !== 'undefined' && document.hidden) pauseSession();
    save();
    return snapshot(id);
  }

  function gameEnd(id) {
    id = cleanId(id) || (session && session.id);
    if (!id || !session || session.id !== id) return null;
    var ms = sessionMs();
    var g = entry(id, true);
    rollToday(g);
    g.ends += 1;
    g.totalMs = clamp(g.totalMs + ms, 0, 100000 * MIN);
    g.todayMs = clamp(g.todayMs + ms, 0, 24 * 60 * MIN);
    g.lastEndAt = now();
    session = null;
    save();
    checkDaily();
    return snapshot(id);
  }

  function snapshot(id) {
    var g = entry(id, false);
    if (!g) return null;
    rollToday(g);
    var nm = nameOf(id, g);
    var liveMs = (session && session.id === id) ? sessionMs() : 0;
    return {
      id: id, name: nm.name, emoji: nm.emoji,
      starts: g.starts, ends: g.ends, reopens: g.reopens,
      totalMs: g.totalMs + liveMs,
      todayStarts: g.todayStarts, todayReopens: g.todayReopens,
      todayMs: g.todayMs + liveMs,
      lastStartAt: g.lastStartAt, lastEndAt: g.lastEndAt,
      playing: !!(session && session.id === id),
      stars: ratingOf(g)
    };
  }
  function ratingOf(g) {
    var c = g.stars.count;
    return {
      count: c, sum: g.stars.sum,
      avg: c ? Math.round((g.stars.sum / c) * 10) / 10 : 0,
      last: g.stars.last, lastAt: g.stars.lastAt, lastDate: g.stars.lastDate
    };
  }
  function all() {
    var games = ensureStats().games, out = [];
    Object.keys(games).forEach(function (id) {
      var s = snapshot(id);
      if (s && (s.starts > 0 || s.stars.count > 0)) out.push(s);
    });
    return out.sort(function (a, b) {
      return (b.totalMs - a.totalMs) || (b.starts - a.starts) || (a.id < b.id ? -1 : 1);
    });
  }
  function todaySummary() {
    var list = all(), t = { starts: 0, reopens: 0, ms: 0, games: 0, rated: 0 };
    list.forEach(function (s) {
      t.starts += s.todayStarts; t.reopens += s.todayReopens; t.ms += s.todayMs;
      if (s.todayStarts > 0) t.games += 1;
      t.rated += s.stars.count;
    });
    t.dayMs = Math.max(0, num(sd().dayMs, 0));
    return t;
  }
  function formatMs(ms) {
    ms = Math.max(0, num(ms, 0));
    if (ms < MIN) return Math.round(ms / 1000) + '초';
    var m = Math.round(ms / MIN);
    if (m < 60) return m + '분';
    var h = Math.floor(m / 60), r = m % 60;
    return h + '시간' + (r ? ' ' + r + '분' : '');
  }

  /* ── ⭐ 별점 기록 ────────────────────────────────── */
  function rate(id, stars) {
    id = cleanId(id) || (session && session.id);
    stars = clamp(Math.round(num(stars, 0)), 0, 3);
    if (!id || stars < 1) return null;
    var g = entry(id, true);
    g.stars.count += 1;
    g.stars.sum += stars;
    g.stars.last = stars;
    g.stars.lastAt = now();
    g.stars.lastDate = todayKey();
    save();
    return ratingOf(g);
  }
  function rating(id) {
    id = cleanId(id);
    var g = id && entry(id, false);
    return g ? ratingOf(g) : { count: 0, sum: 0, avg: 0, last: 0, lastAt: 0, lastDate: '' };
  }

  /* ── 부모 화면 표 ────────────────────────────────── */
  function starText(r) {
    if (!r || !r.count) return '—';
    return '⭐' + r.avg.toFixed(1) + ' (' + r.count + '번)';
  }
  function tableHtml() {
    var list = all();
    if (!list.length) {
      return '<div class="ps-empty">아직 기록이 없어요. 게임을 한 번 열면 여기에 쌓여요.</div>';
    }
    var rows = list.map(function (s) {
      return '<tr>' +
        '<td class="ps-name">' + esc(s.emoji) + ' ' + esc(s.name) +
          '<small>오늘 ' + s.todayStarts + '번 · ' + formatMs(s.todayMs) + '</small></td>' +
        '<td>' + s.starts + '</td><td>' + s.reopens + '</td>' +
        '<td>' + formatMs(s.totalMs) + '</td>' +
        '<td class="ps-star">' + starText(s.stars) + '</td></tr>';
    }).join('');
    var t = todaySummary();
    return '<div class="ps-sum">오늘 게임 ' + t.games + '종 · 실행 ' + t.starts +
      '번 · 다시 연 ' + t.reopens + '번 · 게임 시간 ' + formatMs(t.ms) + '</div>' +
      '<table class="ps-table"><thead><tr><th>게임</th><th>실행</th><th>다시 연</th>' +
      '<th>시간</th><th>별점</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="ps-tip">다시 연 횟수 = 같은 날 같은 게임을 두 번째부터 다시 연 횟수예요. ' +
      '별점은 게임이 끝날 때 아이가 누른 좋아요(⭐1~3)예요.</div>';
  }
  function renderTable(el) {
    injectStyle();
    var html = tableHtml();
    var node = (typeof el === 'string' && typeof document !== 'undefined')
      ? document.getElementById(el) : el;
    if (node) node.innerHTML = html;
    return html;
  }
  function reset() {
    session = null;
    sd().playStats = { v: 1, games: {} };
    save();
  }

  /* ── ⚙️ 부모 설정 ────────────────────────────────── */
  var listeners = [];
  var Settings = {
    get: function () {
      var p = ensureSettings();
      return {
        difficulty: p.difficulty, dailyLimitMin: p.dailyLimitMin,
        sound: p.sound, tts: p.tts
      };
    },
    set: function (patch) {
      if (!isObj(patch)) return Settings.get();
      var p = ensureSettings(), before = Settings.get();
      if (DIFFS.indexOf(patch.difficulty) >= 0) p.difficulty = patch.difficulty;
      if (patch.dailyLimitMin != null) {
        p.dailyLimitMin = clamp(Math.round(num(patch.dailyLimitMin, 0)), 0, 600);
        if (p.dailyLimitMin !== before.dailyLimitMin) {
          /* 부모가 기준을 바꾸면 그날 알림을 다시 무장한다(쉼/연장 상태 초기화) */
          var d = ensureDaily();
          d.rested = false; d.snoozeUntilDayMs = 0;
        }
      }
      if (typeof patch.sound === 'boolean') p.sound = patch.sound;
      if (typeof patch.tts === 'boolean') {
        p.tts = patch.tts;
        if (!p.tts) cancelSpeak();
      }
      save();
      installSoundHooks();
      var after = Settings.get();
      listeners.slice().forEach(function (fn) {
        try { fn(after, before); } catch (e) { /* 리스너 오류가 설정을 막지 않는다 */ }
      });
      return after;
    },
    difficulty: function () { return ensureSettings().difficulty; },
    difficultyLabel: function () { return DIFF_LABEL[Settings.difficulty()]; },
    dailyLimitMin: function () { return ensureSettings().dailyLimitMin; },
    soundOn: function () { return ensureSettings().sound; },
    ttsOn: function () { return ensureSettings().tts; },
    /* 게임에 저장된 난이도가 있으면 그걸, 없으면 부모 기본 난이도를 쓴다.
       예) var diff = Settings.defaultDiff(SD.arcadeDiff && SD.arcadeDiff[id]); */
    defaultDiff: function (saved) {
      return DIFFS.indexOf(saved) >= 0 ? saved : Settings.difficulty();
    },
    onChange: function (fn) {
      if (typeof fn === 'function') listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }
  };

  /* ── 효과음·읽어주기 게이트 ──────────────────────── */
  function cancelSpeak() {
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch (e) { /* 무시 */ }
  }
  function wrapSound(obj, key, isOn) {
    if (!obj || typeof obj[key] !== 'function' || obj[key]._psWrapped) return;
    var orig = obj[key];
    var wrapped = function () {
      if (!isOn()) return false;
      return orig.apply(this, arguments);
    };
    wrapped._psWrapped = true;
    wrapped._psOrig = orig;
    obj[key] = wrapped;
  }
  function installSoundHooks() {
    if (typeof window === 'undefined') return;
    wrapSound(window.Util, 'beep', Settings.soundOn);
    wrapSound(window.Util, 'tone', Settings.soundOn);
    wrapSound(window.App, 'speak', Settings.ttsOn);
    wrapSound(window.Util, 'speak', Settings.ttsOn);
  }

  /* ── 🌙 하루 사용 시간 알림 ──────────────────────── */
  var dailyShowing = false;
  function dailyState() {
    var d = ensureDaily();
    return {
      date: d.date, shown: d.shown, snoozes: d.snoozes, rested: d.rested,
      snoozeUntilDayMs: d.snoozeUntilDayMs,
      limitMin: Settings.dailyLimitMin(),
      todayMs: Math.max(0, num(sd().dayMs, 0)),
      showing: dailyShowing
    };
  }
  function checkDaily(opts) {
    opts = opts || {};
    var limit = Settings.dailyLimitMin();
    if (limit <= 0 || dailyShowing) return false;
    var d = ensureDaily();
    if (d.rested) return false;
    var dayMs = Math.max(0, num(sd().dayMs, 0));
    if (dayMs < limit * MIN || dayMs < d.snoozeUntilDayMs) return false;
    if (!opts.force && typeof document !== 'undefined') {
      if (document.hidden) return false;
      /* 부모 메뉴를 보는 중에는 팝업을 겹치지 않는다(닫은 뒤 다음 점검에서 뜬다) */
      if (document.querySelector && document.querySelector('#parent-modal.show')) return false;
    }
    return showDailyAlert();
  }
  function showDailyAlert() {
    var d = ensureDaily();
    d.shown += 1;
    save();
    dailyShowing = true;
    if (typeof document === 'undefined' || !document.body) {
      /* DOM 없는 환경(테스트): 표시로 치고 연장 상태로 둔다 */
      dailyShowing = false;
      return true;
    }
    injectStyle();
    var old = document.getElementById('ps-daily-overlay');
    if (old) old.remove();
    var limit = Settings.dailyLimitMin();
    var wrap = document.createElement('div');
    wrap.id = 'ps-daily-overlay';
    wrap.className = 'ps-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '쉬는 시간 안내');
    wrap.innerHTML =
      '<div class="ps-card">' +
      '<div class="ps-moon">🌙 ✨</div>' +
      '<div class="ps-title">오늘 ' + limit + '분 신나게 놀았어요!</div>' +
      '<div class="ps-msg">눈도 잠깐 쉬면 더 반짝여요.<br>조금 더 놀고 쉴까요, 지금 쉴까요?</div>' +
      '<div class="ps-btns">' +
      '<button type="button" class="ps-btn ps-snooze" data-act="snooze">⏰ ' + SNOOZE_MIN + '분 더 놀고 쉴래요</button>' +
      '<button type="button" class="ps-btn ps-rest" data-act="rest">🏠 지금 쉴래요</button>' +
      '</div></div>';
    document.body.appendChild(wrap);
    if (typeof window !== 'undefined' && window.BackNav && window.BackNav.sync) {
      try { window.BackNav.sync('modal'); } catch (e) { /* 무시 */ }
    }
    try {
      if (window.Util && window.Util.beep) window.Util.beep('ok');
      if (window.App && window.App.speak) {
        window.App.speak('오늘 신나게 놀았어요. 눈도 잠깐 쉬면 더 반짝여요.', 'ko-KR',
          { rate: 0.92, pitch: 1.02 });
      }
    } catch (e) { /* 소리 실패가 팝업을 막지 않는다 */ }
    wrap.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      if (btn.getAttribute('data-act') === 'snooze') snoozeDaily();
      else restDaily();
    });
    var first = wrap.querySelector('.ps-snooze');
    if (first && first.focus) first.focus();
    return true;
  }
  function closeDailyAlert() {
    dailyShowing = false;
    if (typeof document !== 'undefined') {
      var ov = document.getElementById('ps-daily-overlay');
      if (ov) ov.remove();
    }
  }
  function snoozeDaily() {
    var d = ensureDaily();
    d.snoozes += 1;
    d.snoozeUntilDayMs = Math.max(0, num(sd().dayMs, 0)) + SNOOZE_MIN * MIN;
    save();
    closeDailyAlert();
    return dailyState();
  }
  function restDaily() {
    var d = ensureDaily();
    d.rested = true;
    save();
    closeDailyAlert();
    if (typeof window !== 'undefined' && window.App && window.App.home) {
      try { window.App.home(); } catch (e) { /* 무시 */ }
    }
    return dailyState();
  }

  /* ── ⭐ 별점 컴포넌트 ────────────────────────────── */
  var STAR_LABELS = ['조금 좋아요', '좋아요', '최고예요!'];
  var STAR_FACES = ['🙂', '😊', '🤩'];
  function starHtml(gameId, opts) {
    opts = opts || {};
    var btns = [1, 2, 3].map(function (n) {
      return '<button type="button" class="ps-star-btn" data-stars="' + n + '" ' +
        'aria-label="별 ' + n + '개, ' + STAR_LABELS[n - 1] + '">' +
        '<span class="ps-star-ico">☆</span>' +
        '<span class="ps-star-lbl">' + STAR_FACES[n - 1] + ' ' + STAR_LABELS[n - 1] + '</span>' +
        '</button>';
    }).join('');
    return '<div class="ps-rate" data-game="' + esc(gameId || '') + '">' +
      '<div class="ps-rate-title">' + esc(opts.title || '이 놀이, 어땠어요?') + '</div>' +
      '<div class="ps-rate-row">' + btns + '</div>' +
      '<div class="ps-rate-thanks" aria-live="polite"></div></div>';
  }
  /* 컨테이너(엘리먼트 또는 id)에 별 3개 버튼을 붙인다.
     한 번 누르면 기록되고 감사 연출 뒤 버튼이 잠긴다(중복 기록 방지).
     opts: {title, onRate(stars, rating), confetti:true} */
  function mountStars(el, gameId, opts) {
    opts = opts || {};
    injectStyle();
    var node = (typeof el === 'string' && typeof document !== 'undefined')
      ? document.getElementById(el) : el;
    if (!node) return null;
    gameId = cleanId(gameId) || (session && session.id);
    node.innerHTML = starHtml(gameId, opts);
    var root = node.querySelector ? node.querySelector('.ps-rate') : null;
    if (!root) return null;
    var done = false;
    root.addEventListener('click', function (e) {
      if (done) return;
      var btn = e.target && e.target.closest ? e.target.closest('[data-stars]') : null;
      if (!btn) return;
      done = true;
      var n = clamp(Math.round(num(Number(btn.getAttribute('data-stars')), 0)), 1, 3);
      var r = gameId ? rate(gameId, n) : null;
      var btns = root.querySelectorAll('.ps-star-btn');
      for (var i = 0; i < btns.length; i++) {
        var on = i < n;
        btns[i].classList.toggle('on', on);
        btns[i].disabled = true;
        var ico = btns[i].querySelector('.ps-star-ico');
        if (ico) ico.textContent = on ? '⭐' : '☆';
      }
      var thanks = root.querySelector('.ps-rate-thanks');
      if (thanks) {
        thanks.textContent = n === 3 ? '🤩 최고예요! 알려 줘서 고마워요! 💖'
          : (n === 2 ? '😊 좋아요! 알려 줘서 고마워요! 💖' : '🙂 알려 줘서 고마워요! 💖');
      }
      try {
        if (typeof window !== 'undefined' && window.Util) {
          if (window.Util.beep) window.Util.beep(n === 3 ? 'win' : 'combo');
          if (opts.confetti && window.Util.doConfetti) window.Util.doConfetti();
        }
      } catch (err) { /* 연출 실패가 기록을 막지 않는다 */ }
      if (opts.onRate) {
        try { opts.onRate(n, r); } catch (err) { /* 무시 */ }
      }
    });
    return { el: root, gameId: gameId, rated: function () { return done; } };
  }
  /* 어디서든 부를 수 있는 별점 팝업. opts: {title, onRate, onClose} */
  function showStars(gameId, opts) {
    opts = opts || {};
    if (typeof document === 'undefined' || !document.body) return null;
    injectStyle();
    gameId = cleanId(gameId) || (session && session.id);
    var old = document.getElementById('ps-star-overlay');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'ps-star-overlay';
    wrap.className = 'ps-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '놀이 별점');
    wrap.innerHTML = '<div class="ps-card"><div id="ps-star-slot"></div>' +
      '<button type="button" class="ps-btn ps-close">닫기</button></div>';
    document.body.appendChild(wrap);
    function close() {
      wrap.remove();
      if (opts.onClose) { try { opts.onClose(); } catch (e) { /* 무시 */ } }
    }
    wrap.querySelector('.ps-close').addEventListener('click', close);
    var mounted = mountStars(wrap.querySelector('#ps-star-slot'), gameId, {
      title: opts.title,
      confetti: opts.confetti,
      onRate: function (n, r) {
        if (opts.onRate) opts.onRate(n, r);
        setTimeout(close, 1400);
      }
    });
    return mounted;
  }
  /* 종료 팝업(#sp .sp-card) 안에 별점을 끼워 넣는다.
     코디네이터가 core.js earnReward/showSp 끝에서 StarRating.mountReward() 호출.
     기본은 같은 게임 하루 1회만 묻는다(opts.oncePerDay=false 로 매번 묻기). */
  function mountReward(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return false;
    var card = document.querySelector('#sp .sp-card');
    if (!card) return false;
    var gameId = cleanId(opts.gameId) || (session && session.id);
    var slot = document.getElementById('ps-star-slot-reward');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'ps-star-slot-reward';
      var btn = card.querySelector('button');
      if (btn) card.insertBefore(slot, btn);
      else card.appendChild(slot);
    }
    if (!gameId) { slot.innerHTML = ''; return false; }
    if (opts.oncePerDay !== false && rating(gameId).lastDate === todayKey()) {
      slot.innerHTML = '';
      return false;
    }
    mountStars(slot, gameId, opts);
    return true;
  }

  /* ── 자동 훅 (게임 파일들을 일일이 고치지 않는 통합 경로) ── */
  var OPEN_MAP = [
    ['App', 'openPuzzle', 'puzzle'], ['App', 'openMemory', 'memory'],
    ['App', 'openBalloon', 'balloon'], ['App', 'openDiff', 'diff'],
    ['App', 'openMaze', 'maze'], ['App', 'openFishing', 'fishing'],
    ['App', 'openMath', 'math'], ['App', 'openMathStudy', 'mathstudy'],
    ['App', 'openEnglish', 'english'], ['App', 'openClock', 'clock'],
    ['App', 'openWord', 'word'], ['App', 'openDict', 'dict'],
    ['App', 'openAddq', 'addq'], ['App', 'openColoring', 'coloring'],
    ['App', 'openPiano', 'piano'], ['App', 'openDress', 'dress'],
    ['App', 'openDraw', 'draw'], ['App', 'openLife', 'life'],
    ['App', 'openBubble', 'bubble'], ['App', 'openStairs', 'stairs'],
    ['App', 'openBrick', 'brick'], ['App', 'openSnake', 'snake'],
    ['App', 'openCatch', 'catch'], ['App', 'openJump', 'jump'],
    ['App', 'openMole', 'mole'], ['App', 'openBlocks', 'blocks'],
    ['App', 'openCar', 'car'], ['App', 'openNumtap', 'numtap'],
    ['App', 'openShadow', 'shadow'], ['App', 'openBaduk', 'baduk'],
    ['App', 'openFruit', 'fruit'],
    ['Duo', 'open', 'duo'], ['Baduk', 'open', 'baduk'],
    ['MergeGames', 'openFruit', 'fruit'], ['MergeGames', 'openNum', 'num2048'],
    ['MergeGames', 'openSimon', 'simon'], ['MergeGames', 'openPattern', 'pattern'],
    ['Exhibit', 'open', 'exhibit'], ['MathStudy', 'open', 'mathstudy'],
    ['MathStudy', 'openCourse', 'mathstudy']
  ];
  function installAutoHooks(extra) {
    if (typeof window === 'undefined') return 0;
    var hooked = 0;
    OPEN_MAP.concat(Array.isArray(extra) ? extra : []).forEach(function (row) {
      var obj = window[row[0]], key = row[1], id = row[2];
      if (!obj || typeof obj[key] !== 'function' || obj[key]._psHooked) return;
      var orig = obj[key];
      var wrapped = function () {
        var r = orig.apply(this, arguments);
        try { gameStart(id); } catch (e) { /* 통계 실패가 게임을 막지 않는다 */ }
        return r;
      };
      wrapped._psHooked = true;
      wrapped._psOrig = orig;
      obj[key] = wrapped;
      hooked += 1;
    });
    /* 홈 복귀·화면 이탈이 곧 게임 종료다(core.js home/stopAll) */
    ['home', 'stopAll'].forEach(function (key) {
      var obj = window.App;
      if (!obj || typeof obj[key] !== 'function' || obj[key]._psHooked) return;
      var orig = obj[key];
      var wrapped = function () {
        try { if (session) gameEnd(session.id); } catch (e) { /* 무시 */ }
        return orig.apply(this, arguments);
      };
      wrapped._psHooked = true;
      wrapped._psOrig = orig;
      obj[key] = wrapped;
      hooked += 1;
    });
    return hooked;
  }

  /* ── 스타일 (style.css 를 건드리지 않고 한 번만 주입) ── */
  var styleDone = false;
  function injectStyle() {
    if (styleDone || typeof document === 'undefined' || !document.head) return;
    styleDone = true;
    var st = document.createElement('style');
    st.id = 'ps-style';
    st.textContent =
      '.ps-sum{font-family:Jua,sans-serif;font-size:.68rem;color:#5b4a7a;text-align:center;' +
      'line-height:1.5;margin-bottom:7px;word-break:keep-all;}' +
      '.ps-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:.68rem;color:#4a3a66;}' +
      '.ps-table th{font-family:Jua,sans-serif;font-weight:normal;color:#8d7fac;padding:4px 2px;' +
      'border-bottom:2px solid #e3d9f2;text-align:center;}' +
      '.ps-table td{padding:5px 2px;border-bottom:1px solid #efe9fa;text-align:center;' +
      'vertical-align:middle;word-break:keep-all;overflow-wrap:anywhere;}' +
      '.ps-table th:first-child{width:34%;}.ps-table th:nth-child(2){width:11%;}' +
      '.ps-table th:nth-child(3){width:14%;}.ps-table th:nth-child(4){width:16%;}' +
      '.ps-table th:nth-child(5){width:25%;}' +
      '.ps-table td.ps-name{text-align:left;font-family:Jua,sans-serif;}' +
      '.ps-table td.ps-name small{display:block;font-size:.58rem;color:#9b8bb4;}' +
      '.ps-table td.ps-star{font-family:Jua,sans-serif;color:#c2185b;}' +
      '.ps-tip,.ps-empty{font-size:.62rem;color:#9b8bb4;line-height:1.5;margin-top:7px;' +
      'text-align:center;word-break:keep-all;}' +
      '.ps-overlay{position:fixed;inset:0;z-index:1500;display:flex;align-items:center;' +
      'justify-content:center;background:rgba(43,28,80,.45);padding:16px;box-sizing:border-box;}' +
      '.ps-card{width:100%;max-width:340px;box-sizing:border-box;background:#fff;border-radius:24px;' +
      'padding:20px 16px 16px;text-align:center;box-shadow:0 12px 32px rgba(43,28,80,.3);}' +
      '.ps-moon{font-size:2rem;line-height:1.2;}' +
      '.ps-title{font-family:Jua,sans-serif;font-size:1.05rem;color:#3b2560;margin:6px 0 4px;' +
      'word-break:keep-all;}' +
      '.ps-msg{font-size:.82rem;color:#7a6a92;line-height:1.55;margin-bottom:14px;word-break:keep-all;}' +
      '.ps-btns{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;}' +
      '.ps-btn{min-width:0;min-height:48px;border:none;border-radius:14px;padding:11px 8px;' +
      'font-family:Jua,sans-serif;font-size:.88rem;cursor:pointer;word-break:keep-all;' +
      'overflow-wrap:anywhere;}' +
      '.ps-btn:active{transform:scale(.97);}' +
      '.ps-snooze{background:linear-gradient(135deg,#7c4dff,#c2185b);color:#fff;}' +
      '.ps-rest{background:#efe9fa;color:#5b4a7a;}' +
      '.ps-close{background:#efe9fa;color:#5b4a7a;width:100%;margin-top:10px;}' +
      '.ps-rate{margin:4px 0 2px;}' +
      '.ps-rate-title{font-family:Jua,sans-serif;font-size:.92rem;color:#5b4a7a;margin-bottom:8px;' +
      'word-break:keep-all;}' +
      '.ps-rate-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;}' +
      '.ps-star-btn{min-width:0;min-height:64px;border:2px solid #e3d9f2;background:#f8f5ff;' +
      'border-radius:16px;padding:7px 2px;cursor:pointer;font-family:Jua,sans-serif;' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;}' +
      '.ps-star-btn:active{transform:scale(.94);}' +
      '.ps-star-btn.on{background:#fff3c4;border-color:#ffb300;}' +
      '.ps-star-btn:disabled{opacity:1;cursor:default;}' +
      '.ps-star-ico{font-size:1.7rem;line-height:1.15;}' +
      '.ps-star-btn.on .ps-star-ico{animation:ps-pop .45s ease;}' +
      '.ps-star-lbl{font-size:.66rem;color:#7a6a92;word-break:keep-all;overflow-wrap:anywhere;' +
      'line-height:1.25;}' +
      '.ps-rate-thanks{min-height:1.3em;font-family:Jua,sans-serif;font-size:.8rem;color:#c2185b;' +
      'margin-top:8px;word-break:keep-all;}' +
      '@keyframes ps-pop{0%{transform:scale(.4) rotate(-14deg);}60%{transform:scale(1.35) rotate(8deg);}' +
      '100%{transform:scale(1);}}' +
      '@media (prefers-reduced-motion:reduce){.ps-star-btn.on .ps-star-ico{animation:none;}}';
    document.head.appendChild(st);
  }

  /* ── 시작 ────────────────────────────────────────── */
  ensureSettings();
  ensureStats();
  ensureDaily();
  installSoundHooks();
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        pauseSession();
        if (session) {
          /* 앱을 닫아도 지금까지의 시간을 잃지 않게 중간 저장한다 */
          var g = entry(session.id, true);
          rollToday(g);
          g.totalMs = clamp(g.totalMs + session.accumMs, 0, 100000 * MIN);
          g.todayMs = clamp(g.todayMs + session.accumMs, 0, 24 * 60 * MIN);
          session.accumMs = 0;
          save();
        }
      } else {
        resumeSession();
        checkDaily();
      }
    });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', function () {
      if (session) gameEnd(session.id);
    });
  }
  if (typeof setInterval !== 'undefined') {
    var dailyTimer = setInterval(function () { checkDaily(); }, 15000);
    if (dailyTimer && typeof dailyTimer.unref === 'function') dailyTimer.unref();
  }

  var Stats = {
    gameStart: gameStart,
    gameEnd: gameEnd,
    current: function () { return session ? snapshot(session.id) : null; },
    get: snapshot,
    all: all,
    today: todaySummary,
    rate: rate,
    rating: rating,
    register: function (id, name, emoji) {
      id = cleanId(id);
      if (id && name) NAMES[id] = [String(name), String(emoji || '🎮')];
    },
    formatMs: formatMs,
    tableHtml: tableHtml,
    renderTable: renderTable,
    reset: reset,
    checkDaily: checkDaily,
    dailyState: dailyState,
    snoozeDaily: snoozeDaily,
    restDaily: restDaily,
    installAutoHooks: installAutoHooks,
    NAMES: NAMES,
    _qa: function () {
      return {
        settings: Settings.get(),
        daily: dailyState(),
        current: Stats.current(),
        today: todaySummary(),
        games: all()
      };
    },
    /* 테스트용 시계 주입(결정적 검증). null 이면 실제 시계로 복귀 */
    _setNow: function (fn) { nowFn = (typeof fn === 'function') ? fn : function () { return Date.now(); }; }
  };
  var StarRating = {
    mount: mountStars,
    show: showStars,
    mountReward: mountReward,
    html: starHtml
  };

  if (typeof window !== 'undefined') {
    window.Stats = Stats;
    window.Settings = Settings;
    window.StarRating = StarRating;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { Stats: Stats, Settings: Settings, StarRating: StarRating };
  }
})();
