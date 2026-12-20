import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

// Ganti nilai berikut dengan konfigurasi project Firebase Anda
const firebaseConfig = {
  apiKey: "ISI_API_KEY_ANDA",
  authDomain: "ISI_PROJECT_ID.firebaseapp.com",
  projectId: "ISI_PROJECT_ID",
  storageBucket: "ISI_PROJECT_ID.appspot.com",
  messagingSenderId: "ISI_SENDER_ID",
  appId: "ISI_APP_ID"
};

let db = null;
const KOLEKSI = "riwayat_klinis_sampanahan";

function isConfigured() {
  return firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("ISI_");
}

function getDbInstance() {
  if (!isConfigured()) return null;
  if (!db) {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
  }
  return db;
}

export async function kirimRiwayatKeFirebase(data) {
  const database = getDbInstance();
  if (!database) {
    throw new Error("Konfigurasi Firebase belum diisi");
  }

  const docRef = await addDoc(collection(database, KOLEKSI), {
    judul: String(data.judul || "").slice(0, 120),
    detail: String(data.detail || "").slice(0, 500),
    waktuTeks: String(data.waktu || ""),
    createdAt: serverTimestamp()
  });

  return docRef.id;
}

export async function ambilRiwayatDariFirebase(jumlah = 25) {
  const database = getDbInstance();
  if (!database) return [];

  const q = query(
    collection(database, KOLEKSI),
    orderBy("createdAt", "desc"),
    limit(jumlah)
  );
  const snap = await getDocs(q);

  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      judul: d.judul || "-",
      detail: d.detail || "-",
      waktu: d.waktuTeks || "-",
      synced: true
    };
  });
}
