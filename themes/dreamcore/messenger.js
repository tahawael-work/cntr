// ------------------------------------------------------------------
// Messenger (Dreamcore): chat with coworkers who use the counter, like the old instant messengers.
// Type "msn" to open your contact list (it then sits in the taskbar). Double-click someone to talk.
// Everyone signed in to the counter who opened Messenger once shows up as a contact.
// Stored in Firebase: msn_users/{your id} (name, status, personal message) and
// msn_chats/{both ids}/messages. Firestore needs rules that allow both (see the top of messenger.css).
// ------------------------------------------------------------------
const messenger = (() => {
    // ---- Two switches for the contact list. Change them here, nothing else needs touching
    const TAB_FROM_START = false;    // false: no tab on the taskbar until you type "msn", like it was before
    const CLOSABLE = true;         // true: its x closes it (and signs you out) instead of being a dead button
    const STATUS = { online: 'Online', busy: 'Busy (no notifications)', away: 'Away', offline: 'Appear offline' };
    const statusLabel = p => (p?.customStatus || '').trim() || (STATUS[p?.status] || 'Online').replace(' (no notifications)', '');
    const SMILES = [[':)', '🙂'], [':D', '😄'], [';)', '😉'], [':(', '🙁'], [':P', '😛'], [':O', '😮'], ['<3', '❤️'], [':3', ''], ['>_<', ''], ['T_T', ''], ['^_^', ''], ['o_O', ''], ['(y)', '👍']];
    const me = () => localStorage.getItem('loggedInUserId');
    const chatId = other => [me(), other].sort().join('_');
    // Groups: ids look like "g:<doc id>", stored in msn_groups/{id} (name, members) with their own messages
    const isGroup = id => id.startsWith('g:');
    const msgs = id => isGroup(id) ? ['msn_groups', id.slice(2), 'messages'] : ['msn_chats', chatId(id), 'messages'];
    const readKey = id => isGroup(id) ? id : chatId(id);
    const ownerOf = g => g.owner || g.by || g.members[0];       // whoever made the group, then whoever joined after them
    const entity = id => isGroup(id) ? groups[id] : people[id];
    const esc = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const smiles = text => esc(text);                       // text emoticons stay as you typed them
    // A display picture: theirs if they set one, otherwise the first letter of their name
    function paintPic(el, person) {
        el.textContent = person?.pic ? '' : (person?.name || '?')[0].toUpperCase();
        el.style.backgroundImage = person?.pic ? `url("${person.pic}")` : '';
    }
    // Pictures are cut to a square (512px) so they look sharp in briefs and when opened full size
    async function pickPic(onPick = pic => saveMe({ pic })) {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file) return;
            toast('Updating picture…');
            try {
                const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement('canvas');
                c.width = c.height = 512;
                c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 512, 512);
                await onPick(c.toDataURL('image/jpeg', .85));
            } catch { toast("That picture couldn't be used"); }
        });
        input.click();
    }
    // Prepare images (auto-resized JPEG, keeps animated GIFs intact) or small files for Firestore messages
    const MAX_FILE_BYTES = 500 * 1024;      // ~667 KB base64, safely under Firestore's 1 MB doc limit
    const MAX_GIF_BYTES = 680 * 1024;       // ~906 KB base64
    const formatSize = b => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
    const readDataUrl = file => new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result || ''));
        r.onerror = () => rej(r.error || new Error('Could not read file'));
        r.readAsDataURL(file);
    });
    // Pure-JS GIF89a encoder + progressive compressor (keeps oversized GIFs animated inside Firestore's 1 MB limit)
    function lzwEncode(indices, minCodeSize = 8) {
        const clear = 1 << minCodeSize, eoi = clear + 1;
        let codeSize = minCodeSize + 1, nextCode = eoi + 1;
        let dict = new Map();
        const bytes = [];
        let acc = 0, bits = 0;
        const emit = code => {
            acc |= code << bits;
            bits += codeSize;
            while (bits >= 8) { bytes.push(acc & 255); acc >>>= 8; bits -= 8; }
        };
        const reset = () => {
            dict = new Map();
            codeSize = minCodeSize + 1;
            nextCode = eoi + 1;
        };
        emit(clear);
        let prefix = indices[0] || 0;
        for (let i = 1; i < indices.length; i++) {
            const k = indices[i];
            const key = (prefix << 8) | k;
            if (dict.has(key)) {
                prefix = dict.get(key);
            } else {
                emit(prefix);
                if (nextCode < 4096) {
                    dict.set(key, nextCode++);
                    if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
                } else {
                    emit(clear);
                    reset();
                }
                prefix = k;
            }
        }
        emit(prefix);
        emit(eoi);
        if (bits > 0) bytes.push(acc & 255);
        return bytes;
    }
    // Fast adaptive median-cut 256-color palette builder (keeps anime/photos crisp with no harsh banding)
    function buildPalette(pixelsList, maxColors = 256) {
        const samples = [];
        const totalPx = pixelsList.reduce((s, p) => s + (p.length >> 2), 0);
        const stride = Math.max(1, Math.floor(totalPx / 24000));
        for (const px of pixelsList) {
            for (let i = 0; i < px.length; i += 4 * stride) {
                samples.push([px[i], px[i + 1], px[i + 2]]);
            }
        }
        if (!samples.length) return [[0, 0, 0]];
        const boxes = [samples];
        while (boxes.length < maxColors) {
            let bestIdx = -1, bestRange = -1, bestCh = 0;
            for (let i = 0; i < boxes.length; i++) {
                const b = boxes[i];
                if (b.length < 2) continue;
                let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
                for (let j = 0; j < b.length; j++) {
                    const c = b[j];
                    if (c[0] < minR) minR = c[0]; if (c[0] > maxR) maxR = c[0];
                    if (c[1] < minG) minG = c[1]; if (c[1] > maxG) maxG = c[1];
                    if (c[2] < minB) minB = c[2]; if (c[2] > maxB) maxB = c[2];
                }
                const rR = maxR - minR, rG = maxG - minG, rB = maxB - minB;
                const rng = Math.max(rR, rG, rB);
                if (rng > bestRange) { bestRange = rng; bestIdx = i; bestCh = rng === rG ? 1 : rng === rR ? 0 : 2; }
            }
            if (bestIdx < 0 || bestRange === 0) break;
            const box = boxes.splice(bestIdx, 1)[0];
            box.sort((a, b) => a[bestCh] - b[bestCh]);
            const mid = box.length >> 1;
            boxes.push(box.slice(0, mid), box.slice(mid));
        }
        const pal = boxes.map(b => {
            let r = 0, g = 0, bl = 0;
            for (let i = 0; i < b.length; i++) { r += b[i][0]; g += b[i][1]; bl += b[i][2]; }
            return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)];
        });
        while (pal.length < 256) pal.push([0, 0, 0]);
        return pal;
    }
    function makeColorMapper(pal) {
        const cache = new Int16Array(32768).fill(-1);
        return (r, g, b) => {
            const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
            let hit = cache[key];
            if (hit >= 0) return hit;
            let best = 0, bestD = Infinity;
            for (let i = 0; i < pal.length; i++) {
                const c = pal[i], dr = r - c[0], dg = g - c[1], db = b - c[2];
                const d = dr * dr * 2 + dg * dg * 4 + db * db * 3; // perceptual weighting
                if (d < bestD) { bestD = d; best = i; if (!d) break; }
            }
            cache[key] = best;
            return best;
        };
    }
    function encodeGif(frames, w, h, palette) {
        const out = [];
        const pushStr = s => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
        const push16 = v => { out.push(v & 255, (v >>> 8) & 255); };
        pushStr('GIF89a');
        push16(w); push16(h);
        out.push(0xF7, 0, 0); // 256-color global palette
        for (let i = 0; i < 256; i++) {
            const c = palette[i] || [0, 0, 0];
            out.push(c[0], c[1], c[2]);
        }
        // NETSCAPE2.0 infinite loop
        out.push(0x21, 0xFF, 0x0B); pushStr('NETSCAPE2.0'); out.push(0x03, 0x01, 0x00, 0x00, 0x00);
        for (const f of frames) {
            const delay = Math.max(2, Math.round((f.delayMs || 100) / 10));
            out.push(0x21, 0xF9, 0x04, 0x04); push16(delay); out.push(0, 0);
            out.push(0x2C); push16(0); push16(0); push16(w); push16(h); out.push(0);
            out.push(8); // LZW min code size
            const data = lzwEncode(f.idx, 8);
            for (let i = 0; i < data.length; i += 255) {
                const chunk = data.slice(i, i + 255);
                out.push(chunk.length, ...chunk);
            }
            out.push(0);
        }
        out.push(0x3B);
        return new Uint8Array(out);
    }
    async function compressGif(file) {
        // Prefer animated re-encode via ImageDecoder (Chrome/Edge/Opera)
        if (typeof ImageDecoder === 'function') {
            let decoder = null;
            try {
                const buf = await file.arrayBuffer();
                decoder = new ImageDecoder({ data: buf, type: 'image/gif' });
                await decoder.tracks.ready;
                const track = decoder.tracks.selectedTrack;
                const total = Math.max(1, track.frameCount || 1);
                const first = await decoder.decode({ frameIndex: 0 });
                const srcW = first.image.displayWidth, srcH = first.image.displayHeight;
                first.image.close();
                const attempts = [
                    { maxSide: 480, maxFrames: 40 },
                    { maxSide: 400, maxFrames: 32 },
                    { maxSide: 340, maxFrames: 26 },
                    { maxSide: 280, maxFrames: 22 },
                    { maxSide: 220, maxFrames: 18 },
                    { maxSide: 180, maxFrames: 14 },
                    { maxSide: 144, maxFrames: 10 }
                ];
                for (const { maxSide, maxFrames } of attempts) {
                    const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
                    const w = Math.max(1, Math.round(srcW * scale)), h = Math.max(1, Math.round(srcH * scale));
                    const step = Math.max(1, Math.ceil(total / maxFrames));
                    const c = document.createElement('canvas');
                    c.width = w; c.height = h;
                    const ctx = c.getContext('2d', { willReadFrequently: true });
                    const rawFrames = [];
                    for (let i = 0; i < total; i += step) {
                        const res = await decoder.decode({ frameIndex: i });
                        ctx.drawImage(res.image, 0, 0, w, h);
                        const px = ctx.getImageData(0, 0, w, h).data;
                        const delayMs = Math.max(30, Math.round((res.image.duration || 80000) / 1000) * step);
                        res.image.close();
                        rawFrames.push({ px, delayMs });
                    }
                    const palette = buildPalette(rawFrames.map(f => f.px), 256);
                    const mapColor = makeColorMapper(palette);
                    const frames = rawFrames.map(({ px, delayMs }) => {
                        const idx = new Uint8Array(w * h);
                        for (let p = 0, q = 0; p < px.length; p += 4, q++) idx[q] = mapColor(px[p], px[p + 1], px[p + 2]);
                        return { idx, delayMs };
                    });
                    const bytes = encodeGif(frames, w, h, palette);
                    if (bytes.length <= MAX_GIF_BYTES) {
                        const blob = new Blob([bytes], { type: 'image/gif' });
                        const data = await readDataUrl(blob);
                        return { name: file.name || 'meme.gif', type: 'image/gif', size: bytes.length, data };
                    }
                }
            } catch (err) {
                console.warn('Animated GIF compress failed, falling back to still JPEG:', err);
            } finally {
                try { decoder?.close(); } catch { /* fine */ }
            }
        }
        // Fallback: compress first frame to JPEG so the meme can still be sent
        const img = await createImageBitmap(file);
        const scale = Math.min(1, 600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', .72);
        const name = (file.name || 'meme').replace(/\.[^.]+$/, '') + '.jpg';
        toast('GIF was compressed to a still image to fit.');
        return { name, type: 'image/jpeg', size: Math.round(data.length * .75), data };
    }
    async function prepareAttachment(file) {
        if (!file) return null;
        const type = file.type || 'application/octet-stream';
        const isImg = type.startsWith('image/');
        if (isImg && type !== 'image/gif') {
            try {
                const img = await createImageBitmap(file);
                const maxSide = 900;
                const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * scale));
                c.height = Math.max(1, Math.round(img.height * scale));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                let data = '';
                for (const q of [.82, .68, .54, .4]) {
                    data = c.toDataURL('image/jpeg', q);
                    if (data.length <= 880000) break;
                }
                if (data.length > 920000) throw new Error('Image is still too large to send.');
                const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
                return { name, type: 'image/jpeg', size: Math.round(data.length * .75), data };
            } catch (e) {
                if (file.size <= MAX_FILE_BYTES) return { name: file.name, type, size: file.size, data: await readDataUrl(file) };
                throw e;
            }
        }
        if (type === 'image/gif' && file.size > MAX_GIF_BYTES) return compressGif(file);
        if (file.size > (type === 'image/gif' ? MAX_GIF_BYTES : MAX_FILE_BYTES)) throw new Error(`File is too big (max ${formatSize(MAX_FILE_BYTES)}).`);
        return { name: file.name || (isImg ? 'image' : 'file'), type, size: file.size, data: await readDataUrl(file) };
    }
    function dataUrlToBlob(dataUrl) {
        const [meta, b64] = dataUrl.split(',');
        const mime = (meta.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    }
    function openPicTab(pic) {
        if (!pic) return;
        const url = pic.startsWith('data:') ? URL.createObjectURL(dataUrlToBlob(pic)) : pic;
        window.open(url, '_blank', 'noopener');
        if (pic.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    const loadingHtml = (label = 'Loading', small = false) => `<div class="msn-signin msn-loading${small ? ' small' : ''}"><span class="msn-pair"><span class="msn-buddy big"></span><span class="msn-buddy big blue"></span></span><p>${label}<span class="msn-dots"></span></p></div>`;
    function formatSeen(p) {
        if (online(p)) return statusLabel(p);
        const ms = p?.seen?.toMillis?.();
        if (!ms) return 'Offline';
        const mins = Math.floor(Math.max(0, Date.now() - ms) / 60000);
        if (mins < 1) return 'Offline · last seen just now';
        if (mins < 60) return `Offline · last seen ${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `Offline · last seen ${hrs}h ago`;
        return `Offline · last seen ${new Date(ms).toLocaleDateString()}`;
    }
    const lastRead = () => { try { return JSON.parse(localStorage.getItem('msn_read')) || {}; } catch { return {}; } };
    const markRead = (id, at) => localStorage.setItem('msn_read', JSON.stringify({ ...lastRead(), [id]: at }));

    let cloud = null, people = {}, peopleLoaded = false, mine = null, stopPeople = null, stopLast = {}, chats = {}, groups = {}, stopGroups = null, beat = null, started = false;
    const unread = new Map(), told = {};                     // unread messages from each person, newest one you were told about

    // ---- the little sounds, made here so nothing has to be downloaded
    let audio = null;
    function sound(kind) {
        if (localStorage.getItem('msn_sound') === '0') return;
        try {
            audio ??= new AudioContext();
            const notes = kind === 'nudge' ? [[110, 0, .35, 'sawtooth'], [92, .06, .35, 'sawtooth']] : kind === 'in' ? [[659, 0, .12], [988, .1, .22]] : [[523, 0, .1]];
            notes.forEach(([f, at, len, type = 'sine']) => {
                const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
                o.type = type; o.frequency.value = f;
                g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + len);
                o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + .05);
            });
        } catch { /* no sound here */ }
    }

    // ---- windows: ordinary Dreamcore windows (data-window in windows.js does the frame, dragging, resizing and grid)
    function makeWindow(id, cls, title, start) {
        const win = newWindow({ id, title, start, className: `msn-win ${cls}`, resize: 'free' });
        win.querySelector('.calendar-header').classList.add('msn-title');
        win.querySelector('.calendar-header').prepend(Object.assign(document.createElement('span'), { className: 'msn-logo', ariaHidden: 'true' }));
        win.append(Object.assign(document.createElement('div'), { className: 'msn-body' }));
        return win;
    }
    const front = win => { delete win.dataset.tray; win.hidden = false; toFront(win); };

    // ---- your contact list
    const list = makeWindow('msnList', 'msn-list', 'Messenger', { x: snap(innerWidth - 320), y: 40 });
    // CLOSABLE decides what its x does: with false it's a dead button, and the pop-ups it opens keep theirs
    if (!CLOSABLE) {
        const listX = list.querySelector('[data-close]');
        if (listX) {
            const dead = listX.cloneNode(true);
            dead.removeAttribute('data-close');
            dead.disabled = true;
            dead.title = "Can't be closed";
            dead.setAttribute('aria-label', 'Close (not available)');
            listX.replaceWith(dead);
        }
    }
    // TAB_FROM_START puts its tab on the taskbar from the first moment, with the list opening minimized
    if (TAB_FROM_START) { list.dataset.min = '1'; $('msnTask').hidden = false; }
    list.hidden = true;
    // The x closes it and takes it off the taskbar, – only hides it
    // The x signs you out of Messenger: everything closes, no more notices until you type "msn" again. – only hides it
    new MutationObserver(() => {
        if (list.hidden && !list.dataset.min) {
            $('msnTask').hidden = true;
            $('msnTask').classList.remove('msn-new');
            if (started) { if (mine?.name) saveMe({ on: false }); stop(); list.querySelector('.msn-body').replaceChildren(); }
        }
        setTask(false);
    }).observe(list, { attributes: true, attributeFilter: ['hidden'] });

    function drawSignedOut() {
        list.querySelector('.msn-body').innerHTML = `<div class="msn-signin"><span class="msn-buddy big"></span><p>Sign in to the counter to use Messenger.</p><button type="button" class="msn-btn">Sign in</button></div>`;
        list.querySelector('.msn-btn').addEventListener('click', () => openModal('signIn'));
    }
    function drawName() {
        const guess = (cloud?.auth.currentUser?.email || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        list.querySelector('.msn-body').innerHTML = `<form class="msn-signin"><span class="msn-buddy big"></span><p>What should your coworkers see?</p><input class="msn-input" maxlength="30" required aria-label="Your name"><button class="msn-btn">Sign in to Messenger</button></form>`;
        const input = list.querySelector('input');
        input.value = guess;
        list.querySelector('form').addEventListener('submit', async e => {
            e.preventDefault();
            await saveMe({ name: input.value.trim(), status: 'online', note: '', on: true });
            drawList();
        });
        input.focus();
    }
    function drawList() {
        const body = list.querySelector('.msn-body');
        body.innerHTML = `<div class="msn-me">
                <button type="button" class="msn-pic msn-mypic" title="View your profile" aria-label="View your profile"></button>
                <div><button type="button" class="msn-myname" aria-haspopup="menu"></button><input class="msn-note" maxlength="60" placeholder="<Type a personal message>" aria-label="Personal message"></div>
            </div>
            <div class="msn-menu" data-menu hidden></div>
            <input class="msn-find" placeholder="Find a contact..." aria-label="Find a contact">
            <div class="msn-people"></div>
            <div class="msn-foot"><button type="button" class="msn-link msn-sound"></button><button type="button" class="msn-link msn-newgroup">New group...</button></div>`;
        const menu = body.querySelector('.msn-menu');
        menu.replaceChildren(...[...Object.entries(STATUS).map(([id, name]) => {
            const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
            b.prepend(Object.assign(document.createElement('i'), { className: `msn-dot ${id}` }));
            b.addEventListener('click', () => { menu.hidden = true; saveMe({ status: id, customStatus: '' }); });
            return b;
        }), Object.assign(document.createElement('button'), { type: 'button', textContent: 'Custom status...', className: 'msn-custombtn' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Change my name...', className: 'msn-rename' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Change my picture...', className: 'msn-picbtn' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remove my picture', className: 'msn-nopic' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Delete my msn account...', className: 'msn-delete' })]);
        // Only marked as deleted in the cloud (msn_users/{id}.deleted), nothing is erased
        menu.querySelector('.msn-delete').addEventListener('click', () => { menu.hidden = true; drawAskDelete(); });
        menu.querySelector('.msn-picbtn').addEventListener('click', () => { menu.hidden = true; pickPic(); });
        menu.querySelector('.msn-nopic').addEventListener('click', () => { menu.hidden = true; saveMe({ pic: '' }); });
        menu.querySelector('.msn-custombtn').addEventListener('click', () => { menu.hidden = true; drawCustomStatus(); });
        menu.querySelector('.msn-rename').addEventListener('click', () => { menu.hidden = true; drawRename(); });
        body.querySelector('.msn-myname').addEventListener('click', () => { menu.hidden = !menu.hidden; });
        body.querySelector('.msn-mypic').addEventListener('click', () => drawUserBrief(me()));
        const note = body.querySelector('.msn-note');
        note.addEventListener('change', () => saveMe({ note: note.value.trim() }));
        note.addEventListener('keydown', e => { if (e.key === 'Enter') note.blur(); });
        body.querySelector('.msn-find').addEventListener('input', drawPeople);
        const soundBtn = body.querySelector('.msn-sound');
        const soundLabel = () => { soundBtn.textContent = `Sounds: ${localStorage.getItem('msn_sound') === '0' ? 'off' : 'on'}`; };
        soundBtn.addEventListener('click', () => { localStorage.setItem('msn_sound', localStorage.getItem('msn_sound') === '0' ? '1' : '0'); soundLabel(); });
        soundLabel();
        body.querySelector('.msn-newgroup').addEventListener('click', drawNewGroup);
        drawMe();
        drawPeople();
    }
    // New group, add people and leave share one small dialog; each profile/group brief gets its own window
    let dialog = null, briefs = {};
    function dialogBody(title) {
        dialog ??= makeWindow('msnDialog', 'msn-dialog', title, { x: snap(Math.max(20, innerWidth / 2 - 140)), y: 90 });
        dialog.classList.remove('msn-dialog-short'); dialog.style.height = '';
        const name = dialog.querySelector('.msn-title > span:not(.msn-logo)');
        if (name) name.textContent = title;
        front(dialog);
        return dialog.querySelector('.msn-body');
    }
    const closeDialog = () => { if (dialog) { dialog.hidden = true; dialog.querySelector('.msn-body').replaceChildren(); } };
    function briefBody(id, title, raise = true) {
        let win = briefs[id];
        if (!win) {
            const n = Object.keys(briefs).length;
            win = makeWindow(`msnBrief-${id.replace(/\W/g, '')}`, 'msn-dialog', title, { x: snap(Math.max(20, innerWidth / 2 - 140)) + n * 24, y: 90 + n * 24 });
            new MutationObserver(() => {
                if (win.hidden && !win.dataset.min && !win.dataset.tray) { win.remove(); delete briefs[id]; }
            }).observe(win, { attributes: true, attributeFilter: ['hidden'] });
            briefs[id] = win;
        }
        const name = win.querySelector('.msn-title > span:not(.msn-logo)');
        if (name) name.textContent = title;
        if (raise) front(win);
        return win.querySelector('.msn-body');
    }
    const closeBrief = id => { const w = briefs[id]; if (!w) return; delete briefs[id]; w.remove(); };
    // Save a group's picture (any member can do this under the Firestore rules)
    async function saveGroupPic(id, pic) {
        const g = groups[id];
        if (!g) return;
        try {
            await cloud.setDoc(cloud.doc(cloud.db, 'msn_groups', id.slice(2)), { pic }, { merge: true });
            groups[id] = { ...g, pic };
            if (chats[id]) paintGroupHead(chats[id].win, groups[id]);
            drawPeople();
            if (briefs[id] && !briefs[id].hidden) drawGroupBrief(id);
        } catch (error) {
            console.warn(error);
            toast(`Couldn't change the group picture (${error.code || 'error'}).`);
        }
    }
    // Profile brief when clicking a user's picture (or your own picture in the contact list)
    function drawUserBrief(id, raise = true) {
        const isMe = id === me();
        const p = (isMe ? (mine || people[id]) : people[id]) || { name: 'Someone' };
        const status = online(p) ? p.status : 'offline';
        const body = briefBody(id, `${p.name || 'Someone'} - Profile`, raise);
        const picHtml = p.pic
            ? `<button type="button" class="msn-pic msn-mypic" title="Open picture in a new tab" aria-label="Open picture in a new tab"></button>`
            : `<span class="msn-pic"></span>`;
        const linksHtml = isMe
            ? `<div class="msn-brief-links"><button type="button" class="msn-link msn-upic">Change picture</button><button type="button" class="msn-link msn-unopic">Remove</button></div>`
            : '';
        body.innerHTML = `<div class="msn-brief">
                <div class="msn-brief-head">
                    <span class="msn-face big">${picHtml}<i class="msn-dot ${status}"></i></span>
                    <div class="msn-brief-meta"><b class="msn-brief-name"></b><small class="msn-brief-status"></small>${linksHtml}</div>
                </div>
                <div class="msn-brief-box">
                    <small class="msn-brief-label">Personal message</small>
                    <p class="msn-brief-note"></p>
                </div>
                <div class="msn-brief-actions"><button type="button" class="msn-btn msn-no">Close</button></div>
            </div>`;
        paintPic(body.querySelector('.msn-pic'), p);
        body.querySelector('.msn-brief-name').textContent = p.name || 'Someone';
        body.querySelector('.msn-brief-status').textContent = isMe ? statusLabel(p) : formatSeen(p);
        const note = body.querySelector('.msn-brief-note');
        note.textContent = p.note || 'No personal message.';
        if (!p.note) note.classList.add('msn-brief-empty');
        if (p.pic) body.querySelector('.msn-mypic')?.addEventListener('click', () => openPicTab(p.pic));
        if (isMe) {
            const nopic = body.querySelector('.msn-unopic');
            nopic.hidden = !p.pic;
            body.querySelector('.msn-upic').addEventListener('click', () => pickPic());
            nopic.addEventListener('click', () => saveMe({ pic: '' }));
        }
        body.querySelector('.msn-no').addEventListener('click', () => closeBrief(id));
    }
    // Group brief when clicking a group's picture inside a group chat (anyone can change or remove the group pfp)
    function drawGroupBrief(id, raise = true) {
        const g = groups[id];
        if (!g) return;
        const owner = ownerOf(g);
        const created = g.at?.toMillis?.() ? ` · Created ${new Date(g.at.toMillis()).toLocaleDateString()}` : '';
        const body = briefBody(id, `${g.name || 'Group'} - Info`, raise);
        body.innerHTML = `<div class="msn-brief">
                <div class="msn-brief-head">
                    ${g.pic ? '<button type="button" class="msn-pic msn-mypic" title="Open picture in a new tab" aria-label="Open picture in a new tab"></button>' : '<span class="msn-pic"></span>'}
                    <div class="msn-brief-meta">
                        <b class="msn-brief-name"></b>
                        <small class="msn-brief-status"></small>
                        <div class="msn-brief-links">
                            <button type="button" class="msn-link msn-gpic">Change picture</button>
                            <button type="button" class="msn-link msn-gnopic">Remove</button>
                        </div>
                    </div>
                </div>
                <small class="msn-brief-label msn-brief-count"></small>
                <div class="msn-brief-members"></div>
                <div class="msn-brief-actions"><button type="button" class="msn-btn msn-no">Close</button></div>
            </div>`;
        paintPic(body.querySelector('.msn-pic'), g);
        body.querySelector('.msn-brief-name').textContent = g.name || 'Group';
        body.querySelector('.msn-brief-status').textContent = `${g.members.length} ${g.members.length === 1 ? 'member' : 'members'}${created}`;
        const nopic = body.querySelector('.msn-gnopic');
        nopic.hidden = !g.pic;
        const changePic = () => pickPic(pic => saveGroupPic(id, pic));
        if (g.pic) body.querySelector('.msn-mypic')?.addEventListener('click', () => openPicTab(g.pic));
        body.querySelector('.msn-gpic').addEventListener('click', changePic);
        nopic.addEventListener('click', () => saveGroupPic(id, ''));
        body.querySelector('.msn-brief-count').textContent = 'Members';
        const members = body.querySelector('.msn-brief-members');
        const sorted = [...g.members].sort((a, b) => {
            if (a === owner) return -1;
            if (b === owner) return 1;
            const an = a === me() ? (mine?.name || 'Me') : (people[a]?.name || 'Someone');
            const bn = b === me() ? (mine?.name || 'Me') : (people[b]?.name || 'Someone');
            return an.localeCompare(bn);
        });
        members.replaceChildren(...sorted.map(mid => {
            const isSelf = mid === me();
            const person = isSelf ? (mine || people[mid]) : people[mid];
            const status = online(person) ? person.status : 'offline';
            const row = Object.assign(document.createElement('button'), { type: 'button', className: 'msn-brief-member', title: `View ${person?.name || 'Someone'}'s profile` });
            row.addEventListener('click', () => drawUserBrief(mid));
            row.innerHTML = `<span class="msn-face"><span class="msn-pic small"></span><i class="msn-dot ${status}"></i></span><b></b><small></small>`;
            paintPic(row.querySelector('.msn-pic'), person || { name: 'Someone' });
            row.querySelector('b').textContent = (person?.name || 'Someone') + (isSelf ? ' (you)' : '');
            row.querySelector('small').textContent = mid === owner ? 'owner' : (online(person) ? statusLabel(person) : 'offline');
            return row;
        }));
        body.querySelector('.msn-no').addEventListener('click', () => closeBrief(id));
    }
    // The people picker (with a search box) used when making a group and when adding to one. Returns a function that gives the ticked ids.
    function pickPeople(body, candidates) {
        const pick = body.querySelector('.msn-pick'), find = body.querySelector('.msn-pickfind');
        pick.replaceChildren(...candidates.map(([id, p]) => {
            const label = document.createElement('label');
            label.dataset.name = p.name.toLowerCase();
            label.append(Object.assign(document.createElement('input'), { type: 'checkbox', value: id }), document.createTextNode(` ${p.name}`));
            return label;
        }));
        if (!candidates.length) pick.append(Object.assign(document.createElement('p'), { className: 'msn-empty', textContent: 'No one to add.' }));
        find.addEventListener('input', () => pick.querySelectorAll('label').forEach(l => { l.style.display = l.dataset.name.includes(find.value.trim().toLowerCase()) ? '' : 'none'; }));
        find.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
        return () => [...pick.querySelectorAll('input:checked')].map(c => c.value);
    }
    const byName = (a, b) => a[1].name.localeCompare(b[1].name);
    // Make a group: the same list window, a name and the contacts to put in it
    function drawNewGroup() {
        const body = dialogBody('New group');
        body.innerHTML = `<form class="msn-signin"><p>New group</p><input class="msn-input" maxlength="30" required placeholder="Group name" aria-label="Group name"><input class="msn-input msn-pickfind" placeholder="Search people..." aria-label="Search people"><div class="msn-pick"></div><button class="msn-btn">Create</button><button type="button" class="msn-btn msn-no">Cancel</button></form>`;
        const checked = pickPeople(body, Object.entries(people).filter(([id, p]) => id !== me() && !p.deleted && p.name).sort(byName));
        body.querySelector('.msn-no').addEventListener('click', closeDialog);
        body.querySelector('form').addEventListener('submit', async e => {
            e.preventDefault();
            const ids = checked(), name = body.querySelector('.msn-input').value.trim().slice(0, 30);
            if (!ids.length) return toast('Pick at least one person.');
            const members = [me(), ...ids];
            try {
                const ref = await cloud.addDoc(cloud.collection(cloud.db, 'msn_groups'), { name, members, by: me(), owner: me(), at: cloud.serverTimestamp() });
                groups['g:' + ref.id] = { name, members, owner: me() };
                closeDialog();
                openChat('g:' + ref.id);
            } catch (error) { console.warn(error); toast("Couldn't make the group. Check the Firebase rules"); }
        });
        body.querySelector('.msn-input').focus();
    }
    // Add people to a group you're in (the members list is rewritten, only members can do it)
    function drawAddMembers(id) {
        const g = groups[id];
        if (!g) return;
        const body = dialogBody('Add people');
        body.innerHTML = `<form class="msn-signin"><p></p><input class="msn-input msn-pickfind" placeholder="Search people..." aria-label="Search people"><div class="msn-pick"></div><button class="msn-btn">Add</button><button type="button" class="msn-btn msn-no">Cancel</button></form>`;
        body.querySelector('p').textContent = `Add people to ${g.name}`;
        const checked = pickPeople(body, Object.entries(people).filter(([pid, p]) => pid !== me() && !p.deleted && p.name && !g.members.includes(pid)).sort(byName));
        body.querySelector('.msn-no').addEventListener('click', closeDialog);
        body.querySelector('form').addEventListener('submit', async e => {
            e.preventDefault();
            const ids = checked();
            if (!ids.length) return toast('Pick at least one person.');
            const members = [...new Set([...g.members, ...ids])];
            try {
                await cloud.setDoc(cloud.doc(cloud.db, 'msn_groups', id.slice(2)), { members }, { merge: true });
                const added = ids.map(m => people[m]?.name || 'Someone');
                await announce(id, `${mine?.name || 'Someone'} added ${added.join(', ')}.`);
                groups[id] = { ...g, members };
                if (chats[id]) paintGroupHead(chats[id].win, groups[id]);
                closeDialog();
            } catch (error) { console.warn(error); toast(`Couldn't add them (${error.code || 'error'}).`); }
        });
        body.querySelector('.msn-pickfind').focus();
    }
    function drawAskLeave(id) {
        const g = groups[id];
        if (!g) return;
        const body = dialogBody('Leave group');
        body.innerHTML = `<div class="msn-signin"><span class="msn-buddy big"></span><p></p><button type="button" class="msn-btn msn-yes">Leave</button><button type="button" class="msn-btn msn-no">Cancel</button></div>`;
        body.querySelector('p').textContent = `Leave ${g.name}? You won't get its messages anymore.`;
        body.querySelector('.msn-no').addEventListener('click', closeDialog);
        body.querySelector('.msn-yes').addEventListener('click', async () => {
            await announce(id, `${mine?.name || 'Someone'} left the group.`);
            try { await cloud.setDoc(cloud.doc(cloud.db, 'msn_groups', id.slice(2)), { members: g.members.filter(m => m !== me()) }, { merge: true }); }
            catch (error) { console.warn(error); closeDialog(); return toast(`Couldn't leave the group (${error.code || 'error'}).`); }
            dropGroup(id);
            closeDialog();
            drawPeople();
        });
    }
    // The owner picks who to remove, themselves included; if they remove themselves, the next person who joined becomes the owner
    function drawKick(id) {
        const g = groups[id];
        if (!g) return;
        const body = dialogBody('Kick');
        body.innerHTML = `<form class="msn-signin"><p></p><input class="msn-input msn-pickfind" placeholder="Search people..." aria-label="Search people"><label style="width:100%;text-align:left;font-size:12px;"><input type="checkbox" class="msn-pickall"> Select all</label><div class="msn-pick"></div><button class="msn-btn">Kick</button><button type="button" class="msn-btn msn-no">Cancel</button></form>`;
        body.querySelector('p').textContent = `Remove people from ${g.name}`;
        const checked = pickPeople(body, g.members.map(m => [m, { name: m === me() ? `${mine?.name || 'Me'} (you)` : people[m]?.name || 'Someone' }]));
        const allBox = body.querySelector('.msn-pickall'), pickEl = body.querySelector('.msn-pick'), findEl = body.querySelector('.msn-pickfind');
        const visibleBoxes = () => [...pickEl.querySelectorAll('label')].filter(l => l.style.display !== 'none').map(l => l.querySelector('input'));
        const syncAll = () => {
            const boxes = visibleBoxes(), n = boxes.filter(b => b.checked).length;
            allBox.checked = boxes.length > 0 && n === boxes.length;
            allBox.indeterminate = n > 0 && n < boxes.length;
        };
        allBox.addEventListener('change', () => { visibleBoxes().forEach(b => { b.checked = allBox.checked; }); syncAll(); });
        pickEl.addEventListener('change', syncAll);
        findEl.addEventListener('input', syncAll);
        body.querySelector('.msn-no').addEventListener('click', closeDialog);
        body.querySelector('form').addEventListener('submit', async e => {
            e.preventDefault();
            const ids = checked();
            if (!ids.length) return toast('Pick at least one person.');
            const members = g.members.filter(m => !ids.includes(m)), self = ids.includes(me());
            const heir = g.members.slice(g.members.indexOf(me()) + 1).find(m => members.includes(m)) || members[0] || '';
            const change = self ? { members, owner: heir } : { members };
            const others = ids.filter(m => m !== me()).map(m => people[m]?.name || 'Someone');
            const targets = [...(self ? ['themselves'] : []), ...others];
            const note = `${mine?.name || 'Someone'} kicked ${targets.join(', ')}.`;
            await announce(id, note);
            try { await cloud.setDoc(cloud.doc(cloud.db, 'msn_groups', id.slice(2)), change, { merge: true }); }
            catch (error) { console.warn(error); closeDialog(); return toast(`Couldn't do that (${error.code || 'error'}).`); }
            if (self) dropGroup(id);
            else { groups[id] = { ...g, ...change }; if (chats[id]) paintGroupHead(chats[id].win, groups[id]); }
            closeDialog();
            drawPeople();
        });
    }
    function closeChat(id) { const c = chats[id]; if (!c) return; c.stop?.(); c.win.remove(); delete chats[id]; }
    function dropGroup(id) {
        closeChat(id);
        closeBrief(id);
        stopLast[id]?.(); delete stopLast[id];
        delete groups[id]; unread.delete(id);
        drawCount();
    }
    const paintGroupHead = (win, g) => {
        win.querySelector('.msn-to small').textContent = `(${g.members.length} people)`;
        paintPic(win.querySelector('.msn-pic.them'), g);
        const b = win.querySelector('.msn-leave');
        if (b) b.textContent = ownerOf(g) === me() ? 'Kick' : 'Leave';      // the owner kicks (even themselves), everyone else leaves
    };
    function drawMe() {
        const name = list.querySelector('.msn-myname'), note = list.querySelector('.msn-note');
        if (!name || !mine) return;
        name.textContent = `${mine.name} (${statusLabel(mine)}) ▾`;
        name.dataset.status = mine.status;
        if (document.activeElement !== note) note.value = mine.note || '';
        paintPic(list.querySelector('.msn-pic'), mine);
        const nopic = list.querySelector('.msn-nopic');
        if (nopic) nopic.hidden = !mine.pic;
    }
    const online = p => p && p.on !== false && p.status !== 'offline' && Date.now() - (p.seen?.toMillis?.() || 0) < 150000;
    const paintDot = (win, p) => { if (p?.members) { win.querySelector('.msn-to .msn-dot').style.display = 'none'; return; } win.querySelector('.msn-to .msn-dot').className = `msn-dot ${online(p) ? p.status : 'offline'}`; };
    const folded = () => { try { return JSON.parse(localStorage.getItem('msn_folded')) || []; } catch { return []; } };
    function drawPeople() {
        const box = list.querySelector('.msn-people');
        if (!box) return;
        if (!peopleLoaded) { box.innerHTML = loadingHtml('Loading contacts', true); return; }
        const find = (list.querySelector('.msn-find')?.value || '').toLowerCase();
        const all = Object.entries(people).filter(([id, p]) => id !== me() && !p.deleted && p.name?.toLowerCase().includes(find)).sort((a, b) => a[1].name.localeCompare(b[1].name));
        const loud = all.filter(([id]) => !isMuted(id));
        const grp = Object.entries(groups).filter(([, g]) => g.name?.toLowerCase().includes(find)).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, g]) => [id, { name: g.name, pic: g.pic, note: `${g.members.length} people`, group: true }]);
        const sections = [['Groups', grp.filter(([id]) => !isMuted(id))], ['Online', loud.filter(([, p]) => online(p))], ['Offline', loud.filter(([, p]) => !online(p))], ['Muted', [...all, ...grp].filter(([id]) => isMuted(id)).sort((a, b) => a[1].name.localeCompare(b[1].name))]].filter(([title, g]) => !['Muted', 'Groups'].includes(title) || g.length);
        box.replaceChildren(...sections.flatMap(([title, group]) => {
            // Click a heading to fold its group away; remembered in this browser
            const head = Object.assign(document.createElement('button'), { type: 'button', className: 'msn-group', textContent: `${title} (${group.length})` });
            const shut = folded().includes(title);
            head.setAttribute('aria-expanded', !shut);
            head.addEventListener('click', () => {
                localStorage.setItem('msn_folded', JSON.stringify(shut ? folded().filter(t => t !== title) : [...folded(), title]));
                drawPeople();
            });
            if (shut) return [head];
            return [head, ...group.map(([id, p]) => {
                const row = Object.assign(document.createElement('button'), { type: 'button', className: 'msn-person' });
                const status = p.group ? '' : online(p) ? p.status : 'offline';
                row.innerHTML = `<span class="msn-face"><span class="msn-pic small"></span><i class="msn-dot ${status}"></i></span><b></b><small></small>`;
                if (p.group) row.querySelector('.msn-dot').remove();
                paintPic(row.querySelector('.msn-pic'), p);
                row.querySelector('b').textContent = p.name + (status === 'busy' ? ' (Busy)' : status === 'away' ? ' (Away)' : '');
                row.querySelector('small').textContent = p.note || '';
                row.addEventListener('dblclick', () => openChat(id));
                row.addEventListener('keydown', e => { if (e.key === 'Enter') openChat(id); });
                const n = unread.get(id) || 0;
                if (n) { row.classList.add('new'); row.querySelector('b').append(Object.assign(document.createElement('i'), { className: 'msn-count', textContent: n > 9 ? '9+' : n })); }
                if (isMuted(id)) row.classList.add('muted');
                const bell = Object.assign(document.createElement('span'), { className: 'msn-bell', role: 'button', tabIndex: 0, title: isMuted(id) ? 'Unmute' : 'Mute', textContent: isMuted(id) ? '🔕' : '🔔' });
                bell.setAttribute('aria-label', `${isMuted(id) ? 'Unmute' : 'Mute'} ${p.name}`);
                bell.addEventListener('click', e => { e.stopPropagation(); mute(id, !isMuted(id)); });
                bell.addEventListener('dblclick', e => e.stopPropagation());
                row.append(bell);
                return row;
            })];
        }));
        if (!all.length && !Object.keys(groups).length) box.append(Object.assign(document.createElement('p'), { className: 'msn-empty', textContent: find ? 'No one by that name.' : 'No one else yet. When coworkers open Messenger, they show up here.' }));
    }

    async function saveMe(change) {
        mine = { ...mine, ...change };
        drawMe();
        try { await cloud.setDoc(cloud.doc(cloud.db, 'msn_users', me()), { ...change, seen: cloud.serverTimestamp() }, { merge: true }); }
        catch (error) { console.warn('Messenger could not save: ', error); toast("Messenger couldn't save. Check the Firebase rules"); }
    }

    // ---- talking
    function openChat(id, focus = true) {
        const p = entity(id) || { name: 'Someone' };
        let chat = chats[id];
        if (chat) { front(chat.win); markSeen(id); if (focus) chat.win.querySelector('textarea').focus(); markSeen(id); return chat; }
        const n = Object.keys(chats).length;
        const win = makeWindow(`msnChat-${id.replace(/\W/g, '')}`, 'msn-chat', `${p.name} - Conversation`, { x: snap(Math.max(20, innerWidth / 2 - 220)) + n * 20, y: 60 + n * 20 });
        if (!focus) toFront(win); else front(win);
        win.querySelector('.msn-body').innerHTML = `
            <div class="msn-to"><span>To: <b></b> <small></small></span><span class="msn-face"><button type="button" class="msn-pic small them"></button><i class="msn-dot"></i></span></div>
            <div class="msn-talk"><div class="msn-lines" aria-live="polite"></div></div>
            <div class="msn-tools"><button type="button" class="msn-tool msn-smile" title="Emoticons" aria-haspopup="menu">:)</button><button type="button" class="msn-tool msn-attach" title="Attach a file or meme">Attach</button><button type="button" class="msn-tool msn-nudge" title="Send a nudge">Nudge</button><button type="button" class="msn-tool msn-mute"></button></div>
            <div class="msn-faces" data-menu hidden></div>
            <div class="msn-pending" hidden></div>
            <div class="msn-write"><textarea maxlength="1000" aria-label="Message"></textarea><button type="button" class="msn-btn msn-send">Send</button></div>
            <div class="msn-status"></div>`;
        const lines = win.querySelector('.msn-lines'), text = win.querySelector('textarea');
        lines.innerHTML = loadingHtml('Loading messages', true);
        win.querySelector('.msn-to b').textContent = p.name;
        const themPic = win.querySelector('.msn-pic.them');
        themPic.title = isGroup(id) ? 'Group info' : 'View profile';
        themPic.setAttribute('aria-label', isGroup(id) ? `View ${p.name} group info` : `View ${p.name}'s profile`);
        themPic.addEventListener('click', () => isGroup(id) ? drawGroupBrief(id) : drawUserBrief(id));
        if (p.members) paintGroupHead(win, p);
        paintPic(themPic, p);
        paintDot(win, p);
        const pendingEl = win.querySelector('.msn-pending');
        let pendingFile = null;
        const setPending = att => {
            pendingFile = att;
            if (!att) { pendingEl.hidden = true; pendingEl.replaceChildren(); return; }
            pendingEl.hidden = false;
            pendingEl.replaceChildren();
            if (att.type.startsWith('image/')) {
                const img = Object.assign(document.createElement('img'), { src: att.data, alt: att.name });
                pendingEl.append(img);
            }
            const info = Object.assign(document.createElement('span'), { className: 'msn-pending-name', textContent: `${att.name} (${formatSize(att.size)})` });
            const rm = Object.assign(document.createElement('button'), { type: 'button', className: 'msn-pending-x', title: 'Remove attachment', textContent: '×' });
            rm.addEventListener('click', () => setPending(null));
            pendingEl.append(info, rm);
        };
        const stageFile = async file => {
            if (!file) return;
            status(win, 'Preparing file', true);
            try {
                const att = await prepareAttachment(file);
                setPending(att);
                status(win, '');
                text.focus();
            } catch (error) {
                console.warn('Could not attach: ', error);
                status(win, error?.message || "Couldn't attach that file.");
            }
        };
        win.querySelector('.msn-attach').addEventListener('click', () => {
            const input = Object.assign(document.createElement('input'), { type: 'file' });
            input.addEventListener('change', () => stageFile(input.files[0]));
            input.click();
        });
        text.addEventListener('paste', e => {
            const item = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file');
            if (!item) return;
            e.preventDefault();
            stageFile(item.getAsFile());
        });
        win.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); win.classList.add('msn-drop'); } });
        win.addEventListener('dragleave', e => { if (!win.contains(e.relatedTarget)) win.classList.remove('msn-drop'); });
        win.addEventListener('drop', e => {
            win.classList.remove('msn-drop');
            const f = e.dataTransfer?.files?.[0];
            if (!f) return;
            e.preventDefault();
            stageFile(f);
        });
        const sendBtn = win.querySelector('.msn-send');
        const send = async (extra = {}) => {
            const words = text.value.trim();
            const file = extra.nudge ? null : pendingFile;
            if (!words && !extra.nudge && !file) return;
            text.value = '';
            setPending(null);
            sendBtn.disabled = true;
            status(win, file ? 'Uploading file' : 'Sending', true);
            const payload = { from: me(), ...(isGroup(id) ? {} : { to: id }), text: words, at: cloud.serverTimestamp(), ...(file ? { file } : {}), ...extra };
            try {
                await cloud.addDoc(cloud.collection(cloud.db, ...msgs(id)), payload);
                status(win, '');
            } catch (error) {
                console.warn('Not sent: ', error);
                text.value ||= words;
                if (file) setPending(file);
                status(win, "Your message couldn't be sent.");
            } finally {
                sendBtn.disabled = false;
            }
        };
        win.querySelector('.msn-send').addEventListener('click', () => send());
        text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
        win.addEventListener('pointerdown', () => markSeen(id));
        text.addEventListener('focus', () => markSeen(id));
        win.querySelector('.msn-nudge').addEventListener('click', () => {
            if (Date.now() - (chat.nudged || 0) < 5000) return status(win, 'Wait a moment before nudging again.');
            chat.nudged = Date.now();
            send({ nudge: true });
        });
        win.querySelector('.msn-mute').textContent = isMuted(id) ? 'Unmute' : 'Mute';
        if (p.members) for (const [label, run] of [['Add people', () => drawAddMembers(id)], ['Leave', () => ownerOf(groups[id] || p) === me() ? drawKick(id) : drawAskLeave(id)]]) {
            const b = Object.assign(document.createElement('button'), { type: 'button', className: label === 'Leave' ? 'msn-tool msn-leave' : 'msn-tool', textContent: label });
            b.addEventListener('click', run);
            win.querySelector('.msn-tools').append(b);
        }
        if (p.members) paintGroupHead(win, p);
        win.querySelector('.msn-mute').addEventListener('click', () => mute(id, !isMuted(id)));
        const faces = win.querySelector('.msn-faces');
        faces.replaceChildren(...SMILES.map(([code, face]) => {
            const b = Object.assign(document.createElement('button'), { type: 'button', textContent: code, title: code });
            b.addEventListener('click', () => { text.value += `${text.value && !text.value.endsWith(' ') ? ' ' : ''}${code} `; faces.hidden = true; text.focus(); });
            return b;
        }));
        win.querySelector('.msn-smile').addEventListener('click', () => { faces.hidden = !faces.hidden; });
        chat = chats[id] = { win, lines, first: true, stop: null };
        const q = cloud.query(cloud.collection(cloud.db, ...msgs(id)), cloud.orderBy('at'), cloud.limitToLast(60));
        chat.stop = cloud.onSnapshot(q, snap => {
            const fresh = chat.first ? [] : snap.docChanges().filter(c => c.type === 'added').map(c => c.doc.data());
            if (!snap.docs.length) {
                lines.innerHTML = `<p class="msn-empty">No messages yet.</p>`;
            } else lines.replaceChildren(...snap.docs.flatMap((d, i) => {
                const m = d.data(), prev = snap.docs[i - 1]?.data();
                const who = m.from === me() ? (mine?.name || 'Me') : (people[m.from]?.name || (p.members ? 'Someone' : p.name));
                if (m.system) return [Object.assign(document.createElement('p'), { className: 'msn-nudged', textContent: m.text || '' })];
                if (m.nudge) return [Object.assign(document.createElement('p'), { className: 'msn-nudged', textContent: m.from === me() ? 'You have sent a nudge.' : `${who} has sent you a nudge.` })];
                const out = [];
                if (!prev || prev.from !== m.from || prev.nudge || prev.system) out.push(Object.assign(document.createElement('p'), { className: 'msn-says', textContent: `${who} says:` }));
                if (m.text) {
                    const line = Object.assign(document.createElement('p'), { className: 'msn-line' });
                    line.innerHTML = smiles(m.text);
                    out.push(line);
                }
                if (m.file?.data) {
                    const wrap = Object.assign(document.createElement('div'), { className: 'msn-attach-box' });
                    if (m.file.type?.startsWith('image/')) {
                        const img = Object.assign(document.createElement('img'), { className: 'msn-attach-img', src: m.file.data, alt: m.file.name || 'Image', title: `Click to open ${m.file.name || 'image'}` });
                        img.addEventListener('click', () => {
                            const url = URL.createObjectURL(dataUrlToBlob(m.file.data));
                            window.open(url, '_blank', 'noopener');
                            setTimeout(() => URL.revokeObjectURL(url), 60000);
                        });
                        wrap.append(img);
                    } else {
                        const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'msn-attach-file', title: `Download ${m.file.name || 'file'}` });
                        const name = Object.assign(document.createElement('span'), { className: 'msn-file-name', textContent: m.file.name || 'file' });
                        const meta = Object.assign(document.createElement('small'), { textContent: formatSize(m.file.size || 0) });
                        btn.append(document.createTextNode('📎 '), name, meta);
                        btn.addEventListener('click', () => {
                            const a = Object.assign(document.createElement('a'), { href: m.file.data, download: m.file.name || 'download' });
                            a.click();
                        });
                        wrap.append(btn);
                    }
                    out.push(wrap);
                }
                return out;
            }));
            lines.parentElement.scrollTop = lines.parentElement.scrollHeight;
            fresh.filter(m => m.from !== me()).forEach(m => { if (m.nudge && !win.hidden && !isMuted(id) && !quiet()) shake(win); });
            chat.first = false;
            if (!win.hidden) markSeen(id);
        }, error => { console.warn(error); status(win, "Messages couldn't load. Check the Firebase rules"); });
        if (focus) text.focus();
        return chat;
    }
    const announce = async (id, text) => {
        try { await cloud.addDoc(cloud.collection(cloud.db, ...msgs(id)), { from: me(), text, at: cloud.serverTimestamp(), system: true }); }
        catch (error) { console.warn('Could not announce: ', error); }
    };
    const status = (win, words, busy = false) => {
        const s = win.querySelector('.msn-status');
        s.textContent = words;
        if (busy && words) s.append(Object.assign(document.createElement('span'), { className: 'msn-dots' }));
        clearTimeout(s.timer);
        if (!busy && words) s.timer = setTimeout(() => { s.textContent = ''; }, 5000);
    };
    function markSeen(id) {
        unread.delete(id);
        drawCount();
        markRead(readKey(id), Date.now());
        drawPeople();
    }
    function shake(win) {
        sound('nudge');
        front(win);
        win.classList.remove('msn-shake');
        void win.offsetWidth;
        win.classList.add('msn-shake');
        try { glitch('tear1', 300); } catch { /* fine */ }
    }

    // A new message in a chat that isn't in front: a notice at the bottom and a ding, nothing opens.
    // Muted people only turn bold in the list
    const muted = () => { try { return JSON.parse(localStorage.getItem('msn_muted')) || []; } catch { return []; } };
    const isMuted = id => muted().includes(id);
    const quiet = () => mine?.status === 'busy';
    function mute(id, on) {
        localStorage.setItem('msn_muted', JSON.stringify([...muted().filter(m => m !== id), ...(on ? [id] : [])]));
        drawPeople();
        Object.entries(chats).forEach(([cid, c]) => { if (cid === id) c.win.querySelector('.msn-mute').textContent = on ? 'Unmute' : 'Mute'; });
    }
    // The total on the taskbar button
    function drawCount() {
        const total = [...unread.values()].reduce((a, b) => a + b, 0);
        $('msnTask').textContent = total ? `Messenger (${total > 99 ? '99+' : total})` : 'Messenger';
        if (!total) $('msnTask').classList.remove('msn-new');
    }
    function watchLast(id) {
        if (stopLast[id]) return;
        const q = cloud.query(cloud.collection(cloud.db, ...msgs(id)), cloud.orderBy('at'), cloud.limitToLast(30));
        stopLast[id] = cloud.onSnapshot(q, snap => {
            const read = lastRead()[readKey(id)] || 0;
            const fresh = snap.docs.map(d => d.data()).filter(m => m.from !== me() && m.at?.toMillis?.() > read);
            const m = fresh.at(-1), at = m?.at?.toMillis?.();
            if (!m) return;
            const chat = chats[id], showing = chat && !chat.win.hidden;
            if (showing && document.hasFocus() && chat.win.contains(document.activeElement)) return markSeen(id);
            unread.set(id, fresh.length);
            drawPeople();
            drawCount();
            if (at <= (told[id] || 0)) return;                          // already told about this one
            told[id] = at;
            if (isMuted(id) || quiet()) return;                         // muted, or you're Busy
            if (showing) { if (!m.nudge) sound('in'); return; }        // its window shakes or shows it already
            sound(m.nudge ? 'nudge' : 'in');
            toast(m.system ? `${m.text}${isGroup(id) ? ` (${groups[id]?.name})` : ''}` : `${people[m.from]?.name || 'Someone'}${isGroup(id) ? ` in ${groups[id]?.name}` : ''} ${m.nudge ? 'sent you a nudge' : `says: ${m.text.slice(0, 60)}`}`, { label: 'Open', run: () => { show(true); openChat(id); } });
            $('msnTask').classList.add('msn-new');
        }, () => {});
    }

    function drawCustomStatus() {
        const body = dialogBody('Custom status');
        dialog.classList.add('msn-dialog-short');
        dialog.style.height = 'auto';
        body.innerHTML = `<form class="msn-signin" style="padding:14px 14px 12px;">
                <p>Custom status</p>
                <input class="msn-input" maxlength="24" placeholder="e.g. In a meeting, BRB..." aria-label="Custom status">
                <select class="msn-input" aria-label="Status color">
                    <option value="online">Online (green)</option>
                    <option value="away">Away (orange)</option>
                    <option value="busy">Busy (red, no notifications)</option>
                    <option value="offline">Appear offline (grey)</option>
                </select>
                <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
                    <button class="msn-btn">Save</button>
                    <button type="button" class="msn-btn msn-clr">Clear</button>
                    <button type="button" class="msn-btn msn-no">Cancel</button>
                </div>
            </form>`;
        const input = body.querySelector('input');
        const sel = body.querySelector('select');
        input.value = mine?.customStatus || '';
        sel.value = mine?.status || 'online';
        body.querySelector('.msn-no').addEventListener('click', closeDialog);
        body.querySelector('.msn-clr').addEventListener('click', () => { saveMe({ customStatus: '' }); drawList(); closeDialog(); });
        body.querySelector('form').addEventListener('submit', e => {
            e.preventDefault();
            saveMe({ customStatus: input.value.trim().slice(0, 24), status: sel.value });
            drawList();
            closeDialog();
        });
        input.focus();
        input.select();
    }
    function drawRename() {
        const body = list.querySelector('.msn-body');
        body.innerHTML = `<form class="msn-signin"><span class="msn-buddy big"></span><p>Your name</p><input class="msn-input" maxlength="30" required aria-label="Your name"><button class="msn-btn">Save</button><button type="button" class="msn-btn msn-no">Cancel</button></form>`;
        const input = body.querySelector('input');
        input.value = mine?.name || '';
        body.querySelector('.msn-no').addEventListener('click', drawList);
        body.querySelector('form').addEventListener('submit', e => { e.preventDefault(); saveMe({ name: input.value.trim().slice(0, 30) }); drawList(); });
        input.select();
    }
    function drawAskDelete() {
        const body = list.querySelector('.msn-body');
        body.innerHTML = `<div class="msn-signin"><span class="msn-buddy big"></span><p>Delete your Messenger account?<br>You'll disappear from everyone's contacts. You can restore it later.</p><button type="button" class="msn-btn msn-yes">Delete</button><button type="button" class="msn-btn msn-no">Cancel</button></div>`;
        body.querySelector('.msn-no').addEventListener('click', drawList);
        body.querySelector('.msn-yes').addEventListener('click', async () => {
            await saveMe({ deleted: true, on: false, deletedAt: cloud.serverTimestamp() });
            stop();
            drawDeleted();
        });
    }
    function drawDeleted() {
        const body = list.querySelector('.msn-body');
        body.innerHTML = `<div class="msn-signin"><span class="msn-buddy big"></span><p>Your Messenger account was deleted.</p><button type="button" class="msn-btn">Restore my account</button></div>`;
        body.querySelector('button').addEventListener('click', async () => {
            cloud ??= await getCloud();
            try { await cloud.setDoc(cloud.doc(cloud.db, 'msn_users', me()), { deleted: false, on: true, seen: cloud.serverTimestamp() }, { merge: true }); }
            catch (error) { console.warn(error); return toast("Couldn't restore it. Try again."); }
            start();
        });
    }

    // Something went wrong signing in: the same window, a short note and a way to try again
    function drawRetry() {
        const body = list.querySelector('.msn-body');
        body.innerHTML = `<div class="msn-signin"><span class="msn-buddy big offline"></span><p>Couldn't sign in to Messenger.</p><button type="button" class="msn-btn">Try again</button></div>`;
        body.querySelector('button').addEventListener('click', start);
    }

    // ---- turning on
    async function start() {
        if (!me()) { drawSignedOut(); return; }
        if (!started) list.querySelector('.msn-body').innerHTML = loadingHtml('Signing in');
        cloud ??= await getCloud();
        if (!cloud) { console.warn('Messenger: no connection to Firebase'); drawRetry(); return; }
        await cloud.auth.authStateReady();
        if (cloud.auth.currentUser?.uid !== me()) { drawSignedOut(); return; }
        if (started) return;
        started = true;
        try {
            const snap = await cloud.getDoc(cloud.doc(cloud.db, 'msn_users', me()));
            mine = snap.exists() ? snap.data() : null;
        } catch (error) {
            started = false;
            console.warn(error);
            drawRetry();      // the reason (missing Firebase rules, offline...) is in the console, for you
            return;
        }
        if (mine?.deleted) { started = false; mine = null; drawDeleted(); return; }
        if (!mine?.name) drawName(); else { drawList(); saveMe({ on: true }); }
        const peopleWait = setTimeout(() => { if (!peopleLoaded) { peopleLoaded = true; drawPeople(); } }, 2500);
        stopPeople = cloud.onSnapshot(cloud.collection(cloud.db, 'msn_users'), snap => {
            if (!snap.metadata?.fromCache || snap.docs.length > 1) { peopleLoaded = true; clearTimeout(peopleWait); }
            people = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
            if (people[me()]) mine = { ...people[me()], ...mine, seen: people[me()].seen };
            Object.keys(people).filter(id => id !== me()).forEach(watchLast);
            Object.entries(chats).forEach(([id, c]) => { paintPic(c.win.querySelector('.msn-pic.them'), entity(id)); paintDot(c.win, entity(id)); });
            Object.keys(briefs).forEach(id => { if (!briefs[id].hidden) { isGroup(id) ? drawGroupBrief(id, false) : drawUserBrief(id, false); } });
            drawPeople();
        }, error => console.warn('Contacts not loaded: ', error));
        stopGroups?.();
        if (cloud.where) stopGroups = cloud.onSnapshot(cloud.query(cloud.collection(cloud.db, 'msn_groups'), cloud.where('members', 'array-contains', me())), snap => {
            groups = Object.fromEntries(snap.docs.map(d => ['g:' + d.id, d.data()]));
            Object.keys(groups).forEach(watchLast);
            Object.keys({ ...chats, ...stopLast }).filter(id => isGroup(id) && !groups[id]).forEach(dropGroup);
            Object.entries(chats).forEach(([id, c]) => { if (groups[id]) paintGroupHead(c.win, groups[id]); });
            Object.keys(briefs).filter(id => isGroup(id) && groups[id] && !briefs[id].hidden).forEach(id => drawGroupBrief(id, false));
            drawPeople();
        }, error => console.warn('Groups not loaded: ', error));
        else console.warn('Messenger groups need "where" from getCloud()');
        clearInterval(beat);
        beat = setInterval(() => { if (mine?.name) saveMe({}); drawPeople(); Object.entries(chats).forEach(([id, c]) => paintDot(c.win, entity(id))); }, 60000);   // still here
    }
    function stop() {
        started = false;
        dialog?.remove(); dialog = null; Object.values(briefs).forEach(w => w.remove()); briefs = {}; stopPeople?.(); stopGroups?.(); Object.values(stopLast).forEach(s => s()); Object.values(chats).forEach(c => { c.stop?.(); c.win.remove(); });
        stopPeople = stopGroups = null; stopLast = {}; chats = {}; people = {}; peopleLoaded = false; groups = {}; mine = null;
        unread.clear(); drawCount();
        clearInterval(beat);
    }

    function setTask(open) { $('msnTask')?.setAttribute('aria-pressed', open || !list.hidden); }
    function show(open) {
        list.hidden = !open;
        if (open) { delete list.dataset.min; $('msnTask').hidden = false; $('msnTask').classList.remove('msn-new'); toFront(list); bringBack(list); start(); }
        else list.dataset.min = '1';   // the taskbar minimizes it, only the x closes it
        setTask(open);
    }
    // The taskbar button minimizes every Messenger window at once, and brings back the ones it put away
    $('msnTask')?.addEventListener('click', () => {
        const wins = [...Object.values(chats).map(c => c.win), ...Object.values(briefs), dialog].filter(Boolean);
        if ([list, ...wins].some(w => !w.hidden)) {
            wins.forEach(w => { if (!w.hidden) { w.dataset.min = w.dataset.tray = '1'; w.hidden = true; } });
            show(false);
        } else {
            show(true);
            wins.forEach(w => { if (w.dataset.tray) { delete w.dataset.tray; delete w.dataset.min; front(w); } });
        }
    });
    // Type "msn" anywhere (outside a field) to open it.
    sequences.msn = () => { if (root.dataset.theme === 'dream') show(true); };
    // Only in Dreamcore; it keeps listening in the background once it has been opened
    new MutationObserver(() => {
        const dream = root.dataset.theme === 'dream';
        document.querySelectorAll('.msn-win').forEach(w => w.classList.toggle('msn-away', !dream));
        if (!me() && started) { stop(); drawSignedOut(); }
    }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    // Signing in or out, here or in another tab
    let who = me();
    setInterval(() => {
        if (me() === who) return;
        who = me();
        stop();
        if (!list.hidden) start(); else drawSignedOut();
    }, 2000);
    // It only runs once you've typed "msn" on this page. Until then (and after the x) there are no notices
    return { show, start, stop };
})();