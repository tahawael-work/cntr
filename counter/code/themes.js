// ------------------------------------------------------------------
// Themes and windows
// ------------------------------------------------------------------
function applyTheme(theme) {
    root.dataset.theme = THEMES[theme] ? theme : 'dream';
    drawLook();
    drawThemes();
    drawWindows();
    fitPlayer();
    if (isPage()) { fitDesk(); fitPlayer(); windows.forEach(win => { win.style.transform = ''; }); }
    else placeWindows();
    pictures.start();
}

// Themes and layouts come from themes/themes.json. Add or rename them there
const THEME_LIST = window.COUNTER.themes;
const THEMES = Object.fromEntries(THEME_LIST.map(t => [t.id, t.name]));
const LOOK_SETS = Object.fromEntries(THEME_LIST.filter(t => t.layouts).map(t => [t.id, Object.fromEntries(t.layouts.map(l => [l.id, l.name]))]));
const LAYOUTS = Object.fromEntries(THEME_LIST.flatMap(t => t.layouts || []).map(l => [l.id, l]));
const LOOK_FONTS = Object.fromEntries(Object.values(LAYOUTS).map(l => [l.id, l.fonts || []]));
const looks = () => LOOK_SETS[root.dataset.theme] || {}, lookKey = () => `${root.dataset.theme}_look`;
// Sizes of a page: wide, then half a screen
const pageSize = () => { const l = LAYOUTS[root.dataset.look] || {}; return [l.wide || [1360, 746], l.half || [960, 950]]; };

function drawLook() {
    const on = hasLooks(), home = (item, place, first) => item && place && item.parentElement !== place && (first ? place.prepend(item) : place.append(item));
    const saved = localStorage.getItem(lookKey()), look = looks()[saved] ? saved : Object.keys(looks())[0];
    // The timeline goes into the breaks player and "Extra tools" into the bar, then back again
    if ($('seek')) { if (on && look !== 'stream') $('bBig').after($('seek')); else home($('seek'), document.querySelector('.aero-front'), true); }
    home($('extraBtn2'), document.querySelector(on ? '.menubar' : '.days-foot'));
    $('spaceBack')?.replaceChildren(); $('spaceFront')?.replaceChildren();
    if (!on) { delete root.dataset.look; delete root.dataset.at; return; }
    root.dataset.look = look;
    const nodes = [...document.querySelector(`template[data-look="${look}"]`).content.cloneNode(true).childNodes], cut = nodes.findIndex(n => n.nodeType === 8 && n.data.trim() === 'front');
    $('spaceBack').append(...nodes.slice(0, cut));
    $('spaceFront').append(...nodes.slice(cut + 1));
    if (!$(`font-${look}`)) {
        const link = document.createElement('link');
        link.id = `font-${look}`; link.rel = 'stylesheet'; link.crossOrigin = 'anonymous';
        link.href = `https://fonts.googleapis.com/css2?${LOOK_FONTS[look].map(f => `family=${f.replaceAll(' ', '+')}`).join('&')}&display=swap`;
        link.onload = () => { document.fonts.load(getComputedStyle($('app-title-h1')).font).then(signName, () => {}); };
        document.head.append(link);
    }
    signName();
}

// Your name, from the counter's name: "Taha's Counter" makes it Taha's page
function owner() {
    const name = (localStorage.getItem('title') || DEFAULT_TITLE).match(/^(.+?)['\u2019]s(?=\s|$)/i)?.[1];
    return name ? { who: name, own: `${name}'s`, has: 'has', is: 'is' } : { who: 'You', own: 'My', has: 'have', is: 'are' };
}
function signName() {
    if (!hasLooks()) return;
    const h = $('app-title-h1');
    h.dataset.n = h.textContent;
    h.style.setProperty('--fit', 1);
    h.style.setProperty('--fit', Math.min(1, (isCute() ? h.parentElement.clientWidth - 8 : 332) / h.offsetWidth).toFixed(3));
    document.querySelectorAll('[data-own]').forEach(x => { x.textContent = owner().own; });
    document.querySelectorAll('[data-who]').forEach(x => { x.textContent = owner().who; });
    document.querySelectorAll('[data-pay]').forEach(x => { x.textContent = $('pay-perc').textContent; });
    document.querySelectorAll('[data-day]').forEach(x => { x.textContent = new Date().getDate(); });
    document.querySelectorAll('[data-calls]').forEach(x => { x.textContent = $('calls-val').dataset.n || '0'; });
}

// Frutiger Aero is one player with two shapes: wide, and one for half a screen. It takes
// whichever comes out bigger and scales to the window, so nothing needs scrolling.
function fitPlayer() {
    const player = document.querySelector('.lmaoaoa');
    if (hasLooks()) {
        const [[W, H], [W2, H2]] = pageSize(), w = innerWidth, h = innerHeight, wide = Math.min(w / W, h / H), half = Math.min(w / W2, h / H2) * (isCute() ? .9 : 1);   // Cutecore likes its wide shape better
        root.dataset.size = half >= wide ? 'half' : 'wide';
        const z = Math.min(Math.max(half >= wide ? Math.min(w / W2, h / H2) : wide, .62), 1.5, w / (half >= wide ? W2 : W)).toFixed(4);
        player.style.zoom = z; root.style.setProperty('--z', z);
        // Space left under it goes to the calendar
        root.style.setProperty('--x', `${Math.min(isCute() ? 999 : 170, Math.max(0, h / z - (half >= wide ? H2 : H))).toFixed(1)}px`);
        return;
    }
    root.style.removeProperty('--z'); root.style.removeProperty('--x');
    if (!isAero()) { delete root.dataset.size; return; }                 // Dreamcore has its own: fitDesk
    const w = innerWidth - 12, h = innerHeight - 8;
    const wide = Math.min(w / 1264, h / 826), half = Math.min(w / 936, h / 900);
    root.dataset.size = half >= wide ? 'half' : 'wide';
    const fit = Math.max(wide, half), across = root.dataset.size === 'half' ? 936 : 1264;
    player.style.zoom = Math.min(Math.max(fit, .7), 1.4, w / across).toFixed(4);
}
window.addEventListener('resize', fitPlayer);

function pickTheme(theme) {
    localStorage.setItem('theme', theme);
    applyTheme(theme);
    updateUI();
    glitch('tear1', 260);
}

// The theme picker: a picture of every theme and layout (start/small), grouped. Opened by the Themes button
const picker = Object.assign(document.createElement('div'), { id: 'picker', hidden: true });
picker.dataset.noShot = '';
picker.setAttribute('role', 'dialog');
picker.setAttribute('aria-modal', 'true');
picker.setAttribute('aria-label', 'Themes');
picker.innerHTML = '<div class="pk-panel"><div class="pk-top"><h2>Themes</h2><span class="pk-tools"></span><button type="button" class="pk-x" aria-label="Close">&#10005;</button></div><div class="pk-groups"></div></div>';
document.body.append(picker);
const moreTools = document.querySelector('.theme-more');
if (moreTools) picker.querySelector('.pk-tools').append(...moreTools.children);
picker.querySelector('.pk-x').addEventListener('click', () => { showThemes(false); $('themeBtn')?.focus(); });
picker.addEventListener('pointerdown', e => { if (e.target === picker) showThemes(false); });

function pickCard(theme, look, name, small) {
    const card = document.createElement('button'), img = new Image(), now = theme === root.dataset.theme && (!look || look === root.dataset.look);
    card.type = 'button';
    card.className = 'pk-card';
    card.setAttribute('aria-pressed', now);
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.removeAttribute('src');
    img.src = window.COUNTER.link(`start/small/${look ? `${theme}-${look}` : theme}.jpg`);
    const b = Object.assign(document.createElement('b'), { textContent: name }), s = Object.assign(document.createElement('small'), { textContent: now ? 'Now' : small });
    card.append(img, b, s);
    card.addEventListener('click', () => {
        if (look) localStorage.setItem(`${theme}_look`, look);
        pickTheme(theme);
        showThemes(false);
        $('themeBtn')?.focus();
    });
    return card;
}

function drawThemes() {
    const groups = picker.querySelector('.pk-groups'), singles = document.createElement('section');
    singles.className = 'pk-group';
    singles.append(Object.assign(document.createElement('div'), { className: 'pk-cards' }));
    const sections = [singles];
    THEME_LIST.forEach(t => {
        if (!t.layouts) return singles.firstChild.append(pickCard(t.id, null, t.name, ''));
        const sec = document.createElement('section'), cards = Object.assign(document.createElement('div'), { className: 'pk-cards' });
        sec.className = 'pk-group';
        sec.append(Object.assign(document.createElement('h3'), { textContent: t.name }), cards);
        t.layouts.forEach(l => cards.append(pickCard(t.id, l.id, l.name, '')));
        sections.push(sec);
    });
    groups.replaceChildren(...sections);
}

function showThemes(open) {
    if (open) drawThemes();
    picker.hidden = !open;
    $('themeBtn')?.setAttribute('aria-expanded', open);
    if (!open) return;
    fitPicker();
    picker.querySelector('[aria-pressed="true"]')?.focus();
}
// Cards as big as fit without scrolling
function fitPicker() {
    if (picker.hidden) return;
    const panel = picker.querySelector('.pk-panel');
    let w = 184;
    do { picker.style.setProperty('--w', `${w -= 4}px`); } while (w > 84 && (panel.scrollHeight > innerHeight - 24 || panel.scrollWidth > panel.clientWidth));
}
window.addEventListener('resize', fitPicker);
if ($('themeMenu')) $('themeMenu').hidden = true;
$('themeBtn')?.setAttribute('aria-controls', 'picker');
$('themeBtn')?.setAttribute('aria-haspopup', 'dialog');
$('themeBtn')?.addEventListener('click', () => {
    showThemes(picker.hidden);
    if (!picker.hidden) showExtras(false);
});

// Windows you can put away, in Dreamcore only: the x hides one, the taskbar brings it back
const putAway = () => { try { return JSON.parse(localStorage.getItem('putAway')) || []; } catch { return []; } };
function showWindow(id, open) {
    localStorage.setItem('putAway', JSON.stringify([...putAway().filter(w => w !== id), ...(open ? [] : [id])]));
    if (open) setLeftVisibility(true);
    drawWindows();
    placeWindows();
    if (open) toFront($(id));
}
function drawWindows() {
    const away = isPage() ? [] : putAway(), sideOpen = localStorage.getItem('leftVisible') !== '0';
    document.querySelectorAll('[data-hide]').forEach(x => { $(x.dataset.hide).hidden = away.includes(x.dataset.hide); });
    document.querySelectorAll('.task[data-show]').forEach(task => {
        const side = document.querySelector(`[data-hide="${task.dataset.show}"]`);
        task.setAttribute('aria-pressed', !side || (sideOpen && !away.includes(task.dataset.show)));
    });
}
document.querySelectorAll('[data-hide]').forEach(x => x.addEventListener('click', () => showWindow(x.dataset.hide, false)));
document.querySelectorAll('.task[data-show]').forEach(task => task.addEventListener('click', () => {
    const id = task.dataset.show;
    if (document.querySelector(`[data-hide="${id}"]`)) showWindow(id, task.getAttribute('aria-pressed') !== 'true');
    if (task.getAttribute('aria-pressed') === 'true') { toFront($(id)); $(id).scrollIntoView({ block: 'nearest' }); }
}));