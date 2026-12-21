import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '@/store/store';
import { useAgent } from '@/store/useAgent';
import { modelWord } from '@/store/config';
import { buildProjectMap, type ProjectRoom } from '@shared/projectRooms';
import { actionWords } from '@shared/floorActionWord';
import { PixelPanel } from './PixelPanel';
import { PixelBadge, type StatusKind } from './PixelBadge';
import { SpritePortrait } from './SpritePortrait';
import { EngineMark } from './EngineMark';

/**
 * THE PROJECT MAP: the main view's plain alternative to the office floor.
 *
 * The boss sits at the top. A line runs from the boss to one room per
 * project, and every agent on that project is in its room (shared/
 * projectRooms.ts decides who goes where). Rooms appear, fill, empty and go
 * as agents are hired, moved and archived, because the map is worked out from
 * the roster on every change. Clicking a card selects that agent, exactly as
 * clicking it on the floor does, so the side panel follows.
 *
 * The map re-renders only when the roster's shape changes (who exists, their
 * project, boss or archived). Each card subscribes to its own agent, so a busy
 * agent redraws its card and nothing else.
 */

const ROOM_MIN_WIDTH = 280;
const GRID_GAP = 24;

interface Line { key: string; d: string }

export function ProjectMap() {
  const { t } = useTranslation();
  // The roster's shape: one string per agent with everything that decides a
  // room. Status and output changes leave it equal, so they cost no relayout.
  const shape = useStore(useShallow((s) => s.agents.map((a) =>
    [a.id, a.name, a.project ?? '', a.isGod ? 'g' : '', a.isAssistant ? 'a' : '', a.archived ? 'x' : ''].join('\u0001'))));
  const model = useMemo(() => buildProjectMap(useStore.getState().agents),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shape]);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);

  // Connector lines, measured from the laid out boss card and rooms.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bossRef = useRef<HTMLDivElement | null>(null);
  const roomRefs = useRef(new Map<string, HTMLDivElement>());
  const [lines, setLines] = useState<Line[]>([]);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const roomKeys = model.rooms.map((r) => r.key).join('\u0001');

  const measure = useCallback(() => {
    const stageEl = stageRef.current;
    const bossEl = bossRef.current;
    if (!stageEl || !bossEl) { setLines([]); return; }
    const origin = stageEl.getBoundingClientRect();
    const b = bossEl.getBoundingClientRect();
    const bx = Math.round(b.left + b.width / 2 - origin.left);
    const by = Math.round(b.bottom - origin.top);
    const tops: { key: string; x: number; y: number }[] = [];
    for (const room of model.rooms) {
      const el = roomRefs.current.get(room.key);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      tops.push({ key: room.key, x: Math.round(r.left + r.width / 2 - origin.left), y: Math.round(r.top - origin.top) });
    }
    const firstTop = tops.length ? Math.min(...tops.map((p) => p.y)) : by;
    // The bus runs halfway between the boss and the first row of rooms.
    const busY = Math.round(by + (firstTop - by) / 2);
    setLines(tops.map((p) => ({ key: p.key, d: `M${bx} ${by} V${busY} H${p.x} V${p.y}` })));
    setStage({ w: Math.round(stageEl.scrollWidth), h: Math.round(stageEl.scrollHeight) });
  }, [model]);

  useLayoutEffect(() => {
    measure();
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, roomKeys]);

  const setRoomRef = (key: string) => (el: HTMLDivElement | null) => {
    if (el) roomRefs.current.set(key, el); else roomRefs.current.delete(key);
  };

  return (
    <div
      data-project-map
      style={{
        position: 'absolute', inset: 0,
        overflow: 'auto',
        background: 'var(--cth-cream-50)',
        boxShadow: 'inset 0 0 0 1px var(--cth-ink-300)'
      }}
    >
      <div ref={stageRef} style={{ position: 'relative', minHeight: '100%', padding: 24, boxSizing: 'border-box' }}>
        <svg
          aria-hidden
          width={stage.w}
          height={stage.h}
          style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }}
          shapeRendering="crispEdges"
        >
          {lines.map((l) => (
            <path key={l.key} d={l.d} fill="none" stroke="var(--cth-ink-500)" strokeWidth={2} />
          ))}
        </svg>

        <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', marginBottom: 48 }}>
          <div ref={bossRef}>
            {model.boss
              ? <BossCard id={model.boss.id} assistantIds={model.assistants.map((a) => a.id)} projectCount={model.projectCount} selectedId={selectedId} onSelect={select} />
              : <NoBoss />}
          </div>
        </div>

        {model.rooms.length === 0 ? (
          <p style={{
            position: 'relative', margin: '0 auto', maxWidth: 420, textAlign: 'center',
            fontFamily: 'var(--cth-font-ui)', fontSize: 13, lineHeight: '20px', color: 'var(--cth-ink-500)'
          }}>
            {t('projectMap.noRooms', { defaultValue: 'No projects yet. When the boss hires an agent into a project folder, a room for that project appears here.' })}
          </p>
        ) : (
          <div style={{
            position: 'relative',
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fit, minmax(${ROOM_MIN_WIDTH}px, 1fr))`,
            gap: GRID_GAP,
            alignItems: 'start'
          }}>
            {model.rooms.map((room) => (
              <div key={room.key} ref={setRoomRef(room.key)}>
                <RoomPanel room={room} selectedId={selectedId} onSelect={select} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NoBoss() {
  const { t } = useTranslation();
  return (
    <PixelPanel variant="inset" style={{ padding: '12px 16px' }}>
      <span style={{ fontFamily: 'var(--cth-font-ui)', fontSize: 13, color: 'var(--cth-ink-500)' }}>
        {t('projectMap.noBoss', { defaultValue: 'The boss is not in yet.' })}
      </span>
    </PixelPanel>
  );
}

function BossCard({ id, assistantIds, projectCount, selectedId, onSelect }: {
  id: string; assistantIds: string[]; projectCount: number; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const boss = useAgent(id);
  if (!boss) return null;
  const selected = selectedId === id;
  const status: StatusKind = boss.sleeping ? 'sleeping' : boss.status;
  const word = modelWord(boss.provider, boss.model);
  return (
    <SelectableCard selected={selected} onSelect={() => onSelect(id)} label={boss.name} style={{ width: 320 }}>
      <PixelPanel variant={selected ? 'active' : 'dialog'} accent={boss.accent} style={{ padding: 12 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <SpritePortrait character={boss.character} size={56} background="var(--cth-cream-200)" />
          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{
              fontFamily: 'var(--cth-font-display)', fontSize: 10, lineHeight: '12px',
              color: 'var(--cth-ink-500)', textTransform: 'uppercase'
            }}>
              {t('projectMap.boss', { defaultValue: 'Boss' })}
            </span>
            <span style={NAME}>{boss.name}</span>
            <span style={META}>
              <EngineMark provider={boss.provider} size={12} />
              <span style={ELLIPSIS}>{word ?? t('fullscreenTerminal.cliDefault')}</span>
            </span>
            <span style={META}>
              {t('projectMap.inChargeOf', {
                count: projectCount,
                defaultValue_one: 'In charge of {{count}} project',
                defaultValue_other: 'In charge of {{count}} projects'
              })}
            </span>
          </div>
          <PixelBadge status={status} style={BADGE} />
        </div>
        {assistantIds.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {assistantIds.map((aid) => <AssistantChip key={aid} id={aid} selected={selectedId === aid} onSelect={onSelect} />)}
          </div>
        )}
      </PixelPanel>
    </SelectableCard>
  );
}

function AssistantChip({ id, selected, onSelect }: { id: string; selected: boolean; onSelect: (id: string) => void }) {
  const { t } = useTranslation();
  const a = useAgent(id);
  if (!a) return null;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onSelect(id); }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px 0',
        border: 'none', cursor: 'pointer',
        background: selected ? `var(--cth-${a.accent}-light)` : 'var(--cth-cream-100)',
        boxShadow: `inset 0 0 0 1px ${selected ? `var(--cth-${a.accent})` : 'var(--cth-ink-300)'}`,
        fontFamily: 'var(--cth-font-ui)', fontSize: 12, lineHeight: '18px', color: 'var(--cth-ink-900)'
      }}
    >
      <SpritePortrait character={a.character} size={16} />
      {a.name} · {t('projectMap.assistant', { defaultValue: 'assistant' })}
    </button>
  );
}

function RoomPanel({ room, selectedId, onSelect }: {
  room: ProjectRoom<{ id: string; name: string }>; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const title = room.lobby ? t('projectMap.lobby', { defaultValue: 'Lobby' }) : room.label;
  const sub = room.lobby
    ? t('projectMap.lobbyHint', { defaultValue: 'No project yet' })
    : t('projectMap.agentCount', { count: room.agents.length, defaultValue_one: '{{count}} agent', defaultValue_other: '{{count}} agents' });
  return (
    <PixelPanel variant={room.lobby ? 'inset' : 'default'} noPadding>
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8, padding: '8px 12px 4px',
        background: room.lobby ? 'transparent' : 'var(--cth-cream-200)',
        boxShadow: 'inset 0 -1px 0 var(--cth-ink-300)'
      }}>
        <span title={title} style={{
          fontFamily: 'var(--cth-font-display)', fontSize: 11, lineHeight: '16px',
          color: 'var(--cth-ink-900)', ...ELLIPSIS
        }}>
          {title}
        </span>
        <span style={{ ...META, marginLeft: 'auto', flexShrink: 0 }}>{sub}</span>
      </div>
      <div style={{ padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
        {room.agents.map((a) => <AgentTile key={a.id} id={a.id} selected={selectedId === a.id} onSelect={onSelect} />)}
      </div>
    </PixelPanel>
  );
}

function AgentTile({ id, selected, onSelect }: { id: string; selected: boolean; onSelect: (id: string) => void }) {
  const { t } = useTranslation();
  const a = useAgent(id);
  if (!a) return null;
  const status: StatusKind = a.sleeping ? 'sleeping' : a.status;
  const word = modelWord(a.provider, a.model) ?? t('fullscreenTerminal.cliDefault');
  const doing = status !== 'idle' && status !== 'sleeping' && a.action ? actionWords(a.action, t) : '';
  return (
    <SelectableCard selected={selected} onSelect={() => onSelect(id)} label={a.name}>
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 8, padding: 8,
        background: selected ? `var(--cth-${a.accent}-light)` : 'var(--cth-cream-50)',
        boxShadow: selected
          ? `inset 0 0 0 2px var(--cth-${a.accent}), inset 0 0 0 3px var(--cth-ink-900)`
          : 'inset 0 0 0 1px var(--cth-ink-300)'
      }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}>
          <SpritePortrait character={a.character} size={40} background="var(--cth-cream-200)" />
          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ ...NAME, fontSize: 14 }}>{a.name}</span>
            <span style={META}>
              <EngineMark provider={a.provider} size={12} />
              <span style={ELLIPSIS}>{word}</span>
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <PixelBadge status={status} style={BADGE} />
          {doing && <span title={doing} style={{ ...META, ...ELLIPSIS, display: 'block' }}>{doing}</span>}
        </div>
      </div>
    </SelectableCard>
  );
}

/** A card that selects on click or Enter/Space, with a hard 1px lift on hover. */
function SelectableCard({ selected, onSelect, label, style, children }: {
  selected: boolean; onSelect: () => void; label: string; style?: CSSProperties; children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={label}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); }
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        cursor: 'pointer',
        outlineOffset: 2,
        transform: `translateY(${hover && !selected ? -1 : 0}px)`,
        filter: hover ? 'drop-shadow(2px 2px 0 rgba(26, 19, 32, 0.18))' : 'none',
        ...style
      }}
    >
      {children}
    </div>
  );
}

const NAME: CSSProperties = {
  fontFamily: 'var(--cth-font-ui)', fontSize: 15, lineHeight: '18px', fontWeight: 600,
  color: 'var(--cth-ink-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
};
const META: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 4, minWidth: 0,
  fontFamily: 'var(--cth-font-ui)', fontSize: 12, lineHeight: '16px', color: 'var(--cth-ink-500)'
};
const ELLIPSIS: CSSProperties = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
const BADGE: CSSProperties = { padding: '1px 6px 0', gap: 4, fontSize: 11, lineHeight: '16px' };
