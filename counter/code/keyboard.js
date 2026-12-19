// ------------------------------------------------------------------
// Pop-ups and keyboard
// ------------------------------------------------------------------
function openModal(id) {
    $(id).classList.add('active');
    $('signinOverlay').classList.add('active');
    $('signinOverlay').classList.toggle('for-window', $(id).hasAttribute('data-window'));
    [...$(id).querySelectorAll('input, select, textarea')].find(box => box.offsetParent)?.focus({ preventScroll: true });
}
function closeModals() {
    document.querySelectorAll('#signIn, #autoAux, #pasteBox, #breakSetup, #galleryBox').forEach(m => {
        if (m.contains(document.activeElement)) document.activeElement.blur();
        m.classList.remove('active');
    });
    $('signinOverlay').classList.remove('active');
}
$('signinOverlay').addEventListener('click', closeModals);

// Words you can type anywhere outside a field
const sequences = {
    cforv: () => {
        // Starts on the next minute, so Copy right away still works
        const next = new Date(Date.now() + 60000), two = n => String(n).padStart(2, '0');
        $('auxTime').value = `${two(next.getHours())}:${two(next.getMinutes())}`;
        openModal('autoAux');
    },
    late: () => breaks.peek?.(),                                 // look at the late version for 10 seconds
    login: () => localStorage.getItem('loggedInUserId') ? signOutNow() : openModal('signIn')
};
let typed = '';

document.addEventListener('keydown', event => {
    if (!event.key) return;
    if (event.key === 'Escape') { closeModals(); showThemes(false); }
    if (event.target.closest?.('input, textarea, select')) return;

    const combo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase();
    if (combo === 'z' || combo === 'y') {
        event.preventDefault();
        if (combo === 'y' || event.shiftKey) redo(); else undo();
        return;
    }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    typed = (typed + event.key.toLowerCase()).slice(-7);   // as long as the longest word
    const word = Object.keys(sequences).find(w => typed.endsWith(w));
    if (word) {
        event.preventDefault();
        sequences[word]();
        typed = '';
    }
});

// ------------------------------------------------------------------
// The Status bookmark for Cisco Finesse: the same as pasting the code in the console.
// Click it on the Finesse tab, pick the status and the time in the bar it shows.
// ------------------------------------------------------------------
function finesseBar(states) {
    window.statusBarStop?.();
    const wait = ms => new Promise(done => setTimeout(done, ms));
    // The same clicks as the copied code
    async function change(value) {
        document.querySelector('#voice-state-select-headerContainer').click();
        await wait(2000);
        document.querySelector(`[aria-label="${value}"]`)?.children[1]?.click();
        if (value !== 'Voice Channel Not Ready End Of Shift Idle') return;
        await wait(1000);
        document.getElementById('identity-menu').click();
        await wait(2000);
        document.querySelector('[aria-label="Sign Out End Of Shift"]')?.children[0]?.click();
        await wait(1000);
        document.querySelector('[aria-label="Sign Out Confirmation Are you sure you want to sign out? Ok"]')?.click();
    }
    const make = (tag, css, text) => Object.assign(document.createElement(tag), { textContent: text || '', style: css });
    const control = 'padding:7px 10px;border:0;border-radius:12px;font:600 14px system-ui,sans-serif;';
    const bar = make('div', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99999;display:flex;flex-wrap:wrap;gap:10px;align-items:center;max-width:94vw;box-sizing:border-box;padding:12px 16px;border-radius:22px;background:#1a1a1a;color:#f2eadf;font:700 14px/20px system-ui,sans-serif;box-shadow:0 8px 24px #0006');
    const words = make('span', 'flex:1 1 auto');
    const pick = make('select', control);
    states.forEach(([value, name]) => pick.append(new Option(name, value)));
    const time = make('input', control);
    time.type = 'time';
    const two = n => String(n).padStart(2, '0'), soon = new Date(Date.now() + 60000);
    time.value = `${two(soon.getHours())}:${two(soon.getMinutes())}`;
    const button = (text, light) => make('button', control + `cursor:pointer;background:${light ? '#f2eadf' : '#3d7bd9'};color:${light ? '#1a1a1a' : '#ffffff'}`, text);
    const start = button('Start'), cancel = button('Cancel', true), close = button('×', true);
    let timer = null;
    const stop = () => { clearTimeout(timer); bar.remove(); window.statusBarStop = null; };
    window.statusBarStop = stop;
    const choosing = () => { clearTimeout(timer); words.textContent = 'Status:'; bar.replaceChildren(words, pick, time, start, close); };
    start.onclick = () => {
        const [h, m] = time.value.split(':').map(Number);
        if (Number.isNaN(m)) return time.focus();
        const at = new Date();
        at.setHours(h, m, 0, 0);
        if (at <= Date.now()) at.setDate(at.getDate() + 1);      // already gone today: tomorrow
        const name = pick.selectedOptions[0].text;
        timer = setTimeout(async () => {
            bar.replaceChildren(words);
            words.textContent = `Changing to ${name}…`;
            try { await change(pick.value); words.textContent = `Changed to ${name}`; }
            catch { words.textContent = "Couldn't find the status menu on this page"; }
            setTimeout(stop, 5000);
        }, at - Date.now());
        words.textContent = `${name} at ${time.value}. Keep this tab open.`;
        bar.replaceChildren(words, cancel);
        // Hide after 1 second (1000ms)
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            words.hidden = true;
        }, 1000);

    };
    cancel.onclick = choosing;
    close.onclick = stop;
    choosing();
    document.body.append(bar);
}
const auxStates = [...$('auxDropdown').options].map(o => [o.value, o.text]);
$('auxMark').href = `javascript:${encodeURIComponent(`(${finesseBar})(${JSON.stringify(auxStates)});void 0`)}`;
$('auxMark').addEventListener('click', e => { e.preventDefault(); toast('Drag it to your bookmarks bar instead of clicking it.'); });

document.getElementById('submitBtn').addEventListener('click', () => {
    const auxDropdown = document.getElementById('auxDropdown');
    const time = document.getElementById('auxTime').value;
    if (!/^\d{2}:\d{2}/.test(time)) return toast('Pick a time first');
    const [hours, mins] = time.split(':').map(Number);
    // Worked out when it's pasted: a time that's already gone today means tomorrow
    const wait = `(() => { const at = new Date(); at.setHours(${hours}, ${mins}, 0, 0); if (at <= Date.now()) at.setDate(at.getDate() + 1); return at - Date.now(); })()`;

    let jsCode;

    if (auxDropdown.value === "Voice Channel Not Ready End Of Shift Idle") {
        jsCode = `
setTimeout(() => {
    document.querySelector("#voice-state-select-headerContainer").click();
    setTimeout(() => {
        const parent = document.querySelector('[aria-label="${auxDropdown.value}"]');
        parent?.children[1]?.click();
        setTimeout(() => {
            document.getElementById("identity-menu").click();
            setTimeout(() => {
                document.getElementById("Sign Out");
                setTimeout(() => {
                    const parent = document.querySelector('[aria-label="Sign Out End Of Shift"]');
                    parent?.children[0]?.click();
                    setTimeout(() => {
                        document.querySelector('[aria-label="Sign Out Confirmation Are you sure you want to sign out? Ok"]')?.click();
                    }, 1000);
                }, 1000);
            }, 1000);
        }, 1000);
    }, 2000);
}, ${wait});
        `.trim();
    } else {
        jsCode = `
setTimeout(() => {
    document.querySelector("#voice-state-select-headerContainer").click();
    setTimeout(() => {
        const parent = document.querySelector('[aria-label="${auxDropdown.value}"]');
        parent?.children[1]?.click();
    }, 2000);
}, ${wait});
        `.trim();
    }

    copyText(jsCode).then(ok => toast(ok ? `Copied. Paste it in the Finesse console, it runs at ${time}` : 'Could not copy. Your browser blocked the clipboard.'));
    closeModals();
});
