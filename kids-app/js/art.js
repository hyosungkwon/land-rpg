/* kids-app/js/art.js — 🖍️ 색칠하기(단계별 도안) · 👗 캐릭터 꾸미기
   색칠하기는 '영역(region)' 방식이라 손가락이 조금 빗나가도 누른 부분이
   정확히 칠해지고 안쪽이 새어 나가지 않습니다.
   단계: 쉬움(5~6살 큰 칸) / 보통(7살) / 도전(8~10살 작은 칸·패턴 붓).
   칠한 상태는 도안별로 자동 저장되고, 스티커·미션은 80% 이상 칠했을 때
   도안마다 하루 한 번만 줍니다(저장 반복으로 모으는 것 방지).
   새 세이브 필드: colLevel·colDesign·colWork·colBrush·colRewarded,
   dressTier·dressSlots·dressThemeDate (기존 필드는 그대로). */
(function () {
  'use strict';

  var App = window.App;
  var Util = window.Util;
  var KD = window.KD;
  var $id = function (x) { return document.getElementById(x); };
  var setText = function (x, v) { var e = $id(x); if (e) e.textContent = v; };

  /* 공통 CSS를 건드리지 않고 이 파일에서만 쓰는 스타일·배경 일러스트를 입힌다.
     배경 이미지는 img-art-e.js(window.IMG_E)가 등록돼 있을 때만 적용된다. */
  function injectStyle() {
    if ($id('art-e-css')) return;
    var st = document.createElement('style');
    st.id = 'art-e-css';
    var img = window.IMG_E || {};
    var css = [
      '.lv-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:2px 0 6px;width:100%;}',
      '.lv-chip{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.35);border-radius:999px;padding:6px 12px;font-size:.78rem;color:#5a3e00;cursor:pointer;min-height:36px;}',
      '.lv-chip.active{background:#fff;border-color:#FF8A65;color:#e65100;box-shadow:0 3px 10px rgba(0,0,0,.18);}',
      '.lv-chip small{display:block;font-size:.6rem;opacity:.75;}',
      '.col-prog{display:flex;align-items:center;gap:8px;width:100%;max-width:460px;margin:7px 0 2px;}',
      '.col-prog-track{flex:1;height:12px;background:rgba(255,255,255,.55);border-radius:8px;overflow:hidden;border:1px solid rgba(0,0,0,.08);}',
      '.col-prog-fill{height:100%;width:0;background:linear-gradient(90deg,#FFB74D,#FF6B9D);border-radius:8px;transition:width .3s;}',
      '.col-prog-tx{font-family:Jua,sans-serif;font-size:.74rem;color:#5a3e00;white-space:nowrap;}',
      '.brush-row{display:flex;gap:6px;justify-content:center;margin:5px 0 1px;flex-wrap:wrap;}',
      '.brush-chip{font-family:Jua,sans-serif;border:2px solid rgba(255,255,255,.55);background:rgba(255,255,255,.35);border-radius:999px;padding:5px 11px;font-size:.74rem;color:#5a3e00;cursor:pointer;min-height:34px;}',
      '.brush-chip.active{background:#fff;border-color:#7E57C2;color:#4527a0;}',
      '.col-sw{width:34px;height:34px;}',
      '.dress-extra{width:100%;margin-top:10px;background:rgba(255,255,255,.78);border-radius:18px;padding:10px 12px;box-shadow:0 4px 14px rgba(0,0,0,.14);}',
      '.dress-extra .de-title{font-family:Jua,sans-serif;font-size:.82rem;color:#6a1b4d;text-align:center;}',
      '.de-track{height:11px;background:rgba(0,0,0,.1);border-radius:7px;overflow:hidden;margin:6px 0 8px;}',
      '.de-fill{height:100%;background:linear-gradient(90deg,#FF8A65,#FF6B9D,#BA68C8);transition:width .3s;}',
      '.de-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:5px 0;}',
      '.de-btn{font-family:Jua,sans-serif;border:2px solid #f3c6da;background:#fff;border-radius:999px;padding:6px 11px;font-size:.74rem;color:#6a1b4d;cursor:pointer;min-height:36px;}',
      '.de-btn.active{border-color:#FF6B9D;background:#FFF0F6;}',
      '.de-theme{text-align:center;font-family:Jua,sans-serif;font-size:.76rem;color:#4527a0;background:#EFE7FF;border-radius:12px;padding:6px 8px;margin-top:6px;line-height:1.45;}',
      '.de-hint{text-align:center;font-size:.64rem;color:#8a6d7b;margin-top:4px;}',
      '#dress .dress-item{background:rgba(255,255,255,.85);border-color:rgba(255,255,255,.9);}',
      '#dress .dress-item .di-name{color:#6b4a5a;font-size:.66rem;}',
      '#dress .dress-item .di-price{color:#e65100;font-size:.64rem;}',
      '#dress .dress-item.locked{opacity:.62;}',
      '#dress .dress-tab{background:rgba(255,255,255,.55);color:#6a1b4d;border-color:rgba(255,255,255,.8);}',
      '#dress .dress-tab.active{background:#fff;border-color:#FF6B9D;}',
      '#dress .dress-sticker-n{color:#6a1b4d;font-weight:bold;}'
    ];
    if (img.garden) css.push('#coloring{background:linear-gradient(rgba(255,248,240,.8),rgba(255,240,246,.86)),url(' + img.garden + ') center/cover;}',
      '#coloring .col-scroll-hint{color:#5a3e00;background:rgba(255,255,255,.7);border-radius:999px;padding:2px 10px;}');
    if (img.dress) css.push('#dress{background:linear-gradient(rgba(255,240,246,.72),rgba(255,240,246,.85)),url(' + img.dress + ') center/cover;}',
      '#dress .dress-preview{background-image:url(' + img.dress + ');background-size:cover;background-position:center 62%;border-color:rgba(255,255,255,.9);min-height:190px;}');
    st.textContent = css.join('\n');
    (document.head || document.body).appendChild(st);
  }

  /* ══════════════════ 🖍️ 색칠하기 ══════════════════ */

  var OUTLINE = '#3a3a3a';

  function ell(cx, cy, rx, ry, rot, p) { return { t: 'e', cx: cx, cy: cy, rx: rx, ry: ry, rot: rot || 0, p: p }; }
  function cir(cx, cy, r, p) { return { t: 'c', cx: cx, cy: cy, r: r, p: p }; }
  function rect(x, y, w, h, p) { return { t: 'r', x: x, y: y, w: w, h: h, p: p }; }
  function poly(pts, p) { return { t: 'p', pts: pts, p: p }; }
  function svg(d, p) { return { t: 'd', d: d, p: p }; }

  function band(cx, cy, rOut, rIn, a0, a1) {
    var rad = function (a) { return a * Math.PI / 180; };
    var p1x = cx + Math.cos(rad(a0)) * rOut, p1y = cy + Math.sin(rad(a0)) * rOut;
    var p2x = cx + Math.cos(rad(a1)) * rOut, p2y = cy + Math.sin(rad(a1)) * rOut;
    var p3x = cx + Math.cos(rad(a1)) * rIn, p3y = cy + Math.sin(rad(a1)) * rIn;
    var p4x = cx + Math.cos(rad(a0)) * rIn, p4y = cy + Math.sin(rad(a0)) * rIn;
    var large = (a1 - a0) > 180 ? 1 : 0;
    return 'M' + p1x + ',' + p1y +
      ' A' + rOut + ',' + rOut + ' 0 ' + large + ' 1 ' + p2x + ',' + p2y +
      ' L' + p3x + ',' + p3y +
      ' A' + rIn + ',' + rIn + ' 0 ' + large + ' 0 ' + p4x + ',' + p4y + ' Z';
  }

  var DESIGNS = [
    {
      id: 'cat', lv: 'normal', name: '🐱 고양이',
      regions: [
        poly([[33, 27], [27, 8], [46, 19]], '왼쪽 귀'),
        poly([[67, 27], [73, 8], [54, 19]], '오른쪽 귀'),
        poly([[70, 76], [92, 56], [92, 70], [78, 84]], '꼬리'),
        ell(50, 68, 24, 20, 0, '몸통'),
        cir(50, 38, 20, '머리'),
        ell(34, 74, 6, 5, 0, '앞발'),
        ell(66, 74, 6, 5, 0, '앞발'),
        ell(41, 87, 8, 3.5, 0, '발'),
        ell(59, 87, 8, 3.5, 0, '발')
      ],
      deco: [
        { k: 'dot', x: 42, y: 35, r: 2.4 }, { k: 'dot', x: 58, y: 35, r: 2.4 },
        { k: 'dot', x: 50, y: 43, r: 1.9, c: '#f06292' },
        { k: 'line', x1: 46, y1: 48, x2: 50, y2: 50 }, { k: 'line', x1: 54, y1: 48, x2: 50, y2: 50 },
        { k: 'line', x1: 40, y1: 44, x2: 30, y2: 43 }, { k: 'line', x1: 40, y1: 47, x2: 30, y2: 49 },
        { k: 'line', x1: 60, y1: 44, x2: 70, y2: 43 }, { k: 'line', x1: 60, y1: 47, x2: 70, y2: 49 }
      ]
    },
    {
      id: 'house', lv: 'easy', name: '🏠 집',
      regions: [
        rect(66, 22, 8, 18, '굴뚝'),
        rect(22, 44, 56, 44, '벽'),
        poly([[10, 46], [50, 12], [90, 46]], '지붕'),
        rect(43, 66, 14, 22, '문'),
        rect(28, 52, 12, 12, '창문'),
        rect(60, 52, 12, 12, '창문'),
        ell(50, 92, 48, 7, 0, '마당'),
        cir(88, 11, 7, '해')
      ],
      deco: [
        { k: 'em', ch: '🌷', x: 12, y: 88, s: 10 },
        { k: 'em', ch: '🌳', x: 86, y: 84, s: 13 }
      ]
    },
    {
      id: 'rainbow', lv: 'easy', name: '🌈 무지개',
      regions: [
        svg(band(50, 74, 46, 38, 180, 360), '빨강'),
        svg(band(50, 74, 38, 30, 180, 360), '주황'),
        svg(band(50, 74, 30, 22, 180, 360), '노랑'),
        svg(band(50, 74, 22, 14, 180, 360), '초록'),
        svg(band(50, 74, 14, 6, 180, 360), '파랑'),
        ell(50, 92, 50, 8, 0, '풀밭'),
        cir(16, 70, 8, '구름'),
        cir(26, 72, 6, '구름'),
        cir(84, 70, 8, '구름'),
        cir(74, 72, 6, '구름')
      ],
      deco: [
        { k: 'em', ch: '🌼', x: 30, y: 90, s: 9 },
        { k: 'em', ch: '🌼', x: 70, y: 91, s: 9 }
      ]
    },
    {
      id: 'flower', lv: 'easy', name: '🌸 꽃',
      regions: [
        rect(48, 52, 4, 36, '줄기'),
        ell(40, 68, 9, 5, -22, '잎'),
        ell(61, 74, 9, 5, 22, '잎'),
        cir(50, 21, 8, '꽃잎'), cir(64, 28, 8, '꽃잎'), cir(70, 42, 8, '꽃잎'),
        cir(64, 55, 8, '꽃잎'), cir(50, 61, 8, '꽃잎'), cir(36, 55, 8, '꽃잎'),
        cir(30, 42, 8, '꽃잎'), cir(36, 28, 8, '꽃잎'),
        cir(50, 41, 8, '꽃 가운데'),
        ell(50, 93, 46, 6, 0, '땅'),
        cir(86, 12, 7, '해')
      ],
      deco: [{ k: 'em', ch: '🐝', x: 18, y: 30, s: 11 }]
    },
    {
      id: 'dino', lv: 'normal', name: '🦕 공룡',
      regions: [
        svg('M28,54 q-16,-12 -24,0 q12,12 24,14 z', '꼬리'),
        poly([[30, 46], [34, 32], [38, 46]], '등 가시'),
        poly([[40, 42], [44, 27], [48, 42]], '등 가시'),
        poly([[50, 46], [54, 33], [58, 46]], '등 가시'),
        rect(36, 72, 9, 16, '다리'),
        rect(54, 72, 9, 16, '다리'),
        ell(46, 58, 26, 20, 0, '몸통'),
        cir(72, 34, 14, '머리'),
        ell(50, 92, 48, 7, 0, '땅')
      ],
      deco: [
        { k: 'dot', x: 77, y: 29, r: 2.4 },
        { k: 'line', x1: 78, y1: 42, x2: 84, y2: 40 },
        { k: 'dot', x: 64, y: 52, r: 1.6, c: '#81c784' },
        { k: 'dot', x: 46, y: 58, r: 1.6, c: '#81c784' },
        { k: 'dot', x: 55, y: 66, r: 1.6, c: '#81c784' }
      ]
    },
    {
      id: 'rocket', lv: 'hard', name: '🚀 로켓',
      regions: [
        svg('M50,6 q15,20 15,46 v18 h-30 v-18 q0,-26 15,-46 z', '로켓 몸통'),
        cir(50, 38, 7, '창문'),
        poly([[36, 52], [22, 78], [36, 68]], '날개'),
        poly([[64, 52], [78, 78], [64, 68]], '날개'),
        poly([[43, 70], [57, 70], [50, 94]], '불꽃'),
        poly([[46, 70], [54, 70], [50, 84]], '불꽃'),
        cir(16, 22, 3.5, '별'), cir(84, 32, 3.5, '별'), cir(22, 80, 3, '별'),
        cir(84, 84, 2.5, '별')
      ],
      deco: [{ k: 'dot', x: 50, y: 38, r: 3, c: '#bbdefb' }]
    },
    {
      id: 'car', lv: 'normal', name: '🚗 자동차',
      regions: [
        rect(0, 84, 100, 16, '길'),
        svg('M10,66 q0,-12 12,-12 h12 l8,-14 h26 l10,14 h8 q12,0 12,12 v8 h-88 z', '차 몸통'),
        rect(41, 45, 24, 10, '창문'),
        cir(30, 74, 10, '바퀴'), cir(72, 74, 10, '바퀴'),
        cir(30, 74, 4, '바퀴 가운데'), cir(72, 74, 4, '바퀴 가운데'),
        cir(90, 62, 3, '전조등')
      ],
      deco: [
        { k: 'line', x1: 12, y1: 92, x2: 24, y2: 92, c: '#fff' },
        { k: 'line', x1: 40, y1: 92, x2: 52, y2: 92, c: '#fff' },
        { k: 'line', x1: 66, y1: 92, x2: 78, y2: 92, c: '#fff' }
      ]
    },
    {
      id: 'fish', lv: 'normal', name: '🐠 물고기',
      regions: [
        ell(50, 92, 50, 8, 0, '모래'),
        poly([[72, 52], [94, 34], [94, 70]], '꼬리'),
        ell(46, 52, 26, 18, 0, '몸통'),
        poly([[40, 34], [52, 24], [56, 36]], '등지느러미'),
        poly([[40, 70], [52, 80], [56, 68]], '배지느러미'),
        cir(18, 26, 4, '물방울'), cir(11, 16, 3, '물방울'), cir(21, 11, 2.5, '물방울'),
        svg('M14,88 q6,-16 0,-30 q8,14 4,30 z', '해초'),
        svg('M86,90 q-7,-14 0,-26 q9,12 3,26 z', '해초')
      ],
      deco: [
        { k: 'dot', x: 30, y: 48, r: 2.4 },
        { k: 'line', x1: 56, y1: 42, x2: 50, y2: 52 },
        { k: 'line', x1: 56, y1: 62, x2: 50, y2: 52 },
        { k: 'line', x1: 62, y1: 42, x2: 56, y2: 52 },
        { k: 'line', x1: 62, y1: 62, x2: 56, y2: 52 }
      ]
    },
    {
      id: 'cake', lv: 'easy', name: '🍰 케이크',
      regions: [
        ell(50, 93, 46, 6, 0, '접시'),
        rect(22, 62, 56, 26, '아래 시트'),
        svg('M22,62 q7,-9 14,0 q7,-9 14,0 q7,-9 14,0 q7,-9 14,0 v-8 h-56 z', '크림'),
        rect(28, 40, 44, 14, '윗 시트'),
        cir(50, 34, 6, '체리'),
        rect(48, 20, 4, 14, '초'),
        ell(50, 16, 4, 6, 0, '불꽃')
      ],
      deco: [
        { k: 'dot', x: 36, y: 47, r: 1.6, c: '#fff' },
        { k: 'dot', x: 50, y: 48, r: 1.6, c: '#fff' },
        { k: 'dot', x: 64, y: 47, r: 1.6, c: '#fff' },
        { k: 'dot', x: 34, y: 74, r: 1.8, c: '#fff' },
        { k: 'dot', x: 50, y: 78, r: 1.8, c: '#fff' },
        { k: 'dot', x: 66, y: 73, r: 1.8, c: '#fff' }
      ]
    },
    {
      id: 'butterfly', lv: 'easy', name: '🦋 나비',
      regions: [
        ell(33, 32, 17, 21, -25, '날개'),
        ell(67, 32, 17, 21, 25, '날개'),
        ell(36, 68, 14, 17, -15, '날개'),
        ell(64, 68, 14, 17, 15, '날개'),
        ell(50, 50, 5, 27, 0, '몸통'),
        cir(50, 21, 6, '머리'),
        cir(10, 90, 5, '꽃'), cir(90, 88, 5, '꽃')
      ],
      deco: [
        { k: 'dot', x: 33, y: 30, r: 3.2, c: '#fff' },
        { k: 'dot', x: 67, y: 30, r: 3.2, c: '#fff' },
        { k: 'line', x1: 48, y1: 16, x2: 42, y2: 8 },
        { k: 'line', x1: 52, y1: 16, x2: 58, y2: 8 },
        { k: 'dot', x: 41, y: 7, r: 1.5 }, { k: 'dot', x: 59, y: 7, r: 1.5 }
      ]
    },
    {
      id: 'castle', lv: 'hard', name: '🏰 공주성',
      regions: [
        ell(50, 94, 50, 6, 0, '땅'),
        rect(24, 54, 52, 38, '성벽'),
        rect(16, 42, 12, 50, '왼쪽 탑'),
        rect(72, 42, 12, 50, '오른쪽 탑'),
        rect(44, 30, 12, 62, '가운데 탑'),
        poly([[12, 44], [22, 24], [32, 44]], '지붕'),
        poly([[68, 44], [78, 24], [88, 44]], '지붕'),
        poly([[40, 32], [50, 10], [60, 32]], '지붕'),
        svg('M44,92 v-16 q6,-8 12,0 v16 z', '문'),
        rect(28, 62, 8, 10, '창문'), rect(64, 62, 8, 10, '창문'),
        ell(20, 20, 10, 5, 0, '구름'), ell(82, 14, 9, 5, 0, '구름')
      ],
      deco: [{ k: 'em', ch: '🚩', x: 50, y: 8, s: 9 }]
    },
    {
      id: 'rabbit', lv: 'normal', name: '🐰 토끼',
      regions: [
        ell(50, 94, 46, 6, 0, '풀밭'),
        ell(42, 20, 6, 15, -8, '귀'),
        ell(58, 20, 6, 15, 8, '귀'),
        ell(50, 70, 18, 19, 0, '몸통'),
        cir(50, 42, 17, '머리'),
        ell(38, 88, 8, 5, 0, '발'),
        ell(62, 88, 8, 5, 0, '발'),
        cir(70, 76, 6, '꼬리'),
        poly([[88, 74], [94, 88], [82, 88]], '당근'),
        poly([[85, 74], [88, 66], [91, 74]], '당근 잎')
      ],
      deco: [
        { k: 'dot', x: 43, y: 40, r: 2.2 }, { k: 'dot', x: 57, y: 40, r: 2.2 },
        { k: 'dot', x: 50, y: 46, r: 1.6, c: '#f06292' }
      ]
    }
,
    {
      id: 'sun', lv: 'easy', name: '🌞 해님',
      regions: [
        poly([[50, 2], [56, 16], [44, 16]], '햇살'), poly([[50, 98], [56, 84], [44, 84]], '햇살'),
        poly([[2, 50], [16, 44], [16, 56]], '햇살'), poly([[98, 50], [84, 44], [84, 56]], '햇살'),
        poly([[16, 16], [28, 22], [22, 30]], '햇살'), poly([[84, 16], [72, 22], [78, 30]], '햇살'),
        poly([[16, 84], [28, 78], [22, 70]], '햇살'), poly([[84, 84], [72, 78], [78, 70]], '햇살'),
        cir(50, 50, 27, '얼굴'),
        cir(16, 90, 6, '구름'), cir(84, 90, 6, '구름')
      ],
      deco: [
        { k: 'dot', x: 41, y: 46, r: 2.6 }, { k: 'dot', x: 59, y: 46, r: 2.6 },
        { k: 'dot', x: 35, y: 55, r: 3.4, c: '#f8bbd0' }, { k: 'dot', x: 65, y: 55, r: 3.4, c: '#f8bbd0' },
        { k: 'line', x1: 43, y1: 56, x2: 50, y2: 61 }, { k: 'line', x1: 57, y1: 56, x2: 50, y2: 61 }
      ]
    },
    {
      id: 'owl', lv: 'normal', name: '🦉 부엉이',
      regions: [
        poly([[30, 30], [26, 12], [42, 22]], '귀깃'), poly([[70, 30], [74, 12], [58, 22]], '귀깃'),
        ell(50, 56, 27, 34, 0, '몸통'),
        ell(50, 66, 16, 20, 0, '배'),
        ell(26, 58, 8, 18, 14, '날개'), ell(74, 58, 8, 18, -14, '날개'),
        cir(39, 40, 10, '눈 테두리'), cir(61, 40, 10, '눈 테두리'),
        poly([[45, 50], [55, 50], [50, 57]], '부리'),
        rect(18, 90, 64, 6, '나뭇가지'),
        cir(86, 16, 6, '달')
      ],
      deco: [
        { k: 'dot', x: 39, y: 40, r: 3.4 }, { k: 'dot', x: 61, y: 40, r: 3.4 },
        { k: 'em', ch: '🍃', x: 14, y: 84, s: 10 }, { k: 'em', ch: '⭐', x: 14, y: 18, s: 9 }
      ]
    },
    {
      id: 'train', lv: 'hard', name: '🚂 기차 여행',
      regions: [
        rect(0, 86, 100, 14, '땅'),
        rect(8, 52, 34, 26, '기관차'), rect(30, 36, 14, 18, '기관사실'),
        rect(12, 38, 8, 14, '굴뚝'), poly([[6, 52], [18, 52], [8, 66]], '앞부분'),
        rect(46, 56, 24, 22, '객차'), rect(74, 56, 24, 22, '객차'),
        rect(50, 60, 7, 8, '창문'), rect(60, 60, 7, 8, '창문'),
        rect(78, 60, 7, 8, '창문'), rect(88, 60, 7, 8, '창문'),
        rect(33, 40, 8, 8, '창문'),
        cir(18, 80, 7, '바퀴'), cir(34, 80, 7, '바퀴'),
        cir(54, 80, 6, '바퀴'), cir(66, 80, 6, '바퀴'),
        cir(82, 80, 6, '바퀴'), cir(94, 80, 6, '바퀴'),
        cir(16, 26, 6, '연기'), cir(24, 18, 7, '연기'), cir(34, 12, 6, '연기'),
        cir(88, 14, 7, '해')
      ],
      deco: [
        { k: 'line', x1: 2, y1: 92, x2: 98, y2: 92, c: '#8d6e63' },
        { k: 'em', ch: '🌲', x: 62, y: 30, s: 13 }, { k: 'em', ch: '🌲', x: 78, y: 36, s: 10 }
      ]
    },
    {
      id: 'garden', lv: 'hard', name: '🌻 꽃 정원',
      regions: [
        ell(50, 94, 52, 8, 0, '풀밭'),
        rect(23, 58, 4, 30, '줄기'), rect(49, 48, 4, 40, '줄기'), rect(75, 58, 4, 30, '줄기'),
        cir(25, 42, 13, '해바라기'), cir(25, 42, 6, '꽃 가운데'),
        cir(51, 32, 15, '해바라기'), cir(51, 32, 7, '꽃 가운데'),
        cir(77, 42, 13, '해바라기'), cir(77, 42, 6, '꽃 가운데'),
        ell(16, 70, 8, 4.5, -24, '잎'), ell(35, 76, 8, 4.5, 24, '잎'),
        ell(42, 66, 8, 4.5, -24, '잎'), ell(62, 72, 8, 4.5, 24, '잎'),
        ell(68, 76, 8, 4.5, -24, '잎'), ell(86, 70, 8, 4.5, 24, '잎'),
        cir(8, 88, 4.5, '작은 꽃'), cir(92, 88, 4.5, '작은 꽃'), cir(38, 90, 4, '작은 꽃'),
        cir(90, 12, 7, '해'), ell(16, 14, 11, 5.5, 0, '구름')
      ],
      deco: [{ k: 'em', ch: '🦋', x: 88, y: 32, s: 10 }, { k: 'em', ch: '🐝', x: 10, y: 34, s: 9 }]
    },
    {
      id: 'sea', lv: 'hard', name: '🐙 바닷속 친구들',
      regions: [
        rect(0, 88, 100, 12, '모래'),
        ell(50, 36, 18, 16, 0, '문어 머리'),
        svg('M34,46 q-6,14 2,20 q4,-10 6,-14 z', '문어 다리'),
        svg('M44,50 q-3,14 4,20 q3,-10 2,-16 z', '문어 다리'),
        svg('M56,50 q3,14 -4,20 q-3,-10 -2,-16 z', '문어 다리'),
        svg('M66,46 q6,14 -2,20 q-4,-10 -6,-14 z', '문어 다리'),
        ell(16, 30, 11, 7, 0, '물고기'), poly([[25, 30], [33, 23], [33, 37]], '꼬리'),
        ell(84, 24, 10, 6.5, 0, '물고기'), poly([[76, 24], [68, 18], [68, 30]], '꼬리'),
        poly([[10, 88], [14, 68], [18, 88]], '산호'), poly([[82, 88], [87, 64], [92, 88]], '산호'),
        cir(30, 78, 6, '조개'), cir(70, 80, 5, '조개'),
        cir(12, 12, 3.5, '물방울'), cir(88, 46, 3, '물방울'), cir(94, 58, 2.5, '물방울'),
        cir(24, 52, 2.5, '물방울'), cir(78, 64, 3.5, '물방울')
      ],
      deco: [
        { k: 'dot', x: 43, y: 34, r: 2.4 }, { k: 'dot', x: 57, y: 34, r: 2.4 },
        { k: 'dot', x: 13, y: 28, r: 1.7 }, { k: 'dot', x: 87, y: 22, r: 1.7 },
        { k: 'em', ch: '⭐', x: 50, y: 84, s: 10 }
      ]
    },
    {
      id: 'space', lv: 'hard', name: '🪐 우주여행',
      regions: [
        cir(72, 30, 17, '행성'),
        svg(band(72, 30, 30, 24, 165, 375), '행성 고리'),
        cir(22, 68, 14, '달'),
        svg('M38,20 q8,10 8,24 v8 h-16 v-8 q0,-14 8,-24 z', '로켓'),
        cir(38, 40, 4.5, '로켓 창문'),
        poly([[31, 46], [22, 60], [31, 55]], '날개'), poly([[45, 46], [54, 60], [45, 55]], '날개'),
        poly([[33, 52], [43, 52], [38, 66]], '불꽃'),
        cir(12, 16, 3.5, '별'), cir(56, 12, 3, '별'), cir(92, 62, 3.5, '별'),
        cir(58, 82, 3, '별'), cir(14, 90, 3, '별'), cir(88, 88, 2.6, '별'),
        ell(50, 96, 52, 6, 0, '행성 땅')
      ],
      deco: [
        { k: 'dot', x: 18, y: 64, r: 2.6, c: '#b0bec5' }, { k: 'dot', x: 27, y: 74, r: 2, c: '#b0bec5' },
        { k: 'em', ch: '👽', x: 84, y: 76, s: 11 }
      ]
    },
    {
      id: 'dragon', lv: 'hard', name: '🐉 아기 용',
      regions: [
        svg('M24,66 q-16,2 -20,16 q14,4 24,-4 z', '꼬리'),
        poly([[6, 80], [2, 68], [14, 74]], '꼬리 끝'),
        ell(46, 64, 24, 19, 0, '몸통'), ell(46, 68, 13, 14, 0, '배'),
        cir(72, 36, 15, '머리'),
        poly([[62, 26], [58, 12], [70, 20]], '뿔'), poly([[80, 24], [84, 11], [88, 24]], '뿔'),
        svg('M34,50 q-18,-22 -34,-20 q8,16 20,24 z', '날개'),
        svg('M52,46 q-4,-24 8,-34 q6,16 0,30 z', '날개'),
        rect(34, 78, 8, 12, '다리'), rect(54, 78, 8, 12, '다리'),
        poly([[40, 46], [44, 36], [48, 46]], '등 가시'), poly([[28, 52], [32, 43], [36, 52]], '등 가시'),
        ell(50, 94, 48, 6, 0, '땅'),
        cir(90, 82, 6, '보석'), poly([[90, 70], [95, 80], [85, 80]], '보석')
      ],
      deco: [
        { k: 'dot', x: 76, y: 33, r: 2.4 },
        { k: 'dot', x: 84, y: 40, r: 1.5, c: '#f06292' },
        { k: 'line', x1: 78, y1: 44, x2: 85, y2: 43 },
        { k: 'em', ch: '🔥', x: 93, y: 50, s: 10 }
      ]
    },
    {
      id: 'city', lv: 'hard', name: '🌃 밤의 도시',
      regions: [
        rect(0, 88, 100, 12, '길'),
        rect(6, 40, 20, 48, '건물'), rect(30, 24, 22, 64, '건물'),
        rect(56, 48, 18, 40, '건물'), rect(78, 32, 18, 56, '건물'),
        rect(10, 46, 5, 6, '창문'), rect(18, 46, 5, 6, '창문'),
        rect(10, 58, 5, 6, '창문'), rect(18, 58, 5, 6, '창문'),
        rect(35, 32, 5, 6, '창문'), rect(44, 32, 5, 6, '창문'),
        rect(35, 44, 5, 6, '창문'), rect(44, 44, 5, 6, '창문'),
        rect(35, 56, 5, 6, '창문'), rect(44, 56, 5, 6, '창문'),
        rect(60, 54, 5, 6, '창문'), rect(67, 54, 5, 6, '창문'),
        rect(82, 40, 5, 6, '창문'), rect(89, 40, 5, 6, '창문'),
        rect(82, 52, 5, 6, '창문'), rect(89, 52, 5, 6, '창문'),
        rect(38, 72, 8, 16, '문'), rect(62, 72, 7, 16, '문'),
        cir(90, 12, 7, '달'), cir(14, 14, 2.6, '별'), cir(34, 10, 2.2, '별')
      ],
      deco: [
        { k: 'line', x1: 8, y1: 94, x2: 20, y2: 94, c: '#fff' },
        { k: 'line', x1: 40, y1: 94, x2: 52, y2: 94, c: '#fff' },
        { k: 'line', x1: 72, y1: 94, x2: 84, y2: 94, c: '#fff' }
      ]
    }
  ];

  var PALETTE = KD.COL_PALETTE.concat(['#F06292', '#80DEEA', '#BCAAA4', '#FFD54F', '#A5D6A7']);

  var LEVELS = [
    { id: 'easy', label: '😊 쉬움', sub: '5~6살 · 큰 칸' },
    { id: 'normal', label: '🤔 보통', sub: '7살' },
    { id: 'hard', label: '🔥 도전', sub: '8~10살 · 작은 칸' }
  ];
  var BRUSHES = [
    { id: 'solid', label: '🎨 단색' },
    { id: 'stripe', label: '🦓 줄무늬' },
    { id: 'dot', label: '✨ 반짝점' }
  ];
  var colCv = null, colCtx = null, hitCtx = null, curDesign = 0, curColor = '#FF0000',
    colors = [], history = [], colW = 0, colH = 0, colScale = 1,
    colLevel = 'normal', colBrush = 'solid', celebrated = false;

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function designsOfLevel(lv) {
    var out = [];
    DESIGNS.forEach(function (d, i) { if ((d.lv || 'normal') === lv) out.push(i); });
    return out;
  }
  function paintedCount() {
    return colors.filter(function (c) { return c !== '#ffffff'; }).length;
  }
  /* 칠한 상태를 도안별로 자동 저장한다(나가도·새로고침해도 이어서 칠하기). */
  function persistWork() {
    var SD = App.SD;
    if (!SD.colWork || typeof SD.colWork !== 'object') SD.colWork = {};
    SD.colWork[DESIGNS[curDesign].id] = colors.slice();
    SD.colLevel = colLevel;
    SD.colDesign = DESIGNS[curDesign].id;
    SD.colBrush = colBrush;
    App.writeSave();
  }

  function designPath(r) {
    var p = new Path2D();
    if (r.t === 'e') p.ellipse(r.cx, r.cy, r.rx, r.ry, r.rot || 0, 0, Math.PI * 2);
    else if (r.t === 'c') p.arc(r.cx, r.cy, r.r, 0, Math.PI * 2);
    else if (r.t === 'r') p.rect(r.x, r.y, r.w, r.h);
    else if (r.t === 'p') {
      var pts = r.pts;
      p.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
      p.closePath();
    } else if (r.t === 'd') return new Path2D(r.d);
    return p;
  }

  var pathCache = {};

  function pathsOf(di) {
    if (pathCache[di]) return pathCache[di];
    var list = DESIGNS[di].regions.map(designPath);
    pathCache[di] = list;
    return list;
  }

  function colorSetup() {
    injectStyle();
    colCv = $id('col-canvas');
    if (!colCv) return;
    colCtx = colCv.getContext('2d');
    /* 도안은 100×100 정사각이다. 캔버스도 정사각으로 맞춰야
       보이는 그림과 누르는 위치가 어긋나지 않는다(예전엔 세로가 길어 아래쪽이 어긋났다).
       세로 화면 한 장에 단계·도안·팔레트·버튼까지 들어가게 높이도 함께 제한한다. */
    var vw = Math.min(window.innerWidth || 390, 460);
    var vh = window.innerHeight || 720;
    colW = Math.floor(Math.min(vw - 20, Math.max(250, vh - 345)));
    colH = colW;
    colCv.width = colW;
    colCv.height = colH;
    colCv.style.width = colW + 'px';
    colCv.style.height = colH + 'px';
    colScale = colW / 100;

    var hc = document.createElement('canvas');
    hc.width = 100; hc.height = 100;
    hitCtx = hc.getContext('2d');

    buildLevelRow();
    buildDesignButtons();
    buildPalette();
    buildBrushRow();
    bindCanvas();
  }

  function buildLevelRow() {
    var box = $id('col-designs');
    if (!box || !box.parentNode) return;
    var row = $id('col-levels');
    if (!row) {
      row = document.createElement('div');
      row.id = 'col-levels';
      row.className = 'lv-row';
      box.parentNode.insertBefore(row, box);
    }
    row.innerHTML = '';
    LEVELS.forEach(function (lv) {
      var b = document.createElement('button');
      b.className = 'lv-chip' + (lv.id === colLevel ? ' active' : '');
      b.innerHTML = lv.label + '<small>' + lv.sub + ' · 도안 ' + designsOfLevel(lv.id).length + '개</small>';
      b.onclick = function () { setColLevel(lv.id); };
      row.appendChild(b);
    });
  }

  function setColLevel(lv) {
    if (lv === colLevel) return;
    persistWork();
    colLevel = lv;
    var list = designsOfLevel(lv);
    buildLevelRow();
    buildDesignButtons();
    if (list.indexOf(curDesign) < 0 && list.length) loadDesign(list[0]);
    else persistWork();
    Util.beep('ok');
  }

  function buildBrushRow() {
    var pal = $id('col-palette');
    if (!pal || !pal.parentNode) return;
    var prog = $id('col-progress');
    if (!prog) {
      prog = document.createElement('div');
      prog.id = 'col-progress';
      prog.className = 'col-prog';
      prog.innerHTML = '<div class="col-prog-track"><div class="col-prog-fill" id="col-prog-fill"></div></div>' +
        '<div class="col-prog-tx" id="col-prog-tx"></div>';
      pal.parentNode.insertBefore(prog, pal);
    }
    var row = $id('col-brushes');
    if (!row) {
      row = document.createElement('div');
      row.id = 'col-brushes';
      row.className = 'brush-row';
      pal.parentNode.insertBefore(row, pal);
    }
    row.innerHTML = '';
    BRUSHES.forEach(function (br) {
      var b = document.createElement('button');
      b.className = 'brush-chip' + (br.id === colBrush ? ' active' : '');
      b.textContent = br.label;
      b.onclick = function () { colBrush = br.id; buildBrushRow(); persistWork(); Util.beep('ok'); };
      row.appendChild(b);
    });
  }

  function updateProgress() {
    var total = DESIGNS[curDesign].regions.length;
    var n = paintedCount();
    var pct = total ? Math.round(n / total * 100) : 0;
    var fill = $id('col-prog-fill');
    if (fill) fill.style.width = pct + '%';
    setText('col-prog-tx', n >= total ? '🎉 다 칠했어요!' : '🎨 ' + n + '/' + total + '칸 · ' + pct + '%');
    if (n >= total && total && !celebrated) {
      celebrated = true;
      if (Util.doConfetti) Util.doConfetti();
      Util.beep('win');
    }
    if (n < total) celebrated = false;
  }

  function buildDesignButtons() {
    var box = $id('col-designs');
    if (!box) return;
    box.innerHTML = '';
    designsOfLevel(colLevel).forEach(function (i) {
      var d = DESIGNS[i];
      var b = document.createElement('button');
      b.className = 'col-design-btn' + (i === curDesign ? ' active' : '');
      b.textContent = d.name;
      b.onclick = function () { persistWork(); loadDesign(i); };
      box.appendChild(b);
    });
  }

  function buildPalette() {
    var pal = $id('col-palette');
    if (!pal) return;
    pal.innerHTML = '';
    PALETTE.forEach(function (c) {
      var s = document.createElement('div');
      s.className = 'col-sw' + (c === curColor ? ' active' : '');
      s.style.background = c;
      if (c === '#ffffff') s.style.border = '2px solid #ccc';
      s.onclick = function () {
        curColor = c;
        var all = document.querySelectorAll('.col-sw');
        for (var i = 0; i < all.length; i++) all[i].classList.remove('active');
        s.classList.add('active');
        Util.beep('ok');
      };
      pal.appendChild(s);
    });
  }

  function loadDesign(i) {
    curDesign = i;
    var saved = App.SD.colWork && App.SD.colWork[DESIGNS[i].id];
    if (saved && saved.length === DESIGNS[i].regions.length) colors = saved.slice();
    else colors = DESIGNS[i].regions.map(function () { return '#ffffff'; });
    history = [];
    celebrated = paintedCount() >= DESIGNS[i].regions.length;
    buildDesignButtons();
    render();
    persistWork();
  }

  function render() {
    if (!colCtx) return;
    var d = DESIGNS[curDesign];
    var paths = pathsOf(curDesign);
    colCtx.setTransform(1, 0, 0, 1, 0, 0);
    colCtx.fillStyle = '#ffffff';
    colCtx.fillRect(0, 0, colW, colH);
    colCtx.setTransform(colScale, 0, 0, colScale, 0, 0);
    colCtx.lineJoin = 'round';
    colCtx.lineCap = 'round';

    for (var i = 0; i < paths.length; i++) {
      var v = colors[i] || '#ffffff';
      var m = /^(stripe|dot):(.+)$/.exec(v);
      if (!m) {
        colCtx.fillStyle = v;
        colCtx.fill(paths[i]);
      } else {
        /* 패턴 붓(도전 단계용): 칸 안에만 줄무늬/반짝점을 그린다 */
        colCtx.save();
        colCtx.clip(paths[i]);
        colCtx.fillStyle = m[2];
        colCtx.fillRect(0, 0, 100, 100);
        colCtx.fillStyle = 'rgba(255,255,255,.55)';
        if (m[1] === 'stripe') {
          for (var sx = -100; sx < 100; sx += 7) {
            colCtx.beginPath();
            colCtx.moveTo(sx, 100); colCtx.lineTo(sx + 3.2, 100);
            colCtx.lineTo(sx + 103.2, 0); colCtx.lineTo(sx + 100, 0);
            colCtx.closePath(); colCtx.fill();
          }
        } else {
          for (var dy = 4; dy < 100; dy += 9) {
            for (var dx = ((dy / 9) % 2) * 4.5 + 3; dx < 100; dx += 9) {
              colCtx.beginPath();
              colCtx.arc(dx, dy, 1.7, 0, Math.PI * 2);
              colCtx.fill();
            }
          }
        }
        colCtx.restore();
      }
    }
    colCtx.strokeStyle = OUTLINE;
    colCtx.lineWidth = 1.6;
    for (var j = 0; j < paths.length; j++) colCtx.stroke(paths[j]);

    if (d.deco) {
      d.deco.forEach(function (o) {
        if (o.k === 'dot') {
          colCtx.fillStyle = o.c || '#3a3a3a';
          colCtx.beginPath();
          colCtx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
          colCtx.fill();
        } else if (o.k === 'line') {
          colCtx.strokeStyle = o.c || '#3a3a3a';
          colCtx.lineWidth = 1;
          colCtx.beginPath();
          colCtx.moveTo(o.x1, o.y1);
          colCtx.lineTo(o.x2, o.y2);
          colCtx.stroke();
        } else if (o.k === 'em') {
          colCtx.font = o.s + 'px serif';
          colCtx.textAlign = 'center';
          colCtx.textBaseline = 'middle';
          colCtx.fillText(o.ch, o.x, o.y);
        }
      });
    }
    updateProgress();
  }

  function bindCanvas() {
    var tap = function (clientX, clientY) {
      var r = colCv.getBoundingClientRect();
      var x = (clientX - r.left) / r.width * 100;
      var y = (clientY - r.top) / r.height * 100;
      fillAt(x, y);
    };
    colCv.ontouchstart = function (e) { e.preventDefault(); tap(e.touches[0].clientX, e.touches[0].clientY); };
    colCv.onmousedown = function (e) { tap(e.clientX, e.clientY); };
    colCv.ondragstart = function (e) { e.preventDefault(); };
  }

  function fillAt(x, y) {
    var paths = pathsOf(curDesign);
    var value = colBrush === 'solid' ? curColor : colBrush + ':' + curColor;
    for (var i = paths.length - 1; i >= 0; i--) {
      if (hitCtx.isPointInPath(paths[i], x, y)) {
        if (colors[i] === value) return;
        history.push({ i: i, prev: colors[i] });
        if (history.length > 60) history.shift();
        colors[i] = value;
        render();
        persistWork();
        Util.beep('ok');
        return;
      }
    }
  }

  function undo() {
    if (!history.length) { Util.beep('ng'); return; }
    var h = history.pop();
    colors[h.i] = h.prev;
    render();
    persistWork();
  }

  function reset() {
    history = [];
    colors = DESIGNS[curDesign].regions.map(function () { return '#ffffff'; });
    render();
    persistWork();
  }

  /* 색칠한 화면을 전시관 앨범에 담을 작은 그림(JPEG)으로 만든다. */
  function thumbUrl(maxDim) {
    try {
      var src = colCv;
      var scale = Math.min(1, maxDim / Math.max(src.width, src.height));
      var out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(src.width * scale));
      out.height = Math.max(1, Math.round(src.height * scale));
      var g = out.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', 0.82);
    } catch (e) { return ''; }
  }

  // '🐱 고양이' → { emoji:'🐱', title:'고양이' }
  function splitName(name) {
    var parts = String(name || '').trim().split(/\s+/);
    if (parts.length > 1) return { emoji: parts[0], title: parts.slice(1).join(' ') };
    return { emoji: '🖍️', title: String(name || '색칠 작품') };
  }

  function save() {
    try {
      var a = document.createElement('a');
      a.download = '내색칠_' + Date.now() + '.png';
      a.href = colCv.toDataURL('image/png');
      a.click();
    } catch (e) {}
    // 🖼️ 내 작품 전시관에도 담는다(그림 놀이 작품과 한 앨범).
    var design = DESIGNS[curDesign];
    var nm = splitName(design.name);
    var img = thumbUrl(420);
    if (window.Exhibit && img) window.Exhibit.addColor({ name: nm.title, emoji: nm.emoji, img: img });

    /* 스티커·미션은 80% 이상 칠하고, 도안마다 하루 한 번만 준다.
       (저장 버튼을 반복해서 눌러 모으는 것을 막는다. 전시관 담기는 언제나 된다.) */
    var total = design.regions.length;
    var ratio = total ? paintedCount() / total : 0;
    if (!App.SD.colRewarded || typeof App.SD.colRewarded !== 'object') App.SD.colRewarded = {};
    var already = App.SD.colRewarded[design.id] === todayKey();
    if (ratio >= 0.8 && !already) {
      App.SD.colRewarded[design.id] = todayKey();
      App.SD.drawSaved = (App.SD.drawSaved || 0) + 1;
      App.writeSave();
      App.checkAch();
      if (window.Mission) window.Mission.add('color');
      setTimeout(function () {
        App.earnReward('🖍️', nm.title + ' 색칠 완성! 전시관에 담았어요! 🎨');
      }, 250);
    } else {
      App.writeSave();
      setTimeout(function () {
        App.showPop('🖼️', already
          ? nm.title + ' 작품을 전시관에 담았어요! 스티커는 내일 또 받을 수 있어요.'
          : '전시관에 담았어요! ' + Math.ceil(total * 0.8) + '칸 이상 칠하면 스티커를 받아요 🎨',
          '전시관에 담았어요!');
      }, 250);
    }
  }

  function openColoring() {
    App.show('coloring');
    var SD = App.SD;
    if (SD.colLevel && designsOfLevel(SD.colLevel).length) colLevel = SD.colLevel;
    if (SD.colBrush) colBrush = SD.colBrush;
    var list = designsOfLevel(colLevel);
    var start = list.length ? list[0] : 0;
    if (SD.colDesign) {
      for (var i = 0; i < DESIGNS.length; i++) {
        if (DESIGNS[i].id === SD.colDesign && list.indexOf(i) >= 0) { start = i; break; }
      }
    }
    curDesign = start;
    colorSetup();
    loadDesign(start);
  }

  /* ══════════════════ 👗 캐릭터 꾸미기 ══════════════════ */

  var DRESS_CATS = KD.DRESS_CATS;
  var DRESS_ITEMS = KD.DRESS_ITEMS;
  var dressCat = 'hat';

  /* 꾸미기 단계: 아이템 가격대(쉬움 무료~2 · 보통 3~4 · 도전 5~6)로 나누어 보고,
     모은 개수에 따라 수집 칭호가 오른다. 랜덤 코디·코디 슬롯 3개·오늘의 테마로
     8~10살도 목표를 갖고 모을 수 있게 한다. */
  var DRESS_TIERS = [
    { id: 'all', label: '🌈 전체' },
    { id: 'easy', label: '😊 쉬움' },
    { id: 'normal', label: '🤔 보통' },
    { id: 'hard', label: '🔥 도전' }
  ];
  var DRESS_TITLES = [
    { n: 0, name: '🌱 새싹 코디' }, { n: 6, name: '✨ 멋쟁이' },
    { n: 12, name: '🌟 패션 스타' }, { n: 18, name: '👑 패션왕' },
    { n: 24, name: '💎 전설의 코디' }
  ];
  var DRESS_THEMES = [
    { name: '🌸 분홍 파티', ids: ['h1', 'h5', 'a3', 'b1'] },
    { name: '🚀 우주 탐험', ids: ['h3', 'h8', 'a5', 'a6', 'b8'] },
    { name: '🌿 숲속 소풍', ids: ['h5', 'a2', 'a7', 'b4', 'b7'] },
    { name: '👑 왕실 무도회', ids: ['h2', 'h6', 'a8', 'b3'] },
    { name: '🌈 무지개 축제', ids: ['a4', 'b2', 'a1', 'h7'] }
  ];
  function dressTier() {
    var t = App.SD.dressTier;
    return DRESS_TIERS.some(function (x) { return x.id === t; }) ? t : 'all';
  }
  function tierOf(item) {
    if (item.free || item.price <= 2) return 'easy';
    if (item.price <= 4) return 'normal';
    return 'hard';
  }
  function ownedCount() {
    dressEnsure();
    var n = 0, total = 0;
    DRESS_CATS.forEach(function (c) {
      var owned = App.SD.dressOwned[c.id] || [];
      (DRESS_ITEMS[c.id] || []).forEach(function (it) {
        total++;
        if (it.free || owned.indexOf(it.id) >= 0) n++;
      });
    });
    return { n: n, total: total };
  }
  function themeOfToday() {
    var d = new Date();
    var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return DRESS_THEMES[day % DRESS_THEMES.length];
  }
  function checkTheme() {
    dressEnsure();
    var SD = App.SD;
    if (SD.dressThemeDate === todayKey()) return;
    var theme = themeOfToday();
    var w = SD.dressWearing;
    var hits = [w.hat, w.acc, w.bg].filter(function (id) { return id && theme.ids.indexOf(id) >= 0; }).length;
    if (hits >= 2) {
      SD.dressThemeDate = todayKey();
      App.writeSave();
      App.addExp(2);
      App.showPop('🎉', '오늘의 테마 「' + theme.name + '」 완성! 경험치 +2를 받았어요!', '테마 코디 완성!');
      buildDressExtra();
    }
  }

  function dressEnsure() {
    var SD = App.SD;
    if (!SD.dressOwned) SD.dressOwned = { hat: ['h1'], acc: ['a1'], bg: ['b1'] };
    if (!SD.dressWearing) SD.dressWearing = { hat: 'h1', acc: '', bg: '' };
  }

  function dressApply() {
    dressEnsure();
    var w = App.SD.dressWearing;
    var hat = findItem('hat', w.hat), acc = findItem('acc', w.acc), bg = findItem('bg', w.bg);
    setText('dr-hat', hat ? hat.em : '');
    setText('dr-acc', acc ? acc.em : '');
    setText('dr-bg-em', bg ? bg.em : '');
    var st = App.stageOf(App.SD.charLv);
    var base = $id('dr-base');
    if (base) base.textContent = st.emoji;
    setText('dr-name-badge', (App.SD.petName || '내 친구') + ' · ' + st.name);
    setText('dr-sticker-n', String(App.SD.totalStickers || 0));
    App.updateHomeStatus();
  }

  function findItem(cat, id) {
    if (!id) return null;
    var list = DRESS_ITEMS[cat] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function buildDressTabs() {
    var el = $id('dress-tabs');
    if (!el) return;
    el.innerHTML = '';
    DRESS_CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'dress-tab' + (c.id === dressCat ? ' active' : '');
      b.textContent = c.label;
      b.onclick = function () { dressCat = c.id; buildDressTabs(); buildDressItems(); };
      el.appendChild(b);
    });
  }

  function buildDressItems() {
    dressEnsure();
    var el = $id('dress-items');
    if (!el) return;
    el.innerHTML = '';
    var tier = dressTier();
    var items = (DRESS_ITEMS[dressCat] || []).filter(function (it) {
      return tier === 'all' || tierOf(it) === tier;
    });
    var owned = App.SD.dressOwned[dressCat] || [];
    var wearing = App.SD.dressWearing[dressCat];
    if (!items.length) {
      el.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#6a1b4d;font-family:Jua,sans-serif;font-size:.8rem;padding:14px;">이 단계에는 아이템이 없어요. 다른 단계를 골라 봐요!</div>';
    }
    items.forEach(function (item) {
      var isOwned = item.free || owned.indexOf(item.id) >= 0;
      var isWearing = wearing === item.id;
      var div = document.createElement('div');
      div.className = 'dress-item' + (isWearing ? ' selected' : '') + (isOwned ? '' : ' locked');
      div.innerHTML = '<span class="di-em">' + item.em + '</span><span class="di-name">' + item.name + '</span>' +
        '<span class="di-price">' + (isOwned ? '✅ 보유' : '🏷️ ' + item.price + '개') + '</span>' +
        (!isOwned ? '<span class="di-lock">🔒</span>' : '');
      div.onclick = function () { dressSelect(item, isOwned); };
      el.appendChild(div);
    });
  }

  function dressSelect(item, isOwned) {
    dressEnsure();
    var SD = App.SD;
    if (isOwned) {
      SD.dressWearing[dressCat] = (SD.dressWearing[dressCat] === item.id) ? '' : item.id;
      App.writeSave();
      dressApply();
      buildDressItems();
      buildDressExtra();
      Util.beep('ok');
      checkTheme();
    } else if ((SD.totalStickers || 0) >= item.price) {
      SD.totalStickers -= item.price;
      if (!SD.dressOwned[dressCat]) SD.dressOwned[dressCat] = [];
      SD.dressOwned[dressCat].push(item.id);
      SD.dressWearing[dressCat] = item.id;
      App.writeSave();
      App.updateHomeStatus();
      dressApply();
      buildDressItems();
      buildDressExtra();
      Util.beep('win');
      checkTheme();
      App.showPop(item.em, item.name + ' 구매 완료! 이제 홈 캐릭터도 바뀌어요 💖', '새 옷을 샀어요! 🛍️');
    } else {
      Util.beep('ng');
      App.showTip('😢', '스티커 ' + item.price + '개가 필요해요! 지금 ' + (SD.totalStickers || 0) + '개 있어요.');
    }
  }

  function buildDressExtra() {
    dressEnsure();
    var items = $id('dress-items');
    if (!items || !items.parentNode) return;
    var box = $id('dress-extra');
    if (!box) {
      box = document.createElement('div');
      box.id = 'dress-extra';
      box.className = 'dress-extra';
      var actions = document.querySelector('.dress-actions');
      if (actions && actions.parentNode === items.parentNode) items.parentNode.insertBefore(box, actions);
      else items.parentNode.appendChild(box);
    }
    var oc = ownedCount();
    var title = DRESS_TITLES[0];
    DRESS_TITLES.forEach(function (t) { if (oc.n >= t.n) title = t; });
    var next = DRESS_TITLES.filter(function (t) { return t.n > oc.n; })[0];
    var theme = themeOfToday();
    var themeDone = App.SD.dressThemeDate === todayKey();
    var slots = App.SD.dressSlots || [];
    var slotBtns = [0, 1, 2].map(function (i) {
      var sl = slots[i];
      if (!sl) return '<button class="de-btn" data-slot="' + i + '">' + (i + 1) + '번 💾 저장</button>';
      var ems = ['hat', 'acc', 'bg'].map(function (c) {
        var it = findItem(c, sl[c]);
        return it ? it.em : '·';
      }).join('');
      return '<button class="de-btn" data-slot="' + i + '">' + (i + 1) + '번 ' + ems + '</button>';
    }).join('');
    box.innerHTML =
      '<div class="de-title">' + title.name + ' · 모은 아이템 ' + oc.n + '/' + oc.total + '개' +
      (next ? ' (다음 칭호까지 ' + (next.n - oc.n) + '개)' : ' · 다 모았어요!') + '</div>' +
      '<div class="de-track"><div class="de-fill" style="width:' + Math.round(oc.n / oc.total * 100) + '%"></div></div>' +
      '<div class="de-row">' + DRESS_TIERS.map(function (t) {
        return '<button class="de-btn' + (dressTier() === t.id ? ' active' : '') + '" data-tier="' + t.id + '">' + t.label + '</button>';
      }).join('') + '</div>' +
      '<div class="de-row"><button class="de-btn" id="de-random">🎲 랜덤 코디</button>' + slotBtns + '</div>' +
      '<div class="de-theme">오늘의 테마 「' + theme.name + '」 — 어울리는 아이템 2개를 입으면 경험치 +2!' +
      (themeDone ? '<br>✅ 오늘 테마 완성했어요!' : '') + '</div>' +
      '<div class="de-hint">코디 슬롯: 빈 슬롯을 누르면 저장, 찬 슬롯을 누르면 불러오기, 두 번 누르면 덮어쓰기</div>';
    var tierBtns = box.querySelectorAll('[data-tier]');
    for (var i = 0; i < tierBtns.length; i++) {
      (function (b) {
        b.onclick = function () {
          App.SD.dressTier = b.getAttribute('data-tier');
          App.writeSave();
          buildDressItems();
          buildDressExtra();
        };
      })(tierBtns[i]);
    }
    var rnd = $id('de-random');
    if (rnd) rnd.onclick = randomDress;
    var slotEls = box.querySelectorAll('[data-slot]');
    for (var j = 0; j < slotEls.length; j++) {
      (function (b) {
        var idx = Number(b.getAttribute('data-slot'));
        b.onclick = function () { slotTap(idx, false); };
        b.ondblclick = function () { slotTap(idx, true); };
      })(slotEls[j]);
    }
  }

  function randomDress() {
    dressEnsure();
    var SD = App.SD;
    DRESS_CATS.forEach(function (c) {
      var owned = SD.dressOwned[c.id] || [];
      var pool = (DRESS_ITEMS[c.id] || []).filter(function (it) {
        return it.free || owned.indexOf(it.id) >= 0;
      });
      if (c.id !== 'hat') pool = pool.concat([null]); /* 악세서리·배경은 비울 수도 있다 */
      var pick = pool[Math.floor(Math.random() * pool.length)];
      SD.dressWearing[c.id] = pick ? pick.id : '';
    });
    App.writeSave();
    dressApply();
    buildDressItems();
    buildDressExtra();
    Util.beep('win');
    checkTheme();
  }

  function slotTap(idx, overwrite) {
    dressEnsure();
    var SD = App.SD;
    if (!Array.isArray(SD.dressSlots)) SD.dressSlots = [];
    var cur = SD.dressSlots[idx];
    if (!cur || overwrite) {
      SD.dressSlots[idx] = { hat: SD.dressWearing.hat, acc: SD.dressWearing.acc, bg: SD.dressWearing.bg };
      App.writeSave();
      buildDressExtra();
      Util.beep('ok');
      App.showPop('💾', (idx + 1) + '번 슬롯에 지금 코디를 저장했어요!', '코디 저장!');
    } else {
      SD.dressWearing = { hat: cur.hat || '', acc: cur.acc || '', bg: cur.bg || '' };
      App.writeSave();
      dressApply();
      buildDressItems();
      buildDressExtra();
      Util.beep('ok');
      checkTheme();
    }
  }

  function removeCur() {
    dressEnsure();
    App.SD.dressWearing[dressCat] = '';
    App.writeSave();
    dressApply();
    buildDressItems();
  }

  function openDress() {
    injectStyle();
    App.show('dress');
    dressEnsure();
    dressCat = 'hat';
    dressApply();
    buildDressTabs();
    buildDressItems();
    buildDressExtra();
  }

  window.Coloring = {
    undo: undo, reset: reset, save: save,
    _qa: function () { return { design: curDesign, id: DESIGNS[curDesign].id, name: DESIGNS[curDesign].name, level: colLevel, brush: colBrush, designs: DESIGNS.length, regions: DESIGNS[curDesign].regions.length, painted: paintedCount(), history: history.length, canvas: colW + 'x' + colH }; }
  };
  window.Dress = {
    removeCur: removeCur, random: randomDress, slotTap: slotTap,
    _qa: function () { var oc = ownedCount(); return { tier: dressTier(), owned: oc.n, total: oc.total, wearing: App.SD.dressWearing, slots: (App.SD.dressSlots || []).length, theme: themeOfToday().name }; },
    homeHero: function () { App.updateHomeStatus(); App.showPop('🏠', '홈 화면 캐릭터에 그대로 입혔어요!', '홈에 입혔어요!'); }
  };
  App.openColoring = openColoring;
  App.openDress = openDress;
})();
