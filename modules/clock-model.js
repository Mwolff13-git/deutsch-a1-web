const VERSION = 1;
export const PROGRESS_KEY = 'deutsch-a1-web.clock.v1';
const ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const MEDIA_PATH = /^medien\/(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(?:ogg|mp3|wav|m4a)$/;
const TIME = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const HAN = /\p{Script=Han}/u;
const MAX_COUNT = 1000000;
const blocked = new Set(['constructor','prototype','to-string']);
const record = v => v && typeof v === 'object' && !Array.isArray(v);
const validId = s => typeof s === 'string' && s.length <= 70 && ID.test(s) && !blocked.has(s);
const label = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 300 && !/[\u0000-\u001f]/u.test(s);
const bilingual = v => record(v) && label(v.de) && label(v.zh) && HAN.test(v.zh);
const optionKey = text => text.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
const err =  (out, path, message) => out.push(path + ': ' + message);

/** Pure validator: returns human-readable errors, no external I/O. */
export function validateContent(content, media) {
  const errors = [];
  const assets = record(media?.assets) ? media.assets : {};
  if (media?.version !== VERSION || !record(media?.assets))
    err(errors, 'medien', 'version 1 und assets erforderlich');
  const paths = new Set();
  for (const [id, asset] of Object.entries(assets)) {
    const p = 'medien.' + id;
    if (!validId(id)) err(errors, p, 'ungültige Audio-ID');
    if (!record(asset) || typeof asset.path !== 'string' || !MEDIA_PATH.test(asset.path))
      err(errors, p, 'relativer, kleingeschriebener Medienpfad erforderlich');
    else if (asset.bytes !== undefined && (!Number.isSafeInteger(asset.bytes) || asset.bytes <= 0))
      err(errors, p, 'Dateigröße muss eine positive Ganzzahl sein');
    else if (asset.sha256 !== undefined && (typeof asset.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(asset.sha256)))
      err(errors, p, 'SHA-256 muss ein kleingeschriebener Hexwert sein');
    else if (paths.has(asset.path)) err(errors, p, 'Pfad bereits registriert; gleiche Audio-ID wiederverwenden');
    else paths.add(asset.path);
  }
  if (content?.version !== VERSION || !Array.isArray(content?.lessons) || !content.lessons.length)
    return [...errors, 'inhalte: version 1 und mindestens eine Lektion erforderlich'];
  const ids = new Set();
  for (const [i, v] of content.lessons.entries()) {
    const p = 'lektion[' + i + ']';
    if (!record(v)) { err(errors, p, 'Objekt erforderlich'); continue; }
    if (!validId(v.id) || ids.has(v.id)) err(errors, p, 'fehlende, ungültige oder doppelte ID');
    ids.add(v.id);
    if (!label(v.de)) err(errors, p, 'deutscher Text erforderlich');
    if (!label(v.zh) || !HAN.test(v.zh)) err(errors, p, 'chinesischer Text erforderlich');
    if (v.rule != null && !bilingual(v.rule))
      err(errors, p, 'Regelerklärung braucht verständliche deutsche und chinesische Felder');
    if (Object.hasOwn(v, 'quiz')) {
      if (v.time !== null || Object.hasOwn(v, 'options'))
        err(errors, p, 'Textquiz braucht time:null ohne separate Uhrzeitoptionen');
      const q = v.quiz;
      if (!record(q)) err(errors, p, 'Textquiz muss ein Objekt sein');
      else {
        if (!bilingual(q.question))
          err(errors, p, 'Textquiz braucht eine zweisprachige Frage');
        if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5 ||
            !q.options.every(bilingual) ||
            ['de', 'zh'].some(lang => new Set(q.options.map(o => optionKey(o[lang]))).size !== q.options.length))
          err(errors, p, 'Textquiz braucht zwei bis fünf eindeutige zweisprachige Optionen');
        if (!Array.isArray(q.options) || !Number.isInteger(q.correct) ||
            q.correct < 0 || q.correct >= q.options.length)
          err(errors, p, 'Textquiz braucht einen gültigen nullbasierten Lösungsindex');
      }
    } else {
      if (typeof v.time !== 'string' || !TIME.test(v.time)) err(errors, p, 'Uhrzeit als HH:MM erforderlich');
      if (!Array.isArray(v.options) || v.options.length < 2 || v.options.length > 5 ||
          v.options.some(o => typeof o !== 'string' || !TIME.test(o)) ||
          new Set(v.options).size !== v.options.length || !v.options.includes(v.time))
        err(errors, p, 'zwei bis fünf eindeutige Uhrzeiten mit Lösung erforderlich');
    }
    if (!record(v.audio)) err(errors, p, 'Audio-IDs erforderlich');
    else {
      for (const speed of ['normal', 'slow']) {
        const id = v.audio[speed];
        if (speed === 'slow' && id == null) continue;
        if (!validId(id) || !Object.hasOwn(assets, id)) err(errors, p, 'unbekanntes ' + speed + '-Audio');
      }
      const rate = v.audio.slowRate;
      if (rate != null && (!Number.isFinite(rate) || rate < 0.60 || rate > 0.95 || !v.audio.slow))
        err(errors, p, 'slowRate braucht eine Langsam-ID und einen Wert zwischen 0.60 und 0.95');
      if (v.audio.normal != null && v.audio.normal === v.audio.slow && rate == null)
        err(errors, p, 'gleiche Aufnahme als Langsamversion braucht eine slowRate');
    }
  }
  return errors;
}

/** Allow the answer only after complete, visible native playback; network buffering may resume in place. */
export function createListeningGate(audio, {
  document: doc = globalThis.document,
  isCurrent = () => true,
  onChange = () => {},
  now = () => globalThis.performance.now()
} = {}) {
  let unlocked = false, session = null, disposed = false;
  const listeners = [];
  const latest = () => !disposed && !doc?.hidden && (!doc?.visibilityState || doc.visibilityState === 'visible') && isCurrent();
  const notify = value => { if (unlocked !== value) { unlocked = value; onChange(value); } };
  const invalidate = () => { session = null; notify(false); };
  const ready = () => latest() && audio.playbackRate === 1 && !audio.loop && !audio.seeking;
  const active = () => ready() && typeof audio.currentSrc === 'string' && audio.currentSrc !== '';
  const limit = 0.10;
  const positionOK = pos => Number.isFinite(pos) && pos >= 0;
  const sameSource = () => active() && session.src === audio.currentSrc;
  // Only visible playback time counts. A stalled clock is not listening time.
  const elapsedPlayback = (run, time) =>
    (time - run.started - run.bufferedMs - (run.wait ? time - run.wait.at : 0)) / 1000;
  const trackPosition = (pos, time) => {
    if (!sameSource() || !positionOK(pos) || pos + 0.03 < session.progress) return false;
    if (session.wait) return Math.abs(pos - session.wait.pos) <= limit;
    if (pos - session.startPosition > elapsedPlayback(session, time) + limit) return false;
    session.progress = Math.max(session.progress, pos);
    return true;
  };
  function on(target, name, task) {
    if (!target?.addEventListener) return;
    target.addEventListener(name, task);
    listeners.push([target, name, task]);
  }
  on(audio, 'play', ev => {
    invalidate();
    if (ev.isTrusted && ready() && Number.isFinite(audio.currentTime) &&
        audio.currentTime >= 0 && audio.currentTime <= limit)
      session = {src: audio.currentSrc, started: now(), startPosition: audio.currentTime,
        playing: false, progress: audio.currentTime, bufferedMs: 0, wait: null};
  });
  on(audio, 'playing', ev => {
    if (!ev.isTrusted || !session) return;
    const pos = audio.currentTime, time = now();
    if (!active() || audio.paused || (session.src && session.src !== audio.currentSrc) || !positionOK(pos) ||
        (!session.playing && pos > limit)) { invalidate(); return; }
    session.src = audio.currentSrc;
    if (!session.playing) {
      // Initial loading can also pause; it counts from the first real 'playing'.
      session.started = time;
      session.startPosition = session.progress = pos;
      session.playing = true;
    } else if (session.wait) {
      if (!trackPosition(pos, time)) { invalidate(); return; }
      session.bufferedMs += time - session.wait.at;
      session.wait = null;
      session.progress = Math.max(session.progress, pos);
    } else if (!trackPosition(pos, time)) invalidate();
  });
  on(audio, 'timeupdate', ev => {
    if (!ev.isTrusted || !session?.playing) return;
    if (!trackPosition(audio.currentTime, now())) invalidate();
  });
  const guardEvents = ['seeking','seeked','ratechange','emptied','abort','error'];
  for (const event of guardEvents) on(audio, event, invalidate);
  on(audio, 'loadstart', () => { if (session?.playing || (session?.src && session.src !== audio.currentSrc)) invalidate(); });
  on(audio, 'waiting', ev => {
    if (!session?.playing || audio.ended) return;
    const pos = audio.currentTime, time = now();
    if (!ev.isTrusted || audio.paused || !trackPosition(pos, time)) { invalidate(); return; }
    session.wait ??= {at: time, pos};
  });
  on(audio, 'pause', () => { if (!audio.ended) invalidate(); });
  on(doc, 'visibilitychange', () => { if (!latest()) invalidate(); });
  on(doc?.defaultView, 'pagehide', invalidate);
  on(audio, 'ended', ev => {
    const run = session;
    session = null;
    const duration = audio.duration;
    const tolerance = Math.min(0.085, duration * 0.10);
    if (ev.isTrusted && run?.playing && !run.wait && active() && run.src === audio.currentSrc &&
        audio.ended && audio.paused && Number.isFinite(duration) && duration > 0.14 &&
        audio.currentTime >= duration - tolerance && audio.currentTime + 0.03 >= run.progress &&
        elapsedPlayback(run, now()) >= duration - run.startPosition - tolerance) notify(true);
    else notify(false);
  });
  return Object.freeze({
    invalidate,
    isUnlocked: () => unlocked && latest(),
    dispose() {
      if (disposed) return;
      disposed = true;
      invalidate();
      for (const [target, name, task] of listeners) target.removeEventListener(name, task);
      listeners.length = 0;
    }
  });
}

const count = x => Number.isSafeInteger(x) && x >= 0 && x <= MAX_COUNT;
// Keep the existing fourteen persistent identities. An unknown/future/raw
// malformed record is not an empty learning history and must never be saved over.
const lessonIds = new Set(["uhr-volle-stunden","uhr-stunden-minuten","uhr-sieben-neunzehn","uhr-vor-nach","halb-acht","viertel-vor-acht","uhr-rund-um-halb","uhr-tageszeiten","uhr-zeit-im-satz","uhr-ungefaehr","uhr-zeitraeume","uhr-regional","uhr-unterwegs","uhr-wiederholung"]);
const emptyProgress = () => ({version:VERSION,lessons:Object.create(null)});
const exactKeys=(x,keys)=>record(x)&&Object.keys(x).sort().join(',')===keys;
export function readProgress(storage) {
  try {
    const raw=storage.getItem(PROGRESS_KEY);
    if(raw===null)return emptyProgress();
    const value=JSON.parse(raw);
    if(!exactKeys(value,'lessons,version')||value.version!==VERSION||!record(value.lessons))return null;
    const clean=emptyProgress();
    for(const [id,x] of Object.entries(value.lessons)){
      if(!lessonIds.has(id)||!exactKeys(x,'attempts,correct')||!count(x.attempts)||!count(x.correct)||x.correct>x.attempts)return null;
      clean.lessons[id]={attempts:x.attempts,correct:x.correct};
    }
    return clean;
  }catch{return null;}
}

// The browser caller must execute this synchronous read-modify-write inside
// its single cross-tab coordinator. One authoritative read; no salvage path.
export function recordAnswer(storage,id,correct) {
  const current=readProgress(storage);
  if(!current||!lessonIds.has(id)||typeof correct!=='boolean')return {progress:current,saved:false};
  const prev=current.lessons[id]??{attempts:0,correct:0};
  if(prev.attempts===MAX_COUNT)return {progress:current,saved:false};
  const out={version:VERSION,lessons:Object.assign(Object.create(null),current.lessons)};
  out.lessons[id]={attempts:prev.attempts+1,correct:prev.correct+Number(correct)};
  try{
    storage.setItem(PROGRESS_KEY,JSON.stringify(out));
    return {progress:out,saved:true};
  }catch{return {progress:current,saved:false};}
}
