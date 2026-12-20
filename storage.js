const StorageManager = (() => {
  const KEYS = {
    OBAT_CACHE: "pkm_sampanahan_obat_v1",
    RIWAYAT: "pkm_sampanahan_riwayat_v1",
    LAST_INPUT: "pkm_sampanahan_last_input_v1"
  };

  function saveObatCache(data) {
    try {
      localStorage.setItem(KEYS.OBAT_CACHE, JSON.stringify(data));
    } catch (e) {}
  }

  function getObatCache() {
    try {
      const raw = localStorage.getItem(KEYS.OBAT_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveLastInput(inputObj) {
    try {
      localStorage.setItem(KEYS.LAST_INPUT, JSON.stringify(inputObj));
    } catch (e) {}
  }

  function getLastInput() {
    try {
      const raw = localStorage.getItem(KEYS.LAST_INPUT);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function tambahRiwayat(item) {
    const list = getRiwayat();
    const entry = {
      id: item.id || "lokal_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      ...item,
      synced: Boolean(item.synced),
      waktu:
        item.waktu ||
        new Date().toLocaleString("id-ID", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit"
        })
    };
    list.unshift(entry);
    const trimmed = list.slice(0, 50);
    localStorage.setItem(KEYS.RIWAYAT, JSON.stringify(trimmed));
    return entry;
  }

  function tandaiTersinkron(lokalId, firebaseId = null) {
    const list = getRiwayat().map((item) => {
      if (item.id === lokalId) {
        return {
          ...item,
          id: firebaseId || item.id,
          synced: true
        };
      }
      return item;
    });
    localStorage.setItem(KEYS.RIWAYAT, JSON.stringify(list));
  }

  function getBelumSync() {
    return getRiwayat().filter((item) => !item.synced);
  }

  function getRiwayat() {
    try {
      const raw = localStorage.getItem(KEYS.RIWAYAT);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function setRiwayat(list) {
    localStorage.setItem(KEYS.RIWAYAT, JSON.stringify(list.slice(0, 50)));
  }

  function hapusRiwayat() {
    localStorage.removeItem(KEYS.RIWAYAT);
  }

  return {
    saveObatCache,
    getObatCache,
    saveLastInput,
    getLastInput,
    tambahRiwayat,
    tandaiTersinkron,
    getBelumSync,
    getRiwayat,
    setRiwayat,
    hapusRiwayat
  };
})();
