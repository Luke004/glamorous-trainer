/* Glamorous-Trainer
 * Lieder hochladen, Abschnitte markieren und gezielt anspringen.
 * Alle Daten (Audiodateien + Abschnitte) bleiben lokal auf dem Gerät (IndexedDB).
 */
(() => {
  'use strict';

  // =====================================================================
  // Symbole (SVG)
  // =====================================================================
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.2v13.6a1 1 0 0 0 1.53.85l10.7-6.8a1 1 0 0 0 0-1.7L9.53 4.35A1 1 0 0 0 8 5.2z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect fill="currentColor" x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect fill="currentColor" x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle fill="currentColor" cx="5" cy="12" r="2"/><circle fill="currentColor" cx="12" cy="12" r="2"/><circle fill="currentColor" cx="19" cy="12" r="2"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle fill="none" stroke="currentColor" stroke-width="2" cx="12" cy="12" r="8.5"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 7.5V12l3 2"/></svg>',
    music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 18V5l11-2v13"/><circle fill="none" stroke="currentColor" stroke-width="2" cx="6" cy="18" r="3"/><circle fill="none" stroke="currentColor" stroke-width="2" cx="17" cy="16" r="3"/></svg>',
  };

  // =====================================================================
  // Hilfsfunktionen
  // =====================================================================
  const $ = (sel, root = document) => root.querySelector(sel);

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function isTyping(target) {
    return target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
  }

  // =====================================================================
  // Datenbank (IndexedDB) – speichert Lieder lokal auf dem Gerät
  // =====================================================================
  const db = (() => {
    let dbPromise = null;

    function open() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('glamorous-trainer', 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('songs')) d.createObjectStore('songs', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return dbPromise;
    }

    async function tx(stores, mode, fn) {
      const d = await open();
      return new Promise((resolve, reject) => {
        const t = d.transaction(stores, mode);
        let result;
        Promise.resolve(fn(t)).then(r => { result = r; });
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      });
    }

    const reqP = req => new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    return {
      allSongs: () => tx(['songs'], 'readonly', t => reqP(t.objectStore('songs').getAll())),
      getSong: id => tx(['songs'], 'readonly', t => reqP(t.objectStore('songs').get(id))),
      putSong: song => tx(['songs'], 'readwrite', t => { t.objectStore('songs').put(song); }),
      getAudio: id => tx(['audio'], 'readonly', t => reqP(t.objectStore('audio').get(id))),
      addSongWithAudio: (song, audio) => tx(['songs', 'audio'], 'readwrite', t => {
        t.objectStore('audio').put(audio);
        t.objectStore('songs').put(song);
      }),
      deleteSong: id => tx(['songs', 'audio'], 'readwrite', t => {
        t.objectStore('songs').delete(id);
        t.objectStore('audio').delete(id);
      }),
    };
  })();

  function requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch (_) { /* egal */ }
  }

  // =====================================================================
  // Audio-Analyse: Länge + Wellenform berechnen
  // =====================================================================
  const MIME_BY_EXT = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav',
    flac: 'audio/flac', aif: 'audio/aiff', aiff: 'audio/aiff', ogg: 'audio/ogg', oga: 'audio/ogg',
    opus: 'audio/ogg', webm: 'audio/webm', caf: 'audio/x-caf',
  };
  const ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.flac,.aif,.aiff,.ogg,.opus,.webm,.caf';

  function mimeFor(file) {
    if (file.type) return file.type;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    return MIME_BY_EXT[ext] || 'audio/mpeg';
  }

  function readArrayBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(file);
    });
  }

  function decodeAudio(ctx, buffer) {
    return new Promise((resolve, reject) => {
      // Callback-Variante funktioniert auch auf älteren iPhones
      const p = ctx.decodeAudioData(buffer, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  function computePeaks(audioBuffer, buckets) {
    const channels = [];
    for (let c = 0; c < Math.min(audioBuffer.numberOfChannels, 2); c++) channels.push(audioBuffer.getChannelData(c));
    const len = channels[0].length;
    const size = len / buckets;
    const peaks = new Array(buckets);
    let max = 0;
    for (let b = 0; b < buckets; b++) {
      const start = Math.floor(b * size);
      const end = Math.min(len, Math.floor((b + 1) * size));
      const step = Math.max(1, Math.floor((end - start) / 400)); // reicht für die Darstellung
      let peak = 0;
      for (const data of channels) {
        for (let i = start; i < end; i += step) {
          const v = Math.abs(data[i]);
          if (v > peak) peak = v;
        }
      }
      peaks[b] = peak;
      if (peak > max) max = peak;
    }
    return peaks.map(p => Math.round((max > 0 ? p / max : 0) * 1000) / 1000);
  }

  function probeDuration(blob) {
    return new Promise(resolve => {
      const a = new Audio();
      const url = URL.createObjectURL(blob);
      const done = d => { clearTimeout(timer); URL.revokeObjectURL(url); a.removeAttribute('src'); resolve(d); };
      const timer = setTimeout(() => done(null), 8000);
      a.preload = 'metadata';
      a.onloadedmetadata = () => done(isFinite(a.duration) && a.duration > 0 ? a.duration : null);
      a.onerror = () => done(null);
      a.src = url;
    });
  }

  async function analyzeAudio(file) {
    const data = await readArrayBuffer(file);
    let duration = null;
    let peaks = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      let ctx = null;
      try {
        ctx = new AC();
        const decoded = await decodeAudio(ctx, data.slice(0));
        duration = decoded.duration;
        peaks = computePeaks(decoded, 1000);
      } catch (_) {
        // Wellenform nicht möglich – Lied kann evtl. trotzdem abgespielt werden
      } finally {
        if (ctx && ctx.close) ctx.close().catch(() => {});
      }
    }
    if (!duration) duration = await probeDuration(new Blob([data], { type: mimeFor(file) }));
    if (!duration) throw new Error('unsupported');
    return { data, duration, peaks };
  }

  // =====================================================================
  // Dialoge & Aktionsmenüs
  // =====================================================================
  const overlays = [];

  function openOverlay(content, { sheet = false, backdropCancels = false, onCancel }) {
    const ov = document.createElement('div');
    ov.className = 'overlay' + (sheet ? ' sheet' : '');
    ov.appendChild(content);
    const entry = {
      ov, onCancel, busy: false,
      close() {
        const i = overlays.indexOf(entry);
        if (i >= 0) overlays.splice(i, 1);
        ov.remove();
      },
    };
    let downOnBackdrop = false;
    ov.addEventListener('pointerdown', e => { downOnBackdrop = e.target === ov; });
    ov.addEventListener('click', e => {
      if (backdropCancels && e.target === ov && downOnBackdrop && !entry.busy) onCancel();
    });
    $('#overlay-root').appendChild(ov);
    overlays.push(entry);
    return entry;
  }

  function closeAllOverlays() {
    while (overlays.length) overlays[overlays.length - 1].close();
  }

  /** Eingabedialog. Gibt den eingegebenen Text zurück oder null bei "Abbrechen". */
  function promptDialog({ title, message = '', value = '', placeholder = '', okLabel = 'OK' }) {
    return new Promise(resolve => {
      const d = el(`
        <div class="dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <div class="dialog-body">
            <h2>${escapeHtml(title)}</h2>
            ${message ? `<p>${escapeHtml(message)}</p>` : ''}
            <input class="text-input" type="text" maxlength="120" autocomplete="off" enterkeyhint="done"
                   placeholder="${escapeHtml(placeholder)}">
          </div>
          <div class="dialog-buttons">
            <button type="button" data-act="cancel">Abbrechen</button>
            <button type="button" class="primary" data-act="ok">${escapeHtml(okLabel)}</button>
          </div>
        </div>`);
      const input = $('input', d);
      const ok = $('[data-act="ok"]', d);
      input.value = value;
      const update = () => { ok.disabled = !input.value.trim(); };
      const finish = result => { entry.close(); resolve(result); };
      const entry = openOverlay(d, { onCancel: () => finish(null) });
      input.addEventListener('input', update);
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && input.value.trim()) { e.preventDefault(); finish(input.value.trim()); }
      });
      $('[data-act="cancel"]', d).addEventListener('click', () => finish(null));
      ok.addEventListener('click', () => { if (input.value.trim()) finish(input.value.trim()); });
      update();
      input.focus();
      if (value) input.select();
    });
  }

  /** Sicherheitsabfrage. Gibt true/false zurück. */
  function confirmDialog({ title, message = '', okLabel = 'OK', danger = false }) {
    return new Promise(resolve => {
      const d = el(`
        <div class="dialog" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <div class="dialog-body">
            <h2>${escapeHtml(title)}</h2>
            ${message ? `<p>${escapeHtml(message)}</p>` : ''}
          </div>
          <div class="dialog-buttons">
            <button type="button" data-act="cancel">Abbrechen</button>
            <button type="button" class="${danger ? 'danger' : 'primary'}" data-act="ok">${escapeHtml(okLabel)}</button>
          </div>
        </div>`);
      const finish = r => { entry.close(); resolve(r); };
      const entry = openOverlay(d, { onCancel: () => finish(false) });
      $('[data-act="cancel"]', d).addEventListener('click', () => finish(false));
      $('[data-act="ok"]', d).addEventListener('click', () => finish(true));
      $('[data-act="ok"]', d).focus();
    });
  }

  /** Dialog mit mehreren Wahlmöglichkeiten. Gibt den value des gewählten Knopfs zurück oder null. */
  function choiceDialog({ title, message = '', choices }) {
    return new Promise(resolve => {
      const d = el(`
        <div class="dialog" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <div class="dialog-body">
            <h2>${escapeHtml(title)}</h2>
            ${message ? `<p>${escapeHtml(message)}</p>` : ''}
          </div>
          <div class="dialog-buttons">
            <button type="button" data-act="cancel">Abbrechen</button>
          </div>
        </div>`);
      const finish = r => { entry.close(); resolve(r); };
      const entry = openOverlay(d, { onCancel: () => finish(null) });
      const bar = $('.dialog-buttons', d);
      $('[data-act="cancel"]', d).addEventListener('click', () => finish(null));
      choices.forEach(c => {
        const b = el(`<button type="button" class="${c.cls || ''}">${escapeHtml(c.label)}</button>`);
        b.addEventListener('click', () => finish(c.value));
        bar.appendChild(b);
      });
    });
  }

  // =====================================================================
  // Abschnitte exportieren / importieren (kleine .json-Datei, ohne Audio)
  // =====================================================================
  const EXPORT_APP_ID = 'glamorous-trainer';
  const isTouchDevice = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function safeFileName(s) {
    return String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 80) || 'Lied';
  }

  function downloadFile(file) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /** Wichtig: ohne vorheriges await aufrufen, damit das Teilen-Menü auf dem iPhone erlaubt ist. */
  function exportSections(song) {
    const sections = (song.sections || []).map(s => ({ time: Math.round(s.time * 1000) / 1000, label: s.label }));
    if (!sections.length) { toast('Dieses Lied hat noch keine Abschnitte'); return; }
    const payload = {
      app: EXPORT_APP_ID,
      format: 1,
      title: song.title,
      fileName: song.fileName || '',
      duration: Math.round((song.duration || 0) * 1000) / 1000,
      exportedAt: new Date().toISOString(),
      sections,
    };
    const name = `${safeFileName(song.title)} - Abschnitte.json`;
    const file = new File([JSON.stringify(payload, null, 2)], name, { type: 'application/json' });

    if (isTouchDevice() && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(err => {
        if (err && err.name === 'AbortError') return; // Teilen abgebrochen
        downloadFile(file);
      });
    } else {
      downloadFile(file);
      toast('Abschnitte exportiert');
    }
  }

  /** Öffnet die Dateiauswahl (muss direkt aus einem Tipp/Klick heraus passieren). */
  function pickFile() {
    return new Promise(resolve => {
      document.querySelectorAll('input.import-picker').forEach(i => i.remove());
      const input = document.createElement('input');
      input.type = 'file';
      input.className = 'import-picker visually-hidden';
      input.addEventListener('change', () => {
        const f = input.files && input.files[0];
        input.remove();
        resolve(f || null);
      });
      document.body.appendChild(input);
      input.click();
    });
  }

  function parseSectionsFile(text) {
    let data;
    try { data = JSON.parse(text); } catch (_) { return null; }
    if (!data || data.app !== EXPORT_APP_ID || !Array.isArray(data.sections)) return null;
    const sections = data.sections
      .filter(s => s && typeof s.label === 'string' && s.label.trim() && isFinite(s.time) && s.time >= 0)
      .map(s => ({ time: Number(s.time), label: s.label.trim().slice(0, 120) }));
    return { title: typeof data.title === 'string' ? data.title : '', duration: Number(data.duration) || 0, sections };
  }

  async function importSections(song) {
    const file = await pickFile();
    if (!file) return false;
    let parsed = null;
    try { parsed = parseSectionsFile(await file.text()); } catch (_) { parsed = null; }
    if (!parsed) {
      await confirmDialog({ title: 'Import nicht möglich', message: 'Diese Datei enthält keine Abschnitte aus dem Glamorous-Trainer.' });
      return false;
    }
    if (!parsed.sections.length) { toast('Die Datei enthält keine Abschnitte'); return false; }

    const fresh = await db.getSong(song.id);
    if (!fresh) return false;
    const existing = fresh.sections || [];
    const n = parsed.sections.length;
    let message = `${n} ${n === 1 ? 'Abschnitt' : 'Abschnitte'}${parsed.title ? ` aus „${parsed.title}“` : ''}.`;
    if (parsed.duration && fresh.duration && Math.abs(parsed.duration - fresh.duration) > 2) {
      message += ` Achtung: Die Datei gehört zu einem Lied mit Länge ${formatTime(parsed.duration)}, dieses Lied ist ${formatTime(fresh.duration)} lang. Die Zeitpunkte passen evtl. nicht.`;
    }

    let mode;
    if (existing.length) {
      message += ` Das Lied hat bereits ${existing.length} ${existing.length === 1 ? 'Abschnitt' : 'Abschnitte'}.`;
      mode = await choiceDialog({
        title: 'Abschnitte importieren',
        message,
        choices: [
          { label: 'Ergänzen', value: 'merge' },
          { label: 'Ersetzen', value: 'replace', cls: 'danger' },
        ],
      });
    } else {
      mode = (await confirmDialog({ title: 'Abschnitte importieren', message, okLabel: 'Importieren' })) ? 'replace' : null;
    }
    if (!mode) return false;

    const incoming = parsed.sections.map(s => ({ id: uid(), time: s.time, label: s.label }));
    let added = incoming;
    if (mode === 'merge') {
      added = incoming.filter(s => !existing.some(e => Math.abs(e.time - s.time) < 0.05 && e.label === s.label));
      fresh.sections = existing.concat(added);
    } else {
      fresh.sections = incoming;
    }
    fresh.sections.sort((a, b) => a.time - b.time);
    await db.putSong(fresh);
    toast(`${added.length} ${added.length === 1 ? 'Abschnitt' : 'Abschnitte'} importiert`);
    return true;
  }

  /** Aktionsmenü von unten (bei Gedrückthalten / Rechtsklick). */
  function actionSheet(title, actions) {
    const d = el(`
      <div class="action-sheet" role="menu">
        <div class="action-group">
          <div class="action-title">${escapeHtml(title)}</div>
        </div>
        <div class="action-group">
          <button type="button" class="cancel">Abbrechen</button>
        </div>
      </div>`);
    const group = d.firstElementChild;
    const entry = openOverlay(d, { sheet: true, backdropCancels: true, onCancel: () => entry.close() });
    actions.forEach(a => {
      const b = el(`<button type="button" role="menuitem" class="${a.danger ? 'danger' : ''}">${escapeHtml(a.label)}</button>`);
      b.addEventListener('click', () => { entry.close(); a.run(); });
      group.appendChild(b);
    });
    $('.cancel', d).addEventListener('click', () => entry.close());
    const first = group.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  /** Dialog "Neues Lied anlegen". Speichert das Lied und gibt es zurück (oder null). */
  function newSongDialog() {
    return new Promise(resolve => {
      const d = el(`
        <div class="dialog" role="dialog" aria-modal="true" aria-label="Neues Lied anlegen">
          <div class="dialog-body">
            <h2>Neues Lied anlegen</h2>
            <input type="file" class="visually-hidden" accept="${ACCEPT}" tabindex="-1">
            <div class="field">
              <span class="field-label">Audiodatei</span>
              <button type="button" class="file-pick">
                ${ICON.music}
                <span class="file-pick-text">
                  <span class="file-pick-name">Datei auswählen …</span>
                  <span class="file-pick-sub">MP3, M4A, WAV, AAC, FLAC …</span>
                </span>
              </button>
            </div>
            <label class="field">
              <span class="field-label">Titel</span>
              <input class="text-input" type="text" maxlength="120" autocomplete="off" enterkeyhint="done"
                     placeholder="z. B. Showtanz 2027">
            </label>
            <div class="busy" hidden><span class="spinner"></span>Lied wird verarbeitet …</div>
            <div class="error-text" hidden></div>
          </div>
          <div class="dialog-buttons">
            <button type="button" data-act="cancel">Abbrechen</button>
            <button type="button" class="primary" data-act="ok">OK</button>
          </div>
        </div>`);

      const fileInput = $('input[type="file"]', d);
      const pick = $('.file-pick', d);
      const titleInput = $('.text-input', d);
      const ok = $('[data-act="ok"]', d);
      const cancel = $('[data-act="cancel"]', d);
      const busy = $('.busy', d);
      const errorText = $('.error-text', d);
      let file = null;
      let autoTitle = '';

      const finish = r => { entry.close(); resolve(r); };
      const entry = openOverlay(d, { onCancel: () => finish(null) });

      const update = () => { ok.disabled = !(file && titleInput.value.trim()) || entry.busy; };
      const setError = msg => { errorText.textContent = msg || ''; errorText.hidden = !msg; };

      function setFile(f) {
        if (!f) return;
        file = f;
        setError('');
        pick.classList.add('has-file');
        $('.file-pick-name', d).textContent = f.name;
        $('.file-pick-sub', d).textContent = `${(f.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB · tippen zum Ändern`;
        const suggestion = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
        if (!titleInput.value.trim() || titleInput.value === autoTitle) {
          titleInput.value = suggestion;
          autoTitle = suggestion;
        }
        update();
      }

      pick.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', () => setFile(fileInput.files && fileInput.files[0]));
      // Am PC: Datei per Drag & Drop auf den Dialog ziehen
      d.addEventListener('dragover', e => { e.preventDefault(); pick.classList.add('has-file'); });
      d.addEventListener('dragleave', () => { if (!file) pick.classList.remove('has-file'); });
      d.addEventListener('drop', e => {
        e.preventDefault();
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) setFile(f); else if (!file) pick.classList.remove('has-file');
      });

      titleInput.addEventListener('input', update);
      titleInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) save(); }
      });
      cancel.addEventListener('click', () => { if (!entry.busy) finish(null); });
      ok.addEventListener('click', () => save());

      async function save() {
        if (!file || !titleInput.value.trim() || entry.busy) return;
        entry.busy = true;
        busy.hidden = false;
        setError('');
        cancel.disabled = true;
        titleInput.disabled = true;
        pick.disabled = true;
        update();
        try {
          const { data, duration, peaks } = await analyzeAudio(file);
          const song = {
            id: uid(),
            title: titleInput.value.trim(),
            fileName: file.name,
            duration,
            peaks,
            sections: [],
            createdAt: Date.now(),
          };
          await db.addSongWithAudio(song, { id: song.id, data, type: mimeFor(file) });
          requestPersistentStorage();
          finish(song);
        } catch (err) {
          console.error(err);
          entry.busy = false;
          busy.hidden = true;
          cancel.disabled = false;
          titleInput.disabled = false;
          pick.disabled = false;
          update();
          if (err && err.message === 'unsupported') {
            setError('Dieses Audioformat kann auf diesem Gerät leider nicht abgespielt werden.');
          } else if (err && err.name === 'QuotaExceededError') {
            setError('Nicht genug Speicherplatz auf dem Gerät.');
          } else {
            setError('Das Lied konnte nicht gespeichert werden.');
          }
        }
      }

      update();
    });
  }

  // =====================================================================
  // Listeneinträge: Antippen, nach links wischen, gedrückt halten, Rechtsklick
  // =====================================================================
  let openRow = null;

  document.addEventListener('pointerdown', e => {
    if (openRow && !openRow.li.contains(e.target)) openRow.close();
  }, true);

  /**
   * @param li       das <li class="row">
   * @param options  { onTap, menuTitle, actions: [{label, cls, icon, danger, run, swipe}], onDeleteKey }
   *                 Aktionen mit swipe:false erscheinen nur im Menü; beim Wischen gibt es dann einen "Mehr"-Knopf.
   */
  function setupRow(li, { onTap, menuTitle, actions, onDeleteKey }) {
    const content = $('.row-content', li);
    const actionsEl = el('<div class="row-actions"></div>');
    const swipeActions = actions.filter(a => a.swipe !== false);
    if (swipeActions.length < actions.length) {
      swipeActions.unshift({ label: 'Mehr', cls: 'act-more', icon: ICON.more, run: () => showMenu() });
    }
    swipeActions.forEach(a => {
      const b = el(`<button type="button" class="${a.cls}" tabindex="-1">${a.icon}<span>${escapeHtml(a.shortLabel || a.label)}</span></button>`);
      b.addEventListener('click', e => { e.stopPropagation(); close(); a.run(); });
      actionsEl.appendChild(b);
    });
    li.insertBefore(actionsEl, content);

    const showMenu = () => {
      close();
      actionSheet(menuTitle(), actions.map(a => ({ label: a.label, danger: a.danger, run: a.run })));
    };

    let isOpen = false;
    let offset = 0;
    const width = () => actionsEl.offsetWidth;
    const setOffset = x => {
      offset = x;
      content.style.transform = x ? `translateX(${x}px)` : '';
      if (x) li.classList.add('revealed');
      // Aktionsknöpfe erst nach dem Zurückgleiten wieder verstecken
      else setTimeout(() => { if (!offset && pid === null) li.classList.remove('revealed'); }, 260);
    };

    function open() {
      if (openRow && openRow.li !== li) openRow.close();
      isOpen = true;
      setOffset(-width());
      openRow = { li, close };
    }
    function close() {
      isOpen = false;
      setOffset(0);
      if (openRow && openRow.li === li) openRow = null;
    }

    let pid = null, startX = 0, startY = 0, base = 0, mode = null;
    let longTimer = null, longFired = false, suppressClick = false;

    content.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.row-more')) return;
      pid = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      base = isOpen ? -width() : 0;
      mode = null;
      longFired = false;
      suppressClick = false;
      clearTimeout(longTimer);
      longTimer = setTimeout(() => {
        if (mode !== null) return;
        longFired = true;
        suppressClick = true;
        if (navigator.vibrate) navigator.vibrate(15);
        showMenu();
      }, 550);
    });

    content.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (mode === null) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          mode = 'swipe';
          clearTimeout(longTimer);
          if (openRow && openRow.li !== li) openRow.close();
          try { content.setPointerCapture(pid); } catch (_) {}
          content.classList.add('dragging');
        } else if (Math.abs(dy) > 8) {
          mode = 'scroll';
          clearTimeout(longTimer);
        }
      }
      if (mode === 'swipe') {
        li.classList.add('revealed');
        const w = width();
        let x = base + dx;
        if (x > 0) x = 0;
        if (x < -w) x = -w - (-w - x) * 0.25; // leichter Gummiband-Effekt
        setOffset(x);
      }
    });

    const endGesture = e => {
      if (e.pointerId !== pid) return;
      clearTimeout(longTimer);
      if (mode === 'swipe') {
        suppressClick = true;
        content.classList.remove('dragging');
        if (offset < -width() * 0.4) open(); else close();
      }
      pid = null;
      mode = null;
    };
    content.addEventListener('pointerup', endGesture);
    content.addEventListener('pointercancel', e => {
      if (e.pointerId !== pid) return;
      clearTimeout(longTimer);
      content.classList.remove('dragging');
      if (mode === 'swipe') { if (isOpen) open(); else close(); }
      pid = null;
      mode = null;
    });

    content.addEventListener('click', e => {
      if (e.target.closest('.row-more')) return;
      if (suppressClick) { suppressClick = false; return; }
      if (isOpen) { close(); return; }
      onTap();
    });

    content.addEventListener('contextmenu', e => {
      e.preventDefault();
      clearTimeout(longTimer);
      if (longFired) return;
      showMenu();
    });

    content.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); onTap(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && onDeleteKey) { e.preventDefault(); onDeleteKey(); }
    });

    const more = $('.row-more', li);
    if (more) more.addEventListener('click', e => { e.stopPropagation(); showMenu(); });
  }

  // =====================================================================
  // Navigation
  // =====================================================================
  let cleanupPage = null;
  let cameFromList = false;
  let pageKeyHandler = null;

  function route() {
    closeAllOverlays();
    openRow = null;
    if (cleanupPage) { cleanupPage(); cleanupPage = null; }
    pageKeyHandler = null;
    const m = location.hash.match(/^#\/song\/(.+)$/);
    if (m) renderPlayer(decodeURIComponent(m[1]));
    else renderList();
  }

  function goToSong(id) {
    cameFromList = true;
    location.hash = '#/song/' + encodeURIComponent(id);
  }

  function goToList() {
    if (cameFromList) { cameFromList = false; history.back(); }
    else location.replace('#/');
  }

  document.addEventListener('keydown', e => {
    if (overlays.length) {
      const top = overlays[overlays.length - 1];
      if (e.key === 'Escape' && !top.busy) { e.preventDefault(); top.onCancel(); }
      return;
    }
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (pageKeyHandler) pageKeyHandler(e);
  });

  // =====================================================================
  // Seite 1: Liedauswahl
  // =====================================================================
  async function renderList() {
    const app = $('#app');
    app.innerHTML = `
      <div class="page">
        <header class="header"><h1 class="brand">Glamorous-Trainer</h1></header>
        <div class="scroll"><div class="list-host"></div></div>
        <button type="button" class="round-btn fab" aria-label="Neues Lied anlegen" title="Neues Lied anlegen (N)">${ICON.plus}</button>
      </div>`;

    $('.fab', app).addEventListener('click', addSong);
    pageKeyHandler = e => {
      if (e.key === 'n' || e.key === 'N' || e.key === '+') { e.preventDefault(); addSong(); }
    };

    let songs = [];
    try {
      songs = await db.allSongs();
    } catch (err) {
      console.error(err);
      $('.list-host', app).innerHTML = `<div class="empty"><strong>Speicher nicht verfügbar</strong>Die Lieder konnten nicht geladen werden. Im privaten Surfmodus funktioniert die App eventuell nicht.</div>`;
      return;
    }
    if (location.hash.startsWith('#/song/')) return; // inzwischen weiter navigiert
    songs.sort((a, b) => a.title.localeCompare(b.title, 'de', { sensitivity: 'base', numeric: true }));
    const host = $('.list-host', app);
    if (!host) return;

    if (!songs.length) {
      host.innerHTML = `
        <div class="empty">
          <strong>Noch keine Lieder</strong>
          Tippe unten rechts auf <b>+</b>, um euer erstes Tanzlied hochzuladen.
        </div>`;
      return;
    }

    const ul = el('<ul class="list"></ul>');
    for (const song of songs) {
      const n = song.sections ? song.sections.length : 0;
      const li = el(`
        <li class="row">
          <div class="row-content" tabindex="0" role="button">
            <div class="row-main">
              <div class="row-title"></div>
              <div class="row-sub">${formatTime(song.duration)} · ${n} ${n === 1 ? 'Abschnitt' : 'Abschnitte'}</div>
            </div>
            <button type="button" class="row-more" aria-label="Optionen" title="Optionen">${ICON.more}</button>
            <span class="row-chevron">${ICON.chevron}</span>
          </div>
        </li>`);
      $('.row-title', li).textContent = song.title;
      setupRow(li, {
        onTap: () => goToSong(song.id),
        menuTitle: () => song.title,
        onDeleteKey: () => deleteSong(song),
        actions: [
          { label: 'Abschnitte exportieren', swipe: false, run: () => exportSections(song) },
          {
            label: 'Abschnitte importieren', swipe: false,
            run: async () => { if (await importSections(song)) renderList(); },
          },
          { label: 'Umbenennen', cls: 'act-rename', icon: ICON.pencil, run: () => renameSong(song) },
          { label: 'Löschen', cls: 'act-delete', icon: ICON.trash, danger: true, run: () => deleteSong(song) },
        ],
      });
      ul.appendChild(li);
    }
    host.appendChild(ul);
    host.appendChild(el(`
      <div class="hint">
        <span class="hint-touch">Nach links wischen oder gedrückt halten für Optionen (Umbenennen, Löschen, Abschnitte exportieren / importieren)</span>
        <span class="hint-pc">Rechtsklick oder <b>⋯</b> für Optionen (Umbenennen, Löschen, Abschnitte exportieren / importieren) · <kbd>N</kbd> neues Lied</span>
      </div>`));
  }

  async function addSong() {
    const song = await newSongDialog();
    if (song) {
      toast(`„${song.title}“ hinzugefügt`);
      if (!location.hash.startsWith('#/song/')) renderList();
    }
  }

  async function renameSong(song) {
    const title = await promptDialog({ title: 'Lied umbenennen', value: song.title, placeholder: 'Titel' });
    if (!title || title === song.title) return;
    const fresh = await db.getSong(song.id);
    if (!fresh) return;
    fresh.title = title;
    await db.putSong(fresh);
    renderList();
  }

  async function deleteSong(song) {
    const ok = await confirmDialog({
      title: 'Lied löschen?',
      message: `„${song.title}“ und alle Abschnitte werden von diesem Gerät gelöscht.`,
      okLabel: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    await db.deleteSong(song.id);
    toast('Lied gelöscht');
    renderList();
  }

  // =====================================================================
  // Seite 2: Abspielseite
  // =====================================================================
  async function renderPlayer(id) {
    const app = $('#app');
    let song;
    let audioRec;
    try {
      [song, audioRec] = await Promise.all([db.getSong(id), db.getAudio(id)]);
    } catch (err) {
      console.error(err);
    }
    if (location.hash !== '#/song/' + encodeURIComponent(id)) return; // inzwischen weiter navigiert
    if (!song || !audioRec) {
      app.innerHTML = `
        <div class="page">
          <header class="header"><button type="button" class="back-btn">${ICON.back}Lieder</button><h1>Nicht gefunden</h1></header>
          <div class="empty">Dieses Lied gibt es auf diesem Gerät nicht (mehr).</div>
        </div>`;
      $('.back-btn', app).addEventListener('click', goToList);
      return;
    }
    if (!Array.isArray(song.sections)) song.sections = [];

    app.innerHTML = `
      <div class="page player">
        <header class="header">
          <button type="button" class="back-btn" aria-label="Zurück zur Liedauswahl">${ICON.back}Lieder</button>
          <h1></h1>
        </header>
        <div class="scroll"><div class="sections-host"></div></div>
        <div class="controls">
          <button type="button" class="round-btn btn-play" aria-label="Abspielen" title="Abspielen / Pause (Leertaste)">${ICON.play}</button>
          <button type="button" class="round-btn btn-plus" aria-label="Neuen Abschnitt anlegen" title="Neuen Abschnitt anlegen (N)">${ICON.plus}</button>
        </div>
        <div class="timeline-wrap">
          <div class="timeline" role="slider" tabindex="0" aria-label="Position im Lied" aria-valuemin="0">
            <canvas></canvas>
          </div>
          <div class="time-display"><b class="t-pos">0:00</b> / <span class="t-dur">0:00</span></div>
        </div>
      </div>`;

    $('h1', app).textContent = song.title;
    const btnPlay = $('.btn-play', app);
    const btnPlus = $('.btn-plus', app);
    const timeline = $('.timeline', app);
    const canvas = $('canvas', timeline);
    const ctx2d = canvas.getContext('2d');
    const tPos = $('.t-pos', app);
    const tDur = $('.t-dur', app);
    const sectionsHost = $('.sections-host', app);

    // ---------- Audio ----------
    const blob = new Blob([audioRec.data], { type: audioRec.type || 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    try { audio.load(); } catch (_) {}

    const st = {
      position: 0,
      duration: song.duration || 0,
      playing: false,
      scrubbing: false,
      pendingSeek: null,
      raf: 0,
      currentId: null,
      cssW: 0,
      cssH: 0,
      dpr: 1,
    };
    tDur.textContent = formatTime(st.duration);

    const hasMeta = () => audio.readyState >= 1;

    function applySeek(t) {
      if (hasMeta()) {
        try { audio.currentTime = t; st.pendingSeek = null; } catch (_) { st.pendingSeek = t; }
      } else {
        st.pendingSeek = t;
      }
    }

    function seek(t) {
      st.position = clamp(t, 0, st.duration || 0);
      applySeek(st.position);
      refresh();
    }

    function play() {
      if (st.duration && st.position >= st.duration - 0.05) st.position = 0;
      applySeek(st.position);
      const p = audio.play();
      if (p && p.catch) {
        p.catch(err => {
          if (err && err.name === 'AbortError') return;
          console.error(err);
          toast('Abspielen nicht möglich');
        });
      }
    }

    function pause() {
      audio.pause();
    }

    function togglePlay() {
      if (st.playing) pause(); else play();
    }

    function setPlayingUi(playing) {
      st.playing = playing;
      btnPlay.innerHTML = playing ? ICON.pause : ICON.play;
      btnPlay.setAttribute('aria-label', playing ? 'Pause' : 'Abspielen');
      cancelAnimationFrame(st.raf);
      if (playing) st.raf = requestAnimationFrame(tick);
    }

    function tick() {
      if (!st.scrubbing && st.pendingSeek === null) st.position = audio.currentTime;
      refresh();
      if (st.playing) st.raf = requestAnimationFrame(tick);
    }

    audio.addEventListener('loadedmetadata', () => {
      if (!song.duration && isFinite(audio.duration) && audio.duration > 0) {
        st.duration = audio.duration;
        tDur.textContent = formatTime(st.duration);
      }
      if (st.pendingSeek !== null) applySeek(st.pendingSeek);
      refresh();
    });
    audio.addEventListener('play', () => setPlayingUi(true));
    audio.addEventListener('pause', () => {
      setPlayingUi(false);
      if (!st.scrubbing && st.pendingSeek === null) st.position = audio.currentTime;
      refresh();
    });
    audio.addEventListener('ended', () => {
      setPlayingUi(false);
      st.position = st.duration;
      refresh();
    });
    audio.addEventListener('error', () => toast('Audiodatei kann nicht geladen werden'));

    btnPlay.addEventListener('click', togglePlay);
    btnPlus.addEventListener('click', addSection);
    $('.back-btn', app).addEventListener('click', goToList);

    // ---------- Abschnitte ----------
    const sortSections = () => song.sections.sort((a, b) => a.time - b.time);
    sortSections();

    async function saveSong() {
      try {
        await db.putSong(song);
      } catch (err) {
        console.error(err);
        toast('Speichern fehlgeschlagen');
      }
    }

    function currentPosition() {
      if (st.playing && !st.scrubbing && st.pendingSeek === null) st.position = audio.currentTime;
      return st.position;
    }

    function renderSections() {
      openRow = null;
      st.currentId = null;
      sectionsHost.innerHTML = '';
      if (!song.sections.length) {
        sectionsHost.innerHTML = `
          <div class="empty">
            <strong>Noch keine Abschnitte</strong>
            Schiebe die blaue Linie an die gewünschte Stelle und tippe auf <b>+</b>,
            um dort einen Abschnitt anzulegen.
          </div>`;
        return;
      }
      const ul = el('<ul class="list"></ul>');
      for (const sec of song.sections) {
        const li = el(`
          <li class="row" data-id="${escapeHtml(sec.id)}">
            <div class="row-content" tabindex="0" role="button">
              <span class="section-time">${formatTime(sec.time)}</span>
              <span class="section-label"></span>
              <button type="button" class="row-more" aria-label="Optionen" title="Optionen">${ICON.more}</button>
            </div>
          </li>`);
        $('.section-label', li).textContent = sec.label;
        setupRow(li, {
          onTap: () => seek(sec.time),
          menuTitle: () => `${formatTime(sec.time)} ${sec.label}`,
          onDeleteKey: () => deleteSection(sec),
          actions: [
            {
              label: 'Zeitpunkt auf aktuelle Position setzen', shortLabel: 'Hierher',
              cls: 'act-time', icon: ICON.clock, run: () => moveSection(sec),
            },
            { label: 'Umbenennen', cls: 'act-rename', icon: ICON.pencil, run: () => renameSection(sec) },
            { label: 'Löschen', cls: 'act-delete', icon: ICON.trash, danger: true, run: () => deleteSection(sec) },
          ],
        });
        ul.appendChild(li);
      }
      sectionsHost.appendChild(ul);
      sectionsHost.appendChild(el(`
        <div class="hint">
          <span class="hint-touch">Abschnitt antippen = dorthin springen · nach links wischen oder gedrückt halten für weitere Optionen</span>
          <span class="hint-pc">
            Klick = springen · Rechtsklick oder <b>⋯</b> = Optionen<br>
            <kbd>Leertaste</kbd> Play/Pause · <kbd>←</kbd><kbd>→</kbd> 5 s (mit <kbd>Shift</kbd> 1 s) ·
            <kbd>↑</kbd><kbd>↓</kbd> Abschnitt · <kbd>1</kbd>–<kbd>9</kbd> Abschnitt direkt · <kbd>N</kbd> neuer Abschnitt · <kbd>Esc</kbd> zurück
          </span>
        </div>`));
      updateCurrentSection();
    }

    function sectionIndexAt(pos) {
      let idx = -1;
      for (let i = 0; i < song.sections.length; i++) {
        if (song.sections[i].time <= pos + 0.05) idx = i; else break;
      }
      return idx;
    }

    function updateCurrentSection() {
      const idx = sectionIndexAt(st.position);
      const id = idx >= 0 ? song.sections[idx].id : null;
      if (id === st.currentId) return;
      const prev = st.currentId && sectionsHost.querySelector(`.row[data-id="${CSS.escape(st.currentId)}"]`);
      if (prev) prev.classList.remove('current');
      const next = id && sectionsHost.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
      if (next) next.classList.add('current');
      st.currentId = id;
    }

    function scrollSectionIntoView(id) {
      const row = sectionsHost.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    async function addSection() {
      const time = currentPosition();
      const label = await promptDialog({
        title: 'Neuen Abschnitt anlegen',
        message: `Position: ${formatTime(time)}`,
        placeholder: 'Bezeichnung, z. B. Part 1',
      });
      if (!label) return;
      const sec = { id: uid(), time, label };
      song.sections.push(sec);
      sortSections();
      await saveSong();
      renderSections();
      scrollSectionIntoView(sec.id);
    }

    async function renameSection(sec) {
      const label = await promptDialog({ title: 'Abschnitt umbenennen', value: sec.label, placeholder: 'Bezeichnung' });
      if (!label || label === sec.label) return;
      sec.label = label;
      await saveSong();
      renderSections();
    }

    async function moveSection(sec) {
      const time = currentPosition();
      sec.time = time;
      sortSections();
      await saveSong();
      renderSections();
      refresh();
      toast(`„${sec.label}“ jetzt bei ${formatTime(time)}`);
    }

    async function deleteSection(sec) {
      const ok = await confirmDialog({
        title: 'Abschnitt löschen?',
        message: `„${sec.label}“ (${formatTime(sec.time)}) wird gelöscht.`,
        okLabel: 'Löschen',
        danger: true,
      });
      if (!ok) return;
      song.sections = song.sections.filter(s => s !== sec);
      await saveSong();
      renderSections();
      refresh();
    }

    // ---------- Zeitleiste (Wellenform + blaue Linie) ----------
    const PAD = 10;
    const TOP = 16;

    function resizeCanvas() {
      const r = timeline.getBoundingClientRect();
      st.dpr = window.devicePixelRatio || 1;
      st.cssW = r.width;
      st.cssH = r.height;
      canvas.width = Math.round(r.width * st.dpr);
      canvas.height = Math.round(r.height * st.dpr);
      draw();
    }

    const timeToX = t => PAD + (st.duration ? t / st.duration : 0) * (st.cssW - 2 * PAD);

    function roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    function draw() {
      const W = st.cssW, H = st.cssH;
      if (!W || !H) return;
      const c = ctx2d;
      c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      c.clearRect(0, 0, W, H);

      const boxTop = TOP;
      const boxH = H - TOP - 1;
      roundRect(c, 1, boxTop, W - 2, boxH, 10);
      c.fillStyle = '#1a1d26';
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = '#2e3342';
      c.stroke();

      const px = timeToX(st.position);
      const innerW = W - 2 * PAD;
      const mid = boxTop + boxH / 2;
      const maxBar = boxH - 14;
      const peaks = song.peaks;
      const barStep = 3;
      const bars = Math.max(1, Math.floor(innerW / barStep));

      for (let i = 0; i < bars; i++) {
        const x = PAD + i * barStep;
        let v = 0.04;
        if (peaks && peaks.length) {
          const a = Math.floor((i / bars) * peaks.length);
          const b = Math.max(a + 1, Math.floor(((i + 1) / bars) * peaks.length));
          v = 0;
          for (let k = a; k < b && k < peaks.length; k++) if (peaks[k] > v) v = peaks[k];
        }
        const h = Math.max(2, v * maxBar);
        c.fillStyle = x + 1 <= px ? '#5fbdf5' : '#4a5266';
        c.fillRect(x, mid - h / 2, 2, h);
      }

      // Abschnitts-Markierungen
      for (const s of song.sections) {
        const x = timeToX(s.time);
        c.fillStyle = 'rgba(245, 185, 66, 0.6)';
        c.fillRect(x - 0.75, boxTop + 2, 1.5, boxH - 4);
        c.fillStyle = '#f5b942';
        c.beginPath();
        c.moveTo(x - 5, boxTop - 9);
        c.lineTo(x + 5, boxTop - 9);
        c.lineTo(x, boxTop - 1);
        c.closePath();
        c.fill();
      }

      // Blaue Linie (aktuelle Position)
      c.fillStyle = '#1ea0f0';
      c.fillRect(px - 1.5, 2, 3, H - 2);
      c.beginPath();
      c.arc(px, 7, st.scrubbing ? 7.5 : 6, 0, Math.PI * 2);
      c.fill();
    }

    function refresh() {
      draw();
      tPos.textContent = formatTime(st.position);
      timeline.setAttribute('aria-valuemax', String(Math.round(st.duration)));
      timeline.setAttribute('aria-valuenow', String(Math.round(st.position)));
      timeline.setAttribute('aria-valuetext', formatTime(st.position));
      updateCurrentSection();
    }

    function timeFromClientX(clientX) {
      const r = timeline.getBoundingClientRect();
      const frac = clamp((clientX - r.left - PAD) / (r.width - 2 * PAD), 0, 1);
      return frac * st.duration;
    }

    let scrubPid = null;
    timeline.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      scrubPid = e.pointerId;
      try { timeline.setPointerCapture(scrubPid); } catch (_) {}
      st.scrubbing = true;
      timeline.classList.add('scrubbing');
      st.position = timeFromClientX(e.clientX);
      refresh();
    });
    timeline.addEventListener('pointermove', e => {
      if (!st.scrubbing || e.pointerId !== scrubPid) return;
      st.position = timeFromClientX(e.clientX);
      refresh();
    });
    const endScrub = e => {
      if (!st.scrubbing || e.pointerId !== scrubPid) return;
      st.scrubbing = false;
      scrubPid = null;
      timeline.classList.remove('scrubbing');
      seek(st.position);
    };
    timeline.addEventListener('pointerup', endScrub);
    timeline.addEventListener('pointercancel', endScrub);

    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(timeline);

    // ---------- Tastatur (PC) ----------
    function jumpSection(dir) {
      if (!song.sections.length) return;
      const pos = currentPosition();
      let target;
      if (dir < 0) {
        // vorheriger Abschnitt; wenn knapp hinter einem Abschnittsanfang, zu dem davor
        const idx = sectionIndexAt(pos - 1.5);
        target = idx >= 0 ? song.sections[idx] : song.sections[0];
      } else {
        target = song.sections.find(s => s.time > pos + 0.05);
      }
      if (target) seek(target.time);
    }

    let spaceDown = false;
    pageKeyHandler = e => {
      const k = e.key;
      if (k === ' ' || k === 'Spacebar' || k === 'k') {
        e.preventDefault();
        if (!e.repeat) { spaceDown = true; togglePlay(); }
      } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault();
        const delta = (e.shiftKey ? 1 : 5) * (k === 'ArrowLeft' ? -1 : 1);
        seek(currentPosition() + delta);
      } else if (k === 'ArrowUp') {
        e.preventDefault(); jumpSection(-1);
      } else if (k === 'ArrowDown') {
        e.preventDefault(); jumpSection(1);
      } else if (k === 'Home') {
        e.preventDefault(); seek(0);
      } else if (k === 'n' || k === 'N' || k === '+') {
        e.preventDefault(); addSection();
      } else if (/^[1-9]$/.test(k)) {
        const sec = song.sections[Number(k) - 1];
        if (sec) { e.preventDefault(); seek(sec.time); }
      } else if (k === 'Escape') {
        e.preventDefault(); goToList();
      }
    };
    // Verhindert, dass die Leertaste zusätzlich einen fokussierten Knopf auslöst
    const onKeyUp = e => {
      if ((e.key === ' ' || e.key === 'Spacebar') && spaceDown) { spaceDown = false; e.preventDefault(); }
    };
    document.addEventListener('keyup', onKeyUp);

    renderSections();
    resizeCanvas();
    refresh();

    cleanupPage = () => {
      cancelAnimationFrame(st.raf);
      ro.disconnect();
      document.removeEventListener('keyup', onKeyUp);
      audio.pause();
      audio.removeAttribute('src');
      try { audio.load(); } catch (_) {}
      URL.revokeObjectURL(url);
    };
  }

  // =====================================================================
  // Start
  // =====================================================================
  window.addEventListener('hashchange', route);
  route();

  // Offline-Fähigkeit (nur über https oder localhost möglich)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service Worker:', err));
    });
  }
})();
