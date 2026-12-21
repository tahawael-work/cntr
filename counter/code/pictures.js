// ------------------------------------------------------------------
// The player's pictures. Yours stay in this browser, they're never uploaded.
// Frutiger Aero and some MySpace layouts show them in their picture box, Dreamcore as the banner
// at the top of the counter. "Pictures…" in the Themes menu opens the gallery to manage them.
// ------------------------------------------------------------------
const pictures = (() => {
    const EVERY = [[0, 'Never, keep this one'], [1, 'Every minute'], [5, 'Every 5 minutes'], [15, 'Every 15 minutes'], [60, 'Every hour']];
    const every = () => { const n = localStorage.getItem('pic_every'); return n === null ? 5 : Number(n); };
    const saved = (name, empty) => { try { return JSON.parse(localStorage.getItem(name)) || empty; } catch { return empty; } };
    const sides = () => saved('pic_sides', {});
    const hiddenKeys = () => saved('pic_hidden', []);      // folder pictures you hid in the gallery
    const order = () => saved('pic_order', []);            // the gallery's order, by key
    const assigned = () => {                              // picture key -> the themes it belongs to
        const raw = saved('pic_themes', {}), out = {};
        for (const [k, v] of Object.entries(raw)) out[k] = Array.isArray(v) ? v : [v];   // one-theme saves from before
        return out;
    };
    const banner = () => root.dataset.theme === 'dream';
    const shows = () => isPage() || banner();
    let mine = [], folder = [], at = 0, timer = null, shown = null, bannerSrc = null, front = 'picA', open = null, manual = null;

    // Layout-only styles: colors, borders, shadows, and fonts come from each theme's own #picMenu and .btn-secondary
    function injectStyles() {
        if (document.getElementById('pic-gallery-theme-styles')) return;
        const style = document.createElement('style');
        style.id = 'pic-gallery-theme-styles';
        style.textContent = `
            #galleryBox .gal-item, #galleryBox .gal-tag { min-width: 0; }
            #galleryBox .gal-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; min-width: 0; }
            #galleryBox .gal-themes-btn, #galleryBox .gal-act { flex: 0 0 auto; }
            #picMenu[data-mode="themes"] {
                position: fixed !important; z-index: 1200 !important;
                right: auto !important; bottom: auto !important;
                display: grid !important; grid-template-columns: repeat(2, minmax(0, max-content));
                width: auto !important; max-width: calc(100vw - 12px);
                margin: 0 !important;
            }
            #picMenu[data-mode="themes"] > small { grid-column: 1 / -1; }
            #picMenu[data-mode="themes"] > button { white-space: nowrap; }
        `;
        document.head.append(style);
    }

    // Your own are kept as files in the browser's database
    const db = () => open ??= new Promise((ok, fail) => {
        const ask = indexedDB.open('counter-pictures', 1);
        ask.onupgradeneeded = () => ask.result.createObjectStore('pictures', { keyPath: 'id', autoIncrement: true });
        ask.onsuccess = () => ok(ask.result);
        ask.onerror = () => { open = null; fail(ask.error); };
    });
    const store = async (mode, run) => {
        const box = (await db()).transaction('pictures', mode).objectStore('pictures'), ask = run(box);
        return new Promise((ok, fail) => { ask.onsuccess = () => ok(ask.result); ask.onerror = () => fail(ask.error); });
    };
    // Everything in the images folder, no list to keep: Live Server shows what's in it on your PC, jsDelivr for everyone else
    async function readFolder() {
        if (window.COUNTER_FILES) return;
        const base = window.COUNTER.link(''), where = base.match(/@([^/]+)\/$/)?.[1], ask = url => fetch(url, { signal: AbortSignal.timeout(6000) });
        const kept = saved('counter_images', null);
        let names;
        if (where && where !== 'main' && kept?.where === where) names = kept.names;
        else if (where) try {
            const answer = await ask(`https://data.jsdelivr.com/v1/packages/gh/${base.split('/gh/')[1].split('@')[0]}@${where}?structure=flat`);
            if (!answer.ok) throw new Error(answer.status);
            names = (await answer.json()).files.map(f => f.name).filter(n => n.startsWith('/images/')).map(n => n.slice(8));
            localStorage.setItem('counter_images', JSON.stringify({ where, names }));
        } catch (error) { console.warn('No list of the images folder: ', error); } else {
            const answer = await ask(`${base}images/`);
            if (!answer.ok) return;
            const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
            names = [...page.querySelectorAll('a[href]')].map(a => decodeURIComponent(a.getAttribute('href').split('/').pop()));
        }
        // jsDelivr's list can be hours old or blocked. Then the names under "images" in counter/files.json are used
        if (!names?.length) names = (await (await ask(`${base}counter/files.json?h=${Math.floor(Date.now() / 3600000)}`)).json()).images || [];
        folder = names.filter(n => /^[^/]+\.(jpe?g|png|webp|gif|avif)$/i.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
            .map(n => ({ key: `img:${n}`, src: `${base}images/${encodeURIComponent(n)}` }));
    }
    // Yours, then the images folder, in the gallery's order (new ones go at the end)
    function everything() {
        const o = order(), place = p => { const i = o.indexOf(p.key); return i < 0 ? Infinity : i; };
        return [...mine, ...folder].sort((a, b) => place(a) - place(b));
    }
    // What's shown: everything not hidden, else pictures built into your private copy, else the goldfish (the sky in Dreamcore)
    function list() {
        const hidden = hiddenKeys(), all = everything().filter(p => !hidden.includes(p.key));
        return all.length ? all
            : window.COUNTER_PICTURES?.length ? window.COUNTER_PICTURES.map((src, i) => ({ key: `in${i}`, src }))
            : [{ key: 'fish', src: window.COUNTER.link(`themes/frutiger-aero/pictures/pic-${root.dataset.dream === 'late' ? 'late' : 'day'}.jpg`), side: 'left' }];
    }
    // A picture can be given to a theme in the gallery: that theme shows it, whatever pic_at says.
    // Skipping with the arrows, or picking one in the gallery, wins until the theme is applied again
    const themesOf = key => assigned()[key] || [];
    // A place is one thing you can pick in the theme menu: a theme, or one of its layouts (space-candy, cute-stream...)
    const places = () => (window.COUNTER?.themes || []).flatMap(t => (t.layouts?.length
        ? t.layouts.map(l => ({ id: `${t.id}-${l.id}`, name: l.name || l.id, full: `${t.name || t.id} \u00b7 ${l.name || l.id}` }))
        : [{ id: t.id, name: t.name || t.id, full: t.name || t.id }]));
    const placeKey = () => (root.dataset.look ? `${root.dataset.theme}-${root.dataset.look}` : root.dataset.theme);
    // A place's name: a layout first, then a whole theme (pictures could be given to a theme before layouts
    // were split, and those old assignments still count), then the id itself
    const themeName = id => places().find(p => p.id === id)?.name
        || (window.COUNTER?.themes || []).find(t => t.id === id)?.name || id;
    const forTheme = place => {
        const a = assigned();
        return list().filter(p => a[p.key]?.includes(place));
    };
    // Only the pictures assigned to this theme/layout, or all visible pictures if none are assigned to it
    function activeList() {
        const own = forTheme(placeKey());
        if (own.length) return own;
        const themeOwn = forTheme(root.dataset.theme);
        if (themeOwn.length) return themeOwn;
        return list();
    }
    const current = () => {
        const all = list(), pool = activeList();
        if (manual) { const p = all.find(p => p.key === manual); if (p) return p; manual = null; }
        return pool[at % pool.length];
    };
    // A picture can be assigned to any number of themes, and a theme can hold multiple pictures
    function assign(key, theme, on) {
        const a = { ...assigned() };
        const own = new Set(a[key] || []);
        if (on) own.add(theme); else own.delete(theme);
        if (own.size) a[key] = [...own]; else delete a[key];
        localStorage.setItem('pic_themes', JSON.stringify(a));
        manual = null;
        at = 0;
        show(); wait(); drawGallery();
    }
    // After the list changes, stay on the same picture (or the one that took its place)
    function keep(key) {
        const pool = activeList(), i = pool.findIndex(p => p.key === key);
        at = i >= 0 ? i : Math.max(0, Math.min(at, pool.length - 1));
        localStorage.setItem('pic_at', at);
    }

    // The number goes on the emptier side, so it doesn't cover anyone's face
    function emptierSide(img) {
        try {
            const w = 64, h = 48, c = document.createElement('canvas'), fit = Math.max(w / img.naturalWidth, h / img.naturalHeight);
            c.width = w; c.height = h;
            const g = c.getContext('2d', { willReadFrequently: true }), iw = img.naturalWidth * fit, ih = img.naturalHeight * fit;
            g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
            const d = g.getImageData(0, 0, w, h).data, sum = [0, 0];
            for (let y = 16; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
                if (x > 26 && x < 37) continue;
                const i = (y * w + x) * 4;
                for (let k = 0; k < 3; k++) sum[x < 32 ? 0 : 1] += Math.abs(d[i + k] - d[i + 4 + k]) + Math.abs(d[i + k] - d[i + w * 4 + k]);
            }
            return sum[0] < sum[1] ? 'left' : 'right';
        } catch { return 'right'; }
    }

    // Dreamcore: the picture fills the banner behind the number. With none, the sky comes back
    // The old picture (or the sky) stays on top for a moment and fades out, like the picture box in the other themes
    function fadeOut() {
        const old = root.dataset.banner !== undefined && root.style.getPropertyValue('--banner');
        if (old) { root.style.setProperty('--banner-old', old); delete root.dataset.fadeFrom; } else root.dataset.fadeFrom = 'sky';
        root.dataset.fade = root.dataset.fade === 'a' ? 'b' : 'a';     // restarts the fade
    }
    async function paintBanner(pic) {
        if (pic.key === 'fish') { if (bannerSrc) fadeOut(); bannerSrc = null; delete root.dataset.banner; root.style.removeProperty('--banner'); return; }
        if (bannerSrc === pic.src) return;
        bannerSrc = pic.src;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = pic.src;
        try { await img.decode(); } catch { if (bannerSrc === pic.src) bannerSrc = null; return; }
        if (bannerSrc !== pic.src || !banner()) return;            // skipped again while it was loading
        fadeOut();
        root.style.setProperty('--banner', `url("${pic.src}")`);
        root.dataset.banner = '';
        localStorage.setItem('pic_at', at % activeList().length);
    }
    async function show() {
        const pic = current();
        if (!pic) return;
        if (banner()) { root.dataset.number = sides()[pic.key] || 'left'; return paintBanner(pic); }   // each picture remembers its side
        if (shown === pic.src) return;
        shown = pic.src;
        const next = $(front === 'picA' ? 'picB' : 'picA');
        next.crossOrigin = 'anonymous';
        next.src = pic.src;
        try { await next.decode(); } catch { if (shown === pic.src) shown = null; return; }
        if (shown !== pic.src) return;                           // skipped again while it was loading
        $(front).classList.remove('on');
        next.classList.add('on');
        front = next.id;
        root.dataset.number = sides()[pic.key] || pic.side || emptierSide(next);
        localStorage.setItem('pic_at', at % activeList().length);
    }
    function wait() {
        clearTimeout(timer);
        if (shows() && every() && activeList().length > 1) timer = setTimeout(() => { if (document.hidden) return wait(); go(1); }, every() * 60000);
    }
    function go(by) {
        const pool = activeList(), n = pool.length;
        if (!n) return;
        const curKey = current()?.key;
        const curIdx = pool.findIndex(p => p.key === curKey);
        at = curIdx >= 0 ? (curIdx + by + n) % n : 0;
        manual = pool[at]?.key || null;
        show();
        wait();
    }
    function label() {
        const [, text] = EVERY.find(([n]) => n === every()) || EVERY[2];
        $('picTimer').title = `Change the picture: ${text.toLowerCase()}`;
        $('picTimer').setAttribute('aria-label', $('picTimer').title);
    }

    async function add(files) {
        const pics = [...files].filter(f => f.type.startsWith('image/'));
        if (!pics.length) return toast("Those aren't pictures");
        let first = null, added = 0;
        for (const file of pics) {
            try {
                const img = await createImageBitmap(file), fit = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
                c.width = Math.round(img.width * fit); c.height = Math.round(img.height * fit);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
                const id = await store('readwrite', s => s.add({ blob }));
                first ??= `my${id}`;
                mine.push({ key: `my${id}`, id, src: URL.createObjectURL(blob) });
                added++;
            } catch (error) { console.error('Picture not added: ', error); }
        }
        if (!added) return toast("Those pictures couldn't be added");
        keep(first);
        show(); wait(); drawGallery();
        toast(`${added} ${added === 1 ? 'picture' : 'pictures'} added. ${added === 1 ? 'It stays' : 'They stay'} in this browser.`);
    }
    async function remove(pic) {
        const now = current()?.key;
        await store('readwrite', s => s.delete(pic.id));
        URL.revokeObjectURL(pic.src);
        mine = mine.filter(p => p !== pic);
        keep(now);
        show(); wait(); drawGallery();
        toast('Picture removed');
    }
    // Folder pictures can't be deleted from here (they're on GitHub), only hidden in this browser
    function hide(key, on) {
        const now = current()?.key;
        localStorage.setItem('pic_hidden', JSON.stringify([...hiddenKeys().filter(k => k !== key), ...(on ? [key] : [])]));
        keep(now);
        show(); wait(); drawGallery();
    }
    function pick(pic) {
        if (hiddenKeys().includes(pic.key)) localStorage.setItem('pic_hidden', JSON.stringify(hiddenKeys().filter(k => k !== pic.key)));
        keep(pic.key);
        manual = pic.key;
        show(); wait(); drawGallery();
    }
    function flip() {
        const pic = current(), side = root.dataset.number === 'left' ? 'right' : 'left';
        localStorage.setItem('pic_sides', JSON.stringify({ ...sides(), [pic.key]: side }));
        root.dataset.number = side;
    }

    function menu(on) {
        if (panelKey !== null) closeThemes();
        $('picMenu').hidden = !on;
        $('picTimer').setAttribute('aria-expanded', on);
        if (!on) return;
        const item = (text, run, checked) => {
            const b = document.createElement('button');
            b.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemradio');
            if (checked !== undefined) b.setAttribute('aria-checked', checked);
            b.textContent = text;
            b.addEventListener('click', () => { run(); menu(false); $('picTimer').focus({ preventScroll: true }); });
            return b;
        };
        const title = document.createElement('small'), line = document.createElement('hr'), pic = current();
        title.textContent = 'Change the picture';
        $('picMenu').replaceChildren(title,
            ...EVERY.map(([n, text]) => item(text, () => { localStorage.setItem('pic_every', n); label(); wait(); }, n === every())),
            line,  item('Manage pictures…', gallery),
            item('Move the number', flip),
            ...(pic?.id ? [item('Remove this picture', () => remove(pic))] : []));
        if (banner()) dropDown();
    }

    // item('Add pictures…', () => $('picFiles').click()),

    // Dreamcore: the buttons sit on the banner, which cuts off anything sticking out of it.
    // So the menu opens just outside it, under the picture button
    function dropDown() {
        const m = $('picMenu'), hero = $('picTimer').closest('.hero');
        if (m.parentElement !== hero.parentElement) hero.after(m);
        const p = m.offsetParent || document.body, box = p.getBoundingClientRect(), b = $('picTimer').getBoundingClientRect(), s = box.width / p.offsetWidth || 1;
        m.style.top = `${(b.bottom - box.top) / s + 4}px`;
        m.style.left = `${Math.max(0, (b.right - box.left) / s - m.offsetWidth)}px`;
    }
    // The picture buttons: on the banner in Dreamcore, back with the others in every other theme
    function placeButtons() {
        const wrap = document.querySelector('.pic-wrap'), hero = document.querySelector('#metrics-capture-area .hero'), m = $('picMenu');
        if (!wrap || !hero) return;
        if (banner()) { if (wrap.parentElement !== hero) hero.append(wrap); }
        else if (wrap.parentElement === hero) $('picFiles').before(wrap);
        if (!banner() && panelKey === null && m.parentElement !== wrap) { wrap.append(m); m.style.top = m.style.left = ''; }
        wrap.toggleAttribute('data-no-shot', banner());   // not in screenshots
    }

    // ---- the themes of one picture: a little panel over the gallery, so the grid never jumps about.
    // One picture per theme, a picture can have as many themes as you like. A place that no longer exists
    // (a picture given to a whole theme before layouts were split) is listed too, so it can be switched off
    let panel = null, panelKey = null, panelBtn = null;
    function closeThemes() {
        const m = panel || $('picMenu');
        if (m && m.dataset.mode === 'themes') {
            delete m.dataset.mode;
            m.hidden = true;
            m.style.top = m.style.left = '';
            const hero = $('picTimer')?.closest('.hero'), wrap = document.querySelector('.pic-wrap');
            if (banner() && hero?.parentElement) hero.after(m);
            else if (wrap) wrap.append(m);
        }
        panelBtn?.setAttribute('aria-expanded', 'false');
        panel = null; panelKey = null; panelBtn = null;
    }
    function openThemes(anchor, key, keep) {
        if (!keep && panelKey === key) return closeThemes();     // the same button again closes it
        closeThemes();
        const m = $('picMenu');
        if (!m) return;
        const given = themesOf(key), spots = places(), known = new Set(spots.map(t => t.id));
        const items = [...spots, ...given.filter(id => !known.has(id)).map(id => ({ id, name: themeName(id), full: themeName(id) }))];
        const title = document.createElement('small');
        title.textContent = 'Show on themes';
        const buttons = items.map(t => {
            const on = given.includes(t.id);
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('role', 'menuitemradio');
            b.setAttribute('aria-checked', on ? 'true' : 'false');
            b.textContent = t.name;
            b.title = `${on ? 'Stop showing' : 'Show'} this picture on ${t.full}`;
            b.addEventListener('click', e => {
                e.stopPropagation();
                assign(key, t.id, !themesOf(key).includes(t.id));
                // assign redraws the gallery, so the menu hangs off the new button
                const li = [...document.querySelectorAll('#galleryBox .gal-item')].find(el => el.dataset.key === key);
                const again = li?.querySelector('.gal-themes-btn');
                if (again) openThemes(again, key, true); else closeThemes();
            });
            return b;
        });
        panel = m;
        panelKey = key;
        panelBtn = anchor;
        anchor.setAttribute('aria-expanded', 'true');
        $('picTimer')?.setAttribute('aria-expanded', 'false');
        m.dataset.mode = 'themes';
        m.replaceChildren(title, ...buttons);
        if (m.parentElement !== document.body) document.body.append(m);
        m.hidden = false;
        const r = anchor.getBoundingClientRect(), box = m.getBoundingClientRect();
        const left = Math.min(Math.max(6, r.left + r.width / 2 - box.width / 2), innerWidth - box.width - 6);
        const below = r.bottom + 5, above = r.top - box.height - 5;
        m.style.left = `${Math.round(left)}px`;
        m.style.top = `${Math.round(below + box.height > innerHeight - 6 && above > 6 ? above : below)}px`;
    }
    document.addEventListener('pointerdown', e => { if (panel && !panel.contains(e.target) && !e.target.closest?.('.gal-themes-btn')) closeThemes(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeThemes(); });
    addEventListener('resize', closeThemes);
    document.addEventListener('scroll', closeThemes, true);

    // ---- the gallery: every picture, yours and the folder's. Click to show, drag to reorder
    async function gallery() {
        injectStyles();
        const box = $('galleryBox');
        if (!box.dataset.drop) {
            box.dataset.drop = '1';
            box.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
            box.addEventListener('drop', e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); e.stopPropagation(); add(e.dataTransfer.files); });
        }
        await load();
        drawGallery(true);           // filled first, so it opens at its real size
        openModal('galleryBox');     // the same pop-up as Sign in, so it looks like the theme you're on
    }
    function drawGallery(force) {
        const box = $('galleryBox')?.querySelector('.gal-body');
        if (!box || (!force && !$('galleryBox').classList.contains('active'))) return;
        const hidden = hiddenKeys(), now = current()?.key, all = everything();
        const prevScroll = box.querySelector('.gal-grid')?.scrollTop || 0;
        const prevBoxScroll = box.scrollTop || 0;
        box.innerHTML = `<p class="gal-note">Click a picture to show it, drag to reorder, or give it to themes with the buttons under it. Yours stay in this browser. The images folder's can only be hidden.</p>
            <ul class="gal-grid"></ul>
            <div class="button-container"><button type="button" class="btn-main gal-add">Add pictures…</button></div>`;
        box.querySelector('.gal-add').addEventListener('click', () => $('picFiles').click());
        const grid = box.querySelector('.gal-grid');
        if (!all.length) grid.innerHTML = '<li class="gal-empty">No pictures yet. Add some, or drop them here.</li>';
        all.forEach(p => {
            const li = Object.assign(document.createElement('li'), { className: 'gal-item', draggable: true });
            li.dataset.key = p.key;
            li.classList.toggle('off', hidden.includes(p.key));
            li.classList.toggle('now', p.key === now);
            li.innerHTML = `<button type="button" class="gal-pic" title="Show this one now"><img alt="" loading="lazy" draggable="false"></button>
                <span class="gal-tag"></span>
                <div class="gal-row"><button type="button" class="btn-main btn-secondary gal-themes-btn"></button><button type="button" class="btn-main btn-secondary gal-act"></button></div>`;
            li.querySelector('img').src = p.src;
            const given = themesOf(p.key);
            li.querySelector('.gal-tag').textContent = (p.id ? 'Yours' : hidden.includes(p.key) ? 'Folder, hidden' : 'Folder') + (given.length ? ` \u00b7 ${given.map(themeName).join(', ')}` : '');
            // One button, one panel: the themes of this picture, without the grid jumping about
            const themesBtn = li.querySelector('.gal-themes-btn');
            themesBtn.textContent = 'Themes';
            themesBtn.title = 'Choose the themes this picture shows on';
            themesBtn.setAttribute('aria-expanded', panelKey === p.key ? 'true' : 'false');
            themesBtn.addEventListener('pointerdown', e => e.stopPropagation());
            themesBtn.addEventListener('click', e => { e.stopPropagation(); openThemes(themesBtn, p.key); });
            const act = li.querySelector('.gal-act');
            act.textContent = p.id ? 'Delete' : hidden.includes(p.key) ? 'Show' : 'Hide';
            act.addEventListener('click', () => {
                if (!p.id) return hide(p.key, !hidden.includes(p.key));
                if (act.dataset.sure) return remove(p);
                act.dataset.sure = '1'; act.textContent = 'Sure? Delete';     // asks once, right on the button
                setTimeout(() => { delete act.dataset.sure; act.textContent = 'Delete'; }, 3000);
            });
            li.querySelector('.gal-pic').addEventListener('click', () => pick(p));
            grid.append(li);
        });
        if (prevScroll) grid.scrollTop = prevScroll;
        if (prevBoxScroll) box.scrollTop = prevBoxScroll;
        // Reordering: the dragged one moves as you go, the order is saved when you let go
        let dragged = null;
        grid.addEventListener('dragstart', e => { dragged = e.target.closest('.gal-item'); dragged?.classList.add('drag'); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
        grid.addEventListener('dragover', e => {
            if (!dragged) return;
            e.preventDefault();
            const over = e.target.closest('.gal-item');
            if (!over || over === dragged) return;
            const r = over.getBoundingClientRect();
            over[e.clientX - r.left > r.width / 2 ? 'after' : 'before'](dragged);
        });
        grid.addEventListener('dragend', () => {
            if (!dragged) return;
            dragged.classList.remove('drag');
            dragged = null;
            const was = current()?.key;
            localStorage.setItem('pic_order', JSON.stringify([...grid.children].map(li => li.dataset.key)));
            keep(was);
            wait();
        });
    }

    let loaded = null;
    const load = () => loaded ??= Promise.all([
        readFolder().catch(error => console.warn('The images folder was not read: ', error)),
        store('readonly', s => s.getAll()).then(all => { mine = all.map(p => ({ key: `my${p.id}`, id: p.id, src: URL.createObjectURL(p.blob) })); }).catch(() => {}),
    ]);
    async function start() {
        injectStyles();
        placeButtons();
        if (!shows()) { clearTimeout(timer); menu(false); return; }
        label();
        await load();
        at = Number(localStorage.getItem('pic_at')) || 0;
        manual = null;
        show(); wait();
    }

    [['prevPic', -1], ['nextPic', 1]].forEach(([id, by]) => $(id)?.addEventListener('click', () => {
        if (activeList().length > 1) return go(by);
        const hasOwn = forTheme(placeKey()).length > 0 || forTheme(root.dataset.theme).length > 0;
        toast(hasOwn ? 'Only one picture is assigned to this theme.' : 'Add more pictures to skip between them.',
            hasOwn ? undefined : { label: 'Add pictures', run: () => $('picFiles').click() });
    }));
    $('picTimer')?.addEventListener('click', () => menu($('picMenu').hidden));
    $('galleryBtn')?.addEventListener('click', () => { showThemes(false); gallery(); });
    $('picFiles')?.addEventListener('change', e => { add(e.target.files); e.target.value = ''; });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.pic-wrap, #picMenu, .gal-themes-btn')) menu(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
    // Dropping pictures on the page adds them too
    document.addEventListener('dragover', e => { if (isPage() && e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => { if (!isPage() || !e.dataTransfer?.files.length) return; e.preventDefault(); add(e.dataTransfer.files); });
    return { start, gallery, show: () => shows() && show() };
})();