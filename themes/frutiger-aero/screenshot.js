// Frutiger Aero: the picture, the score and the extras, on their own piece of the player
async function drawAeroShot(tool) {
    const half = root.dataset.size === 'half', late = root.dataset.dream === 'late', css = getComputedStyle(root);
    const [W, H] = half ? [936, 900] : [1264, 826], k = 2;
    const box = half ? { s: [24, 72, 484, 360], r: [522, 330, 390, 266], c: [522, 610, 390, 124] } : { s: [344, 74, 484, 360], r: [846, 74, 384, 586], c: [344, 452, 484, 208] };
    const tall = Math.max(half ? 44 + 360 : 360 + 14 + 208, half ? 266 + 14 + 124 : 586), wide = 484 + 14 + box.r[2];
    const to = half ? { s: [0, 44], r: [498, 0], c: [498, 280] } : { s: [0, 0], c: [0, 374], r: [498, 0] };
    const words = await tool.toCanvas(document.querySelector('.lmaoaoa'), {
        pixelRatio: k, width: W, height: H,
        style: { zoom: 1, margin: 0, transform: 'none', width: `${W}px`, height: `${H}px` },
        filter: node => !node.dataset || !('noShot' in node.dataset) && !['breaks', 'daysWin', 'extraTools'].includes(node.id) && !node.classList?.contains('aero-front')
    });
    const load = src => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = fail; i.src = src; });
    const link = name => css.getPropertyValue(name).match(/url\(["']?(.+?)["']?\)/)[1];
    const [sky, pic] = await Promise.all([load(link(late ? '--water-late' : '--water-day')).catch(() => null), load(document.querySelector('#picBox .on')?.src).catch(() => null)]);
    const edge = 22, air = 34, w = wide + 2 * (edge + air), h = tall + 2 * (edge + air), out = document.createElement('canvas');
    out.width = w * k; out.height = h * k;
    const g = out.getContext('2d');
    g.scale(k, k);
    const cover = (img, x, y, a, b) => { const f = Math.max(a / img.width, b / img.height); g.drawImage(img, x + (a - img.width * f) / 2, y + (b - img.height * f) / 2, img.width * f, img.height * f); };
    const round = (x, y, a, b, r) => { g.beginPath(); g.roundRect(x, y, a, b, r); };
    g.fillStyle = late ? '#0a2a5c' : '#1487d8'; g.fillRect(0, 0, w, h);
    if (sky) cover(sky, 0, 0, w, h);
    const plastic = g.createLinearGradient(0, air, 0, h - air);
    (late ? ['rgba(150,185,225,.60)', 'rgba(50,84,130,.55)'] : ['rgba(255,255,255,.86)', 'rgba(170,220,250,.60)']).forEach((c, i) => plastic.addColorStop(i, c));
    g.shadowColor = 'rgba(0,36,84,.5)'; g.shadowBlur = 40; g.shadowOffsetY = 12;
    round(air, air, w - 2 * air, h - 2 * air, 30); g.fillStyle = plastic; g.fill();
    g.shadowColor = 'transparent'; g.lineWidth = 2; g.strokeStyle = late ? 'rgba(176,208,240,.5)' : 'rgba(255,255,255,.95)'; g.stroke();
    Object.entries(to).forEach(([name, [x, y]]) => {
        const [sx, sy, a, b] = box[name]; x += air + edge; y += air + edge;
        g.save(); round(x, y, a, b, 14); g.clip();
        if (name === 's' && pic) { cover(pic, x, y, a, b); const dark = g.createLinearGradient(0, y + b - 190, 0, y + b); dark.addColorStop(0, 'rgba(0,50,110,0)'); dark.addColorStop(1, 'rgba(0,46,104,.6)'); g.fillStyle = dark; }
        else g.fillStyle = late ? 'rgba(5,16,42,.82)' : 'rgba(10,84,172,.74)';
        g.fillRect(x, y, a, b);
        g.drawImage(words, sx * k, sy * k, a * k, b * k, x, y, a, b);
        g.restore(); round(x, y, a, b, 14); g.lineWidth = 1.500; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
    });
    if (half) { g.fillStyle = late ? '#eaf4ff' : '#0d3257'; g.font = "700 22px 'Segoe UI', 'Open Sans', sans-serif"; g.textAlign = 'center'; g.fillText($('app-title-h1').textContent, air + edge + 242, air + edge + 24, 470); }
    return new Promise((ok, fail) => out.toBlob(b => b ? ok(b) : fail(new Error('Empty screenshot')), 'image/png'));
}
