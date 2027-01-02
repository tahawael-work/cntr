// ------------------------------------------------------------------
// Easter egg (Dreamcore): type "snake" to play Snake, the Nokia 3310 one.
// The phone's screen is its own 84 x 48 pixels, drawn 3 times bigger: the monochrome LCD, the chunky
// blocks, the score along the top, and the 3310's own rules. The snake gets quicker with every block
// it eats, the wall or its own tail ends the game, and the score is how many blocks it ate.
// It's an ordinary window (drag, resize, grid), – puts it in the taskbar, × (or Esc) closes it and
// stops the game. Arrows or 2 4 6 8 turn it, 5 (or Enter) starts again, or click the keys on the phone.
// ------------------------------------------------------------------
const snakePage = () => `<!doctype html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #d0ccc2; color: #111; font: 400 13px/18px Tahoma, Arial, sans-serif; }
body { display: flex; flex-direction: column; align-items: center; padding: 10px; }

/* The 3310: flat panels and hard edges, like everything else on this desk */
.phone { width: 276px; padding: 10px 12px 12px; background: #39424e; border: 2px solid #232a33; border-radius: 14px; box-shadow: inset 1px 1px 0 #55606f; }
.brand { margin: 0 0 6px; text-align: center; font: 700 10px/12px Tahoma, Arial, sans-serif; letter-spacing: 4px; color: #c3ccd6; }
.bezel { padding: 6px; background: #2b323b; border-radius: 6px; }
#lcd { display: block; width: 252px; height: 144px; background: #a9b58d; image-rendering: pixelated; }
.keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 10px; }
.key { height: 20px; padding: 0; border: 0; border-radius: 3px; background: #4a5462; box-shadow: inset 1px 1px 0 #6d7889, inset -1px -1px 0 #2a313a; color: #dfe5ec; font: 700 11px/20px Tahoma, Arial, sans-serif; text-align: center; cursor: pointer; user-select: none; -webkit-user-select: none; }
.key.steer { background: #55606f; }
.key:active { box-shadow: inset 1px 1px 0 #2a313a, inset -1px -1px 0 #6d7889; }
.hint { margin: 8px 0 0; text-align: center; font-size: 11px; line-height: 14px; color: #35322d; }
</style></head><body>
<div class="phone">
  <p class="brand">NOKIA</p>
  <div class="bezel"><canvas id="lcd" width="252" height="144" role="img" aria-label="Snake, on a Nokia 3310 screen"></canvas></div>
  <div class="keypad">
    <button type="button" class="key" data-k="1">1</button><button type="button" class="key steer" data-k="2">2</button><button type="button" class="key" data-k="3">3</button>
    <button type="button" class="key steer" data-k="4">4</button><button type="button" class="key steer" data-k="5">5</button><button type="button" class="key steer" data-k="6">6</button>
    <button type="button" class="key" data-k="7">7</button><button type="button" class="key steer" data-k="8">8</button><button type="button" class="key" data-k="9">9</button>
    <button type="button" class="key" data-k="*">*</button><button type="button" class="key" data-k="0">0</button><button type="button" class="key" data-k="#">#</button>
  </div>
</div>
<p class="hint"><b>Arrows</b> or <b>2 4 6 8</b> turn · <b>5</b> new game · <b>Esc</b> close</p>
<script>
(function () {
  var W = 84, H = 48;                          // the 3310's screen, in its own pixels
  var K = 3;                                   // and how big each of those is drawn
  var COLS = 26, ROWS = 13, CELL = 3;          // the field: 26 x 13 blocks of 3 x 3 pixels
  var X0 = 3, Y0 = 8;                          // where the field starts on the screen
  var LCD = '#a9b58d', INK = '#262b1d';
  var START = 220, FASTEST = 90, QUICKER = 10; // ms a step takes: 220 at the start, 90 once it is long

  var cv = document.getElementById('lcd'), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  function px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x * K, y * K, w * K, h * K); }

  // The counter's own 3 x 5 pixel font, the same one the disc screen is drawn with
  var F = { A: 0x2BED, B: 0x6BAE, C: 0x3923, D: 0x6B6E, E: 0x79A7, F: 0x79A4, G: 0x396B, H: 0x5BED, I: 0x7497, J: 0x126A, K: 0x5BAD, L: 0x4927, M: 0x5FED, N: 0x6B6D, O: 0x2B6A, P: 0x6BA4, Q: 0x2B73, R: 0x6BAD, S: 0x388E, T: 0x7492, U: 0x5B6F, V: 0x5B6A, W: 0x5BFD, X: 0x5AAD, Y: 0x5A92, Z: 0x72A7, '0': 0x7B6F, '1': 0x2C97, '2': 0x73E7, '3': 0x72CF, '4': 0x5BC9, '5': 0x79CF, '6': 0x79EF, '7': 0x7252, '8': 0x7BEF, '9': 0x7BCF, '.': 2, '-': 0x1C0, '>': 0x4454, '!': 0x2482, ':': 0x410 };
  function text(s, x, y, c) {
    s = String(s).toUpperCase();
    for (var i = 0; i < s.length; i++) {
      var v = F[s[i]] || 0;
      for (var r = 0; r < 5; r++) for (var q = 0; q < 3; q++) if ((v >> (14 - r * 3 - q)) & 1) px(x + q, y + r, 1, 1, c);
      x += 4;
    }
  }
  function tw(s) { return String(s).length * 4 - 1; }
  function middle(s, y, c) { text(s, Math.round((W - tw(s)) / 2), y, c); }

  var snake, dir, turns, food, score, best, state, speed, timer, paused, reason;

  function readBest() { try { return Number(localStorage.getItem('snake_best')) || 0; } catch (e) { return 0; } }
  function saveBest() { try { localStorage.setItem('snake_best', String(best)); } catch (e) { /* private mode */ } }

  function placeFood() {
    var free = [], x, y, i, taken;
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      taken = false;
      for (i = 0; i < snake.length; i++) if (snake[i][0] === x && snake[i][1] === y) { taken = true; break; }
      if (!taken) free.push([x, y]);
    }
    food = free.length ? free[Math.floor(Math.random() * free.length)] : [0, 0];
  }

  function draw() {
    px(0, 0, W, H, LCD);
    var hi = 'HI' + Math.min(999, best);
    text(String(Math.min(999, score)), 2, 1, INK);                       // how many blocks it ate, top left
    text(hi, W - 2 - tw(hi), 1, INK);                                    // the best so far, top right
    if (state === 'playing' || state === 'over') {
      for (var i = 0; i < snake.length; i++) px(X0 + snake[i][0] * CELL, Y0 + snake[i][1] * CELL, CELL, CELL, INK);
      px(X0 + food[0] * CELL, Y0 + food[1] * CELL, CELL, CELL, INK);
    }
    if (state === 'ready') { middle('SNAKE', 17, INK); middle('ENTER', 28, INK); }
    else if (state === 'paused') { middle('PAUSED', 22, INK); }
    else if (state === 'over') {
      px(23, 11, 38, 26, LCD);                                           // the message sits in a clear box, so you still see where it died
      middle('GAME OVER', 13, INK);
      middle('SCORE' + Math.min(999, score), 22, INK);
      middle('ENTER', 31, INK);
    }
  }

  function schedule() { clearTimeout(timer); timer = setTimeout(step, speed); }

  function die(why) {
    clearTimeout(timer);
    reason = why; state = 'over';
    if (score > best) { best = score; saveBest(); }
    draw();
  }

  function step() {
    if (state !== 'playing' || paused) return;
    if (turns.length) dir = turns.shift();
    var head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
    if (head[0] < 0 || head[0] >= COLS || head[1] < 0 || head[1] >= ROWS) return die('wall');
    var ate = head[0] === food[0] && head[1] === food[1];
    var body = ate ? snake : snake.slice(0, snake.length - 1);           // the tail moves out of the way, unless it just ate
    for (var i = 0; i < body.length; i++) if (body[i][0] === head[0] && body[i][1] === head[1]) return die('tail');
    snake.unshift(head);
    if (ate) {
      score++;
      if (score > best) { best = score; saveBest(); }
      speed = Math.max(FASTEST, START - score * QUICKER);
      placeFood();
    } else snake.pop();
    draw();
    schedule();
  }

  function ready() {
    snake = [[6, 6], [5, 6], [4, 6]]; dir = [1, 0]; turns = [];
    score = 0; speed = START; reason = ''; paused = false; state = 'ready';
    best = readBest(); placeFood(); draw();
  }

  function start() {
    if (state === 'playing') { if (paused) { paused = false; draw(); schedule(); } return; }
    snake = [[6, 6], [5, 6], [4, 6]]; dir = [1, 0]; turns = [];
    score = 0; speed = START; reason = ''; paused = false; state = 'playing';
    placeFood(); draw(); schedule();
  }

  function turn(d) {
    var last = turns.length ? turns[turns.length - 1] : dir;
    if (d[0] === -last[0] && d[1] === -last[1]) return;                  // no turning back on itself
    if (d[0] === last[0] && d[1] === last[1]) return;
    if (turns.length < 2) turns.push(d);
  }

  var KEYS = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], '8': [0, -1], '2': [0, 1], '4': [-1, 0], '6': [1, 0] };

  function press(key) {
    var d = KEYS[key];
    if (d) {
      if (state === 'playing') turn(d); else start();
      return true;
    }
    if (key === 'enter' || key === ' ' || key === '5' || key === '0') { start(); return true; }
    return false;
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { parent.postMessage('snake-close', '*'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key) return;
    if (press(e.key.toLowerCase())) e.preventDefault();
  });
  document.addEventListener('pointerdown', function () { window.focus(); }, true);

  [].forEach.call(document.querySelectorAll('.key'), function (el) {
    el.addEventListener('click', function () { press(el.dataset.k); window.focus(); });
  });

  // The window is put away: nothing runs until it comes back
  window.addEventListener('message', function (e) {
    if (e.data === 'snake-pause') { if (state === 'playing' && !paused) { paused = true; clearTimeout(timer); draw(); } }
    else if (e.data === 'snake-resume') { if (state === 'playing' && paused) { paused = false; draw(); schedule(); } }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(timer);
    else if (state === 'playing' && !paused) schedule();
  });

  // What the game is doing right now, so it can be checked without reading the pixels
  window.snakeState = function () {
    return { state: state, score: score, best: best, speed: speed, length: snake.length, food: food.slice(), head: snake[0].slice(), reason: reason };
  };

  ready();
})();
<\/script></body></html>`;

// Reuse the HTML elements if you pasted them in, or create them automatically (same as minesweeper.js)
function ensureSnakeDom() {
    let win = $('snakeWin'), frame = $('snakeFrame'), task = $('snakeTask');
    if (!win) {
        win = document.createElement('div');
        win.id = 'snakeWin';
        win.setAttribute('role', 'dialog');
        win.setAttribute('aria-label', 'Snake');
        win.setAttribute('data-window', '');
        win.hidden = true;
        win.innerHTML = `<div class="calendar-header"><span>Snake</span><button id="snakeMin" class="win-btn" aria-label="Minimize snake" title="Minimize"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.600" aria-hidden="true"><path d="M1 10h8"/></svg></button><button id="snakeX" class="win-btn" aria-label="Close snake" title="Close">&times;</button></div><iframe id="snakeFrame" title="Snake" width="316" height="348"></iframe>`;
        document.body.appendChild(win);
        frame = win.querySelector('#snakeFrame');
    }
    if (!task) {
        const bar = document.querySelector('.taskbar');
        task = document.createElement('button');
        task.id = 'snakeTask';
        task.className = 'task';
        task.type = 'button';
        task.hidden = true;
        task.setAttribute('aria-pressed', 'false');
        task.textContent = 'Snake';
        const before = bar?.querySelector('.credits');
        if (before) bar.insertBefore(task, before);
        else if (bar) bar.appendChild(task);
        else document.body.appendChild(task);
    }
    return { win, frame, task };
}

const { win: snakeWin, frame: snakeFrame, task: snakeTask } = ensureSnakeDom();
const snakeOpen = () => !snakeTask.hidden;
const snakeFocus = () => { snakeFrame.focus(); snakeFrame.contentWindow?.focus(); };
const snakeSay = what => { try { snakeFrame.contentWindow?.postMessage(what, '*'); } catch { /* not loaded yet */ } };

// Where it is and how big is handled like every other window (data-window in windows.js)

function minimizeSnake(min) {
    snakeWin.hidden = min;
    snakeTask.setAttribute('aria-pressed', !min);
    snakeSay(min ? 'snake-pause' : 'snake-resume');
    if (!min) { toFront(snakeWin); snakeFocus(); }
}

function showSnake(open) {
    if (!open) {                                                    // closing stops the game
        snakeWin.hidden = snakeTask.hidden = true;
        snakeFrame.removeAttribute('srcdoc'); snakeFrame.src = 'about:blank';
        return;
    }
    if (snakeOpen()) return minimizeSnake(false);
    snakeFrame.removeAttribute('src');
    snakeFrame.srcdoc = snakePage();
    snakeTask.hidden = false;
    minimizeSnake(false);
    try { glitch('tear2', 300); } catch { /* fine */ }
    snakeFrame.addEventListener('load', snakeFocus, { once: true });
}

sequences.snake = () => { if (root.dataset.theme === 'dream') showSnake(true); };
$('snakeMin')?.addEventListener('click', () => minimizeSnake(true));
$('snakeX')?.addEventListener('click', () => showSnake(false));
snakeTask.addEventListener('click', () => minimizeSnake(!snakeWin.hidden));
window.addEventListener('message', e => {
    if (e.source === snakeFrame.contentWindow && e.data === 'snake-close') showSnake(false);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !snakeWin.hidden) showSnake(false); });
// Another theme: the game stops
new MutationObserver(() => { if (root.dataset.theme !== 'dream' && snakeOpen()) showSnake(false); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
