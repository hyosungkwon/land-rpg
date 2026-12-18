/* kids-app/sw.js — 🌟 유아의 놀이터 전용 서비스워커 (범위: /kids-app/)
   상위 land-rpg 서비스워커가 이 폴더의 HTML을 자기 캐시(index.html)에 덮어쓰지 않도록
   더 좁은 범위의 워커로 직접 처리한다. 네트워크 우선 + 캐시는 오프라인 대비.
   v21 (2026-12-19): 영어·한글 단어 풀 확장(영어 96개·한글 코스 풀 138개, 알파벳 K~Z)
   v20 (2026-12-18): 틀린그림찾기 45장면 · 퍼즐 보너스 그림 36종 · 기억력 카드 테마 18종 (각 3배).
     신규 그림 파일은 프리캐시에 넣지 않고 고를 때 불러와 그때 캐시한다(설치 용량 유지).
   v19 (2026-12-18): 틀린그림찾기 15장면·확대/힌트 단계화, 퍼즐 그림 12종·도전 회전, 기억력 카드 테마 6종·콤보
   v18 (2026-12-17): 18단계 — 📚 콘텐츠 보강(바둑 문제 60개·복기, 수학 도형 조작형·오답 유형, 영어·한글 10분 코스, 틀린그림 장면 9종)
   v17 (2026-12-16): 17단계 — ◀ 안드로이드 뒤로가기(popstate) 가드(backnav.js) — 팝업 닫기·홈 복귀·2초 이탈 안내 토스트
   v16 (2026-12-16): 16단계 — 🎮 전 게임 전수 플레이 점검 · 난이도 3단계(쉬움 5~6살/보통 7살/도전 8~10살) 통일 · 생성 일러스트 보강
   v15 (2026-12-16): 15단계 — 🔍 틀린그림찾기 자연스럽게(같은 그림체 요소 이식) + 🕹️ 심플 게임 4종(블록 쌓기·자동차 피하기·숫자 누르기·그림자 맞추기)
   v14 (2026-12-16): 14단계 — 🔍 틀린그림찾기 그림책 장면 6종·난이도 3단계 + 🕹️ 심플 아케이드 7종 + 게임 퀄리티업
   v13 (2026-12-16): 9단계 — 🧩 바둑 문제 24문제 · 📕 오답 노트 · 📚 학습 기록 · 동선 점검 수정
   v12 (2026-12-16): 8단계 — 🎓 학년별 수학·오늘의 15분 코스(math.js) + 과목별 단계
   v11 (2026-12-16): 7단계 — 💾 이어하기(바둑·과일·2048·순서·패턴·퍼즐·기억력·틀린그림·미로 자동 저장)
   v10 (2026-12-16): 6단계 — 🍉 과일 합치기·🔢 숫자 합치기 2048·🌈 순서 기억하기·🔷 패턴 완성하기(merge.js)
   v9 (2026-12-15): 바둑 종국 죽은 돌 고르기 단계 + 상단 정보줄/기보 잘림 수정
   v8 (2026-12-15): 5단계 — ⚫⚪ 바둑 놀이(baduk.js: 배우기 7단계·급수별 AI 대전·함께하기)
   v7 (2026-11-26): 4단계 — 🤝 둘이 같이하기(duo.js) */
const CACHE = 'kids-app-v21';
const CORE = [
  './',
  './index.html',
  './style.css',
  './js/data.js',
  './js/topics.js',
  './js/core.js',
  './js/backnav.js',
  './js/draw.js',
  './js/puzzle.js',
  './js/fun.js',
  './js/music.js',
  './js/art.js',
  './js/learn.js',
  './js/fishing.js',
  './js/pet.js',
  './js/mission.js',
  './js/life.js',
  './js/exhibit.js',
  './js/parent.js',
  './js/duo.js',
  './js/baduk.js',
  './js/merge.js',
  './js/math.js',
  './js/arcade.js',
  './js/arcade2.js',
  './js/img-fruit.js',
  './js/img-simon.js',
  './js/img-arcade-bg.js',
  './js/img-balloon-sky.js',
  './js/img-shadow-forest.js',
  './js/img-memory-cardback.js',
  './js/img-puzzle.js',
  './js/img-fishing.js',
  './js/img-duo.js',
  './js/img-art-e.js',
  './js/diff-img-zoo.js',
  './js/diff-img-sea.js',
  './js/diff-img-picnic.js',
  './js/diff-img-farm.js',
  './js/diff-img-space.js',
  './js/diff-img-winter.js',
  './js/diff-img-fair.js',
  './js/diff-img-market.js',
  './js/diff-img-garden.js',
  './js/diff-img-aquarium.js',
  './js/diff-img-camp.js',
  './js/diff-img-library.js',
  './js/diff-img-bakery.js',
  './js/diff-img-station.js',
  './js/diff-img-beach.js',
  './js/img-puzzle-train.js',
  './js/img-puzzle-dino.js',
  './js/img-puzzle-castle.js',
  './js/img-puzzle-autumn.js',
  './js/img-puzzle-zoo.js',
  './js/img-puzzle-farm.js',
  './js/img-puzzle-fair.js',
  './js/img-puzzle-garden.js',
  './js/img-memory-animal.js',
  './js/img-memory-fruit.js',
  './js/img-memory-car.js',
  './js/img-memory-sea.js',
  './js/img-memory-food.js',
  './js/img-memory-music.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(CORE.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.indexOf('kids-app-') === 0 && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/kids-app/') !== 0) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // 화면(HTML)은 항상 서버에 확인해서, 새로 배포한 화면이 바로 보이게 한다.
      const fresh = await fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined);
      if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
      return fresh;
    } catch (e) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const idx = await cache.match('./index.html');
        if (idx) return idx;
      }
      return Response.error();
    }
  })());
});
