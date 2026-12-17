// Cutecore counts tiers in pixel hearts, strawberries or cats
const TIER_SHAPES = {
    stream: { d: 'M0.3 4.2h2.7v2.7h-2.7zM0.3 6.8h2.7v2.7h-2.7zM0.3 9.4h2.7v2.7h-2.7zM2.9 1.6h2.7v2.7h-2.7zM2.9 4.2h2.7v2.7h-2.7zM2.9 6.8h2.7v2.7h-2.7zM2.9 9.4h2.7v2.7h-2.7zM2.9 12.0h2.7v2.7h-2.7zM5.5 1.6h2.7v2.7h-2.7zM5.5 4.2h2.7v2.7h-2.7zM5.5 6.8h2.7v2.7h-2.7zM5.5 9.4h2.7v2.7h-2.7zM5.5 12.0h2.7v2.7h-2.7zM5.5 14.6h2.7v2.7h-2.7zM8.1 4.2h2.7v2.7h-2.7zM8.1 6.8h2.7v2.7h-2.7zM8.1 9.4h2.7v2.7h-2.7zM8.1 12.0h2.7v2.7h-2.7zM8.1 14.6h2.7v2.7h-2.7zM8.1 17.2h2.7v2.7h-2.7zM10.7 6.8h2.7v2.7h-2.7zM10.7 9.4h2.7v2.7h-2.7zM10.7 12.0h2.7v2.7h-2.7zM10.7 14.6h2.7v2.7h-2.7zM10.7 17.2h2.7v2.7h-2.7zM10.7 19.8h2.7v2.7h-2.7zM13.3 4.2h2.7v2.7h-2.7zM13.3 6.8h2.7v2.7h-2.7zM13.3 9.4h2.7v2.7h-2.7zM13.3 12.0h2.7v2.7h-2.7zM13.3 14.6h2.7v2.7h-2.7zM13.3 17.2h2.7v2.7h-2.7zM15.9 1.6h2.7v2.7h-2.7zM15.9 4.2h2.7v2.7h-2.7zM15.9 6.8h2.7v2.7h-2.7zM15.9 9.4h2.7v2.7h-2.7zM15.9 12.0h2.7v2.7h-2.7zM15.9 14.6h2.7v2.7h-2.7zM18.5 1.6h2.7v2.7h-2.7zM18.5 4.2h2.7v2.7h-2.7zM18.5 6.8h2.7v2.7h-2.7zM18.5 9.4h2.7v2.7h-2.7zM18.5 12.0h2.7v2.7h-2.7zM21.1 4.2h2.7v2.7h-2.7zM21.1 6.8h2.7v2.7h-2.7zM21.1 9.4h2.7v2.7h-2.7z', line: 0, top: '<path fill="var(--star-line)" d="M0.3 4.2h2.7v2.7h-2.7zM0.3 6.8h2.7v2.7h-2.7zM0.3 9.4h2.7v2.7h-2.7zM2.9 1.6h2.7v2.7h-2.7zM2.9 12.0h2.7v2.7h-2.7zM5.5 1.6h2.7v2.7h-2.7zM5.5 14.6h2.7v2.7h-2.7zM8.1 4.2h2.7v2.7h-2.7zM8.1 17.2h2.7v2.7h-2.7zM10.7 6.8h2.7v2.7h-2.7zM10.7 19.8h2.7v2.7h-2.7zM13.3 4.2h2.7v2.7h-2.7zM13.3 17.2h2.7v2.7h-2.7zM15.9 1.6h2.7v2.7h-2.7zM15.9 14.6h2.7v2.7h-2.7zM18.5 1.6h2.7v2.7h-2.7zM18.5 12.0h2.7v2.7h-2.7zM21.1 4.2h2.7v2.7h-2.7zM21.1 6.8h2.7v2.7h-2.7zM21.1 9.4h2.7v2.7h-2.7z"/>' },
    milk: { d: 'M12.0 4.2 C16.0 0.6 23.6 2.6 22.8 9.8 22.0 16.6 16.0 22.2 12.0 23.0 8.0 22.2 2.0 16.6 1.2 9.8 0.4 2.6 8.0 0.6 12.0 4.2 z', line: 1.6, top: '<path fill="#93a583" stroke="#5c1f2b" stroke-width="1" d="M12.0 5.0 C10.0 3.0 6.0 2.2 4.0 4.2 6.4 4.6 8.0 5.8 9.6 6.6 8.8 7.4 8.8 8.6 8.8 9.4 10.4 8.6 11.6 7.4 12.0 6.6 12.4 7.4 13.6 8.6 15.2 9.4 15.2 8.6 15.2 7.4 14.4 6.6 16.0 5.8 17.6 4.6 20.0 4.2 18.0 2.2 14.0 3.0 12.0 5.0 z"/>' },
    cat: { d: 'M2.5 17.2 C1.4 12.2 1.9 8.3 3.0 3.8 3.6 2.1 5.3 2.7 8.6 6.3 10.9 5.8 13.7 5.8 15.6 6.3 18.7 2.7 20.7 2.1 21.2 3.8 22.4 8.3 22.6 12.8 21.5 17.2 20.4 21.7 3.9 22.0 2.5 17.2 z', line: 2, top: '' }
};

// Cutecore's little extras: the start button opens the themes, and the pop-ups really close
document.addEventListener('click', e => {
    const go = e.target.closest?.('[data-for]'), pop = e.target.closest?.('.pop button');
    if (go) { e.stopPropagation(); $(go.dataset.for)?.click(); }
    if (pop) pop.closest('.pop').remove();
});


// Cutecore: the parts that matter, cut out of the page and laid on its wallpaper. [x, y, width, height, to x, to y]
const CUTS = {
    stream: { size: [568, 898], half: [[6, 22, 568, 460, 0, 0], [20, 500, 462, 302, 52, 468], [8, 794, 494, 120, 36, 776]], wide: [[6, 22, 568, 460, 0, 0], [578, 436, 462, 302, 52, 468], [8, 484, 494, 120, 36, 776]] },
    milk: { size: [670, 640], half: [[286, 10, 670, 512, 0, 0], [8, 594, 190, 146, 50, 500], [206, 628, 164, 138, 262, 496], [34, 764, 172, 130, 438, 510]], wide: [[286, 10, 670, 512, 0, 0], [310, 544, 200, 146, 50, 500], [514, 560, 172, 142, 252, 496], [688, 542, 176, 142, 438, 496]] },
    cat: { size: [962, 752], half: [[0, 14, 432, 738, 0, 6], [436, 254, 520, 288, 434, 190], [6, 758, 414, 162, 488, 520]], wide: [[0, 14, 432, 738, 0, 6], [436, 254, 520, 288, 434, 190], [1038, 582, 414, 162, 488, 520]] }
};
async function drawCuteShot(tool) {
    const size = root.dataset.size, [W, H] = pageSize()[size === 'half' ? 1 : 0], cut = CUTS[root.dataset.look], k = 2, css = getComputedStyle(root);
    const words = await tool.toCanvas(document.querySelector('.lmaoaoa'), {
        pixelRatio: k, width: W, height: H, ...await shotFonts(),
        style: { zoom: 1, margin: 0, transform: 'none', width: `${W}px`, height: `${H}px` },
        filter: node => {
            if (node.classList?.contains('aero-back') || node.id === 'picBox' || node.id === 'spaceFront') return true;
            if (node.closest?.('#picBox') && !node.classList.contains('on')) return false;
            if (node.closest?.('#spaceFront') && node.parentElement?.id === 'spaceFront') return ['live', 'comments'].some(c => node.classList.contains(c));
            return !node.dataset || !('noShot' in node.dataset) && !['breaks', 'extraTools', 'daysWin', 'picFiles', 'clock2', 'spaceMsg'].includes(node.id) && !['pic-wrap', 'redo-btn', 'menubar'].some(c => node.classList?.contains(c)) && !(node.id === 'last-updated' && root.dataset.look !== 'cat');
        }
    });
    const bg = await new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = css.getPropertyValue('--s-bg').match(/url\(["']?(.+?)["']?\)/)[1]; });
    const [w, h] = cut.size, out = document.createElement('canvas');
    out.width = w * k; out.height = h * k;
    const g = out.getContext('2d');
    g.scale(k, k);
    g.fillStyle = css.getPropertyValue('--s-bx').trim(); g.fillRect(0, 0, w, h);
    if (bg) { const f = Math.max(w / bg.width, h / bg.height, .8); g.drawImage(bg, (w - bg.width * f) / 2, 0, bg.width * f, bg.height * f); }
    cut[size].forEach(([x, y, a, b, tx, ty]) => g.drawImage(words, x * k, y * k, a * k, b * k, tx, ty, a, b));
    return new Promise((ok, fail) => out.toBlob(b => b ? ok(b) : fail(new Error('Empty screenshot')), 'image/png'));
}
