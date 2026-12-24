/* Stand-in for the Claude artifact runtime: gives app.js the same claude.use() it had,
   but backed by the browser (voice, dictation, local storage) and a private proxy for the AI. */
(function () {
  'use strict';
  const CFG = window.EF_CONFIG || {};
  const API = String(CFG.API || '').replace(/\/+$/, '');
  const TK = 'ef:token';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  /* ---------- AI via the proxy ---------- */
  function getToken(ask) {
    let t = ''; try { t = localStorage.getItem(TK) || ''; } catch { /* ignore */ }
    if (!t && ask) { t = (window.prompt('Access code for your tutor (set in the proxy):') || '').trim(); if (t) { try { localStorage.setItem(TK, t); } catch { /* ignore */ } } }
    return t;
  }
  function extractJson(text) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    try { return JSON.parse(t); } catch { /* fall through */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* fall through */ } }
    throw err('bad_json', 'The model did not return valid JSON');
  }
  const configured = () => !!API && !/REPLACE/i.test(API);
  async function req(path, init, ask) {
    if (!configured()) throw err('not_configured', 'Set API in config.js');
    const token = getToken(ask); if (!token) throw err('not_granted', 'No access code');
    let r;
    try { r = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', 'x-app-token': token } }); }
    catch (e) { if (e && e.name === 'AbortError') throw e; throw err('network', 'Could not reach the tutor. Check your connection.'); }
    if (r.status === 401) { try { localStorage.removeItem(TK); } catch { /* ignore */ } throw err('not_granted', 'Wrong access code'); }
    return r;
  }
  async function call(input, opts = {}) {
    const text = typeof input === 'string' ? input : input.map(m => m.role.toUpperCase() + ': ' + m.content).join('\n');
    const r = await req('/v1/sample', { method: 'POST', signal: opts.signal,
      body: JSON.stringify({ input: text, system: opts.system || undefined, schema: opts.schema || undefined, webSearch: !!opts.webSearch, modelTier: opts.modelTier || 'default' }) }, true);
    if (r.status === 429) { let e = {}; try { e = await r.json(); } catch { /* ignore */ }
      throw err('rate_limited', e.error === 'daily_limit' ? 'Daily limit reached. It resets tomorrow.' : 'Too many requests, try again in a minute'); }
    if (!r.ok) { let e = {}; try { e = await r.json(); } catch { /* ignore */ }
      throw err('server', 'The tutor is unavailable (' + r.status + (e.status ? ', API ' + e.status : '') + (e.detail ? ': ' + e.detail : '') + ').'); }
    const j = await r.json();
    return { text: j.text || '', json: j.json && typeof j.json === 'object' ? j.json : null, truncated: !!j.truncated, sources: Array.isArray(j.sources) ? j.sources : [] };
  }
  const sample = async (input, opts) => call(input, opts);
  sample.json = async (input, opts) => {
    const base = typeof input === 'string' ? input + '\n\nReply with the JSON object only, no other text.' : input;
    const r = await call(base, opts);
    return r.json || extractJson(r.text);
  };
  sample.limits = async () => ({ webSearch: configured(), images: false });
  sample.split = true; // accepts { system, schema }: cached fixed prompt and enforced reply shape

  /* ---------- cloud backup (only if the proxy has storage) ---------- */
  const backup = {
    async push(data) {
      const r = await req('/v1/backup', { method: 'PUT', body: JSON.stringify({ data }) }, false);
      if (r.status === 501) throw err('backup_off', 'Cloud backup is not set up');
      if (!r.ok) throw err('server', 'Backup failed (' + r.status + ')');
      return r.json();
    },
    async pull(ask) {
      const r = await req('/v1/backup', { method: 'GET' }, !!ask);
      if (r.status === 404) return null;
      if (r.status === 501) throw err('backup_off', 'Cloud backup is not set up');
      if (!r.ok) throw err('server', 'Could not read the backup (' + r.status + ')');
      return r.json();
    }
  };

  /* ---------- tutor voice ---------- */
  const synth = window.speechSynthesis;
  // Female English voices that ship with iOS/macOS, best first. "Premium"/"Enhanced" variants sound far more natural.
  const FEMALE = ['ava', 'zoe', 'samantha', 'allison', 'susan', 'serena', 'kate', 'stephanie', 'karen', 'moira', 'tessa', 'fiona', 'nicky', 'joelle', 'noelle', 'evan-f', 'victoria', 'martha', 'catherine', 'isha', 'veena'];
  const fIdx = v => { const n = v.name.toLowerCase(); const i = FEMALE.findIndex(f => n.includes(f)); return i < 0 ? 99 : i; };
  const quality = v => /premium/i.test(v.name) ? 2 : /enhanced/i.test(v.name) ? 1 : 0;
  function makeTts() {
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return null;
    const cbs = []; let unlocked = false;
    const emit = state => cbs.forEach(f => { try { f({ state }); } catch { /* ignore */ } });
    const english = () => synth.getVoices().filter(v => v.lang && /^en/i.test(v.lang));
    const ranked = () => english().sort((a, b) => (quality(b) - quality(a)) || (fIdx(a) - fIdx(b)) || ((/en-US/i.test(b.lang)) - (/en-US/i.test(a.lang))));
    const pick = id => { const vs = english(); return (id && vs.find(v => v.voiceURI === id)) || ranked().find(v => fIdx(v) < 99) || ranked()[0] || null; };
    // iOS only lets speech start after a tap: unlock once.
    window.addEventListener('pointerdown', () => { if (unlocked) return; unlocked = true; try { synth.speak(new SpeechSynthesisUtterance(' ')); } catch { /* ignore */ } }, { once: true, passive: true });
    return {
      noVoicePick: true, // the artifact's named voices do not exist here
      voices() { return ranked().map(v => ({ id: v.voiceURI, name: v.name, lang: v.lang, female: fIdx(v) < 99, quality: quality(v) })); },
      onVoices(f) { try { synth.addEventListener('voiceschanged', f); } catch { /* ignore */ } },
      speak(text, o = {}) {
        return new Promise(resolve => {
          try { synth.cancel(); } catch { /* ignore */ }
          const u = new SpeechSynthesisUtterance(String(text));
          const v = pick(o.voiceId); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
          const warm = o.style === 'warm';
          u.rate = Math.min(1.5, Math.max(0.6, (+o.rate || 1) * (warm ? 0.93 : 1)));
          u.pitch = warm ? 0.9 : 1;
          u.onstart = () => emit('speaking'); u.onend = () => { emit('idle'); resolve(); }; u.onerror = () => { emit('idle'); resolve(); };
          synth.speak(u);
        });
      },
      stop() { try { synth.cancel(); } catch { /* ignore */ } try { audio.pause(); } catch { /* ignore */ } emit('idle'); },
      onState(f) { cbs.push(f); },
      // ---- cloud voice through the proxy (ElevenLabs). Falls back to the device voice on any problem.
      cloud: {
        async voices() {
          const r = await req('/v1/voices', { method: 'GET' }, false);
          if (r.status === 501) return null; // not set up on the proxy
          if (!r.ok) throw err('server', 'Could not load voices (' + r.status + ')');
          return (await r.json()).voices || [];
        },
        preview(url) { return playUrl(url); },
        async speak(text, voiceId, rate) {
          const r = await req('/v1/tts', { method: 'POST', body: JSON.stringify({ text, voiceId }) }, false);
          if (!r.ok) { let e = {}; try { e = await r.json(); } catch { /* ignore */ } throw err(r.status === 429 ? 'rate_limited' : 'server', 'Voice unavailable (' + r.status + (e.detail ? ': ' + e.detail : '') + ')'); }
          const blob = await r.blob();
          return playUrl(URL.createObjectURL(blob), true, rate);
        }
      }
    };
    // One audio element, unlocked on the first tap, so later replies can play on iOS.
    function playUrl(url, revoke, rate) {
      return new Promise((resolve, reject) => {
        try { synth.cancel(); } catch { /* ignore */ }
        audio.onended = () => { emit('idle'); if (revoke) URL.revokeObjectURL(url); resolve(); };
        audio.onerror = () => { emit('idle'); reject(err('server', 'Audio failed')); };
        audio.src = url; try { audio.playbackRate = Math.min(1.3, Math.max(0.7, +rate || 1)); } catch { /* ignore */ }
        audio.play().then(() => emit('speaking'), e => { emit('idle'); reject(err('blocked', String(e && e.name))); });
      });
    }
  }
  const audio = typeof Audio !== 'undefined' ? new Audio() : { play: () => Promise.reject(new Error('no audio')), pause() {} };
  window.addEventListener('pointerdown', () => {
    if (audio.dataset && audio.dataset.unlocked) return;
    try { audio.src = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAABgAAAykAWlpaWlpaWlpaWlpaWlpaWnt7e3t7e3t7e3t7e3t7e3t7nJycnJycnJycnJycnJycnL29vb29vb29vb29vb29vb293t7e3t7e3t7e3t7e3t7e3t7/////////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCowAAAAAAAAMpso+sIAAAAAAAAAAAAAAAAAD/80DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRbAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU='; audio.play().then(() => { audio.pause(); }, () => {}); if (audio.dataset) audio.dataset.unlocked = '1'; } catch { /* ignore */ }
  }, { passive: true });

  /* ---------- dictation ---------- */
  function makeDictation() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
    const L = { partial: [], final: [], state: [] }; let rec = null;
    const emit = (k, v) => L[k].forEach(f => { try { f(v); } catch { /* ignore */ } });
    return {
      start() {
        return new Promise((resolve, reject) => {
          try {
            rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
            let finalText = '', failed = false;
            rec.onstart = () => { emit('state', { state: 'listening' }); resolve(); };
            rec.onresult = e => {
              let interim = '';
              for (let i = e.resultIndex; i < e.results.length; i++) {
                const t = e.results[i][0].transcript;
                if (e.results[i].isFinal) finalText += t; else interim += t;
              }
              emit('partial', { text: (finalText + interim).trim() });
            };
            rec.onerror = e => {
              failed = true; emit('state', { state: 'idle' });
              if (e.error === 'not-allowed' || e.error === 'service-not-allowed') reject(err('not_granted', e.error));
            };
            rec.onend = () => { if (!failed && finalText.trim()) emit('final', { text: finalText.trim() }); emit('state', { state: 'idle' }); };
            rec.start();
          } catch (e) { reject(err('not_granted', String(e))); }
        });
      },
      stop() { try { rec && rec.stop(); } catch { /* ignore */ } return Promise.resolve(); },
      onPartial(f) { L.partial.push(f); }, onFinal(f) { L.final.push(f); }, onState(f) { L.state.push(f); }
    };
  }

  const cache = {};
  window.claude = { use: async name => {
    if (name === 'sample') return sample;
    if (name === 'tts') return cache.tts || (cache.tts = makeTts());
    if (name === 'dictation') return cache.dict || (cache.dict = makeDictation());
    if (name === 'backup') return configured() ? backup : null;
    return null; // user, db: app.js falls back to localStorage on this device
  } };
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { /* ignore */ }
})();
