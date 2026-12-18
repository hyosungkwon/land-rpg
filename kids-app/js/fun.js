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

  /* ══════════════════ 🃏 기억력 카드 ══════════════════
     테마 18종(기존 6종 + v20 12종) × 그림 16장. 카드 그림은 생성 일러스트
     스프라이트(js/img-memory-<테마>.js, 4×4)를 테마 선택 시에만 lazy 로드하고,
     불러오지 못하면 이모지로 대신해 게임이 멈추지 않는다.
     카드는 그림 번호(0~15)로 저장한다. 예전 이모지 저장본은 이어하기에서 번호로 바꿔 준다.
     테마 순서 앞 3개(동물·과일·탈것)는 예전과 같게 둬 SD.memTheme·이어하기가 그대로 맞는다. */

  var MEM_THEMES = [
    { id: 'animal', icon: '🦁', name: '동물',
      names: ['고양이', '강아지', '토끼', '여우', '판다', '사자', '코끼리', '기린', '돼지', '소', '말', '양', '원숭이', '곰', '다람쥐', '고슴도치'],
      emojis: ['🐱', '🐶', '🐰', '🦊', '🐼', '🦁', '🐘', '🦒', '🐷', '🐮', '🐴', '🐑', '🐵', '🐻', '🐿️', '🦔'] },
    { id: 'fruit', icon: '🍎', name: '과일',
      names: ['사과', '바나나', '포도', '딸기', '오렌지', '수박', '레몬', '복숭아', '키위', '체리', '배', '망고', '파인애플', '블루베리', '멜론', '코코넛'],
      emojis: ['🍎', '🍌', '🍇', '🍓', '🍊', '🍉', '🍋', '🍑', '🥝', '🍒', '🍐', '🥭', '🍍', '🫐', '🍈', '🥥'] },
    { id: 'car', icon: '🚗', name: '탈것',
      names: ['자동차', '버스', '기차', '비행기', '배', '자전거', '로켓', '헬리콥터', '소방차', '구급차', '택시', '트럭', '경찰차', '요트', '킥보드', '트랙터'],
      emojis: ['🚗', '🚌', '🚂', '✈️', '🚢', '🚲', '🚀', '🚁', '🚒', '🚑', '🚕', '🚚', '🚓', '⛵', '🛴', '🚜'] },
    { id: 'sea', icon: '🐙', name: '바다',
      names: ['문어', '게', '바다거북', '해파리', '불가사리', '고래', '돌고래', '상어', '펭귄', '열대어', '오징어', '조개', '해마', '복어', '가오리', '새우'],
      emojis: ['🐙', '🦀', '🐢', '🪼', '⭐', '🐳', '🐬', '🦈', '🐧', '🐠', '🦑', '🐚', '🪸', '🐡', '🔷', '🦐'] },
    { id: 'food', icon: '🍰', name: '음식',
      names: ['케이크', '아이스크림', '도넛', '피자', '햄버거', '김밥', '크루아상', '쿠키', '사탕', '핫도그', '팬케이크', '주스', '우유', '계란프라이', '치즈', '라면'],
      emojis: ['🍰', '🍦', '🍩', '🍕', '🍔', '🍙', '🥐', '🍪', '🍭', '🌭', '🥞', '🧃', '🥛', '🍳', '🧀', '🍜'] },
    { id: 'music', icon: '🎵', name: '악기',
      names: ['피아노', '기타', '바이올린', '트럼펫', '드럼', '플루트', '하프', '색소폰', '실로폰', '탬버린', '마라카스', '아코디언', '하모니카', '종', '장구', '우쿨렐레'],
      emojis: ['🎹', '🎸', '🎻', '🎺', '🥁', '🪈', '🪉', '🎷', '🎵', '🔴', '🪇', '🪗', '🎶', '🔔', '🪘', '🪕'] },
    /* v20 추가 12종: 기존 6종 뒤에 덧붙여 SD.memTheme·이어하기 인덱스 호환 유지 */
    { id: 'bird', icon: '🐦', name: '새',
      names: ['병아리', '오리', '부엉이', '독수리', '앵무새', '홍학', '공작', '백조', '비둘기', '닭', '칠면조', '펭귄', '참새', '까마귀', '제비', '딱따구리'],
      emojis: ['🐤', '🦆', '🦉', '🦅', '🦜', '🦩', '🦚', '🦢', '🕊️', '🐔', '🦃', '🐧', '🐦', '🐦‍⬛', '🪽', '🪶'] },
    { id: 'bug', icon: '🐞', name: '곤충',
      names: ['무당벌레', '나비', '꿀벌', '개미', '거미', '달팽이', '잠자리', '메뚜기', '딱정벌레', '애벌레', '모기', '사마귀', '전갈', '지렁이', '반딧불이', '매미'],
      emojis: ['🐞', '🦋', '🐝', '🐜', '🕷️', '🐌', '🪽', '🦗', '🪲', '🐛', '🦟', '🌿', '🦂', '🪱', '✨', '🎵'] },
    { id: 'flower', icon: '🌷', name: '꽃',
      names: ['튤립', '장미', '해바라기', '벚꽃', '데이지', '히비스커스', '연꽃', '라벤더', '백합', '민들레', '코스모스', '수국', '국화', '동백', '나팔꽃', '네잎클로버'],
      emojis: ['🌷', '🌹', '🌻', '🌸', '🌼', '🌺', '🪷', '🪻', '⚜️', '💛', '🩷', '💙', '🧡', '❤️', '💜', '🍀'] },
    { id: 'veggie', icon: '🥕', name: '채소',
      names: ['당근', '브로콜리', '옥수수', '토마토', '가지', '감자', '고구마', '양파', '마늘', '고추', '오이', '호박', '버섯', '아보카도', '완두콩', '무'],
      emojis: ['🥕', '🥦', '🌽', '🍅', '🍆', '🥔', '🍠', '🧅', '🧄', '🌶️', '🥒', '🎃', '🍄', '🥑', '🫛', '🤍'] },
    { id: 'clothes', icon: '👕', name: '옷',
      names: ['티셔츠', '바지', '원피스', '치마', '모자', '운동화', '양말', '장갑', '목도리', '코트', '셔츠', '수영복', '잠옷', '우비', '선글라스', '가방'],
      emojis: ['👕', '👖', '👗', '🎀', '🧢', '👟', '🧦', '🧤', '🧣', '🧥', '👔', '🩱', '🌙', '☔', '🕶️', '👜'] },
    { id: 'home', icon: '🏠', name: '집 물건',
      names: ['소파', '침대', '의자', '전등', '냉장고', '세탁기', '텔레비전', '시계', '거울', '욕조', '변기', '문', '창문', '열쇠', '빗자루', '화분'],
      emojis: ['🛋️', '🛏️', '🪑', '💡', '❄️', '🫧', '📺', '🕰️', '🪞', '🛁', '🚽', '🚪', '🪟', '🔑', '🧹', '🪴'] },
    { id: 'school', icon: '✏️', name: '학용품',
      names: ['연필', '지우개', '자', '가위', '풀', '크레용', '물감', '공책', '책', '가방', '지구본', '계산기', '돋보기', '컴퍼스', '색연필', '테이프'],
      emojis: ['✏️', '🩷', '📏', '✂️', '🧴', '🖍️', '🎨', '📓', '📚', '🎒', '🌐', '🧮', '🔍', '📐', '🌈', '🔘'] },
    { id: 'sports', icon: '⚽', name: '운동',
      names: ['축구공', '농구공', '야구공', '테니스', '배드민턴', '탁구', '볼링', '골프', '수영', '스키', '스케이트', '복싱', '양궁', '낚시', '줄넘기', '금메달'],
      emojis: ['⚽', '🏀', '⚾', '🎾', '🏸', '🏓', '🎳', '⛳', '🏊', '🎿', '⛸️', '🥊', '🏹', '🎣', '🪢', '🏅'] },
    { id: 'weather', icon: '☀️', name: '날씨',
      names: ['해', '구름', '비구름', '눈송이', '무지개', '번개', '바람', '태풍', '안개', '우산', '눈사람', '달', '별', '노을', '고드름', '물방울'],
      emojis: ['☀️', '☁️', '🌧️', '❄️', '🌈', '⚡', '🌬️', '🌀', '🌫️', '☂️', '☃️', '🌙', '⭐', '🌇', '🧊', '💧'] },
    { id: 'dino', icon: '🦕', name: '공룡',
      names: ['티라노사우루스', '트리케라톱스', '브라키오사우루스', '스테고사우루스', '프테라노돈', '벨로키랍토르', '안킬로사우루스', '디플로도쿠스', '파키케팔로사우루스', '스피노사우루스', '이구아노돈', '파라사우롤로푸스', '알로사우루스', '딜로포사우루스', '카르노타우루스', '아기공룡'],
      emojis: ['🦖', '🟠', '🔵', '🟢', '🟣', '🔴', '🟤', '⚪', '🟡', '🐊', '🦎', '🍊', '🩶', '🌈', '🐂', '🥚'] },
    { id: 'space', icon: '🪐', name: '우주',
      names: ['태양', '달', '지구', '화성', '목성', '토성', '로켓', '우주비행사', '인공위성', '망원경', '별', '혜성', '은하', 'UFO', '외계인', '천왕성'],
      emojis: ['☀️', '🌙', '🌍', '🔴', '🟠', '🪐', '🚀', '👩‍🚀', '🛰️', '🔭', '⭐', '☄️', '🌌', '🛸', '👽', '🩵'] },
    { id: 'job', icon: '👩‍🚒', name: '직업',
      names: ['소방관', '경찰관', '의사', '간호사', '선생님', '요리사', '농부', '우체부', '비행기조종사', '과학자', '가수', '화가', '건설노동자', '정비사', '판사', '군인'],
      emojis: ['👩‍🚒', '👮', '👩‍⚕️', '💉', '👩‍🏫', '👨‍🍳', '👩‍🌾', '📮', '👩‍✈️', '👩‍🔬', '👩‍🎤', '👩‍🎨', '👷', '👩‍🔧', '👩‍⚖️', '🪖'] }
  ];
  /* 쉬움 6쌍·보통 8쌍·도전 15쌍. peek=처음 보여 주는 시간(카드가 많을수록 길게),
     flip=틀린 카드가 보였다 뒤집히기까지(쉬움은 길게 외우고, 도전은 짧게) */
  var MEM_DIFFS = [
    { cols: 4, rows: 3, label: '쉬움', age: '5~6살', peek: 3200, flip: 1400 },
    { cols: 4, rows: 4, label: '보통', age: '7살', peek: 2400, flip: 1100 },
    { cols: 6, rows: 5, label: '도전', age: '8~10살', peek: 2000, flip: 800 }
  ];

  var memTheme = 0, memDiff = 1, memPairs = 8, memCards = [], memOpen = [], memMatched = 0,
    memTries = 0, memTid = null, memEl = 0, memLocked = false;
  var memMatchedIdx = [], memPlaying = false;
  var memCombo = 0, memMaxCombo = 0, memScore = 0;
  var memPeekTid = null, memFlipTid = null, memLoadSeq = 0;

  /* 이 파일 전용 스타일(공통 style.css를 건드리지 않는다) */
  function memInjectStyle() {
    if (document.getElementById('mem-c-style')) return;
    try {
      var css = '.mem-card{touch-action:manipulation;-webkit-tap-highlight-color:transparent;}' +
        '.mem-pic{position:absolute;inset:3px;border-radius:11px;background-repeat:no-repeat;background-size:400% 400%;}' +
        '.mem-card.matched .mem-pic{box-shadow:inset 0 0 0 3px #43a047,inset 0 0 0 6px rgba(255,255,255,.65);}' +
        '.mem-card.matched .mem-front::after{content:"✅";position:absolute;right:1px;top:1px;font-size:13px;z-index:2;text-shadow:0 1px 2px #fff;}' +
        '@keyframes memPop{0%{transform:scale(1)}40%{transform:scale(1.15) rotate(-2deg)}100%{transform:scale(1)}}' +
        '.mem-pop .mem-pic{animation:memPop .45s ease;}' +
        '.mem-theme-btn{padding:6px 10px!important;font-size:.88rem;min-width:0;}' +
        '#mem-diff-sel{overflow-y:auto;justify-content:flex-start;padding-top:14px;}' +
        '#mem-themes{max-width:100%;}' +
        '.mem-theme-btn small{display:block;font-size:.62rem;opacity:.85;margin-top:1px;}' +
        '#mem-combo.mem-combo-on{background:linear-gradient(135deg,#FF6B35,#f9a825);color:#fff;font-weight:700;}' +
        '@keyframes memComboPulse{0%{transform:scale(1)}40%{transform:scale(1.18)}100%{transform:scale(1)}}' +
        '.mem-combo-pulse{animation:memComboPulse .4s ease;}';
      var st = document.createElement('style');
      st.id = 'mem-c-style';
      st.textContent = css;
      document.head.appendChild(st);
    } catch (e) {}
  }

  function memThemeDef() { return MEM_THEMES[memTheme] || MEM_THEMES[0]; }
  function memCardName(idx) { return memThemeDef().names[idx] || '그림'; }
  function memStars(tries, pairs) {
    if (tries <= Math.round(pairs * 1.5)) return 3;
    if (tries <= Math.round(pairs * 2.2)) return 2;
    return 1;
  }
  function memStarText(n) { return '⭐'.repeat(n || 0); }
  /* 테마별 클리어 수(난이도 3개 중 몇 개 깼는지) */
  function memThemeCleared(themeId) {
    var cleared = App.SD.memCleared || {}, n = 0;
    for (var d = 0; d < MEM_DIFFS.length; d++) if (cleared[themeId + '_' + d]) n++;
    return n;
  }

  /* 테마 그림 lazy 로드 — 선택했을 때만 불러온다. 실패하면 cb(false)로 이모지 폴백 */
  function loadMemImg(themeIdx, cb) {
    var t = MEM_THEMES[themeIdx] || MEM_THEMES[0];
    if (window.MEM_IMG && window.MEM_IMG[t.id]) { cb(true); return; }
    var s = document.createElement('script');
    s.src = 'js/img-memory-' + t.id + '.js';
    s.onload = function () { cb(!!(window.MEM_IMG && window.MEM_IMG[t.id])); };
    s.onerror = function () { cb(false); };
    document.head.appendChild(s);
  }
  /* 그림이 준비된 뒤에 판을 깐다. 로딩 중 화면을 나가거나 다른 판을 시작하면 버린다 */
  function memStartWithImg(startFn) {
    var seq = ++memLoadSeq;
    setText('mem-guide', '🎨 그림을 불러와요…');
    loadMemImg(memTheme, function () {
      if (seq !== memLoadSeq) return;
      startFn();
    });
  }

  /* ── 💾 이어하기 ── */
  function memProgress() { return memMatched > 0 || memTries >= 3; }
  function persistMemory() {
    if (!memPlaying || !memProgress()) return;
    App.Resume.save('memory', {
      theme: memTheme, diff: memDiff, cards: memCards, matchedIdx: memMatchedIdx,
      matched: memMatched, tries: memTries, el: memEl,
      combo: memCombo, maxCombo: memMaxCombo, score: memScore
    });
  }
  function savedMemory() {
    var d = App.Resume.get('memory');
    if (!d || !Array.isArray(d.cards) || !d.cards.length || d.cards.length % 2) return null;
    if (!(d.matched > 0 || d.tries >= 3)) return null;
    if (d.matched >= d.cards.length / 2) { App.Resume.clear('memory'); return null; }
    /* 예전 저장본 값도 안전 범위로 맞춘다(openMemory 요약 표시 포함) */
    d.theme = Math.min(MEM_THEMES.length - 1, Math.max(0, d.theme || 0));
    d.diff = Math.min(MEM_DIFFS.length - 1, Math.max(0, d.diff || 0));
    return d;
  }
  /* 예전 이모지 카드 저장본 → 그림 번호. 같은 이모지는 같은 번호가 되게 짝을 지킨다 */
  function memNormalizeCards(cards, themeIdx) {
    if (typeof cards[0] === 'number') {
      return cards.map(function (n) { return Math.min(15, Math.max(0, n | 0)); });
    }
    var emojis = (MEM_THEMES[themeIdx] || MEM_THEMES[0]).emojis;
    var map = {}, used = {}, next = 0;
    return cards.map(function (em) {
      if (map[em] === undefined) {
        var idx = emojis.indexOf(em);
        if (idx < 0 || used[idx]) {
          while (used[next]) next++;
          idx = next;
        }
        map[em] = idx; used[idx] = true;
      }
      return map[em];
    });
  }

  function memClear() {
    clearInterval(memTid); memTid = null;
    clearTimeout(memPeekTid); memPeekTid = null;
    clearTimeout(memFlipTid); memFlipTid = null;
    memLocked = false; memOpen = [];
  }

  function buildThemes() {
    var box = $id('mem-themes');
    if (!box) return;
    box.innerHTML = '';
    MEM_THEMES.forEach(function (t, i) {
      var cleared = memThemeCleared(t.id);
      var b = document.createElement('button');
      b.className = 'gbtn mem-theme-btn ' + (i === memTheme ? 'gp' : 'gb');
      /* 테마 18종이 폰 한 화면에 들어가게, 클리어 기록이 있을 때만 아래줄을 보여 준다 */
      b.innerHTML = (i === memTheme ? '✅ ' : '') + t.icon + ' ' + t.name + (cleared ? ' ⭐' : '') +
        (cleared ? '<small>클리어 ' + cleared + '/' + MEM_DIFFS.length + '</small>' : '');
      b.onclick = function () {
        memTheme = i;
        App.SD.memTheme = i; App.writeSave();
        buildThemes();
        loadMemImg(i, function () {}); /* 고른 테마 그림을 미리 받아 둔다 */
      };
      box.appendChild(b);
    });
  }

  function memDiffSel() {
    injectFunStyle();
    memInjectStyle();
    memLoadSeq++; /* 불러오던 판이 뒤늦게 깔리지 않게 */
    $id('mem-diff-sel').style.display = 'flex';
    $id('mem-game').style.display = 'none';
    memClear();
    buildThemes();
    loadMemImg(memTheme, function () {});
    var best = App.SD.memBest || {};
    var diffRow = $id('mem-diff-sel').querySelector('.mem-diff-row');
    paintDiffButtons(diffRow, MEM_DIFFS.map(function (d, i) {
      var pairs = Math.floor(d.cols * d.rows / 2);
      var em = ['😊', '🤔', '🔥'][i];
      return em + ' ' + d.label + '<small class="fun-age">' + d.age + '·' + pairs + '쌍' +
        (best[i] ? '·최고 ' + best[i].tries + '회' + memStarText(best[i].stars) : '') + '</small>';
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
    memStartWithImg(memBeginCur);
  }
  function memRestart() {
    if (memPlaying && memProgress()) {
      App.Resume.confirmNew({
        emoji: '🃏', summary: '지금 판(맞춘 쌍 ' + memMatched + '개)은 사라지고 처음부터 해요.',
        onConfirm: function () { memStartWithImg(memBeginCur); }
      });
    } else memStartWithImg(memBeginCur);
  }

  function memBeginCur() {
    App.Resume.clear('memory');
    var d = MEM_DIFFS[memDiff];
    var cells = d.cols * d.rows;
    memPairs = Math.floor(cells / 2);
    memOpen = []; memMatched = 0; memMatchedIdx = []; memTries = 0; memEl = 0; memLocked = false;
    memCombo = 0; memMaxCombo = 0; memScore = 0;
    var pool = Util.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).slice(0, memPairs);
    memCards = Util.shuffle(pool.concat(pool));
    memBuildGrid();
  }
  function memRestore(d) {
    memTheme = Math.min(MEM_THEMES.length - 1, Math.max(0, d.theme || 0));
    memDiff = Math.min(MEM_DIFFS.length - 1, Math.max(0, d.diff || 0));
    /* 예전 도전(5×4=10쌍) 저장본도 카드 수 기준으로 이어서 할 수 있게 */
    memPairs = Math.floor(d.cards.length / 2);
    memCards = memNormalizeCards(d.cards, memTheme);
    memMatchedIdx = (d.matchedIdx || []).slice();
    memMatched = d.matched || 0; memTries = d.tries || 0; memEl = d.el || 0;
    memCombo = d.combo || 0; memMaxCombo = d.maxCombo || 0; memScore = d.score || 0;
    memOpen = []; memLocked = false;
    $id('mem-diff-sel').style.display = 'none';
    $id('mem-game').style.display = 'flex';
    memStartWithImg(memBuildGrid);
  }

  /* 콤보·점수 배지는 공통 index.html을 건드리지 않고 정보줄에 끼워 넣는다 */
  function memComboBadge() {
    var el = $id('mem-combo');
    if (el) return el;
    var bar = document.querySelector('#mem-game .mem-infobar');
    if (!bar) return null;
    el = document.createElement('div');
    el.className = 'mem-badge';
    el.id = 'mem-combo';
    bar.appendChild(el);
    return el;
  }
  function memHud(pulse) {
    setText('mem-tries', String(memTries));
    setText('mem-matched', String(memMatched));
    setText('mem-tm', String(memEl));
    var badge = memComboBadge();
    if (badge) {
      badge.textContent = '🔥 ' + memCombo + '콤보 · ' + memScore + '점';
      if (memCombo >= 2) badge.classList.add('mem-combo-on');
      else badge.classList.remove('mem-combo-on');
      if (pulse) {
        badge.classList.remove('mem-combo-pulse');
        void badge.offsetWidth;
        badge.classList.add('mem-combo-pulse');
      }
    }
  }

  function memBuildGrid() {
    memInjectStyle();
    var d = MEM_DIFFS[memDiff];
    memClear();
    memPlaying = true;
    memHud(false);
    memTid = setInterval(function () { memEl++; setText('mem-tm', String(memEl)); }, 1000);

    var vw = Math.min(window.innerWidth, 440);
    var gap = d.cols >= 6 ? 5 : 7;
    var cardSz = Math.floor((vw - 34 - (d.cols - 1) * gap) / d.cols);
    cardSz = Math.max(40, Math.min(cardSz, 84));

    var theme = memThemeDef();
    var sprite = window.MEM_IMG && window.MEM_IMG[theme.id];
    var grid = $id('mem-grid');
    grid.style.gridTemplateColumns = 'repeat(' + d.cols + ',' + cardSz + 'px)';
    grid.style.gap = gap + 'px';
    grid.innerHTML = '';
    memCards.forEach(function (picIdx, i) {
      var c = document.createElement('div');
      c.className = 'mem-card';
      c.dataset.i = String(i);
      c.style.width = cardSz + 'px';
      c.style.height = cardSz + 'px';
      c.setAttribute('role', 'button');
      c.setAttribute('aria-label', '기억력 카드');
      var front;
      if (sprite) {
        var px = (picIdx % 4) / 3 * 100, py = Math.floor(picIdx / 4) / 3 * 100;
        front = '<div class="mem-pic" style="background-image:url(&quot;' + sprite + '&quot;);' +
          'background-position:' + px + '% ' + py + '%"></div>';
      } else {
        front = '<span style="font-size:' + Math.round(cardSz * 0.52) + 'px">' + theme.emojis[picIdx] + '</span>';
      }
      c.innerHTML = '<div class="mem-inner"><div class="mem-face mem-back">⭐</div>' +
        '<div class="mem-face mem-front">' + front + '</div></div>';
      if (memMatchedIdx.indexOf(i) >= 0) c.classList.add('matched', 'flipped');
      c.onclick = function () { memFlip(c, i); };
      grid.appendChild(c);
    });
    /* 처음에 잠깐 보여 주는 미리보기 — 외울 시간을 주고 남은 초를 알려 준다 */
    if (memMatched === 0 && memTries === 0) {
      memLocked = true;
      var cards = grid.querySelectorAll('.mem-card');
      cards.forEach(function (c) { c.classList.add('flipped'); });
      var peekMs = MEM_DIFFS[memDiff].peek;
      var left = Math.ceil(peekMs / 1000);
      setText('mem-guide', '👀 잘 외워요! ' + left);
      var countTid = setInterval(function () {
        left--;
        if (left > 0) setText('mem-guide', '👀 잘 외워요! ' + left);
        else clearInterval(countTid);
      }, 1000);
      memPeekTid = setTimeout(function () {
        clearInterval(countTid);
        cards.forEach(function (c) { if (!c.classList.contains('matched')) c.classList.remove('flipped'); });
        memLocked = false;
        setText('mem-guide', '🃏 같은 그림 두 장을 찾아요!');
      }, peekMs);
    } else {
      setText('mem-guide', '🃏 같은 그림 두 장을 찾아요!');
    }
  }
  function memBurst(card, count) {
    if (!card) return;
    var grid = $id('mem-grid');
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('span');
      sp.className = 'mem-spark';
      sp.textContent = ['⭐', '✨', '💫'][i % 3];
      var ang = Math.random() * Math.PI * 2;
      sp.style.cssText = 'left:' + (card.offsetLeft + card.offsetWidth / 2) + 'px;top:' +
        (card.offsetTop + card.offsetHeight / 2) + 'px;--dx:' + Math.cos(ang) * 36 + 'px;--dy:' +
        (Math.sin(ang) * 30 - 14) + 'px;';
      grid.appendChild(sp);
      (function (node) { setTimeout(function () { node.remove(); }, 750); })(sp);
    }
  }

  function memFlip(card, idx) {
    if (memLocked || card.classList.contains('matched')) return;
    if (memOpen.indexOf(idx) >= 0) return;
    card.classList.add('flipped');
    memOpen.push(idx);
    Util.beep('ok');
    if (memOpen.length === 1) {
      setText('mem-guide', '👀 ' + memCardName(memCards[idx]) + '! 짝을 찾아요!');
      return;
    }
    memTries++;
    var a = memOpen[0], b = memOpen[1];
    if (memCards[a] === memCards[b]) {
      memMatched++;
      memCombo++;
      if (memCombo > memMaxCombo) memMaxCombo = memCombo;
      var gain = 100 + (memCombo - 1) * 50; /* 연속으로 맞출수록 보너스 점수 */
      memScore += gain;
      memHud(memCombo >= 2);
      var ca = document.querySelector('.mem-card[data-i="' + a + '"]');
      var cb = document.querySelector('.mem-card[data-i="' + b + '"]');
      [ca, cb].forEach(function (el) {
        if (!el) return;
        el.classList.add('matched', 'mem-pop');
        setTimeout(function () { el.classList.remove('mem-pop'); }, 500);
      });
      var sparks = Math.min(6 + memCombo * 2, 14);
      memBurst(ca, sparks); memBurst(cb, sparks);
      setText('mem-guide', memCombo >= 2
        ? '🔥 ' + memCombo + '연속 콤보! ' + memCardName(memCards[a]) + ' 짝 +' + gain + '점!'
        : '🎉 ' + memCardName(memCards[a]) + ' 짝을 찾았어요! ' + (memPairs - memMatched) + '쌍 남았어요!');
      memMatchedIdx.push(a, b);
      memOpen = [];
      try {
        var base = 660 + Math.min(memCombo, 8) * 70; /* 콤보가 쌓일수록 소리가 높아진다 */
        Util.tone(base, 0, 0.12);
        Util.tone(base + 220, 0.09, 0.16);
      } catch (e) { Util.beep('combo'); }
      persistMemory();
      if (memMatched === memPairs) memWin();
    } else {
      memCombo = 0;
      memHud(false);
      memLocked = true;
      persistMemory();
      var wa = document.querySelector('.mem-card[data-i="' + a + '"]');
      var wb = document.querySelector('.mem-card[data-i="' + b + '"]');
      if (wa) wa.classList.add('shake');
      if (wb) wb.classList.add('shake');
      Util.beep('ng');
      setText('mem-guide', '🤔 ' + memCardName(memCards[a]) + '와 ' + memCardName(memCards[b]) +
        ', 다른 그림이에요. 위치를 기억해요!');
      memFlipTid = setTimeout(function () {
        if (wa) { wa.classList.remove('shake'); wa.classList.remove('flipped'); }
        if (wb) { wb.classList.remove('shake'); wb.classList.remove('flipped'); }
        memOpen = [];
        memLocked = false;
      }, MEM_DIFFS[memDiff].flip);
    }
  }

  function memWin() {
    memClear();
    memPlaying = false;
    App.Resume.clear('memory');
    App.SD.memDone = (App.SD.memDone || 0) + 1;
    var stars = memStars(memTries, memPairs);
    if (!App.SD.memBest) App.SD.memBest = {};
    var prevBest = App.SD.memBest[memDiff];
    var isBest = !prevBest || memTries < prevBest.tries ||
      (memTries === prevBest.tries && memEl < prevBest.el);
    if (isBest) {
      App.SD.memBest[memDiff] = {
        tries: memTries, el: memEl,
        stars: Math.max(stars, (prevBest && prevBest.stars) || 0)
      };
    } else if (stars > (prevBest.stars || 0)) {
      prevBest.stars = stars;
    }
    if (!App.SD.memCleared) App.SD.memCleared = {};
    var clearKey = memThemeDef().id + '_' + memDiff;
    App.SD.memCleared[clearKey] = Math.max(stars, App.SD.memCleared[clearKey] || 0);
    if (memMaxCombo > (App.SD.memBestCombo || 0)) App.SD.memBestCombo = memMaxCombo;
    App.writeSave();
    App.checkAch();
    if (window.Mission) window.Mission.add('memory');
    setText('mem-guide', '🏆 다 찾았어요! ' + memStarText(stars));
    var done = document.querySelectorAll('.mem-card.matched');
    for (var i = 0; i < done.length && i < 6; i++) memBurst(done[i], 8);
    var themeName = memThemeDef().name;
    setTimeout(function () {
      App.earnReward('🃏', '기억력 ' + themeName + ' ' + MEM_DIFFS[memDiff].label + ' 완료! ' +
        memStarText(stars) + ' ' + memTries + '번 만에 ' + memEl + '초! ' + memScore + '점' +
        (memMaxCombo >= 2 ? ' · 최고 ' + memMaxCombo + '연속 콤보🔥' : '') +
        (isBest ? ' 🏆 최고 기록!' : '') + ' 두뇌왕 🧠');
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

  /* ══════════════════ 🔍 틀린그림찾기 (그림책 장면 45종 · 난이도 3단계) ══════════════════
     장면 이미지는 생성 일러스트 원본 1장을 기준으로 국소 수정(색 바꾸기·추가·제거·
     개수·크기·위치)한 쌍. 쉬움 3개 · 보통 5개 · 도전 7개. 이미지 데이터는
     js/diff-img-<장면>.js 를 장면 선택 시에만 불러온다(초기 로딩 가볍게).
     장면 순서는 이어하기 저장본(scene 인덱스) 호환을 위해 기존 장면 뒤에만 덧붙인다(v19 15종 → v20 45종). */

  var DIFF_SCENES = [
    { id: 'zoo', em: '🦁', name: '동물원 친구들', spots: [[0.723,0.105,0.085],[0.485,0.185,0.085],[0.042,0.855,0.085],[0.402,0.905,0.072],[0.635,0.275,0.072],[0.545,0.565,0.062],[0.758,0.85,0.062]] },
    { id: 'sea', em: '🐙', name: '바닷속 친구들', spots: [[0.705,0.42,0.085],[0.5,0.17,0.085],[0.08,0.445,0.085],[0.355,0.5,0.072],[0.515,0.765,0.072],[0.475,0.935,0.062],[0.205,0.615,0.062]] },
    { id: 'picnic', em: '🧺', name: '공원 소풍', spots: [[0.672,0.085,0.085],[0.5,0.14,0.085],[0.87,0.815,0.085],[0.235,0.565,0.072],[0.52,0.33,0.072],[0.042,0.85,0.062],[0.135,0.935,0.062]] },
    { id: 'farm', em: '🐮', name: '즐거운 농장', spots: [[0.215,0.365,0.085],[0.545,0.165,0.085],[0.76,0.89,0.085],[0.83,0.57,0.072],[0.46,0.735,0.072],[0.615,0.285,0.062],[0.705,0.945,0.062]] },
    { id: 'space', em: '🚀', name: '우주 여행', spots: [[0.525,0.305,0.085],[0.3,0.88,0.085],[0.885,0.145,0.085],[0.64,0.775,0.072],[0.425,0.72,0.072],[0.765,0.555,0.062],[0.765,0.725,0.062]] },
    { id: 'winter', em: '⛄', name: '겨울 마을', spots: [[0.415,0.57,0.085],[0.5,0.135,0.085],[0.185,0.86,0.085],[0.855,0.505,0.072],[0.565,0.885,0.072],[0.665,0.825,0.062],[0.545,0.545,0.062]] },
    { id: 'fair', em: '🎡', name: '신나는 놀이공원', spots: [[0.333,0.55,0.085],[0.245,0.242,0.085],[0.781,0.8,0.085],[0.815,0.914,0.072],[0.455,0.25,0.072],[0.125,0.844,0.062],[0.627,0.138,0.062]] },
    { id: 'market', em: '🍎', name: '활기찬 시장', spots: [[0.133,0.284,0.085],[0.88,0.781,0.085],[0.065,0.097,0.085],[0.675,0.528,0.072],[0.531,0.711,0.072],[0.216,0.645,0.062],[0.456,0.344,0.062]] },
    { id: 'garden', em: '🌸', name: '봄 정원', spots: [[0.285,0.884,0.085],[0.846,0.684,0.085],[0.465,0.316,0.085],[0.355,0.725,0.072],[0.677,0.528,0.072],[0.315,0.416,0.062],[0.526,0.356,0.062]] },
    /* v19 추가 6종: 차이 종류를 색·제거·개수·추가·크기·위치로 섞었다 */
    { id: 'aquarium', em: '🐠', name: '수족관 친구들', spots: [[0.19,0.25,0.085],[0.61,0.38,0.085],[0.53,0.62,0.085],[0.45,0.87,0.072],[0.745,0.59,0.072],[0.635,0.22,0.062],[0.665,0.865,0.062]] },
    { id: 'camp', em: '🏕️', name: '캠핑장', spots: [[0.2,0.57,0.11],[0.34,0.19,0.085],[0.52,0.3,0.085],[0.92,0.5,0.072],[0.34,0.795,0.072],[0.27,0.905,0.062],[0.79,0.28,0.062]] },
    { id: 'library', em: '📚', name: '도서관', spots: [[0.43,0.58,0.105],[0.49,0.83,0.085],[0.35,0.1,0.085],[0.56,0.08,0.072],[0.33,0.275,0.072],[0.795,0.11,0.062],[0.65,0.45,0.062]] },
    { id: 'bakery', em: '🧁', name: '빵집', spots: [[0.47,0.4,0.085],[0.6,0.11,0.085],[0.2,0.12,0.085],[0.63,0.52,0.072],[0.12,0.57,0.072],[0.725,0.685,0.062],[0.86,0.15,0.062]] },
    { id: 'station', em: '🚂', name: '기차역', spots: [[0.83,0.55,0.12],[0.31,0.12,0.085],[0.48,0.76,0.085],[0.2,0.88,0.072],[0.61,0.82,0.072],[0.635,0.185,0.062],[0.35,0.7,0.062]] },
    { id: 'beach', em: '🏖️', name: '해변', spots: [[0.3,0.45,0.085],[0.66,0.35,0.085],[0.79,0.89,0.085],[0.25,0.9,0.072],[0.875,0.72,0.072],[0.66,0.59,0.062],[0.4,0.71,0.062]] },
    /* v20 추가 30종: 기존 15종 뒤에 덧붙여 이어하기 scene 인덱스 호환 유지 */
    { id: 'school', em: '🏫', name: '학교 교실', spots: [[0.136,0.424,0.085],[0.685,0.26,0.085],[0.77,0.875,0.085],[0.82,0.66,0.072],[0.215,0.145,0.072],[0.36,0.048,0.062],[0.89,0.154,0.062]] },
    { id: 'playground', em: '🛝', name: '놀이터', spots: [[0.235,0.665,0.085],[0.70,0.17,0.12],[0.575,0.885,0.085],[0.095,0.225,0.072],[0.52,0.32,0.072],[0.28,0.836,0.062],[0.323,0.569,0.062]] },
    { id: 'kitchen', em: '🍳', name: '부엌', spots: [[0.07,0.38,0.13],[0.315,0.835,0.085],[0.641,0.445,0.085],[0.257,0.419,0.072],[0.817,0.465,0.072],[0.898,0.7,0.062],[0.808,0.072,0.062]] },
    { id: 'kidsroom', em: '🧸', name: '아이 방', spots: [[0.27,0.68,0.085],[0.875,0.55,0.085],[0.335,0.155,0.085],[0.425,0.905,0.072],[0.615,0.155,0.072],[0.52,0.82,0.062],[0.637,0.365,0.062]] },
    { id: 'forest', em: '🌲', name: '숲속', spots: [[0.114,0.64,0.085],[0.738,0.24,0.085],[0.398,0.8,0.085],[0.54,0.61,0.072],[0.285,0.3,0.072],[0.858,0.212,0.062],[0.308,0.658,0.062]] },
    { id: 'mountain', em: '🏔️', name: '산', spots: [[0.236,0.11,0.085],[0.315,0.525,0.085],[0.754,0.1,0.085],[0.065,0.115,0.072],[0.475,0.13,0.072],[0.39,0.425,0.062],[0.905,0.825,0.062]] },
    { id: 'river', em: '🏞️', name: '강가', spots: [[0.46,0.69,0.085],[0.875,0.145,0.085],[0.735,0.435,0.085],[0.702,0.785,0.072],[0.53,0.845,0.072],[0.102,0.801,0.062],[0.162,0.853,0.062]] },
    { id: 'meadow', em: '🌼', name: '꽃밭', spots: [[0.065,0.52,0.085],[0.6,0.115,0.085],[0.225,0.855,0.085],[0.315,0.195,0.072],[0.52,0.3,0.072],[0.752,0.91,0.062],[0.737,0.75,0.062]] },
    { id: 'pond', em: '🦆', name: '연못', spots: [[0.315,0.619,0.085],[0.676,0.562,0.085],[0.751,0.672,0.085],[0.886,0.73,0.072],[0.345,0.825,0.072],[0.737,0.284,0.062],[0.915,0.285,0.062]] },
    { id: 'orchard', em: '🍎', name: '과수원', spots: [[0.755,0.545,0.085],[0.076,0.556,0.085],[0.578,0.785,0.085],[0.145,0.175,0.072],[0.6,0.93,0.072],[0.692,0.72,0.062],[0.224,0.621,0.062]] },
    { id: 'firehouse', em: '🚒', name: '소방서', spots: [[0.459,0.135,0.085],[0.489,0.875,0.085],[0.935,0.82,0.085],[0.878,0.692,0.072],[0.572,0.247,0.072],[0.554,0.075,0.062],[0.889,0.912,0.062]] },
    { id: 'postoffice', em: '📮', name: '우체국', spots: [[0.556,0.642,0.085],[0.729,0.77,0.085],[0.874,0.62,0.085],[0.049,0.499,0.072],[0.4,0.9,0.072],[0.644,0.72,0.062],[0.914,0.143,0.062]] },
    { id: 'toyshop', em: '🧸', name: '장난감 가게', spots: [[0.175,0.877,0.085],[0.322,0.637,0.085],[0.042,0.4,0.085],[0.754,0.845,0.072],[0.396,0.737,0.072],[0.449,0.585,0.062],[0.897,0.793,0.062]] },
    { id: 'flowershop', em: '💐', name: '꽃집', spots: [[0.485,0.316,0.125],[0.718,0.813,0.085],[0.347,0.858,0.085],[0.757,0.493,0.072],[0.6,0.92,0.072],[0.81,0.321,0.062],[0.523,0.865,0.062]] },
    { id: 'icecream', em: '🍦', name: '아이스크림 가게', spots: [[0.385,0.61,0.085],[0.861,0.562,0.085],[0.713,0.899,0.085],[0.928,0.782,0.072],[0.163,0.602,0.072],[0.781,0.448,0.062],[0.685,0.205,0.062]] },
    { id: 'supermarket', em: '🛒', name: '마트', spots: [[0.379,0.524,0.085],[0.505,0.16,0.085],[0.957,0.907,0.085],[0.085,0.108,0.072],[0.845,0.603,0.072],[0.148,0.582,0.062],[0.914,0.248,0.062]] },
    { id: 'busstop', em: '🚌', name: '버스 정류장', spots: [[0.15,0.55,0.13],[0.635,0.819,0.085],[0.554,0.671,0.085],[0.419,0.657,0.072],[0.396,0.335,0.072],[0.064,0.755,0.062],[0.792,0.793,0.062]] },
    { id: 'airport', em: '✈️', name: '공항', spots: [[0.629,0.845,0.085],[0.965,0.729,0.085],[0.675,0.233,0.085],[0.355,0.725,0.072],[0.574,0.374,0.072],[0.607,0.111,0.062],[0.737,0.903,0.062]] },
    { id: 'harbor', em: '⛵', name: '항구', spots: [[0.326,0.458,0.085],[0.043,0.625,0.085],[0.725,0.775,0.085],[0.509,0.836,0.072],[0.338,0.862,0.072],[0.627,0.165,0.062],[0.44,0.944,0.062]] },
    { id: 'lighthouse', em: '🗼', name: '등대', spots: [[0.798,0.42,0.085],[0.218,0.507,0.085],[0.281,0.899,0.085],[0.664,0.444,0.072],[0.419,0.945,0.072],[0.288,0.232,0.062],[0.301,0.64,0.062]] },
    { id: 'castle', em: '🏰', name: '성', spots: [[0.635,0.175,0.085],[0.73,0.805,0.085],[0.185,0.145,0.085],[0.752,0.618,0.072],[0.135,0.325,0.072],[0.535,0.165,0.062],[0.63,0.905,0.062]] },
    { id: 'village', em: '🏘️', name: '마을', spots: [[0.175,0.435,0.085],[0.565,0.915,0.085],[0.565,0.2,0.085],[0.44,0.495,0.072],[0.925,0.82,0.072],[0.3,0.67,0.062],[0.67,0.33,0.062]] },
    { id: 'rainbow', em: '🌈', name: '무지개 언덕', spots: [[0.79,0.12,0.085],[0.935,0.6,0.085],[0.52,0.615,0.085],[0.23,0.475,0.072],[0.155,0.75,0.072],[0.465,0.755,0.062],[0.745,0.782,0.062]] },
    { id: 'waterfall', em: '💧', name: '폭포', spots: [[0.14,0.86,0.085],[0.648,0.725,0.085],[0.41,0.65,0.085],[0.078,0.485,0.072],[0.79,0.42,0.072],[0.375,0.815,0.062],[0.542,0.712,0.062]] },
    { id: 'cave', em: '🔦', name: '동굴 탐험', spots: [[0.782,0.6,0.085],[0.76,0.115,0.085],[0.5,0.095,0.085],[0.215,0.735,0.072],[0.652,0.72,0.072],[0.432,0.8,0.062],[0.295,0.915,0.062]] },
    { id: 'island', em: '🏝️', name: '섬', spots: [[0.91,0.28,0.095],[0.7,0.395,0.085],[0.6,0.545,0.085],[0.12,0.575,0.072],[0.29,0.9,0.072],[0.092,0.9,0.062],[0.69,0.172,0.062]] },
    { id: 'snowpark', em: '🛷', name: '눈썰매장', spots: [[0.125,0.655,0.085],[0.61,0.65,0.085],[0.475,0.695,0.085],[0.828,0.5,0.072],[0.207,0.88,0.072],[0.832,0.625,0.058],[0.905,0.555,0.058]] },
    { id: 'autumnpark', em: '🍁', name: '가을 공원', spots: [[0.835,0.19,0.15],[0.255,0.83,0.085],[0.36,0.74,0.085],[0.28,0.525,0.072],[0.845,0.69,0.072],[0.67,0.922,0.062],[0.617,0.147,0.062]] },
    { id: 'nightmarket', em: '🏮', name: '밤 시장', spots: [[0.867,0.245,0.085],[0.73,0.078,0.085],[0.475,0.08,0.085],[0.287,0.35,0.072],[0.217,0.822,0.08],[0.775,0.81,0.062],[0.64,0.05,0.062]] },
    { id: 'circus', em: '🎪', name: '서커스', spots: [[0.155,0.415,0.085],[0.132,0.76,0.085],[0.5,0.8,0.085],[0.36,0.545,0.072],[0.29,0.6,0.072],[0.97,0.725,0.062],[0.515,0.46,0.062]] }
  ];
  var DIFF_LEVELS = [
    { id: 'easy', label: '😊 쉬움', age: '5~6살', count: 3, hintMax: 99 },
    { id: 'normal', label: '🤔 보통', age: '7살', count: 5, hintMax: 5 },
    { id: 'hard', label: '🔥 도전', age: '8~10살', count: 7, hintMax: 3 }
  ];

  var dfSceneIdx = 0, dfLevel = 'easy', dfFoundSet = [], dfHints = 0, dfWrong = 0,
    dfTid = null, dfEl = 0, dfDone = false, dfPlaying = false, dfLoading = false;
  /* 힌트 단계화: 같은 자리를 두 번 누르면 범위 힌트 → 정확한 위치 */
  var dfHintSpot = -1, dfHintStage = 0;
  /* 확대 보기: 배율과 화면 중심이 가리키는 그림 좌표(0~1) */
  var dfZoom = 1, dfViewX = 0.5, dfViewY = 0.5, dfSuppressTapUntil = 0;
  /* 장면 그림 종횡비(h/w). 대부분 3:2지만 일부 4:3 장면이 있어 그림에 맞춰 표시한다
     (고정 3:2로 자르면 좌표가 어긋나고 위아래가 잘린다) */
  var dfAspect = 2 / 3;

  function dfScene() { return DIFF_SCENES[dfSceneIdx]; }
  function dfTotal() {
    for (var i = 0; i < DIFF_LEVELS.length; i++) if (DIFF_LEVELS[i].id === dfLevel) return DIFF_LEVELS[i].count;
    return 3;
  }
  function dfLevelLabel() {
    for (var i = 0; i < DIFF_LEVELS.length; i++) if (DIFF_LEVELS[i].id === dfLevel) return DIFF_LEVELS[i].label;
    return '';
  }
  function dfTodayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  /* 오늘의 틀린그림: 날짜로만 정해져 하루 동안 같은 장면이 나온다 */
  function dfTodayIdx() {
    var s = dfTodayKey(), h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % DIFF_SCENES.length;
  }
  function dfTodayDone() {
    var t = App.SD.diffToday;
    return !!(t && t.date === dfTodayKey() && t.scene === DIFF_SCENES[dfTodayIdx()].id && t.done);
  }

  /* 공통 CSS를 건드리지 않고 틀린그림찾기 전용 스타일·버튼을 주입한다 */
  function injectDiffUI() {
    if (!document.getElementById('diff-c-style')) {
      var css =
        '.df-progress{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;' +
        'color:#fff;font-size:.82rem;margin:2px 0 7px;max-width:100%;}' +
        '.df-today-btn{font-family:inherit;border:2px solid #FFD93D;background:rgba(255,217,61,.22);' +
        'color:#fff;border-radius:999px;padding:6px 12px;font-size:.82rem;cursor:pointer;white-space:nowrap;}' +
        '.df-today-btn:active{background:rgba(255,217,61,.45);}' +
        '.df-tools{display:flex;gap:8px;justify-content:center;margin:2px 0 6px;flex-wrap:wrap;}' +
        '.df-tool-btn{font-family:inherit;border:2px solid rgba(255,255,255,.45);background:rgba(255,255,255,.16);' +
        'color:#fff;border-radius:999px;padding:7px 14px;font-size:.88rem;cursor:pointer;min-width:0;}' +
        '.df-tool-btn.on{background:#FFD93D;color:#880e4f;border-color:#FFD93D;font-weight:bold;}' +
        '.diff-stage-btn{line-height:1.2;}' +
        '.diff-stage-btn small{display:block;font-size:.58rem;opacity:.88;letter-spacing:1px;}' +
        '.diff-panel-wrap{overflow:hidden;border-radius:14px;}' +
        '.diff-panels.df-zoomed .diff-panel-wrap{touch-action:none;cursor:grab;}' +
        '.df-spark{position:absolute;transform:translate(-50%,-50%);font-size:22px;pointer-events:none;z-index:4;' +
        'animation:dfSpark .9s ease-out forwards;text-shadow:0 2px 6px rgba(255,255,255,.9);}' +
        '@keyframes dfSpark{0%{opacity:0;transform:translate(-50%,-50%) scale(.4) rotate(0deg);}' +
        '35%{opacity:1;transform:translate(-50%,-90%) scale(1.25) rotate(25deg);}' +
        '100%{opacity:0;transform:translate(-50%,-160%) scale(1) rotate(50deg);}}' +
        '.diff-ring-range{position:absolute;border:5px dashed rgba(255,217,61,.95);border-radius:50%;' +
        'background:rgba(255,217,61,.14);box-shadow:0 0 18px 4px rgba(255,217,61,.55);' +
        'animation:hintRing .55s ease-in-out infinite alternate;pointer-events:none;z-index:3;}';
      var st = document.createElement('style');
      st.id = 'diff-c-style';
      st.textContent = css;
      document.head.appendChild(st);
    }
    var stages = $id('df-stages');
    if (stages && !$id('df-progress')) {
      var prog = document.createElement('div');
      prog.className = 'df-progress';
      prog.id = 'df-progress';
      prog.innerHTML = '<span id="df-progress-text"></span>' +
        '<button type="button" class="df-today-btn" id="df-today"></button>' +
        '<button type="button" class="df-today-btn" id="df-random">🎲 아무 그림</button>';
      stages.parentNode.insertBefore(prog, stages);
      $id('df-today').onclick = function () { dfPick(dfTodayIdx(), dfLevel); };
      $id('df-random').onclick = function () {
        var i = dfSceneIdx;
        while (DIFF_SCENES.length > 1 && i === dfSceneIdx) i = Math.floor(Math.random() * DIFF_SCENES.length);
        dfPick(i, dfLevel);
      };
    }
    var panels = $id('df-panels');
    if (panels && !$id('df-tools')) {
      var tools = document.createElement('div');
      tools.className = 'df-tools';
      tools.id = 'df-tools';
      tools.innerHTML = '<button type="button" class="df-tool-btn" id="df-zoom">🔍 크게 보기</button>';
      panels.parentNode.insertBefore(tools, panels.nextSibling);
      $id('df-zoom').onclick = function () { dfToggleZoom(); };
      dfBindPan(panels);
    }
    /* 틀린 횟수 배지(기존 정보줄에 덧붙인다) */
    var info = document.querySelector('#diff-game .diff-infobar');
    if (info && !$id('df-wrong')) {
      var badge = document.createElement('div');
      badge.className = 'diff-badge';
      badge.innerHTML = '❌ <span id="df-wrong">0</span>';
      info.appendChild(badge);
    }
  }

  function dfProgressText() {
    var cleared = App.SD.diffCleared || {}, stars = 0, done = 0;
    DIFF_SCENES.forEach(function (sc) {
      DIFF_LEVELS.forEach(function (l) {
        var v = cleared[sc.id + '_' + l.id] || 0;
        stars += v;
        if (v > 0) done++;
      });
    });
    var total = DIFF_SCENES.length * DIFF_LEVELS.length;
    setText('df-progress-text', '⭐ 별 ' + stars + '/' + (total * 3) + ' · 깬 그림 ' + done + '/' + total);
    var todayBtn = $id('df-today');
    if (todayBtn) {
      var sc = DIFF_SCENES[dfTodayIdx()];
      todayBtn.textContent = '📅 오늘의 그림: ' + sc.em + ' ' + sc.name + (dfTodayDone() ? ' ✅' : '');
    }
  }

  /* ── 🔍 확대 보기 (버튼 토글 + 끌어서 이동 + 두 손가락 핀치) ── */
  function dfApplyZoom() {
    ['df-img-a', 'df-img-b', 'df-marks-a', 'df-marks-b'].forEach(function (id) {
      var el = $id(id);
      if (!el) return;
      if (dfZoom <= 1) { el.style.transform = ''; el.style.transformOrigin = ''; return; }
      var wrap = el.parentNode;
      var w = wrap.clientWidth || 1, h = wrap.clientHeight || 1;
      var tx = w * (0.5 - dfZoom * dfViewX);
      var ty = h * (0.5 - dfZoom * dfViewY);
      el.style.transformOrigin = '0 0';
      el.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + dfZoom + ')';
    });
    var panels = $id('df-panels');
    if (panels) panels.classList.toggle('df-zoomed', dfZoom > 1);
    var btn = $id('df-zoom');
    if (btn) {
      btn.textContent = dfZoom > 1 ? '🔍 원래 크기 (끌어서 이동)' : '🔍 크게 보기';
      btn.classList.toggle('on', dfZoom > 1);
    }
  }
  function dfSetZoom(z, cx, cy) {
    dfZoom = z;
    if (z <= 1) { dfViewX = 0.5; dfViewY = 0.5; }
    else {
      var half = 0.5 / z;
      dfViewX = Math.min(1 - half, Math.max(half, (cx === undefined ? 0.5 : cx)));
      dfViewY = Math.min(1 - half, Math.max(half, (cy === undefined ? 0.5 : cy)));
    }
    dfApplyZoom();
  }
  function dfToggleZoom() {
    if (dfZoom > 1) dfSetZoom(1);
    else {
      dfSetZoom(2, 0.5, 0.5);
      setText('df-guide', '🔍 크게 봐요! 그림을 끌면 움직이고, 다른 곳을 눌러 찾을 수도 있어요.');
    }
  }
  function dfBindPan(panels) {
    var pointers = {}, drag = null, pinchDist = 0;
    panels.addEventListener('pointerdown', function (e) {
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        drag = null;
      } else if (dfZoom > 1) {
        drag = { x: e.clientX, y: e.clientY, vx: dfViewX, vy: dfViewY, moved: false };
      }
    });
    panels.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 2 && pinchDist > 0) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist > pinchDist * 1.25 && dfZoom <= 1) { dfSetZoom(2, 0.5, 0.5); pinchDist = dist; }
        else if (dist < pinchDist * 0.8 && dfZoom > 1) { dfSetZoom(1); pinchDist = dist; }
        dfSuppressTapUntil = Date.now() + 350;
        return;
      }
      if (!drag || dfZoom <= 1) return;
      var wrap = panels.querySelector('.diff-panel-wrap');
      var w = (wrap && wrap.clientWidth) || 1, h = (wrap && wrap.clientHeight) || 1;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
      if (drag.moved) {
        var half = 0.5 / dfZoom;
        dfViewX = Math.min(1 - half, Math.max(half, drag.vx - dx / (w * dfZoom)));
        dfViewY = Math.min(1 - half, Math.max(half, drag.vy - dy / (h * dfZoom)));
        dfApplyZoom();
      }
    });
    function endPointer(e) {
      delete pointers[e.pointerId];
      if (drag && drag.moved) dfSuppressTapUntil = Date.now() + 350;
      if (!Object.keys(pointers).length) { drag = null; pinchDist = 0; }
    }
    panels.addEventListener('pointerup', endPointer);
    panels.addEventListener('pointercancel', endPointer);
  }

  /* ── 💾 이어하기 (v2: 장면·난이도·찾은 번호. 예전 이모지판 저장본은 버린다) ── */
  function persistDiff() {
    if (!dfPlaying || dfDone || !dfFoundSet.length) return;
    App.Resume.save('diff', {
      v: 2, scene: dfSceneIdx, level: dfLevel,
      found: dfFoundSet.slice(), hints: dfHints, wrong: dfWrong, el: dfEl,
      hintSpot: dfHintSpot, hintStage: dfHintStage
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
    /* 장면이 늘어나도 옛 인덱스는 그대로 유효하다. 범위를 벗어난 값만 버린다. */
    if (!(d.scene >= 0 && d.scene < DIFF_SCENES.length)) { App.Resume.clear('diff'); return null; }
    d.found = d.found.filter(function (i) { return i >= 0 && i < total; });
    if (!d.found.length) { App.Resume.clear('diff'); return null; }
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

  function dfStarText(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += (i < n ? '★' : '☆');
    return out;
  }
  function buildDiffRows() {
    injectDiffUI();
    dfProgressText();
    var row = $id('df-stages');
    if (row) {
      row.innerHTML = '';
      var cleared = App.SD.diffCleared || {};
      DIFF_SCENES.forEach(function (sc, i) {
        var b = document.createElement('button');
        b.className = 'diff-stage-btn' + (i === dfSceneIdx ? ' active' : '');
        /* 난이도별 클리어 별을 버튼 아래에 그대로 보여 준다 */
        var stars = DIFF_LEVELS.map(function (l) {
          return dfStarText(cleared[sc.id + '_' + l.id] || 0);
        }).join(' ');
        b.innerHTML = sc.em + ' ' + sc.name + (i === dfTodayIdx() ? ' 📅' : '') +
          '<small>쉬움·보통·도전 ' + stars + '</small>';
        b.onclick = function () { dfPick(i, dfLevel); };
        row.appendChild(b);
        if (i === dfSceneIdx && b.scrollIntoView) {
          try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
        }
      });
    }
    var lrow = $id('df-levels');
    if (lrow) {
      lrow.innerHTML = '';
      var cleared2 = App.SD.diffCleared || {};
      DIFF_LEVELS.forEach(function (l) {
        var b = document.createElement('button');
        b.className = 'diff-level-btn' + (l.id === dfLevel ? ' active' : '');
        var best = (App.SD.diffBest || {})[dfScene().id + '_' + l.id];
        b.innerHTML = l.label + '<small>' + l.age + '·' + l.count + '개·힌트 ' +
          (l.hintMax > 90 ? '무제한' : l.hintMax + '번') +
          ' ' + dfStarText(cleared2[dfScene().id + '_' + l.id] || 0) +
          (best ? '·최고 ' + best + '초' : '') + '</small>';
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

  function dfMark(spotIdx, cls, scale) {
    var s = dfScene().spots[spotIdx];
    ['df-marks-a', 'df-marks-b'].forEach(function (layerId) {
      var layer = $id(layerId);
      if (!layer) return;
      var mark = document.createElement('div');
      mark.className = cls || 'diff-mark';
      var size = Math.max(13, s[2] * 2 * 100 * (scale || 1));
      mark.style.width = size + '%';
      mark.style.paddingTop = size + '%';
      mark.style.left = 'calc(' + (s[0] * 100) + '% - ' + (size / 2) + '%)';
      mark.style.top = 'calc(' + (s[1] * 100) + '% - ' + (size / 2 * dfAspect) + '%)';
      layer.appendChild(mark);
      if (cls === 'diff-ring2' || cls === 'diff-ring-range') {
        setTimeout(function () { mark.remove(); }, 2100);
      }
    });
  }
  /* 찾았을 때 양쪽 그림에 동그라미와 함께 반짝이를 띄운다 */
  function dfSparkle(spotIdx) {
    var s = dfScene().spots[spotIdx];
    ['df-marks-a', 'df-marks-b'].forEach(function (layerId) {
      var layer = $id(layerId);
      if (!layer) return;
      ['✨', '⭐', '💫'].forEach(function (em, i) {
        var sp = document.createElement('div');
        sp.className = 'df-spark';
        sp.textContent = em;
        sp.style.left = (s[0] * 100 + (i - 1) * 5) + '%';
        sp.style.top = (s[1] * 100) + '%';
        sp.style.animationDelay = (i * 0.12) + 's';
        layer.appendChild(sp);
        setTimeout(function () { sp.remove(); }, 1300);
      });
    });
  }

  function newScene(restore) {
    injectDiffUI();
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
    dfHintSpot = restore ? (restore.hintSpot === undefined ? -1 : restore.hintSpot) : -1;
    dfHintStage = restore ? (restore.hintStage || 0) : 0;
    dfSetZoom(1);
    var total = dfTotal();
    setText('df-tm', String(dfEl));
    setText('df-hints', String(dfHints));
    setText('df-wrong', String(dfWrong));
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
      var imgA = $id('df-img-a'), imgB = $id('df-img-b');
      imgA.onload = function () {
        if (dfScene().id !== scene.id || !imgA.naturalWidth) return;
        dfAspect = imgA.naturalHeight / imgA.naturalWidth;
        imgA.style.aspectRatio = imgA.naturalWidth + '/' + imgA.naturalHeight;
        imgB.style.aspectRatio = imgA.style.aspectRatio;
        /* 종횡비가 바뀌면 이미 찾은 동그라미 위치를 다시 맞춘다 */
        $id('df-marks-a').innerHTML = '';
        $id('df-marks-b').innerHTML = '';
        dfFoundSet.forEach(function (idx) { dfMark(idx); });
        dfApplyZoom();
      };
      imgA.src = img.a;
      imgB.src = img[level];
      dfApplyZoom();
      setText('df-guide', restore
        ? '💾 이어서 해요! ' + (total - dfFoundSet.length) + '개 남았어요!'
        : '👆 위아래 그림에서 다른 곳을 콕 눌러요! (' + total + '개)' +
          (dfSceneIdx === dfTodayIdx() ? ' 📅 오늘의 그림이에요!' : ''));
    });
  }

  function dfTap(e, wrap) {
    if (dfDone || dfLoading || !dfPlaying) return;
    if (Date.now() < dfSuppressTapUntil) return; /* 끌어서 이동한 직후의 클릭은 찾기로 치지 않는다 */
    var rect = wrap.getBoundingClientRect();
    /* 확대 중이면 화면 좌표를 그림 좌표로 되돌린다 */
    var sx = dfViewX + (((e.clientX - rect.left) / rect.width) - 0.5) / dfZoom;
    var sy = dfViewY + (((e.clientY - rect.top) / rect.height) - 0.5) / dfZoom;
    var total = dfTotal();
    var hit = -1, minD = 999;
    for (var i = 0; i < total; i++) {
      if (dfFoundSet.indexOf(i) >= 0) continue;
      var s = dfScene().spots[i];
      var dx = (s[0] - sx), dy = (s[1] - sy) * dfAspect;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < s[2] + 0.018 && dist < minD) { minD = dist; hit = i; }
    }
    if (hit >= 0) {
      dfFoundSet.push(hit);
      if (dfHintSpot === hit) { dfHintSpot = -1; dfHintStage = 0; }
      setText('df-found', String(dfFoundSet.length));
      var dotEls = $id('df-found-dots').children;
      if (dotEls[dfFoundSet.length - 1]) dotEls[dfFoundSet.length - 1].classList.add('found');
      Util.beep('combo');
      dfMark(hit);       /* 양쪽 그림에 동그라미 */
      dfSparkle(hit);    /* 반짝 연출 */
      persistDiff();
      if (dfFoundSet.length >= total) diffWin();
      else setText('df-guide', '👍 찾았어요! ' + (total - dfFoundSet.length) + '개 남았어요!');
    } else {
      dfWrong++;
      setText('df-wrong', String(dfWrong));
      Util.beep('ng');
      setText('df-guide', '❌ 여기가 아니에요. 천천히 다시 찾아볼까요?');
      /* 틀린 표시는 패널마다 최신 1개만 남겨 쌓이지 않게 한다 */
      var old = wrap.querySelectorAll('.diff-wrong-x');
      for (var k = 0; k < old.length; k++) old[k].remove();
      var x = document.createElement('div');
      x.className = 'diff-wrong-x';
      x.textContent = '✕';
      x.style.left = ((e.clientX - rect.left) / rect.width * 100) + '%';
      x.style.top = ((e.clientY - rect.top) / rect.height * 100) + '%';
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
    if (!App.SD.diffCleared) App.SD.diffCleared = {};
    var ck = dfScene().id + '_' + dfLevel;
    if (stars > (App.SD.diffCleared[ck] || 0)) App.SD.diffCleared[ck] = stars; /* 별은 최고 기록만 남긴다 */
    if (!App.SD.diffBest) App.SD.diffBest = {};
    var isBest = !App.SD.diffBest[ck] || dfEl < App.SD.diffBest[ck];
    if (isBest) App.SD.diffBest[ck] = dfEl;
    App.SD.diffDone = (App.SD.diffDone || 0) + 1;
    if (dfSceneIdx === dfTodayIdx()) {
      App.SD.diffToday = { date: dfTodayKey(), scene: dfScene().id, done: true };
    }
    App.writeSave();
    App.checkAch();
    if (window.Mission) {
      window.Mission.add('diff');
      if (dfSceneIdx === dfTodayIdx()) window.Mission.add('diffToday'); /* 미션 풀에 없으면 무시된다 */
    }
    setText('df-guide', '🎉 모두 찾았어요! ' + Util.stars(stars) + ' ' + dfEl + '초' +
      (isBest ? ' · 최고 기록!' : ' · 최고 ' + App.SD.diffBest[ck] + '초') +
      (dfSceneIdx === dfTodayIdx() ? ' 📅 오늘의 그림 완료!' : ''));
    Util.doConfetti();
    Util.beep('win');
    buildDiffRows();
    var nextBtn = $id('df-next');
    if (nextBtn) nextBtn.style.display = '';
    setTimeout(function () {
      App.earnReward('🔍', dfScene().name + ' ' + dfLevelLabel() + ' 완료! ' + Util.stars(stars) + ' 매의 눈! 👁️');
    }, 400);
  }

  /* 힌트 단계화: 1단계는 넓은 범위, 같은 자리를 다시 누르면 2단계 정확한 위치 */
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
    var h;
    if (dfHintSpot >= 0 && dfHintStage === 1 && rest.indexOf(dfHintSpot) >= 0) {
      h = dfHintSpot;
      dfHintStage = 2;
    } else {
      h = rest[Math.floor(Math.random() * rest.length)];
      dfHintSpot = h;
      dfHintStage = 1;
    }
    dfHints++;
    setText('df-hints', String(dfHints));
    persistDiff();
    var left = (lv && lv.hintMax < 90) ? ' (힌트 ' + (lv.hintMax - dfHints) + '번 남음)' : '';
    if (dfHintStage === 1) {
      dfMark(h, 'diff-ring-range', 2.4);
      setText('df-guide', '💡 점선 동그라미 근처에 하나 있어요! 한 번 더 누르면 정확히 알려줘요.' + left);
    } else {
      dfMark(h, 'diff-ring2');
      setText('df-guide', '💡 반짝이는 곳을 잘 봐요!' + left);
      dfHintSpot = -1;
      dfHintStage = 0;
      persistDiff();
    }
  }

  function diffNext() {
    dfSceneIdx = (dfSceneIdx + 1) % DIFF_SCENES.length;
    newScene();
  }
  function diffToday() { dfPick(dfTodayIdx(), dfLevel); }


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
    _qa: function () { return { pairs: memPairs, matched: memMatched, tries: memTries, cards: memCards.length, theme: memTheme, themes: MEM_THEMES.length, diff: memDiff }; }
  };
  window.Balloon = {
    begin: balloonBegin, stop: balloonStop,
    _qa: function () { return { score: balSc, miss: balMiss, combo: balCombo, left: balTimeLeft, live: balBubbles.length, diff: balDiff, missMax: balParam().missMax }; }
  };
  window.DiffGame = {
    newScene: newScene, hint: diffHint, restart: diffRestart, next: diffNext, tap: dfTap,
    zoom: dfToggleZoom, today: diffToday,
    _qa: function () { return { scene: dfScene().id, sceneIdx: dfSceneIdx, scenes: DIFF_SCENES.length, level: dfLevel, found: dfFoundSet.slice(), total: dfTotal(), hints: dfHints, wrong: dfWrong, hintStage: dfHintStage, zoom: dfZoom, todayIdx: dfTodayIdx(), aspect: dfAspect, spots: dfScene().spots.slice(0, dfTotal()) }; }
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
