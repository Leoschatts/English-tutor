/* ---------- storage ---------- */
const Store = {
  uid: null, db: null, mode: 'local', mem: {}, q: Promise.resolve(), dirty: false,
  async init() {
    const user = await cap('user');
    if (user) { try { this.uid = await user.id(); } catch { /* ignore */ } }
    if (this.uid) this.db = await cap('db');
    this.mode = (this.db && this.uid) ? 'cloud' : 'local';
  },
  p(x) { return 'data/users/' + this.uid + '/' + x; },
  lsGet(k) { try { const v = localStorage.getItem('ef:' + k); if (v) return JSON.parse(v); } catch { /* ignore */ } return this.mem[k] ?? null; },
  lsSet(k, v) { this.mem[k] = v; try { localStorage.setItem('ef:' + k, JSON.stringify(v)); } catch { /* ignore */ } },
  enqueue(fn) { this.dirty = true; this.q = this.q.then(fn).catch(e => console.warn('save failed', e)); return this.q; },
  async getMain() {
    if (this.mode === 'cloud') { const s = await this.db.doc(this.p('main')).get(); return s.exists ? clone(s.data()) : null; }
    return this.lsGet('main');
  },
  setMain(o) {
    o = clone(o);
    return this.enqueue(async () => { if (this.mode === 'cloud') await this.db.doc(this.p('main')).set(o); else this.lsSet('main', o); });
  },
  async list(c) {
    if (this.mode === 'cloud') { const s = await this.db.collection(this.p('lists/' + c)).get(); return s.docs.map(d => ({ ...clone(d.data()), id: d.id })); }
    return this.lsGet(c) || [];
  },
  put(c, o) {
    o = clone(o);
    return this.enqueue(async () => {
      if (this.mode === 'cloud') { await this.db.doc(this.p('lists/' + c + '/' + o.id)).set(o); return; }
      const a = this.lsGet(c) || []; const i = a.findIndex(x => x.id === o.id);
      if (i < 0) a.push(o); else a[i] = o; this.lsSet(c, a);
    });
  },
  del(c, id) {
    if (typeof S !== 'undefined' && S.prof && ['facts', 'people', 'stories', 'sessions'].includes(c)) { (S.prof.deleted ||= {})[c + ':' + id] = Date.now(); saveMain(); clearTimeout(S.delT); S.delT = setTimeout(() => cloudPush(true), 2000); }
    return this.enqueue(async () => {
      if (this.mode === 'cloud') { await this.db.doc(this.p('lists/' + c + '/' + id)).delete(); return; }
      this.lsSet(c, (this.lsGet(c) || []).filter(x => x.id !== id));
    });
  }
};

