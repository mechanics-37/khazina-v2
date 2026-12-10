/* خزينة الشركاء v2 — الإقلاع والتنقل */
'use strict';
const App = {
  async boot() {
    await Store.init();
    SyncModule.start();
    this.applyTheme();
    const hash = location.hash.replace('#/', '');
    if (['home', 'entry', 'ledger', 'dash', 'settings'].includes(hash)) Store.currentView = hash;
    this.render();
    if (Store.meta.pinEnabled && Store.meta.pinHash) V.showLock();
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('sw.js'); } catch (e) {}
    }
  },
  applyTheme() { document.documentElement.setAttribute('data-theme', Store.meta.darkMode ? 'dark' : 'light'); },
  go(view) { Store.currentView = view; location.hash = '#/' + view; this.render(); },
  setAccount(id) { Store.selectedAccount = id; V.ef = null; this.render(); },
  render() {
    const S = Store, view = S.currentView;
    /* شريط علوي */
    const accs = S.accounts.filter(a => !a.archived);
    const swLabel = S.selectedAccount === 'all' ? 'كل الحسابات' : S.accName(S.selectedAccount);
    document.getElementById('topbar').innerHTML = `
      <h1>خزينة الشركاء</h1>
      <button class="acct-switch" id="acct-switch">🏦 ${V.esc(swLabel)} ▾</button>`;
    /* قائمة الحسابات */
    const menu = document.getElementById('acct-menu');
    menu.innerHTML = `<div style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:40" id="acct-menu-bg"></div>
      <div style="position:fixed;top:60px;left:14px;right:14px;max-width:400px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:14px;z-index:41;padding:8px">
      ${[{ id: 'all', name: 'كل الحسابات' }].concat(accs).map(a =>
        `<button class="card-tap" style="display:block;padding:12px;border-radius:10px;${S.selectedAccount === a.id ? 'background:var(--card2)' : ''}" data-sel-acc="${a.id}">
          <b>${V.esc(a.name)}</b>${a.id !== 'all' ? ` <span class="small muted num">${S.fmt(S.bal.accounts[a.id] ? S.bal.accounts[a.id].treasury : 0)}</span>` : ''}</button>`).join('')}
      </div>`;
    menu.classList.add('hidden');
    document.getElementById('acct-switch').onclick = () => menu.classList.toggle('hidden');
    menu.querySelector('#acct-menu-bg').onclick = () => menu.classList.add('hidden');
    menu.querySelectorAll('[data-sel-acc]').forEach(b => b.onclick = () => { menu.classList.add('hidden'); App.setAccount(b.dataset.selAcc); });
    /* المحتوى */
    const main = document.getElementById('view');
    let html = '';
    if (view === 'home') html = V.home();
    else if (view === 'entry') html = V.entry();
    else if (view === 'ledger') html = V.ledger();
    else if (view === 'dash') html = V.dash();
    else if (view === 'settings') html = V.settings();
    main.innerHTML = `<div class="view">${html}</div>`;
    /* ربط الأحداث */
    V.bindCommon(main);
    if (view === 'entry') V.bindEntry(main);
    if (view === 'ledger') V.bindLedger(main);
    if (view === 'settings') V.bindSettings(main);
    if (view === 'dash') V.drawDash();
    /* تنقل سفلي */
    const items = [
      ['home', '🏠', 'الرئيسية'], ['entry', '➕', 'إدخال'], ['ledger', '📒', 'السجل'],
      ['dash', '📊', 'اللوحة'], ['settings', '⚙️', 'الإعدادات']
    ];
    document.getElementById('navbar').innerHTML = items.map(([v, i, l]) =>
      `<button class="nav-item ${view === v ? 'active' : ''}" data-nav="${v}"><span class="ni">${i}</span>${l}</button>`).join('');
    document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => App.go(b.dataset.nav));
    window.scrollTo(0, 0);
  },
  toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }
};
window.addEventListener('hashchange', () => {
  const v = location.hash.replace('#/', '');
  if (['home', 'entry', 'ledger', 'dash', 'settings'].includes(v) && v !== Store.currentView) { Store.currentView = v; App.render(); }
});
window.addEventListener('DOMContentLoaded', () => App.boot());
