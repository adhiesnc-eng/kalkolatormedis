import { kirimRiwayatKeFirebase, ambilRiwayatDariFirebase } from "./firebase.js";

let dataObat = {};

document.addEventListener("DOMContentLoaded", async () => {
  perbaruiStatusJaringan();
  daftarkanServiceWorker();
  await muatDataObat();
  pulihkanInputTerakhir();
  hitungInfus();
  hitungGCS();
  hitungIMT();
  renderRiwayat();

  if (navigator.onLine) {
    await sinkronkanAntreanFirebase();
    await tarikRiwayatCloud();
  }
});

window.addEventListener("online", async () => {
  perbaruiStatusJaringan();
  await sinkronkanAntreanFirebase();
  await tarikRiwayatCloud();
});

window.addEventListener("offline", () => {
  perbaruiStatusJaringan();
});

function perbaruiStatusJaringan() {
  const pill = document.getElementById("statusJaringan");
  if (!pill) return;
  if (navigator.onLine) {
    pill.textContent = "● ONLINE";
    pill.className = "status-pill online";
  } else {
    pill.textContent = "● OFFLINE";
    pill.className = "status-pill offline";
  }
}

function daftarkanServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("SW gagal didaftarkan:", err);
    });
  }
}

function animasikanUlang(el) {
  if (!el || el.style.display === "none") return;
  el.style.animation = "none";
  void el.offsetWidth;
  el.style.animation = "";
}

async function muatDataObat() {
  const cached = StorageManager.getObatCache();
  if (cached) {
    dataObat = cached;
    isiDropdownObat();
  }

  try {
    const res = await fetch("./obat.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Respon obat.json tidak valid");
    const json = await res.json();
    dataObat = json;
    StorageManager.saveObatCache(json);
    isiDropdownObat();
  } catch (err) {
    if (!cached) {
      dataObat = {
        pct: {
          nama: "Paracetamol",
          tipe: "rentang_kg",
          minMgKg: 10,
          maxMgKg: 15,
          frekuensi: "Tiap 4–6 jam (Max 4x/hari)",
          sediaan: [
            { label: "Sirup 120 mg/5 mL", mgPerMl: 24, desimal: 1 },
            { label: "Drop 100 mg/mL", mgPerMl: 100, desimal: 2 }
          ]
        }
      };
      isiDropdownObat();
    }
  }
}

function isiDropdownObat() {
  const select = document.getElementById("jenisObat");
  if (!select) return;
  const nilaiLama = select.value;
  select.innerHTML = "";

  Object.entries(dataObat).forEach(([key, item]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = item.nama;
    select.appendChild(opt);
  });

  if (nilaiLama && dataObat[nilaiLama]) {
    select.value = nilaiLama;
  }
  hitungObat();
}

window.switchTab = function switchTab(tabId, btn) {
  document.querySelectorAll(".tab-content").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach((el) => el.classList.remove("active"));
  document.getElementById("tab-" + tabId).classList.add("active");
  btn.classList.add("active");
  if (tabId === "riwayat") renderRiwayat();
};

function showToast(msg) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "show";
  setTimeout(() => {
    t.className = "";
  }, 2400);
}

// 1. DOSIS OBAT ANAK
window.hitungObat = function hitungObat() {
  const bb = parseFloat(document.getElementById("bbAnak").value);
  const kode = document.getElementById("jenisObat").value;
  const box = document.getElementById("hasilObat");
  const item = dataObat[kode];

  StorageManager.saveLastInput({
    bbAnak: document.getElementById("bbAnak").value,
    jenisObat: kode
  });

  if (!bb || bb <= 0 || !item) {
    box.style.display = "none";
    return;
  }

  const sudahTampil = box.style.display === "block";
  box.style.display = "block";

  let minMg = 0;
  let maxMg = 0;

  if (item.tipe === "rentang_kg") {
    minMg = bb * item.minMgKg;
    maxMg = bb * item.maxMgKg;
  } else if (item.tipe === "harian_bagi_3" || item.tipe === "harian_bagi_2") {
    const bagi = item.bagi || 3;
    minMg = (bb * item.minMgKgHari) / bagi;
    maxMg = (bb * item.maxMgKgHari) / bagi;
  }

  const teksMg =
    Math.round(minMg) === Math.round(maxMg)
      ? `${Math.round(minMg)} mg / kali`
      : `${Math.round(minMg)} – ${Math.round(maxMg)} mg / kali`;

  let html = `
    <div class="result-item">
      <span class="result-label">Dosis per Pemberian</span>
      <span class="result-val">${teksMg}</span>
    </div>
  `;

  (item.sediaan || []).forEach((s) => {
    const mlMin = (minMg / s.mgPerMl).toFixed(s.desimal);
    const mlMax = (maxMg / s.mgPerMl).toFixed(s.desimal);
    const teksMl = mlMin === mlMax ? `${mlMin} mL` : `${mlMin} – ${mlMax} mL`;
    html += `
      <div class="result-item">
        <span class="result-label">${s.label}</span>
        <span class="result-val">${teksMl}</span>
      </div>
    `;
  });

  html += `
    <div class="result-item">
      <span class="result-label">Frekuensi</span>
      <span class="result-val">${item.frekuensi || "-"}</span>
    </div>
  `;

  box.innerHTML = html;
  if (sudahTampil) animasikanUlang(box);
};

window.salinHasilObat = function salinHasilObat() {
  const bb = document.getElementById("bbAnak").value;
  const kode = document.getElementById("jenisObat").value;
  const box = document.getElementById("hasilObat");
  if (!bb || box.style.display === "none") {
    showToast("Hitung dosis terlebih dahulu!");
    return;
  }
  const namaObat = dataObat[kode]?.nama || kode;
  const teks = `*Dosis ${namaObat} (BB ${bb} kg)*\n` + box.innerText;
  navigator.clipboard.writeText(teks).then(() => showToast("Hasil disalin ke clipboard"));
};

// 2. TETESAN INFUS
window.hitungInfus = function hitungInfus() {
  const vol = parseFloat(document.getElementById("volInfus").value);
  const jam = parseFloat(document.getElementById("jamInfus").value);
  const faktor = parseInt(document.getElementById("faktorTetes").value, 10);
  const box = document.getElementById("hasilInfus");

  if (!vol || !jam || jam <= 0) {
    box.innerHTML = '<div class="result-label">Masukkan volume dan waktu yang valid.</div>';
    return;
  }

  const tpm = Math.round((vol * faktor) / (jam * 60));
  const mlPerJam = (vol / jam).toFixed(1);

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Tetesan</span><span class="result-val">${tpm} tpm</span></div>
    <div class="result-item"><span class="result-label">Kecepatan</span><span class="result-val">${mlPerJam} mL/jam</span></div>
  `;
  animasikanUlang(box);
};

// 3. GCS
window.hitungGCS = function hitungGCS() {
  const e = parseInt(document.getElementById("gcsE").value, 10);
  const v = parseInt(document.getElementById("gcsV").value, 10);
  const m = parseInt(document.getElementById("gcsM").value, 10);
  const total = e + v + m;
  let ket = "Cedera Kepala Berat";
  if (total >= 14) ket = "Sadar Baik / Ringan";
  else if (total >= 9) ket = "Cedera Kepala Sedang";

  const box = document.getElementById("hasilGCS");
  box.innerHTML = `
    <div class="result-item"><span class="result-label">Total Skor GCS</span><span class="result-val">${total} (E${e} V${v} M${m})</span></div>
    <div class="result-item"><span class="result-label">Interpretasi</span><span class="result-val">${ket}</span></div>
  `;
  animasikanUlang(box);
};

// 4. IMT & HPL
window.hitungIMT = function hitungIMT() {
  const bb = parseFloat(document.getElementById("bbIMT").value);
  const tbCm = parseFloat(document.getElementById("tbIMT").value);
  const box = document.getElementById("hasilIMT");

  if (!bb || !tbCm || tbCm <= 0) {
    box.style.display = "none";
    return;
  }
  const sudahTampil = box.style.display === "block";
  box.style.display = "block";
  const tbM = tbCm / 100;
  const imt = bb / (tbM * tbM);
  let status = "Normal";
  if (imt < 18.5) status = "Kurus";
  else if (imt >= 25) status = "Obesitas";
  else if (imt >= 23) status = "Overweight";

  box.innerHTML = `
    <div class="result-item"><span class="result-label">IMT</span><span class="result-val">${imt.toFixed(1)} kg/m²</span></div>
    <div class="result-item"><span class="result-label">Kategori</span><span class="result-val">${status}</span></div>
  `;
  if (sudahTampil) animasikanUlang(box);
};

window.hitungHPL = function hitungHPL() {
  const val = document.getElementById("hpht").value;
  const box = document.getElementById("hasilHPL");
  if (!val) {
    box.style.display = "none";
    return;
  }
  const sudahTampil = box.style.display === "block";
  box.style.display = "block";
  const hpht = new Date(val);
  const hpl = new Date(hpht.getTime() + 280 * 24 * 60 * 60 * 1000);
  const diffDays = Math.floor((new Date() - hpht) / (1000 * 60 * 60 * 24));
  const mgg = Math.floor(diffDays / 7);
  const hr = diffDays % 7;

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Perkiraan Lahir</span><span class="result-val">${hpl.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</span></div>
    <div class="result-item"><span class="result-label">Usia Kehamilan</span><span class="result-val">${diffDays >= 0 ? `${mgg} mgg ${hr} hr` : "-"}</span></div>
  `;
  if (sudahTampil) animasikanUlang(box);
};

// 5. RIWAYAT LOKAL + FIREBASE SYNC
window.simpanKeRiwayat = async function simpanKeRiwayat() {
  const bb = parseFloat(document.getElementById("bbAnak").value);
  const kode = document.getElementById("jenisObat").value;
  const box = document.getElementById("hasilObat");

  if (!bb || bb <= 0 || box.style.display === "none") {
    showToast("Hitung dosis terlebih dahulu!");
    return;
  }

  const entry = StorageManager.tambahRiwayat({
    judul: `${dataObat[kode]?.nama || kode} (BB ${bb} kg)`,
    detail: box.innerText.replace(/\n+/g, " | "),
    synced: false
  });
  renderRiwayat();

  if (navigator.onLine) {
    try {
      const fbId = await kirimRiwayatKeFirebase(entry);
      StorageManager.tandaiTersinkron(entry.id, fbId);
      renderRiwayat();
      showToast("Tersimpan ke lokal & Firebase");
    } catch (e) {
      showToast("Tersimpan lokal (cek konfigurasi Firebase)");
    }
  } else {
    showToast("Offline: tersimpan lokal, auto-sync saat online");
  }
};

window.sinkronkanAntreanFirebase = async function sinkronkanAntreanFirebase() {
  if (!navigator.onLine) {
    showToast("Sedang offline, tidak bisa sinkron");
    return;
  }
  const pending = StorageManager.getBelumSync();
  for (const item of pending) {
    try {
      const fbId = await kirimRiwayatKeFirebase(item);
      StorageManager.tandaiTersinkron(item.id, fbId);
    } catch (e) {
      break;
    }
  }
  renderRiwayat();
};

window.tarikRiwayatCloud = async function tarikRiwayatCloud() {
  if (!navigator.onLine) return;
  try {
    const cloudList = await ambilRiwayatDariFirebase(25);
    if (!cloudList.length) return;

    const pending = StorageManager.getBelumSync();
    const existingIds = new Set(pending.map((p) => p.id));
    const filteredCloud = cloudList.filter((c) => !existingIds.has(c.id));
    const merged = [...pending, ...filteredCloud];
    StorageManager.setRiwayat(merged);
    renderRiwayat();
  } catch (e) {}
};

function renderRiwayat() {
  const listEl = document.getElementById("daftarRiwayat");
  if (!listEl) return;

  const list = StorageManager.getRiwayat();
  if (!list.length) {
    listEl.innerHTML = '<p style="color:#64748b;font-size:0.85rem;">Belum ada riwayat tersimpan.</p>';
    return;
  }

  listEl.innerHTML = list
    .map(
      (item) => `
    <div class="history-item">
      <div class="history-meta">
        <span>${item.waktu}</span>
        <span class="badge-sync ${item.synced ? "badge-synced" : "badge-pending"}">
          ${item.synced ? "Tersinkron" : "Menunggu Sync"}
        </span>
      </div>
      <div><strong>${item.judul}</strong></div>
      <div>${item.detail}</div>
    </div>
  `
    )
    .join("");
}

window.bersihkanRiwayat = function bersihkanRiwayat() {
  StorageManager.hapusRiwayat();
  renderRiwayat();
  showToast("Riwayat lokal dihapus");
};

function pulihkanInputTerakhir() {
  const last = StorageManager.getLastInput();
  if (!last) return;
  if (last.bbAnak) document.getElementById("bbAnak").value = last.bbAnak;
  if (last.jenisObat && dataObat[last.jenisObat]) {
    document.getElementById("jenisObat").value = last.jenisObat;
  }
  hitungObat();
}
