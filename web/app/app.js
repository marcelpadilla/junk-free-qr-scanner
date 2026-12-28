// Junk-Free QR Scanner, the web app. Nothing leaves the device.
'use strict';
const VERSION = new URL(document.currentScript.src).searchParams.get('v'); // set by release.ps1 in index.html and sw.js

const agent = navigator.userAgent;
const APPLE = /iP(hone|ad|od)/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PHONE = APPLE || /Android/.test(agent);
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches; // Firefox keeps its address bar and calls that minimal-ui

const $ = id => document.getElementById(id);
const video = $('video');
const show = (id, on) => { $(id).hidden = !on; };
const now = () => performance.now();
$('old').remove(); // this browser is new enough

// settings and history stay in this browser; it can refuse to store, then scanning works without
const load = (name, otherwise) => { try { return JSON.parse(localStorage.getItem('junk-free-qr-scanner.' + name)) ?? otherwise; } catch { return otherwise; } };
const save = (name, value) => { try { localStorage.setItem('junk-free-qr-scanner.' + name, JSON.stringify(value)); } catch { } };

// ---- camera ----

const REAR = { facingMode: { exact: 'environment' } };
let stream = null, cameras = [], tries = [], denied = false, starting = 0, lastFrame = 0, latest = 0, queue = Promise.resolve();

// out of sight (minimised, covered by other windows, another tab, closed) the camera is off
const away = () => document.hidden;
// under a found code, the history and the info page it runs on, so closing them is instant, but nothing is looked for
const resting = () => away() || (found !== null && !extra) || !$('past').hidden || !$('about').hidden;
let waking = false;
const sayStart = () => say(waking ? 'Waking up the camera' : 'Starting camera');

function restart(anew = false) {
  const turn = ++latest; // only the last of several quick requests counts
  queue = queue.then(async () => {
    if (turn !== latest) return;
    if (away()) {
      if (APPLE && stream) stream.getTracks().forEach(t => t.enabled = false); else { stop(); waking = true; sayStart(); }
      return;
    }
    if (APPLE && !anew && stream && stream.active) { // iPhones may ask for permission again after a stop, so there the camera only pauses
      stream.getTracks().forEach(t => t.enabled = true);
      lastFrame = now() - 4000; // sometimes no picture comes back: do not wait long
      video.play().catch(() => { });
      return;
    }
    stop();
    starting = now(); denied = false;
    if ($('notice').hidden) sayStart();
    try {
      if (!navigator.mediaDevices) throw new DOMException('', 'NotSupportedError');
      if (await mustAsk()) say('Allow the camera', 'Your browser is asking. The picture never leaves this device.', { warning: false });
      stream = await openCamera();
      sayStart();
      video.srcObject = stream;
      video.play().catch(() => { }); // interrupted by the next start
      const track = stream.getVideoTracks()[0];
      track.onended = () => { sayStart(); lastFrame = now() - 7000; }; // unplugged, or taken away: start again in a moment
      video.classList.toggle('mirror', side({ label: track.label, facing: track.getSettings().facingMode }) !== 'Back camera');
      const focus = track.getCapabilities && track.getCapabilities().focusMode;
      if (focus && focus.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { });
    } catch (e) { explainFailure(e); }
    finally {
      starting = 0; lastFrame = now() + (!stream ? 0 : stream.active ? 7000 : -7000); // the first picture may take a while; the signal can also end while it starts
      listCameras().then(() => { if (turn === latest && !tries.length && !load('camera') && rear() !== REAR && current().facingMode === 'environment' && current().deviceId !== rear().deviceId.exact) use(rear()); });
    }
  });
}

async function listCameras() {
  try { cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId); } catch { cameras = []; }
  closeMenu(); $('cameras').classList.toggle('none', cameras.length < 2);
}

const mustAsk = async () => { try { return (await navigator.permissions.query({ name: 'camera' })).state === 'prompt'; } catch { return false; } };

// Android phones list several back lenses and may pick one without autofocus: the main lens is always number 0
function rear() {
  const main = cameras.find(c => /^camera2? 0, facing back$/.test(c.label));
  return main ? { deviceId: { exact: main.deviceId } } : REAR;
}

// the chosen camera first, the back camera otherwise
async function openCamera() {
  let problem;
  for (const camera of [...tries, load('camera', REAR), REAR, {}]) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...camera, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: PHONE ? 30 : 60 } } }); } // webcams: modes above 30 stay fluid in dim light
    catch (e) { problem = e; if (e.name !== 'OverconstrainedError') throw e; } // this one does not exist here
  }
  throw problem;
}

function stop() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; video.srcObject = null;
}

function say(text, detail = '', { warning = !!detail, retry = false } = {}) {
  $('message').textContent = text; $('detail').textContent = detail;
  $('warning').toggleAttribute('hidden', !warning);
  show('retry', retry); show('notice', true);
  video.classList.add('blank');
}

function explainFailure(e) {
  stop();
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
    denied = true;
    say('Camera access is turned off',
      /system/i.test(e.message) ? 'Allow the camera for your browser in the privacy settings of this device.'
        : installed && APPLE ? 'Close this app completely by swiping it away. Then open it again and allow the camera.'
          : installed && /Chrome|Firefox/.test(agent) ? `Allow the camera for ${location.hostname} in the settings of your browser.`
            : installed ? 'Press the name of this app in the menu bar, then "Settings" and "Privacy". Allow the camera there.' // Safari on a Mac
              : 'Allow the camera for this page: press the symbol next to the address, or open the settings of your browser.', { retry: true });
  }
  else if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') say('No camera found', 'Connect a camera and it starts by itself.');
  else if (e.name === 'NotSupportedError') { denied = true; say('This browser cannot use the camera', 'Open the page in a current version of Chrome, Edge, Safari or Firefox.'); }
  else say('Camera is in use elsewhere', 'Close other apps that use it, or choose another camera. It starts by itself.');
}

video.addEventListener('playing', () => { if (stream) { waking = false; show('notice', false); video.classList.remove('blank'); } countPictures(); });

// The time of the video runs on even without pictures, so the pictures are counted. Browsers that cannot do it are covered by the sample taken with every look.
let pictures = 0, lastPicture = 0, lastSample = 0, counter = 0;
function countPictures() {
  if (!video.requestVideoFrameCallback) return;
  video.cancelVideoFrameCallback(counter);
  counter = video.requestVideoFrameCallback(() => { pictures++; countPictures(); });
}
let lastWatch = 0;
setInterval(() => {
  const stalled = now() - lastWatch > 4000;
  lastWatch = now();
  if (stalled) return; // the page itself stood still, as on a busy computer: first see whether camera and reader go on
  if (asked && now() - asked > 10000) newWorker(); // the reader is stuck
  if (starting) {
    if (now() - starting < 10000 || !$('retry').hidden) return;
    if ($('detail').textContent) show('retry', true); // for example, its question is still open
    else say('The camera does not answer', `If trying again does not help, close this ${installed ? 'app' : 'browser'} completely and open it again.`, { retry: true });
  } else if (!away() && !denied && now() - lastFrame > 8000) restart(true); // no new picture (busy, frozen, back from sleep): try again
}, 2000);
document.addEventListener('visibilitychange', () => restart());
addEventListener('pageshow', e => { if (e.persisted) restart(true); }); // back from another page
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', () => { if (starting) return; if (stream) listCameras(); else restart(); });
if (navigator.permissions) navigator.permissions.query({ name: 'camera' }).then(p => p.onchange = () => { if (denied || p.state === 'denied') restart(); }).catch(() => { });

// ---- choice of camera, remembered ----

function side({ label, facing }) {
  if (facing === 'environment' || /\b(back|rear)\b/i.test(label)) return 'Back camera';
  if (facing === 'user' || /\bfront\b/i.test(label)) return 'Front camera';
  return null;
}

function nameOf(camera, i) {
  const name = side(camera), twins = cameras.filter(c => side(c) === name).length;
  return name && twins === 1 ? name : camera.label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || 'Camera ' + (i + 1);
}

function use(...choices) {
  closeMenu(); hideResult();
  tries = choices; save('camera', choices[0]);
  if (!$('retry').hidden) return location.reload(); // the old request still blocks the browser
  if (!$('past').hidden) toggle('past', false);
  restart(true);
}

const current = () => stream ? stream.getVideoTracks()[0].getSettings() : {};

$('flip').onclick = () => {
  const { deviceId, facingMode } = current();
  const next = { deviceId: { exact: cameras[(cameras.findIndex(c => c.deviceId === deviceId) + 1) % cameras.length].deviceId } };
  // phones have several back lenses: switch between front and back and let the phone pick the lens
  if (facingMode === 'user') use(rear(), next); else if (facingMode === 'environment') use({ facingMode: { exact: 'user' } }, next); else use(next);
};

$('choose').onclick = () => {
  if (!$('menu').hidden) return closeMenu();
  $('menu').replaceChildren(...cameras.map((camera, i) => {
    const item = document.createElement('button');
    item.textContent = nameOf(camera, i);
    item.classList.toggle('green', camera.deviceId === current().deviceId);
    item.onclick = () => use({ deviceId: { exact: camera.deviceId } });
    return item;
  }));
  show('menu', true);
};
const closeMenu = () => show('menu', false);
document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu, #choose')) closeMenu(); });

// ---- looking for codes ----

const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true });
const HINT = $('headline').textContent;
let worker = null, ready = false, asked = 0, nextLook = 0;

function newWorker() {
  if (worker) worker.terminate();
  ready = false; asked = 0;
  worker = new Worker('app/worker.js?v=' + VERSION);
  worker.onerror = readerMissing;
  worker.onmessage = ({ data }) => {
    if (data.ready) { ready = true; $('headline').textContent = HINT; return keep(); }
    nextLook = Math.max(nextLook, 2 * now() - asked); // slow devices: rest as long as the look took
    asked = 0;
    if (!resting()) decoded(clean(data.text));
  };
}

function readerMissing() { // the connection broke at the first visit
  worker.terminate();
  $('headline').textContent = 'Cannot load. Offline?';
  setTimeout(newWorker, 5000);
}
newWorker();
setTimeout(() => { if (!ready && $('headline').textContent === HINT) $('headline').textContent = 'Loading the scanner'; }, 1000);

setInterval(() => {
  const t = now();
  if (away() || !stream || !stream.active || video.readyState < 2) return;
  if (resting()) { lastFrame = t; return; }
  if (pictures !== lastPicture) { lastPicture = pictures; lastFrame = t; }
  if (!ready || asked || t < nextLook) return;
  nextLook = t + 100; // up to 10 looks a second
  const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.round(video.videoWidth * scale), height = Math.round(video.videoHeight * scale);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  pen.drawImage(video, 0, 0, width, height);
  const { data } = pen.getImageData(0, 0, width, height), pixels = data.buffer;
  let sample = 0;
  for (let i = 0; i < data.length; i += 9973) sample = (sample * 31 + data[i]) | 0;
  if (sample !== lastSample) { lastSample = sample; lastFrame = t; }
  asked = t;
  worker.postMessage({ pixels, width, height }, [pixels]);
}, 50);

// a code can contain anything: drop control characters, except line breaks and the separators in product codes
const clean = text => { text = (text || '').replace(/(?![\t\n\r\x04\x1C-\x1F])\p{Cc}/gu, '').trim(); return visible(text) ? text : null; };
// on the screen also without separators and invisible marks that reverse text
const visible = text => text.replace(/(?![\t\n\r])[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '').trim();

// only web links can be opened, never files, scripts or other apps
function webLink(text) {
  text = visible(text);
  try { const link = new URL(text); return /^https?:\/\//i.test(text) && /^https?:$/.test(link.protocol) ? link : null; } catch { return null; }
}

// ---- result card ----

let found = null; // stays until it is closed, so the link never changes under a finger
const known = new Map(); // codes already shown: silent until they left the picture
let extra = 0; // looks right after a find, to learn how easily this code is seen: difficult ones are missed in most looks

function decoded(text) {
  known.forEach((code, name) => {
    if (name === text) { code.misses = 0; if (extra) code.seen++; }
    else if (++code.misses > (code.seen > 2 ? 15 : 45)) known.delete(name);
  });
  if (extra) extra--;
  else if (text !== null && !known.has(text)) { known.set(text, { seen: 0, misses: 0 }); extra = 6; showResult(text); }
}

function setLink(element, link) { if (link) element.href = link.href; else element.removeAttribute('href'); }

function showResult(text) {
  const link = webLink(text);
  found = text;
  $('heading').textContent = link ? link.hostname : 'Text'; // the true address, whatever the text pretends
  $('content').textContent = visible(text);
  $('spoken').textContent = 'QR code found: ' + (link ? link.hostname : visible(text));
  setLink($('link'), link); setLink($('open'), link); show('open', !!link);
  markCopy($('copy'), 'Copy', false);
  show('found', true); guardBack();
  if (canAutoCopy && $('autocopy').checked) copyResult(true);
  remember(text);
  celebrate();
}

function hideResult() { found = null; show('found', false); $('spoken').textContent = ''; guardBack(); }

async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }

let owed = null; // not copied yet: browsers refuse while another window is in front
async function copyResult(automatic) {
  const text = found, done = await copyText(text);
  owed = !done && automatic && !document.hasFocus() ? text : null;
  if (!done && automatic && !owed) allowAutoCopy(false); // the browser refuses, so do not promise it
  if (text === found && (done || !automatic)) markCopy($('copy'), done ? 'Copied' : 'Copy again', done);
}

function markCopy(button, text, done) {
  button.querySelector('use').setAttribute('href', done ? '#i-clipboarddone' : '#i-clipboard');
  button.querySelector('span').textContent = text;
  button.classList.toggle('green', done);
}

addEventListener('focus', () => { if (found !== null && found === owed && $('autocopy').checked) copyResult(true); });
$('copy').onclick = () => copyResult(false);
$('close').onclick = hideResult;
$('found').onclick = e => { if (!e.target.closest('#card')) hideResult(); }; // a press beside the card closes it
$('link').onclick = $('open').onclick = () => setTimeout(hideResult, 0);

// ---- automatic copying: Safari and Firefox only allow it after a press ----

let canAutoCopy = false;
function allowAutoCopy(yes) { canAutoCopy = yes; show('auto', yes); show('noauto', !yes); }
$('autocopy').checked = load('autocopy', true);
$('autocopy').onchange = () => save('autocopy', $('autocopy').checked);
$('noauto').onclick = () => $('explain').showModal();
$('understood').onclick = () => $('explain').close();
if (navigator.permissions && navigator.clipboard) navigator.permissions.query({ name: 'clipboard-write' }).then(p => allowAutoCopy(p.state !== 'denied'), () => allowAutoCopy(false));
else allowAutoCopy(false);

// ---- confetti: four sheets wait ready above the picture, so a scan only has to let them fall ----

const colors = ['#ffd700', '#00bfff', '#ff69b4', '#32cd32', '#ff4500', '#fff'];
for (let i = 0; i < 4; i++) {
  const sheet = $('sky').appendChild(document.createElement('div'));
  for (let k = 0; k < 15; k++) Object.assign(sheet.appendChild(document.createElement('b')).style,
    { left: Math.random() * 100 + '%', top: Math.random() * 90 + '%', background: colors[(i + k) % 6], transform: `rotate(${Math.random() * 360}deg)` });
}

function celebrate() {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) [...$('sky').children].forEach((sheet, i) => sheet.animate({ transform: ['translateY(-100%)', 'translateY(100%)'] }, 1700 + 250 * i));
  $('glow').animate({ opacity: [0, 1] }, 400);
  $('halo').animate({ opacity: [0, 1, 0] }, 600);
}

// ---- history and info page ----

const history500 = () => { const h = load('history', []); return Array.isArray(h) ? h.filter(s => s && typeof s.text === 'string') : []; };

function remember(text) {
  if (!$('record').checked) return;
  const old = history500();
  if (old.length && old[0].text === text) old.shift(); // the newest code again: only its time changes
  save('history', [{ time: Date.now(), text }, ...old].slice(0, 500));
}

function showHistory() {
  const scans = history500(), day = new Intl.DateTimeFormat(), clock = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' });
  $('nothing').textContent = $('record').checked ? 'No codes scanned yet' : 'No history recorded';
  show('nothing', !scans.length); show('rows', scans.length); $('clear').style.visibility = scans.length ? '' : 'hidden';
  $('rows').replaceChildren(...scans.map(scan => {
    const row = document.createElement('li'), time = new Date(scan.time), link = webLink(scan.text);
    const text = Object.assign(document.createElement('span'), { className: 'text', textContent: visible(scan.text).replace(/\s+/g, ' ') });
    const when = Object.assign(document.createElement('time'), { textContent: isNaN(time) ? '' : day.format(time) + ' ' + clock.format(time) });
    const acts = Object.assign(document.createElement('span'), { className: 'acts' });
    if (link) { const open = $('open').cloneNode(true); open.removeAttribute('id'); open.hidden = false; open.href = link.href; acts.append(open); }
    const copy = $('copy').cloneNode(true); copy.removeAttribute('id'); markCopy(copy, 'Copy', false);
    copy.onclick = async () => { const done = await copyText(scan.text); $('rows').querySelectorAll('button.green').forEach(b => markCopy(b, 'Copy', false)); markCopy(copy, done ? 'Copied' : 'Again', done); };
    acts.append(copy); row.append(when, text, acts);
    return row;
  }));
}

function toggle(page, open) {
  closeMenu();
  if (open) hideResult();
  show(page, open);
  const past = !$('past').hidden;
  $('main').inert = !$('about').hidden;
  $('history').classList.toggle('green', past); $('history').setAttribute('aria-expanded', past);
  if (page === 'past' && open) showHistory();
  if (page === 'about' && open) showVersion();
  guardBack();
}

// Escape, and the back gesture of Android, close what is open instead of the app
function closeTop() {
  if (!$('menu').hidden) closeMenu(); else if (!$('about').hidden) toggle('about', false); else if (!$('past').hidden) toggle('past', false); else if (found !== null) hideResult();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); closeTop(); } });
let guard = null;
function guardBack() {
  if (guard) guard.destroy();
  guard = null;
  if (window.CloseWatcher && (found !== null || !$('past').hidden || !$('about').hidden)) { guard = new CloseWatcher(); guard.onclose = closeTop; }
}

$('record').checked = load('record', true);
$('record').onchange = () => { save('record', $('record').checked); showHistory(); };
$('history').onclick = () => toggle('past', $('past').hidden);
$('clear').onclick = () => $('confirm').showModal();
$('keep').onclick = () => $('confirm').close();
$('delete').onclick = () => { save('history', []); $('confirm').close(); showHistory(); };
$('confirm').onclick = $('explain').onclick = $('how').onclick = e => { if (e.target === e.currentTarget && e.detail) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); } }; // a press beside it cancels
$('info').onclick = () => toggle('about', true);
$('back').onclick = () => { show('past', false); toggle('about', false); };
$('retry').onclick = () => location.reload(); // only a new page may ask again everywhere
$('version').textContent = 'Version ' + VERSION;

// ---- installing ----

let offer = null; // the question of the browser itself, where it has one
const showInstall = on => { show('install', on); show('get', on); };
showInstall(!installed);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if ($('how').open) explainInstall(); });
addEventListener('appinstalled', () => { showInstall(false); $('how').close(); });

// what to press, from the help page of each browser; one that cannot install is answered with the name of one that can
function installSteps() {
  const is = pattern => pattern.test(agent);
  if (APPLE) return !is(/Safari\//) ? 'Safari' // inside another app
    : [is(/CriOS|FxiOS|EdgiOS/) ? 'Press {share} next to the address or in the browser menu' : 'Press {share}. Not there? Press ••• first', 'Choose "Add to Home Screen", then "Add"', 'Open the new app once while you are online'];
  if (is(/Android/)) return is(/; wv\)/) ? 'Chrome' : ['Open the browser menu', 'Choose "Install" or "Add to Home screen"', 'Not there? Then it is already among your apps'];
  if (is(/Firefox/)) return is(/Windows/) ? ['Press the web apps symbol at the end of the address bar', 'Not there? Open this page in Chrome or Edge'] : 'Chrome or Edge';
  if (is(/Macintosh/) && !is(/Chrome/)) return is(/Version\/(1[7-9]|[2-9]\d)/) ? ['Press "File" in the menu bar', 'Choose "Add to Dock", then "Add"'] : 'Chrome or Edge';
  return ['Open the browser menu', is(/Edg\//) ? 'Choose "More tools", "Apps", then "Install this site as an app"' : 'Choose "Cast, save and share", then "Install page as app"', 'Not there? Then it is already among your apps'];
}

function explainInstall() {
  const steps = offer ? [] : installSteps(), elsewhere = typeof steps === 'string';
  $('howtext').textContent = elsewhere ? `This browser cannot install apps. Open the page in ${steps}.` : 'It opens like any other app, also without internet.';
  $('steps').replaceChildren(...(elsewhere ? [] : steps).map(step => {
    const line = document.createElement('li'), [before, after] = step.split('{share}');
    line.append(before);
    if (after !== undefined) { const icon = $('info').firstElementChild.cloneNode(true); icon.firstElementChild.setAttribute('href', '#i-share'); line.append(icon, after); }
    return line;
  }));
  show('steps', !elsewhere && steps.length);
  show('go', offer || elsewhere);
  $('go').textContent = offer ? 'Install' : 'Copy address';
}

$('install').onclick = $('get').onclick = () => { explainInstall(); $('how').showModal(); };
$('gotit').onclick = () => $('how').close();
$('go').onclick = async () => {
  if (!offer) { $('go').textContent = await copyText(location.origin + location.pathname) ? 'Copied' : 'Copy again'; return; }
  const question = offer;
  offer = null; $('how').close();
  question.prompt(); // can be used once
  if ((await question.userChoice).outcome === 'accepted') showInstall(false);
};

// ---- new versions: the browser fetches them in the background and switches when the app is closed ----

let app = null, updating = false, lastCheck = 0;

async function keep() { // a copy on the device, for offline use
  if (app || !navigator.serviceWorker) return;
  try { app = await navigator.serviceWorker.register('sw.js'); } catch { return; } // private windows can refuse; scanning works without
  if (!$('about').hidden) showVersion(); else if (app.active) lookForUpdate().catch(() => { });
  if (installed && !/Firefox/.test(agent) && navigator.storage) navigator.storage.persist().catch(() => { }); // never cleared to make room; Firefox would ask the user
}

const lookForUpdate = () => { lastCheck = Date.now(); return app.update(); };
// phones keep apps in the background for days
document.addEventListener('visibilitychange', () => { if (!document.hidden && app && Date.now() - lastCheck > 864e5) lookForUpdate().catch(() => { }); });

// the stored copy is newer than this page, for example after an update in another window
async function outdated() {
  let copies = [];
  try { copies = (await caches.keys()).filter(name => name.startsWith('junk-free-qr-scanner ')); } catch { } // private windows can refuse
  return copies.length > 0 && !copies.includes('junk-free-qr-scanner ' + VERSION);
}
const newer = async () => !!app && !!app.active && (!!(app.waiting || app.installing) || await outdated());

function tellVersion(text, button) { $('state').textContent = text; show('update', button); $('update').disabled = false; }

async function showVersion() {
  if (await newer()) return tellVersion('· Update available', true);
  tellVersion('', false);
  if (!app) return;
  try { await lookForUpdate(); } catch { return; } // offline: nobody knows
  if (await newer()) tellVersion('· Update available', true); else tellVersion('· Latest', false);
}

const useNewVersion = () => { save('updated', true); location.reload(); };
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating && !$('about').hidden) useNewVersion(); });

$('update').onclick = async () => {
  tellVersion('· Updating', true); $('update').disabled = true;
  if (await outdated()) return useNewVersion();
  updating = true;
  try {
    if (!app.waiting && !app.installing) await lookForUpdate(); // the download broke off before
    const fresh = app.waiting || app.installing;
    if (!fresh) return showVersion();
    await new Promise((_, fail) => { // success ends with a new page
      fresh.onstatechange = () => { if (fresh.state === 'installed') fresh.postMessage('update'); if (fresh.state === 'redundant') fail(); };
      fresh.onstatechange();
    });
  } catch { updating = false; tellVersion('· Update failed. Try again later', true); }
};

// after "Update now" the info page is open again and shows the new version
if (load('updated')) { save('updated', false); toggle('about', true); }
restart();
listCameras(); // known already if the camera was allowed before
