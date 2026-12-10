/* خزينة الشركاء v2 — المخزن: حالة + عمليات + تقارير + نسخ احتياطي */
'use strict';
const Store = {
  accounts: [], partners: [], txns: [], pending: [], meta: {}, bal: null,
  selectedAccount: 'all', currentView: 'home',

  async init() {
    await openDB();
    this.accounts = await dbAll('accounts');
    this.partners = await dbAll('partners');
    this.txns = await dbAll('txns');
    this.pending = await dbAll('pending');
    this.meta = (await kvGet('meta')) || { currency: 'ج.س', darkMode: true, pinEnabled: false, pinHash: '' };
    if (!this.meta.currency) this.meta.currency = 'ج.س';
    this.closes = (await kvGet('dailyCloses')) || [];
    this.recompute();
  },
  recompute() { this.bal = MODEL.computeBalances(this.accounts, this.partners, this.txns); },
  async saveMeta() { await kvSet('meta', this.meta); },
  nextSeq() { return this.txns.reduce((m, t) => Math.max(m, t.seq || 0), 0) + 1; },
  fmt(n) {
    if (n == null || isNaN(n)) return '—';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  },
  accName(id) { const a = this.accounts.find(x => x.id === id); return a ? a.name : '—'; },
  partnerName(id) { const p = this.partners.find(x => x.id === id); return p ? p.name : '—'; },

  /* ---- عمليات (كلها ذرّية عبر db) — لا حذف ولا كتابة فوق: عكس/إلغاء فقط ---- */
  async addTxn(t) { await dbPut('txns', t); this.txns.push(t); this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); return t; },
  async deleteTxn(id, reason) {
    const old = this.txns.find(t => t.id === id);
    if (!old) return;
    const v = MODEL.buildVoid(old, { seq: this.nextSeq(), reason: reason || '' });
    await dbPut('txns', v); this.txns.push(v); this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); return v;
  },
  async editTxn(id, buildNew) {
    const old = this.txns.find(t => t.id === id);
    if (!old) throw new Error('القيد الأصلي غير موجود');
    const seq = this.nextSeq();
    const rev = MODEL.buildReversal(old, { seq, reason: buildNew._editReason || '' });
    const fresh = buildNew.make(seq + 1);
    await dbAtomic(['txns'], t => { t.objectStore('txns').put(rev); t.objectStore('txns').put(fresh); });
    this.txns.push(rev, fresh); this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); return fresh;
  },
  /* نسخة احتياطية تلقائية قبل أي استبدال/استيراد (آخر 3) */
  async autoBackup(why) {
    const dump = await dbDump();
    const list = (await kvGet('autoBackups')) || [];
    list.unshift({ at: new Date().toISOString(), why, dump });
    while (list.length > 3) list.pop();
    await kvSet('autoBackups', list);
  },
  async addAccount(a) { await dbPut('accounts', a); this.accounts.push(a); this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); return a; },
  async updateAccount(a) { await dbPut('accounts', a); const i = this.accounts.findIndex(x => x.id === a.id); if (i >= 0) this.accounts[i] = a; this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); },
  /* ---- صندوق الالتقاط: عمليات معلّقة خارج الدفتر، لا تمس الأرصدة ---- */
  async addPending(o) {
    const p = { id: 'pd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      amount: o.amount, partnerId: o.partnerId || '', accountId: o.accountId || '',
      dir: o.dir || 'out', createdAt: new Date().toISOString(), status: 'open',
      completedTxnId: null, cancelledAt: null, cancelReason: '' };
    await dbPut('pending', p); this.pending.push(p); return p;
  },
  async completePending(id, txnId) {
    const p = this.pending.find(x => x.id === id); if (!p) return;
    p.status = 'done'; p.completedTxnId = txnId; p.doneAt = new Date().toISOString();
    await dbPut('pending', p);
  },
  async cancelPending(id, reason) {
    const p = this.pending.find(x => x.id === id); if (!p) return;
    /* الإلغاء أيضاً حدث مسجّل — لا حذف صامت */
    p.status = 'cancelled'; p.cancelledAt = new Date().toISOString(); p.cancelReason = reason || '';
    await dbPut('pending', p);
  },
  openPending() { return this.pending.filter(p => p.status === 'open'); },

  /* ---- F7: قفل اليوم — لقطة منظمة من كل الأرصدة + المصالحة ---- */
  async closeDay() {
    this.recompute();
    const b = this.bal;
    const accs = this.accounts.filter(a => !a.archived);
    const snap = {
      date: new Date().toISOString().slice(0, 10),
      at: new Date().toISOString(),
      accounts: accs.map(a => {
        const x = b.accounts[a.id] || { treasury: 0, personal: 0, actual: null, unexplained: null };
        return { id: a.id, name: a.name, treasury: x.treasury, personal: x.personal,
          expected: x.treasury + x.personal, actual: x.actual, diff: x.unexplained, note: a.reconNote || '' };
      }),
      totalTreasury: b.totalTreasury,
      totalPersonal: accs.reduce((sum, a) => sum + (b.accounts[a.id] ? b.accounts[a.id].personal : 0), 0)
    };
    this.closes = (this.closes || []).filter(c => c.date !== snap.date);
    this.closes.unshift(snap);
    while (this.closes.length > 30) this.closes.pop();
    await kvSet('dailyCloses', this.closes);
    /* F10: قفل ناعم للفترة — القيود بتاريخ اليوم المقفل أو قبله تُحذَّر ولا تُمنع */
    if (!this.meta.lockedUntil || snap.date > this.meta.lockedUntil) {
      this.meta.lockedUntil = snap.date; await this.saveMeta();
    }
    return snap;
  },

  async addPartner(p) { await dbPut('partners', p); this.partners.push(p); this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); return p; },
  async updatePartner(p) { await dbPut('partners', p); const i = this.partners.findIndex(x => x.id === p.id); if (i >= 0) this.partners[i] = p; this.recompute(); if (window.SyncModule) SyncModule.notifyChange(); },

  /* ---- استيراد من النسخة الحالية (نفس الأصل) أو ملف قديم ---- */
  detectV1() {
    try { const raw = localStorage.getItem('shared_bank_4p_pwa_v1'); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  },
  async importV1(old) {
    await this.autoBackup('قبل استيراد v1');
    const mig = MODEL.migrateV1(old);
    await dbAtomic(['kv', 'accounts', 'partners', 'txns'], t => {
      mig.accounts.forEach(a => t.objectStore('accounts').put(a));
      mig.partners.forEach(p => t.objectStore('partners').put(p));
      mig.txns.forEach(x => t.objectStore('txns').put(x));
      t.objectStore('kv').put(Object.assign({}, this.meta, mig.meta, { importedFrom: 'fndm-v1' }), 'meta');
    });
    this.accounts = mig.accounts; this.partners = mig.partners; this.txns = mig.txns;
    this.meta = Object.assign({}, this.meta, mig.meta); await this.saveMeta();
    this.recompute();
    return mig.report;
  },

  /* ---- نسخ احتياطي / استعادة ---- */
  async backup() {
    const dump = await dbDump();
    const blob = new Blob([JSON.stringify(dump, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'khazina-v2-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click(); URL.revokeObjectURL(a.href);
  },
  async restore(file) {
    await this.autoBackup('قبل استعادة من ملف');
    const text = await file.text();
    let dump; try { dump = JSON.parse(text); } catch (e) { throw new Error('الملف ليس JSON صالحاً'); }
    if (dump && dump.schema === 2) {
      await dbRestore(dump);
    } else if (dump && Array.isArray(dump.transactions) && Array.isArray(dump.groups)) {
      await this.importV1(dump);
      return { v1: true };
    } else throw new Error('صيغة غير معروفة');
    await this.init();
    return { v1: false };
  },

  /* ---- تقرير واتساب ---- */
  whatsappText() {
    const b = this.bal, cur = this.meta.currency;
    const L = [];
    L.push('📊 *تقرير خزينة الشركاء*');
    L.push('التاريخ: ' + new Date().toLocaleDateString('ar-SD-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }));
    L.push('');
    L.push('💰 إجمالي الخزينة: ' + this.fmt(b.totalTreasury) + ' ' + cur);
    if (b.totalPersonal) L.push('👤 إجمالي الشخصي: ' + this.fmt(b.totalPersonal) + ' ' + cur);
    L.push('');
    L.push('*الحسابات:*');
    this.accounts.filter(a => !a.archived).forEach(a => {
      const x = b.accounts[a.id];
      let line = '🏦 ' + a.name + ': خزينة ' + this.fmt(x.treasury);
      if (x.actual != null) {
        line += ' | فعلي ' + this.fmt(x.actual);
        if (x.unexplained !== 0) line += ' | غير مفسّر ' + this.fmt(x.unexplained);
      }
      if (x.personal) line += ' | شخصي ' + this.fmt(x.personal);
      L.push(line);
    });
    L.push('');
    L.push('*حصص الشركاء:*');
    this.partners.forEach(p => {
      const y = b.partners[p.id]; if (!y) return;
      const warn = y.status === 'low' ? ' ⚠️' : y.status === 'overdraft' ? ' 🔴' : '';
      L.push('👤 ' + p.name + ': ' + this.fmt(y.global) + ' ' + cur + warn);
    });
    return L.join('\n');
  },
  openWhatsApp() {
    window.open('https://wa.me/?text=' + encodeURIComponent(this.whatsappText()), '_blank');
  },

  /* ---- تصدير Excel ---- */
  exportXlsx() {
    const b = this.bal, cur = this.meta.currency;
    const wb = XLSX.utils.book_new();
    const accRows = [['الحساب', 'البنك', 'النوع', 'الخزينة', 'الشخصي', 'الفعلي', 'غير مفسّر', 'تاريخ الفعلي']];
    this.accounts.forEach(a => {
      const x = b.accounts[a.id];
      accRows.push([a.name, a.bank || '', a.kind === 'mixed' ? 'مشترك' : a.kind === 'treasury' ? 'خزينة' : 'شخصي',
        x.treasury, x.personal, x.actual == null ? '' : x.actual, x.unexplained == null ? '' : x.unexplained, a.actualAt ? a.actualAt.slice(0, 10) : '']);
    });
    accRows.push([]); accRows.push(['الشريك', 'الحصة الإجمالية', 'الحالة', 'حد التنبيه']);
    this.partners.forEach(p => {
      const y = b.partners[p.id];
      accRows.push([p.name, y.global, y.status === 'low' ? 'منخفض' : y.status === 'overdraft' ? 'سالب' : 'آمن', p.minAlert || 0]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(accRows), 'الملخص');
    const kindName = { entry: 'قيد', acct: 'بين حساباتي', partner: 'بين الشركاء', conv: 'خزينة↔شخصي' };
    const txRows = [['التاريخ', 'النوع', 'الحساب', 'الاتجاه', 'المالك', 'الشريك', 'من', 'إلى', 'المبلغ', 'الفئة', 'المرجع', 'السبب/التعليق']];
    this.txns.slice().sort((x, y) => (x.date || '').localeCompare(y.date || '')).forEach(t => {
      txRows.push([
        (t.date || '').slice(0, 10), kindName[t.kind] || t.kind,
        t.kind === 'acct' ? this.accName(t.from) + ' → ' + this.accName(t.to) : this.accName(t.accountId),
        t.dir === 'in' ? 'وارد' : t.dir === 'out' ? 'صرف' : '',
        t.owner === 't' ? 'خزينة' : t.owner === 'p' ? 'شخصي' : '',
        t.partnerId ? this.partnerName(t.partnerId) : '',
        t.fromPartner ? this.partnerName(t.fromPartner) : '', t.toPartner ? this.partnerName(t.toPartner) : '',
        t.amount, t.category || '', t.refNo || '', (t.reason ? t.reason + ' ' : '') + (t.comment || '')
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(txRows), 'القيود');
    XLSX.writeFile(wb, 'khazina-v2-' + new Date().toISOString().slice(0, 10) + '.xlsx');
  },

  filteredTxns(f) {
    let list = this.txns.slice().sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.seq || 0) - (x.seq || 0));
    if (f.account && f.account !== 'all') list = list.filter(t => t.accountId === f.account || t.from === f.account || t.to === f.account);
    if (f.kind && f.kind !== 'all') list = list.filter(t => t.kind === f.kind);
    if (f.partner && f.partner !== 'all') list = list.filter(t => t.partnerId === f.partner || t.fromPartner === f.partner || t.toPartner === f.partner);
    if (f.q) {
      const q = f.q.trim();
      list = list.filter(t => (t.comment || '').includes(q) || (t.refNo || '').includes(q) || (t.category || '').includes(q) || (t.reason || '').includes(q) || String(t.amount).includes(q));
    }
    return list;
  }
};
