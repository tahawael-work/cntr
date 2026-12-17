// ------------------------------------------------------------------
// Changing numbers: every change goes through setValue, so every change
// can be undone with Ctrl+Z
// ------------------------------------------------------------------
const history = [], undone = [];                                   // undone: what redo can bring back
let redoTimer = null;
function drawRedo() {
    document.querySelectorAll('.redo-btn, .redo-key').forEach(b => { b.disabled = !undone.length; });
    clearTimeout(redoTimer);                                     // left alone for 10 seconds: redo goes away
    if (undone.length) redoTimer = setTimeout(() => { undone.length = 0; drawRedo(); }, UNDO_SECONDS * 1000);
}
const UNDO_SECONDS = 10; // undo goes back through the changes made this long before the latest one

function remember(entry) {
    const at = Date.now();
    history.push({ ...entry, at });
    while (history[0].at < at - UNDO_SECONDS * 1000) history.shift();
    undone.length = 0;                                            // a new change: nothing to redo any more
    drawRedo();
}

function touch() {
    lastUpdateTimestamp = Date.now();
    localStorage.setItem('lastUpdateTimestamp', lastUpdateTimestamp);
}

function setValue(day, key, value) {
    const before = allData[day][key] || 0;
    const after = Math.max(0, value);
    if (after === before) return false;
    remember({ day, key, before });
    allData[day][key] = after;
    touch();
    saveData();
    return true;
}

// Undo and redo are the same step in two directions: put the old number back, and keep the one it replaced
function step(from, to, word, nothing) {
    const last = from.pop();
    if (!last) return toast(nothing);
    if (last.whatIf) {
        to.push({ ...last, had: last.key in whatIf, before: getAggregatedData()[last.key] });
        if (last.had) whatIf[last.key] = last.before;
        else delete whatIf[last.key];
        toast(`${word}: ${NAMES[last.key]} ${word === 'Undone' ? 'back to ' : ''}${last.before}`);
        drawRedo();
        return updateUI();
    }
    clearWhatIf();
    if (last.all) {
        to.push({ ...last, all: allData });
        allData = last.all;
        toast(word === 'Undone' ? 'Brought your data back' : 'Done again');
    } else {
        to.push({ ...last, before: allData[last.day][last.key] || 0 });
        allData[last.day][last.key] = last.before;
        selectedDays = [last.day];
        toast(`${word}: ${NAMES[last.key]} ${word === 'Undone' ? 'back to ' : ''}${last.before}`);
    }
    drawRedo();
    touch();
    saveData();
}
const undo = () => step(history, undone, 'Undone', 'Nothing to undo');
const redo = () => step(undone, history, 'Redone', 'Nothing to redo');

function anyDaySelected() {
    if (selectedDays.length) return true;
    toast('Pick a day first');
    return false;
}

// One day selected: a real change. Several: a what-if.
function putValue(key, value) {
    return selectedDays.length === 1 ? setValue(selectedDays[0], key, value) : setWhatIf(key, value);
}

window.change = function (key, amt) {
    if (!anyDaySelected()) return;
    if (putValue(key, getAggregatedData()[key] + amt)) react(key, amt);
};

// Digits that changed roll in: from below when the number goes up, from above when it drops
function showNumber(el, value) {
    const next = String(value);
    const prev = el.textContent;
    el.dataset.n = next; el.dataset.long = Math.min(4, next.length);
    if (next === prev) return;
    const up = Number(next) > Number(prev);
    const before = prev.padStart(next.length);
    el.replaceChildren(...[...next].map((digit, i) => {
        const span = document.createElement('span');
        span.textContent = digit;
        if (digit !== before[before.length - next.length + i]) span.className = up ? 'roll-up' : 'roll-down';
        return span;
    }));
}

// Reads "42" or a sum like "10+4*2". Anything else is null.
function readNumber(text) {
    const raw = String(text).trim();
    if (!raw || !/^[\d\s.+\-*/()]+$/.test(raw)) return null;
    try {
        const n = Function(`"use strict"; return (${raw})`)();
        return typeof n === 'number' && Number.isFinite(n) ? n : null;
    } catch {
        return null;
    }
}

document.querySelectorAll('.undo-btn, .undo-key').forEach(b => b.addEventListener('click', undo));
document.querySelectorAll('.redo-btn, .redo-key').forEach(b => b.addEventListener('click', redo));

// --- Double-click a number to type it ---
function startEdit(el) {
    if (el.hidden || !anyDaySelected()) return;
    const key = el.id.replace('-val', '');
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.className = 'counter-edit';
    input.value = getAggregatedData()[key];
    input.setAttribute('aria-label', `${NAMES[key]}, ${$('view-label').textContent}`);

    el.hidden = true;
    el.after(input);
    input.focus();
    input.select();

    let done = false;
    const finish = (save, refocus) => {
        if (done) return;
        done = true;
        const typed = readNumber(input.value);
        input.remove();
        el.hidden = false;
        if (refocus) el.focus();
        if (!save) return;
        if (typed === null || typed < 0) {
            toast(`That isn't a number, so ${NAMES[key]} stayed the same`);
            return;
        }
        const before = getAggregatedData()[key];
        if (putValue(key, Math.round(typed))) {
            const note = selectedDays.length > 1 ? ', not saved' : '';
            toast(`${NAMES[key]}: ${before} → ${getAggregatedData()[key]}${note}`, { label: 'Undo', run: undo });
        }
    };
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') finish(true, true);
        if (e.key === 'Escape') finish(false, true);
    });
    input.addEventListener('blur', () => finish(true, false));
}

document.querySelectorAll('.counter-val').forEach(el => {
    const key = el.id.replace('-val', '');
    el.tabIndex = 0;
    el.title = 'Double-click to type a number';
    el.setAttribute('role', 'button');
    el.addEventListener('dblclick', () => startEdit(el));
    el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); startEdit(el); }
        if (e.key === 'ArrowUp') { e.preventDefault(); window.change(key, 1); }
        if (e.key === 'ArrowDown') { e.preventDefault(); window.change(key, -1); }
    });
});

// --- The two credit fields ---
['credits', 'iba'].forEach(key => {
    const input = $(`${key}-val`);
    input.addEventListener('change', () => {
        const typed = readNumber(input.value);
        if (!anyDaySelected() || typed === null || typed < 0) {
            if (selectedDays.length) toast(`That isn't a number, so ${NAMES[key]} stayed the same`);
            input.value = getAggregatedData()[key];
            return;
        }
        putValue(key, Math.round(typed));
        input.value = getAggregatedData()[key];
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
});
