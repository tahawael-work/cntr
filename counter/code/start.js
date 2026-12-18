// ------------------------------------------------------------------
// Account / sequence box
// ------------------------------------------------------------------
const fields = ['accNum', 'seqNum'];
const checks = ['pay', 'full', 'rem'];

function logData() {
    if (fields.some(id => !$(id).value.trim())) return;
    console.log({
        ...Object.fromEntries(fields.map(id => [id, $(id).value])),
        ...Object.fromEntries(checks.map(id => [id, $(`chk-${id}`).checked])),
    });
    fields.forEach(id => { $(id).value = ''; });
    checks.forEach(id => { $(`chk-${id}`).checked = false; });
}
fields.forEach(id => $(id).addEventListener('keydown', e => e.key === 'Enter' && logData()));

// ------------------------------------------------------------------
// "Last updated" clock
// ------------------------------------------------------------------
function updateTimer() {
    const diff = Math.max(0, Math.floor((Date.now() - lastUpdateTimestamp) / 1000));
    const pad = n => String(n).padStart(2, '0');
    const offline = cloudBlocked && localStorage.getItem('loggedInUserId');
    $('last-updated').textContent = offline ? 'Not syncing, saved here only'
        : `Updated ${pad(Math.floor(diff / 3600))}:${pad(Math.floor(diff % 3600 / 60))}:${pad(diff % 60)} ago`;
}
setInterval(updateTimer, 1000);

// ------------------------------------------------------------------
// Start
// ------------------------------------------------------------------
(function dropNameFromUrl() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('name')) return;
    url.searchParams.delete('name');
    window.history.replaceState({}, document.title, url);
})();

applyMotion();
['version', 'version2'].forEach(id => { if ($(id)) $(id).textContent = VERSION; });
applyTheme(localStorage.getItem('theme'));
setLeftVisibility(true);       // every window has its own – now
updateEstimation();
updateUI();
updateTimer();
loadData();
setTimeout(() => root.classList.remove('enter'), 1600);
