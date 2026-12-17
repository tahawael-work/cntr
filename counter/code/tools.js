// ------------------------------------------------------------------
// The x on the counter, and 81 credits or appreciation
// ------------------------------------------------------------------
$('closeBtn')?.addEventListener('click', () => { glitch('tear2', 200); toast("you can't close a dream"); });

const ICON = {
    open: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M1 1h10v10H1zM1 3h10"/></svg>',
    close: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.600" aria-hidden="true"><path d="M1 10h8"/></svg>'
};

function setLeftVisibility(visible) {
    document.querySelector('.lmaoaoa').classList.toggle('menu-hidden', !visible);
    const btn = $('toggle-left-btn');
    btn.innerHTML = visible ? ICON.close : ICON.open;
    btn.title = visible ? 'Hide the other windows' : 'Show the other windows';
    btn.setAttribute('aria-expanded', visible);
    localStorage.setItem('leftVisible', visible ? '1' : '0');
    drawWindows();
    placeWindows();
}
window.toggleLeft = () => setLeftVisibility(localStorage.getItem('leftVisible') === '0');

document.querySelectorAll('.dot').forEach(dot => {
    dot.addEventListener('click', () => {
        document.querySelectorAll('.dot').forEach(d => {
            d.classList.toggle('active', d === dot);
            d.setAttribute('aria-pressed', d === dot);
        });
        document.querySelectorAll('.metric-card-cred').forEach(card => {
            card.hidden = card.dataset.name !== dot.dataset.target;
        });
    });
});

// ------------------------------------------------------------------
// Counter name
// ------------------------------------------------------------------
const titleInput = $('app-title');
const titleH1 = $('app-title-h1');
const editbtn = document.querySelector('.editbtn');

function editTitle() {
    titleH1.style.display = 'none';
    editbtn.style.display = 'none';
    titleInput.style.display = 'block';
    titleInput.focus();
    titleInput.select();
}
editbtn.addEventListener('click', editTitle);
titleH1.addEventListener('dblclick', editTitle);
titleInput.addEventListener('keydown', e => {
    if (e.key === 'Escape') titleInput.value = titleH1.textContent;
    if (e.key === 'Enter' || e.key === 'Escape') titleInput.blur();
});
titleInput.addEventListener('blur', () => {
    const name = titleInput.value.trim() || DEFAULT_TITLE;
    titleInput.style.display = 'none';
    titleH1.style.display = '';
    editbtn.style.display = '';
    if (name === titleH1.textContent) return;
    localStorage.setItem('title', name);
    saveData();
});

// ------------------------------------------------------------------
// Wait estimate
// ------------------------------------------------------------------
function formatTime(totalMinutes) {
    const total = Math.round(totalMinutes * 60);
    const pad = n => String(n).padStart(2, '0');
    const h = Math.floor(total / 3600);
    const rest = `${pad(Math.floor(total % 3600 / 60))}:${pad(total % 60)}`;
    return h > 0 ? `${pad(h)}:${rest}` : rest;
}

function updateEstimation() {
    const ready = readNumber($('ready-val').value) || 0;
    const callLen = readNumber($('call-len-val').value) || 0;
    const inCall = readNumber($('in-val').value) || 0;
    $('est-avail').textContent = inCall > 0 ? formatTime(Math.max(0, ready * callLen / inCall)) : '00:00';
}
['ready-val', 'in-val', 'call-len-val'].forEach(id => $(id).addEventListener('input', updateEstimation));

$('in-val').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('in-val').addEventListener('blur', e => {
    const n = readNumber(e.target.value);
    if (n !== null) e.target.value = n;
    updateEstimation();
});

// ------------------------------------------------------------------
// Copy, paste, screenshot
// ------------------------------------------------------------------
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        console.error('Clipboard blocked: ', error);
        return false;
    }
}

$('loginPopUp').addEventListener('click', async () => {
    toast(await copyText(JSON.stringify(allData)) ? 'Data copied' : 'Could not copy. Your browser blocked the clipboard.');
});

function replaceAll(data, message) {
    clearWhatIf();
    remember({ all: allData });
    allData = data;
    selectedDays = [new Date().getDate()];
    touch();
    saveData();
    toast(message, { label: 'Undo', run: undo });
}

// Paste / clear opens a box of the theme you're on, not the browser's own
let clearArmed = null;
function disarmClear() {
    clearTimeout(clearArmed);
    clearArmed = null;
    $('pasteClear').textContent = 'Clear all days';
}
$('data-pst').addEventListener('click', () => {
    $('pasteText').value = '';
    disarmClear();
    openModal('pasteBox');
});
$('pasteLoad').addEventListener('click', () => {
    const input = $('pasteText').value.trim();
    if (!input) return $('pasteText').focus();
    let parsed = null;
    try { parsed = JSON.parse(input); } catch { /* handled below */ }
    const looksRight = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        && Object.keys(parsed).some(k => k >= 1 && k <= 31 && parsed[k] && typeof parsed[k] === 'object');
    if (!looksRight) return toast("That isn't counter data, so nothing changed");
    closeModals();
    replaceAll(normalise(parsed), 'Data loaded');
});
// Clearing asks twice: the first click only changes the button
$('pasteClear').addEventListener('click', () => {
    if (!clearArmed) {
        $('pasteClear').textContent = 'Sure? Click again';
        clearArmed = setTimeout(disarmClear, 4000);
        return;
    }
    disarmClear();
    closeModals();
    replaceAll(normalise(null), 'All days cleared');
});

// Only fetched the first time it's needed
let shotTool = null;
function loadShotTool() {
    shotTool ??= new Promise((ok, fail) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.13/dist/html-to-image.js';
        script.onload = () => ok(window.htmlToImage);
        script.onerror = () => { shotTool = null; fail(new Error('Screenshot tool did not load')); };
        document.head.appendChild(script);
    });
    return shotTool;
}

async function takeShot() {
    const tool = await loadShotTool();
    root.classList.add('still'); // no half-finished animations in the picture
    try {
        return await drawShot(tool);
    } finally {
        root.classList.remove('still');
    }
}

function loadSky() {
    return new Promise((ok, fail) => {
        const name = root.dataset.dream === 'late' ? '--sky-late' : '--sky-day';
        const sky = new Image();
        sky.crossOrigin = 'anonymous';
        sky.onload = () => ok(sky);
        sky.onerror = fail;
        sky.src = getComputedStyle(root).getPropertyValue(name).match(/url\(["']?(.+?)["']?\)/)[1];
    });
}

async function drawShot(tool) {
    if (isAero()) return drawAeroShot(tool);
    if (isSpace()) return drawSpaceShot(tool);
    if (isCute()) return drawCuteShot(tool);
    const area = $('metrics-capture-area');
    const tall = area.offsetHeight - (area.querySelector('.menubar')?.offsetHeight || 0);   // the menu isn't in the picture
    const pad = 44; // some sky around the window
    const counter = await tool.toCanvas(area, {
        pixelRatio: 3,
        width: area.offsetWidth + pad * 2,
        height: tall + pad * 2,
        style: { margin: `${pad}px`, transform: 'none', width: `${area.offsetWidth}px`, height: `${tall}px` },
        filter: node => !node.dataset || !('noShot' in node.dataset)
    });
    const picture = document.createElement('canvas');
    picture.width = counter.width;
    picture.height = counter.height;
    const paint = picture.getContext('2d');
    paint.fillStyle = getComputedStyle(root).getPropertyValue('--sky').trim();
    paint.fillRect(0, 0, picture.width, picture.height);
    const sky = await loadSky().catch(() => null);               // no picture: plain blue
    if (sky) {
        const size = Math.max(picture.width / 900, picture.height / 600);
        paint.drawImage(sky, -60 * size, 0, sky.width * size, sky.height * size);
    }
    paint.drawImage(counter, 0, 0);
    paint.fillStyle = 'rgba(0, 0, 30, .07)';
    for (let y = 0; y < picture.height; y += 9) paint.fillRect(0, y, picture.width, 3);   // the tape lines
    return new Promise((ok, fail) => picture.toBlob(b => b ? ok(b) : fail(new Error('Empty screenshot')), 'image/png'));
}

$('copy-btn').addEventListener('click', async () => {
    const btn = $('copy-btn');
    btn.disabled = true;
    const shot = takeShot();
    try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': shot })]);
        toast('Screenshot copied');
    } catch (error) {
        // Clipboard refused: save it as a file instead
        try {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(await shot);
            link.download = 'counter.png';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 5000);
            toast('Screenshot downloaded');
        } catch (reason) {
            console.error('Screenshot failed: ', reason);
            toast("The screenshot didn't work. Try again.");
        }
    }
    btn.disabled = false;
});

// ------------------------------------------------------------------
// Little messages at the bottom
// ------------------------------------------------------------------
let toastTimer = null;

function toast(message, action) {
    let box = $('toast');
    if (!box) {
        box = document.createElement('div');
        box.id = 'toast';
        box.setAttribute('role', 'status');
        document.body.appendChild(box);
    }
    box.textContent = message;
    if (action) {
        const btn = document.createElement('button');
        btn.textContent = action.label;
        btn.addEventListener('click', action.run);
        box.appendChild(btn);
    }
    box.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('visible'), action ? 6000 : 2600);
}
