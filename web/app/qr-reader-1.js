// Made by tools/build_reader.py from @forgesworn/qr 0.3.22 (MIT) and tools/search.js. Do not edit.
self.readQR = (() => { "use strict"; const M = {};
M.binarise = (() => {
function toLuminance(data, width, height, channels, rowStride = width, storage) {
const out = storage ?? new Uint8Array(width * height);
if (channels === 1) {
for (let y = 0; y < height; y++)
out.set(data.subarray(y * rowStride, y * rowStride + width), y * width);
return { data: out, width, height };
}
if (LITTLE_ENDIAN && data.byteOffset % 4 === 0) {
const words = new Uint32Array(data.buffer, data.byteOffset, data.length >>> 2);
for (let y = 0; y < height; y++) {
let w = y * rowStride;
let o = y * width;
for (let end = o + width; o < end; o++, w++) {
const v = words[w];
const a = v >>> 24;
const grey = ((v & 255) * 77 + ((v >>> 8) & 255) * 150 + ((v >>> 16) & 255) * 29) >> 8;
out[o] = a === 255 ? grey : (grey * a + 255 * (255 - a)) / 255;
}
}
return { data: out, width, height };
}
for (let y = 0; y < height; y++) {
for (let x = 0; x < width; x++) {
const i = (y * rowStride + x) * 4;
const a = data[i + 3];
const grey = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
out[y * width + x] = a === 255 ? grey : (grey * a + 255 * (255 - a)) / 255;
}
}
return { data: out, width, height };
}
const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
const BLOCK = 8;
const MIN_DYNAMIC_RANGE = 24;
function levelBlocks(image) {
const { data, width, height } = image;
if (width < 40 || height < 40)
return undefined;
const across = Math.ceil(width / BLOCK);
const down = Math.ceil(height / BLOCK);
const levels = new Float64Array(across * down);
const flats = new Uint8Array(across * down);
let flat = false;
let pictureMin = 255;
let pictureMax = 0;
for (let by = 0; by < down; by++) {
const top = Math.min(by * BLOCK, height - BLOCK);
for (let bx = 0; bx < across; bx++) {
const left = Math.min(bx * BLOCK, width - BLOCK);
let sum = 0;
let min = 255;
let max = 0;
for (let y = top; y < top + BLOCK; y++) {
const row = y * width + left;
if (max - min > MIN_DYNAMIC_RANGE) {
for (let i = row; i < row + BLOCK; i++)
sum = (sum + data[i]) | 0;
continue;
}
for (let i = row; i < row + BLOCK; i++) {
const v = data[i];
sum = (sum + v) | 0;
const under = (v - min) | 0;
min = (min + (under & (under >> 31))) | 0;
const over = (max - v) | 0;
max = (max - (over & (over >> 31))) | 0;
}
}
let level = sum / (BLOCK * BLOCK);
pictureMin = Math.min(pictureMin, min);
pictureMax = Math.max(pictureMax, max);
if (max - min <= MIN_DYNAMIC_RANGE) {
flat = true;
flats[by * across + bx] = 1;
level = min / 2;
if (bx > 0 && by > 0) {
const around = (levels[(by - 1) * across + bx] + 2 * levels[by * across + bx - 1] + levels[(by - 1) * across + bx - 1]) / 4;
if (min < around)
level = around;
}
}
levels[by * across + bx] = level;
}
}
return { across, down, levels, flats, flat, pictureMin, pictureMax };
}
function thresholds(image, blocks = levelBlocks(image)) {
if (!blocks) {
let min = 255;
let max = 0;
for (const v of image.data) {
if (v < min)
min = v;
if (v > max)
max = v;
}
return { across: 1, down: 1, values: Float64Array.of(max - min < MIN_DYNAMIC_RANGE ? -1 : (min + max) / 2), invertedFallback: false, uniform: min === max };
}
const { across, down, levels, flat, pictureMin, pictureMax } = blocks;
const values = new Float64Array(across * down);
for (let by = 0; by < down; by++) {
const cy = Math.min(Math.max(by, 2), down - 3);
for (let bx = 0; bx < across; bx++) {
const cx = Math.min(Math.max(bx, 2), across - 3);
let sum = 0;
for (let dy = -2; dy <= 2; dy++) {
const row = (cy + dy) * across + cx;
for (let dx = -2; dx <= 2; dx++)
sum += levels[row + dx];
}
values[by * across + bx] = sum / 25;
}
}
return { across, down, values, invertedFallback: flat && pictureMax - pictureMin > MIN_DYNAMIC_RANGE, uniform: pictureMin === pictureMax };
}
function contrastThresholds(image, blocks) {
const { data, width, height } = image;
const { across, down, levels, flats, flat, pictureMin, pictureMax } = blocks;
if (!flat || pictureMax - pictureMin <= MIN_DYNAMIC_RANGE)
return undefined;
const values = new Float64Array(across * down);
let changes = false;
for (let by = 0; by < down; by++) {
const cy = Math.min(Math.max(by, 2), down - 3);
const top = Math.min(by * BLOCK, height - BLOCK);
for (let bx = 0; bx < across; bx++) {
const cx = Math.min(Math.max(bx, 2), across - 3);
let sum = 0;
let contrastSum = 0;
let contrasted = 0;
for (let dy = -2; dy <= 2; dy++) {
const row = (cy + dy) * across + cx;
for (let dx = -2; dx <= 2; dx++) {
const level = levels[row + dx];
sum += level;
if (flats[row + dx] === 0) {
contrastSum += level;
contrasted++;
}
}
}
const before = sum / 25;
if (contrasted === 0 || contrasted === 25) {
values[by * across + bx] = before;
continue;
}
const after = contrastSum / contrasted;
values[by * across + bx] = after;
if (changes)
continue;
const low = Math.floor(Math.min(before, after));
const high = Math.floor(Math.max(before, after));
if (low === high)
continue;
const left = Math.min(bx * BLOCK, width - BLOCK);
for (let y = top; y < top + BLOCK && !changes; y++) {
for (let i = y * width + left; i < y * width + left + BLOCK; i++) {
const v = data[i];
if (v > low && v <= high) {
changes = true;
break;
}
}
}
}
}
if (!changes)
return undefined;
return { across, down, values, invertedFallback: true, uniform: false };
}
function invertLuminance(image) {
const data = new Uint8Array(image.data.length);
for (let i = 0; i < data.length; i++)
data[i] = 255 - image.data[i];
return { data, width: image.width, height: image.height };
}
function thresholdAt(t, width, height, px, py) {
if (t.across === 1 && t.down === 1)
return t.values[0];
const bx = px >= width - BLOCK ? t.across - 1 : Math.floor(px / BLOCK);
const by = py >= height - BLOCK ? t.down - 1 : Math.floor(py / BLOCK);
return t.values[by * t.across + bx];
}
function binarise(image, t = thresholds(image)) {
const { data, width, height } = image;
const out = new Uint8Array(width * height);
if (width < 40 || height < 40) {
const above = Math.floor(t.values[0]) + 1;
for (let i = 0; i < data.length; i++)
out[i] = (data[i] - above) >>> 31;
return { data: out, width, height };
}
for (let by = 0; by < t.down; by++) {
const top = Math.min(by * BLOCK, height - BLOCK);
for (let bx = 0; bx < t.across; bx++) {
const left = Math.min(bx * BLOCK, width - BLOCK);
const above = Math.floor(t.values[by * t.across + bx]) + 1;
for (let y = top; y < top + BLOCK; y++) {
const row = y * width + left;
for (let i = row; i < row + BLOCK; i++)
out[i] = (data[i] - above) >>> 31;
}
}
}
return { data: out, width, height };
}
function invert(image) {
const data = image.data;
const out = new Uint8Array(data.length);
let i = 0;
if (data.byteOffset % 4 === 0) {
const words = data.length >> 2;
const from = new Uint32Array(data.buffer, data.byteOffset, words);
const to = new Uint32Array(out.buffer, 0, words);
for (let w = 0; w < words; w++)
to[w] = from[w] ^ 0x01010101;
i = words << 2;
}
for (; i < out.length; i++)
out[i] = data[i] ^ 1;
return { data: out, width: image.width, height: image.height };
}
function shrink(image, f) {
const width = Math.floor(image.width / f);
const height = Math.floor(image.height / f);
const out = new Uint8Array(width * height);
const sums = new Uint32Array(width);
const area = f * f;
const half = Math.floor(area / 2);
for (let y = 0; y < height; y++) {
sums.fill(0);
for (let j = 0; j < f; j++) {
const row = (y * f + j) * image.width;
for (let x = 0; x < width; x++) {
let s = 0;
for (let i = 0; i < f; i++)
s += image.data[row + x * f + i];
sums[x] += s;
}
}
for (let x = 0; x < width; x++)
out[y * width + x] = Math.floor((sums[x] + half) / area);
}
return { data: out, width, height };
}
function enlarge(image, f) {
if (f === 4 && image.width > 0 && image.height > 0)
return enlargeFour(image);
const width = image.width * f;
const height = image.height * f;
const data = new Uint8Array(width * height);
for (let y = 0; y < height; y++) {
const fy = (y + 0.5) / f - 0.5;
const y0 = Math.max(0, Math.min(image.height - 1, Math.floor(fy)));
const y1 = Math.min(image.height - 1, y0 + 1);
const ay = Math.max(0, Math.min(1, fy - y0));
for (let x = 0; x < width; x++) {
const fx = (x + 0.5) / f - 0.5;
const x0 = Math.max(0, Math.min(image.width - 1, Math.floor(fx)));
const x1 = Math.min(image.width - 1, x0 + 1);
const ax = Math.max(0, Math.min(1, fx - x0));
const top = image.data[y0 * image.width + x0] * (1 - ax) + image.data[y0 * image.width + x1] * ax;
const bottom = image.data[y1 * image.width + x0] * (1 - ax) + image.data[y1 * image.width + x1] * ax;
data[y * width + x] = Math.round(top * (1 - ay) + bottom * ay);
}
}
return { data, width, height };
}
function enlargeFour(image) {
const width = image.width * 4;
const height = image.height * 4;
const data = new Uint8Array(width * height);
let top = new Uint16Array(width);
let bottom = new Uint16Array(width);
const horizontal = (out, start) => {
let left = image.data[start];
out[0] = out[1] = left * 8;
for (let x = 1, i = 2; x < image.width; x++, i += 4) {
const right = image.data[start + x];
const step = 2 * (right - left);
const first = 7 * left + right;
out[i] = first;
out[i + 1] = first + step;
out[i + 2] = first + 2 * step;
out[i + 3] = first + 3 * step;
left = right;
}
out[width - 2] = out[width - 1] = left * 8;
};
const clampedRows = (start) => {
for (let x = 0; x < width; x++)
data[start + x] = (top[x] + 4) >> 3;
data.copyWithin(start + width, start, start + width);
};
horizontal(top, 0);
clampedRows(0);
for (let y = 1; y < image.height; y++) {
horizontal(bottom, y * image.width);
const row0 = (4 * y - 2) * width;
const row1 = row0 + width, row2 = row1 + width, row3 = row2 + width;
for (let x = 0; x < width; x++) {
const a = top[x], b = bottom[x];
const step = 2 * (b - a);
const first = 7 * a + b + 32;
data[row0 + x] = first >> 6;
data[row1 + x] = (first + step) >> 6;
data[row2 + x] = (first + 2 * step) >> 6;
data[row3 + x] = (first + 3 * step) >> 6;
}
const swap = top;
top = bottom;
bottom = swap;
}
clampedRows((height - 2) * width);
return { data, width, height };
}
function quads(data, width, height) {
const across = Math.floor(width / 2);
const down = Math.floor(height / 2);
const out = new Uint16Array(across * down);
for (let y = 0; y < down; y++) {
const upper = 2 * y * width;
const lower = upper + width;
const row = y * across;
for (let x = 0; x < across; x++)
out[row + x] = data[upper + 2 * x] + data[upper + 2 * x + 1] + data[lower + 2 * x] + data[lower + 2 * x + 1];
}
return out;
}
function reductions(image) {
const sums = [];
const level = (n) => {
let s = sums[n];
if (s === undefined) {
const f = 1 << n;
s = n === 0 ? quads(image.data, image.width, image.height) : quads(level(n - 1), Math.floor(image.width / f), Math.floor(image.height / f));
sums[n] = s;
}
return s;
};
return (f) => {
const n = f === 2 ? 0 : f === 4 ? 1 : 2;
const s = level(n);
const shift = 2 * (n + 1);
const half = 1 << (shift - 1);
const out = new Uint8Array(s.length);
for (let i = 0; i < s.length; i++)
out[i] = (s[i] + half) >> shift;
return { data: out, width: Math.floor(image.width / f), height: Math.floor(image.height / f) };
};
}
return { toLuminance, levelBlocks, thresholds, contrastThresholds, invertLuminance, thresholdAt, binarise, invert, shrink, enlarge, reductions };
})();
M.locate = (() => {
const NONE = [];
function edgesOf(image) {
const { data, width, height } = image;
const rows = new Array(height);
const scratch = new Int32Array(width);
const words = new DataView(data.buffer, data.byteOffset, data.byteLength);
return {
row: (y) => {
let edges = rows[y];
if (edges === undefined) {
const start = y * width;
let n = 0;
let x = 1;
for (; x + 4 <= width; x += 4) {
let changed = words.getUint32(start + x - 1, true) ^ words.getUint32(start + x, true);
while (changed !== 0) {
const byte = (31 - Math.clz32(changed & -changed)) >>> 3;
scratch[n++] = x + byte;
changed &= ~(255 << (byte * 8));
}
}
for (; x < width; x++) {
if (data[start + x] !== data[start + x - 1])
scratch[n++] = x;
}
edges = scratch.slice(0, n);
rows[y] = edges;
}
return edges;
},
};
}
const dark = (image, x, y) => image.data[y * image.width + x] === 1;
const length = (dx, dy) => Math.sqrt(dx * dx + dy * dy);
function distance(a, b) {
return length(a.x - b.x, a.y - b.y);
}
function finderRatioScalars(c0, c1, c2, c3, c4, tolerance) {
if (c0 === 0 || c1 === 0 || c2 === 0 || c3 === 0 || c4 === 0)
return false;
const total = c0 + c1 + c2 + c3 + c4;
if (total < 7)
return false;
const module = total / 7;
const slack = module * tolerance;
return (Math.abs(module - c0) < slack &&
Math.abs(module - c1) < slack &&
Math.abs(3 * module - c2) < 3 * slack &&
Math.abs(module - c3) < slack &&
Math.abs(module - c4) < slack);
}
function crossCheck(image, x, y, dx, dy, maxCount, originalTotal, tolerance = 0.5, work) {
const result = crossRuns(image, x, y, dx, dy, maxCount, originalTotal, tolerance);
if (work)
work.steps += crossSteps;
return result;
}
let crossSteps = 0;
function crossRuns(image, x, y, dx, dy, maxCount, originalTotal, tolerance) {
const { data, width, height } = image;
const inside = (px, py) => px >= 0 && py >= 0 && px < width && py < height;
const step = dy * width + dx;
let back = inside(x, y) ? Math.min(dx ? x : Infinity, dy ? y : Infinity) + 1 : 0;
let ahead = inside(x + dx, y + dy) ? Math.min(dx ? width - 1 - x : Infinity, dy ? height - 1 - y : Infinity) : 0;
let c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0;
const longest = dx && dy ? 32 * (maxCount + 1) : 2 * originalTotal;
let i = y * width + x;
while (back > 0 && data[i] === 1) {
if (++c2 > longest) {
crossSteps = c2;
return NaN;
}
i -= step;
back--;
}
while (back > 0 && data[i] !== 1 && c1 <= maxCount) {
c1++;
i -= step;
back--;
}
if (back === 0 || c1 > maxCount) {
crossSteps = c1 + c2;
return NaN;
}
while (back > 0 && data[i] === 1 && c0 <= maxCount) {
c0++;
i -= step;
back--;
}
if (c0 > maxCount) {
crossSteps = c0 + c1 + c2;
return NaN;
}
i = y * width + x + step;
let forward = 0;
while (ahead > 0 && data[i] === 1) {
if (++c2 > longest) {
crossSteps = c0 + c1 + c2;
return NaN;
}
forward++;
i += step;
ahead--;
}
while (ahead > 0 && data[i] !== 1 && c3 < maxCount) {
c3++;
i += step;
ahead--;
}
if (ahead === 0 || c3 >= maxCount) {
crossSteps = c0 + c1 + c2 + c3;
return NaN;
}
while (ahead > 0 && data[i] === 1 && c4 < maxCount) {
c4++;
i += step;
ahead--;
}
const total = c0 + c1 + c2 + c3 + c4;
crossSteps = total;
if (c4 >= maxCount)
return NaN;
if (dx && !dy && 5 * Math.abs(total - originalTotal) >= 2 * originalTotal)
return NaN;
if (dy && !dx && (total >= 2 * originalTotal || 2 * total <= originalTotal))
return NaN;
if (!finderRatioScalars(c0, c1, c2, c3, c4, tolerance))
return NaN;
const end = 1 + forward + c3 + c4;
return end * (dx + dy > 0 ? 1 : -1) - c4 - c3 - c2 / 2;
}
function findFinders(image, tolerance = 0.5, work, edges = edgesOf(image), minStep = 1) {
const { width, height } = image;
const found = [];
const CELL = 16;
const columns = Math.floor(width / CELL) + 1;
const across = (x) => Math.min(columns - 1, Math.floor(Math.max(0, x) / CELL));
const down = (y) => Math.floor(Math.max(0, y) / CELL);
const cells = new Map();
const file = (i) => {
const key = down(found[i].y) * columns + across(found[i].x);
const cell = cells.get(key);
if (cell)
cell.push(i);
else
cells.set(key, [i]);
return key;
};
const consider = (cx, y, maxCount, total) => {
const dy = crossCheck(image, Math.floor(cx), y, 0, 1, maxCount, total, tolerance, work);
if (Number.isNaN(dy))
return false;
const cy = y + dy;
const dx = crossCheck(image, Math.floor(cx), Math.floor(cy), 1, 0, maxCount, total, tolerance, work);
if (Number.isNaN(dx))
return false;
cx = Math.floor(cx) + dx;
const diagonal = crossCheck(image, Math.floor(cx), Math.floor(cy), 1, 1, maxCount * 2, total, tolerance + 0.25, work);
if (Number.isNaN(diagonal))
return false;
const moduleSize = total / 7;
let match = -1;
for (let r = down(cy - moduleSize); r <= down(cy + moduleSize); r++) {
for (let c = across(cx - moduleSize); c <= across(cx + moduleSize); c++) {
for (const i of cells.get(r * columns + c) ?? NONE) {
if (work)
work.compared++;
const f = found[i];
if ((match < 0 || i < match) &&
Math.abs(cy - f.y) <= moduleSize &&
Math.abs(cx - f.x) <= moduleSize &&
(Math.abs(moduleSize - f.moduleSize) <= 1 || Math.abs(moduleSize - f.moduleSize) <= f.moduleSize * 0.25))
match = i;
}
}
}
if (match >= 0) {
const f = found[match];
const before = down(f.y) * columns + across(f.x);
const n = f.count + 1;
f.x = (f.x * f.count + cx) / n;
f.y = (f.y * f.count + cy) / n;
f.moduleSize = (f.moduleSize * f.count + moduleSize) / n;
f.count = n;
if (down(f.y) * columns + across(f.x) !== before) {
const cell = cells.get(before);
cell.splice(cell.indexOf(match), 1);
file(match);
}
return true;
}
found.push({ x: cx, y: cy, moduleSize, count: 1 });
file(found.length - 1);
return true;
};
const data = image.data;
const skip = Math.max(minStep, Math.min(3, Math.floor(height / 200)));
for (let y = skip - 1; y < height; y += skip) {
const changes = edges.row(y);
let k = (data[y * width] === 1 ? 0 : 1) + 4;
while (k <= changes.length) {
const start = k - 4;
const a = start === 0 ? 0 : changes[start - 1];
const b = changes[start];
const c = changes[start + 1];
const d = changes[start + 2];
const e = changes[start + 3];
const end = k < changes.length ? changes[k] : width;
const c0 = b - a, c1 = c - b, c2 = d - c, c3 = e - d, c4 = end - e;
if (finderRatioScalars(c0, c1, c2, c3, c4, tolerance)) {
k += consider(d - c2 / 2, y, c2, end - a) ? 6 : 2;
}
else
k += 2;
}
}
return found.sort((a, b) => b.count - a.count);
}
function finderTriples(image, finders) {
const pool = finders.slice(0, 12);
const legs = [];
const modulesBetween = (i, j) => {
const key = Math.min(i, j) * 12 + Math.max(i, j);
let n = legs[key];
if (n === undefined) {
n = distance(pool[i], pool[j]) / runModuleSize(image, pool[i], pool[j]);
legs[key] = n;
}
return n;
};
const triples = [];
for (let i = 0; i < pool.length; i++) {
for (let j = i + 1; j < pool.length; j++) {
for (let k = j + 1; k < pool.length; k++) {
const a = pool[i];
const b = pool[j];
const c = pool[k];
const sa = a.moduleSize, sb = b.moduleSize, sc = c.moduleSize;
if (Math.max(sa, sb, sc) > 3 * Math.min(sa, sb, sc))
continue;
const ab = distance(a, b);
const bc = distance(b, c);
const ca = distance(c, a);
let [t, m, n] = [k, i, j];
if (bc >= ab && bc >= ca)
[t, m, n] = [i, j, k];
else if (ca >= ab)
[t, m, n] = [j, k, i];
const topLeft = pool[t];
let p = pool[m];
let q = pool[n];
const ux = p.x - topLeft.x;
const uy = p.y - topLeft.y;
const vx = q.x - topLeft.x;
const vy = q.y - topLeft.y;
const cos = Math.abs(ux * vx + uy * vy) / length(ux, uy) / length(vx, vy);
if (cos > 0.5)
continue;
const one = modulesBetween(t, m);
const other = modulesBetween(t, n);
if (!(Math.min(one, other) >= 10))
continue;
const mismatch = Math.abs(one - other) / Math.max(one, other);
if (mismatch > 0.25)
continue;
if (ux * vy - uy * vx < 0)
[p, q] = [q, p];
triples.push({ score: cos + mismatch - 0.01 * Math.min(a.count + b.count + c.count, 15), triple: [topLeft, p, q] });
}
}
}
return triples.sort((x, y) => x.score - y.score).map((t) => t.triple);
}
function runModuleSize(image, from, to) {
const one = blackWhiteBlack(image, from, to);
const other = blackWhiteBlack(image, to, from);
if (Number.isNaN(one))
return other / 7;
if (Number.isNaN(other))
return one / 7;
return (one + other) / 14;
}
function blackWhiteBlack(image, from, to) {
const run = (sx, sy, tx, ty) => {
const steep = Math.abs(ty - sy) > Math.abs(tx - sx);
if (steep)
[sx, sy, tx, ty] = [sy, sx, ty, tx];
const dx = Math.abs(tx - sx);
const dy = Math.abs(ty - sy);
let error = -dx / 2;
const xstep = sx < tx ? 1 : -1;
const ystep = sy < ty ? 1 : -1;
let state = 0;
let y = sy;
for (let x = sx; x !== tx + xstep; x += xstep) {
const rx = steep ? y : x;
const ry = steep ? x : y;
if (rx < 0 || ry < 0 || rx >= image.width || ry >= image.height)
break;
if ((state === 1) === dark(image, rx, ry)) {
if (state === 2)
return length(x - sx, y - sy);
state++;
}
error += dy;
if (error > 0) {
if (y === ty)
break;
y += ystep;
error -= dx;
}
}
return state === 2 ? length(tx + xstep - sx, ty - sy) : NaN;
};
const sx = Math.floor(from.x);
const sy = Math.floor(from.y);
const forward = run(sx, sy, Math.floor(to.x), Math.floor(to.y));
let ox = sx - (Math.floor(to.x) - sx);
let oy = sy - (Math.floor(to.y) - sy);
let scale = 1;
if (ox < 0)
scale = Math.min(scale, sx / (sx - ox));
else if (ox >= image.width)
scale = Math.min(scale, (image.width - 1 - sx) / (ox - sx));
if (oy < 0)
scale = Math.min(scale, sy / (sy - oy));
else if (oy >= image.height)
scale = Math.min(scale, (image.height - 1 - sy) / (oy - sy));
ox = Math.floor(sx + (ox - sx) * scale);
oy = Math.floor(sy + (oy - sy) * scale);
const backward = run(sx, sy, ox, oy);
if (Number.isNaN(forward) || Number.isNaN(backward))
return NaN;
return forward + backward - 1;
}
let acrossRuns = new Uint8Array(64);
let downRuns = new Uint8Array(64);
let acceptedLast = -1;
function acceptRuns(table, size, slack, longest) {
const limit = Number.isFinite(size + slack) && size + slack >= 0 ? Math.min(Math.ceil(size + slack) + 1, longest) : 0;
if (table.length < limit + 1)
table = new Uint8Array(limit + 1);
let last = -1;
for (let r = 0; r <= limit; r++) {
const ok = Math.abs(r - size) < slack;
table[r] = ok ? 1 : 0;
if (ok)
last = r;
}
acceptedLast = last;
return table;
}
function findAlignments(image, edges, estimate, wide, tall, reach, work) {
const moduleSize = Math.max(wide, tall);
const radius = Math.ceil(reach * moduleSize);
const left = Math.max(0, Math.floor(estimate.x - radius));
const right = Math.min(image.width - 1, Math.ceil(estimate.x + radius));
const top = Math.max(0, Math.floor(estimate.y - radius));
const bottom = Math.min(image.height - 1, Math.ceil(estimate.y + radius));
if (right - left < moduleSize * 3 || bottom - top < moduleSize * 3)
return [];
if (work)
work.scanned += (right - left + 1) * (bottom - top + 1);
const data = image.data;
const width = image.width;
const slack = wide * 0.6;
const slackDown = tall * 0.6;
const longest = Math.max(image.width, image.height) + 2;
const across = acrossRuns = acceptRuns(acrossRuns, wide, slack, longest);
const longestAcross = acceptedLast;
const downward = downRuns = acceptRuns(downRuns, tall, slackDown, longest);
const longestDown = acceptedLast;
const vertical = (x, y) => {
let up = y;
while (up >= top && data[up * width + x] === 1) {
if (y - --up > longestDown)
return NaN;
}
let down = y;
while (down <= bottom && data[down * width + x] === 1) {
if (++down - y > longestDown)
return NaN;
}
const middle = down - up - 1;
if (!(middle <= longestDown && downward[middle] === 1))
return NaN;
let above = 0;
for (let yy = up; yy >= top && data[yy * width + x] !== 1; yy--)
if (++above > longestDown)
return NaN;
if (downward[above] !== 1)
return NaN;
let below = 0;
for (let yy = down; yy <= bottom && data[yy * width + x] !== 1; yy++)
if (++below > longestDown)
return NaN;
if (downward[below] !== 1)
return NaN;
return (up + 1 + down) / 2;
};
const found = [];
const active = [];
let lastAcceptedRow = -1;
for (let y = top; y <= bottom; y++) {
const changes = edges.row(y);
const n = changes.length;
let k = 0;
for (let high = n; k < high;) {
const middle = (k + high) >> 1;
if (changes[middle] <= left)
k = middle + 1;
else
high = middle;
}
let x = left;
if (data[y * width + left] === 1)
x = k < n && changes[k] <= right ? changes[k++] : right + 1; // skip a dark run cut by the window
let start = x;
while (k + 1 < n && changes[k + 1] <= right) {
const darkStart = changes[k];
const darkEnd = changes[k + 1];
const end = k + 2 < n && changes[k + 2] <= right ? changes[k + 2] : right + 1;
const before = darkStart - start;
const middle = darkEnd - darkStart;
const after = end - darkEnd;
if (before <= longestAcross && middle <= longestAcross && after <= longestAcross &&
across[before] === 1 && across[middle] === 1 && across[after] === 1) {
const cx = end - after - middle / 2;
const cy = vertical(Math.floor(cx), y);
if (!Number.isNaN(cy)) {
if (lastAcceptedRow !== y) {
const lower = y - Math.ceil(tall);
let kept = 0;
for (let a = 0; a < active.length; a++) {
const i = active[a];
const fy = found[i].y;
if (!(fy < lower && Math.abs(fy - lower) > moduleSize))
active[kept++] = i;
}
active.length = kept;
lastAcceptedRow = y;
}
let same;
for (const i of active) {
const f = found[i];
if (Math.abs(f.x - cx) <= moduleSize && Math.abs(f.y - cy) <= moduleSize) {
same = f;
break;
}
}
if (same) {
same.x = (same.x * same.count + cx) / (same.count + 1);
same.y = (same.y * same.count + cy) / (same.count + 1);
same.count++;
}
else {
active.push(found.length);
found.push({ x: cx, y: cy, count: 1 });
}
}
}
start = darkEnd;
k += 2;
}
}
const score = (f) => distance(f, estimate) / moduleSize + (f.count >= 2 ? 0 : 3);
return found.sort((p, q) => score(p) - score(q)).map(({ x, y }) => ({ x, y }));
}
function squareToQuad(p0, p1, p2, p3) {
const dx3 = p0.x - p1.x + p2.x - p3.x;
const dy3 = p0.y - p1.y + p2.y - p3.y;
if (dx3 === 0 && dy3 === 0) {
return [p1.x - p0.x, p2.x - p1.x, p0.x, p1.y - p0.y, p2.y - p1.y, p0.y, 0, 0, 1];
}
const dx1 = p1.x - p2.x;
const dx2 = p3.x - p2.x;
const dy1 = p1.y - p2.y;
const dy2 = p3.y - p2.y;
const den = dx1 * dy2 - dx2 * dy1;
const a13 = (dx3 * dy2 - dx2 * dy3) / den;
const a23 = (dx1 * dy3 - dx3 * dy1) / den;
return [
p1.x - p0.x + a13 * p1.x, p3.x - p0.x + a23 * p3.x, p0.x,
p1.y - p0.y + a13 * p1.y, p3.y - p0.y + a23 * p3.y, p0.y,
a13, a23, 1,
];
}
function adjoint(m) {
const [a, b, c, d, e, f, g, h, i] = m;
return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
}
function multiply(m, n) {
const out = [];
for (let r = 0; r < 3; r++) {
for (let c = 0; c < 3; c++)
out.push(m[r * 3] * n[c] + m[r * 3 + 1] * n[3 + c] + m[r * 3 + 2] * n[6 + c]);
}
return out;
}
function quadMatrix(from, to) {
const toPicture = squareToQuad(to[0], to[1], to[2], to[3]);
const fromModules = adjoint(squareToQuad(from[0], from[1], from[2], from[3]));
return multiply(toPicture, fromModules);
}
function projective(m) {
return (x, y) => {
x += 0.5;
y += 0.5;
const w = m[6] * x + m[7] * y + m[8];
return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
};
}
const ALIGNMENT_SCALES = [0.85, 1, 1.15];
const ALIGNMENT_DARK = Uint8Array.from({ length: 25 }, (_, k) => Math.max(Math.abs((k % 5) - 2), Math.abs(Math.floor(k / 5) - 2)) !== 1 ? 1 : 0);
const MAP_OFFSETS = new Float64Array(150);
const FLAT_OFFSETS = new Float64Array(150);
function alignmentOffsets(u, v, out) {
let k = 0;
for (const scale of ALIGNMENT_SCALES) {
for (let j = -2; j <= 2; j++) {
for (let i = -2; i <= 2; i++) {
out[k++] = (i * u.x + j * v.x) * scale;
out[k++] = (i * u.y + j * v.y) * scale;
}
}
}
return out;
}
function alignmentScore(image, centre, offsets, best = 0) {
const { data, width, height } = image;
const { x: cx, y: cy } = centre;
for (let s = 0; s < 3; s++) {
if (best === 25)
break;
let score = 0;
for (let m = 0; m < 25; m++) {
const k = (s * 25 + m) * 2;
const x = Math.floor(cx + offsets[k]);
const y = Math.floor(cy + offsets[k + 1]);
const got = x >= 0 && y >= 0 && x < width && y < height && data[y * width + x] === 1;
if (got === (ALIGNMENT_DARK[m] === 1))
score++;
else if (score + 24 - m <= best)
break;
}
best = Math.max(best, score);
}
return best;
}
function estimateSize(image, triple) {
const [topLeft, topRight, bottomLeft] = triple;
const acrossSize = runModuleSize(image, topLeft, topRight);
const downSize = runModuleSize(image, topLeft, bottomLeft);
if (!((acrossSize + downSize) / 2 >= 1))
return undefined;
return sizeFrom(topLeft, topRight, bottomLeft, acrossSize, downSize);
}
function sizeFrom(topLeft, topRight, bottomLeft, acrossSize, downSize) {
const size = Math.round((distance(topLeft, topRight) / acrossSize + distance(topLeft, bottomLeft) / downSize) / 2) + 7;
switch (size & 3) {
case 0: return size + 1;
case 2: return size - 1;
case 3: return size - 2;
default: return size;
}
}
function locate(image, triple, sizeHint, work, edges = edgesOf(image)) {
return locateImpl(image, triple, sizeHint, work, edges, false);
}
function locateCorners(image, triple, sizeHint, edges = edgesOf(image)) {
return locateImpl(image, triple, sizeHint, undefined, edges, true);
}
function locateImpl(image, triple, sizeHint, work, edges, cornersOnly) {
const [topLeft, topRight, bottomLeft] = triple;
const acrossSize = runModuleSize(image, topLeft, topRight);
const downSize = runModuleSize(image, topLeft, bottomLeft);
const moduleSize = (acrossSize + downSize) / 2;
if (!(moduleSize >= 1))
return [];
const size = sizeHint ?? sizeFrom(topLeft, topRight, bottomLeft, acrossSize, downSize);
if (size < 21 || size > 177)
return [];
const weight = (from, to) => {
const w = Math.sqrt(blackWhiteBlack(image, from, to) / blackWhiteBlack(image, to, from));
return w >= 0.5 && w <= 2 ? w : 1;
};
const wr = weight(topLeft, topRight);
const wd = weight(topLeft, bottomLeft);
const steps = size - 7;
const perspective = (x, y) => {
const a = x / steps;
const b = y / steps;
const w = 1 + a * (wr - 1) + b * (wd - 1);
return {
x: (topLeft.x + a * (wr * topRight.x - topLeft.x) + b * (wd * bottomLeft.x - topLeft.x)) / w,
y: (topLeft.y + a * (wr * topRight.y - topLeft.y) + b * (wd * bottomLeft.y - topLeft.y)) / w,
};
};
const parallelogram = { x: topRight.x - topLeft.x + bottomLeft.x, y: topRight.y - topLeft.y + bottomLeft.y };
const corner = perspective(steps, steps);
const corners = distance(corner, parallelogram) >= 1 ? [parallelogram, corner] : [parallelogram];
let alignments = [];
if (size > 21 && !cornersOnly) {
const guess = perspective(steps - 3, steps - 3);
const k = 1 - 3 / steps;
const flat = { x: topLeft.x + k * (parallelogram.x - topLeft.x), y: topLeft.y + k * (parallelogram.y - topLeft.y) };
const estimates = distance(guess, flat) > moduleSize ? [guess, flat] : [guess];
const u = { x: perspective(steps - 2, steps - 3).x - guess.x, y: perspective(steps - 2, steps - 3).y - guess.y };
const v = { x: perspective(steps - 3, steps - 2).x - guess.x, y: perspective(steps - 3, steps - 2).y - guess.y };
const u0 = { x: (topRight.x - topLeft.x) / steps, y: (topRight.y - topLeft.y) / steps };
const v0 = { x: (bottomLeft.x - topLeft.x) / steps, y: (bottomLeft.y - topLeft.y) / steps };
const det = Math.abs(u.x * v.y - u.y * v.x);
const wide = det / Math.max(Math.abs(u.y), Math.abs(v.y));
const tall = det / Math.max(Math.abs(u.x), Math.abs(v.x));
const near = (p) => Math.min(...estimates.map((e) => distance(p, e)));
const scored = [];
const offsets = alignmentOffsets(u, v, MAP_OFFSETS);
const offsets0 = alignmentOffsets(u0, v0, FLAT_OFFSETS);
for (const reach of [4, 8, 16]) {
for (const estimate of estimates) {
for (const p of findAlignments(image, edges, estimate, wide, tall, reach, work)) {
const radius = moduleSize / 2;
if (scored.some((a) => Math.abs(a.p.x - p.x) <= radius && Math.abs(a.p.y - p.y) <= radius && distance(a.p, p) <= radius))
continue;
const score = alignmentScore(image, p, offsets0, alignmentScore(image, p, offsets, 19));
scored.push({ p, score, away: near(p) });
}
}
if (scored.some((c) => c.score >= 23))
break;
}
alignments = scored
.filter((c) => c.score >= 20)
.sort((a, b) => b.score - a.score || a.away - b.away)
.slice(0, 4)
.map((c) => c.p);
}
const far = size - 3.5;
const map = (alignment, corner) => {
const matrix = quadMatrix([{ x: 3.5, y: 3.5 }, { x: far, y: 3.5 }, alignment ? { x: size - 6.5, y: size - 6.5 } : { x: far, y: far }, { x: 3.5, y: far }], [topLeft, topRight, alignment ?? corner, bottomLeft]);
return { topLeft, topRight, bottomLeft, alignment, size, project: projective(matrix), matrix };
};
return [...alignments.map((a) => map(a, corner)), ...corners.map((c) => map(undefined, c))];
}
return { edgesOf, findFinders, finderTriples, estimateSize, locate, locateCorners };
})();
M.errors = (() => {
class QrCapacityError extends RangeError {
name = 'QrCapacityError';
}
return { QrCapacityError };
})();
M.tables = (() => {
const ALIGNMENT_CENTRES = [
[],
[6, 18],
[6, 22],
[6, 26],
[6, 30],
[6, 34],
[6, 22, 38],
[6, 24, 42],
[6, 26, 46],
[6, 28, 50],
[6, 30, 54],
[6, 32, 58],
[6, 34, 62],
[6, 26, 46, 66],
[6, 26, 48, 70],
[6, 26, 50, 74],
[6, 30, 54, 78],
[6, 30, 56, 82],
[6, 30, 58, 86],
[6, 34, 62, 90],
[6, 28, 50, 72, 94],
[6, 26, 50, 74, 98],
[6, 30, 54, 78, 102],
[6, 28, 54, 80, 106],
[6, 32, 58, 84, 110],
[6, 30, 58, 86, 114],
[6, 34, 62, 90, 118],
[6, 26, 50, 74, 98, 122],
[6, 30, 54, 78, 102, 126],
[6, 26, 52, 78, 104, 130],
[6, 30, 56, 82, 108, 134],
[6, 34, 60, 86, 112, 138],
[6, 30, 58, 86, 114, 142],
[6, 34, 62, 90, 118, 146],
[6, 30, 54, 78, 102, 126, 150],
[6, 24, 50, 76, 102, 128, 154],
[6, 28, 54, 80, 106, 132, 158],
[6, 32, 58, 84, 110, 136, 162],
[6, 26, 54, 82, 110, 138, 166],
[6, 30, 58, 86, 114, 142, 170],
];
const EC_BLOCKS = [
[[7, 1, 19, 0], [10, 1, 16, 0], [13, 1, 13, 0], [17, 1, 9, 0]],
[[10, 1, 34, 0], [16, 1, 28, 0], [22, 1, 22, 0], [28, 1, 16, 0]],
[[15, 1, 55, 0], [26, 1, 44, 0], [18, 2, 17, 0], [22, 2, 13, 0]],
[[20, 1, 80, 0], [18, 2, 32, 0], [26, 2, 24, 0], [16, 4, 9, 0]],
[[26, 1, 108, 0], [24, 2, 43, 0], [18, 2, 15, 2], [22, 2, 11, 2]],
[[18, 2, 68, 0], [16, 4, 27, 0], [24, 4, 19, 0], [28, 4, 15, 0]],
[[20, 2, 78, 0], [18, 4, 31, 0], [18, 2, 14, 4], [26, 4, 13, 1]],
[[24, 2, 97, 0], [22, 2, 38, 2], [22, 4, 18, 2], [26, 4, 14, 2]],
[[30, 2, 116, 0], [22, 3, 36, 2], [20, 4, 16, 4], [24, 4, 12, 4]],
[[18, 2, 68, 2], [26, 4, 43, 1], [24, 6, 19, 2], [28, 6, 15, 2]],
[[20, 4, 81, 0], [30, 1, 50, 4], [28, 4, 22, 4], [24, 3, 12, 8]],
[[24, 2, 92, 2], [22, 6, 36, 2], [26, 4, 20, 6], [28, 7, 14, 4]],
[[26, 4, 107, 0], [22, 8, 37, 1], [24, 8, 20, 4], [22, 12, 11, 4]],
[[30, 3, 115, 1], [24, 4, 40, 5], [20, 11, 16, 5], [24, 11, 12, 5]],
[[22, 5, 87, 1], [24, 5, 41, 5], [30, 5, 24, 7], [24, 11, 12, 7]],
[[24, 5, 98, 1], [28, 7, 45, 3], [24, 15, 19, 2], [30, 3, 15, 13]],
[[28, 1, 107, 5], [28, 10, 46, 1], [28, 1, 22, 15], [28, 2, 14, 17]],
[[30, 5, 120, 1], [26, 9, 43, 4], [28, 17, 22, 1], [28, 2, 14, 19]],
[[28, 3, 113, 4], [26, 3, 44, 11], [26, 17, 21, 4], [26, 9, 13, 16]],
[[28, 3, 107, 5], [26, 3, 41, 13], [30, 15, 24, 5], [28, 15, 15, 10]],
[[28, 4, 116, 4], [26, 17, 42, 0], [28, 17, 22, 6], [30, 19, 16, 6]],
[[28, 2, 111, 7], [28, 17, 46, 0], [30, 7, 24, 16], [24, 34, 13, 0]],
[[30, 4, 121, 5], [28, 4, 47, 14], [30, 11, 24, 14], [30, 16, 15, 14]],
[[30, 6, 117, 4], [28, 6, 45, 14], [30, 11, 24, 16], [30, 30, 16, 2]],
[[26, 8, 106, 4], [28, 8, 47, 13], [30, 7, 24, 22], [30, 22, 15, 13]],
[[28, 10, 114, 2], [28, 19, 46, 4], [28, 28, 22, 6], [30, 33, 16, 4]],
[[30, 8, 122, 4], [28, 22, 45, 3], [30, 8, 23, 26], [30, 12, 15, 28]],
[[30, 3, 117, 10], [28, 3, 45, 23], [30, 4, 24, 31], [30, 11, 15, 31]],
[[30, 7, 116, 7], [28, 21, 45, 7], [30, 1, 23, 37], [30, 19, 15, 26]],
[[30, 5, 115, 10], [28, 19, 47, 10], [30, 15, 24, 25], [30, 23, 15, 25]],
[[30, 13, 115, 3], [28, 2, 46, 29], [30, 42, 24, 1], [30, 23, 15, 28]],
[[30, 17, 115, 0], [28, 10, 46, 23], [30, 10, 24, 35], [30, 19, 15, 35]],
[[30, 17, 115, 1], [28, 14, 46, 21], [30, 29, 24, 19], [30, 11, 15, 46]],
[[30, 13, 115, 6], [28, 14, 46, 23], [30, 44, 24, 7], [30, 59, 16, 1]],
[[30, 12, 121, 7], [28, 12, 47, 26], [30, 39, 24, 14], [30, 22, 15, 41]],
[[30, 6, 121, 14], [28, 6, 47, 34], [30, 46, 24, 10], [30, 2, 15, 64]],
[[30, 17, 122, 4], [28, 29, 46, 14], [30, 49, 24, 10], [30, 24, 15, 46]],
[[30, 4, 122, 18], [28, 13, 46, 32], [30, 48, 24, 14], [30, 42, 15, 32]],
[[30, 20, 117, 4], [28, 40, 47, 7], [30, 43, 24, 22], [30, 10, 15, 67]],
[[30, 19, 118, 6], [28, 18, 47, 31], [30, 34, 24, 34], [30, 20, 15, 61]],
];
return { ALIGNMENT_CENTRES, EC_BLOCKS };
})();
M.encode = (() => {
const { QrCapacityError } = M.errors;
const { ALIGNMENT_CENTRES, EC_BLOCKS } = M.tables;
function isDark(qr, x, y) {
return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < qr.size && y < qr.size &&
qr.modules[y * qr.size + x] === 1;
}
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const EC_ORDER = ['L', 'M', 'Q', 'H'];
const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
const MODES = ['numeric', 'alphanumeric', 'byte'];
const MODE_BITS = { numeric: 1, alphanumeric: 2, byte: 4 };
const COUNT_BITS = {
numeric: [10, 12, 14],
alphanumeric: [9, 11, 13],
byte: [8, 16, 16],
};
const ECI_MODE = 7;
const ECI_UTF8 = 26;
function encode(data, options = {}) {
if (typeof data !== 'string' && !isBytes(data)) {
throw new TypeError(`encode takes a string or a Uint8Array, not ${describe(data)}`);
}
if (options === null)
options = {};
const ecc = options.ecc ?? 'M';
if (!EC_ORDER.includes(ecc))
throw new RangeError(`Unknown error correction level: ${String(ecc)}`);
const mask = options.mask;
if (mask !== undefined && !(Number.isInteger(mask) && mask >= 0 && mask <= 7)) {
throw new RangeError('Mask must be an integer from 0 to 7');
}
const fixedVersion = options.version;
if (fixedVersion !== undefined && !validVersion(fixedVersion)) {
throw new RangeError('Version must be an integer from 1 to 40');
}
const minVersion = options.minVersion ?? 1;
if (!validVersion(minVersion))
throw new RangeError('minVersion must be an integer from 1 to 40');
if (fixedVersion !== undefined && fixedVersion < minVersion)
throw new RangeError('Version is below minVersion');
checkMode(data, options.mode);
if (data.length > maxInput(data, options.mode, ecc, fixedVersion ?? 40)) {
throw new QrCapacityError(fixedVersion === undefined
? `Data does not fit any version at level ${ecc}`
: `Data does not fit version ${fixedVersion} at level ${ecc}`);
}
const single = singlePart(data, options.mode);
const text = single ? undefined : analyse(data);
const plans = [];
const plan = (version) => {
const band = countBand(version);
return (plans[band] ??= text ? optimalParts(text, band) : [single]);
};
const fits = (version) => {
const capacity = dataCodewords(version, ecc) * 8;
if (text && text.floor > capacity)
return false;
return streamLength(plan(version), version, options.eci === true) <= capacity;
};
let version = fixedVersion ?? 0;
if (fixedVersion === undefined) {
for (let v = minVersion; v <= 40 && version === 0; v++)
if (fits(v))
version = v;
if (version === 0)
throw new QrCapacityError(`Data does not fit any version at level ${ecc}`);
}
else if (!fits(version)) {
throw new QrCapacityError(`Data does not fit version ${version} at level ${ecc}`);
}
const parts = plan(version);
const band = countBand(version);
const capacity = dataCodewords(version, ecc) * 8;
const codewords = writeParts(parts, band, capacity / 8, options.eci === true);
const stream = interleave(codewords, version, ecc);
let chosen;
let modules;
if (mask === undefined) {
({ chosen, modules } = selectMask(version, ecc, stream));
}
else {
const grid = new Grid(version);
grid.placeData(stream);
chosen = mask;
modules = grid.render(ecc, mask);
}
const segments = parts.map((p) => ({ mode: p.mode, count: p.data.length }));
const mode = MODES[Math.max(...parts.map((p) => MODES.indexOf(p.mode)))];
return { version, ecc, mask: chosen, mode, segments, size: 17 + 4 * version, modules };
}
function isBytes(value) {
return Object.prototype.toString.call(value) === '[object Uint8Array]';
}
function describe(value) {
if (value === null || value === undefined)
return String(value);
if (Array.isArray(value))
return 'an array';
const name = typeof value === 'object' ? Object.prototype.toString.call(value).slice(8, -1) : typeof value;
return `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
}
function validVersion(v) {
return Number.isInteger(v) && v >= 1 && v <= 40;
}
function countBand(version) {
return version <= 9 ? 0 : version <= 26 ? 1 : 2;
}
function checkMode(data, requested) {
if (requested !== undefined && !MODES.includes(requested))
throw new RangeError(`Unknown mode: ${String(requested)}`);
if (typeof data !== 'string' && requested !== undefined && requested !== 'byte') {
throw new RangeError('Bytes can only be encoded in byte mode');
}
}
function maxInput(data, requested, ecc, highest) {
const available = dataCodewords(highest, ecc) * 8 - 4;
const band = countBand(highest);
const mode = typeof data === 'string' ? requested : 'byte';
if (mode === 'byte')
return Math.floor((available - COUNT_BITS.byte[band]) / 8);
if (mode === 'numeric')
return Math.floor(((available - COUNT_BITS.numeric[band]) * 3) / 10);
if (mode === 'alphanumeric')
return Math.floor(((available - COUNT_BITS.alphanumeric[band]) * 2) / 11);
return Math.floor(((available - Math.min(...MODES.map((m) => COUNT_BITS[m][band]))) * 3) / 10);
}
function singlePart(data, requested) {
if (typeof data !== 'string')
return { mode: 'byte', data };
if (requested === 'numeric') {
if (!/^[0-9]*$/.test(data))
throw new RangeError('Numeric mode takes digits only');
return { mode: requested, data };
}
if (requested === 'alphanumeric') {
for (const c of data)
if (!ALPHANUMERIC.includes(c))
throw new RangeError(`Not in the alphanumeric set: ${c}`);
return { mode: requested, data };
}
if (requested === 'byte' || !/[0-9A-Z $%*+./:-]/.test(data))
return { mode: 'byte', data: utf8(data) };
if (/^[0-9]+$/.test(data))
return { mode: 'numeric', data };
return undefined;
}
function streamLength(parts, version, eci) {
const band = countBand(version);
let total = eci && parts.some((p) => p.mode === 'byte') ? 12 : 0;
for (const { mode, data } of parts) {
const countBits = COUNT_BITS[mode][band];
if (data.length >= 2 ** countBits)
return Infinity;
total += 4 + countBits + dataLength(mode, data.length);
}
return total;
}
function dataLength(mode, n) {
if (mode === 'numeric')
return Math.floor(n / 3) * 10 + [0, 4, 7][n % 3];
if (mode === 'alphanumeric')
return Math.floor(n / 2) * 11 + (n % 2) * 6;
return n * 8;
}
function writeParts(parts, band, capacity, eci) {
const words = new Uint8Array(capacity + 2);
let offset = 0;
function write(value, length) {
const i = offset >>> 3;
const field = value << (24 - (offset & 7) - length);
words[i] |= field >>> 16;
words[i + 1] = field >>> 8;
words[i + 2] = field;
offset += length;
}
if (eci && parts.some(p => p.mode === 'byte'))
write((ECI_MODE << 8) | ECI_UTF8, 12);
for (const { mode, data } of parts) {
write(MODE_BITS[mode], 4);
write(data.length, COUNT_BITS[mode][band]);
if (typeof data !== 'string') {
for (let i = 0; i < data.length; i++)
write(data[i], 8);
}
else if (mode === 'numeric') {
for (let i = 0; i < data.length; i += 3) {
const count = Math.min(data.length - i, 3);
let value = data.charCodeAt(i) - 48;
if (count > 1)
value = value * 10 + data.charCodeAt(i + 1) - 48;
if (count > 2)
value = value * 10 + data.charCodeAt(i + 2) - 48;
write(value, count * 3 + 1);
}
}
else {
for (let i = 0; i < data.length; i += 2) {
const a = ALPHANUMERIC.indexOf(data[i]);
if (i + 1 < data.length)
write(a * 45 + ALPHANUMERIC.indexOf(data[i + 1]), 11);
else
write(a, 6);
}
}
}
for (let i = Math.ceil((offset + 4) / 8), pad = 0xec; i < capacity; i++, pad ^= 0xec ^ 0x11)
words[i] = pad;
return words;
}
function analyse(text) {
const bytes = utf8(text);
const kinds = new Uint8Array(bytes.length);
let sixths = 0;
for (let i = 0; i < bytes.length; i++) {
const c = bytes[i];
const kind = c >= 48 && c <= 57 ? 0 : c < 128 && ALPHANUMERIC.includes(String.fromCharCode(c)) ? 1 : 2;
kinds[i] = kind;
sixths += kind === 0 ? 20 : kind === 1 ? 33 : 48;
}
return { bytes, kinds, floor: sixths / 6 };
}
function optimalParts({ bytes, kinds }, band) {
const bit = 8192;
const numeric = (4 + COUNT_BITS.numeric[band]) * bit + 1;
const alpha = (4 + COUNT_BITS.alphanumeric[band]) * bit + 1;
const byte = (4 + COUNT_BITS.byte[band]) * bit + 1;
const plan = new Uint8Array(bytes.length);
let n0 = 0, n1 = 0, n2 = 0, even = 0, odd = 0, binary = 0;
for (let i = bytes.length - 1; i >= 0; i--) {
const digit = kinds[i] === 0, alnum = kinds[i] !== 2;
const a = digit ? n1 + 4 * bit : Infinity;
const b = digit ? n2 + 3 * bit : Infinity;
const c = digit ? n0 + 3 * bit : Infinity;
const e = alnum ? odd + 6 * bit : Infinity;
const o = alnum ? even + 5 * bit : Infinity;
const d = binary + 8 * bit;
const best = Math.min(a + numeric, e + alpha, d + byte);
const mode = best === a + numeric ? 0 : best === e + alpha ? 1 : 2;
let flags = mode;
if (a <= best)
flags |= 4;
if (b <= best)
flags |= 8;
if (c <= best)
flags |= 16;
if (e < best || (e === best && mode === 2))
flags |= 32;
if (o < best || (o === best && mode === 2))
flags |= 64;
if (d < best)
flags |= 128;
plan[i] = flags;
n0 = Math.min(best, a);
n1 = Math.min(best, b);
n2 = Math.min(best, c);
even = Math.min(best, e);
odd = Math.min(best, o);
binary = Math.min(best, d);
}
const parts = [];
for (let start = 0; start < bytes.length;) {
const m = plan[start] & 3;
let flag = m === 0 ? 8 : m === 1 ? 64 : 128;
let end = start + 1;
while (end < bytes.length && (plan[end] & flag)) {
flag = flag === 16 ? 4 : flag === 64 ? 32 : flag === 128 ? 128 : flag * 2;
end++;
}
const data = bytes.subarray(start, end);
parts.push({ mode: MODES[m], data: m === 2 ? data : String.fromCharCode(...data) });
start = end;
}
return parts;
}
function codePoints(text) {
const out = [];
for (let i = 0; i < text.length; i++) {
let c = text.charCodeAt(i);
if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
const d = text.charCodeAt(i + 1);
if (d >= 0xdc00 && d <= 0xdfff) {
c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
i++;
}
}
out.push(c >= 0xd800 && c <= 0xdfff ? 0xfffd : c);
}
return out;
}
function encodeUtf8(cps) {
const out = [];
for (const c of cps) {
if (c < 0x80)
out.push(c);
else if (c < 0x800)
out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
else if (c < 0x10000)
out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
else
out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
}
return Uint8Array.from(out);
}
function utf8(text) {
return typeof TextEncoder === 'undefined' ? encodeUtf8(codePoints(text)) : new TextEncoder().encode(text);
}
function blocksFor(version, ecc) {
return EC_BLOCKS[version - 1][EC_ORDER.indexOf(ecc)];
}
function dataCodewords(version, ecc) {
const [, g1, d1, g2] = blocksFor(version, ecc);
return g1 * d1 + g2 * (d1 + 1);
}
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
EXP[i] = x;
LOG[x] = i;
x <<= 1;
if (x & 0x100)
x ^= 0x11d;
}
for (let i = 255; i < 512; i++)
EXP[i] = EXP[i - 255];
function gfMul(a, b) {
return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}
function generator(degree) {
let poly = new Uint8Array([1]);
for (let i = 0; i < degree; i++) {
const next = new Uint8Array(poly.length + 1);
for (let j = 0; j < poly.length; j++) {
next[j] ^= poly[j];
next[j + 1] ^= gfMul(poly[j], EXP[i]);
}
poly = next;
}
return poly;
}
const products = [];
function interleave(codewords, version, ecc) {
const [degree, short, width, long] = blocksFor(version, ecc);
let table = products[degree];
if (!table) {
const poly = generator(degree);
table = products[degree] = new Uint32Array(256 * 8);
for (let v = 1; v < 256; v++) {
for (let k = 0; k <= degree; k++)
table[v * 8 + (k >>> 2)] |= gfMul(poly[k], v) << ((k & 3) * 8);
}
}
const blocks = short + long;
const length = width * blocks + long;
const out = new Uint8Array(length + blocks * degree);
const row = new Uint8Array(width + 1 + 32);
const view = new DataView(row.buffer);
const words = Math.ceil((degree + 1) / 4);
for (let b = 0, p = 0; b < blocks; b++) {
const count = width + (b < short ? 0 : 1);
for (let k = 0; k < count; k++) {
row[k] = codewords[p++];
out[k * blocks + b - (k === width ? short : 0)] = row[k];
}
row.fill(0, count);
for (let k = 0; k < count; k++) {
const start = row[k] * 8;
for (let j = 0; j < words; j++) {
const at = k + j * 4;
view.setUint32(at, view.getUint32(at, true) ^ table[start + j], true);
}
}
for (let k = 0; k < degree; k++)
out[length + b + k * blocks] = row[count + k];
}
return out;
}
const FORMAT_COORDS = [
[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
[7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
];
const PLACEMENTS = [];
function placement(version) {
let places = PLACEMENTS[version];
if (places === undefined) {
const grid = new Layout(version);
const size = grid.size;
const found = new Uint16Array(size * size);
let count = 0;
let upward = true;
for (let right = size - 1; right >= 1; right -= 2) {
if (right === 6)
right = 5;
for (let step = 0; step < size; step++) {
const y = upward ? size - 1 - step : step;
for (let i = 0; i < 2; i++) {
const x = right - i;
if (!grid.isReserved(x, y))
found[count++] = (y << 8) | x;
}
}
upward = !upward;
}
places = found.subarray(0, count);
PLACEMENTS[version] = places;
}
return places;
}
class Layout {
size;
base;
reserved;
version;
constructor(version) {
this.version = version;
this.size = 17 + 4 * version;
this.base = new Uint8Array(this.size * this.size);
this.reserved = new Uint8Array(this.size * this.size);
const s = this.size;
this.finder(0, 0);
this.finder(s - 7, 0);
this.finder(0, s - 7);
this.fn(8, s - 8, 1);
const centres = ALIGNMENT_CENTRES[version - 1];
for (const cy of centres) {
for (const cx of centres) {
if (this.reserved[cy * s + cx])
continue;
for (let dy = -2; dy <= 2; dy++) {
for (let dx = -2; dx <= 2; dx++) {
this.fn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
}
}
}
}
for (let i = 8; i < s - 8; i++) {
if (!this.reserved[6 * s + i])
this.fn(i, 6, i % 2 === 0 ? 1 : 0);
if (!this.reserved[i * s + 6])
this.fn(6, i, i % 2 === 0 ? 1 : 0);
}
for (let i = 0; i < 15; i++) {
const [x, y] = FORMAT_COORDS[i];
this.fn(x, y, 0);
if (i < 8)
this.fn(s - 1 - i, 8, 0);
else
this.fn(8, s - 7 + (i - 8), 0);
}
if (version >= 7) {
for (let i = 0; i < 6; i++) {
for (let j = 0; j < 3; j++) {
this.fn(i, s - 11 + j, 0);
this.fn(s - 11 + j, i, 0);
}
}
}
}
isReserved(x, y) {
return this.reserved[y * this.size + x] === 1;
}
fn(x, y, dark) {
this.base[y * this.size + x] = dark;
this.reserved[y * this.size + x] = 1;
}
finder(left, top) {
for (let dy = -1; dy <= 7; dy++) {
for (let dx = -1; dx <= 7; dx++) {
const x = left + dx;
const y = top + dy;
if (x < 0 || y < 0 || x >= this.size || y >= this.size)
continue;
const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
this.fn(x, y, ring !== 2 && ring !== 4 ? 1 : 0);
}
}
}
}
class Grid extends Layout {
placeData(stream) {
const positions = placement(this.version);
const end = Math.min(positions.length, stream.length * 8);
for (let i = 0; i < end; i++) {
const pos = positions[i];
this.base[(pos >>> 8) * this.size + (pos & 255)] = (stream[i >>> 3] >>> (7 - (i & 7))) & 1;
}
}
render(ecc, mask) {
const s = this.size;
const out = this.base.slice();
for (let y = 0; y < s; y++) {
for (let x = 0; x < s; x++) {
if (!this.reserved[y * s + x] && maskBit(mask, x, y))
out[y * s + x] ^= 1;
}
}
const format = formatBits(ecc, mask);
for (let i = 0; i < 15; i++) {
const bit = (format >>> i) & 1;
const [x, y] = FORMAT_COORDS[i];
out[y * s + x] = bit;
if (i < 8)
out[8 * s + (s - 1 - i)] = bit;
else
out[(s - 7 + (i - 8)) * s + 8] = bit;
}
if (this.version >= 7) {
const info = versionBits(this.version);
for (let k = 0; k < 18; k++) {
const bit = (info >>> k) & 1;
const i = Math.floor(k / 3);
const j = k % 3;
out[(s - 11 + j) * s + i] = bit;
out[i * s + (s - 11 + j)] = bit;
}
}
return out;
}
}
function maskBit(mask, x, y) {
switch (mask) {
case 0: return (x + y) % 2 === 0;
case 1: return y % 2 === 0;
case 2: return x % 3 === 0;
case 3: return (x + y) % 3 === 0;
case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
}
}
function formatBits(ecc, mask) {
const data = (EC_FORMAT_BITS[ecc] << 3) | mask;
let rem = data;
for (let i = 0; i < 10; i++)
rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
return ((data << 10) | rem) ^ 0x5412;
}
function versionBits(version) {
let rem = version;
for (let i = 0; i < 12; i++)
rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
return (version << 12) | rem;
}
function put(words, size, x, y, bit) {
words[(x >>> 4) * size * 2 + y] |= bit << (x & 15);
words[(y >>> 4) * size * 2 + size + x] |= bit << (y & 15);
}
function packed(modules, size) {
const words = new Uint32Array(2 * size * (Math.ceil(size / 16) + 1));
for (let y = 0, i = 0; y < size; y++) {
for (let x = 0; x < size; x++)
put(words, size, x, y, modules[i++]);
}
extend(words, size);
return words;
}
function extend(words, size) {
const step = size * 2;
for (let i = 0; i < words.length - step; i++) {
const before = i < step ? 0 : (words[i - step] >>> 16) & 15;
words[i] = before | (words[i] << 4) | (words[i + step] << 20);
}
}
const templates = [];
function selectMask(version, ecc, stream) {
const size = 17 + version * 4;
let table = templates[version % 8];
if (table?.version !== version) {
const layout = new Grid(version);
const masks = [];
for (let m = 0; m < 8; m++)
masks.push(packed(layout.render('M', m), size));
const positions = placement(version);
const targets = new Uint32Array(positions.length);
for (let i = 0; i < positions.length; i++) {
const x = positions[i] & 255, y = positions[i] >>> 8;
const row = (x >>> 4) * size * 2 + y;
const column = (y >>> 4) * size * 2 + x;
targets[i] = row | ((x & 15) << 12) | (column << 16) | ((y & 15) << 28);
}
table = templates[version % 8] = { version, masks, targets };
}
const data = new Uint32Array(table.masks[0].length);
const targets = table.targets;
for (let i = 0; i < stream.length * 8; i++) {
const at = targets[i];
const bit = (stream[i >>> 3] >>> (7 - (i & 7))) & 1;
data[at & 4095] |= bit << ((at >>> 12) & 15);
data[size + ((at >>> 16) & 4095)] |= bit << (at >>> 28);
}
if (ecc !== 'M') {
const delta = formatBits(ecc, 0) ^ formatBits('M', 0);
for (let i = 0; i < 15; i++) {
const bit = (delta >>> i) & 1;
const [x, y] = FORMAT_COORDS[i];
put(data, size, x, y, bit);
put(data, size, i < 8 ? size - 1 - i : 8, i < 8 ? 8 : size - 15 + i, bit);
}
}
extend(data, size);
let best = Infinity, chosen = 0;
for (let m = 0; m < 8; m++) {
const score = packedPenalty(data, table.masks[m], size, best);
if (score < best) {
chosen = m;
best = score;
}
}
const modules = new Uint8Array(size * size);
const mask = table.masks[chosen];
for (let y = 0, i = 0; y < size; y++) {
for (let x = 0; x < size; x += 16) {
const j = (x >>> 4) * size * 2 + y;
const bits = (data[j] ^ mask[j]) >>> 4;
for (let b = 0; b < 16 && x + b < size; b++)
modules[i++] = (bits >>> b) & 1;
}
}
return { chosen, modules };
}
let bitCounts;
function low(n) {
return (1 << Math.min(16, Math.max(0, n))) - 1;
}
function penalty(modules, size, limit = Infinity) {
const words = packed(modules, size);
return packedPenalty(words, new Uint32Array(words.length), size, limit);
}
function packedPenalty(data, mask, size, limit) {
if (!bitCounts) {
bitCounts = new Uint8Array(65536);
for (let i = 1; i < 65536; i++)
bitCounts[i] = 1 + bitCounts[i & (i - 1)];
}
const pop = bitCounts;
let score = 0, dark = 0;
const step = size * 2;
for (let x = 0, base = 0; x < size; x += 16, base += step) {
const remaining = size - x;
const two = low(remaining - 1), five = low(remaining - 4);
const left = low(remaining - 6) & (x === 0 ? ~15 : ~0), right = low(remaining - 10);
const first = x === 0 ? 1 : 0;
let previous = 0;
for (let i = 0; i < step; i++) {
const word = data[base + i] ^ mask[base + i];
const bits = word >>> 4;
const same = ~(bits ^ (bits >>> 1));
const triple = same & (same >>> 1);
const runs = triple & (triple >>> 2) & five;
const starts = runs & (first | ((word >>> 3) ^ bits));
const core = bits & (bits >>> 2) & (bits >>> 3) & (bits >>> 4) & (bits >>> 6) & ~((bits >>> 1) | (bits >>> 5));
const before = word | (word >>> 1), after = bits | (bits >>> 1);
const quiet = (left & ~(before | (before >>> 2))) | (right & ~((after >>> 7) | (after >>> 9)));
score += pop[runs] + 2 * pop[starts] + 40 * pop[core & quiet];
if (i < size) {
dark += pop[bits & 65535];
if (i > 0) {
const changed = previous ^ bits;
score += 3 * pop[same & ~(changed | (changed >>> 1)) & two];
}
previous = bits;
}
}
if (score >= limit)
return score;
}
const total = size * size;
return score + Math.floor(Math.abs(dark * 2 - total) * 10 / total) * 10;
}
return { isDark, ALPHANUMERIC, EC_ORDER, COUNT_BITS, encode, countBand, utf8, blocksFor, EXP, LOG, gfMul, FORMAT_COORDS, placement, Grid, maskBit, formatBits, versionBits, penalty };
})();
M.rs = (() => {
const { EXP, gfMul, LOG } = M.encode;
function gfDiv(a, b) {
if (b === 0)
throw new RangeError('Division by zero in GF(256)');
return a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255];
}
function evaluate(poly, x) {
let y = 0;
for (let i = poly.length - 1; i >= 0; i--)
y = gfMul(y, x) ^ poly[i];
return y;
}
const SYNDROME_ROOTS = 30;
const SYNDROME_MUL = new Uint8Array(SYNDROME_ROOTS * 256);
for (let j = 0; j < SYNDROME_ROOTS; j++) {
for (let a = 1; a < 256; a++)
SYNDROME_MUL[j * 256 + a] = EXP[LOG[a] + j];
}
function correct(block, ecCount) {
const n = block.length;
const syndromes = [];
let clean = true;
let j = 0;
for (; j + 4 <= Math.min(ecCount, SYNDROME_ROOTS); j += 4) {
const row = j * 256;
let a = 0, b = 0, c = 0, d = 0;
for (let i = 0; i < n; i++) {
const value = block[i];
a = SYNDROME_MUL[row + a] ^ value;
b = SYNDROME_MUL[row + 256 + b] ^ value;
c = SYNDROME_MUL[row + 512 + c] ^ value;
d = SYNDROME_MUL[row + 768 + d] ^ value;
}
syndromes.push(a, b, c, d);
if (a | b | c | d)
clean = false;
}
for (; j < ecCount; j++) {
let s = 0;
if (j < SYNDROME_ROOTS) {
const row = j * 256;
for (let i = 0; i < n; i++)
s = SYNDROME_MUL[row + s] ^ block[i];
}
else {
const x = EXP[j];
for (let i = 0; i < n; i++)
s = gfMul(s, x) ^ block[i];
}
syndromes.push(s);
if (s !== 0)
clean = false;
}
if (clean)
return 0;
let locator = [1];
let previous = [1];
let errors = 0;
let shift = 1;
let lastDiscrepancy = 1;
for (let k = 0; k < ecCount; k++) {
let d = syndromes[k];
for (let i = 1; i <= errors; i++)
d ^= gfMul(locator[i] ?? 0, syndromes[k - i]);
if (d === 0) {
shift++;
continue;
}
const factor = gfDiv(d, lastDiscrepancy);
const next = locator.slice();
for (let i = 0; i < previous.length; i++) {
const at = i + shift;
while (next.length <= at)
next.push(0);
next[at] ^= gfMul(factor, previous[i]);
}
if (2 * errors <= k) {
previous = locator;
errors = k + 1 - errors;
lastDiscrepancy = d;
shift = 1;
}
else {
shift++;
}
locator = next;
}
while (locator.length > 1 && locator[locator.length - 1] === 0)
locator.pop();
if (errors * 2 > ecCount || locator.length - 1 !== errors)
return -1;
const powers = [];
for (let p = 0; p < n; p++) {
if (evaluate(locator, EXP[(255 - p) % 255]) === 0)
powers.push(p);
}
if (powers.length !== errors)
return -1;
const omega = new Array(ecCount).fill(0);
for (let i = 0; i < ecCount; i++) {
for (let j = 0; j < locator.length && i + j < ecCount; j++)
omega[i + j] ^= gfMul(syndromes[i], locator[j]);
}
const derivative = [];
for (let i = 1; i < locator.length; i++)
derivative.push(i % 2 === 1 ? locator[i] : 0);
for (const p of powers) {
const x = EXP[p % 255];
const xInverse = EXP[(255 - p) % 255];
const denominator = evaluate(derivative, xInverse);
if (denominator === 0)
return -1;
block[n - 1 - p] ^= gfMul(x, gfDiv(evaluate(omega, xInverse), denominator));
}
return errors;
}
return { correct };
})();
M.text = (() => {
function sequence(bytes, i) {
const b = bytes[i];
if (b < 0x80)
return 1;
const length = b >= 0xc2 && b <= 0xdf ? 2 : b >= 0xe0 && b <= 0xef ? 3 : b >= 0xf0 && b <= 0xf4 ? 4 : 0;
if (length === 0 || i + length > bytes.length)
return 0;
const second = bytes[i + 1];
const low = b === 0xe0 ? 0xa0 : b === 0xf0 ? 0x90 : 0x80;
const high = b === 0xed ? 0x9f : b === 0xf4 ? 0x8f : 0xbf;
if (second < low || second > high)
return 0;
for (let k = 2; k < length; k++)
if ((bytes[i + k] & 0xc0) !== 0x80)
return 0;
return length;
}
function isUtf8(bytes) {
for (let i = 0; i < bytes.length;) {
const n = sequence(bytes, i);
if (n === 0)
return false;
i += n;
}
return true;
}
function fromUtf8(bytes) {
let out = '';
for (let i = 0; i < bytes.length;) {
const n = sequence(bytes, i);
if (n === 0) {
out += '�';
i++;
continue;
}
const b = bytes[i];
let cp = n === 1 ? b : b & (0xff >>> (n + 1));
for (let k = 1; k < n; k++)
cp = (cp << 6) | (bytes[i + k] & 0x3f);
out += String.fromCodePoint(cp);
i += n;
}
return out;
}
const LABELS = {
4: 'iso-8859-2', 5: 'iso-8859-3', 6: 'iso-8859-4', 7: 'iso-8859-5', 8: 'iso-8859-6', 9: 'iso-8859-7',
10: 'iso-8859-8', 11: 'iso-8859-9', 12: 'iso-8859-10', 13: 'iso-8859-11', 15: 'iso-8859-13',
16: 'iso-8859-14', 17: 'iso-8859-15', 18: 'iso-8859-16', 20: 'shift_jis', 21: 'windows-1250',
22: 'windows-1251', 24: 'windows-1256', 25: 'utf-16be', 28: 'big5',
29: 'gb18030', 30: 'euc-kr', 31: 'gb18030', 32: 'gb18030', 33: 'utf-16le',
};
const UNDEFINED = {
13: [0xdb, 0xdc, 0xdd, 0xde, 0xfc, 0xfd, 0xfe, 0xff],
21: [0x81, 0x83, 0x88, 0x90, 0x98],
22: [0x98],
};
const WINDOWS_1252 = [
0x20ac, 0, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017d, 0,
0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0, 0x017e, 0x0178,
];
const decoders = new Map();
function decoderFor(label) {
if (decoders.has(label))
return decoders.get(label);
let found;
try {
const Ctor = globalThis.TextDecoder;
found = Ctor === undefined ? undefined : new Ctor(label, { ignoreBOM: true });
}
catch {
found = undefined; // the platform does not know this label
}
decoders.set(label, found);
return found;
}
const SINGLE_BYTE = new Set([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 21, 22, 24]);
function unread(eci, bytes) {
const ascii = SINGLE_BYTE.has(eci);
let s = '';
for (const b of bytes)
s += ascii && b < 0x80 ? String.fromCharCode(b) : '\ufffd';
return s;
}
function fromEci(eci, bytes) {
if (eci === 27 || eci === 170) {
let s = '';
for (const b of bytes)
s += b < 0x80 ? String.fromCharCode(b) : '\ufffd';
return s;
}
if (eci === 23) {
let s = '';
for (const b of bytes)
s += b < 0x80 || b > 0x9f ? String.fromCharCode(b) : String.fromCharCode(WINDOWS_1252[b - 0x80] || 0xfffd);
return s;
}
const label = LABELS[eci];
if (label === undefined)
return undefined;
const decoder = decoderFor(label);
if (decoder === undefined)
return undefined;
const text = decoder.decode(bytes);
const iso = eci >= 4 && eci <= 18;
const undefinedBytes = UNDEFINED[eci];
if ((!iso && undefinedBytes === undefined) || text.length !== bytes.length)
return text;
let out = '';
for (let i = 0; i < bytes.length; i++) {
const b = bytes[i];
if (iso && b >= 0x80 && b <= 0x9f)
out += String.fromCharCode(b);
else if (undefinedBytes?.includes(b))
out += '\ufffd';
else
out += text[i];
}
return out;
}
function kanjiText(sjis) {
const text = decoderFor('shift_jis')?.decode(Uint8Array.of(sjis >>> 8, sjis & 0xff));
return text === undefined || text.includes('\ufffd') ? '\ufffd' : text;
}
function editionDependent(lead, low) {
if (lead === 0xa6)
return (low >= 0xd9 && low <= 0xdf) || low === 0xec || low === 0xed || low === 0xf3;
return lead === 0xa8 && (low === 0xbc || low === 0xbf);
}
function hanziText(lead, low) {
if (low < 0xa1 || low > 0xfe || lead < 0xa1 || lead > 0xf7 || (lead > 0xa9 && lead < 0xb0))
return undefined;
if (editionDependent(lead, low))
return undefined;
const decoder = decoderFor('gb18030');
if (decoder === undefined)
return '�';
const text = decoder.decode(Uint8Array.of(lead, low));
const cp = text.codePointAt(0);
if (cp === undefined || text.length !== (cp > 0xffff ? 2 : 1) || cp === 0xfffd || (cp >= 0xe000 && cp <= 0xf8ff))
return undefined;
return text;
}
function looksShiftJis(bytes) {
let kana = 0;
let pairs = 0;
let strong = false;
for (let i = 0; i < bytes.length;) {
const b = bytes[i];
if (b < 0x80) {
kana = 0;
pairs = 0;
i++;
}
else if (b >= 0xa1 && b <= 0xdf) {
pairs = 0;
if (++kana >= 3)
strong = true;
i++;
}
else if ((b >= 0x81 && b <= 0x9f) || (b >= 0xe0 && b <= 0xef)) {
const t = bytes[i + 1];
if (t === undefined || t < 0x40 || t === 0x7f || t > 0xfc)
return false;
kana = 0;
if (++pairs >= 3 || b <= 0x9f)
strong = true;
i += 2;
}
else {
return false;
}
}
return strong;
}
return { isUtf8, fromUtf8, unread, fromEci, kanjiText, hanziText, looksShiftJis };
})();
M.symbol = (() => {
const { ALPHANUMERIC, blocksFor, countBand, EC_ORDER, FORMAT_COORDS, formatBits, placement, maskBit, versionBits, } = M.encode;
const { correct } = M.rs;
const { fromEci, fromUtf8, hanziText, isUtf8, kanjiText, looksShiftJis, unread } = M.text;
const FORMATS = EC_ORDER.flatMap((ecc) => [0, 1, 2, 3, 4, 5, 6, 7].map((mask) => ({ bits: formatBits(ecc, mask), ecc, mask })));
const VERSIONS = Array.from({ length: 34 }, (_, i) => ({
bits: versionBits(i + 7),
version: i + 7,
}));
let formatsByWord;
function nearestFormat(first, second = first) {
if (!formatsByWord) {
const table = formatsByWord = new Uint8Array(1 << 15).fill(255);
for (let i = 0; i < FORMATS.length; i++) {
const bits = FORMATS[i].bits;
table[bits] = i;
for (let j = 0; j < 15; j++) {
const one = bits ^ (1 << j);
table[one] = 32 + i;
for (let k = 0; k < j; k++) {
const two = one ^ (1 << k);
table[two] = 64 + i;
for (let l = 0; l < k; l++)
table[two ^ (1 << l)] = 96 + i;
}
}
}
}
const a = formatsByWord[first], b = formatsByWord[second];
const best = (a >>> 5) <= (b >>> 5) ? a : b;
return best === 255 ? undefined : FORMATS[best & 31];
}
function readFormats(read, size) {
let first = 0;
let second = 0;
for (let i = 14; i >= 0; i--) {
const [x, y] = FORMAT_COORDS[i];
first = (first << 1) | (read(x, y) ? 1 : 0);
second = (second << 1) | (read(i < 8 ? size - 1 - i : 8, i < 8 ? 8 : size - 7 + (i - 8)) ? 1 : 0);
}
return [first, second];
}
function singleFormatAgreement(read, size) {
const [first, second] = readFormats(read, size);
const format = nearestFormat(first);
if (!format)
return undefined;
const { bits, ecc, mask } = format;
const distance = Math.max(popcount(bits ^ first), popcount(bits ^ second));
if (distance <= 2)
return { ecc, mask, distance };
return undefined;
}
function popcount(n) {
let c = 0;
for (; n !== 0; n &= n - 1)
c++;
return c;
}
function nearest(table, reads) {
let best;
let distance = 4; // both codes correct up to three bit errors
for (const read of reads) {
for (const entry of table) {
const d = popcount(entry.bits ^ read);
if (d < distance) {
distance = d;
best = entry;
}
}
}
return best;
}
function readVersion(read, size) {
if (size < 45)
return (size - 17) / 4;
let bottomLeft = 0;
let topRight = 0;
for (let k = 17; k >= 0; k--) {
const i = Math.floor(k / 3);
const j = k % 3;
bottomLeft = (bottomLeft << 1) | (read(i, size - 11 + j) ? 1 : 0);
topRight = (topRight << 1) | (read(size - 11 + j, i) ? 1 : 0);
}
return nearest(VERSIONS, [bottomLeft, topRight])?.version;
}
function agreedVersion(read, size) {
if (size < 45)
return undefined;
let bottomLeft = 0;
let topRight = 0;
for (let k = 17; k >= 0; k--) {
const i = Math.floor(k / 3);
const j = k % 3;
bottomLeft = (bottomLeft << 1) | (read(i, size - 11 + j) ? 1 : 0);
topRight = (topRight << 1) | (read(size - 11 + j, i) ? 1 : 0);
}
const first = nearest(VERSIONS, [bottomLeft])?.version;
const second = nearest(VERSIONS, [topRight])?.version;
return first !== undefined && first === second ? first : undefined;
}
function correctable(version, ecc) {
const p = version === 1 ? (ecc === 'L' ? 3 : ecc === 'M' ? 2 : 1) : version === 2 && ecc === 'L' ? 2 : version === 3 && ecc === 'L' ? 1 : 0;
return (blocksFor(version, ecc)[0] - p) >> 1;
}
function readSymbol(read, size) {
if (size < 21 || size > 177 || (size - 17) % 4 !== 0)
return undefined;
const version = readVersion(read, size) ?? (size - 17) / 4;
if (17 + 4 * version !== size)
return undefined;
const [first, second] = readFormats(read, size);
const format = nearestFormat(first, second);
if (format === undefined)
return undefined;
const [ecPerBlock, g1, d1, g2] = blocksFor(version, format.ecc);
const blockCount = g1 + g2;
const dataCount = g1 * d1 + g2 * (d1 + 1);
const places = placement(version);
const word = (index) => {
let value = 0;
const end = Math.min((index + 1) * 8, places.length);
for (let bit = index * 8; bit < end; bit++) {
const x = places[bit] & 255;
const y = places[bit] >> 8;
if (read(x, y) !== maskBit(format.mask, x, y))
value |= 0x80 >>> (bit & 7);
}
return value;
};
const data = new Uint8Array(dataCount);
let corrected = 0;
const limit = correctable(version, format.ecc);
for (let b = 0, offset = 0; b < blockCount; b++) {
const length = b < g1 ? d1 : d1 + 1;
const block = new Uint8Array(length + ecPerBlock);
for (let i = 0; i < d1; i++)
block[i] = word(i * blockCount + b);
if (b >= g1)
block[d1] = word(d1 * blockCount + b - g1);
for (let i = 0; i < ecPerBlock; i++)
block[length + i] = word(dataCount + i * blockCount + b);
const fixed = correct(block, ecPerBlock);
if (fixed < 0 || fixed > limit)
return undefined;
corrected += fixed;
data.set(block.subarray(0, length), offset);
offset += length;
}
if (data.every((word) => word === 0))
return undefined;
const parsed = parse(data, version);
if (parsed === undefined)
return undefined;
return { ...parsed, version, ecc: format.ecc, mask: format.mask, corrected };
}
class Bits {
data;
position = 0;
constructor(data) {
this.data = data;
}
get available() {
return this.data.length * 8 - this.position;
}
read(count) {
if (count > this.available)
throw new RangeError('Ran off the end of the data');
let value = 0;
for (let i = 0; i < count; i++, this.position++) {
value = (value << 1) | ((this.data[this.position >>> 3] >>> (7 - (this.position & 7))) & 1);
}
return value;
}
}
const KANJI_COUNT_BITS = [8, 10, 12];
function applicationIndicator(value) {
if (value <= 99)
return String(value).padStart(2, '0');
if (value >= 165 && value <= 190)
return String.fromCharCode(value - 100);
if (value >= 197 && value <= 222)
return String.fromCharCode(value - 100);
return undefined;
}
function parse(data, version) {
const bits = new Bits(data);
const band = countBand(version);
const runs = [{ eci: undefined, bytes: [] }];
const eci = [];
const out = [];
let structuredAppend;
let fnc1;
const emit = (byte) => {
runs[runs.length - 1].bytes.push(byte);
out.push(byte);
};
try {
while (bits.available >= 4) {
const mode = bits.read(4);
if (mode === 0)
break;
if (mode === 1) {
let count = bits.read([10, 12, 14][band]);
for (; count >= 3; count -= 3) {
const v = bits.read(10);
if (v > 999)
return undefined;
for (const c of String(v).padStart(3, '0'))
emit(c.charCodeAt(0));
}
if (count > 0) {
const v = bits.read(count === 2 ? 7 : 4);
if (v >= (count === 2 ? 100 : 10))
return undefined;
for (const c of String(v).padStart(count, '0'))
emit(c.charCodeAt(0));
}
}
else if (mode === 2) {
let count = bits.read([9, 11, 13][band]);
const segment = [];
for (; count >= 2; count -= 2) {
const v = bits.read(11);
if (v >= 45 * 45)
return undefined;
segment.push(ALPHANUMERIC.charCodeAt(Math.floor(v / 45)), ALPHANUMERIC.charCodeAt(v % 45));
}
if (count === 1) {
const v = bits.read(6);
if (v >= 45)
return undefined;
segment.push(ALPHANUMERIC.charCodeAt(v));
}
for (let i = 0; i < segment.length; i++) {
if (fnc1 !== undefined && segment[i] === 0x25) {
if (segment[i + 1] === 0x25)
i++;
else {
emit(0x1d);
continue;
}
}
emit(segment[i]);
}
}
else if (mode === 4) {
const count = bits.read([8, 16, 16][band]);
for (let i = 0; i < count; i++)
emit(bits.read(8));
}
else if (mode === 8) {
const count = bits.read(KANJI_COUNT_BITS[band]);
for (let i = 0; i < count; i++) {
const v = bits.read(13);
let sjis = (Math.floor(v / 0xc0) << 8) | v % 0xc0;
sjis += sjis < 0x1f00 ? 0x8140 : 0xc140;
out.push(sjis >>> 8, sjis & 0xff);
const current = runs[runs.length - 1].eci;
runs.push({ eci: current, bytes: [], fixed: kanjiText(sjis) }, { eci: current, bytes: [] });
}
}
else if (mode === 13) {
if (bits.read(4) !== 1)
return undefined;
const count = bits.read(KANJI_COUNT_BITS[band]);
for (let i = 0; i < count; i++) {
const v = bits.read(13);
const row = Math.floor(v / 0x60);
const lead = row + (row < 0x0a ? 0xa1 : 0xa6);
const low = (v % 0x60) + 0xa1;
const text = hanziText(lead, low);
if (text === undefined)
return undefined;
out.push(lead, low);
const current = runs[runs.length - 1].eci;
runs.push({ eci: current, bytes: [], fixed: text }, { eci: current, bytes: [] });
}
}
else if (mode === 7) {
const first = bits.read(8);
const value = (first & 0x80) === 0
? first
: (first & 0xc0) === 0x80
? ((first & 0x3f) << 8) | bits.read(8)
: (first & 0xe0) === 0xc0
? ((first & 0x1f) << 16) | bits.read(16)
: -1;
if (value < 0)
return undefined;
eci.push(value);
runs.push({ eci: value, bytes: [] });
}
else if (mode === 3) {
const sequence = bits.read(8);
const parity = bits.read(8);
structuredAppend ??= { index: sequence >>> 4, total: (sequence & 15) + 1, parity };
}
else if (mode === 5) {
fnc1 ??= { position: 'first' };
}
else if (mode === 9) {
const indicator = applicationIndicator(bits.read(8));
if (indicator === undefined)
return undefined;
fnc1 ??= { position: 'second', applicationIndicator: indicator };
}
else {
return undefined;
}
}
}
catch {
return undefined;
}
let text = '';
for (const run of runs)
text += decodeRun(run);
return {
text,
bytes: Uint8Array.from(out),
eci,
...(structuredAppend && { structuredAppend }),
...(fnc1 && { fnc1 }),
};
}
function decodeRun(run) {
if (run.fixed !== undefined)
return run.fixed;
const bytes = Uint8Array.from(run.bytes);
if (run.eci === 3 || run.eci === 1)
return latin1(bytes);
if (run.eci === 26)
return fromUtf8(bytes);
if (run.eci !== undefined && bytes.length > 0)
return fromEci(run.eci, bytes) ?? unread(run.eci, bytes);
if (isUtf8(bytes))
return fromUtf8(bytes);
if (run.eci === undefined && looksShiftJis(bytes)) {
const text = fromEci(20, bytes);
if (text !== undefined && !text.includes('\ufffd'))
return text;
}
return latin1(bytes);
}
function latin1(bytes) {
let s = '';
for (const b of bytes)
s += String.fromCharCode(b);
return s;
}
function curvatureHeader(read, size, allowConflict = false) {
if (size < 45)
return undefined;
let va = 0, vb = 0;
for (let k = 17; k >= 0; k--) {
const i = Math.floor(k / 3), j = k % 3;
va = (va << 1) | +read(i, size - 11 + j);
vb = (vb << 1) | +read(size - 11 + j, i);
}
const version = (size - 17) / 4, expected = versionBits(version);
if (va !== expected && vb !== expected)
return undefined;
const firstVersion = nearest(VERSIONS, [va]), secondVersion = nearest(VERSIONS, [vb]);
if (firstVersion && firstVersion.version !== version || secondVersion && secondVersion.version !== version)
return undefined;
const [a, b] = readFormats(read, size);
const first = nearestFormat(a), second = nearestFormat(b);
if (first && second && first.bits !== second.bits) {
if (!allowConflict)
return undefined;
const firstDistance = popcount(first.bits ^ a), secondDistance = popcount(second.bits ^ b);
const distance = Math.min(firstDistance, secondDistance);
if (distance > 2 || Math.max(firstDistance, secondDistance) !== 3)
return undefined;
const stronger = firstDistance < secondDistance ? first : second;
return { ecc: stronger.ecc, mask: stronger.mask, distance, conflict: true };
}
const format = first ?? second;
if (!format)
return undefined;
return { ecc: format.ecc, mask: format.mask, distance: Math.min(popcount(format.bits ^ a), popcount(format.bits ^ b)) };
}
function versionPeerHeader(read, size) {
if (size < 45 || size > 177 || (size - 17) % 4 !== 0)
return undefined;
let va = 0, vb = 0;
for (let k = 17; k >= 0; k--) {
const i = Math.floor(k / 3), j = k % 3;
va = (va << 1) | +read(i, size - 11 + j);
vb = (vb << 1) | +read(size - 11 + j, i);
}
const version = (size - 17) / 4, expected = versionBits(version);
if (va !== expected && vb !== expected)
return undefined;
const word = va === expected ? vb : va;
const peer = nearest(VERSIONS, [word]);
if (!peer || peer.version === version || popcount(peer.bits ^ word) !== 3)
return undefined;
const [a, b] = readFormats(read, size);
const first = nearestFormat(a), second = nearestFormat(b);
if (!first || !second || first.bits !== second.bits)
return undefined;
return { ecc: first.ecc, mask: first.mask,
distance: Math.min(popcount(first.bits ^ a), popcount(second.bits ^ b)) };
}
return { singleFormatAgreement, readVersion, agreedVersion, correctable, readSymbol, curvatureHeader, versionPeerHeader };
})();
M.refine = (() => {
const { thresholds, thresholdAt } = M.binarise;
const { singleFormatAgreement, readSymbol, readVersion } = M.symbol;
const { ALIGNMENT_CENTRES } = M.tables;
const SECOND_LOOKS = 4;
function agreement(modules, size) {
return agreementRead((x, y) => modules[y * size + x] === 1, size);
}
function agreementRead(read, size) {
let best;
for (const mirrored of [false, true]) {
const at = mirrored ? (x, y) => read(y, x) : read;
const format = singleFormatAgreement(at, size);
if (format && (!best || format.distance < best.distance))
best = { mirrored, ...format };
}
return best;
}
function formatAgrees(read, size, ecc, mask) {
const format = singleFormatAgreement(read, size);
return format?.ecc === ecc && format.mask === mask;
}
function sized(modules, size, mirrored) {
const version = readVersion(mirrored ? (x, y) => modules[x * size + y] === 1 : (x, y) => modules[y * size + x] === 1, size);
return version === undefined || 17 + 4 * version === size;
}
function keep(list, candidate) {
let i = list.length;
while (i > 0 && list[i - 1].distance > candidate.distance)
i--;
if (i >= SECOND_LOOKS)
return;
list.splice(i, 0, candidate);
if (list.length > SECOND_LOOKS)
list.pop();
}
function probeFor(image, t, inverted) {
const { data, width, height } = image;
return (x, y) => {
if (!(x >= 0 && y >= 0 && x < width && y < height))
return -1;
const fx = x - 0.5;
const fy = y - 0.5;
const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
const x1 = Math.min(width - 1, x0 + 1);
const y1 = Math.min(height - 1, y0 + 1);
const ax = Math.max(0, Math.min(1, fx - x0));
const ay = Math.max(0, Math.min(1, fy - y0));
const top = data[y0 * width + x0] * (1 - ax) + data[y0 * width + x1] * ax;
const bottom = data[y1 * width + x0] * (1 - ax) + data[y1 * width + x1] * ax;
const grey = top * (1 - ay) + bottom * ay;
const d = thresholdAt(t, width, height, Math.floor(x), Math.floor(y)) - grey;
return inverted ? -d : d;
};
}
const STEP = 1 / 16;
function walk(size, along, next, probe) {
const measured = new Float64Array(size).fill(NaN);
let prior = 0;
for (let k = 8; k <= size - 9; k++) {
const p = along(k);
const q = next(k);
const ux = q.x - p.x;
const uy = q.y - p.y;
const dark = k % 2 === 0;
const right = (t) => {
const d = probe(p.x + ux * t, p.y + uy * t);
return dark ? d > 0 : d <= 0;
};
let seed = NaN;
for (let s = 0; s <= 12 && Number.isNaN(seed); s++) {
if (s === 0) {
if (right(prior))
seed = prior;
}
else if (right(prior - s * STEP))
seed = prior - s * STEP;
else if (right(prior + s * STEP))
seed = prior + s * STEP;
}
if (Number.isNaN(seed))
continue;
let a = seed;
let b = seed;
while (a - seed > -1.6 && right(a - STEP))
a -= STEP;
while (b - seed < 1.6 && right(b + STEP))
b += STEP;
const width = b - a + STEP;
if (width < 0.4 || width > 1.6)
continue;
measured[k] = (a + b) / 2;
prior = measured[k];
}
const out = new Float64Array(size);
for (let k = 0; k < size; k++) {
if (k < 8 || k > size - 9)
continue;
const near = [];
for (const v of [measured[k - 1], measured[k], measured[k + 1]]) {
if (Number.isNaN(v))
continue;
let i = near.length;
while (i > 0 && near[i - 1] > v)
i--;
near.splice(i, 0, v);
}
out[k] = near.length > 0 ? near[Math.floor(near.length / 2)] : NaN;
}
for (let k = 0; k < size; k++) {
if (!Number.isNaN(out[k]))
continue;
let l = k - 1;
while (l >= 0 && Number.isNaN(out[l]))
l--;
let r = k + 1;
while (r < size && Number.isNaN(out[r]))
r++;
const lv = l >= 0 ? out[l] : 0;
const rv = r < size ? out[r] : 0;
out[k] = l < 0 ? rv : r >= size ? lv : lv + ((rv - lv) * (k - l)) / (r - l);
}
return out;
}
function edge(from, to, darkFrom, probe) {
let previous = 0;
for (let s = 0; s <= 16; s++) {
const t = s / 16;
const d = probe(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
if (darkFrom ? d > 0 : d <= 0) {
previous = d;
continue;
}
if (s === 0)
return undefined;
const f = previous === d ? 0.5 : previous / (previous - d);
return (s - 1) / 16 + Math.max(0, Math.min(1, f)) / 16 - 0.5;
}
return undefined;
}
function line(points) {
const n = points.length / 2;
if (n < 3)
return () => 0;
let sx = 0;
let sy = 0;
let sxx = 0;
let sxy = 0;
for (let i = 0; i < points.length; i += 2) {
const x = points[i];
const y = points[i + 1];
sx += x;
sy += y;
sxx += x * x;
sxy += x * y;
}
const den = n * sxx - sx * sx;
const b = den === 0 ? 0 : (n * sxy - sx * sy) / den;
const a = (sy - b * sx) / n;
return (t) => a + b * t;
}
const REACH = 3;
const QUARTER = 4;
const FOUND = 24;
function mesh(location, probe, work, late = false, collectQuadratic) {
const { size, project } = location;
const version = (size - 17) / 4;
const c = ALIGNMENT_CENTRES[version - 1];
if (c === undefined || c.length < 3)
return undefined;
const n = c.length;
const ox = new Float64Array(n * n);
const oy = new Float64Array(n * n);
const state = new Uint8Array(n * n);
state[0] = state[n - 1] = state[(n - 1) * n] = 1;
const order = [];
for (let r = 0; r < n; r++)
for (let q = 0; q < n; q++)
if (state[r * n + q] === 0)
order.push(r * n + q);
const away = (i) => {
const q = i % n;
const r = (i - q) / n;
return Math.min(q + r, n - 1 - q + r, q + n - 1 - r);
};
order.sort((a, b) => away(a) - away(b) || a - b);
const steps = REACH * QUARTER;
let found = 0;
for (let pass = 0; pass < (late ? 2 : 1); pass++) {
const frozenState = pass === 1 ? state.slice() : state;
const frozenX = pass === 1 ? ox.slice() : ox;
const frozenY = pass === 1 ? oy.slice() : oy;
for (const i of order) {
if (pass === 1 && state[i] !== 3)
continue;
const q = i % n;
const r = (i - q) / n;
let px = 0;
let py = 0;
let k = 0;
for (const [a, b] of [[q - 1, r], [q + 1, r], [q, r - 1], [q, r + 1]]) {
if (a < 0 || b < 0 || a >= n || b >= n || state[b * n + a] === 0)
continue;
px += ox[b * n + a];
py += oy[b * n + a];
k++;
}
if (k > 0) {
px /= k;
py /= k;
}
if (pass === 1) {
let nearestDistance = Infinity;
let secondDistance = Infinity;
for (const [dq, dr] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
const anchors = [];
for (let a = q + dq, b = r + dr; a >= 0 && b >= 0 && a < n && b < n; a += dq, b += dr) {
if (frozenState[b * n + a] === 2)
anchors.push(b * n + a);
if (anchors.length === 2)
break;
}
if (anchors.length !== 2)
continue;
const first = anchors[0], second = anchors[1];
const axis = (j) => c[dq !== 0 ? j % n : Math.floor(j / n)];
const here = c[dq !== 0 ? q : r];
const distance = Math.abs(here - axis(first));
const further = Math.abs(here - axis(second));
if (distance > nearestDistance || (distance === nearestDistance && further >= secondDistance))
continue;
nearestDistance = distance;
secondDistance = further;
const ratio = (here - axis(first)) / (axis(first) - axis(second));
px = frozenX[first] + ratio * (frozenX[first] - frozenX[second]);
py = frozenY[first] + ratio * (frozenY[first] - frozenY[second]);
}
if (nearestDistance === Infinity)
continue;
}
const cx = c[q] + px;
const cy = c[r] + py;
let best = -1;
let sx = 0;
let sy = 0;
let count = 0;
let low = 0;
let high = 0;
let lowY = 0;
let highY = 0;
for (let j = -steps; j <= steps; j++) {
for (let s = -steps; s <= steps; s++) {
const u = s / QUARTER;
const v = j / QUARTER;
let score = 25;
pattern: for (let b = -2; b <= 2; b++) {
for (let a = -2; a <= 2; a++) {
const p = project(cx + u + a, cy + v + b);
if ((probe(p.x, p.y) > 0) !== (Math.max(Math.abs(a), Math.abs(b)) !== 1)) {
score--;
if (score < FOUND && !work)
break pattern;
}
}
}
if (score > best) {
best = score;
sx = sy = count = 0;
low = high = s;
lowY = highY = j;
}
if (score === best) {
sx += s;
sy += j;
count++;
low = Math.min(low, s);
high = Math.max(high, s);
lowY = Math.min(lowY, j);
highY = Math.max(highY, j);
}
}
}
if (work)
work.probed += (2 * steps + 1) * (2 * steps + 1) * 25;
const mx = sx / count;
const my = sy / count;
const spread = Math.max(mx - low, high - mx, my - lowY, highY - my);
if (best >= FOUND && spread <= 3 && Math.abs(mx) <= steps - 1 && Math.abs(my) <= steps - 1) {
ox[i] = px + mx / QUARTER;
oy[i] = py + my / QUARTER;
state[i] = 2;
found++;
}
else {
if (pass === 0) {
ox[i] = px;
oy[i] = py;
}
state[i] = 3;
}
}
}
if (found === 0)
return undefined;
if (work)
work.meshes++;
if (late && n === 3 && found === 6 && collectQuadratic) {
collectQuadratic({ location, x: ox.slice(), y: oy.slice() });
}
const trusted = Uint8Array.from(state, value => value === 2 ? 1 : 0);
const fitCorner = (q, r, finderX, finderY) => {
const i = q === 0 ? 0 : n - 2;
const j = r === 0 ? 0 : n - 2;
const o = j * n + i;
const indices = [o, o + 1, o + n, o + n + 1];
const corner = r * n + q;
if (indices.some(k => k !== corner && state[k] !== 2))
return;
const s = (finderX - c[i]) / (c[i + 1] - c[i]);
const t = (finderY - c[j]) / (c[j + 1] - c[j]);
const weights = [(1 - t) * (1 - s), (1 - t) * s, t * (1 - s), t * s];
let x = 0;
let y = 0;
let coefficient = 0;
for (let k = 0; k < indices.length; k++) {
const index = indices[k];
if (index === corner)
coefficient = weights[k];
else {
x += weights[k] * ox[index];
y += weights[k] * oy[index];
}
}
if (!Number.isFinite(coefficient) || coefficient === 0)
return;
const fittedX = -x / coefficient;
const fittedY = -y / coefficient;
if (!Number.isFinite(fittedX) || !Number.isFinite(fittedY))
return;
ox[corner] = fittedX;
oy[corner] = fittedY;
trusted[corner] = 1;
};
fitCorner(0, 0, 3, 3);
fitCorner(n - 1, 0, size - 4, 3);
fitCorner(0, n - 1, 3, size - 4);
const cell = (z, extend = false) => {
const t = extend ? Math.max(0, Math.min(size - 1, z)) : Math.max(c[0], Math.min(c[n - 1], z));
let i = 0;
while (i < n - 2 && t > c[i + 1])
i++;
return [i, (t - c[i]) / (c[i + 1] - c[i])];
};
const bent = (x, y) => {
let [i, s] = cell(x, true);
let [j, t] = cell(y, true);
let o = j * n + i;
const outside = x < c[0] || x > c[n - 1] || y < c[0] || y > c[n - 1];
if (outside && !(trusted[o] && trusted[o + 1] && trusted[o + n] && trusted[o + n + 1])) {
;
[i, s] = cell(x);
[j, t] = cell(y);
o = j * n + i;
}
const dx = (1 - t) * ((1 - s) * ox[o] + s * ox[o + 1]) + t * ((1 - s) * ox[o + n] + s * ox[o + n + 1]);
const dy = (1 - t) * ((1 - s) * oy[o] + s * oy[o + 1]) + t * ((1 - s) * oy[o + n] + s * oy[o + n + 1]);
return project(x + dx, y + dy);
};
return { ...location, project: bent, matrix: undefined };
}
function secondLook(image, t, candidate, work, strict = false, late = false, collectMesh, collectFinal, collectQuadratic) {
const { inverted, mirrored } = candidate;
const probe = probeFor(image, t, inverted);
const meshed = mesh(candidate.location, probe, work, late, collectQuadratic);
const location = meshed ?? candidate.location;
const { size, project } = location;
const cols = walk(size, (k) => project(k, 6), (k) => project(k + 1, 6), probe);
const rows = walk(size, (k) => project(6, k), (k) => project(6, k + 1), probe);
const centres = [];
for (let y = 0; y < size; y++)
for (let x = 0; x < size; x++)
centres.push(project(x + cols[x], y + rows[y]));
const at = (x, y) => centres[y * size + x];
const grid = new Uint8Array(size * size);
for (let i = 0; i < grid.length; i++)
grid[i] = probe(centres[i].x, centres[i].y) > 0 ? 1 : 0;
const across = [];
const down = [];
for (let i = 0; i < size - 1; i++) {
const pointsAcross = [];
const pointsDown = [];
for (let j = 0; j < size; j++) {
const a = grid[j * size + i];
if (a !== grid[j * size + i + 1]) {
const o = edge(at(i, j), at(i + 1, j), a === 1, probe);
if (o !== undefined)
pointsAcross.push(j, o);
}
const b = grid[i * size + j];
if (b !== grid[(i + 1) * size + j]) {
const o = edge(at(j, i), at(j, i + 1), b === 1, probe);
if (o !== undefined)
pointsDown.push(j, o);
}
}
across.push(line(pointsAcross));
down.push(line(pointsDown));
}
const modules = new Uint8Array(size * size);
for (let y = 0; y < size; y++) {
for (let x = 0; x < size; x++) {
const dx = x === 0 ? across[0](y) : x === size - 1 ? across[size - 2](y) : (across[x - 1](y) + across[x](y)) / 2;
const dy = y === 0 ? down[0](x) : y === size - 1 ? down[size - 2](x) : (down[y - 1](x) + down[y](x)) / 2;
const p = project(x + cols[x] + dx, y + rows[y] + dy);
modules[y * size + x] = probe(p.x, p.y) > 0 ? 1 : 0;
}
}
const read = mirrored ? (x, y) => modules[x * size + y] === 1 : (x, y) => modules[y * size + x] === 1;
const result = readSymbol(read, size);
if (result !== undefined && result.ecc === candidate.ecc && result.mask === candidate.mask &&
(!strict || formatAgrees(read, size, result.ecc, result.mask)))
return result;
if (collectFinal)
collectFinal(modules);
if (meshed && collectMesh) {
const modules = new Uint8Array(size * size);
for (let y = 0; y < size; y++)
for (let x = 0; x < size; x++) {
const p = meshed.project(x, y);
modules[y * size + x] = probe(p.x, p.y) > 0 ? 1 : 0;
}
collectMesh(modules);
}
return undefined;
}
function readQuadraticMesh(image, candidate, mesh) {
const { size, project } = mesh.location;
const c = ALIGNMENT_CENTRES[(size - 17) / 4 - 1];
if (!c || c.length !== 3)
return undefined;
const axis = (z) => c.map((_, i) => {
let weight = 1;
for (let j = 0; j < 3; j++)
if (j !== i)
weight *= (z - c[j]) / (c[i] - c[j]);
return weight;
});
const weights = (x, y) => {
const a = axis(x), b = axis(y);
return b.flatMap(v => a.map(u => u * v));
};
const corners = [0, 2, 6];
const anchors = [weights(3, 3), weights(size - 4, 3), weights(3, size - 4)];
const ox = mesh.x.slice(), oy = mesh.y.slice();
for (const offsets of [ox, oy]) {
const rows = anchors.map(w => {
let rhs = 0;
for (let i = 0; i < 9; i++)
if (!corners.includes(i))
rhs -= w[i] * offsets[i];
return [...corners.map(i => w[i]), rhs];
});
for (let j = 0; j < 3; j++) {
let pivot = j;
for (let i = j + 1; i < 3; i++)
if (Math.abs(rows[i][j]) > Math.abs(rows[pivot][j]))
pivot = i;
[rows[j], rows[pivot]] = [rows[pivot], rows[j]];
const divisor = rows[j][j];
if (!Number.isFinite(divisor) || divisor === 0)
return undefined;
for (let k = 0; k < 4; k++)
rows[j][k] = rows[j][k] / divisor;
for (let i = 0; i < 3; i++) {
if (i === j)
continue;
const factor = rows[i][j];
for (let k = 0; k < 4; k++)
rows[i][k] = rows[i][k] - factor * rows[j][k];
}
}
for (let i = 0; i < 3; i++) {
const value = rows[i][3];
if (!Number.isFinite(value))
return undefined;
offsets[corners[i]] = value;
}
}
const levels = thresholds(image);
const probe = probeFor(image, levels, candidate.inverted);
const modules = new Uint8Array(size * size);
const axes = Array.from({ length: size }, (_, i) => axis(i));
for (let y = 0; y < size; y++)
for (let x = 0; x < size; x++) {
let dx = 0, dy = 0;
for (let j = 0; j < 3; j++)
for (let i = 0; i < 3; i++) {
const weight = axes[x][i] * axes[y][j];
dx += weight * ox[j * 3 + i];
dy += weight * oy[j * 3 + i];
}
const point = project(x + dx, y + dy);
modules[y * size + x] = probe(point.x, point.y) > 0 ? 1 : 0;
}
for (const mirrored of [candidate.mirrored, !candidate.mirrored]) {
const read = mirrored ? (x, y) => modules[x * size + y] === 1 : (x, y) => modules[y * size + x] === 1;
const agreed = singleFormatAgreement(read, size);
if (!agreed)
continue;
const payload = readSymbol(read, size);
if (!payload || payload.ecc !== agreed.ecc || payload.mask !== agreed.mask)
return undefined;
return { payload, mirrored };
}
return undefined;
}
return { SECOND_LOOKS, agreement, agreementRead, formatAgrees, sized, keep, secondLook, readQuadraticMesh };
})();
M.search = (() => {
const { binarise, invertLuminance, shrink, thresholds, toLuminance } = M.binarise;
const { edgesOf, finderTriples, findFinders, locate } = M.locate;
const { agreementRead, formatAgrees, keep, secondLook } = M.refine;
const { readSymbol, readVersion } = M.symbol;
const grey = ({ data, width, height }, part = 1) => { // part 2: the middle, half as wide and high
const w = Math.floor(width / part), h = Math.floor(height / part), x = (width - w) >> 1, y = (height - h) >> 1;
return toLuminance(data.subarray((y * width + x) * 4), w, h, 4, width);
};
const sharpen = ({ data: s, width, height }, r, k) => { // r: how wide the blur is, k: strength in 256ths
const d = new Uint8ClampedArray(s), R = r * width, m = 256 + 4 * k;
for (let y = r; y < height - r; y++) for (let i = y * width + r, end = i + width - 2 * r; i < end; i++) d[i] = (m * s[i] - k * (s[i - r] + s[i + r] + s[i - R] + s[i + R])) >> 8;
return { data: new Uint8Array(d.buffer), width, height };
};
const twice = ({ data: s, width, height }) => { // twice as wide and high
const W = 2 * width, d = new Uint8Array(W * 2 * height);
for (let y = 0; y < 2 * height; y++) {
const a = (y >> 1) * width, b = Math.max(0, Math.min(height - 1, (y >> 1) + (y & 1 ? 1 : -1))) * width;
let p = 3 * s[a] + s[b];
for (let x = 0, o = y * W; x < width; x++) { const c = 3 * s[a + x] + s[b + x], n = x + 1 < width ? 3 * s[a + x + 1] + s[b + x + 1] : c; d[o++] = (3 * c + p + 8) >> 4; d[o++] = (3 * c + n + 8) >> 4; p = c; }
}
return { data: d, width: W, height: 2 * height };
};
function pass(plane, strict) {
const t = thresholds(plane);
if (t.uniform)
return undefined;
let remaining = strict ? 30 : 144;
const binary = binarise(plane, t), edges = edgesOf(binary), candidates = [];
search: for (const tolerance of [0.5, 0.8]) {
for (const triple of finderTriples(binary, findFinders(binary, tolerance, undefined, edges)).slice(0, 2)) {
const first = locate(binary, triple, undefined, undefined, edges);
if (!first.length)
continue;
for (const delta of [0, -4, 4]) {
if (remaining === 0)
break search;
for (const location of delta ? locate(binary, triple, first[0].size + delta, undefined, edges) : first) {
if (remaining === 0)
break search;
remaining--;
const { size, project } = location;
const sample = (x, y) => {
const p = project(x, y);
return p.x >= 0 && p.y >= 0 && p.x < plane.width && p.y < plane.height &&
binary.data[Math.floor(p.y) * plane.width + Math.floor(p.x)] === 1;
};
const header = agreementRead(sample, size);
if (strict && !header)
continue;
const transpose = (x, y) => sample(y, x);
for (const mirrored of [false, true]) {
const at = mirrored ? transpose : sample;
const result = readSymbol(at, size);
if (result && (!strict || formatAgrees(at, size, result.ecc, result.mask)))
return result;
}
if (header) {
const version = readVersion(header.mirrored ? transpose : sample, size);
if (version === undefined || version * 4 + 17 === size)
keep(candidates, { ...header, location, inverted: false });
}
}
}
}
}
for (const candidate of candidates) {
const result = secondLook(plane, t, candidate, undefined, strict);
if (result)
return result;
}
return undefined;
}
const STEPS = [
image => pass(grey(image), false),
image => pass(sharpen(grey(image, 2), 3, 154), false),
image => pass(twice(sharpen(grey(image, 2), 1, 128)), false),
image => pass(invertLuminance(grey(image, 2)), true), // white on black
image => { const half = shrink(grey(image), 2); return pass(half, true) || pass(invertLuminance(half), true); }
];
let turn = 0;
const readQR = image => STEPS[turn++ % STEPS.length](image);
return { readQR };
})();
return M.search.readQR; })();
