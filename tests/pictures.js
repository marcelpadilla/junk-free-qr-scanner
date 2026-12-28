// Draws difficult pictures of QR codes, always the same ones. codes.json holds the codes, drawn by another program (segno).
let seed = 1; const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, between = (a, b) => a + random() * (b - a);
let codes; const loadCodes = async () => { codes = await (await fetch('codes.json')).json(); for (const c of codes) c.bits = c.bits.map(r => [...r].flatMap(h => [...parseInt(h, 16).toString(2).padStart(4, '0')]).join('').slice(-c.size).padStart(c.size, '0')); };
const KINDS = { // px: camera pixels per square; blur in pixels; fill: height of the code in the picture instead of px
  'anywhere': { px: [3, 6] }, 'turned': { px: [4, 6], turn: 180 }, 'far': { px: [1.6, 2] }, 'very far': { px: [1.35, 1.5] },
  'blurred': { px: [4, 5], blur: 2 }, 'far, soft': { px: [2.4, 3], blur: 1.2 }, 'close, unfocused': { fill: [.8, .9], blur: 5, code: 3 }, 'close': { fill: [.93, .98] },
  'white on black': { px: [3, 6], white: true }, 'white, far': { px: [2, 2.4], white: true }, 'white, blurred': { px: [4, 5], white: true, blur: 1.5 }, 'dark, noisy': { px: [3, 5], light: .2, noise: 14 },
  'slanted': { px: [4, 6], slant: .45 }, 'half in shade': { px: [3, 5], shade: true }, 'reflection': { px: [4, 6], shine: true, code: 2 }, 'many squares': { fill: [.85, .95], code: 6, turn: 1 }, 'many squares, white': { fill: [.85, .95], code: 6, turn: 1, white: true },
  'all at once': { px: [3.5, 4.5], blur: 1.2, slant: .25, light: .45, noise: 8, shade: true, turn: 25 }, 'no code': { none: true } };
function background(p, W, H) {
  const g = p.createLinearGradient(0, 0, W, H); g.addColorStop(0, `hsl(${random() * 360},35%,${between(25, 75)}%)`); g.addColorStop(1, `hsl(${random() * 360},35%,${between(25, 75)}%)`); p.fillStyle = g; p.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { p.fillStyle = `hsla(${random() * 360},40%,${between(10, 90)}%,.5)`; const w = between(5, 260), h = between(5, 200); if (i % 2) p.fillRect(random() * W, random() * H, w, h); else { p.beginPath(); p.ellipse(random() * W, random() * H, w / 2, h / 2, 0, 0, 7); p.fill(); } }
}
function drawPicture(kind, number, W = 1280, H = 720) {
  seed = 1 + number * 7919 + [...kind].reduce((n, c) => n * 31 % 99991 + c.charCodeAt(0), 7); for (let i = 0; i < 5; i++) random();
  const o = KINDS[kind], c = new OffscreenCanvas(W, H), p = c.getContext('2d', { willReadFrequently: true }), code = codes[o.code ?? number % 6], n = code.size + 8;
  background(p, W, H);
  if (!o.none) {
    const px = o.fill ? between(...o.fill) * H / n : Math.min(between(...o.px), H * .8 / n), a = between(-1, 1) * (o.turn ?? 6) * Math.PI / 180, s = (o.slant || 0) * (random() < .5 ? -1 : 1);
    const big = new OffscreenCanvas(n * 8, n * 8), q = big.getContext('2d'); q.fillStyle = o.white ? '#141414' : '#f2f2ee'; q.fillRect(0, 0, n * 8, n * 8); q.fillStyle = o.white ? '#f2f2ee' : '#141414';
    code.bits.forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') q.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8); }));
    let small = big; while (small.width / (n * px) > 2) { const half = new OffscreenCanvas(small.width >> 1, small.height >> 1); half.getContext('2d').drawImage(small, 0, 0, half.width, half.height); small = half; } // like a lens, no missing lines
    const m = new DOMMatrix([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]).multiply(new DOMMatrix([1 - Math.abs(s) * .4, s * .5, 0, 1, 0, 0])), h = n * px / 2;
    const w2 = h * (Math.abs(m.a) + Math.abs(m.c)), h2 = h * (Math.abs(m.b) + Math.abs(m.d)), at = (half, all) => all > 2 * half ? between(half, all - half) : all / 2; // completely in the picture, right up to the edges
    p.setTransform(m.a, m.b, m.c, m.d, at(w2, W), at(h2, H)); p.imageSmoothingQuality = 'high'; p.drawImage(small, -h, -h, 2 * h, 2 * h);
    if (o.shine) { p.globalAlpha = .9; p.fillStyle = '#fff'; p.filter = 'blur(4px)'; p.beginPath(); p.ellipse(between(-.2, .4) * h, between(-.1, .4) * h, h * .16, h * .1, 0, 0, 7); p.fill(); p.filter = 'none'; p.globalAlpha = 1; }
    p.resetTransform();
  }
  if (o.shade) { const g = p.createLinearGradient(0, 0, W, 0), x = between(.3, .7); g.addColorStop(x, 'rgba(0,0,0,.75)'); g.addColorStop(Math.min(1, x + .03), 'rgba(0,0,0,0)'); p.fillStyle = g; p.fillRect(0, 0, W, H); }
  if (o.blur) { const copy = new OffscreenCanvas(W, H); copy.getContext('2d').drawImage(c, 0, 0); p.filter = `blur(${o.blur}px)`; p.drawImage(copy, 0, 0); p.filter = 'none'; }
  const image = p.getImageData(0, 0, W, H), d = image.data, light = o.light || 1, noise = o.noise ?? 5;
  for (let i = 0; i < d.length; i += 4) { const e = (random() + random() + random() - 1.5) * 2 * noise; d[i] = d[i] * light + e; d[i + 1] = d[i + 1] * light + e; d[i + 2] = d[i + 2] * light + e; }
  p.putImageData(image, 0, 0);
  return { canvas: c, image, text: o.none ? null : code.text };
}
