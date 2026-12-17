// ------------------------------------------------------------------
// Drawing the page
// ------------------------------------------------------------------
function updateUI() {
    const data = getAggregatedData();
    const oneDay = selectedDays.length === 1;
    const name = localStorage.getItem('title') || DEFAULT_TITLE;

    renderCalendar();
    if (document.activeElement !== $('app-title')) $('app-title').value = name;
    $('app-title-h1').textContent = name;
    queueMicrotask(signName);                                    // after the numbers are in

    $('view-label').textContent = oneDay ? `Day ${selectedDays[0]}`
        : selectedDays.length ? `Total of ${selectedDays.length} days` : 'No day picked';
    if (isWhatIf()) $('view-label').textContent += ', what if';
    document.querySelector('.hero .label').dataset.on = oneDay ? `on day ${selectedDays[0]}` : selectedDays.length ? `in ${selectedDays.length} days${isWhatIf() ? ', what if' : ''}` : '';
    if ($('worked')) $('worked').textContent = `${Array.from({ length: 31 }, (_, i) => i + 1).filter(dayHasData).length} worked`;
    if (hasLooks()) {
        const n = parseInt($('worked').textContent), b = document.createElement('b'), o = owner();
        b.textContent = n;
        $('worked').replaceChildren(`${o.who} worked `, b, ` ${n === 1 ? 'day' : 'days'} this month.`);
        if (root.dataset.look === 'stream') $('worked').replaceChildren(`${o.who} streamed `, b, n === 1 ? ' day' : ' days');
        if (root.dataset.look === 'milk') $('worked').replaceChildren(b, n === 1 ? ' day eaten' : ' days eaten');
    }
    if ($('whatIfBack')) {
        $('whatIfBack').hidden = !isWhatIf();
        $('last-updated').style.display = isWhatIf() ? 'none' : '';
    }
    document.querySelectorAll('#metrics-capture-area .controls')
        .forEach(c => c.classList.toggle('locked', !selectedDays.length));

    ['calls', 'pay', 'full', 'coll', 'rem', 'post', 'ap', 'pp'].forEach(key => {
        const el = $(`${key}-val`);
        if (!el) return;
        showNumber(el, data[key]);
        el.classList.toggle('what-if', key in whatIf);
    });
    $('ap-val-mon').textContent = `${data.ap * 2}$`;
    $('pp-val-mon').textContent = `${data.pp}$`;

    // [warn from, over above] for one day and for a total
    const limits = { credits: oneDay ? [100, 180] : [1000, 2000], iba: oneDay ? [16, 30] : [150, 300] };
    Object.entries(limits).forEach(([key, [warn, over]]) => {
        const input = $(`${key}-val`);
        input.disabled = !selectedDays.length;
        input.classList.toggle('what-if', key in whatIf);
        if (document.activeElement !== input) input.value = data[key];
        input.classList.toggle('lvl-over', data[key] > over);
        input.classList.toggle('lvl-warn', data[key] >= warn && data[key] <= over);
    });

    updateTier('pay', data.pay, data.calls);
    updateTier('full', data.full, data.calls);
    updateTier('post', data.post, data.coll);
    noticeTiers();
    breaks.drawDay?.();

}

function renderCalendar() {
    const grid = $('calendar-grid');
    const today = new Date().getDate();
    if (!grid.children.length) {
        for (let i = 1; i <= 31; i++) {
            const btn = document.createElement('button');
            btn.textContent = i;
            btn.style.setProperty('--n', i);
            listenToDay(btn, i);
            grid.appendChild(btn);
        }
    }
    [...grid.children].forEach((btn, index) => {
        const day = index + 1;
        const active = selectedDays.includes(day);
        btn.className = 'day-btn';
        btn.classList.toggle('has-data', dayHasData(day));
        btn.classList.toggle('active', active);
        btn.classList.toggle('today', day === today);
        btn.setAttribute('aria-pressed', active);
        btn.classList.toggle('shift', !!breaks.worksOn?.(day));
        btn.title = `${day === today ? 'Today. ' : ''}Double-click for just this day`;
    });
}

function dayHasData(day) {
    return Object.keys(defaultDay).some(key => allData[day][key] > 0);
}

// Picking days
//   click: add or drop a day      double-click: just that day
//   drag, or Shift-click: every day in between
const DOUBLE_CLICK = 350; // ms, timed here because phones don't report double taps
let rangeStart = selectedDays[0];
let dragging = false;
let lastClick = { day: 0, at: 0 };

function selectDays(days) {
    if (days.length === selectedDays.length && days.every(d => selectedDays.includes(d))) return;
    clearWhatIf();
    selectedDays = days;
    updateUI();
}

function selectRange(from, to) {
    const first = Math.min(from, to);
    selectDays(Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => first + i));
}

function toggleDay(day) {
    if (!selectedDays.includes(day)) return selectDays([...selectedDays, day]);
    if (selectedDays.length > 1) selectDays(selectedDays.filter(d => d !== day));
}

function listenToDay(btn, day) {
    btn.addEventListener('click', e => {
        if (e.shiftKey) return selectRange(rangeStart, day);
        rangeStart = day;
        const twice = lastClick.day === day && e.timeStamp - lastClick.at < DOUBLE_CLICK;
        lastClick = { day, at: e.timeStamp };
        if (twice) selectDays([day]);
        else toggleDay(day);
    });
    btn.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || e.shiftKey) return;
        dragging = true;
        rangeStart = day;
    });
    btn.addEventListener('pointerenter', e => {
        if (dragging && e.buttons === 1 && (day !== rangeStart || selectedDays.length > 1)) selectRange(rangeStart, day);
    });
}
['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => { dragging = false; }));

function toggleSelectAll() {
    clearWhatIf();
    const withData = [];
    for (let i = 1; i <= 31; i++) if (dayHasData(i)) withData.push(i);
    const alreadyAll = withData.every(day => selectedDays.includes(day));
    selectedDays = alreadyAll ? [new Date().getDate()] : withData;
    updateUI();
}
($('selectAll') || document.querySelector('.select-all-btn')).addEventListener('click', toggleSelectAll);
$('whatIfBack')?.addEventListener('click', () => { clearWhatIf(); updateUI(); });
