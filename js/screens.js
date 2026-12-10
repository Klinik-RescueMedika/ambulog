/* AmbuLog PWA - layar pengguna: login, ganti PIN, beranda, catat/ubah, riwayat, laporan. */
(function (w, d) {
  'use strict';
  var App = w.App;
  var h = App.h;

  function chip(text, kind) { return h('span', { class: 'chip' + (kind ? ' chip--' + kind : '') }, text); }
  function sel(list, valKey, textFn, withAll) {
    var o = withAll ? [{ v: '', t: withAll }] : [];
    list.forEach(function (x) { o.push({ v: x[valKey], t: textFn(x) }); });
    return o;
  }
  function vehicleText(v) { return v.noPolisi + ' - ' + v.nama; }

  /* ---------- Login ---------- */
  App.screens.login = function (view, p) {
    var uid = App.field({ id: 'userId', label: 'User ID', required: true, autocomplete: 'username', autocapitalize: 'none', maxlength: 30 });
    var pin = App.field({ id: 'pin', label: 'PIN (6 digit)', type: 'password', required: true, inputmode: 'numeric',
      pattern: '[0-9]*', maxlength: 6, autocomplete: 'current-password' });
    var btn = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Masuk');
    var form = h('form', { novalidate: 'novalidate', onsubmit: function (ev) {
      ev.preventDefault();
      App.clearErrors(form);
      if (!uid.input.value.trim()) { App.fieldError(form, 'userId', 'User ID wajib diisi.').focus(); return; }
      if (!/^\d{6}$/.test(pin.input.value)) { App.fieldError(form, 'pin', 'PIN harus 6 digit angka.').focus(); return; }
      App.busy(btn, true, 'Masuk...');
      App.api('login', { userId: uid.input.value, pin: pin.input.value }, { noAuth: true }).then(function (r) {
        App.store.set('ambulog.user', JSON.stringify(r.user));
        App.afterLogin(r);
      }, function (e) { App.busy(btn, false); pin.input.value = ''; App.toast(e.message, true); });
    } }, [uid.wrap, pin.wrap, btn]);
    view.appendChild(h('div', { class: 'card' }, [h('img', { src: 'icons/logo-96.png', alt: '', width: 72, height: 72 }),
      h('h1', { text: 'Masuk ke AmbuLog' }), h('p', { class: 'muted', text: 'Jurnal pemakaian ambulans - Klinik Pratama Rawat Jalan Rescue Medika' }),
      p.message ? h('p', { role: 'alert', class: 'chip chip--warn', text: p.message }) : null, form]));
  };

  /* ---------- Ganti PIN ---------- */
  App.screens.pin = function (view, p) {
    var o = App.field({ id: 'oldPin', label: 'PIN saat ini', type: 'password', required: true, inputmode: 'numeric', maxlength: 6, autocomplete: 'current-password' });
    var n = App.field({ id: 'newPin', label: 'PIN baru (6 digit)', type: 'password', required: true, inputmode: 'numeric', maxlength: 6,
      autocomplete: 'new-password', hint: 'Hindari angka berurutan atau berulang.' });
    var c = App.field({ id: 'newPin2', label: 'Ulangi PIN baru', type: 'password', required: true, inputmode: 'numeric', maxlength: 6, autocomplete: 'new-password' });
    var btn = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, 'Simpan PIN');
    var form = h('form', { novalidate: 'novalidate', onsubmit: function (ev) {
      ev.preventDefault();
      App.clearErrors(form);
      if (n.input.value !== c.input.value) { App.fieldError(form, 'newPin2', 'Ulangan PIN tidak sama.').focus(); return; }
      App.busy(btn, true);
      App.api('changePin', { oldPin: o.input.value, newPin: n.input.value }).then(function (r) {
        App.token = r.token; App.store.set('ambulog.token', r.token); App.user = r.user;
        App.store.set('ambulog.user', JSON.stringify(r.user));
        App.toast('PIN berhasil diganti.'); App.buildNav(); App.show('beranda');
      }, function (e) { App.busy(btn, false); App.showError(form, e); });
    } }, [o.wrap, n.wrap, c.wrap, btn]);
    view.appendChild(h('div', { class: 'card' }, [h('h1', { text: p.forced ? 'Ganti PIN Anda' : 'Ganti PIN' }),
      p.forced ? h('p', { text: 'PIN sementara harus diganti sebelum Anda dapat memakai aplikasi.' }) : null, form,
      p.forced ? null : h('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: function () { App.show('beranda'); } }, 'Batal')]));
  };

  /* ---------- Beranda ---------- */
  App.screens.beranda = function (view) {
    view.appendChild(h('h1', { text: 'Beranda' }));
    var box = h('div', {});
    view.appendChild(box);
    App.loading(box);
    function render(data, stale) {
      App.clear(box);
      if (stale) box.appendChild(h('p', { class: 'banner banner--warn', role: 'status', text: 'Mode offline: menampilkan data terakhir yang tersimpan. Pencatatan tetap bisa dilakukan.' }));
      box.appendChild(h('p', { class: 'muted', text: 'Kesiapan ambulans - ' + App.fmtDate(data.today) }));
      if (!data.vehicles.length) { box.appendChild(h('div', { class: 'empty', text: 'Belum ada ambulans aktif. Hubungi Admin.' })); return; }
      var grid = h('div', { class: 'grid grid--2' });
      data.vehicles.forEach(function (v) {
        var chips = h('div', { class: 'chips' }, [
          v.pemanasanHariIni ? chip('✔ Pemanasan hari ini', 'ok') : chip('⚠ Belum dipanaskan hari ini', 'warn'),
          v.siagaHariIni ? chip('✔ Siaga olahraga', 'ok') : chip('Siaga olahraga: belum'),
          v.bbmTerakhir ? chip('BBM terakhir: ' + App.fmtDate(v.bbmTerakhir.tanggal)) : chip('BBM: belum tercatat')]);
        grid.appendChild(h('section', { class: 'card', 'aria-label': v.noPolisi }, [
          h('div', { class: 'row row--between' }, [h('span', { class: 'plate', text: v.noPolisi }), h('span', { class: 'muted', text: v.nama })]),
          h('p', { class: 'muted', text: (v.merk ? v.merk + ' - ' : '') + 'KM terakhir: ' + (v.kmTerakhir ? App.num(v.kmTerakhir) : 'belum ada') }),
          chips,
          h('p', { class: 'muted', text: v.terakhir ? 'Terakhir: ' + v.terakhir.penggunaan + ' (' + App.fmtDate(v.terakhir.tanggal) + ')' : 'Belum ada catatan.' }),
          h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: function () { App.show('catat', { idKendaraan: v.idKendaraan }); } }, 'Catat pemakaian')]));
      });
      box.appendChild(grid);
    }
    Promise.all([App.api('beranda'), App.loadMaster()]).then(function (r) {
      App.store.set('ambulog.beranda', JSON.stringify(r[0]));
      render(r[0], false);
    }, function (e) {
      var cached = App.store.json('ambulog.beranda', null);
      if (e.net && cached) { render(cached, true); return; }
      App.errorBox(view, e, function () { App.show('beranda'); });
    });
  };

  /* ---------- Catat / Ubah entri ---------- */
  App.screens.catat = function (view, p) {
    var editing = p.entry || null;
    view.appendChild(h('h1', { text: editing ? 'Ubah entri ' + editing.id : 'Catat pemakaian ambulans' }));
    var box = h('div', {});
    view.appendChild(box);
    App.loading(box);
    App.loadMaster().then(function (m) { buildForm(box, m, p, editing); },
      function (e) { App.errorBox(view, e, function () { App.show('catat', p); }); });
  };

  function buildForm(box, m, p, editing) {
    App.clear(box);
    var vehicles = m.vehicles.filter(function (v) { return v.status === 'AKTIF' || (editing && v.idKendaraan === editing.idKendaraan); });
    var types = m.types.filter(function (t) { return t.aktif === 'YA' || (editing && t.kode === editing.kodeJenis); });
    var e0 = editing || {};
    var F = {};
    F.veh = App.field({ id: 'idKendaraan', label: 'Ambulans', type: 'select', required: true, value: e0.idKendaraan || p.idKendaraan || '',
      options: sel(vehicles, 'idKendaraan', vehicleText, 'Pilih ambulans...') });
    F.tgl = App.field({ id: 'tanggal', label: 'Tanggal', type: 'date', required: true, value: e0.tanggal || App.today(), max: App.today() });
    F.jenis = App.field({ id: 'kodeJenis', label: 'Jenis penggunaan', type: 'select', required: true, value: e0.kodeJenis || '',
      options: sel(types, 'kode', function (t) { return t.nama; }, 'Pilih jenis...') });
    F.ket = App.field({ id: 'keterangan', label: 'Keterangan / tujuan', type: 'textarea', value: e0.keterangan || '', maxlength: 300 });
    F.jm = App.field({ id: 'jamMulai', label: 'Jam mulai', type: 'time', value: e0.jamMulai || '' });
    F.js = App.field({ id: 'jamSelesai', label: 'Jam selesai', type: 'time', value: e0.jamSelesai || '' });
    F.ka = App.field({ id: 'kmAwal', label: 'KM awal (odometer)', type: 'number', required: true, inputmode: 'decimal', min: 0, step: '0.1', value: editing ? e0.kmAwal : '' });
    F.kk = App.field({ id: 'kmAkhir', label: 'KM akhir (odometer)', type: 'number', required: true, inputmode: 'decimal', min: 0, step: '0.1', value: editing ? e0.kmAkhir : '' });
    F.bl = App.field({ id: 'bbmLiter', label: 'BBM (liter)', type: 'number', inputmode: 'decimal', min: 0, step: '0.01', value: editing && e0.bbmLiter ? e0.bbmLiter : '' });
    F.br = App.field({ id: 'bbmRp', label: 'BBM (Rp)', type: 'number', inputmode: 'numeric', min: 0, step: '1', value: editing && e0.bbmRp ? e0.bbmRp : '' });
    F.pj = App.field({ id: 'penanggungJawab', label: 'Penanggung jawab', required: true, maxlength: 60, value: e0.pj || App.user.nama });

    function typeOf() { return types.filter(function (t) { return t.kode === F.jenis.input.value; })[0]; }
    function vehOf() { return vehicles.filter(function (v) { return v.idKendaraan === F.veh.input.value; })[0]; }
    function refreshHints() {
      var t = typeOf();
      F.ket.wrap.querySelector('.hint').textContent = t && t.wajibKeterangan === 'YA' ? 'Wajib diisi untuk jenis ini.' : 'Opsional.';
      F.bl.wrap.querySelector('.hint').textContent = t && t.wajibBbm === 'YA' ? 'Isi liter dan/atau rupiah (wajib salah satu).' : 'Isi hanya bila ada pembelian BBM.';
    }
    function prefillKm() {
      var v = vehOf();
      if (!editing && v && v.kmTerakhir && !F.ka.input.value) F.ka.input.value = v.kmTerakhir;
      if (v) F.veh.wrap.querySelector('.hint').textContent = v.kmTerakhir ? 'KM terakhir tercatat: ' + App.num(v.kmTerakhir) : 'Belum ada KM tercatat untuk ambulans ini.';
    }
    F.veh.input.addEventListener('change', function () { if (!editing) F.ka.input.value = ''; prefillKm(); });
    F.jenis.input.addEventListener('change', function () {
      refreshHints();
      var c = F.jenis.input.value;
      if ((c === 'PEMANASAN' || c === 'BBM') && F.ka.input.value && !F.kk.input.value) F.kk.input.value = F.ka.input.value;
    });
    F.ka.input.addEventListener('change', function () {
      var c = F.jenis.input.value;
      if ((c === 'PEMANASAN' || c === 'BBM') && !F.kk.input.value) F.kk.input.value = F.ka.input.value;
    });
    refreshHints(); prefillKm();

    var btn = h('button', { class: 'btn btn--primary btn--block', type: 'submit' }, editing ? 'Simpan perubahan' : 'Simpan entri');
    var form = h('form', { novalidate: 'novalidate' }, [F.veh.wrap, F.tgl.wrap, F.jenis.wrap, F.ket.wrap,
      h('div', { class: 'two' }, [F.jm.wrap, F.js.wrap]), h('div', { class: 'two' }, [F.ka.wrap, F.kk.wrap]),
      h('div', { class: 'two' }, [F.bl.wrap, F.br.wrap]), F.pj.wrap, btn]);

    function payload() {
      var o = {};
      ['veh:idKendaraan', 'tgl:tanggal', 'jenis:kodeJenis', 'ket:keterangan', 'jm:jamMulai', 'js:jamSelesai', 'ka:kmAwal', 'kk:kmAkhir',
        'bl:bbmLiter', 'br:bbmRp', 'pj:penanggungJawab'].forEach(function (s) { var a = s.split(':'); o[a[1]] = F[a[0]].input.value; });
      return o;
    }
    function localCheck(o) {
      var req = [['idKendaraan', 'Pilih ambulans.'], ['tanggal', 'Tanggal wajib diisi.'], ['kodeJenis', 'Pilih jenis penggunaan.'],
        ['kmAwal', 'KM awal wajib diisi.'], ['kmAkhir', 'KM akhir wajib diisi.'], ['penanggungJawab', 'Penanggung jawab wajib diisi.']];
      for (var i = 0; i < req.length; i++) { if (!String(o[req[i][0]]).trim()) { App.fieldError(form, req[i][0], req[i][1]).focus(); return false; } }
      if (Number(o.kmAkhir) < Number(o.kmAwal)) { App.fieldError(form, 'kmAkhir', 'KM akhir tidak boleh lebih kecil dari KM awal.').focus(); return false; }
      var t = typeOf();
      if (t && t.wajibBbm === 'YA' && !(Number(o.bbmLiter) > 0 || Number(o.bbmRp) > 0)) { App.fieldError(form, 'bbmLiter', 'Isi liter atau rupiah BBM.').focus(); return false; }
      if (t && t.wajibKeterangan === 'YA' && o.keterangan.trim().length < 3) { App.fieldError(form, 'keterangan', 'Keterangan wajib diisi.').focus(); return false; }
      return true;
    }
    var uuid = App.uuid();
    function submit(o, confirmed) {
      var data = JSON.parse(JSON.stringify(o));
      if (editing) data.id = editing.id; else data.clientUuid = uuid;
      if (confirmed) data.confirm = true;
      App.busy(btn, true, 'Menyimpan...');
      return App.api(editing ? 'updateEntry' : 'createEntry', data).then(function () {
        App.toast(editing ? 'Perubahan disimpan.' : 'Entri tersimpan.');
        App.loadMaster(true).then(function () { App.show(editing ? 'riwayat' : 'beranda'); }, function () { App.show('beranda'); });
      }, function (e) {
        App.busy(btn, false);
        if (e.code === 'CONFIRM') { askConfirm(o, e.warnings || []); return; }
        if (e.net && !editing) {
          App.queue.add(data);
          App.toast('Tidak ada koneksi. Entri disimpan di perangkat dan dikirim otomatis nanti.');
          App.show('beranda');
          return;
        }
        App.showError(form, e);
      });
    }
    function askConfirm(o, warnings) {
      var list = h('ul', {}, warnings.map(function (x) { return h('li', { text: x.text }); }));
      App.dialog('Periksa sebelum menyimpan', h('div', {}, [h('p', { text: 'Sistem menemukan hal berikut. Simpan tetap bila memang benar:' }), list]),
        [{ label: 'Perbaiki', kind: 'ghost' }, { label: 'Tetap simpan', kind: 'primary', onClick: function () { submit(o, true); } }]);
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      App.clearErrors(form);
      var o = payload();
      if (localCheck(o)) submit(o, false);
    });
    box.appendChild(form);
    if (editing) box.appendChild(h('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: function () { App.show('riwayat'); } }, 'Batal'));
  }

  /* ---------- Riwayat ---------- */
  App.screens.riwayat = function (view) {
    view.appendChild(h('h1', { text: 'Riwayat' }));
    var month = App.store.get('ambulog.fMonth') || App.today().slice(0, 7);
    var vsel = h('select', { id: 'fVeh', 'aria-label': 'Filter ambulans' }, [h('option', { value: '' }, 'Semua ambulans')]);
    var msel = h('input', { id: 'fMon', type: 'month', value: month, 'aria-label': 'Filter bulan' });
    var listBox = h('div', {});
    var qBox = h('div', {});
    view.appendChild(h('div', { class: 'two two--stack' }, [h('div', { class: 'field' }, [vsel]), h('div', { class: 'field' }, [msel])]));
    view.appendChild(qBox);
    view.appendChild(listBox);

    function renderQueue() {
      App.clear(qBox);
      var q = App.queue.mine();
      if (!q.length) return;
      qBox.appendChild(h('h2', { text: 'Antrean di perangkat (' + q.length + ')' }));
      q.forEach(function (x) {
        var pl = x.payload;
        qBox.appendChild(h('div', { class: 'card' }, [h('div', { class: 'row row--between' }, [h('strong', { text: App.fmtDate(pl.tanggal) + ' - ' + pl.kodeJenis }),
          x.error ? chip('Ditolak', 'bad') : chip('Menunggu', 'warn')]),
          h('p', { class: 'muted', text: 'KM ' + pl.kmAwal + ' - ' + pl.kmAkhir + ' | ' + pl.penanggungJawab }),
          x.error ? h('p', { role: 'alert', text: x.error }) : null,
          h('button', { class: 'btn btn--danger', type: 'button', onclick: function () { if (w.confirm('Hapus entri antrean ini dari perangkat?')) { App.queue.remove(x.uuid); renderQueue(); } } }, 'Hapus dari antrean')]));
      });
    }
    function load() {
      App.store.set('ambulog.fMonth', msel.value);
      App.clear(listBox); App.loading(listBox);
      App.api('list', { idKendaraan: vsel.value, bulan: msel.value, termasukBatal: true, limit: 300 }).then(function (r) {
        App.clear(listBox);
        if (!r.entries.length) { listBox.appendChild(h('div', { class: 'empty', text: 'Belum ada entri untuk filter ini.' })); return; }
        listBox.appendChild(h('p', { class: 'muted', text: r.total + ' entri' }));
        r.entries.forEach(function (e) {
          listBox.appendChild(h('button', { class: 'card card--tap', type: 'button', onclick: function () { detail(e); } }, [
            h('div', { class: 'row row--between' }, [h('strong', { text: App.fmtDate(e.tanggal) + (e.jamMulai ? ' ' + e.jamMulai : '') }),
              e.status === 'VALID' ? chip(e.noPolisi) : chip('DIBATALKAN', 'bad')]),
            h('div', { text: e.penggunaan }),
            h('div', { class: 'muted', text: 'KM ' + App.num(e.kmAwal) + ' → ' + App.num(e.kmAkhir) + ' (' + App.num(e.jarak) + ' km)' +
              (e.bbmLiter || e.bbmRp ? ' | BBM ' + App.num(e.bbmLiter, 2) + ' L / ' + App.rp(e.bbmRp) : '') }),
            h('div', { class: 'muted', text: 'PJ: ' + e.pj })]));
        });
      }, function (e) { App.clear(listBox); listBox.appendChild(h('div', { class: 'card', role: 'alert' }, [h('p', { text: e.message }),
        h('button', { class: 'btn', type: 'button', onclick: load }, 'Coba lagi')])); });
    }
    function detail(e) {
      var rows = [['Ambulans', e.noPolisi], ['Tanggal', App.fmtDate(e.tanggal)], ['Jenis', e.penggunaan], ['Keterangan', e.keterangan || '-'],
        ['Jam', (e.jamMulai || '-') + ' s.d. ' + (e.jamSelesai || '-')], ['KM', App.num(e.kmAwal) + ' → ' + App.num(e.kmAkhir) + ' (' + App.num(e.jarak) + ' km)'],
        ['BBM', App.num(e.bbmLiter, 2) + ' L / ' + App.rp(e.bbmRp)], ['Penanggung jawab', e.pj], ['Dicatat', e.dibuat + ' oleh ' + e.userId],
        ['ID entri', e.id], ['Status', e.status + (e.alasanBatal ? ' - ' + e.alasanBatal : '')]];
      if (e.catatanSistem) rows.push(['Catatan sistem', e.catatanSistem]);
      var dl = h('dl', { class: 'kv' });
      rows.forEach(function (r) { dl.appendChild(h('dt', { text: r[0] })); dl.appendChild(h('dd', { text: r[1] })); });
      var acts = [{ label: 'Tutup' }];
      if (e.canEdit) {
        acts.unshift({ label: 'Batalkan entri', kind: 'danger', onClick: function () { voidDialog(e); } });
        acts.unshift({ label: 'Ubah', kind: 'primary', onClick: function () { App.show('catat', { entry: e }); } });
      }
      App.dialog('Detail entri', dl, acts);
    }
    function voidDialog(e) {
      var reason = App.field({ id: 'alasan', label: 'Alasan pembatalan', type: 'textarea', required: true, maxlength: 200, hint: 'Entri tidak dihapus; ditandai DIBATALKAN dan tercatat di audit.' });
      var wrap = h('div', {}, [reason.wrap]);
      setTimeout(function () {
        App.dialog('Batalkan entri', wrap, [{ label: 'Kembali', kind: 'ghost' }, { label: 'Batalkan entri', kind: 'danger', onClick: function (btn) {
          App.clearErrors(wrap);
          App.busy(btn, true);
          App.api('voidEntry', { id: e.id, alasan: reason.input.value }).then(function () { App.closeDialog(); App.toast('Entri dibatalkan.'); App.loadMaster(true); load(); },
            function (er) { App.busy(btn, false); App.showError(wrap, er); });
          return false;
        } }]);
      }, 0);
    }
    App.loadMaster().then(function (m) {
      m.vehicles.forEach(function (v) { vsel.appendChild(h('option', { value: v.idKendaraan }, vehicleText(v))); });
      renderQueue(); load();
    }, function (e) { App.errorBox(view, e, function () { App.show('riwayat'); }); });
    vsel.addEventListener('change', load);
    msel.addEventListener('change', load);
  };

  /* ---------- Laporan ---------- */
  App.screens.laporan = function (view) {
    view.appendChild(h('h1', { text: 'Laporan bulanan' }));
    var vsel = h('select', { id: 'rVeh', 'aria-label': 'Ambulans' });
    var msel = h('input', { id: 'rMon', type: 'month', value: App.today().slice(0, 7), 'aria-label': 'Bulan' });
    var out = h('div', {});
    var bar = h('div', { class: 'two two--stack noprint' }, [h('div', { class: 'field' }, [vsel]), h('div', { class: 'field' }, [msel])]);
    var printBtn = h('button', { class: 'btn btn--primary noprint', type: 'button', hidden: true, onclick: function () { w.print(); } }, 'Cetak / Simpan PDF');
    view.appendChild(bar); view.appendChild(printBtn); view.appendChild(out);

    function th(t) { return h('th', { text: t }); }
    function load() {
      if (!vsel.value || !msel.value) return;
      App.clear(out); App.loading(out); printBtn.hidden = true;
      App.api('report', { idKendaraan: vsel.value, bulan: msel.value }).then(function (r) {
        App.clear(out);
        var cfg = App.cfg;
        var meta = h('div', { class: 'meta' }, [h('div', {}, [h('span', { text: 'Nama' }), ': ' + r.vehicle.nama]), h('div', {}, [h('span', { text: 'Merk' }), ': ' + (r.vehicle.merk || '-')]),
          h('div', {}, [h('span', { text: 'No Polisi' }), ': ' + r.vehicle.noPolisi]), h('div', {}, [h('span', { text: 'Bulan' }), ': ' + App.fmtMonth(r.bulan)])]);
        var tbody = h('tbody', {});
        r.entries.forEach(function (e) {
          tbody.appendChild(h('tr', {}, [h('td', { text: App.fmtDate(e.tanggal) }), h('td', { text: e.penggunaan + (e.keterangan ? ' - ' + e.keterangan : '') }),
            h('td', { class: 'num', text: App.num(e.kmAwal) }), h('td', { class: 'num', text: App.num(e.kmAkhir) }),
            h('td', { class: 'num', text: e.bbmLiter || e.bbmRp ? App.num(e.bbmLiter, 2) + ' L / ' + App.rp(e.bbmRp) : '' }), h('td', { text: e.pj })]));
        });
        if (!r.entries.length) tbody.appendChild(h('tr', {}, [h('td', { colspan: 6, text: 'Tidak ada entri pada bulan ini.' })]));
        tbody.appendChild(h('tr', {}, [h('th', { colspan: 2, text: 'TOTAL (' + r.count + ' entri)' }), h('th', { class: 'num', colspan: 2, text: App.num(r.totals.jarak) + ' km' }),
          h('th', { class: 'num', text: App.num(r.totals.liter, 2) + ' L / ' + App.rp(r.totals.rp) }), h('th', { text: '' })]));
        out.appendChild(h('article', { class: 'paper' }, [h('h2', { text: 'JURNAL PEMAKAIAN KENDARAAN AMBULAN' }), h('h2', { text: cfg.ORG_1 || '' }), h('h2', { text: cfg.ORG_2 || '' }), meta,
          h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Tabel laporan; geser untuk melihat kolom lain' }, h('table', {}, [h('thead', {}, h('tr', {}, [th('TGL'), th('PENGGUNAAN'), th('KM AWAL'), th('KM AKHIR'), th('PEMBELIAN BBM (Liter/Rp)'), th('PENANGGUNG JAWAB')])), tbody]))]));
        printBtn.hidden = false;
      }, function (e) { App.clear(out); out.appendChild(h('div', { class: 'card', role: 'alert' }, [h('p', { text: e.message }), h('button', { class: 'btn', type: 'button', onclick: load }, 'Coba lagi')])); });
    }
    App.loadMaster().then(function (m) {
      m.vehicles.forEach(function (v) { vsel.appendChild(h('option', { value: v.idKendaraan }, vehicleText(v))); });
      load();
    }, function (e) { App.errorBox(view, e, function () { App.show('laporan'); }); });
    vsel.addEventListener('change', load);
    msel.addEventListener('change', load);
  };
})(window, document);
