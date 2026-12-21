'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

const { fileOpenKind, canOpenExternally, fileRefsIn, resolveFileRef, fileExt, fileName, OPENABLE_EXTS } = loadTs('src/shared/chatFiles.ts');
const { openableDocument } = loadTs('src/main/openDocument.ts');

test('one click does what the type allows, and nothing that can run is ever opened', () => {
  assert.equal(fileOpenKind('C:\\work\\shot.png'), 'image');
  assert.equal(fileOpenKind('/work/diagram.svg'), 'image');
  assert.equal(fileOpenKind('/work/report.pdf'), 'document');
  assert.equal(fileOpenKind('/work/Plan.DOCX'), 'document');
  assert.equal(fileOpenKind('/work/clip.mp4'), 'document');
  // Text and code are read inside the app. A script is read, never run.
  assert.equal(fileOpenKind('/work/notes.md'), 'viewer');
  assert.equal(fileOpenKind('/work/src/app.ts'), 'viewer');
  assert.equal(fileOpenKind('/work/setup.bat'), 'viewer');
  assert.equal(fileOpenKind('/work/deploy.ps1'), 'viewer');
  assert.equal(fileOpenKind('/work/index.html'), 'viewer');
  // Everything else is only shown in its folder.
  for (const p of ['/w/setup.exe', '/w/app.msi', '/w/run.lnk', '/w/x.jar', '/w/a.zip', '/w/macro.docm', '/w/old.doc', '/w/sheet.xlsm', '/w/x.scr', '/w/x.hta', '/w/noext']) {
    assert.equal(fileOpenKind(p), 'reveal', p);
  }
});

test('the list the system may open holds nothing that runs', () => {
  const never = ['exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'ps1', 'vbs', 'js', 'jse', 'wsf', 'hta', 'lnk', 'url', 'jar', 'py', 'sh',
    'html', 'htm', 'svg', 'xml', 'chm', 'reg', 'dll', 'app', 'dmg', 'pkg', 'desktop', 'doc', 'xls', 'ppt', 'docm', 'xlsm', 'pptm', 'rtf', 'iso', 'zip'];
  for (const ext of never) assert.equal(OPENABLE_EXTS.has(ext), false, ext);
  assert.equal(canOpenExternally('C:\\a\\b.PDF'), true);
  assert.equal(canOpenExternally('C:\\a\\b.pdf.exe'), false);
  assert.equal(canOpenExternally('C:\\a.b\\noext'), false);
});

test('names are read with either separator', () => {
  assert.equal(fileExt('C:\\a.dir\\file'), '');
  assert.equal(fileExt('C:\\a\\Report.Final.PDF'), 'pdf');
  assert.equal(fileExt('.gitignore'), '');
  assert.equal(fileName('C:\\a\\b\\c.png'), 'c.png');
  assert.equal(fileName('/a/b/c.png'), 'c.png');
});

test('a reply names its files once each, and only files', () => {
  const refs = fileRefsIn([
    'I saved the chart to `out/chart.png` and wrote report.pdf for you.',
    'The source is in src/app/main.ts:42 (see also out/chart.png).',
    'Full path: C:\\Users\\me\\work\\out\\summary.docx',
    'Docs at https://example.com/guide.pdf and version v1.2.3, in the docs/ folder.'
  ].join('\n'));
  assert.deepEqual(refs, ['out/chart.png', 'report.pdf', 'src/app/main.ts', 'C:\\Users\\me\\work\\out\\summary.docx']);
  assert.deepEqual(fileRefsIn('Nothing to see here, just words.'), []);
  assert.equal(fileRefsIn(Array.from({ length: 40 }, (_, i) => `file${i}.png`).join(' ')).length, 12);
});

test('a relative name is read against the agent folder; a share or a home path never is', () => {
  assert.equal(resolveFileRef('C:\\work\\proj', 'out/chart.png'), 'C:\\work\\proj\\out/chart.png');
  assert.equal(resolveFileRef('/work/proj/', './out/chart.png'), '/work/proj/out/chart.png');
  assert.equal(resolveFileRef('/work/proj', 'C:\\else\\x.pdf'), 'C:\\else\\x.pdf');
  assert.equal(resolveFileRef('/work/proj', '/abs/x.pdf'), '/abs/x.pdf');
  assert.equal(resolveFileRef('/work/proj', '\\\\server\\share\\x.pdf'), null);
  assert.equal(resolveFileRef('/work/proj', '//server/share/x.pdf'), null);
  assert.equal(resolveFileRef('/work/proj', '~/x.pdf'), null);
  assert.equal(resolveFileRef(undefined, 'x.pdf'), null);
});

test("main's gate opens a passive document and refuses everything else", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'md-open-'));
  try {
    const pdf = path.join(dir, 'report.pdf');
    const exe = path.join(dir, 'setup.exe');
    const html = path.join(dir, 'page.html');
    for (const f of [pdf, exe, html]) fs.writeFileSync(f, 'x');
    const ok = await openableDocument(pdf);
    assert.equal(ok.ok, true);
    assert.equal(path.basename(ok.path), 'report.pdf');
    assert.deepEqual(await openableDocument(exe), { ok: false, error: 'type-not-allowed' });
    assert.deepEqual(await openableDocument(html), { ok: false, error: 'type-not-allowed' });
    assert.deepEqual(await openableDocument(dir), { ok: false, error: 'not-a-file' });
    assert.deepEqual(await openableDocument(path.join(dir, 'missing.pdf')), { ok: false, error: 'not-found' });
    assert.deepEqual(await openableDocument('report.pdf'), { ok: false, error: 'bad-request' });
    assert.deepEqual(await openableDocument(''), { ok: false, error: 'bad-request' });
    assert.deepEqual(await openableDocument(42), { ok: false, error: 'bad-request' });
    assert.deepEqual(await openableDocument(pdf + '\0.exe'), { ok: false, error: 'bad-request' });
    assert.deepEqual(await openableDocument('\\\\server\\share\\report.pdf'), { ok: false, error: 'not-local' });
    assert.deepEqual(await openableDocument('//server/share/report.pdf'), { ok: false, error: 'not-local' });
    // A harmless-looking name that is really a link to a program is judged as the program.
    const link = path.join(dir, 'invoice.pdf');
    let linked = false;
    try { fs.symlinkSync(exe, link); linked = true; } catch { /* no symlink right on this machine */ }
    if (linked) assert.deepEqual(await openableDocument(link), { ok: false, error: 'type-not-allowed' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a file: link is read as the file it points at, and its link text is not a second file', () => {
  const { fileUrlPath } = loadTs('src/shared/chatFiles.ts');
  assert.equal(fileUrlPath('file:///C:/Users/me/My%20Work/shot.png'), 'C:/Users/me/My Work/shot.png');
  assert.equal(fileUrlPath('file:///home/me/shot.png'), '/home/me/shot.png');
  assert.equal(fileUrlPath('file://localhost/C:/a/b.pdf'), 'C:/a/b.pdf');
  assert.equal(fileUrlPath('file://server/share/a.pdf'), null);
  assert.equal(fileUrlPath('file:////server/share/a.pdf'), null);
  assert.equal(fileUrlPath('file:///C:/a/%E0%A4%A.png'), null);
  assert.equal(fileUrlPath('https://example.com/a.png'), null);
  const refs = fileRefsIn([
    'Before and after: [pixelland_s00_compare.png](file:///C:/Users/me/hive/scratch/HAG-48/pngs/pixelland_s00_compare.png).',
    '![shot](file:///C:/Users/me/hive/scratch/My%20Shots/after.png) and notes.pdf'
  ].join('\n'));
  assert.deepEqual(refs, [
    'C:/Users/me/hive/scratch/HAG-48/pngs/pixelland_s00_compare.png',
    'C:/Users/me/hive/scratch/My Shots/after.png',
    'notes.pdf'
  ]);
  assert.equal(fileOpenKind(refs[0]), 'image');
});
