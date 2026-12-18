// ------------------------------------------------------------------
// Themes and windows
// ------------------------------------------------------------------
function applyTheme(theme) {
    root.dataset.theme = THEMES[theme] ? theme : 'dream';
    drawLook();
    drawThemes();
    drawWindows();
    fitPlayer();
    if (isPage()) { fitDesk(); fitPlayer(); windows.forEach(win => { win.style.transform = win.style.width = win.style.height = win.style.minHeight = win.style.minWidth = ''; }); }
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

function drawThemes() {
    $('themeList')?.replaceChildren(...Object.entries(THEMES).map(([id, name]) => {
        const item = document.createElement('button');
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', id === root.dataset.theme);
        item.textContent = name;
        item.addEventListener('click', () => { pickTheme(id); if (!LOOK_SETS[id]) showThemes(false); $('themeBtn').focus(); });
        return item;
    }));
    if (!$('lookList')) return;
    const title = document.createElement('small');
    title.textContent = 'Layout';
    $('lookList').replaceChildren(title, ...Object.entries(looks()).map(([id, name]) => {
        const item = document.createElement('button');
        item.setAttribute('role', 'menuitemradio');
        item.setAttribute('aria-checked', id === root.dataset.look);
        item.textContent = name;
        item.addEventListener('click', () => { localStorage.setItem(lookKey(), id); applyTheme(root.dataset.theme); updateUI(); $('lookList').querySelector('[aria-checked="true"]').focus(); });
        return item;
    }));
}

function showThemes(open) {
    if (!$('themeMenu')) return;
    $('themeMenu').hidden = !open;
    $('themeBtn').setAttribute('aria-expanded', open);
}
$('themeBtn')?.addEventListener('click', () => {
    showThemes($('themeMenu').hidden);
    if (isPage() && !$('themeMenu').hidden) showExtras(false);   // one at a time, they'd overlap
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu-wrap')) showThemes(false); });

// Windows you can put away, in Dreamcore only: the x hides one, the taskbar brings it back
const putAway = () => { try { return JSON.parse(localStorage.getItem('putAway')) || []; } catch { return []; } };
function showWindow(id, open) {
    localStorage.setItem('putAway', JSON.stringify([...putAway().filter(w => w !== id), ...(open ? [] : [id])]));
    if (open) setLeftVisibility(true);
    drawWindows();
    placeWindows();
    if (open) { toFront($(id)); bringBack($(id)); }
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