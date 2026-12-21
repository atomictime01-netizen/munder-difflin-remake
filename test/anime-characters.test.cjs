'use strict';
// The chibi characters: the recipe fields behind them (src/shared/avatars.ts),
// the named archetypes, and what the painter draws for them (chibiArt.ts,
// through portraitArt.ts).

const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');

const av = loadTs('src/shared/avatars.ts');
const art = loadTs('src/renderer/src/scene/office/portraitArt.ts');
const chibi = loadTs('src/renderer/src/scene/office/chibiArt.ts');

const BASE = {
  style: 'anime', skin: 'light', hair: 'styleShort', hairc: [214, 92, 160], cloth: 'tee', c1: [74, 122, 200],
  ahair: 'short', bangs: 'swept', aeyes: 'round', amouth: 'smile', eyec: [58, 112, 200]
};
const hex = (buf) => Buffer.from(buf).toString('hex');
const figure = (r, back) => hex(art.figureBufFor(r, back));
const px = (buf, w, x, y) => [buf[(y * w + x) * 4], buf[(y * w + x) * 4 + 1], buf[(y * w + x) * 4 + 2], buf[(y * w + x) * 4 + 3]];

test('an anime recipe keeps its fields through normalizeRecipe, and only known values', () => {
  const r = av.normalizeRecipe({ ...BASE, extra: 'ribbon', extrac: [1, 2, 3], tips: [9, 9, 9], blush: true, legs: 'skirt' });
  assert.equal(r.style, 'anime');
  assert.deepEqual([r.ahair, r.bangs, r.aeyes, r.amouth, r.extra, r.legs], ['short', 'swept', 'round', 'smile', 'ribbon', 'skirt']);
  assert.deepEqual(r.extrac, [1, 2, 3]);
  assert.deepEqual(r.tips, [9, 9, 9]);

  const odd = av.normalizeRecipe({ ...BASE, ahair: 'mullet', aeyes: 7, extra: 'jetpack', tips: 'red', legs: 'kilt' });
  assert.equal(odd.ahair, 'short', 'an unknown hair falls back to the default');
  assert.equal(odd.aeyes, 'round');
  assert.equal(odd.extra, undefined);
  assert.equal(odd.tips, undefined);
  assert.equal(odd.legs, undefined);
});

test('the anime fields are dropped from a recipe that is not anime', () => {
  const r = av.normalizeRecipe({ ...BASE, style: 'classic', extra: 'crown', legs: 'skirt' });
  assert.equal(r.style, undefined);
  assert.equal(r.ahair, undefined);
  assert.equal(r.extra, undefined);
  assert.equal(r.legs, undefined);
});

test('the cache key changes with every anime field, and an original recipe keeps its key', () => {
  const k = av.recipeKey(BASE);
  for (const patch of [{ ahair: 'bob' }, { bangs: 'full' }, { aeyes: 'wink' }, { amouth: 'cat' }, { extra: 'crown' }, { extrac: [1, 1, 1] }, { tips: [2, 2, 2] }, { legs: 'skirt' }]) {
    assert.notEqual(av.recipeKey({ ...BASE, ...patch }), k, JSON.stringify(patch));
  }
  const classic = { skin: 'light', hair: 'styleShort', hairc: [58, 42, 28], cloth: 'suit', c1: [58, 63, 74] };
  assert.ok(!av.recipeKey(classic).includes('anime'));
  assert.equal(av.recipeKey(classic).split('|').length, 22);
});

test('a recipe from before the anime look is read as an anime one, once', () => {
  const classic = { skin: 'tan', hair: 'styleBun', hairc: [58, 42, 28], cloth: 'suit', c1: [58, 63, 74], glasses: true };
  const a = av.asAnime(classic);
  assert.equal(a.style, 'anime');
  assert.equal(a.ahair, 'buns');
  assert.deepEqual([a.skin, a.cloth, a.glasses], ['tan', 'suit', true], 'its skin, outfit and glasses are kept');
  assert.equal(av.recipeKey(av.asAnime(a)), av.recipeKey(a), 'converting twice changes nothing');
  assert.equal(av.recipeKey(av.normalizeRecipe(a)), av.recipeKey(a), 'and it survives a save');
});

test('the dice are seeded and roll characters the designer can show', () => {
  assert.deepEqual(av.randomAnimeRecipe(42), av.randomAnimeRecipe(42));
  assert.notDeepEqual(av.randomAnimeRecipe(42), av.randomAnimeRecipe(43));
  for (let seed = 1; seed <= 200; seed++) {
    const r = av.randomAnimeRecipe(seed);
    assert.equal(r.style, 'anime');
    assert.ok(av.ANIME_OUTFITS.includes(r.cloth), `seed ${seed}`);
    if (av.ONE_PIECE.has(r.cloth)) assert.equal(r.legs, undefined, `seed ${seed}: a one-piece has no legs option`);
    assert.equal(av.recipeKey(av.normalizeRecipe(r)), av.recipeKey(r), `seed ${seed} is unchanged by normalizeRecipe`);
  }
});

test('the archetypes: twenty four named originals, boys and girls, each its own drawing', () => {
  assert.equal(av.ARCHETYPES.length, 24);
  assert.equal(av.PRESET_COUNT, 24);
  const names = new Set(), themes = new Set(), drawings = new Set();
  av.ARCHETYPES.forEach((a, i) => {
    assert.match(a.name, /^[A-Z][a-z]+$/, `archetype ${i} has a plain name`);
    assert.ok(a.theme.length > 2 && a.theme.length <= 16, `${a.name}: the theme fits its card`);
    assert.equal(a.accent.length, 3);
    assert.equal(a.recipe.style, 'anime');
    assert.ok(av.ANIME_OUTFITS.includes(a.recipe.cloth), `${a.name} wears a designer outfit`);
    assert.equal(av.recipeKey(av.normalizeRecipe(a.recipe)), av.recipeKey(a.recipe), `${a.name} is unchanged by normalizeRecipe`);
    assert.equal(av.presetRecipe(i), a.recipe, 'preset:<n> is the nth archetype');
    assert.equal(av.presetArchetype(i), a);
    names.add(a.name); themes.add(a.theme); drawings.add(figure(a.recipe));
  });
  assert.equal(names.size, 24, 'no two share a name');
  assert.equal(themes.size, 24, 'no two share a theme');
  assert.equal(drawings.size, 24, 'no two look the same');
  // out of range clamps instead of throwing: a stored preset:<n> always draws
  assert.equal(av.presetRecipe(999), av.ARCHETYPES[23].recipe);
  assert.equal(av.presetRecipe(-3), av.ARCHETYPES[0].recipe);
  // both kinds of character are in the gallery
  const legs = av.ARCHETYPES.map((a) => (av.ONE_PIECE.has(a.recipe.cloth) ? 'one-piece' : a.recipe.legs ?? av.defaultLegs(a.recipe.cloth)));
  assert.ok(legs.filter((l) => l === 'trousers' || l === 'shorts').length >= 10, 'at least ten in trousers or shorts');
  assert.ok(legs.filter((l) => l === 'skirt' || l === 'one-piece').length >= 8, 'at least eight in a skirt or a dress');
});

test('every outfit the designer offers is a garment the painter knows', () => {
  for (const c of av.ANIME_OUTFITS) assert.ok(av.CLOTHS.includes(c), c);
  for (const c of av.ONE_PIECE) assert.ok(av.CLOTHS.includes(c), c);
});

test('every option draws, and draws something of its own', () => {
  const groups = {
    ahair: av.ANIME_HAIR, bangs: av.ANIME_BANGS, aeyes: av.ANIME_EYES, amouth: av.ANIME_MOUTHS, extra: av.ANIME_EXTRAS,
    cloth: av.CLOTHS, legs: av.ANIME_LEGS, skin: av.SKINS
  };
  for (const [field, values] of Object.entries(groups)) {
    const seen = new Map();
    for (const v of values) {
      // the fringes are told apart on long hair; three garments from the
      // original look are drawn as a close relative on purpose
      if (field === 'cloth' && ['shirt_open', 'shirt_w', 'blazer_w'].includes(v)) continue;
      const r = { ...BASE, ahair: field === 'bangs' ? 'long' : BASE.ahair, c2: [240, 148, 62], tie: [224, 60, 70], [field]: v };
      const buf = art.figureBufFor(r);
      assert.equal(buf.length, 48 * 56 * 4, `${field}=${v} is a 48×56 figure`);
      const h = hex(buf);
      assert.ok(!seen.has(h), `${field}=${v} draws the same as ${field}=${seen.get(h)}`);
      seen.set(h, v);
    }
  }
  assert.notEqual(figure({ ...BASE, extra: undefined }), figure({ ...BASE, extra: 'ahoge' }));
  assert.notEqual(figure({ ...BASE, glasses: true }), figure(BASE));
  assert.notEqual(figure({ ...BASE, blush: true }), figure(BASE));
  assert.notEqual(figure({ ...BASE, ahair: 'long', tips: [86, 178, 232] }), figure({ ...BASE, ahair: 'long' }));
  assert.notEqual(figure({ ...BASE, pants: [222, 68, 72] }), figure(BASE));
});

test('the figure is a chibi: a head half its height, big eyes in the eye colour, a dark outline', () => {
  const buf = art.figureBufFor(BASE);
  const rowHas = (y) => { for (let x = 0; x < 48; x++) if (buf[(y * 48 + x) * 4 + 3]) return true; return false; };
  let top = 0; while (!rowHas(top)) top++;
  let bottom = 55; while (!rowHas(bottom)) bottom--;
  assert.ok(bottom - top >= 44, 'the figure fills its frame');
  // the chin is at row 35: the head is more than half of the figure
  assert.ok((35 - top) / (bottom - top) > 0.5);
  // round eyes: iris at (16,27) and its mirror, a white highlight at (16,25)
  assert.deepEqual(px(buf, 48, 16, 27), [58, 112, 200, 255]);
  assert.deepEqual(px(buf, 48, 31, 27), [58, 112, 200, 255]);
  assert.deepEqual(px(buf, 48, 16, 25), [255, 255, 255, 255]);
  // every drawn pixel on the edge of the figure is dark: the outline
  for (let y = 0; y < 56; y++) {
    let x = 0; while (x < 48 && !buf[(y * 48 + x) * 4 + 3]) x++;
    if (x === 48) continue;
    const [r, g, b] = px(buf, 48, x, y);
    assert.ok(r + g + b < 250, `row ${y}: the leftmost pixel (${r},${g},${b}) is outline`);
  }
});

test('the portrait is the head and shoulders cut from the figure', () => {
  const fig = art.figureBufFor(BASE), tile = art.portraitBufFor(BASE);
  assert.equal(art.PORTRAIT_SRC, 36);
  assert.equal(tile.length, 36 * 36 * 4);
  for (const [x, y] of [[0, 0], [10, 26], [18, 20], [35, 35]]) assert.deepEqual(px(tile, 36, x, y), px(fig, 48, x + 6, y + 1));
  // the eyes are in it
  assert.deepEqual(px(tile, 36, 10, 26), [58, 112, 200, 255]);
  // a hat is not cut off at the top: nothing is drawn above the tile
  for (const extra of av.ANIME_EXTRAS) {
    const hat = art.figureBufFor({ ...BASE, extra });
    for (let x = 0; x < 48; x++) for (let y = 0; y < 1; y++) assert.equal(hat[(y * 48 + x) * 4 + 3], 0, `${extra}: nothing is drawn above the portrait`);
  }
});

test('the floor figure is the same character at half size, front and back, three steps each', () => {
  assert.equal(art.SCENE_W, 24); assert.equal(art.SCENE_H, 28);
  for (const h of av.ANIME_HAIR) {
    const f = art.sceneFrameBufsFor({ ...BASE, ahair: h, extra: 'catears' });
    assert.equal(f.front.length, 3); assert.equal(f.back.length, 3);
    for (const b of [...f.front, ...f.back]) assert.equal(b.length, 24 * 28 * 4, h);
    assert.notEqual(hex(f.front[0]), hex(f.back[0]), `${h}: back differs from front`);
    assert.notEqual(hex(f.front[1]), hex(f.front[2]), `${h}: the two steps differ`);
    assert.notEqual(hex(f.front[0]), hex(f.front[1]), `${h}: a step differs from standing`);
    // no face on the back of the head: nothing there is the eye colour
    const back = f.back[0];
    for (let y = 9; y <= 17; y++) for (let x = 6; x <= 17; x++) assert.notDeepEqual(px(back, 24, x, y).slice(0, 3), [58, 112, 200], `${h} back (${x},${y})`);
    // the small face has eyes in the eye colour too
    let iris = 0;
    for (let y = 11; y <= 15; y++) for (let x = 6; x <= 17; x++) if (px(f.front[0], 24, x, y).slice(0, 3).join() === '58,112,200') iris++;
    assert.ok(iris >= 2, `${h}: both eyes show on the floor`);
  }
  // and the big figure has a back as well
  assert.notEqual(figure(BASE, true), figure(BASE, false));
});

test('the painter draws the same recipe the same way every time, at both sizes', () => {
  const a = chibi.drawChibi(av.asAnime(BASE)), b = chibi.drawChibi(av.asAnime({ ...BASE }));
  assert.deepEqual([a.w, a.h], [48, 56]);
  assert.equal(hex(a.buf), hex(b.buf));
  const s = chibi.drawChibi(av.asAnime(BASE), { small: true });
  assert.deepEqual([s.w, s.h], [24, 28]);
});

test('the original staff are drawn as chibis too, each one differently', () => {
  const seen = new Set();
  for (const [name, r] of Object.entries(art.CAST_RECIPES)) {
    assert.equal(r.style, 'anime', name);
    assert.ok(av.normalizeRecipe(r), `${name} is a valid recipe`);
    assert.equal(art.resolveRecipe(name), r);
    seen.add(figure(r));
  }
  assert.equal(seen.size, Object.keys(art.CAST_RECIPES).length);
  // a name nothing can draw still draws somebody; an archetype resolves by number
  assert.equal(art.resolveRecipe('custom:nobody'), art.CAST_RECIPES.jim);
  assert.equal(art.resolveRecipe('preset:4'), av.ARCHETYPES[4].recipe);
});

test('every option the designer shows has a name in the English strings', () => {
  const d = loadTs('src/renderer/src/i18n/locales/en.json').avatars.designer;
  const groups = {
    hair: av.ANIME_HAIR, bangs: av.ANIME_BANGS, eyes: av.ANIME_EYES, mouth: av.ANIME_MOUTHS, extra: av.ANIME_EXTRAS,
    outfit: av.ANIME_OUTFITS, legs: av.ANIME_LEGS
  };
  for (const [group, ids] of Object.entries(groups)) {
    assert.equal(typeof d[group], 'object', `${group} is a group of names, not one string`);
    for (const id of ids) assert.equal(typeof d[group][id], 'string', `avatars.designer.${group}.${id}`);
  }
  for (const k of ['hair', 'face', 'outfit', 'extras']) assert.equal(typeof d.tabs[k], 'string', `tab ${k}`);
  for (const k of ['bangsLabel', 'eyesLabel', 'mouthLabel', 'legsLabel']) assert.equal(typeof d[k], 'string', k);
});
