/* خزينة الشركاء v2 — الواجهات */
'use strict';
const V = {
  ef: null, // حالة نموذج الإدخال
  lf: { account: 'all', kind: 'all', partner: 'all', q: '' }, // فلاتر السجل
  charts: {},

  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  statusChip(st) {
    return st === 'safe' ? '<span class="pill pill-green">آمن</span>'
      : st === 'low' ? '<span class="pill pill-amber">منخفض ⚠️</span>'
      : '<span class="pill pill-red">سالب 🔴</span>';
  },
  avatarColor(id) {
    let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h},55%,45%)`;
  },

  /* ============ الرئيسية ============ */
  home() {
    const S = Store, b = S.bal, cur = S.meta.currency;
    const accs = S.accounts.filter(a => !a.archived);
    if (!accs.length) return this.emptyHome();
    const totalActual = accs.reduce((s, a) => { const x = b.accounts[a.id]; return s + (x.actual || 0); }, 0);
    const totalUnexp = accs.reduce((s, a) => { const x = b.accounts[a.id]; return s + (x.unexplained || 0); }, 0);
    let h = `<div class="totals">
      <div class="total-box"><div class="lbl">إجمالي الخزينة</div><div class="val green num">${S.fmt(b.totalTreasury)}</div></div>
      <div class="total-box"><div class="lbl">الفعلي بالبنوك</div><div class="val blue num">${S.fmt(totalActual)}</div></div>
      <div class="total-box"><div class="lbl">غير مفسّر</div><div class="val ${totalUnexp ? 'amber' : 'muted'} num">${S.fmt(totalUnexp)}</div></div>
    </div>`;
    const today = new Date().toISOString().slice(0, 10);
    const todayClose = (S.closes || []).find(c => c.date === today);
    h += `<div class="card"><div class="row"><h3 style="font-size:14px;font-weight:800">🌙 قفل اليوم</h3>
      <button class="btn btn-gray" style="width:auto;padding:6px 14px;min-height:38px" data-action="close-day">${todayClose ? 'إعادة القفل' : 'أقفل اليوم'}</button></div>
      ${todayClose
        ? `<p class="small muted" style="margin-top:6px">أُقفل ${new Date(todayClose.at).toLocaleTimeString('ar-SD', { hour: '2-digit', minute: '2-digit' })} — الخزينة <span class="num">${S.fmt(todayClose.totalTreasury)}</span> · الشخصي <span class="num">${S.fmt(todayClose.totalPersonal)}</span></p>
        ${todayClose.accounts.filter(ac => ac.diff).map(ac => `<p class="small" style="color:var(--amber);margin:2px 0">⚠️ ${V.esc(ac.name)}: فرق <span class="num">${S.fmt(ac.diff)}</span>${ac.note ? ' — ' + V.esc(ac.note) : ' (بدون تفسير)'}</p>`).join('')}`
        : '<p class="small muted" style="margin-top:6px">لم يُقفل اليوم بعد — القفل يحفظ لقطة من كل الأرصدة (المتوقع، الفعلي، الفرق) للمراجعة.</p>'}
    </div>`;
    const open = S.openPending();
    if (open.length) {
      h += `<div class="card" style="border-color:var(--amber)"><div class="row">
        <h3 style="font-size:14px;font-weight:800;color:var(--amber)">📥 عمليات معلّقة (${open.length})</h3></div>
        <p class="small muted" style="margin-bottom:6px">لا تدخل الأرصدة ولا التقارير حتى تُكملها.</p>
        ${open.map(p => `<div class="partner-row">
          <div class="p-info"><div class="p-name">${V.esc(p.partnerId ? S.partnerName(p.partnerId) : 'بدون شريك')}</div>
          <div class="small muted">${p.dir === 'in' ? 'وارد' : 'صرف'} · ${V.esc((p.createdAt || '').slice(0, 16).replace('T', ' '))}</div></div>
          <div class="num" style="font-weight:800">${S.fmt(p.amount)}</div>
          <button class="chip" style="color:var(--green)" data-complete-pending="${p.id}">إكمال</button>
          <button class="chip" style="color:var(--red)" data-cancel-pending="${p.id}">إلغاء</button>
        </div>`).join('')}</div>`;
    }
    h += '<h2>الحسابات</h2>';
    accs.forEach(a => {
      const x = b.accounts[a.id];
      h += `<div class="card">
        <div class="acct-head">
          <div class="bank-icon">🏦</div>
          <div style="flex:1;min-width:0"><div class="nm">${V.esc(a.name)}</div>
          <div class="small muted">${V.esc(a.bank || '')} · ${a.kind === 'mixed' ? 'مشترك' : a.kind === 'treasury' ? 'خزينة فقط' : 'شخصي فقط'}</div></div>
          <button class="chip" data-action="edit-actual" data-id="${a.id}">تحديث الفعلي</button>
        </div>
        <div class="bal-grid">
          <div class="bal-cell"><div class="lbl">حصة الخزينة</div><div class="val green num">${S.fmt(x.treasury)}</div></div>
          <div class="bal-cell"><div class="lbl">الفعلي</div><div class="val blue num">${x.actual == null ? '—' : S.fmt(x.actual)}</div></div>
          <div class="bal-cell"><div class="lbl">غير مفسّر</div><div class="val ${x.unexplained ? 'amber' : 'muted'} num">${x.unexplained == null ? '—' : S.fmt(x.unexplained)}</div></div>
        </div>
        ${x.personal ? `<div class="small muted" style="margin-top:8px">شخصي داخل الحساب: <span class="num amber">${S.fmt(x.personal)}</span> ${cur}</div>` : ''}
        <div class="chips">${S.partners.map(p => {
          const sh = x.partnerShares[p.id];
          if (!sh) return '';
          return `<span class="chip">${V.esc(p.name)} <b class="num">${S.fmt(sh)}</b></span>`;
        }).join('')}</div>
      </div>`;
    });
    h += '<h2>حصص الشركاء</h2><div class="card">';
    h += S.partners.map(p => {
      const y = b.partners[p.id];
      return `<div class="partner-row">
        <span class="status-dot" style="background:${y.status === 'safe' ? 'var(--green)' : y.status === 'low' ? 'var(--amber)' : 'var(--red)'}"></span>
        <div class="p-avatar" style="background:${V.avatarColor(p.id)}">${V.esc((p.name || '؟').trim().charAt(0))}</div>
        <div class="p-info"><div class="p-name">${V.esc(p.name)}</div>
        <div class="small muted">${y.status === 'low' ? 'وصل حد التنبيه (' + S.fmt(p.minAlert) + ')' : y.status === 'overdraft' ? 'رصيد سالب' : ''}</div></div>
        <div class="num" style="font-weight:800;font-size:16px">${S.fmt(y.global)}</div>
      </div>`;
    }).join('');
    h += `</div>
    <div class="row" style="margin-top:6px">
      <button class="btn btn-gray" style="flex:1" data-action="whatsapp">📱 تقرير واتساب</button>
      <button class="btn btn-gray" style="flex:1" data-action="xlsx">📊 Excel</button>
    </div>`;
    return h;
  },
  emptyHome() {
    const v1 = Store.detectV1();
    return `<div class="empty"><div class="big">🏦</div>
      <p>لا توجد حسابات بعد.</p>
      ${v1 ? `<p style="margin:10px 0">وجدنا بيانات النسخة الحالية (${(v1.transactions || []).length} قيد).</p>
        <button class="btn btn-green" data-action="import-v1" style="margin-top:10px">استيراد دفتر بنكك الحالي</button>` : ''}
      <button class="btn ${v1 ? 'btn-gray' : 'btn-green'}" data-action="goto-settings" style="margin-top:10px">إنشاء أول حساب من الإعدادات</button>
    </div>`;
  },

  /* ============ الإدخال ============ */
  entryState() {
    if (this.ef) return this.ef;
    const S = Store, last = S.meta.lastEntry || {};
    const accs = S.accounts.filter(a => !a.archived);
    this.ef = {
      mtype: 'entry', dir: last.dir || 'out',
      accountId: S.selectedAccount !== 'all' ? S.selectedAccount : (last.accountId && accs.some(a => a.id === last.accountId) ? last.accountId : (accs[0] ? accs[0].id : '')),
      owner: last.owner || 't', partnerId: last.partnerId || '', toAccount: '', fromPartner: '', toPartner: '', convDir: 't2p',
      amount: '', category: last.category || '', refNo: '', comment: '', reason: '',
      date: new Date().toISOString().slice(0, 10), err: '', okMsg: '', editOf: null
    };
    return this.ef;
  },
  entry() {
    const S = Store, f = this.entryState(), cur = S.meta.currency;
    const accs = S.accounts.filter(a => !a.archived);
    if (!accs.length) return this.emptyHome();
    const acc = S.accounts.find(a => a.id === f.accountId) || accs[0];
    f.accountId = acc.id;
    let h = `<div class="seg" id="mtypes">
      <button data-mtype="entry" class="${f.mtype === 'entry' ? 'on' : ''}">قيد عادي</button>
      <button data-mtype="acct" class="${f.mtype === 'acct' ? 'on' : ''}">بين حساباتي</button>
      <button data-mtype="partner" class="${f.mtype === 'partner' ? 'on' : ''}">بين الشركاء</button>
      <button data-mtype="conv" class="${f.mtype === 'conv' ? 'on' : ''}">خزينة↔شخصي</button>
    </div>`;
    h += `<div class="amount-wrap"><input id="f-amount" type="text" inputmode="decimal" placeholder="0" value="${V.esc(f.amount)}" autocomplete="off">
      <div class="cur">${cur}</div></div>
      <div class="numpad" id="numpad">
        ${[1,2,3,4,5,6,7,8,9].map(n => `<button data-np="${n}">${n}</button>`).join('')}
        <button data-np="00">00</button><button data-np="0">0</button><button data-np="back">⌫</button>
      </div>`;
    h += `<div class="pick-label">الحساب <span class="req">*</span></div>
      <div class="opt-grid" id="f-account">${accs.map(a =>
        `<button class="opt ${a.id === f.accountId ? 'on' : ''}" data-acc="${a.id}">${V.esc(a.name)}</button>`).join('')}</div>`;

    if (f.mtype === 'entry') {
      h += `<div class="seg" id="f-dir">
        <button data-dir="out" class="${f.dir === 'out' ? 'on r' : ''}">صرف −</button>
        <button data-dir="in" class="${f.dir === 'in' ? 'on g' : ''}">وارد +</button></div>`;
      if (acc.kind === 'mixed') {
        h += `<div class="pick-label">مالك المبلغ <span class="req">*</span></div>
        <div class="seg" id="f-owner">
          <button data-owner="t" class="${f.owner === 't' ? 'on' : ''}">🏦 خزينة الشركاء</button>
          <button data-owner="p" class="${f.owner === 'p' ? 'on' : ''}">👤 شخصي</button></div>`;
      } else f.owner = acc.kind === 'treasury' ? 't' : 'p';
      if (f.owner === 't') {
        h += `<div class="pick-label">الشريك <span class="req">*</span></div>
        <div class="opt-grid" id="f-partner">${S.partners.map(p =>
          `<button class="opt ${p.id === f.partnerId ? 'on' : ''}" data-partner="${p.id}">${V.esc(p.name)}</button>`).join('')}</div>`;
      }
    } else if (f.mtype === 'acct') {
      h += `<div class="pick-label">إلى حساب <span class="req">*</span></div>
      <div class="opt-grid" id="f-toacc">${accs.filter(a => a.id !== f.accountId).map(a =>
        `<button class="opt ${a.id === f.toAccount ? 'on' : ''}" data-toacc="${a.id}">${V.esc(a.name)}</button>`).join('') || '<span class="muted small">تحتاج حساباً ثانياً — أضفه من الإعدادات</span>'}</div>
      <div class="pick-label">مالك المبلغ <span class="req">*</span></div>
      <div class="seg" id="f-owner">
        <button data-owner="t" class="${f.owner === 't' ? 'on' : ''}">🏦 خزينة</button>
        <button data-owner="p" class="${f.owner === 'p' ? 'on' : ''}">👤 شخصي</button></div>
      <p class="small muted" style="margin-bottom:14px">نقل بين حسابين لك بنفس الملكية — قيد واحد مترابط، لا يغيّر حصص الشركاء الإجمالية.</p>`;
    } else if (f.mtype === 'partner') {
      h += `<div class="pick-label">من شريك <span class="req">*</span></div>
      <div class="opt-grid" id="f-fromp">${S.partners.map(p =>
        `<button class="opt ${p.id === f.fromPartner ? 'on r' : ''}" style="${p.id === f.fromPartner ? 'border-color:var(--red);background:rgba(127,29,29,.5);color:var(--red)' : ''}" data-fromp="${p.id}">${V.esc(p.name)}</button>`).join('')}</div>
      <div class="pick-label">إلى شريك <span class="req">*</span></div>
      <div class="opt-grid" id="f-top">${S.partners.map(p =>
        `<button class="opt ${p.id === f.toPartner ? 'on' : ''}" data-top="${p.id}">${V.esc(p.name)}</button>`).join('')}</div>
      <p class="small muted" style="margin-bottom:14px">تغيير الحصص داخل الحساب نفسه — لا يتحرك مبلغ في البنك.</p>`;
    } else if (f.mtype === 'conv') {
      h += `<div class="seg" id="f-convdir">
        <button data-convdir="t2p" class="${f.convDir === 't2p' ? 'on' : ''}">خزينة ← شخصي (إخراج من الخزينة)</button>
        <button data-convdir="p2t" class="${f.convDir === 'p2t' ? 'on' : ''}">شخصي ← خزينة (تمويل الخزينة)</button></div>
      <div class="field"><label>السبب <span class="req">*</span> (إجباري — مثل: تمويل، سلفة، تسوية)</label>
      <input id="f-reason" value="${V.esc(f.reason)}" placeholder="سبب التحويل"></div>`;
    }

    h += `<div id="preview">${this.preview()}</div>`;
    h += `<div class="card"><button class="row" data-action="toggle-details" style="font-weight:700;font-size:14px">
        <span>تفاصيل إضافية (فئة، مرجع، تعليق، تاريخ)</span><span id="det-arrow">▾</span></button>
      <div id="details" class="hidden" style="margin-top:12px">
        ${f.mtype === 'entry' ? `<div class="field"><label>الفئة</label><input id="f-category" list="cats" value="${V.esc(f.category)}" placeholder="اختر أو اكتب فئة">
          <datalist id="cats">${((S.meta.categories && S.meta.categories[f.dir]) || []).map(c => `<option value="${V.esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label>رقم مرجعي</label><input id="f-ref" inputmode="numeric" value="${V.esc(f.refNo)}"></div>` : ''}
        <div class="field"><label>تعليق</label><input id="f-comment" value="${V.esc(f.comment)}"></div>
        <div class="field"><label>التاريخ</label><input id="f-date" type="date" value="${f.date}"></div>
      </div></div>`;
    if (V.pendingSaveMsg) h += `<div class="err" style="border-color:var(--amber);color:var(--amber);background:rgba(251,191,36,.1)">
      ⚠️ ${V.esc(V.pendingSaveMsg)}
      <button class="btn btn-gray" style="margin-top:8px;padding:8px;min-height:40px;font-size:13px" data-action="save-entry">متابعة على أي حال</button></div>`;
    if (f.editOf) h += `<div class="okbox" style="border-color:var(--blue);color:var(--blue);background:rgba(96,165,250,.1)">وضع التعديل: الحفظ يسجّل عكساً للقيد الأصلي وقيداً جديداً — الأصل يبقى في السجل.</div>`;
    if (f.err) h += `<div class="err">${V.esc(f.err)}</div>`;
    if (f.okMsg) h += `<div class="okbox">${V.esc(f.okMsg)}</div>`;
    h += `<button class="btn btn-green" data-action="save-entry">${f.editOf ? 'حفظ التعديل' : 'حفظ القيد'}</button>`;
    if (!f.editOf && f.mtype === 'entry') h += `<button class="btn btn-gray" data-action="quick-capture" style="margin-top:8px;font-size:14px">📥 سجّلها بسرعة وأكمّلها لاحقاً (مبلغ + شريك فقط)</button>`;
    return h;
  },
  preview() {
    const S = Store, f = this.ef, cur = S.meta.currency;
    const amt = parseFloat(String(f.amount).replace(/,/g, ''));
    if (!amt || amt <= 0) return '';
    try {
      let t;
      const base = { amount: amt, date: f.date + 'T12:00:00.000Z', seq: S.nextSeq(), comment: f.comment };
      if (f.mtype === 'entry') t = MODEL.buildEntry(Object.assign({}, base, { accountId: f.accountId, owner: f.owner, dir: f.dir, partnerId: f.partnerId, category: f.category, refNo: f.refNo }), S.accounts, S.partners);
      else if (f.mtype === 'acct') { if (!f.toAccount) return ''; t = MODEL.buildAcctTransfer(Object.assign({}, base, { from: f.accountId, to: f.toAccount, owner: f.owner }), S.accounts, S.bal); }
      else if (f.mtype === 'partner') { if (!f.fromPartner || !f.toPartner) return ''; t = MODEL.buildPartnerTransfer(Object.assign({}, base, { accountId: f.accountId, fromPartner: f.fromPartner, toPartner: f.toPartner }), S.accounts, S.partners); }
      else t = MODEL.buildConversion(Object.assign({}, base, { accountId: f.accountId, dir: f.convDir, reason: f.reason || 'معاينة' }), S.accounts, S.bal);
      const after = MODEL.computeBalances(S.accounts, S.partners, S.txns.concat([t]));
      const row = (lbl, before, aft, cls) => `<div class="pr"><span class="muted">${lbl}</span>
        <span><span class="num muted">${S.fmt(before)}</span> ← <span class="num ${cls}" style="font-weight:800">${S.fmt(aft)}</span></span></div>`;
      let rows = '';
      const xb = S.bal.accounts[f.accountId], xa = after.accounts[f.accountId];
      if (f.mtype === 'entry' || f.mtype === 'conv') {
        rows += row('خزينة ' + S.accName(f.accountId), xb.treasury, xa.treasury, 'green');
        if (xb.personal || xa.personal) rows += row('الشخصي', xb.personal, xa.personal, 'amber');
        if (f.mtype === 'entry' && f.owner === 't' && f.partnerId)
          rows += row('حصة ' + S.partnerName(f.partnerId), S.bal.partners[f.partnerId].global, after.partners[f.partnerId].global, 'blue');
      } else if (f.mtype === 'acct') {
        const yb = S.bal.accounts[f.toAccount], ya = after.accounts[f.toAccount];
        rows += row(S.accName(f.accountId), f.owner === 't' ? xb.treasury : xb.personal, f.owner === 't' ? xa.treasury : xa.personal, 'green');
        rows += row(S.accName(f.toAccount), f.owner === 't' ? yb.treasury : yb.personal, f.owner === 't' ? ya.treasury : ya.personal, 'green');
      } else if (f.mtype === 'partner') {
        rows += row(S.partnerName(f.fromPartner), S.bal.partners[f.fromPartner].global, after.partners[f.fromPartner].global, 'red');
        rows += row(S.partnerName(f.toPartner), S.bal.partners[f.toPartner].global, after.partners[f.toPartner].global, 'green');
      }
      return `<div class="preview"><div class="small muted" style="margin-bottom:6px">المعاينة قبل الحفظ:</div>${rows}</div>`;
    } catch (e) { return ''; }
  },
  bindEntry(root) {
    const f = this.ef, S = Store;
    const rerender = () => App.render();
    /* Enter يحفظ */
    root.onkeydown = e => {
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); V.saveEntry(); }
    };
    /* التركيز على المبلغ دائماً */
    const amtEl = root.querySelector('#f-amount');
    if (amtEl && !f.err) setTimeout(() => amtEl.focus(), 50);
    root.querySelectorAll('#mtypes button').forEach(b => b.onclick = () => { f.mtype = b.dataset.mtype; f.err = ''; f.okMsg = ''; rerender(); });
    root.querySelectorAll('#f-account button').forEach(b => b.onclick = () => { f.accountId = b.dataset.acc; f.err = ''; rerender(); });
    root.querySelectorAll('#f-dir button').forEach(b => b.onclick = () => { f.dir = b.dataset.dir; rerender(); });
    root.querySelectorAll('#f-owner button').forEach(b => b.onclick = () => { f.owner = b.dataset.owner; rerender(); });
    root.querySelectorAll('#f-partner button').forEach(b => b.onclick = () => { f.partnerId = b.dataset.partner; rerender(); });
    root.querySelectorAll('#f-toacc button').forEach(b => b.onclick = () => { f.toAccount = b.dataset.toacc; rerender(); });
    root.querySelectorAll('#f-fromp button').forEach(b => b.onclick = () => { f.fromPartner = b.dataset.fromp; rerender(); });
    root.querySelectorAll('#f-top button').forEach(b => b.onclick = () => { f.toPartner = b.dataset.top; rerender(); });
    root.querySelectorAll('#f-convdir button').forEach(b => b.onclick = () => { f.convDir = b.dataset.convdir; rerender(); });
    root.querySelectorAll('#numpad button').forEach(b => b.onclick = () => {
      const k = b.dataset.np;
      f.amount = k === 'back' ? String(f.amount).slice(0, -1) : String(f.amount) + k;
      if (f.amount.length > 12) f.amount = f.amount.slice(0, 12);
      const inp = root.querySelector('#f-amount'); if (inp) inp.value = f.amount;
      const pv = root.querySelector('#preview'); if (pv) pv.innerHTML = V.preview();
    });
    const amtInp = root.querySelector('#f-amount');
    if (amtInp) amtInp.oninput = () => { f.amount = amtInp.value.replace(/[^0-9.]/g, ''); const pv = root.querySelector('#preview'); if (pv) pv.innerHTML = V.preview(); };
    const bind = (id, key, rerend) => { const el = root.querySelector(id); if (el) el.oninput = () => { f[key] = el.value; V.pendingSaveMsg = ''; if (rerend) rerender(); else { const pv = root.querySelector('#preview'); if (pv) pv.innerHTML = V.preview(); } }; };
    bind('#f-category', 'category'); bind('#f-ref', 'refNo'); bind('#f-comment', 'comment');
    bind('#f-reason', 'reason');
    const dt = root.querySelector('#f-date'); if (dt) dt.onchange = () => { f.date = dt.value; };
    root.querySelectorAll('[data-action="toggle-details"]').forEach(b => b.onclick = () => {
      const d = root.querySelector('#details'); d.classList.toggle('hidden');
      root.querySelector('#det-arrow').textContent = d.classList.contains('hidden') ? '▾' : '▴';
    });
    root.querySelectorAll('[data-action="save-entry"]').forEach(b => b.onclick = () => V.saveEntry());
  },
  /* تحذير التكرار الذكي: نفس الشريك + المبلغ + اليوم، أو رقم مرجع مكرر */
  dupWarning(f, amt) {
    const day = f.date;
    const list = Store.txns.filter(t => t.kind === 'entry' && !this.isVoided(t.id));
    if (f.mtype === 'entry' && f.owner === 't' && f.partnerId) {
      const same = list.find(t => t.partnerId === f.partnerId && t.amount === amt && (t.date || '').slice(0, 10) === day);
      if (same) return 'نفس المبلغ لنفس الشريك سُجّل اليوم — متابعة؟';
    }
    if (f.refNo && f.refNo.trim()) {
      const rep = list.find(t => t.refNo && t.refNo.trim() === f.refNo.trim());
      if (rep) return 'رقم المرجع ' + f.refNo.trim() + ' مكرر — متابعة؟';
    }
    return '';
  },
  /* تحذير مبلغ غير معتاد: أعلى من 3 أضعاف أكبر قيد سابق لهذا الشريك */
  abnormalWarning(f, amt) {
    if (f.mtype !== 'entry' || f.owner !== 't' || !f.partnerId) return '';
    const hist = Store.txns.filter(t => t.kind === 'entry' && t.partnerId === f.partnerId && !this.isVoided(t.id)).map(t => t.amount);
    if (hist.length < 3) return '';
    const mx = Math.max.apply(null, hist);
    if (amt > mx * 3) return 'المبلغ أكبر من المعتاد لهذا الشريك (' + Store.fmt(mx) + ') — متابعة؟';
    return '';
  },
  isVoided(id) { return Store.txns.some(t => (t.kind === 'void' || t.kind === 'reversal') && t.of === id); },

  async saveEntry() {
    const f = this.ef, S = Store;
    const amt = parseFloat(String(f.amount).replace(/,/g, ''));
    f.err = ''; f.okMsg = '';
    try {
      if (!amt || amt <= 0) throw new Error('أدخل المبلغ أولاً');
      const dateISO = (f.date || new Date().toISOString().slice(0, 10)) + 'T12:00:00.000Z';
      const base = { amount: amt, date: dateISO, comment: f.comment };
      const make = (seq) => {
        const b = Object.assign({}, base, { seq });
        if (f.mtype === 'entry') return MODEL.buildEntry(Object.assign(b, { accountId: f.accountId, owner: f.owner, dir: f.dir, partnerId: f.partnerId, category: f.category, refNo: f.refNo }), S.accounts, S.partners);
        if (f.mtype === 'acct') return MODEL.buildAcctTransfer(Object.assign(b, { from: f.accountId, to: f.toAccount, owner: f.owner }), S.accounts, S.bal);
        if (f.mtype === 'partner') return MODEL.buildPartnerTransfer(Object.assign(b, { accountId: f.accountId, fromPartner: f.fromPartner, toPartner: f.toPartner }), S.accounts, S.partners);
        return MODEL.buildConversion(Object.assign(b, { accountId: f.accountId, dir: f.convDir, reason: f.reason }), S.accounts, S.bal);
      };
      /* التحقق أولاً */
      make(S.nextSeq());
      if (!f._dupOk) {
        const dw = this.dupWarning(f, amt);
        if (dw) { f._dupOk = true; f.err = ''; f.okMsg = ''; this.pendingSaveMsg = dw; App.render(); return; }
      }
      if (!f._abnOk) {
        const aw = this.abnormalWarning(f, amt);
        if (aw) { f._abnOk = true; this.pendingSaveMsg = aw; App.render(); return; }
      }
      if (!f._lockOk && S.meta.lockedUntil && (f.date || '') <= S.meta.lockedUntil) {
        f._lockOk = true;
        this.pendingSaveMsg = { title: 'فترة مقفلة', body: 'تاريخ القيد في يوم مقفل (' + S.meta.lockedUntil + ' أو قبله). الأفضل تقيّد في يوم مفتوح — اضغط حفظ مرة ثانية للمتابعة.', kind: 'warn' };
        App.render(); return;
      }
      if (f.editOf) {
        await S.editTxn(f.editOf, { make, _editReason: f._editReason || '' });
        App.toast('✏️ تم التعديل (الأصل محفوظ في السجل)');
      } else {
        const saved = await S.addTxn(make(S.nextSeq()));
        if (f.pendingOf) { await S.completePending(f.pendingOf, saved.id); App.toast('✅ اكتملت العملية المعلّقة'); }
        else App.toast('✅ تم حفظ القيد');
      }
      /* قيم لاصقة: تبقى للقيد التالي */
      S.meta.lastEntry = { dir: f.dir, accountId: f.accountId, owner: f.owner, partnerId: f.partnerId, category: f.category };
      S.saveMeta();
      this.ef = null;
      App.render();
    } catch (e) { f.err = e.message; App.render(); }
  },
  startEdit(id) {
    const t = Store.txns.find(x => x.id === id);
    if (!t || t.kind !== 'entry') { App.toast('التعديل متاح للقيود العادية فقط'); return; }
    this.ef = {
      mtype: 'entry', dir: t.dir, accountId: t.accountId, owner: t.owner, partnerId: t.partnerId || '',
      toAccount: '', fromPartner: '', toPartner: '', convDir: 't2p',
      amount: String(t.amount), category: t.category || '', refNo: t.refNo || '', comment: t.comment || '',
      reason: '', date: (t.date || '').slice(0, 10), err: '', okMsg: '', editOf: id, _editReason: ''
    };
    App.go('entry');
  },

  /* ============ السجل ============ */
  ledger() {
    const S = Store, f = this.lf, cur = S.meta.currency;
    const kindName = { entry: 'قيد', acct: 'بين حساباتي', partner: 'بين الشركاء', conv: 'خزينة↔شخصي', void: 'إلغاء', reversal: 'عكس تعديل' };
    let h = `<div class="filters">
      <select id="lf-account"><option value="all">كل الحسابات</option>${S.accounts.map(a => `<option value="${a.id}" ${f.account === a.id ? 'selected' : ''}>${V.esc(a.name)}</option>`).join('')}</select>
      <select id="lf-kind"><option value="all">كل الأنواع</option>${Object.keys(kindName).map(k => `<option value="${k}" ${f.kind === k ? 'selected' : ''}>${kindName[k]}</option>`).join('')}</select>
      <select id="lf-partner"><option value="all">كل الشركاء</option>${S.partners.map(p => `<option value="${p.id}" ${f.partner === p.id ? 'selected' : ''}>${V.esc(p.name)}</option>`).join('')}</select>
      <input id="lf-q" placeholder="بحث…" value="${V.esc(f.q)}" style="width:130px;flex-shrink:0">
    </div>`;
    const list = S.filteredTxns(f);
    if (!list.length) return h + '<div class="empty"><div class="big">📒</div><p>لا توجد قيود مطابقة.</p></div>';
    let lastDay = '';
    h += `<p class="small muted" style="margin-bottom:8px">${list.length} قيد</p>`;
    list.slice(0, 300).forEach(t => {
      const day = (t.date || '').slice(0, 10);
      if (day !== lastDay) { lastDay = day; h += `<div class="day-h">${day}</div>`; }
      let badge, title, amountCls = 'num', amountSign = '', amount = t.amount;
      if (t.kind === 'entry') {
        const isIn = t.dir === 'in';
        badge = `<span class="pill ${isIn ? 'pill-green' : 'pill-red'}">${isIn ? 'وارد' : 'صرف'}</span>`;
        title = (t.owner === 't' ? '🏦 ' + V.esc(S.partnerName(t.partnerId)) : '👤 شخصي') + (t.category ? ' · ' + V.esc(t.category) : '');
        amountSign = isIn ? '+' : '−'; amountCls += isIn ? ' green' : ' red';
      } else if (t.kind === 'acct') {
        badge = '<span class="pill pill-blue">بين حساباتي</span>';
        title = V.esc(S.accName(t.from)) + ' ← ' + V.esc(S.accName(t.to)) + (t.owner === 'p' ? ' (شخصي)' : ' (خزينة)');
        amountCls += ' blue';
      } else if (t.kind === 'partner') {
        badge = '<span class="pill pill-violet">بين الشركاء</span>';
        title = V.esc(S.partnerName(t.fromPartner)) + ' ← ' + V.esc(S.partnerName(t.toPartner));
        amountCls += ' violet';
      } else {
        badge = '<span class="pill pill-amber">خزينة↔شخصي</span>';
        title = (t.dir === 't2p' ? 'إخراج من الخزينة' : 'تمويل الخزينة') + (t.reason ? ' · ' + V.esc(t.reason) : '');
        amountCls += ' amber';
      }
      if (t.kind === 'void' || t.kind === 'reversal') {
        h += `<div class="tx-card" style="opacity:.75;border-style:dashed">
          <div class="tx-top"><span class="pill pill-gray">${t.kind === 'void' ? 'إلغاء' : 'عكس تعديل'}</span>
            <span class="small muted">${V.esc(t.comment || '')}${t.reason ? ' — السبب: ' + V.esc(t.reason) : ''}</span>
            <span class="tx-amount num muted">${S.fmt(t.amount)}</span></div>
          <div class="tx-meta"><span>🕒 ${V.esc((t.createdAt || '').slice(0, 16).replace('T', ' '))}</span></div>
        </div>`;
        return;
      }
      const wasVoided = V.isVoided(t.id);
      const accLabel = t.kind === 'acct' ? '' : V.esc(S.accName(t.accountId));
      h += `<div class="tx-card" ${wasVoided ? 'style="opacity:.55;text-decoration:line-through"' : ''}>
        <div class="tx-top">${badge}<span class="small" style="font-weight:700">${title}</span>
          <span class="tx-amount ${amountCls}">${amountSign} ${S.fmt(amount)}</span></div>
        <div class="tx-meta">${accLabel ? `<span>🏦 ${accLabel}</span>` : ''}
          ${t.refNo ? `<span>🔢 ${V.esc(t.refNo)}</span>` : ''}
          ${t.comment ? `<span>💬 ${V.esc(t.comment)}</span>` : ''}
          ${!wasVoided && t.kind === 'entry' ? `<button class="small" style="color:var(--blue)" data-edit="${t.id}">تعديل</button>` : ''}
          ${!wasVoided ? `<button class="small" style="color:var(--red);${t.kind === 'entry' ? '' : 'margin-right:auto'}" data-del="${t.id}">إلغاء</button>` : '<span class="small muted" style="margin-right:auto">ملغي</span>'}</div>
      </div>`;
    });
    if (list.length > 300) h += `<p class="small muted" style="text-align:center">تظهر أحدث 300 قيد من ${list.length} — استخدم الفلاتر</p>`;
    return h;
  },
  bindLedger(root) {
    const f = this.lf;
    const s = id => root.querySelector(id);
    s('#lf-account').onchange = e => { f.account = e.target.value; App.render(); };
    s('#lf-kind').onchange = e => { f.kind = e.target.value; App.render(); };
    s('#lf-partner').onchange = e => { f.partner = e.target.value; App.render(); };
    s('#lf-q').oninput = e => { f.q = e.target.value; App.render(); };
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const reason = prompt('سبب الإلغاء (يُسجّل في سجل التدقيق):', '');
      if (reason === null) return;
      await Store.deleteTxn(b.dataset.del, reason); App.toast('🚫 أُلغي القيد (يبقى أثره في السجل)'); App.render();
    });
    root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => V.startEdit(b.dataset.edit));
  },

  /* ============ لوحة المعلومات ============ */
  dash() {
    return `<div class="chart-box"><h3>حصص الشركاء من الخزينة</h3><div class="chart-wrap"><canvas id="ch-partners"></canvas></div></div>
    <div class="chart-box"><h3>الخزينة مقابل الفعلي لكل حساب</h3><div class="chart-wrap"><canvas id="ch-accounts"></canvas></div></div>
    <div class="chart-box"><h3>الوارد والصرف الشهري (آخر 6 أشهر)</h3><div class="chart-wrap"><canvas id="ch-monthly"></canvas></div></div>`;
  },
  drawDash() {
    const S = Store;
    Object.values(this.charts).forEach(c => { try { c.destroy(); } catch (e) {} });
    this.charts = {};
    const dark = S.meta.darkMode;
    const gridC = dark ? 'rgba(147,164,195,.15)' : 'rgba(91,107,138,.15)';
    const txtC = dark ? '#93a4c3' : '#5b6b8a';
    const pc1 = document.getElementById('ch-partners');
    if (pc1) {
      const pal = ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa', '#f87171', '#f472b6'];
      this.charts.p = new Chart(pc1, { type: 'doughnut', data: {
        labels: S.partners.map(p => p.name),
        datasets: [{ data: S.partners.map(p => Math.max(0, S.bal.partners[p.id].global)), backgroundColor: pal, borderWidth: 0 }]
      }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'left', labels: { color: txtC, font: { family: 'Tajawal' } } } } } });
    }
    const pc2 = document.getElementById('ch-accounts');
    if (pc2) {
      const accs = S.accounts.filter(a => !a.archived);
      this.charts.a = new Chart(pc2, { type: 'bar', data: {
        labels: accs.map(a => a.name),
        datasets: [
          { label: 'الخزينة', data: accs.map(a => S.bal.accounts[a.id].treasury), backgroundColor: '#34d399', borderRadius: 6 },
          { label: 'الفعلي', data: accs.map(a => S.bal.accounts[a.id].actual || 0), backgroundColor: '#60a5fa', borderRadius: 6 }
        ]
      }, options: { maintainAspectRatio: false, scales: { x: { ticks: { color: txtC, font: { family: 'Tajawal' } }, grid: { color: gridC } }, y: { ticks: { color: txtC }, grid: { color: gridC } } }, plugins: { legend: { labels: { color: txtC, font: { family: 'Tajawal' } } } } } });
    }
    const pc3 = document.getElementById('ch-monthly');
    if (pc3) {
      const months = {}, now = new Date();
      for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months[d.toISOString().slice(0, 7)] = { in: 0, out: 0 }; }
      S.txns.forEach(t => {
        const m = (t.date || '').slice(0, 7); if (!months[m]) return;
        if (t.kind === 'entry' && t.owner === 't') { if (t.dir === 'in') months[m].in += t.amount; else months[m].out += t.amount; }
      });
      const keys = Object.keys(months);
      this.charts.m = new Chart(pc3, { type: 'bar', data: {
        labels: keys.map(k => { const [y, m] = k.split('-'); return m + '/' + y.slice(2); }),
        datasets: [
          { label: 'وارد', data: keys.map(k => months[k].in), backgroundColor: '#34d399', borderRadius: 6 },
          { label: 'صرف', data: keys.map(k => months[k].out), backgroundColor: '#f87171', borderRadius: 6 }
        ]
      }, options: { maintainAspectRatio: false, scales: { x: { ticks: { color: txtC, font: { family: 'Tajawal' } }, grid: { color: gridC } }, y: { ticks: { color: txtC }, grid: { color: gridC } } }, plugins: { legend: { labels: { color: txtC, font: { family: 'Tajawal' } } } } } });
    }
  },

  /* ============ الإعدادات ============ */
  settings() {
    const S = Store;
    const v1 = S.detectV1();
    let h = `<div class="card"><h3 style="font-size:14px;font-weight:800;margin-bottom:8px">المظهر والأمان</h3>
      <div class="set-row"><span>الوضع الداكن</span><label class="switch"><input type="checkbox" id="set-dark" ${S.meta.darkMode ? 'checked' : ''}><span class="slider"></span></label></div>
      <div class="set-row"><span>قفل التطبيق برمز PIN</span><label class="switch"><input type="checkbox" id="set-pin" ${S.meta.pinEnabled ? 'checked' : ''}><span class="slider"></span></label></div>
      <p class="small muted">PIN قفل شاشة لهذه الجلسة فقط — يُطلب مرة عند فتح التطبيق. هو مش تشفير: بياناتك تبقى مقروءة على الجهاز نفسه.</p>
      <div class="set-row"><span>العملة</span><input id="set-cur" value="${V.esc(S.meta.currency)}" style="width:90px;padding:6px 10px;text-align:center"></div>
    </div>`;
    h += `<div class="card"><h3 style="font-size:14px;font-weight:800;margin-bottom:8px">البيانات</h3>
      ${v1 ? `<div class="okbox" style="border-style:dashed">وجدنا بيانات النسخة الحالية على هذا الجهاز (${(v1.transactions || []).length} قيد، ${(v1.groups || []).length} شركاء)
        <button class="btn btn-green" data-action="import-v1" style="margin-top:8px">استيرادها كحساب بنكك</button></div>` : ''}
      <div class="set-row"><span>تقرير واتساب</span><button class="btn btn-gray" style="width:auto;padding:8px 16px;min-height:40px" data-action="whatsapp">إرسال</button></div>
      <div class="set-row"><span>تصدير Excel</span><button class="btn btn-gray" style="width:auto;padding:8px 16px;min-height:40px" data-action="xlsx">تنزيل</button></div>
      <div class="set-row"><span>نسخة احتياطية JSON</span><button class="btn btn-gray" style="width:auto;padding:8px 16px;min-height:40px" data-action="backup">تنزيل</button></div>
      <div class="set-row"><span>استعادة من ملف (JSON نسخة v2 أو دفتر قديم)</span>
        <label class="btn btn-gray" style="width:auto;padding:8px 16px;min-height:40px;margin:0">اختيار ملف<input type="file" id="restore-file" accept=".json,application/json" class="hidden"></label></div>
    </div>`;
    const sc = SyncModule.cfg();
    h += `<div class="card"><h3 style="font-size:14px;font-weight:800;margin-bottom:8px">☁️ المزامنة بين جهازين</h3>
      <p class="small muted" style="margin-bottom:8px">${V.esc(SyncModule.statusLine())}</p>
      ${sc.enabled ? `
      <div class="set-row"><span>مفتاح المزامنة</span><button class="btn btn-gray" style="width:auto;padding:8px 14px;min-height:38px" data-action="sync-show-key">عرض/نسخ</button></div>
      <div id="sync-key-box" class="hidden" style="margin-bottom:8px"></div>
      <div class="set-row"><span>مزامنة الآن</span><button class="btn btn-green" style="width:auto;padding:8px 16px;min-height:38px" data-action="sync-now">زامن</button></div>
      <div class="set-row"><span>إيقاف المزامنة على هذا الجهاز</span><button class="btn btn-gray" style="width:auto;padding:8px 14px;min-height:38px" data-action="sync-disable">إيقاف</button></div>`
      : `
      <p class="small">جهازك الحالي يعمل لوحده. عشان تزامن مع جهاز ثاني (موبايل + كمبيوتر مثلاً): فعّل المزامنة هنا، وبعدين أدخل نفس المفتاح في الجهاز الثاني.</p>
      <button class="btn btn-green" data-action="sync-enable" style="margin-top:8px">تفعيل المزامنة (مفتاح جديد)</button>
      <div class="field" style="margin-top:10px"><label>عندك مفتاح من جهاز آخر؟ أدخله هنا</label><input id="sync-link-key" placeholder="مفتاح المزامنة"></div>
      <button class="btn btn-gray" data-action="sync-link">ربط بالمفتاح</button>`}
      <p class="small muted" style="margin-top:8px">⚠️ المفتاح هو وسيلة الوصول الوحيدة: فقدانه يعني فقدان النسخة السحابية وما تقدر تسترجعها. أي شخص مع المفتاح يشوف بياناتك. المزامنة تغطي قيود الدفتر فقط — صندوق الالتقاط محلي في كل جهاز.</p>
    </div>`;
    const audit = S.txns.filter(t => t.kind === 'void' || t.kind === 'reversal').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 20);
    h += `<div class="card"><h3 style="font-size:14px;font-weight:800;margin-bottom:8px">سجل التدقيق (الإلغاءات والتعديلات)</h3>
      ${audit.length ? audit.map(t => `<div class="set-row"><div class="small">
        <b>${t.kind === 'void' ? '🚫 إلغاء' : '↩️ عكس تعديل'}</b> ${V.esc(t.comment || '')}<br>
        <span class="muted">${V.esc((t.createdAt || '').slice(0, 16).replace('T', ' '))} · ${V.esc(t.enteredBy || '')}${t.reason ? ' · السبب: ' + V.esc(t.reason) : ''}</span></div></div>`).join('')
      : '<p class="small muted">لا إلغاءات أو تعديلات بعد — كل تغيير مستقبلي يظهر هنا.</p>'}
    </div>`;
    h += `<div class="card"><div class="row"><h3 style="font-size:14px;font-weight:800">الحسابات</h3>
      <button class="btn btn-gray" style="width:auto;padding:6px 14px;min-height:38px" data-action="add-account">+ حساب</button></div>
      <div id="accounts-list" style="margin-top:8px">${S.accounts.map(a => `
        <div class="set-row"><div><b>${V.esc(a.name)}</b> <span class="small muted">${V.esc(a.bank || '')} · ${a.kind === 'mixed' ? 'مشترك' : a.kind === 'treasury' ? 'خزينة' : 'شخصي'}</span></div>
        <button class="small" style="color:var(--amber)" data-action="edit-actual" data-id="${a.id}">تحديث الفعلي</button></div>`).join('')}</div>
      <div id="account-form"></div></div>`;
    h += `<div class="card"><div class="row"><h3 style="font-size:14px;font-weight:800">الشركاء</h3>
      <button class="btn btn-gray" style="width:auto;padding:6px 14px;min-height:38px" data-action="add-partner">+ شريك</button></div>
      <div id="partners-list" style="margin-top:8px">${S.partners.map(p => `
        <div class="set-row"><div><b>${V.esc(p.name)}</b> <span class="small muted">حد التنبيه: <span class="num">${S.fmt(p.minAlert)}</span></span></div>
        <button class="small" style="color:var(--blue)" data-edit-partner="${p.id}">تعديل</button></div>`).join('')}</div>
      <div id="partner-form"></div></div>`;
    h += `<div class="card"><h3 style="font-size:14px;font-weight:800;margin-bottom:8px">الفئات</h3>
      <div class="field"><label>فئات الصرف (افصل بفاصلة ،)</label><input id="set-cat-out" value="${V.esc(((S.meta.categories && S.meta.categories.out) || []).join('،'))}"></div>
      <div class="field"><label>فئات الوارد</label><input id="set-cat-in" value="${V.esc(((S.meta.categories && S.meta.categories.in) || []).join('،'))}"></div>
      <button class="btn btn-gray" data-action="save-cats">حفظ الفئات</button></div>`;
    h += `<p class="small muted" style="text-align:center;margin-top:8px">خزينة الشركاء v2.0 · يعمل دون إنترنت · البيانات على جهازك فقط</p>`;
    return h;
  },
  bindSettings(root) {
    const S = Store;
    const s = id => root.querySelector(id);
    s('#set-dark').onchange = e => { S.meta.darkMode = e.target.checked; S.saveMeta(); App.applyTheme(); };
    s('#set-cur').onchange = e => { S.meta.currency = e.target.value || 'ج.س'; S.saveMeta(); App.toast('تم الحفظ'); };
    s('#set-pin').onchange = e => {
      if (e.target.checked) { e.target.checked = false; this.pinSetup(); }
      else this.pinDisable();
    };
    s('#restore-file').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      if (!confirm('الاستعادة تستبدل كل البيانات الحالية. متأكد؟')) { e.target.value = ''; return; }
      try {
        const r = await S.restore(file);
        App.toast(r.v1 ? '✅ تم استيراد الدفتر القديم' : '✅ تمت الاستعادة');
        V.ef = null; App.render();
      } catch (err) { alert('فشلت الاستعادة: ' + err.message); }
      e.target.value = '';
    };
    s('[data-action="save-cats"]').onclick = () => {
      const split = v => v.split(/[،,]/).map(x => x.trim()).filter(Boolean);
      S.meta.categories = { out: split(s('#set-cat-out').value), in: split(s('#set-cat-in').value) };
      S.saveMeta(); App.toast('✅ حُفظت الفئات');
    };
    const syncEnable = root.querySelector('[data-action="sync-enable"]');
    if (syncEnable) syncEnable.onclick = async () => {
      const key = await SyncModule.enableNew();
      App.toast('✅ فُعّلت المزامنة'); App.render();
      setTimeout(() => {
        const box = document.querySelector('#sync-key-box');
        if (box) { box.classList.remove('hidden');
          box.innerHTML = '<div class="okbox"><b>احفظ مفتاحك الآن:</b><br><code class="num" style="font-size:13px;word-break:break-all">' + V.esc(key) + '</code><br><button class="btn btn-gray" style="width:auto;padding:6px 14px;min-height:36px;margin-top:6px" data-action="sync-copy">نسخ المفتاح</button></div>';
          const cp = document.querySelector('[data-action="sync-copy"]');
          if (cp) cp.onclick = () => { navigator.clipboard.writeText(key); App.toast('تم النسخ'); };
        }
      }, 60);
    };
    const syncLink = root.querySelector('[data-action="sync-link"]');
    if (syncLink) syncLink.onclick = async () => {
      const k = (s('#sync-link-key').value || '').trim();
      if (k.length < 16) { alert('المفتاح قصير أو غير صحيح'); return; }
      if (!confirm('الربط يسحب قيود الجهاز الآخر لهذا الجهاز ويدمجها بالمعرّف. متابعة؟')) return;
      const ok = await SyncModule.linkExisting(k);
      App.toast(ok ? '✅ تم الربط والمزامنة' : '⚠️ تم الربط، لكن تعذّرت المزامنة الآن');
      App.render();
    };
    const syncShow = root.querySelector('[data-action="sync-show-key"]');
    if (syncShow) syncShow.onclick = () => {
      const box = document.querySelector('#sync-key-box');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        const key = SyncModule.cfg().key;
        box.innerHTML = '<div class="okbox"><code class="num" style="font-size:13px;word-break:break-all">' + V.esc(key) + '</code><br><button class="btn btn-gray" style="width:auto;padding:6px 14px;min-height:36px;margin-top:6px" data-action="sync-copy">نسخ المفتاح</button></div>';
        box.querySelector('[data-action="sync-copy"]').onclick = () => { navigator.clipboard.writeText(key); App.toast('تم النسخ'); };
      }
    };
    const syncNowBtn = root.querySelector('[data-action="sync-now"]');
    if (syncNowBtn) syncNowBtn.onclick = async () => {
      App.toast('جاري المزامنة…');
      const ok = await SyncModule.syncNow();
      App.toast(ok ? '✅ تمت المزامنة' : '⚠️ تعذّرت المزامنة — ' + (SyncModule._lastError || ''));
      App.render();
    };
    const syncDisable = root.querySelector('[data-action="sync-disable"]');
    if (syncDisable) syncDisable.onclick = async () => {
      if (!confirm('إيقاف المزامنة على هذا الجهاز؟ بياناتك المحلية تبقى كما هي.')) return;
      await SyncModule.disable(); App.toast('أُوقفت المزامنة'); App.render();
    };
    root.querySelector('[data-action="add-account"]').onclick = () => this.accountForm();
    root.querySelector('[data-action="add-partner"]').onclick = () => this.partnerForm();
    root.querySelectorAll('[data-edit-partner]').forEach(b => b.onclick = () => this.partnerForm(b.dataset.editPartner));
  },
  accountForm() {
    const S = Store;
    const box = document.querySelector('#account-form'); if (!box) return;
    box.innerHTML = `<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:12px">
      <div class="field"><label>اسم الحساب <span class="req">*</span></label><input id="na-name" placeholder="مثال: حساب بنكك المشترك"></div>
      <div class="field"><label>البنك / الجهة</label><input id="na-bank" placeholder="بنكك، كاش، بنك الخرطوم…"></div>
      <div class="field"><label>النوع</label><select id="na-kind">
        <option value="mixed">مشترك (خزينة + شخصي)</option><option value="treasury">خزينة فقط</option><option value="personal">شخصي فقط</option></select></div>
      <div class="field"><label>تاريخ بداية واضح للحصة الافتتاحية</label><input id="na-date" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="field"><label>الرصيد الفعلي الحالي في البنك (اختياري)</label><input id="na-actual" inputmode="decimal" placeholder="0"></div>
      <p class="small muted" style="margin-bottom:8px">حصة الخزينة الافتتاحية لكل شريك في هذا الحساب (اختياري):</p>
      ${S.partners.map(p => `<div class="field"><label>${V.esc(p.name)}</label><input class="na-split" data-pid="${p.id}" inputmode="decimal" placeholder="0"></div>`).join('')}
      <div class="field"><label>شخصي افتتاحي (اختياري)</label><input id="na-openp" inputmode="decimal" placeholder="0"></div>
      <button class="btn btn-green" id="na-save">إضافة الحساب</button></div>`;
    box.querySelector('#na-save').onclick = async () => {
      const name = box.querySelector('#na-name').value.trim();
      if (!name) { alert('اسم الحساب مطلوب'); return; }
      const openSplit = {};
      box.querySelectorAll('.na-split').forEach(i => { const v = parseFloat(i.value); if (v) openSplit[i.dataset.pid] = v; });
      const actual = box.querySelector('#na-actual').value;
      await S.addAccount({
        id: 'acc_' + Date.now().toString(36), name, bank: box.querySelector('#na-bank').value.trim(),
        kind: box.querySelector('#na-kind').value, openingDate: box.querySelector('#na-date').value,
        openT: 0, openP: parseFloat(box.querySelector('#na-openp').value) || 0, openSplit,
        actual: actual === '' ? '' : parseFloat(actual) || 0, actualAt: actual === '' ? null : new Date().toISOString()
      });
      App.toast('✅ أُضيف الحساب'); App.render();
    };
  },
  partnerForm(editId) {
    const S = Store;
    const box = document.querySelector('#partner-form'); if (!box) return;
    const p = editId ? S.partners.find(x => x.id === editId) : null;
    box.innerHTML = `<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:12px">
      <div class="field"><label>اسم الشريك <span class="req">*</span></label><input id="np-name" value="${p ? V.esc(p.name) : ''}"></div>
      <div class="field"><label>حد التنبيه الأدنى (${S.meta.currency})</label><input id="np-min" inputmode="decimal" value="${p ? p.minAlert : 50000}"></div>
      <button class="btn btn-green" id="np-save">${p ? 'حفظ' : 'إضافة الشريك'}</button></div>`;
    box.querySelector('#np-save').onclick = async () => {
      const name = box.querySelector('#np-name').value.trim();
      if (!name) { alert('اسم الشريك مطلوب'); return; }
      const minAlert = parseFloat(box.querySelector('#np-min').value) || 0;
      if (p) { p.name = name; p.minAlert = minAlert; await S.updatePartner(p); }
      else await S.addPartner({ id: 'p_' + Date.now().toString(36), name, minAlert });
      App.toast('✅ تم'); App.render();
    };
  },
  editActual(accId) {
    const S = Store;
    const a = S.accounts.find(x => x.id === accId); if (!a) return;
    const cur = a.actual === '' || a.actual == null ? '' : a.actual;
    const v = prompt('الرصيد الفعلي الحالي في «' + a.name + '» (من تطبيق البنك):', cur);
    if (v === null) return;
    a.actual = v.trim() === '' ? '' : parseFloat(v) || 0;
    a.actualAt = v.trim() === '' ? null : new Date().toISOString();
    const x = S.bal.accounts[a.id];
    const diff = (a.actual === '' || x == null) ? 0 : a.actual - x.treasury - x.personal;
    if (Math.abs(diff) > 0.001) {
      const note = prompt('الفرق عن الدفتر: ' + S.fmt(diff) + ' ' + S.meta.currency + ' — فسّره (اختياري):', a.reconNote || '');
      if (note !== null) a.reconNote = note.trim();
    } else if (a.reconNote) { a.reconNote = ''; }
    S.updateAccount(a).then(() => { App.toast('✅ حُدّث الفعلي'); App.render(); });
  },

  /* ============ PIN ============ */
  hashPin(pin) { let h = 5381; for (const c of String(pin)) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return 'h' + h.toString(36); },
  pinSetup() {
    const step1 = prompt('اختر رمز PIN من 4 أرقام:');
    if (!step1) { App.render(); return; }
    if (!/^\d{4}$/.test(step1)) { alert('الرمز يجب أن يكون 4 أرقام'); App.render(); return; }
    const step2 = prompt('أعد إدخال الرمز للتأكيد:');
    if (step1 !== step2) { alert('الرمزان غير متطابقين'); App.render(); return; }
    Store.meta.pinEnabled = true; Store.meta.pinHash = this.hashPin(step1);
    Store.saveMeta().then(() => { App.toast('🔒 فُعّل القفل'); App.render(); });
  },
  pinDisable() {
    const v = prompt('أدخل الرمز الحالي لإيقاف القفل:');
    if (v === null) { App.render(); return; }
    if (this.hashPin(v) !== Store.meta.pinHash) { alert('رمز غير صحيح'); App.render(); return; }
    Store.meta.pinEnabled = false; Store.meta.pinHash = '';
    Store.saveMeta().then(() => { App.toast('🔓 أُوقف القفل'); App.render(); });
  },
  showLock() {
    const lock = document.getElementById('lock');
    lock.classList.remove('hidden');
    let entered = '';
    const dots = lock.querySelectorAll('.dot');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('fill', i < entered.length));
    lock.querySelectorAll('.pad button').forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      if (k === 'back') entered = entered.slice(0, -1);
      else if (entered.length < 4) entered += k;
      paint();
      if (entered.length === 4) {
        if (this.hashPin(entered) === Store.meta.pinHash) { lock.classList.add('hidden'); entered = ''; paint(); }
        else { entered = ''; paint(); dots.forEach(d => d.classList.remove('fill')); lock.querySelector('.lock-title').textContent = 'رمز غير صحيح — حاول مجدداً'; }
      }
    });
  },

  bindCommon(root) {
    root.querySelectorAll('[data-action="close-day"]').forEach(b => b.onclick = async () => {
      const snap = await Store.closeDay();
      const bad = snap.accounts.filter(ac => ac.diff);
      App.toast(bad.length ? ('🌙 أُقفل اليوم — ' + bad.length + ' حساب فيه فرق غير مفسّر') : '🌙 أُقفل اليوم — كل الأرصدة مطابقة');
      App.render();
    });
    root.querySelectorAll('[data-action="quick-capture"]').forEach(b => b.onclick = async () => {
      const f = V.ef, S = Store;
      const amt = parseFloat(String(f.amount).replace(/,/g, ''));
      if (!amt || amt <= 0) { f.err = 'أدخل المبلغ أولاً'; App.render(); return; }
      if (!f.partnerId) { f.err = 'اختر الشريك'; App.render(); return; }
      await S.addPending({ amount: amt, partnerId: f.partnerId, accountId: f.accountId, dir: f.dir });
      App.toast('📥 سُجّلت معلّقة — أكمّلها من الرئيسية');
      V.ef = null; App.go('home');
    });
    root.querySelectorAll('[data-complete-pending]').forEach(b => b.onclick = () => {
      const p = Store.pending.find(x => x.id === b.dataset.completePending); if (!p) return;
      V.ef = {
        mtype: 'entry', dir: p.dir || 'out', accountId: p.accountId || (Store.accounts[0] ? Store.accounts[0].id : ''),
        owner: 't', partnerId: p.partnerId || '', toAccount: '', fromPartner: '', toPartner: '', convDir: 't2p',
        amount: String(p.amount), category: '', refNo: '', comment: '', reason: '',
        date: new Date().toISOString().slice(0, 10), err: '', okMsg: '', editOf: null, pendingOf: p.id
      };
      App.go('entry');
    });
    root.querySelectorAll('[data-cancel-pending]').forEach(b => b.onclick = async () => {
      const reason = prompt('سبب إلغاء العملية المعلّقة (يُسجّل):', '');
      if (reason === null) return;
      await Store.cancelPending(b.dataset.cancelPending, reason);
      App.toast('🚫 أُلغيت المعلّقة (مسجّلة)'); App.render();
    });
    root.querySelectorAll('[data-action="whatsapp"]').forEach(b => b.onclick = () => Store.openWhatsApp());
    root.querySelectorAll('[data-action="xlsx"]').forEach(b => b.onclick = () => Store.exportXlsx());
    root.querySelectorAll('[data-action="backup"]').forEach(b => b.onclick = () => Store.backup());
    root.querySelectorAll('[data-action="edit-actual"]').forEach(b => b.onclick = () => V.editActual(b.dataset.id));
    root.querySelectorAll('[data-action="goto-settings"]').forEach(b => b.onclick = () => { App.go('settings'); setTimeout(() => V.accountForm(), 50); });
    root.querySelectorAll('[data-action="import-v1"]').forEach(b => b.onclick = async () => {
      const v1 = Store.detectV1(); if (!v1) { alert('لم نعد نجد بيانات النسخة الحالية'); return; }
      if (!confirm('استيراد دفتر النسخة الحالية كحساب بنكك واحد؟ ستظهر نتيجة الفحص بعد الاستيراد.')) return;
      try {
        const rep = await Store.importV1(v1);
        const lines = rep.balances.map(c => `${c.name}: ${Store.fmt(c.before)} ← ${Store.fmt(c.after)} ${c.ok ? '✓' : '✗'}`);
        alert(`نتيجة فحص الاستيراد:\nالقيود: ${rep.txBefore} ← ${rep.txAfter} ${rep.countOk ? '✓' : '✗'}\n${lines.join('\n')}\n${rep.allOk && rep.countOk ? 'الاستيراد سليم ✓' : 'يوجد فرق — راجع الأرصدة!'}`);
        V.ef = null; App.render();
      } catch (e) { alert('فشل الاستيراد: ' + e.message); }
    });
  }
};
