// ------------------------------------------------------------------
// Little animations. None of them wait, block a tap, or move the keys.
// On by default; the switch at the bottom turns them off.
// ------------------------------------------------------------------
const calm = { get matches() { return root.dataset.motion === 'off'; } };

function applyMotion() {
    root.dataset.motion = localStorage.getItem('motion') === 'off' ? 'off' : 'on';
    $('motionBtn').textContent = `Animations: ${root.dataset.motion}`;
}

function setMotion(choice) {
    localStorage.setItem('motion', choice);
    applyMotion();
    updateUI();
    if (choice === 'on') {
        blink();
    }
}
$('motionBtn').addEventListener('click', () => setMotion(calm.matches ? 'on' : 'off'));
const rand = (min, max) => min + Math.random() * (max - min);

function playOnce(el, name) {
    if (!el || calm.matches) return;
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
    el.addEventListener('animationend', () => el.classList.remove(name), { once: true });
}

function blink() {
    if (calm.matches) return;
    if (isPage()) return;
    root.classList.add('blinking');
    setTimeout(() => root.classList.remove('blinking'), 170);
}

// The kitten lifts its wings a little when you count a call. Tapping again keeps them up.
let flutterTimer = null;
function flutter() {
    if (calm.matches) return;
    root.classList.add('flutter');
    clearTimeout(flutterTimer);
    flutterTimer = setTimeout(() => root.classList.remove('flutter'), 600);
}

// Now and then the kitten on the door blinks
(function idle() {
    setTimeout(() => {
        if (!document.hidden && !calm.matches && !root.classList.contains('still')) {
            blink();
        }
        idle();
    }, rand(3500, 8000));
})();

// The tape slips for a moment: 'hit' when you count, 'tear1' and 'tear2' while you're late.
// Never two at once, and at most three a second.
let slippedAt = 0;
function glitch(kind, ms = 110) {
    if (isPage() || calm.matches || document.hidden || root.dataset.glitch || Date.now() - slippedAt < 350) return;
    slippedAt = Date.now();
    root.dataset.glitch = kind;
    setTimeout(() => delete root.dataset.glitch, ms);
}

// Day or late. The breaks part below decides; everything that changes hangs off data-dream.
const DREAM = {
    '': ['one more call and you can wake up', 'PLAY ▶'],
    go: ['you can leave now', 'PLAY ▶'],
    on: ['stay here a little longer', 'PAUSE ❚❚'],
    off: ['you can wake up now', 'STOP ■'],
    late: ['you were supposed to leave', 'PAUSE ❚❚'],
    lateBack: ['you were supposed to come back', 'PAUSE ❚❚']
};
let tearTimer = null;
function setDream(is) {
    const [words, tape] = DREAM[is] || DREAM[''];
    if ($('dreamText')) $('dreamText').textContent = words;
    if ($('tapeText')) $('tapeText').textContent = tape;
    const late = is === 'late' || is === 'lateBack';
    if (late === (root.dataset.dream === 'late')) return;
    if (late) root.dataset.dream = 'late'; else delete root.dataset.dream;
    pictures.show();
    glitch('tear1', 260);
    clearTimeout(tearTimer);
    if (late) (function again() {
        tearTimer = setTimeout(() => { glitch(Math.random() < 0.5 ? 'tear1' : 'tear2', rand(90, 240)); again(); }, rand(2500, 7000));
    })();
}

// Puts one small thing on the page, flies it, and cleans up after
function fly(className, html, from, frames, options) {
    const layer = $('fx');
    if (!layer || calm.matches || document.hidden || layer.children.length > 28) return;
    const bit = document.createElement('span');
    bit.className = className;
    bit.innerHTML = html;
    bit.style.left = `${from.x}px`;
    bit.style.top = `${from.y}px`;
    layer.appendChild(bit);
    bit.animate(frames, { fill: 'both', ...options }).finished.catch(() => {}).then(() => bit.remove());
}

const middleOf = el => {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

const HEART = '<svg width="22" height="22" viewBox="0 0 24 24"><path fill="currentColor" d="M12 20.5C5.5 16 3 12.5 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 3.5-2.5 7-9 11.5z"/></svg>';

const SPARKLE = '<svg width="26" height="26" viewBox="0 0 24 24"><path fill="currentColor" d="M12 0c.7 8 3.300 11.300 12 12-8.700.7-11.300 4-12 12-.7-8-3.300-11.300-12-12C8.700 11.300 11.300 8 12 0z"/></svg>';

const BUBBLE = '<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.500" fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.9)" stroke-width="1.200"/><path d="M6.500 10a6 6 0 0 1 4-4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';

// A sparkle comes off the big key. Underwater it's a few bubbles
function puff(paw) {
    if (isAero()) {
        for (let n = 0; n < 3; n++) {
            const at = middleOf(paw), side = rand(-34, 34), up = rand(120, 230), size = rand(.4, 1);
            fly('bubble', BUBBLE, { x: at.x + rand(-34, 34), y: at.y - 34 }, [
                { opacity: 0, transform: `translate(-50%, -50%) scale(${size * 0.4})` },
                { opacity: 1, transform: `translate(calc(-50% + ${side}px), calc(-50% - ${up * 0.4}px)) scale(${size})`, offset: 0.35 },
                { opacity: 0, transform: `translate(calc(-50% + ${side * 0.4}px), calc(-50% - ${up}px)) scale(${size * 1.1})` }
            ], { duration: rand(1100, 1900), delay: n * 70, easing: 'ease-out' });
        }
        return;
    }
    const at = middleOf(paw), side = rand(-60, 60), up = rand(90, 150);
    fly('sparkle', SPARKLE, { x: at.x + rand(-40, 40), y: at.y - 30 }, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.2)' },
        { opacity: 1, transform: `translate(calc(-50% + ${side * 0.4}px), calc(-50% - ${up * 0.4}px)) scale(1)`, offset: 0.3 },
        { opacity: 0, transform: `translate(calc(-50% + ${side}px), calc(-50% - ${up}px)) scale(.3) rotate(45deg)` }
    ], { duration: rand(800, 1200), easing: 'steps(14)' });
}

function floatHeart(key) {
    const tilt = rand(-16, 16);
    fly('heart', HEART, middleOf(key), [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.4)' },
        { opacity: 1, transform: `translate(-50%, -135%) scale(1.15) rotate(${tilt}deg)`, offset: 0.3 },
        { opacity: 0, transform: `translate(calc(-50% + ${tilt}px), -270%) scale(1) rotate(${-tilt}deg)` }
    ], { duration: 850, easing: 'ease-out' });
}

// What each key does besides counting
function react(key, amount) {
    if (amount < 0) return;
    if (key === 'calls') {
        const paw = document.querySelector('.paw');
        if (!paw) return;
        puff(paw);
        glitch('hit');
        flutter();
        if (Math.random() < 0.3) blink();
    }
    if (key === 'pay') floatHeart(document.querySelector('#ctrl-pay .btn-circle:last-child'));
}

// Moving a tier. Waits until the tapping stops, because a call is often followed
// by its payment, and the rate dips in between.
let settled = null;
let settleTimer = null;

function noticeTiers() {
    const view = `${[...selectedDays].sort().join()}`;
    if (!settled || settled.view !== view) {
        clearTimeout(settleTimer);
        settled = { view, tiers: { ...tiersNow } };
        return;
    }
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
        const old = settled.tiers;
        settled = { view, tiers: { ...tiersNow } };
        Object.keys(tiersNow).forEach(type => {
            // Filling in the first number of the day isn't a tier change
            if (!old[type] || !tiersNow[type] || old[type] === tiersNow[type]) return;
            if (tiersNow[type] > old[type]) tierUp(type, old[type]);
            else tierDown(type, old[type]);
        });
    }, 1100);
}

const starBit = size => `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${STAR}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>`;

function tierUp(type, oldTier) {
    const stars = [...($(`${type}-stars`)?.children || [])].slice(oldTier, tiersNow[type]);
    stars.forEach((star, i) => {
        if (calm.matches) return;
        star.animate([
            { transform: 'scale(.2) rotate(-50deg)' },
            { transform: 'scale(1.7) rotate(10deg)', offset: 0.55 },
            { transform: 'none' }
        ], { duration: 480, delay: i * 110, fill: 'backwards', easing: 'ease-out' });
        const from = middleOf(star);
        for (let n = 0; n < 6; n++) {
            const angle = -Math.PI / 2 + (n - 2.5) * 0.62 + rand(-0.2, 0.2);
            const far = rand(34, 74);
            const x = Math.cos(angle) * far;
            const y = Math.sin(angle) * far;
            fly('star-bit', starBit(Math.round(rand(10, 18))), from, [
                { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' },
                { opacity: 1, transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1) rotate(${rand(-60, 60)}deg)`, offset: 0.5 },
                { opacity: 0, transform: `translate(calc(-50% + ${x * 1.15}px), calc(-50% + ${y + 34}px)) scale(.8) rotate(${rand(-120, 120)}deg)` }
            ], { duration: rand(800, 1150), delay: i * 110 + 150, easing: 'ease-out' });
        }
    });
}

function tierDown(type, oldTier) {
    const star = $(`${type}-stars`)?.children[oldTier - 1];
    if (!star) return;
    fly('star-bit', starBit(19), middleOf(star), [
        { opacity: 1, transform: 'translate(-50%, -50%)' },
        { opacity: 1, transform: 'translate(-50%, 0) rotate(24deg)', offset: 0.4 },
        { opacity: 0, transform: 'translate(-30%, 190%) rotate(80deg)' }
    ], { duration: 900, easing: 'ease-in' });
}
