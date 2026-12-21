/**
 * THE PROJECT MAP'S ROOMS: which agents share a room, worked out from the
 * roster as it stands, so the rooms follow every hire, move and archive.
 *
 * - The boss (the orchestrator, `isGod`) is above every room and in none.
 * - Every other agent is in the room of its `project`, the name the app gives
 *   it at hire: the folder it was sent to work in (useHive, AddAgentModal).
 *   An agent in its own worktree keeps its project's name, so it shares the
 *   room with the agents in the project's own folder.
 * - Names are compared without regard to case (Windows folders ignore it).
 *   The room shows the spelling of its first agent.
 * - An agent with no project, or with the hive's own placeholder `hive`, is in
 *   the Lobby, which comes after every project room.
 * - Archived agents are in no room. The boss's prep assistant (`isAssistant`)
 *   sits with the boss, not in a project room.
 * - Rooms are sorted by name. Inside a room agents keep roster order, the
 *   order the person set by dragging cards in the strip.
 *
 * Pure: no DOM, no store, so node:test loads it directly.
 */

export interface RoomAgentInput {
  id: string;
  name: string;
  project?: string;
  isGod?: boolean;
  isAssistant?: boolean;
  archived?: boolean;
}

export interface ProjectRoom<T extends RoomAgentInput> {
  /** Stable key: the project name in lower case, or LOBBY_KEY. */
  key: string;
  /** The project name as shown, or '' for the Lobby. */
  label: string;
  lobby: boolean;
  agents: T[];
}

export interface ProjectMapModel<T extends RoomAgentInput> {
  /** The orchestrator, or null while there is none. */
  boss: T | null;
  /** The boss's prep assistants, shown beside the boss. */
  assistants: T[];
  /** Project rooms by name, then the Lobby if anyone is in it. */
  rooms: ProjectRoom<T>[];
  /** Project rooms only, the Lobby not counted. */
  projectCount: number;
}

export const LOBBY_KEY = '__lobby__';

/** The placeholder the app writes for an agent that works in the hive itself. */
const NO_PROJECT_NAMES = new Set(['', 'hive']);

/** The name of the agent's project room, or null for the Lobby. */
export function projectNameOf(agent: Pick<RoomAgentInput, 'project'>): string | null {
  const name = typeof agent.project === 'string' ? agent.project.trim() : '';
  return NO_PROJECT_NAMES.has(name.toLowerCase()) ? null : name;
}

export function buildProjectMap<T extends RoomAgentInput>(agents: readonly T[]): ProjectMapModel<T> {
  let boss: T | null = null;
  const assistants: T[] = [];
  const byKey = new Map<string, ProjectRoom<T>>();
  const lobby: ProjectRoom<T> = { key: LOBBY_KEY, label: '', lobby: true, agents: [] };

  for (const agent of agents) {
    if (!agent || agent.archived) continue;
    if (agent.isGod) {
      if (!boss) boss = agent;
      continue;
    }
    if (agent.isAssistant) {
      assistants.push(agent);
      continue;
    }
    const name = projectNameOf(agent);
    if (name === null) {
      lobby.agents.push(agent);
      continue;
    }
    const key = name.toLowerCase();
    let room = byKey.get(key);
    if (!room) {
      room = { key, label: name, lobby: false, agents: [] };
      byKey.set(key, room);
    }
    room.agents.push(agent);
  }

  const rooms = [...byKey.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
  const projectCount = rooms.length;
  if (lobby.agents.length > 0) rooms.push(lobby);
  return { boss, assistants, rooms, projectCount };
}

// ─── the agent strip's project tabs ─────────────────────────────────────────

/** What the strip files an agent's card under: '' for the boss and the boss's
 *  assistants, whose cards are shown under every tab; LOBBY_KEY for an agent
 *  with no project; else the project's name as the agent has it. */
export function stripRoomOf(agent: Pick<RoomAgentInput, 'project' | 'isGod' | 'isAssistant'>): string {
  if (agent.isGod || agent.isAssistant) return '';
  return projectNameOf(agent) ?? LOBBY_KEY;
}

export interface ProjectTab {
  /** The project name in lower case, or LOBBY_KEY. */
  key: string;
  /** The project name as shown, or '' for the Lobby. */
  label: string;
  lobby: boolean;
  /** Agents in it, the boss not counted. */
  count: number;
}

/** The tabs for a roster, from each card's `stripRoomOf`: one per project by
 *  name, then the Lobby if anyone is in it. Same order as the map's rooms. */
export function projectTabs(rooms: readonly string[]): ProjectTab[] {
  const byKey = new Map<string, ProjectTab>();
  let lobby = 0;
  for (const room of rooms) {
    if (!room) continue;
    if (room === LOBBY_KEY) { lobby++; continue; }
    const key = room.toLowerCase();
    const tab = byKey.get(key);
    if (tab) tab.count++;
    else byKey.set(key, { key, label: room, lobby: false, count: 1 });
  }
  const tabs = [...byKey.values()].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
  if (lobby > 0) tabs.push({ key: LOBBY_KEY, label: '', lobby: true, count: lobby });
  return tabs;
}

/** Whether a card filed under `room` shows under the tab `tabKey` ('' is All). */
export function showsUnderTab(room: string, tabKey: string): boolean {
  if (!tabKey || !room) return true;
  return (room === LOBBY_KEY ? LOBBY_KEY : room.toLowerCase()) === tabKey;
}
