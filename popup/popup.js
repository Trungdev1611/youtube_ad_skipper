const DEFAULTS = { enabled: true, skipped: 0, optClick: true, optMute: false, optSpeed: false, optSeek: false };
const KEYS = ['enabled', 'optClick', 'optMute', 'optSpeed', 'optSeek'];
const countEl = document.getElementById('count');

chrome.storage.local.get(DEFAULTS, (s) => {
  for (const k of KEYS) document.getElementById(k).checked = !!s[k];
  countEl.textContent = s.skipped;
});

for (const k of KEYS) {
  document.getElementById(k).addEventListener('change', (e) => chrome.storage.local.set({ [k]: e.target.checked }));
}

document.getElementById('reset').addEventListener('click', () => {
  chrome.storage.local.set({ skipped: 0 });
  countEl.textContent = 0;
});
