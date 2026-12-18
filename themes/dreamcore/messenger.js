// ------------------------------------------------------------------
// Messenger (Dreamcore): chat with coworkers who use the counter, like the old instant messengers.
// Type "msn" to open your contact list (it then sits in the taskbar). Double-click someone to talk.
// Everyone signed in to the counter who opened Messenger once shows up as a contact.
// Stored in Firebase: msn_users/{your id} (name, status, personal message) and
// msn_chats/{both ids}/messages. Firestore needs rules that allow both (see the top of messenger.css).
// ------------------------------------------------------------------
const messenger = (() => {
    const STATUS = { online: 'Online', busy: 'Busy (no notifications)', away: 'Away', offline: 'Appear offline' };
    const SMILES = [[':)', '🙂'], [':D', '😄'], [';)', '😉'], [':(', '🙁'], [':P', '😛'], [':O', '😮'], ['<3', '❤️'], [':3', ''], ['>_<', ''], ['T_T', ''], ['^_^', ''], ['o_O', ''], ['(y)', '👍']];
    const me = () => localStorage.getItem('loggedInUserId');
    const chatId = other => [me(), other].sort().join('_');
    const esc = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const smiles = text => esc(text);                       // text emoticons stay as you typed them
    // A display picture: theirs if they set one, otherwise the first letter of their name
    function paintPic(el, person) {
        el.textContent = person?.pic ? '' : (person?.name || '?')[0].toUpperCase();
        el.style.backgroundImage = person?.pic ? `url("${person.pic}")` : '';
    }
    // Your picture is cut to a square and made small (96px), so it's quick for everyone to load
    async function pickPic() {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file) return;
            try {
                const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement('canvas');
                c.width = c.height = 96;
                c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 96, 96);
                saveMe({ pic: c.toDataURL('image/jpeg', .85) });
            } catch { toast("That picture couldn't be used"); }
        });
        input.click();
    }
    const lastRead = () => { try { return JSON.parse(localStorage.getItem('msn_read')) || {}; } catch { return {}; } };
    const markRead = (id, at) => localStorage.setItem('msn_read', JSON.stringify({ ...lastRead(), [id]: at }));

    let cloud = null, people = {}, mine = null, stopPeople = null, stopLast = {}, chats = {}, beat = null, started = false;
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
                <button type="button" class="msn-pic msn-mypic" title="Change your picture" aria-label="Change your picture"></button>
                <div><button type="button" class="msn-myname" aria-haspopup="menu"></button><input class="msn-note" maxlength="60" placeholder="<Type a personal message>" aria-label="Personal message"></div>
            </div>
            <div class="msn-menu" data-menu hidden></div>
            <input class="msn-find" placeholder="Find a contact..." aria-label="Find a contact">
            <div class="msn-people"></div>
            <div class="msn-foot"><button type="button" class="msn-link msn-sound"></button></div>`;
        const menu = body.querySelector('.msn-menu');
        menu.replaceChildren(...[...Object.entries(STATUS).map(([id, name]) => {
            const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
            b.prepend(Object.assign(document.createElement('i'), { className: `msn-dot ${id}` }));
            b.addEventListener('click', () => { menu.hidden = true; saveMe({ status: id }); });
            return b;
        }), Object.assign(document.createElement('button'), { type: 'button', textContent: 'Change my name...', className: 'msn-rename' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Change my picture...', className: 'msn-picbtn' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remove my picture', className: 'msn-nopic' }),
            Object.assign(document.createElement('button'), { type: 'button', textContent: 'Delete my msn account...', className: 'msn-delete' })]);
        // Only marked as deleted in the cloud (msn_users/{id}.deleted), nothing is erased
        menu.querySelector('.msn-delete').addEventListener('click', () => { menu.hidden = true; drawAskDelete(); });
        menu.querySelector('.msn-picbtn').addEventListener('click', () => { menu.hidden = true; pickPic(); });
        menu.querySelector('.msn-nopic').addEventListener('click', () => { menu.hidden = true; saveMe({ pic: '' }); });
        menu.querySelector('.msn-rename').addEventListener('click', () => { menu.hidden = true; drawRename(); });
        body.querySelector('.msn-myname').addEventListener('click', () => { menu.hidden = !menu.hidden; });
        body.querySelector('.msn-mypic').addEventListener('click', pickPic);
        const note = body.querySelector('.msn-note');
        note.addEventListener('change', () => saveMe({ note: note.value.trim() }));
        note.addEventListener('keydown', e => { if (e.key === 'Enter') note.blur(); });
        body.querySelector('.msn-find').addEventListener('input', drawPeople);
        const soundBtn = body.querySelector('.msn-sound');
        const soundLabel = () => { soundBtn.textContent = `Sounds: ${localStorage.getItem('msn_sound') === '0' ? 'off' : 'on'}`; };
        soundBtn.addEventListener('click', () => { localStorage.setItem('msn_sound', localStorage.getItem('msn_sound') === '0' ? '1' : '0'); soundLabel(); });
        soundLabel();
        drawMe();
        drawPeople();
    }
    function drawMe() {
        const name = list.querySelector('.msn-myname'), note = list.querySelector('.msn-note');
        if (!name || !mine) return;
        name.textContent = `${mine.name} (${(STATUS[mine.status] || 'Online').replace(' (no notifications)', '')}) ▾`;
        name.dataset.status = mine.status;
        if (document.activeElement !== note) note.value = mine.note || '';
        paintPic(list.querySelector('.msn-pic'), mine);
        const nopic = list.querySelector('.msn-nopic');
        if (nopic) nopic.hidden = !mine.pic;
    }
    const online = p => p && p.on !== false && p.status !== 'offline' && Date.now() - (p.seen?.toMillis?.() || 0) < 150000;
    const paintDot = (win, p) => { win.querySelector('.msn-to .msn-dot').className = `msn-dot ${online(p) ? p.status : 'offline'}`; };
    const folded = () => { try { return JSON.parse(localStorage.getItem('msn_folded')) || []; } catch { return []; } };
    function drawPeople() {
        const box = list.querySelector('.msn-people');
        if (!box) return;
        const find = (list.querySelector('.msn-find')?.value || '').toLowerCase();
        const all = Object.entries(people).filter(([id, p]) => id !== me() && !p.deleted && p.name?.toLowerCase().includes(find)).sort((a, b) => a[1].name.localeCompare(b[1].name));
        const loud = all.filter(([id]) => !isMuted(id));
        const groups = [['Online', loud.filter(([, p]) => online(p))], ['Offline', loud.filter(([, p]) => !online(p))], ['Muted', all.filter(([id]) => isMuted(id))]].filter(([title, g]) => title !== 'Muted' || g.length);
        box.replaceChildren(...groups.flatMap(([title, group]) => {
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
                const status = online(p) ? p.status : 'offline';
                row.innerHTML = `<span class="msn-face"><span class="msn-pic small"></span><i class="msn-dot ${status}"></i></span><b></b><small></small>`;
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
        if (!all.length) box.append(Object.assign(document.createElement('p'), { className: 'msn-empty', textContent: find ? 'No one by that name.' : 'No one else yet. When coworkers open Messenger, they show up here.' }));
    }

    async function saveMe(change) {
        mine = { ...mine, ...change };
        drawMe();
        try { await cloud.setDoc(cloud.doc(cloud.db, 'msn_users', me()), { ...change, seen: cloud.serverTimestamp() }, { merge: true }); }
        catch (error) { console.warn('Messenger could not save: ', error); toast("Messenger couldn't save. Check the Firebase rules"); }
    }

    // ---- talking
    function openChat(id, focus = true) {
        const p = people[id] || { name: 'Someone' };
        let chat = chats[id];
        if (chat) { front(chat.win); markSeen(id); if (focus) chat.win.querySelector('textarea').focus(); markSeen(id); return chat; }
        const n = Object.keys(chats).length;
        const win = makeWindow(`msnChat-${id.replace(/\W/g, '')}`, 'msn-chat', `${p.name} - Conversation`, { x: snap(Math.max(20, innerWidth / 2 - 220)) + n * 20, y: 60 + n * 20 });
        if (!focus) toFront(win); else front(win);
        win.querySelector('.msn-body').innerHTML = `
            <div class="msn-to"><span>To: <b></b> <small></small></span><span class="msn-face"><span class="msn-pic small them"></span><i class="msn-dot"></i></span></div>
            <div class="msn-talk"><div class="msn-lines" aria-live="polite"></div></div>
            <div class="msn-tools"><button type="button" class="msn-tool msn-smile" title="Emoticons" aria-haspopup="menu">:)</button><button type="button" class="msn-tool msn-nudge" title="Send a nudge">Nudge</button><button type="button" class="msn-tool msn-mute"></button></div>
            <div class="msn-faces" data-menu hidden></div>
            <div class="msn-write"><textarea maxlength="1000" aria-label="Message"></textarea><button type="button" class="msn-btn msn-send">Send</button></div>
            <div class="msn-status"></div>`;
        const lines = win.querySelector('.msn-lines'), text = win.querySelector('textarea');
        win.querySelector('.msn-to b').textContent = p.name;
        paintPic(win.querySelector('.msn-pic.them'), p);
        paintDot(win, p);
        const send = async (extra = {}) => {
            const words = text.value.trim();
            if (!words && !extra.nudge) return;
            text.value = '';
            try { await cloud.addDoc(cloud.collection(cloud.db, 'msn_chats', chatId(id), 'messages'), { from: me(), to: id, text: words, at: cloud.serverTimestamp(), ...extra }); }
            catch (error) { console.warn('Not sent: ', error); text.value ||= words; status(win, "Your message couldn't be sent."); }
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
        win.querySelector('.msn-mute').addEventListener('click', () => mute(id, !isMuted(id)));
        const faces = win.querySelector('.msn-faces');
        faces.replaceChildren(...SMILES.map(([code, face]) => {
            const b = Object.assign(document.createElement('button'), { type: 'button', textContent: code, title: code });
            b.addEventListener('click', () => { text.value += `${text.value && !text.value.endsWith(' ') ? ' ' : ''}${code} `; faces.hidden = true; text.focus(); });
            return b;
        }));
        win.querySelector('.msn-smile').addEventListener('click', () => { faces.hidden = !faces.hidden; });
        chat = chats[id] = { win, lines, first: true, stop: null };
        const q = cloud.query(cloud.collection(cloud.db, 'msn_chats', chatId(id), 'messages'), cloud.orderBy('at'), cloud.limitToLast(60));
        chat.stop = cloud.onSnapshot(q, snap => {
            const fresh = chat.first ? [] : snap.docChanges().filter(c => c.type === 'added').map(c => c.doc.data());
            lines.replaceChildren(...snap.docs.flatMap((d, i) => {
                const m = d.data(), prev = snap.docs[i - 1]?.data();
                const who = m.from === me() ? (mine?.name || 'Me') : (people[m.from]?.name || p.name);
                if (m.nudge) return [Object.assign(document.createElement('p'), { className: 'msn-nudged', textContent: m.from === me() ? 'You have sent a nudge.' : `${who} has sent you a nudge.` })];
                const out = [];
                if (!prev || prev.from !== m.from || prev.nudge) out.push(Object.assign(document.createElement('p'), { className: 'msn-says', textContent: `${who} says:` }));
                const line = Object.assign(document.createElement('p'), { className: 'msn-line' });
                line.innerHTML = smiles(m.text || '');
                out.push(line);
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
    const status = (win, words) => { const s = win.querySelector('.msn-status'); s.textContent = words; clearTimeout(s.timer); s.timer = setTimeout(() => { s.textContent = ''; }, 5000); };
    function markSeen(id) {
        unread.delete(id);
        drawCount();
        markRead(chatId(id), Date.now());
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
        const q = cloud.query(cloud.collection(cloud.db, 'msn_chats', chatId(id), 'messages'), cloud.orderBy('at'), cloud.limitToLast(30));
        stopLast[id] = cloud.onSnapshot(q, snap => {
            const read = lastRead()[chatId(id)] || 0;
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
            toast(`${people[id]?.name || 'Someone'} ${m.nudge ? 'sent you a nudge' : `says: ${m.text.slice(0, 60)}`}`, { label: 'Open', run: () => { show(true); openChat(id); } });
            $('msnTask').classList.add('msn-new');
        }, () => {});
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
        if (!started) list.querySelector('.msn-body').innerHTML = `<div class="msn-signin msn-loading"><span class="msn-pair"><span class="msn-buddy big"></span><span class="msn-buddy big blue"></span></span><p>Signing in<span class="msn-dots"></span></p></div>`;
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
        stopPeople = cloud.onSnapshot(cloud.collection(cloud.db, 'msn_users'), snap => {
            people = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
            if (people[me()]) mine = { ...people[me()], ...mine, seen: people[me()].seen };
            Object.keys(people).filter(id => id !== me()).forEach(watchLast);
            Object.entries(chats).forEach(([id, c]) => { paintPic(c.win.querySelector('.msn-pic.them'), people[id]); paintDot(c.win, people[id]); });
            drawPeople();
        }, error => console.warn('Contacts not loaded: ', error));
        clearInterval(beat);
        beat = setInterval(() => { if (mine?.name) saveMe({}); drawPeople(); Object.entries(chats).forEach(([id, c]) => paintDot(c.win, people[id])); }, 60000);   // still here
    }
    function stop() {
        started = false;
        stopPeople?.(); Object.values(stopLast).forEach(s => s()); Object.values(chats).forEach(c => { c.stop?.(); c.win.remove(); });
        stopPeople = null; stopLast = {}; chats = {}; people = {}; mine = null;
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
        const wins = Object.values(chats).map(c => c.win);
        if ([list, ...wins].some(w => !w.hidden)) {
            wins.forEach(w => { if (!w.hidden) { w.dataset.min = w.dataset.tray = '1'; w.hidden = true; } });
            show(false);
        } else {
            show(true);
            wins.forEach(w => { if (w.dataset.tray) { delete w.dataset.tray; delete w.dataset.min; front(w); } });
        }
    });
    // Type "msn" anywhere (outside a field) to open it, like "pinball"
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
        if (!list.hidden || !$('msnTask').hidden) start(); else drawSignedOut();
    }, 2000);
    // It only runs once you've typed "msn" on this page. Until then (and after the x) there are no notices
    return { show, start, stop };
})();
