import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SpritePortrait } from './SpritePortrait';
import { useStore, type Agent } from '@/store/store';
import { CUSTOM_PREFIX, isCustomAvatarId } from '@shared/avatars';

/* The designer imports the painter, so it is fetched when it is first opened. */
const CharacterDesigner = lazy(() => import('./CharacterDesigner'));

/**
 * The portrait in an agent's header, as a button: click it to change how the
 * agent looks. An agent already wearing a character this person designed
 * edits that character; anyone else gets a new one that starts as their
 * current look and is put on them when it is saved.
 */
export function AgentLookButton({ agent }: { agent: Pick<Agent, 'id' | 'name' | 'character' | 'accent'> }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const updateAgent = useStore((s) => s.updateAgent);
  const own = useStore((s) => (isCustomAvatarId(agent.character)
    ? s.avatars.find((a) => a.id === agent.character.slice(CUSTOM_PREFIX.length))
    : undefined));
  const label = t('avatars.picker.changeLook', { name: agent.name });
  return (
    <>
      <button
        type="button"
        data-agent-look
        onClick={() => setOpen(true)}
        title={label}
        aria-label={label}
        style={{
          width: 32, height: 32, padding: 0, border: 'none', cursor: 'pointer',
          background: `var(--cth-${agent.accent}-light)`,
          boxShadow: 'inset 0 0 0 1px var(--cth-ink-300)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'center', overflow: 'hidden',
          flexShrink: 0
        }}
      >
        <SpritePortrait character={agent.character} scale={1} />
      </button>
      {open && (
        <Suspense fallback={null}>
          <CharacterDesigner
            avatar={own}
            startFrom={own ? undefined : agent.character}
            onClose={() => setOpen(false)}
            onSaved={(id) => { updateAgent(agent.id, { character: id }); setOpen(false); }}
            onDeleted={() => updateAgent(agent.id, { character: 'jim' })}
          />
        </Suspense>
      )}
    </>
  );
}
