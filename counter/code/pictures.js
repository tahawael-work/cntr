// ------------------------------------------------------------------
// The player's pictures. Yours stay in this browser, they're never uploaded.
// ------------------------------------------------------------------
const pictures = (() => {
    const EVERY = [[0, 'Never, keep this one'], [1, 'Every minute'], [5, 'Every 5 minutes'], [15, 'Every 15 minutes'], [60, 'Every hour']];
    const every = () => { const n = localStorage.getItem('pic_every'); return n === null ? 5 : Number(n); };
    const sides = () => { try { return JSON.parse(localStorage.getItem('pic_sides')) || {}; } catch { return {}; } };
    let mine = [], folder = [], at = 0, timer = null, shown = null, front = 'picA', open = null;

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
        const kept = (() => { try { return JSON.parse(localStorage.getItem('counter_images')); } catch { return null; } })();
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
    // The images folder comes next, then pictures built into your private copy, and the goldfish if there's nothing else
    const list = () => mine.length ? mine
        : folder.length ? folder
        : window.COUNTER_PICTURES?.length ? window.COUNTER_PICTURES.map((src, i) => ({ key: `in${i}`, src }))
        : [{ key: 'fish', src: window.COUNTER.link(`themes/frutiger-aero/pictures/pic-${root.dataset.dream === 'late' ? 'late' : 'day'}.jpg`), side: 'left' }];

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

    async function show() {
        const all = list(), pic = all[at % all.length];
        if (!pic || (shown === pic.src)) return;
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
        localStorage.setItem('pic_at', at % all.length);
    }
    function wait() {
        clearTimeout(timer);
        if (isPage() && every() && list().length > 1) timer = setTimeout(() => { if (document.hidden) return wait(); go(1); }, every() * 60000);
    }
    function go(by) {
        const n = list().length;
        at = (at + by + n) % n;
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
                first ??= mine.length;
                mine.push({ key: `my${id}`, id, src: URL.createObjectURL(blob) });
                added++;
            } catch (error) { console.error('Picture not added: ', error); }
        }
        if (!added) return toast("Those pictures couldn't be added");
        at = first;
        show(); wait();
        toast(`${added} ${added === 1 ? 'picture' : 'pictures'} added. ${added === 1 ? 'It stays' : 'They stay'} in this browser.`);
    }
    async function drop() {
        const pic = mine[at % mine.length];
        await store('readwrite', s => s.delete(pic.id));
        mine = mine.filter(p => p !== pic);
        at %= Math.max(1, list().length);
        show(); wait();
        toast('Picture removed');
    }
    function flip() {
        const pic = list()[at % list().length], side = root.dataset.number === 'left' ? 'right' : 'left';
        localStorage.setItem('pic_sides', JSON.stringify({ ...sides(), [pic.key]: side }));
        root.dataset.number = side;
    }

    function menu(on) {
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
        const title = document.createElement('small'), line = document.createElement('hr');
        title.textContent = 'Change the picture';
        $('picMenu').replaceChildren(title,
            ...EVERY.map(([n, text]) => item(text, () => { localStorage.setItem('pic_every', n); label(); wait(); }, n === every())),
            line, item('Add pictures…', () => $('picFiles').click()), item('Move the number', flip),
            ...(mine.length ? [item('Remove this picture', drop)] : []));
    }

    let loaded = null;
    async function start() {
        if (!isPage()) { clearTimeout(timer); menu(false); return; }
        label();
        loaded ??= Promise.all([readFolder().catch(error => console.warn('The images folder was not read: ', error)), store('readonly', s => s.getAll()).then(all => { mine = all.map(p => ({ key: `my${p.id}`, id: p.id, src: URL.createObjectURL(p.blob) })); }).catch(() => {})]);
        await loaded;
        at = Number(localStorage.getItem('pic_at')) || 0;
        show(); wait();
    }

    [['prevPic', -1], ['nextPic', 1]].forEach(([id, by]) => $(id)?.addEventListener('click', () => {
        if (list().length > 1) return go(by);
        toast('Add more pictures to skip between them.', { label: 'Add pictures', run: () => $('picFiles').click() });
    }));
    $('picTimer')?.addEventListener('click', () => menu($('picMenu').hidden));
    $('picFiles')?.addEventListener('change', e => { add(e.target.files); e.target.value = ''; });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.pic-wrap')) menu(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
    // Dropping pictures on the page adds them too
    document.addEventListener('dragover', e => { if (isPage() && e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', e => { if (!isPage() || !e.dataTransfer?.files.length) return; e.preventDefault(); add(e.dataTransfer.files); });
    return { start, show: () => isPage() && show() };
})();