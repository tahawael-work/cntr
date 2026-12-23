// ------------------------------------------------------------------
// Daily AHT tracker (in seconds).
// Drop a Tableau CSV (Download > Crosstab) to load each day's baseline
// calls & AHT in seconds — or start logging calls straight away.
// Type a call's AHT in seconds and press Enter (or click + Add) to add it
// to the current day and see your live average AHT in seconds.
// ------------------------------------------------------------------
(function () {
    const KEEP_CSV = 'tableau_data';
    const KEEP_CALLS = 'tableau_calls';
    const KEEP_EXTRA = 'tableau_extra_days';
    const KEEP_CALLS_H = 'tableau_calls_height';

    const readJson = (k, fb) => {
        try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; }
        catch { return fb; }
    };
    const saveJson = (k, v) => {
        try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota/private mode */ }
    };
    const num = n => n == null || !isFinite(n) ? '—' : n.toLocaleString('en-US');
    const secs = n => n == null || !isFinite(n) ? '—' : `${Math.round(n)}s`;

    // Accepts seconds (245, 245s), mm:ss / h:mm:ss (4:30, 1:02:10), or minutes (4.5m, 4m 30s)
    function parseCallInput(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (!s) return null;
        let m;
        if ((m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s))) {
            return m[3] != null
                ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
                : Number(m[1]) * 60 + Number(m[2]);
        }
        if ((m = /^(\d+(?:\.\d+)?)\s*(?:m|min|mins)\s*(?:(\d+(?:\.\d+)?)\s*(?:s|sec|secs)?)?$/.exec(s))) {
            return Math.round(Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0));
        }
        if ((m = /^(\d+(?:\.\d+)?)\s*(?:s|sec|secs)?$/.exec(s))) {
            return Math.round(Number(m[1]));
        }
        return null;
    }

    // Today's date key, matching the CSV format (M/D/YY like 12/20/26, or YYYY-MM-DD if ISO)
    function currentDayKey(data) {
        const d = new Date();
        const sample = data?.today?.day || data?.days?.[0]?.day || '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(sample)) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
    }

    // --- CSV / TSV parsing (returns per-day calls + AHT in seconds) ---
    function splitDelimited(line, delim) {
        const out = [];
        let cur = '', inQ = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inQ) {
                if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
                else if (ch === '"') inQ = false;
                else cur += ch;
            } else {
                if (ch === '"') inQ = true;
                else if (ch === delim) { out.push(cur.trim()); cur = ''; }
                else cur += ch;
            }
        }
        out.push(cur.trim());
        return out;
    }

    function parse(buffer) {
        const bytes = new Uint8Array(buffer);
        const enc = bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le'
            : bytes[0] === 0xFE && bytes[1] === 0xFF ? 'utf-16be'
            : 'utf-8';
        const text = new TextDecoder(enc).decode(buffer).replace(/^\uFEFF/, '');
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (!lines.length) return null;

        const delim = lines[0].includes('\t') ? '\t' : ',';
        const head = splitDelimited(lines[0], delim).map(s => s.toLowerCase().replace(/\s+/g, ' '));
        if (head.length < 3) return null;

        const idx = {};
        head.forEach((h, i) => { if (!(h in idx)) idx[h] = i; });
        const cell = (row, name) => {
            const i = idx[name.toLowerCase().replace(/\s+/g, ' ')];
            return i == null ? null : row[i];
        };
        const number = v => {
            if (v == null || v === '') return null;
            const s = String(v).trim();
            const neg = /^\([^)]+\)/.test(s);
            const n = parseFloat(s.replace(/[$,%()\s]/g, ''));
            return isNaN(n) ? null : (neg ? -n : n);
        };
        const duration = v => {
            if (v == null || v === '') return null;
            const s = String(v).trim();
            const m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
            if (m) {
                return m[3] != null
                    ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
                    : Number(m[1]) * 60 + Number(m[2]);
            }
            return number(s);
        };

        const rows = [];
        lines.slice(1).forEach(line => {
            const r = splitDelimited(line, delim);
            if (!r[0]) return;
            const isTotal = r[0].toLowerCase() === 'total metrics';
            rows.push({
                scope: isTotal ? 'total' : r[0],
                day: r[1] || (isTotal ? 'Total' : null),
                calls: number(cell(r, 'Calls Handled')),
                aht: duration(cell(r, 'AHT'))
            });
        });

        const days = rows.filter(r => r.scope !== 'total' && r.day);
        if (!days.length && !rows.some(r => r.scope === 'total')) return null;
        return {
            at: new Date().toISOString(),
            total: rows.find(r => r.scope === 'total') || null,
            today: days[days.length - 1] || null,
            days,
            rows
        };
    }

    // --- state ---------------------------------------------------------
    let activeDay = null; // which day label is selected inside the AHT window
    let selectedAhtDays = null;

    function getBaselineRows(data) {
        if (!data) return [];
        if (Array.isArray(data.days) && data.days.length) return data.days;
        if (Array.isArray(data.rows) && data.rows.length) {
            const d = data.rows.filter(r => r.scope !== 'total' && r.day);
            if (d.length) return d;
        }
        return data.today ? [data.today] : (data.total ? [data.total] : []);
    }

    function parseDayTime(k) {
        const mdy = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(k));
        if (mdy) {
            const y = mdy[3].length === 2 ? 2000 + Number(mdy[3]) : Number(mdy[3]);
            return new Date(y, Number(mdy[1]) - 1, Number(mdy[2])).getTime();
        }
        const t = Date.parse(k);
        return isNaN(t) ? 0 : t;
    }

    function formatDayKey(dateObj, data) {
        const sample = data?.today?.day || data?.days?.[0]?.day || '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(sample)) {
            return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
        }
        return `${dateObj.getMonth() + 1}/${dateObj.getDate()}/${String(dateObj.getFullYear()).slice(-2)}`;
    }

    function toIsoDate(k) {
        const ts = parseDayTime(k);
        if (!ts) return '';
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function resolveActiveDay(data) {
        const todayKey = currentDayKey(data);
        const baseRows = getBaselineRows(data);
        const callMap = readJson(KEEP_CALLS, {});
        const extraDays = readJson(KEEP_EXTRA, []);
        const known = new Set([todayKey, ...baseRows.map(r => r.day), ...Object.keys(callMap), ...(Array.isArray(extraDays) ? extraDays : [])]);
        if (activeDay && known.has(activeDay)) return activeDay;
        return (activeDay = todayKey);
    }

    function toggleAhtDay(dayKey, focusedDay) {
        if (!selectedAhtDays) selectedAhtDays = new Set([focusedDay]);
        if (selectedAhtDays.has(dayKey)) selectedAhtDays.delete(dayKey);
        else selectedAhtDays.add(dayKey);
        activeDay = selectedAhtDays.has(dayKey) ? dayKey : (selectedAhtDays.values().next().value || dayKey);
    }

    function computeDayStats(dayKey, data, callMap) {
        const base = getBaselineRows(data).find(r => r.day === dayKey) || null;
        const logged = Array.isArray(callMap[dayKey]) ? callMap[dayKey] : [];
        const baseCalls = base && isFinite(base.calls) && base.calls > 0 ? base.calls : 0;
        const baseAht = base && isFinite(base.aht) && base.aht >= 0 ? base.aht : 0;
        const logSum = logged.reduce((s, v) => s + v, 0);
        const totalCalls = baseCalls + logged.length;
        const avgAht = totalCalls > 0 ? (baseCalls * baseAht + logSum) / totalCalls : null;
        return { base, baseCalls, baseAht, logged, logSum, totalCalls, avgAht };
    }

    function computeAllStats(dayKeys, data, callMap) {
        let baseCalls = 0, logCount = 0, ahtSum = 0, dayCount = 0;
        dayKeys.forEach(k => {
            const st = computeDayStats(k, data, callMap);
            baseCalls += st.baseCalls;
            logCount += st.logged.length;
            if (st.avgAht != null && isFinite(st.avgAht)) {
                ahtSum += st.avgAht;
                dayCount++;
            }
        });
        const totalCalls = baseCalls + logCount;
        const avgAht = dayCount > 0 ? ahtSum / dayCount : null;
        return { baseCalls, logCount, totalCalls, dayCount, avgAht };
    }

    // --- styles (Win98 / Dreamcore native chrome) ----------------------
    const css = `
#ahtWin { display: flex; flex-direction: column; width: 320px; min-width: 280px; }
#ahtWin[hidden] { display: none; }
.tab-body {
  flex: 1; min-height: 0; width: 100%; overflow: hidden;
  padding: 8px; display: flex; flex-direction: column; gap: 7px;
  font: 12px/16px var(--ui, Tahoma, Arial, sans-serif);
  color: var(--ink, #111);
}
.tab-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.tab-title { margin: 0; font-size: 12px; font-weight: 700; color: var(--ink, #111); }
.tab-badge {
  padding: 1px 6px; font-size: 10px; font-weight: 700; white-space: nowrap;
  background: #e6ebf8; border: 1px solid #7f94cc; color: #0b1f8f;
}

.tab-hero {
  display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  padding: 8px 10px; background: #fff;
  box-shadow: var(--down, inset 1px 1px 0 #6f6c65, inset -1px -1px 0 #fff, inset 2px 2px 0 #3d3b37);
}
.tab-hero-left { display: flex; flex-direction: column; gap: 1px; }
.tab-hero-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #555; }
.tab-hero-meta { font-size: 11px; color: #444; font-variant-numeric: tabular-nums; }
.tab-hero-val {
  font: 700 26px/28px 'Lucida Console', 'Courier New', monospace;
  color: #0b1f8f; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.tab-total-bar {
  display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
  padding: 4px 10px; background: #e8ecf7; border: 1px solid #8a9bd1;
  font-size: 11px; color: #1d2c5c; font-variant-numeric: tabular-nums;
}
.tab-total-bar b {
  font: 700 13px/15px 'Lucida Console', 'Courier New', monospace;
  color: #0b1f8f; white-space: nowrap;
}

.tab-add { display: grid; grid-template-columns: 1fr auto; gap: 5px; align-items: stretch; }
.tab-input {
  width: 100%; min-width: 0; padding: 4px 6px; border: 0;
  background: #fff; color: #111;
  box-shadow: var(--down, inset 1px 1px 0 #6f6c65, inset -1px -1px 0 #fff, inset 2px 2px 0 #3d3b37);
  font: 700 13px/16px 'Lucida Console', 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
}
.tab-input::placeholder { color: #8a8a8a; font-family: var(--ui, Tahoma, Arial, sans-serif); font-weight: 400; font-size: 12px; }
.tab-input:focus, .tab-input:focus-visible { outline: none; box-shadow: inset 1px 1px 0 #0b1f8f, inset -1px -1px 0 #8fb0ff, inset 2px 2px 0 #07165c; }
.tab-input:disabled { background: #e8e6e0; color: #7a7770; cursor: not-allowed; }
.tab-btn:disabled { opacity: .6; cursor: not-allowed; pointer-events: none; }

.tab-btn {
  padding: 4px 10px; border: 0; cursor: pointer; white-space: nowrap;
  background: var(--face, #d0ccc2); color: #111;
  box-shadow: var(--up, inset 1px 1px 0 #fff, inset -1px -1px 0 #5c5a55, inset -2px -2px 0 #9a968d);
  font: 400 12px/16px var(--ui, Tahoma, Arial, sans-serif);
}
.tab-btn:active {
  padding: 5px 9px 3px 11px;
  box-shadow: var(--down, inset 1px 1px 0 #6f6c65, inset -1px -1px 0 #fff, inset 2px 2px 0 #3d3b37);
}
.tab-btn.primary {
  background: var(--primary, #1233b4); color: var(--on-primary, #fff); font-weight: 700;
  box-shadow: inset 1px 1px 0 #6d8df2, inset -1px -1px 0 #07165c, inset -2px -2px 0 #0d248a;
}
.tab-btn.primary:active { box-shadow: inset 1px 1px 0 #07165c, inset -1px -1px 0 #6d8df2; }

.tab-sec-head { display: flex; align-items: center; justify-content: space-between; margin: 1px 0 -3px; }
.tab-sec-head span { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #4a4740; }
.tab-sec-actions { display: flex; align-items: center; gap: 8px; }
.tab-inline-date {
  width: 84px; padding: 1px 5px; border: 1px solid #0b1f8f;
  background: #fff; color: #111; box-shadow: none; outline: none;
  font: 700 12px/15px var(--ui, Tahoma, Arial, sans-serif);
  font-variant-numeric: tabular-nums;
}
.tab-inline-date:focus, .tab-inline-date:focus-visible { outline: none; border-color: #0b1f8f; box-shadow: 0 0 0 1px #8fb0ff; }
.tab-day-row.editable { cursor: pointer; }
.tab-link {
  padding: 0; border: 0; background: none; cursor: pointer;
  color: #0b1f8f; font: 400 11px/14px var(--ui, Tahoma, Arial, sans-serif); text-decoration: underline;
}
.tab-link:hover { color: #8e0b12; }

.tab-well {
  background: #fff; overflow: auto;
  box-shadow: var(--down, inset 1px 1px 0 #6f6c65, inset -1px -1px 0 #fff, inset 2px 2px 0 #3d3b37);
}
.tab-calls { flex: none; height: 112px; min-height: 48px; max-height: 420px; }
.tab-splitter {
  flex: none; height: 6px; margin: -4px 0 -3px; cursor: ns-resize; position: relative;
  touch-action: none; user-select: none; -webkit-user-select: none;
}
.tab-splitter::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 32px; height: 2px;
  transform: translate(-50%, -50%);
  border-top: 1px solid #8a877e; border-bottom: 1px solid #fff;
}
.tab-splitter:hover::after { border-top-color: #0b1f8f; }
.tab-days { flex: 1 1 0; min-height: 54px; max-height: none; }

.tab-row {
  display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 8px;
  padding: 3px 6px 3px 8px; border-bottom: 1px dotted #d6d3cb;
  font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums;
}
.tab-row:last-child { border-bottom: 0; }
.tab-row:nth-child(even) { background: #f6f5f1; }
.tab-row .idx { color: #555; }
.tab-row .sec { font: 700 12px/16px 'Lucida Console', 'Courier New', monospace; color: #0b1f8f; }
.tab-del {
  width: 18px; height: 18px; padding: 0; border: 0; cursor: pointer;
  background: transparent; color: #7a7770; font: 700 13px/18px Tahoma, sans-serif;
}
.tab-del:hover { background: #8e0b12; color: #fff; }

.tab-day-row {
  width: 100%; display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 10px;
  padding: 3px 8px; border: 0; border-bottom: 1px dotted #d6d3cb;
  background: transparent; color: #111; text-align: left; cursor: pointer;
  font: 400 12px/16px var(--ui, Tahoma, Arial, sans-serif); font-variant-numeric: tabular-nums;
}
.tab-day-row:last-child { border-bottom: 0; }
.tab-day-row:nth-child(even) { background: #f6f5f1; }
.tab-day-row:hover { background: #e8ecf7; }
.tab-day-row.active { background: #0b1f8f; color: #fff; font-weight: 700; }
.tab-day-row.active .c-calls, .tab-day-row.active .c-aht { color: #fff; }
.tab-day-row .c-calls { color: #555; font-size: 11px; white-space: nowrap; }
.tab-day-row .c-aht { font: 700 12px/16px 'Lucida Console', 'Courier New', monospace; color: #0b1f8f; white-space: nowrap; }

.tab-empty { margin: 0; padding: 9px 8px; color: #666; font-size: 11px; text-align: center; }

.tab-csv-row { display: flex; align-items: center; gap: 6px; }
.tab-drop {
  flex: 1; min-width: 0;
  padding: 7px 8px; text-align: center; cursor: pointer;
  border: 1px dashed #7f7c75; background: #dfddd6; color: #333; font-size: 11px;
}
.tab-drop.on { border-color: #0b1f8f; background: #e4eafb; color: #0b1f8f; }
.tab-err {
  margin: 0; padding: 4px 7px; font-size: 11px; font-weight: 700;
  background: #fdeaea; border: 1px solid #b52b2b; color: #8e0b12;
}
`;
    const addStyle = () => {
        if (document.getElementById('tabStyle')) return;
        const s = Object.assign(document.createElement('style'), { id: 'tabStyle', textContent: css });
        document.head.append(s);
    };

    function getWin() {
        let win = $('ahtWin');
        if (!win) {
            if (typeof newWindow === 'function') {
                win = newWindow({ id: 'ahtWin', title: 'AHT', start: { x: 60, y: 120 }, resize: 'free' });
            } else {
                win = document.createElement('div');
                win.id = 'ahtWin';
                win.setAttribute('data-window', '');
                win.setAttribute('data-resize', 'free');
                win.hidden = true;
                win.innerHTML = '<div class="calendar-header"><span>AHT</span><button type="button" class="win-btn" data-close aria-label="Close">&times;</button></div>';
                document.body.append(win);
            }
        }
        // Keep windows.js chrome (.calendar-header, .grip, .edge-*) intact so drag & resize always work
        let body = win.querySelector(':scope > .tab-body');
        if (!body) {
            body = document.createElement('div');
            body.className = 'tab-body';
            win.append(body);
        }
        if (!win.dataset.ahtCloseSync) {
            win.dataset.ahtCloseSync = '1';
            new MutationObserver(() => {
                const b = $('ahtBtn');
                if (b) b.setAttribute('aria-pressed', String(!win.hidden));
                saveAhtOpen(!win.hidden);
            }).observe(win, { attributes: true, attributeFilter: ['hidden'] });
        }
        return { win, body };
    }

    const OPEN_KEY = 'win_open';
    const saveAhtOpen = on => {
        const map = readJson(OPEN_KEY, {});
        map.ahtWin = !!on;
        saveJson(OPEN_KEY, map);
    };

    function setPressed(on) {
        const b = $('ahtBtn');
        if (b) b.setAttribute('aria-pressed', String(!!on));
        saveAhtOpen(!!on);
    }

    function syncCounterCalls(totalCalls) {
        if (typeof setValue !== 'function' || !Array.isArray(selectedDays) || selectedDays.length !== 1) return;
        setValue(selectedDays[0], 'calls', totalCalls);
        if (typeof updateUI === 'function') updateUI();
    }

    function draw(error, refocus) {
        addStyle();
        const data = readJson(KEEP_CSV, null);
        const callMap = readJson(KEEP_CALLS, {});
        const dayKey = resolveActiveDay(data);
        const todayKey = currentDayKey(data);
        const baseRows = getBaselineRows(data);
        const extraDays = Array.isArray(readJson(KEEP_EXTRA, [])) ? readJson(KEEP_EXTRA, []) : [];
        const dayKeys = [...new Set([...baseRows.map(r => r.day), ...Object.keys(callMap), ...extraDays, todayKey])]
            .sort((a, b) => parseDayTime(a) - parseDayTime(b));
        const selectedDayKeys = selectedAhtDays ? [...selectedAhtDays].filter(k => dayKeys.includes(k)) : [];
        if (selectedAhtDays && selectedDayKeys.length !== selectedAhtDays.size) {
            selectedAhtDays = new Set(selectedDayKeys);
        }
        const hasSelection = selectedDayKeys.length > 0;
        const isPastDay = selectedDayKeys.length < 2 && parseDayTime(dayKey) < parseDayTime(todayKey);
        const stats = computeDayStats(dayKey, data, callMap);
        const overallStats = computeAllStats(dayKeys, data, callMap);
        const selectedStats = hasSelection ? computeAllStats(selectedDayKeys, data, callMap) : null;
        const { win, body } = getWin();
        body.replaceChildren();

        function openDateRename(targetEl, oldKey) {
            if (!extraDays.includes(oldKey) || oldKey === todayKey) return;
            const dateIn = Object.assign(document.createElement('input'), {
                type: 'text',
                className: 'tab-inline-date',
                value: oldKey,
                placeholder: 'MM/DD/YY',
                size: 10
            });
            let done = false;
            const finish = save => {
                if (done) return;
                done = true;
                const raw = dateIn.value.trim();
                if (!save || !raw) return draw();
                const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(raw);
                if (!match) return draw('Use MM/DD/YY format (e.g. 12/21/26).');
                const m = Number(match[1]), d = Number(match[2]);
                const y = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
                const dt = new Date(y, m - 1, d);
                if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
                    return draw('Invalid date. Use MM/DD/YY (e.g. 12/21/26).');
                }
                const newKey = formatDayKey(dt, data);
                if (newKey === oldKey) return draw();
                if (baseRows.some(r => r.day === newKey)) return draw(`Day ${newKey} already exists in your CSV.`);
                if (newKey === todayKey) return draw(`Use the existing ${todayKey} row for today.`);
                saveJson(KEEP_EXTRA, [...new Set(extraDays.map(k => (k === oldKey ? newKey : k)))]);
                const nextCalls = readJson(KEEP_CALLS, {});
                if (Array.isArray(nextCalls[oldKey])) {
                    const target = Array.isArray(nextCalls[newKey]) ? nextCalls[newKey] : [];
                    nextCalls[newKey] = [...target, ...nextCalls[oldKey]];
                    delete nextCalls[oldKey];
                    saveJson(KEEP_CALLS, nextCalls);
                }
                if (selectedAhtDays?.has(oldKey)) {
                    selectedAhtDays.delete(oldKey);
                    selectedAhtDays.add(newKey);
                }
                activeDay = newKey;
                draw();
            };
            dateIn.addEventListener('click', e => e.stopPropagation());
            dateIn.addEventListener('dblclick', e => e.stopPropagation());
            dateIn.addEventListener('change', () => finish(true));
            dateIn.addEventListener('keydown', e => {
                if (e.key === 'Enter') { e.preventDefault(); finish(true); }
                else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
            });
            dateIn.addEventListener('blur', () => finish(false));
            targetEl.replaceWith(dateIn);
            dateIn.focus();
            dateIn.select();
        }

        // Header
        const top = document.createElement('div');
        top.className = 'tab-top';
        const title = document.createElement('p');
        title.className = 'tab-title';
        title.textContent = selectedDayKeys.length > 1 ? `${selectedDayKeys.length} days selected` : dayKey;
        if (selectedDayKeys.length <= 1 && extraDays.includes(dayKey) && dayKey !== todayKey) {
            title.title = 'Double-click to change date';
            title.style.cursor = 'text';
            title.addEventListener('dblclick', () => openDateRename(title, dayKey));
        }
        const badge = document.createElement('span');
        badge.className = 'tab-badge';
        badge.textContent = selectedStats
            ? `Selected: ${num(selectedStats.baseCalls)} CSV calls`
            : (isPastDay ? 'Read-only (past day)' : (stats.base ? `CSV: ${num(stats.baseCalls)} calls · ${secs(stats.baseAht)}` : (dayKey === todayKey ? 'Today' : 'Future test day')));
        top.append(title, badge);
        body.append(top);

        // Hero AHT readout (in seconds only)
        const hero = document.createElement('div');
        hero.className = 'tab-hero';
        const hLeft = document.createElement('div');
        hLeft.className = 'tab-hero-left';
        const hLbl = document.createElement('span');
        hLbl.className = 'tab-hero-label';
        hLbl.textContent = selectedDayKeys.length > 1 ? 'Selected days AHT' : (dayKey === todayKey ? "Today's AHT" : `${dayKey} AHT`);
        const hMeta = document.createElement('span');
        hMeta.className = 'tab-hero-meta';
        const showCalls = selectedStats ? selectedStats.totalCalls : stats.totalCalls;
        const showAdded = selectedStats ? selectedStats.logCount : stats.logged.length;
        hMeta.textContent = `${num(showCalls)} ${showCalls === 1 ? 'call' : 'calls'}` +
            (showAdded ? ` (+${showAdded} added)` : '');
        hLeft.append(hLbl, hMeta);
        const hVal = document.createElement('span');
        hVal.className = 'tab-hero-val';
        hVal.textContent = secs(selectedStats ? selectedStats.avgAht : stats.avgAht);
        hero.append(hLeft, hVal);
        body.append(hero);

        // Always-visible Total AHT across all days (CSV + logged calls)
        const totBar = document.createElement('div');
        totBar.className = 'tab-total-bar';
        const totLbl = document.createElement('span');
        totLbl.textContent = `Total AHT · ${num(overallStats.totalCalls)} ${overallStats.totalCalls === 1 ? 'call' : 'calls'}`;
        const totVal = document.createElement('b');
        totVal.textContent = secs(overallStats.avgAht);
        totBar.append(totLbl, totVal);
        body.append(totBar);

        // Quick-add call input
        const addForm = document.createElement('form');
        addForm.className = 'tab-add';
        const secIn = Object.assign(document.createElement('input'), {
            id: 'tabCallSec',
            className: 'tab-input',
            type: 'text',
            inputMode: 'decimal',
            autocomplete: 'off',
            disabled: isPastDay,
            placeholder: isPastDay ? 'Past day is locked (switch to today)' : '245, 4:30, or 4m 30s (Enter)'
        });
        const addBtn = Object.assign(document.createElement('button'), {
            type: 'submit',
            className: 'tab-btn primary',
            disabled: isPastDay,
            textContent: '+ Add'
        });
        addForm.append(secIn, addBtn);
        addForm.addEventListener('submit', e => {
            e.preventDefault();
            if (isPastDay) return;
            const raw = secIn.value.trim();
            if (raw === '') return secIn.focus();
            const v = parseCallInput(raw);
            if (v == null || !isFinite(v) || v < 0) {
                draw('Use seconds (245), mm:ss (4:30), or minutes (4m 30s).', true);
                return;
            }
            const targetDay = selectedDayKeys.length > 1 ? todayKey : (selectedDayKeys[0] || dayKey);
            const next = readJson(KEEP_CALLS, {});
            const arr = Array.isArray(next[targetDay]) ? next[targetDay] : [];
            arr.push(Math.round(v));
            next[targetDay] = arr;
            saveJson(KEEP_CALLS, next);
            const updated = computeDayStats(targetDay, data, next);
            syncCounterCalls(updated.totalCalls);
            draw(null, true);
        });
        body.append(addForm);

        // Logged calls list for current day
        const callsHead = document.createElement('div');
        callsHead.className = 'tab-sec-head';
        const cLabel = document.createElement('span');
        cLabel.textContent = `Logged calls (${stats.logged.length})`;
        callsHead.append(cLabel);
        if (stats.logged.length && !isPastDay) {
            const clearBtn = Object.assign(document.createElement('button'), {
                type: 'button',
                className: 'tab-link',
                textContent: 'Clear day'
            });
            clearBtn.addEventListener('click', () => {
                const next = readJson(KEEP_CALLS, {});
                delete next[dayKey];
                saveJson(KEEP_CALLS, next);
                const updated = computeDayStats(dayKey, data, next);
                syncCounterCalls(updated.totalCalls);
                draw(null, true);
            });
            callsHead.append(clearBtn);
        }
        body.append(callsHead);

        const callsWell = document.createElement('div');
        callsWell.className = 'tab-well tab-calls';
        const savedCallsH = Number(readJson(KEEP_CALLS_H, 0));
        if (savedCallsH >= 48) callsWell.style.height = `${Math.min(420, savedCallsH)}px`;
        if (!stats.logged.length) {
            const p = document.createElement('p');
            p.className = 'tab-empty';
            p.textContent = 'No calls added yet for this day.';
            callsWell.append(p);
        } else {
            // Show newest first so you immediately see what you just logged
            for (let i = stats.logged.length - 1; i >= 0; i--) {
                const row = document.createElement('div');
                row.className = 'tab-row';
                const idx = document.createElement('span');
                idx.className = 'idx';
                idx.textContent = `Call #${i + 1}`;
                const val = document.createElement('span');
                val.className = 'sec';
                val.textContent = `${stats.logged[i]}s`;
                row.append(idx, val);
                if (!isPastDay) {
                    const del = Object.assign(document.createElement('button'), {
                        type: 'button',
                        className: 'tab-del',
                        textContent: '×',
                        title: 'Remove call'
                    });
                    del.addEventListener('click', () => {
                        const next = readJson(KEEP_CALLS, {});
                        const arr = Array.isArray(next[dayKey]) ? next[dayKey] : [];
                        arr.splice(i, 1);
                        if (arr.length) next[dayKey] = arr; else delete next[dayKey];
                        saveJson(KEEP_CALLS, next);
                        const updated = computeDayStats(dayKey, data, next);
                        syncCounterCalls(updated.totalCalls);
                        draw();
                    });
                    row.append(del);
                }
                callsWell.append(row);
            }
        }
        body.append(callsWell);

        const splitter = document.createElement('div');
        splitter.className = 'tab-splitter';
        splitter.title = 'Drag to resize (double-click to reset)';
        splitter.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            const startY = e.clientY;
            const startH = callsWell.getBoundingClientRect().height;
            const maxAvailable = () => {
                const winH = body.getBoundingClientRect().height;
                const usedByOthers = body.scrollHeight - callsWell.getBoundingClientRect().height;
                const reserveDays = 0; // body.scrollHeight already includes .tab-days min-height
                return Math.max(48, Math.floor(winH - usedByOthers - reserveDays));
            };
            const move = ev => {
                const desired = Math.round(startH + (ev.clientY - startY));
                const cap = Math.max(48, Math.min(420, maxAvailable() + 12));
                callsWell.style.height = `${Math.max(48, Math.min(cap, desired))}px`;
                // If still overflowing slightly, pull back to exact fit
                if (body.scrollHeight > body.clientHeight) {
                    const over = body.scrollHeight - body.clientHeight;
                    callsWell.style.height = `${Math.max(48, Math.floor(callsWell.getBoundingClientRect().height - over))}px`;
                }
            };
            const stop = () => {
                window.removeEventListener('pointermove', move);
                ['pointerup', 'pointercancel'].forEach(t => window.removeEventListener(t, stop));
                saveJson(KEEP_CALLS_H, Math.round(callsWell.getBoundingClientRect().height));
            };
            window.addEventListener('pointermove', move);
            ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, stop));
        });
        splitter.addEventListener('dblclick', () => {
            callsWell.style.height = '112px';
            saveJson(KEEP_CALLS_H, 112);
        });
        body.append(splitter);

        // Daily AHT table (only shown when we have days from CSV or logs)
        if (dayKeys.length) {
            const dHead = document.createElement('div');
            dHead.className = 'tab-sec-head';
            const dLbl = document.createElement('span');
            dLbl.textContent = 'Days (AHT in seconds)';
            dLbl.title = 'Click a day to select or unselect it';
            dHead.append(dLbl);
            const actions = document.createElement('div');
            actions.className = 'tab-sec-actions';
            if (selectedDayKeys.length <= 1 && extraDays.includes(dayKey) && dayKey !== todayKey) {
                const rmDay = Object.assign(document.createElement('button'), {
                    type: 'button',
                    className: 'tab-link',
                    textContent: 'Delete day'
                });
                rmDay.addEventListener('click', () => {
                    const visible = [...dayKeys].reverse();
                    const pos = visible.indexOf(dayKey);
                    const remaining = visible.filter(k => k !== dayKey);
                    const nextSelected = visible[pos + 1] || visible[pos - 1] || remaining[0] || todayKey;
                    const nextExtra = extraDays.filter(k => k !== dayKey);
                    saveJson(KEEP_EXTRA, nextExtra);
                    const nextCalls = readJson(KEEP_CALLS, {});
                    if (nextCalls[dayKey]) { delete nextCalls[dayKey]; saveJson(KEEP_CALLS, nextCalls); }
                    selectedAhtDays?.delete(dayKey);
                    activeDay = nextSelected;
                    draw();
                });
                actions.append(rmDay);
            }
            const addDayBtn = Object.assign(document.createElement('button'), {
                type: 'button',
                className: 'tab-link',
                textContent: '+ Day'
            });
            addDayBtn.addEventListener('click', () => {
                const maxTs = Math.max(...dayKeys.map(parseDayTime), parseDayTime(todayKey));
                const nextDate = new Date(maxTs);
                nextDate.setDate(nextDate.getDate() + 1);
                const nextKey = formatDayKey(nextDate, data);
                if (!extraDays.includes(nextKey)) {
                    saveJson(KEEP_EXTRA, [...extraDays, nextKey]);
                }
                selectedAhtDays = null;
                activeDay = nextKey;
                draw(null, true);
            });
            actions.append(addDayBtn);
            if (dayKeys.length > 1) {
                const selAll = Object.assign(document.createElement('button'), {
                    type: 'button',
                    className: 'tab-link',
                    textContent: selectedDayKeys.length === dayKeys.length ? 'Unselect all' : 'Select all'
                });
                selAll.addEventListener('click', () => {
                    selectedAhtDays = selectedDayKeys.length === dayKeys.length ? new Set() : new Set(dayKeys);
                    draw();
                });
                actions.append(selAll);
            }
            dHead.append(actions);
            body.append(dHead);

            const daysWell = document.createElement('div');
            daysWell.className = 'tab-well tab-days';
            // Newest day first
            [...dayKeys].reverse().forEach(k => {
                const st = computeDayStats(k, data, callMap);
                const btn = document.createElement('button');
                btn.type = 'button';
                const isSelected = selectedAhtDays ? selectedAhtDays.has(k) : k === dayKey;
                btn.className = 'tab-day-row' + (isSelected ? ' active' : '');
                btn.setAttribute('aria-pressed', String(isSelected));
                const name = document.createElement('span');
                name.textContent = k;
                const cnt = document.createElement('span');
                cnt.className = 'c-calls';
                cnt.textContent = `${num(st.totalCalls)} calls`;
                const aht = document.createElement('span');
                aht.className = 'c-aht';
                aht.textContent = secs(st.avgAht);
                btn.append(name, cnt, aht);
                if (extraDays.includes(k) && k !== todayKey) {
                    let clickTimer = null;
                    name.title = 'Double-click to change date';
                    btn.addEventListener('click', () => {
                        clearTimeout(clickTimer);
                        clickTimer = setTimeout(() => {
                            toggleAhtDay(k, dayKey);
                            draw(null, true);
                        }, 200);
                    });
                    btn.addEventListener('dblclick', e => {
                        clearTimeout(clickTimer);
                        e.stopPropagation();
                        openDateRename(name, k);
                    });
                } else {
                    btn.addEventListener('click', () => {
                        toggleAhtDay(k, dayKey);
                        draw(null, true);
                    });
                }
                daysWell.append(btn);
            });
            body.append(daysWell);
        }

        // Compact CSV drop strip
        const picker = Object.assign(document.createElement('input'), {
            type: 'file',
            accept: '.csv,.tsv,text/csv,text/tab-separated-values',
            hidden: true
        });
        const drop = document.createElement('div');
        drop.className = 'tab-drop';
        drop.textContent = data ? 'Drop Tableau CSV to update days (or click)' : 'Drop Tableau CSV here (or click) to load days';
        const take = async file => {
            if (!file) return;
            try {
                const parsed = parse(await file.arrayBuffer());
                if (!parsed) return draw('No day rows found. Export via Download > Crosstab.');
                saveJson(KEEP_CSV, parsed);
                selectedAhtDays = null;
                activeDay = currentDayKey(parsed);
                draw();
                if (typeof toast === 'function') {
                    toast(`Loaded ${parsed.days.length || parsed.rows.length} day rows`);
                }
            } catch (e) { draw('Could not read file: ' + e.message); }
        };
        picker.addEventListener('change', () => { take(picker.files[0]); picker.value = ''; });
        drop.addEventListener('click', () => picker.click());
        drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('on'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('on'));
        drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('on'); take(e.dataTransfer.files[0]); });
        drop.append(picker);
        const csvRow = document.createElement('div');
        csvRow.className = 'tab-csv-row';
        csvRow.append(drop);
        const hasAnyData = !!data || extraDays.length > 0 || Object.keys(callMap).length > 0;
        if (hasAnyData) {
            const clearAllBtn = Object.assign(document.createElement('button'), {
                type: 'button',
                className: 'tab-link',
                textContent: 'Clear all',
                title: 'Clear imported CSV, added days, and all logged calls'
            });
            clearAllBtn.style.whiteSpace = 'nowrap';
            clearAllBtn.addEventListener('click', () => {
                try {
                    localStorage.removeItem(KEEP_CSV);
                    localStorage.removeItem(KEEP_CALLS);
                    localStorage.removeItem(KEEP_EXTRA);
                } catch { /* ignore */ }
                selectedAhtDays = null;
                activeDay = currentDayKey(null);
                draw();
            });
            csvRow.append(clearAllBtn);
        }
        body.append(csvRow);

        if (error) {
            const p = document.createElement('p');
            p.className = 'tab-err';
            p.textContent = error;
            body.append(p);
        }

        win.hidden = false;
        // Clamp saved Logged calls height so it never pushes Days / drop strip outside the window
        if (body.scrollHeight > body.clientHeight) {
            const over = body.scrollHeight - body.clientHeight;
            callsWell.style.height = `${Math.max(48, Math.floor(callsWell.getBoundingClientRect().height - over))}px`;
        }
        setPressed(true);
        if (typeof toFront === 'function') toFront(win);
        if (refocus) secIn.focus();
    }

    // --- taskbar button ------------------------------------------------
    function place() {
        if ($('ahtBtn') || !document.querySelector('.taskbar')) return;
        const b = Object.assign(document.createElement('button'), { id: 'ahtBtn', type: 'button', textContent: 'AHT' });
        b.className = 'task';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
            const win = $('ahtWin');
            if (win && !win.hidden) { win.hidden = true; setPressed(false); }
            else draw(null, true);
        });
        const bar = document.querySelector('.taskbar'), after = $('extraBtn');
        if (after && after.parentElement === bar) after.after(b);
        else bar.insertBefore(b, bar.querySelector('.credits'));
        if (readJson(OPEN_KEY, {}).ahtWin === true) {
            const restore = () => { if (typeof ICON !== 'undefined') draw(); else setTimeout(restore, 30); };
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(restore, 0), { once: true });
            else setTimeout(restore, 0);
        }
    }

    place();
    document.addEventListener('DOMContentLoaded', place);
})();
