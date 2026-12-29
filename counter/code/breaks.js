// ------------------------------------------------------------------
// Breaks: your Aspect schedule, the 5 minutes either side, and the
// reschedule form. Lives in its own block, so its names stay its own.
//
// The work addresses are not in this file, because it's public on GitHub.
// They come from window.BREAKS_CONFIG (offline copy) or a setup code you
// paste once. Schedule, ID and log stay in this browser, never in Firebase.
// ------------------------------------------------------------------
if ($('breaks')) {
const load = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
let config = window.BREAKS_CONFIG || load('breaks_config');
const C = () => config;
const ready = () => !!config.aspect;

const WORK_ZONE = 'America/New_York';            // the times Aspect shows
const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const LABEL = { work: 'Working', break: 'Break', lunch: 'Lunch', other: 'Scheduled' };
const MIN = 60000, DAY = 86400000;
let zone = localStorage.getItem('scheduleZone') === 'here' ? HERE : WORK_ZONE;
let saved = load('schedule_v1');

// --- time zones ---
const partsIn = (ms, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
}).formatToParts(ms).map(p => [p.type, p.value]));
const dayOf = (ms, zone = WORK_ZONE) => { const p = partsIn(ms, zone); return `${p.year}-${p.month}-${p.day}`; };
const shiftDate = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = date => new Date(`${date}T12:00:00Z`).getUTCDay();

function readJson(text) {
    const start = text.indexOf('{"Resolutions"');
    if (start < 0) return null;
    let depth = 0, inText = false, end = -1;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (inText) { if (ch === '\\') i++; else if (ch === '"') inText = false; continue; }
        if (ch === '"') inText = true;
        else if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) { end = i + 1; break; }
    }
    if (end < 0) return null;
    const days = {};
    JSON.parse(text.slice(start, end)).Resolutions.forEach(({ Date: date, StateSpan }) => {
        days[date.slice(0, 10)] = StateSpan
            .map(s => ({ from: Date.parse(s.Start), to: Date.parse(s.Stop), kind: kindOf(s.State.Key), key: s.State.Key }))
            .filter(s => s.kind !== 'off' && s.to > s.from);
    });
    return days;
}

// "2026-12-15" + minutes after midnight in Aspect's zone -> a real moment
function moment(date, minutes) {
    const wall = Date.parse(`${date}T00:00:00Z`) + minutes * MIN;
    let guess = wall;
    for (let i = 0; i < 2; i++) {
        const p = partsIn(guess, WORK_ZONE);
        guess += wall - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    }
    return guess;
}

// The words on the Schedule Editor page, after Ctrl+A and Ctrl+C there: one cell at a time (lines or tabs), because a copy of that page gives either:
//   Sunday, 12/21/2026 / 9:00 AM - 6:00 PM / BREAK - Break / 11:00 AM - 11:15 AM
// A label line says what the times under it are. Anything else is the shift.
function readPageCells(text) {
    const days = {};
    let date = null, label = '', title = '';
    const clock = t => { const [, h, m, half] = t.match(/(\d+):(\d+)\s*([AP])M/i); return (h % 12 + (/p/i.test(half) ? 12 : 0)) * 60 + +m; };
    const stamp = /^(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day,?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
    const range = /^(\d{1,2}:\d{2}\s*[AP]M)\s*[-\u2013]\s*(\d{1,2}:\d{2}\s*[AP]M)/i;
    const named = /^([A-Za-z][A-Za-z0-9 /#&'()]{0,32}?)\s*[-\u2013]\s*(\S[^\n\t]{0,59})$/;      // "BREAK - Break", "Break 1 - Break"
    for (const raw of text.split(/[\r\n\t]+/)) {
        const line = raw.trim();
        if (!line) continue;
        let m;
        if ((m = line.match(stamp))) {
            date = `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
            days[date] ??= [];
            label = title = '';
            continue;
        }
        if (/NOTHING SCHEDULED/i.test(line)) { label = title = ''; continue; }
        if ((m = line.match(range))) {
            if (!date) continue;
            const a = clock(m[1]);
            let b = clock(m[2]);
            if (b <= a) b += 1440;
            const what = `${label} ${title}`.trim().toUpperCase();          // the label's wording decides it, not its case
            const kind = /BREAK/.test(what) ? 'break' : /LUNCH|MEAL/.test(what) ? 'lunch'
                : !what ? 'work' : /WORK|SHIFT/.test(what) ? 'work' : 'other';
            days[date].push({ from: moment(date, a), to: moment(date, b), kind, ...(kind === 'other' && title && { name: title }) });
            label = title = '';
            continue;
        }
        if ((m = line.match(named))) { label = m[1].trim(); title = m[2].trim(); }
    }
    return Object.keys(days).length ? days : null;
}

// The same page when the copy keeps it as one long line: the labels are found anywhere in the text
function readPageWords(text) {
    const days = {};
    let date = null, label = '', title = '';
    const clock = t => { const [, h, m, half] = t.match(/(\d+):(\d+)\s*([AP])M/i); return (h % 12 + (/p/i.test(half) ? 12 : 0)) * 60 + +m; };
    const token = /(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day,?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})|(NOTHING SCHEDULED)|(\d{1,2}:\d{2}\s*[AP]M)\s*[-\u2013]\s*(\d{1,2}:\d{2}\s*[AP]M)|\b([A-Za-z][A-Za-z0-9 /#&'()]{0,32}?)\s*[-\u2013]\s*([A-Za-z][^\n\t]{0,59}?)(?=\s*(?:\d{1,2}:\d{2}|[\n\t]|$))/g;
    for (const m of text.matchAll(token)) {
        if (m[1]) { date = `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; days[date] ??= []; label = title = ''; }
        else if (m[8]) [label, title] = [m[7].trim(), m[8].trim()];
        else if (m[5] && date) {
            const a = clock(m[5]);
            let b = clock(m[6]);
            if (b <= a) b += 1440;
            const what = `${label} ${title}`.trim().toUpperCase();
            const kind = /BREAK/.test(what) ? 'break' : /LUNCH|MEAL/.test(what) ? 'lunch'
                : !what ? 'work' : /WORK|SHIFT/.test(what) ? 'work' : 'other';
            days[date].push({ from: moment(date, a), to: moment(date, b), kind, ...(kind === 'other' && title && { name: title }) });
            label = title = '';
        }
    }
    return Object.keys(days).length ? days : null;
}

// Whichever of the two reads more breaks out of the same text wins, day by day: a copy that
// comes one cell per line and one that comes as a single long line are both handled
function readPage(text) {
    const cells = readPageCells(text), words = readPageWords(text);
    if (!cells) return words;
    if (!words) return cells;
    const rests = list => (list || []).filter(s => s.kind === 'break' || s.kind === 'lunch').length;
    for (const day of Object.keys(words)) if (rests(words[day]) > rests(cells[day])) cells[day] = words[day];
    return cells;
}

const time = ms => new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(ms);
const length = ms => { const m = Math.round(ms / MIN); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };
const countdown = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600);
    const rest = `${String(Math.floor(s % 3600 / 60)).padStart(2, 0)}:${String(s % 60).padStart(2, 0)}`;
    return h ? `${h}:${rest}` : rest;
};
// Aspect sends a number for each activity. The names come with the bookmark, or from the setup.
let learned = load('schedule_names');
const titleOf = key => learned[key] || config.names?.[key];
const kindOf = key => config.keys[key] || (/^(break|lunch)$/i.test(titleOf(key) || '') ? titleOf(key).toLowerCase() : 'other');
const nameOf = s => s.kind === 'other' && (titleOf(s.key) || s.name) || LABEL[s.kind];

// ------------------------------------------------------------------
// Breaks: start up to 5 minutes early or late, after that it needs rescheduling.
// However you start, it lasts 15 minutes, or 30 for lunch.
// ------------------------------------------------------------------
const GRACE = 5 * MIN;
let log = load('schedule_log');       // 'date|planned start' -> { went, back, asked }
let moves = load('schedule_moves');   // 'date|planned start' -> when you really went, after rescheduling
const keep = () => { localStorage.setItem('schedule_log', JSON.stringify(log)); localStorage.setItem('schedule_moves', JSON.stringify(moves)); };
const isRest = s => s.kind === 'break' || s.kind === 'lunch';

// The day with your moved breaks in it, and work filling the gaps
function plan(date) {
    const spans = saved[date];
    if (!spans?.length) return spans;
    let nth = 0;
    const fixed = spans.filter(s => s.kind !== 'work').map(s => {
        const id = `${date}|${s.from}`, from = moves[id] ?? log[id]?.went ?? s.from;   // a full break from when you really left
        return { ...s, id, from, to: from + s.to - s.from, planned: s.from, asked: !!log[id]?.asked, ...(s.kind === 'break' && { nth: ++nth }) };
    }).sort((x, y) => x.from - y.from);
    const out = [];
    let at = spans[0].from;
    const end = Math.max(spans.at(-1).to, ...fixed.map(s => s.to));
    fixed.forEach(s => { if (s.from > at) out.push({ from: at, to: s.from, kind: 'work' }); out.push(s); at = Math.max(at, s.to); });
    if (at < end) out.push({ from: at, to: end, kind: 'work' });
    return out;
}
const everything = () => Object.keys(saved).sort().flatMap(d => plan(d));

// What's going on right now. One answer, used by the screen and the buttons.
function status(now) {
    const all = everything();
    let start = null;                                            // the latest break that needs you to go
    for (const s of all.filter(isRest)) {
        const { went, back, asked } = log[s.id] || {};
        if (back || (asked && !went)) continue;                  // form sent: no longer late, go when you're told
        if (went) {
            if (now > s.to + 60 * MIN) continue;                 // forgot to press "I'm back"
            return { is: now <= s.to ? 'on' : 'lateBack', s };
        }
        if (now >= s.from - GRACE && now <= s.from + GRACE) start = { is: 'go', s };
        else if (now > s.from + GRACE && now < s.to + 30 * MIN) start = { is: 'late', s };
    }
    if (start) return start;
    const shift = all.find(s => now >= s.from && now < s.to);
    if (shift) {
        const day = plan(dayOf(now)) || [];
        if (shift.kind === 'other') return { is: 'busy', busy: shift };
        const next = all.find(s => s.kind !== 'work' && s.from > now && s.from - now < 12 * 60 * MIN && !log[s.id]?.went && !s.asked && day.some(d => d.id === s.id));
        const waiting = day.find(s => isRest(s) && s.asked && !log[s.id]?.went);
        return { is: 'work', next, s: waiting, end: day.at(-1)?.to ?? shift.to };
    }
    return { is: 'off', next: all.find(s => s.from > now), any: all.length > 0 };
}


const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// --- one line on the counter's screen ---
let pageTitle = document.title, peekUntil = 0;
breaks.peek = () => { peekUntil = Date.now() + 10000; drawLine(Date.now()); };
function drawLine(now) {
    const st = status(now), s = st.s, what = s && nameOf(s).toLowerCase();
    const [text, look] = {
        go: () => [`OK to go on ${what}, ${countdown(s.from + GRACE - now)} left`, 'soon'],
        late: () => [`Late for ${what} by ${countdown(now - s.from)}`, 'late'],
        on: () => [`${nameOf(s)}, ${countdown(s.to - now)} left`, s.to - now <= GRACE ? 'soon' : ''],
        lateBack: () => [`${nameOf(s)} over by ${countdown(now - s.to)}`, 'late'],
        busy: () => [`${nameOf(st.busy)}, ${countdown(st.busy.to - now)} left`, ''],
        work: () => st.next ? [`${nameOf(st.next)} in ${countdown(st.next.from - now)}`, st.next.from - now <= 10 * MIN ? 'soon' : ''] : [`Done in ${countdown(st.end - now)}`, ''],
        off: () => ['', '']
    }[st.is]();
    const line = $('breakLine');
    const [about, left] = {
        go: () => [`You can go on ${what}, time left`, countdown(s.from + GRACE - now)],
        late: () => [`Late for your ${time(s.planned)} ${what}. Why?`, `+${countdown(now - s.from)}`],
        on: () => [`${nameOf(s)}, time left`, countdown(s.to - now)],
        lateBack: () => [`${nameOf(s)} is over by`, `+${countdown(now - s.to)}`],
        busy: () => [`${nameOf(st.busy)}, time left`, countdown(st.busy.to - now)],
        work: () => st.next ? [`Next ${isRest(st.next) ? nameOf(st.next).toLowerCase() : nameOf(st.next)}`, countdown(st.next.from - now)] : ['Shift ends in', countdown(st.end - now)],
        off: () => st.next && st.next.from - now < 12 * 60 * MIN ? ['Shift starts in', countdown(st.next.from - now)] : ['', '']
    }[st.is]();
    if ($('bBig')) { $('bBig').hidden = !left; $('bBig').firstChild.textContent = about; $('bBig').lastChild.textContent = left; }
    line.textContent = text;
    line.className = look;
    line.hidden = true;                                          // the footer shows when the counter last changed, not the next break
    $('last-updated').classList.toggle('swapped', !line.hidden);
    document.title = look ? `${text} | ${pageTitle}` : pageTitle;
    const peeking = now < peekUntil, late = peeking || st.is === 'late' || st.is === 'lateBack';
    $('breaks').classList.toggle('is-late', late);
    if ($('bHead')) {
        $('bHead').hidden = !text;
        $('bHeadText').textContent = text;
        $('bHeadHint').hidden = late || !$('bDay').querySelector('button.b-row');
    }
    if ($('clock')) { $('clock').textContent = time(now); $('clock').title = `${zone.split('/').pop().replaceAll('_', ' ')} time, like Aspect`; }
    if ($('clock2')) { $('clock2').textContent = time(now); $('clock2').title = $('clock').title; }
    drawSeek(now);
    drawSpaceLine(now, st, peeking);
    setDream(peeking ? 'late' : st.is === 'off' && !st.any ? '' : st.is);
    drawNow(st);
}
// --- MySpace: the line on top, and "Online now!" ---
function drawSpaceLine(now, st, peeking) {
    const line = $('spaceMsg');
    if (!line || !hasLooks()) return;
    const o = owner(), is = peeking ? 'late' : st.is, left = (plan(dayOf(now)) || []).filter(s => isRest(s) && !log[s.id]?.back && s.to > now && !log[s.id]?.went);
    const n = left.filter(s => s.kind === 'break').length, lunch = left.some(s => s.kind === 'lunch');
    const more = [n && [`${n} ${n === 1 ? 'break' : 'breaks'}`], lunch && ['a lunch']].filter(Boolean);
    const text = {
        late: [[`${o.who} ${o.is} late for a break.`], ' Go. The calls will still be there.'],
        lateBack: [[`${o.who} ${o.is} late back.`], ' It was a good break though.'],
        on: [[`${o.who} ${o.is} on ${st.s ? nameOf(st.s).toLowerCase() : 'break'}.`], ' Please leave a message.'],
        go: [[`${o.who} can go on ${st.s ? nameOf(st.s).toLowerCase() : 'break'} now.`], ' Run.'],
        off: [st.any ? `${o.who} ${o.is} off right now. Do not call.` : `${o.who} ${o.is} on the phones. Be nice.`]
    }[is] || (more.length ? [`${o.who} ${o.has} `, more[0], ...(more[1] ? [' and ', more[1]] : []), ' left today'] : [`No breaks left. ${o.who} ${o.is} almost out of here.`]);
    const key = JSON.stringify(text);
    root.dataset.at = { late: 'late', lateBack: 'late', on: 'away', off: st.any ? 'off' : 'on' }[is] || 'on';
    if (line.dataset.key === key) return;
    line.dataset.key = key;
    line.replaceChildren(...text.map(t => Array.isArray(t) ? el('b', '', t[0]) : t));
}

// --- the shift as one timeline, breaks marked on it (Frutiger Aero and MySpace) ---
let seekFor = '';
const hoursIn = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
// The doodle cat's tail is the shift: it fills up, with a stripe for each break
function drawTail(spans, now) {
    const tail = document.querySelector('[data-tail]');
    if (!tail) return;
    const first = spans?.[0]?.from, long = spans?.length ? spans.at(-1).to - first : 1;
    tail.setAttribute('stroke-dasharray', `${spans?.length ? Math.min(100, Math.max(0, (now - first) / long * 100)).toFixed(1) : 0} 300`);
    const box = document.querySelector('[data-stripes]'), key = (spans || []).map(s => s.from).join();
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.innerHTML = (spans || []).filter(s => s.kind !== 'work').map(s => `<path d="${box.dataset.d}" pathLength="100" fill="none" stroke="${isRest(s) ? '#17181c' : '#9fb6d8'}" stroke-width="24" stroke-dasharray="0 ${((s.from - first) / long * 100).toFixed(1)} ${((s.to - s.from) / long * 100).toFixed(1)} 300"/>`).join('');
}
function drawSeek(now) {
    if (!$('seek')) return;
    const spans = plan(dayOf(now)), on = !!spans?.length;
    $('seek').classList.toggle('empty', !on);
    drawTail(spans, now);
    document.querySelectorAll('[data-shift]').forEach(x => { x.textContent = on ? `${hoursIn(now - spans[0].from)}` : ''; });
    if (!on) { seekFor = ''; $('seekBits').replaceChildren(); $('seekFrom').textContent = $('seekTo').textContent = ''; return; }
    const first = spans[0].from, last = spans.at(-1).to, part = Math.min(1, Math.max(0, (now - first) / (last - first)));
    const hours = ms => `${Math.floor(ms / 60 / MIN)}:${String(Math.floor(ms / MIN) % 60).padStart(2, '0')}`;
    const key = spans.map(s => `${s.from}${s.kind}`).join();
    if (key !== seekFor) {
        seekFor = key;
        $('seekBits').replaceChildren(...spans.filter(s => s.kind !== 'work').map(s => {
            const bit = el('i', isRest(s) ? 'rest' : 'other');
            bit.style.left = `${(s.from - first) / (last - first) * 100}%`;
            bit.style.width = `${(s.to - s.from) / (last - first) * 100}%`;
            bit.title = `${nameOf(s)}, ${time(s.from)} to ${time(s.to)}`;
            return bit;
        }));
    }
    $('seekFill').style.width = $('seekDot').style.left = `${(part * 100).toFixed(2)}%`;
    $('seekFrom').textContent = hours(part * (last - first));
    $('seekTo').textContent = hours(last - first);
    $('seek').title = `Shift ${time(first)} to ${time(last)}`;
}

$('breakLine').addEventListener('click', () => {
    showWindow('breaks', true);
    $('breaks').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// --- the buttons for right now ---
let shownNow = null;
function drawNow({ is, s }) {
    const key = `${is}|${s?.id}`;
    if (key === shownNow) return;                                // don't swap a button while it's being pressed
    shownNow = key;
    const what = s && nameOf(s).toLowerCase();
    const chip = (text, quiet, run) => { const b = el('button', `chip${quiet ? ' quiet' : ''}`, text); b.addEventListener('click', run); return b; };
    const mark = change => () => { log[s.id] = { ...log[s.id], ...change() }; keep(); draw(); };
    const back = quiet => [chip("I'm back", quiet, mark(() => ({ back: Date.now() })))];
    const row = el('div', 'chips'), also = el('div', 'b-also');
    const box = [];
    if (is === 'late') {
        const why = el('p', 'b-missed', `Missed ${time(s.planned)} ${what}. Why?`);
        const link = (text, when) => { const b = el('button', 'link-btn', text); b.addEventListener('click', mark(() => ({ went: when() }))); return b; };
        also.append(link('I just left', Date.now), link('I went on time', () => s.from));
        box.push(why);
        row.append(...reasonChips(() => s, () => typeOf(s)));
    } else {
        row.append(...({
            go: () => [chip(`I'm on ${what}`, false, mark(() => ({ went: Date.now() })))],
            on: () => back(true), lateBack: () => back(false),
            work: () => s ? [chip(`I'm on ${what} now, the rescheduled one`, true, () => {
                const now = Date.now();
                moves[s.id] = now; log[s.id] = { ...log[s.id], went: now }; keep(); draw();
            })] : []
        }[is]?.() || []));
    }
    if (row.children.length) box.push(row);
    if (also.children.length) box.push(also);
    $('bNow').replaceChildren(...box);
    if (is === 'late' || is === 'go') shownWhy = null;
    if (!$('bDay').contains(document.activeElement)) breaks.drawDay();
}

// --- the day you picked on the calendar ---
const thisMonth = day => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; };
const exists = day => day <= new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
breaks.worksOn = day => exists(day) && !!saved[thisMonth(day)]?.length;
let shownWhy = null;

breaks.drawDay = () => {
    const now = Date.now(), today = dayOf(now);
    const picked = selectedDays.length === 1 && exists(selectedDays[0]) ? thisMonth(selectedDays[0]) : today;
    const date = picked === thisMonth(new Date().getDate()) ? today : picked;
    const spans = plan(date), name = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
    $('breaks').classList.toggle('other-day', date !== today);
    $('bTitle').textContent = date === today ? 'Breaks today' : `Breaks on ${name} ${+date.slice(8)}`;
    const box = [];
    if (!spans?.length) {
        box.push(el('p', 'b-off', spans ? 'Day off' : !Object.keys(saved).length ? 'Connect Aspect to see your breaks here.' : "Aspect doesn't have this day yet."));
    } else {
        const first = spans[0].from, last = spans.at(-1).to, strip = el('div', 'strip');
        spans.forEach(s => {
            const bit = el('i', `${isRest(s) ? 'rest' : s.kind === 'other' ? 'other' : ''}${now >= s.to ? ' gone' : ''}`);
            bit.style.flex = `${s.to - s.from} 0 0`;
            bit.title = `${nameOf(s)}, ${time(s.from)} to ${time(s.to)}`;
            strip.append(bit);
        });
        if (now >= first && now < last) { const m = el('span', 'marker'); m.style.left = `${(now - first) / (last - first) * 100}%`; strip.append(m); }
        strip.title = `${time(first)} to ${time(last)}`;
        const ends = el('div', 'ends');
        ends.append(el('span', '', time(first)), el('span', '', time(last)));
        const list = el('div', 'b-list'), st = status(now);
        const look = s => st.is === 'late' && st.s.id === s.id ? ' late' : (st.is === 'go' ? st.s : st.next)?.id === s.id && date === today ? ' next' : '';
        box.push(strip, ends);
        spans.filter(s => s.kind !== 'work').forEach(s => {
            const { went, back, asked } = log[s.id] || {};
            const can = date === today && isRest(s) && !went && !asked;
            const row = el(can ? 'button' : 'div', `b-row${back || now >= s.to ? ' gone' : now >= s.from && !look(s) ? ' on' : ''}${back ? '' : look(s)}`);
            row.append(el('span', '', time(s.from)), el('span', '', nameOf(s)), el('span', '', asked && !went ? 'rescheduled' : back ? 'done' : length(s.to - s.from)));
            list.append(row);
            if (!can) return;
            row.title = 'Click to reschedule';
            row.setAttribute('aria-expanded', shownWhy === s.id);
            row.addEventListener('click', () => { shownWhy = shownWhy === s.id ? null : s.id; breaks.drawDay(); });
            if (shownWhy !== s.id) return;
            const why = el('div', 'b-why'), type = el('select', 'manual-input'), chips = el('div', 'chips');
            type.setAttribute('aria-label', 'Break type on the form');
            type.append(...TYPES.map(t => new Option(t)));
            type.value = typeOf(s);
            chips.append(...reasonChips(() => s, () => type.value));
            why.append(el('p', '', `Goes on the form as ${cairo(s.planned)} Cairo time. Tap why:`), type, chips);
            list.append(why);
        });
        if (list.children.length) box.push(list);
        if (date !== today || now < first) box.push(el('p', 'b-off', `Shift ${time(first)} to ${time(last)}`));
    }
    $('bDay').replaceChildren(...box);
};

// The calendar sits under this window. Picking a day can change the list's height, so it's
// held still while you're on the calendar. Otherwise a double-click lands on another day.
let letGo = null;
$('calendar-grid').addEventListener('pointerenter', () => {
    clearTimeout(letGo);
    if (isPage()) return;                                        // there the calendar has its own place and can't move
    $('bDay').style.height ||= getComputedStyle($('bDay')).height;   // exact: a rounded one is a hair too short and adds a scroll bar
});
$('calendar-grid').addEventListener('pointerleave', () => {
    clearTimeout(letGo);
    letGo = setTimeout(() => { $('bDay').style.height = ''; }, 600);
});

// --- the form ---
const FORM_ZONE = 'Africa/Cairo';                                // the form asks for Cairo time
const TYPES = ['1st Short Break', 'Lunch', '2nd Short Break', '3rd Short Break', '1st Overtime Break', 'Overtime Lunch', '2nd Overtime Break', '3rd Overtime Break'];
const REASONS = ['Long call', 'System issue', 'In a meeting'];
const typeOf = s => s.kind === 'lunch' ? 'Lunch' : ['1st Short Break', '2nd Short Break', '3rd Short Break'][s.nth - 1] || '3rd Short Break';
function formTime(ms) {
    const p = partsIn(ms, FORM_ZONE), h = +p.hour;
    return { hour: String(h % 12 || 12).padStart(2, '0'), minute: p.minute, half: h < 12 ? 'AM' : 'PM' };
}
const cairo = ms => { const t = formTime(ms); return `${+t.hour}:${t.minute} ${t.half}`; };
let pending = null;                                              // what the form tab should send; it asks for this

// --- the link to the form tab ---
// Browsers let background tabs speak rarely, so a quiet tab isn't a lost one. Anything
// that matters is sent anyway and checked for an answer.
const QUIET = 15 * MIN;
const isOpen = tab => !!tab && !tab.closed;
let formTab = null, formSite = '', formAt = 0, answered = false;
const formLinked = () => formTab && !formTab.closed && Date.now() - formAt < QUIET;

// Two ways to use Aspect and the form: the bookmark keeps both connected, or you copy the
// schedule page and paste it here, and fill in the form yourself.
const byPaste = () => localStorage.getItem('breaks_way') === 'paste';

function openForm() {
    if (isOpen(formTab)) { formTab.focus(); return say("If it doesn't connect by itself, click your Breaks bookmark on the form."); }   // opening it again would unload it
    if (!window.open(C().form, 'breaks-form')) return say('Your browser blocked the tab. Allow pop-ups for this page.', true);
    say(byPaste() ? '' : pending ? 'Click your Breaks bookmark on the form, and it sends.' : 'Click your Breaks bookmark on the form, then leave it open.');
}

// Without the bookmark: what to put on the form, until you say it's sent
let byHand = null;
function drawByHand() {
    $('bNow').hidden = !!byHand;                                  // the reason is picked, so make room
    if (!byHand) return drawAux();
    const { rest, rows } = byHand, box = el('div', 'by-hand'), list = el('dl', ''), keys = el('div', 'chips');
    rows.forEach(([name, value]) => list.append(el('dt', '', name), el('dd', '', value)));
    const sent = el('button', 'chip', 'I sent it'), cancel = el('button', 'chip', 'Cancel');
    sent.addEventListener('click', () => { const info = byHand.info; byHand = null; log[rest] = { ...log[rest], asked: true, askedAt: Date.now(), info, aux: '', due: false, choice: '', request: '', out: '' }; shownWhy = null; keep(); draw(); });
    cancel.addEventListener('click', () => { byHand = null; draw(); });
    keys.append(sent, cancel);
    box.append(el('p', '', 'Put this on the form and submit it:'), list, keys);
    $('bHand').replaceChildren(box);
}
function handOver() {
    answered = false;
    const job = pending;
    formTab.postMessage({ breaks: true, is: 'job', rest: job.rest, answers: job.answers, url: job.url, label: job.label }, formSite);
    sending('Filling in the form…');
    // Chrome sometimes puts a background tab to sleep
    setTimeout(() => {
        if (answered || pending !== job) return;
        formAt = 0;
        showLink();
        toast("The form tab isn't answering.", { label: 'Open it', run: openForm });
    }, 5000);
}
// The strip at the bottom while it's sending. Keeps one Cancel button, so it can't move under your mouse.
function sending(text, canCancel) {
    const box = $('toast');
    if (!box.querySelector('[data-cancel]') || !canCancel) toast(text, canCancel && { label: 'Cancel', run: () => formTab?.postMessage({ breaks: true, is: 'cancel' }, formSite) });
    if (canCancel) box.querySelector('button').dataset.cancel = '';
    box.firstChild.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove('visible'), 20000);
}

function reasonChips(which, formType) {
    const send = reason => {
        const s = which(), Q = C().questions;
        if (!s || !reason) return;
        if (pending && formLinked() && Date.now() - pending.at < MIN) return toast('Still sending the last one');
        if (!/e/i.test($('bId').value)) { openSetup('Type your ID first. You only do this once.'); return $('bId').focus(); }
        const t = formTime(s.planned);
        pending = { rest: s.id, at: Date.now(), info: { type: formType(), hour: t.hour, minute: t.minute, half: t.half, reason, id: $('bId').value.trim() }, answers: { [Q.type]: formType(), [Q.hour]: t.hour, [Q.minute]: t.minute, [Q.half]: t.half, [Q.reason]: reason, [Q.id]: $('bId').value.trim() } };
        if (formLinked()) return handOver();
        if (byPaste()) {
            byHand = { rest: s.id, info: { type: formType(), hour: t.hour, minute: t.minute, half: t.half, reason, id: $('bId').value.trim() }, rows: [['Break type', formType()], ['Time', `${t.hour}:${t.minute} ${t.half}`], ['Reason', reason], ['Your ID', $('bId').value.trim()]] };
            pending = null;
            draw();
        }
        openForm();
    };
    return [...REASONS, 'Other'].map(r => {
        const b = el('button', 'chip', r);
        b.addEventListener('click', () => {
            if (r !== 'Other') return send(r);
            // Type your own reason right here, Enter sends it
            const input = el('input', 'chip');
            input.placeholder = 'Your reason, then Enter';
            input.addEventListener('keydown', e => {
                if (e.key === 'Enter' && input.value.trim()) send(input.value.trim());
                if (e.key === 'Escape') input.replaceWith(b);
            });
            b.replaceWith(input);
            input.focus();
        });
        return b;
    });
}

// ------------------------------------------------------------------
// The bookmark. It runs only in the tab where you click it, and talks only to
// the counter that opened that tab.
//   In Aspect: reads your schedule when the counter asks. Never writes.
//   In the form: stays there and waits. When you tap a reason on the counter it
//   fills in the answers, gives you 3 seconds to cancel, and sends.
// ------------------------------------------------------------------
async function helper(C) {
    const Q = C.questions;
    const page = window.opener;
    if (!page) {
        const note = Object.assign(document.createElement('div'), { textContent: 'Open this tab from your counter first (Connect), then try again here.' });
        note.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#ffffe1;color:#000;border:1px solid #000;padding:8px 12px;font:13px sans-serif;box-shadow:2px 2px 0 #000';
        document.body.append(note);
        return setTimeout(() => note.remove(), 5000);
    }
    const tell = message => page.postMessage({ breaks: true, ...message }, '*');
    const wait = ms => new Promise(done => setTimeout(done, ms));
    const until = async (check, ms) => { for (let t = 0; t < ms; t += 100) { const found = check(); if (found) return found; await wait(100); } return null; };

    document.getElementById('breaks-bar')?.remove();
    const bar = document.createElement('div');
    bar.id = 'breaks-bar';
    bar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:99999;width:min(560px,92vw);box-sizing:border-box;padding:14px 18px;border-radius:22px;background:#1a1a1a;color:#f2eadf;font:700 14px/20px system-ui,sans-serif;display:flex;gap:14px;align-items:center;justify-content:space-between';
    const words = document.createElement('span');
    bar.append(words);
    document.body.append(bar);
    const say = text => { words.textContent = text; };

    // Keeps Chrome/Edge from freezing or throttling this tab in the background. A held Web Lock
    // and a live (loopback) WebRTC connection are both things the browser won't put to sleep.
    if (!window.breaksAwake) {
        try { navigator.locks.request('breaks-awake', () => new Promise(() => {})); } catch {}
        try {
            const a = new RTCPeerConnection(), b = new RTCPeerConnection();
            a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate);
            b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate);
            window.breaksAwake = [a, b, a.createDataChannel('breaks')];
            a.createOffer().then(o => a.setLocalDescription(o).then(() => b.setRemoteDescription(o)).then(() => b.createAnswer()).then(r => b.setLocalDescription(r).then(() => a.setRemoteDescription(r)))).catch(() => {});
        } catch { window.breaksAwake = true; }
    }

    // The "Keep awake" button. A browser only lets sound start after a real click on this page, so the
    // first click anywhere starts a tone too quiet to hear; the browser counts a tab playing sound as
    // in use. Each of the two tabs does this for itself.
    const keep = document.createElement('button');
    keep.textContent = 'Keep awake';
    keep.style.cssText = 'flex:none;border:0;border-radius:14px;padding:6px 12px;background:#f2eadf;color:#1a1a1a;font:inherit;cursor:pointer';
    bar.append(keep);
    let hum = null;
    const showHum = () => { keep.textContent = hum?.state === 'running' ? 'Awake' : 'Keep awake'; };
    const startHum = () => {
        if (hum) return hum.resume();
        try {
            hum = new AudioContext();
            hum.onstatechange = showHum;
            const tone = hum.createOscillator(), level = hum.createGain();
            level.gain.value = 0.002;                            // too quiet to hear, but not silence
            tone.frequency.value = 200;
            tone.connect(level).connect(hum.destination);
            tone.start();
            showHum();
        } catch {}
    };
    addEventListener('pointerdown', startHum, { once: true, capture: true });
    keep.addEventListener('click', startHum);

    // ---------- Aspect ----------
    if (location.origin === C.aspect) {
        if (!window.breaksLinked) {
            window.breaksLinked = true;
            // Aspect's own list of activity names, asked for once; only the ones you have are passed on
            let list = null;
            const namesFor = async text => {
                const keys = new Set(JSON.parse(text).Resolutions.flatMap(day => day.StateSpan.map(s => s.State.Key)));
                list ??= (await (await fetch(C.api.replace(/Resolutions$/, 'GetScheduleEditorMetaData?getPerspective=true'))).json()).Perspectives.flatMap(p => p.PerspectiveStates);
                return Object.fromEntries(list.filter(s => keys.has(s.Key)).map(s => [s.Key, s.Description]));
            };
            addEventListener('message', async e => {
                if (e.source !== page || !e.data?.breaks || e.data.ask !== 'schedule') return;
                const days = /^\d{4}-\d\d-\d\d$/;
                if (!days.test(e.data.from) || !days.test(e.data.to)) return;
                try {
                    const query = new URLSearchParams({ isoStartDate: e.data.from, isoStopDate: e.data.to, ...C.query });
                    const answer = await fetch(`${C.api}?${query}`, { cache: 'no-store' });
                    const text = await answer.text();
                    tell({ is: 'schedule', text, names: await namesFor(text).catch(() => ({})) });
                } catch { tell({ is: 'schedule', text: '', offline: true }); }
            });
            setInterval(() => tell({ is: 'aspect' }), 20000);       // also finds the page again after you reload it
        }
        tell({ is: 'aspect' });
        if (!document.scripts.length) {                           // the bare page: no need to show its 404
            document.title = 'Breaks link';
            document.body.replaceChildren(bar);
            return say('Connected. Keep this window open during your shift.');
        }
        say('Connected. Keep this tab open during your shift.');
        await wait(6000);
        return bar.remove();
    }

    // ---------- the form ----------
    // A fresh copy of the form is kept ready in a frame, so this code survives from one
    // request to the next. Browsers slow down timers in background tabs to one a minute,
    // so waiting here goes through messages, which they don't slow down.
    if (window.breaksForm) { window.breaksForm(); return; }
    const line = new MessageChannel();
    let sleepers = [];
    line.port1.onmessage = () => {
        const now = performance.now(), awake = sleepers.filter(s => s.at <= now);
        sleepers = sleepers.filter(s => s.at > now);
        awake.forEach(s => s.done());
        if (sleepers.length) line.port2.postMessage(0);
    };
    const rest = ms => !document.hidden ? wait(ms) : new Promise(done => { sleepers.push({ at: performance.now() + ms, done }); if (sleepers.length === 1) line.port2.postMessage(0); });
    const soon = async (check, ms) => { for (const end = performance.now() + ms; ;) { const found = check(); if (found) return found; if (performance.now() > end) return null; await rest(50); } };

    const frame = document.createElement('iframe');
    frame.title = 'Break form';
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;background:#ffffff;z-index:99998';
    let loadedAt = 0, busy = false, cancelled = false;
    let showing = location.href;
    const reload = (url = location.href) => { loadedAt = Date.now(); showing = url; frame.src = url; };
    reload();
    document.body.append(frame);
    const formPage = () => frame.contentDocument;
    const button = name => [...(formPage()?.querySelectorAll('button,[role=button]') || [])].find(b => name.test(b.textContent.trim()));
    const control = id => formPage()?.getElementById(`QuestionId_${id}`)?.closest('[data-automation-id=questionItem]')?.querySelector('input,textarea,[aria-haspopup=listbox]');
    const isText = box => box.matches('input,textarea');
    const picked = box => box.closest('[data-automation-id=questionItem]').querySelector('input:checked')?.value ?? '';
    const read = id => { const box = control(id); return box ? (box.type === 'radio' ? picked(box) : isText(box) ? box.value : box.textContent.trim()) : null; };
    const names = { [Q.type]: 'Break Type', [Q.hour]: 'Hour', [Q.minute]: 'Minute', [Q.half]: 'AM-PM', [Q.reason]: 'Reason', [Q.id]: 'your ID' };
    const idle = () => { bar.style.background = '#1a1a1a'; say('Connected. Keep this tab open: your counter sends from here.'); };

    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.style.cssText = 'flex:none;padding:8px 16px;border:0;border-radius:14px;background:#f2eadf;color:#1a1a1a;font:inherit;cursor:pointer';
    cancel.onclick = () => { cancelled = true; };

    async function fill(want) {
        const all = Object.keys(want), allThere = () => all.every(control) && button(/^Submit$/i);
        // The form draws its questions one by one, so wait until every box is there
        await soon(() => allThere() || button(/^Start now$/i), 20000);
        if (!allThere()) button(/^Start now$/i)?.click();
        if (!await soon(allThere, 10000)) return 'The form didn\'t open. You may need to sign in to Microsoft on its tab.';
        const FrameEvent = frame.contentWindow.Event;
        const set = async id => {
            if (read(id) === want[id] || !want[id]) return;
            const box = control(id);
            if (!box) return;
            if (box.type === 'radio') {
                const choice = [...box.closest('[data-automation-id=questionItem]').querySelectorAll('input[type=radio]')].find(o => o.value === want[id]);
                choice?.click();
                return rest(150);
            }
            if (isText(box)) {
                box.focus();
                Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set.call(box, want[id]);
                box.dispatchEvent(new FrameEvent('input', { bubbles: true }));
                box.dispatchEvent(new FrameEvent('change', { bubbles: true }));
                return box.blur();
            }
            box.click();
            const choices = await soon(() => { const list = [...formPage().querySelectorAll('[role=option]')]; return list.length && list; }, 2500) || [];
            const option = choices.find(o => o.textContent.trim() === want[id]);
            (option || box).click();                             // no such choice: just close the list
            if (option) await soon(() => read(id) === want[id], 1000);
            else await rest(150);
        };
        const wrong = () => all.filter(id => !want[id] || read(id) !== want[id]);
        for (let round = 0; round < 3; round++) {
            for (const id of all) await set(id);
            await rest(400);
            if (!wrong().length) return '';
        }
        return `Check ${wrong().map(id => names[id] || 'an aux question').join(', ')} on the form tab, then press Submit there.`;
    }

    async function run({ answers, rest: id, url, label }) {
        if (busy || !answers) return;
        busy = true;
        cancelled = false;
        const fail = why => { busy = false; cancel.remove(); bar.style.background = '#5c1f2b'; say(`Not sent. ${why}`); tell({ is: 'notsent', rest: id, why }); };
        bar.style.background = '#1a1a1a';
        say('Filling in…');
        tell({ is: 'filling', rest: id });
        const target = url || location.href;
        if (new URL(target).origin !== location.origin) return fail('The aux link must be on the same site as the break form.');
        if (showing !== target) { reload(target); await rest(1500); }
        let trouble = await fill(answers);
        if (trouble && !cancelled) { reload(target); await rest(1500); trouble = await fill(answers); }   // one fresh try
        if (trouble) return fail(trouble);
        const text = label || `${answers[Q.type]}, ${answers[Q.hour]}:${answers[Q.minute]} ${answers[Q.half]} Cairo. ${answers[Q.reason]}`;
        bar.append(cancel);
        for (let left = 3; left > 0; left--) {
            say(`Sending in ${left}: ${text}`);
            tell({ is: 'countdown', rest: id, left, text });
            if (await soon(() => cancelled, 1000)) return fail('Cancelled.');
        }
        cancel.remove();
        if (Object.keys(answers).some(k => read(k) !== answers[k])) return fail('An answer changed just now. Check the form tab.');
        say('Sending…');
        button(/^Submit$/i).click();
        // The questions disappear once Microsoft has accepted it
        if (!await soon(() => formPage() && !formPage().querySelector('[data-automation-id=questionItem]'), 15000)) return fail('Microsoft has not confirmed it. Look at the form tab before trying again.');
        tell({ is: 'sent', rest: id });
        bar.style.background = '#2f5a3c';
        say(`Sent: ${text}`);
        await rest(4000);
        busy = false;
        reload();                                                // ready for the next one
        idle();
    }

    addEventListener('message', e => {
        if (e.source !== page || !e.data?.breaks) return;
        if (e.data.is === 'job') run(e.data);
        if (e.data.is === 'cancel') cancelled = true;
    });
    const hello = () => tell({ is: 'formtab', busy });
    window.breaksForm = () => { document.body.append(bar); idle(); hello(); };
    setInterval(() => {
        hello();                                                 // also finds the counter again after you reload it
        if (!busy && Date.now() - loadedAt > 45 * 60000) reload();   // so the form never goes stale
    }, 20000);
    idle();
    hello();
}
const helperCode = () => `(${helper})(${JSON.stringify({ aspect: C().aspect, api: C().api, query: C().query, questions: C().questions })});void 0`;

// --- set up ---
const setupSay = (text, bad) => { $('bSetupMsg').textContent = text; $('bSetupMsg').classList.toggle('bad', !!bad); };
function openSetup(text = '') {
    $('bCodeRow').hidden = ready();
    $('bRest').hidden = !ready();
    if (ready()) {
        $('bMark').href = `javascript:${encodeURIComponent(helperCode())}`;
    }
    showWay();
    setupSay(text, !!text);
    openModal('breakSetup');
}
$('bSetupBtn').addEventListener('click', () => openSetup());
$('bDone').addEventListener('click', closeModals);
function useCode() {
    let found = null;
    try { found = JSON.parse(atob($('bCode').value.trim())); } catch { /* handled below */ }
    const web = link => /^https:\/\//.test(link || '');
    if (!web(found?.aspect) || !web(found?.form) || !found.questions || !found.keys) { setupSay($('bCode').value ? "That isn't a setup code." : '', true); return false; }
    config = found;
    localStorage.setItem('breaks_config', JSON.stringify(found));
    openSetup();
    showLink();
    return true;
}
$('bCode').addEventListener('input', useCode);
$('bId').value = localStorage.getItem('schedule_id') || '';
$('bId').addEventListener('input', () => {
    localStorage.setItem('schedule_id', $('bId').value.trim());
    if (/e/i.test($('bId').value)) setupSay('');
});
$('bMark').addEventListener('click', e => { e.preventDefault(); setupSay('Drag it to your bookmarks bar instead of clicking it.'); });
function showWay() {
    document.querySelectorAll('[name=bWay]').forEach(way => { way.checked = (way.value === 'paste') === byPaste(); });
    document.querySelectorAll('[data-way]').forEach(part => { part.hidden = (part.dataset.way === 'paste') !== byPaste(); });
}
document.querySelectorAll('[name=bWay]').forEach(way => way.addEventListener('change', () => {
    localStorage.setItem('breaks_way', way.value);
    setupSay('');
    showWay();
    showLink();
}));

// Only shown on a computer that isn't set to the same time zone as Aspect
function showZone() {
    $('bZone').hidden = HERE === WORK_ZONE;
    $('bZone').textContent = `Times: ${zone.split('/').pop().replaceAll('_', ' ')} (click to change)`;
}
$('bZone').addEventListener('click', () => {
    zone = zone === WORK_ZONE ? HERE : WORK_ZONE;
    localStorage.setItem('scheduleZone', zone === WORK_ZONE ? 'work' : 'here');
    showZone();
    draw();
});
showZone();

// --- the link to the Aspect tab ---
const EVERY = 10 * MIN;                                          // only while you're on shift
const CALM = '/breaks.txt';                                      // a bare page on Aspect's site. Its real pages reload themselves, which cuts the link
// A normal tab, because the Breaks bookmark lives in the bookmarks bar and a popup window doesn't show one.
// 'popup,width=420,height=160' gives a small window you can minimize, but then there's no bar to click the bookmark from
const LINK_WINDOW = '';
let aspect = null, heardAt = 0, askedAt = 0, news = '', hint = '', signedOut = false;
let gotAt = Number(localStorage.getItem('schedule_got')) || 0;
const linked = () => isOpen(aspect) && Date.now() - heardAt < QUIET;
const onShift = now => { const day = saved[dayOf(now)]; return !!day?.length && now > day[0].from - 60 * MIN && now < day.at(-1).to; };

function say(text, bad) { $('bMsg').textContent = text; $('bMsg').classList.toggle('bad', !!bad); }
const ago = () => { const m = Math.floor((Date.now() - gotAt) / MIN); return !gotAt ? '' : m < 1 ? 'Updated just now' : m < 60 ? `Updated ${m} min ago` : m < 1440 ? `Updated ${Math.floor(m / 60)}h ago` : `Updated ${Math.floor(m / 1440)}d ago`; };
function showLink() {
    $('bLink').textContent = !ready() ? 'Set up' : signedOut ? 'Sign in to Aspect' : linked() ? 'Refresh' : byPaste() ? 'Update schedule' : 'Connect Aspect';
    $('bForm').hidden = !ready() || !gotAt || formLinked() || byPaste();
    $('bConnect').textContent = byPaste() ? 'Open Aspect' : 'Connect Aspect';
    say(news || hint || (gotAt ? `${ago()}${!linked() ? (byPaste() ? '' : ', not connected') : formLinked() ? ', form ready' : ''}` : ''));
}

// "break moved from 10:30 AM to 12:30 PM"
function whatMoved(before, after) {
    const rests = list => (list || []).filter(isRest);
    const [a, b] = [rests(before), rests(after)];
    if (!a.length || a.length !== b.length) return '';
    return ['break', 'lunch'].flatMap(k => {
        const x = a.filter(s => s.kind === k), y = b.filter(s => s.kind === k);
        return x.length === y.length ? x.map((s, i) => [k, s.from, y[i].from]) : [];
    }).filter(([, from, to]) => from !== to).map(([k, from, to]) => `${k} moved from ${time(from)} to ${time(to)}`).join(', ');
}

function ask() {
    askedAt = Date.now();
    const today = dayOf(Date.now()), from = shiftDate(today, -weekday(today));
    aspect.postMessage({ breaks: true, ask: 'schedule', from, to: shiftDate(from, 13) }, C().aspect);
}
function take({ text, offline, names }) {
    if (names && Object.keys(names).length) {
        learned = { ...learned, ...Object.fromEntries(Object.entries(names).map(([k, v]) => [k, String(v).slice(0, 60)])) };
        localStorage.setItem('schedule_names', JSON.stringify(learned));
    }
    let days = null;
    try { days = readJson(text || ''); } catch { /* handled below */ }
    signedOut = !days;
    if (!days) { showLink(); return say(offline ? "Can't reach Aspect. You may be signed out." : 'Aspect signed you out.', true); }
    store(days);
}
function store(days) {
    const today = dayOf(Date.now()), changed = whatMoved(saved[today], days[today]), oldest = shiftDate(today, -60);
    saved = Object.fromEntries(Object.entries({ ...saved, ...days }).filter(([d]) => d >= oldest));
    gotAt = Date.now();
    localStorage.setItem('schedule_v1', JSON.stringify(saved));
    localStorage.setItem('schedule_got', gotAt);
    if (changed) {
        news = `Changed today: ${changed}`;
        toast(`Aspect changed your day: ${changed}`);
    }
    showLink();
    draw();
}

// Ctrl+V anywhere on the counter, with a copied Aspect page: only the times are kept
document.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text') || '';
    if (text.length < 40) return;                                // a name or a number, for the field you're in
    if (/^[\w+/=\s]+$/.test(text) && e.target.id !== 'bCode') {                // one long word: a setup code
        if (!ready()) openSetup();
        $('bCode').value = text.trim();
        if (useCode()) { e.preventDefault(); toast('Setup code added'); }
        return;
    }
    let days = null;
    try { days = readJson(text) || readPage(text); } catch { /* handled below */ }
    if (!days) {
        if (!e.target.closest?.('input, textarea')) toast("That isn't an Aspect schedule. Copy the whole page with Ctrl+A.");
        return;
    }
    e.preventDefault();
    news = '';
    signedOut = false;
    store(days);
    closeModals();
    showWindow('breaks', true);
    const dates = Object.keys(days), on = dates.filter(d => days[d].length).length;
    if (!news) toast(`Schedule updated: ${on} work ${on === 1 ? 'day' : 'days'}, ${dates.length - on} off`);
});

window.addEventListener('message', e => {
    if (!ready() || !e.data?.breaks) return;
    if (e.origin === C().aspect) {
        const fresh = !linked();
        aspect = e.source;
        heardAt = Date.now();
        hint = '';                                               // the bookmark was clicked, so the "click it" hint is done
        if (e.data.is === 'schedule') return take(e.data);
        if (fresh && $('breakSetup').classList.contains('active')) { closeModals(); toast('Aspect connected'); }
        if (Date.now() - gotAt > 2 * MIN && Date.now() - askedAt > MIN && (signedOut || onShift(Date.now()) || !saved[dayOf(Date.now())] || !askedAt)) ask();
        else if (fresh) showLink();
    } else if (C().formSites.includes(e.origin)) {
        const { is, rest: id } = e.data, waiting = pending && Date.now() - pending.at < 10 * MIN;
        // The earlier bookmark asks once, sends, and closes its tab
        if (is === 'form') return e.source.postMessage({ breaks: true, is: 'job', ...(waiting && !pending.url ? pending : {}) }, e.origin);
        if (is === 'formtab') {
            const fresh = !formLinked();
            formTab = e.source;
            formSite = e.origin;
            formAt = Date.now();
            if (fresh) {
                showLink();
                if (waiting && !e.data.busy) handOver();
                else toast('Form connected');
            }
            return;
        }
        // A tab that was asleep can wake up with an old request: never let that one send
        if (is === 'countdown' && !(waiting && pending.rest === id && e.data.text.endsWith(pending.label ?? pending.answers[C().questions.reason]))) return e.source.postMessage({ breaks: true, is: 'cancel' }, e.origin);
        if (!pending || pending.rest !== id) return;
        answered = true;
        if (is === 'countdown') sending(`Sending in ${e.data.left}: ${e.data.text}`, true);
        if (is === 'notsent') {
            pending = null;
            const why = String(e.data.why || '');
            toast(`Not sent. ${why}`, why === 'Cancelled.' ? undefined : { label: 'Show the form', run: () => formTab?.focus() });
            showLink();
        }
        if (is === 'sent') {
            const wasAux = !!pending.url;
            log[id] = wasAux ? { ...log[id], aux: 'sent' } : { ...log[id], asked: true, askedAt: Date.now(), info: pending.info, aux: '', due: false, choice: '', request: '', out: '' };
            pending = null;
            shownWhy = null;
            keep();
            toast(wasAux ? 'Aux time submitted' : 'Reschedule sent');
            showLink();
            draw();
        }
    }
});

function connect() {
    if (!ready()) return openSetup();
    news = '';
    hint = '';
    if (byPaste() && !linked()) {
        if (!window.open(C().aspect + C().page, 'breaks-aspect-page')) return say('Your browser blocked the tab. Allow pop-ups for this page.', true);
        return say('On Aspect: click an empty spot, Ctrl+A, Ctrl+C. Then come back here and press Ctrl+V.');
    }
    if (signedOut) {
        window.open(C().aspect + C().page, 'breaks-signin');
        return say('Sign in on that tab. This updates by itself within a minute or two.');
    }
    if (isOpen(aspect)) {
        const asked = Date.now(), lost = !linked();
        ask();
        if (lost) aspect.focus();                                // looking at a sleeping tab wakes it
        say('Asking Aspect…');
        return setTimeout(() => {
            if (heardAt >= asked) return;
            heardAt = 0;
            showLink();
            say(lost ? 'Click your Breaks bookmark in the Aspect window.' : "The Aspect window isn't answering. Click Connect Aspect.", true);
        }, 10000);
    }
    const blocked = 'Your browser blocked the window. Allow pop-ups for this page.';
    if (!window.open(C().aspect + CALM, 'breaks-aspect', LINK_WINDOW)) { setupSay(blocked, true); return say(blocked, true); }
    // Stays on screen until the bookmark connects, so the 404 doesn't look like a failure
    hint = `${LINK_WINDOW ? 'A small window' : 'A tab'} opened on Aspect. It says 404, that's expected. Click your Breaks bookmark in it, then leave it open.`;
    showLink();
}
$('bLink').addEventListener('click', () => localStorage.getItem('schedule_id') ? connect() : openSetup());
$('bConnect').addEventListener('click', connect);
$('bForm').addEventListener('click', openForm);

// --- aux time, when the reschedule isn't answered in time ---
// config.aux = { url, questions: { request, hour, minute, half } }. The time typed here is Cairo time, sent as typed.
const SLA = 30 * MIN;
const auxWarned = new Set();
const warnOnce = (key, text, action) => { if (!auxWarned.has(key)) { auxWarned.add(key); toast(text, action); } };

// When the reschedule went out. Ones sent before this was recorded count from the break's own time.
const sentAt = id => log[id]?.askedAt ?? (log[id]?.asked ? +id.split('|')[1] : 0);

// 30 minutes gone, you haven't been, and the schedule still shows the old time
function unanswered(id, now) {
    const l = log[id], [date, from] = id.split('|');
    if (!sentAt(id) || ['sent', 'rejected'].includes(l.aux)) return false;
    if (l.due) return true;                                      // once shown, it stays until you choose
    if (l.went || moves[id] !== undefined || now - sentAt(id) < SLA) return false;
    if (linked() && !byPaste() && gotAt < sentAt(id) + SLA) return false;   // wait for a fresh look at Aspect
    if (!saved[date]?.some(s => isRest(s) && s.from === +from)) return false;
    log[id] = { ...l, due: true };
    keep();
    return true;
}
const waitingFor = now => Object.keys(log).find(id => unanswered(id, now));

// First the choice: rejected, or aux time. Aux time then asks for the Request ID and the time.
function drawAux() {
    const box = $('bHand');
    if (!box || byHand) return;
    const id = waitingFor(Date.now());
    if (!id) return box.replaceChildren();
    const stage = `${id}|${log[id].choice || ''}`;
    if (box.firstChild?.dataset.aux === stage) return;           // already there: don't wipe what you're typing
    const form = el('div', 'by-hand'), keys = el('div', 'chips');
    form.dataset.aux = stage;
    const chip = (text, run) => { const c = el('button', 'chip', text); c.addEventListener('click', run); keys.append(c); };
    const set = change => { log[id] = { ...log[id], ...change }; keep(); };
    const rejected = () => { set({ aux: 'rejected', asked: false }); draw(); };   // the break is yours to reschedule again
    if (log[id].choice !== 'aux') {
        const checked = byPaste() || gotAt >= sentAt(id) + SLA;
        form.append(el('p', '', `30 minutes passed. ${checked ? 'No change on the schedule.' : "Couldn't check Aspect, so look there first."}`), keys);
        chip('Request got rejected', rejected);
        chip('Submit aux time', () => { set({ choice: 'aux' }); drawAux(); });
        return box.replaceChildren(form);
    }
    const request = el('input', 'manual-input'), at = el('input', 'manual-input');
    request.placeholder = 'Request ID';
    request.value = log[id].request || '';
    at.type = 'time';
    at.value = log[id].out || '';
    at.setAttribute('aria-label', 'Time you want to go out, Cairo time');
    request.addEventListener('input', () => set({ request: request.value.trim() }));
    at.addEventListener('input', () => set({ out: at.value }));
    form.append(el('p', '', 'Request ID, then when you want to go out (Cairo time):'), request, at, keys);
    chip('Send aux time', () => sendAux(id));
    if (byPaste()) chip('I sent it', () => { set({ aux: 'sent' }); draw(); });
    chip('Back', () => { set({ choice: '' }); drawAux(); });
    box.replaceChildren(form);
}

function sendAux(id) {
    const aux = config.aux, { request, out } = log[id];
    if (!request || !out) return toast('Enter the Request ID and the time first');
    if (!aux?.url || !aux.questions) return toast('The aux form is not set up yet');
    if (pending && formLinked() && Date.now() - pending.at < MIN) return toast('Still sending the last one');
    const Q = aux.questions, [h, minute] = out.split(':');
    const hour = String(h % 12 || 12).padStart(2, '0'), half = h < 12 ? 'AM' : 'PM';
    if (byPaste()) {
        toast(`Put on the aux form: ${request}, ${hour}:${minute} ${half}`);
        return window.open(aux.url, 'breaks-aux');
    }
    if (!formLinked()) { toast('Click your bookmark on the form, then press Send aux time again.'); return openForm(); }
    pending = { rest: id, at: Date.now(), url: aux.url, label: `Aux time: request ${request}, ${hour}:${minute} ${half} Cairo`,
        answers: { [Q.request]: request, [Q.hour]: hour, [Q.minute]: minute, [Q.half]: half } };
    handOver();
}

function checkAux(now) {
    const due = Object.keys(log).find(id => { const l = log[id]; return sentAt(id) && !l.aux && now >= sentAt(id) + SLA && gotAt < sentAt(id) + SLA; });
    if (due && linked() && now - askedAt > MIN) ask();           // look at Aspect again first
    drawAux();
    const id = waitingFor(now);
    if (id) warnOnce(id, 'No answer on your reschedule. Rejected, or submit aux time?');
}

// --- running ---
let lastMinute = 0;
function draw() {
    lastMinute = Math.floor(Date.now() / MIN);
    shownNow = null;
    drawLine(Date.now());
    drawByHand();
    renderCalendar();
    breaks.drawDay();
}
setInterval(() => {
    const now = Date.now();
    drawLine(now);
    if (Math.floor(now / MIN) === lastMinute) return;
    lastMinute = Math.floor(now / MIN);
    checkAux(now);
    if (!$('bDay').contains(document.activeElement)) breaks.drawDay();   // not while you're choosing something in it
    if (linked() && onShift(now) && now - gotAt > EVERY && now - askedAt > MIN) ask();
    else if (!pending && !$('bMsg').classList.contains('bad')) showLink();
}, 1000);
showLink();
draw();
}
