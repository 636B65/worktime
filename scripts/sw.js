// Keeps a copy of the app for offline use. Time records are never stored or read here.
const files = __FILES__
const prefix = 'worktime-app-'
const cacheName = prefix + __VERSION__
const scope = self.registration.scope
const patience = 3000
const types = {
  '': 'text/html; charset=utf-8', html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', webmanifest: 'application/manifest+json',
}
let offlineUntil = 0

self.addEventListener('install', event => event.waitUntil(
  // The browser rejects files that differ from the build, so a half-finished deployment is never stored.
  caches.open(cacheName).then(cache => cache.addAll(Object.entries(files).map(([path, integrity]) =>
    new Request(new URL(path, scope), { integrity, cache: 'no-cache' }))))))

// Other projects can share this origin. Only remove our own copies.
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(names => Promise.all(
  names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name))))))

// Other projects on the same origin can also write to this cache, so check a file every time it is used.
async function stored(path) {
  const response = await (await caches.open(cacheName)).match(new URL(path, scope))
  if (!response) return
  const body = await response.arrayBuffer()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body))
  if ('sha256-' + btoa(String.fromCharCode(...digest)) !== files[path]) return
  return new Response(body, { headers: { 'Content-Type': types[path.split('.').slice(1).pop() ?? ''] } })
}

// Prefer the network so fixes arrive at once. Fall back to the copy when it fails or takes too long.
async function latest(request, path) {
  const network = fetch(request)
  const wait = Date.now() < offlineUntil ? 0 : patience
  const response = await Promise.race([network, new Promise(resolve => setTimeout(resolve, wait))]).catch(() => undefined)
  if (response?.ok) return response
  offlineUntil = Date.now() + 10_000
  return await stored(path) ?? network
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const path = request.url.slice(scope.length).split(/[?#]/)[0].replace(/^index\.html$/, '')
  if (!Object.hasOwn(files, path)) return
  // Names in assets/ change with their content, so the copy can never be out of date.
  event.respondWith(path.startsWith('assets/') ? stored(path).then(response => response ?? fetch(request)) : latest(request, path))
})
