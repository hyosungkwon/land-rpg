/* kids-app/js/parent.js — ⏰ 사용 시간 타이머 · 👨‍👩‍👧 부모님 요약
   · 타이머: 해제 / 10분 / 15분 / 20분 / 30분. 앱을 보고 노는 동안에만 줄어든다.
   · 시간이 다 되면 화면을 막는 대신, 우리 친구가 😴 졸린 얼굴로 나와
     "오늘 신나게 놀았다~ 잠깐 눈 쉬고 나중에 또 놀자!" 하고 부드럽게 알려 준다.
   · 끄거나 늘릴 때는 부모님 확인(곱셈 한 문제)을 거친다.
   · 같은 화면에서 오늘의 놀이 요약(학습 문제·그린 작품·미션·놀이 시간)을 보여 준다.
   · stats.js 가 연결돼 있으면 같은 메뉴 아래에 ⚙️ 부모 설정(기본 난이도 ·
     하루 사용 시간 알림 · 효과음 · 읽어주기)과 📈 플레이 통계·별점 표를
     동적으로 붙인다(index.html 을 건드리지 않는다). stats.js 가 없으면
     안내 한 줄만 보이고 기존 타이머·요약은 그대로 동작한다.
   저장은 core.js 의 SD(kidsapp4) 하나를 그대로 쓴다(예전 저장본에는 없어도 기본값으로 채워진다).
     timerMin    지금 설정된 타이머(분, 0 = 꺼짐)
     timerLeftMs 남은 시간(밀리초)
     timerSetAt  타이머를 마지막으로 건 시각
     dayDate / dayEv / dayMs   오늘 날짜 · 오늘 활동 횟수 · 오늘 놀이한 시간(ms)
     parentSettings / playStats / dailyAlert   stats.js 가 채우는 새 필드
*/
(function () {
  'use strict';

  var App = window.App, SD = App.SD, U = window.Util;
  var MIN = 60 * 1000;
  var OPTIONS = [0, 10, 15, 20, 30];
  var REST_MSG = '오늘 신나게 놀았다~ 잠깐 눈 쉬고 나중에 또 놀자!';

  var resting = false;
  var gateAnswer = 0, gateInput = '', gateCb = null;
  var parentOkAt = 0;   // 부모님 확인을 막 통과한 시각(바로 이어지는 변경은 다시 묻지 않는다)
  var dirty = false, lastSaveAt = 0, lastPlayAt = Date.now();

  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function saveNow() {
    App.writeSave();
    dirty = false;
    lastSaveAt = Date.now();
  }

  /* ── 저장값 정리 · 날짜 넘김 ───────────────────── */

  function ensureDay() {
    var k = todayKey();
    if (SD.dayDate !== k) {
      SD.dayDate = k;
      SD.dayEv = {};
      SD.dayMs = 0;
      dirty = true;
    }
    if (!SD.dayEv || typeof SD.dayEv !== 'object') SD.dayEv = {};
    if (typeof SD.dayMs !== 'number' || !isFinite(SD.dayMs)) SD.dayMs = 0;
    if (dirty) saveNow();
  }

  function track(ev, n) {
    if (!ev) return;
    ensureDay();
    SD.dayEv[ev] = Math.max(0, Math.floor(num(SD.dayEv[ev], 0))) + n;
    saveNow();
  }

  /* ── 오늘의 놀이 요약 ─────────────────────────── */

  var LEARN = ['math', 'eng', 'clock', 'word', 'dict', 'ox'];
  var PLAY = ['memory', 'puzzle', 'maze', 'diff', 'fish', 'balloon', 'piano'];

  function sum(list) {
    var t = 0;
    list.forEach(function (k) { t += Math.max(0, Math.floor(num(SD.dayEv[k], 0))); });
    return t;
  }

  function summary() {
    ensureDay();
    var mis = (window.Mission && window.Mission._qa) ? window.Mission._qa() : { done: 0, total: 0, days: 0 };
    return {
      learn: sum(LEARN),
      art: (window.Exhibit && window.Exhibit.todayCount) ? window.Exhibit.todayCount() : sum(['draw', 'color']),
      misDone: mis.done || 0,
      misTotal: 3,
      misDays: mis.days || 0,
      misAll: mis.total || 0,
      play: sum(PLAY),
      wrongTypes: wrongTypes(),
      care: sum(['feed']),
      minutes: Math.round(num(SD.dayMs, 0) / 60000),
      stickers: SD.totalStickers || 0,
      hunger: Math.round(num(SD.petHunger, 70)),
      happy: Math.round(num(SD.petHappy, 60)),
      settings: (window.Settings && window.Settings.get) ? window.Settings.get() : null,
      statsToday: (window.Stats && window.Stats.today) ? window.Stats.today() : null,
      daily: (window.Stats && window.Stats.dailyState) ? window.Stats.dailyState() : null
    };
  }

  function timerActive() { return num(SD.timerMin, 0) > 0; }
  function leftMs() { return Math.max(0, num(SD.timerLeftMs, 0)); }

  /* 📕 수학 오답 유형별 개수 (math.js가 태그를 붙이고, 예전 오답은 추정해 채운다) */
  function wrongTypes() {
    if (window.MathStudy && window.MathStudy.wrongTypeCounts) {
      try { return window.MathStudy.wrongTypeCounts(); } catch (e) { /* 아래 폴백으로 */ }
    }
    var list = (SD.mathStudy && Array.isArray(SD.mathStudy.wrongs)) ? SD.mathStudy.wrongs : [];
    var by = {}, out = [];
    list.forEach(function (w) {
      if (!w || typeof w !== 'object') return;
      var label = w.tagLabel || '기타';
      if (!by[label]) { by[label] = { tag: w.tag || 'etc', label: label, count: 0 }; out.push(by[label]); }
      by[label].count++;
    });
    return out.sort(function (a, b) { return b.count - a.count; });
  }

  /* 공통 HTML을 건드리지 않고 요약 칸 아래에 유형별 오답 줄을 동적으로 붙인다 */
  function renderWrongTypes(counts) {
    var anchor = $('pm-line2');
    if (!anchor || !anchor.parentNode) return;
    var el = $('pm-wrong-types');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pm-wrong-types';
      el.className = 'pm-line';
      anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }
    if (!counts.length) {
      el.textContent = '📕 수학 오답 노트: 비어 있어요';
      return;
    }
    var shown = counts.slice(0, 6).map(function (c) { return c.label + ' ' + c.count + '개'; }).join(' · ');
    var total = counts.reduce(function (t, c) { return t + c.count; }, 0);
    el.textContent = '📕 수학 오답 ' + total + '개 · 유형별: ' + shown +
      (counts.length > 6 ? ' · 외 ' + (counts.length - 6) + '유형' : '');
  }

  function renderSummary() {
    var s = summary();
    renderWrongTypes(s.wrongTypes);
    setText('pm-learn', String(s.learn));
    setText('pm-art', String(s.art));
    setText('pm-mission', s.misDone + '/' + s.misTotal);
    setText('pm-time', String(s.minutes));
    setText('pm-line1', '🎮 놀이 ' + s.play + '번 · 🍎 간식 ' + s.care + '번 · 🏷️ 스티커 ' + s.stickers + '개(전체)');
    setText('pm-line2', '🎯 지금까지 미션 ' + s.misAll + '개 · 모두 완료한 날 ' + s.misDays + '일 · ' +
      '친구 🍎' + s.hunger + ' · 💖' + s.happy);

    var now = $('pm-now');
    if (now) {
      if (resting) now.innerHTML = '<b>😴 쉬는 중</b> · 부모님 확인으로 새로 시작할 수 있어요';
      else if (timerActive()) now.innerHTML = '<b>⏰ ' + mmss(leftMs()) + '</b> 남았어요';
      else now.textContent = '지금은 타이머가 꺼져 있어요';
    }
    var btns = document.querySelectorAll('.pm-timer-btn');
    for (var i = 0; i < btns.length; i++) {
      var m = Number(btns[i].getAttribute('data-min'));
      var sel = (m === 0) ? !timerActive() : (timerActive() && Math.round(num(SD.timerMin, 0)) === m && !resting);
      btns[i].classList.toggle('sel', sel);
    }
    renderSettingsStats();
  }

  /* ── ⚙️ 부모 설정 · 📈 플레이 통계·별점 (stats.js 연동) ──
     공통 HTML/CSS 를 건드리지 않고 부모 메뉴 카드 아래에 섹션을 동적으로 붙인다.
     설정 변경은 이 메뉴 안에서만 일어나므로 놀이 화면을 만지다 바뀔 일이 없다. */

  var DIFF_OPTS = [
    ['easy', '😊 쉬움', '5~6살'], ['normal', '🙂 보통', '7살'], ['hard', '🔥 도전', '8~10살']
  ];
  var LIMIT_OPTS = [0, 30, 60, 90, 120];
  var resetArmedAt = 0;

  function injectPsStyle() {
    if ($('pm-ps-style') || !document.head) return;
    var st = document.createElement('style');
    st.id = 'pm-ps-style';
    st.textContent =
      '.pm-ps-row{display:grid;gap:5px;margin-bottom:4px;}' +
      '.pm-ps-row.c3{grid-template-columns:repeat(3,minmax(0,1fr));}' +
      '.pm-ps-row.c5{grid-template-columns:repeat(5,minmax(0,1fr));}' +
      '.pm-ps-row.c2{grid-template-columns:repeat(2,minmax(0,1fr));}' +
      '.pm-ps-btn{min-width:0;min-height:44px;border:2px solid #e3d9f2;background:#f8f5ff;' +
      'border-radius:12px;padding:7px 2px;font-family:Jua,sans-serif;font-size:.72rem;' +
      'color:#5b4a7a;cursor:pointer;word-break:keep-all;overflow-wrap:anywhere;line-height:1.3;}' +
      '.pm-ps-btn small{display:block;font-size:.58rem;color:#9b8bb4;}' +
      '.pm-ps-btn:active{transform:scale(.96);}' +
      '.pm-ps-btn.sel{background:linear-gradient(135deg,#7c4dff,#c2185b);border-color:transparent;color:#fff;}' +
      '.pm-ps-btn.sel small{color:#ffd6e7;}' +
      '.pm-ps-lbl{font-family:Jua,sans-serif;font-size:.68rem;color:#7a6a92;margin:8px 0 4px;' +
      'word-break:keep-all;}' +
      '.pm-ps-reset{width:100%;margin-top:8px;background:#fff;border:2px solid #f3d9e2;color:#c2185b;}' +
      '.pm-ps-reset.armed{background:#c2185b;color:#fff;border-color:transparent;}';
    document.head.appendChild(st);
  }

  function ensurePsSections() {
    var card = document.querySelector('#parent-modal .pm-card');
    if (!card) return null;
    var sec = $('pm-settings-sec');
    if (sec) return sec;
    injectPsStyle();
    /* 학습 기록 버튼 바로 앞에 붙인다(없으면 카드 맨 아래) */
    var anchor = null, btns = card.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      var oc = btns[i].getAttribute('onclick') || '';
      if (oc.indexOf('openRecord') >= 0) { anchor = btns[i]; break; }
    }
    sec = document.createElement('div');
    sec.id = 'pm-settings-sec';
    sec.className = 'pm-sec';
    var statsSec = document.createElement('div');
    statsSec.id = 'pm-stats-sec';
    statsSec.className = 'pm-sec';
    if (anchor) {
      card.insertBefore(sec, anchor);
      card.insertBefore(statsSec, anchor);
    } else {
      card.appendChild(sec);
      card.appendChild(statsSec);
    }
    card.addEventListener('click', onPsClick);
    return sec;
  }

  function psBtn(act, label, sub, sel) {
    return '<button type="button" class="pm-ps-btn' + (sel ? ' sel' : '') +
      '" data-ps="' + act + '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
      label + (sub ? '<small>' + sub + '</small>' : '') + '</button>';
  }

  function renderSettingsStats() {
    var sec = ensurePsSections();
    if (!sec) return;
    var statsSec = $('pm-stats-sec');
    if (!window.Settings || !window.Stats) {
      sec.innerHTML = '<div class="pm-sec-t">⚙️ 부모 설정</div>' +
        '<div class="pm-tip">통계 모듈(stats.js)이 아직 연결되지 않았어요.</div>';
      if (statsSec) statsSec.innerHTML = '';
      return;
    }
    var s = window.Settings.get();
    var daily = window.Stats.dailyState();
    var todayMin = Math.round(num(SD.dayMs, 0) / 60000);
    var dailyNote = s.dailyLimitMin > 0
      ? '오늘 ' + todayMin + '분 놀았어요. ' + s.dailyLimitMin + '분이 되면 쉬는 시간 팝업이 떠요' +
        (daily.rested ? ' (오늘은 이미 쉬기로 했어요)' :
          (daily.shown ? ' (오늘 ' + daily.shown + '번 알렸고, ' + daily.snoozes + '번 연장했어요)' : '')) + '.'
      : '꺼져 있어요. 켜면 오늘 놀이 시간이 그만큼 쌓였을 때 부드럽게 쉬자고 알려 줘요.';
    sec.innerHTML =
      '<div class="pm-sec-t">⚙️ 부모 설정</div>' +
      '<div class="pm-ps-lbl">기본 난이도 <small>(저장된 난이도가 없는 게임에 적용돼요)</small></div>' +
      '<div class="pm-ps-row c3">' + DIFF_OPTS.map(function (o) {
        return psBtn('diff:' + o[0], o[1], o[2], s.difficulty === o[0]);
      }).join('') + '</div>' +
      '<div class="pm-ps-lbl">🌙 하루 사용 시간 알림</div>' +
      '<div class="pm-ps-row c5">' + LIMIT_OPTS.map(function (m) {
        return psBtn('limit:' + m, m === 0 ? '해제' : m + '분', '', s.dailyLimitMin === m);
      }).join('') + '</div>' +
      '<div class="pm-tip">' + dailyNote + ' 강제로 막지 않고, 아이가 10분 연장하거나 ' +
      '지금 쉬기를 고를 수 있어요. 위의 세션 타이머와는 별개예요.</div>' +
      '<div class="pm-ps-lbl">소리</div>' +
      '<div class="pm-ps-row c2">' +
      psBtn('sound', '🔊 효과음', s.sound ? '켜짐' : '꺼짐', s.sound) +
      psBtn('tts', '🗣️ 읽어주기', s.tts ? '켜짐' : '꺼짐', s.tts) +
      '</div>' +
      '<div class="pm-tip">효과음을 꺼도 피아노 연주는 그대로 나와요.</div>';
    if (statsSec) {
      var armed = resetArmedAt && (Date.now() - resetArmedAt < 4000);
      statsSec.innerHTML =
        '<div class="pm-sec-t">📈 플레이 통계 · ⭐ 별점</div>' +
        '<div id="pm-stats-table"></div>' +
        '<button type="button" class="pm-ps-btn pm-ps-reset' + (armed ? ' armed' : '') +
        '" data-ps="reset">' +
        (armed ? '정말 지울까요? 한 번 더 눌러요' : '🗑️ 통계·별점 기록 지우기') + '</button>';
      window.Stats.renderTable($('pm-stats-table'));
    }
  }

  function onPsClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-ps]') : null;
    if (!btn || !window.Settings) return;
    var act = btn.getAttribute('data-ps') || '';
    var s = window.Settings.get();
    if (act.indexOf('diff:') === 0) {
      window.Settings.set({ difficulty: act.slice(5) });
      U.beep('ok');
    } else if (act.indexOf('limit:') === 0) {
      window.Settings.set({ dailyLimitMin: Number(act.slice(6)) });
      U.beep('ok');
      toast('🌙 하루 알림을 ' + (Number(act.slice(6)) ? act.slice(6) + '분으로 켰어요' : '껐어요'));
    } else if (act === 'sound') {
      window.Settings.set({ sound: !s.sound });
      U.beep('ok');   /* 켤 때만 들린다(끌 때는 게이트가 막는다) */
    } else if (act === 'tts') {
      window.Settings.set({ tts: !s.tts });
      U.beep('ok');
    } else if (act === 'reset') {
      if (resetArmedAt && Date.now() - resetArmedAt < 4000) {
        resetArmedAt = 0;
        if (window.Stats) window.Stats.reset();
        toast('🗑️ 통계·별점 기록을 지웠어요');
      } else {
        resetArmedAt = Date.now();
        setTimeout(function () {
          if (resetArmedAt && Date.now() - resetArmedAt >= 4000) {
            resetArmedAt = 0;
            renderSettingsStats();
          }
        }, 4100);
      }
    } else {
      return;
    }
    renderSettingsStats();
  }

  /* ── 타이머 ───────────────────────────────────── */

  function updateChip() {
    var chip = $('pb-chip');
    if (!chip) return;
    chip.classList.remove('on', 'soon');
    if (resting) {
      chip.classList.add('on');
      chip.textContent = '😴 쉬는 중';
      return;
    }
    if (!timerActive()) {
      chip.textContent = '⏰ 타이머 꺼짐';
      return;
    }
    var left = leftMs();
    chip.classList.add('on');
    if (left <= 60000) chip.classList.add('soon');
    chip.textContent = '⏰ ' + mmss(left) + ' 남음';
  }

  function applyTimer(min, quiet) {
    min = Math.max(0, Math.round(num(min, 0)));
    if (min === 0) {
      SD.timerMin = 0;
      SD.timerLeftMs = 0;
    } else {
      SD.timerMin = min;
      SD.timerLeftMs = min * MIN;
    }
    SD.timerSetAt = Date.now();
    hideRest();
    saveNow();
    updateChip();
    renderSummary();
    if (!quiet) {
      if (min === 0) U.beep('ok');
      else { U.beep('ok'); toast('⏰ ' + min + '분 타이머를 켰어요'); }
    }
  }

  // 타이머 버튼: 끄기·늘리기는 부모님 확인(곱셈)을 거친다.
  function pick(min) {
    min = Math.max(0, Math.round(num(min, 0)));
    var left = leftMs();
    var active = timerActive() && (left > 0 || resting);
    var justChecked = (Date.now() - parentOkAt) < 90000;
    var needGate = active && (min === 0 || min * MIN > left) && !justChecked;

    if (!active && min === 0) {
      closeMenu();
      toast('지금은 타이머가 꺼져 있어요');
      return;
    }
    if (!needGate) {
      applyTimer(min);
      closeMenu();
      return;
    }
    var task = (min === 0) ? '타이머를 끄려면' : ('시간을 ' + min + '분으로 늘리려면');
    gate(task + ' 부모님 확인이 필요해요.', function () {
      applyTimer(min);
      closeMenu();
    });
  }

  function expire() {
    if (resting) return;
    SD.timerLeftMs = 0;
    resting = true;
    saveNow();
    updateChip();
    closeMenu();
    showRest();
  }

  function showRest() {
    var ov = $('rest-overlay');
    if (!ov) return;
    var st = App.stageOf(SD.charLv);
    setText('rest-face', '😴');
    setText('rest-sub', (st ? st.emoji : '🐣') + ' ' + (SD.petName || '꼬마친구') + '도 같이 쉴까요? 💤');
    setText('rest-title', '오늘 신나게 놀았다~');
    setText('rest-msg', '잠깐 눈 쉬고 나중에 또 놀자!');
    ov.classList.add('show');
    document.body.classList.add('resting');
    try { U.beep('ok'); } catch (e) {}
    if (SD.petSound !== false && App.speak) {
      App.speak(REST_MSG, 'ko-KR', { rate: 0.92, pitch: 1.02 });
    }
  }

  function hideRest() {
    resting = false;
    var ov = $('rest-overlay');
    if (ov) ov.classList.remove('show');
    document.body.classList.remove('resting');
  }

  // 쉬는 화면에서 '부모님이에요' → 확인 후 메뉴를 연다(끄기/연장 선택).
  function restParentTap() {
    gate('타이머를 바꾸려면 부모님 확인이 필요해요.', function () {
      openMenu();
    });
  }

  /* ── 부모님 확인(곱셈) ────────────────────────── */

  function gate(taskText, cb) {
    var a = 3 + Math.floor(Math.random() * 7);   // 3~9
    var b = 3 + Math.floor(Math.random() * 7);   // 3~9
    gateAnswer = a * b;
    gateInput = '';
    gateCb = cb || null;
    setText('pg-sub', taskText || '부모님 확인이 필요해요.');
    setText('pg-q', a + ' × ' + b + ' = ?');
    renderGateInput();
    var g = $('pgate');
    if (g) g.classList.add('show');
  }

  function renderGateInput() {
    setText('pg-ans', gateInput ? gateInput : '_');
  }

  function gateKey(k) {
    var card = $('pgate') ? $('pgate').querySelector('.pg-card') : null;
    if (k === 'del') { gateInput = gateInput.slice(0, -1); renderGateInput(); return; }
    if (k === 'ok') { gateSubmit(); return; }
    if (gateInput.length >= 3) return;
    gateInput += String(k);
    renderGateInput();
    U.beep('ok');
    if (card) card.classList.remove('shake');
  }

  function gateSubmit() {
    var v = parseInt(gateInput, 10);
    if (!isFinite(v) || v !== gateAnswer) {
      var card = $('pgate') ? $('pgate').querySelector('.pg-card') : null;
      gateInput = '';
      renderGateInput();
      try { U.beep('ng'); } catch (e) {}
      if (card) {
        card.classList.add('shake');
        setTimeout(function () { card.classList.remove('shake'); }, 340);
      }
      return;
    }
    var cb = gateCb;
    gateCb = null;
    parentOkAt = Date.now();
    gateInput = '';
    renderGateInput();
    var g = $('pgate');
    if (g) g.classList.remove('show');
    U.beep('win');
    if (cb) setTimeout(cb, 120);
  }

  function gateCancel() {
    gateCb = null;
    gateInput = '';
    renderGateInput();
    var g = $('pgate');
    if (g) g.classList.remove('show');
  }

  /* ── 부모님 메뉴 ──────────────────────────────── */

  function openMenu() {
    ensureDay();
    renderSummary();
    var m = $('parent-modal');
    if (m) m.classList.add('show');
    U.beep('ok');
  }
  function closeMenu() {
    var m = $('parent-modal');
    if (m) m.classList.remove('show');
  }

  /* ── 짧은 알림 ────────────────────────────────── */

  var toastTid = null;
  function toast(msg) {
    var t = $('parent-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    if (toastTid) clearTimeout(toastTid);
    toastTid = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  /* ── 1초 틱 · 놀이 시간 재기 ──────────────────── */

  function tick() {
    ensureDay();
    if (resting) { updateChip(); return; }
    if (timerActive() && leftMs() > 0 && !document.hidden) {
      var left = leftMs() - 1000;
      if (left <= 0) { expire(); return; }
      SD.timerLeftMs = left;
      dirty = true;
      if (Date.now() - lastSaveAt > 10000) saveNow();
      if (left <= 60000 && left % 5000 < 1000) updateChip();
    }
    updateChip();
    if (document.querySelector('#parent-modal.show')) {
      var now = $('pm-now');
      if (now) {
        now.innerHTML = resting ? '<b>😴 쉬는 중</b>'
          : (timerActive() ? '<b>⏰ ' + mmss(leftMs()) + '</b> 남았어요' : '지금은 타이머가 꺼져 있어요');
      }
    }
  }

  function playTick() {
    var now = Date.now();
    var delta = now - lastPlayAt;
    lastPlayAt = now;
    if (document.hidden) return;
    if (delta > 0 && delta < 120000) {
      ensureDay();
      SD.dayMs = Math.max(0, num(SD.dayMs, 0)) + delta;
      dirty = true;
    }
    if (dirty && now - lastSaveAt > 45000) saveNow();
  }

  /* ── 시작 ─────────────────────────────────────── */

  function init() {
    SD.timerMin = Math.max(0, Math.round(num(SD.timerMin, 0)));
    SD.timerLeftMs = Math.max(0, num(SD.timerLeftMs, 0));
    if (SD.timerMin > 0 && SD.timerLeftMs > 60000 * 240) SD.timerLeftMs = SD.timerMin * MIN;  // 깨진 값 방지
    ensureDay();
    saveNow();

    // 타이머 버튼
    var btns = document.querySelectorAll('.pm-timer-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { pick(Number(b.getAttribute('data-min'))); });
      })(btns[i]);
    }
    // 곱셈 숫자판
    var pad = $('pg-pad');
    if (pad) {
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
      keys.forEach(function (k) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'pg-key' + (k === 'ok' ? ' ok' : (k === 'del' ? ' del' : ''));
        b.textContent = k === 'ok' ? '확인' : (k === 'del' ? '←' : k);
        b.addEventListener('click', function () { gateKey(k); });
        pad.appendChild(b);
      });
    }

    updateChip();
    renderSummary();

    // 앱을 켰을 때 이미 시간이 다 되어 있었으면 바로 쉬자고 알려 준다.
    if (timerActive() && leftMs() <= 0) {
      setTimeout(function () { expire(); }, 900);
    }

    setInterval(tick, 1000);
    setInterval(playTick, 15000);

    document.addEventListener('visibilitychange', function () {
      lastPlayAt = Date.now();
      if (document.hidden) { if (dirty) saveNow(); }
    });
    window.addEventListener('pagehide', function () { if (dirty) saveNow(); });

    // 🎯 미션에 쌓이는 모든 성공 지점을 오늘의 요약에도 기록한다.
    if (window.Mission && window.Mission.add) {
      var origAdd = window.Mission.add;
      window.Mission.add = function (ev, n) {
        try { track(ev, Math.max(1, Math.floor(num(n, 1)))); } catch (e) {}
        return origAdd.call(window.Mission, ev, n);
      };
    }
  }

  init();

  window.Parent = {
    openMenu: openMenu,
    closeMenu: closeMenu,
    pick: pick,
    setTimer: applyTimer,
    restParentTap: restParentTap,
    gate: gate,
    gateKey: gateKey,
    gateSubmit: gateSubmit,
    gateCancel: gateCancel,
    summary: summary,
    renderSettingsStats: renderSettingsStats,
    isResting: function () { return resting; },
    _qa: function () {
      ensureDay();
      var s = summary();
      return {
        timerMin: SD.timerMin, leftSec: Math.round(leftMs() / 1000), resting: resting,
        day: SD.dayDate, today: s,
        chip: ($('pb-chip') ? $('pb-chip').textContent : '')
      };
    },
    /* 테스트용: 몇 초짜리 타이머를 걸어 만료를 바로 확인할 수 있다. */
    test: function (sec) {
      var s = Math.max(1, Math.round(num(sec, 5)));
      SD.timerMin = Math.max(1, Math.round(s / 60));
      SD.timerLeftMs = s * 1000;
      SD.timerSetAt = Date.now();
      hideRest();
      saveNow();
      updateChip();
      renderSummary();
      return window.Parent._qa();
    }
  };
})();
