/**
 * Avatar recipes: the DATA behind every sprite the app draws.
 *
 * A sprite is not an image file. `chibiArt.ts` draws a two-heads-tall chibi
 * figure from a small flat object (skin, eyes, hair, headwear, one outfit, a
 * few colours). The fifteen Office characters are fifteen such objects, and
 * so are the named archetypes at the bottom of this file. This module holds the vocabulary those objects are written in, so
 * three things can agree on it without importing the painter:
 *
 *   - main, which persists the user's custom avatars inside config.json and
 *     must know the shape it is storing (`CustomAvatar`);
 *   - the renderer's picker and editor, which need the option lists;
 *   - the painter itself, whose drawing tables are typed against these unions
 *     so a value added here without a drawing (or the reverse) is a type error.
 *
 * Nothing here touches the DOM, pixi or the store. Everything is plain data
 * and pure functions, which is also what lets node:test load it directly.
 *
 * COMPATIBILITY. The recipe grew in the sprite editor work (face shape, eye
 * style, nose, eye and lip colour, two skins, four new hair styles and
 * fourteen new garments). Every field that predates that is unchanged, and
 * `migrateRecipe` maps the two legacy flags (`heavy`, `lashes`) onto the new
 * fields. The cast renders byte identical through the new path;
 * test/avatar-recipes.test.cjs pins that with hashes captured from v0.4.8.
 */

export type RGB = [number, number, number];

export const SKINS = ['pale', 'light', 'tan', 'brown', 'dark', 'deep'] as const;
export type Skin = typeof SKINS[number];

export const FACES = ['oval', 'round', 'square', 'long', 'heart', 'heavy'] as const;
export type Face = typeof FACES[number];

export const EYES = ['normal', 'wide', 'dot', 'squint', 'happy', 'lashed'] as const;
export type Eyes = typeof EYES[number];

export const BROWS = ['flat', 'angry', 'raised', 'soft', 'thick', 'arched'] as const;
export type Brow = typeof BROWS[number];

export const NOSES = ['small', 'normal', 'long', 'wide'] as const;
export type Nose = typeof NOSES[number];

export const MOUTHS = ['neutral', 'smile', 'frown', 'grin', 'open', 'smirk'] as const;
export type Mouth = typeof MOUTHS[number];

export const FACIALS = ['mustache', 'mustacheSm', 'stubble', 'goatee'] as const;
export type Facial = typeof FACIALS[number];

// ─── the anime look ─────────────────────────────────────────────────────────
// Every character is drawn as a chibi (chibiArt.ts): a big round head with
// large eyes, hair in a back shape plus a fringe and side locks, headwear, and
// a small body in one outfit. A recipe with `style: 'anime'` says so in its
// own fields; an older recipe is read through `asAnime` first.
export const ANIME_HAIR = [
  'short', 'messy', 'spiky', 'slick', 'buzz', 'bob', 'long', 'wavy', 'hime', 'twintails', 'ponytail', 'buns',
  'braids', 'wild'
] as const;
export type AnimeHair = typeof ANIME_HAIR[number];

export const ANIME_BANGS = ['full', 'swept', 'parted', 'spiky', 'eye', 'none'] as const;
export type AnimeBangs = typeof ANIME_BANGS[number];

export const ANIME_EYES = ['round', 'sharp', 'gentle', 'sparkle', 'sleepy', 'happy', 'wink'] as const;
export type AnimeEyes = typeof ANIME_EYES[number];

export const ANIME_MOUTHS = ['smile', 'grin', 'cat', 'line', 'dot', 'fang'] as const;
export type AnimeMouth = typeof ANIME_MOUTHS[number];

export const ANIME_EXTRAS = [
  'ahoge', 'ribbon', 'bow', 'catears', 'headband', 'clip', 'flower', 'crown', 'witchhat', 'tophat', 'beret', 'cap',
  'headphones', 'horns', 'halo'
] as const;
export type AnimeExtra = typeof ANIME_EXTRAS[number];

/** The garments the character designer offers, in its order. */
export const ANIME_OUTFITS = [
  'sailor', 'gakuran', 'kimono', 'robe', 'armor', 'apron', 'idol', 'coat', 'dress', 'blouse', 'track', 'hoodie',
  'tee', 'stripe_tee', 'sweater', 'sweater_v', 'cardigan', 'turtleneck', 'blazer_tee', 'suit', 'vest'
] as const;

/** What the legs wear under an outfit that is not one piece. */
export const ANIME_LEGS = ['skirt', 'shorts', 'trousers'] as const;
export type AnimeLegs = typeof ANIME_LEGS[number];

export const HAIR_STYLES = [
  'styleShort', 'styleFloppy', 'styleFrame', 'styleBun', 'styleCurly', 'styleMessy',
  'styleRecede', 'styleSpiky', 'styleBald', 'styleLong', 'styleAfro', 'styleBuzz', 'styleMohawk'
] as const;
export type HairStyle = typeof HAIR_STYLES[number];

/** Garments in the two catalogues the picker shows. `hoodie` and `turtleneck`
 *  appear in both; the union below is what the painter draws. */
export const GARMENTS_MEN = [
  'suit', 'dressshirt', 'shirt_open', 'polo', 'sweater', 'sweater_v', 'tee', 'hoodie', 'vest', 'blazer_tee', 'turtleneck'
] as const;
export const GARMENTS_WOMEN = [
  'blouse', 'cardigan', 'shirt_w', 'boatneck', 'dress', 'wrap', 'blazer_w', 'stripe_tee', 'hoodie', 'cami', 'turtleneck'
] as const;
export const CLOTHS = [
  'suit', 'dressshirt', 'polo', 'blouse', 'cardigan', 'sweater',
  'shirt_open', 'sweater_v', 'tee', 'hoodie', 'vest', 'blazer_tee', 'turtleneck',
  'shirt_w', 'boatneck', 'dress', 'wrap', 'blazer_w', 'stripe_tee', 'cami',
  'sailor', 'gakuran', 'kimono', 'track', 'robe', 'armor', 'apron', 'idol', 'coat'
] as const;
export type Cloth = typeof CLOTHS[number];

/** Outfits that reach the knees or lower in one piece: the legs option does
 *  not apply to them. */
export const ONE_PIECE: ReadonlySet<Cloth> = new Set<Cloth>(['dress', 'apron', 'idol', 'robe', 'kimono', 'wrap']);
const SKIRT_BY_DEFAULT: ReadonlySet<Cloth> = new Set<Cloth>(['sailor', 'blouse', 'shirt_w', 'boatneck', 'blazer_w', 'cami', 'cardigan']);
const SHORTS_BY_DEFAULT: ReadonlySet<Cloth> = new Set<Cloth>(['tee', 'stripe_tee', 'hoodie']);
/** The legs an outfit comes with when the recipe does not say. */
export function defaultLegs(cloth: Cloth): AnimeLegs {
  return SKIRT_BY_DEFAULT.has(cloth) ? 'skirt' : SHORTS_BY_DEFAULT.has(cloth) ? 'shorts' : 'trousers';
}

/** Garments that take a tie colour. */
export const HAS_TIE: ReadonlySet<Cloth> = new Set<Cloth>(['suit', 'dressshirt', 'vest', 'sailor', 'blouse', 'idol', 'coat', 'dress']);
/** Garments with a second colour (trim, inner layer, stripes). */
export const HAS_C2: ReadonlySet<Cloth> = new Set<Cloth>(['polo', 'cardigan', 'tee', 'blazer_tee', 'blazer_w', 'stripe_tee', 'sweater_v', 'sailor', 'kimono', 'track', 'robe', 'armor', 'idol', 'coat']);

export interface HairArgs {
  part?: 'L' | 'R';
  recede?: number;
  length?: number;
  vol?: number;
}

/** One sprite, fully described. Optional fields have the defaults
 *  `migrateRecipe` fills; the legacy flags are read only by that function. */
export interface AvatarRecipe {
  skin: Skin;
  face?: Face;
  eyes?: Eyes;
  /** Pupil colour. Unset draws the cast's dark pupil. */
  eyec?: RGB;
  brow?: Brow;
  nose?: Nose;
  mouth?: Mouth;
  /** Lip colour. Unset draws the cast's muted rose. */
  mouthc?: RGB;
  blush?: boolean;
  facial?: Facial;
  glasses?: boolean;
  hair: HairStyle;
  hairc: RGB;
  hairargs?: HairArgs;
  cloth: Cloth;
  c1: RGB;
  c2?: RGB;
  tie?: RGB;
  pants?: RGB;
  /** Drawn in the anime look (chibiArt.ts). The seven fields below are read
   *  only then; `hair` stays set so an older build still draws somebody. */
  style?: 'anime';
  ahair?: AnimeHair;
  bangs?: AnimeBangs;
  aeyes?: AnimeEyes;
  amouth?: AnimeMouth;
  extra?: AnimeExtra;
  /** Accessory colour, and the hair ties of twin tails, a ponytail and braids. */
  extrac?: RGB;
  /** A second hair colour on the ends. */
  tips?: RGB;
  /** Skirt, shorts or trousers. Unset: what the outfit comes with. */
  legs?: AnimeLegs;
  /** Legacy (pre editor): heavier build. Now `face: 'heavy'`. */
  heavy?: boolean;
  /** Legacy (pre editor): lashed eyes. Now `eyes: 'lashed'`. */
  lashes?: boolean;
}

/** A user made avatar. Stored in config.json under `avatars` and referenced
 *  from an agent by `character: 'custom:<id>'`. */
export interface CustomAvatar {
  id: string;
  name: string;
  recipe: AvatarRecipe;
  createdAt: string;
  updatedAt: string;
}

export const CUSTOM_PREFIX = 'custom:';
export const PRESET_PREFIX = 'preset:';
export type CustomAvatarId = `custom:${string}`;
export type PresetAvatarId = `preset:${number}`;

export function isCustomAvatarId(id: string): id is CustomAvatarId { return id.startsWith(CUSTOM_PREFIX); }
export function isPresetAvatarId(id: string): id is PresetAvatarId { return id.startsWith(PRESET_PREFIX); }
export function customAvatarId(id: string): CustomAvatarId { return `${CUSTOM_PREFIX}${id}`; }
export function presetAvatarId(n: number): PresetAvatarId { return `${PRESET_PREFIX}${n}`; }
/** The number after `preset:`, or null when the id is not a valid preset. */
export function presetIndexOf(id: string): number | null {
  if (!isPresetAvatarId(id)) return null;
  // Digits only: Number() reads '' (and ' ', '0x1', '1e0') as a number too.
  const digits = id.slice(PRESET_PREFIX.length);
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n < PRESET_COUNT ? n : null;
}

/** A process unique id for a new custom avatar. Time first so a list sorted by
 *  id is also sorted by creation. */
export function newCustomAvatarId(now = Date.now()): string {
  return `${now.toString(36)}${Math.floor(Math.random() * 0xffffff).toString(36).padStart(5, '0')}`;
}

/** How many custom avatars one install may keep. Each is a few hundred bytes
 *  of JSON in config.json; the cap is there so a runaway caller cannot grow
 *  the file without bound, not because anyone is expected to reach it. */
export const MAX_CUSTOM_AVATARS = 48;
/** Longest avatar name. It doubles as the agent name the picker fills in. */
export const MAX_AVATAR_NAME = 24;
const ID_RE = /^[a-z0-9]{4,40}$/;

/** Trim, collapse whitespace and cut to MAX_AVATAR_NAME. Empty when nothing
 *  usable is left, so a caller can substitute its own default. */
export function sanitizeAvatarName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\s+/g, ' ').trim().slice(0, MAX_AVATAR_NAME).trim();
}

/** Accept one stored or wire avatar. Null when the id, the name or the recipe
 *  is unusable; the timestamps are repaired rather than rejected. */
export function normalizeCustomAvatar(input: unknown, now = new Date().toISOString()): CustomAvatar | null {
  if (!input || typeof input !== 'object') return null;
  const a = input as Record<string, unknown>;
  if (typeof a.id !== 'string' || !ID_RE.test(a.id)) return null;
  const name = sanitizeAvatarName(a.name);
  if (!name) return null;
  const recipe = normalizeRecipe(a.recipe);
  if (!recipe) return null;
  const iso = (v: unknown): string => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : now);
  return { id: a.id, name, recipe, createdAt: iso(a.createdAt), updatedAt: iso(a.updatedAt) };
}

// ─── validation ─────────────────────────────────────────────────────────────
const isRgb = (v: unknown): v is RGB =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 255);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const rgbOf = (v: unknown): RGB | undefined => (isRgb(v) ? [Math.round(v[0]), Math.round(v[1]), Math.round(v[2])] : undefined);

/** Accept anything that came off disk or over the wire and return a recipe the
 *  painter can draw, or null when the four load bearing fields are missing or
 *  unknown. Unknown optional values are dropped rather than failing the whole
 *  recipe, so a config written by a newer build still draws something close. */
export function normalizeRecipe(input: unknown): AvatarRecipe | null {
  if (!input || typeof input !== 'object') return null;
  const r = input as Record<string, unknown>;
  if (!oneOf(SKINS, r.skin) || !oneOf(HAIR_STYLES, r.hair) || !oneOf(CLOTHS, r.cloth)) return null;
  const hairc = rgbOf(r.hairc), c1 = rgbOf(r.c1);
  if (!hairc || !c1) return null;
  const out: AvatarRecipe = { skin: r.skin, hair: r.hair, hairc, cloth: r.cloth, c1 };
  if (oneOf(FACES, r.face)) out.face = r.face;
  if (oneOf(EYES, r.eyes)) out.eyes = r.eyes;
  if (oneOf(BROWS, r.brow)) out.brow = r.brow;
  if (oneOf(NOSES, r.nose)) out.nose = r.nose;
  if (oneOf(MOUTHS, r.mouth)) out.mouth = r.mouth;
  if (oneOf(FACIALS, r.facial)) out.facial = r.facial;
  const eyec = rgbOf(r.eyec); if (eyec) out.eyec = eyec;
  const mouthc = rgbOf(r.mouthc); if (mouthc) out.mouthc = mouthc;
  const c2 = rgbOf(r.c2); if (c2) out.c2 = c2;
  const tie = rgbOf(r.tie); if (tie) out.tie = tie;
  const pants = rgbOf(r.pants); if (pants) out.pants = pants;
  if (r.blush === true) out.blush = true;
  if (r.glasses === true) out.glasses = true;
  if (r.heavy === true) out.heavy = true;
  if (r.lashes === true) out.lashes = true;
  if (r.style === 'anime') {
    out.style = 'anime';
    if (oneOf(ANIME_HAIR, r.ahair)) out.ahair = r.ahair;
    if (oneOf(ANIME_BANGS, r.bangs)) out.bangs = r.bangs;
    if (oneOf(ANIME_EYES, r.aeyes)) out.aeyes = r.aeyes;
    if (oneOf(ANIME_MOUTHS, r.amouth)) out.amouth = r.amouth;
    if (oneOf(ANIME_EXTRAS, r.extra)) out.extra = r.extra;
    const extrac = rgbOf(r.extrac); if (extrac) out.extrac = extrac;
    const tips = rgbOf(r.tips); if (tips) out.tips = tips;
    if (oneOf(ANIME_LEGS, r.legs)) out.legs = r.legs;
  }
  if (r.hairargs && typeof r.hairargs === 'object') {
    const a = r.hairargs as Record<string, unknown>;
    const ha: HairArgs = {};
    if (a.part === 'L' || a.part === 'R') ha.part = a.part;
    if (typeof a.recede === 'number' && Number.isFinite(a.recede)) ha.recede = a.recede;
    if (typeof a.length === 'number' && Number.isFinite(a.length)) ha.length = Math.max(0, Math.min(31, Math.round(a.length)));
    if (typeof a.vol === 'number' && Number.isFinite(a.vol)) ha.vol = Math.max(0, Math.min(3, Math.round(a.vol)));
    if (Object.keys(ha).length) out.hairargs = ha;
  }
  return migrateRecipe(out);
}

/** Fill the defaults and fold the legacy flags into the fields that replaced
 *  them. Idempotent. The painter calls this on every recipe it draws, so the
 *  cast recipes can keep their short original form. */
export function migrateRecipe(r: AvatarRecipe): AvatarRecipe {
  const o: AvatarRecipe = { ...r };
  if (!o.face) o.face = o.heavy ? 'heavy' : 'oval';
  if (!o.eyes) o.eyes = o.lashes ? 'lashed' : 'normal';
  if (!o.brow) o.brow = 'flat';
  if (!o.nose) o.nose = 'normal';
  if (!o.mouth) o.mouth = 'neutral';
  o.heavy = o.face === 'heavy';
  o.lashes = o.eyes === 'lashed';
  if (o.style === 'anime') {
    if (!o.ahair) o.ahair = 'short';
    if (!o.bangs) o.bangs = 'swept';
    if (!o.aeyes) o.aeyes = 'round';
    if (!o.amouth) o.amouth = 'smile';
  }
  return o;
}

/** The closest anime hair to each original style. */
const HAIR_FROM_CLASSIC: Record<HairStyle, AnimeHair> = {
  styleShort: 'short', styleFloppy: 'messy', styleFrame: 'long', styleBun: 'buns', styleCurly: 'bob',
  styleMessy: 'wild', styleRecede: 'slick', styleSpiky: 'spiky', styleBald: 'buzz', styleLong: 'long',
  styleAfro: 'wild', styleBuzz: 'buzz', styleMohawk: 'spiky'
};
/** Any recipe as an anime one, which is the only kind the painter draws. A
 *  recipe written before the anime look keeps its skin, colours and outfit and
 *  gets the nearest hair. Idempotent. */
export function asAnime(r: AvatarRecipe): AvatarRecipe {
  if (r.style === 'anime') return migrateRecipe(r);
  return migrateRecipe({
    ...r, style: 'anime', ahair: HAIR_FROM_CLASSIC[r.hair] ?? 'short',
    bangs: r.hair === 'styleRecede' || r.hair === 'styleBald' ? 'none' : 'swept',
    aeyes: r.eyes === 'happy' ? 'happy' : r.eyes === 'squint' ? 'sleepy' : r.lashes || r.eyes === 'lashed' ? 'gentle' : 'round',
    amouth: r.mouth === 'grin' || r.mouth === 'open' ? 'grin' : r.mouth === 'smile' ? 'smile' : 'line',
    eyec: r.eyec ?? [96, 62, 40]
  });
}

/** A stable string for a recipe, used as a cache key by the painter. Two
 *  recipes that draw the same pixels have the same key; the field order is
 *  fixed here rather than taken from the object. */
export function recipeKey(r: AvatarRecipe): string {
  const m = migrateRecipe(r);
  const c = (v: RGB | undefined) => (v ? v.join('.') : '');
  const a = m.hairargs ?? {};
  return [
    m.skin, m.face, m.eyes, c(m.eyec), m.brow, m.nose, m.mouth, c(m.mouthc), m.blush ? 1 : 0, m.facial ?? '', m.glasses ? 1 : 0,
    m.hair, c(m.hairc), a.part ?? '', a.recede ?? '', a.length ?? '', a.vol ?? '',
    m.cloth, c(m.c1), c(m.c2), c(m.tie), c(m.pants),
    ...(m.style === 'anime'
      ? ['anime', m.ahair, m.bangs, m.aeyes, m.amouth, m.extra ?? '', c(m.extrac), c(m.tips), m.legs ?? '']
      : [])
  ].join('|');
}

// ─── palettes the editor offers ─────────────────────────────────────────────
export const HAIR_COLOURS: Record<string, RGB> = {
  black: [24, 18, 22], espresso: [42, 32, 24], darkBrown: [64, 48, 28], brown: [92, 60, 34], chestnut: [120, 76, 42],
  auburn: [154, 82, 46], ginger: [196, 98, 44], honey: [186, 154, 90], blonde: [196, 162, 110], platinum: [224, 206, 170],
  grey: [170, 166, 156], white: [226, 222, 214], blue: [70, 90, 170], pink: [214, 120, 170], green: [70, 140, 100]
};
export const CLOTH_COLOURS: Record<string, RGB> = {
  charcoal: [58, 63, 74], navy: [46, 58, 96], slate: [110, 140, 180], sky: [172, 196, 224], teal: [60, 130, 130],
  forest: [70, 110, 80], olive: [126, 130, 96], mustard: [184, 155, 62], sand: [150, 120, 86], rust: [176, 65, 58],
  wine: [122, 60, 74], plum: [150, 146, 170], rose: [236, 174, 192], magenta: [212, 90, 158], coral: [176, 86, 74],
  brown: [120, 78, 52], tan: [150, 120, 86], cream: [235, 233, 226], white: [244, 242, 238], black: [40, 40, 50]
};
export const TIE_COLOURS: RGB[] = [[170, 58, 58], [120, 130, 150], [120, 82, 46], [40, 40, 50], [60, 100, 160], [120, 78, 52], [200, 160, 60]];
export const EYE_COLOURS: RGB[] = [[46, 38, 42], [60, 90, 140], [70, 110, 70], [110, 70, 40]];
export const LIP_COLOURS: RGB[] = [[158, 86, 80], [190, 40, 60], [120, 60, 70]];

/** The designer's swatches: the natural colours first, then the loud ones. */
export const ANIME_HAIR_COLOURS: RGB[] = [
  [28, 24, 34], [66, 46, 36], [120, 76, 42], [176, 104, 52], [226, 180, 96], [244, 226, 170], [236, 236, 240], [168, 174, 190],
  [222, 68, 72], [244, 132, 64], [250, 150, 190], [214, 92, 160], [150, 104, 214], [84, 104, 214], [86, 178, 232], [72, 196, 172],
  [112, 196, 104], [58, 62, 110]
];
export const ANIME_EYE_COLOURS: RGB[] = [
  [96, 62, 40], [58, 112, 200], [62, 168, 190], [70, 160, 96], [214, 164, 46], [220, 74, 84], [226, 104, 168], [140, 92, 206],
  [70, 74, 92]
];
export const ANIME_CLOTH_COLOURS: RGB[] = [
  [246, 244, 240], [40, 42, 56], [48, 62, 112], [74, 122, 200], [110, 190, 226], [62, 150, 140], [92, 168, 96], [226, 196, 74],
  [240, 148, 62], [214, 70, 70], [236, 120, 160], [246, 190, 206], [150, 100, 200], [122, 60, 74], [130, 96, 68], [150, 156, 170]
];
export const ANIME_ACCENT_COLOURS: RGB[] = [
  [224, 60, 70], [246, 150, 190], [250, 214, 80], [246, 244, 240], [70, 120, 214], [104, 200, 190], [150, 100, 200], [40, 42, 56]
];

export function rgbToHex(c: RGB): string {
  return '#' + c.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
}

// ─── the seeded generator, and the built in presets ─────────────────────────
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(r: () => number, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];
const pickVal = (r: () => number, obj: Record<string, RGB>): RGB => obj[pick(r, Object.keys(obj))];
const NATURAL_HAIR = ['black', 'espresso', 'darkBrown', 'brown', 'chestnut', 'auburn', 'ginger', 'honey', 'blonde', 'platinum', 'grey', 'white'];

export type Wardrobe = 'men' | 'women';

/** A complete recipe from a seed. The same seed always gives the same recipe,
 *  which is what makes the preset table below a table of numbers rather than
 *  a table of objects. Natural hair colours nine times in ten. */
export function randomRecipe(seed: number, group?: Wardrobe): AvatarRecipe {
  const r = rng(seed);
  const g: Wardrobe = group ?? pick(r, ['men', 'women'] as const);
  const hair = pick(r, HAIR_STYLES);
  const hairargs: HairArgs = {};
  if (hair === 'styleShort' || hair === 'styleRecede') { hairargs.part = pick(r, ['L', 'R'] as const); if (r() < 0.3) hairargs.recede = 1; }
  if (hair === 'styleFrame') { hairargs.length = 16 + Math.floor(r() * 5); hairargs.vol = Math.floor(r() * 3); }
  if (hair === 'styleMessy') hairargs.length = 9 + Math.floor(r() * 7);
  if (hair === 'styleLong') hairargs.length = 21 + Math.floor(r() * 5);
  const cloth = pick(r, g === 'men' ? GARMENTS_MEN : GARMENTS_WOMEN);
  const o: AvatarRecipe = {
    skin: pick(r, SKINS),
    hairc: r() < 0.9 ? HAIR_COLOURS[pick(r, NATURAL_HAIR)] : pickVal(r, HAIR_COLOURS),
    hair,
    hairargs,
    cloth,
    c1: pickVal(r, CLOTH_COLOURS),
    face: pick(r, FACES),
    eyes: g === 'women' && r() < 0.6 ? 'lashed' : pick(r, EYES),
    brow: pick(r, BROWS),
    nose: pick(r, NOSES),
    mouth: pick(r, MOUTHS),
    blush: g === 'women' ? r() < 0.4 : r() < 0.1,
    glasses: r() < 0.25
  };
  if (HAS_C2.has(cloth)) o.c2 = pickVal(r, CLOTH_COLOURS);
  if (HAS_TIE.has(cloth) && r() < 0.7) o.tie = pick(r, TIE_COLOURS);
  if (g === 'men' && r() < 0.3) o.facial = pick(r, FACIALS);
  if (r() < 0.15) o.eyec = pick(r, EYE_COLOURS.slice(1));
  if (g === 'women' && r() < 0.25) o.mouthc = LIP_COLOURS[1];
  if (Object.keys(hairargs).length === 0) delete o.hairargs;
  return migrateRecipe(o);
}

/** A complete anime recipe from a seed: what the designer's dice roll. Same
 *  seed, same character. */
export function randomAnimeRecipe(seed: number): AvatarRecipe {
  const r = rng(seed);
  const cloth = pick(r, ANIME_OUTFITS);
  const o: AvatarRecipe = {
    style: 'anime',
    skin: pick(r, ['pale', 'pale', 'light', 'light', 'light', 'tan', 'brown', 'dark', 'deep'] as const),
    hair: 'styleShort',
    hairc: pick(r, ANIME_HAIR_COLOURS),
    ahair: pick(r, ANIME_HAIR.filter((h) => h !== 'buzz')),
    bangs: pick(r, ANIME_BANGS),
    aeyes: pick(r, ANIME_EYES),
    eyec: pick(r, ANIME_EYE_COLOURS),
    amouth: pick(r, ANIME_MOUTHS),
    cloth,
    c1: pick(r, ANIME_CLOTH_COLOURS),
    blush: r() < 0.6,
    glasses: r() < 0.12
  };
  if (HAS_C2.has(cloth)) o.c2 = pick(r, ANIME_CLOTH_COLOURS);
  if (HAS_TIE.has(cloth)) o.tie = pick(r, ANIME_ACCENT_COLOURS);
  if (r() < 0.6) o.extra = pick(r, ANIME_EXTRAS);
  o.extrac = pick(r, ANIME_ACCENT_COLOURS);
  if (r() < 0.2) o.tips = pick(r, ANIME_HAIR_COLOURS);
  if (r() < 0.5) o.pants = pick(r, ANIME_CLOTH_COLOURS);
  if (!ONE_PIECE.has(cloth)) o.legs = pick(r, ANIME_LEGS);
  return migrateRecipe(o);
}

// ─── the archetypes ─────────────────────────────────────────────────────────
// The presets: twenty four original characters, each a name, a theme and a
// recipe. An agent wears one as `preset:<n>`, where n is its place in this
// table, so the ORDER is storage: add new ones at the end.
export interface Archetype {
  name: string;
  theme: string;
  /** The colour of its label, and of the glow behind it in the gallery. */
  accent: RGB;
  recipe: AvatarRecipe;
}
const A = (name: string, theme: string, accent: RGB, recipe: Omit<AvatarRecipe, 'style' | 'hair'>): Archetype =>
  ({ name, theme, accent, recipe: migrateRecipe({ style: 'anime', hair: 'styleShort', ...recipe }) });
const WHITE: RGB = [246, 244, 240], INK: RGB = [40, 42, 56], NAVY: RGB = [48, 62, 112], GOLD: RGB = [250, 214, 80];
export const ARCHETYPES: readonly Archetype[] = [
  A('Hana', 'Clover Garden', [124, 204, 120], { skin: 'light', hairc: [112, 196, 104], ahair: 'bob', bangs: 'full', aeyes: 'round', eyec: [70, 160, 96], amouth: 'smile', blush: true, cloth: 'apron', c1: [92, 168, 96], extra: 'flower', extrac: [250, 150, 190] }),
  A('Ren', 'Rooftop Ace', [120, 150, 236], { skin: 'light', hairc: [28, 24, 34], ahair: 'messy', bangs: 'swept', aeyes: 'sharp', eyec: [70, 74, 92], amouth: 'line', cloth: 'gakuran', c1: [40, 42, 56], legs: 'trousers' }),
  A('Sora', 'Sky Courier', [110, 196, 240], { skin: 'tan', hairc: [86, 178, 232], ahair: 'twintails', bangs: 'swept', aeyes: 'sparkle', eyec: [58, 112, 200], amouth: 'grin', blush: true, cloth: 'track', c1: WHITE, c2: [74, 122, 200], legs: 'shorts', pants: NAVY, extra: 'cap', extrac: [74, 122, 200] }),
  A('Kai', 'Wave Rider', [94, 214, 200], { skin: 'tan', hairc: [62, 168, 190], ahair: 'spiky', bangs: 'spiky', aeyes: 'round', eyec: [62, 168, 190], amouth: 'fang', cloth: 'tee', c1: WHITE, c2: [240, 148, 62], legs: 'shorts', pants: [74, 122, 200] }),
  A('Mei', 'Tea House', [240, 140, 150], { skin: 'pale', hairc: [58, 34, 40], ahair: 'buns', bangs: 'full', aeyes: 'gentle', eyec: [220, 74, 84], amouth: 'smile', blush: true, cloth: 'kimono', c1: [214, 70, 70], c2: [250, 214, 80], extra: 'flower', extrac: WHITE }),
  A('Leo', 'Sun Knight', [250, 206, 96], { skin: 'light', hairc: [244, 208, 110], ahair: 'short', bangs: 'parted', aeyes: 'round', eyec: [58, 112, 200], amouth: 'smile', cloth: 'armor', c1: [206, 212, 226], c2: [214, 70, 70], extra: 'crown', extrac: GOLD }),
  A('Nova', 'Starlight Idol', [250, 150, 204], { skin: 'pale', hairc: [250, 150, 190], tips: [86, 178, 232], ahair: 'long', bangs: 'parted', aeyes: 'sparkle', eyec: [226, 104, 168], amouth: 'grin', blush: true, cloth: 'idol', c1: [246, 190, 206], c2: [110, 190, 226], tie: GOLD, extra: 'bow', extrac: [110, 190, 226] }),
  A('Ash', 'Cinder Mage', [240, 130, 84], { skin: 'pale', hairc: [168, 174, 190], ahair: 'messy', bangs: 'eye', aeyes: 'sleepy', eyec: [240, 132, 64], amouth: 'line', cloth: 'robe', c1: [72, 44, 66], c2: [240, 148, 62], extra: 'ahoge' }),
  A('Vesper', 'Dusk Witch', [178, 132, 240], { skin: 'light', hairc: [150, 104, 214], ahair: 'wavy', bangs: 'swept', aeyes: 'gentle', eyec: [214, 164, 46], amouth: 'cat', blush: true, cloth: 'robe', c1: [58, 46, 96], c2: [226, 196, 74], extra: 'witchhat', extrac: [58, 46, 96] }),
  A('Theo', 'Brass Clockwork', [214, 164, 96], { skin: 'light', hairc: [120, 76, 42], ahair: 'slick', bangs: 'none', aeyes: 'gentle', eyec: [96, 62, 40], amouth: 'smile', glasses: true, cloth: 'vest', c1: [122, 78, 52], tie: [214, 164, 46], legs: 'trousers', pants: INK, extra: 'tophat', extrac: [70, 52, 48] }),
  A('Juno', 'Iron Rose', [236, 104, 120], { skin: 'brown', hairc: [222, 68, 72], ahair: 'ponytail', bangs: 'spiky', aeyes: 'sharp', eyec: [214, 164, 46], amouth: 'smile', cloth: 'armor', c1: [150, 156, 170], c2: [122, 60, 74], extra: 'headband', extrac: [224, 60, 70] }),
  A('Jet', 'Night Courier', [150, 160, 190], { skin: 'brown', hairc: [28, 24, 34], tips: [222, 68, 72], ahair: 'spiky', bangs: 'swept', aeyes: 'sharp', eyec: [220, 74, 84], amouth: 'line', cloth: 'track', c1: INK, c2: [222, 68, 72], legs: 'trousers', pants: INK, extra: 'headphones', extrac: [224, 60, 70] }),
  A('Pixel', 'Late Build', [104, 214, 190], { skin: 'light', hairc: [72, 196, 172], ahair: 'bob', bangs: 'eye', aeyes: 'sleepy', eyec: [140, 92, 206], amouth: 'dot', glasses: true, cloth: 'hoodie', c1: [58, 62, 110], legs: 'shorts', pants: INK, extra: 'headphones', extrac: [104, 200, 190] }),
  A('Haru', 'Spring Term', [150, 196, 120], { skin: 'light', hairc: [176, 104, 52], ahair: 'short', bangs: 'swept', aeyes: 'gentle', eyec: [70, 160, 96], amouth: 'smile', glasses: true, cloth: 'sweater_v', c1: [226, 196, 74], c2: WHITE, legs: 'trousers', pants: [130, 96, 68] }),
  A('Marin', 'Harbour Bell', [116, 150, 236], { skin: 'light', hairc: [58, 62, 110], ahair: 'hime', bangs: 'full', aeyes: 'round', eyec: [58, 112, 200], amouth: 'smile', blush: true, cloth: 'sailor', c1: WHITE, c2: NAVY, tie: [224, 60, 70], legs: 'skirt', extra: 'beret', extrac: NAVY }),
  A('Sen', 'Autumn Blade', [230, 120, 70], { skin: 'light', hairc: [66, 46, 36], ahair: 'ponytail', bangs: 'parted', aeyes: 'sharp', eyec: [240, 132, 64], amouth: 'line', cloth: 'kimono', c1: [48, 62, 112], c2: [214, 70, 70], extrac: [214, 70, 70] }),
  A('Coco', 'First Batch', [244, 190, 120], { skin: 'tan', hairc: [226, 180, 96], ahair: 'braids', bangs: 'full', aeyes: 'happy', eyec: [96, 62, 40], amouth: 'grin', blush: true, cloth: 'apron', c1: [130, 96, 68], extra: 'headband', extrac: WHITE }),
  A('Milo', 'Honey Toast', [246, 170, 90], { skin: 'light', hairc: [244, 132, 64], ahair: 'messy', bangs: 'full', aeyes: 'happy', eyec: [96, 62, 40], amouth: 'grin', blush: true, cloth: 'stripe_tee', c1: WHITE, c2: [240, 148, 62], legs: 'shorts', pants: [130, 96, 68], extra: 'beret', extrac: [122, 60, 74] }),
  A('Yuki', 'First Snow', [170, 210, 250], { skin: 'pale', hairc: [236, 236, 240], ahair: 'long', bangs: 'full', aeyes: 'gentle', eyec: [58, 112, 200], amouth: 'smile', blush: true, cloth: 'coat', c1: [110, 190, 226], c2: WHITE, tie: WHITE, legs: 'skirt', pants: WHITE, extra: 'ribbon', extrac: [70, 120, 214] }),
  A('Zed', 'Neon Proxy', [150, 236, 110], { skin: 'pale', hairc: [112, 196, 104], ahair: 'spiky', bangs: 'eye', aeyes: 'sleepy', eyec: [112, 196, 104], amouth: 'fang', cloth: 'hoodie', c1: INK, legs: 'trousers', pants: [58, 62, 110], extra: 'headphones', extrac: [150, 236, 110] }),
  A('Ember', 'Dragon Forge', [250, 120, 70], { skin: 'dark', hairc: [244, 132, 64], tips: [250, 214, 80], ahair: 'wild', bangs: 'spiky', aeyes: 'sharp', eyec: [214, 164, 46], amouth: 'fang', cloth: 'armor', c1: [90, 70, 76], c2: [214, 70, 70], extra: 'horns', extrac: [246, 226, 190] }),
  A('Noel', 'Winter Choir', [226, 214, 250], { skin: 'pale', hairc: [244, 226, 170], ahair: 'short', bangs: 'full', aeyes: 'gentle', eyec: [140, 92, 206], amouth: 'smile', blush: true, cloth: 'coat', c1: WHITE, c2: [150, 100, 200], tie: [150, 100, 200], legs: 'trousers', pants: [58, 62, 110], extra: 'halo', extrac: GOLD }),
  A('Tama', 'Alley Cat', [250, 170, 190], { skin: 'light', hairc: [40, 36, 48], ahair: 'short', bangs: 'spiky', aeyes: 'wink', eyec: [214, 164, 46], amouth: 'cat', blush: true, cloth: 'hoodie', c1: [236, 120, 160], legs: 'skirt', pants: INK, extra: 'catears', extrac: [250, 150, 190] }),
  A('Rook', 'Stone Guard', [170, 176, 190], { skin: 'deep', hairc: [40, 36, 48], ahair: 'buzz', bangs: 'none', aeyes: 'sharp', eyec: [70, 74, 92], amouth: 'line', cloth: 'turtleneck', c1: [62, 150, 140], legs: 'trousers', pants: INK })
];

export const PRESET_COUNT = ARCHETYPES.length;
const presetAt = (n: number): Archetype => ARCHETYPES[Math.max(0, Math.min(PRESET_COUNT - 1, Math.floor(n)))];
/** The archetype an agent wears as `preset:<n>`. */
export function presetArchetype(n: number): Archetype { return presetAt(n); }
export function presetRecipe(n: number): AvatarRecipe { return presetAt(n).recipe; }
