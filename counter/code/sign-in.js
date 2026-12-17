// ------------------------------------------------------------------
// Sign in / sign up
// ------------------------------------------------------------------
function showMessage(message) {
    $('signInMessage').textContent = message;
    $('signInMessage').classList.add('visible');
}
['email', 'password'].forEach(id => {
    $(id).addEventListener('input', () => $('signInMessage').classList.remove('visible'));
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') $('submitSignIn').click(); });
});

const AUTH_ERRORS = {
    'auth/email-already-in-use': 'That email already has an account.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/operation-not-allowed': 'Sign-up is turned off right now.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/user-not-found': 'No account with this email.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/invalid-email': "That email doesn't look right.",
    'auth/too-many-requests': 'Too many tries. Wait a bit, then try again.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/network-request-failed': "Can't reach the cloud. Check your connection."
};

const validEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Runs one sign-in action with a spinner on its button
async function withCloud(btn, action) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-spinner"></span>';
    try {
        const cloud = await getCloud();
        if (!cloud) return showMessage("Can't reach the cloud. Check your connection and reload.");
        await action(cloud);
    } catch (error) {
        console.error(error);
        showMessage(AUTH_ERRORS[error.code] || error.message);
    } finally {
        btn.disabled = false;
        btn.textContent = label;
    }
}

function readCredentials() {
    const email = $('email').value.trim().toLowerCase();
    const password = $('password').value;
    if (!validEmail(email)) return showMessage(email ? "That email doesn't look right." : 'Type your email first.');
    if (!password) return showMessage('Type your password.');
    return { email, password };
}

$('submitSignUp').addEventListener('click', event => {
    event.preventDefault();
    const login = readCredentials();
    if (!login) return;
    if (login.password.length < 6) return showMessage('Use a password of at least 6 characters.');
    withCloud($('submitSignUp'), async cloud => {
        const { user } = await cloud.createUserWithEmailAndPassword(cloud.auth, login.email, login.password);
        // Never store the password here: Firebase Auth already keeps it safely hashed
        await cloud.setDoc(cloud.doc(cloud.db, 'users', user.uid), { email: login.email });
        localStorage.setItem('loggedInUserId', user.uid);
        saveData();
        await syncNow();
        $('password').value = '';
        closeModals();
        toast('Account made, data saved');
    });
});

$('submitSignIn').addEventListener('click', event => {
    event.preventDefault();
    if (localStorage.getItem('loggedInUserId')) return showMessage("You're already signed in.");
    const login = readCredentials();
    if (!login) return;
    withCloud($('submitSignIn'), async cloud => {
        const { user } = await cloud.signInWithEmailAndPassword(cloud.auth, login.email, login.password);
        localStorage.removeItem('pendingSync');
        localStorage.setItem('loggedInUserId', user.uid);
        await loadData();
        $('password').value = '';
        closeModals();
        // Changes from before Firebase signed you out: the cloud's copy shows, these only if you ask for them
        const unsent = (() => { try { return JSON.parse(localStorage.getItem('unsent')); } catch { return null; } })();
        localStorage.removeItem('unsent');
        if (unsent?.userId !== user.uid || JSON.stringify(normalise(unsent.data)) === JSON.stringify(allData)) return toast('Signed in');
        toast("Signed in. This device had changes that weren't saved.", { label: "Use this device's days", run: () => { allData = normalise(unsent.data); saveData(); toast('Done, saved'); } });
    });
});

document.querySelector('#signIn a').addEventListener('click', async event => {
    event.preventDefault();
    const email = $('email').value.trim();
    if (!validEmail(email)) return showMessage('Type your email first, then press this again.');
    const cloud = await getCloud();
    if (!cloud) return showMessage("Can't reach the cloud. Check your connection and reload.");
    try {
        await cloud.sendPasswordResetEmail(cloud.auth, email);
        showMessage('Reset email sent. Check your spam folder too.');
    } catch (error) {
        showMessage(AUTH_ERRORS[error.code] || error.message);
    }
});

async function signOutNow() {
    const cloud = await getCloud();
    if (cloud && !(await stillSignedIn(cloud))) return openModal('signIn');
    // Send the last changes first: signing out clears this device
    if (!cloud || !(await syncNow())) {
        return toast("Can't reach the cloud, so you're still signed in. Nothing was lost.");
    }
    try {
        await cloud.signOut(cloud.auth);
    } catch (error) {
        console.error('Sign out error:', error);
        return toast("Couldn't sign out. Try again.");
    }
    ['loggedInUserId', 'counterData_v4', 'pendingSync', 'localEditAt'].forEach(k => localStorage.removeItem(k));
    allData = normalise(null);
    clearWhatIf();
    history.length = undone.length = 0;
    selectedDays = [new Date().getDate()];
    updateUI();
    toast('Signed out');
}
