import { kirimRiwayatKeFirebase, ambilRiwayatDariFirebase } from "./firebase.js";

let dataObat = {};

document.addEventListener("DOMContentLoaded", async () => {
  perbaruiStatusJaringan();
  daftarkanServiceWorker();
  await muatDataObat();
  pulihkanInputTerakhir();
  hitungInfus();
  hitungBolusCairan();
  hitungGCS();
  hitungAPGAR();
  hitungIMT();
  hitungHPL();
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
          maxSekaliMg: 1000,
          maxHarianMg: 4000,
          kaliPerHari: 4,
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

window.filterDropdownObat = function filterDropdownObat() {
  const keyword = (document.getElementById("cariObat")?.value || "").trim().toLowerCase();
  const select = document.getElementById("jenisObat");
  if (!select) return;

  const nilaiLama = select.value;
  select.innerHTML = "";

  const entries = Object.entries(dataObat).filter(
    ([, item]) => !keyword || String(item.nama || "").toLowerCase().includes(keyword)
  );

  entries.forEach(([key, item]) => {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = item.nama;
    select.appendChild(opt);
  });

  if (nilaiLama && entries.some(([k]) => k === nilaiLama)) {
    select.value = nilaiLama;
  }

  hitungObat();
};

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

// 1. DOSIS OBAT ANAK + BATAS MAKSIMAL PER KALI & HARIAN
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
  let kenaBatasSekali = false;
  let kenaBatasHarian = false;

  if (item.tipe === "rentang_kg") {
    minMg = bb * item.minMgKg;
    maxMg = bb * item.maxMgKg;
  } else if (item.tipe === "harian_bagi_3" || item.tipe === "harian_bagi_2") {
    const bagi = item.bagi || 3;
    minMg = (bb * item.minMgKgHari) / bagi;
    maxMg = (bb * item.maxMgKgHari) / bagi;
  }

  if (typeof item.maxSekaliMg === "number" && item.maxSekaliMg > 0) {
    if (minMg > item.maxSekaliMg) {
      minMg = item.maxSekaliMg;
      kenaBatasSekali = true;
    }
    if (maxMg > item.maxSekaliMg) {
      maxMg = item.maxSekaliMg;
      kenaBatasSekali = true;
    }
  }

  const kaliPerHari =
    item.kaliPerHari ||
    (item.tipe === "harian_bagi_2" ? 2 : item.tipe === "harian_bagi_3" ? 3 : 1);

  let totalMinHari = minMg * kaliPerHari;
  let totalMaxHari = maxMg * kaliPerHari;

  if (typeof item.maxHarianMg === "number" && item.maxHarianMg > 0) {
    if (totalMinHari > item.maxHarianMg) {
      totalMinHari = item.maxHarianMg;
      kenaBatasHarian = true;
    }
    if (totalMaxHari > item.maxHarianMg) {
      totalMaxHari = item.maxHarianMg;
      kenaBatasHarian = true;
    }
  }

  const teksMg =
    Math.round(minMg) === Math.round(maxMg)
      ? `${Math.round(minMg)} mg / kali`
      : `${Math.round(minMg)} – ${Math.round(maxMg)} mg / kali`;

  const teksHariMg =
    Math.round(totalMinHari) === Math.round(totalMaxHari)
      ? `${Math.round(totalMinHari)} mg / hari`
      : `${Math.round(totalMinHari)} – ${Math.round(totalMaxHari)} mg / hari`;

  let html = `
    <div class="result-item">
      <span class="result-label">Dosis per Pemberian</span>
      <span class="result-val">${teksMg}</span>
    </div>
    <div class="result-item">
      <span class="result-label">Estimasi Total / Hari (${kaliPerHari}x)</span>
      <span class="result-val">${teksHariMg}${kenaBatasHarian ? " (Max)" : ""}</span>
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

  if (item.maxSekaliMg || item.maxHarianMg) {
    const infoBatas = [
      item.maxSekaliMg ? `Max/kali: ${item.maxSekaliMg} mg` : null,
      item.maxHarianMg ? `Max/hari: ${item.maxHarianMg} mg` : null
    ]
      .filter(Boolean)
      .join(" • ");

    html += `
      <div class="result-item">
        <span class="result-label">Batas Aman Referensi</span>
        <span class="result-val">${infoBatas}${kenaBatasSekali || kenaBatasHarian ? " (Dibatasi)" : ""}</span>
      </div>
    `;
  }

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

// 2. TETESAN INFUS & BOLUS CAIRAN (20 mL/kg)
window.hitungInfus = function hitungInfus() {
  const vol = parseFloat(document.getElementById("volInfus").value);
  const jam = parseFloat(document.getElementById("jamInfus").value);
  const faktor = parseInt(document.getElementById("faktorTetes").value, 10);
  const box = document.getElementById("hasilInfus");
  if (!box) return;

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

window.hitungBolusCairan = function hitungBolusCairan() {
  const bb = parseFloat(document.getElementById("bbBolus")?.value);
  const durasiMenit = parseFloat(document.getElementById("durasiBolus")?.value) || 20;
  const box = document.getElementById("hasilBolus");
  if (!box) return;

  if (!bb || bb <= 0 || durasiMenit <= 0) {
    box.style.display = "none";
    return;
  }

  const sudahTampil = box.style.display === "block";
  box.style.display = "block";

  const volumeMl = bb * 20;
  const mlPerJam = (volumeMl / (durasiMenit / 60)).toFixed(1);
  const tpmMakro = Math.round((volumeMl * 20) / durasiMenit);
  const tpmMikro = Math.round((volumeMl * 60) / durasiMenit);

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Volume Bolus (20 mL/kg)</span><span class="result-val">${Math.round(volumeMl)} mL</span></div>
    <div class="result-item"><span class="result-label">Kecepatan Infus/Pump</span><span class="result-val">${mlPerJam} mL/jam</span></div>
    <div class="result-item"><span class="result-label">Set Makro (20) / Mikro (60)</span><span class="result-val">${tpmMakro} / ${tpmMikro} tpm (${durasiMenit} mnt)</span></div>
  `;
  if (sudahTampil) animasikanUlang(box);
};

// 3. GCS & APGAR
window.hitungGCS = function hitungGCS() {
  const e = parseInt(document.getElementById("gcsE")?.value || "4", 10);
  const v = parseInt(document.getElementById("gcsV")?.value || "5", 10);
  const m = parseInt(document.getElementById("gcsM")?.value || "6", 10);
  const box = document.getElementById("hasilGCS");
  if (!box) return;

  const total = e + v + m;
  let ket = "Cedera Kepala Berat";
  if (total >= 14) ket = "Sadar Baik / Ringan";
  else if (total >= 9) ket = "Cedera Kepala Sedang";

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Total Skor GCS</span><span class="result-val">${total} (E${e} V${v} M${m})</span></div>
    <div class="result-item"><span class="result-label">Interpretasi</span><span class="result-val">${ket}</span></div>
  `;
  animasikanUlang(box);
};

window.hitungAPGAR = function hitungAPGAR() {
  const ids = ["apgA", "apgP", "apgG", "apgAct", "apgR"];
  const box = document.getElementById("hasilAPGAR");
  if (!box || !document.getElementById("apgA")) return;

  const total = ids.reduce((sum, id) => sum + parseInt(document.getElementById(id).value || "0", 10), 0);
  let kondisi = "Asfiksia Berat";
  if (total >= 7) kondisi = "Normal";
  else if (total >= 4) kondisi = "Asfiksia Sedang";

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Total Skor APGAR</span><span class="result-val">${total} / 10</span></div>
    <div class="result-item"><span class="result-label">Kondisi Bayi</span><span class="result-val">${kondisi}</span></div>
  `;
  animasikanUlang(box);
};

// 4. IMT & HPL
window.hitungIMT = function hitungIMT() {
  const bb = parseFloat(document.getElementById("bbIMT")?.value);
  const tbCm = parseFloat(document.getElementById("tbIMT")?.value);
  const box = document.getElementById("hasilIMT");
  if (!box) return;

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

function mulaiTanggalLokal(dateInputVal) {
  if (!dateInputVal) return null;
  const [y, m, d] = String(dateInputVal).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function hariIniLokal() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function formatTanggalID(dateObj) {
  return dateObj.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

window.gantiModeHPL = function gantiModeHPL() {
  const mode = document.getElementById("modeHPL")?.value || "hpht";
  const wrapHPHT = document.getElementById("inputHPHTWrap");
  const wrapUK = document.getElementById("inputUKWrap");
  const tglPeriksa = document.getElementById("tglPeriksaHPL");

  if (wrapHPHT) wrapHPHT.style.display = mode === "hpht" ? "block" : "none";
  if (wrapUK) wrapUK.style.display = mode === "uk" ? "block" : "none";

  if (mode === "uk" && tglPeriksa && !tglPeriksa.value) {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    tglPeriksa.value = `${yyyy}-${mm}-${dd}`;
  }

  hitungHPL();
};

window.hitungHPL = function hitungHPL() {
  const box = document.getElementById("hasilHPL");
  if (!box) return;

  const mode = document.getElementById("modeHPL")?.value || "hpht";
  const hariMs = 24 * 60 * 60 * 1000;
  const today = hariIniLokal();

  let hphtDate = null;

  if (mode === "hpht") {
    const val = document.getElementById("hpht")?.value;
    if (!val) {
      box.style.display = "none";
      return;
    }
    hphtDate = mulaiTanggalLokal(val);
  } else {
    const mgg = parseInt(document.getElementById("ukMinggu")?.value || "", 10);
    const hr = parseInt(document.getElementById("ukHari")?.value || "0", 10);
    const acuanVal = document.getElementById("tglPeriksaHPL")?.value;
    const acuanDate = mulaiTanggalLokal(acuanVal) || today;

    if (Number.isNaN(mgg) || mgg < 0 || Number.isNaN(hr) || hr < 0 || hr > 6) {
      box.style.display = "none";
      return;
    }

    const totalHariUK = mgg * 7 + hr;
    hphtDate = new Date(acuanDate.getTime() - totalHariUK * hariMs);
  }

  if (!hphtDate || Number.isNaN(hphtDate.getTime())) {
    box.style.display = "none";
    return;
  }

  const sudahTampil = box.style.display === "block";
  box.style.display = "block";

  const hplDate = new Date(hphtDate.getTime() + 280 * hariMs);
  const atermMulai = new Date(hphtDate.getTime() + 37 * 7 * hariMs);
  const atermAkhir = new Date(hphtDate.getTime() + 40 * 7 * hariMs);

  const diffDays = Math.floor((today.getTime() - hphtDate.getTime()) / hariMs);
  let ukTeks = "-";
  let trimesterTeks = "-";

  if (diffDays >= 0) {
    const mggSekarang = Math.floor(diffDays / 7);
    const hrSekarang = diffDays % 7;
    ukTeks = `${mggSekarang} mgg ${hrSekarang} hr`;

    if (mggSekarang < 14) trimesterTeks = "Trimester I (0–13 mgg)";
    else if (mggSekarang < 28) trimesterTeks = "Trimester II (14–27 mgg)";
    else trimesterTeks = "Trimester III (≥ 28 mgg)";
  } else {
    ukTeks = `Belum dimulai (${Math.abs(diffDays)} hr lagi)`;
  }

  box.innerHTML = `
    <div class="result-item"><span class="result-label">Perkiraan Lahir (HPL)</span><span class="result-val">${formatTanggalID(hplDate)}</span></div>
    <div class="result-item"><span class="result-label">Usia Kehamilan (Hari Ini)</span><span class="result-val">${ukTeks}</span></div>
    <div class="result-item"><span class="result-label">Trimester</span><span class="result-val">${trimesterTeks}</span></div>
    <div class="result-item"><span class="result-label">Rentang Aterm (37–40 mgg)</span><span class="result-val">${formatTanggalID(atermMulai)} – ${formatTanggalID(atermAkhir)}</span></div>
  `;

  if (sudahTampil) animasikanUlang(box);
};

window.salinHasilHPL = function salinHasilHPL() {
  const box = document.getElementById("hasilHPL");
  if (!box || box.style.display === "none") {
    showToast("Hitung HPL terlebih dahulu!");
    return;
  }
  const teks = "*Ringkasan HPL & Usia Kehamilan*\n" + box.innerText;
  navigator.clipboard.writeText(teks).then(() => showToast("Ringkasan HPL disalin"));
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

  const catatan = (document.getElementById("catatanDosis")?.value || "").trim();
  const entry = StorageManager.tambahRiwayat({
    judul: `${dataObat[kode]?.nama || kode} (BB ${bb} kg)${catatan ? ` — ${catatan}` : ""}`,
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
