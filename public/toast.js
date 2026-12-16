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

const GLYPHS = { caps: 'A', num: '1', scroll: '\u2195', insert: 'INS' };

let hideTimer = null;
let leaveTimer = null;
let isVisible = false;
let persistent = false;
let remainingMs = 2500;
let hideDeadline = 0;
let hovered = false;

function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function pauseHideTimer() {
  if (!hideTimer) return;
  remainingMs = Math.max(0, hideDeadline - Date.now());
  clearHideTimer();
  hideDeadline = 0;
}

function isCardHovered() {
  if (hovered) return true;
  try {
    return card.matches(':hover');
  } catch {
    return false;
  }
}

function setHovered(next) {
  hovered = !!next;
  card.classList.toggle('is-hovered', hovered);
  if (hovered) {
    if (isVisible) pauseHideTimer();
  } else if (isVisible && !hideTimer && !persistent) {
    scheduleHide(remainingMs);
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
    hideDeadline = 0;
    return;
  }
  const parsed = Number(ms);
  remainingMs = Math.max(200, Number.isFinite(parsed) ? parsed : 2500);
  // Hovering pauses the countdown; mouseleave resumes the remaining time.
  if (isCardHovered()) {
    hovered = true;
    hideDeadline = 0;
    return;
  }
  hideDeadline = Date.now() + remainingMs;
  hideTimer = setTimeout(() => {
    hideTimer = null;
    hideDeadline = 0;
    beginLeave();
  }, remainingMs);
}

function beginLeave() {
  if (!isVisible) return;
  isVisible = false;
  hovered = false;
  hideDeadline = 0;
  clearHideTimer();
  clearLeaveTimer();
  card.classList.remove('is-visible');
  card.classList.add('is-leaving');
  card.classList.remove('is-hovered');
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

  const key = payload.key === 'num' || payload.key === 'scroll' || payload.key === 'insert' ? payload.key : 'caps';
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
  if (api.onHover) api.onHover(setHovered);

  // Hover state comes from the main process cursor poll (toast:hover) and
  // these DOM listeners; the window hit-testing is owned by the main process
  // alone so the two sides can never disagree about whether clicks are active.
  card.addEventListener('mouseenter', () => {
    setHovered(true);
  });

  card.addEventListener('mouseleave', () => {
    setHovered(false);
  });

  // Clicking the toast body dismisses it just like the close button.
  card.addEventListener('click', () => {
    if (api.cancelPreview) api.cancelPreview();
    beginLeave();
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
