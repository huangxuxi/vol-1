/* =========================================================
   AkuntaKu — script.js (Dengan Dukungan Hutang & Piutang)
   ========================================================= */
'use strict';

const KEYS = {
  theme: 'ak_theme',
  profil: 'ak_profil_v2',
  transaksi: 'ak_transaksi_v2',
  log: 'ak_log_v2',
  seeded: 'ak_seeded_v2'
};

// Kode Akun Standar Akuntansi Sederhana
const KATEGORI = {
  Pemasukan: [
    '401 - Pendapatan Penjualan',
    '402 - Pendapatan Jasa / Freelance',
    '403 - Gaji / Honor',
    '404 - Bonus / Komisi',
    '405 - Pendapatan Lainnya'
  ],
  Pengeluaran: [
    '501 - Beban Bahan Baku / Stok',
    '502 - Beban Operasional & Listrik',
    '503 - Beban Makan & Minum',
    '504 - Beban Transportasi',
    '505 - Beban Gaji Karyawan',
    '506 - Beban Sewa Tempat',
    '507 - Kebutuhan Pribadi',
    '508 - Beban Lainnya'
  ],
  Hutang: [
    '201 - Hutang Usaha / Supplier',
    '202 - Hutang Pinjaman / Bank',
    '203 - Hutang Pribadi / Lainnya'
  ],
  Piutang: [
    '102 - Piutang Usaha / Pelanggan',
    '103 - Piutang Jasa / Klien',
    '104 - Piutang Pribadi / Lainnya'
  ]
};

const PALETTE = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#14b8a6', '#ec4899', '#64748b'];
const isDark = () => document.documentElement.dataset.theme === 'dark';
const warnaKeluar = () => isDark() ? '#f87171' : '#06283D';
const warnaMasukGaris = () => isDark() ? '#7ad7f0' : '#026885';

function applyChartTheme() {
  if (typeof Chart === 'undefined') return;
  const cs = getComputedStyle(document.documentElement);
  Chart.defaults.color = cs.getPropertyValue('--muted').trim();
  Chart.defaults.borderColor = isDark() ? 'rgba(183,233,246,.16)' : 'rgba(6,40,61,.10)';
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BULAN_S = BULAN.map(b => b.slice(0, 3));

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const pad = n => String(n).padStart(2, '0');

function getData(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
  catch (e) { return fallback; }
}
function setData(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

const rupiahFmt = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const formatRupiah = n => rupiahFmt.format(Math.round(Number(n) || 0));

function formatTanggal(iso) {
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  return isNaN(d) ? '-' : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function waktuRelatif(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return 'baru saja';
  if (s < 3600) return Math.round(s / 60) + ' menit lalu';
  if (s < 86400) return Math.round(s / 3600) + ' jam lalu';
  return Math.round(s / 86400) + ' hari lalu';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function navigate(url) {
  document.body.classList.add('is-leaving');
  setTimeout(() => { location.href = url; }, 180);
}

function badgeTipe(tipe) {
  const map = { Pemasukan: 'badge-masuk', Pengeluaran: 'badge-keluar', Hutang: 'badge-hutang', Piutang: 'badge-piutang' };
  return `<span class="badge ${map[tipe] || ''}">${esc(tipe)}</span>`;
}

function badgeStatus(st) {
  const s = st || 'Lunas';
  return `<span class="badge ${s === 'Lunas' ? 'badge-lunas' : 'badge-belum'}">${esc(s)}</span>`;
}

/* ---------- Kalkulator Keuangan (Kas vs Hutang/Piutang) ---------- */
function hitungKeuangan(txs, saldoAwal = 0) {
  let masuk = 0, keluar = 0, hutangAktif = 0, piutangAktif = 0;

  txs.forEach(t => {
    const nom = Number(t.nominal) || 0;
    const isLunas = (t.status || 'Lunas') === 'Lunas';

    if (t.tipe === 'Pemasukan') {
      if (isLunas) masuk += nom;
    } else if (t.tipe === 'Pengeluaran') {
      if (isLunas) keluar += nom;
    } else if (t.tipe === 'Hutang') {
      if (isLunas) keluar += nom;      // Hutang sudah dibayar -> mengurangi kas
      else hutangAktif += nom;         // Masih hutang -> kewajiban aktif
    } else if (t.tipe === 'Piutang') {
      if (isLunas) masuk += nom;       // Piutang sudah dibayar klien -> menambah kas
      else piutangAktif += nom;        // Belum diterima -> piutang aktif
    }
  });

  return {
    saldoAwal,
    masuk,
    keluar,
    saldoKas: saldoAwal + masuk - keluar,
    hutangAktif,
    piutangAktif,
    surplus: masuk - keluar
  };
}

/* ---------- Data Awal ---------- */
function tglMundur(hari) {
  const d = new Date();
  d.setDate(d.getDate() - hari);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function seedData(force = false) {
  if (getData(KEYS.seeded) && !force) return;
  setData(KEYS.profil, {
    nama: 'Pemilik Usaha',
    usaha: 'Keuangan Personal & Usaha',
    jenis: 'Bisnis Perorangan / UMKM',
    saldoAwal: 5000000
  });
  const contoh = [
    { id: 'T1', tanggal: tglMundur(1), tipe: 'Pemasukan', kategori: '401 - Pendapatan Penjualan', keterangan: 'Penjualan harian produk', status: 'Lunas', nominal: 1250000 },
    { id: 'T2', tanggal: tglMundur(2), tipe: 'Pengeluaran', kategori: '501 - Beban Bahan Baku / Stok', keterangan: 'Belanja stok bahan baku', status: 'Lunas', nominal: 480000 },
    { id: 'T3', tanggal: tglMundur(3), tipe: 'Piutang', kategori: '102 - Piutang Usaha / Pelanggan', keterangan: 'Invoice proyek Klien Toko Maju', status: 'Belum Lunas', nominal: 1500000 },
    { id: 'T4', tanggal: tglMundur(4), tipe: 'Hutang', kategori: '201 - Hutang Usaha / Supplier', keterangan: 'Belanja tempo Supplier Bahan', status: 'Belum Lunas', nominal: 750000 },
    { id: 'T5', tanggal: tglMundur(5), tipe: 'Pengeluaran', kategori: '502 - Beban Operasional & Listrik', keterangan: 'Token listrik & kuota internet', status: 'Lunas', nominal: 250000 },
    { id: 'T6', tanggal: tglMundur(7), tipe: 'Pemasukan', kategori: '402 - Pendapatan Jasa / Freelance', keterangan: 'Pembayaran proyek klien', status: 'Lunas', nominal: 2100000 }
  ];
  setData(KEYS.transaksi, contoh);
  setData(KEYS.log, [
    { id: 1, teks: 'Data contoh keuangan, hutang, & piutang dimuat', ikon: 'fa-circle-check', waktu: new Date().toISOString() }
  ]);
  setData(KEYS.seeded, true);
}

function addLog(teks, ikon = 'fa-circle-info') {
  const log = getData(KEYS.log, []);
  log.unshift({ id: Date.now() + Math.random(), teks, ikon, waktu: new Date().toISOString() });
  setData(KEYS.log, log.slice(0, 30));
}

/* ---------- Tema & Komponen UI ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  setData(KEYS.theme, t);
  $$('.js-theme-toggle').forEach(b => {
    b.innerHTML = t === 'dark' ? '<i class="fa-solid fa-sun"></i>' : '<i class="fa-solid fa-moon"></i>';
  });
  document.dispatchEvent(new CustomEvent('themechange'));
}

const NAV = [
  { href: 'index.html', page: 'home', label: 'Beranda' },
  { href: 'dashboard.html', page: 'dashboard', label: 'Buku Kas' },
  { href: 'laporan.html', page: 'laporan', label: 'Laporan' },
  { href: 'profil.html', page: 'profil', label: 'Profil' }
];

function renderNavbar() {
  const el = $('#navbar');
  if (!el) return;
  const page = document.body.dataset.page;
  const links = NAV.map(n => `<a href="${n.href}"${n.page === page ? ' aria-current="page"' : ''}>${n.label}</a>`).join('');
  el.innerHTML = `
  <header class="navbar" id="site-nav">
    <div class="container nav-inner">
      <a class="brand" href="index.html"><span class="brand-mark"><i class="fa-solid fa-wallet"></i></span>AkuntaKu</a>
      <nav class="nav-menu" id="nav-menu">${links}</nav>
      <div class="nav-actions">
        <button class="icon-btn js-theme-toggle" aria-label="Ganti mode terang/gelap"><i class="fa-solid fa-moon"></i></button>
        <a class="btn btn-primary btn-sm nav-cta" href="dashboard.html"><i class="fa-solid fa-plus"></i> Catat Transaksi</a>
        <button class="icon-btn nav-burger" id="nav-burger" aria-label="Buka menu" aria-expanded="false" aria-controls="nav-menu"><i class="fa-solid fa-bars"></i></button>
      </div>
    </div>
  </header>`;
  const nav = $('#site-nav'), menu = $('#nav-menu'), burger = $('#nav-burger');
  window.addEventListener('scroll', () => nav.classList.toggle('scrolled', window.scrollY > 10), { passive: true });
  burger.addEventListener('click', () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', String(o)); });
}

function renderFooter() {
  const el = $('#footer');
  if (!el) return;
  el.innerHTML = `
  <footer class="footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand" href="index.html"><span class="brand-mark"><i class="fa-solid fa-wallet"></i></span>AkuntaKu</a>
          <p style="margin-top:12px;max-width:340px">Sistem pencatatan keuangan sederhana untuk personal dan bisnis perorangan. Data tersimpan aman di perangkat Anda.</p>
        </div>
        <div><h4>Menu</h4><ul><li><a href="index.html">Beranda</a></li><li><a href="dashboard.html">Buku Kas</a></li><li><a href="laporan.html">Laporan Keuangan</a></li><li><a href="profil.html">Profil &amp; Saldo Awal</a></li></ul></div>
        <div><h4>Info</h4><ul><li>Penyimpanan Lokal (Browser)</li><li>Export Laporan CSV &amp; PDF</li><li>Tanpa Biaya Langganan</li></ul></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} AkuntaKu — Sistem Keuangan Mandiri</span></div>
    </div>
  </footer>`;
}

function showToast(msg, type = 'success') {
  let root = $('#toast-root');
  if (!root) { root = document.createElement('div'); root.id = 'toast-root'; document.body.appendChild(root); }
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-xmark' : 'fa-circle-check'}"></i><span>${esc(msg)}</span>`;
  root.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function initGlobalUI() {
  document.addEventListener('click', e => {
    if (e.target.closest('.js-theme-toggle')) {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      return;
    }
    const cl = e.target.closest('[data-close-modal]');
    if (cl) { cl.closest('.modal-backdrop').hidden = true; return; }
    if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'tx-modal') { e.target.hidden = true; return; }
    const a = e.target.closest('a[href]');
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0 && !a.target && /^[\w-]+\.html$/.test(a.getAttribute('href'))) {
      e.preventDefault(); navigate(a.getAttribute('href'));
    }
  });
  $$('.reveal').forEach(el => el.classList.add('in'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $$('.modal-backdrop').forEach(m => { m.hidden = true; });
  });
}

/* =========================================================
   HALAMAN 1: BERANDA
   ========================================================= */
function initHome() {
  const profil = getData(KEYS.profil, { saldoAwal: 0 });
  const txs = getData(KEYS.transaksi, []);
  const r = hitungKeuangan(txs, Number(profil.saldoAwal) || 0);

  $('#prev-saldo').textContent = formatRupiah(r.saldoKas);
  $('#prev-masuk').textContent = formatRupiah(r.masuk);
  $('#prev-keluar').textContent = formatRupiah(r.keluar);

  const recent = [...txs].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 3);
  $('#home-preview-rows').innerHTML = recent.length
    ? recent.map(t => `<div class="mock-row"><span>${esc(t.keterangan)} <small class="muted">(${esc(t.tipe)})</small></span><span class="${t.tipe === 'Pemasukan' || t.tipe === 'Piutang' ? 'up' : 'down'}">${formatRupiah(t.nominal)}</span></div>`).join('')
    : '<div class="mock-row"><span class="muted">Belum ada transaksi tercatat</span></div>';

  $$('.faq-q').forEach(btn => btn.addEventListener('click', () => {
    const item = btn.closest('.faq-item');
    const open = !item.classList.contains('open');
    $$('.faq-item.open').forEach(o => o.classList.remove('open'));
    item.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  }));
}

/* =========================================================
   HALAMAN 2: DASHBOARD / BUKU KAS (TAB TERPISAH)
   ========================================================= */
function initDashboard() {
  const S = { q: '', tipe: '', status: '', kategori: '', page: 1 };
  const SIZE = 7;
  const charts = {};

  const getProfil = () => getData(KEYS.profil, { nama: 'Pemilik', usaha: 'Keuangan Pribadi', saldoAwal: 0 });
  const getTxs = () => getData(KEYS.transaksi, []);

  const prof = getProfil();
  $('#top-usaha').textContent = prof.usaha;
  $('#top-avatar').textContent = (prof.nama || 'A')[0].toUpperCase();
  $('#dash-title').textContent = prof.usaha;
  $('#dash-subtitle').textContent = `Pemilik: ${prof.nama} · ${prof.jenis || 'Personal'}`;

  // Switch Tab Sidebar
  const layout = $('#admin-app');
  const sideTabs = $$('.side-tab');
  const panels = $$('.dash-panel');

  function switchPanel(panelId) {
    sideTabs.forEach(b => b.classList.toggle('active', b.dataset.panel === panelId));
    panels.forEach(p => p.classList.toggle('active', p.id === panelId));
    layout.classList.remove('mobile-open');
    if (panelId === 'panel-ringkasan') renderCharts();
  }

  sideTabs.forEach(btn => btn.addEventListener('click', () => switchPanel(btn.dataset.panel)));

  $('#sidebar-toggle').addEventListener('click', () => {
    if (window.matchMedia('(max-width:820px)').matches) layout.classList.toggle('mobile-open');
    else layout.classList.toggle('collapsed');
  });

  function isiFilterKat() {
    const list = S.tipe ? (KATEGORI[S.tipe] || []) : Object.values(KATEGORI).flat();
    if (!list.includes(S.kategori)) S.kategori = '';
    $('#filter-kategori').innerHTML = '<option value="">Semua Akun</option>' + list.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
    $('#filter-kategori').value = S.kategori;
  }
  isiFilterKat();

  function renderKPI() {
    const txs = getTxs();
    const r = hitungKeuangan(txs, Number(getProfil().saldoAwal) || 0);

    const kpis = [
      ['Saldo Kas Saat Ini', r.saldoKas, 'fa-wallet', `Saldo awal: ${formatRupiah(r.saldoAwal)}`],
      ['Total Pemasukan (Lunas)', r.masuk, 'fa-arrow-trend-up', 'Pemasukan & piutang lunas'],
      ['Total Pengeluaran (Lunas)', r.keluar, 'fa-arrow-trend-down', 'Pengeluaran & hutang lunas'],
      ['Piutang Belum Lunas', r.piutangAktif, 'fa-hand-holding-dollar', 'Pendapatan tertunda'],
      ['Hutang Belum Lunas', r.hutangAktif, 'fa-file-invoice', 'Kewajiban yang harus dibayar'],
      ['Surplus Kas', r.surplus, 'fa-scale-balanced', r.surplus >= 0 ? 'Arus kas positif' : 'Defisit kas']
    ];
    $('#kpi-grid').style.gridTemplateColumns = 'repeat(3, 1fr)';
    $('#kpi-grid').innerHTML = kpis.map(([lbl, val, ico, sub]) => `
      <div class="card kpi">
        <span class="kpi-ico"><i class="fa-solid ${ico}"></i></span>
        <small>${lbl}</small>
        <strong class="${val < 0 ? 'neg' : ''}">${formatRupiah(val)}</strong>
        <small class="muted">${sub}</small>
      </div>`).join('');
  }

  function renderCharts() {
    if (typeof Chart === 'undefined') return;
    applyChartTheme();
    Object.values(charts).forEach(c => c && c.destroy());

    const txs = getTxs();
    const now = new Date(), labels = [], dMasuk = [], dKeluar = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      labels.push(BULAN_S[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2));
      const rBln = hitungKeuangan(txs.filter(t => t.tanggal.startsWith(ym)), 0);
      dMasuk.push(rBln.masuk);
      dKeluar.push(rBln.keluar);
    }

    charts.trend = new Chart($('#chart-trend'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Kas Masuk', data: dMasuk, backgroundColor: '#7ad7f0', borderRadius: 6 },
          { label: 'Kas Keluar', data: dKeluar, backgroundColor: warnaKeluar(), borderRadius: 6 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });

    const mapKat = {};
    txs.filter(t => t.tipe === 'Pengeluaran').forEach(t => { mapKat[t.kategori] = (mapKat[t.kategori] || 0) + Number(t.nominal); });
    const katLabels = Object.keys(mapKat);
    charts.kat = new Chart($('#chart-kategori'), {
      type: 'doughnut',
      data: {
        labels: katLabels.length ? katLabels : ['Belum ada pengeluaran'],
        datasets: [{
          data: katLabels.length ? Object.values(mapKat) : [1],
          backgroundColor: PALETTE,
          borderWidth: 0
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom' } } }
    });
  }

  function renderTable() {
    const q = S.q.trim().toLowerCase();
    const rows = getTxs()
      .filter(t =>
        (!S.tipe || t.tipe === S.tipe) &&
        (!S.status || (t.status || 'Lunas') === S.status) &&
        (!S.kategori || t.kategori === S.kategori) &&
        (!q || t.keterangan.toLowerCase().includes(q) || t.kategori.toLowerCase().includes(q))
      )
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    const maxPage = Math.max(1, Math.ceil(rows.length / SIZE));
    S.page = Math.min(S.page, maxPage);
    const view = rows.slice((S.page - 1) * SIZE, S.page * SIZE);

    $('#tx-body').innerHTML = view.length ? view.map(t => {
      const belumLunas = (t.status || 'Lunas') !== 'Lunas';
      return `
      <tr>
        <td>${formatTanggal(t.tanggal)}</td>
        <td><small class="muted">${esc(t.kategori)}</small></td>
        <td><strong>${esc(t.keterangan)}</strong></td>
        <td>${badgeTipe(t.tipe)}</td>
        <td>${badgeStatus(t.status)}</td>
        <td class="num-cell ${t.tipe === 'Pengeluaran' || t.tipe === 'Hutang' ? 'neg' : ''}">${formatRupiah(t.nominal)}</td>
        <td>
          <div class="row-actions">
            ${belumLunas ? `<button type="button" class="btn btn-primary btn-sm" data-lunas="${t.id}" title="Tandai Lunas">Lunasi</button>` : ''}
            <button type="button" class="icon-btn" data-edit="${t.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="icon-btn" data-del="${t.id}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>`;
    }).join('')
      : `<tr><td colspan="7" class="empty-state">Belum ada transaksi yang sesuai filter. Klik <strong>Catat Transaksi</strong> untuk menambah.</td></tr>`;

    const from = rows.length ? (S.page - 1) * SIZE + 1 : 0, to = Math.min(S.page * SIZE, rows.length);
    $('#tx-info').textContent = `Menampilkan ${from}–${to} dari ${rows.length} transaksi`;
    let pHtml = `<button type="button" data-p="${S.page - 1}" ${S.page <= 1 ? 'disabled' : ''}>‹</button>`;
    for (let i = 1; i <= maxPage; i++) pHtml += `<button type="button" data-p="${i}" ${i === S.page ? 'aria-current="page"' : ''}>${i}</button>`;
    pHtml += `<button type="button" data-p="${S.page + 1}" ${S.page >= maxPage ? 'disabled' : ''}>›</button>`;
    $('#tx-pager').innerHTML = pHtml;
  }

  function renderLog() {
    const logs = getData(KEYS.log, []);
    $('#activity-log').innerHTML = logs.length
      ? logs.map(l => `<li><span class="ic"><i class="fa-solid ${esc(l.ikon)}"></i></span><div>${esc(l.teks)}<time>${waktuRelatif(l.waktu)}</time></div></li>`).join('')
      : '<li class="muted">Belum ada riwayat aktivitas.</li>';
  }

  const refreshAll = () => { renderKPI(); renderCharts(); renderTable(); renderLog(); };

  // Modal Form Tambah/Edit
  const form = $('#tx-form');
  const isiKategoriModal = tipe => {
    $('#f-kategori').innerHTML = (KATEGORI[tipe] || []).map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('');
  };

  $('#f-tipe').addEventListener('change', e => {
    const tp = e.target.value;
    isiKategoriModal(tp);
    // Otomatis sarankan status "Belum Lunas" jika user memilih Hutang atau Piutang
    $('#f-status').value = (tp === 'Hutang' || tp === 'Piutang') ? 'Belum Lunas' : 'Lunas';
  });

  $('#f-ket').addEventListener('input', () => { $('#err-ket').textContent = ''; });
  $('#f-nominal').addEventListener('input', e => {
    $('#err-nominal').textContent = '';
    $('#f-nominal-preview').textContent = e.target.value ? formatRupiah(e.target.value) : '';
  });

  function bukaModal(id = '') {
    form.reset();
    $('#err-ket').textContent = ''; $('#err-nominal').textContent = ''; $('#f-nominal-preview').textContent = '';
    const rec = id ? getTxs().find(t => t.id === id) : null;
    $('#tx-modal-title').textContent = rec ? 'Edit Transaksi' : 'Catat Transaksi Baru';
    $('#f-id').value = rec ? rec.id : '';
    const tipe = rec ? rec.tipe : 'Pemasukan';
    $('#f-tipe').value = tipe;
    isiKategoriModal(tipe);
    $('#f-tanggal').value = rec ? rec.tanggal : tglMundur(0);
    $('#f-status').value = rec ? (rec.status || 'Lunas') : 'Lunas';
    if (rec) {
      $('#f-kategori').value = rec.kategori;
      $('#f-ket').value = rec.keterangan;
      $('#f-nominal').value = rec.nominal;
      $('#f-nominal-preview').textContent = formatRupiah(rec.nominal);
    }
    $('#tx-modal').hidden = false;
  }

  $$('.js-open-add').forEach(b => b.addEventListener('click', () => bukaModal()));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const ket = $('#f-ket').value.trim();
    const nom = Number($('#f-nominal').value);
    if (!ket) { $('#err-ket').textContent = 'Keterangan wajib diisi.'; return; }
    if (!nom || nom <= 0) { $('#err-nominal').textContent = 'Nominal harus lebih dari 0.'; return; }

    const list = getTxs();
    const id = $('#f-id').value;
    const item = {
      id: id || 'T' + Date.now(),
      tanggal: $('#f-tanggal').value || tglMundur(0),
      tipe: $('#f-tipe').value,
      kategori: $('#f-kategori').value,
      status: $('#f-status').value,
      keterangan: ket,
      nominal: nom
    };

    if (id) {
      const idx = list.findIndex(t => t.id === id);
      if (idx > -1) list[idx] = item;
      addLog(`Mengubah ${item.tipe}: ${ket} (${formatRupiah(nom)})`, 'fa-pen');
      showToast('Transaksi berhasil diperbarui.');
    } else {
      list.unshift(item);
      addLog(`Mencatat ${item.tipe}: ${ket} (${formatRupiah(nom)})`, 'fa-plus');
      showToast(`${item.tipe} berhasil dicatat.`);
    }
    setData(KEYS.transaksi, list);
    $('#tx-modal').hidden = true;
    refreshAll();
  });

  $('#tx-body').addEventListener('click', e => {
    const ed = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    const lunas = e.target.closest('[data-lunas]');

    if (ed) bukaModal(ed.dataset.edit);
    if (lunas) {
      const list = getTxs();
      const target = list.find(t => t.id === lunas.dataset.lunas);
      if (target) {
        target.status = 'Lunas';
        setData(KEYS.transaksi, list);
        addLog(`Melunasi ${target.tipe}: ${target.keterangan} (${formatRupiah(target.nominal)})`, 'fa-circle-check');
        showToast(`${target.tipe} ditandai Lunas.`);
        refreshAll();
      }
    }
    if (del) {
      const list = getTxs();
      const target = list.find(t => t.id === del.dataset.del);
      if (target && confirm(`Hapus transaksi "${target.keterangan}"?`)) {
        setData(KEYS.transaksi, list.filter(t => t.id !== target.id));
        addLog(`Menghapus transaksi: ${target.keterangan}`, 'fa-trash');
        showToast('Transaksi dihapus.');
        refreshAll();
      }
    }
  });

  $('#tx-pager').addEventListener('click', e => {
    const b = e.target.closest('button[data-p]');
    if (b && !b.disabled) { S.page = +b.dataset.p; renderTable(); }
  });
  $('#tx-search').addEventListener('input', e => { S.q = e.target.value; S.page = 1; renderTable(); });
  $('#filter-tipe').addEventListener('change', e => { S.tipe = e.target.value; S.page = 1; isiFilterKat(); renderTable(); });
  $('#filter-status').addEventListener('change', e => { S.status = e.target.value; S.page = 1; renderTable(); });
  $('#filter-kategori').addEventListener('change', e => { S.kategori = e.target.value; S.page = 1; renderTable(); });
  $('#btn-clear-log').addEventListener('click', () => { setData(KEYS.log, []); renderLog(); });
  document.addEventListener('themechange', renderCharts);

  refreshAll();
}

/* =========================================================
   HALAMAN 3: LAPORAN KEUANGAN (FORMAT AKUNTANSI SEDERHANA)
   ========================================================= */
function initLaporan() {
  const prof = getData(KEYS.profil, { nama: 'Pemilik', usaha: 'Personal & Usaha', saldoAwal: 0 });
  $('#lap-nama-usaha').textContent = prof.usaha;

  const txs = getData(KEYS.transaksi, []);
  const now = new Date();
  const S = { tahun: now.getFullYear(), tipePeriode: 'bulan', bulan: now.getMonth(), status: '', tab: 'jurnal' };
  const charts = {};

  const tahunSet = new Set([now.getFullYear(), ...txs.map(t => +t.tanggal.slice(0, 4))]);
  $('#filter-tahun').innerHTML = [...tahunSet].sort((a, b) => b - a).map(y => `<option value="${y}">${y}</option>`).join('');
  $('#filter-tahun').value = String(S.tahun);
  $('#filter-bulan').innerHTML = BULAN.map((b, i) => `<option value="${i}" ${i === S.bulan ? 'selected' : ''}>${b}</option>`).join('');

  function getFilteredTx() {
    return txs.filter(t => {
      const y = +t.tanggal.slice(0, 4);
      const m = +t.tanggal.slice(5, 7) - 1;
      if (y !== S.tahun) return false;
      if (S.tipePeriode === 'bulan' && m !== S.bulan) return false;
      if (S.status && (t.status || 'Lunas') !== S.status) return false;
      return true;
    }).sort((a, b) => a.kategori.localeCompare(b.kategori) || a.tanggal.localeCompare(b.tanggal));
  }

  // Hitung Saldo Awal Periode (Saldo Awal Profil + mutasi transaksi sebelum periode terpilih)
  function getSaldoAwalPeriode() {
    const batas = S.tipePeriode === 'tahun'
      ? `${S.tahun}-01-01`
      : `${S.tahun}-${pad(S.bulan + 1)}-01`;
    const txSebelum = txs.filter(t => t.tanggal < batas);
    return hitungKeuangan(txSebelum, Number(prof.saldoAwal) || 0).saldoKas;
  }

  function render() {
    const data = getFilteredTx();
    const saldoAwalPeriode = getSaldoAwalPeriode();
    const r = hitungKeuangan(data, saldoAwalPeriode);

    const periodeTxt = S.tipePeriode === 'tahun' ? `Tahun ${S.tahun}` : `${BULAN[S.bulan]} ${S.tahun}`;
    $('#acc-doc-title').textContent = 'Laporan Keuangan';
    $('#acc-doc-entity').textContent = `Entitas: ${prof.usaha} (Pemilik: ${prof.nama || '-'})`;
    $('#acc-doc-period').textContent = `Periode: ${periodeTxt}`;
    $('#acc-doc-date').textContent = `Dicetak: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}`;

    $('#summary-cards').innerHTML = `
      <div class="card kpi"><span class="kpi-ico"><i class="fa-solid fa-wallet"></i></span><small>Saldo Awal Kas</small><strong>${formatRupiah(saldoAwalPeriode)}</strong></div>
      <div class="card kpi"><span class="kpi-ico"><i class="fa-solid fa-arrow-trend-up"></i></span><small>Pemasukan (Lunas)</small><strong>${formatRupiah(r.masuk)}</strong></div>
      <div class="card kpi"><span class="kpi-ico"><i class="fa-solid fa-arrow-trend-down"></i></span><small>Pengeluaran (Lunas)</small><strong>${formatRupiah(r.keluar)}</strong></div>
      <div class="card kpi"><span class="kpi-ico"><i class="fa-solid fa-sack-dollar"></i></span><small>Saldo Akhir Kas</small><strong class="${r.saldoKas < 0 ? 'neg' : ''}">${formatRupiah(r.saldoKas)}</strong></div>
    `;

    if (S.tab === 'jurnal') {
      $('#tbl-head').innerHTML = `
        <tr>
          <th>Kode &amp; Nama Akun</th>
          <th>Tanggal Transaksi</th>
          <th>Keterangan</th>
          <th>Tipe</th>
          <th>Status Pembayaran</th>
          <th class="num-cell">Debit (Masuk)</th>
          <th class="num-cell">Kredit (Keluar)</th>
        </tr>`;

      $('#tbl-body').innerHTML = data.length ? data.map(t => {
        const nom = Number(t.nominal) || 0;
        const isDebit = t.tipe === 'Pemasukan' || t.tipe === 'Piutang';
        return `
          <tr>
            <td><strong>${esc(t.kategori)}</strong></td>
            <td>${formatTanggal(t.tanggal)}</td>
            <td>${esc(t.keterangan)}</td>
            <td>${badgeTipe(t.tipe)}</td>
            <td>${badgeStatus(t.status)}</td>
            <td class="num-cell">${isDebit ? formatRupiah(nom) : '-'}</td>
            <td class="num-cell ${!isDebit ? 'neg' : ''}">${!isDebit ? formatRupiah(nom) : '-'}</td>
          </tr>`;
      }).join('')
      : `<tr><td colspan="7" class="empty-state">Tidak ada transaksi pada periode ini.</td></tr>`;
    } else {
      $('#tbl-head').innerHTML = `
        <tr>
          <th>Kode &amp; Nama Akun</th>
          <th>Klasifikasi</th>
          <th class="num-cell">Frekuensi</th>
          <th class="num-cell">Lunas</th>
          <th class="num-cell">Belum Lunas</th>
          <th class="num-cell">Total Nominal</th>
        </tr>`;

      const map = {};
      data.forEach(t => {
        const key = t.tipe + '|' + t.kategori;
        if (!map[key]) map[key] = { tipe: t.tipe, kategori: t.kategori, count: 0, lunas: 0, belum: 0 };
        const nom = Number(t.nominal) || 0;
        map[key].count++;
        if ((t.status || 'Lunas') === 'Lunas') map[key].lunas += nom;
        else map[key].belum += nom;
      });
      const rows = Object.values(map).sort((a, b) => a.kategori.localeCompare(b.kategori));

      $('#tbl-body').innerHTML = rows.length ? rows.map(row => `
        <tr>
          <td><strong>${esc(row.kategori)}</strong></td>
          <td>${badgeTipe(row.tipe)}</td>
          <td class="num-cell">${row.count}x</td>
          <td class="num-cell">${formatRupiah(row.lunas)}</td>
          <td class="num-cell">${formatRupiah(row.belum)}</td>
          <td class="num-cell">${formatRupiah(row.lunas + row.belum)}</td>
        </tr>`).join('')
      : `<tr><td colspan="6" class="empty-state">Tidak ada transaksi pada periode ini.</td></tr>`;
    }

    // Ringkasan Total Akuntansi (Saldo Awal + Pemasukan - Pengeluaran = Saldo Akhir)
    $('#acc-summary-box').innerHTML = `
      <div class="acc-row"><span>Saldo Awal Kas</span><strong>${formatRupiah(saldoAwalPeriode)}</strong></div>
      <div class="acc-row"><span>Total Pemasukan (Lunas)</span><strong>+ ${formatRupiah(r.masuk)}</strong></div>
      <div class="acc-row"><span>Total Pengeluaran (Lunas)</span><strong class="neg">- ${formatRupiah(r.keluar)}</strong></div>
      <div class="acc-row"><span>Piutang Belum Lunas</span><span>${formatRupiah(r.piutangAktif)}</span></div>
      <div class="acc-row"><span>Hutang Belum Lunas</span><span>${formatRupiah(r.hutangAktif)}</span></div>
      <div class="acc-row total"><span>Saldo Akhir Kas (Sisa Dana)</span><span class="${r.saldoKas < 0 ? 'neg' : ''}">${formatRupiah(r.saldoKas)}</span></div>
    `;

    // Render Grafik
    if (typeof Chart !== 'undefined') {
      applyChartTheme();
      Object.values(charts).forEach(c => c && c.destroy());
      const mIn = Array(12).fill(0), mOut = Array(12).fill(0);
      txs.filter(t => +t.tanggal.slice(0, 4) === S.tahun).forEach(t => {
        const idx = +t.tanggal.slice(5, 7) - 1;
        const rBln = hitungKeuangan([t], 0);
        mIn[idx] += rBln.masuk;
        mOut[idx] += rBln.keluar;
      });
      $('#line-title').textContent = `Arus Kas Masuk vs Keluar (${S.tahun})`;
      charts.line = new Chart($('#chart-line'), {
        type: 'line',
        data: {
          labels: BULAN_S,
          datasets: [
            { label: 'Kas Masuk', data: mIn, borderColor: warnaMasukGaris(), backgroundColor: 'rgba(122,215,240,.3)', fill: true, tension: .35 },
            { label: 'Kas Keluar', data: mOut, borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,.1)', fill: true, tension: .35 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
      });

      const mapOut = {};
      data.filter(t => t.tipe === 'Pengeluaran').forEach(t => { mapOut[t.kategori] = (mapOut[t.kategori] || 0) + Number(t.nominal); });
      const outKeys = Object.keys(mapOut);
      charts.donut = new Chart($('#chart-donut'), {
        type: 'doughnut',
        data: {
          labels: outKeys.length ? outKeys : ['Kosong'],
          datasets: [{ data: outKeys.length ? Object.values(mapOut) : [1], backgroundColor: PALETTE, borderWidth: 0 }]
        },
        options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom' } } }
      });
    }
  }

  $('#filter-tahun').addEventListener('change', e => { S.tahun = +e.target.value; render(); });
  $('#filter-tipe-periode').addEventListener('change', e => {
    S.tipePeriode = e.target.value;
    $('#wrap-bulan').hidden = S.tipePeriode === 'tahun';
    render();
  });
  $('#filter-bulan').addEventListener('change', e => { S.bulan = +e.target.value; render(); });
  $('#filter-lap-status').addEventListener('change', e => { S.status = e.target.value; render(); });

  $$('[role="tab"]').forEach(t => t.addEventListener('click', () => {
    S.tab = t.dataset.tab;
    $$('[role="tab"]').forEach(b => b.setAttribute('aria-selected', String(b === t)));
    render();
  }));

  $('#btn-csv').addEventListener('click', () => {
    const data = getFilteredTx();
    const saldoAwalPeriode = getSaldoAwalPeriode();
    const r = hitungKeuangan(data, saldoAwalPeriode);
    const periode = S.tipePeriode === 'tahun' ? String(S.tahun) : `${S.tahun}-${pad(S.bulan + 1)}`;
    const q = v => typeof v === 'number' ? v : '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [
      ['Kode & Nama Akun', 'Tanggal Transaksi', 'Keterangan', 'Tipe', 'Status Pembayaran', 'Debit (Masuk)', 'Kredit (Keluar)'],
      ...data.map(t => {
        const nom = Number(t.nominal) || 0;
        const isDebit = t.tipe === 'Pemasukan' || t.tipe === 'Piutang';
        return [t.kategori, t.tanggal, t.keterangan, t.tipe, t.status || 'Lunas', isDebit ? nom : 0, !isDebit ? nom : 0];
      }),
      [],
      ['', '', '', '', 'Saldo Awal Kas', saldoAwalPeriode, ''],
      ['', '', '', '', 'Total Pemasukan (Lunas)', r.masuk, ''],
      ['', '', '', '', 'Total Pengeluaran (Lunas)', '', r.keluar],
      ['', '', '', '', 'Piutang Belum Lunas', r.piutangAktif, ''],
      ['', '', '', '', 'Hutang Belum Lunas', '', r.hutangAktif],
      ['', '', '', '', 'Saldo Akhir Kas (Sisa Dana)', r.saldoKas, '']
    ];
    const csv = '\uFEFF' + lines.map(l => l.map(q).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `laporan-keuangan-${periode}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('File CSV berhasil diunduh.');
  });

  $('#btn-print').addEventListener('click', () => window.print());
  document.addEventListener('themechange', render);

  render();
}

/* =========================================================
   HALAMAN 4: PROFIL & SALDO AWAL
   ========================================================= */
function initProfil() {
  const prof = getData(KEYS.profil, {});
  $('#p-nama').value = prof.nama || '';
  $('#p-usaha').value = prof.usaha || '';
  $('#p-jenis').value = prof.jenis || 'Personal / Pribadi';
  $('#p-saldo').value = prof.saldoAwal ?? 0;
  const prevSaldo = () => { $('#p-saldo-preview').textContent = $('#p-saldo').value ? formatRupiah($('#p-saldo').value) : ''; };
  $('#p-saldo').addEventListener('input', prevSaldo);
  prevSaldo();

  $('#profil-form').addEventListener('submit', e => {
    e.preventDefault();
    const nama = $('#p-nama').value.trim() || 'Pemilik';
    const usaha = $('#p-usaha').value.trim() || 'Keuangan Pribadi';
    const jenis = $('#p-jenis').value;
    const saldoAwal = Number($('#p-saldo').value) || 0;
    setData(KEYS.profil, { nama, usaha, jenis, saldoAwal });
    addLog(`Profil diperbarui: ${usaha} (Saldo awal ${formatRupiah(saldoAwal)})`, 'fa-user-check');
    showToast('Profil & saldo awal disimpan!');
    setTimeout(() => navigate('dashboard.html'), 600);
  });

  $('#btn-clear-all').addEventListener('click', () => {
    if (confirm('Hapus SEMUA transaksi dan riwayat? Profil dan saldo awal tetap.')) {
      setData(KEYS.transaksi, []);
      setData(KEYS.log, []);
      setData(KEYS.seeded, true);
      addLog('Semua transaksi dikosongkan', 'fa-eraser');
      showToast('Semua transaksi dikosongkan.');
    }
  });

  $('#btn-backup').addEventListener('click', () => {
    const paket = { versi: 2, dibuat: new Date().toISOString(), profil: getData(KEYS.profil, {}), transaksi: getData(KEYS.transaksi, []) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(paket, null, 2)], { type: 'application/json' }));
    a.download = `akuntaku-cadangan-${tglMundur(0)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast('Cadangan data diunduh.');
  });

  $('#btn-restore').addEventListener('click', () => $('#file-restore').click());
  $('#file-restore').addEventListener('change', e => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.transaksi)) throw new Error();
        setData(KEYS.transaksi, d.transaksi);
        if (d.profil) setData(KEYS.profil, d.profil);
        setData(KEYS.seeded, true);
        showToast('Data berhasil dipulihkan.');
        setTimeout(() => location.reload(), 600);
      } catch (err) {
        showToast('File cadangan tidak valid.', 'error');
      }
    };
    r.readAsText(f);
    e.target.value = '';
  });

  $('#btn-reset-demo').addEventListener('click', () => {
    if (confirm('Kembalikan seluruh data transaksi ke data contoh awal?')) {
      seedData(true);
      showToast('Data contoh berhasil dipulihkan.');
      setTimeout(() => location.reload(), 500);
    }
  });
}

/* =========================================================
   BOOT
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  seedData();
  renderNavbar();
  renderFooter();
  applyTheme(getData(KEYS.theme, 'light'));
  initGlobalUI();
  const map = { home: initHome, dashboard: initDashboard, laporan: initLaporan, profil: initProfil };
  const fn = map[document.body.dataset.page];
  if (fn) fn();
});