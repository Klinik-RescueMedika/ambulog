/* AmbuLog PWA - inti: utilitas DOM, penyimpanan, API, antrean offline, dialog, router, tema. */
(function (w, d) {
  'use strict';
  var CFG = w.AMBULOG_CONFIG || {};
  var App = w.App = { cfg: CFG, user: null, token: null, master: null, screens: {}, current: null, deferredInstall: null };
  var mem = {};

  App.store = {
    get: function (k) {
      try { var v = w.localStorage.getItem(k); if (v !== null) return v; } catch (e) { /* penyimpanan diblokir */ }
      return mem[k] === undefined ? null : mem[k];
    },
    set: function (k, v) { mem[k] = v; try { w.localStorage.setItem(k, v); } catch (e) { /* abaikan */ } },
    del: function (k) { delete mem[k]; try { w.localStorage.removeItem(k); } catch (e) { /* abaikan */ } },
    json: function (k, fallback) { try { var v = JSON.parse(App.store.get(k)); return v === null ? fallback : v; } catch (e) { return fallback; } }
  };

  /** Membuat elemen DOM dengan aman (teks selalu lewat textContent, tidak pernah innerHTML). */
  App.h = function (tag, attrs, kids) {
    var el = d.createElement(tag);
    var k;
    if (attrs) {
      for (k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v === null || v === undefined || v === false || k === 'value') continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    (function add(list) {
      if (list === null || list === undefined || list === false) return;
      if (Array.isArray(list)) { list.forEach(add); return; }
      el.appendChild(list.nodeType ? list : d.createTextNode(String(list)));
    })(kids);
    if (attrs && attrs.value !== undefined && attrs.value !== null) el.value = attrs.value;
    return el;
  };
  var h = App.h;
  App.$ = function (id) { return d.getElementById(id); };
  App.clear = function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var MONL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  App.fmtDate = function (s) { if (!s) return '-'; var p = String(s).split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + ' ' + p[0]; };
  App.fmtMonth = function (s) { var p = String(s).split('-'); return MONL[+p[1] - 1] + ' ' + p[0]; };
  App.num = function (n, dec) { return Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: dec === undefined ? 1 : dec }); };
  App.rp = function (n) { return 'Rp ' + Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 }); };
  /** Tanggal hari ini menurut WIB (UTC+7), sama dengan acuan server. */
  App.today = function () { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); };
  App.uuid = function () {
    if (w.crypto && typeof w.crypto.randomUUID === 'function') return w.crypto.randomUUID();
    var s = '';
    for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  };

  App.say = function (msg) { var l = App.$('live'); l.textContent = ''; setTimeout(function () { l.textContent = msg; }, 50); };
  App.toast = function (msg, bad) {
    var t = h('div', { class: 'toast' + (bad ? ' toast--bad' : ''), role: bad ? 'alert' : 'status', text: msg });
    var box = App.$('toasts');
    box.appendChild(t);
    while (box.children.length > 2) box.removeChild(box.firstChild);
    App.say(msg);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, bad ? 6000 : 3500);
  };
  App.busy = function (btn, on, label) {
    if (!btn) return;
    if (on) { btn.setAttribute('disabled', ''); btn.setAttribute('aria-busy', 'true'); btn.dataset.l = btn.textContent; btn.textContent = label || 'Memproses...'; }
    else { btn.removeAttribute('disabled'); btn.removeAttribute('aria-busy'); if (btn.dataset.l) btn.textContent = btn.dataset.l; }
  };

  /* ---------- API ---------- */
  function netError(msg) { var e = new Error(msg); e.net = true; e.code = 'NETWORK'; return e; }

  App.api = function (action, data, opts) {
    opts = opts || {};
    if (!CFG.API_URL || CFG.API_URL.indexOf('https://script.google.com/') !== 0) {
      return Promise.reject(netError('Aplikasi belum dikonfigurasi: API_URL di config.js belum diisi dengan URL Web App.'));
    }
    var ctl = typeof w.AbortController === 'function' ? new w.AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, opts.timeout || 45000);
    var body = JSON.stringify({ action: action, token: opts.noAuth ? undefined : App.token, data: data || {} });
    return w.fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body,
      redirect: 'follow', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.text(); }, function () { throw netError('Tidak dapat terhubung ke server. Periksa koneksi internet.'); })
      .then(function (t) {
        clearTimeout(timer);
        var j;
        try { j = JSON.parse(t); } catch (e) { throw netError('Respons server tidak terbaca. Pastikan URL Web App benar dan akses disetel "Siapa saja".'); }
        if (j.ok) return j.data;
        var err = new Error(j.message || 'Terjadi kesalahan.');
        err.code = j.code; err.field = j.field; err.warnings = j.warnings;
        if (j.code === 'AUTH_REQUIRED' && !opts.noAuth) { App.logout('Sesi berakhir. Silakan masuk kembali.'); }
        throw err;
      }, function (e) { clearTimeout(timer); throw e; });
  };

  /* ---------- Antrean offline (hanya untuk entri baru) ---------- */
  var flushing = false;
  App.queue = {
    key: 'ambulog.queue',
    all: function () { return App.store.json(App.queue.key, []); },
    mine: function () { return App.queue.all().filter(function (q) { return App.user && q.userId === App.user.userId; }); },
    save: function (a) { App.store.set(App.queue.key, JSON.stringify(a)); App.refreshBanners(); },
    add: function (payload) { var a = App.queue.all(); a.push({ userId: App.user.userId, uuid: payload.clientUuid, at: Date.now(), payload: payload }); App.queue.save(a); },
    remove: function (uuid) { App.queue.save(App.queue.all().filter(function (q) { return q.uuid !== uuid; })); },
    flush: function (force) {
      if (flushing || !App.user || !w.navigator.onLine) return Promise.resolve(0);
      var items = App.queue.mine().filter(function (q) { return force || !q.error; });
      if (!items.length) return Promise.resolve(0);
      flushing = true;
      var sent = 0;
      return items.reduce(function (p, q) {
        return p.then(function (stop) {
          if (stop) return true;
          var pl = JSON.parse(JSON.stringify(q.payload));
          pl.confirm = true; pl.offline = true;
          return App.api('createEntry', pl).then(function () { sent++; App.queue.remove(q.uuid); return false; }, function (e) {
            if (e.net) return true;
            var a = App.queue.all();
            a.forEach(function (x) { if (x.uuid === q.uuid) x.error = e.message; });
            App.queue.save(a);
            return false;
          });
        });
      }, Promise.resolve(false)).then(function () {
        flushing = false;
        if (sent) { App.toast(sent + ' entri tersimpan di perangkat berhasil dikirim.'); if (App.current === 'beranda' || App.current === 'riwayat') App.show(App.current); }
        return sent;
      });
    }
  };

  App.refreshBanners = function () {
    var box = App.clear(App.$('banners'));
    var nb = App.$('netbadge');
    if (nb) nb.hidden = w.navigator.onLine;
    if (App.pendingUpdate) {
      box.appendChild(h('div', { class: 'banner', role: 'status' }, ['Versi baru tersedia. ',
        h('button', { class: 'btn', type: 'button', onclick: App.pendingUpdate }, 'Muat ulang')]));
    }
    if (!App.user) return;
    var q = App.queue.mine();
    var failed = q.filter(function (x) { return x.error; }).length;
    var waiting = q.length - failed;
    if (waiting) {
      box.appendChild(h('div', { class: 'banner banner--warn', role: 'status' }, [
        h('strong', { text: waiting + ' entri menunggu dikirim.' }), ' Data aman di perangkat ini dan dikirim otomatis saat online. ',
        h('button', { class: 'btn', type: 'button', onclick: function () { App.queue.flush(true); } }, 'Kirim sekarang')]));
    }
    if (failed) {
      box.appendChild(h('div', { class: 'banner banner--bad', role: 'alert' }, [
        h('strong', { text: failed + ' entri ditolak server.' }), ' Buka Riwayat untuk memperbaiki atau menghapusnya.']));
    }
  };

  /* ---------- Dialog ---------- */
  App.closeDialog = function () { var dlg = App.$('dlg'); if (dlg.open) dlg.close(); };
  /** Menampilkan dialog modal. actions: [{label, kind, onClick}]; onClick mengembalikan false agar dialog tetap terbuka. */
  App.dialog = function (title, body, actions) {
    var dlg = App.clear(App.$('dlg'));
    dlg.appendChild(h('h2', { id: 'dlgTitle', text: title }));
    dlg.appendChild(body);
    var foot = h('div', { class: 'dlg__foot' });
    (actions || [{ label: 'Tutup' }]).forEach(function (a) {
      foot.appendChild(h('button', { class: 'btn' + (a.kind ? ' btn--' + a.kind : ''), type: 'button', onclick: function (ev) {
        var r = a.onClick ? a.onClick(ev.currentTarget) : undefined;
        if (r !== false) App.closeDialog();
      } }, a.label));
    });
    dlg.appendChild(foot);
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    var first = dlg.querySelector('input,select,textarea,button');
    if (first) first.focus();
    return dlg;
  };

  /** Membangun satu bidang formulir berlabel. o: {id,label,type,value,options,required,hint,min,max,step,inputmode,maxlength,rows}. */
  App.field = function (o) {
    var attrs = { id: o.id, name: o.id, value: o.value, min: o.min, max: o.max, step: o.step, inputmode: o.inputmode,
      maxlength: o.maxlength, autocomplete: o.autocomplete || 'off', required: o.required ? true : null,
      'aria-describedby': o.id + '-d ' + o.id + '-e', autocapitalize: o.autocapitalize, pattern: o.pattern };
    var input;
    if (o.type === 'select') {
      input = h('select', attrs, (o.options || []).map(function (op) { return h('option', { value: op.v }, op.t); }));
      if (o.value !== undefined && o.value !== null) input.value = o.value;
    } else if (o.type === 'textarea') {
      attrs.rows = o.rows || 3; input = h('textarea', attrs); input.value = o.value || '';
    } else if (o.type === 'checkbox') {
      attrs.type = 'checkbox'; attrs.style = null; input = h('input', attrs); input.checked = !!o.value;
    } else {
      attrs.type = o.type || 'text'; input = h('input', attrs);
    }
    var note = [h('div', { class: 'hint', id: o.id + '-d', text: o.hint || '' }), h('div', { class: 'err', id: o.id + '-e', 'aria-live': 'polite' })];
    if (o.type === 'checkbox') {
      var row = h('label', { class: 'check', for: o.id }, [input, h('span', { text: o.label })]);
      return { wrap: h('div', { class: 'field field--check' }, [row].concat(note)), input: input };
    }
    var label = h('label', { for: o.id }, [o.label, o.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null]);
    return { wrap: h('div', { class: 'field' }, [label, input].concat(note)), input: input };
  };
  App.fieldError = function (scope, id, msg) {
    var inp = scope.querySelector('#' + id);
    var er = scope.querySelector('#' + id + '-e');
    if (er) er.textContent = msg || '';
    if (inp) { if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
    return inp;
  };
  App.clearErrors = function (scope) {
    Array.prototype.forEach.call(scope.querySelectorAll('.err'), function (e) { e.textContent = ''; });
    Array.prototype.forEach.call(scope.querySelectorAll('[aria-invalid]'), function (e) { e.removeAttribute('aria-invalid'); });
  };
  /** Menampilkan galat server pada bidang terkait bila ada, jika tidak sebagai toast. */
  App.showError = function (scope, e) {
    if (e.field && scope && scope.querySelector('#' + e.field)) {
      var inp = App.fieldError(scope, e.field, e.message);
      if (inp) inp.focus();
      App.say(e.message);
    } else App.toast(e.message, true);
  };

  /* ---------- Tema ---------- */
  App.applyTheme = function () {
    var t = App.store.get('ambulog.theme');
    if (t === 'light' || t === 'dark') d.documentElement.setAttribute('data-theme', t); else d.documentElement.removeAttribute('data-theme');
  };
  App.cycleTheme = function () {
    var t = App.store.get('ambulog.theme');
    var next = t === 'light' ? 'dark' : (t === 'dark' ? 'auto' : 'light');
    if (next === 'auto') App.store.del('ambulog.theme'); else App.store.set('ambulog.theme', next);
    App.applyTheme();
    App.toast('Tema: ' + (next === 'auto' ? 'ikuti perangkat' : (next === 'light' ? 'terang' : 'gelap')));
  };

  /* ---------- Router & navigasi ---------- */
  var NAV = [['beranda', 'Beranda', '⌂'], ['catat', 'Catat', '＋'], ['riwayat', 'Riwayat', '☰'], ['laporan', 'Laporan', '▤'], ['admin', 'Admin', '⚙']];
  App.buildNav = function () {
    var nav = App.clear(App.$('nav'));
    NAV.forEach(function (n) {
      if (n[0] === 'admin' && (!App.user || App.user.peran !== 'ADMIN')) return;
      nav.appendChild(h('button', { type: 'button', 'data-s': n[0], onclick: function () { App.show(n[0]); } },
        [h('span', { class: 'ico', 'aria-hidden': 'true', text: n[2] }), h('span', { text: n[1] })]));
    });
  };
  App.show = function (name, params) {
    var fn = App.screens[name];
    if (!fn) return;
    App.current = name;
    var view = App.clear(App.$('view'));
    var authed = name !== 'login' && name !== 'pin';
    App.$('appbar').hidden = !authed;
    App.$('nav').hidden = !authed || (App.user && App.user.wajibGantiPin);
    Array.prototype.forEach.call(App.$('nav').children, function (b) {
      if (b.getAttribute('data-s') === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    fn(view, params || {});
    App.refreshBanners();
    w.scrollTo(0, 0);
    var h1 = view.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus(); d.title = h1.textContent + ' - AmbuLog'; }
  };
  App.loading = function (view) { view.appendChild(h('p', { class: 'muted pad', role: 'status' }, [h('span', { class: 'spinner', 'aria-hidden': 'true' }), ' Memuat...'])); };
  App.errorBox = function (view, e, retry) {
    App.clear(view);
    view.appendChild(h('div', { class: 'card', role: 'alert' }, [h('h1', { text: 'Gagal memuat' }), h('p', { text: e.message }),
      h('button', { class: 'btn btn--primary', type: 'button', onclick: retry }, 'Coba lagi')]));
  };

  App.logout = function (msg) {
    App.store.del('ambulog.token');
    App.token = null; App.user = null; App.master = null;
    App.closeDialog();
    App.show('login', { message: msg });
  };

  /** Memuat data master (ambulans, jenis); disimpan sementara untuk dipakai antarlayar. */
  App.loadMaster = function (force) {
    if (App.master && !force) return Promise.resolve(App.master);
    return App.api('master').then(function (m) { App.master = m; App.store.set('ambulog.master', JSON.stringify(m)); return m; }, function (e) {
      var cached = App.store.json('ambulog.master', null);
      if (e.net && cached) { App.master = cached; return cached; }
      throw e;
    });
  };

  App.afterLogin = function (data) {
    App.user = data.user;
    App.store.set('ambulog.user', JSON.stringify(data.user));
    if (data.token) { App.token = data.token; App.store.set('ambulog.token', data.token); }
    App.buildNav();
    if (App.user.wajibGantiPin) { App.show('pin', { forced: true }); return; }
    App.show('beranda');
    App.queue.flush();
  };

  App.menu = function () {
    var body = h('div', {}, [h('p', {}, [h('strong', { text: App.user.nama }), ' (' + App.user.userId + ') - ' + App.user.peran]),
      h('p', { class: 'muted', text: 'Versi ' + (CFG.APP_VERSION || '-') })]);
    var acts = [{ label: 'Tema', kind: 'ghost', onClick: function () { App.cycleTheme(); return false; } },
      { label: 'Ganti PIN', onClick: function () { App.show('pin', {}); } }];
    if (App.deferredInstall) acts.push({ label: 'Pasang aplikasi', onClick: function () { var p = App.deferredInstall; App.deferredInstall = null; p.prompt(); } });
    else body.appendChild(h('p', { class: 'muted', text: 'Pasang di layar utama: Android/Chrome gunakan menu ⋮ lalu "Instal aplikasi"; iPhone/Safari gunakan tombol Bagikan lalu "Tambah ke Layar Utama".' }));
    acts.push({ label: 'Keluar', kind: 'danger', onClick: function () {
      var pend = App.queue.mine().length;
      if (pend && !w.confirm(pend + ' entri belum terkirim akan tetap tersimpan di perangkat. Keluar sekarang?')) return false;
      App.logout();
    } });
    acts.push({ label: 'Tutup' });
    App.dialog('Menu', body, acts);
  };

  /** Memulai aplikasi: pasang pendengar, daftarkan service worker, pulihkan sesi bila ada. */
  App.boot = function () {
    App.applyTheme();
    App.$('menuBtn').addEventListener('click', App.menu);
    w.addEventListener('online', function () { App.refreshBanners(); App.queue.flush(); });
    w.addEventListener('offline', App.refreshBanners);
    w.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); App.deferredInstall = e; });
    if ('serviceWorker' in w.navigator) {
      var reloading = false;
      w.navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloading) w.location.reload(); });
      w.navigator.serviceWorker.register('sw.js').then(function (reg) {
        if (!reg) return;
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && w.navigator.serviceWorker.controller) {
              App.pendingUpdate = function () { reloading = true; nw.postMessage('SKIP_WAITING'); };
              App.refreshBanners();
            }
          });
        });
      }, function () { /* tanpa service worker aplikasi tetap berjalan online */ });
    }
    var tok = App.store.get('ambulog.token');
    if (!tok) { App.show('login', {}); return; }
    App.token = tok;
    App.api('me').then(function (r) { App.afterLogin({ user: r.user }); }, function (e) {
      if (e.net) {
        var u = App.store.json('ambulog.user', null);
        if (u) { App.afterLogin({ user: u }); App.toast('Mode offline: data terakhir ditampilkan.'); return; }
      }
      if (e.code !== 'AUTH_REQUIRED') App.show('login', { message: e.message });
    });
  };

  d.addEventListener('DOMContentLoaded', function () { if (App.screens.login) App.boot(); else w.setTimeout(App.boot, 0); });
})(window, document);
