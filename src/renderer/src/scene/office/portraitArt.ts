// Every sprite the app draws: the cast, the archetypes and custom characters.
//
// A character is an AvatarRecipe (src/shared/avatars.ts). This module turns a
// character NAME into its recipe and hands out the three drawings the app
// uses, all painted by chibiArt.ts:
//
//   the figure     48×56, the whole character: the designer and the gallery;
//   the portrait   36×36, its head and shoulders cut from the figure: every
//                  identity tile (cards, the map, the picker);
//   the floor      24×28, the same figure drawn at half size, front and back,
//   frames         in three walking phases: the office floor (cast.ts).
//
// A built-in name, a custom avatar (`custom:<id>`, looked up in
// avatarRegistry) and an archetype (`preset:<n>`) all go through the same
// functions, so nothing downstream has to know which kind it holds.

import type { OfficeCharacterName, BuiltinCharacterName } from './castRoster';
import {
  type AvatarRecipe, type RGB, type Skin,
  CUSTOM_PREFIX, asAnime, isCustomAvatarId, presetIndexOf, presetRecipe, recipeKey
} from '@shared/avatars';
import { getCustomAvatar } from './avatarRegistry';
import type { Costume } from './costumes';
import { CHIBI_H, CHIBI_W, SKIN_BASE, drawChibi } from './chibiArt';

export { PORTRAIT_W, PORTRAIT_H, PORTRAIT_SRC } from './castRoster';
import { PORTRAIT_SRC } from './castRoster';

type Buf = Uint8ClampedArray;

/** The whole figure. */
export const FIGURE_W = CHIBI_W;
export const FIGURE_H = CHIBI_H;
/** One frame of the figure on the office floor: the figure at half size. */
export const SCENE_W = CHIBI_W / 2;
export const SCENE_H = CHIBI_H / 2;
/** Where the portrait is cut from the figure: the head, its headwear and the
 *  shoulders. */
const CROP_X = 6, CROP_Y = 1;

/** The skin tones, for the designer's swatches. */
export const SKIN_SWATCHES: Record<Skin, RGB> = SKIN_BASE;

/** The fifteen staff the app ships with, each as one recipe. Their original
 *  fields (hair, brow, mouth, heavy) are kept for a reader of an old office;
 *  the figure is drawn from the anime fields after `style`.
 *  Exhaustive over BuiltinCharacterName. */
export const CAST_RECIPES: Readonly<Record<BuiltinCharacterName, AvatarRecipe>> = {
  michael:  { skin: 'light', hairc: [58, 42, 28],   hair: 'styleShort',  hairargs: { part: 'L' }, cloth: 'suit', c1: [58, 63, 74], tie: [170, 58, 58], brow: 'flat', mouth: 'smile', style: 'anime', ahair: 'short', bangs: 'parted', aeyes: 'round', amouth: 'grin', eyec: [96, 62, 40] },
  jim:      { skin: 'light', hairc: [92, 60, 34],   hair: 'styleFloppy', cloth: 'dressshirt', c1: [172, 196, 224], tie: [120, 130, 150], brow: 'flat', mouth: 'smile', style: 'anime', ahair: 'short', bangs: 'swept', aeyes: 'gentle', amouth: 'smile', eyec: [70, 160, 96] },
  pam:      { skin: 'light', hairc: [120, 76, 42],  hair: 'styleFrame',  hairargs: { length: 18, vol: 2 }, cloth: 'cardigan', c1: [236, 174, 192], c2: [244, 242, 238], brow: 'soft', mouth: 'smile', blush: true, lashes: true, style: 'anime', ahair: 'long', bangs: 'parted', aeyes: 'gentle', amouth: 'smile', eyec: [62, 168, 190] },
  dwight:   { skin: 'light', hairc: [64, 48, 28],   hair: 'styleShort',  hairargs: { part: 'L', recede: 1 }, cloth: 'dressshirt', c1: [184, 155, 62], tie: [120, 82, 46], glasses: true, brow: 'angry', mouth: 'neutral', style: 'anime', ahair: 'short', bangs: 'full', aeyes: 'sharp', amouth: 'line', eyec: [70, 74, 92] },
  kevin:    { skin: 'light', hairc: [58, 44, 30],   hair: 'styleBald',   cloth: 'polo', c1: [110, 140, 180], c2: [90, 120, 160], brow: 'flat', mouth: 'neutral', heavy: true, style: 'anime', ahair: 'buzz', bangs: 'none', aeyes: 'round', amouth: 'smile', eyec: [96, 62, 40] },
  angela:   { skin: 'light', hairc: [186, 154, 90], hair: 'styleBun',    cloth: 'cardigan', c1: [150, 146, 170], c2: [235, 233, 226], brow: 'angry', mouth: 'frown', lashes: true, style: 'anime', ahair: 'buns', bangs: 'parted', aeyes: 'sharp', amouth: 'line', eyec: [58, 112, 200] },
  oscar:    { skin: 'tan',   hairc: [28, 22, 18],   hair: 'styleShort',  hairargs: { part: 'L' }, cloth: 'sweater', c1: [122, 60, 74], brow: 'flat', mouth: 'smile', style: 'anime', ahair: 'short', bangs: 'swept', aeyes: 'round', amouth: 'smile', eyec: [96, 62, 40] },
  stanley:  { skin: 'dark',  hairc: [60, 54, 48],   hair: 'styleRecede', cloth: 'dressshirt', c1: [150, 120, 86], tie: [120, 78, 52], glasses: true, facial: 'mustache', brow: 'flat', mouth: 'neutral', heavy: true, style: 'anime', ahair: 'short', bangs: 'none', aeyes: 'sleepy', amouth: 'line', eyec: [96, 62, 40] },
  phyllis:  { skin: 'light', hairc: [196, 162, 110], hair: 'styleCurly', cloth: 'blouse', c1: [202, 160, 192], glasses: true, brow: 'soft', mouth: 'smile', lashes: true, heavy: true, style: 'anime', ahair: 'bob', bangs: 'parted', aeyes: 'gentle', amouth: 'smile', eyec: [58, 112, 200] },
  andy:     { skin: 'light', hairc: [74, 51, 32],   hair: 'styleShort',  hairargs: { part: 'R' }, cloth: 'polo', c1: [176, 65, 58], c2: [150, 50, 46], brow: 'raised', mouth: 'smile', style: 'anime', ahair: 'short', bangs: 'parted', aeyes: 'sparkle', amouth: 'grin', eyec: [58, 112, 200] },
  kelly:    { skin: 'tan',   hairc: [24, 18, 22],   hair: 'styleFrame',  hairargs: { length: 20, vol: 1 }, cloth: 'blouse', c1: [212, 90, 158], brow: 'soft', mouth: 'smile', blush: true, lashes: true, style: 'anime', ahair: 'long', bangs: 'full', aeyes: 'sparkle', amouth: 'cat', eyec: [140, 92, 206], extra: 'flower', extrac: [246, 150, 190] },
  ryan:     { skin: 'light', hairc: [42, 32, 24],   hair: 'styleSpiky',  cloth: 'suit', c1: [58, 58, 68], tie: [40, 40, 50], brow: 'flat', mouth: 'neutral', style: 'anime', ahair: 'spiky', bangs: 'spiky', aeyes: 'sharp', amouth: 'line', eyec: [70, 74, 92] },
  toby:     { skin: 'light', hairc: [106, 90, 66],  hair: 'styleShort',  hairargs: { part: 'L', recede: 1 }, cloth: 'dressshirt', c1: [150, 150, 120], facial: 'mustacheSm', brow: 'soft', mouth: 'frown', style: 'anime', ahair: 'short', bangs: 'parted', aeyes: 'gentle', amouth: 'dot', eyec: [96, 62, 40] },
  creed:    { skin: 'light', hairc: [170, 166, 156], hair: 'styleBald',   cloth: 'dressshirt', c1: [126, 130, 96], facial: 'stubble', brow: 'flat', mouth: 'neutral', style: 'anime', ahair: 'buzz', bangs: 'none', aeyes: 'sleepy', amouth: 'line', eyec: [70, 74, 92] },
  meredith: { skin: 'light', hairc: [154, 82, 46],  hair: 'styleMessy',  hairargs: { length: 15 }, cloth: 'blouse', c1: [176, 86, 74], brow: 'raised', mouth: 'smile', lashes: true, style: 'anime', ahair: 'wild', bangs: 'swept', aeyes: 'happy', amouth: 'grin', eyec: [70, 160, 96] },
};

/** The recipe behind any character name: a built-in, a registered custom
 *  avatar, an archetype, or Jim as the stand-in for a name nothing can draw (a
 *  deleted avatar renders as somebody rather than crashing the floor). */
export function resolveRecipe(name: OfficeCharacterName | string): AvatarRecipe {
  const builtin = (CAST_RECIPES as Record<string, AvatarRecipe | undefined>)[name];
  if (builtin) return builtin;
  if (isCustomAvatarId(name)) {
    const a = getCustomAvatar(name.slice(CUSTOM_PREFIX.length));
    if (a) return a.recipe;
  }
  const p = presetIndexOf(name);
  if (p !== null) return presetRecipe(p);
  return CAST_RECIPES.jim;
}

// ─── the season's costumes ───────────────────────────────────────────────────
// The Halloween costumes (costumes.ts) were drawn for the original 18×28
// figure and do not fit this one, so nobody wears one for now. The three
// functions stay because the floor keys its textures on them.
let costumeOverride: boolean | null = null;
export function setCostumeOverride(on: boolean | null): void { costumeOverride = on; }
export function costumesOn(): boolean { return costumeOverride === true; }
export function costumeOf(_recipe: AvatarRecipe): Costume | null { return null; }

// ─── drawings, cached ────────────────────────────────────────────────────────
// A recipe draws the same every time, so each drawing is made once. Bounded:
// the designer draws a tile per option and would otherwise hold thousands.
const CACHE_CAP = 512;
const figureCache = new Map<string, Buf>();
const portraitCache = new Map<string, Buf>();
const sceneCache = new Map<string, SceneFrames>();
function cached<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let v = cache.get(key);
  if (v === undefined) {
    if (cache.size >= CACHE_CAP) cache.clear();
    v = make();
    cache.set(key, v);
  }
  return v;
}

export interface SceneFrames { front: Buf[]; back: Buf[]; }

/** The 48×56 figure for a recipe, RGBA. `phase` 0 stands, 1 and 2 step. */
export function figureBufFor(recipe: AvatarRecipe, back = false, phase = 0): Buf {
  const m = asAnime(recipe);
  return cached(figureCache, `${recipeKey(m)}|${back ? 'b' : 'f'}${phase}`, () => drawChibi(m, { back, phase }).buf);
}

/** The 36×36 portrait for a recipe, RGBA: the head and shoulders. */
export function portraitBufFor(recipe: AvatarRecipe): Buf {
  const m = asAnime(recipe);
  return cached(portraitCache, recipeKey(m), () => {
    const fig = figureBufFor(m);
    const out = new Uint8ClampedArray(PORTRAIT_SRC * PORTRAIT_SRC * 4);
    for (let y = 0; y < PORTRAIT_SRC; y++) {
      const from = ((y + CROP_Y) * FIGURE_W + CROP_X) * 4;
      out.set(fig.subarray(from, from + PORTRAIT_SRC * 4), y * PORTRAIT_SRC * 4);
    }
    return out;
  });
}

/** The portrait for a character name. */
export function portraitBuf(name: OfficeCharacterName | string): Buf {
  return portraitBufFor(resolveRecipe(name));
}

/** The floor frames (stand, step left, step right) for a recipe, front and back. */
export function sceneFrameBufsFor(recipe: AvatarRecipe): SceneFrames {
  const m = asAnime(recipe);
  return cached(sceneCache, recipeKey(m), () => ({
    front: [0, 1, 2].map((phase) => drawChibi(m, { phase, small: true }).buf),
    back: [0, 1, 2].map((phase) => drawChibi(m, { phase, small: true, back: true }).buf)
  }));
}

/** The floor frames for a character name. */
export function sceneFrameBufs(name: OfficeCharacterName | string): SceneFrames {
  return sceneFrameBufsFor(resolveRecipe(name));
}

/** Blit an RGBA buffer nearest-neighbour at `scale`: stage at 1× on an
 *  offscreen canvas, then draw scaled with smoothing off. */
function blit(ctx: CanvasRenderingContext2D, buf: Buf, w: number, h: number, scale: number): void {
  const stage = document.createElement('canvas');
  stage.width = w; stage.height = h;
  const sctx = stage.getContext('2d')!;
  const img = sctx.createImageData(w, h);
  img.data.set(buf);
  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(stage, 0, 0, w, h, 0, 0, w * scale, h * scale);
}

/** Paint a character's portrait onto `ctx`, `scale` canvas pixels per art
 *  pixel. Draws over what is there: clear or fill the canvas first. */
export function paintPortrait(ctx: CanvasRenderingContext2D, name: OfficeCharacterName, scale = 2): void {
  blit(ctx, portraitBuf(name), PORTRAIT_SRC, PORTRAIT_SRC, scale);
}

/** Paint the portrait of a recipe that has no name yet: the designer's tiles. */
export function paintRecipe(ctx: CanvasRenderingContext2D, recipe: AvatarRecipe, scale = 2): void {
  blit(ctx, portraitBufFor(recipe), PORTRAIT_SRC, PORTRAIT_SRC, scale);
}

/** Paint the whole figure of a recipe. */
export function paintFigure(ctx: CanvasRenderingContext2D, recipe: AvatarRecipe, scale = 2, back = false, phase: 0 | 1 | 2 = 0): void {
  blit(ctx, figureBufFor(recipe, back, phase), FIGURE_W, FIGURE_H, scale);
}

/** Paint one floor frame of a recipe: `phase` 0 stand, 1 step left, 2 step right. */
export function paintSceneFrame(ctx: CanvasRenderingContext2D, recipe: AvatarRecipe, phase: 0 | 1 | 2, back: boolean, scale = 2): void {
  const frames = sceneFrameBufsFor(recipe);
  blit(ctx, (back ? frames.back : frames.front)[phase], SCENE_W, SCENE_H, scale);
}
