// ------------------------------------------------------------------
// MSN Dashboard (Dreamcore): type "msndb" to view all users, groups,
// direct chats, messages, and shared images/GIFs/files in one window.
// Uses your existing Firebase getCloud() helper (no extra setup needed).
// To view ALL groups (including empty ones) and ALL DMs as admin, add
//   || request.auth.uid == "YOUR_UID"
// to the allow read rules for msn_groups and msn_chats in Firestore.
// ------------------------------------------------------------------
const msnDashboard = (() => {
    // Only these Firebase Auth UIDs can see/open the admin dashboard (keep matching isAdmin() in Firestore rules)
    const ADMIN_UIDS = [
        '44AkkFQXnsbYj46b81ehe6cLAZi1'
    ];
    const ONLINE_MS = 150000;
    const isOnline = p => p && p.on !== false && p.status !== 'offline' && Date.now() - (p.seen?.toMillis?.() || 0) < ONLINE_MS;
    const fmtSize = b => !b ? '0 B' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB` : `${(b / 1048576).toFixed(1)} MB`;
    const fmtTime = ts => {
        const ms = ts?.toMillis?.();
        if (!ms) return '—';
        return new Date(ms).toLocaleString();
    };
    const dataUrlToBlob = url => {
        const [meta, b64] = url.split(',');
        const mime = (meta.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    };
    const openDataUrl = url => {
        if (!url) return;
        const href = url.startsWith('data:') ? URL.createObjectURL(dataUrlToBlob(url)) : url;
        window.open(href, '_blank', 'noopener');
        if (url.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(href), 60000);
    };
    const downloadDataUrl = (url, name) => {
        const a = Object.assign(document.createElement('a'), { href: url, download: name || 'download' });
        a.click();
    };

    let cloud = null, win = null, task = null, activeTab = 'users', queryText = '';
    let users = {}, groups = {}, groupMsgs = {}, dmMsgs = {}, unsubs = [];
    let groupMsgsLoaded = {}, dmMsgsLoaded = {};
    let usersLoaded = false, groupsLoaded = false;
    let inspecting = null; // { kind: 'group'|'dm', id, title }
    let rulesWarn = '';
    const loadingHtml = label => `<div class="msndb-loading"><span class="msn-pair"><span class="msn-buddy big"></span><span class="msn-buddy big blue"></span></span><p>${label}<span class="msn-dots"></span></p></div>`;

    function ensureDom() {
        win = $('msnDbWin');
        task = $('msnDbTask');
        if (!win) {
            win = document.createElement('div');
            win.id = 'msnDbWin';
            win.setAttribute('role', 'dialog');
            win.setAttribute('aria-label', 'MSN Dashboard');
            win.setAttribute('data-window', '');
            win.setAttribute('data-resize', 'free');
            win.hidden = true;
            win.innerHTML = `
                <div class="calendar-header">
                    <span>MSN Dashboard</span>
                    <button id="msnDbMin" class="win-btn" aria-label="Minimize dashboard" title="Minimize"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.600" aria-hidden="true"><path d="M1 10h8"/></svg></button>
                    <button id="msnDbX" class="win-btn" aria-label="Close dashboard" title="Close">&times;</button>
                </div>
                <div class="msndb-body">
                    <div class="msndb-stats">
                        <div class="msndb-stat"><b id="msndbUserCount">0</b><span id="msndbUserSub">Users</span></div>
                        <div class="msndb-stat"><b id="msndbGroupCount">0</b><span id="msndbGroupSub">Groups</span></div>
                        <div class="msndb-stat"><b id="msndbDmCount">0</b><span id="msndbDmSub">Direct chats</span></div>
                        <div class="msndb-stat"><b id="msndbMediaCount">0</b><span id="msndbMediaSub">Files &amp; memes</span></div>
                    </div>
                    <div class="msndb-bar" role="tablist">
                        <button type="button" class="msndb-tab" data-tab="users" role="tab" aria-selected="true">Users</button>
                        <button type="button" class="msndb-tab" data-tab="groups" role="tab" aria-selected="false">Groups</button>
                        <button type="button" class="msndb-tab" data-tab="dms" role="tab" aria-selected="false">Direct chats</button>
                        <button type="button" class="msndb-tab" data-tab="media" role="tab" aria-selected="false">Media &amp; files</button>
                        <input type="search" class="msndb-search" placeholder="Filter..." aria-label="Filter dashboard">
                        <button type="button" class="msndb-btn" id="msndbRefresh" title="Reload data">Refresh</button>
                    </div>
                    <div class="msndb-main">
                        <div class="msndb-pane" id="msndbPane"></div>
                        <div class="msndb-inspect" id="msndbInspect" hidden>
                            <div class="msndb-inspect-head">
                                <span id="msndbInspectTitle">Messages</span>
                                <div class="msndb-inspect-actions">
                                    <button type="button" id="msndbCopyJson" title="Copy raw JSON">JSON</button>
                                    <button type="button" id="msndbInspectX" aria-label="Close inspector">&times;</button>
                                </div>
                            </div>
                            <div class="msndb-msgs" id="msndbMsgs"></div>
                        </div>
                    </div>
                    <div class="msndb-status">
                        <span id="msndbStatusText">Ready.</span>
                        <span id="msndbRulesWarn" class="warn"></span>
                    </div>
                </div>`;
            document.body.appendChild(win);
        }
        if (!task) {
            const bar = document.querySelector('.taskbar');
            task = document.createElement('button');
            task.id = 'msnDbTask';
            task.className = 'task';
            task.type = 'button';
            task.hidden = true;
            task.setAttribute('aria-pressed', 'false');
            task.textContent = 'MSN DB';
            const before = bar?.querySelector('.credits');
            if (before) bar.insertBefore(task, before);
            else if (bar) bar.appendChild(task);
            else document.body.appendChild(task);
        }
        win.querySelector('#msnDbMin')?.addEventListener('click', () => minimize(true));
        win.querySelector('#msnDbX')?.addEventListener('click', () => show(false));
        task.addEventListener('click', () => minimize(!win.hidden));
        win.querySelectorAll('.msndb-tab').forEach(btn => btn.addEventListener('click', () => {
            activeTab = btn.dataset.tab;
            win.querySelectorAll('.msndb-tab').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
            render();
        }));
        win.querySelector('.msndb-search').addEventListener('input', e => {
            queryText = e.target.value.trim().toLowerCase();
            render();
        });
        win.querySelector('#msndbRefresh').addEventListener('click', () => start(true));
        win.querySelector('#msndbInspectX').addEventListener('click', () => { inspecting = null; win.querySelector('#msndbInspect').hidden = true; });
        win.querySelector('#msndbCopyJson').addEventListener('click', () => {
            if (!inspecting) return;
            const payload = inspecting.kind === 'user'
                ? { id: inspecting.id, user: users[inspecting.id] || null }
                : (inspecting.kind === 'group' || inspecting.kind === 'group-brief')
                    ? { id: inspecting.id, group: groups[inspecting.id] || null, messages: groupMsgs[inspecting.id] || [] }
                    : { id: inspecting.id, messages: dmMsgs[inspecting.id] || [] };
            navigator.clipboard?.writeText(JSON.stringify(payload, null, 2))
                .then(() => toast('Copied JSON to clipboard.'))
                .catch(() => toast('Could not copy JSON.'));
        });
    }

    const myUidNow = () => localStorage.getItem('loggedInUserId') || cloud?.auth?.currentUser?.uid || '';
    const userName = uid => users[uid]?.name || uid || 'Unknown';
    async function adminUpdateUser(uid, change, okMsg) {
        try {
            await cloud.setDoc(cloud.doc(cloud.db, 'msn_users', uid), change, { merge: true });
            toast(okMsg);
        } catch (err) {
            console.warn(err);
            toast(`Failed (${err.code || 'error'}). Publish the updated isAdmin() write rule.`);
        }
    }
    async function adminUpdateGroup(gid, change, okMsg) {
        try {
            await cloud.setDoc(cloud.doc(cloud.db, 'msn_groups', gid), change, { merge: true });
            toast(okMsg);
        } catch (err) {
            console.warn(err);
            toast(`Failed (${err.code || 'error'}). Publish the updated isAdmin() write rule.`);
        }
    }
    // In-window Dreamcore dialogs (no browser prompt/confirm popups)
    let modalEl = null;
    function ensureModal() {
        if (modalEl) return modalEl;
        modalEl = document.createElement('div');
        modalEl.className = 'msndb-modal-bg';
        modalEl.hidden = true;
        modalEl.innerHTML = `<form class="msndb-modal" role="dialog" aria-modal="true">
            <div class="msndb-modal-head"><span class="msndb-modal-title"></span><button type="button" class="msndb-modal-x" aria-label="Cancel">&times;</button></div>
            <div class="msndb-modal-body">
                <p class="msndb-modal-msg"></p>
                <input type="text" class="msndb-modal-input" hidden>
                <div class="msndb-modal-btns">
                    <button type="submit" class="msndb-btn msndb-modal-ok">OK</button>
                    <button type="button" class="msndb-btn msndb-modal-no">Cancel</button>
                </div>
            </div>
        </form>`;
        win.appendChild(modalEl);
        return modalEl;
    }
    function askDialog({ title, message, value = null, okText = 'OK', danger = false }) {
        return new Promise(resolve => {
            const bg = ensureModal();
            const form = bg.querySelector('form');
            const input = bg.querySelector('.msndb-modal-input');
            const okBtn = bg.querySelector('.msndb-modal-ok');
            bg.querySelector('.msndb-modal-title').textContent = title;
            bg.querySelector('.msndb-modal-msg').textContent = message;
            okBtn.textContent = okText;
            okBtn.style.color = danger ? '#8e0b12' : '';
            const isText = value !== null;
            input.hidden = !isText;
            input.value = isText ? value : '';
            bg.hidden = false;
            const done = res => {
                bg.hidden = true;
                form.onsubmit = null;
                bg.querySelector('.msndb-modal-no').onclick = null;
                bg.querySelector('.msndb-modal-x').onclick = null;
                bg.onclick = null;
                resolve(res);
            };
            form.onsubmit = e => { e.preventDefault(); done(isText ? input.value : true); };
            bg.querySelector('.msndb-modal-no').onclick = () => done(isText ? null : false);
            bg.querySelector('.msndb-modal-x').onclick = () => done(isText ? null : false);
            bg.onclick = e => { if (e.target === bg) done(isText ? null : false); };
            setTimeout(() => (isText ? input : okBtn).focus(), 0);
        });
    }
    const askText = (title, message, initial = '') => askDialog({ title, message, value: initial, okText: 'Save' });
    const askConfirm = (title, message, okText = 'Delete', danger = true) => askDialog({ title, message, value: null, okText, danger });
    async function adminDeleteDoc(ref, okMsg) {
        if (typeof cloud?.deleteDoc !== 'function') {
            return toast('Add deleteDoc to getCloud() in your Firebase file to permanently delete docs.');
        }
        try {
            await cloud.deleteDoc(ref);
            if (okMsg) toast(okMsg);
            return true;
        } catch (err) {
            console.warn(err);
            toast(`Delete failed (${err.code || 'error'}). Publish the full isAdmin() rule.`);
            return false;
        }
    }
    async function adminClearThread(kind, id) {
        const list = (kind === 'group' ? groupMsgs[id] : dmMsgs[id]) || [];
        if (!list.length) return toast('Thread is already empty.');
        if (typeof cloud?.deleteDoc !== 'function') {
            return toast('Add deleteDoc to getCloud() in your Firebase file to delete messages.');
        }
        if (!await askConfirm('Clear thread', `Permanently delete all ${list.length} loaded messages in this ${kind === 'group' ? 'group' : 'DM'}?`, 'Delete all')) return;
        let ok = 0;
        for (const m of list) {
            const ref = kind === 'group'
                ? cloud.doc(cloud.db, 'msn_groups', id, 'messages', m.id)
                : cloud.doc(cloud.db, 'msn_chats', id, 'messages', m.id);
            try { await cloud.deleteDoc(ref); ok++; } catch (e) { console.warn(e); }
        }
        toast(`Deleted ${ok}/${list.length} messages.`);
    }
    async function adminDeleteGroup(gid) {
        const g = groups[gid] || {};
        if (typeof cloud?.deleteDoc !== 'function') {
            return toast('Add deleteDoc to getCloud() in your Firebase file to delete groups.');
        }
        if (!await askConfirm('Delete group', `Permanently delete group "${g.name || gid}" and its messages?`, 'Delete group')) return;
        const msgs = groupMsgs[gid] || [];
        for (const m of msgs) {
            try { await cloud.deleteDoc(cloud.doc(cloud.db, 'msn_groups', gid, 'messages', m.id)); } catch (e) { console.warn(e); }
        }
        const done = await adminDeleteDoc(cloud.doc(cloud.db, 'msn_groups', gid), `Deleted group "${g.name || gid}".`);
        if (done) { inspecting = null; win.querySelector('#msndbInspect').hidden = true; }
    }
    function adminPickPic(onPick) {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file) return;
            try {
                const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement('canvas');
                c.width = c.height = 512;
                c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 512, 512);
                await onPick(c.toDataURL('image/jpeg', .85));
            } catch { toast("That picture couldn't be used."); }
        });
        input.click();
    }
    async function adminAnnounce(gid, text) {
        try {
            await cloud.addDoc(cloud.collection(cloud.db, 'msn_groups', gid, 'messages'), {
                from: myUidNow(), text, at: cloud.serverTimestamp(), system: true
            });
            toast('Announcement sent.');
        } catch (err) {
            console.warn(err);
            toast(`Failed (${err.code || 'error'}). Publish the full isAdmin() rule.`);
        }
    }
    const setStatus = txt => { const el = $('msndbStatusText'); if (el) el.textContent = txt; };
    const setWarn = txt => { rulesWarn = txt; const el = $('msndbRulesWarn'); if (el) el.textContent = txt; };

    function stopListeners() {
        unsubs.forEach(fn => { try { fn?.(); } catch { /* fine */ } });
        unsubs = [];
    }

    function watchGroupMessages(gid) {
        if (groupMsgs[gid]) return;
        groupMsgs[gid] = [];
        const q = cloud.query(cloud.collection(cloud.db, 'msn_groups', gid, 'messages'), cloud.orderBy('at'), cloud.limitToLast(200));
        const unsub = cloud.onSnapshot(q, snap => {
            groupMsgs[gid] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            groupMsgsLoaded[gid] = true;
            render();
        }, err => {
            groupMsgsLoaded[gid] = true;
            console.warn('Group msgs blocked:', gid, err);
            render();
        });
        unsubs.push(unsub);
    }

    function watchDmPair(a, b) {
        const key = [a, b].sort().join('_');
        if (dmMsgs[key]) return;
        dmMsgs[key] = [];
        const q = cloud.query(cloud.collection(cloud.db, 'msn_chats', key, 'messages'), cloud.orderBy('at'), cloud.limitToLast(200));
        const unsub = cloud.onSnapshot(q, snap => {
            dmMsgs[key] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            dmMsgsLoaded[key] = true;
            render();
        }, err => {
            dmMsgsLoaded[key] = true;
            if (err?.code === 'permission-denied') {
                setWarn('Some chats are restricted by Firestore rules (participant-only).');
            }
            render();
        });
        unsubs.push(unsub);
    }

    async function start(force = false) {
        if (!force && unsubs.length) return;
        stopListeners();
        users = {}; groups = {}; groupMsgs = {}; dmMsgs = {}; groupMsgsLoaded = {}; dmMsgsLoaded = {}; usersLoaded = false; groupsLoaded = false;
        setWarn('');
        setStatus('Connecting to Firebase...');
        render();
        cloud ??= await (typeof getCloud === 'function' ? getCloud() : null);
        if (!cloud) { setStatus('Could not connect to Firebase (getCloud unavailable).'); return; }
        await cloud.auth.authStateReady();
        if (!cloud.auth.currentUser) { setStatus('Sign in to the site first to load Messenger data.'); return; }
        const myUid = localStorage.getItem('loggedInUserId') || cloud.auth.currentUser.uid;
        setStatus('Loading users, groups, and chats...');

        // 1. All users
        unsubs.push(cloud.onSnapshot(cloud.collection(cloud.db, 'msn_users'), snap => {
            usersLoaded = true;
            users = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
            const ids = Object.keys(users);
            // Check DMs involving all users (rules allow reading ones you're in, or all if admin rule is enabled)
            for (let i = 0; i < ids.length; i++) {
                for (let j = i + 1; j < ids.length; j++) {
                    if (ids[i] === myUid || ids[j] === myUid) watchDmPair(ids[i], ids[j]);
                    else watchDmPair(ids[i], ids[j]);
                }
            }
            setStatus(`Loaded ${ids.length} users · ${Object.keys(groups).length} groups.`);
            render();
        }, err => {
            console.warn(err);
            setStatus(`Could not load msn_users (${err.code || 'error'}).`);
        }));

        // 2. All groups (falls back to member-only query if Firestore rules block full list)
        const loadGroupsFallback = () => {
            if (!cloud.where) return;
            setWarn('Showing your groups only (add admin allow read rule to view empty/other groups).');
            unsubs.push(cloud.onSnapshot(cloud.query(cloud.collection(cloud.db, 'msn_groups'), cloud.where('members', 'array-contains', myUid)), snap => {
                groupsLoaded = true;
                groups = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
                Object.keys(groups).forEach(watchGroupMessages);
                render();
            }, e => console.warn(e)));
        };
        unsubs.push(cloud.onSnapshot(cloud.collection(cloud.db, 'msn_groups'), snap => {
            groupsLoaded = true;
            groups = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
            Object.keys(groups).forEach(watchGroupMessages);
            setStatus(`Loaded ${Object.keys(users).length} users · ${Object.keys(groups).length} groups.`);
            render();
        }, err => {
            if (err?.code === 'permission-denied') loadGroupsFallback();
            else console.warn(err);
        }));
    }

    function collectMedia() {
        const items = [];
        for (const [gid, msgs] of Object.entries(groupMsgs)) {
            const gname = groups[gid]?.name || gid;
            for (const m of msgs) if (m.file?.data) items.push({ ...m.file, from: userName(m.from), where: `Group: ${gname}`, at: m.at, kind: 'group', chatId: gid, msgId: m.id });
        }
        for (const [cid, msgs] of Object.entries(dmMsgs)) {
            const [a, b] = cid.split('_');
            const label = `DM: ${userName(a)} & ${userName(b)}`;
            for (const m of msgs) if (m.file?.data) items.push({ ...m.file, from: userName(m.from), where: label, at: m.at, kind: 'dm', chatId: cid, msgId: m.id });
        }
        items.sort((x, y) => (y.at?.toMillis?.() || 0) - (x.at?.toMillis?.() || 0));
        return items;
    }

    function updateStats() {
        const uList = Object.values(users);
        const uOnline = uList.filter(u => !u.deleted && isOnline(u)).length;
        const uDel = uList.filter(u => u.deleted).length;
        $('msndbUserCount').textContent = String(uList.length);
        $('msndbUserSub').textContent = `${uOnline} online · ${uDel} deleted`;

        const gList = Object.values(groups);
        const gEmpty = gList.filter(g => !(g.members?.length)).length;
        $('msndbGroupCount').textContent = String(gList.length);
        $('msndbGroupSub').textContent = `${gList.length - gEmpty} active · ${gEmpty} empty`;

        const activeDms = Object.values(dmMsgs).filter(ms => ms.length > 0);
        const dmTotalMsgs = activeDms.reduce((s, ms) => s + ms.length, 0);
        $('msndbDmCount').textContent = String(activeDms.length);
        $('msndbDmSub').textContent = `${dmTotalMsgs} messages`;

        const media = collectMedia();
        const bytes = media.reduce((s, f) => s + (f.size || 0), 0);
        $('msndbMediaCount').textContent = String(media.length);
        $('msndbMediaSub').textContent = `${fmtSize(bytes)} total`;
    }

    function renderUsers(pane) {
        if (!usersLoaded) { pane.innerHTML = loadingHtml('Loading users'); return; }
        const rows = Object.entries(users)
            .filter(([id, u]) => !queryText || `${id} ${u.name || ''} ${u.note || ''} ${u.status || ''}`.toLowerCase().includes(queryText))
            .sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
        if (!rows.length) { pane.innerHTML = `<p class="msndb-empty">No matching users.</p>`; return; }
        const tbl = document.createElement('table');
        tbl.className = 'msndb-table';
        tbl.innerHTML = `<thead><tr><th>User</th><th>Status</th><th>Personal message</th><th>Last seen</th><th>User ID</th><th>Actions</th></tr></thead><tbody></tbody>`;
        const tb = tbl.querySelector('tbody');
        for (const [id, u] of rows) {
            const tr = document.createElement('tr');
            const st = u.deleted ? 'deleted' : (isOnline(u) ? (u.status || 'online') : 'offline');
            const cellUser = document.createElement('td');
            const wrap = Object.assign(document.createElement('div'), { className: 'msndb-cell-user' });
            const av = Object.assign(document.createElement('div'), { className: 'msndb-avatar', title: 'View profile brief' });
            if (u.pic) av.style.backgroundImage = `url("${u.pic}")`;
            else av.textContent = (u.name || '?')[0].toUpperCase();
            wrap.style.cursor = 'pointer';
            wrap.title = 'View profile brief';
            wrap.addEventListener('click', () => openInspector('user', id, `Profile: ${u.name || id}`));
            wrap.append(av, Object.assign(document.createElement('b'), { textContent: u.name || 'Unnamed' }));
            cellUser.append(wrap);

            const cellSt = document.createElement('td');
            cellSt.append(Object.assign(document.createElement('span'), { className: `msndb-badge ${st}`, textContent: st }));
            const cellNote = Object.assign(document.createElement('td'), { textContent: u.note || '—' });
            const cellSeen = Object.assign(document.createElement('td'), { textContent: fmtTime(u.seen) });
            const cellId = Object.assign(document.createElement('td'), { className: 'msndb-mono', textContent: id });
            const cellAct = document.createElement('td');
            cellAct.style.whiteSpace = 'nowrap';
            const toggleBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: u.deleted ? 'Restore' : 'Disable' });
            toggleBtn.addEventListener('click', () => {
                if (u.deleted) adminUpdateUser(id, { deleted: false, on: false }, `Restored ${u.name || id}.`);
                else adminUpdateUser(id, { deleted: true, on: false }, `Disabled ${u.name || id}.`);
            });
            const renBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Rename' });
            renBtn.style.marginLeft = '4px';
            renBtn.addEventListener('click', async () => {
                const next = (await askText('Rename user', `New name for ${u.name || id}:`, u.name || ''))?.trim().slice(0, 30);
                if (!next) return;
                adminUpdateUser(id, { name: next }, `Renamed to ${next}.`);
            });
            cellAct.append(toggleBtn, renBtn);
            tr.append(cellUser, cellSt, cellNote, cellSeen, cellId, cellAct);
            tb.append(tr);
        }
        pane.replaceChildren(tbl);
    }

    function renderGroups(pane) {
        if (!groupsLoaded) { pane.innerHTML = loadingHtml('Loading groups'); return; }
        const rows = Object.entries(groups)
            .filter(([id, g]) => {
                if (!queryText) return true;
                const names = (g.members || []).map(userName).join(' ');
                return `${id} ${g.name || ''} ${names}`.toLowerCase().includes(queryText);
            })
            .sort((a, b) => (b[1].at?.toMillis?.() || 0) - (a[1].at?.toMillis?.() || 0));
        if (!rows.length) { pane.innerHTML = `<p class="msndb-empty">No matching groups.</p>`; return; }
        const tbl = document.createElement('table');
        tbl.className = 'msndb-table';
        tbl.innerHTML = `<thead><tr><th>Group</th><th>State</th><th>Members</th><th>Msgs</th><th>Created</th><th></th></tr></thead><tbody></tbody>`;
        const tb = tbl.querySelector('tbody');
        for (const [id, g] of rows) {
            const tr = document.createElement('tr');
            const mCount = g.members?.length || 0;
            const msgs = groupMsgs[id] || [];
            const cellG = document.createElement('td');
            const wrap = Object.assign(document.createElement('div'), { className: 'msndb-cell-user' });
            const av = Object.assign(document.createElement('div'), { className: 'msndb-avatar', title: 'View group brief' });
            if (g.pic) av.style.backgroundImage = `url("${g.pic}")`;
            else av.textContent = (g.name || 'G')[0].toUpperCase();
            wrap.style.cursor = 'pointer';
            wrap.title = 'View group brief';
            wrap.addEventListener('click', () => openInspector('group-brief', id, `Group: ${g.name || id}`));
            wrap.append(av, Object.assign(document.createElement('b'), { textContent: g.name || 'Unnamed' }));
            cellG.append(wrap);

            const cellSt = document.createElement('td');
            cellSt.append(Object.assign(document.createElement('span'), { className: `msndb-badge ${mCount ? 'active' : 'empty'}`, textContent: mCount ? 'active' : 'empty' }));

            const mNames = mCount ? g.members.map(userName).join(', ') : 'None (empty)';
            const cellM = Object.assign(document.createElement('td'), { textContent: `${mCount}: ${mNames}` });
            const cellCnt = Object.assign(document.createElement('td'), { textContent: String(msgs.length) });
            const cellAt = Object.assign(document.createElement('td'), { textContent: fmtTime(g.at) });
            const cellAct = document.createElement('td');
            cellAct.style.whiteSpace = 'nowrap';
            const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'View' });
            btn.addEventListener('click', () => openInspector('group', id, `Group: ${g.name || id}`));
            const myId = myUidNow();
            const members = Array.isArray(g.members) ? g.members : [];
            const inGroup = myId && members.includes(myId);
            if (!inGroup && myId) {
                const retBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: mCount ? 'Add me' : 'Retrieve' });
                retBtn.style.marginLeft = '4px';
                retBtn.title = mCount ? 'Add your account back to this group' : 'Retrieve this empty group (adds you as owner)';
                retBtn.addEventListener('click', () => {
                    const nextMembers = [...new Set([...members, myId])];
                    const change = (!mCount || !g.owner) ? { members: nextMembers, owner: myId } : { members: nextMembers };
                    adminUpdateGroup(id, change, `${mCount ? 'Added you to' : 'Retrieved'} ${g.name || id}.`);
                });
                cellAct.append(btn, retBtn);
            } else {
                cellAct.append(btn);
            }
            const addBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: '+ User' });
            addBtn.style.marginLeft = '4px';
            addBtn.title = 'Add a user back to this group by name or UID';
            addBtn.addEventListener('click', async () => {
                const q = (await askText('Add user', `Enter user name or UID to add to "${g.name || id}":`, ''))?.trim();
                if (!q) return;
                const found = users[q] ? q : Object.keys(users).find(uid => (users[uid]?.name || '').toLowerCase() === q.toLowerCase());
                if (!found) return toast(`No user found matching "${q}".`);
                const nextMembers = [...new Set([...members, found])];
                const change = (!mCount || !g.owner) ? { members: nextMembers, owner: found } : { members: nextMembers };
                adminUpdateGroup(id, change, `Added ${userName(found)} to ${g.name || id}.`);
            });
            const gRenBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Rename' });
            gRenBtn.style.marginLeft = '4px';
            gRenBtn.addEventListener('click', async () => {
                const next = (await askText('Rename group', `New name for "${g.name || id}":`, g.name || ''))?.trim().slice(0, 30);
                if (!next) return;
                adminUpdateGroup(id, { name: next }, `Renamed group to ${next}.`);
            });
            cellAct.append(addBtn, gRenBtn);
            tr.append(cellG, cellSt, cellM, cellCnt, cellAt, cellAct);
            tb.append(tr);
        }
        pane.replaceChildren(tbl);
    }

    function renderDms(pane) {
        const dmKeys = Object.keys(dmMsgs);
        if (!usersLoaded || (dmKeys.length > 0 && dmKeys.some(k => !dmMsgsLoaded[k]))) { pane.innerHTML = loadingHtml('Loading direct chats'); return; }
        const rows = Object.entries(dmMsgs)
            .filter(([, ms]) => ms.length > 0)
            .map(([id, ms]) => {
                const [a, b] = id.split('_');
                const last = ms[ms.length - 1];
                return { id, a, b, label: `${userName(a)} & ${userName(b)}`, count: ms.length, files: ms.filter(m => m.file?.data).length, last };
            })
            .filter(r => !queryText || `${r.id} ${r.label} ${r.last?.text || ''}`.toLowerCase().includes(queryText))
            .sort((x, y) => (y.last?.at?.toMillis?.() || 0) - (x.last?.at?.toMillis?.() || 0));
        if (!rows.length) { pane.innerHTML = `<p class="msndb-empty">No direct messages found yet.</p>`; return; }
        const tbl = document.createElement('table');
        tbl.className = 'msndb-table';
        tbl.innerHTML = `<thead><tr><th>Conversation</th><th>Msgs</th><th>Files</th><th>Last message</th><th>Updated</th><th></th></tr></thead><tbody></tbody>`;
        const tb = tbl.querySelector('tbody');
        for (const r of rows) {
            const tr = document.createElement('tr');
            const preview = r.last?.nudge ? '(nudge)' : (r.last?.text || (r.last?.file ? `[${r.last.file.name || 'file'}]` : '—'));
            const cellAct = document.createElement('td');
            const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'View' });
            btn.addEventListener('click', () => openInspector('dm', r.id, `DM: ${r.label}`));
            cellAct.append(btn);
            tr.append(
                Object.assign(document.createElement('td'), { textContent: r.label }),
                Object.assign(document.createElement('td'), { textContent: String(r.count) }),
                Object.assign(document.createElement('td'), { textContent: String(r.files) }),
                Object.assign(document.createElement('td'), { textContent: preview.slice(0, 60) }),
                Object.assign(document.createElement('td'), { textContent: fmtTime(r.last?.at) }),
                cellAct
            );
            tb.append(tr);
        }
        pane.replaceChildren(tbl);
    }

    function renderMedia(pane) {
        const pending = !usersLoaded || !groupsLoaded || Object.keys(groupMsgs).some(k => !groupMsgsLoaded[k]) || Object.keys(dmMsgs).some(k => !dmMsgsLoaded[k]);
        const items = collectMedia().filter(f => !queryText || `${f.name || ''} ${f.from} ${f.where}`.toLowerCase().includes(queryText));
        if (!items.length) { pane.innerHTML = pending ? loadingHtml('Loading media & files') : `<p class="msndb-empty">No shared images or files yet.</p>`; return; }
        const grid = document.createElement('div');
        grid.className = 'msndb-media';
        for (const f of items) {
            const card = document.createElement('div');
            card.className = 'msndb-card';
            if (f.type?.startsWith('image/')) {
                const img = Object.assign(document.createElement('img'), { className: 'msndb-card-thumb', src: f.data, alt: f.name || 'Image', title: 'Click to open full size' });
                img.addEventListener('click', () => openDataUrl(f.data));
                card.append(img);
            } else {
                const box = Object.assign(document.createElement('div'), { className: 'msndb-card-file', textContent: `📎 ${f.name || 'file'}`, title: 'Click to download' });
                box.addEventListener('click', () => downloadDataUrl(f.data, f.name));
                card.append(box);
            }
            const delBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Delete', style: 'color:#8e0b12;' });
            delBtn.addEventListener('click', async () => {
                if (!await askConfirm('Delete media', `Delete message containing "${f.name || 'file'}"?`, 'Delete')) return;
                const ref = f.kind === 'group'
                    ? cloud.doc(cloud.db, 'msn_groups', f.chatId, 'messages', f.msgId)
                    : cloud.doc(cloud.db, 'msn_chats', f.chatId, 'messages', f.msgId);
                adminDeleteDoc(ref, 'Deleted media message.');
            });
            card.append(
                Object.assign(document.createElement('b'), { textContent: f.name || 'file' }),
                Object.assign(document.createElement('small'), { textContent: `${f.from} · ${fmtSize(f.size)}` }),
                Object.assign(document.createElement('small'), { textContent: f.where }),
                delBtn
            );
            grid.append(card);
        }
        pane.replaceChildren(grid);
    }

    function openInspector(kind, id, title) {
        inspecting = { kind, id, title };
        win.querySelector('#msndbInspect').hidden = false;
        win.querySelector('#msndbInspectTitle').textContent = title;
        renderInspector();
    }

    function renderInspector() {
        if (!inspecting) return;
        const box = $('msndbMsgs');
        if (inspecting.kind === 'user') {
            const id = inspecting.id, u = users[id] || {};
            const st = u.deleted ? 'deleted' : (isOnline(u) ? (u.status || 'online') : 'offline');
            const head = Object.assign(document.createElement('div'), { style: 'display:flex;align-items:center;gap:12px;padding:6px;' });
            const av = Object.assign(document.createElement('div'), { className: 'msndb-avatar', style: 'width:76px;height:76px;font-size:32px;' });
            if (u.pic) { av.style.backgroundImage = `url("${u.pic}")`; av.title = 'Open full picture in a new tab'; av.addEventListener('click', () => openDataUrl(u.pic)); }
            else { av.textContent = (u.name || '?')[0].toUpperCase(); av.style.cursor = 'default'; }
            const meta = Object.assign(document.createElement('div'), { style: 'min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;' });
            meta.append(
                Object.assign(document.createElement('b'), { textContent: u.name || 'Unnamed', style: 'font-size:15px;' }),
                Object.assign(document.createElement('span'), { className: `msndb-badge ${st}`, textContent: st, style: 'align-self:flex-start;' }),
                Object.assign(document.createElement('small'), { textContent: `Last seen: ${fmtTime(u.seen)}` })
            );
            head.append(av, meta);
            const noteBox = Object.assign(document.createElement('div'), { style: 'padding:6px 8px;background:#fff;box-shadow:var(--down);' });
            noteBox.append(
                Object.assign(document.createElement('small'), { textContent: 'Personal message', style: 'color:#0b1f8f;font-weight:700;display:block;margin-bottom:2px;' }),
                Object.assign(document.createElement('p'), { textContent: u.note || 'No personal message.', style: u.note ? 'white-space:pre-wrap;overflow-wrap:anywhere;' : 'font-style:italic;color:var(--ink-soft);' })
            );
            const idBox = Object.assign(document.createElement('div'), { style: 'padding:4px 8px;font-size:11px;' });
            idBox.append(Object.assign(document.createElement('small'), { textContent: 'UID: ', style: 'font-weight:700;' }), Object.assign(document.createElement('span'), { className: 'msndb-mono', textContent: id }));
            const ctrl = Object.assign(document.createElement('div'), { style: 'display:flex;flex-wrap:wrap;gap:4px;padding:4px 6px;' });
            const stSel = Object.assign(document.createElement('select'), { className: 'msndb-btn', 'aria-label': 'Set status' });
            for (const s of ['online', 'away', 'busy', 'offline']) stSel.append(new Option(s, s));
            stSel.value = u.status || 'online';
            stSel.addEventListener('change', () => adminUpdateUser(id, { status: stSel.value, on: stSel.value !== 'offline' }, `Set ${u.name || id} to ${stSel.value}.`));
            const editName = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Rename' });
            editName.addEventListener('click', async () => {
                const next = (await askText('Rename user', `New name for ${u.name || id}:`, u.name || ''))?.trim().slice(0, 30);
                if (next) adminUpdateUser(id, { name: next }, `Renamed to ${next}.`);
            });
            const editNote = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Edit bio' });
            editNote.addEventListener('click', async () => {
                const next = await askText('Edit personal message', `Personal message for ${u.name || id}:`, u.note || '');
                if (next !== null) adminUpdateUser(id, { note: next.trim().slice(0, 60) }, 'Updated personal message.');
            });
            const picBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Change pfp' });
            picBtn.addEventListener('click', () => adminPickPic(pic => adminUpdateUser(id, { pic }, 'Updated user picture.')));
            const noPicBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Remove pfp', hidden: !u.pic });
            noPicBtn.addEventListener('click', () => adminUpdateUser(id, { pic: '' }, 'Removed user picture.'));
            const disBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: u.deleted ? 'Restore' : 'Disable' });
            disBtn.addEventListener('click', () => adminUpdateUser(id, { deleted: !u.deleted, on: false }, `${u.deleted ? 'Restored' : 'Disabled'} ${u.name || id}.`));
            const delUser = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Delete', style: 'color:#8e0b12;' });
            delUser.addEventListener('click', async () => {
                if (!await askConfirm('Delete user', `Permanently delete user doc "${u.name || id}"?`, 'Delete')) return;
                const done = await adminDeleteDoc(cloud.doc(cloud.db, 'msn_users', id), `Deleted ${u.name || id}.`);
                if (done) { inspecting = null; win.querySelector('#msndbInspect').hidden = true; }
            });
            ctrl.append(stSel, editName, editNote, picBtn, noPicBtn, disBtn, delUser);
            box.replaceChildren(head, noteBox, idBox, ctrl);
            return;
        }
        if (inspecting.kind === 'group-brief') {
            const id = inspecting.id, g = groups[id] || {};
            const members = Array.isArray(g.members) ? g.members : [];
            const head = Object.assign(document.createElement('div'), { style: 'display:flex;align-items:center;gap:12px;padding:6px;' });
            const av = Object.assign(document.createElement('div'), { className: 'msndb-avatar', style: 'width:76px;height:76px;font-size:32px;' });
            if (g.pic) { av.style.backgroundImage = `url("${g.pic}")`; av.title = 'Open full picture in a new tab'; av.addEventListener('click', () => openDataUrl(g.pic)); }
            else { av.textContent = (g.name || 'G')[0].toUpperCase(); av.style.cursor = 'default'; }
            const meta = Object.assign(document.createElement('div'), { style: 'min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;' });
            meta.append(
                Object.assign(document.createElement('b'), { textContent: g.name || 'Unnamed', style: 'font-size:15px;' }),
                Object.assign(document.createElement('span'), { className: `msndb-badge ${members.length ? 'active' : 'empty'}`, textContent: members.length ? `${members.length} members` : 'empty', style: 'align-self:flex-start;' }),
                Object.assign(document.createElement('small'), { textContent: `Created: ${fmtTime(g.at)}` })
            );
            head.append(av, meta);
            const mTitle = Object.assign(document.createElement('small'), { textContent: 'Members', style: 'color:#0b1f8f;font-weight:700;padding:0 6px;' });
            const mList = Object.assign(document.createElement('div'), { style: 'display:flex;flex-direction:column;gap:2px;padding:4px;background:#fff;box-shadow:var(--down);' });
            if (!members.length) {
                mList.append(Object.assign(document.createElement('p'), { className: 'msndb-empty', textContent: 'No members (empty group).' }));
            } else {
                for (const mid of members) {
                    const u = users[mid] || {};
                    const row = Object.assign(document.createElement('div'), { style: 'display:flex;align-items:center;gap:4px;width:100%;' });
                    const openBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', style: 'flex:1;min-width:0;display:flex;align-items:center;gap:6px;text-align:left;' });
                    const mav = Object.assign(document.createElement('div'), { className: 'msndb-avatar', style: 'width:22px;height:22px;font-size:11px;' });
                    if (u.pic) mav.style.backgroundImage = `url("${u.pic}")`; else mav.textContent = (u.name || '?')[0].toUpperCase();
                    openBtn.append(mav, Object.assign(document.createElement('span'), { textContent: `${u.name || mid}${mid === g.owner ? ' (owner)' : ''}`, style: 'overflow:hidden;white-space:nowrap;text-overflow:ellipsis;' }));
                    openBtn.addEventListener('click', () => openInspector('user', mid, `Profile: ${u.name || mid}`));
                    row.append(openBtn);
                    if (mid !== g.owner) {
                        const ownBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Owner', title: 'Make owner' });
                        ownBtn.addEventListener('click', () => adminUpdateGroup(id, { owner: mid }, `${u.name || mid} is now owner.`));
                        row.append(ownBtn);
                    }
                    const kickBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: '×', title: 'Remove from group', style: 'color:#8e0b12;' });
                    kickBtn.addEventListener('click', () => {
                        const next = members.filter(x => x !== mid);
                        const chg = mid === g.owner ? { members: next, owner: next[0] || '' } : { members: next };
                        adminUpdateGroup(id, chg, `Removed ${u.name || mid}.`);
                    });
                    row.append(kickBtn);
                    mList.append(row);
                }
            }
            const gCtrl = Object.assign(document.createElement('div'), { style: 'display:flex;flex-wrap:wrap;gap:4px;' });
            const viewMsgs = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: `View msgs (${(groupMsgs[id] || []).length})` });
            viewMsgs.addEventListener('click', () => openInspector('group', id, `Group: ${g.name || id}`));
            const gPic = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Change pfp' });
            gPic.addEventListener('click', () => adminPickPic(pic => adminUpdateGroup(id, { pic }, 'Updated group picture.')));
            const gNoPic = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Remove pfp', hidden: !g.pic });
            gNoPic.addEventListener('click', () => adminUpdateGroup(id, { pic: '' }, 'Removed group picture.'));
            const gAnn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Announce' });
            gAnn.addEventListener('click', async () => {
                const msg = (await askText('Announce', `Send system announcement to "${g.name || id}":`, ''))?.trim();
                if (msg) adminAnnounce(id, msg);
            });
            const gWipe = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Clear msgs', style: 'color:#8e0b12;' });
            gWipe.addEventListener('click', () => adminClearThread('group', id));
            const gDel = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Delete group', style: 'color:#8e0b12;' });
            gDel.addEventListener('click', () => adminDeleteGroup(id));
            gCtrl.append(viewMsgs, gPic, gNoPic, gAnn, gWipe, gDel);
            box.replaceChildren(head, mTitle, mList, gCtrl);
            return;
        }
        const isReady = inspecting.kind === 'group' ? !!groupMsgsLoaded[inspecting.id] : !!dmMsgsLoaded[inspecting.id];
        const list = (inspecting.kind === 'group' ? groupMsgs[inspecting.id] : dmMsgs[inspecting.id]) || [];
        if (!isReady) { box.innerHTML = loadingHtml('Loading messages'); return; }
        if (!list.length) { box.innerHTML = `<p class="msndb-empty">No messages in this thread.</p>`; return; }
        const bar = Object.assign(document.createElement('div'), { style: 'display:flex;gap:4px;padding-bottom:4px;border-bottom:1px solid #d0ccc2;' });
        if (inspecting.kind === 'group') {
            const ann = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Announce' });
            ann.addEventListener('click', async () => {
                const t = (await askText('Announce', 'System announcement:', ''))?.trim();
                if (t) adminAnnounce(inspecting.id, t);
            });
            bar.append(ann);
        }
        const clr = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: 'Clear thread', style: 'color:#8e0b12;margin-left:auto;' });
        clr.addEventListener('click', () => adminClearThread(inspecting.kind, inspecting.id));
        bar.append(clr);
        box.replaceChildren(bar, ...list.map(m => {
            const div = document.createElement('div');
            if (m.system || m.nudge) {
                div.className = 'msndb-msg sys';
                div.textContent = m.system ? (m.text || '') : `${userName(m.from)} sent a nudge.`;
                return div;
            }
            div.className = 'msndb-msg';
            const meta = Object.assign(document.createElement('div'), { className: 'msndb-msg-meta' });
            const right = Object.assign(document.createElement('span'), { style: 'display:inline-flex;align-items:center;gap:4px;' });
            const delMsg = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', title: 'Delete message', style: 'border:0;background:none;color:#8e0b12;font-weight:700;padding:0 2px;cursor:pointer;' });
            delMsg.addEventListener('click', async () => {
                if (!await askConfirm('Delete message', 'Delete this message?', 'Delete')) return;
                const ref = inspecting.kind === 'group'
                    ? cloud.doc(cloud.db, 'msn_groups', inspecting.id, 'messages', m.id)
                    : cloud.doc(cloud.db, 'msn_chats', inspecting.id, 'messages', m.id);
                adminDeleteDoc(ref, 'Deleted message.');
            });
            right.append(Object.assign(document.createElement('span'), { textContent: fmtTime(m.at) }), delMsg);
            meta.append(Object.assign(document.createElement('b'), { textContent: userName(m.from) }), right);
            div.append(meta);
            if (m.text) div.append(Object.assign(document.createElement('div'), { className: 'msndb-msg-text', textContent: m.text }));
            if (m.file?.data) {
                if (m.file.type?.startsWith('image/')) {
                    const img = Object.assign(document.createElement('img'), { src: m.file.data, alt: m.file.name || 'Image' });
                    img.addEventListener('click', () => openDataUrl(m.file.data));
                    div.append(img);
                } else {
                    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'msndb-btn', textContent: `📎 ${m.file.name || 'file'} (${fmtSize(m.file.size)})` });
                    btn.addEventListener('click', () => downloadDataUrl(m.file.data, m.file.name));
                    div.append(btn);
                }
            }
            return div;
        }));
        box.scrollTop = box.scrollHeight;
    }

    function render() {
        if (!win) return;
        updateStats();
        const pane = $('msndbPane');
        if (activeTab === 'users') renderUsers(pane);
        else if (activeTab === 'groups') renderGroups(pane);
        else if (activeTab === 'dms') renderDms(pane);
        else if (activeTab === 'media') renderMedia(pane);
        if (inspecting) renderInspector();
    }

    function minimize(min) {
        win.hidden = min;
        task.setAttribute('aria-pressed', String(!min));
        if (!min) { win.style.setProperty('--z', 1); toFront(win); }
    }

    function show(open) {
        if (!open) {
            win.hidden = task.hidden = true;
            stopListeners();
            return;
        }
        task.hidden = false;
        minimize(false);
        start();
    }

    async function tryOpenAdmin() {
        if (root.dataset.theme !== 'dream') return;
        cloud ??= await (typeof getCloud === 'function' ? getCloud() : null);
        if (!cloud) return;
        await cloud.auth.authStateReady();
        const uid = cloud.auth.currentUser?.uid || '';
        if (!ADMIN_UIDS.includes(uid)) return; // completely invisible to non-admins
        if (!win) {
            ensureDom();
            document.addEventListener('keydown', e => {
                if (e.key !== 'Escape' || !win || win.hidden) return;
                if (modalEl && !modalEl.hidden) { modalEl.querySelector('.msndb-modal-no')?.click(); return; }
                show(false);
            });
            new MutationObserver(() => { if (root.dataset.theme !== 'dream' && task && !task.hidden) show(false); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        }
        show(true);
    }

    sequences.admin = () => { tryOpenAdmin(); };

    return { show, minimize, refresh: () => start(true) };
})();