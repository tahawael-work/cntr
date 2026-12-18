// ------------------------------------------------------------------
// Easter egg (Dreamcore): type "pinball" to play 3D Pinball Space Cadet.
// The game is not in this repository. It is read from 3DPinballSpaceCadet/3DPinballSpaceCadet.js
// next to test.html on your own PC (that folder is in .gitignore). Where the file isn't there,
// such as on GitHub, typing the word does nothing.
// It's an ordinary window (drag, resize, grid), – puts it in the taskbar, × (or Esc) closes it and stops the game.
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

// Where it is and how big is handled like every other window (data-window in windows.js)

function minimizePinball(min) {
    pinWin.hidden = min;
    pinTask.setAttribute('aria-pressed', !min);
    if (!min) { toFront(pinWin); pinballFocus(); }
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
    glitch('tear2', 300);
    pinFrame.addEventListener('load', pinballFocus, { once: true });
}

sequences.pinball = () => { if (root.dataset.theme === 'dream') showPinball(true); };
$('pinballMin').addEventListener('click', () => minimizePinball(true));
$('pinballX').addEventListener('click', () => showPinball(false));
pinTask.addEventListener('click', () => minimizePinball(!pinWin.hidden));
window.addEventListener('message', e => {
    if (e.source !== pinFrame.contentWindow) return;
    if (e.data === 'pinball-close') showPinball(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pinWin.hidden) showPinball(false); });
// Another theme: the game stops
new MutationObserver(() => { if (root.dataset.theme !== 'dream' && pinballOpen()) showPinball(false); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
