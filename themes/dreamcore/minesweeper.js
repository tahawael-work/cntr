// ------------------------------------------------------------------
// Easter egg (Dreamcore): type "minesweeper" (or "mines") to play Minesweeper.
// Faithfully implements ShizukuIchi/minesweeper (Windows XP Minesweeper) as a
// self-contained iframe page — no React build step or external files needed.
// It's an ordinary window (drag, resize, grid), – puts it in the taskbar,
// × (or Esc) closes it and stops the game.
//
// Matching HTML (same pattern as pinball):
//   Taskbar button:
//     <button id="minesweeperTask" class="task-btn" type="button" hidden aria-pressed="false">Minesweeper</button>
//   Window:
//     <section id="minesweeperWin" class="calendar-window" data-window="minesweeper" hidden aria-label="Minesweeper">
//       <header class="calendar-header">
//         <span>Minesweeper</span>
//         <div class="win-controls">
//           <button id="minesweeperMin" class="win-btn" type="button" aria-label="Minimize">–</button>
//           <button id="minesweeperX" class="win-btn" type="button" aria-label="Close">×</button>
//         </div>
//       </header>
//       <p id="minesweeperKeys"><b>Left</b> open <b>Right</b> flag <b>L+R</b> chord <b>Hold</b> flag (mobile) <b>Esc</b> close</p>
//       <iframe id="minesweeperFrame" title="Minesweeper" sandbox="allow-scripts"></iframe>
//     </section>
// ------------------------------------------------------------------
const minesweeperPage = () => `<!doctype html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #c0c0c0; font: 11px 'MS Sans Serif', Tahoma, Arial, sans-serif; color: #000; }
body { display: flex; flex-direction: column; }

.menu[hidden] { display: none; }
.menu button { display: flex; align-items: center; width: 100%; padding: 4px 10px 4px 24px; border: 0; background: none; font: 400 13px/18px Tahoma, Arial, sans-serif; color: #000; text-align: left; cursor: pointer; position: relative; }
.menu button:hover { background: #000080; color: #fff; }
.menu button .chk { position: absolute; left: 6px; font-weight: 700; }
.menu hr { margin: 3px 2px; border: 0; border-top: 1px solid #808080; border-bottom: 1px solid #fff; }

/* Authentic Windows 98 Minesweeper panel */
.stage { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 0; background: #c0c0c0; }
.panel { flex: none; display: inline-flex; flex-direction: column; gap: 6px; padding: 6px; background: #c0c0c0; border: 3px solid; border-color: #fff #808080 #808080 #fff; transform-origin: center center; }
.hud { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 6px; background: #c0c0c0; border: 2px solid; border-color: #808080 #fff #fff #808080; }
.led { display: flex; align-items: center; gap: 2px; height: 25px; padding: 1px 2px; background: #000; border: 1px solid; border-color: #808080 #fff #fff #808080; }
.led svg { width: 11px; height: 21px; display: block; }
.face { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; background: #c0c0c0; border: 2px solid; border-color: #fff #808080 #808080 #fff; cursor: pointer; }
.face:active { border-color: #808080 #fff #fff #808080; padding: 1px 0 0 1px; }
.face svg { width: 18px; height: 18px; }

/* Strict 1:1 square board & cells (never stretched) */
.board { display: grid; border: 3px solid; border-color: #808080 #fff #fff #808080; touch-action: pan-x pan-y; }
.cell { position: relative; display: grid; place-items: center; width: 22px; height: 22px; background: #c0c0c0; border: 2px solid; border-color: #fff #808080 #808080 #fff; font: 700 14px/1 'Courier New', Arial, sans-serif; cursor: default; }
.cell.down, .cell.open { border: 1px solid #808080; border-width: 1px 0 0 1px; }
.cell.open.n1 { color: #0000ff; }
.cell.open.n2 { color: #008000; }
.cell.open.n3 { color: #ff0000; }
.cell.open.n4 { color: #000080; }
.cell.open.n5 { color: #800000; }
.cell.open.n6 { color: #008080; }
.cell.open.n7 { color: #000000; }
.cell.open.n8 { color: #808080; }
.cell.boom { background: #ff0000; }
.cell svg { width: 15px; height: 15px; pointer-events: none; }
</style></head><body>
<div class="stage">
  <div class="panel">
    <div class="hud">
      <div class="led" id="minesLeft"></div>
      <button type="button" class="face" id="resetBtn" aria-label="New game"></button>
      <div class="led" id="timer"></div>
    </div>
    <div class="board" id="board"></div>
  </div>
</div>
<script>
(function () {
  var CONFIG = {
    Beginner: { rows: 9, cols: 9, mines: 10 },
    Intermediate: { rows: 16, cols: 16, mines: 40 },
    Expert: { rows: 16, cols: 30, mines: 99 }
  };

  var FACES = {
    normal: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffeb3b" stroke="#000" stroke-width="1.6"/><circle cx="8.5" cy="9.5" r="1.4" fill="#000"/><circle cx="15.5" cy="9.5" r="1.4" fill="#000"/><path d="M7.5 14.5c1.2 2 3 3 4.5 3s3.3-1 4.5-3" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></svg>',
    ooh: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffeb3b" stroke="#000" stroke-width="1.6"/><circle cx="8.5" cy="9.5" r="1.5" fill="#000"/><circle cx="15.5" cy="9.5" r="1.5" fill="#000"/><circle cx="12" cy="15.5" r="2.2" fill="none" stroke="#000" stroke-width="1.6"/></svg>',
    win: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffeb3b" stroke="#000" stroke-width="1.6"/><path d="M3 10h18" stroke="#000" stroke-width="1.5"/><rect x="5" y="8" width="5.5" height="4.5" rx="1" fill="#000"/><rect x="13.5" y="8" width="5.5" height="4.5" rx="1" fill="#000"/><path d="M8 15c1.2 1.8 2.6 2.5 4 2.5s2.8-.7 4-2.5" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></svg>',
    died: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffeb3b" stroke="#000" stroke-width="1.6"/><path d="M7 8l3 3m0-3l-3 3M14 8l3 3m0-3l-3 3" stroke="#000" stroke-width="1.5" stroke-linecap="round"/><path d="M8 17c1.2-1.8 2.6-2.5 4-2.5s2.8.7 4 2.5" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  var ICONS = {
    flag: '<svg viewBox="0 0 16 16"><path d="M8 2v9M4 13h8M5 11h6" stroke="#000" stroke-width="1.5"/><path d="M8 2L3 5l5 3z" fill="#e60000"/></svg>',
    mine: '<svg viewBox="0 0 16 16"><path d="M8 1v14M1 8h14M3 3l10 10M13 3L3 13" stroke="#000" stroke-width="1.5"/><circle cx="8" cy="8" r="4.2" fill="#000"/><circle cx="6.6" cy="6.6" r="1.2" fill="#fff"/></svg>',
    wrong: '<svg viewBox="0 0 16 16"><path d="M8 1v14M1 8h14M3 3l10 10M13 3L3 13" stroke="#000" stroke-width="1.2"/><circle cx="8" cy="8" r="4" fill="#000"/><path d="M2 2l12 12M14 2L2 14" stroke="#e60000" stroke-width="2"/></svg>'
  };

  var diff = 'Beginner';
  var useMarks = true;
  var rows = 9, cols = 9, totalMines = 10;
  var ceils = [];
  var status = 'new'; // new | started | win | died
  var seconds = 0, timerId = null;
  var leftDown = false, rightDown = false, hovering = -1;
  var touchTimer = null, touchMoved = false, touchActive = -1;

  var stageEl = document.querySelector('.stage');
  var panelEl = document.querySelector('.panel');
  var boardEl = document.getElementById('board');
  function fitScale() {
    var availW = stageEl.clientWidth;
    var availH = stageEl.clientHeight;
    var natW = panelEl.offsetWidth;
    var natH = panelEl.offsetHeight;
    if (!availW || !availH || !natW || !natH) return;
    var s = Math.min(availW / natW, availH / natH);
    panelEl.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fitScale);
  var minesEl = document.getElementById('minesLeft');
  var timerEl = document.getElementById('timer');
  var resetBtn = document.getElementById('resetBtn');


  var SEG = {
    '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
    '5': 'afgcd', '6': 'afgecd', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
    '-': 'g', ' ': ''
  };
  var SEG_POLY = {
    a: '1.5,1 9.5,1 8.2,2.6 2.8,2.6',
    b: '9.8,1.3 9.8,9.8 8.2,8.5 8.2,2.9',
    c: '9.8,11.2 9.8,19.7 8.2,18.1 8.2,12.5',
    d: '1.5,20 9.5,20 8.2,18.4 2.8,18.4',
    e: '1.2,11.2 1.2,19.7 2.8,18.1 2.8,12.5',
    f: '1.2,1.3 1.2,9.8 2.8,8.5 2.8,2.9',
    g: '1.8,10.5 3.1,9.3 7.9,9.3 9.2,10.5 7.9,11.7 3.1,11.7'
  };
  function segSvg(ch) {
    var on = SEG[ch] || '', out = '<svg viewBox="0 0 11 21" aria-hidden="true">';
    ['a','b','c','d','e','f','g'].forEach(function (k) {
      out += '<polygon points="' + SEG_POLY[k] + '" fill="' + (on.indexOf(k) >= 0 ? '#ff0000' : '#4a0000') + '"/>';
    });
    return out + '</svg>';
  }
  function pad3(n) {
    if (n < 0) return '-' + String(Math.min(99, Math.abs(n))).padStart(2, '0');
    return String(Math.min(999, n)).padStart(3, '0');
  }
  function renderLed(el, n) {
    var s = pad3(n);
    el.setAttribute('aria-label', s);
    el.innerHTML = segSvg(s[0]) + segSvg(s[1]) + segSvg(s[2]);
  }

  function getNear(idx) {
    var r = Math.floor(idx / cols), c = idx % cols, out = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
      }
    }
    return out;
  }

  function stopTimer() {
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(function () {
      if (status !== 'started') return stopTimer();
      seconds = Math.min(999, seconds + 1);
      renderLed(timerEl, seconds);
    }, 1000);
  }

  function countFlags() {
    var n = 0;
    for (var i = 0; i < ceils.length; i++) if (ceils[i].state === 'flag') n++;
    return n;
  }

  function updateHud(faceOverride) {
    renderLed(minesEl, totalMines - countFlags());
    renderLed(timerEl, seconds);
    var face = faceOverride || (status === 'win' ? 'win' : status === 'died' ? 'died' : 'normal');
    resetBtn.innerHTML = FACES[face];
  }

  function updateMenuChecks() {
    parent.postMessage({ type: 'minesweeper-state', diff: diff, marks: useMarks }, '*');
  }

  function placeMines(excludeIdx) {
    var pool = [];
    for (var i = 0; i < ceils.length; i++) if (i !== excludeIdx) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
    }
    for (var m = 0; m < totalMines; m++) {
      var idx = pool[m];
      ceils[idx].mines = -10;
      getNear(idx).forEach(function (n) { ceils[n].mines += 1; });
    }
  }

  function init(newDiff) {
    if (newDiff) diff = newDiff;
    var cfg = CONFIG[diff];
    rows = cfg.rows; cols = cfg.cols; totalMines = cfg.mines;
    status = 'new'; seconds = 0; leftDown = false; rightDown = false; hovering = -1;
    stopTimer();
    ceils = Array.from({ length: rows * cols }, function () {
      return { state: 'cover', mines: 0, el: null };
    });
    boardEl.style.gridTemplateColumns = 'repeat(' + cols + ', 22px)';
    boardEl.style.gridTemplateRows = 'repeat(' + rows + ', 22px)';
    boardEl.innerHTML = '';
    for (var i = 0; i < ceils.length; i++) {
      var el = document.createElement('div');
      el.className = 'cell';
      el.dataset.idx = String(i);
      ceils[i].el = el;
      boardEl.appendChild(el);
    }
    updateHud();
    updateMenuChecks();
    requestAnimationFrame(fitScale);
  }

  function paintCell(idx) {
    var cell = ceils[idx], el = cell.el;
    el.className = 'cell';
    el.textContent = '';
    if (cell.state === 'open') {
      el.classList.add('open');
      if (cell.mines > 0) {
        el.textContent = String(cell.mines);
        el.classList.add('n' + cell.mines);
      }
    } else if (cell.state === 'flag') {
      el.innerHTML = ICONS.flag;
    } else if (cell.state === 'unknown') {
      el.textContent = '?';
    } else if (cell.state === 'mine') {
      el.classList.add('open');
      el.innerHTML = ICONS.mine;
    } else if (cell.state === 'die') {
      el.classList.add('open', 'boom');
      el.innerHTML = ICONS.mine;
    } else if (cell.state === 'misflagged') {
      el.classList.add('open');
      el.innerHTML = ICONS.wrong;
    }
  }

  function clearPreview() {
    boardEl.querySelectorAll('.cell.down').forEach(function (el) { el.classList.remove('down'); });
  }

  function showPreview() {
    clearPreview();
    if (hovering < 0 || status === 'win' || status === 'died') return;
    if (leftDown && rightDown) {
      [hovering].concat(getNear(hovering)).forEach(function (i) {
        if (ceils[i].state === 'cover') ceils[i].el.classList.add('down');
      });
    } else if (leftDown && ceils[hovering].state === 'cover') {
      ceils[hovering].el.classList.add('down');
    }
  }

  function checkWin() {
    for (var i = 0; i < ceils.length; i++) {
      var c = ceils[i];
      if (c.mines >= 0 && c.state !== 'open') return false;
    }
    status = 'win';
    stopTimer();
    for (var j = 0; j < ceils.length; j++) {
      if (ceils[j].mines < 0 && ceils[j].state !== 'flag') {
        ceils[j].state = 'flag';
        paintCell(j);
      }
    }
    updateHud('win');
    return true;
  }

  function gameOver(hitIdx) {
    status = 'died';
    stopTimer();
    for (var i = 0; i < ceils.length; i++) {
      var c = ceils[i];
      if (i === hitIdx) c.state = 'die';
      else if (c.mines < 0 && c.state !== 'flag') c.state = 'mine';
      else if (c.mines >= 0 && c.state === 'flag') c.state = 'misflagged';
      else continue;
      paintCell(i);
    }
    updateHud('died');
  }

  function floodOpen(startIdx) {
    var stack = [startIdx], visited = new Set();
    while (stack.length) {
      var i = stack.pop();
      if (visited.has(i)) continue;
      visited.add(i);
      var c = ceils[i];
      if (c.state === 'flag' || c.mines < 0) continue;
      c.state = 'open';
      paintCell(i);
      if (c.mines === 0) {
        getNear(i).forEach(function (n) {
          if (!visited.has(n) && ceils[n].state !== 'open' && ceils[n].state !== 'flag') stack.push(n);
        });
      }
    }
  }

  function openCell(idx) {
    if (status === 'win' || status === 'died') return;
    var c = ceils[idx];
    if (c.state !== 'cover' && c.state !== 'unknown') return;
    if (status === 'new') {
      placeMines(idx);
      status = 'started';
      startTimer();
    }
    if (c.mines < 0) return gameOver(idx);
    floodOpen(idx);
    checkWin();
    updateHud();
  }

  function chordOpen(idx) {
    if (status !== 'started') return;
    var c = ceils[idx];
    if (c.state !== 'open' || c.mines <= 0) return;
    var near = getNear(idx);
    var flags = near.filter(function (n) { return ceils[n].state === 'flag'; }).length;
    if (flags !== c.mines) return;
    for (var k = 0; k < near.length; k++) {
      var n = near[k];
      if (ceils[n].state === 'cover' || ceils[n].state === 'unknown') {
        if (ceils[n].mines < 0) return gameOver(n);
        floodOpen(n);
      }
    }
    checkWin();
    updateHud();
  }

  function cycleFlag(idx) {
    if (status === 'win' || status === 'died') return;
    var c = ceils[idx];
    if (c.state === 'cover') c.state = 'flag';
    else if (c.state === 'flag') c.state = useMarks ? 'unknown' : 'cover';
    else if (c.state === 'unknown') c.state = 'cover';
    else return;
    paintCell(idx);
    updateHud();
  }

  function idxFromTarget(t) {
    var el = t && t.closest ? t.closest('.cell') : null;
    return el ? Number(el.dataset.idx) : -1;
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'minesweeper-act') return;
    if (d.diff) { init(d.diff); parent.postMessage({ type: 'minesweeper-size', cols: cols, rows: rows }, '*'); }
    else if (d.act === 'new') init();
    else if (d.act === 'marks') { useMarks = !useMarks; updateMenuChecks(); }
  });
  document.addEventListener('pointerdown', function () { parent.postMessage('minesweeper-menu-close', '*'); }, true);

  resetBtn.addEventListener('click', function () { init(); });

  // Mouse controls matching ShizukuIchi/minesweeper (left, right, double-press chord)
  boardEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  boardEl.addEventListener('mousemove', function (e) {
    hovering = idxFromTarget(e.target);
    if (leftDown || rightDown) showPreview();
  });
  boardEl.addEventListener('mouseleave', function () {
    hovering = -1;
    clearPreview();
  });
  boardEl.addEventListener('mousedown', function (e) {
    if (status === 'win' || status === 'died') return;
    var idx = idxFromTarget(e.target);
    if (idx < 0) return;
    hovering = idx;
    if (e.button === 0) leftDown = true;
    if (e.button === 2) rightDown = true;
    if (rightDown && !leftDown) cycleFlag(idx);
    if (leftDown) updateHud('ooh');
    showPreview();
  });
  window.addEventListener('mouseup', function (e) {
    var wasChord = leftDown && rightDown;
    var wasLeft = leftDown;
    if (e.button === 0) leftDown = false;
    if (e.button === 2) rightDown = false;
    clearPreview();
    if (status === 'win' || status === 'died') return;
    updateHud();
    if (hovering < 0) return;
    if (wasChord && (e.button === 0 || e.button === 2)) chordOpen(hovering);
    else if (wasLeft && e.button === 0 && !rightDown) openCell(hovering);
  });

  // Mobile touch support: 150ms long press to place/cycle flags (same as ShizukuIchi/minesweeper)
  boardEl.addEventListener('touchstart', function (e) {
    if (status === 'win' || status === 'died') return;
    var idx = idxFromTarget(e.target);
    if (idx < 0) return;
    touchActive = idx;
    touchMoved = false;
    clearTimeout(touchTimer);
    touchTimer = setTimeout(function () {
      if (!touchMoved && touchActive === idx) {
        cycleFlag(idx);
        touchActive = -1;
      }
    }, 150);
  }, { passive: true });
  boardEl.addEventListener('touchmove', function () {
    touchMoved = true;
    clearTimeout(touchTimer);
  }, { passive: true });
  boardEl.addEventListener('touchend', function (e) {
    clearTimeout(touchTimer);
    if (!touchMoved && touchActive >= 0) {
      e.preventDefault();
      openCell(touchActive);
    }
    touchActive = -1;
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') parent.postMessage('minesweeper-close', '*');
    if (e.key === 'F2') { e.preventDefault(); init(); }
  });
  document.addEventListener('pointerdown', function () { window.focus(); }, true);

  if (window.ResizeObserver) new ResizeObserver(fitScale).observe(stageEl);
  init('Beginner');
})();
<\/script></body></html>`;

// Reuse the HTML elements if you pasted them in, or create them automatically (same as messenger.js)
function ensureMinesweeperDom() {
    let win = $('minesweeperWin'), frame = $('minesweeperFrame'), task = $('minesweeperTask');
    if (!win) {
        win = document.createElement('div');
        win.id = 'minesweeperWin';
        win.setAttribute('role', 'dialog');
        win.setAttribute('aria-label', 'Minesweeper');
        win.setAttribute('data-window', '');
        win.hidden = true;
        win.innerHTML = `<div class="calendar-header"><span>Minesweeper</span><button id="minesweeperMin" class="win-btn" aria-label="Minimize minesweeper" title="Minimize"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.600" aria-hidden="true"><path d="M1 10h8"/></svg></button><button id="minesweeperX" class="win-btn" aria-label="Close minesweeper" title="Close">&times;</button></div><div id="minesweeperBar" class="menubar" role="menubar"><button type="button" id="msGameBtn">Game</button><button type="button" id="msHelpBtn">Help</button><div class="ms-menu" id="msGameMenu" hidden><button type="button" data-act="new">New</button><hr><button type="button" data-diff="Beginner"><span class="chk">✓</span>Beginner (9×9)</button><button type="button" data-diff="Intermediate"><span class="chk"></span>Intermediate (16×16)</button><button type="button" data-diff="Expert"><span class="chk"></span>Expert (16×30)</button><hr><button type="button" data-act="marks"><span class="chk">✓</span>Marks (?)</button><hr><button type="button" data-act="exit">Exit</button></div><div class="ms-menu ms-help" id="msHelpMenu" hidden><div><b>Left click</b><span>Open cell</span></div><div><b>Right click</b><span>Flag / ?</span></div><div><b>Left + Right</b><span>Chord open</span></div><div><b>Long press</b><span>Flag (mobile)</span></div><hr><div><b>F2</b><span>New game</span></div><div><b>Esc</b><span>Close window</span></div></div></div><iframe id="minesweeperFrame" title="Minesweeper"></iframe>`;
        document.body.appendChild(win);
        frame = win.querySelector('#minesweeperFrame');
    }
    if (!task) {
        const bar = document.querySelector('.taskbar');
        task = document.createElement('button');
        task.id = 'minesweeperTask';
        task.className = 'task';
        task.type = 'button';
        task.hidden = true;
        task.setAttribute('aria-pressed', 'false');
        task.textContent = 'Minesweeper';
        const before = bar?.querySelector('.credits');
        if (before) bar.insertBefore(task, before);
        else if (bar) bar.appendChild(task);
        else document.body.appendChild(task);
    }
    return { win, frame, task };
}

const { win: mineWin, frame: mineFrame, task: mineTask } = ensureMinesweeperDom();
const mineOpen = () => !mineTask.hidden;
const mineFocus = () => { mineFrame.focus(); mineFrame.contentWindow?.focus(); };

// Where it is and how big is handled like every other window (data-window in windows.js)

function sizeMinesweeperForMode(cols, rows) {
    const cell = 22;
    const frameW = cols * cell + 24;
    const frameH = rows * cell + 68;
    const headerH = mineWin.querySelector('.calendar-header')?.offsetHeight || 28;
    const barH = mineWin.querySelector('#minesweeperBar')?.offsetHeight || 26;
    const w = Math.min(frameW + 10, innerWidth - 24);
    const h = Math.min(frameH + 10 + headerH + barH + 4, innerHeight - 60);
    mineWin.dataset.baseW = String(w);
    mineWin.dataset.baseH = String(h);
    mineWin.style.setProperty('--z', 1);
    mineWin.style.width = `${w}px`;
    mineWin.style.height = `${h}px`;
}

function minimizeMinesweeper(min) {
    mineWin.hidden = min;
    mineTask.setAttribute('aria-pressed', !min);
    if (!min) { toFront(mineWin); mineFocus(); }
}

function showMinesweeper(open) {
    if (!open) {                                                    // closing stops the game
        mineWin.hidden = mineTask.hidden = true;
        mineFrame.removeAttribute('srcdoc'); mineFrame.src = 'about:blank';
        return;
    }
    if (mineOpen()) return minimizeMinesweeper(false);
    mineFrame.removeAttribute('src');
    mineFrame.srcdoc = minesweeperPage();
    mineTask.hidden = false;
    minimizeMinesweeper(false);
    try { glitch('tear2', 300); } catch { /* fine */ }
    mineFrame.addEventListener('load', mineFocus, { once: true });
}

sequences.mines = () => { if (root.dataset.theme === 'dream') showMinesweeper(true); };
$('minesweeperMin')?.addEventListener('click', () => minimizeMinesweeper(true));
$('minesweeperX')?.addEventListener('click', () => showMinesweeper(false));
mineTask.addEventListener('click', () => minimizeMinesweeper(!mineWin.hidden));
const msGameBtn = $('msGameBtn'), msHelpBtn = $('msHelpBtn'), msGameMenu = $('msGameMenu'), msHelpMenu = $('msHelpMenu');
function closeMsMenus() {
    if (msGameMenu) msGameMenu.hidden = true;
    if (msHelpMenu) msHelpMenu.hidden = true;
    msGameBtn?.classList.remove('open');
    msHelpBtn?.classList.remove('open');
}
msGameBtn?.addEventListener('click', e => {
    e.stopPropagation();
    const open = msGameMenu.hidden;
    closeMsMenus();
    msGameMenu.hidden = !open;
    msGameBtn.classList.toggle('open', open);
});
msHelpBtn?.addEventListener('click', e => {
    e.stopPropagation();
    const open = msHelpMenu.hidden;
    closeMsMenus();
    msHelpMenu.hidden = !open;
    msHelpBtn.classList.toggle('open', open);
});
msHelpMenu?.addEventListener('click', e => e.stopPropagation());
msGameMenu?.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    closeMsMenus();
    if (btn.dataset.act === 'exit') return showMinesweeper(false);
    if (btn.dataset.diff) mineFrame.contentWindow?.postMessage({ type: 'minesweeper-act', diff: btn.dataset.diff }, '*');
    else if (btn.dataset.act) mineFrame.contentWindow?.postMessage({ type: 'minesweeper-act', act: btn.dataset.act }, '*');
});
document.addEventListener('click', closeMsMenus);

window.addEventListener('message', e => {
    if (e.source !== mineFrame.contentWindow) return;
    if (e.data === 'minesweeper-close') { closeMsMenus(); showMinesweeper(false); }
    else if (e.data === 'minesweeper-menu-close') closeMsMenus();
    else if (e.data?.type === 'minesweeper-size') sizeMinesweeperForMode(e.data.cols, e.data.rows);
    else if (e.data?.type === 'minesweeper-state' && msGameMenu) {
        msGameMenu.querySelectorAll('[data-diff]').forEach(btn => {
            btn.querySelector('.chk').textContent = btn.dataset.diff === e.data.diff ? '✓' : '';
        });
        msGameMenu.querySelector('[data-act="marks"] .chk').textContent = e.data.marks ? '✓' : '';
    }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !mineWin.hidden) showMinesweeper(false); });
// Another theme: the game stops
new MutationObserver(() => { if (root.dataset.theme !== 'dream' && mineOpen()) showMinesweeper(false); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });