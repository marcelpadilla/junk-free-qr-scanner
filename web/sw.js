// Keeps the whole app on the device, so it opens offline. A new version is fetched in the background, as a whole or not at all,
// and waits: the browser switches to it when the app is closed. Only "Update now" switches at once.
const VERSION = '2026.12.28';
const PREFIX = 'junk-free-qr-scanner ', NAME = PREFIX + VERSION, ANY = { ignoreSearch: true, ignoreVary: true };

// For some minutes after a release the network can still send outdated files. The checksums make sure that old and new never mix.
const FILES = { // written by release.ps1
  'app.webmanifest': '',
  './': '',
  'licenses.html': '',
  'privacy.html': '',
  'app/app.css': 'sha256-qliUaDVcygALJ1sNXssTqDnQAJo5oKwuvONcGMAwUJM=',
  'app/app.js': 'sha256-VhXG6iIIGjkFtd1JJQd96rZuMAkfzKf9auhQ5mr4C+g=',
  'app/qr-reader-3.js': 'sha256-wH1GcDvJ0DGo7GG29Jxc1/4ckc6dfJnl+b4VbgTLdKo=',
  'app/worker.js': 'sha256-HrUHzx8c1Abo4psyAbkSf473FnVfLbfr/MkBPgK7RPU=',
  'images/coffee.svg': 'sha256-PdCBkkT1avAlxFVjoUb3OEgDG42iy7v3YgCH9fRHiGs=',
  'images/logo-192.png': 'sha256-ZcZD6VMl727cuJZN6E2cziaM3Ioa2wp91aOpgy4Duh4=',
  'images/logo-512.png': 'sha256-Pv40sDTEzymBNMNuoyGP+XC0nOHLepgOjZhwI1dCFgQ=',
  'images/logo-phone.png': 'sha256-kmSpjctJknderw9UVTkQR1lfzqbk9htBRhfPGHgg+V8=',
  'images/logo.svg': 'sha256-YNJNrhnCSV7hcHcsvuQv0XCopisdEbmmcRygT78v2JY='
};

async function store() {
  const cache = await caches.open(NAME);
  await Promise.all(Object.entries(FILES).map(async ([file, integrity]) => {
    const reader = file.includes('qr-reader'), old = reader && await caches.match(file); // never changes under its name: take it from the old copy
    return old ? cache.put(file, old) : cache.add(new Request(file, { integrity, cache: reader ? 'default' : 'no-store' }));
  }));
  const page = await (await cache.match('./', ANY)).text(); // no checksum: virus scanners may add something to it
  if (!page.includes('app.js?v=' + VERSION)) throw new Error('outdated page');
}

async function takeOver() {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== NAME) await caches.delete(name);
  await clients.claim();
}

addEventListener('install', e => e.waitUntil(store().catch(async problem => { await caches.delete(NAME); throw problem; })));
addEventListener('activate', e => e.waitUntil(takeOver()));
addEventListener('message', e => { if (e.data === 'update') skipWaiting(); });
addEventListener('fetch', e => {
  const wanted = new URL(e.request.url).pathname.endsWith('/index.html') ? './' : e.request; // two addresses, one page
  if (e.request.method === 'GET') e.respondWith(caches.open(NAME).then(cache => cache.match(wanted, ANY)).then(hit => hit || fetch(e.request)));
});
