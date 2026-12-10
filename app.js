const WARNA = ['#e6e9ff', '#bac4ff', '#8b98f5', '#5b63e0', '#34309f'];
const LABEL = { agb_mean: ['AGB rata-rata', 'Mg/ha'], bio_Mg: ['Biomassa total', 'Mg'], karbon_Mg: ['Karbon', 'Mg C'], co2e_Mg: ['CO2e', 'Mg'] };
const $ = id => document.getElementById(id);
const hp = () => matchMedia('(max-width: 860px)').matches;
const fmt = v => v == null || Number.isNaN(v) ? 'tidak ada data' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 });
const ringkas = v => Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const cap = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
const prop = l => l.feature.properties;
const nama = l => `${cap(prop(l).kecamatan)} (${cap(prop(l).kabupaten)})`;
const jumlah = (arr, k) => arr.reduce((s, l) => s + (prop(l)[k] || 0), 0);
// AGB digabung sebagai biomassa / luas dihitung (rata-rata tertimbang)
const gabung = (arr, k) => k === 'agb_mean' ? jumlah(arr, 'bio_Mg') / jumlah(arr, 'luas_hit_ha') : jumlah(arr, k);
const pilHtml = rows => rows.map(([a, v]) => `<li><span>${a}</span><b>${v}</b></li>`).join('');
const batang = (a, t, w) => `<div class="baris"><span>${a}</span><b>${t}</b><span class="bar"><i style="--w:${w}%"></i></span></div>`;
const map = L.map('map', { scrollWheelZoom: false, zoomControl: false, zoomSnap: .25 }).setView([-2.5, 106.9], 8);
L.control.zoom({ position: 'bottomleft' }).addTo(map);

// Peta dasar tanpa API key. "Polos" berarti tanpa tile agar tampil bersih seperti dasbor.
const DASAR = {
  satelit: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Esri, Maxar, Earthstar Geographics', maxZoom: 18 }),
  topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap, SRTM | OpenTopoMap', subdomains: 'abc', maxZoom: 17 })
};
let dasar = DASAR.satelit.addTo(map);
$('dasar').onclick = e => {
  const k = e.target.dataset.d;
  if (!k) return;
  map.removeLayer(dasar);
  dasar = DASAR[k].addTo(map);
  [...$('dasar').children].forEach(b => b.setAttribute('aria-pressed', b === e.target));
};

const legend = L.control({ position: 'bottomright' });
legend.onAdd = () => L.DomUtil.create('div', 'legend');
legend.addTo(map);

let layer, kunci = 'agb_mean', terpilih = null, batas = [], tanda = null;
const semua = () => layer.getLayers();
const tampil = () => semua().filter(l => !$('kab').value || prop(l).kabupaten === $('kab').value);
const zoom = arr => map.fitBounds(L.featureGroup(arr).getBounds(), { padding: [30, 30], maxZoom: 11 });

function gaya(l) {
  const v = prop(l)[kunci], dipilih = l === terpilih;
  l.setStyle({
    fillColor: v == null ? '#d5d8ea' : WARNA[batas.filter(b => v > b).length],
    fillOpacity: tampil().includes(l) ? .92 : .18,
    color: dipilih ? '#ff8a3d' : '#fff',
    weight: dipilih ? 3 : 1.2
  });
  if (dipilih) l.bringToFront();
}

function tombol(isi, aksi) {
  const b = document.createElement('button');
  b.innerHTML = isi;
  b.onclick = aksi;
  return b;
}

function gambar() {
  const nilai = semua().map(l => prop(l)[kunci]).filter(v => v != null).sort((a, b) => a - b);
  batas = [.2, .4, .6, .8].map(q => nilai[Math.floor(q * (nilai.length - 1))]);
  semua().forEach(gaya);
  const [label, unit] = LABEL[kunci];
  const tepi = [nilai[0], ...batas, nilai.at(-1)];
  legend.getContainer().innerHTML = `<b>${label}</b> (${unit})` +
    WARNA.map((c, i) => `<div><i style="background:${c}"></i>${ringkas(tepi[i])} - ${ringkas(tepi[i + 1])}</div>`).join('');

  const aktif = tampil();
  $('jumlah').textContent = `${aktif.length} dari ${semua().length} kecamatan`;
  $('total').innerHTML = pilHtml([
    ['AGB (Mg/ha)', fmt(gabung(aktif, 'agb_mean'))], ['Biomassa (Mg)', ringkas(jumlah(aktif, 'bio_Mg'))],
    ['Karbon (Mg C)', ringkas(jumlah(aktif, 'karbon_Mg'))], ['CO2e (Mg)', ringkas(jumlah(aktif, 'co2e_Mg'))],
    ['Luas (ha)', ringkas(jumlah(aktif, 'luas_ha'))]]);

  const kab = [...new Set(semua().map(l => prop(l).kabupaten))].sort()
    .map(k => [k, gabung(semua().filter(l => prop(l).kabupaten === k), kunci)]);
  const maks = Math.max(...kab.map(d => d[1])), total = kab.reduce((s, d) => s + d[1], 0);
  $('judulKab').textContent = `Sebaran ${label}`;
  $('catat').textContent = kunci === 'agb_mean' ? 'Cincin membandingkan dengan kabupaten/kota tertinggi.' : 'Cincin menunjukkan porsi dari total Kepulauan Bangka Belitung.';
  $('kabList').replaceChildren(...kab.map(([k, v]) => {
    const p = 100 * (kunci === 'agb_mean' ? v / maks : v / total);
    const b = tombol(`<i class="cincin" style="--p:${p.toFixed(1)}"><em>${Math.round(p)}%</em></i><span><b>${ringkas(v)}</b>${cap(k)}</span>`,
      () => { $('kab').value = $('kab').value === k ? '' : k; saring(); });
    b.title = `${cap(k)}: ${fmt(v)} ${unit}`;
    b.setAttribute('aria-pressed', $('kab').value === k);
    return b;
  }));

  const urut = aktif.filter(l => prop(l)[kunci] != null).sort((a, b) => prop(b)[kunci] - prop(a)[kunci]);
  $('judul').textContent = `Peringkat ${label}`;
  $('rank').replaceChildren(...urut.map((l, i) => {
    const li = document.createElement('li');
    const b = tombol(`<em>${i + 1}</em><span>${cap(prop(l).kecamatan)}</span><b>${ringkas(prop(l)[kunci])}</b>` +
      `<span class="bar" style="grid-column:2/-1"><i style="--w:${100 * prop(l)[kunci] / prop(urut[0])[kunci]}%"></i></span>`, () => pilih(l));
    b.title = nama(l);
    if (l === terpilih) b.setAttribute('aria-current', 'true');
    li.append(b);
    return li;
  }));
  rincian();
}

function rincian() {
  if (tanda) { map.removeLayer(tanda); tanda = null; }
  if (!terpilih) { $('info').innerHTML = '<h2>Detail kecamatan</h2><p>Pilih kecamatan di peta atau di peringkat.</p>'; return; }
  const p = prop(terpilih), [label, unit] = LABEL[kunci];
  const maksAgb = Math.max(...semua().map(l => prop(l).agb_mean));
  $('info').innerHTML = `<h2>${cap(p.kecamatan)}</h2><p class="sub">${cap(p.kabupaten)}</p>` +
    `<span class="metrik">${label}</span><div class="angka">${fmt(p[kunci])}<small>${unit}</small></div>` +
    batang('AGB relatif tertinggi', `${fmt(p.agb_mean)} Mg/ha`, 100 * p.agb_mean / maksAgb) +
    batang('Cakupan data', `${fmt(p.cakupan)}%`, p.cakupan) +
    '<ul class="daftar">' + pilHtml([['Biomassa (Mg)', fmt(p.bio_Mg)], ['Karbon (Mg C)', fmt(p.karbon_Mg)],
      ['CO2e (Mg)', fmt(p.co2e_Mg)], ['Luas (ha)', fmt(p.luas_ha)]]) + '</ul>';
  tanda = L.marker(terpilih.getBounds().getCenter(), {
    interactive: false, keyboard: false,
    icon: L.divIcon({ className: 'callout', iconSize: [0, 0],
      html: `<div class="call"><span class="ikon"></span><span><b>${fmt(p[kunci])} <small>${unit}</small></b><span>${cap(p.kecamatan)}</span></span></div>` })
  }).addTo(map);
}

function pilih(l) {
  terpilih = l;
  semua().forEach(gaya);
  gambar();
  zoom([l]);
  if (hp()) $('info').scrollIntoView({ behavior: 'smooth' });
}

function saring() { terpilih = null; gambar(); zoom(tampil()); }

function ekspor() {
  const kolom = ['kabupaten', 'kecamatan', 'luas_ha', 'agb_mean', 'bio_Mg', 'karbon_Mg', 'co2e_Mg', 'cakupan'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const isi = [kolom.join(','), ...tampil().map(l => kolom.map(k => q(prop(l)[k])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + isi], { type: 'text/csv' }));
  a.download = 'agb_kecamatan.csv';
  a.click();
}

// Opsional: akurasi_model.csv dari notebook
fetch('akurasi_model.csv').then(r => r.ok ? r.text() : Promise.reject()).then(t => {
  const [head, ...rows] = t.trim().split(/\r?\n/).map(r => r.split(','));
  const sp = rows.find(r => r[0].includes('spatial'));
  const v = k => fmt(Number(sp[head.indexOf(k)]));
  $('akurasi').innerHTML = `<dt>R2</dt><dd>${v('R2')}</dd><dt>r</dt><dd>${v('r')}</dd><dt>RMSE (Mg/ha)</dt><dd>${v('RMSE')}</dd>`;
}).catch(() => {});

fetch('agb_per_kecamatan.geojson')
  .then(r => { if (!r.ok) throw new Error(); return r.json(); })
  .then(data => {
    layer = L.geoJSON(data, {
      onEachFeature: (f, l) => {
        l.on({
          click: () => pilih(l),
          mouseover: () => { if (l !== terpilih) { l.setStyle({ color: '#6a5af9', weight: 2.5 }); l.bringToFront(); } },
          mouseout: () => { gaya(l); if (terpilih) terpilih.bringToFront(); }
        });
        if (!hp()) l.bindTooltip(cap(f.properties.kecamatan), { sticky: true });
      }
    }).addTo(map);
    [...new Set(semua().map(l => prop(l).kabupaten))].sort().forEach(k => $('kab').append(new Option(cap(k), k)));
    semua().forEach(l => $('daftar').append(new Option(nama(l))));
    gambar();
    zoom(semua());
    $('tabs').onclick = e => {
      if (!e.target.dataset.k) return;
      kunci = e.target.dataset.k;
      [...$('tabs').children].forEach(b => b.setAttribute('aria-pressed', b === e.target));
      gambar();
    };
    $('kab').onchange = saring;
    $('cari').onchange = e => {
      const hit = semua().find(l => nama(l) === e.target.value);
      if (hit) { $('kab').value = ''; pilih(hit); }
    };
    $('ekspor').onclick = ekspor;
  })
  .catch(() => { $('jumlah').textContent = 'Data gagal dimuat: cek agb_per_kecamatan.geojson'; });
