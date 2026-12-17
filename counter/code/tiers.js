// ------------------------------------------------------------------
// Tiers
// ------------------------------------------------------------------
function getTierInfo(value, type) {
    const thresholds = {
      pay: [69, 74, 78, 82, 100],
      full: [45,52,56,60,100],
      rem: [70, 75, 79, 83, 100],
      post: [70, 75, 79, 83, 100]
    };

    const labels = {
      pay: ['1 - 0$', '2 - 20$', '3 - 30$', '4 - 40$', '5 - 50$'],
      full: ['1 - 0$', '2 - 25$', '3 - 50$', '4 - 100$', '5 - 150$'],
      rem: ['1 - 0$', '2 - 30$', '3 - 70$', '4 - 135$', '5 - 250$'],
      post: ['1 - 0$', '2 - 30$', '3 - 70$', '4 - 135$', '5 - 250$']
    };
    const steps = thresholds[type];
    const index = steps.findIndex(step => value < step);
    const tier = index === -1 ? 5 : index + 1;
    const lower = tier === 1 ? 0 : steps[tier - 2];
    const upper = steps[tier - 1];
    return {
        tier,
        lower,
        upper,
        progress: tier === 5 ? 1 : Math.min(1, Math.max(0, (value - lower) / (upper - lower))),
        nextMoney: tier === 5 ? null : labels[type][tier].split(' - ')[1],
        lowerMoney: tier === 1 ? null : labels[type][tier - 2].split(' - ')[1],
        money: labels[type][tier - 1].split(' - ')[1]
    };
}

// How many successes in a row lift good/total to the target percentage
function streakNeeded(good, total, targetPercent) {
    let n = Math.max(0, Math.floor((targetPercent / 100 * total - good) / (1 - targetPercent / 100)) - 1);
    while ((good + n) / (total + n) * 100 < targetPercent) n++;
    return n;
}

// How many misses in a row drop good/total below the percentage
function missesToDrop(good, total, floorPercent) {
    let n = Math.max(1, Math.floor(good / (floorPercent / 100) - total) - 1);
    while (good / (total + n) * 100 >= floorPercent) n++;
    return n;
}

const STAR = 'M12 2.6l2.7 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.6 3.1 1.2-6.4L2.9 9.3l6.4-.8z';

const HEART_SHAPE = 'M12 20.5C5.5 16 3 12.5 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 3.5-2.5 7-9 11.5z';
const DROP = 'M12 1.8C8.600 7 5.200 11 5.200 15a6.800 6.800 0 0 0 13.600 0C18.800 11 15.400 7 12 1.800z';
const isAero = () => root.dataset.theme === 'aero';
const isSpace = () => root.dataset.theme === 'space';
const isCute = () => root.dataset.theme === 'cute';
const hasLooks = () => isSpace() || isCute();
const isPage = () => isAero() || hasLooks();                      // everything has a fixed place: no windows to move, no tape
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
// Earned ones are full. The next one fills up as you get closer to it.
function drawStars(id, tier, progress) {
    const box = $(id);
    if (!box) return;
    const css = getComputedStyle(root);
    const color = name => hasLooks() ? `var(--star-${name})` : css.getPropertyValue(`--star-${name}`).trim();
    const piece = (fill, extra = '') =>
        `<path d="${isAero() ? DROP : STAR}" fill="${fill}" stroke="${color('line')}" stroke-width="1.8" stroke-linejoin="round"${extra}/>`;
    const own = isCute() && TIER_SHAPES[root.dataset.look];
    const shape = own ? fill => `<path d="${own.d}" fill="${fill}" stroke="${color('line')}" stroke-width="${own.line}" stroke-linejoin="round"/>` : null;
    box.innerHTML = [1, 2, 3, 4, 5].map(i => {
        const part = i <= tier ? 1 : (i === tier + 1 ? progress : 0);
        const top = 22.5 - 21 * part;
        const clip = `${id}-${i}`;
        return `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24">`
            + (part < 1 ? (shape || piece)(color('off')) : '')
            + (part === 1 ? (shape || piece)(color('on')) : '')
            + (part > 0 && part < 1
                ? `<clipPath id="${clip}"><rect x="0" y="${top}" width="24" height="24"/></clipPath>${own ? `<g clip-path="url(#${clip})">${shape(color('part'))}</g>` : piece(color('part'), ` clip-path="url(#${clip})"`)}`
                : '')
            + (own?.top || '')
            + '</svg>';
    }).join('');
}

const tiersNow = {};

function updateTier(type, good, total) {
    const percent = total ? good / total * 100 : 0;
    const perc = $(`${type}-perc`);
    if (perc) { perc.textContent = `${percent.toFixed(1)}%`; perc.style.setProperty('--p', `${percent}%`); }

    const hint = $(`${type}-hint`);
    const stars = $(`${type}-stars`);
    const base = type === 'post' ? 'in collection' : 'calls';
    tiersNow[type] = total ? getTierInfo(percent, type).tier : 0;
    if (!total) {
        drawStars(`${type}-stars`, 0, 0);
        if (stars) stars.title = '';
        if (hint) {
            hint.textContent = good ? `No ${base} counted yet` : '';
            hint.classList.toggle('bad', good > 0);
        }
        return 0;
    }
    const info = getTierInfo(percent, type);
    drawStars(`${type}-stars`, info.tier, info.tier === 5 ? 1 : info.progress);
    if (stars) stars.title = `Tier ${info.tier}, ${info.money}`;
    if (hint) {
        const tooMany = good > total;
        const n = tooMany || info.tier === 5 ? 0 : streakNeeded(good, total, info.upper);
        const misses = !tooMany && info.tier === 5 ? missesToDrop(good, total, info.lower) : 0;
        hint.textContent = tooMany ? `More than ${base}, check it`
            : info.tier === 5 ? `${info.money} now, ${info.lowerMoney} after ${misses} ${misses === 1 ? 'miss' : 'misses'}`
            : `${info.money} now, ${n} in a row for ${info.nextMoney}`;
        hint.classList.toggle('bad', tooMany);
    }
    return info.tier;
}
