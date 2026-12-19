import { createHash } from 'node:crypto';
import { readFile, lstat, readdir } from 'node:fs/promises';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from '../modules/clock-model.js';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const LESSON_FILE = /^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*\.json$/;
const MEDIA_FILE = /^medien\/(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(?:ogg|mp3|wav|m4a)$/;
const obj = v => v && typeof v === 'object' && !Array.isArray(v);

// Real case and no links at every repository-relative component, also on Windows.
async function localFile(rel) {
  let here = base;
  const parts = rel.split('/');
  for (const [i, name] of parts.entries()) {
    if (!/^[a-z0-9][a-z0-9_.-]*$/.test(name) || !(await readdir(here)).includes(name))
      throw Error('Pfad fehlt oder Groß-/Kleinschreibung stimmt nicht: ' + rel);
    here = resolve(here, name);
    const st = await lstat(here);
    if (st.isSymbolicLink() || (i === parts.length - 1 ? !st.isFile() : !st.isDirectory()))
      throw Error('Dateityp/Pfad ist nicht zulässig: ' + rel);
  }
  return here;
}
async function json(rel) {
  return JSON.parse(await readFile(await localFile(rel), 'utf8'));
}
function signature(bytes, ext) {
  if (bytes.length < 16) return false;
  const starts = str => bytes.subarray(0, str.length).toString('ascii') === str;
  if (ext === '.ogg') return starts('OggS');
  if (ext === '.wav') return starts('RIFF') && bytes.subarray(8, 12).toString('ascii') === 'WAVE';
  if (ext === '.mp3') return starts('ID3') || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (ext === '.m4a') return bytes.subarray(4, 8).toString('ascii') === 'ftyp';
  return false;
}

try {
  const index = await json('inhalte/module.json');
  const media = await json('medien/manifest.json');
  if (index?.version !== 1 || !Array.isArray(index.modules) || !index.modules.length)
    throw Error('inhalte/module.json: version 1 und mindestens ein Modul erforderlich');
  const lessonFiles = [], moduleIds = new Set();
  for (const m of index.modules) {
    if (!obj(m) || typeof m.id !== 'string' || !ID.test(m.id) || moduleIds.has(m.id) ||
        typeof m.de !== 'string' || !m.de.trim() || typeof m.zh !== 'string' || !/\p{Script=Han}/u.test(m.zh) ||
        !Array.isArray(m.lessons) || !m.lessons.length)
      throw Error('inhalte/module.json: eindeutige Modul-ID, de, zh und Lektionen erforderlich');
    moduleIds.add(m.id);
    for (const rel of m.lessons) {
      if (typeof rel !== 'string' || !LESSON_FILE.test(rel) || !rel.startsWith(m.id + '/'))
        throw Error('inhalte/module.json: ungültiger Lektionspfad im Modul ' + m.id);
      lessonFiles.push(rel);
    }
  }
  if (new Set(lessonFiles).size !== lessonFiles.length)
    throw Error('inhalte/module.json: Lektionsdatei mehrfach registriert');
  const lessons = await Promise.all(lessonFiles.map(rel => json('inhalte/' + rel)));
  const errors = validateContent({version: 1, lessons}, media);
  if (errors.length) throw Error(errors.map(line => line.replace(/^lektion\[(\d+)\]/, (_m, i) => 'inhalte/' + lessonFiles[Number(i)])).join('\n'));
  for (const asset of Object.values(media.assets)) {
    if (!MEDIA_FILE.test(asset.path)) throw Error('Unsicherer Medienpfad');
    const bytes = await readFile(await localFile(asset.path));
    if (!signature(bytes, extname(asset.path))) throw Error('Medienformat passt nicht: ' + asset.path);
    if (asset.bytes !== undefined && asset.bytes !== bytes.length)
      throw Error('Dateigröße stimmt nicht: ' + asset.path);
    if (asset.sha256 !== undefined && asset.sha256 !== createHash('sha256').update(bytes).digest('hex'))
      throw Error('Prüfsumme stimmt nicht: ' + asset.path);
  }
  console.log('PASS: ' + lessons.length + ' Lektion(en), ' + Object.keys(media.assets).length + ' lokale Aufnahmen geprüft.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

