/**
 * The character designer: build a chibi character part by part and keep it.
 *
 * A character is an AvatarRecipe (src/shared/avatars.ts) with `style: 'anime'`.
 * This screen edits one in memory, draws it live through the same painter the
 * floor and the cards use, and saves it as a custom avatar in config.json
 * (`window.cth.saveAvatar`), after which any agent can wear it as
 * `custom:<id>`.
 *
 * Every option tile is a small portrait of THIS character with that one option
 * applied, so choosing is looking, not reading. The dice roll a whole new
 * character; each tab has its own shuffle for when only the hair is wrong.
 *
 * Loaded lazily (CharacterPicker, AgentLookButton): it imports the painter,
 * which the startup graph deliberately does not.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { PixelPanel } from './PixelPanel';
import { PixelButton } from './PixelButton';
import { Icon } from './Icon';
import { useStore } from '@/store/store';
import {
  FIGURE_H, FIGURE_W, PORTRAIT_SRC, SCENE_H, SCENE_W, SKIN_SWATCHES, paintFigure, paintRecipe, paintSceneFrame,
  resolveRecipe
} from '@/scene/office/portraitArt';
import {
  type AvatarRecipe, type CustomAvatar, type CustomAvatarId, type RGB,
  ANIME_ACCENT_COLOURS, ANIME_BANGS, ANIME_CLOTH_COLOURS, ANIME_EXTRAS, ANIME_EYES, ANIME_EYE_COLOURS,
  ANIME_HAIR, ANIME_HAIR_COLOURS, ANIME_LEGS, ANIME_MOUTHS, ANIME_OUTFITS, HAS_C2, HAS_TIE, MAX_AVATAR_NAME,
  MAX_CUSTOM_AVATARS, ONE_PIECE, SKINS, asAnime, customAvatarId, defaultLegs, randomAnimeRecipe, recipeKey,
  rgbToHex, sanitizeAvatarName
} from '@shared/avatars';
import './characterDesigner.css';

export interface CharacterDesignerProps {
  /** Edit this saved character. Omit to make a new one. */
  avatar?: CustomAvatar;
  /** A new character starts as this one's look (a cast member, a preset). */
  startFrom?: string;
  onClose: () => void;
  onSaved: (id: CustomAvatarId, name: string) => void;
  onDeleted?: (id: CustomAvatarId) => void;
}

const NAME_IDEAS = ['Aiko', 'Ren', 'Yuki', 'Haru', 'Sora', 'Mio', 'Kai', 'Nao', 'Rin', 'Tomo', 'Hina', 'Riku', 'Momo', 'Kira', 'Taro', 'Emi'];
const randomName = (): string => NAME_IDEAS[Math.floor(Math.random() * NAME_IDEAS.length)];
const newSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

type Tab = 'hair' | 'face' | 'outfit' | 'extras';
const TABS: Tab[] = ['hair', 'face', 'outfit', 'extras'];
/** What each tab's shuffle rolls. */
const TAB_FIELDS: Record<Tab, (keyof AvatarRecipe)[]> = {
  hair: ['ahair', 'bangs', 'hairc', 'tips'],
  face: ['skin', 'aeyes', 'eyec', 'amouth', 'blush', 'glasses'],
  outfit: ['cloth', 'c1', 'c2', 'tie', 'pants', 'legs'],
  extras: ['extra', 'extrac']
};

const sameRgb = (a: RGB | undefined, b: RGB | undefined): boolean =>
  !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export default function CharacterDesigner({ avatar, startFrom, onClose, onSaved, onDeleted }: CharacterDesignerProps) {
  const { t } = useTranslation();
  const [recipe, setRecipe] = useState<AvatarRecipe>(() =>
    avatar ? asAnime(avatar.recipe) : startFrom ? asAnime(resolveRecipe(startFrom)) : randomAnimeRecipe(newSeed()));
  const [name, setName] = useState(() => avatar?.name ?? randomName());
  /** Still the name the designer suggested: the dice may replace it. */
  const [nameIsOurs, setNameIsOurs] = useState(!avatar);
  const [tab, setTab] = useState<Tab>('hair');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Bumped by the dice, to replay the preview's little hop. */
  const [rolls, setRolls] = useState(0);

  const patch = (p: Partial<AvatarRecipe>): void => setRecipe((r) => {
    const next: AvatarRecipe = { ...r, ...p };
    for (const k of Object.keys(p) as (keyof AvatarRecipe)[]) if (next[k] === undefined) delete next[k];
    return next;
  });

  const surprise = (): void => {
    setRecipe(randomAnimeRecipe(newSeed()));
    if (nameIsOurs) setName(randomName());
    setRolls((n) => n + 1);
  };
  const shuffleTab = (): void => {
    const rolled = randomAnimeRecipe(newSeed());
    const p: Partial<AvatarRecipe> = {};
    for (const k of TAB_FIELDS[tab]) (p as Record<string, unknown>)[k] = rolled[k];
    patch(p);
    setRolls((n) => n + 1);
  };

  // Escape closes. Captured, and stopped, so a dialog underneath stays open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const save = async (): Promise<void> => {
    if (busy) return;
    setBusy(true); setError(null);
    const finalName = sanitizeAvatarName(name) || randomName();
    try {
      const before = new Set(useStore.getState().avatars.map((a) => a.id));
      const cfg = await window.cth.saveAvatar({ id: avatar?.id, name: finalName, recipe });
      const list: CustomAvatar[] = cfg.avatars ?? [];
      useStore.getState().setAvatars(list);
      const saved = avatar ? list.find((a) => a.id === avatar.id) : list.find((a) => !before.has(a.id)) ?? list[list.length - 1];
      if (!saved) throw new Error('not saved');
      onSaved(customAvatarId(saved.id), saved.name);
    } catch (e) {
      const limit = e instanceof Error && /avatar limit/.test(e.message);
      setError(limit ? t('avatars.designer.limit', { count: MAX_CUSTOM_AVATARS }) : t('avatars.designer.saveFailed'));
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    if (!avatar || busy) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true);
    try {
      const cfg = await window.cth.deleteAvatar(avatar.id);
      useStore.getState().setAvatars(cfg.avatars ?? []);
      onDeleted?.(customAvatarId(avatar.id));
      onClose();
    } catch {
      setError(t('avatars.designer.saveFailed'));
      setBusy(false);
    }
  };

  const hasC2 = HAS_C2.has(recipe.cloth), hasTie = HAS_TIE.has(recipe.cloth);
  const legs = recipe.legs ?? defaultLegs(recipe.cloth);
  const o = (group: string, id: string): string => t(`avatars.designer.${group}.${id}`);

  return createPortal(
    <div
      className="cd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t(avatar ? 'avatars.designer.editTitle' : 'avatars.designer.title')}
      // A portal still bubbles React events to the dialog that opened it, whose
      // backdrop closes on click: nothing in here may reach it.
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div style={{ width: 920, maxWidth: '96vw' }}>
        <PixelPanel
          variant="dialog"
          title={t(avatar ? 'avatars.designer.editTitle' : 'avatars.designer.title').toUpperCase()}
          noPadding
        >
          <div className="cd-body">
            {/* ── the stage ── */}
            <div className="cd-left">
              <div className="cd-stage">
                <div key={rolls} className="cd-hop">
                  <RecipeCanvas recipe={recipe} scale={3} view="figure" />
                </div>
                <div className="cd-walkers">
                  <Walker recipe={recipe} view="front" label={t('avatars.designer.front')} />
                  <Walker recipe={recipe} view="back" label={t('avatars.designer.back')} />
                </div>
              </div>
              <label className="cd-label" htmlFor="cd-name">{t('avatars.designer.name')}</label>
              <input
                id="cd-name"
                className="cd-input"
                value={name}
                maxLength={MAX_AVATAR_NAME}
                placeholder={t('avatars.designer.namePlaceholder')}
                onChange={(e) => { setName(e.target.value); setNameIsOurs(false); }}
              />
              <PixelButton variant="primary" size="lg" fullWidth onClick={surprise} dataAttrs={{ 'data-cd-surprise': '' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="sparkle" />{t('avatars.designer.surprise')}
                </span>
              </PixelButton>
            </div>

            {/* ── the parts ── */}
            <div className="cd-right">
              <div className="cd-tabs" role="tablist">
                {TABS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    data-cd-tab={k}
                    className={`cd-tab${tab === k ? ' is-on' : ''}`}
                    onClick={() => setTab(k)}
                  >{t(`avatars.designer.tabs.${k}`)}</button>
                ))}
                <button type="button" className="cd-shuffle" onClick={shuffleTab} title={t('avatars.designer.shuffle')}>
                  <Icon name="sparkle" />{t('avatars.designer.shuffle')}
                </button>
              </div>

              <div className="cd-parts" role="tabpanel">
                {tab === 'hair' && <>
                  <Group label={t('avatars.designer.hairStyle')}>
                    {ANIME_HAIR.map((v) => (
                      <OptionTile key={v} label={o('hair', v)} active={recipe.ahair === v} recipe={{ ...recipe, ahair: v }} crop="head" onClick={() => patch({ ahair: v })} />
                    ))}
                  </Group>
                  <Group label={t('avatars.designer.bangsLabel')}>
                    {ANIME_BANGS.map((v) => (
                      <OptionTile key={v} label={o('bangs', v)} active={recipe.bangs === v} recipe={{ ...recipe, bangs: v }} crop="head" onClick={() => patch({ bangs: v })} />
                    ))}
                  </Group>
                  <Swatches label={t('avatars.designer.hairColour')} colours={ANIME_HAIR_COLOURS} value={recipe.hairc} onPick={(c) => patch({ hairc: c })} />
                  <Swatches label={t('avatars.designer.tips')} colours={ANIME_HAIR_COLOURS} value={recipe.tips} onPick={(c) => patch({ tips: c })} onNone={() => patch({ tips: undefined })} />
                </>}

                {tab === 'face' && <>
                  <div className="cd-group">
                    <span className="cd-label">{t('avatars.designer.skin')}</span>
                    <div className="cd-swatches">
                      {SKINS.map((k, i) => (
                        <button
                          key={k}
                          type="button"
                          className={`cd-swatch${recipe.skin === k ? ' is-on' : ''}`}
                          style={{ background: rgbToHex(SKIN_SWATCHES[k]) }}
                          aria-label={t('avatars.designer.colourN', { n: i + 1 })}
                          aria-pressed={recipe.skin === k}
                          onClick={() => patch({ skin: k })}
                        />
                      ))}
                    </div>
                  </div>
                  <Group label={t('avatars.designer.eyesLabel')}>
                    {ANIME_EYES.map((v) => (
                      <OptionTile key={v} label={o('eyes', v)} active={recipe.aeyes === v} recipe={{ ...recipe, aeyes: v }} crop="head" onClick={() => patch({ aeyes: v })} />
                    ))}
                  </Group>
                  <Swatches label={t('avatars.designer.eyeColour')} colours={ANIME_EYE_COLOURS} value={recipe.eyec} onPick={(c) => patch({ eyec: c })} />
                  <Group label={t('avatars.designer.mouthLabel')}>
                    {ANIME_MOUTHS.map((v) => (
                      <OptionTile key={v} label={o('mouth', v)} active={recipe.amouth === v} recipe={{ ...recipe, amouth: v }} crop="head" onClick={() => patch({ amouth: v })} />
                    ))}
                  </Group>
                  <div className="cd-group">
                    <span className="cd-label">{t('avatars.designer.details')}</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Toggle label={t('avatars.designer.blush')} on={!!recipe.blush} onChange={(v) => patch({ blush: v || undefined })} />
                      <Toggle label={t('avatars.designer.glasses')} on={!!recipe.glasses} onChange={(v) => patch({ glasses: v || undefined })} />
                    </div>
                  </div>
                </>}

                {tab === 'outfit' && <>
                  <Group label={t('avatars.designer.garment')}>
                    {ANIME_OUTFITS.map((v) => (
                      <OptionTile key={v} label={o('outfit', v)} active={recipe.cloth === v} recipe={{ ...recipe, cloth: v, legs: undefined }} crop="body" onClick={() => patch({ cloth: v, legs: undefined })} />
                    ))}
                  </Group>
                  {!ONE_PIECE.has(recipe.cloth) && (
                    <Group label={t('avatars.designer.legsLabel')}>
                      {ANIME_LEGS.map((v) => (
                        <OptionTile key={v} label={o('legs', v)} active={legs === v} recipe={{ ...recipe, legs: v }} crop="body" onClick={() => patch({ legs: v })} />
                      ))}
                    </Group>
                  )}
                  <Swatches label={t('avatars.designer.colour1')} colours={ANIME_CLOTH_COLOURS} value={recipe.c1} onPick={(c) => patch({ c1: c })} />
                  {hasC2 && <Swatches label={t('avatars.designer.colour2')} colours={ANIME_CLOTH_COLOURS} value={recipe.c2} onPick={(c) => patch({ c2: c })} />}
                  {hasTie && <Swatches label={t('avatars.designer.scarf')} colours={ANIME_ACCENT_COLOURS} value={recipe.tie} onPick={(c) => patch({ tie: c })} onNone={() => patch({ tie: undefined })} />}
                  <Swatches label={t('avatars.designer.bottoms')} colours={ANIME_CLOTH_COLOURS} value={recipe.pants} onPick={(c) => patch({ pants: c })} />
                </>}

                {tab === 'extras' && <>
                  <Group label={t('avatars.designer.accessory')}>
                    <OptionTile label={t('avatars.designer.none')} active={!recipe.extra} recipe={{ ...recipe, extra: undefined }} crop="head" onClick={() => patch({ extra: undefined })} />
                    {ANIME_EXTRAS.map((v) => (
                      <OptionTile key={v} label={o('extra', v)} active={recipe.extra === v} recipe={{ ...recipe, extra: v }} crop="head" onClick={() => patch({ extra: v })} />
                    ))}
                  </Group>
                  <Swatches label={t('avatars.designer.accessoryColour')} colours={ANIME_ACCENT_COLOURS} value={recipe.extrac} onPick={(c) => patch({ extrac: c })} />
                </>}
              </div>
            </div>
          </div>

          <div className="cd-foot">
            {avatar && (
              <PixelButton variant="destructive" size="md" onClick={() => void remove()} disabled={busy}>
                {confirmDelete ? t('avatars.designer.deleteConfirm') : t('avatars.designer.delete')}
              </PixelButton>
            )}
            {error && <span role="alert" className="cd-error">{error}</span>}
            <span style={{ marginInlineStart: 'auto' }} />
            <PixelButton variant="ghost" size="md" onClick={onClose} disabled={busy}>{t('avatars.designer.cancel')}</PixelButton>
            <PixelButton variant="primary" size="md" onClick={() => void save()} disabled={busy} dataAttrs={{ 'data-cd-save': '' }}>
              {busy ? t('avatars.designer.saving') : t('avatars.designer.save')}
            </PixelButton>
          </div>
        </PixelPanel>
      </div>
    </div>,
    document.body
  );
}

// ─── pieces ──────────────────────────────────────────────────────────────────

type View = 'bust' | 'figure' | 'front' | 'back';
const VIEW_SIZE: Record<View, [number, number]> = {
  bust: [PORTRAIT_SRC, PORTRAIT_SRC], figure: [FIGURE_W, FIGURE_H], front: [SCENE_W, SCENE_H], back: [SCENE_W, SCENE_H]
};

/** One drawing of a recipe: its portrait, the whole figure, or a frame of the
 *  small figure that walks the office floor. */
function RecipeCanvas({ recipe, scale, view = 'bust', phase = 0 }: { recipe: AvatarRecipe; scale: number; view?: View; phase?: 0 | 1 | 2 }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const key = recipeKey(recipe);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (view === 'bust') paintRecipe(ctx, recipe, scale);
    else if (view === 'figure') paintFigure(ctx, recipe, scale);
    else paintSceneFrame(ctx, recipe, phase, view === 'back', scale);
    // `key` stands for the recipe: two objects that draw the same do not repaint.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, scale, view, phase]);
  const w = VIEW_SIZE[view][0] * scale, h = VIEW_SIZE[view][1] * scale;
  return <canvas ref={ref} width={w} height={h} style={{ width: w, height: h, imageRendering: 'pixelated', display: 'block' }} />;
}

const STILL = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const WALK: (0 | 1 | 2)[] = [0, 1, 0, 2];

/** The figure as it walks the floor, stepping in place. */
function Walker({ recipe, view, label }: { recipe: AvatarRecipe; view: 'front' | 'back'; label: string }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (STILL) return;
    const id = setInterval(() => setStep((s) => (s + 1) % WALK.length), 240);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="cd-walker">
      <RecipeCanvas recipe={recipe} scale={3} view={view} phase={WALK[step]} />
      <span>{label}</span>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="cd-group">
      <span className="cd-label">{label}</span>
      <div className="cd-tiles">{children}</div>
    </div>
  );
}

/** A choice, drawn as this character wearing it. `crop` shows the head or the
 *  whole figure, whichever the option changes. */
function OptionTile({ label, active, recipe, crop, onClick }: {
  label: string; active: boolean; recipe: AvatarRecipe; crop: 'head' | 'body'; onClick: () => void;
}) {
  return (
    <button type="button" className={`cd-tile${active ? ' is-on' : ''}`} aria-pressed={active} title={label} onClick={onClick}>
      {crop === 'head'
        ? <RecipeCanvas recipe={recipe} scale={2} />
        : <RecipeCanvas recipe={recipe} scale={1.5} view="figure" />}
      <span className="cd-tile-name">{label}</span>
    </button>
  );
}

function Swatches({ label, colours, value, onPick, onNone }: {
  label: string; colours: RGB[]; value: RGB | undefined; onPick: (c: RGB) => void; onNone?: () => void;
}) {
  const { t } = useTranslation();
  const inList = useMemo(() => colours.some((c) => sameRgb(c, value)), [colours, value]);
  return (
    <div className="cd-group">
      <span className="cd-label">{label}</span>
      <div className="cd-swatches">
        {onNone && (
          <button type="button" className={`cd-swatch cd-swatch-none${!value ? ' is-on' : ''}`} aria-pressed={!value} title={t('avatars.designer.none')} aria-label={t('avatars.designer.none')} onClick={onNone} />
        )}
        {colours.map((c, i) => (
          <button
            key={c.join('.')}
            type="button"
            className={`cd-swatch${sameRgb(c, value) ? ' is-on' : ''}`}
            style={{ background: rgbToHex(c) }}
            aria-label={t('avatars.designer.colourN', { n: i + 1 })}
            aria-pressed={sameRgb(c, value)}
            onClick={() => onPick(c)}
          />
        ))}
        <label className={`cd-swatch cd-swatch-any${value && !inList ? ' is-on' : ''}`} title={t('avatars.designer.custom')}>
          <input
            type="color"
            aria-label={t('avatars.designer.custom')}
            value={rgbToHex(value ?? colours[0])}
            onChange={(e) => onPick(hexToRgb(e.target.value))}
          />
        </label>
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`cd-toggle${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      <span className="cd-check">{on && <Icon name="check" />}</span>{label}
    </button>
  );
}
