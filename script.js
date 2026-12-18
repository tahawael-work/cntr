// v1
// The starter. Everyone's page loads this file, and this file loads the rest of the counter:
//   counter/   the counter itself      themes/   one folder for each theme
// You shouldn't need to change it. To change a theme, edit its files: everyone gets it on their next refresh.
(async () => {
    const REPO = 'tahawael-work/cntr', BRANCH = 'main';
    const html = document.documentElement;
    // Trying it on your own PC (test.html with Live Server): the files next to this one are used, not GitHub's
    const mine = [...document.scripts].map(s => s.src).find(src => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/(.*\/)?script\.js(\?|$)/.test(src));
    const PC = mine && new URL('./', mine).href;
    const at = where => where === PC ? PC : `https://cdn.jsdelivr.net/gh/${REPO}@${where}/`;
    const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
    const keep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ } };

    // New or old counter: asked when the page opens, unless you ticked Remember my choice. A link ending in ?counter=new or ?counter=old skips it too
    async function ask() {
        // The theme picker page: an old Windows "Display Properties" window. Every theme and layout in themes/themes.json,
        // its picture from start/small on the little monitor. The old counter has its own button
        const saved = key => { try { return localStorage.getItem(key); } catch { return null; } };
        const where = PC || await newest() || BRANCH;
        let themes = [];
        try {
            const answer = await fetch(`${at(where)}themes/themes.json`, { signal: AbortSignal.timeout(5000) });
            themes = await answer.json();
        } catch { try { themes = JSON.parse(read('counter_files')['themes/themes.json']); } catch { themes = [{ id: 'dream', name: 'New counter' }]; } }
        const last = saved('theme') || 'dream', lookOf = id => saved(`${id}_look`) || themes.find(t => t.id === id)?.layouts?.[0].id;
        const items = themes.flatMap(t => t.layouts
            ? [{ head: t.name }, ...t.layouts.map(l => ({ theme: t.id, look: l.id, name: l.name, file: `${t.id}-${l.id}`, sub: true }))]
            : [{ theme: t.id, name: t.name, file: t.id }]);
        const choices = items.filter(o => !o.head);
        const now = choices.find(o => o.theme === last && (!o.look || o.look === lookOf(last))) || choices[0];
        const from = new URLSearchParams(location.search).get('pick'), canCancel = ['new', 'old'].includes(from);
        return new Promise(done => {
            const style = Object.assign(document.createElement('style'), { textContent: `
                html.picking, html.picking body { background: #008080 !important; }
                html.picking body > :not(#pick) { display: none !important; }
                html.picking body::before { content: none !important; }
                html.picking body > #pick { position: fixed; inset: 0; z-index: 9999; display: grid !important; place-items: center; overflow: hidden; color: #000000; font: 400 13px/16px Tahoma, 'Segoe UI', sans-serif; }
                #pick * { box-sizing: border-box; }
                #pick .w { width: 460px; padding: 3px; background: #c0c0c0; box-shadow: inset -1px -1px #000000, inset 1px 1px #dfdfdf, inset -2px -2px #808080, inset 2px 2px #ffffff; }
                #pick .t { display: flex; align-items: center; gap: 6px; height: 22px; padding: 0 3px 0 6px; background: linear-gradient(90deg, #000080, #1084d0); color: #ffffff; font-weight: 700; }
                #pick .t span { margin-right: auto; }
                #pick .t button { width: 18px; height: 16px; padding: 0; font: 700 11px/12px Tahoma, sans-serif; }
                #pick .tabs { display: flex; padding: 8px 8px 0; }
                #pick .tab { position: relative; top: 1px; padding: 3px 12px 4px; background: #c0c0c0; box-shadow: inset 1px 1px #ffffff, inset -1px 0 #000000, inset -2px 0 #808080; border-radius: 3px 3px 0 0; }
                #pick .pane { margin: 0 8px; padding: 14px 14px 12px; box-shadow: inset -1px -1px #000000, inset 1px 1px #ffffff, inset -2px -2px #808080; }
                #pick .mon { width: 236px; margin: 0 auto 14px; }
                #pick .bez { padding: 12px 12px 16px; border-radius: 8px 8px 6px 6px; background: #d4d0c8; box-shadow: inset -2px -2px #8a877f, inset 2px 2px #ffffff, 0 0 0 1px #000000; }
                #pick .bez img { display: block; width: 100%; aspect-ratio: 16 / 9; background: #008080; object-fit: cover; box-shadow: 0 0 0 2px #404040, 0 0 0 3px #ffffff; }
                #pick .led { width: 6px; height: 4px; margin: 6px 4px -10px auto; background: #3cba54; }
                #pick .neck { width: 70px; height: 10px; margin: 0 auto; background: #bdb9b0; box-shadow: inset -1px 0 #8a877f, inset 1px 0 #ffffff, 0 0 0 1px #000000; }
                #pick .foot { width: 140px; height: 9px; margin: 0 auto; border-radius: 3px 3px 0 0; background: #d4d0c8; box-shadow: inset -1px -1px #8a877f, inset 1px 1px #ffffff, 0 0 0 1px #000000; }
                #pick .lbl { display: block; margin-bottom: 4px; }
                #pick .list { height: auto; padding: 2px; background: #ffffff; box-shadow: inset -1px -1px #ffffff, inset 1px 1px #808080, inset -2px -2px #dfdfdf, inset 2px 2px #000000; outline: none; }
                #pick .list div { padding: 1px 6px; white-space: nowrap; cursor: default; }
                #pick .list .h { color: #808080; font-weight: 700; }
                #pick .list .s { padding-left: 22px; }
                #pick .list .on { background: #000080; color: #ffffff; }
                #pick .list:focus .on { outline: 1px dotted #ffffff; outline-offset: -2px; }
                #pick .chk { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
                #pick .chk input { width: 13px; height: 13px; margin: 0; }
                #pick .btns { display: flex; gap: 6px; padding: 10px 8px 6px; }
                #pick .btns .gap { flex: 1; }
                #pick button { min-width: 75px; height: 23px; padding: 0 8px; border: 0; background: #c0c0c0; color: #000000; font: 400 13px/16px Tahoma, 'Segoe UI', sans-serif; box-shadow: inset -1px -1px #000000, inset 1px 1px #ffffff, inset -2px -2px #808080, inset 2px 2px #dfdfdf; cursor: pointer; }
                #pick .t button { min-width: 0; }
                #pick button:active:not(:disabled) { box-shadow: inset 1px 1px #000000, inset -1px -1px #ffffff, inset 2px 2px #808080; }
                #pick button.def { outline: 1px solid #000000; }
                #pick button:focus-visible { outline: 1px dotted #000000; outline-offset: -5px; }
                #pick button:disabled { color: #808080; text-shadow: 1px 1px #ffffff; cursor: default; }` });
            const box = Object.assign(document.createElement('div'), { id: 'pick' });
            box.innerHTML = `<div class="w" role="dialog" aria-label="Pick your counter">
                <div class="t"><span>Display Properties</span><button type="button" aria-label="Close" class="x">&#10005;</button></div>
                <div class="tabs"><span class="tab">Themes</span></div>
                <div class="pane">
                    <div class="mon"><div class="bez"><img alt=""><div class="led"></div></div><div class="neck"></div><div class="foot"></div></div>
                    <span class="lbl">Theme:</span>
                    <div class="list" role="listbox" tabindex="0" aria-label="Theme"></div>
                    <label class="chk"><input type="checkbox"> Remember my choice</label>
                </div>
                <div class="btns"><button type="button" class="old">Old counter...</button><span class="gap"></span><button type="button" class="def ok">OK</button><button type="button" class="no">Cancel</button></div>
            </div>`;
            const list = box.querySelector('.list'), screen = box.querySelector('img');
            screen.onerror = () => screen.removeAttribute('src');
            let picked = now;
            const rows = items.map(one => {
                const row = Object.assign(document.createElement('div'), { textContent: one.head || one.name });
                if (one.head) { row.className = 'h'; list.append(row); return null; }
                row.className = one.sub ? 's' : '';
                row.setAttribute('role', 'option');
                row.addEventListener('click', () => choose(one));
                row.addEventListener('dblclick', () => finish('new'));
                list.append(row);
                one.row = row;
                return one;
            }).filter(Boolean);
            function choose(one) {
                picked = one;
                rows.forEach(o => { o.row.classList.toggle('on', o === one); o.row.setAttribute('aria-selected', o === one); });
                screen.src = `${at(where)}start/small/${one.file}.jpg`;
            }
            list.addEventListener('keydown', e => {
                const at = rows.indexOf(picked);
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); choose(rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]); }
                if (e.key === 'Enter') finish('new');
            });
            function finish(choice) {
                if (choice === 'new') try { localStorage.setItem('theme', picked.theme); if (picked.look) localStorage.setItem(`${picked.theme}_look`, picked.look); } catch { /* storage full */ }
                if (choice !== 'back') { if (box.querySelector('input').checked) keep('counter_choice', choice); else localStorage.removeItem('counter_choice'); }
                removeEventListener('resize', fit);
                box.remove();
                style.remove();
                html.classList.remove('picking');
                done(choice === 'back' ? from : choice);
            }
            box.querySelector('.ok').addEventListener('click', () => finish('new'));
            box.querySelector('.old').addEventListener('click', () => finish('old'));
            [box.querySelector('.no'), box.querySelector('.x')].forEach(b => { b.disabled = !canCancel; b.addEventListener('click', () => finish('back')); });
            box.querySelector('input').checked = !!read('counter_choice');
            choose(now);
            document.head.append(style);
            document.body.append(box);
            html.classList.add('picking');
            // Bigger on big screens, never cut off
            const win = box.querySelector('.w');
            const fit = () => { win.style.zoom = ''; win.style.zoom = Math.max(.6, Math.min(1.6, (innerWidth - 24) / win.offsetWidth, (innerHeight - 24) / win.offsetHeight)).toFixed(2); };
            fit();
            addEventListener('resize', fit);
            list.focus();
        });
    }

    // Opens the theme picker page. A remembered choice stays remembered
    function switchButton(css, label = 'Theme picker', from = 'new') {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, style: css });
        button.addEventListener('click', () => { location.href = `${location.pathname}?pick=${from}`; });
        return button;
    }

    // The old counter: its own style and code, on the page that's already there
    async function loadOld() {
        const base = PC || `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/`;
        const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${base}style_old.css` });
        await new Promise(ok => { css.onload = css.onerror = ok; document.head.append(css); });
        const back = switchButton('position:fixed;left:12px;bottom:12px;z-index:9999;width:auto;margin:0;padding:8px 14px;border:0;border-radius:12px;background:#f2eadf;color:#1a1a1a;font:600 13px/18px system-ui,sans-serif;cursor:pointer', 'Switch counter', 'old');
        document.body.append(back);
        html.classList.add('ready');
        try { await import(`${base}script_old.js`); } catch (error) {
            console.error('Old counter not loaded: ', error);
            document.body.textContent = "The old counter couldn't load. Check your connection, then refresh.";
            document.body.append(back);
            return;
        }
        // It starts when the page finishes loading. That has usually happened by now, so it gets those moments again
        if (document.readyState !== 'loading') document.dispatchEvent(new Event('DOMContentLoaded'));
        if (document.readyState === 'complete') window.dispatchEvent(new Event('load'));
    }

    const query = new URLSearchParams(location.search), asked = query.get('counter');
    const choice = window.COUNTER_FILES ? 'new' : query.has('pick') ? await ask() : [asked, read('counter_choice')].find(c => ['new', 'old'].includes(c)) || await ask();
    if (query.has('pick')) history.replaceState(null, '', location.pathname);
    if (choice === 'old') return loadOld();

    // The newest change on GitHub. Its number goes in the links, so nobody gets stuck on an old file
    async function newest() {
        const last = read('counter_newest');
        if (last && Date.now() - last.asked < 60000) return last.id;
        try {
            const answer = await fetch(`https://api.github.com/repos/${REPO}/commits/${BRANCH}`, { signal: AbortSignal.timeout(5000) });
            const { sha } = answer.ok ? await answer.json() : {};
            if (/^[0-9a-f]{40}$/.test(sha || '')) { keep('counter_newest', { id: sha, asked: Date.now() }); return sha; }
        } catch { /* below */ }
        return last && Date.now() - last.asked < 86400000 ? last.id : null;
    }

    async function load(where) {
        const hour = where === BRANCH ? `?h=${Math.floor(Date.now() / 3600000)}` : '';        // the branch is kept by browsers for days
        const get = async file => {
            const answer = await fetch(at(where) + file + hour, { cache: where === PC ? 'no-store' : 'default', signal: AbortSignal.timeout(15000) });
            if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
            return (await answer.text()).replace(/<!-- Code injected by live-server -->[\s\S]*?<\/script>/g, '').replace(/\s*<!-- Live Server.*-->\s*$/, '\n');       // what Live Server adds to every .html
        };
        const all = { where, 'counter/files.json': await get('counter/files.json'), 'themes/themes.json': await get('themes/themes.json') };
        const list = wanted(all);
        (await Promise.all(list.map(get))).forEach((text, i) => { all[list[i]] = text; });
        return all;
    }
    const layouts = all => JSON.parse(all['themes/themes.json']).flatMap(theme => theme.layouts || []);
    const wanted = all => {
        const files = JSON.parse(all['counter/files.json']);
        return [files.page, ...files.css, ...files.code, ...layouts(all).flatMap(l => [`${l.file}.css`, `${l.file}.html`])];
    };

    let all = window.COUNTER_FILES || null;                              // the try-it file brings its own
    if (!all && PC) {
        // Live Server only swaps style.css when a .css is saved, the themes need a refresh
        new MutationObserver(() => document.querySelector('link[href*=_cacheOverride]') && location.reload()).observe(document.head, { childList: true });
        try { all = await load(PC); } catch (error) {
            document.body.textContent = `Couldn't read ${error.message}. Open the whole unzipped folder in VS Code, with counter and themes next to test.html.`;
            html.classList.add('ready');
            return;
        }
    }
    if (!all) {
        const id = await newest();
        for (const where of [id, BRANCH]) {
            if (!where || all) continue;
            const copy = read('counter_files');
            if (copy?.where === where && where !== BRANCH) { all = copy; break; }
            try { all = await load(where); keep('counter_files', all); } catch (error) { console.warn(`Not loaded from ${where}: `, error); }
        }
        all ??= read('counter_files');                                   // no connection: the last copy that worked
    }
    if (!all) {
        document.body.textContent = "The counter couldn't load. Check your connection, then refresh.";
        html.classList.add('ready');
        return;
    }

    // url(pictures/x.jpg) means the pictures folder of that theme, url(/themes/...) any other
    const link = path => window.COUNTER_PICTURE_FILES?.[path] || at(all.where) + path;
    const text = file => {
        const theme = file.match(/^themes\/[\w-]+\//)?.[0] || '';
        return all[file].replace(/((?:url\(|src=)["']?)(\/themes\/|pictures\/)([\w./-]+)/g, (_, before, folder, name) => before + link(folder === 'pictures/' ? `${theme}pictures/${name}` : `themes/${name}`));
    };
    const files = JSON.parse(all['counter/files.json']), looks = layouts(all);
    window.COUNTER = { version: files.version, themes: JSON.parse(all['themes/themes.json']), link };

    // Your theme straight away, so the page doesn't show Dreamcore first and then switch
    const savedTheme = localStorage.getItem('theme');
    if (window.COUNTER.themes.some(t => t.id === savedTheme)) html.dataset.theme = savedTheme;
    html.classList.add('enter');
    document.getElementById('counter-style')?.remove();
    document.head.append(Object.assign(document.createElement('style'), { id: 'counter-style', textContent: [...files.css, ...looks.map(l => `${l.file}.css`)].map(text).join('\n') }));
    document.body.innerHTML = text(files.page) + looks.map(l => `<template data-look="${l.id}">${text(`${l.file}.html`)}</template>`).join('\n');
    html.classList.add('ready');
    if (!window.COUNTER_FILES) document.querySelector('.theme-more')?.prepend(switchButton(''));
    // All the code runs as one piece, so every file can use what the ones before it made
    document.body.append(Object.assign(document.createElement('script'), { type: 'module', textContent: files.code.map(file => `// ===== ${file}\n${all[file]}`).join('\n') }));
})();
