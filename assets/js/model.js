/* خزينة الشركاء v2 — النموذج: حسابات أرصدة نقية (قابلة للاختبار بدون متصفح) */
'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MODEL = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const uid = p => (p || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- إعادة تشغيل القيود: أرصدة كل حساب + حصص الشركاء ---------- */
  function computeBalances(accounts, partners, txns) {
    /* أحداث الإلغاء/العكس تستبعد أهدافها من الأرصدة ولا تُحسب هي نفسها */
    const voided = {};
    txns.forEach(t => { if ((t.kind === 'void' || t.kind === 'reversal') && t.of) voided[t.of] = true; });
    const A = {};
    accounts.forEach(a => {
      /* رصيد الخزينة الافتتاحي = الحصة الافتتاحية الحرّة + مجموع أرصدة الشركاء الافتتاحية */
      const openSplitSum = Object.values(a.openSplit || {}).reduce((s, v) => s + num(v), 0);
      A[a.id] = {
        account: a, treasury: num(a.openT) + openSplitSum, personal: num(a.openP),
        partnerShares: Object.assign({}, a.openSplit || {}),
        deposits: 0, withdrawals: 0, txCount: 0
      };
    });
    const P = {};
    partners.forEach(p => { P[p.id] = { partner: p, global: 0, perAccount: {} }; });

    const sorted = txns.slice().sort((x, y) => (x.date || '').localeCompare(y.date || '') || (x.seq || 0) - (y.seq || 0));
    sorted.forEach(t => {
      if (voided[t.id] || t.kind === 'void' || t.kind === 'reversal') return;
      const amt = num(t.amount); if (amt <= 0) return;
      if (t.kind === 'entry') {
        const a = A[t.accountId]; if (!a) return;
        a.txCount++;
        if (t.owner === 't') {
          if (t.dir === 'in') { a.treasury += amt; a.deposits += amt; addP(a, t.partnerId, amt); }
          else { a.treasury -= amt; a.withdrawals += amt; addP(a, t.partnerId, -amt); }
        } else {
          if (t.dir === 'in') a.personal += amt; else a.personal -= amt;
        }
      } else if (t.kind === 'acct') {
        const f = A[t.from], d = A[t.to];
        if (t.owner === 't') {
          if (f) { f.treasury -= amt; f.txCount++; }
          if (d) { d.treasury += amt; d.txCount++; }
          const alloc = t.alloc || {};
          Object.keys(alloc).forEach(pid => {
            if (f) addP(f, pid, -num(alloc[pid]));
            if (d) addP(d, pid, num(alloc[pid]));
          });
        } else {
          if (f) { f.personal -= amt; f.txCount++; }
          if (d) { d.personal += amt; d.txCount++; }
        }
      } else if (t.kind === 'partner') {
        const a = A[t.accountId]; if (!a) return;
        a.txCount++;
        addP(a, t.fromPartner, -amt); addP(a, t.toPartner, amt);
      } else if (t.kind === 'conv') {
        const a = A[t.accountId]; if (!a) return;
        a.txCount++;
        if (t.dir === 't2p') { a.treasury -= amt; a.personal += amt; }
        else { a.personal -= amt; a.treasury += amt; }
        /* التحويل يغيّر حصص الشركاء تناسبياً حتى يبقى مجموع الحصص = الخزينة دائماً */
        const alloc = t.alloc || {};
        Object.keys(alloc).forEach(pid => {
          addP(a, pid, t.dir === 't2p' ? -num(alloc[pid]) : num(alloc[pid]));
        });
      }
    });

    accounts.forEach(a => {
      const x = A[a.id];
      x.book = x.treasury + x.personal;
      x.actual = (a.actual === '' || a.actual == null) ? null : num(a.actual);
      /* الفرق لا يُسمّى "شخصي مؤكد" أبداً — دائماً "غير مفسّر" */
      x.unexplained = x.actual == null ? null : x.actual - x.treasury - x.personal;
      Object.keys(x.partnerShares).forEach(pid => {
        if (P[pid]) { P[pid].global += x.partnerShares[pid]; P[pid].perAccount[a.id] = x.partnerShares[pid]; }
      });
      x.status = x.treasury < 0 ? 'overdraft' : 'ok';
    });
    partners.forEach(p => {
      const y = P[p.id];
      y.status = y.global < 0 ? 'overdraft' : (y.global <= num(p.minAlert) ? 'low' : 'safe');
    });
    const totalTreasury = accounts.reduce((s, a) => s + A[a.id].treasury, 0);
    const totalPersonal = accounts.reduce((s, a) => s + A[a.id].personal, 0);
    return { accounts: A, partners: P, totalTreasury, totalPersonal, totalBook: totalTreasury + totalPersonal };
  }
  function addP(a, pid, amt) {
    if (!pid) return;
    a.partnerShares[pid] = Math.round(((a.partnerShares[pid] || 0) + amt) * 100) / 100;
  }
  const num = v => { const n = Number(v); return isNaN(n) ? 0 : n; };

  /* ---------- بناة الحركات (مع تحقق صارم: قيد في حساب/شريك غلط = فشل) ---------- */
  function need(cond, msg) { if (!cond) throw new Error(msg); }
  function buildEntry(o, accounts, partners) {
    need(o.accountId && accounts.some(a => a.id === o.accountId), 'الحساب مطلوب');
    need(o.amount > 0, 'المبلغ يجب أن يكون أكبر من صفر');
    need(o.dir === 'in' || o.dir === 'out', 'نوع القيد مطلوب');
    const owner = o.owner === 'p' ? 'p' : 't';
    if (owner === 't') need(o.partnerId && partners.some(p => p.id === o.partnerId), 'الشريك مطلوب لقيد الخزينة');
    return { id: uid('tx'), seq: o.seq, kind: 'entry', accountId: o.accountId, owner, dir: o.dir,
      partnerId: owner === 't' ? o.partnerId : null, amount: round2(o.amount),
      category: o.category || '', refNo: o.refNo || '', comment: o.comment || '',
      date: o.date, recordedAt: o.date, createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  function buildAcctTransfer(o, accounts, balances) {
    need(o.from && o.to && o.from !== o.to, 'حسابا المصدر والوجهة مطلوبان ومختلفان');
    need(accounts.some(a => a.id === o.from) && accounts.some(a => a.id === o.to), 'حساب غير معروف');
    need(o.amount > 0, 'المبلغ يجب أن يكون أكبر من صفر');
    const owner = o.owner === 'p' ? 'p' : 't';
    let alloc = null;
    if (owner === 't' && balances && balances.accounts[o.from]) alloc = proRata(balances.accounts[o.from].partnerShares, o.amount);
    return { id: uid('tx'), seq: o.seq, kind: 'acct', from: o.from, to: o.to, owner,
      amount: round2(o.amount), alloc, date: o.date, comment: o.comment || '',
      recordedAt: o.date, createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  function buildPartnerTransfer(o, accounts, partners) {
    need(o.accountId && accounts.some(a => a.id === o.accountId), 'الحساب مطلوب');
    need(o.fromPartner && o.toPartner && o.fromPartner !== o.toPartner, 'الطرفان مطلوبان ومختلفان');
    need(partners.some(p => p.id === o.fromPartner) && partners.some(p => p.id === o.toPartner), 'شريك غير معروف');
    need(o.amount > 0, 'المبلغ يجب أن يكون أكبر من صفر');
    return { id: uid('tx'), seq: o.seq, kind: 'partner', accountId: o.accountId,
      fromPartner: o.fromPartner, toPartner: o.toPartner, amount: round2(o.amount),
      date: o.date, comment: o.comment || '', recordedAt: o.date, createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  function proRata(shares, amount) {
    const sh = shares || {};
    const total = Object.values(sh).reduce((s, v) => s + Math.max(0, v), 0);
    const alloc = {};
    if (total <= 0) return alloc;
    let acc = 0; const ids = Object.keys(sh).filter(k => sh[k] > 0);
    ids.forEach((pid, i) => {
      if (i === ids.length - 1) alloc[pid] = round2(amount - acc);
      else { alloc[pid] = round2(amount * sh[pid] / total); acc += alloc[pid]; }
    });
    return alloc;
  }
  function buildConversion(o, accounts, balances) {
    need(o.accountId && accounts.some(a => a.id === o.accountId), 'الحساب مطلوب');
    need(balances && balances.accounts && balances.accounts[o.accountId], 'الأرصدة الحالية مطلوبة للتوزيع التناسبي');
    need(o.amount > 0, 'المبلغ يجب أن يكون أكبر من صفر');
    need(o.dir === 't2p' || o.dir === 'p2t', 'الاتجاه مطلوب');
    need(o.reason && String(o.reason).trim(), 'السبب إجباري لتحويل الخزينة والشخصي');
    let alloc = null;
    if (balances && balances.accounts[o.accountId]) alloc = proRata(balances.accounts[o.accountId].partnerShares, o.amount);
    return { id: uid('tx'), seq: o.seq, kind: 'conv', accountId: o.accountId, dir: o.dir,
      amount: round2(o.amount), reason: String(o.reason).trim(), date: o.date, alloc,
      comment: o.comment || '', recordedAt: o.date, createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  const round2 = n => Math.round(n * 100) / 100;

  /* تعديل = حدث عكس + حدث جديد؛ حذف = حدث إلغاء. لا كتابة فوق القيود أبداً */
  function buildReversal(oldTxn, o) {
    need(oldTxn && oldTxn.id, 'القيد الأصلي مطلوب');
    return { id: uid('tx'), seq: o.seq, kind: 'reversal', of: oldTxn.id, amount: num(oldTxn.amount),
      date: o.date || new Date().toISOString(), reason: (o.reason || '').trim(),
      comment: 'عكس: ' + describe(oldTxn), recordedAt: o.date || new Date().toISOString(),
      createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  function buildVoid(oldTxn, o) {
    need(oldTxn && oldTxn.id, 'القيد الأصلي مطلوب');
    return { id: uid('tx'), seq: o.seq, kind: 'void', of: oldTxn.id, amount: num(oldTxn.amount),
      date: new Date().toISOString(), reason: (o.reason || '').trim(),
      comment: 'إلغاء: ' + describe(oldTxn), recordedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(), enteredBy: o.enteredBy || 'owner' };
  }
  function describe(t) {
    if (!t) return '';
    if (t.kind === 'entry') return (t.dir === 'in' ? 'وارد' : 'صرف') + ' ' + t.amount;
    if (t.kind === 'acct') return 'نقل بين حسابين ' + t.amount;
    if (t.kind === 'partner') return 'تحويل بين شريكين ' + t.amount;
    if (t.kind === 'conv') return 'تحويل خزينة/شخصي ' + t.amount;
    return t.kind + ' ' + t.amount;
  }
  /* فحص السلامة: خزينة كل حساب = مجموع الحصص + الرصيد الافتتاحي الحر */
  function checkIntegrity(accounts, partners, txns) {
    const b = computeBalances(accounts, partners, txns);
    const bad = [];
    accounts.forEach(a => {
      const x = b.accounts[a.id];
      const sharesSum = Object.values(x.partnerShares).reduce((s, v) => s + v, 0);
      const drift = round2(x.treasury - sharesSum - num(a.openT));
      if (Math.abs(drift) > 0.01) bad.push({ account: a.name, drift });
    });
    return { ok: bad.length === 0, bad };
  }

  /* ---------- استيراد دفتر fndm الحالي كحساب واحد ---------- */
  function migrateV1(old) {
    need(old && Array.isArray(old.transactions), 'ملف النسخة القديمة غير صالح');
    const groups = Array.isArray(old.groups) && old.groups.length ? old.groups :
      [{ id: 'g1', name: 'الطرف الأول', initialBalance: 0, minAlert: 50000 }];
    const partners = groups.map(g => ({ id: g.id, name: g.name, minAlert: num(g.minAlert) || 0 }));
    const dates = old.transactions.map(t => t.date).filter(Boolean).sort();
    const openingDate = dates.length ? dates[0].slice(0, 10) : new Date().toISOString().slice(0, 10);
    const openSplit = {};
    groups.forEach(g => { if (num(g.initialBalance)) openSplit[g.id] = num(g.initialBalance); });
    const account = {
      id: 'acc-bankak', name: (old.meta && old.meta.accountName) || 'حساب بنكك المشترك',
      bank: 'بنكك', kind: 'mixed', currency: (old.meta && old.meta.currency) || 'ج.س',
      openingDate, openT: 0, openP: 0, openSplit,
      actual: (old.meta && old.meta.actualBankBalance) || '', actualAt: null
    };
    let seq = 1;
    const now = new Date().toISOString();
    const txns = [];
    old.transactions.slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')).forEach(t => {
      const amt = num(t.amount); if (amt <= 0) return;
      if (t.type === 'in' || t.type === 'out') {
        txns.push({ id: t.id || uid('tx'), seq: seq++, kind: 'entry', accountId: account.id,
          owner: 't', dir: t.type, partnerId: t.groupId, amount: amt, category: t.category || '',
          refNo: t.refNo || '', comment: t.comment || '', date: t.date,
          recordedAt: t.date, createdAt: t.date, enteredBy: 'owner',
          imported: true, importSource: 'fndm-v1', importedAt: now });
      } else if (t.type === 'transfer') {
        txns.push({ id: t.id || uid('tx'), seq: seq++, kind: 'partner', accountId: account.id,
          fromPartner: t.fromGroupId, toPartner: t.toGroupId, amount: amt,
          date: t.date, comment: t.comment || '', recordedAt: t.date, createdAt: t.date,
          enteredBy: 'owner', imported: true, importSource: 'fndm-v1', importedAt: now });
      }
    });
    /* فحص ما بعد الاستيراد: الأرصدة والعدّ قبل/بعد */
    const bal = computeBalances([account], partners, txns);
    const check = groups.map(g => {
      const oldBal = num(g.initialBalance) + old.transactions
        .filter(t => (t.type === 'in' && t.groupId === g.id) || (t.type === 'transfer' && t.toGroupId === g.id))
        .reduce((s, t) => s + num(t.amount), 0)
        - old.transactions.filter(t => (t.type === 'out' && t.groupId === g.id) || (t.type === 'transfer' && t.fromGroupId === g.id))
        .reduce((s, t) => s + num(t.amount), 0);
      const newBal = bal.accounts[account.id].partnerShares[g.id] || 0;
      return { id: g.id, name: g.name, before: round2(oldBal), after: round2(newBal), ok: Math.abs(oldBal - newBal) < 0.01 };
    });
    return {
      accounts: [account], partners, txns,
      meta: { currency: account.currency, darkMode: !!(old.meta && old.meta.darkMode), importedFrom: 'fndm-v1', importedAt: new Date().toISOString() },
      report: {
        txBefore: old.transactions.length, txAfter: txns.length,
        countOk: txns.length === old.transactions.filter(t => num(t.amount) > 0).length,
        balances: check, allOk: check.every(c => c.ok)
      }
    };
  }

  return { computeBalances, buildEntry, buildAcctTransfer, buildPartnerTransfer, buildConversion, buildReversal, buildVoid, checkIntegrity, describe, migrateV1, num, round2, uid };
});
