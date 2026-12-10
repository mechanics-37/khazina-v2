/* === المزامنة السحابية (F4): سجل أحداث بالمفتاح، دمج بالمعرّف، بلا "آخر كاتب يكسب" === */
/* الخادم لا يفهم الأحداث — يخزنها ويرسل لكل جهاز الناقص عنده فقط */
'use strict';
const SyncModule = {
  BASE: 'https://khazina-sync.mohamedawadnv.workers.dev',
  _pushTimer: null, _syncing: false, _lastError: '', _started: false,

  cfg() {
    if (!Store.meta.sync) Store.meta.sync = { enabled: false, key: '', lastSeq: 0, pushedIds: {}, lastSyncAt: null };
    return Store.meta.sync;
  },
  genKey() {
    const a = new Uint8Array(16); crypto.getRandomValues(a);
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
  },
  statusLine() {
    const c = this.cfg();
    if (!c.enabled) return 'المزامنة غير مفعّلة — بياناتك على هذا الجهاز فقط';
    if (this._syncing) return 'جاري المزامنة…';
    if (this._lastError) return 'تعذّرت المزامنة: ' + this._lastError;
    return c.lastSyncAt ? ('آخر مزامنة: ' + new Date(c.lastSyncAt).toLocaleString('ar-SD')) : 'لم تتم مزامنة بعد';
  },

  /* يُستدعى بعد أي قيد جديد (إضافة/عكس/إلغاء) — دفعة مؤجلة حتى لا نزعج الشبكة */
  notifyChange() {
    if (!this.cfg().enabled) return;
    clearTimeout(this._pushTimer);
    this._pushTimer = setTimeout(() => this.syncNow(), 3000);
  },

  async syncNow() {
    const c = this.cfg();
    if (!c.enabled || this._syncing || !navigator.onLine) return false;
    this._syncing = true; this._lastError = '';
    try {
      /* 1) ادفع الأحداث المحلية غير المؤكدة */
      const unpushed = Store.txns.filter(t => !c.pushedIds[t.id]).map(t => ({ id: t.id, txn: t }));
      if (unpushed.length) {
        const res = await fetch(this.BASE + '/e', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: c.key, events: unpushed }) });
        if (!res.ok) throw new Error('push HTTP ' + res.status);
        await res.json();
        unpushed.forEach(e => { c.pushedIds[e.id] = 1; });
        await Store.saveMeta();
      }
      /* 2) اسحب الأحداث الناقصة */
      const gr = await fetch(this.BASE + '/e?key=' + encodeURIComponent(c.key) + '&since=' + c.lastSeq);
      if (!gr.ok) throw new Error('pull HTTP ' + gr.status);
      const gj = await gr.json();
      const have = {}; Store.txns.forEach(t => { have[t.id] = 1; });
      let added = 0;
      for (const ev of (gj.events || [])) {
        const t = ev.data && ev.data.txn;
        if (t && t.id && !have[t.id]) {
          const clean = Object.assign({}, t); delete clean._editReason;
          await dbPut('txns', clean);
          Store.txns.push(clean); have[t.id] = 1; added++;
        }
      }
      if (added) {
        Store.txns.sort((a, b) => ((a.date || '') + (a.createdAt || '')) < ((b.date || '') + (b.createdAt || '')) ? -1 : 1);
        Store.recompute();
      }
      c.lastSeq = gj.maxSeq || c.lastSeq;
      c.lastSyncAt = new Date().toISOString();
      await Store.saveMeta();
      this._syncing = false;
      if (added && Store.currentView === 'ledger') App.render();
      return true;
    } catch (e) {
      this._lastError = (e && e.message) ? e.message : 'خطأ في الشبكة';
      this._syncing = false;
      return false;
    }
  },

  /* تفعيل جديد: يولّد مفتاحاً ويدفع كل الموجود */
  async enableNew() {
    const c = this.cfg();
    c.key = this.genKey(); c.enabled = true; c.lastSeq = 0; c.pushedIds = {}; c.lastSyncAt = null;
    await Store.saveMeta();
    this.syncNow();
    return c.key;
  },
  /* ربط جهاز ثانٍ بمفتاح موجود: لا يدفع شيئاً، يسحب ما ينقصه فقط (منع ازدواج) */
  async linkExisting(key) {
    const c = this.cfg();
    c.key = key.trim(); c.enabled = true; c.lastSeq = 0; c.pushedIds = {}; c.lastSyncAt = null;
    Store.txns.forEach(t => { c.pushedIds[t.id] = 1; });
    await Store.saveMeta();
    return this.syncNow();
  },
  async disable() {
    const c = this.cfg();
    c.enabled = false; c.key = ''; c.lastSeq = 0; c.pushedIds = {}; c.lastSyncAt = null;
    await Store.saveMeta();
  },

  start() {
    if (this._started) return; this._started = true;
    setInterval(() => { if (this.cfg().enabled && navigator.onLine) this.syncNow().then(ok => { if (ok && Store.currentView === 'settings') App.render(); }); }, 120000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.cfg().enabled) this.syncNow(); });
    if (this.cfg().enabled) this.syncNow();
  }
};
window.SyncModule = SyncModule;
