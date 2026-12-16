/* kids-app/js/music.js — 🎹 미니 피아노
   자유 연주(녹음·재생 포함) + 단계별 동요 따라치기 + 음색 3종(피아노·실로폰·오르골)
   단계: 쉬움(5~6살 짧은 곡) / 보통(7살) / 도전(8~10살 긴 곡·빠른 곡·가이드 끄기).
   곡마다 별(★) 최고 기록을 남기고, 스티커·미션은 곡마다 하루 한 번만 준다.
   새 세이브 필드: pianoLevel·pianoTimbre·pianoSong·pianoGuide·pianoBest·
   pianoRewarded·pianoRec (기존 pianoPlayed는 그대로). */
(function () {
  'use strict';

  var App = window.App;
  var Util = window.Util;
  var $id = function (x) { return document.getElementById(x); };
  var setText = function (x, v) { var e = $id(x); if (e) e.textContent = v; };

  var WHITE = [
    { name: '도', freq: 261.63, key: 'C' },
    { name: '레', freq: 293.66, key: 'D' },
    { name: '미', freq: 329.63, key: 'E' },
    { name: '파', freq: 349.23, key: 'F' },
    { name: '솔', freq: 392.00, key: 'G' },
    { name: '라', freq: 440.00, key: 'A' },
    { name: '시', freq: 493.88, key: 'B' },
    { name: '도', freq: 523.25, key: 'C5' }
  ];
  var BLACK = [
    { pos: 0.5, name: '도#', freq: 277.18, key: 'C#' },
    { pos: 1.5, name: '레#', freq: 311.13, key: 'D#' },
    { pos: 3.5, name: '파#', freq: 369.99, key: 'F#' },
    { pos: 4.5, name: '솔#', freq: 415.30, key: 'G#' },
    { pos: 5.5, name: '라#', freq: 466.16, key: 'A#' }
  ];

  var F = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.00, A: 440.00, B: 493.88, C5: 523.25 };

  var LEVELS = [
    { id: 'easy', label: '😊 쉬움', sub: '5~6살 · 짧은 곡' },
    { id: 'normal', label: '🤔 보통', sub: '7살' },
    { id: 'hard', label: '🔥 도전', sub: '8~10살 · 긴 곡·빠른 곡' }
  ];
  var SONGS = [
    {
      id: 'plane', lv: 'easy', name: '✈️ 비행기', bpm: 104,
      seq: ['E', 'D', 'C', 'D', 'E', 'E', 'E', 'D', 'D', 'D', 'E', 'G', 'G']
    },
    {
      id: 'twinkle', lv: 'easy', name: '⭐ 반짝반짝', bpm: 116,
      seq: ['C', 'C', 'G', 'G', 'A', 'A', 'G', 'F', 'F', 'E', 'E', 'D', 'D', 'C']
    },
    {
      id: 'school', lv: 'normal', name: '🔔 학교종', bpm: 124,
      seq: ['G', 'G', 'A', 'A', 'G', 'G', 'E', 'G', 'G', 'E', 'E', 'D', 'G', 'G', 'A', 'A', 'G', 'G', 'E', 'D', 'G', 'E', 'C']
    },
    {
      id: 'butterfly', lv: 'normal', name: '🦋 나비야', bpm: 120,
      seq: ['G', 'E', 'E', 'F', 'D', 'D', 'C', 'D', 'E', 'F', 'G', 'G', 'G', 'G', 'E', 'E', 'F', 'D', 'D', 'C', 'E', 'G', 'G', 'E']
    },
    {
      id: 'bear', lv: 'normal', name: '🐻 곰 세 마리', bpm: 112,
      seq: ['C', 'C', 'C', 'E', 'G', 'G', 'G', 'F', 'E', 'D', 'C', 'C', 'C', 'C', 'E', 'G', 'G', 'G', 'F', 'E', 'D', 'C']
    },
    {
      id: 'birthday', lv: 'hard', name: '🎂 생일 축하', bpm: 108,
      seq: ['G', 'G', 'A', 'G', 'C5', 'B', 'G', 'G', 'A', 'G', 'D', 'C5', 'G', 'G', 'G', 'E', 'C5', 'B', 'A', 'F', 'F', 'E', 'C5', 'D', 'C5']
    },
    {
      id: 'twinkleLong', lv: 'hard', name: '🌟 반짝반짝 긴 버전', bpm: 126,
      seq: ['C', 'C', 'G', 'G', 'A', 'A', 'G', 'F', 'F', 'E', 'E', 'D', 'D', 'C',
        'G', 'G', 'F', 'F', 'E', 'E', 'D', 'G', 'G', 'F', 'F', 'E', 'E', 'D',
        'C', 'C', 'G', 'G', 'A', 'A', 'G', 'F', 'F', 'E', 'E', 'D', 'D', 'C']
    },
    {
      id: 'march', lv: 'hard', name: '🌈 무지개 행진', bpm: 152,
      seq: ['C', 'E', 'G', 'C5', 'G', 'E', 'C', 'E', 'G', 'A', 'G', 'E',
        'D', 'E', 'F', 'G', 'A', 'G', 'F', 'E', 'D', 'C', 'D', 'E', 'C']
    }
  ];

  var TIMBRES = [
    { id: 'piano', name: '🎹 피아노' },
    { id: 'xylo', name: '🎵 실로폰' },
    { id: 'box', name: '🎁 오르골' }
  ];

  var timbre = 'piano';
  var mode = 'free';
  var songIdx = 1;
  var level = 'easy';
  var guideOn = true;
  var mistakes = 0;
  var pos = 0;
  var playing = false;
  var listenTimer = null;
  var noteLog = '';
  var logTimer = null;
  var noteCount = 0;
  var keyEls = {};   // key -> element
  var recording = false, recStart = 0, recNotes = [], playTimers = [];

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function songsOfLevel(lv) {
    var out = [];
    SONGS.forEach(function (s, i) { if ((s.lv || 'normal') === lv) out.push(i); });
    return out;
  }
  function persist() {
    App.SD.pianoLevel = level;
    App.SD.pianoTimbre = timbre;
    App.SD.pianoSong = SONGS[songIdx].id;
    App.SD.pianoGuide = guideOn;
    App.writeSave();
  }
  function injectStyle() {
    if ($id('music-e-css')) return;
    var st = document.createElement('style');
    st.id = 'music-e-css';
    var img = window.IMG_E || {};
    var css = [
      '.piano-level-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:7px;}',
      '.piano-lv-chip{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);border-radius:999px;padding:6px 12px;font-size:.78rem;color:#fff;cursor:pointer;min-height:38px;}',
      '.piano-lv-chip.active{background:#FFD93D;border-color:#FFD93D;color:#5a3e00;}',
      '.piano-lv-chip small{display:block;font-size:.6rem;opacity:.8;}',
      '.song-btn .song-stars{color:#FFD93D;font-size:.68rem;margin-left:4px;}',
      '.song-btn{min-height:38px;}',
      '.piano-extra-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:2px;}',
      '.piano-ex-btn{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);border-radius:999px;padding:7px 13px;font-size:.78rem;color:#fff;cursor:pointer;min-height:38px;}',
      '.piano-ex-btn.active{background:#FF6B9D;border-color:#FF6B9D;}',
      '.piano-ex-btn:disabled{opacity:.45;}',
      '#piano .white-key{font-size:.82rem;padding-bottom:10px;}',
      '#piano .black-key{color:#cfd8ff;font-size:.58rem;font-family:Jua,sans-serif;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;}',
      '.piano-display{max-width:94vw;box-sizing:border-box;}'
    ];
    if (img.piano) css.push('#piano{background:linear-gradient(rgba(13,17,43,.55),rgba(13,17,43,.78)),url(' + img.piano + ') center/cover;}');
    st.textContent = css.join('\n');
    (document.head || document.body).appendChild(st);
  }

  /* ── 소리 ─────────────────────────────────────── */

  function playFreq(freq, dur, type) {
    var ctx;
    try { ctx = Util.getAC ? Util.getAC() : null; } catch (e) { ctx = null; }
    if (!ctx) return;
    var t = ctx.currentTime;
    var master = ctx.createGain();
    master.connect(ctx.destination);
    var tb = type || timbre;

    if (tb === 'piano') {
      master.gain.setValueAtTime(0.0001, t);
      master.gain.exponentialRampToValueAtTime(0.24, t + 0.012);
      master.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.9));
      var o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = freq;
      var o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2;
      var g2 = ctx.createGain(); g2.gain.value = 0.18;
      o1.connect(master); o2.connect(g2); g2.connect(master);
      o1.start(t); o2.start(t); o1.stop(t + 1.0); o2.stop(t + 1.0);
    } else if (tb === 'xylo') {
      master.gain.setValueAtTime(0.22, t);
      master.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.45));
      var x1 = ctx.createOscillator(); x1.type = 'sine'; x1.frequency.value = freq * 2;
      var x2 = ctx.createOscillator(); x2.type = 'sine'; x2.frequency.value = freq * 3.01;
      var gx = ctx.createGain(); gx.gain.value = 0.12;
      x1.connect(master); x2.connect(gx); gx.connect(master);
      x1.start(t); x2.start(t); x1.stop(t + 0.6); x2.stop(t + 0.6);
    } else {
      master.gain.setValueAtTime(0.0001, t);
      master.gain.exponentialRampToValueAtTime(0.2, t + 0.01);
      master.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 1.5));
      var b1 = ctx.createOscillator(); b1.type = 'sine'; b1.frequency.value = freq * 1.5;
      var b2 = ctx.createOscillator(); b2.type = 'sine'; b2.frequency.value = freq * 2.51;
      var gb = ctx.createGain(); gb.gain.value = 0.09;
      b1.connect(master); b2.connect(gb); gb.connect(master);
      b1.start(t); b2.start(t); b1.stop(t + 1.6); b2.stop(t + 1.6);
    }
  }

  function logNote(name) {
    noteLog += name + ' ';
    if (noteLog.length > 30) noteLog = noteLog.slice(-30);
    setText('piano-notes', noteLog);
    clearTimeout(logTimer);
    logTimer = setTimeout(function () {
      noteLog = '';
      setText('piano-notes', mode === 'song' ? currentSongTitle() : '건반을 탭해봐요! 🎵');
    }, 3200);
  }

  function countNote() {
    noteCount++;
    if (noteCount % 8 === 0) {
      App.SD.pianoPlayed = (App.SD.pianoPlayed || 0) + 8;
      App.writeSave();
      App.checkAch();
    }
  }

  /* ── 건반 만들기 ───────────────────────────────── */

  function buildKeys() {
    var wrap = $id('piano-wrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    keyEls = {};
    var W = Math.min(wrap.clientWidth || 360, 460);
    var wkW = Math.floor(W / 8);
    var wkH = Math.min(230, Math.max(150, Math.floor(window.innerHeight * 0.28)));
    wrap.style.height = wkH + 'px';

    WHITE.forEach(function (n, i) {
      var k = document.createElement('button');
      k.className = 'white-key';
      k.style.left = (i * wkW) + 'px';
      k.style.width = wkW + 'px';
      k.style.height = wkH + 'px';
      k.textContent = n.name;
      k.dataset.key = n.key;
      bindKey(k, n);
      wrap.appendChild(k);
      keyEls[n.key] = k;
    });
    var bkW = Math.max(20, Math.floor(wkW * 0.62));
    var bkH = Math.floor(wkH * 0.62);
    BLACK.forEach(function (n) {
      var k = document.createElement('button');
      k.className = 'black-key';
      k.style.left = Math.floor(n.pos * wkW - bkW / 2) + 'px';
      k.style.width = bkW + 'px';
      k.style.height = bkH + 'px';
      k.dataset.key = n.key;
      k.textContent = n.name;
      k.setAttribute('aria-label', n.name);
      bindKey(k, n);
      wrap.appendChild(k);
      keyEls[n.key] = k;
    });
    updateGuide();
  }

  function bindKey(el, note) {
    var fire = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      onKey(note, el);
    };
    el.addEventListener('touchstart', fire, { passive: false });
    el.addEventListener('mousedown', fire);
  }

  function onKey(note, el) {
    playFreq(note.freq, timbre === 'box' ? 1.5 : timbre === 'xylo' ? 0.45 : 0.9);
    countNote();
    logNote(note.name);
    el.classList.add('key-hit');
    setTimeout(function () { el.classList.remove('key-hit'); }, 220);
    if (recording && recNotes.length < 64) {
      recNotes.push({ k: note.key, t: Date.now() - recStart });
    }

    if (mode === 'song' && !playing) {
      var want = SONGS[songIdx].seq[pos];
      if (want === note.key) {
        pos++;
        Util.beep('ok');
        if (pos >= SONGS[songIdx].seq.length) songComplete();
        else updateGuide();
      } else {
        mistakes++;
        setText('piano-notes', guideOn
          ? '다른 건반! ' + (keyEls[want] ? keyEls[want].textContent : '') + ' 를 눌러봐요 🎯'
          : '다른 건반이에요! 소리를 떠올려 봐요 🎯 (' + (pos + 1) + '/' + SONGS[songIdx].seq.length + ')');
      }
    }
  }

  /* ── 따라치기 ─────────────────────────────────── */

  function currentSongTitle() {
    return '🎵 ' + SONGS[songIdx].name;
  }

  function buildLevelRow() {
    var songs = $id('piano-songs');
    if (!songs || !songs.parentNode) return;
    var row = $id('piano-levels');
    if (!row) {
      row = document.createElement('div');
      row.id = 'piano-levels';
      row.className = 'piano-level-row';
      songs.parentNode.insertBefore(row, songs);
    }
    row.style.display = mode === 'song' ? 'flex' : 'none';
    row.innerHTML = '';
    LEVELS.forEach(function (lv) {
      var b = document.createElement('button');
      b.className = 'piano-lv-chip' + (lv.id === level ? ' active' : '');
      b.innerHTML = lv.label + '<small>' + lv.sub + '</small>';
      b.onclick = function () { setLevel(lv.id); };
      row.appendChild(b);
    });
  }

  function setLevel(lv) {
    level = lv;
    /* 도전 단계는 처음엔 가이드를 꺼서 귀로 찾게 한다(언제든 다시 켤 수 있다). */
    if (lv === 'hard' && App.SD.pianoGuide === undefined) guideOn = false;
    var list = songsOfLevel(lv);
    if (list.indexOf(songIdx) < 0 && list.length) songIdx = list[0];
    pos = 0;
    mistakes = 0;
    persist();
    buildLevelRow();
    buildSongButtons();
    buildExtraRow();
    setText('piano-notes', currentSongTitle());
    updateGuide();
  }

  function buildSongButtons() {
    var box = $id('piano-songs');
    if (!box) return;
    box.innerHTML = '';
    var best = App.SD.pianoBest || {};
    songsOfLevel(level).forEach(function (i) {
      var s = SONGS[i];
      var b = document.createElement('button');
      b.className = 'song-btn' + (i === songIdx ? ' active' : '');
      var stars = best[s.id] || 0;
      b.innerHTML = s.name + (stars ? '<span class="song-stars">' + '★'.repeat(stars) + '</span>' : '');
      b.onclick = function () { selectSong(i); };
      box.appendChild(b);
    });
  }

  function selectSong(i) {
    stopListen();
    songIdx = i;
    pos = 0;
    mistakes = 0;
    persist();
    buildSongButtons();
    setText('piano-notes', currentSongTitle());
    updateGuide();
  }

  /* 가이드 켜기/끄기 · 내 연주 녹음/재생 */
  function buildExtraRow() {
    var wrap = $id('piano-wrap');
    if (!wrap || !wrap.parentNode) return;
    var row = $id('piano-extra');
    if (!row) {
      row = document.createElement('div');
      row.id = 'piano-extra';
      row.className = 'piano-extra-row';
      if (wrap.nextSibling) wrap.parentNode.insertBefore(row, wrap.nextSibling);
      else wrap.parentNode.appendChild(row);
    }
    var hasRec = (App.SD.pianoRec && App.SD.pianoRec.length) || recNotes.length;
    row.innerHTML = '';
    var g = document.createElement('button');
    g.className = 'piano-ex-btn' + (guideOn ? ' active' : '');
    g.textContent = guideOn ? '👀 가이드 켜짐' : '🙈 가이드 꺼짐';
    g.onclick = function () {
      guideOn = !guideOn;
      persist();
      buildExtraRow();
      updateGuide();
    };
    var r = document.createElement('button');
    r.className = 'piano-ex-btn' + (recording ? ' active' : '');
    r.textContent = recording ? '⏹ 녹음 끝내기' : '⏺ 내 연주 녹음';
    r.onclick = toggleRecord;
    var p = document.createElement('button');
    p.className = 'piano-ex-btn';
    p.textContent = '▶ 내 연주 듣기';
    p.disabled = !hasRec;
    p.onclick = playRecording;
    row.appendChild(g);
    row.appendChild(r);
    row.appendChild(p);
  }

  function toggleRecord() {
    if (recording) {
      recording = false;
      if (recNotes.length) {
        App.SD.pianoRec = recNotes.slice(0, 64);
        App.writeSave();
        setText('piano-notes', '🎼 ' + recNotes.length + '개 음을 녹음했어요! ▶ 로 들어봐요');
      } else {
        setText('piano-notes', '녹음된 음이 없어요. 건반을 눌러 봐요 🎵');
      }
    } else {
      stopPlayback();
      recording = true;
      recNotes = [];
      recStart = Date.now();
      setText('piano-notes', '⏺ 녹음 중… 건반을 눌러 연주해 봐요!');
    }
    buildExtraRow();
  }

  function playRecording() {
    var notes = (App.SD.pianoRec && App.SD.pianoRec.length) ? App.SD.pianoRec : recNotes;
    if (!notes || !notes.length) return;
    stopPlayback();
    stopListen();
    setText('piano-notes', '▶ 내 연주를 듣고 있어요 🎶');
    notes.forEach(function (n) {
      playTimers.push(setTimeout(function () {
        if (F[n.k]) playFreq(F[n.k], 0.8);
        var el = keyEls[n.k];
        if (el) {
          el.classList.add('guide');
          setTimeout(function () { el.classList.remove('guide'); }, 260);
        }
      }, Math.min(n.t || 0, 30000)));
    });
    var last = notes[notes.length - 1];
    playTimers.push(setTimeout(function () {
      setText('piano-notes', mode === 'song' ? currentSongTitle() : '건반을 탭해봐요! 🎵');
    }, Math.min((last.t || 0) + 900, 31000)));
  }

  function stopPlayback() {
    playTimers.forEach(function (t) { clearTimeout(t); });
    playTimers = [];
  }

  function buildTimbres() {
    var box = $id('piano-timbres');
    if (!box) return;
    box.innerHTML = '';
    TIMBRES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'timbre-btn' + (t.id === timbre ? ' active' : '');
      b.textContent = t.name;
      b.onclick = function () {
        timbre = t.id;
        persist();
        buildTimbres();
        playFreq(440, 0.6);
      };
      box.appendChild(b);
    });
  }

  function updateGuide() {
    Object.keys(keyEls).forEach(function (k) { keyEls[k].classList.remove('guide'); });
    var box = $id('song-progress');
    if (box) box.innerHTML = '';
    if (mode !== 'song') return;
    var seq = SONGS[songIdx].seq;
    // 진행 점
    if (box) {
      seq.forEach(function (_, i) {
        var d = document.createElement('div');
        d.className = 'song-dot' + (i < pos ? ' done' : i === pos ? ' now' : '');
        box.appendChild(d);
      });
    }
    var want = seq[pos];
    if (guideOn && want && keyEls[want]) keyEls[want].classList.add('guide');
  }

  function songComplete() {
    playing = false;
    stopListen();
    var song = SONGS[songIdx];
    var stars = mistakes === 0 ? 3 : mistakes <= 3 ? 2 : 1;
    if (!guideOn && mistakes <= 1) stars = 3;
    if (!App.SD.pianoBest || typeof App.SD.pianoBest !== 'object') App.SD.pianoBest = {};
    if (!App.SD.pianoRewarded || typeof App.SD.pianoRewarded !== 'object') App.SD.pianoRewarded = {};
    var isBest = stars > (App.SD.pianoBest[song.id] || 0);
    if (isBest) App.SD.pianoBest[song.id] = stars;
    App.SD.pianoPlayed = (App.SD.pianoPlayed || 0) + 3;
    /* 스티커·미션은 곡마다 하루 한 번만(같은 곡 반복 완주로 모으는 것 방지) */
    var already = App.SD.pianoRewarded[song.id] === todayKey();
    if (!already) App.SD.pianoRewarded[song.id] = todayKey();
    App.writeSave();
    App.checkAch();
    if (!already && window.Mission) window.Mission.add('piano');
    Util.doConfetti();
    Util.beep('win');
    var starTx = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    setText('piano-notes', '🎉 완주! ' + song.name + ' ' + starTx);
    buildSongButtons();
    setTimeout(function () {
      if (!already) {
        App.earnReward('🎹', song.name + ' 완주 ' + starTx + (mistakes ? ' (실수 ' + mistakes + '번)' : ' 실수 없이!') + ' 정말 멋져요! 🎶');
      } else {
        App.showPop('🎹', song.name + ' 완주 ' + starTx + (isBest ? ' 최고 기록을 세웠어요!' : '') + ' 스티커는 내일 또 받을 수 있어요.', '완주했어요!');
      }
    }, 400);
    pos = 0;
    mistakes = 0;
    updateGuide();
  }

  /* ── 들어보기(자동 연주) ────────────────────────── */

  function listen() {
    if (mode !== 'song') { setMode('song'); }
    stopListen();
    playing = true;
    var seq = SONGS[songIdx].seq;
    var beat = 60 / SONGS[songIdx].bpm;
    mistakes = 0;
    var i = 0;
    setText('piano-notes', currentSongTitle() + ' 듣는 중…');
    var step = function () {
      if (i >= seq.length) {
        playing = false;
        setText('piano-notes', '🎵 다 들었어요! 이제 따라쳐요');
        pos = 0;
        updateGuide();
        return;
      }
      var key = seq[i];
      var el = keyEls[key];
      playFreq(F[key], timbre === 'box' ? 1.4 : 0.7);
      if (el) {
        el.classList.add('guide');
        el.classList.add('key-hit');
        setTimeout(function () { el.classList.remove('key-hit'); }, 240);
      }
      i++;
      listenTimer = setTimeout(function () {
        if (el) el.classList.remove('guide');
        step();
      }, beat * 1000);
    };
    step();
  }

  function stopListen() {
    clearTimeout(listenTimer);
    listenTimer = null;
    playing = false;
  }

  /* ── 모드 ─────────────────────────────────────── */

  function setMode(m) {
    mode = (m === 'song') ? 'song' : 'free';
    var f = $id('pm-free'), s = $id('pm-song');
    if (f) f.classList.toggle('active', mode === 'free');
    if (s) s.classList.toggle('active', mode === 'song');
    var songs = $id('piano-songs');
    if (songs) songs.style.display = mode === 'song' ? 'flex' : 'none';
    var lvRow = $id('piano-levels');
    if (lvRow) lvRow.style.display = mode === 'song' ? 'flex' : 'none';
    if (mode === 'free') {
      stopListen();
      pos = 0;
      setText('piano-notes', '건반을 탭해봐요! 🎵');
    } else {
      setText('piano-notes', currentSongTitle());
    }
    updateGuide();
  }

  function open() {
    injectStyle();
    App.show('piano');
    var SD = App.SD;
    if (SD.pianoLevel && songsOfLevel(SD.pianoLevel).length) level = SD.pianoLevel;
    if (SD.pianoTimbre) timbre = SD.pianoTimbre;
    if (typeof SD.pianoGuide === 'boolean') guideOn = SD.pianoGuide;
    if (SD.pianoSong) {
      for (var i = 0; i < SONGS.length; i++) {
        if (SONGS[i].id === SD.pianoSong) { songIdx = i; level = SONGS[i].lv || level; break; }
      }
    }
    pos = 0;
    mistakes = 0;
    buildTimbres();
    buildLevelRow();
    buildSongButtons();
    buildExtraRow();
    setMode('free');
    buildKeys();
    setTimeout(buildKeys, 180);
  }

  window.Piano = {
    setMode: setMode, listen: listen, stop: stopListen,
    _qa: function () { return { mode: mode, level: level, song: SONGS[songIdx].name, songId: SONGS[songIdx].id, songs: SONGS.length, pos: pos, len: SONGS[songIdx].seq.length, mistakes: mistakes, guide: guideOn, timbre: timbre, keys: Object.keys(keyEls).length, playing: playing, best: App.SD.pianoBest || {} }; }
  };
  App.openPiano = open;
  App.onLeave.push(stopListen);
  App.onLeave.push(stopPlayback);
})();
