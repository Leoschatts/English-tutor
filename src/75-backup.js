async function exportAll() {
  await Store.q;
  return JSON.stringify({ v: 1, app: 'english-sessions', at: new Date().toISOString(), main: { settings: S.settings, prof: S.prof }, facts: S.facts, people: S.people, stories: S.stories, sessions: S.sessions });
}
async function importAll(txt) {
  let d; try { d = JSON.parse(txt); } catch { throw new Error('That is not a valid backup.'); }
  if (!d || d.app !== 'english-sessions' || !d.main || !Array.isArray(d.facts)) throw new Error('That is not a backup from this app.');
  Store.setMain({ settings: d.main.settings || {}, prof: d.main.prof || {} });
  for (const [c, a] of [['facts', d.facts], ['people', d.people || []], ['stories', d.stories || []], ['sessions', d.sessions || []]]) {
    if (Store.mode === 'local') Store.lsSet(c, a); else for (const o of a) Store.put(c, o);
  }
  await Store.q;
}
/* ---------- cloud backup (PWA with a proxy that has storage) ---------- */
const lastSync = () => { try { return localStorage.getItem('ef:syncAt') || ''; } catch { return ''; } };
async function cloudPush(force) {
  if (!S.bk || S.pushing || (!Store.dirty && !force)) return false;
  S.pushing = true; Store.dirty = false;
  try {
    const r = await S.bk.push(await exportAll());
    try { localStorage.setItem('ef:syncAt', r.at || new Date().toISOString()); } catch { /* ignore */ }
    return true;
  } catch (e) {
    if (e && e.code === 'backup_off') S.bk = null; else Store.dirty = true;
    return false;
  } finally { S.pushing = false; }
}
async function offerCloudRestore() {
  if (!S.bk) return;
  let b = null; try { b = await S.bk.pull(); } catch { return; }
  if (!b || !b.data) return;
  dialog('Restore your data?', `A cloud backup from ${new Date(b.at).toLocaleString()} was found. Restore it on this device?`, 'Restore', async () => {
    try { await importAll(b.data); Store.dirty = false; toast('Restored.'); setTimeout(() => location.reload(), 500); } catch (e) { toast(e.message || 'Could not restore.'); }
  }, false, 'Not now');
}
function backupSection() {
  const ta = h('textarea', { class: 'in', rows: '4', placeholder: 'Paste a backup here to restore it', style: 'width:100%;font-size:12px' });
  const out = h('textarea', { class: 'in', rows: '3', readonly: '', hidden: true, style: 'width:100%;font-size:12px;margin-top:8px' });
  const ls = lastSync();
  const cloud = S.bk ? [
    h('div', { class: 'small muted' }, 'Cloud backup is on: your data is saved to your own proxy after each session. ' + (ls ? 'Last saved ' + new Date(ls).toLocaleString() + '.' : 'Not saved yet.')),
    h('div', { style: 'display:flex;gap:8px;margin:10px 0 16px' },
      h('button', { class: 'btn', style: 'flex:1', onclick: async () => { toast((await cloudPush(true)) ? 'Saved.' : 'Could not save now.'); render(); } }, 'Back up now'),
      h('button', { class: 'btn', style: 'flex:1', onclick: () => offerCloudRestore() }, 'Restore from cloud'))] : null;
  return h('div', { class: 'card' }, cloud,
    h('div', { class: 'small muted' }, 'Moves everything (settings, people, stories, sessions) between devices. Copy it from one, paste it into the other. It contains personal details, so keep it private.'),
    h('button', { class: 'btn wide', style: 'margin-top:10px', onclick: async () => {
      out.value = await exportAll(); out.hidden = false; out.focus(); out.select();
      try { await navigator.clipboard.writeText(out.value); toast('Copied. Paste it somewhere safe.'); } catch { toast('Select all and copy the text below.'); }
    } }, 'Export backup'), out,
    h('div', { style: 'height:12px' }), ta,
    h('button', { class: 'btn wide', style: 'margin-top:8px', onclick: () => {
      if (!ta.value.trim()) return;
      dialog('Replace data on this device?', 'Everything here is replaced by the backup. This cannot be undone.', 'Restore', async () => {
        try { await importAll(ta.value); toast('Restored.'); setTimeout(() => location.reload(), 500); } catch (e) { toast(e.message || 'Could not restore.'); }
      }, true);
    } }, 'Restore from backup'));
}

