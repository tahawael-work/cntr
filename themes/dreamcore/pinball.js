// ------------------------------------------------------------------
// Easter egg (Dreamcore): type "pinball" to play 3D Pinball Space Cadet.
// The game is not in this repository. It is read from 3DPinballSpaceCadet/3DPinballSpaceCadet.js
// next to test.html on your own PC (that folder is in .gitignore). Where the file isn't there,
// such as on GitHub, typing the word does nothing.
// Drag the title bar to move it, the corner to resize it, – puts it in the taskbar, × (or Esc) closes it and stops the game.
// ------------------------------------------------------------------
const PINBALL_FILE = '3DPinballSpaceCadet/3DPinballSpaceCadet.js';

// The game gets its own little page inside the window, so its code never mixes with the counter's.
// Same keys as lrusso's page: C is the right flipper (/), R restarts (F2), T sound on/off.
// The game pauses when it loses focus, and it blocks the click that would give focus back,
// so every click inside hands it focus again and it carries on.
const pinballPage = src => `<!doctype html><html><head><meta charset="utf-8"><style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #000; }
canvas { position: fixed; left: 0; right: 0; top: -20px; width: 100%; height: calc(100% + 20px); outline: none; }
p { position: fixed; inset: 0; margin: auto; height: 20px; color: #fff; font: 13px Tahoma, Arial, sans-serif; text-align: center; }
</style></head><body><p id="wait">Loading...</p><canvas id="canvas" tabindex="0"></canvas><script>
var canvas = document.getElementById('canvas');
var Module = { preRun: [], postRun: [function () { document.getElementById('wait').remove(); canvas.focus(); }],
  print: function () {}, printErr: function () {}, setStatus: function () {}, monitorRunDependencies: function () {}, canvas: canvas };
var GAME_SOUND_ENABLED = localStorage.getItem('pinball_sound') !== '0';   // the game reads this
var keys = { c: ['/', 'Slash', 191], r: ['F2', 'F2', 113] };
['keydown', 'keyup'].forEach(function (type) {
  document.addEventListener(type, function (e) {
    if (e.key === 'Escape') { if (type === 'keydown') parent.postMessage('pinball-close', '*'); return; }
    if (e.key && e.key.toLowerCase() === 't' && type === 'keyup' && Module.SDL2) {
      GAME_SOUND_ENABLED = !GAME_SOUND_ENABLED;
      localStorage.setItem('pinball_sound', GAME_SOUND_ENABLED ? '1' : '0');
      try { Module.SDL2.audioContext[GAME_SOUND_ENABLED ? 'resume' : 'suspend'](); } catch (_) {}
    }
    var k = keys[e.key && e.key.toLowerCase()];
    if (k) canvas.dispatchEvent(new KeyboardEvent(type, { key: k[0], code: k[1], keyCode: k[2], which: k[2], bubbles: true, cancelable: true }));
  });
});
document.addEventListener('pointerdown', function () { window.focus(); canvas.focus(); }, true);
canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
<\/script><script src="${src}"><\/script></body></html>`;

const pinWin = $('pinballWin'), pinFrame = $('pinballFrame'), pinTask = $('pinballTask');
const pinballOpen = () => !pinTask.hidden;
const pinballFocus = () => { pinFrame.focus(); pinFrame.contentWindow?.focus(); };

// Where it is and how big: remembered in this browser. The title bar always stays where you can grab it
function placePinball(x, y, w, h) {
    const bar = document.querySelector('.taskbar').offsetHeight;
    if (w) pinWin.style.width = `${Math.round(Math.min(Math.max(w, 340), innerWidth - 8))}px`;
    if (h) pinWin.style.height = `${Math.round(Math.min(Math.max(h, 300), innerHeight - bar - 8))}px`;
    const wide = pinWin.offsetWidth;
    x = Math.min(Math.max(x ?? (innerWidth - wide) / 2, 90 - wide), innerWidth - 90);
    y = Math.min(Math.max(y ?? (innerHeight - bar - pinWin.offsetHeight) / 2, 0), innerHeight - bar - 30);
    pinWin.style.left = `${Math.round(x)}px`;
    pinWin.style.top = `${Math.round(y)}px`;
    return { x, y, w: pinWin.offsetWidth, h: pinWin.offsetHeight };
}
const pinballNow = () => ({ x: parseFloat(pinWin.style.left), y: parseFloat(pinWin.style.top) });
const savedPlace = () => { try { return JSON.parse(localStorage.getItem('pinball_place')) || {}; } catch { return {}; } };

function minimizePinball(min) {
    pinWin.hidden = min;
    pinTask.setAttribute('aria-pressed', !min);
    if (!min) { placePinball(pinballNow().x, pinballNow().y); pinballFocus(); }
}

async function showPinball(open) {
    if (!open) {                                                    // closing stops the game
        pinWin.hidden = pinTask.hidden = true;
        pinFrame.removeAttribute('srcdoc'); pinFrame.src = 'about:blank';
        return;
    }
    if (pinballOpen()) return minimizePinball(false);
    const src = window.COUNTER.link(PINBALL_FILE);
    try { if (!(await fetch(src, { method: 'HEAD', cache: 'no-store' })).ok) return; } catch { return; }   // not on this PC: skip
    pinFrame.removeAttribute('src');
    pinFrame.srcdoc = pinballPage(src);
    pinTask.hidden = false;
    minimizePinball(false);
    const { x, y, w, h } = savedPlace();
    placePinball(x, y, w, h);
    glitch('tear2', 300);
    pinFrame.addEventListener('load', pinballFocus, { once: true });
}

// Dragging the title bar moves it, dragging the corner resizes it. The game would swallow the mouse
// when it passes over it, so it's switched off meanwhile. Once a frame at most, so it stays smooth
function pinballDrag(handle, change) {
    handle.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault();
        const from = { ...pinballNow(), w: pinWin.offsetWidth, h: pinWin.offsetHeight };
        let at = from, frame = 0, ev = e;
        pinWin.classList.add('dragging');
        handle.setPointerCapture(e.pointerId);
        const move = m => { ev = m; frame ||= requestAnimationFrame(() => { frame = 0; at = change(from, ev.clientX - e.clientX, ev.clientY - e.clientY); }); };
        const stop = () => {
            removeEventListener('pointermove', move);
            ['pointerup', 'pointercancel'].forEach(t => removeEventListener(t, stop));
            cancelAnimationFrame(frame);
            at = change(from, ev.clientX - e.clientX, ev.clientY - e.clientY);
            pinWin.classList.remove('dragging');
            localStorage.setItem('pinball_place', JSON.stringify(at));
            pinballFocus();
        };
        addEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach(t => addEventListener(t, stop));
    });
}
pinballDrag(pinWin.querySelector('.calendar-header'), (from, dx, dy) => placePinball(from.x + dx, from.y + dy));
pinballDrag($('pinballGrip'), (from, dx, dy) => placePinball(from.x, from.y, from.w + dx, from.h + dy));

sequences.pinball = () => { if (root.dataset.theme === 'dream') showPinball(true); };
$('pinballMin').addEventListener('click', () => minimizePinball(true));
$('pinballX').addEventListener('click', () => showPinball(false));
pinTask.addEventListener('click', () => minimizePinball(!pinWin.hidden));
window.addEventListener('message', e => {
    if (e.source !== pinFrame.contentWindow) return;
    if (e.data === 'pinball-close') showPinball(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pinWin.hidden) showPinball(false); });
window.addEventListener('resize', () => { if (pinballOpen()) placePinball(pinballNow().x, pinballNow().y, pinWin.offsetWidth, pinWin.offsetHeight); });
// Another theme: the game stops
new MutationObserver(() => { if (root.dataset.theme !== 'dream' && pinballOpen()) showPinball(false); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
