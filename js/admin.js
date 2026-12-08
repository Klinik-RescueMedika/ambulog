/* AmbuLog PWA - layar Admin: pengguna, ambulans, jenis penggunaan, status sistem dan audit. */
(function (w) {
  'use strict';
  var App = w.App;
  var h = App.h;
  var TABS = [['users', 'Pengguna'], ['vehicles', 'Ambulans'], ['types', 'Jenis'], ['system', 'Sistem']];

  /** Dialog formulir generik; onSave(values, btn) harus mengembalikan Promise. */
  function formDialog(title, defs, onSave, extra) {
    var fields = {};
    var wrap = h('form', { novalidate: 'novalidate', onsubmit: function (ev) { ev.preventDefault(); } });
    defs.forEach(function (o) { fields[o.id] = App.field(o); wrap.appendChild(fields[o.id].wrap); });
    if (extra) wrap.appendChild(extra);
    App.dialog(title, wrap, [{ label: 'Batal', kind: 'ghost' }, { label: 'Simpan', kind: 'primary', onClick: function (btn) {
      App.clearErrors(wrap);
      var vals = {};
      defs.forEach(function (o) { vals[o.id] = o.type === 'checkbox' ? fields[o.id].input.checked : fields[o.id].input.value; });
      App.busy(btn, true);
      onSave(vals).then(function () { App.closeDialog(); }, function (e) { App.busy(btn, false); App.showError(wrap, e); });
      return false;
    } }]);
  }

  function showPin(title, userId, pin, done) {
    var body = h('div', {}, [h('p', {}, ['User ID: ', h('strong', { text: userId })]), h('p', {}, ['PIN sementara: ', h('strong', { class: 'plate', text: pin })]),
      h('p', { class: 'muted', text: 'Catat dan sampaikan secara langsung kepada pengguna. PIN ini hanya ditampilkan sekali dan wajib diganti saat masuk.' })]);
    setTimeout(function () { App.dialog(title, body, [{ label: 'Sudah dicatat', kind: 'primary', onClick: done }]); }, 0);
  }

  function section(box, key, rerender) {
    App.clear(box); App.loading(box);
    var fail = function (e) { App.clear(box); box.appendChild(h('div', { class: 'card', role: 'alert' }, [h('p', { text: e.message }), h('button', { class: 'btn', type: 'button', onclick: rerender }, 'Coba lagi')])); };
    if (key === 'users') {
      App.api('adminUsers').then(function (r) {
        App.clear(box);
        box.appendChild(h('button', { class: 'btn btn--primary', type: 'button', onclick: function () { editUser(null, rerender); } }, 'Tambah pengguna'));
        r.users.forEach(function (u) {
          box.appendChild(h('div', { class: 'card' }, [h('div', { class: 'row row--between' }, [h('strong', { text: u.nama + ' (' + u.userId + ')' }),
            h('span', { class: 'chip ' + (u.aktif === 'YA' ? 'chip--ok' : 'chip--bad'), text: u.aktif === 'YA' ? 'Aktif' : 'Nonaktif' })]),
            h('p', { class: 'muted', text: u.peran + (u.wajibGantiPin === 'YA' ? ' | belum mengganti PIN sementara' : '') }),
            h('div', { class: 'row' }, [h('button', { class: 'btn', type: 'button', onclick: function () { editUser(u, rerender); } }, 'Ubah'),
              h('button', { class: 'btn', type: 'button', onclick: function () { resetPin(u, rerender); } }, 'Reset PIN')])]));
        });
      }, fail);
    } else if (key === 'vehicles') {
      App.loadMaster(true).then(function (m) {
        App.clear(box);
        box.appendChild(h('button', { class: 'btn btn--primary', type: 'button', onclick: function () { editVehicle(null, rerender); } }, 'Tambah ambulans'));
        m.vehicles.forEach(function (v) {
          box.appendChild(h('div', { class: 'card' }, [h('div', { class: 'row row--between' }, [h('span', { class: 'plate', text: v.noPolisi }),
            h('span', { class: 'chip ' + (v.status === 'AKTIF' ? 'chip--ok' : 'chip--bad'), text: v.status })]),
            h('p', { class: 'muted', text: v.nama + ' | Merk: ' + (v.merk || '(belum diisi)') + ' | KM: ' + App.num(v.kmTerakhir) }),
            h('button', { class: 'btn', type: 'button', onclick: function () { editVehicle(v, rerender); } }, 'Ubah')]));
        });
      }, fail);
    } else if (key === 'types') {
      App.loadMaster(true).then(function (m) {
        App.clear(box);
        box.appendChild(h('button', { class: 'btn btn--primary', type: 'button', onclick: function () { editType(null, rerender); } }, 'Tambah jenis'));
        m.types.forEach(function (t) {
          box.appendChild(h('div', { class: 'card' }, [h('div', { class: 'row row--between' }, [h('strong', { text: t.urut + '. ' + t.nama }),
            h('span', { class: 'chip ' + (t.aktif === 'YA' ? 'chip--ok' : 'chip--bad'), text: t.aktif === 'YA' ? 'Aktif' : 'Nonaktif' })]),
            h('p', { class: 'muted', text: 'Wajib BBM: ' + t.wajibBbm + ' | Wajib keterangan: ' + t.wajibKeterangan }),
            h('button', { class: 'btn', type: 'button', onclick: function () { editType(t, rerender); } }, 'Ubah')]));
        });
      }, fail);
    } else {
      Promise.all([App.api('adminStatus'), App.api('adminAudit', { limit: 50 })]).then(function (r) {
        App.clear(box);
        var s = r[0];
        var dl = h('dl', { class: 'kv' });
        [['Versi backend', s.version], ['Entri jurnal', s.jurnal], ['Pengguna', s.pengguna], ['Ambulans', s.kendaraan], ['Baris audit', s.audit],
          ['Galat 7 hari', s.error7Hari], ['Trigger harian', s.triggerHarian ? 'Terpasang' : 'TIDAK TERPASANG - jalankan pasangTrigger'],
          ['Backup terakhir', s.backupTerakhir], ['Pemeliharaan terakhir', s.pemeliharaanTerakhir]].forEach(function (x) {
          dl.appendChild(h('dt', { text: x[0] })); dl.appendChild(h('dd', { text: String(x[1]) }));
        });
        box.appendChild(h('div', { class: 'card' }, [h('h2', { text: 'Status sistem' }), dl]));
        box.appendChild(h('h2', { text: 'Jejak audit (50 terbaru)' }));
        if (!r[1].rows.length) box.appendChild(h('div', { class: 'empty', text: 'Belum ada catatan.' }));
        r[1].rows.forEach(function (a) {
          box.appendChild(h('div', { class: 'card' }, [h('strong', { text: a.aksi + ' - ' + a.recordId }), h('div', { class: 'muted', text: a.waktu + ' oleh ' + a.user }),
            h('div', { text: a.detail })]));
        });
      }, fail);
    }
  }

  function editUser(u, done) {
    var defs = [{ id: 'userId', label: 'User ID', required: true, value: u ? u.userId : '', maxlength: 30, autocapitalize: 'none', hint: 'Huruf kecil/angka, 3-30 karakter.' },
      { id: 'nama', label: 'Nama lengkap', required: true, value: u ? u.nama : '', maxlength: 60 },
      { id: 'peran', label: 'Peran', type: 'select', value: u ? u.peran : 'PETUGAS', options: [{ v: 'PETUGAS', t: 'Petugas (mencatat)' }, { v: 'ADMIN', t: 'Admin (kelola)' }] },
      { id: 'aktif', label: 'Akun aktif', type: 'checkbox', value: u ? u.aktif === 'YA' : true }];
    formDialog(u ? 'Ubah pengguna' : 'Tambah pengguna', defs, function (v) {
      var body = { userId: v.userId, nama: v.nama, peran: v.peran, aktif: v.aktif, baru: !u };
      return App.api('adminSaveUser', body).then(function (r) {
        if (r.pin) showPin('Pengguna dibuat', v.userId.toLowerCase().trim(), r.pin, function () { done(); }); else { App.toast('Tersimpan.'); done(); }
      });
    });
    if (u) { var el = App.$('userId'); el.setAttribute('readonly', ''); }
  }

  function resetPin(u, done) {
    App.dialog('Reset PIN', h('p', { text: 'Buat PIN sementara baru untuk ' + u.nama + '? Semua sesi pengguna ini akan dikeluarkan.' }),
      [{ label: 'Batal', kind: 'ghost' }, { label: 'Reset PIN', kind: 'danger', onClick: function (btn) {
        App.busy(btn, true);
        App.api('adminResetPin', { userId: u.userId }).then(function (r) { App.closeDialog(); showPin('PIN direset', u.userId, r.pin, function () { done(); }); },
          function (e) { App.busy(btn, false); App.toast(e.message, true); });
        return false;
      } }]);
  }

  function editVehicle(v, done) {
    var defs = [{ id: 'noPolisi', label: 'Nomor polisi', required: true, value: v ? v.noPolisi : '', maxlength: 12, hint: 'Contoh: B 1126 PHX' },
      { id: 'nama', label: 'Nama ambulans', required: true, value: v ? v.nama : '', maxlength: 40 },
      { id: 'merk', label: 'Merk / tipe', value: v ? v.merk : '', maxlength: 40 },
      { id: 'kmTerakhir', label: 'KM terakhir (odometer)', type: 'number', required: true, min: 0, step: '0.1', inputmode: 'decimal', value: v ? v.kmTerakhir : 0,
        hint: 'Isi odometer saat ini sebagai acuan awal. Ubah hanya bila odometer diganti.' },
      { id: 'status', label: 'Status', type: 'select', value: v ? v.status : 'AKTIF', options: [{ v: 'AKTIF', t: 'Aktif' }, { v: 'NONAKTIF', t: 'Nonaktif' }] },
      { id: 'catatan', label: 'Catatan', value: v ? v.catatan : '', maxlength: 200 }];
    formDialog(v ? 'Ubah ambulans' : 'Tambah ambulans', defs, function (x) {
      x.idKendaraan = v ? v.idKendaraan : '';
      return App.api('adminSaveVehicle', x).then(function () { App.toast('Tersimpan.'); App.master = null; done(); });
    });
  }

  function editType(t, done) {
    var defs = [{ id: 'nama', label: 'Nama jenis', required: true, value: t ? t.nama : '', maxlength: 50 },
      { id: 'urut', label: 'Urutan tampil', type: 'number', min: 1, max: 999, value: t ? t.urut : '' },
      { id: 'aktif', label: 'Aktif', type: 'checkbox', value: t ? t.aktif === 'YA' : true },
      { id: 'wajibBbm', label: 'Wajib isi BBM', type: 'checkbox', value: t ? t.wajibBbm === 'YA' : false },
      { id: 'wajibKeterangan', label: 'Wajib isi keterangan', type: 'checkbox', value: t ? t.wajibKeterangan === 'YA' : false }];
    formDialog(t ? 'Ubah jenis' : 'Tambah jenis', defs, function (x) {
      x.kode = t ? t.kode : '';
      return App.api('adminSaveType', x).then(function () { App.toast('Tersimpan.'); App.master = null; done(); });
    });
  }

  App.screens.admin = function (view) {
    if (!App.user || App.user.peran !== 'ADMIN') { view.appendChild(h('div', { class: 'card', role: 'alert' }, 'Hanya Admin yang dapat membuka halaman ini.')); return; }
    view.appendChild(h('h1', { text: 'Administrasi' }));
    var key = App.store.get('ambulog.aTab') || 'users';
    var tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Bagian administrasi' });
    var box = h('div', { role: 'tabpanel' });
    function render() {
      App.clear(tabs);
      TABS.forEach(function (t) {
        tabs.appendChild(h('button', { class: 'btn', type: 'button', role: 'tab', 'aria-selected': t[0] === key ? 'true' : 'false',
          onclick: function () { key = t[0]; App.store.set('ambulog.aTab', key); render(); } }, t[1]));
      });
      section(box, key, render);
    }
    view.appendChild(tabs); view.appendChild(box);
    render();
  };
})(window);
