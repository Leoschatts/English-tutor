/* ---------- speech ---------- */
function say(text) {
  if (!S.tts || !text) return Promise.resolve();
  const o = { language: 'en', rate: S.settings.rate };
  if (S.settings.voice) o.voice = S.settings.voice;
  if (S.settings.voiceId) o.voiceId = S.settings.voiceId;
  if (S.settings.voiceStyle) o.style = S.settings.voiceStyle;
  return S.tts.speak(String(text).slice(0, 1900), o).catch(() => {});
}
function speakToggle(key, text) {
  if (!S.tts) return;
  if (document.body.classList.contains('speaking') && S.speakKey === key) { S.tts.stop(); return; }
  S.speakKey = key; say(text);
}
async function toggleMic() {
  const d = S.dict; if (!d) return;
  if (S.listening) { try { await d.stop(); } catch { /* ignore */ } return; }
  try { S.tts?.stop(); } catch { /* ignore */ }
  d.start().catch(e => {
    if (e?.code === 'not_granted') { S.dict = null; syncMic(); toast('Microphone was declined. You can still type.'); }
  });
}
function wireTts() {
  S.tts?.onState?.(({ state }) => document.body.classList.toggle('speaking', state === 'speaking'));
}
function wireDict() {
  const d = S.dict; if (!d) return;
  d.onPartial(({ text }) => { if (ui.live) ui.live.textContent = text || ''; });
  d.onFinal(({ text }) => {
    if (!ui.inp || !text) return;
    ui.inp.value = (ui.inp.value ? ui.inp.value.trim() + ' ' : '') + text.trim();
    S.usedVoice = true; autosize(); syncSend();
  });
  d.onState(({ state }) => {
    S.listening = state === 'listening';
    ui.mic?.classList.toggle('rec', S.listening);
    if (!S.listening && ui.live) ui.live.textContent = '';
    if (state === 'idle' && S.settings.autosend && ui.inp?.value.trim() && !S.busy) sendMessage();
  });
}
function syncMic() {
  if (!ui.mic) return;
  ui.mic.hidden = !S.dict;
  if (ui.hint) ui.hint.textContent = S.dict ? 'Tap the mic and speak, then review the text and send.'
    : 'Voice input is not available in this view. On iPhone or iPad, tap the microphone key on the keyboard to dictate.';
}

