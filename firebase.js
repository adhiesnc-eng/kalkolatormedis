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

const firebaseConfig = {
  apiKey: "AIzaSyAi16gu-2INE3mJKqiFyowniLw0f2VaVu8",
  authDomain: "kalkulator-klinis.firebaseapp.com",
  projectId: "kalkulator-klinis",
  storageBucket: "kalkulator-klinis.firebasestorage.app",
  messagingSenderId: "170444150668",
  appId: "1:170444150668:web:b1b02f7d48de336029e8a9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const KOLEKSI = "riwayat_klinis_sampanahan";

export async function kirimRiwayatKeFirebase(data) {
  const docRef = await addDoc(collection(db, KOLEKSI), {
    judul: String(data.judul || "").slice(0, 120),
    detail: String(data.detail || "").slice(0, 500),
    waktuTeks: String(data.waktu || ""),
    createdAt: serverTimestamp()
  });

  return docRef.id;
}

export async function ambilRiwayatDariFirebase(jumlah = 25) {
  const q = query(
    collection(db, KOLEKSI),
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
