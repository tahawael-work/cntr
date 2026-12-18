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
        // Every theme and layout in themes/themes.json, with its small picture from start/small. The old counter comes last
        const saved = key => { try { return localStorage.getItem(key); } catch { return null; } };
        const where = PC || await newest() || BRANCH;
        let themes = [];
        try {
            const answer = await fetch(`${at(where)}themes/themes.json`, { signal: AbortSignal.timeout(5000) });
            themes = await answer.json();
        } catch { try { themes = JSON.parse(read('counter_files')['themes/themes.json']); } catch { themes = [{ id: 'dream', name: 'New counter' }]; } }
        const last = saved('theme') || 'dream';
        const all = themes.flatMap(t => {
            if (!t.layouts) return [{ group: '', theme: t.id, file: t.id, name: t.name, small: '', last: t.id === last }];
            const look = t.layouts.some(l => l.id === saved(`${t.id}_look`)) ? saved(`${t.id}_look`) : t.layouts[0].id;
            return t.layouts.map(l => ({ group: t.name, theme: t.id, look: l.id, file: `${t.id}-${l.id}`, name: l.name, small: '', last: t.id === last && l.id === look }));
        });
        all.push({ group: '', old: true, file: 'old', name: 'Old counter', small: 'The one you know' });
        return new Promise(done => {
            const style = Object.assign(document.createElement('style'), { textContent: `
                html.picking, html.picking body { background: #f2eadf !important; }
                html.picking body > :not(#pick) { display: none !important; }
                html.picking body::before { content: none !important; }
                html.picking body > #pick { --w: 170px; position: fixed; inset: 0; z-index: 9999; display: grid !important; place-content: center; justify-items: center; gap: 10px; padding: 12px; box-sizing: border-box; overflow: hidden; color: #1a1a1a; font: 400 14px/18px 'Segoe UI', system-ui, sans-serif; }
                #pick h1 { margin: 0 0 4px; color: inherit; font: 600 26px/32px 'Segoe UI', system-ui, sans-serif; text-align: center; }
                #pick section { width: min(calc(96vw - 24px), calc(var(--w) * 8 + 84px)); }
                #pick h2 { margin: 2px 2px 6px; color: #5f5a52; font: 600 13px/18px 'Segoe UI', system-ui, sans-serif; letter-spacing: .04em; text-transform: uppercase; }
                #pick .cards { display: grid; grid-template-columns: repeat(auto-fill, var(--w)); gap: 12px; }
                #pick button { display: block; box-sizing: border-box; width: var(--w); margin: 0; padding: 5px 5px 7px; border: 0; border-radius: 14px; background: #ffffff; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: transform .12s; }
                #pick button.last { outline: 3px solid #cdbee8; }
                #pick button:is(:hover, :focus-visible) { transform: translateY(-3px); outline: 3px solid #1a1a1a; }
                #pick img { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 10px; background: #cdbee8; object-fit: cover; }
                #pick b, #pick small { display: block; margin: 0 5px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
                #pick b { margin-top: 6px; font-size: 14px; line-height: 18px; font-weight: 600; }
                #pick small { min-height: 15px; color: #5f5a52; font-size: 12px; line-height: 15px; }
                #pick label { display: flex; justify-content: center; align-items: center; gap: 10px; margin-top: 4px; font-size: 15px; line-height: 24px; cursor: pointer; }
                #pick input { width: 20px; height: 20px; margin: 0; accent-color: #1a1a1a; cursor: pointer; }
                @media (prefers-reduced-motion: reduce) { #pick button { transition: none; } }` });
            const box = Object.assign(document.createElement('div'), { id: 'pick' });
            box.innerHTML = '<h1>Pick your counter</h1><label><input type="checkbox"> Remember my choice</label>';
            all.forEach(one => {
                const button = document.createElement('button'), img = document.createElement('img');
                const name = Object.assign(document.createElement('b'), { textContent: one.name }), small = Object.assign(document.createElement('small'), { textContent: one.last ? 'Last used' : one.small });
                img.alt = '';
                img.onerror = () => { img.onerror = null; img.removeAttribute('src'); };
                img.src = `${at(where)}start/small/${one.file}.jpg`;
                button.className = one.last ? 'last' : '';
                button.append(img, name, small);
                button.addEventListener('click', () => {
                    try {
                        if (one.theme) localStorage.setItem('theme', one.theme);
                        if (one.look) localStorage.setItem(`${one.theme}_look`, one.look);
                    } catch { /* storage full */ }
                    const choice = one.old ? 'old' : 'new';
                    if (box.querySelector('input').checked) keep('counter_choice', choice);
                    box.remove();
                removeEventListener('resize', fit);
                    style.remove();
                    html.classList.remove('picking');
                    done(choice);
                });
                let group = [...box.querySelectorAll('section')].find(g => g.dataset.group === one.group);
                if (!group) {
                    group = Object.assign(document.createElement('section'), { innerHTML: '<h2></h2><div class="cards"></div>' });
                    group.dataset.group = one.group;
                    group.querySelector('h2').textContent = one.group;
                    if (!one.group) group.querySelector('h2').remove();
                    box.querySelector('label').before(group);
                }
                group.querySelector('.cards').append(button);
            });
            document.head.append(style);
            document.body.append(box);
            html.classList.add('picking');
            // Cards as big as fit without scrolling
            const fit = () => {
                let w = 176;
                do { box.style.setProperty('--w', `${w -= 4}px`); } while (w > 84 && (box.scrollHeight > innerHeight || box.scrollWidth > innerWidth));
            };
            fit();
            addEventListener('resize', fit);
        });
    }

    // The way back to the question: in the Themes menu of the new counter, in the corner of the old one
    function switchButton(css) {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Switch counter', style: css });
        button.addEventListener('click', () => { localStorage.removeItem('counter_choice'); location.href = location.pathname; });
        return button;
    }

    // The old counter: its own style and code, on the page that's already there
    async function loadOld() {
        const base = PC || `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/`;
        const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${base}style_old.css` });
        await new Promise(ok => { css.onload = css.onerror = ok; document.head.append(css); });
        const back = switchButton('position:fixed;left:12px;bottom:12px;z-index:9999;width:auto;margin:0;padding:8px 14px;border:0;border-radius:12px;background:#f2eadf;color:#1a1a1a;font:600 13px/18px system-ui,sans-serif;cursor:pointer');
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

    const asked = new URLSearchParams(location.search).get('counter');
    const choice = window.COUNTER_FILES ? 'new' : [asked, read('counter_choice')].find(c => ['new', 'old'].includes(c)) || await ask();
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

    html.classList.add('enter');
    document.getElementById('counter-style')?.remove();
    document.head.append(Object.assign(document.createElement('style'), { id: 'counter-style', textContent: [...files.css, ...looks.map(l => `${l.file}.css`)].map(text).join('\n') }));
    document.body.innerHTML = text(files.page) + looks.map(l => `<template data-look="${l.id}">${text(`${l.file}.html`)}</template>`).join('\n');
    html.classList.add('ready');
    if (!window.COUNTER_FILES) document.querySelector('.theme-more')?.prepend(switchButton(''));
    // All the code runs as one piece, so every file can use what the ones before it made
    document.body.append(Object.assign(document.createElement('script'), { type: 'module', textContent: files.code.map(file => `// ===== ${file}\n${all[file]}`).join('\n') }));
})();
