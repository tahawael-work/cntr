// The layout's fonts for a screenshot, only the letters on the page. The whole fonts are hundreds of files
async function shotFonts() {
    // Leaves out the colour lists (--s-...), they'd be repeated on every element. Only the drawings need a few of them
    const drawn = new Set([...document.querySelectorAll('.lmaoaoa svg [fill*="var("], .lmaoaoa svg [stroke*="var("]')].flatMap(e => `${e.getAttribute('fill')} ${e.getAttribute('stroke')}`.match(/--[\w-]+/g) || []));
    const plain = { includeStyleProperties: [...getComputedStyle(root)].filter(name => !name.startsWith('--') || drawn.has(name)) };
    const letters = [...new Set(document.querySelector('.lmaoaoa').textContent + Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '\u2212\u2022\u2665\u00b7\u2713\u271d\u2605\u25cf')].filter(c => c >= ' ').join('');
    try {
        const css = await Promise.all((LOOK_FONTS[root.dataset.look] || []).map(async f => {
            const answer = await fetch(`https://fonts.googleapis.com/css2?family=${f.replaceAll(' ', '+')}&text=${encodeURIComponent(letters)}`, { signal: AbortSignal.timeout(8000) });
            if (!answer.ok) throw new Error(`Fonts: ${answer.status}`);
            let text = await answer.text();
            for (const [whole, url] of [...text.matchAll(/url\(["']?(https:[^"')]+)["']?\)/g)]) {
                const file = await fetch(url, { signal: AbortSignal.timeout(8000) });
                if (!file.ok) throw new Error(`Font: ${file.status}`);
                const data = await file.blob().then(b => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(b); }));
                text = text.replace(whole, `url(${data})`);
            }
            return text;
        }));
        return { ...plain, fontEmbedCSS: css.join('\n') };
    } catch (error) {
        console.warn('Short fonts not loaded, the screenshot takes the long way: ', error);
        return plain;
    }
}
