// YT Ad Skipper — xử lý quảng cáo video trên youtube.com
// Cách làm: khi player có class "ad-showing" thì
//   1) bấm nút "Bỏ qua" nếu có
//   2) nếu không: tắt tiếng + tua nhanh + tua tới cuối video quảng cáo
//   3) hết quảng cáo thì trả lại tiếng/tốc độ của người dùng
(() => {
  'use strict';

  const LOG = (...a) => console.log('%c[YT-AdSkip]', 'color:#e11', ...a);

  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    'button.ytp-ad-skip-button-modern',
    '.videoAdUiSkipButton'
  ];

  let enabled = true;
  let inAd = false;
  let saved = null; // {muted, rate} của người dùng trước khi vào quảng cáo
  let skipped = 0;

  chrome.storage.local.get({ enabled: true, skipped: 0 }, (s) => {
    enabled = s.enabled;
    skipped = s.skipped;
  });
  chrome.storage.onChanged.addListener((ch) => {
    if (ch.enabled) enabled = ch.enabled.newValue;
  });

  function getPlayer() {
    return document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
  }

  function isAd(player) {
    return !!player && player.classList.contains('ad-showing');
  }

  function clickSkip() {
    for (const sel of SKIP_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        return true;
      }
    }
    return false;
  }

  function enterAd(video) {
    if (inAd) return;
    inAd = true;
    saved = { muted: video.muted, rate: video.playbackRate };
    LOG('vào quảng cáo, lưu trạng thái', saved);
  }

  function leaveAd(video) {
    if (!inAd) return;
    inAd = false;
    if (video && saved) {
      video.muted = saved.muted;
      video.playbackRate = saved.rate || 1;
    }
    saved = null;
    skipped += 1;
    chrome.storage.local.set({ skipped });
    LOG('hết quảng cáo, đã khôi phục. Tổng đã qua:', skipped);
  }

  function tick() {
    if (!enabled) return;
    const player = getPlayer();
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!player || !video) return;

    if (isAd(player)) {
      enterAd(video);

      // 1) bấm nút bỏ qua nếu có
      if (clickSkip()) return;

      // 2) không có nút: tắt tiếng, tua nhanh, nhảy tới cuối
      video.muted = true;
      video.playbackRate = 16;
      const d = video.duration;
      if (Number.isFinite(d) && d > 0 && video.currentTime < d - 0.1) {
        video.currentTime = d - 0.05;
      }
    } else {
      leaveAd(video);
    }
  }

  // Quan sát thay đổi class của player (nhanh hơn polling) + một vòng lặp dự phòng.
  function attach() {
    const player = getPlayer();
    if (!player || player.__ytAdSkipAttached) return !!player;
    player.__ytAdSkipAttached = true;
    new MutationObserver(tick).observe(player, { attributes: true, attributeFilter: ['class'] });
    LOG('đã gắn observer vào player');
    return true;
  }

  setInterval(() => {
    attach();
    tick();
  }, 300);

  // YouTube là SPA: đổi video không tải lại trang.
  document.addEventListener('yt-navigate-finish', () => {
    attach();
    tick();
  });
})();
