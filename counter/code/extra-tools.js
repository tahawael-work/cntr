// --- extra tools: a window that lives in the taskbar ---
function showExtras(open) {
    if (!$('extraTools')) return;
    $('extraTools').hidden = !open;
    $('extraBtn').setAttribute('aria-pressed', open);
    $('extraBtn2').setAttribute('aria-pressed', open);
    localStorage.setItem('extraTools', open ? '1' : '0');
    if (open) { placeWindows(); toFront($('extraTools')); }
}
$('extraBtn').addEventListener('click', () => showExtras($('extraTools').hidden));
$('extraBtn2').addEventListener('click', () => { showExtras($('extraTools').hidden); showThemes(false); });
['extraClose', 'extraX'].forEach(id => $(id).addEventListener('click', () => showExtras(false)));
showExtras(localStorage.getItem('extraTools') === '1');
