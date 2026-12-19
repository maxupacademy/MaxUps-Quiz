const CACHE_NAME = 'maxups-quiz-v4.8';
const DATA_BUILD_ID = '20261219-142041';
const CACHE_PREFIX = 'maxups-quiz-v';
const APP_VERSION = CACHE_NAME.slice(CACHE_PREFIX.length);
const MEDIA_CACHE = 'maxups-quiz-media-v1';
const QUESTION_BANK = 'quiz-data-offline.js';
const QUESTION_BANK_URL = new URL(QUESTION_BANK + '?v=' + APP_VERSION + '&d=' + DATA_BUILD_ID, self.registration.scope).href;
const QUESTION_BANK_FALLBACK = new URL(QUESTION_BANK, self.registration.scope);

const CORE_ASSETS = [
  './assets/maxup-access.js?v=1','./assets/maxup-outbox.js?v=1','./assets/maxup-sync.js?v=3',
  './assets/exam-cover.js?v=1','./assets/exam-cover.css?v=1', './paper.html','./assets/paper.js?v=4',
  './vendor/quiz-qr.js',
  './assets/study.css?v=1',
  './assets/study-tools.js?v=3',
  './assets/flight.css?v=317',
  './assets/move-learn.css?v=317',
  './images/battle_bg/ref_sky.jpg',
  './assets/chaos_purple/party_icons/poke_018.png',
  './assets/practice-ui.css?v=334',
  './assets/evolution-stage.css?v=314',
  './assets/kaitun/poses.webp',
  './assets/kaitun/buddy.css?v=314',
  './assets/kaitun/buddy.js?v=314',
  './assets/kaitun/rain.gif',
  './assets/kaitun/fire.gif',
  './assets/kaitun/sun.gif',
  ...Array.from({length:16}, (_,i) => './assets/kaitun/' + String(i).padStart(2,'0') + '.gif'),
  './assets/lobby-art/lobby.css?v=310',
  './assets/lobby-art/subjects.js',
  './assets/lobby-art/kaitun-lab.webp',
  './',
  './index.html',
  './manifest.json',
  './assets/pokemon-mode.css?v=311',
  './assets/clinic-room.webp',
  './assets/clinic-kaitun.webp',
  './assets/pokemon-mode.js?v=340',
  './assets/pokemon-feedback.js?v=334',
  './assets/pokemon-menus.css?v=333',
  './assets/travel-atlas.css?v=303',
  './assets/travel-atlas.js?v=303',
  './assets/vfx/manifest.json',
  './assets/vfx/showdown-anims.json',
  './assets/vfx/move-motion.js?v=306',
  './assets/pokedex-stats.json',
  './assets/pokemon-evolution-data.json',
  './assets/pokemon-evolution.js?v=333',
  './assets/pokemon-pvp.css?v=341.7',
  './assets/sky-terrace.webp',
  './images/battle_bg/cities/kanto_pewter_city.webp',
  './assets/lobby-art/kaitun-scenes.webp',
  './assets/study-hub.css?v=341.6.2',
  './assets/study-hub.js?v=341.8',
  './assets/study-hub-manifest.json?v=340',
  './assets/pokemon-pvp.js?v=341.7',
  './assets/question-history.js?v=293',
  './assets/quiz-paper-editor.js?v=308',
  './assets/maxup-theme.css?v=22',
  './assets/maxup-topic-icons.js?v=17',
  './assets/maxup-adapter.js?v=24',
  './favicon.svg',
  './favicon.ico',
  './favicon-16x16.png',
  './favicon-32x32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './vendor/katex/katex.min.css',
  './vendor/katex/katex.min.js',
  './vendor/katex/auto-render.min.js',
  ...[
    'AMS-Regular', 'Main-Bold', 'Main-Italic', 'Main-Regular', 'Math-Italic',
    'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular'
  ].map(font => './vendor/katex/fonts/KaTeX_' + font + '.woff2')
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_ASSETS.map(path => {
      const url = new URL(path, self.registration.scope);
      return cache.add(new Request(url, { cache: 'reload' }));
    }));
    // Keep the previous worker active if a deployment is incomplete.
    const essential = ['./', './index.html', ...CORE_ASSETS.filter(u=>u.includes('assets/pokemon-'))];
    for (const path of essential) {
      if (!(await cache.match(new URL(path,self.registration.scope).href))) throw Error('Missing game asset: '+path);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const oldNames = (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME);
    if (oldNames.length) {
      const current = await caches.open(CACHE_NAME);
      // Keep the most recently cached bank available for offline use during an upgrade.
      for (const name of [...oldNames].reverse()) {
        const previous = await caches.open(name);
        const questionBank = await previous.match(QUESTION_BANK_FALLBACK.href, { ignoreSearch: true });
        if (!questionBank) continue;
        try {
          await current.put(QUESTION_BANK_FALLBACK.href, questionBank);
        } catch (_) {
          oldNames.splice(oldNames.indexOf(name), 1);
        }
        break;
      }
      await Promise.allSettled(oldNames.map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const isBankMsg = event.data === 'cache-question-bank' || (event.data && event.data.type === 'cache-question-bank');
  if (!isBankMsg) return;
  const chunks = (event.data && Array.isArray(event.data.chunks)) ? event.data.chunks : [];
  // The initial navigation can load the bank before the worker controls the page.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const urls = [
      QUESTION_BANK_URL,
      ...chunks.map(c => new URL(c, self.registration.scope).href)
    ];
    await Promise.allSettled(urls.map(async u => {
      if (await cache.match(u)) return;
      const response = await fetch(u);
      if (response.status === 200) await cacheResponse(cache, u, response);
    }));
  })().catch(() => {}));
});

async function cacheResponse(store, key, response) {
  await store.put(key, response);
  if ((typeof key === 'string' ? key : key.url) === QUESTION_BANK_URL) {
    await store.delete(QUESTION_BANK_FALLBACK.href);
  }
}

function networkUpdate(event, cache, key, requestCache, cached = Promise.resolve(null)) {
  const { request } = event;
  const fetched = cached.then(response => {
    if (response) return { response };
    return fetch(request, { cache: requestCache }).then(response => {
      let updated;
      if (response.status === 200) {
        const copy = response.clone();
        updated = cache.then(store => cacheResponse(store, key, copy));
      }
      return { response, updated };
    });
  });
  event.waitUntil(fetched.then(({ updated }) => updated).catch(() => {}));
  return fetched.then(({ response }) => response);
}

async function cachedQuestionBank(cache) {
  const fallback = await cache.match(QUESTION_BANK_FALLBACK.href);
  if (fallback) return fallback;
  // An old cache may still contain the bank if copying it failed due to quota.
  const names = (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME);
  for (const name of names.reverse()) {
    const saved = await (await caches.open(name)).match(QUESTION_BANK_FALLBACK.href, { ignoreSearch: true });
    if (saved) return saved;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.cache === 'no-store' || request.headers.has('Range')) return;
  if (request.url.startsWith('https://api.iconify.design/')) {
    const media = caches.open(MEDIA_CACHE);
    const cachedIcon = media.then(store => store.match(request));
    event.respondWith(networkUpdate(event, media, request, 'default', cachedIcon));
    return;
  }
  if (!request.url.startsWith(self.registration.scope)) return;

  const url = new URL(request.url);
  const path = url.pathname;
  const isDocument = request.mode === 'navigate' || path.endsWith('/') || path.endsWith('.html');
  const isQuestionBank = path === QUESTION_BANK_FALLBACK.pathname;
  const isCodeOrConfig = /\.(css|js|json)$/i.test(path);

  if (isDocument) {
    const cache = caches.open(CACHE_NAME);
    url.search = '';
    const network = networkUpdate(event, cache, url.href, 'no-cache');
    const fallback = async response => (await (await cache).match(url.href)) || response || Response.error();
    event.respondWith(network.then(response => response.status >= 500 ? fallback(response) : response, () => fallback()));
    return;
  }

  if (isCodeOrConfig) {
    const cache = caches.open(CACHE_NAME);
    // Data builds can bump the worker version without changing the HTML script URL.
    const key = isQuestionBank ? QUESTION_BANK_URL : request;
    const cached = cache.then(store => store.match(key));
    const hashedChunk = (path.includes('/data/cc1/') || path.includes('/data/maxup/')) && url.searchParams.has('h');
    const gameAsset = hashedChunk || (path.includes('/assets/pokemon-') && url.searchParams.get('v') === APP_VERSION);
    const network = networkUpdate(event, cache, key, isQuestionBank ? 'no-cache' : request.cache, gameAsset ? cached : Promise.resolve(null));
    const forcedAppUpdate = isQuestionBank && request.referrer && new URL(request.referrer, request.url).searchParams.has('_v');
    // An app update waits for the fresh bank to avoid redisplaying the same update prompt.
    const preferNetwork = isQuestionBank || request.cache === 'reload' || forcedAppUpdate;
    const available = network.then(response => response.status >= 500 ? null : response).catch(() => null);
    event.respondWith((async () => {
      const store = await cache;
      const response = preferNetwork
        ? (await available) || (await cached)
        : (await cached) || (await available);
      if (response) return response;
      return (isQuestionBank ? await cachedQuestionBank(store) : null) || Response.error();
    })());
    return;
  }

  const core = caches.open(CACHE_NAME);
  const media = caches.open(MEDIA_CACHE);
  const cached = (async () => (await (await core).match(request)) || (await (await media).match(request)))();
  event.respondWith(networkUpdate(event, media, request, request.cache, cached));
});
