// ------------------------------------------------------------------
// Moving and resizing windows (Dreamcore). Drag a title bar to move one, drag the corner
// to make it and everything in it bigger or smaller.
// Only you move them. Each window has a fixed spot on the desk, so nothing that happens to
// another window or to the browser can push it. What doesn't fit is cut off at the edge.
// ------------------------------------------------------------------
const windows = [...document.querySelectorAll('.win')];
const readSpots = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
let spots = readSpots('win_spots');                               // { id: { x, y, s } }, remembered in this browser
const GRID = 20;
const snapping = () => localStorage.getItem('win_grid') !== '0';   // on unless you turn it off
const snap = n => Math.round(n / GRID) * GRID;
let topWindow = 2;

function toFront(win) { if (Number(win.style.zIndex) !== topWindow) win.style.zIndex = ++topWindow; }

// Where windows start before you touch them: the counter in the middle, the others on its left. Worked out once
const middle = Math.max(400, snap((innerWidth - 420) / 2));
const START = {
    'metrics-capture-area': { x: middle, y: 20, s: 420 / 438 }, breaks: { x: middle - 360, y: 20, s: 340 / 350 },
    daysWin: { x: middle - 360, y: 360, s: 340 / 350 }, extraTools: { x: middle - 320, y: 120, s: 340 / 350 }
};
const spotOf = win => spots?.[win.id] || START[win.id];
const shiftWindow = (win, at) => { win.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${at.s})`; };

// The other themes lay the page out themselves
function fitDesk() { if (isPage()) delete root.dataset.desk; }

// Places saved before windows had fixed spots were counted from where the page put each one
function oldPlaces() {
    spots = {};
    const old = readSpots('win_places_2')?.side || {};
    windows.forEach(win => {
        if (!old[win.id] || !win.offsetWidth) return;
        const home = win.getBoundingClientRect(), x = home.left + old[win.id].x, y = home.top + scrollY + old[win.id].y;
        spots[win.id] = { x: snapping() ? snap(x) : x, y: snapping() ? snap(y) : y, s: old[win.id].s };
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

windows.forEach(win => {
    const grip = document.createElement('i');
    grip.className = 'grip';
    grip.dataset.noShot = '';
    grip.title = 'Drag to resize';
    win.append(grip);
    win.addEventListener('pointerdown', () => { if (!isPage()) toFront(win); });

    // While dragging only this window moves, once a frame, and freely; it lands on the grid when you let go
    const drag = (handle, change) => handle.addEventListener('pointerdown', e => {
        if (isPage() || e.button !== 0 || e.target.closest('button, input')) return;
        const from = spotOf(win), box = win.getBoundingClientRect();
        let moving = false, frame = 0, dx = 0, dy = 0;
        const move = ev => {
            dx = ev.clientX - e.clientX; dy = ev.clientY - e.clientY;
            if (!moving && Math.hypot(dx, dy) < 4) return;         // a click, or the double-click that renames
            if (!moving) {
                moving = true; win.classList.add('dragging'); getSelection()?.removeAllRanges();
                try { handle.setPointerCapture(e.pointerId); } catch { /* already let go */ }
            }
            if (!frame) frame = requestAnimationFrame(() => { frame = 0; shiftWindow(win, change(from, dx, dy, box, false)); });
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            ['pointerup', 'pointercancel'].forEach(t => window.removeEventListener(t, stop));
            cancelAnimationFrame(frame);
            if (!moving) return;
            win.classList.remove('dragging');
            spots[win.id] = change(from, dx, dy, box, snapping());
            localStorage.setItem('win_spots', JSON.stringify(spots));
            placeWindows();
        };
        window.addEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, stop));
    });
    // With the grid on, the window's top left corner and its width land on grid lines
    const onGrid = (start, by, grid) => grid ? snap(start + by) - start : by;
    drag(win.querySelector('.titlebar, .calendar-header'), (from, dx, dy, box, grid) => ({ ...from, x: from.x + onGrid(box.left, dx, grid), y: from.y + onGrid(box.top, dy, grid) }));
    drag(grip, (from, dx, dy, box, grid) => {
        const real = box.width / from.s, s = Math.min(2.2, Math.max(.6, from.s * (box.width + dx + box.height + dy) / (box.width + box.height)));
        return { ...from, s: +(grid ? snap(real * s) / real : s).toFixed(4) };
    });
});
$('tidyBtn').addEventListener('click', () => {
    spots = {};
    localStorage.setItem('win_spots', JSON.stringify(spots));
    placeWindows();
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
    toast(snapping() ? 'Windows now move and resize on a grid' : 'Windows move and resize freely');
});
drawGrid();