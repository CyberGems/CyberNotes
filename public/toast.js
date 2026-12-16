'use strict';

const api = window.lockToast;
const root = document.documentElement;
const card = document.getElementById('card');
const iconTile = document.getElementById('iconTile');
const iconGlyph = document.getElementById('iconGlyph');
const titleEl = document.getElementById('title');
const statePill = document.getElementById('statePill');
const settingsBtn = document.getElementById('settingsBtn');
const closeBtn = document.getElementById('closeBtn');

const GLYPHS = { caps: 'A', num: '1', scroll: '\u2195' };

let hideTimer = null;
let leaveTimer = null;
let isVisible = false;
let persistent = false;
let remainingMs = 2500;

function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function clearLeaveTimer() {
  if (leaveTimer) {
    clearTimeout(leaveTimer);
    leaveTimer = null;
  }
}

function applyTheme(payload) {
  for (const [key, value] of Object.entries(payload.themeVars || {})) {
    if (key.startsWith('--') && typeof value === 'string') {
      root.style.setProperty(key, value);
    }
  }
  root.dataset.scheme = payload.colorScheme === 'light' ? 'light' : 'dark';
  root.dataset.anchor = typeof payload.anchor === 'string' ? payload.anchor : 'top-right';
  root.dataset.animations = payload.animations === false ? 'off' : 'on';
  const opacity = Math.max(30, Math.min(100, Number(payload.opacity) || 80));
  root.style.setProperty('--toast-opacity', `${opacity}%`);
}

function scheduleHide(ms) {
  clearHideTimer();
  if (persistent) {
    remainingMs = 0;
    return;
  }
  const duration = Math.max(200, Number(ms) || 2500);
  remainingMs = duration;
  hideTimer = setTimeout(() => {
    hideTimer = null;
    beginLeave();
  }, duration);
}

function beginLeave() {
  if (!isVisible) return;
  isVisible = false;
  clearHideTimer();
  clearLeaveTimer();
  card.classList.remove('is-visible');
  card.classList.add('is-leaving');
  const animationsOff = root.dataset.animations === 'off';
  const delay = animationsOff ? 0 : 170;
  leaveTimer = setTimeout(() => {
    leaveTimer = null;
    card.classList.remove('is-leaving');
    if (api) api.hidden();
  }, delay);
}

function show(payload) {
  if (!payload) return;
  clearLeaveTimer();
  applyTheme(payload);

  const key = payload.key === 'num' || payload.key === 'scroll' ? payload.key : 'caps';
  const active = !!payload.active;
  const labels = payload.labels || {};

  card.dataset.key = key;
  card.classList.toggle('is-active', active);
  iconTile.dataset.key = key;
  iconGlyph.textContent = GLYPHS[key] || 'A';
  titleEl.textContent = labels[key] || key;
  statePill.textContent = active ? (labels.on || 'On') : (labels.off || 'Off');

  const showSettings = payload.showSettingsButton !== false;
  persistent = payload.persistent === true || Number(payload.durationMs) === 0;
  card.classList.toggle('has-close', persistent);
  settingsBtn.hidden = !showSettings;
  settingsBtn.tabIndex = showSettings ? 0 : -1;
  settingsBtn.setAttribute('aria-label', labels.settings || 'Settings');
  settingsBtn.title = labels.settings || 'Settings';
  // Timed toasts reveal the close button on hover; persistent ones keep it on screen.
  closeBtn.hidden = false;
  closeBtn.tabIndex = persistent ? 0 : -1;
  closeBtn.setAttribute('aria-label', labels.close || 'Close');
  closeBtn.title = labels.close || 'Close';

  // Restart the entrance animation even when a toast is already on screen.
  card.classList.remove('is-visible', 'is-leaving');
  void card.offsetWidth;
  isVisible = true;
  card.classList.add('is-visible');
  scheduleHide(payload.durationMs);
}

if (api) {
  api.onShow(show);

  card.addEventListener('mouseenter', () => {
    api.setInteractive(true);
    if (isVisible) clearHideTimer();
  });

  card.addEventListener('mouseleave', () => {
    api.setInteractive(false);
    if (isVisible && !hideTimer && !persistent) scheduleHide(remainingMs);
  });

  closeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (api.cancelPreview) api.cancelPreview();
    beginLeave();
  });

  settingsBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    clearHideTimer();
    clearLeaveTimer();
    isVisible = false;
    card.classList.remove('is-visible', 'is-leaving');
    api.openSettings();
  });
}
