const prefix = 'lrnchess-release-'
const cacheName = prefix + VERSION
const index = new URL('./index.html', self.registration.scope).href
const precached = new Set(ASSETS.map((asset) => new URL(asset, self.registration.scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(ASSETS.map((asset) => new Request(asset, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const url = new URL(request.url)
  // History routing: every in-app navigation serves the cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(index, { ignoreVary: true })) ?? fetch(request)))
    return
  }
  if (precached.has(request.url)) {
    // This cache contains only versioned build files. Script requests can carry a different Origin header from precache requests.
    event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(request, { ignoreVary: true })) ?? fetch(request)))
  } else if (/\/(pieces|audio|data)\//.test(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(request)) ?? fetch(request).then((response) => {
      if (response.ok) void cache.put(request, response.clone())
      return response
    })))
  }
})
