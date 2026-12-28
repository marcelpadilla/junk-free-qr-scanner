// The search for a code, one step per camera picture, so every look stays short.
// It takes the place of compact.js in @forgesworn/qr 0.3.22 (MIT) and is derived from it.
import { binarise, invertLuminance, shrink, thresholds, toLuminance } from './binarise.js';
import { edgesOf, finderTriples, findFinders, locate } from './locate.js';
import { agreementRead, formatAgrees, keep, secondLook } from './refine.js';
import { readSymbol, readVersion } from './symbol.js';

const grey = ({ data, width, height }) => toLuminance(data, width, height, 4);
const quarter = ({ data, width, height }, i, j) => { // a window half as wide and high, i and j: 0, 1 or 2 steps from the left and top
    const x = (width * i) >> 2, y = (height * j) >> 2;
    return toLuminance(data.subarray((y * width + x) * 4), width >> 1, height >> 1, 4, width);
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

// strict: a short search that only accepts clear cases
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

// A code can be anywhere, near or far. Sharpening helps with blurred codes, doubling a window with tiny ones: each time another window.
const WINDOWS = [[1, 1], [0, 0], [2, 2], [2, 0], [0, 2], [1, 0], [1, 2], [0, 1], [2, 1]];
let turn = 0, place = 0;
const closer = image => pass(twice(sharpen(quarter(image, ...WINDOWS[place++ % WINDOWS.length]), 1, 128)), false);
const STEPS = [
    image => pass(grey(image), false),
    closer,
    image => pass(sharpen(grey(image), 3, 154), false),
    image => pass(invertLuminance(grey(image)), true), // white on black
    closer,
    image => pass(shrink(grey(image), 2), true)
];
export const readQR = image => STEPS[turn++ % STEPS.length](image);
