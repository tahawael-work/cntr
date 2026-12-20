// ------------------------------------------------------------------
// Moving and resizing windows (Dreamcore). Drag a title bar to move one, drag any edge or corner to resize it.
// Width and height change on their own, like any OS. What's inside scales with the window: make it bigger
// both ways and everything grows, make it wider only and the inside spreads out to fill it. The title bar and
// the menu row never scale. Windows with data-resize="free" (Messenger) don't scale at all, they just get more room.
// Only you move them. Each window has a fixed spot on the desk, so nothing that happens to
// another window or to the browser can push it. What doesn't fit is cut off at the edge.
// ------------------------------------------------------------------
const windows = [...document.querySelectorAll('.win')];
const readSpots = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
let spots = readSpots('win_spots');                               // { id: { x, y, w, h } }, remembered in this browser
const GRID = 20;
const snapping = () => localStorage.getItem('win_grid') !== '0';   // on unless you turn it off
const snap = n => Math.round(n / GRID) * GRID;
let topWindow = 2;

function toFront(win) { if (Number(win.style.zIndex) !== topWindow) win.style.zIndex = ++topWindow; }

// Where windows start before you touch them: the counter in the middle, the others on its left. Worked out once
const middle = Math.max(400, snap((innerWidth - 420) / 2));
const START = {
    'metrics-capture-area': { x: middle, y: 20 }, breaks: { x: middle - 360, y: 20 },
    daysWin: { x: middle - 360, y: 360 }, extraTools: { x: middle - 320, y: 120 }
};
let spotOf = win => spots?.[win.id] || START[win.id];
const MIN_Z = .75, MAX_Z = 1.5;
const freeSize = win => win.dataset.resize === 'free';
const insideEls = win => win.querySelectorAll(':scope > :not(.edge, .grip, .titlebar, .calendar-header, .menubar), :scope > :not(.edge, .grip, .titlebar, .calendar-header, .menubar) *');
// A window's own size at zoom 1, measured live so stale pre-load heights can never stick
function natural(win) {
    if (win.offsetWidth) {
        const keep = [win.style.width, win.style.height, win.style.getPropertyValue('--z')];
        win.style.width = win.style.height = ''; win.style.setProperty('--z', 1);
        win.dataset.baseW = win.offsetWidth; win.dataset.baseH = win.offsetHeight;
        [win.style.width, win.style.height] = keep; win.style.setProperty('--z', keep[2] || 1);
    }
    return { w: Number(win.dataset.baseW) || 0, h: Number(win.dataset.baseH) || 0 };
}
// Un-zoomed single-line width needed by a window's .menubar so items never wrap onto 2 lines
function minMenuWidth(win) {
    const bar = win.querySelector(':scope > .menubar');
    if (!bar || !bar.offsetWidth) return 0;
    const btns = [...bar.querySelectorAll(':scope > button, :scope > .menu-wrap > button')];
    const kept = btns.map(b => b.style.whiteSpace);
    btns.forEach(b => { b.style.whiteSpace = 'nowrap'; });
    const need = btns.reduce((s, b) => s + b.getBoundingClientRect().width, 0);
    btns.forEach((b, i) => { b.style.whiteSpace = kept[i]; });
    const cs = getComputedStyle(win);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
    return Math.ceil(need + pad + 12);
}
// Ensure the window box wraps all visible content inside it so nothing can ever spill outside
function clampToContent(win, w, h) {
    const box = win.getBoundingClientRect();
    let maxR = box.right, maxB = box.bottom;
    for (const el of insideEls(win)) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.right > maxR) maxR = r.right;
        if (r.bottom > maxB) maxB = r.bottom;
    }
    const extraW = Math.ceil(maxR - box.right);
    const extraH = Math.ceil(maxB - box.bottom);
    if (extraW > 1) { w += extraW + 2; win.style.width = `${w}px`; }
    if (extraH > 1) { h += extraH + 2; win.style.height = `${h}px`; }
    return { w, h };
}
// How much the inside scales for a size: as big as it can get while everything still fits, so a window
// made taller grows its inside too (it spreads out sideways to make room), not just empty space
function fitZoom(win, w, h) {
    if (freeSize(win) || !natural(win).w) { win.style.setProperty('--z', 1); return { w, h }; }
    // Fits = the window didn't have to grow, and nothing inside it spills over or gets squashed
    const fits = z => {
        win.style.setProperty('--z', z);
        if (win.offsetWidth > w + 1 || win.offsetHeight > h + 1) return false;
        const box = win.getBoundingClientRect();
        for (const el of insideEls(win)) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;                         // hidden bits
            if (r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1) return false;
            if (el.clientWidth && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible') return false;
        }
        return true;
    };
    let lo = MIN_Z, hi = MAX_Z;
    if (fits(hi)) return { w, h };
    for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    win.style.setProperty('--z', lo.toFixed(4));
    return clampToContent(win, w, h);
}
// The smallest a window can be
function smallest(win) {
    if (!freeSize(win)) {
        const base = natural(win);
        return { w: Math.max(base.w * MIN_Z, minMenuWidth(win)), h: Math.max(base.h * MIN_Z, 80) };
    }
    const keep = [win.style.width, win.style.height];
    win.style.width = win.style.height = '0px';
    const min = { w: Math.max(200, win.offsetWidth), h: Math.max(120, win.offsetHeight) };
    [win.style.width, win.style.height] = keep;
    return min;
}
const shiftWindow = (win, at) => {
    win.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    win.style.minWidth = win.style.minHeight = 'min-content';      // never smaller than what's inside, nothing spills out
    if (at.w && at.h) {
        const min = win.offsetWidth && !win.matches('.dragging') ? smallest(win) : null;
        const w = min ? Math.max(at.w, Math.ceil(min.w)) : at.w;
        const h = min ? Math.max(at.h, Math.ceil(min.h)) : at.h;
        win.style.width = `${w}px`; win.style.height = `${h}px`;
        fitZoom(win, w, h);
    } else {
        win.style.setProperty('--z', 1);
        win.style.width = win.style.height = '';
        roundUp(win);
    }
};
// A window you haven't resized is as big as what's inside it. With the grid on, that's rounded up
// to whole grid squares so its edges line up with the others, also when what's inside grows
function roundUp(win) {
    if (!snapping() || !win.offsetWidth || win.matches('.dragging')) return;
    win.style.width = win.style.height = '';
    win.style.width = `${Math.ceil(win.offsetWidth / GRID) * GRID}px`;
    win.style.height = `${Math.ceil(win.offsetHeight / GRID) * GRID}px`;
}
const keepSquare = new ResizeObserver(list => list.forEach(({ target }) => {
    const at = spotOf(target);
    if (at && !(at.w && at.h) && (!target.hasAttribute('data-window') || onDesk())) roundUp(target);
}));

// The other themes lay the page out themselves
function fitDesk() { if (isPage()) delete root.dataset.desk; }

// Places saved before windows had fixed spots were counted from where the page put each one
function oldPlaces() {
    spots = {};
    const old = readSpots('win_places_2')?.side || {};
    windows.forEach(win => {
        if (!old[win.id] || !win.offsetWidth) return;
        const home = win.getBoundingClientRect(), x = home.left + old[win.id].x, y = home.top + scrollY + old[win.id].y;
        spots[win.id] = { x: snapping() ? snap(x) : x, y: snapping() ? snap(y) : y };
    });
    localStorage.setItem('win_spots', JSON.stringify(spots));
}

function placeWindows() {
    if (isPage()) return;
    document.querySelector('.lmaoaoa').style.zoom = '';
    if (!spots) { windows.forEach(win => { win.style.transform = ''; }); oldPlaces(); }
    root.dataset.desk = 'free';
    windows.forEach(win => shiftWindow(win, spotOf(win)));
    $('tidyBtn').hidden = !Object.keys(spots).length;
}

// Gives a window its resize edges and corners, dragging by the title bar, the grid and click-to-front.
// "after" puts it back in its spot once you let go
function makeMovable(win, after, active = () => !isPage()) {
    const grip = document.createElement('i');
    grip.className = 'grip';
    grip.dataset.noShot = '';
    grip.title = 'Drag to resize';
    win.append(grip);
    // Invisible handles on every edge and corner, like any OS
    const edges = ['n', 's', 'e', 'w', 'ne', 'nw', 'sw', 'se'].map(side => {
        const h = document.createElement('i');
        h.className = `edge edge-${side}`;
        h.dataset.noShot = '';
        win.append(h);
        return [h, side];
    });
    win.addEventListener('pointerdown', () => { if (active()) toFront(win); });

    // While dragging only this window moves, once a frame; with the grid on it moves and resizes in grid steps,
    // so where it is while you drag is where it stays
    const drag = (handle, change) => handle?.addEventListener('pointerdown', e => {
        if (!active() || e.button !== 0 || e.target.closest('button, input')) return;
        e.stopPropagation();
        toFront(win);
        const from = spotOf(win), box = win.getBoundingClientRect(), min = smallest(win);
        let moving = false, frame = 0, dx = 0, dy = 0;
        const move = ev => {
            dx = ev.clientX - e.clientX; dy = ev.clientY - e.clientY;
            if (!moving && Math.hypot(dx, dy) < 4) return;         // a click, or the double-click that renames
            if (!moving) {
                moving = true; win.classList.add('dragging'); getSelection()?.removeAllRanges();
                try { handle.setPointerCapture(e.pointerId); } catch { /* already let go */ }
            }
            if (!frame) frame = requestAnimationFrame(() => { frame = 0; shiftWindow(win, change(from, dx, dy, box, min)); });
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            ['pointerup', 'pointercancel'].forEach(t => window.removeEventListener(t, stop));
            cancelAnimationFrame(frame);
            if (!moving) return;
            win.classList.remove('dragging');
            spots ??= {};
            spots[win.id] = change(from, dx, dy, box, min);
            localStorage.setItem('win_spots', JSON.stringify(spots));
            after();
        };
        window.addEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, stop));
    });
    const to = n => snapping() ? snap(n) : Math.round(n);           // a grid line, with the grid on
    drag(win.querySelector(':scope > :is(.titlebar, .calendar-header)'), (from, dx, dy, box) => ({ ...from, x: from.x + to(box.left + dx) - box.left, y: from.y + to(box.top + dy) - box.top }));
    // The edges you drag follow the mouse (on grid lines with the grid on); the others stay put
    const resize = side => (from, dx, dy, box, min) => {
        let { left, right, top, bottom } = box;
        if (side.includes('e')) right = Math.max(to(right + dx), left + min.w);
        if (side.includes('w')) left = Math.min(to(left + dx), right - min.w);
        if (side.includes('s')) bottom = Math.max(to(bottom + dy), top + min.h);
        if (side.includes('n')) top = Math.min(to(top + dy), bottom - min.h);
        return { x: from.x + left - box.left, y: from.y + top - box.top, w: Math.round(right - left), h: Math.round(bottom - top) };
    };
    drag(grip, resize('se'));
    edges.forEach(([h, side]) => drag(h, resize(side)));
}
// When what's inside a resized window changes (breaks load, a day opens), it's scaled again so it still fits
const refit = new Set();
const keepFit = new ResizeObserver(list => list.forEach(({ target }) => {
    const win = target.parentElement;
    if (!win || refit.has(win) || win.matches('.dragging') || isPage()) return;
    refit.add(win);
    requestAnimationFrame(() => {
        refit.delete(win);
        const at = spotOf(win);
        if (at?.w && at?.h && win.offsetWidth && (!win.hasAttribute('data-window') || onDesk())) fitZoom(win, at.w, at.h);
    });
}));
const watchInside = win => [...win.children].forEach(c => { if (!c.matches('.titlebar, .calendar-header, .menubar, .grip, .edge')) keepFit.observe(c); });
windows.forEach(win => { makeMovable(win, placeWindows); keepSquare.observe(win); watchInside(win); });
// ------------------------------------------------------------------
// Remember open / minimized state across refreshes (localStorage.win_open)
// ------------------------------------------------------------------
const OPEN_KEY = 'win_open';
const readOpen = () => { try { return JSON.parse(localStorage.getItem(OPEN_KEY)) || {}; } catch { return {}; } };
const saveOpen = (id, open) => {
    if (!id) return;
    const map = readOpen();
    map[id] = !!open;
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(map)); } catch { /* private mode */ }
};
const syncTaskAria = win => {
    if (!win.id) return;
    const t = document.querySelector(`[data-show="${win.id}"]`);
    if (t) t.setAttribute('aria-pressed', String(!win.hidden));
};
const REMEMBER_SKIP = /^(msnDbWin|extraTools|signIn|signinOverlay|galleryBox|calendarModal)$/i;
function watchOpenState(win, restoreNow = false) {
    if (!win.id || win.dataset.openWatched || REMEMBER_SKIP.test(win.id) || win.classList.contains('calendar-wrapper')) return;
    win.dataset.openWatched = '1';
    if (restoreNow) {
        const saved = readOpen();
        if (Object.prototype.hasOwnProperty.call(saved, win.id)) {
            win.hidden = !saved[win.id];
            syncTaskAria(win);
        }
    }
    new MutationObserver(() => {
        saveOpen(win.id, !win.hidden);
        syncTaskAria(win);
    }).observe(win, { attributes: true, attributeFilter: ['hidden'] });
}
windows.forEach(win => watchOpenState(win, true));


// ------------------------------------------------------------------
// Pop-up windows (Dreamcore). To make anything a window, give it:
//   data-window, an id, and a <div class="calendar-header"><span>Title</span></div> as its first child.
// It gets the same frame, title bar dragging, resize corner, grid and click-to-front as the others,
// and its spot and size are remembered with them. data-start='{"x":40,"y":60}' sets where it first opens.
// Buttons with data-min and data-close in the title bar hide or close it. It can be added at any time,
// and newWindow() below makes the whole thing in one line.
// ------------------------------------------------------------------
const onDesk = () => root.dataset.theme === 'dream';
function popupSpot(win) {
    if (spots?.[win.id]) return spots[win.id];
    let start = {};
    try { start = JSON.parse(win.dataset.start || '{}'); } catch { /* none */ }
    // Worked out once it's showing, so it doesn't jump later when what's inside changes size
    if (win._start) return win._start;
    const spot = { x: snap(Math.max(20, (innerWidth - win.offsetWidth) / 2)), y: snap(Math.max(20, (innerHeight - win.offsetHeight) / 3)), ...start };
    if (win._open) win._start = spot;
    return spot;
}
function placePopup(win) {
    if (onDesk()) shiftWindow(win, popupSpot(win)); else { win.style.transform = win.style.width = win.style.height = win.style.minHeight = win.style.minWidth = win.style.zIndex = ''; win.style.removeProperty('--z'); }   // the desk's stacking would put it under the dark backdrop
}
function makePopup(win) {
    if (win.dataset.ready) return;
    win.dataset.ready = '1';
    if (!win.closest('.container')) document.querySelector('.container')?.append(win);   // same layer as the other windows
    makeMovable(win, () => placePopup(win), onDesk);
    keepSquare.observe(win);
    watchOpenState(win, false);
    win.querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', () => {
        delete win.dataset.min;
        if (win.classList.contains('active')) closeModals(); else win.hidden = true;
    }));
    win.querySelectorAll('[data-min]').forEach(x => x.addEventListener('click', () => { win.dataset.min = '1'; win.hidden = true; }));
    // Placed whenever it opens
    // Placed whenever it opens. Until you move it, it opens in the middle, worked out once it has its real size
    const showing = () => !!win.offsetWidth && (!win.classList.contains('calendar-wrapper') || win.classList.contains('active'));
    new MutationObserver(() => {
        const now = showing();
        if (now && !win._open) { win._start = null; requestAnimationFrame(() => { win._start = null; placePopup(win); }); }
        win._open = now;
        if (win.offsetWidth) { placePopup(win); if (onDesk() && now) toFront(win); }
    }).observe(win, { attributes: true, attributeFilter: ['hidden', 'class'] });
    placePopup(win);
}
// The window, ready to fill: newWindow({ id: 'notes', title: 'Notes' }).append(yourStuff)
// min: false leaves out the – button, start: { x, y } is where it first opens
function newWindow({ id, title, min = true, start, className = '', resize }) {
    const win = Object.assign(document.createElement('div'), { id, className });
    win.dataset.window = '';
    if (resize) win.dataset.resize = resize;   // 'free': resizes like an OS window instead of zooming
    if (start) win.dataset.start = JSON.stringify(start);
    win.innerHTML = `<div class="calendar-header"><span></span>${min ? `<button type="button" class="win-btn" data-min aria-label="Minimize" title="Minimize">${ICON.close}</button>` : ''}<button type="button" class="win-btn" data-close aria-label="Close" title="Close">&times;</button></div>`;
    win.querySelector('.calendar-header > span').textContent = title;
    (document.querySelector('.container') || document.body).append(win);
    return win;
}
const spotOfDesk = spotOf;
// spotOf works for both kinds
spotOf = win => win.hasAttribute('data-window') ? popupSpot(win) : spotOfDesk(win);
document.querySelectorAll('[data-window]').forEach(makePopup);
new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    if (n.matches('[data-window]')) makePopup(n);
    n.querySelectorAll?.('[data-window]').forEach(makePopup);
}))).observe(document.body, { childList: true, subtree: true });
new MutationObserver(() => document.querySelectorAll('[data-window]').forEach(placePopup)).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

$('tidyBtn').addEventListener('click', () => {
    spots = {};
    localStorage.setItem('win_spots', JSON.stringify(spots));
    placeWindows();
    document.querySelectorAll('[data-window]').forEach(placePopup);
    glitch('tear1', 200);
});
function drawGrid() {
    $('gridBtn').textContent = `Grid: ${snapping() ? 'on' : 'off'}`;
    $('gridBtn').setAttribute('aria-pressed', snapping());
}
$('gridBtn').addEventListener('click', () => {
    localStorage.setItem('win_grid', snapping() ? '0' : '1');
    drawGrid();
    placeWindows();
    document.querySelectorAll('[data-window]').forEach(placePopup);
    toast(snapping() ? 'Windows now move and resize on a grid' : 'Windows move and resize freely');
});
drawGrid();

// ------------------------------------------------------------------
// Menus close when you click anywhere else. Give the menu data-menu, and its button aria-haspopup="menu"
// (that button opens and closes it itself). Esc closes them too.
// ------------------------------------------------------------------
const shutMenus = except => document.querySelectorAll('[data-menu]:not([hidden])').forEach(m => { if (m !== except) m.hidden = true; });
document.addEventListener('pointerdown', e => {
    if (e.target.closest('[aria-haspopup="menu"]')) return;
    shutMenus(e.target.closest('[data-menu]'));
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') shutMenus(); });

// ------------------------------------------------------------------
// Opening a window from the taskbar brings it back to the middle of the screen, but only if you
// can't see it anymore (mostly off screen, or its title bar out of reach). Otherwise it stays put.
// ------------------------------------------------------------------
function bringBack(win) {
    if (!win || isPage() || !win.offsetWidth || (win.hasAttribute('data-window') && !onDesk())) return;
    const r = win.getBoundingClientRect();
    const seen = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    const title = win.querySelector(':scope > :is(.titlebar, .calendar-header)')?.getBoundingClientRect() || r;
    const grabbable = title.top >= 0 && title.top < innerHeight - 10 && Math.min(title.right, innerWidth) - Math.max(title.left, 0) >= 60;
    if (grabbable && seen >= r.width * r.height / 2) return;
    const at = spotOf(win), to = n => snapping() ? snap(n) : Math.round(n);
    const left = to(Math.max(0, (innerWidth - r.width) / 2)), top = to(Math.max(0, (innerHeight - r.height) / 3));
    spots ??= {};
    spots[win.id] = { ...at, x: at.x + left - r.left, y: at.y + top - r.top };
    localStorage.setItem('win_spots', JSON.stringify(spots));
    shiftWindow(win, spots[win.id]);
}