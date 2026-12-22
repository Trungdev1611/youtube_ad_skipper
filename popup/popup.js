const enabledEl = document.getElementById('enabled');
const countEl = document.getElementById('count');

chrome.storage.local.get({ enabled: true, skipped: 0 }, (s) => {
  enabledEl.checked = s.enabled;
  countEl.textContent = s.skipped;
});

enabledEl.addEventListener('change', () => chrome.storage.local.set({ enabled: enabledEl.checked }));
document.getElementById('reset').addEventListener('click', () => {
  chrome.storage.local.set({ skipped: 0 });
  countEl.textContent = 0;
});
