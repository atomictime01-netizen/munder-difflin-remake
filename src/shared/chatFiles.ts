/**
 * Files in a chat reply: which ones a reply names, and what ONE CLICK on each
 * may do.
 *
 * The terminal's rule (shared/terminalPaths.ts) is "reveal, never open": a
 * path printed by an agent is hostile input, and handing it to the system's
 * "open with the default app" call would make a printed `installer.exe` one
 * click from running. The chat keeps that rule for everything that can RUN and
 * relaxes it for exactly the files that cannot:
 *
 *   image     shown inside the chat, bigger on a click
 *   document  a passive type (a PDF, a Word file, a picture, a video): opened
 *             in the person's normal app. The list is OPENABLE_EXTS, and main
 *             checks it again against the file's real path (main/openDocument).
 *   viewer    text and code: opened as TEXT in the app's own editor. A script
 *             is in this group on purpose, so a click reads it and never runs it.
 *   reveal    everything else (programs, installers, archives, web pages,
 *             files with macros, unknown types): the folder is opened with the
 *             file selected, and the person decides.
 *
 * A type is on the open list only if its usual app shows it and does nothing
 * else. Web pages are NOT on it (a browser runs their scripts), and neither is
 * any Office type that can carry macros.
 *
 * Pure, and shared: the renderer decides what a click does with it and main
 * enforces the same table.
 */
import { isImagePath } from './imageTypes';
import { classifyPathToken, isPathToken, terminalLinkSpans } from './terminalPaths';

/** Extension (lower case, no dot) of types the system may open: they only display. */
export const OPENABLE_EXTS: ReadonlySet<string> = new Set([
  // documents
  'pdf', 'txt', 'md', 'csv', 'tsv', 'log',
  'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub',
  // pictures (an .svg is drawn inside the chat and is not handed to a browser)
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'avif', 'heic',
  // sound and video
  'mp3', 'wav', 'm4a', 'ogg', 'flac', 'mp4', 'mov', 'webm', 'mkv', 'avi'
]);

/** Lower-cased extension of a path with either kind of separator, or ''. */
export function fileExt(p: string): string {
  const base = fileName(p);
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

/** The last segment of a path with either kind of separator. */
export function fileName(p: string): string {
  const clean = p.replace(/[\\/]+$/, '');
  const i = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
  return i >= 0 ? clean.slice(i + 1) : clean;
}

/** May the system's default app be asked to open this path? Main's gate. */
export function canOpenExternally(p: string): boolean {
  return OPENABLE_EXTS.has(fileExt(p));
}

export type FileOpenKind = 'image' | 'document' | 'viewer' | 'reveal';

/** What one click on this file does. */
export function fileOpenKind(p: string): FileOpenKind {
  if (isImagePath(p)) return 'image';
  // Plain text the app can show itself stays inside the app.
  const action = classifyPathToken(p);
  if (action === 'preview' || action === 'edit') return 'viewer';
  if (canOpenExternally(p)) return 'document';
  return 'reveal';
}

/** A bare file name of an openable type (`report.pdf`), which the terminal's
 *  matcher leaves alone because it has no folder in front of it. */
const BARE_DOC = new RegExp(
  `(?:^|(?<=[\\s\`'"(\\[]))[\\p{L}\\p{N}_][\\p{L}\\p{N}_.()-]*\\.(?:${[...OPENABLE_EXTS].join('|')})(?=$|[\\s\`'"),;:.\\]])`,
  'giu'
);

/** A link to a file on this computer, the way some engines write one:
 *  `file:///C:/work/shot.png`. Read up to the first space or closing mark. */
const FILE_URL = /file:\/\/[^\s<>"'`)\]]+/gi;

/** The local path a `file:` link stands for; null for one that points at
 *  another machine (`file://server/share`) or that does not decode. */
export function fileUrlPath(url: string): string | null {
  const m = /^file:\/\/(localhost)?(\/.*)$/i.exec(url.trim());
  if (!m) return null;
  let p: string;
  try { p = decodeURIComponent(m[2]); } catch { return null; }
  if (p.includes('\0')) return null;
  // `/C:/work/x.png` is the Windows drive form; anything else is a POSIX path.
  if (/^\/[A-Za-z]:[\\/]/.test(p)) return p.slice(1);
  return p.startsWith('//') ? null : p;
}

/**
 * The file paths a piece of text names, in order, each once. Only tokens that
 * end in a file extension: a folder is not something to open from a reply.
 * A caller still has to check each exists; this only reads the words.
 */
export function fileRefsIn(text: string, max = 12): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  /** File names already given with their folder: the same name on its own
   *  (the words of a link to it) is that file again, not another one. */
  const named = new Set<string>();
  const add = (token: string): void => {
    const t = token.trim();
    if (!t || t.startsWith('~') || !fileExt(t) || /^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return;
    const key = t.replace(/\\/g, '/').toLowerCase();
    if (seen.has(key)) return;
    const bare = !key.includes('/');
    if (bare && named.has(key)) return;
    seen.add(key);
    if (!bare) named.add(key.slice(key.lastIndexOf('/') + 1));
    out.push(t);
  };
  for (const whole of text.split(/\r?\n/)) {
    if (out.length >= max) break;
    if (whole.length > 2000) continue;
    // A link is read as one thing and then taken out of the line, so that a
    // piece of it is not read again as a path of its own.
    const line = whole.replace(FILE_URL, (url) => {
      const local = fileUrlPath(url.replace(/[.,;:]+$/, ''));
      if (local) add(local);
      return ' ';
    });
    for (const span of terminalLinkSpans(line)) {
      if (span.kind !== 'path') continue;
      // Words in brackets are offered whole by the terminal's matcher, which then
      // asks the disk. Here each word stands for itself.
      if (/\s/.test(span.token)) { for (const word of span.token.split(/\s+/)) if (isPathToken(word)) add(word); }
      else add(span.token);
    }
    for (const m of line.matchAll(BARE_DOC)) add(m[0]);
  }
  return out.slice(0, max);
}

/** An absolute path for a reference, resolved against the agent's folder. */
export function resolveFileRef(cwd: string | null | undefined, ref: string): string | null {
  if (!ref || ref.startsWith('~')) return null;
  if (/^(?:[A-Za-z]:[\\/]|\/(?!\/))/.test(ref)) return ref;
  // A share (`\\server\x`, `//server/x`) is never resolved: main would refuse it.
  if (/^(?:\\\\|\/\/)/.test(ref)) return null;
  if (!cwd) return null;
  const sep = cwd.includes('\\') && !cwd.includes('/') ? '\\' : '/';
  return `${cwd.replace(/[\\/]+$/, '')}${sep}${ref.replace(/^\.[\\/]/, '')}`;
}
