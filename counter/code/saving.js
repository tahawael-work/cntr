// ------------------------------------------------------------------
// Cloud (Firebase). Loaded in the background, so the counter still
// opens and counts when Firebase can't be reached.
// ------------------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyAC3Bj67tDaxSlc7Wa7R9XaE7YslXIYRhQ",
  authDomain: "perf-counter.firebaseapp.com",
  projectId: "perf-counter",
  storageBucket: "perf-counter.firebasestorage.app",
  messagingSenderId: "365791137165",
  appId: "1:365791137165:web:a31ef9358c1f9c16df01c4",
  measurementId: "G-1H39QY5T04"
};

const FIREBASE = 'https://www.gstatic.com/firebasejs/10.11.1';

let cloudPromise = null;
let cloudBlocked = false;

// Gives the Firebase tools, or null when they can't load. A failed load is
// forgotten, so the next save, sign-in or retry asks again.
function getCloud() {
    cloudPromise ??= Promise.all([
        import(`${FIREBASE}/firebase-app.js`),
        import(`${FIREBASE}/firebase-auth.js`),
        import(`${FIREBASE}/firebase-firestore.js`),
    ]).then(([appSdk, authSdk, storeSdk]) => {
        const app = appSdk.initializeApp(firebaseConfig);
        cloudBlocked = false;
        return { ...authSdk, ...storeSdk, auth: authSdk.getAuth(app), db: storeSdk.getFirestore(app) };
    }).catch(error => {
        console.warn('Firebase could not be reached. Saving on this device until it can.', error);
        cloudPromise = null;
        cloudBlocked = true;
        return null;
    }).finally(updateTimer);
    return cloudPromise;
}

const $ = id => document.getElementById(id);
const root = document.documentElement;

const VERSION = window.COUNTER.version; // from counter/files.json, shown at the bottom
const DEFAULT_TITLE = "Taha's Counter";
const DEFAULT_COLOR = '#fdc9c9';

// ------------------------------------------------------------------
// Data
// ------------------------------------------------------------------
const defaultDay = {
    calls: 0, pay: 0, full: 0, coll: 0, rem: 0, post: 0, credits: 0, ap: 0, pp: 0, iba: 0
};

const NAMES = {
    calls: 'Calls', pay: 'Payments', full: 'Full balance', coll: 'In collection',
    rem: 'Removed coll.', post: 'Removed post.', credits: '81 credits',
    iba: 'Appreciation', ap: 'Auto pay', pp: 'Payment p.'
};

// Always 31 days, always numbers, whatever was stored or pasted
function normalise(source) {
    const data = { ...(source || {}) };
    for (let i = 1; i <= 31; i++) {
        const day = { ...defaultDay, ...(data[i] || {}) };
        Object.keys(defaultDay).forEach(key => {
            const n = Number(day[key]);
            day[key] = Number.isFinite(n) ? Math.max(0, n) : 0;
        });
        data[i] = day;
    }
    return data;
}

function readLocalData() {
    try {
        return normalise(JSON.parse(localStorage.getItem('counterData_v4')));
    } catch (error) {
        console.error('Saved data could not be read.', error);
        return normalise(null);
    }
}

const breaks = {};              // filled in at the bottom, by the Breaks part
let allData = readLocalData();
let selectedDays = [new Date().getDate()];
let lastUpdateTimestamp = parseInt(localStorage.getItem('lastUpdateTimestamp')) || Date.now();
let editRevision = 0;          // goes up on every change, so a slow download can't overwrite one
let saveDebounceTimer = null;

function getAggregatedData() {
    const result = { ...defaultDay };
    selectedDays.forEach(day => {
        Object.keys(result).forEach(key => { result[key] += allData[day][key] || 0; });
    });
    return { ...result, ...whatIf };
}

// ------------------------------------------------------------------
// What if: with several days selected, changed totals live only here.
// They are never saved or synced, and go away when the selection changes.
// ------------------------------------------------------------------
let whatIf = {};

const isWhatIf = () => Object.keys(whatIf).length > 0;

function clearWhatIf() {
    whatIf = {};
    [history, undone].forEach(list => { for (let i = list.length - 1; i >= 0; i--) if (list[i].whatIf) list.splice(i, 1); });
    drawRedo();
}

function setWhatIf(key, value) {
    const before = getAggregatedData()[key];
    const after = Math.max(0, value);
    if (after === before) return false;
    const first = !isWhatIf();
    remember({ whatIf: true, key, had: key in whatIf, before });
    whatIf[key] = after;
    updateUI();
    if (first) toast('Just trying things out. Your saved days stay the same.');
    return true;
}

// Firebase can drop a sign-in on its own. Then the saved ID here means nothing, and the cloud refuses everything.
// The days stay on this device, and anything that never got saved is kept for the next sign-in.
async function stillSignedIn(cloud) {
    const userId = localStorage.getItem('loggedInUserId');
    await cloud.auth.authStateReady();
    if (cloud.auth.currentUser?.uid === userId) return true;
    if (localStorage.getItem('loggedInUserId') !== userId) return false;      // signed in or out while waiting
    if (localStorage.getItem('pendingSync') === '1') localStorage.setItem('unsent', JSON.stringify({ userId, data: allData }));
    ['loggedInUserId', 'pendingSync', 'localEditAt'].forEach(k => localStorage.removeItem(k));
    return false;
}
const askSignIn = () => toast("You've been signed out. Your days are still here.", { label: 'Sign in', run: () => openModal('signIn') });

async function loadData() {
    const userId = localStorage.getItem('loggedInUserId');
    if (!userId) return updateUI();

    const revisionBefore = editRevision;
    const cloud = await getCloud();
    if (!cloud) return updateUI();
    if (!(await stillSignedIn(cloud))) { askSignIn(); return updateUI(); }

    try {
        const snap = await cloud.getDoc(cloud.doc(cloud.db, 'users', userId));
        const saved = snap.exists() ? snap.data() : null;

        // Changes made here that never reached the cloud win over an older copy
        const unsent = localStorage.getItem('pendingSync') === '1'
            && Number(localStorage.getItem('localEditAt')) > Number(saved?.updatedAt || 0);

        if (editRevision !== revisionBefore || unsent) {
            syncNow();
        } else if (saved?.counterData) {
            allData = normalise(saved.counterData);
            clearWhatIf();
            history.length = undone.length = 0;
            localStorage.setItem('counterData_v4', JSON.stringify(allData));
            localStorage.setItem('title', saved.title || DEFAULT_TITLE);
            localStorage.setItem('primaryColor', saved.primaryColor || DEFAULT_COLOR);
            localStorage.removeItem('pendingSync');
            applyTheme(root.dataset.theme);
        }
    } catch (error) {
        console.error('Error loading data from Firebase: ', error);
        toast("Couldn't reach the cloud. Showing what's saved here.");
    }
    updateUI();
}

// Saves on this device straight away, and to the cloud 1.5s after the last change
function saveData() {
    editRevision++;
    localStorage.setItem('counterData_v4', JSON.stringify(allData));
    if (localStorage.getItem('loggedInUserId')) {
        localStorage.setItem('pendingSync', '1');
        localStorage.setItem('localEditAt', Date.now());
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = setTimeout(syncNow, 1500);
    }
    updateUI();
}

async function syncNow() {
    clearTimeout(saveDebounceTimer);
    const userId = localStorage.getItem('loggedInUserId');
    if (!userId || localStorage.getItem('pendingSync') !== '1') return true;

    const revision = editRevision;
    const payload = {
        counterData: JSON.parse(JSON.stringify(allData)),
        title: localStorage.getItem('title') || DEFAULT_TITLE,
        primaryColor: localStorage.getItem('primaryColor') || DEFAULT_COLOR,
        updatedAt: Number(localStorage.getItem('localEditAt')) || Date.now()
    };
    const cloud = await getCloud();
    if (!cloud) return false;
    if (!(await stillSignedIn(cloud))) { askSignIn(); return false; }
    try {
        await cloud.setDoc(cloud.doc(cloud.db, 'users', userId), payload, { merge: true });
        if (revision === editRevision) localStorage.removeItem('pendingSync');
        return true;
    } catch (error) {
        console.error('Error syncing data to Firebase: ', error);
        return false;
    }
}

// Don't lose the last few taps when the tab is closed or the network drops
document.addEventListener('visibilitychange', () => { if (document.hidden) syncNow(); });
window.addEventListener('online', retryCloud);
setInterval(() => { if (cloudBlocked) retryCloud(); }, 30000);

// loadData compares both copies first, so the newer one wins
function retryCloud() {
    if (localStorage.getItem('loggedInUserId')) loadData();
}