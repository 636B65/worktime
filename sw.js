// Keeps a copy of the app for offline use. Time records are never stored or read here.
const files = {
  "assets/archipelago-CcWsx-6S.webp": "sha256-/QIuwqEB7eAyob5cJOJN0avQNmL2WwUvlGtjdNTqBYQ=",
  "assets/index-BriSIjAz.js": "sha256-+zp86KnSTWSZqazPfY0nTwRokf3CZQaGQuNh/w7Yu9s=",
  "assets/inter-latin-wght-normal-B-_oQOMI.woff2": "sha256-dgc1Txx8Ov+qg9XvvHCzVSjV9KnSl29VN8IaX/ycqpA=",
  "assets/style-C0HfPGQP.css": "sha256-jt01bR2FvxeZbFt8ZwD20hSzBNeZdGChvGyWl0NGF6g=",
  "icon-180.png": "sha256-JMH2jxhHIlbh/sqdQv6//PmyKggnCAor8ZTU5Nvmod4=",
  "icon-192.png": "sha256-MziX4focw8CzoDfMW3miN4tVbc+zmCurWrsQa65dwZs=",
  "icon-512.png": "sha256-BkOJcWRSTBbX1bfgJ0ALAbzbXQ8SK5lA2w6mdDgtF9Y=",
  "": "sha256-CucS5+wk8qZVwPa9JbhF4GQWXxxOyCCJ20NWDxNZHnQ=",
  "licenses.html": "sha256-zyryWBtIg+rkYo+KgAAnUUApX90Du5jFFVUThbs6fek=",
  "manifest.webmanifest": "sha256-yLG/JriwkRtMKWBiVRhrOluY+G34hX7Pd0fKpHMDT4Y=",
  "mark.svg": "sha256-Mj+p8HQx+FxPBFOA72ftHZxEU/jAdFiwom+SuoutMh4=",
  "theme.js": "sha256-08pwf57kw20vb9FmOPADexNl57C7CZ0funzLtzcpfNA="
}
const prefix = 'worktime-app-'
const cacheName = prefix + "CPGXBIWEB6md"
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
