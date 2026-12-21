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

    const layouts = all => JSON.parse(all['themes/themes.json']).flatMap(theme => theme.layouts || []);
    const wanted = all => {
        const files = JSON.parse(all['counter/files.json']);
        return [files.page, ...files.css, ...files.code, ...layouts(all).flatMap(l => [`${l.file}.css`, `${l.file}.html`])];
    };

    async function load(where, onProgress) {
        const hour = where === BRANCH ? `?h=${Math.floor(Date.now() / 3600000)}` : '';        // the branch is kept by browsers for days
        const get = async file => {
            const answer = await fetch(at(where) + file + hour, { cache: where === PC ? 'no-store' : 'default', signal: AbortSignal.timeout(15000) });
            if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
            return (await answer.text()).replace(/<!-- Code injected by live-server -->[\s\S]*?<\/script>/g, '').replace(/\s*<!-- Live Server.*-->\s*$/, '\n');       // what Live Server adds to every .html
        };
        onProgress?.(0.08, 'Reading file list\u2026');
        const all = { where, 'counter/files.json': await get('counter/files.json'), 'themes/themes.json': await get('themes/themes.json') };
        const list = wanted(all);
        let done = 0;
        const total = list.length || 1;
        onProgress?.(0.12, `Loading 0/${total} files\u2026`);
        const results = await Promise.all(list.map(async file => {
            const text = await get(file);
            done++;
            onProgress?.(0.12 + 0.88 * (done / total), `Loading ${done}/${total} files\u2026`);
            return text;
        }));
        results.forEach((text, i) => { all[list[i]] = text; });
        return all;
    }

    // Loads once in the background and shares progress with the boot screen
    let preloaded = null, preloadTask = null, loadFailed = null, progressListener = null, mounted = false, mountedOld = false, oldLoadTask = null, codeReady = null;
    const report = (pct, note) => progressListener?.(pct, note);
    function ensureLoaded(onProgress) {
        if (onProgress) progressListener = onProgress;
        if (preloaded) { report(1, 'Ready'); return Promise.resolve(preloaded); }
        if (preloadTask) return preloadTask;
        loadFailed = null;
        preloadTask = (async () => {
            let result = null;
            if (PC) {
                try { result = await load(PC, report); }
                catch (error) { loadFailed = error; }
            } else {
                report(0.04, 'Checking for updates\u2026');
                const id = await newest();
                for (const where of [id, BRANCH]) {
                    if (!where || result) continue;
                    const copy = read('counter_files');
                    if (copy?.where === where && where !== BRANCH) {
                        result = copy;
                        report(1, 'Loaded from cache');
                        break;
                    }
                    try {
                        result = await load(where, report);
                        keep('counter_files', result);
                    } catch (error) {
                        console.warn(`Not loaded from ${where}: `, error);
                    }
                }
                if (!result) {
                    result = read('counter_files');                                   // no connection: the last copy that worked
                    if (result) report(1, 'Loaded offline copy');
                }
            }
            preloaded = result;
            return result;
        })().finally(() => { preloadTask = null; });
        return preloadTask;
    }

    // Opens the theme picker page. A remembered choice stays remembered
    function switchButton(css, label = 'Theme picker', from = 'new') {
        const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, style: css });
        button.addEventListener('click', () => { location.href = `${location.pathname}?pick=${from}`; });
        return button;
    }

    // The old counter: its own style and code, loaded behind #discstart when picked from the disc screen
    function loadOld(onProgress) {
        if (mountedOld) { onProgress?.(1, 'Ready'); return Promise.resolve(true); }
        if (oldLoadTask) return oldLoadTask;
        oldLoadTask = (async () => {
            const base = PC || `https://cdn.jsdelivr.net/gh/${REPO}@${BRANCH}/`;
            onProgress?.(0.15, 'Loading old style\u2026');
            const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${base}style_old.css` });
            await new Promise(ok => { css.onload = css.onerror = ok; document.head.append(css); });
            onProgress?.(0.55, 'Loading old counter\u2026');
            const back = switchButton('position:fixed;left:12px;bottom:12px;z-index:9999;width:auto;margin:0;padding:8px 14px;border:0;border-radius:12px;background:#f2eadf;color:#1a1a1a;font:600 13px/18px system-ui,sans-serif;cursor:pointer', 'Switch counter', 'old');
            document.body.append(back);
            html.classList.add('ready');
            try { await import(`${base}script_old.js`); } catch (error) {
                console.error('Old counter not loaded: ', error);
                const overlay = document.getElementById('discstart');
                for (const child of [...document.body.childNodes]) if (child !== overlay) child.remove();
                document.body.insertBefore(document.createTextNode("The old counter couldn't load. Check your connection, then refresh."), overlay || null);
                document.body.insertBefore(back, overlay || null);
                onProgress?.(1, 'Failed to load');
                return false;
            }
            // It starts when the page finishes loading. That has usually happened by now, so it gets those moments again
            if (document.readyState !== 'loading') document.dispatchEvent(new Event('DOMContentLoaded'));
            if (document.readyState === 'complete') window.dispatchEvent(new Event('load'));
            mountedOld = true;
            onProgress?.(1, 'Ready');
            return true;
        })().finally(() => { oldLoadTask = null; });
        return oldLoadTask;
    }

    // Mounts the counter into the page without removing #discstart so the overlay can fade out smoothly over it
    function mountCounter(all) {
        if (mounted) return true;
        mounted = true;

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

        const overlay = document.getElementById('discstart');
        for (const child of [...document.body.childNodes]) if (child !== overlay) child.remove();
        const frag = document.createRange().createContextualFragment(
            text(files.page) + looks.map(l => `<template data-look="${l.id}">${text(`${l.file}.html`)}</template>`).join('\n')
        );
        document.body.insertBefore(frag, overlay || null);

        if (!window.COUNTER_FILES) document.querySelector('.theme-more')?.prepend(switchButton(''));
        // All the code runs as one piece, so every file can use what the ones before it made.
        // The empty module after it runs once that code has, which is how the page knows the counter is built
        codeReady = new Promise(done => {
            addEventListener('counter-code-ready', done, { once: true });
            setTimeout(done, 15000);          // a broken theme still shows, rather than a blank page forever
        });
        document.body.append(Object.assign(document.createElement('script'), { type: 'module', textContent: files.code.map(file => `// ===== ${file}\n${all[file]}`).join('\n') }));
        document.body.append(Object.assign(document.createElement('script'), { type: 'module', textContent: "dispatchEvent(new Event('counter-code-ready'))" }));
        return true;
    }

    // Preloads every image referenced by the chosen theme/layout plus web fonts before fading out #discstart
    async function waitThemeAssets(all, themeId, lookId, onProgress) {
        const link = path => window.COUNTER_PICTURE_FILES?.[path] || at(all.where) + path;
        const urls = new Set();
        const themePrefix = `themes/${themeId}/`;
        const looks = layouts(all);
        const lookFile = looks.find(l => l.id === lookId)?.file;

        for (const [file, content] of Object.entries(all)) {
            if (typeof content !== 'string' || file === 'where') continue;
            const isShared = file.startsWith('counter/');
            const isTheme = file.startsWith(themePrefix);
            const isLook = lookFile && (file === `${lookFile}.css` || file === `${lookFile}.html`);
            if (!isShared && !isTheme && !isLook) continue;
            const themeDir = file.match(/^themes\/[\w-]+\//)?.[0] || '';
            const re = /(?:url\(|src=)["']?(\/themes\/|pictures\/)([\w./-]+)/g;
            let m;
            while ((m = re.exec(content)) !== null) {
                const p = m[1] === 'pictures/' ? `${themeDir}pictures/${m[2]}` : `themes/${m[2]}`;
                urls.add(link(p));
            }
        }

        const list = [...urls];
        const total = list.length + 1; // +1 for document.fonts.ready
        let done = 0;
        const tick = (label) => {
            done++;
            onProgress?.(0.7 + 0.3 * (done / total), label);
        };

        const loadImg = url => new Promise(res => {
            const img = new Image();
            const timer = setTimeout(res, 8000);
            const finishImg = () => { clearTimeout(timer); res(); };
            img.onload = () => { (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).finally(finishImg); };
            img.onerror = finishImg;
            img.src = url;
            if (img.complete) finishImg();
        }).then(() => tick(`Loading assets ${done}/${list.length}…`));

        const fontsDone = (document.fonts?.ready || Promise.resolve()).then(() => tick('Finishing fonts…'));
        await Promise.all([fontsDone, ...list.map(loadImg)]);
    }

    // Nothing of the counter shows until it is really ready: its code has run, the theme's images and fonts are in,
    // and the browser has had a frame to lay it out. style.css keeps the body hidden until html.ready, and #discstart
    // stays up in front of it, so nobody sees a half-loaded theme
    let revealed = false;
    async function reveal(all, onProgress) {
        if (revealed) return;
        revealed = true;
        const themeId = html.dataset.theme || 'dream';
        const lookId = localStorage.getItem(`${themeId}_look`);
        try { await Promise.race([codeReady || Promise.resolve(), new Promise(done => setTimeout(done, 15000))]); } catch { /* show it anyway */ }
        try { await waitThemeAssets(all, themeId, lookId, onProgress); } catch { /* show it anyway */ }
        try { await (document.fonts?.ready || Promise.resolve()); } catch { /* show it anyway */ }
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        html.classList.add('ready');
    }

    // New or old counter: asked when the page opens, unless you already chose one. A link ending in ?counter=new or ?counter=old skips it too
    async function ask() {
        const where = PC || await newest() || BRANCH;
        let themes = [];
        try {
            const answer = await fetch(`${at(where)}themes/themes.json`, { signal: AbortSignal.timeout(5000) });
            themes = await answer.json();
        } catch { try { themes = JSON.parse(read('counter_files')['themes/themes.json']); } catch { themes = [{ id: 'dream', name: 'New counter' }]; } }
        if (!Array.isArray(themes) || !themes.length) themes = [{ id: 'dream', name: 'Dreamcore' }];
        const from = new URLSearchParams(location.search).get('pick'), canCancel = ['new', 'old'].includes(from);

        return new Promise(resolve => {
            const C = { cream: '#F2EADF', paper: '#FBF6EE', shade: '#D9CDBA', blk: '#1A1A1A', ink: '#2B2828', char: '#3A3638', denim: '#5E6A78', pink: '#E4B7B2', mint: '#BFE3D0', sage: '#A8B5A0', lilac: '#CDBEE8', ice: '#BEE9F0', sky: '#7CC3E8', plum: '#5B3A5E', rasp: '#B23A5B', tan: '#C9A278', metal: '#B8BCC2', metalD: '#8A9099' };
            const THEMECOL = { dream: C.ice, aero: C.sky, space: C.rasp, cute: C.pink, old: C.shade };
            const THEMETAG = { dream: 'DREAM', aero: 'AERO', space: 'MYSPACE', cute: 'CUTE', old: 'OLD' };
            const LAYCOL = { scene: C.sky, goth: C.char, diary: C.tan, mall: C.plum, candy: C.pink, heaven: C.ice, doll: C.lilac, lilac: '#B9A6E0', stream: C.rasp, milk: '#F0A8A8', cat: C.shade };
            const LAYTAG = { scene: 'SCENE', goth: 'GOTH', diary: 'DIARY', mall: 'MALL', candy: 'CANDY', heaven: 'HEAVEN', doll: 'DOLL', lilac: 'LILAC', stream: 'STREAM', milk: 'MILK', cat: 'DOODLE' };
            const TH = themes.map(t => {
                const col = THEMECOL[t.id] || C.paper;
                return {
                    id: t.id, name: t.name, tag: THEMETAG[t.id] || t.name.slice(0, 7).toUpperCase(), col, key: t.id,
                    lay: (t.layouts || []).map(l => ({ id: l.id, name: l.name, tag: LAYTAG[l.id] || l.name.slice(0, 7).toUpperCase(), col: LAYCOL[l.id] || col, key: `${t.id}-${l.id}` }))
                };
            });
            TH.push({ id: 'old', name: 'Old counter', tag: 'OLD', col: C.shade, key: 'old', lay: [], old: true });

            // What the little TV shows: the real counter, one small screenshot per theme and layout
            const shots = new Map();
            for (const t of TH) for (const k of [t.key, ...(t.lay || []).map(l => l.key)]) {
                if (shots.has(k)) continue;
                const img = new Image();
                img.decoding = 'async';
                img.src = `${at(where)}start/small/${k}.jpg`;
                shots.set(k, img);
            }

            const W = 320, H = 180;
            const style = Object.assign(document.createElement('style'), { textContent: `
                html:not(.ready) #discstart, html.discpicking #discstart, #discstart { display: grid !important; }
                #discstart { position: fixed; inset: 0; z-index: 9999; display: grid; grid-template-rows: 1fr auto; place-items: center; gap: 8px; padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom)); background: #E9E1D3; color: #1A1A1A; font: 600 13px/1.4 ui-monospace, Menlo, Consolas, monospace; opacity: 1; transition: opacity .45s ease; }
                #discstart.fadeout { opacity: 0; pointer-events: none; }
                #discstart canvas { display: block; width: min(100%, 960px, calc((100dvh - 84px) * 16 / 9)); aspect-ratio: 16 / 9; image-rendering: pixelated; border: 3px solid #1A1A1A; border-radius: 10px; touch-action: manipulation; }
                #discstart p { margin: 0; color: #5C5650; text-align: center; min-height: 1.4em; }
                html.discpicking, html.discpicking body { background: #E9E1D3 !important; overflow: hidden; }
                html.discpicking body > :not(#discstart) { display: none !important; }
                html.discpicking body::before { content: none !important; }
                @media (prefers-color-scheme: dark) { #discstart { background: #1A1A1A; color: #F2EADF; } #discstart canvas { border-color: #F2EADF; } #discstart p { color: #A8A29A; } html.discpicking, html.discpicking body { background: #1A1A1A !important; } }` });
            const box = Object.assign(document.createElement('div'), { id: 'discstart' });
            const cv = Object.assign(document.createElement('canvas'), { width: W, height: H });
            cv.setAttribute('role', 'img');
            cv.setAttribute('aria-label', 'A shelf of floppy discs under a small console. Use the left and right arrow keys and Enter to pick one.');
            const hintEl = Object.assign(document.createElement('p'), { textContent: '' });
            hintEl.setAttribute('aria-live', 'polite');
            box.append(cv, hintEl);
            const g = cv.getContext('2d');
            g.imageSmoothingEnabled = false;

            const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
            const S = (rows, x, y, c, k = 1) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') R(x + i * k, y + j * k, k, k, typeof c === 'string' ? c : c[ch]); }));
            const HEART = ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], STAR = ['..x..', '.xxx.', 'xxxxx', '.xxx.', '.x.x.'];
            const CAT = ['k.........k', 'kk.......kk', 'kkkkkkkkkkk', 'kkwkkkkkwkk', 'kkkkkpkkkkk', '.kkkkkkkkk.', '.kkkkkkkkk.', 'kkkkkkkkkkk', 'kkkkkkkkkkk', 'kkkkkkkkkkk', 'kkkkkkkkkkk', 'kkk.....kkk'];
            const F = { A: 0x2BED, B: 0x6BAE, C: 0x3923, D: 0x6B6E, E: 0x79A7, F: 0x79A4, G: 0x396B, H: 0x5BED, I: 0x7497, J: 0x126A, K: 0x5BAD, L: 0x4927, M: 0x5FED, N: 0x6B6D, O: 0x2B6A, P: 0x6BA4, Q: 0x2B73, R: 0x6BAD, S: 0x388E, T: 0x7492, U: 0x5B6F, V: 0x5B6A, W: 0x5BFD, X: 0x5AAD, Y: 0x5A92, Z: 0x72A7, '0': 0x7B6F, '1': 0x2C97, '2': 0x73E7, '3': 0x72CF, '4': 0x5BC9, '5': 0x79CF, '6': 0x79EF, '7': 0x7252, '8': 0x7BEF, '9': 0x7BCF, '.': 2, '-': 0x1C0, '>': 0x4454, '!': 0x2482, ':': 0x410 };
            const T = (s, x, y, c, k = 1) => { for (const ch of String(s).toUpperCase()) { const v = F[ch] || 0; for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if ((v >> (14 - r * 3 - q)) & 1) R(x + q * k, y + r * k, k, k, c); x += 4 * k; } };
            const TW = (s, k = 1) => String(s).length * 4 * k - k;

            const still = matchMedia('(prefers-reduced-motion: reduce)');
            let sel = 0, pick = -1, fanTh = -1, lay = 0, layPick = -1, cur = null, startPt = [0, 131], ins = 0, tgt = 0, ex = 0, tgtE = 0, mode = 'browse', boot = 0, shake = 0, raf = 0, stop = false;
            let loadPct = 0, shownPct = 0, loadDone = false;
            const hint = s => { hintEl.textContent = s; };
            const HB = '\u2190 \u2192 choose a disc \u00b7 Enter to pick it \u00b7 or just click one';
            const HF = '\u2190 \u2192 look through the layouts \u00b7 Enter inserts one \u00b7 Esc or a click anywhere goes back';
            hint(HB);
            const ease = u => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            const fanX = (i, n) => { const st = n > 5 ? 34 : 52; return Math.round((W - (38 + (n - 1) * st)) / 2) + i * st; };

            // The room: wallpaper, shelf and floor, drawn once
            const bgc = Object.assign(document.createElement('canvas'), { width: W, height: H });
            {
                const gg = bgc.getContext('2d');
                const R2 = (x, y, w, h, c) => { gg.fillStyle = c; gg.fillRect(Math.round(x), Math.round(y), w, h); };
                const S2 = (rows, x, y, c, k = 1) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') R2(x + i * k, y + j * k, k, k, typeof c === 'string' ? c : c[ch]); }));
                R2(0, 0, W, 130, C.denim);
                for (let y = 4; y < 128; y += 8) for (let x = ((y >> 3) & 1) * 4; x < W; x += 8) R2(x, y, 1, 1, '#6A7787');
                S2(HEART, 28, 22, C.pink, 2); S2(STAR, 276, 20, C.cream, 2); S2(HEART, 284, 58, C.lilac, 2); S2(STAR, 22, 66, C.sage, 2);
                R2(0, 130, W, 50, C.ink); R2(0, 130, W, 2, C.tan); R2(0, 132, W, 1, '#8A6F4C');
                for (let i = 0; i <= 5; i++) R2(29 + i * 52, 134, 2, 46, C.char);
            }

            const SX = 106, SY = 14, SW = 108, SH = 56;
            function floppy(x, y, th, hot) {
                R(x, y, 38, 40, th.col);
                R(x, y, 38, 1, 'rgba(255,255,255,.4)'); R(x, y + 39, 38, 1, 'rgba(0,0,0,.25)');
                R(x + 8, y, 22, 14, C.metal); R(x + 8, y, 22, 1, '#D5D8DC'); R(x + 22, y + 2, 5, 10, C.ink);
                R(x + 4, y + 21, 30, 17, C.paper);
                T(th.tag, x + 4 + Math.floor((30 - TW(th.tag)) / 2), y + 24, C.blk);
                R(x + 6, y + 31, 26, 1, C.shade); R(x + 6, y + 34, 16, 1, C.shade);
                if (hot) { R(x - 1, y - 1, 40, 1, C.paper); R(x - 1, y + 40, 40, 1, C.paper); R(x - 1, y, 1, 40, C.paper); R(x + 38, y, 1, 40, C.paper); }
            }
            function fpos(f, e) {
                const sx = f[0], sy = f[1], tx = 141, ty = 36;
                if (e < .6) { const u = ease(e / .6); return [sx + (tx - sx) * u, sy + (ty - sy) * u - Math.sin(Math.PI * u) * 12]; }
                const u = (e - .6) / .4; return [tx, ty + (84 - ty) * u * u];
            }
            function tv() {
                R(98, 6, 124, 80, C.lilac); R(96, 8, 128, 76, C.lilac); R(96, 8, 3, 76, '#B7A6D8'); R(221, 8, 3, 76, '#B7A6D8');
                for (let i = 0; i < 6; i++) { R(156 - i * 3, 5 - i, 2, 2, C.char); R(164 + i * 3, 5 - i, 2, 2, C.char); }
                R(103, 11, 114, 62, C.blk);
                R(108, 77, 6, 6, C.plum); R(118, 77, 6, 6, C.plum);
                for (let i = 0; i < 6; i++) R(190 + i * 4, 77, 2, 7, '#B7A6D8');
                R(110, 86, 8, 6, C.char); R(202, 86, 8, 6, C.char);
            }
            function topFace() { R(76, 92, 168, 5, C.paper); R(138, 93, 44, 3, C.blk); }
            function front(t) {
                R(76, 97, 168, 33, C.cream); R(76, 124, 168, 6, C.shade); R(76, 97, 2, 33, C.shade); R(242, 97, 2, 33, C.shade); R(136, 97, 48, 1, C.shade);
                R(84, 106, 152, 3, C.pink); T('CNTR', 84, 113, C.denim, 2);
                for (let i = 0; i < 4; i++) R(168 + i * 5, 112, 2, 10, C.shade);
                const calm = mode === 'browse' || mode === 'ready' || mode === 'fan';
                const led = calm ? C.mint : ((still.matches || t % 400 < 200) ? C.rasp : '#7A2A3E');
                R(198, 112, 6, 6, C.blk); R(199, 113, 4, 4, led);
                R(224, 111, 12, 10, C.char); R(224, 111, 12, 1, C.denim);
                S(['..x..', '.xxx.', 'xxxxx'], 227, 113, C.paper); R(228, 118, 5, 1, C.paper);
            }
            function cat(t) {
                const b = !still.matches && (t % 3200) < 140;
                S(CAT, 10, 118, { k: C.blk, w: b ? C.blk : C.paper, p: C.pink });
            }

            const off = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
            const octx = off.getContext('2d');
            function shot(key) {
                const img = shots.get(key);
                octx.fillStyle = C.char; octx.fillRect(0, 0, SW, SH);
                if (img && img.complete && img.naturalWidth) {
                    const sc = Math.max(SW / img.naturalWidth, SH / img.naturalHeight), w = img.naturalWidth * sc, h = img.naturalHeight * sc;
                    octx.imageSmoothingEnabled = true; octx.imageSmoothingQuality = 'high';
                    octx.drawImage(img, (SW - w) / 2, (SH - h) / 2, w, h);
                } else {
                    octx.fillStyle = C.metalD; octx.font = '600 7px ui-monospace, monospace'; octx.textAlign = 'center';
                    octx.fillText('\u2026', SW / 2, SH / 2 + 2);
                }
                g.drawImage(off, SX, SY);
            }
            function footer(txt, c) { R(SX, SY + SH - 10, SW, 10, 'rgba(26,26,26,.85)'); T(txt, SX + Math.floor((SW - TW(txt)) / 2), SY + SH - 8, c || C.paper); }
            const badge = s => { R(SX + SW - TW(s) - 6, SY + 1, TW(s) + 4, 7, 'rgba(26,26,26,.85)'); T(s, SX + SW - TW(s) - 4, SY + 3, C.mint); };
            function bootScr() {
                g.save(); g.beginPath(); g.rect(SX, SY, SW, SH); g.clip();
                const th = TH[pick];
                if (boot < 120) R(SX, SY, SW, SH, C.paper);
                else {
                    R(SX, SY, SW, SH, C.blk);
                    T('LOADING' + '...'.slice(0, ((boot / 300) | 0) % 4), SX + 6, SY + 8, C.mint);
                    T(th.name, SX + 6, SY + 18, C.paper);
                    if (layPick >= 0) T(th.lay[layPick].name, SX + 6, SY + 26, C.tan);
                    R(SX + 6, SY + 40, 96, 8, C.char);
                    R(SX + 7, SY + 41, Math.floor(94 * shownPct / 2) * 2, 6, C.mint);
                }
                g.restore();
            }
            const scan = () => { for (let y = 0; y < SH; y += 2) R(SX, SY + y, SW, 1, 'rgba(0,0,0,.14)'); };
            function screen(t) {
                if (mode === 'boot') { bootScr(); scan(); return; }
                const lo = mode === 'fan' ? TH[fanTh].lay[lay] : cur;
                const th = TH[pick >= 0 ? pick : sel];
                shot(lo ? lo.key : th.key);
                if (mode === 'ready') { badge('LOADED'); scan(); return; }
                footer(lo ? lo.name : th.name);
                if (mode === 'browse' && (still.matches || t % 1000 < 650)) { R(SX + 1, SY + 1, TW('INSERT DISC') + 8, 7, 'rgba(26,26,26,.75)'); T('INSERT DISC', SX + 3, SY + 3, C.paper); }
                scan();
            }
            function shelf(t) {
                const u = ease(ex), bob = still.matches ? 0 : Math.round(Math.sin(t / 220));
                const away = ins > 0 || mode === 'inserting';
                for (let i = 0; i < TH.length; i++) {
                    const th = TH[i];
                    if (i === fanTh || (away && cur === th)) continue;
                    const hot = i === sel && mode === 'browse', x = 37 + i * 52, y = (hot ? 131 - bob : 137) + u * 44;
                    if (th.lay.length) for (let k = 2; k >= 1; k--) floppy(x + k * 3, y - k * 3, th.lay[Math.min(k, th.lay.length - 1)], false);
                    floppy(x, y, th, hot);
                }
                if (fanTh >= 0) {
                    const th = TH[fanTh], n = th.lay.length, sx0 = 37 + fanTh * 52;
                    const idx = [...Array(n).keys()];
                    const order = u < .5 ? idx.reverse() : idx.filter(i => i !== lay).concat(lay);
                    for (const i of order) {
                        if (away && i === layPick) continue;
                        const m = Math.min(i, 2), x = sx0 + m * 3 + (fanX(i, n) - sx0 - m * 3) * u, hot = i === lay && mode === 'fan';
                        const y0 = 137 - m * 3 * (1 - u);
                        floppy(x, hot ? y0 - 6 - bob : y0, th.lay[i], hot);
                    }
                }
            }
            function startBoot() {
                mode = 'boot';
                boot = 0;
                shownPct = loadPct;
                hint('Loading\u2026');
            }
            async function finish(choice) {
                if (stop) return;
                stop = true;
                progressListener = null;
                cancelAnimationFrame(raf);
                removeEventListener('keydown', onKey);
                cv.removeEventListener('pointermove', onMove);
                cv.removeEventListener('pointerdown', onDown);
                removeEventListener('pointerdown', onOutside, true);

                const finalChoice = choice === 'back' ? from : choice;
                if (finalChoice === 'new' || finalChoice === 'old') {
                    keep('counter_choice', finalChoice);
                }

                const cleanup = () => {
                    box.remove();
                    style.remove();
                    html.classList.remove('discpicking');
                    resolve(finalChoice);
                };

                // Mount the loaded counter right behind the overlay and fade smoothly into it
                if (finalChoice === 'new' && preloaded && !mounted) {
                    html.classList.remove('discpicking');
                    mountCounter(preloaded);
                    hint('Finishing up\u2026');
                    // The disc screen stays up until the theme is completely ready, then fades into it
                    try { await reveal(preloaded, (pct, note) => { if (note) hint(note); }); } catch { html.classList.add('ready'); }
                    if (still.matches) {
                        cleanup();
                    } else {
                        requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('fadeout')));
                        setTimeout(cleanup, 480);
                    }
                    return;
                }

                // Fade smoothly into the old counter (already mounted behind #discstart)
                if (finalChoice === 'old' && mountedOld) {
                    html.classList.remove('discpicking');
                    if (still.matches) {
                        cleanup();
                    } else {
                        requestAnimationFrame(() => box.classList.add('fadeout'));
                        setTimeout(cleanup, 460);
                    }
                    return;
                }

                cleanup();
            }
            function beginLoad(th) {
                const chosenLook = layPick >= 0 && th.lay ? th.lay[layPick]?.id : null;
                const themeId = th.old ? null : (fanTh >= 0 ? TH[fanTh].id : th.id);
                loadDone = th.old ? mountedOld : false;
                loadPct = loadDone ? 1 : 0;
                shownPct = loadPct;
                const onProg = (pct, note) => {
                    loadPct = Math.max(loadPct, pct);
                    if (mode === 'boot' && note) hint(note);
                };
                if (th.old) {
                    loadOld(onProg).then(() => {
                        loadPct = 1;
                        loadDone = true;
                    });
                    return;
                }
                ensureLoaded((pct, note) => onProg(pct * 0.7, note)).then(async loaded => {
                    if (loaded) {
                        onProg(0.7, 'Loading theme assets…');
                        await waitThemeAssets(loaded, themeId, chosenLook, onProg);
                    }
                    loadPct = 1;
                    loadDone = true;
                });
            }
            function activate(i) {
                const th = TH[i]; sel = i; pick = i; layPick = -1;
                if (th.lay && th.lay.length) { fanTh = i; lay = 0; tgtE = 1; mode = 'fan'; hint(HF); }
                else { cur = th; startPt = [37 + i * 52, 131]; tgt = 1; mode = 'inserting'; hint('Inserting ' + th.name + '\u2026'); beginLoad(th); }
            }
            function insertLay(i) {
                const th = TH[fanTh]; lay = i; layPick = i; cur = th.lay[i]; startPt = [fanX(i, th.lay.length), 131];
                tgt = 1; mode = 'inserting'; hint('Inserting ' + cur.name + '\u2026'); beginLoad(th);
            }
            function eject() {
                if (mode === 'fan') { tgtE = 0; mode = 'browse'; sel = fanTh; pick = -1; hint(HB); return; }
                if (mode === 'inserting' || mode === 'boot' || mode === 'ready') { tgt = 0; mode = 'ejecting'; hint('Ejecting\u2026'); }
            }
            function update(dt) {
                if (shake > 0) shake -= dt;
                ins = still.matches ? tgt : Math.max(0, Math.min(1, ins + (tgt ? dt : -dt) / 900));
                ex = still.matches ? tgtE : Math.max(0, Math.min(1, ex + (tgtE ? dt : -dt) / 350));
                if (!tgtE && ex <= 0) fanTh = -1;
                if (mode === 'inserting' && ins >= 1) { shake = 140; startBoot(); }
                if (mode === 'ejecting' && ins <= 0) {
                    cur = null; layPick = -1;
                    if (fanTh >= 0) { mode = 'fan'; hint(HF); } else { mode = 'browse'; pick = -1; hint(HB); }
                }
                if (mode === 'boot') {
                    const th = TH[pick];
                    boot += dt;
                    shownPct = loadPct;
                    if (loadDone && boot >= 120) {
                        mode = 'ready';
                        if (!th.old) {
                            try {
                                localStorage.setItem('theme', th.id);
                                if (layPick >= 0) localStorage.setItem(th.id + '_look', th.lay[layPick].id);
                            } catch { /* storage full */ }
                        }
                        hint('Loaded ' + th.name + (layPick >= 0 ? ' \u00b7 ' + th.lay[layPick].name : ''));
                        finish(th.old ? 'old' : 'new');
                    }
                }
            }
            let last = performance.now(); const T0 = last;
            function paint(t) {
                g.drawImage(bgc, 0, 0);
                g.save(); if (shake > 0) g.translate(Math.random() < .5 ? -1 : 1, 1);
                tv(); screen(t); topFace(); cat(t);
                const fl = cur && ins > 0 ? fpos(startPt, ins) : null;
                if (fl && ins >= .6) floppy(fl[0], fl[1], cur, false);
                front(t);
                if (fl && ins < .6) floppy(fl[0], fl[1], cur, false);
                shelf(t);
                g.restore();
            }
            function frame(now) {
                if (stop) return;
                const dt = Math.min(50, now - last); last = now;
                update(dt);
                paint(still.matches ? 0 : now - T0);
                raf = requestAnimationFrame(frame);
            }
            function onKey(e) {
                const k = e.key; let used = true;
                if (mode === 'browse') {
                    if (k === 'ArrowLeft') sel = (sel + TH.length - 1) % TH.length;
                    else if (k === 'ArrowRight') sel = (sel + 1) % TH.length;
                    else if (k === 'Enter' || k === ' ') activate(sel);
                    else used = false;
                } else if (mode === 'fan') {
                    const n = TH[fanTh].lay.length;
                    if (k === 'ArrowLeft') lay = Math.max(0, lay - 1);
                    else if (k === 'ArrowRight') lay = Math.min(n - 1, lay + 1);
                    else if (k === 'Enter' || k === ' ') insertLay(lay);
                    else if (k === 'Escape') eject();
                    else used = false;
                } else if (k === 'Escape') { if (mode === 'inserting' || mode === 'boot' || mode === 'ready') eject(); else if (mode === 'ejecting') { /* let eject finish */ } else if (canCancel) finish('back'); }
                else used = false;
                if (used) e.preventDefault();
            }
            const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
            const floppyAt = (x, y) => { if (y < 128) return -1; for (let i = 0; i < TH.length; i++) { const fx = 37 + i * 52; if (x >= fx - 6 && x <= fx + 44) return i; } return -1; };
            const layAt = (x, y) => {
                if (y < 124 || fanTh < 0) return -1;
                const n = TH[fanTh].lay.length, hit = i => x >= fanX(i, n) && x <= fanX(i, n) + 38;
                if (hit(lay)) return lay;
                for (let i = n - 1; i >= 0; i--) if (hit(i)) return i;
                return -1;
            };
            const inR = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
            const ejectBtn = [222, 109, 16, 14];
            function onMove(e) {
                const [x, y] = pt(e); let hand = false;
                if (mode === 'browse') { const i = floppyAt(x, y); if (i >= 0) { sel = i; hand = true; } }
                else if (mode === 'fan') { const i = layAt(x, y); if (i >= 0) { lay = i; hand = true; } }
                if (mode !== 'browse' && mode !== 'ejecting' && inR(x, y, ejectBtn)) hand = true;
                cv.style.cursor = hand ? 'pointer' : 'default';
            }
            function onDown(e) {
                const [x, y] = pt(e);
                if (inR(x, y, ejectBtn)) { eject(); return; }
                if (mode === 'inserting' || mode === 'boot' || mode === 'ready') { eject(); return; }
                if (mode === 'browse') { const i = floppyAt(x, y); if (i >= 0) activate(i); return; }
                // A stack is fanned out: a click on a layout inserts it, a click anywhere else puts the stack back
                if (mode === 'fan') { const i = layAt(x, y); if (i >= 0) insertLay(i); else eject(); }
            }
            function onOutside(e) {
                if (e.target === cv) return;
                if (mode === 'fan' || mode === 'inserting' || mode === 'boot' || mode === 'ready') eject();
            }

            try {
                document.head.append(style);
                document.body.append(box);
                html.classList.add('discpicking');
                addEventListener('keydown', onKey);
                cv.addEventListener('pointermove', onMove);
                cv.addEventListener('pointerdown', onDown);
                addEventListener('pointerdown', onOutside, true);
                paint(0);
                raf = requestAnimationFrame(frame);
            } catch (error) {
                console.error('Start screen failed, opening the counter instead:', error);
                try { box.remove(); style.remove(); html.classList.remove('discpicking'); } catch { /* nothing left to undo */ }
                resolve('new');
            }
        });
    }

    const query = new URLSearchParams(location.search), asked = query.get('counter');
    const choice = window.COUNTER_FILES ? 'new' : query.has('pick') ? await ask() : [asked, read('counter_choice')].find(c => ['new', 'old'].includes(c)) || await ask();
    if (query.has('pick')) history.replaceState(null, '', location.pathname);
    if (choice === 'old') return mountedOld ? undefined : loadOld();

    if (!window.COUNTER_FILES && PC) {
        // Live Server only swaps style.css when a .css is saved, the themes need a refresh
        new MutationObserver(() => document.querySelector('link[href*=_cacheOverride]') && location.reload()).observe(document.head, { childList: true });
    }

    if (mounted) return;
    const all = window.COUNTER_FILES || await ensureLoaded();
    if (!all) {
        document.body.textContent = PC && loadFailed
            ? `Couldn't read ${loadFailed.message}. Open the whole unzipped folder in VS Code, with counter and themes next to test.html.`
            : "The counter couldn't load. Check your connection, then refresh.";
        html.classList.add('ready');
        return;
    }

    mountCounter(all);
    await reveal(all);
})();