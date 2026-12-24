/* ---------- boot ---------- */
async function boot() {
  S.aiP = cap('sample').then(x => (S.ai = x));
  cap('tts').then(x => {
    S.tts = x; wireTts();
    // iOS lists its voices a moment after load: refresh the picker when they arrive
    if (x && x.onVoices) x.onVoices(() => { if (S.screen === 'tabs' && S.tab === 'you') { const y = $('#view').scrollTop; render(); $('#view').scrollTop = y; } });
  });
  cap('dictation').then(x => { S.dict = x; wireDict(); syncMic(); });
  await Promise.race([Store.init(), sleep(7000)]);
  try {
    const main = await Store.getMain();
    if (main) { S.settings = { ...DEF_SETTINGS, ...(main.settings || {}) }; S.prof = { ...newProf(), ...(main.prof || {}) }; }
    S.facts = await Store.list('facts');
    S.people = await Store.list('people');
    S.stories = await Store.list('stories');
    recalcDims();
    S.sessions = await Store.list('sessions');
  } catch (e) { console.warn('load failed', e); }
  Store.dirty = false;
  render();
  S.bk = await cap('backup');
  if (S.bk) {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudPush(); });
    if (!S.prof.onboarded && !S.facts.length && !S.sessions.length) offerCloudRestore(); // new device
  }
}
boot();
