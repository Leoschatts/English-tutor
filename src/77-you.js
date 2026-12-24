function newsSection(set) {
  const s = S.settings, chosen = new Set(s.topics || []), n = topicList().length;
  const toggle = id => {
    const y = $('#view').scrollTop, a = new Set(S.settings.topics || []);
    if (a.has(id)) a.delete(id);
    else if (topicList().length >= MAX_TOPICS) { toast('Up to ' + MAX_TOPICS + ' topics. Remove one first.'); return; }
    else a.add(id);
    S.settings.topics = [...a]; saveMain(); render(); $('#view').scrollTop = y;
  };
  const addCustom = inp => {
    const v = inp.value.trim().slice(0, 40); if (!v) return;
    if (topicList().length >= MAX_TOPICS) { toast('Up to ' + MAX_TOPICS + ' topics. Remove one first.'); return; }
    if ((S.settings.custom || []).some(x => x.toLowerCase() === v.toLowerCase())) { inp.value = ''; return; }
    const y = $('#view').scrollTop; S.settings.custom = [...(S.settings.custom || []), v].slice(0, 6); saveMain(); render(); $('#view').scrollTop = y;
  };
  const pv = S.preview;
  const ci = h('input', { class: 'in', placeholder: 'Add your own topic', maxlength: '40', style: 'margin-top:10px' });
  ci.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(ci); } });
  return h('div', { class: 'card' },
    toggleRow('Start sessions with a news hook', 'A recent story from your topics, found on the web', s.news, v => set('news', v)),
    h('div', { class: 'small muted', style: 'margin:8px 0 10px' }, `Pick up to ${MAX_TOPICS} topics (${n} chosen). Only the topic names go to the web search, never your name, facts or conversations.`),
    h('div', { class: 'topics' }, NEWS_TOPICS.map(([id, label]) => h('button', { class: 'tp' + (chosen.has(id) ? ' on' : ''), 'aria-pressed': String(chosen.has(id)), onclick: () => toggle(id) }, label))),
    (s.custom || []).length ? h('div', { class: 'topics', style: 'margin-top:8px' }, s.custom.map((t, i) => h('button', { class: 'tp on', 'aria-label': 'Remove ' + t, onclick: () => {
      const y = $('#view').scrollTop; S.settings.custom = S.settings.custom.filter((_, j) => j !== i); saveMain(); render(); $('#view').scrollTop = y;
    } }, t + '  x'))) : null,
    ci,
    h('button', { class: 'btn wide', style: 'margin-top:12px', disabled: !n || !!S.previewBusy, onclick: async () => {
      S.previewBusy = true; S.preview = null; render();
      try { S.preview = (await fetchHook()) || { none: true }; } catch { S.preview = { none: true }; }
      S.previewBusy = false; render();
    } }, S.previewBusy ? 'Searching...' : 'Try one now'),
    pv ? (pv.none ? h('div', { class: 'small muted', style: 'margin-top:10px' }, 'Nothing verified came back. Search may be unavailable here, or the topic was quiet. Try again, or sessions will simply open as usual.')
      : h('div', { style: 'margin-top:10px' }, newsCard(pv), h('div', { class: 'small muted', style: 'margin-top:6px' }, pv.summary))) : null);
}

// Voice picker. Natural voices (ElevenLabs, through the proxy) when available; device voices otherwise.
function loadCloudVoices() {
  if (S.cloudVoices !== undefined || !S.tts || !S.tts.cloud || S.cloudLoading) return;
  S.cloudLoading = true;
  S.tts.cloud.voices().then(v => { S.cloudVoices = v; }, () => { S.cloudVoices = null; })
    .finally(() => { S.cloudLoading = false; if (S.screen === 'tabs' && S.tab === 'you') { const y = $('#view').scrollTop; render(); $('#view').scrollTop = y; } });
}
const femaleFirst = list => [...list].sort((a, b) => ((b.gender === 'female') - (a.gender === 'female')) || a.name.localeCompare(b.name));
function voicePicker(set) {
  const s = S.settings;
  loadCloudVoices();
  const cloud = Array.isArray(S.cloudVoices) && S.cloudVoices.length ? femaleFirst(S.cloudVoices) : null;
  const sample = () => say(`Hi ${s.name || 'there'}. I'm ${s.tutor}. Tell me something about your day, I'm curious.`,
    `Hi ${s.name || 'there'}. I'm ${s.tutor}. [laughs softly] Tell me something about your day, I'm curious.`);
  const out = [];
  if (cloud) {
    out.push(h('label', { class: 'f' }, 'Voice engine'),
      seg([['device', 'Device'], ['cloud', 'Natural (ElevenLabs)']], s.engine || 'device', v => {
        if (v === 'cloud' && !S.settings.cloudVoiceId) S.settings.cloudVoiceId = (cloud.find(x => x.gender === 'female') || cloud[0]).id;
        set('engine', v);
      }));
  }
  if (cloud && s.engine === 'cloud') {
    const cur = cloud.find(v => v.id === s.cloudVoiceId);
    out.push(h('label', { class: 'f' }, 'Natural voice'),
      h('select', { class: 'in', 'aria-label': 'Natural voice', onchange: e => { S.settings.cloudVoiceId = e.target.value; saveMain(); const v = cloud.find(x => x.id === e.target.value); if (v && v.preview) S.tts.cloud.preview(v.preview).catch(() => {}); } },
        cloud.map(v => h('option', { value: v.id, selected: v.id === s.cloudVoiceId }, `${v.name}${v.gender ? ' · ' + v.gender : ''}${v.accent ? ' · ' + v.accent : ''}${v.desc ? ' · ' + v.desc : ''}`))),
      h('div', { style: 'display:flex;gap:8px;margin-top:10px' },
        cur && cur.preview ? h('button', { class: 'btn', onclick: () => S.tts.cloud.preview(cur.preview).catch(() => toast('Could not play the sample.')) }, ico('speaker'), ' Sample (free)') : null,
        h('button', { class: 'btn', onclick: sample }, ico('speaker'), ' Hear it as your tutor')),
      h('div', { class: 'small muted', style: 'margin-top:8px' }, 'Natural voice uses your ElevenLabs credits (about 2,000 characters per session). The sample is free. If it fails, the device voice takes over.'));
    return out;
  }
  if (S.tts.voices) {
    const list = S.tts.voices();
    const hasGood = list.some(v => v.female && v.quality > 0);
    out.push(h('label', { class: 'f' }, 'Tutor voice'),
      h('select', { class: 'in', 'aria-label': 'Tutor voice', onchange: e => { S.settings.voiceId = e.target.value; saveMain(); sample(); } },
        h('option', { value: '' }, 'Automatic (best female voice)'),
        list.map(v => h('option', { value: v.id, selected: v.id === s.voiceId }, `${v.name}${v.quality === 2 ? ' (Premium)' : v.quality === 1 ? ' (Enhanced)' : ''} · ${v.lang}${v.female ? '' : ' · other'}`))),
      h('label', { class: 'f' }, 'Voice style'),
      seg([['natural', 'Natural'], ['warm', 'Warm']], s.voiceStyle || 'warm', v => { set('voiceStyle', v); setTimeout(sample, 50); }),
      h('button', { class: 'btn', style: 'margin-top:10px', onclick: sample }, ico('speaker'), ' Preview'),
      hasGood ? null : h('div', { class: 'small muted', style: 'margin-top:8px' }, 'Web apps on iPad and iPhone only get the built-in voices; downloaded Premium voices do not reach them. For a natural voice, set up ElevenLabs on your proxy.'));
  }
  return out;
}
function viewYou() {
  const s = S.settings, allowed = trustLevel();
  const set = (k, v) => { const y = $('#view').scrollTop; S.settings[k] = v; saveMain(); render(); $('#view').scrollTop = y; };
  const keep = fn => () => { const y = $('#view').scrollTop; fn(); recalcDims(); saveMain(); render(); $('#view').scrollTop = y; };
  const x = (label, fn) => h('button', { 'aria-label': label, onclick: keep(fn) }, ico('x'));
  const lock = () => h('span', { class: 'small muted', style: 'display:flex;gap:4px;align-items:center' }, ico('lock'), 'opens later');
  const factRow = f => h('div', { class: 'fact' }, h('span', null, f.text, f.domain ? h('span', { class: 'small muted' }, ' \u00b7 ' + ACT[f.domain]) : null),
    x('Forget this', () => { S.facts = S.facts.filter(q => q.id !== f.id); Store.del('facts', f.id); }));

  // pending reading: a hypothesis, stored only if confirmed
  const hyp = S.prof.hyp;
  const pending = hyp ? h('div', { class: 'card' },
    h('div', { class: 'small muted' }, 'A reading waiting for you'),
    h('div', { style: 'margin:4px 0 10px' }, '\u201c' + hyp.text + '\u201d'),
    h('div', { class: 'small muted', style: 'margin-bottom:10px' }, `${s.tutor} only keeps this if you say it is right.`),
    h('div', { style: 'display:flex;gap:8px' },
      h('button', { class: 'btn primary', onclick: keep(() => { addFact({ id: 'manual', newFacts: [] }, { dim: hyp.dim, depth: 3, text: hyp.text, kind: VK[hyp.dim], confirmed: true }); S.prof.hyp = null; }) }, 'Yes, that is right'),
      h('button', { class: 'btn', onclick: keep(() => { S.prof.hyp = null; }) }, 'Not really'))) : null;

  // people (Love Maps)
  const people = S.people.length ? S.people.map(p => h('div', { class: 'card person' },
    h('div', { class: 'dim-h' }, h('span', null, p.name, h('span', { class: 'small muted' }, ' \u00b7 ' + p.relation)),
      h('span', { class: 'bars s', title: 'How much you have shared about them' }, KINDS.map(k => h('i', { class: p.notes.some(n => n.k === k) ? 'on' : '' })))),
    p.notes.length ? p.notes.map((n, i) => h('div', { class: 'fact' }, h('span', null, h('span', { class: 'small muted' }, KIND_LABEL[n.k] + ': '), n.text),
      x('Forget this', () => { p.notes.splice(i, 1); Store.put('people', p); })))
      : h('div', { class: 'small muted' }, 'Nothing yet.'),
    h('button', { class: 'link', onclick: () => dialog(`Forget ${p.name}?`, 'This removes the whole card.', 'Forget', keep(() => { S.people = S.people.filter(q => q.id !== p.id); Store.del('people', p.id); }), true) }, 'Forget ' + p.name)))
    : h('div', { class: 'small muted' }, 'When you talk about someone important, a card appears here.');

  // life stories (narrative identity)
  const stories = S.stories.length ? h('div', { class: 'card' }, S.stories.map(st => h('div', { class: 'fact' },
    h('span', null, h('b', null, st.title), h('span', { class: 'small muted' }, ' \u00b7 ' + STORY_LABEL[st.kind]), h('div', { class: 'small' }, st.summary)),
    x('Forget this', () => { S.stories = S.stories.filter(q => q.id !== st.id); Store.del('stories', st.id); }))))
    : h('div', { class: 'small muted' }, 'Stories you tell show up here, and can come back later for you to retell.');

  // values, goals, obstacles (ACT)
  const vsec = [['values', 'What matters to you'], ['goals', 'What you are working toward'], ['support', 'What gets in the way']].map(([k, label]) => {
    const fs = S.facts.filter(f => f.dim === k);
    const locked = DIMS[k].sens > allowed;
    return h('div', { class: 'dim card' + (locked && !fs.length ? ' locked' : '') },
      h('div', { class: 'dim-h' }, h('span', null, label), locked ? lock() : h('span', { class: 'bars' }, [0, 1, 2].map(i => h('i', { class: i < dimState(k).depth ? 'on' : '' })))),
      fs.length ? fs.map(factRow) : h('div', { class: 'small muted' }, locked ? 'Not yet. We will get there naturally.' : 'Nothing yet.'));
  });

  // everyday facts
  const every = S.facts.filter(f => !VK[f.dim]);
  const everyday = h('div', { class: 'card' }, every.length ? every.map(f => h('div', { class: 'fact' },
    h('span', null, f.text, h('span', { class: 'small muted' }, ' \u00b7 ' + DIMS[f.dim].label)),
    x('Forget this', () => { S.facts = S.facts.filter(q => q.id !== f.id); Store.del('facts', f.id); })))
    : h('div', { class: 'small muted' }, 'Nothing yet.'));
  // practice list: recurring mistakes and words that come back
  const pp = pr(), pats = Object.entries(pp.patterns).sort((a, b) => b[1].n - a[1].n);
  const practice = h('div', { class: 'card' },
    pats.length || pp.words.length ? [
      pats.map(([k, v]) => h('div', { class: 'fact' },
        h('span', null, PATTERNS[k], h('span', { class: 'small muted' }, ` \u00b7 ${v.n} mistake${v.n === 1 ? '' : 's'}, ${v.ok}/${PRACTICE_DONE} right` + (v.ex ? ` \u00b7 "${v.ex.better}"` : ''))),
        x('Stop practicing this', () => { delete pr().patterns[k]; (pr().gone ||= {})['p:' + k] = Date.now(); saveMain(); }))),
      pp.words.slice().reverse().map(wd => h('div', { class: 'fact' },
        h('span', null, wd.w, wd.pt ? h('span', { class: 'small muted' }, ' \u00b7 ' + wd.pt) : null),
        x('Stop practicing this', () => { pr().words = pr().words.filter(y => y.w !== wd.w); (pr().gone ||= {})['w:' + wd.w.trim().toLowerCase()] = Date.now(); saveMain(); })))]
      : h('div', { class: 'small muted' }, 'Nothing yet. Mistakes and new words from your sessions show up here.'),
    h('div', { class: 'small muted', style: 'margin-top:8px' }, `${s.tutor} brings these back in conversation. A mistake leaves after ${PRACTICE_DONE} correct uses; a word leaves when you use it.`));

  const known = S.facts.length + S.people.length + S.stories.length;
  const nPr = Object.keys(pp.patterns).length + pp.words.length;
  const THEMES = { auto: 'Auto', paper: 'Paper', sepia: 'Sepia', white: 'White', dark: 'Dark' };
  const TONES = { warm: 'Friendly', dry: 'Dry', sharp: 'Sharp' };
  const SECS = [
    ['memory', 'What ' + s.tutor + ' knows', (hyp ? '1 to confirm \u00b7 ' : '') + (known ? known + ' item' + (known === 1 ? '' : 's') : 'Nothing yet')],
    ['practice', 'Practice list', nPr ? nPr + ' in rotation' : 'Empty'],
    ['tutor', 'Tutor', `${s.tutor} \u00b7 ${TONES[s.tone || 'sharp']} \u00b7 level ${s.level}`],
    ['voice', 'Voice and listening', (s.engine === 'cloud' ? 'Natural' : 'Device') + ' \u00b7 ' + ({ 0.8: 'Slow', 1: 'Normal', 1.2: 'Fast' }[s.rate] || s.rate + 'x')],
    ['news', 'News topics', s.news ? (topicList().length ? topicList().length + ' topics' : 'On, no topics yet') : 'Off'],
    ['look', 'Reading theme', THEMES[s.theme || 'auto']],
    ['data', 'Backup and privacy', Store.mode === 'cloud' ? 'Saved to your account' : (S.bk ? 'Synced across devices' : 'This device only')]];

  const sec = S.youSec, meta = SECS.find(q => q[0] === sec);
  if (!meta) return h('div', { class: 'page' }, h('div', { class: 'top' }, h('h1', { class: 'serif' }, 'You')),
    h('div', { class: 'menu card' }, SECS.map(([id, label, sub]) => h('button', { class: 'mrow', 'data-sec': id, onclick: () => go('you', id) },
      h('span', null, h('span', { class: 'mrow-t' }, label), h('span', { class: 'small muted' }, sub)), h('span', { class: 'chev' }, ico('back'))))));

  const body = {
    memory: () => [
      h('div', { class: 'small muted', style: 'margin:-4px 0 4px' }, `Only things you said in conversation, or readings you confirmed. ${s.tutor} never labels or diagnoses you. Tap the x to make it forget one.`),
      h('div', { class: 'small muted' }, `Conversation depth: ${allowed} of 3. Deeper topics open as you share.`),
      pending ? [h('h2', null, 'To confirm'), pending] : null,
      h('h2', null, 'People in your life'), people,
      h('h2', null, 'Your stories'), stories,
      h('h2', null, 'Values and goals'), vsec,
      h('h2', null, 'Everyday life'), everyday,
      h('div', { style: 'height:16px' }),
      h('button', { class: 'btn danger wide', onclick: () => dialog('Forget everything?', `${s.tutor} will forget every person, story and detail and start getting to know you again. Your finished sessions stay.`, 'Continue', () => confirmTyped('This cannot be undone', 'It also erases them on your other devices. Type FORGET to confirm.', 'FORGET', 'Forget all', () => {
        S.facts.forEach(f => Store.del('facts', f.id)); S.people.forEach(p => Store.del('people', p.id)); S.stories.forEach(q => Store.del('stories', q.id));
        S.facts = []; S.people = []; S.stories = []; S.prof.threads = []; S.prof.trust = 0; S.prof.dims = {}; S.prof.hyp = null; S.prof.pauseUntil = 0;
        saveMain(); render(); toast('Done. Fresh start.');
      }), true) }, 'Forget everything')],
    practice: () => [practice],
    tutor: () => h('div', { class: 'card' },
      h('label', { class: 'f', style: 'margin-top:0' }, 'Your name'),
      h('input', { class: 'in', value: s.name, onchange: e => { S.settings.name = e.target.value.trim().slice(0, 30); saveMain(); } }),
      h('label', { class: 'f' }, 'Tutor name'),
      h('input', { class: 'in', value: s.tutor, onchange: e => { S.settings.tutor = e.target.value.trim().slice(0, 20) || 'Sam'; saveMain(); } }),
      h('label', { class: 'f' }, 'Tutor attitude'),
      seg([['warm', 'Friendly'], ['dry', 'Dry'], ['sharp', 'Sharp']], s.tone || 'sharp', v => set('tone', v)),
      h('div', { class: 'small muted', style: 'margin-top:6px' }, 'Sharp: acid humor, pushback and provocation. It never targets feelings or anything you share vulnerably, and it softens by itself when something heavy comes up.'),
      h('label', { class: 'f' }, 'English level'),
      levelPicker(s.level, v => set('level', v)),
      toggleRow('Explain corrections in Portuguese', null, s.pt, v => set('pt', v))),
    voice: () => h('div', { class: 'card' },
      (S.tts && S.tts.voices) ? voicePicker(set) : null,
      (S.tts && !S.tts.noVoicePick) ? [h('label', { class: 'f' }, 'Voice'),
        seg([['', 'Default'], ['buttery', 'Buttery'], ['airy', 'Airy'], ['glassy', 'Glassy'], ['rounded', 'Round']], s.voice, v => set('voice', v))] : null,
      h('label', { class: 'f' }, 'Voice speed'),
      seg([[0.8, 'Slow'], [1, 'Normal'], [1.2, 'Fast']], s.rate, v => set('rate', v)),
      toggleRow('Play tutor voice automatically', S.tts ? null : 'Voice playback is not available in this view', s.auto, v => set('auto', v)),
      toggleRow('Listening practice', 'Hide tutor text until you tap it', s.hide, v => set('hide', v)),
      toggleRow('Send right after I speak', 'Skip the review step', s.autosend, v => set('autosend', v))),
    news: () => newsSection(set),
    look: () => h('div', { class: 'card' },
      h('label', { class: 'f', style: 'margin-top:0' }, 'Reading theme'),
      seg([['auto', 'Auto'], ['paper', 'Paper'], ['sepia', 'Sepia'], ['white', 'White'], ['dark', 'Dark']], s.theme || 'auto', v => { S.settings.theme = v; applyTheme(); set('theme', v); }),
      h('div', { class: 'small muted', style: 'margin-top:6px' }, 'Auto: Paper by day, Dark when your device is in dark mode. Sepia is the warm Kindle-like tone.')),
    data: () => [backupSection(),
      h('div', { class: 'small muted', style: 'margin-top:14px' },
        Store.mode === 'cloud' ? 'Saved privately to your account.' : 'Saved on this device. With the access code set, your history follows you to your other devices.')]
  }[sec]();

  return h('div', { class: 'page' },
    h('div', { class: 'subtop' }, h('button', { class: 'ib', 'aria-label': 'Back to You', onclick: () => go('you') }, ico('back')), h('h1', { class: 'serif' }, meta[1])),
    body);
}
