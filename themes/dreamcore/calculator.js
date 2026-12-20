// ------------------------------------------------------------------
// Easter egg (Dreamcore): type "calc" (or "calculator") to open a Windows 98
// style notepad calculator. Same structure as minesweeper.js: a self-contained
// iframe page, an ordinary data-window (drag, resize, taskbar), Esc or × closes.
//
// Features
//   - Multiline sheet: every line is evaluated live, results sit in a gutter
//   - ans, variables (x = 5), sum / avg of the lines above, # comments, "label: 5 + 5"
//   - Percent that works like a calculator: 200 + 10% = 220, 50% = 0.5
//   - Standard and Scientific keypads, DEG / RAD, memory (MC MR M+ M- MS)
//   - History panel (Enter saves a line), click to re-insert the result or the expression
//   - Sheet, history, memory and view options are remembered (localStorage in the parent)
//   - Nothing is eval()'d: it has its own small expression parser
//
// No HTML is required, the window and taskbar button are created automatically
// (same as ensureMinesweeperDom). If you prefer markup in the page, ids are:
//   calculatorTask, calculatorWin, calculatorMin, calculatorX, calculatorBar, calculatorFrame
//
// NOTE: the page below is String.raw so regexes need no double escaping.
//       Keep backticks and ${ } out of it.
// ------------------------------------------------------------------
const calcPage = () => String.raw`<!doctype html><html><head><meta charset="utf-8"><style>
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #c0c0c0; font: 11px 'MS Sans Serif', Tahoma, Arial, sans-serif; color: #000; }
body { display: flex; flex-direction: column; }
button { font-family: inherit; }

.app { flex: 1; min-height: 0; display: flex; gap: 6px; padding: 6px; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }

/* sunken white wells, like the Win98 edit controls */
.well { background: #fff; border: 2px solid; border-color: #808080 #fff #fff #808080; box-shadow: inset 1px 1px 0 #404040, inset -1px -1px 0 #dfdfdf; }

/* the sheet: textarea + result gutter, rows are exactly 20px so they line up */
.sheet { flex: 1; min-height: 60px; display: flex; overflow: hidden; }
#ed { flex: 1; min-width: 0; margin: 0; padding: 2px 4px; border: 0; outline: 0; resize: none; background: transparent; color: #000; font: 13px/20px 'Lucida Console', 'Courier New', monospace; white-space: pre; overflow: auto; }
#ed::placeholder { color: #8a8a8a; }
.res { flex: none; width: 38%; min-width: 72px; padding: 2px 0 16px; overflow: hidden; background: #f2f2f2; border-left: 1px solid #c0c0c0; }
.res .r { height: 20px; margin: 0; padding: 0 6px; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font: 700 13px/20px 'Lucida Console', 'Courier New', monospace; color: #000080; }
.res .r.soft { color: #808080; font-weight: 400; }
.res .r.hard { color: #c00000; font: 400 11px/20px Tahoma, Arial, sans-serif; }
.res .r.ok { cursor: pointer; }
.res .r.ok:hover { background: #000080; color: #fff; }

.readout { position: relative; flex: none; height: 44px; display: flex; align-items: flex-end; justify-content: flex-end; padding: 0 6px 3px; overflow: hidden; cursor: pointer; }
.flags { position: absolute; left: 6px; top: 3px; white-space: pre; font: 10px Tahoma, Arial, sans-serif; color: #000080; pointer-events: none; }
.val { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 24px/28px 'Lucida Console', 'Courier New', monospace; }
.val.dim { color: #808080; }
.val.err { color: #c00000; font-family: Tahoma, Arial, sans-serif; font-weight: 400; }

.keys { flex: none; display: grid; gap: 3px; grid-template-rows: 26px repeat(5, 30px); margin-top: 2px; }
.k { min-width: 0; height: 100%; padding: 0; border: 0; background: #c0c0c0; color: #0000ff; text-align: center; font: 700 12px Tahoma, Arial, sans-serif; cursor: pointer;
  box-shadow: inset -1px -1px #0a0a0a, inset 1px 1px #fff, inset -2px -2px #808080, inset 2px 2px #dfdfdf; }
.k:active { padding: 1px 0 0 1px; box-shadow: inset -1px -1px #fff, inset 1px 1px #0a0a0a, inset -2px -2px #dfdfdf, inset 2px 2px #808080; }
.k:focus-visible { outline: 1px dotted #000; outline-offset: -5px; }
.k.r { color: #ff0000; }
.k.m { color: #ff0000; font-size: 11px; }
.k.f { color: #800080; font-size: 11px; }
.k.eq { font-size: 14px; }

.hist { flex: none; width: 190px; display: flex; flex-direction: column; gap: 4px; }
.hist[hidden] { display: none; }
.hhead { display: flex; align-items: center; justify-content: space-between; height: 20px; }
.hhead .k { width: auto; height: 20px; padding: 0 8px; color: #000; font-weight: 400; }
.hlist { flex: 1; min-height: 0; overflow: auto; padding: 2px 0; }
.hi { padding: 3px 6px 4px; border-bottom: 1px dotted #c0c0c0; }
.he { text-align: right; color: #555; cursor: pointer; word-break: break-all; font: 12px/16px 'Lucida Console', 'Courier New', monospace; }
.hr { text-align: right; color: #000080; cursor: pointer; font: 700 14px/18px 'Lucida Console', 'Courier New', monospace; overflow: hidden; text-overflow: ellipsis; }
.he:hover, .hr:hover { background: #000080; color: #fff; }
.hist .empty { margin: 8px 6px; color: #555; font: 11px/15px Tahoma, Arial, sans-serif; }

/* Win98-ish scrollbars (WebKit/Blink; Firefox keeps its own) */
::-webkit-scrollbar { width: 16px; height: 16px; }
::-webkit-scrollbar-track { background-color: #c0c0c0; background-image: linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%), linear-gradient(45deg, #fff 25%, transparent 25%, transparent 75%, #fff 75%); background-size: 2px 2px; background-position: 0 0, 1px 1px; }
::-webkit-scrollbar-thumb { background: #c0c0c0; box-shadow: inset -1px -1px #0a0a0a, inset 1px 1px #fff, inset -2px -2px #808080, inset 2px 2px #dfdfdf; }
::-webkit-scrollbar-corner { background: #c0c0c0; }
</style></head><body>
<div class="app">
  <div class="main">
    <div class="sheet well">
      <textarea id="ed" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Calculations, one per line" placeholder="12 * (3 + 4)&#10;price = 49.99&#10;price + 8%&#10;sin(30) + ans"></textarea>
      <div class="res" id="res" aria-hidden="true"></div>
    </div>
    <div class="readout well" id="readout" title="Click to copy"><span class="flags" id="flags"></span><span class="val" id="val">0</span></div>
    <div class="keys" id="keys"></div>
  </div>
  <aside class="hist" id="hist" hidden>
    <div class="hhead"><b>History</b><button type="button" class="k" id="histClear">Clear</button></div>
    <div class="hlist well" id="histList"></div>
  </aside>
</div>
<script>
(function () {
  /*EVAL-START*/
  var S = { sci: false, hist: false, deg: true, mem: 0, history: [] };
  var CONST = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  function hard(msg) { var x = new Error(msg); x.hard = true; return x; }
  function toRad(x, env) { return env.deg ? x * Math.PI / 180 : x; }
  function fromRad(x, env) { return env.deg ? x * 180 / Math.PI : x; }
  function tidy(v) { return Math.abs(v) < 1e-14 ? 0 : v; }
  function need(c, v) { if (!c) throw hard('Invalid input'); return v; }
  function fact(n) {
    need(n >= 0 && n === Math.floor(n) && n <= 170);
    var r = 1; for (var i = 2; i <= n; i++) r *= i; return r;
  }

  // name: [argument count (-1 = one or more), function(args, env)]
  var FN = {
    sin:   [1, function (a, v) { return tidy(Math.sin(toRad(a[0], v))); }],
    cos:   [1, function (a, v) { return tidy(Math.cos(toRad(a[0], v))); }],
    tan:   [1, function (a, v) {
      if (v.deg && Math.abs((((a[0] % 180) + 180) % 180) - 90) < 1e-9) throw hard('Undefined');
      return tidy(Math.tan(toRad(a[0], v)));
    }],
    asin:  [1, function (a, v) { need(Math.abs(a[0]) <= 1); return fromRad(Math.asin(a[0]), v); }],
    acos:  [1, function (a, v) { need(Math.abs(a[0]) <= 1); return fromRad(Math.acos(a[0]), v); }],
    atan:  [1, function (a, v) { return fromRad(Math.atan(a[0]), v); }],
    sinh:  [1, function (a) { return Math.sinh(a[0]); }],
    cosh:  [1, function (a) { return Math.cosh(a[0]); }],
    tanh:  [1, function (a) { return Math.tanh(a[0]); }],
    sqrt:  [1, function (a) { return Math.sqrt(need(a[0] >= 0, a[0])); }],
    cbrt:  [1, function (a) { return Math.cbrt(a[0]); }],
    abs:   [1, function (a) { return Math.abs(a[0]); }],
    sign:  [1, function (a) { return Math.sign(a[0]); }],
    ln:    [1, function (a) { return Math.log(need(a[0] > 0, a[0])); }],
    log:   [1, function (a) { return Math.log10(need(a[0] > 0, a[0])); }],
    log2:  [1, function (a) { return Math.log2(need(a[0] > 0, a[0])); }],
    exp:   [1, function (a) { return Math.exp(a[0]); }],
    floor: [1, function (a) { return Math.floor(a[0]); }],
    ceil:  [1, function (a) { return Math.ceil(a[0]); }],
    fact:  [1, function (a) { return fact(a[0]); }],
    rad:   [1, function (a) { return a[0] * Math.PI / 180; }],
    deg:   [1, function (a) { return a[0] * 180 / Math.PI; }],
    pow:   [2, function (a) { return Math.pow(a[0], a[1]); }],
    min:   [-1, function (a) { return Math.min.apply(null, a); }],
    max:   [-1, function (a) { return Math.max.apply(null, a); }],
    hypot: [-1, function (a) { return Math.hypot.apply(null, a); }],
    round: [-1, function (a) {
      var m = Math.pow(10, a.length > 1 ? a[1] : 0);
      return Math.round(a[0] * m) / m;
    }]
  };
  function isFn(n) { return has(FN, n); }
  function reserved(n) { return isFn(n) || has(CONST, n) || /^(ans|mem|sum|avg|mod)$/.test(n); }

  // ---- number formatting -------------------------------------------------
  function fmt(n, raw) {
    if (n === 0) return '0';
    var a = Math.abs(n);
    if (a >= 1e15 || a < 1e-9) {
      return n.toExponential(11).replace(/\.?0+e/, 'e').replace('e+', 'e');
    }
    var p = parseFloat(n.toPrecision(12));
    if (raw) return String(p);
    var s = Math.abs(p) < 1e-6 ? p.toFixed(15).replace(/\.?0+$/, '') : String(p);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  // ---- tokenizer + parser ------------------------------------------------
  function tokenize(src) {
    src = src.replace(/[×·∗]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
             .replace(/\*\*/g, '^').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ');
    var toks = [], i = 0, m, rest;
    while (i < src.length) {
      var ch = src.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      rest = src.slice(i);
      if ((m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(rest))) {
        toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if ((m = /^[A-Za-z_][A-Za-z_0-9]*/.exec(rest))) {
        var id = m[0].toLowerCase();
        toks.push(id === 'mod' ? { t: 'op', v: 'mod' } : { t: 'id', v: id });
        i += m[0].length; continue;
      }
      if ('+-*/^%!(),'.indexOf(ch) >= 0) { toks.push({ t: 'op', v: ch }); i++; continue; }
      throw new Error("Unexpected '" + ch + "'");
    }
    return toks;
  }

  function parse(src) {
    var toks = tokenize(src), p = 0;
    function isOp(v) { var t = toks[p]; return !!t && t.t === 'op' && t.v === v; }
    function fail(msg) { throw new Error(msg); }
    function startsPrimary(t) { return !!t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '(')); }

    function expr() {
      var l = term();
      while (isOp('+') || isOp('-')) {
        var op = toks[p++].v, r = term();
        l = r.t === 'pct' ? { t: 'addpct', op: op, l: l, r: r.x } : { t: 'bin', op: op, l: l, r: r };
      }
      return l;
    }
    function term() {
      var l = unary();
      for (;;) {
        var t = toks[p];
        if (!t) break;
        if (t.t === 'op' && (t.v === '*' || t.v === '/' || t.v === 'mod' || t.v === '%')) {
          p++;
          l = { t: 'bin', op: t.v === '%' ? 'mod' : t.v, l: l, r: unary() };
        } else if (startsPrimary(t)) {
          l = { t: 'bin', op: '*', l: l, r: unary() };      // 2pi, 3(4+1), 2x
        } else break;
      }
      return l;
    }
    function unary() {
      if (isOp('-')) { p++; return { t: 'neg', x: unary() }; }
      if (isOp('+')) { p++; return unary(); }
      return power();
    }
    function power() {
      var b = postfix();
      if (isOp('^')) { p++; return { t: 'bin', op: '^', l: b, r: unary() }; }
      return b;
    }
    function postfix() {
      var x = primary();
      for (;;) {
        if (isOp('!')) { p++; x = { t: 'fact', x: x }; }
        else if (isOp('%') && !startsPrimary(toks[p + 1])) { p++; x = { t: 'pct', x: x }; }
        else break;
      }
      return x;
    }
    function primary() {
      var t = toks[p];
      if (!t) fail('Incomplete');
      if (t.t === 'num') { p++; return { t: 'num', v: t.v }; }
      if (t.t === 'id') {
        p++;
        if (isFn(t.v)) {
          if (!isOp('(')) {                                   // sqrt 9, sin 30
            if (FN[t.v][0] !== 1) fail(t.v + ' needs ( )');
            return { t: 'call', f: t.v, a: [unary()] };
          }
          p++;
          var args = [];
          if (!isOp(')')) {
            args.push(expr());
            while (isOp(',')) { p++; args.push(expr()); }
          }
          if (isOp(')')) p++; else if (p < toks.length) fail('Expected )');
          return { t: 'call', f: t.v, a: args };
        }
        return { t: 'var', v: t.v };
      }
      if (isOp('(')) {
        p++;
        var x = expr();
        if (isOp(')')) p++; else if (p < toks.length) fail('Expected )');   // a missing ) at the end is fine
        return x;
      }
      return fail("Unexpected '" + t.v + "'");
    }

    var tree = expr();
    if (p < toks.length) fail("Unexpected '" + toks[p].v + "'");
    return tree;
  }

  // ---- evaluator ---------------------------------------------------------
  function getVar(name, env) {
    if (has(env.vars, name)) return env.vars[name];
    if (name === 'ans') return env.ans;
    if (name === 'mem') return S.mem;
    if (name === 'sum') return env.sum;
    if (name === 'avg') return env.cnt ? env.sum / env.cnt : 0;
    if (has(CONST, name)) return CONST[name];
    throw new Error("Unknown name '" + name + "'");
  }

  function ev(n, env) {
    var a, b, l, r;
    switch (n.t) {
      case 'num': return n.v;
      case 'var': return getVar(n.v, env);
      case 'neg': return -ev(n.x, env);
      case 'pct': return ev(n.x, env) / 100;
      case 'addpct':
        l = ev(n.l, env); r = ev(n.r, env) / 100;
        return n.op === '+' ? l * (1 + r) : l * (1 - r);
      case 'fact': return fact(ev(n.x, env));
      case 'bin':
        a = ev(n.l, env); b = ev(n.r, env);
        switch (n.op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          case '/': if (b === 0) throw hard('Divide by zero'); return a / b;
          case 'mod': if (b === 0) throw hard('Divide by zero'); return ((a % b) + b) % b;
          case '^': return need(!isNaN(Math.pow(a, b)), Math.pow(a, b));
        }
        break;
      case 'call':
        var d = FN[n.f], args = n.a.map(function (x) { return ev(x, env); });
        if (d[0] >= 0 && args.length !== d[0]) throw new Error(n.f + ' needs ' + d[0] + ' value' + (d[0] > 1 ? 's' : ''));
        if (d[0] < 0 && args.length < 1) throw new Error(n.f + ' needs a value');
        return d[1](args, env);
    }
    throw new Error('Syntax error');
  }

  function evalLine(raw, env) {
    var t0 = raw.replace(/#.*$/, '').trim();
    if (!t0) return { k: 'empty' };
    var t = t0.replace(/^[A-Za-z][A-Za-z ]*:\s*/, '');            // "rent: 500 + 40"
    if (!t) return { k: 'note' };
    var name = null, m = /^([A-Za-z_][A-Za-z_0-9]*)\s*=(?!=)\s*(.*)$/.exec(t);
    if (m) {
      name = m[1].toLowerCase(); t = m[2];
      if (reserved(name)) return { k: 'hard', msg: "'" + name + "' is reserved" };
    }
    try {
      var v = ev(parse(t), env);
      if (!isFinite(v)) throw hard('Invalid input');
      if (name) env.vars[name] = v;
      env.ans = v; env.sum += v; env.cnt++;
      return { k: 'ok', v: v, s: fmt(v), raw: fmt(v, true), e: t0 };
    } catch (err) {
      if (err.hard) return { k: 'hard', msg: err.message };
      if (!/\d/.test(t)) return { k: 'note' };                      // plain text, not a calculation
      return { k: 'soft', msg: err.message };
    }
  }
  /*EVAL-END*/

  // ---- DOM ---------------------------------------------------------------
  var ed = document.getElementById('ed'), res = document.getElementById('res');
  var keysEl = document.getElementById('keys'), valEl = document.getElementById('val');
  var flagsEl = document.getElementById('flags'), readEl = document.getElementById('readout');
  var histEl = document.getElementById('hist'), histList = document.getElementById('histList');
  var rows = [], flashT = null, saveT = null, degBtn = null;

  function post(m) { parent.postMessage(m, '*'); }

  function recompute() {
    var env = { vars: {}, ans: 0, sum: 0, cnt: 0, deg: S.deg };
    rows = ed.value.split('\n').map(function (l) { return evalLine(l, env); });
    var f = document.createDocumentFragment();
    rows.forEach(function (r, i) {
      var d = document.createElement('div');
      d.className = 'r ' + r.k;
      if (r.k === 'ok') { d.textContent = r.s; d.dataset.i = String(i); d.title = 'Click to copy'; }
      else if (r.k === 'soft') { d.textContent = '…'; d.title = r.msg; }
      else if (r.k === 'hard') { d.textContent = r.msg; d.title = r.msg; }
      f.appendChild(d);
    });
    res.innerHTML = '';
    res.appendChild(f);
    res.scrollTop = ed.scrollTop;
  }

  function curLine() {
    var p = ed.selectionStart, n = 0, i = -1;
    while ((i = ed.value.indexOf('\n', i + 1)) !== -1 && i < p) n++;
    return n;
  }
  function bounds() {
    var v = ed.value, p = ed.selectionStart;
    var s = p === 0 ? 0 : v.lastIndexOf('\n', p - 1) + 1;
    var e = v.indexOf('\n', p); if (e < 0) e = v.length;
    return { s: s, e: e };
  }
  function prevValue(i) {
    for (var j = i - 1; j >= 0; j--) if (rows[j] && rows[j].k === 'ok') return rows[j].v;
    return null;
  }
  function curValue() {
    var i = curLine(), r = rows[i];
    if (r && r.k === 'ok') return r.v;
    if (!r || r.k === 'empty' || r.k === 'note') return prevValue(i);
    return null;
  }
  function lineBlank() { var b = bounds(); return ed.value.slice(b.s, b.e).trim() === ''; }

  function updateFlags() { flagsEl.textContent = (S.mem !== 0 ? 'M   ' : '') + (S.deg ? 'DEG' : 'RAD'); }
  function updateDegLabel() { if (degBtn) degBtn.textContent = S.deg ? 'DEG' : 'RAD'; }
  function flash(msg) {
    flagsEl.textContent = msg;
    clearTimeout(flashT);
    flashT = setTimeout(updateFlags, 1100);
  }

  function updateReadout() {
    var i = curLine(), r = rows[i] || { k: 'empty' }, txt, cls = '', copy = '';
    if (r.k === 'ok') { txt = r.s; copy = r.raw; }
    else if (r.k === 'hard') { txt = r.msg; cls = 'err'; }
    else {
      var v = prevValue(i);
      txt = v === null ? '0' : fmt(v);
      copy = v === null ? '' : fmt(v, true);
      if (r.k === 'soft') cls = 'dim';
    }
    readEl.dataset.copy = copy;
    valEl.textContent = txt;
    valEl.className = 'val ' + cls;
    valEl.style.fontSize = txt.length > 24 ? '12px' : txt.length > 18 ? '14px' : txt.length > 13 ? '18px' : '';
  }

  function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(flushSave, 400); }
  function flushSave() {
    clearTimeout(saveT);
    post({ type: 'calculator-save', sheet: ed.value, history: S.history, mem: S.mem });
  }
  function postState() { post({ type: 'calculator-state', sci: S.sci, hist: S.hist, deg: S.deg }); }
  function postSize() { post({ type: 'calculator-size', sci: S.sci, hist: S.hist }); }

  function onInput() { recompute(); updateReadout(); scheduleSave(); }

  // ---- editing helpers (execCommand keeps native undo/redo working) -------
  function insertText(t) {
    ed.focus();
    var ok = false;
    try { ok = document.execCommand('insertText', false, t); } catch (e) { ok = false; }
    if (!ok) { ed.setRangeText(t, ed.selectionStart, ed.selectionEnd, 'end'); onInput(); }
  }
  function deleteRange(a, b) {
    ed.focus();
    ed.setSelectionRange(a, b);
    if (a === b) return;
    var ok = false;
    try { ok = document.execCommand('delete'); } catch (e) { ok = false; }
    if (!ok) { ed.setRangeText('', a, b, 'end'); onInput(); }
  }
  function backspace() {
    ed.focus();
    var ok = false;
    try { ok = document.execCommand('delete'); } catch (e) { ok = false; }
    if (!ok) {
      var s = ed.selectionStart, e = ed.selectionEnd;
      if (s === e && s > 0) s--;
      ed.setRangeText('', s, e, 'end'); onInput();
    }
  }
  function insertOp(t) {      // an operator on an empty line continues from the last result
    if (lineBlank() && prevValue(curLine()) !== null) t = 'ans' + t;
    insertText(t);
  }
  function negate() {
    ed.focus();
    var b = bounds(), p = ed.selectionStart, before = ed.value.slice(b.s, p);
    var m = /(\d+\.?\d*|\.\d+)$/.exec(before);
    if (!m) return insertText('-');
    var st = p - m[0].length, pre = ed.value.slice(b.s, st);
    if (/(^|[-+*\/^(,%])\s*-$/.test(pre)) { deleteRange(st - 1, st); ed.setSelectionRange(p - 1, p - 1); }
    else { ed.setSelectionRange(st, st); insertText('-'); ed.setSelectionRange(p + 1, p + 1); }
  }

  function commit(i) {
    var r = rows[i];
    if (!r || r.k !== 'ok' || /^[\d.\s]*$/.test(r.e)) return;       // skip bare numbers
    var last = S.history[S.history.length - 1];
    if (last && last.e === r.e && last.v === r.raw) return;
    S.history.push({ e: r.e, v: r.raw, s: r.s });
    if (S.history.length > 200) S.history.shift();
    renderHist(); scheduleSave();
  }
  function pressEquals() {
    ed.focus();
    if (lineBlank()) return;
    var i = curLine(), e = bounds().e;
    ed.setSelectionRange(e, e);
    commit(i);
    insertText('\n');
  }

  function copyText(t) {
    if (!t) return flash('Nothing to copy');
    function fallback() {
      var ta = document.createElement('textarea'), ok = false;
      ta.value = t; ta.style.cssText = 'position:fixed;left:-99px;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta); ed.focus();
      flash(ok ? 'Copied' : 'Copy blocked');
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { flash('Copied'); ed.focus(); }, fallback);
        return;
      }
    } catch (e) { /* fall through */ }
    fallback();
  }

  // ---- history -----------------------------------------------------------
  function renderHist() {
    histList.innerHTML = '';
    if (!S.history.length) {
      var p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Nothing here yet. Press Enter after a calculation to save it.';
      histList.appendChild(p);
      return;
    }
    for (var i = S.history.length - 1; i >= 0; i--) {
      var h = S.history[i], it = document.createElement('div');
      it.className = 'hi';
      var a = document.createElement('div');
      a.className = 'he'; a.dataset.i = String(i); a.dataset.w = 'e'; a.title = 'Insert expression'; a.textContent = h.e;
      var b = document.createElement('div');
      b.className = 'hr'; b.dataset.i = String(i); b.dataset.w = 'r'; b.title = 'Insert result'; b.textContent = '= ' + h.s;
      it.appendChild(a); it.appendChild(b);
      histList.appendChild(it);
    }
  }

  // ---- keypad ------------------------------------------------------------
  function K(l, a, c) { return { l: l, a: a, c: c || '' }; }
  var SCI = [
    [K('DEG', 'deg', 'f'), K('π', 'i:pi', 'f'), K('ans', 'i:ans', 'f')],
    [K('sin', 'i:sin(', 'f'), K('cos', 'i:cos(', 'f'), K('tan', 'i:tan(', 'f')],
    [K('sin⁻¹', 'i:asin(', 'f'), K('cos⁻¹', 'i:acos(', 'f'), K('tan⁻¹', 'i:atan(', 'f')],
    [K('ln', 'i:ln(', 'f'), K('log', 'i:log(', 'f'), K('eˣ', 'i:exp(', 'f')],
    [K('xʸ', 'o:^', 'f'), K('n!', 'i:!', 'f'), K('|x|', 'i:abs(', 'f')],
    [K('10ˣ', 'i:10^', 'f'), K('mod', 'o: mod ', 'f'), K('e', 'i:e', 'f')]
  ];
  var STD = [
    [K('MC', 'mc', 'm'), K('MR', 'mr', 'm'), K('M+', 'm+', 'm'), K('M−', 'm-', 'm'), K('MS', 'ms', 'm')],
    [K('AC', 'ac', 'r'), K('C', 'c', 'r'), K('⌫', 'bs', 'r'), K('(', 'i:(', 'r'), K(')', 'i:)', 'r')],
    [K('7', 'i:7'), K('8', 'i:8'), K('9', 'i:9'), K('÷', 'o:/', 'r'), K('%', 'i:%', 'r')],
    [K('4', 'i:4'), K('5', 'i:5'), K('6', 'i:6'), K('×', 'o:*', 'r'), K('√', 'i:sqrt(', 'r')],
    [K('1', 'i:1'), K('2', 'i:2'), K('3', 'i:3'), K('−', 'o:-', 'r'), K('x²', 'o:^2', 'r')],
    [K('±', 'neg', 'r'), K('0', 'i:0'), K('.', 'i:.'), K('+', 'o:+', 'r'), K('=', 'eq', 'r eq')]
  ];

  function buildKeys() {
    keysEl.innerHTML = '';
    degBtn = null;
    keysEl.style.gridTemplateColumns = 'repeat(' + (S.sci ? 8 : 5) + ', 1fr)';
    for (var r = 0; r < 6; r++) {
      (S.sci ? SCI[r].concat(STD[r]) : STD[r]).forEach(function (k) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'k ' + k.c;
        b.textContent = k.l;
        b.dataset.a = k.a;
        if (k.a === 'deg') degBtn = b;
        keysEl.appendChild(b);
      });
    }
    updateDegLabel();
  }

  function memChanged(msg) {
    S.mem = parseFloat(S.mem.toPrecision(14));
    recompute(); updateReadout(); flash(msg); scheduleSave();
  }

  function act(a) {
    var kind = a.slice(0, 2);
    if (kind === 'i:') return insertText(a.slice(2));
    if (kind === 'o:') return insertOp(a.slice(2));
    var v, b;
    switch (a) {
      case 'deg': return setDeg(!S.deg);
      case 'mc': S.mem = 0; return memChanged('Memory cleared');
      case 'mr': return insertText('mem');
      case 'ms': case 'm+': case 'm-':
        v = curValue();
        if (v === null) return flash('Nothing to store');
        S.mem = a === 'ms' ? v : a === 'm+' ? S.mem + v : S.mem - v;
        return memChanged('M = ' + fmt(S.mem));
      case 'ac': ed.focus(); return deleteRange(0, ed.value.length);
      case 'c': b = bounds(); return deleteRange(b.s, b.e);
      case 'bs': return backspace();
      case 'neg': return negate();
      case 'eq': return pressEquals();
    }
  }

  // ---- view options ------------------------------------------------------
  function setDeg(v) { S.deg = v; updateDegLabel(); recompute(); updateReadout(); updateFlags(); postState(); scheduleSave(); }
  function setSci(v) { S.sci = v; buildKeys(); postState(); postSize(); scheduleSave(); }
  function setHist(v) { S.hist = v; histEl.hidden = !v; postState(); postSize(); scheduleSave(); }

  function menuAct(a) {
    switch (a) {
      case 'std': return setSci(false);
      case 'sci': return setSci(true);
      case 'hist': return setHist(!S.hist);
      case 'deg': return setDeg(true);
      case 'rad': return setDeg(false);
      case 'undo': ed.focus(); try { document.execCommand('undo'); } catch (e) { /* ignore */ } return;
      case 'redo': ed.focus(); try { document.execCommand('redo'); } catch (e) { /* ignore */ } return;
      case 'copy': return copyText(readEl.dataset.copy);
      case 'clear': return act('ac');
      case 'clearhist': S.history = []; renderHist(); scheduleSave(); return;
    }
  }

  function applyState(st) {
    if (typeof st.sheet === 'string') ed.value = st.sheet;
    if (Array.isArray(st.history)) {
      S.history = st.history.filter(function (h) {
        return h && typeof h.e === 'string' && typeof h.v === 'string' && typeof h.s === 'string';
      }).slice(-200);
    }
    if (typeof st.mem === 'number' && isFinite(st.mem)) S.mem = st.mem;
    if (typeof st.deg === 'boolean') S.deg = st.deg;
    if (typeof st.sci === 'boolean') S.sci = st.sci;
    if (typeof st.hist === 'boolean') S.hist = st.hist;
    histEl.hidden = !S.hist;
    buildKeys(); renderHist(); recompute(); updateFlags();
    ed.focus();
    ed.setSelectionRange(ed.value.length, ed.value.length);
    updateReadout(); postState(); postSize();
  }

  // ---- events ------------------------------------------------------------
  ed.addEventListener('input', onInput);
  ed.addEventListener('scroll', function () { res.scrollTop = ed.scrollTop; });
  ed.addEventListener('keyup', updateReadout);
  ed.addEventListener('click', updateReadout);
  ed.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if (e.key === 'Enter') { commit(curLine()); return; }          // native newline follows
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && '*/+^'.indexOf(e.key) >= 0 &&
        ed.selectionStart === ed.selectionEnd && lineBlank() && prevValue(curLine()) !== null) {
      e.preventDefault();
      insertText('ans' + e.key);
    }
  });

  keysEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
  keysEl.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) act(b.dataset.a);
  });
  res.addEventListener('click', function (e) {
    var t = e.target.closest('.r.ok');
    if (t) copyText(rows[Number(t.dataset.i)].raw);
  });
  readEl.addEventListener('click', function () { copyText(readEl.dataset.copy); });
  histList.addEventListener('mousedown', function (e) { if (e.target.closest('[data-w]')) e.preventDefault(); });
  histList.addEventListener('click', function (e) {
    var t = e.target.closest('[data-w]');
    if (!t) return;
    var h = S.history[Number(t.dataset.i)];
    if (h) insertText(t.dataset.w === 'e' ? h.e : h.v);
  });
  document.getElementById('histClear').addEventListener('click', function () { menuAct('clearhist'); ed.focus(); });

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d) return;
    if (d.type === 'calculator-init') applyState(d.state || {});
    else if (d.type === 'calculator-act') menuAct(d.act);
    else if (d.type === 'calculator-key') {
      if (d.key === 'Enter') pressEquals();
      else if (d.key === 'Backspace') backspace();
      else if (typeof d.key === 'string' && d.key.length === 1) insertText(d.key);
    }
  });
  document.addEventListener('pointerdown', function () { post('calculator-menu-close'); window.focus(); }, true);
  window.addEventListener('focus', function () { ed.focus(); });
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { flushSave(); post('calculator-menu-close'); }
  });

  buildKeys(); renderHist(); recompute(); updateFlags(); updateReadout();
})();
${'</'}script></body></html>`;

// Reuse the HTML elements if you pasted them in, or create them automatically (same as ensureMinesweeperDom)
function ensureCalculatorDom() {
    let win = $('calculatorWin'), frame = $('calculatorFrame'), task = $('calculatorTask');
    if (!win) {
        win = document.createElement('div');
        win.id = 'calculatorWin';
        win.setAttribute('role', 'dialog');
        win.setAttribute('aria-label', 'Calculator');
        win.setAttribute('data-window', '');
        win.setAttribute('data-resize', 'free');
        win.hidden = true;
        win.innerHTML = `<div class="calendar-header"><span>Calculator</span><button id="calculatorMin" class="win-btn" aria-label="Minimize calculator" title="Minimize"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.600" aria-hidden="true"><path d="M1 10h8"/></svg></button><button id="calculatorX" class="win-btn" disabled aria-label="Close calculator (disabled)" title="Close">&times;</button></div><div id="calculatorBar" class="menubar" role="menubar"><button type="button" id="calcEditBtn">Edit</button><button type="button" id="calcViewBtn">View</button><button type="button" id="calcHelpBtn">Help</button><div class="calc-menu" id="calcEditMenu" hidden><button type="button" data-act="undo"><span class="chk"></span>Undo</button><button type="button" data-act="redo"><span class="chk"></span>Redo</button><hr><button type="button" data-act="copy"><span class="chk"></span>Copy result</button><hr><button type="button" data-act="clear"><span class="chk"></span>Clear sheet</button><button type="button" data-act="clearhist"><span class="chk"></span>Clear history</button></div><div class="calc-menu" id="calcViewMenu" hidden><button type="button" data-act="std"><span class="chk">✓</span>Standard</button><button type="button" data-act="sci"><span class="chk"></span>Scientific</button><hr><button type="button" data-act="hist"><span class="chk"></span>History</button><hr><button type="button" data-act="deg"><span class="chk">✓</span>Degrees</button><button type="button" data-act="rad"><span class="chk"></span>Radians</button></div><div class="calc-menu calc-help" id="calcHelpMenu" hidden><div><b>Enter</b><span>New line, save to history</span></div><div><b>ans</b><span>Previous result</span></div><div><b>x = 5</b><span>Variable</span></div><div><b>sum, avg</b><span>Of the lines above</span></div><div><b>200 + 10%</b><span>= 220</span></div><div><b>2 pi, 3(4+1)</b><span>Implied ×</span></div><div><b># text</b><span>Comment</span></div><hr><div><b>Click a result</b><span>Copy it</span></div></div></div><iframe id="calculatorFrame" title="Calculator" allow="clipboard-write"></iframe>`;
        document.body.appendChild(win);
        frame = win.querySelector('#calculatorFrame');
    }
    if (!task) {
        const bar = document.querySelector('.taskbar');
        task = document.createElement('button');
        task.id = 'calculatorTask';
        task.className = 'task';
        task.type = 'button';
        task.hidden = true;
        task.setAttribute('aria-pressed', 'false');
        task.textContent = 'Calculator';
        const before = bar?.querySelector('.credits');
        if (before) bar.insertBefore(task, before);
        else if (bar) bar.appendChild(task);
        else document.body.appendChild(task);
    }
    return { win, frame, task };
}

const { win: calcWin, frame: calcFrame, task: calcTask } = ensureCalculatorDom();
const calcOpen = () => !calcTask.hidden;
const calcFocus = () => { calcFrame.focus(); calcFrame.contentWindow?.focus(); };
function calcIsTop() {
    if (calcWin.hidden || root.dataset.theme !== 'dream') return false;
    const z = Number(calcWin.style.zIndex) || 0;
    for (const w of document.querySelectorAll('.win, [data-window]')) {
        if (w === calcWin || w.hidden || !w.offsetWidth) continue;
        if ((Number(w.style.zIndex) || 0) > z) return false;
    }
    return true;
}

// What the calculator remembers between visits (sheet, history, memory, view). The iframe has no
// storage of its own, so it hands everything to us and we keep it in localStorage.
const CALC_KEY = 'dreamcore.calculator';
const calcState = { sci: false, hist: false, deg: true };
try {
    const saved = JSON.parse(localStorage.getItem(CALC_KEY) || '{}');
    if (saved && typeof saved === 'object') Object.assign(calcState, saved);
} catch { /* private mode: still works, just forgets */ }
const saveCalcState = () => { try { localStorage.setItem(CALC_KEY, JSON.stringify(calcState)); } catch { /* fine */ } };

// Where it is and how big is handled like every other window (data-window in windows.js)

function sizeCalculatorForMode(sci, hist) {
    const cols = sci ? 8 : 5;
    const frameW = cols * (sci ? 46 : 52) + (cols - 1) * 3 + 12 + (hist ? 196 : 0);   // keys + padding + history column
    const frameH = 390;
    const headerH = calcWin.querySelector('.calendar-header')?.offsetHeight || 28;
    const barH = calcWin.querySelector('#calculatorBar')?.offsetHeight || 26;
    const w = Math.min(frameW + 10, innerWidth - 24);
    const h = Math.min(frameH + 10 + headerH + barH + 4, innerHeight - 60);
    calcWin.dataset.baseW = String(w);
    calcWin.dataset.baseH = String(h);
    calcWin.style.setProperty('--z', 1);
    calcWin.style.width = `${w}px`;
    calcWin.style.height = `${h}px`;
}

function minimizeCalculator(min) {
    calcWin.hidden = min;
    calcTask.setAttribute('aria-pressed', !min);
    if (!min) { toFront(calcWin); calcFocus(); }
}

function showCalculator(open) {
    if (!open) return;                                              // always stays open (minimize with –)
    if (calcOpen()) return minimizeCalculator(false);
    calcFrame.removeAttribute('src');
    calcFrame.srcdoc = calcPage();
    sizeCalculatorForMode(calcState.sci, calcState.hist);
    calcTask.hidden = false;
    minimizeCalculator(false);
    try { glitch('tear2', 300); } catch { /* fine */ }
    calcFrame.addEventListener('load', () => {
        calcFrame.contentWindow?.postMessage({ type: 'calculator-init', state: calcState }, '*');
        calcFocus();
    }, { once: true });
}

sequences.calc = () => { if (root.dataset.theme === 'dream') showCalculator(true); };
sequences.calculator = sequences.calc;      // harmless if your matcher only needs "calc"
$('calculatorMin')?.addEventListener('click', () => minimizeCalculator(true));
if ($('calculatorX')) $('calculatorX').disabled = true;
calcTask.addEventListener('click', () => minimizeCalculator(!calcWin.hidden));

// Menu bar: Edit / View / Help (same behaviour as the Minesweeper menus, plus hover-to-switch)
const calcMenus = [['calcEditBtn', 'calcEditMenu'], ['calcViewBtn', 'calcViewMenu'], ['calcHelpBtn', 'calcHelpMenu']]
    .map(([b, m]) => ({ btn: $(b), menu: $(m) }));
function closeCalcMenus() {
    calcMenus.forEach(({ btn, menu }) => { if (menu) menu.hidden = true; btn?.classList.remove('open'); });
}
function openCalcMenu({ btn, menu }) {
    closeCalcMenus();
    menu.style.left = `${btn.offsetLeft}px`;
    menu.hidden = false;
    const maxLeft = Math.max(0, ($('calculatorBar')?.clientWidth || 0) - menu.offsetWidth);
    menu.style.left = `${Math.min(btn.offsetLeft, maxLeft)}px`;
    btn.classList.add('open');
}
calcMenus.forEach(entry => {
    const { btn, menu } = entry;
    if (!btn || !menu) return;
    btn.addEventListener('click', e => {
        e.stopPropagation();
        if (menu.hidden) openCalcMenu(entry); else closeCalcMenus();
    });
    btn.addEventListener('mouseenter', () => {
        if (calcMenus.some(m => m.menu && !m.menu.hidden) && menu.hidden) openCalcMenu(entry);
    });
    menu.addEventListener('click', e => {
        e.stopPropagation();
        const item = e.target.closest('button[data-act]');
        if (!item) return;
        closeCalcMenus();
        calcFrame.contentWindow?.postMessage({ type: 'calculator-act', act: item.dataset.act }, '*');
        calcFocus();
    });
});
document.addEventListener('click', closeCalcMenus);

window.addEventListener('message', e => {
    if (e.source !== calcFrame.contentWindow) return;
    const d = e.data;
    if (d === 'calculator-close') closeCalcMenus();
    else if (d === 'calculator-menu-close') { closeCalcMenus(); toFront(calcWin); }
    else if (d?.type === 'calculator-size') sizeCalculatorForMode(d.sci, d.hist);
    else if (d?.type === 'calculator-state') {
        Object.assign(calcState, { sci: !!d.sci, hist: !!d.hist, deg: !!d.deg });
        saveCalcState();
        const chk = (act, on) => {
            const el = calcWin.querySelector(`#calcViewMenu [data-act="${act}"] .chk`);
            if (el) el.textContent = on ? '✓' : '';
        };
        chk('std', !d.sci); chk('sci', d.sci); chk('hist', d.hist); chk('deg', d.deg); chk('rad', !d.deg);
    }
    else if (d?.type === 'calculator-save') {
        if (typeof d.sheet === 'string') calcState.sheet = d.sheet.slice(0, 20000);
        if (Array.isArray(d.history)) calcState.history = d.history.slice(-200);
        if (typeof d.mem === 'number' && isFinite(d.mem)) calcState.mem = d.mem;
        saveCalcState();
    }
});
calcWin.addEventListener('pointerup', e => {
    if (calcWin.hidden || e.target.closest('#calculatorMin, #calculatorX, #calculatorBar')) return;
    calcFocus();
});
document.addEventListener('keydown', e => {
    if (calcWin.hidden) return;
    if (e.key === 'Escape') { closeCalcMenus(); return; }
    if (!calcIsTop() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (calcMenus.some(m => m.menu && !m.menu.hidden)) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName))) return;
    if (e.key === 'Enter' || e.key === 'Backspace' || e.key.length === 1) {
        if (e.key === 'Enter' || e.key === 'Backspace' || /^[0-9A-Za-z+\-*/^%().=!,_# :]$/.test(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            calcFocus();
            calcFrame.contentWindow?.postMessage({ type: 'calculator-key', key: e.key }, '*');
        }
    }
});
// Another theme: it closes
const syncCalcTheme = () => { if (root.dataset.theme === 'dream' && !calcOpen()) showCalculator(true); };
new MutationObserver(syncCalcTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
syncCalcTheme();