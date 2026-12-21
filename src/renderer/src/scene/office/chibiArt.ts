/**
 * The chibi painter: every character in the app, drawn two heads tall.
 *
 * A figure is 48×56: a big round head with large eyes, hair as a back shape
 * plus a fringe and side locks, headwear, and a small body in one outfit. It
 * is drawn from SHAPES, not from pixel grids: each part is a function that
 * says whether a point is inside it, filled in three tones of its colour, and
 * the whole figure gets a dark outline at the end. Only the eyes and the mouth
 * are placed pixel by pixel.
 *
 * Because the parts are shapes, the same code draws the figure at half size
 * (24×28) for the office floor, where a full-size figure would stand taller
 * than a desk: a shape is sampled at whatever pixels there are.
 *
 * Nothing here touches the DOM, so node:test can draw a character too.
 */
import type {
  AnimeBangs, AnimeExtra, AnimeEyes, AnimeHair, AnimeLegs, AnimeMouth, AvatarRecipe, Cloth, RGB, Skin
} from '@shared/avatars';
import { ONE_PIECE, defaultLegs } from '@shared/avatars';

export const CHIBI_W = 48;
export const CHIBI_H = 56;

type Buf = Uint8ClampedArray;
type In = (x: number, y: number) => boolean;
type Tone = number | ((x: number, y: number) => number);

// ─── colour ─────────────────────────────────────────────────────────────────
/** One colour in four tones: lit, plain, shaded, and the deep tone its folds
 *  and its outline are made from. */
interface Ramp { hi: RGB; base: RGB; sh: RGB; deep: RGB; }
const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const mix = (a: RGB, b: RGB, t: number): RGB => [
  clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t)
];
const mul = (a: RGB, k: number): RGB => [clamp(a[0] * k), clamp(a[1] * k), clamp(a[2] * k)];
/** Shadows lean violet and highlights lean warm, which is what keeps flat
 *  colours from reading as grey when they darken. */
function ramp(c: RGB): Ramp {
  return {
    hi: mix(c, [255, 250, 238], 0.42),
    base: c,
    sh: mix(mul(c, 0.78), [78, 62, 138], 0.2),
    deep: mix(mul(c, 0.56), [48, 36, 92], 0.32)
  };
}
const toneOf = (m: Ramp, t: number): RGB => (t <= 0 ? m.hi : t === 1 ? m.base : t === 2 ? m.sh : m.deep);
const lineOf = (m: Ramp): RGB => mix(mul(m.deep, 0.5), [22, 17, 34], 0.55);

export const SKIN_BASE: Record<Skin, RGB> = {
  pale: [255, 236, 222], light: [252, 220, 198], tan: [234, 188, 150], brown: [196, 140, 102], dark: [150, 102, 74],
  deep: [110, 74, 58]
};
function skinRamp(skin: Skin): Ramp {
  const c = SKIN_BASE[skin] ?? SKIN_BASE.light;
  return { hi: mix(c, [255, 248, 240], 0.4), base: c, sh: mix(mul(c, 0.9), [226, 130, 120], 0.3), deep: mix(mul(c, 0.66), [130, 62, 76], 0.34) };
}
const WHITE = ramp([248, 246, 244]);
const GOLD = ramp([250, 208, 84]);
const INK: RGB = [34, 28, 46];

// ─── shapes ─────────────────────────────────────────────────────────────────
const CX = 24;
const sq = (v: number): number => v * v;
/** A triangle wave: 0 at whole numbers, 1 half way between. */
const tri = (t: number): number => { const f = t - Math.floor(t); return 1 - 2 * Math.abs(f - 0.5); };
const ell = (cx: number, cy: number, rx: number, ry: number): In => (x, y) => sq((x - cx) / rx) + sq((y - cy) / ry) <= 1;
const box = (x0: number, y0: number, x1: number, y1: number): In => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
function poly(pts: [number, number][]): In {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}
/** A thick line with round ends. */
function capsule(x0: number, y0: number, x1: number, y1: number, r: number): In {
  const dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1;
  return (x, y) => {
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len));
    return sq(x - (x0 + t * dx)) + sq(y - (y0 + t * dy)) <= r * r;
  };
}
const flip = (f: In): In => (x, y) => f(2 * CX - x, y);
const both = (f: In): In => (x, y) => f(x, y) || f(2 * CX - x, y);
const any = (...fs: In[]): In => (x, y) => fs.some((f) => f(x, y));
const and = (a: In, b: In): In => (x, y) => a(x, y) && b(x, y);

// ─── the canvas ─────────────────────────────────────────────────────────────
class Cv {
  readonly w: number;
  readonly h: number;
  readonly px: Buf;
  /** What each pixel is made of: its shade tones, for rims and the outline. */
  private readonly mat: (Ramp | undefined)[];
  private readonly stamp: Uint16Array;
  private n = 0;
  constructor(readonly s: number) {
    this.w = Math.round(CHIBI_W * s);
    this.h = Math.round(CHIBI_H * s);
    this.px = new Uint8ClampedArray(this.w * this.h * 4);
    this.mat = new Array(this.w * this.h);
    this.stamp = new Uint16Array(this.w * this.h);
  }
  get big(): boolean { return this.s >= 1; }
  private put(i: number, c: RGB, m: Ramp): void {
    const o = i * 4;
    this.px[o] = c[0]; this.px[o + 1] = c[1]; this.px[o + 2] = c[2]; this.px[o + 3] = 255;
    this.mat[i] = m;
  }
  /** Fill a shape. `b` bounds it (in figure space) so only that box is
   *  sampled. `rim` darkens what the shape lies on, one pixel around it: 2 is
   *  a soft shadow, 3 a hard edge, which is how overlapping parts stay apart. */
  fill(b: [number, number, number, number], inside: In, m: Ramp | ((x: number, y: number) => Ramp), tone: Tone = 1, rim = 0): void {
    const s = this.s;
    const x0 = Math.max(0, Math.floor(b[0] * s)), y0 = Math.max(0, Math.floor(b[1] * s));
    const x1 = Math.min(this.w, Math.ceil(b[2] * s)), y1 = Math.min(this.h, Math.ceil(b[3] * s));
    if (this.n >= 65000) { this.stamp.fill(0); this.n = 0; }
    const id = ++this.n;
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
      const x = (px + 0.5) / s, y = (py + 0.5) / s;
      if (!inside(x, y)) continue;
      const mm = typeof m === 'function' ? m(x, y) : m;
      const i = py * this.w + px;
      this.put(i, toneOf(mm, typeof tone === 'number' ? tone : tone(x, y)), mm);
      this.stamp[i] = id;
    }
    if (!rim) return;
    const mine = (px: number, py: number): boolean =>
      px >= 0 && py >= 0 && px < this.w && py < this.h && this.stamp[py * this.w + px] === id;
    for (let py = Math.max(0, y0 - 1); py < Math.min(this.h, y1 + 1); py++) {
      for (let px = Math.max(0, x0 - 1); px < Math.min(this.w, x1 + 1); px++) {
        const i = py * this.w + px;
        const under = this.mat[i];
        if (!under || this.stamp[i] === id) continue;
        if (!(mine(px - 1, py) || mine(px + 1, py) || mine(px, py - 1) || mine(px, py + 1))) continue;
        const c = rim >= 3 ? under.deep : under.sh;
        const o = i * 4;
        this.px[o] = c[0]; this.px[o + 1] = c[1]; this.px[o + 2] = c[2];
      }
    }
  }
  /** One pixel, addressed in this canvas's own grid. */
  dot(px: number, py: number, c: RGB, m: Ramp): void {
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    this.put(py * this.w + px, c, m);
  }
  has(px: number, py: number): boolean {
    return px >= 0 && py >= 0 && px < this.w && py < this.h && this.mat[py * this.w + px] !== undefined;
  }
  /** The dark line around the whole figure, tinted by what it borders. */
  outline(): void {
    const todo: [number, RGB][] = [];
    for (let py = 0; py < this.h; py++) for (let px = 0; px < this.w; px++) {
      const i = py * this.w + px;
      if (this.mat[i]) continue;
      const n = (px > 0 && this.mat[i - 1]) || (px < this.w - 1 && this.mat[i + 1])
        || (py > 0 && this.mat[i - this.w]) || (py < this.h - 1 && this.mat[i + this.w]);
      if (n) todo.push([i, lineOf(n)]);
    }
    for (const [i, c] of todo) {
      const o = i * 4;
      this.px[o] = c[0]; this.px[o + 1] = c[1]; this.px[o + 2] = c[2]; this.px[o + 3] = 255;
    }
  }
}

// ─── the head ───────────────────────────────────────────────────────────────
const faceIn: In = any(ell(CX, 24, 12.4, 10.5), ell(CX, 27.5, 10.6, 8.1));

/** How far down the side locks hang, per hair. */
const SIDE_END: Record<AnimeHair, number> = {
  short: 27.5, messy: 28.5, spiky: 26.5, slick: 23.5, buzz: 21, bob: 34.5, long: 39.5, wavy: 40.5, hime: 33.5,
  twintails: 30.5, ponytail: 30, buns: 30.5, braids: 28, wild: 36
};
const BLUNT: ReadonlySet<AnimeHair> = new Set<AnimeHair>(['hime', 'bob']);
const CLOSE: ReadonlySet<AnimeHair> = new Set<AnimeHair>(['buzz', 'slick']);

function capOf(hair: AnimeHair): In {
  if (hair === 'buzz') return ell(CX, 22.6, 13.1, 11.7);
  if (hair === 'slick') return ell(CX, 20.4, 14.4, 13.6);
  return ell(CX, 21.5, 15, 13);
}

/** The lower edge of the hair over the forehead: hair covers the face above it. */
function fringeY(b: AnimeBangs, hair: AnimeHair, x: number): number {
  if (hair === 'buzz') return 14.4 + sq((x - CX) / 12) * 2.4;
  if (hair === 'slick') return 15.8 + sq((x - CX) / 12) * 2.6 - 1.5 * Math.max(0, 1 - Math.abs(x - 27) / 4);
  const side = Math.max(0, Math.abs(x - CX) - 8.5) * 0.7;
  switch (b) {
    case 'full': return 20.5 + 1.8 * tri((x - 10.8) / 4.4) + side;
    case 'swept': return 18.4 + 0.17 * (x - 12) + 1.8 * tri((x - 9.5) / 5.6) + side * 0.6;
    case 'parted': return Math.min(23.2, 14.4 + Math.abs(x - CX) * 0.98 + 0.9 * tri((x - 12) / 4));
    case 'spiky': return 17.4 + 4.6 * tri((x - 11.5) / 5) + side * 0.5;
    case 'eye': return x < 22.6
      ? 25.6 + 1.8 * tri((x - 11) / 4.2)
      : 18.6 + 0.2 * (x - 22.6) + 1.3 * tri((x - 22.6) / 5) + side * 0.5;
    default: return 14.8 + sq((x - CX) / 12) * 2.6;
  }
}

function lockIn(end: number, blunt: boolean): In {
  const one: In = (x, y) => {
    if (y < 19 || y >= end) return false;
    const t = blunt ? 0 : Math.max(0, y - (end - 5)) / 5;
    return x >= 9.1 + t * 1.6 && x < 13.9 - t * 2.4;
  };
  return both(one);
}

/** Hair that hangs behind the body, per style. Undefined: nothing does. */
function backHair(hair: AnimeHair): In | undefined {
  const half = (hw: (y: number) => number, top: number, bottom: (x: number) => number): In =>
    (x, y) => y >= top && Math.abs(x - CX) < hw(y) && y < bottom(x);
  switch (hair) {
    case 'bob': return (x, y) => y >= 14 && Math.abs((x - CX) / 15.6) ** 3 + Math.abs((y - 24) / 12.6) ** 3 <= 1;
    case 'long': return half((y) => 15 + (y - 20) * 0.13, 16, (x) => 45.4 + 2.6 * tri((x - 5) / 5.2));
    case 'hime': return half(() => 14.8, 16, () => 47.6);
    case 'wavy': return half((y) => 15.6 + 1.5 * Math.sin(y * 0.62) + (y - 20) * 0.1, 16, (x) => 45 + 2.2 * Math.abs(Math.sin(x * 0.6)));
    case 'wild': return (x, y) => {
      const u = (x - CX) / 16.4, v = (y - 23.5) / 15.6;
      const a = Math.atan2(v, u);
      const r = 1 + 0.2 * tri((a / (2 * Math.PI)) * 11 + 0.3);
      return u * u + v * v <= r * r;
    };
    case 'twintails': return both((x, y) => {
      if (y < 15 || y >= 45.5) return false;
      const c = 9 - (y - 16) * 0.1 - 1.3 * Math.sin((y - 16) * 0.24);
      const w = (y < 39 ? 3.7 : 3.7 * (45.5 - y) / 6.5) + 0.5;
      return Math.abs(x - c) < w;
    });
    case 'ponytail': return (x, y) => {
      if (y < 11 || y >= 43) return false;
      const c = 38.6 + 2.4 * Math.sin((y - 11) * 0.13) + (y - 11) * 0.06;
      const w = (y < 36 ? 3.9 : 3.9 * (43 - y) / 7) + 0.5;
      return Math.abs(x - c) < w;
    };
    case 'buns': return both(ell(10.2, 10.6, 4.7, 4.5));
    case 'spiky': case 'messy': {
      const amp = hair === 'spiky' ? 0.24 : 0.12, n = hair === 'spiky' ? 9 : 7;
      return (x, y) => {
        if (y >= 29) return false;
        const u = (x - CX) / 15, v = (y - 21.5) / 13;
        const a = Math.atan2(v, u);
        const r = 1 + amp * tri((a / (2 * Math.PI)) * n + 0.2) + (hair === 'messy' ? 0.07 * tri((a / (2 * Math.PI)) * 17) : 0);
        return u * u + v * v <= r * r;
      };
    }
    default: return undefined;
  }
}
/** Where the second hair colour starts, per style. */
const TIP_Y: Partial<Record<AnimeHair, number>> = {
  long: 40, wavy: 39.5, hime: 42, twintails: 37, ponytail: 35, wild: 33, bob: 32, braids: 39
};

// 6×7 eyes for the full figure and 3×3 for the half-size one. Written for the
// viewer's LEFT eye; the right one is its mirror. K lash, P pupil, C iris,
// L the iris's light lower rim, W a highlight, S the white of the eye.
const EYES: Record<Exclude<AnimeEyes, 'wink'>, { big: string[]; small: string[] }> = {
  round:   { big: ['.KKKK.', 'KKKKKK', 'KWWPPK', 'KWPPPK', 'KCPPCK', '.CCLL.', '..LL..'], small: ['KKK', 'WPC', 'CCL'] },
  sharp:   { big: ['......', 'KKKKK.', 'KKKKKK', '.WPPCK', '.CPPCK', '..LLC.', '......'], small: ['...', 'KKK', 'WPC'] },
  gentle:  { big: ['..KKK.', '.KKKKK', 'KKWPPK', 'KWWPPK', 'KCPPCK', 'KCCLL.', '..LL..'], small: ['.KK', 'KWP', 'CCL'] },
  sparkle: { big: ['.KKKK.', 'KKKKKK', 'KWWPPK', 'KWWPCK', 'KCPCWK', '.CLLC.', '..LL..'], small: ['KKK', 'WPW', 'CLC'] },
  sleepy:  { big: ['......', '......', 'KKKKKK', 'KKKKKK', 'KCPPCK', '.CLLC.', '......'], small: ['...', 'KKK', 'CPC'] },
  happy:   { big: ['......', '......', '..KK..', '.KKKK.', 'KK..KK', 'K....K', '......'], small: ['...', '.K.', 'K.K'] }
};

function drawEyes(cv: Cv, kind: AnimeEyes, eyec: RGB, skin: Ramp): void {
  const pal: Record<string, RGB> = {
    K: mix(mul(eyec, 0.3), INK, 0.62), P: mix(mul(eyec, 0.5), INK, 0.25), C: eyec, L: mix(eyec, [255, 255, 255], 0.5),
    W: [255, 255, 255], S: [250, 248, 252]
  };
  const eye = (which: Exclude<AnimeEyes, 'wink'>, right: boolean): void => {
    const g = cv.big ? EYES[which].big : EYES[which].small;
    const w = g[0].length;
    const ox = cv.big ? (right ? 27 : 15) : (right ? 13 : 8), oy = cv.big ? 23 : 12;
    g.forEach((row, gy) => {
      for (let gx = 0; gx < w; gx++) {
        const ch = row[right ? w - 1 - gx : gx];
        if (ch !== '.') cv.dot(ox + gx, oy + gy, pal[ch], skin);
      }
    });
  };
  eye(kind === 'wink' ? 'round' : kind, false);
  eye(kind === 'wink' ? 'happy' : kind, true);
}

function drawMouth(cv: Cv, kind: AnimeMouth, skin: Ramp, colour: RGB | undefined): void {
  const lip = colour ?? mix(skin.deep, [196, 64, 78], 0.55);
  const dark = mix(lip, INK, 0.5);
  const p = (x: number, y: number, c: RGB = lip): void => cv.dot(x, y, c, skin);
  if (!cv.big) {
    if (kind === 'grin') { p(11, 16, dark); p(12, 16, dark); }
    else if (kind === 'dot') p(12, 16);
    else if (kind === 'cat' || kind === 'fang') { p(11, 16); p(12, 16); if (kind === 'fang') p(12, 16, [255, 255, 255]); }
    else { p(11, 16); p(12, 16); }
    return;
  }
  switch (kind) {
    case 'smile': p(22, 31); p(23, 32); p(24, 32); p(25, 31); break;
    case 'grin':
      for (let x = 21; x <= 26; x++) p(x, 31, dark);
      for (let x = 22; x <= 25; x++) p(x, 32, [238, 124, 132]);
      p(23, 33, dark); p(24, 33, dark);
      break;
    case 'cat': p(21, 31); p(22, 32); p(23, 31); p(24, 31); p(25, 32); p(26, 31); break;
    case 'line': p(22, 31); p(23, 31); p(24, 31); p(25, 31); break;
    case 'dot': p(23, 31, dark); p(24, 31, dark); p(23, 32, dark); p(24, 32, dark); break;
    case 'fang': p(21, 31); p(22, 32); p(23, 32); p(24, 32); p(25, 32); p(26, 31); p(25, 33, [255, 255, 255]); break;
  }
}

// ─── the body ───────────────────────────────────────────────────────────────
const torsoIn = poly([[19.4, 35.4], [28.6, 35.4], [30.1, 38.2], [29.6, 44.6], [18.4, 44.6], [17.9, 38.2]]);
/** A V below the neck, `half` wide at the top and `depth` deep. */
const vNeck = (depth: number, half: number): In =>
  (x, y) => y >= 35.4 && y < 35.4 + depth && torsoIn(x, y) && Math.abs(x - CX) < half * (1 - (y - 35.4) / depth);
const TORSO: [number, number, number, number] = [17, 34, 31, 45];

/** What an outfit's details are drawn with. */
interface Kit { cv: Cv; c1: Ramp; c2: Ramp; tie: Ramp | undefined; skin: Ramp; }
interface Outfit {
  sleeves: 'long' | 'short' | 'none';
  /** A skirt part in the top's own colour: knee length, long, or an open coat. */
  piece?: 'dress' | 'robe' | 'coat';
  socks?: boolean;
  whiteSleeves?: boolean;
  wide?: boolean;
  /** Drawn behind the body and the hair. */
  behind?: (k: Kit) => void;
  detail: (k: Kit) => void;
}
const button = (k: Kit, y: number, m: Ramp = GOLD): void => k.cv.fill([23, y, 25, y + 1.1], box(23, y, 25, y + 1.1), m, 1);
const collarWings = (k: Kit, m: Ramp): void =>
  k.cv.fill(TORSO, both(poly([[20.6, 35.4], [24, 35.4], [22.4, 38]])), m, 0, 2);
const necktie = (k: Kit, to: number): void => {
  if (!k.tie) return;
  k.cv.fill(TORSO, box(23, 36.2, 25, to), k.tie, 1);
  k.cv.fill(TORSO, box(22.5, 35.6, 25.5, 37), k.tie, 2);
};
const bowAt = (k: Kit, y: number, m: Ramp): void => {
  k.cv.fill(TORSO, both(poly([[24, y], [20.6, y - 1.7], [20.6, y + 1.7]])), m, 1, 2);
  k.cv.fill(TORSO, ell(CX, y, 1.1, 1.1), m, 2);
};
const cape = (k: Kit, m: Ramp, spread: number): void =>
  k.cv.fill([8, 35, 40, 52], poly([[17, 36.4], [31, 36.4], [31 + spread, 50.4], [17 - spread, 50.4]]), m, (x) => (tri((x - 9) / 4.6) < 0.2 ? 3 : 2));

const plainNeck = (k: Kit): void => k.cv.fill(TORSO, and(torsoIn, ell(CX, 35.3, 2.7, 1.7)), k.skin, 2);
const OUTFITS: Partial<Record<Cloth, Outfit>> = {
  sailor: {
    sleeves: 'short', socks: true,
    detail: (k) => {
      const v = (y: number): number => 2.8 * (1 - (y - 35.4) / 5);
      const collar: In = (x, y) => torsoIn(x, y) && y < 40 && Math.abs(x - CX) >= v(y);
      k.cv.fill(TORSO, collar, k.c2, 1, 2);
      k.cv.fill(TORSO, (x, y) => collar(x, y) && y >= 38.4 && y < 39.2, WHITE, 1);
      const scarf = k.tie ?? ramp([224, 60, 70]);
      k.cv.fill(TORSO, poly([[22.6, 40.6], [25.4, 40.6], [26.2, 43.8], [24, 42.6], [21.8, 43.8]]), scarf, 2);
      k.cv.fill(TORSO, ell(CX, 40.5, 2, 1.5), scarf, 1);
    }
  },
  gakuran: {
    sleeves: 'long',
    detail: (k) => {
      k.cv.fill(TORSO, box(21.2, 34.6, 26.8, 36.6), k.c1, 2);
      k.cv.fill(TORSO, box(23, 34.6, 25, 36.6), WHITE, 1);
      button(k, 38); button(k, 40.4); button(k, 42.8);
    }
  },
  kimono: {
    sleeves: 'long', piece: 'robe', wide: true,
    detail: (k) => {
      k.cv.fill(TORSO, vNeck(3.4, 2.8), k.skin, 2);
      const band = (x0: number, dir: number, to: number): In =>
        (x, y) => y >= 35.4 && y < to && torsoIn(x, y) && Math.abs(x - (x0 + dir * (y - 35.4) * 0.95)) < 1.05;
      k.cv.fill(TORSO, band(27.6, -1, 39.4), WHITE, 1);
      k.cv.fill(TORSO, band(20.4, 1, 41), WHITE, 1, 2);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41 && y < 43.8, k.c2, 1, 2);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 42 && y < 42.9, k.tie ?? GOLD, 1);
    }
  },
  robe: {
    sleeves: 'long', piece: 'robe', wide: true,
    behind: (k) => cape(k, k.c1, 5.6),
    detail: (k) => {
      k.cv.fill([20, 35, 28, 53], box(23, 36, 25, 52.6), k.c2, 1);
      k.cv.fill(TORSO, and(torsoIn, ell(CX, 36, 4.8, 2)), k.c2, 0, 2);
      k.cv.fill(TORSO, ell(CX, 37.2, 1.3, 1.2), GOLD, 1);
    }
  },
  armor: {
    sleeves: 'long',
    behind: (k) => cape(k, k.c2, 4.2),
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 37 && y < 39.2 && Math.abs(x - CX) < 4.2, k.c1, 0);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 40 && y < 40.9 && Math.abs(x - CX) < 3.4, k.c1, 2);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 42.4 && y < 44.2, k.c2, 1, 2);
      k.cv.fill(TORSO, box(23, 42.4, 25, 44.2), GOLD, 1);
      k.cv.fill([13, 34, 35, 41], both(ell(18, 37.3, 3.3, 2.6)), k.c1, (x, y) => (y < 36.8 ? 0 : 1), 3);
      k.cv.fill(TORSO, box(21.4, 34.8, 26.6, 36.4), k.c1, 2);
    }
  },
  apron: {
    sleeves: 'short', piece: 'dress', socks: true,
    detail: (k) => {
      k.cv.fill(TORSO, both(ell(22.1, 36.2, 1.9, 1.2)), WHITE, 1);
      k.cv.fill([15, 35, 33, 49], (x, y) => y >= 38.2 && y < 47.9 && Math.abs(x - CX) < 3.4 + (y - 38.2) * 0.44, WHITE, (_x, y) => (y >= 47 ? 2 : 1), 2);
      k.cv.fill(TORSO, both(box(21, 35.4, 22.2, 38.4)), WHITE, 1);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41 && y < 42.1 && Math.abs(x - CX) < 4.6, WHITE, 2);
    }
  },
  idol: {
    sleeves: 'none', piece: 'dress', socks: true,
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y < 36.8, k.c2, 1);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41.2 && y < 42.6, k.c2, 1, 2);
      bowAt(k, 38.4, k.tie ?? GOLD);
      k.cv.fill([13, 43, 35, 50], (x, y) => y >= 45.4 && y < 46.5 && Math.abs(x - CX) < 6.1 + (y - 43) * 0.62, k.c2, 1);
    }
  },
  coat: {
    sleeves: 'long', piece: 'coat',
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && Math.abs(x - CX) < 1.7, k.c2, 1, 2);
      const scarf = k.tie ?? k.c2;
      k.cv.fill(TORSO, and(torsoIn, ell(CX, 36.1, 4.6, 2)), scarf, 1, 2);
      k.cv.fill(TORSO, box(25.4, 36.6, 27.6, 41.2), scarf, 2, 2);
      k.cv.fill(TORSO, both(box(20.6, 39, 21.8, 40.2)), GOLD, 1);
      k.cv.fill(TORSO, both(box(20.6, 42, 21.8, 43.2)), GOLD, 1);
    }
  },
  dress: {
    sleeves: 'short', piece: 'dress', socks: true,
    detail: (k) => {
      k.cv.fill(TORSO, both(ell(22.1, 36.2, 1.9, 1.2)), WHITE, 1);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41.4 && y < 42.6, k.c1, 3);
      if (k.tie) bowAt(k, 38, k.tie);
    }
  },
  blouse: {
    sleeves: 'long',
    detail: (k) => { collarWings(k, WHITE); bowAt(k, 38, k.tie ?? ramp(k.c1.deep)); }
  },
  track: {
    sleeves: 'long',
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 38.2 && y < 39.9, k.c2, 1);
      k.cv.fill(TORSO, box(23, 35.4, 25, 44.6), WHITE, 2);
      k.cv.fill(TORSO, box(21.4, 34.8, 26.6, 36.5), k.c2, 1);
    }
  },
  hoodie: {
    sleeves: 'long',
    behind: (k) => k.cv.fill([14, 31, 34, 41], ell(CX, 35.4, 9.2, 4), k.c1, 2),
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41 && y < 43.6 && Math.abs(x - CX) < 3.7, k.c1, 2);
      k.cv.fill(TORSO, both(box(22, 36.2, 23, 39.8)), WHITE, 1);
    }
  },
  tee: {
    sleeves: 'short',
    detail: (k) => { plainNeck(k); k.cv.fill(TORSO, ell(CX, 40, 2, 1.8), k.c2, 1); }
  },
  stripe_tee: {
    sleeves: 'short',
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 37 && Math.floor((y - 37) / 1.6) % 2 === 0, k.c2, 1);
      plainNeck(k);
    }
  },
  sweater: {
    sleeves: 'long',
    detail: (k) => {
      k.cv.fill(TORSO, and(torsoIn, ell(CX, 35.6, 3.4, 1.8)), k.c1, 0);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 43.4, k.c1, 2);
    }
  },
  sweater_v: {
    sleeves: 'long',
    detail: (k) => {
      k.cv.fill(TORSO, vNeck(4.6, 3.2), k.c2, 1, 2);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 43.4, k.c1, 2);
    }
  },
  cardigan: {
    sleeves: 'long',
    detail: (k) => {
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && Math.abs(x - CX) < 2.1, k.c2, 1, 2);
      k.cv.fill(TORSO, vNeck(2.8, 2.1), k.skin, 2);
      k.cv.fill(TORSO, box(26.2, 39.4, 27.3, 40.5), k.c1, 3);
      k.cv.fill(TORSO, box(26.2, 42, 27.3, 43.1), k.c1, 3);
    }
  },
  turtleneck: {
    sleeves: 'long',
    detail: (k) => k.cv.fill(TORSO, box(20.6, 33.6, 27.4, 37), k.c1, (_x, y) => (y < 35.4 ? 0 : 1), 2)
  },
  blazer_tee: {
    sleeves: 'long',
    detail: (k) => { k.cv.fill(TORSO, vNeck(6.6, 3.7), k.c2, 1, 3); button(k, 42.4, ramp(k.c1.deep)); }
  },
  suit: {
    sleeves: 'long',
    detail: (k) => { k.cv.fill(TORSO, vNeck(6.2, 3.6), WHITE, 1, 3); necktie(k, 41.4); button(k, 42.6, ramp(k.c1.deep)); }
  },
  vest: {
    sleeves: 'long', whiteSleeves: true,
    detail: (k) => { k.cv.fill(TORSO, vNeck(5.6, 3.5), WHITE, 1, 3); necktie(k, 40.8); button(k, 41.8); button(k, 43.4); }
  },
  dressshirt: {
    sleeves: 'long',
    detail: (k) => { collarWings(k, k.c1); necktie(k, 42.8); }
  },
  polo: {
    sleeves: 'short',
    detail: (k) => { k.cv.fill(TORSO, box(23, 35.4, 25, 39.4), k.c2, 2); collarWings(k, k.c2); }
  },
  wrap: {
    sleeves: 'short', piece: 'dress',
    detail: (k) => {
      k.cv.fill(TORSO, vNeck(5, 3), k.skin, 1, 2);
      k.cv.fill(TORSO, (x, y) => torsoIn(x, y) && y >= 41.4 && y < 42.8, k.c1, 3);
    }
  },
  cami: { sleeves: 'none', detail: plainNeck },
  boatneck: { sleeves: 'long', detail: (k) => k.cv.fill(TORSO, and(torsoIn, ell(CX, 35.2, 4.2, 1.6)), k.skin, 2) }
};
/** Garments from the original look that the chibi draws as a close relative. */
const SAME_AS: Partial<Record<Cloth, Cloth>> = { shirt_open: 'cardigan', shirt_w: 'blouse', blazer_w: 'blazer_tee' };
const outfitOf = (cloth: Cloth): Outfit => OUTFITS[cloth] ?? OUTFITS[SAME_AS[cloth] ?? 'tee'] ?? OUTFITS.tee!;

const SHOE = ramp([70, 52, 60]);
const skirtIn = (top: number, bottom: number, flare: number, w = 6.1): In =>
  (x, y) => y >= top && y < bottom && Math.abs(x - CX) < w + (y - 43) * flare;
const foldTone = (base: number) => (x: number, y: number): number =>
  (y > 44.4 && tri((x - CX) / 3.3 + 0.25) < 0.2 ? base + 1 : x > 29.5 ? base + 1 : base);

function drawLegs(cv: Cv, legs: AnimeLegs | 'bare' | 'feet', phase: number, skin: Ramp, bottom: Ramp, socks: boolean): void {
  for (const side of [-1, 1]) {
    const lift = (phase === 1 && side < 0) || (phase === 2 && side > 0) ? 1.7 : 0;
    const m = side < 0 ? (f: In): In => f : flip;
    const foot = 52.2 - lift;
    if (legs !== 'feet') {
      if (legs === 'trousers') {
        cv.fill([18, 43, 30, 54], m(box(19, 43.6, 23.5, foot + 0.2)), bottom, (x) => (Math.abs(x - CX) < 1.4 ? 2 : 1));
      } else {
        cv.fill([18, 43, 30, 54], m(box(20.2, 44, 23, foot + 0.2)), (_x, y) => (socks && y >= 49.4 ? WHITE : skin), (x) => (Math.abs(x - CX) < 1.8 ? 2 : 1));
        if (legs === 'shorts') cv.fill([18, 43, 30, 54], m(box(19, 43.6, 23.6, 47.6)), bottom, (_x, y) => (y >= 46.7 ? 2 : 1), 2);
      }
    }
    cv.fill([17, 49, 31, 56], m(any(box(19.4, foot, 23.4, foot + 2.7), ell(20.8, foot + 1.5, 1.9, 1.3))), SHOE, (_x, y) => (y < foot + 0.9 ? 0 : 1), 2);
  }
}

function drawBody(cv: Cv, r: AvatarRecipe, phase: number, back: boolean, skin: Ramp, kit: Kit): void {
  const o = outfitOf(r.cloth);
  const legs: AnimeLegs = r.legs ?? defaultLegs(r.cloth);
  const onePiece = ONE_PIECE.has(r.cloth) || o.piece === 'dress' || o.piece === 'robe';
  const bottom = ramp(r.pants ?? (r.cloth === 'sailor' ? r.c2 ?? [48, 62, 112]
    : r.cloth === 'armor' ? mul(r.c1, 0.72)
      : legs === 'skirt' ? mix(r.c1, [52, 56, 96], 0.62) : [52, 56, 84]));

  // legs first: everything else hangs over them
  if (o.piece === 'robe') drawLegs(cv, 'feet', phase, skin, bottom, false);
  else if (onePiece || legs === 'skirt') drawLegs(cv, 'bare', phase, skin, bottom, !!o.socks || legs === 'skirt');
  else drawLegs(cv, legs, phase, skin, bottom, false);

  // the skirt part
  if (o.piece === 'robe') cv.fill([12, 42, 36, 54], skirtIn(42.6, 52.8, 0.42, 6), kit.c1, foldTone(1), 2);
  else if (o.piece === 'dress') {
    cv.fill([12, 42, 36, 51], skirtIn(42.6, 49.4, 0.62), kit.c1, foldTone(1), 2);
    cv.fill([12, 47, 36, 51], skirtIn(48.4, 49.4, 0.62), WHITE, 1);
  } else if (!onePiece && legs === 'skirt') {
    cv.fill([12, 42, 36, 50], skirtIn(43, 48.8, 0.6), bottom, foldTone(1), 2);
    if (r.cloth === 'sailor') cv.fill([12, 46, 36, 50], skirtIn(47.2, 48, 0.6), WHITE, 1);
  }
  if (o.piece === 'coat') {
    const tails: In = (x, y) => y >= 43 && y < 50.6 && Math.abs(x - CX) < 6.3 + (y - 43) * 0.32 && (back || Math.abs(x - CX) > 0.9 + (y - 43) * 0.12);
    cv.fill([14, 42, 34, 52], tails, kit.c1, foldTone(1), 2);
  }

  // torso, then the arms over it
  cv.fill(TORSO, torsoIn, kit.c1, (x, y) => (y < 36.5 ? 2 : x > 28 ? 2 : 1), 2);
  if (!back) o.detail(kit);
  const sleeve = o.whiteSleeves ? WHITE : kit.c1;
  const rad = o.wide ? 2.4 : 1.8;
  const swing = (side: number): number => (phase === 1 ? side * 0.7 : phase === 2 ? -side * 0.7 : 0);
  for (const side of [-1, 1]) {
    const m = side < 0 ? (f: In): In => f : flip;
    const dy = swing(side);
    const arm = m(capsule(17.6, 38, 16.2, 43.9 + dy, rad));
    const armMat = (_x: number, y: number): Ramp =>
      (o.sleeves === 'none' || (o.sleeves === 'short' && y >= 40.8) ? skin : sleeve);
    cv.fill([11, 35, 37, 49], arm, armMat, (x) => (Math.abs(x - CX) < 7.2 ? 2 : 1), 3);
    if (o.wide) cv.fill([11, 38, 37, 49], m(ell(15.7, 44.4 + dy, 2.7, 2.5)), sleeve, 2, 2);
    cv.fill([11, 40, 37, 49], m(ell(16, 45.4 + dy + (o.wide ? 1.6 : 0), 1.7, 1.5)), skin, 1, 2);
  }
}

// ─── headwear and hair ornaments ────────────────────────────────────────────
const TOP: [number, number, number, number] = [0, 0, 48, 30];
/** Headwear that sits behind the hair. */
function drawExtraBehind(cv: Cv, extra: AnimeExtra | undefined, m: Ramp): void {
  if (extra !== 'bow') return;
  cv.fill(TOP, both(poly([[23, 9.5], [12.4, 2.6], [10, 12.2]])), m, (x, y) => (Math.abs(x - CX) < 6 && y > 6 ? 2 : y < 6 ? 0 : 1));
  cv.fill(TOP, both(poly([[20.5, 9], [14.6, 6.6], [14.2, 9.6]])), m, 3);
}
function drawExtra(cv: Cv, extra: AnimeExtra | undefined, m: Ramp, hair: Ramp, cap: In): void {
  const f = (inside: In, mat: Ramp = m, tone: Tone = 1, rim = 3): void => cv.fill(TOP, inside, mat, tone, rim);
  switch (extra) {
    case 'ahoge':
      f(any(capsule(24, 9.6, 25.6, 5.6, 1.1), capsule(25.6, 5.6, 28.4, 4.4, 1.1), capsule(28.4, 4.4, 30, 6.2, 1)), hair, 1, 0);
      break;
    case 'ribbon':
      f(any(poly([[33, 11.6], [28.2, 8.4], [28.2, 14.4]]), poly([[33, 11.6], [37.8, 8.4], [37.8, 14.4]])), m, (x) => (Math.abs(x - 33) < 2.4 ? 2 : 1));
      f(ell(33, 11.6, 1.5, 1.5), m, 0, 0);
      break;
    case 'bow':
      f(ell(CX, 8.8, 2.6, 2.3), m, 1);
      break;
    case 'catears':
      f(both(poly([[10.6, 15], [12.8, 4.4], [20, 10]])), hair, 1, 0);
      f(both(poly([[12.8, 12.4], [13.8, 7.2], [17.6, 10.2]])), m, 1, 0);
      break;
    case 'headband':
      f((x, y) => cap(x, y) && Math.abs(y - (10.6 + sq((x - CX) / 15) * 9.4)) < 1.15, m, (_x, y) => (y < 11.4 ? 0 : 1), 2);
      break;
    case 'clip':
      f(box(13.6, 16.8, 18.4, 17.9)); f(box(13.6, 18.9, 18.4, 20), m, 1);
      break;
    case 'flower':
      f(any(ell(34.4, 11.6, 1.9, 1.9), ell(34.4, 15.6, 1.9, 1.9), ell(32.4, 13.6, 1.9, 1.9), ell(36.4, 13.6, 1.9, 1.9)), m, (x, y) => (y < 13.2 && x < 35 ? 0 : 1));
      f(ell(34.4, 13.6, 1.3, 1.3), GOLD, 1, 0);
      break;
    case 'crown':
      f(poly([[18.4, 10], [18.4, 4.6], [21.2, 7.4], [24, 3.4], [26.8, 7.4], [29.6, 4.6], [29.6, 10]]), m, (_x, y) => (y > 8.2 ? 2 : y < 6 ? 0 : 1));
      f(box(23, 7.6, 25, 9), ramp([224, 60, 70]), 1, 0);
      break;
    case 'witchhat':
      f(poly([[14.4, 12], [19.6, 5], [25.6, 2], [31.6, 2.6], [29, 4.2], [31.4, 7.4], [33.6, 12]]), m, (x, y) => (x > 27 ? 2 : x < 20 && y < 9 ? 0 : 1));
      f(ell(CX, 12.2, 19.6, 3.5), m, (x, y) => (y > 13.4 ? 2 : x < 14 ? 0 : 1));
      f((x, y) => y >= 8.6 && y < 10.6 && x > 15.8 && x < 32.6 && poly([[14.4, 12], [19.6, 5], [31.4, 7.4], [33.6, 12]])(x, y), GOLD, 1, 0);
      break;
    case 'tophat':
      f(poly([[17.4, 10.4], [18.2, 2], [29.8, 2], [30.6, 10.4]]), m, (x) => (x > 27 ? 2 : x < 20.5 ? 0 : 1));
      f(ell(CX, 10.6, 9.8, 2), m, (_x, y) => (y > 11 ? 2 : 1));
      f(box(17.8, 6.8, 30.2, 8.8), WHITE, (x) => (x > 27 ? 2 : 1), 0);
      break;
    case 'beret':
      f(box(21.4, 3.6, 22.8, 5.6), m, 2, 0);
      f(ell(22.6, 10, 12.8, 5.2), m, (x, y) => (y > 12.6 ? 2 : x < 20 && y < 8.6 ? 0 : 1));
      break;
    case 'cap':
      f((x, y) => y < 14.8 && ell(CX, 13.6, 14.8, 8.8)(x, y), m, (x, y) => (x > 31 ? 2 : y < 8.4 && x < 24 ? 0 : 1));
      f((x, y) => y >= 14 && ell(CX, 15.2, 11.8, 2.7)(x, y), m, 2);
      f(box(23, 8.8, 25, 11.4), WHITE, 1, 0);
      break;
    case 'headphones':
      f((x, y) => y < 21 && Math.abs(Math.sqrt(sq((x - CX) / 15.8) + sq((y - 21.4) / 13.9)) - 1) < 0.075, ramp([58, 54, 74]), 1, 2);
      f(both(ell(9.4, 24.4, 2.8, 4.4)), m, (x, y) => (y < 22.6 ? 0 : Math.abs(x - CX) < 13.6 ? 2 : 1));
      break;
    case 'horns':
      f(both(poly([[14.6, 13], [10.4, 4.2], [18.2, 10.2]])), m, (x, y) => (y < 7.4 ? 0 : Math.abs(x - CX) < 7.6 ? 2 : 1));
      break;
    case 'halo':
      f((x, y) => Math.abs(Math.sqrt(sq((x - CX) / 8.8) + sq((y - 5.2) / 2.3)) - 1) < (cv.big ? 0.27 : 0.42), m, (_x, y) => (y < 4.8 ? 0 : 1), 0);
      break;
    default: break;
  }
}

// ─── the whole figure ───────────────────────────────────────────────────────
function draw(cv: Cv, r: AvatarRecipe, phase: number, back: boolean): void {
  const hair = r.ahair ?? 'short', bangs = r.bangs ?? 'swept';
  const skin = skinRamp(r.skin);
  const hairM = ramp(r.hairc), tipM = r.tips ? ramp(r.tips) : hairM;
  const acc = ramp(r.extrac ?? [224, 60, 70]);
  const kit: Kit = { cv, c1: ramp(r.c1), c2: ramp(r.c2 ?? [246, 244, 240]), tie: r.tie ? ramp(r.tie) : undefined, skin };
  const o = outfitOf(r.cloth);
  const cap = capOf(hair);
  const end = SIDE_END[hair];
  const tipY = TIP_Y[hair];
  const hairAt = (x: number, y: number): Ramp => (tipY !== undefined && y + 1.4 * tri(x / 3) > tipY ? tipM : hairM);
  const behind = backHair(hair);
  const strandTone = (base: number) => (x: number, y: number): number =>
    (cv.big && y > 21 && tri((x - CX) / 6.4 + 0.5) < 0.16 ? Math.min(3, base + 1) : base);
  const drawBehind = (): void => {
    if (!behind) return;
    cv.fill([0, 2, 48, 50], behind, hairAt, hair === 'buns' ? (x, y) => (y < 9 && Math.abs(x - CX) > 13 ? 0 : 1)
      : (x, y) => (!back && y > 30 && y < 39 && Math.abs(x - CX) < 13.5 ? 2 : strandTone(1)(x, y)), back ? 3 : 0);
  };
  const ties = (): void => {
    if (hair === 'twintails') cv.fill([2, 13, 46, 21], both(box(5.6, 15.6, 12.2, 18.2)), acc, 1, 2);
    if (hair === 'ponytail') cv.fill([30, 9, 46, 18], box(35.6, 11.6, 41.4, 14.2), acc, 1, 2);
    if (hair === 'buns') cv.fill([2, 10, 46, 18], both(box(7.6, 13.6, 12.6, 15.2)), acc, 1, 2);
  };

  if (back) {
    drawExtraBehind(cv, r.extra, acc);
    drawBody(cv, r, phase, true, skin, kit);
    o.behind?.(kit);
    // the head from behind: skin at the nape, then hair over all of it
    cv.fill([10, 11, 38, 37], faceIn, skin, 2, 3);
    const backCap = CLOSE.has(hair) ? and(cap, (_x, y) => y < 30) : ell(CX, 22.4, 15, 13.9);
    cv.fill([6, 6, 42, 38], backCap, hairM, (x, y) => {
      const u = (x - CX) / 15, v = (y - 21.5) / 13, d = u * u + v * v;
      if (!CLOSE.has(hair) && d > 0.3 && d < 0.5 && y < 17 && tri((x - 9) / 7.5) > 0.22) return 0;
      if (Math.abs(x - CX) > 12.2) return 2;
      return y > 30 ? 2 : strandTone(1)(x, y);
    }, 3);
    drawBehind();
    if (hair === 'braids') cv.fill([8, 28, 40, 48], both((x, y) => y >= 28 && y < 46 && Math.abs(x - 9.4) < 2.4), hairAt, (_x, y) => (Math.floor((y - 28) / 2.3) % 2 ? 2 : 1), 3);
    ties();
    drawExtra(cv, r.extra, acc, hairM, cap);
    cv.outline();
    return;
  }

  // behind everything: a cape or a hood, a bow, the hair that hangs down the back
  o.behind?.(kit);
  drawExtraBehind(cv, r.extra, acc);
  drawBehind();
  drawBody(cv, r, phase, false, skin, kit);

  // the head
  cv.fill([8, 22, 40, 30], both(ell(11.9, 26.2, 1.9, 2.1)), skin, 2);
  cv.fill([10, 11, 38, 37], faceIn, skin, 1, 3);
  if (cv.big) {
    const brow = mix(hairM.deep, skin.deep, 0.35);
    for (const x of [16, 17, 18, 29, 30, 31]) cv.dot(x, 21, brow, skin);
  }
  drawEyes(cv, r.aeyes ?? 'round', r.eyec ?? [96, 62, 40], skin);
  drawMouth(cv, r.amouth ?? 'smile', skin, r.mouthc);
  if (r.blush) {
    const pink = mix(skin.base, [255, 120, 140], 0.42);
    if (cv.big) for (const x of [13, 14, 15, 32, 33, 34]) cv.dot(x, 30, pink, skin);
    else { cv.dot(7, 15, pink, skin); cv.dot(16, 15, pink, skin); }
  }
  if (r.facial && cv.big) {
    const fc = hairM.deep;
    if (r.facial === 'mustache' || r.facial === 'mustacheSm') for (let x = r.facial === 'mustache' ? 20 : 21; x <= (r.facial === 'mustache' ? 27 : 26); x++) cv.dot(x, 30, fc, skin);
    if (r.facial === 'goatee') { for (let x = 22; x <= 25; x++) cv.dot(x, 34, fc, skin); cv.dot(23, 33, fc, skin); cv.dot(24, 33, fc, skin); }
    if (r.facial === 'stubble') for (const [x, y] of [[19, 32], [21, 33], [23, 34], [25, 34], [27, 33], [29, 32]]) cv.dot(x, y, mix(skin.base, fc, 0.5), skin);
  }

  // the hair in front: the cap down to the fringe, and the side locks
  const cut = Math.min(end, 35);
  const front: In = any(
    (x, y) => cap(x, y) && y < cut && (!faceIn(x, y) || y < fringeY(bangs, hair, x)),
    CLOSE.has(hair) ? () => false : lockIn(end, BLUNT.has(hair))
  );
  const strands: [number, number][] = [[16.6, -0.3], [20.6, -0.1], [27.4, 0.1], [31.4, 0.3]];
  cv.fill([6, 6, 42, 42], front, hairAt, (x, y) => {
    const u = (x - CX) / 15, v = (y - 21.5) / 13, d = u * u + v * v;
    if (!CLOSE.has(hair) && d > 0.4 && d < 0.6 && y < 17.4 && Math.abs(x - CX) < 11.6 && tri((x - 9) / 7.5) > 0.22) return 0;
    if (hair === 'slick') {
      if (y < 12.6 && y > 9.6 && Math.abs(x - 21) < 6.5) return 0;
      return (cv.big && y < 16 && tri((x - CX) / 4.6 + 0.2) < 0.2) || Math.abs(x - CX) > 11 ? 2 : 1;
    }
    if (hair === 'buzz') return Math.abs(x - CX) > 10.4 || (cv.big && (Math.floor(x) + Math.floor(y)) % 3 === 0 && y > 12.4) ? 2 : 1;
    if (cv.big && y > 13.6 && y < fringeY(bangs, hair, x) - 0.6) {
      for (const [x0, k] of strands) if (Math.abs(x - (x0 + (y - 13.6) * k)) < 0.5) return 2;
    }
    if (Math.abs(x - CX) > 10 && Math.abs(x - CX) < 11.2 && y > 22) return 2;
    return 1;
  }, 2);
  if (hair === 'braids') {
    const braid: In = both((x, y) => y >= 26 && y < 46 && Math.abs(x - (9.4 + 0.7 * Math.sin((y - 26) * 1.3))) < 2.5 - Math.max(0, y - 44) * 0.6);
    cv.fill([4, 25, 44, 48], braid, hairAt, (_x, y) => (Math.floor((y - 26) / 2.3) % 2 ? 2 : 1), 3);
    cv.fill([4, 40, 44, 46], both(box(6.9, 41.6, 11.9, 43.2)), acc, 1, 2);
  }
  ties();
  drawExtra(cv, r.extra, acc, hairM, cap);

  if (r.glasses) {
    const rim: RGB = [70, 60, 86];
    if (cv.big) {
      for (const ox of [14, 26]) {
        for (let x = ox; x < ox + 8; x++) { cv.dot(x, 22, rim, skin); cv.dot(x, 30, rim, skin); }
        for (let y = 23; y < 30; y++) { cv.dot(ox, y, rim, skin); cv.dot(ox + 7, y, rim, skin); }
      }
      for (let x = 22; x < 26; x++) cv.dot(x, 25, rim, skin);
    } else {
      for (const x of [7, 11, 12, 16]) cv.dot(x, 13, rim, skin);
    }
  }
  cv.outline();
}

export interface ChibiFrame { buf: Buf; w: number; h: number; }
/** Draw one figure. `small` is the half-size one for the office floor. */
export function drawChibi(r: AvatarRecipe, opts: { back?: boolean; phase?: number; small?: boolean } = {}): ChibiFrame {
  const cv = new Cv(opts.small ? 0.5 : 1);
  draw(cv, r, opts.phase ?? 0, !!opts.back);
  return { buf: cv.px, w: cv.w, h: cv.h };
}
