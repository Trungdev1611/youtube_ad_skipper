// YT Ad Skipper — xử lý quảng cáo video trên youtube.com
// Khi player có class "ad-showing", tuỳ các ô bật/tắt trong popup, extension sẽ:
//   click : bấm nút "Bỏ qua" khi nó hiện
//   mute  : tắt tiếng quảng cáo
//   speed : tăng tốc quảng cáo 16x
//   seek  : nhảy tới cuối quảng cáo (dễ làm treo player, mặc định tắt)
// Cầu chì: nếu một quảng cáo kéo dài quá FUSE_MS mà extension còn can thiệp, nó tự dừng và trả lại tiếng/tốc độ cũ.
(() => {
  'use strict';

  const VERSION = '0.6';
  const FUSE_MS = 20000;

  const LOG = (...a) => console.log('%c[YT-AdSkip]', 'color:#e11', ...a);

  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    'button.ytp-ad-skip-button-modern',
    '.videoAdUiSkipButton'
  ];

  // Mặc định chỉ bật "click" — hành động ít rủi ro nhất. Bật thêm từng cái trong popup để thử.
  const DEFAULTS = { enabled: true, skipped: 0, optClick: true, optMute: false, optSpeed: false, optSeek: false };
  let opts = { ...DEFAULTS };

  let inAd = false;
  let adStartAt = 0;
  let fused = false;
  let saved = null; // {muted, rate} của người dùng trước khi vào quảng cáo
  let touched = { muted: false, rate: false };
  let lastClickAt = 0;
  let lastStateLog = 0;

  LOG('phiên bản', VERSION, 'đã nạp');

  chrome.storage.local.get(DEFAULTS, (s) => {
    opts = { ...DEFAULTS, ...s };
    LOG('tuỳ chọn:', JSON.stringify(pick(opts)));
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    for (const k of Object.keys(ch)) if (k in DEFAULTS && k !== 'skipped') opts[k] = ch[k].newValue;
    LOG('tuỳ chọn đổi:', JSON.stringify(pick(opts)));
  });

  function pick(o) {
    return { enabled: o.enabled, click: o.optClick, mute: o.optMute, speed: o.optSpeed, seek: o.optSeek };
  }

  function getPlayer() {
    return document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
  }

  function isAd(player) {
    return !!player && player.classList.contains('ad-showing');
  }

  function clickSkip() {
    for (const sel of SKIP_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && !btn.disabled && btn.getClientRects().length > 0) {
        const now = Date.now();
        if (now - lastClickAt < 1500) return true; // vừa bấm, đợi YouTube chuyển tiếp
        lastClickAt = now;
        LOG('thấy nút bỏ qua, bấm:', sel);
        btn.click();
        return true;
      }
    }
    return false;
  }

  function restore(video) {
    if (!video || !saved) return;
    if (touched.muted) video.muted = saved.muted;
    if (touched.rate) video.playbackRate = saved.rate || 1;
    touched = { muted: false, rate: false };
  }

  function enterAd(video) {
    if (inAd) return;
    inAd = true;
    fused = false;
    adStartAt = Date.now();
    saved = { muted: video.muted, rate: video.playbackRate };
    touched = { muted: false, rate: false };
    LOG('vào quảng cáo, lưu trạng thái', saved);
  }

  function leaveAd(video) {
    if (!inAd) return;
    inAd = false;
    restore(video);
    saved = null;
    opts.skipped = (opts.skipped || 0) + 1;
    chrome.storage.local.set({ skipped: opts.skipped });
    LOG('hết quảng cáo, đã khôi phục. Tổng đã qua:', opts.skipped);
  }

  function tick() {
    if (!opts.enabled) return;
    const player = getPlayer();
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!player || !video) return;

    if (!isAd(player)) {
      leaveAd(video);
      return;
    }

    enterAd(video);

    // Cầu chì: quảng cáo quá lâu thì thôi can thiệp (chỉ còn bấm nút Bỏ qua nếu bật).
    if (!fused && Date.now() - adStartAt > FUSE_MS) {
      fused = true;
      restore(video);
      LOG('CẦU CHÌ: quảng cáo kéo dài quá', FUSE_MS / 1000, 's, dừng tắt tiếng/tăng tốc/tua và trả lại trạng thái cũ');
    }

    if (opts.optClick && clickSkip()) return;
    if (fused) return;

    if (opts.optMute) {
      video.muted = true;
      touched.muted = true;
    } else if (touched.muted) {
      video.muted = saved.muted;
      touched.muted = false;
    }

    if (opts.optSpeed) {
      if (video.playbackRate !== 16) video.playbackRate = 16;
      touched.rate = true;
    } else if (touched.rate) {
      video.playbackRate = saved.rate || 1;
      touched.rate = false;
    }

    if (opts.optSeek) {
      const d = video.duration;
      if (Number.isFinite(d) && d > 0 && video.currentTime < d - 0.1) video.currentTime = d - 0.05;
    }

    const now = Date.now();
    if (now - lastStateLog > 1000) {
      lastStateLog = now;
      LOG(`trạng thái quảng cáo: t=${video.currentTime.toFixed(1)} / dài=${video.duration} | tốc độ=${video.playbackRate} | muted=${video.muted} | paused=${video.paused}`);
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
