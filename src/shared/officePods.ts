/**
 * THE OFFICE FLOOR'S PODS: which desk each agent sits at, so that agents on
 * the same project sit together.
 *
 * The floor is a drawn map with a fixed set of desks. A POD is a group of
 * desks that belong together (a row of the open floor, a small room). Each
 * project gets a pod of its own while there are pods left:
 *
 * - A project keeps its pod from one plan to the next, and an agent keeps its
 *   desk, so a hire or a move changes as few seats as possible.
 * - A project without a pod yet takes the smallest free pod its team fits in,
 *   or the biggest free one when none fits. Bigger teams choose first.
 * - A team that outgrows its pod moves to a free pod it fits in. With none,
 *   the extra agents sit at the nearest desk that is in nobody's pod.
 * - With more projects than pods, the projects left over sit together at the
 *   spare seats (the conference table).
 * - Agents with no project take the desks nobody's pod claims.
 *
 * The boss's desk is not in any pod: the floor keeps it out of this plan.
 *
 * Pure: no DOM, no store, no Pixi, so node:test loads it directly.
 */

export interface PodSpec {
  id: string;
  /** Seat numbers of the pod's desks, in the order they fill up. */
  seats: number[];
}

export interface PodGroup {
  /** The project room's key (projectRooms.ts). */
  key: string;
  /** The team, in roster order. */
  agentIds: string[];
}

export interface SeatPoint { x: number; y: number }

export interface PodPlan {
  /** Agent id → seat number, or null when the floor has no seat left. */
  seatOf: Map<string, number | null>;
  /** Project key → the id of the pod it owns. A project with none is absent. */
  podOf: Map<string, string>;
}

export interface PodPlanInput {
  /** The project teams, in the order the map shows their rooms. */
  groups: readonly PodGroup[];
  /** Agents with no project, in roster order. */
  loose: readonly string[];
  pods: readonly PodSpec[];
  /** Seats in no pod, in the order they fill up. */
  spare: readonly number[];
  /** Where a seat is on the floor, to find the nearest one. */
  seatAt?: (seat: number) => SeatPoint | undefined;
  /** The plan before this one, so that seats stay put. */
  prev?: PodPlan | null;
}

export function planPods(input: PodPlanInput): PodPlan {
  const { pods, spare, prev } = input;
  const groups = input.groups.filter((g) => g.agentIds.length > 0);
  const podById = new Map(pods.map((p) => [p.id, p]));
  const podOf = new Map<string, string>();
  const takenPods = new Set<string>();
  const give = (key: string, podId: string): void => { podOf.set(key, podId); takenPods.add(podId); };

  // A team that still fits its pod keeps it.
  for (const g of groups) {
    const was = prev?.podOf.get(g.key);
    const pod = was ? podById.get(was) : undefined;
    if (pod && !takenPods.has(pod.id) && g.agentIds.length <= pod.seats.length) give(g.key, pod.id);
  }
  // The rest choose, biggest team first, so a big team is not left with a
  // two-desk room that a pair would have filled.
  const choosing = groups
    .filter((g) => !podOf.has(g.key))
    .map((g, order) => ({ g, order }))
    .sort((a, b) => b.g.agentIds.length - a.g.agentIds.length || a.order - b.order);
  for (const { g } of choosing) {
    const free = pods.filter((p) => !takenPods.has(p.id));
    if (free.length === 0) break;
    const size = g.agentIds.length;
    const fits = free.filter((p) => p.seats.length >= size);
    let pick = fits.length > 0
      ? fits.reduce((best, p) => (p.seats.length < best.seats.length ? p : best))
      : free.reduce((best, p) => (p.seats.length > best.seats.length ? p : best));
    // No better pod than the one it had: stay.
    const was = prev?.podOf.get(g.key);
    const wasPod = was ? podById.get(was) : undefined;
    if (wasPod && !takenPods.has(wasPod.id) && wasPod.seats.length === pick.seats.length) pick = wasPod;
    give(g.key, pick.id);
  }

  const seatOf = new Map<string, number | null>();
  const used = new Set<number>();
  const sit = (id: string, seat: number): void => { seatOf.set(id, seat); used.add(seat); };

  // Desks inside each team's own pod. Whoever sat there already stays.
  interface Extra { id: string; near?: SeatPoint; team?: string }
  const extras: Extra[] = [];
  for (const g of groups) {
    const podId = podOf.get(g.key);
    const pod = podId ? podById.get(podId) : undefined;
    if (!pod) {
      for (const id of g.agentIds) extras.push({ id, team: g.key });
      continue;
    }
    const waiting: string[] = [];
    for (const id of g.agentIds) {
      const was = prev?.seatOf.get(id);
      if (was != null && pod.seats.includes(was) && !used.has(was)) sit(id, was);
      else waiting.push(id);
    }
    const free = pod.seats.filter((s) => !used.has(s));
    const near = centre(pod.seats, input.seatAt);
    for (const id of waiting) {
      const seat = free.shift();
      if (seat !== undefined) sit(id, seat);
      else extras.push({ id, near });
    }
  }
  for (const id of input.loose) extras.push({ id });

  // Everyone else: first the desks in nobody's pod, then any desk left.
  const owned = new Set<number>();
  for (const podId of podOf.values()) for (const s of podById.get(podId)?.seats ?? []) owned.add(s);
  const open: number[] = [];
  for (const p of pods) if (!takenPods.has(p.id)) open.push(...p.seats);
  open.push(...spare);
  const everySeat = [...open, ...owned];
  const known = new Set(everySeat);
  // Where a team with no pod has sat so far, so the rest sit beside it.
  const teamSpot = new Map<string, SeatPoint>();

  for (const extra of extras) {
    const was = prev?.seatOf.get(extra.id);
    let seat: number | undefined;
    if (was != null && known.has(was) && !used.has(was) && !owned.has(was)) {
      seat = was;
    } else {
      const near = extra.near ?? (extra.team ? teamSpot.get(extra.team) : undefined);
      seat = nearest(open.filter((s) => !used.has(s)), near, input.seatAt)
        ?? nearest(everySeat.filter((s) => !used.has(s)), near, input.seatAt);
    }
    if (seat === undefined) { seatOf.set(extra.id, null); continue; }
    sit(extra.id, seat);
    if (extra.team && !teamSpot.has(extra.team)) {
      const at = input.seatAt?.(seat);
      if (at) teamSpot.set(extra.team, at);
    }
  }

  return { seatOf, podOf };
}

function centre(seats: readonly number[], seatAt?: (seat: number) => SeatPoint | undefined): SeatPoint | undefined {
  if (!seatAt) return undefined;
  let x = 0, y = 0, n = 0;
  for (const s of seats) {
    const at = seatAt(s);
    if (at) { x += at.x; y += at.y; n++; }
  }
  return n > 0 ? { x: x / n, y: y / n } : undefined;
}

/** The seat closest to `near`, or the first one when there is nothing to be near. */
function nearest(
  seats: readonly number[],
  near: SeatPoint | undefined,
  seatAt?: (seat: number) => SeatPoint | undefined
): number | undefined {
  if (seats.length === 0) return undefined;
  if (!near || !seatAt) return seats[0];
  let best = seats[0];
  let bestD = Infinity;
  for (const s of seats) {
    const at = seatAt(s);
    const d = at ? Math.abs(at.x - near.x) + Math.abs(at.y - near.y) : Infinity;
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

/** Sign text for a pod: the project name, cut to fit the plate. */
export function podSignText(label: string, maxChars = 16): string {
  const text = label.trim();
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}
