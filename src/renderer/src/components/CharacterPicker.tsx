import { lazy, Suspense, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SpritePortrait } from './SpritePortrait';
import { useStore } from '@/store/store';
import { OFFICE_CAST, type OfficeCharacterName } from '@/scene/office/castRoster';
import type { AccentColorName } from '@/design/tokens';
import { ARCHETYPES, type CustomAvatar, customAvatarId, isPresetAvatarId, presetAvatarId, rgbToHex } from '@shared/avatars';
import { Icon } from './Icon';

/* The designer imports the painter, so it is fetched when it is first opened. */
const CharacterDesigner = lazy(() => import('./CharacterDesigner'));

export interface CharacterPickerProps {
  value: OfficeCharacterName;
  /** `displayName` is the name the picker suggests for the agent: a cast
   *  member's name, a custom avatar's name. Undefined for a preset, so the
   *  agent keeps whatever it was already called. */
  onPick: (character: OfficeCharacterName, displayName?: string) => void;
  accent: AccentColorName;
  /** Pixels per sprite pixel on the tiles. */
  scale?: number;
  /** The preview harness has no store; it passes the list in. */
  avatars?: CustomAvatar[];
}

/**
 * The character picker: the characters this person designed (and the way into
 * the designer), then the gallery of named archetypes, then the fifteen staff
 * the app has always shipped with.
 * One component for Add Agent and Edit Agent, so the two never drift again.
 */
export function CharacterPicker({ value, onPick, accent, scale = 2, avatars: avatarsProp }: CharacterPickerProps) {
  const { t } = useTranslation();
  const storeAvatars = useStore((s) => s.avatars);
  const avatars = avatarsProp ?? storeAvatars;
  /** The original staff are a second choice now: folded unless one is worn. */
  const [castOpen, setCastOpen] = useState(() => !isPresetAvatarId(value) && !value.startsWith('custom:'));
  /** The designer: closed, making a new character, or editing a saved one. */
  const [designing, setDesigning] = useState<null | 'new' | CustomAvatar>(null);

  const tileProps = { accent, scale };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Group title={t('avatars.picker.yours')}>
        <button
          type="button"
          data-design-character
          onClick={() => setDesigning('new')}
          title={t('avatars.picker.designHint')}
          style={{
            padding: 4, border: 'none', cursor: 'pointer', width: Math.round(24 * scale) + 20,
            minWidth: 72, minHeight: Math.round(24 * scale) + 24,
            background: 'var(--cth-lemon-light)', boxShadow: 'inset 0 0 0 1px var(--cth-ink-500)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4
          }}
        >
          <Icon name="sparkle" />
          <span style={{ fontFamily: 'var(--cth-font-ui)', fontSize: 11, lineHeight: '14px', color: 'var(--cth-ink-900)', textAlign: 'center' }}>
            {t('avatars.picker.design')}
          </span>
        </button>
        {avatars.map((a) => {
          const id = customAvatarId(a.id);
          return (
            <div key={a.id} style={{ position: 'relative', display: 'flex' }}>
              <Tile
                {...tileProps}
                active={value === id}
                character={id}
                label={a.name}
                title={a.name}
                onClick={() => onPick(id, a.name)}
              />
              <button
                type="button"
                onClick={() => setDesigning(a)}
                title={t('avatars.picker.edit', { name: a.name })}
                aria-label={t('avatars.picker.edit', { name: a.name })}
                style={{
                  position: 'absolute', top: 0, insetInlineEnd: 0, width: 20, height: 20, padding: 0, border: 'none',
                  cursor: 'pointer', background: 'var(--cth-paper-100)', boxShadow: 'inset 0 0 0 1px var(--cth-ink-500)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <Icon name="edit" />
              </button>
            </div>
          );
        })}
      </Group>

      <Group title={t('avatars.picker.presets')}>
        {ARCHETYPES.map((a, n) => {
          const id = presetAvatarId(n);
          return (
            <ArchetypeCard
              key={id}
              active={value === id}
              character={id}
              name={a.name}
              theme={a.theme}
              colour={rgbToHex(a.accent)}
              onClick={() => onPick(id, a.name)}
            />
          );
        })}
      </Group>

      <Group
        title={t('avatars.picker.cast')}
        right={
          <button type="button" onClick={() => setCastOpen((o) => !o)} style={linkBtn}>
            {castOpen ? t('avatars.picker.hideCast') : t('avatars.picker.showCast', { count: OFFICE_CAST.length })}
          </button>
        }
      >
        {castOpen && OFFICE_CAST.map((c) => (
          <Tile
            key={c.name}
            {...tileProps}
            active={value === c.name}
            character={c.name}
            label={c.displayName}
            title={c.blurb}
            onClick={() => onPick(c.name, c.displayName)}
          />
        ))}
      </Group>

      {designing && (
        <Suspense fallback={null}>
          <CharacterDesigner
            avatar={designing === 'new' ? undefined : designing}
            onClose={() => setDesigning(null)}
            onSaved={(id, name) => { setDesigning(null); onPick(id, name); }}
            onDeleted={(id) => { if (value === id) onPick(OFFICE_CAST[0].name, OFFICE_CAST[0].displayName); }}
          />
        </Suspense>
      )}
    </div>
  );
}

// ─── pieces ──────────────────────────────────────────────────────────────────

const linkBtn: CSSProperties = {
  background: 'none', border: 'none', padding: 0, cursor: 'pointer',
  fontFamily: 'var(--cth-font-ui)', fontSize: 11, color: 'var(--cth-ink-700)', textDecoration: 'underline'
};

function Group({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontFamily: 'var(--cth-font-ui)', fontSize: 11, color: 'var(--cth-ink-500)' }}>{title}</span>
        {right && <span style={{ marginInlineStart: 'auto' }}>{right}</span>}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{children}</div>
    </div>
  );
}

interface TileProps {
  active: boolean;
  accent: AccentColorName;
  scale: number;
  character: OfficeCharacterName;
  label: string;
  title: string;
  onClick: () => void;
}

/** One selectable sprite. The markup and the tokens are the ones the two
 *  modals used for the cast, so the cast looks exactly as it did. */
function Tile({ active, accent, scale, character, label, title, onClick }: TileProps) {
  const boxW = Math.round(24 * scale) + 4, boxH = Math.round(24 * scale);
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        padding: 4,
        background: active ? `var(--cth-${accent}-light)` : 'var(--cth-cream-100)',
        boxShadow: active ? 'inset 0 0 0 1.5px var(--cth-ink-500)' : 'inset 0 0 0 1px var(--cth-ink-100)',
        cursor: 'pointer', border: 'none', width: boxW + 12,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2
      }}
    >
      <div style={{ width: boxW, height: boxH, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', overflow: 'hidden' }}>
        <SpritePortrait character={character} scale={scale} />
      </div>
      <span style={{
        fontSize: scale >= 2 ? 11 : 10, color: 'var(--cth-ink-700)', maxWidth: boxW + 4,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
      }}>{label}</span>
    </button>
  );
}

/** One archetype, the way a character card shows it: the portrait on a dark
 *  card, then its name and its theme in its own colour. */
function ArchetypeCard({ active, character, name, theme, colour, onClick }: {
  active: boolean; character: OfficeCharacterName; name: string; theme: string; colour: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-archetype={character}
      aria-pressed={active}
      onClick={onClick}
      title={`${name} · ${theme}`}
      style={{
        width: 84, padding: '6px 2px 4px', border: 'none', cursor: 'pointer', background: '#2c2640',
        boxShadow: active ? `inset 0 0 0 2px ${colour}, 0 0 0 2px var(--cth-ink-900)` : 'inset 0 0 0 1px #45405c',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2
      }}
    >
      <SpritePortrait character={character} size={54} />
      <span style={{ fontFamily: 'var(--cth-font-ui)', fontSize: 11, lineHeight: '14px', color: '#f4f0ff' }}>{name}</span>
      <span style={{
        fontFamily: 'var(--cth-font-ui)', fontSize: 9, lineHeight: '12px', color: colour, maxWidth: 80,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
      }}>{theme}</span>
    </button>
  );
}
