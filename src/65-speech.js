/* ---------- speech ---------- */
// Audio tags like [laughs] are for the voice only: never shown, never read by the device voice.
const TAG_RE = /\s*\[(?:laughs?|laughing|chuckles?|giggles?|sighs?|laughs softly|soft laugh|smiles?)\]\s*/gi;
const stripTags = t => String(t || '').replace(TAG_RE, ' ').replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
const cloudOn = () => !!(S.tts && S.tts.cloud && S.settings.engine === 'cloud' && S.settings.cloudVoiceId);
function sayDevice(text) {
  const o = { language: 'en', rate: S.settings.rate };
  if (S.settings.voice) o.voice = S.settings.voice;
  if (S.settings.voiceId) o.voiceId = S.settings.voiceId;
  if (S.settings.voiceStyle) o.style = S.settings.voiceStyle;
  return S.tts.speak(String(stripTags(text)).slice(0, 1900), o).catch(() => {});
}
function say(text, speech) {
  if (!S.tts || !text) return Promise.resolve();
  if (cloudOn()) {
    return S.tts.cloud.speak(String(speech || text).slice(0, 700), S.settings.cloudVoiceId, S.settings.rate)
      .catch(e => {
        // say why, at most once a minute (a blocked autoplay just needs a tap on Listen)
        if (Date.now() - (S.voiceWarnedAt || 0) > 60000) {
          S.voiceWarnedAt = Date.now();
          toast(e && e.code === 'blocked' ? 'The iPad blocked the audio. Tap Listen to play it.' : (e && e.message ? e.message : 'Natural voice unavailable') + '. Using the device voice.');
        }
        return e && e.code === 'blocked' ? undefined : sayDevice(text);
      });
  }
  return sayDevice(text);
}
function speakToggle(key, text, speech) {
  if (!S.tts) return;
  if (document.body.classList.contains('speaking') && S.speakKey === key) { S.tts.stop(); return; }
  S.speakKey = key; say(text, speech);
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
  S.tts?.onState?.(({ state }) => {
    const on = state === 'speaking';
    document.body.classList.toggle('speaking', on);
    document.querySelectorAll('.spk.live').forEach(b => b.classList.remove('live'));
    if (on && S.speakBtn && S.speakBtn.isConnected) S.speakBtn.classList.add('live'); // the button becomes a live meter
  });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.spk'); if (b) S.speakBtn = b; }, true);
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

