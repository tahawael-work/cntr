// MySpace: the name, the calls, the score and the details, on the page's own wallpaper
async function drawSpaceShot(tool) {
    const size = root.dataset.size, [W, H] = size === 'half' ? [960, 950] : [1360, 746], k = 2, css = getComputedStyle(root);
    const skip = ['breaks', 'extraTools', 'daysWin', 'spaceFront', 'clock2', 'seek', 'picFiles'], hide = ['nav', 'belt', 'f-breaks', 'f-days', 'pic-wrap', 'redo-btn', 'menubar'];
    const words = await tool.toCanvas(document.querySelector('.lmaoaoa'), {
        pixelRatio: k, width: W, height: H, ...await shotFonts(),
        style: { zoom: 1, margin: 0, transform: 'none', width: `${W}px`, height: `${H}px` },
        filter: node => {
            if (node.classList?.contains('aero-back') || node.id === 'picBox') return true;
            if (node.closest?.('#picBox') && !node.classList.contains('on')) return false;
            return !node.dataset || !('noShot' in node.dataset) && !skip.includes(node.id) && !hide.some(c => node.classList?.contains(c));
        }
    });
    const load = name => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = fail; i.src = css.getPropertyValue(name).match(/url\(["']?(.+?)["']?\)/)[1]; });
    const [bg, sticker] = await Promise.all([load('--s-bg').catch(() => null), load('--s-sk').catch(() => null)]);
    const w = 960, h = 508, top = 48, out = document.createElement('canvas');
    out.width = w * k; out.height = h * k;
    const g = out.getContext('2d');
    g.scale(k, k);
    g.fillStyle = css.getPropertyValue('--s-ln').trim(); g.fillRect(0, 0, w, h);
    if (bg) { g.filter = css.getPropertyValue('--s-bgf').trim(); g.drawImage(bg, -90, root.dataset.look === 'goth' ? -173 : -top, 1440, 1440 * bg.height / bg.width); g.filter = 'none'; }
    g.drawImage(words, 0, top * k, w * k, h * k, 0, 0, w, h);
    if (sticker) { const b = 84 * sticker.height / Math.max(sticker.width, sticker.height), a = b * sticker.width / sticker.height; g.save(); g.translate(300, 460); g.rotate(.14); g.drawImage(sticker, -a / 2, -b / 2, a, b); g.restore(); }
    return new Promise((ok, fail) => out.toBlob(b => b ? ok(b) : fail(new Error('Empty screenshot')), 'image/png'));
}
