/* =========================================================
   JS/CLOUD-SYNC.JS — LOGIN GOOGLE & FIRESTORE SYNC (FIREBASE)
   ========================================================= */

window.SKDCloud = (function () {
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDjnQwsk7jYQfvMyGW1tS4jWLxbcRAyofQ',
    authDomain: 'cat-skd-2026.firebaseapp.com',
    projectId: 'cat-skd-2026',
    storageBucket: 'cat-skd-2026.firebasestorage.app',
    messagingSenderId: '813537092609',
    appId: '1:813537092609:web:72f77737917a9cd9260c00'
  };

  const SDK_BASE = 'https://www.gstatic.com/firebasejs/10.14.1';

  let sdkReadyPromise = null;
  let authInstance = null;
  let dbInstance = null;
  let sdkFns = null;
  let currentUser = null;
  let authListeners = [];
  let syncTimer = null;
  let isSyncing = false;
  let lastSyncAt = null;

  function isConfigured() {
    return Boolean(
      FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.authDomain &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.appId
    );
  }

  // Firestore tidak mendukung nested array (array di dalam array).
  // Ubah array bersarang menjadi JSON string agar aman disimpan di Firestore.
  function sanitizeForFirestore(value) {
    if (value === null || value === undefined) return value;
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
      return value;
    }
    if (Array.isArray(value)) {
      const hasNestedArray = value.some(item => Array.isArray(item));
      if (hasNestedArray) {
        return JSON.stringify(value);
      }
      return value.map(item => sanitizeForFirestore(item));
    }
    if (typeof value === 'object') {
      const out = {};
      Object.keys(value).forEach(key => {
        const v = value[key];
        if (v !== undefined) {
          out[key] = sanitizeForFirestore(v);
        }
      });
      return out;
    }
    return String(value);
  }

  async function ensureFirebase() {
    if (!isConfigured()) {
      throw new Error('FIREBASE_CONFIG belum diisi di js/cloud-sync.js.');
    }
    if (sdkReadyPromise) return sdkReadyPromise;

    sdkReadyPromise = (async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Perangkat sedang offline.');
      }

      const [{ initializeApp, getApps, getApp }, authMod, fsMod] = await Promise.all([
        import(`${SDK_BASE}/firebase-app.js`),
        import(`${SDK_BASE}/firebase-auth.js`),
        import(`${SDK_BASE}/firebase-firestore.js`)
      ]);

      const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
      authInstance = authMod.getAuth(app);
      dbInstance = fsMod.getFirestore(app);
      sdkFns = { ...authMod, ...fsMod };

      try {
        await authMod.setPersistence(authInstance, authMod.browserLocalPersistence);
      } catch (e) {}

      authMod.onAuthStateChanged(authInstance, user => {
        currentUser = user || null;
        notifyAuthListeners();
      });

      return true;
    })().catch(err => {
      sdkReadyPromise = null;
      throw err;
    });

    return sdkReadyPromise;
  }

  function notifyAuthListeners() {
    const snapshot = getUserSummary();
    authListeners.forEach(fn => {
      try {
        fn(snapshot);
      } catch (e) {}
    });
  }

  function onAuthChange(callback) {
    if (typeof callback === 'function') {
      authListeners.push(callback);
      callback(getUserSummary());
    }
  }

  function getUserSummary() {
    if (!currentUser) {
      return {
        configured: isConfigured(),
        signedIn: false,
        uid: null,
        name: '',
        email: '',
        photoURL: '',
        syncing: isSyncing,
        lastSyncAt
      };
    }
    return {
      configured: true,
      signedIn: true,
      uid: currentUser.uid,
      name: currentUser.displayName || 'Pengguna Google',
      email: currentUser.email || '',
      photoURL: currentUser.photoURL || '',
      syncing: isSyncing,
      lastSyncAt
    };
  }

  async function signInGoogle() {
    await ensureFirebase();
    const provider = new sdkFns.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const cred = await sdkFns.signInWithPopup(authInstance, provider);
      currentUser = cred.user;
      notifyAuthListeners();
      await pullFromCloud({ silent: true });
      return getUserSummary();
    } catch (err) {
      const code = err && err.code ? String(err.code) : '';
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        await sdkFns.signInWithRedirect(authInstance, provider);
        return null;
      }
      throw err;
    }
  }

  async function signOutGoogle() {
    if (!authInstance || !sdkFns) {
      currentUser = null;
      notifyAuthListeners();
      return;
    }
    await sdkFns.signOut(authInstance);
    currentUser = null;
    lastSyncAt = null;
    notifyAuthListeners();
  }

  async function pushToCloud() {
    if (!isConfigured()) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    await ensureFirebase();
    if (!currentUser || !window.SKDData) return false;

    isSyncing = true;
    notifyAuthListeners();

    try {
      const backup = sanitizeForFirestore(window.SKDData.buildBackupPayload());
      const docRef = sdkFns.doc(dbInstance, 'users', currentUser.uid);
      await sdkFns.setDoc(
        docRef,
        {
          email: currentUser.email || '',
          displayName: currentUser.displayName || '',
          updatedAt: Date.now(),
          payload: backup
        },
        { merge: true }
      );
      lastSyncAt = Date.now();
      return true;
    } finally {
      isSyncing = false;
      notifyAuthListeners();
    }
  }

  async function pullFromCloud(options = {}) {
    const silent = Boolean(options.silent);
    if (!isConfigured()) {
      if (!silent) throw new Error('FIREBASE_CONFIG belum diisi di js/cloud-sync.js.');
      return false;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!silent) throw new Error('Perangkat sedang offline.');
      return false;
    }

    await ensureFirebase();
    if (!currentUser || !window.SKDData) return false;

    isSyncing = true;
    notifyAuthListeners();

    try {
      const docRef = sdkFns.doc(dbInstance, 'users', currentUser.uid);
      const snap = await sdkFns.getDoc(docRef);

      if (!snap.exists()) {
        await pushToCloudInternal();
        return 'pushed-initial';
      }

      const data = snap.data() || {};
      const cloudPayload = data.payload;
      if (cloudPayload && typeof cloudPayload === 'object') {
        window.SKDData.restoreFromBackupJson(JSON.stringify(cloudPayload));
        lastSyncAt = data.updatedAt || Date.now();
        return 'pulled';
      }
      return false;
    } finally {
      isSyncing = false;
      notifyAuthListeners();
    }
  }

  async function pushToCloudInternal() {
    if (!currentUser || !window.SKDData) return;
    const backup = sanitizeForFirestore(window.SKDData.buildBackupPayload());
    const docRef = sdkFns.doc(dbInstance, 'users', currentUser.uid);
    await sdkFns.setDoc(docRef, {
      email: currentUser.email || '',
      displayName: currentUser.displayName || '',
      updatedAt: Date.now(),
      payload: backup
    });
    lastSyncAt = Date.now();
  }

  function scheduleSync(delayMs = 1500) {
    if (!isConfigured() || !currentUser) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      pushToCloud().catch(() => {});
    }, delayMs);
  }

  return {
    isConfigured,
    ensureFirebase,
    onAuthChange,
    getUserSummary,
    signInGoogle,
    signOutGoogle,
    pushToCloud,
    pullFromCloud,
    scheduleSync
  };
})();
