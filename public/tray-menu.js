'use strict';

const ICONS = {
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/></svg>',

  window: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="10" y1="4" x2="10" y2="8"/><line x1="2" y1="8" x2="22" y2="8"/><line x1="6" y1="4" x2="6" y2="8"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  quit: '<svg viewBox="0 0 24 24"><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/><path d="M12 3v9"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.2 9a3 3 0 1 1 5.6 1c0 2-2.8 2.3-2.8 4"/><path d="M12 18h.01"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 2.5 2.5"/><path d="m18.5 4.5 2 2"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  chevronLeft: '<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
  arrowRight: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  diamond: '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="M9 3l3 6 3-6"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M3 4.5A2.5 2.5 0 0 1 5.5 2H11v18H5.5A2.5 2.5 0 0 0 3 22.5z"/><path d="M21 4.5A2.5 2.5 0 0 0 18.5 2H13v18h5.5a2.5 2.5 0 0 1 2.5 2.5z"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1"/></svg>',
  bug: '<svg viewBox="0 0 24 24"><path d="m8 2 1.9 1.9"/><path d="M14.1 3.9 16 2"/><path d="M9 7.1v-1a3 3 0 0 1 6 0v1"/><path d="M12 20c-2.8 0-5-2.2-5-5v-3a5 5 0 0 1 10 0v3c0 2.8-2.2 5-5 5z"/><path d="M4 13h3"/><path d="M17 13h3"/><path d="M5 19h3"/><path d="M16 19h3"/><path d="M5 7h3"/><path d="M16 7h3"/></svg>',
  clipboard: '<svg viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h4"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.9-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M8 3h8l-1 5 3 3v2H6v-2l3-3z"/><path d="M12 13v8"/></svg>',
  keyboard: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6.5 9.5h.01M10 9.5h.01M14 9.5h.01M17.5 9.5h.01M6.5 13h.01M10 13h.01M14 13h.01M17.5 13h.01M8.5 15.5h7"/></svg>',
  sticky: '<svg viewBox="0 0 24 24"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8l-5-5z"/><path d="M15 3v5h5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  apps: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
};

const api = window.trayMenu;
const root = document.getElementById('root');
const stageEl = document.getElementById('stage');
const cardEl = document.getElementById('card');
const headEl = document.getElementById('head');
const groupEl = document.getElementById('group');
const exitGroupEl = document.getElementById('exitGroup');
const flyoutHelpEl = document.getElementById('flyoutHelp');
const flyoutSuiteEl = document.getElementById('flyoutSuite');

const HOVER_OPEN_MS = 120;
const HOVER_SWITCH_MS = 60;
const HOVER_CLOSE_MS = 220;

let currentState = null;
let activeFlyout = null;
let hoverOpenTimer = null;
let hoverCloseTimer = null;
let isPointerInsideTrigger = false;
let isPointerInsideFlyout = false;
const flyoutTriggers = new Map();

const FALLBACKS = {
  es: {
    help: 'Ayuda',
    star: 'Dar una estrella en GitHub',
    newSticky: 'Nueva nota flotante',
    pin: 'Mantener visible en la bandeja...',
    shortcuts: 'Atajos de teclado',
    setPassword: 'Configurar contraseña...',
    docs: 'Documentación online',
    faq: 'Preguntas frecuentes',
    changelog: 'Registro de cambios',
    reportIssue: 'Reportar un problema',
    copyDiagnostics: 'Copiar info de diagnóstico',
    website: 'Sitio web oficial',
    donate: 'Donar',
    about: 'Acerca de CyberNotes...',
    updates: 'Buscar actualizaciones...',
    suite: 'Más de CyberGems',
    viewAll: 'Más detalles online…',
  },
  en: {
    help: 'Help',
    star: 'Star on GitHub',
    newSticky: 'New floating note',
    pin: 'Keep visible in tray...',
    shortcuts: 'Keyboard shortcuts',
    setPassword: 'Set password...',
    docs: 'Online documentation',
    faq: 'FAQ',
    changelog: 'Changelog',
    reportIssue: 'Report an issue',
    copyDiagnostics: 'Copy diagnostic info',
    website: 'Official website',
    donate: 'Donate',
    about: 'About CyberNotes...',
    updates: 'Check for updates...',
    suite: 'More from CyberGems',
    viewAll: 'More details online…',
  },
};

function t(key) {
  const lang = currentState && currentState.lang === 'es' ? 'es' : 'en';
  return FALLBACKS[lang][key];
}

function getFlyoutSide() {
  return currentState && currentState.flyoutSide === 'right' ? 'right' : 'left';
}

function getFlyoutElement(kind) {
  if (kind === 'help') return flyoutHelpEl;
  if (kind === 'suite') return flyoutSuiteEl;
  return null;
}

function clearHoverTimers() {
  if (hoverOpenTimer) {
    clearTimeout(hoverOpenTimer);
    hoverOpenTimer = null;
  }
  if (hoverCloseTimer) {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = null;
  }
}

function setActiveFlyout(kind) {
  if (kind === 'suite' && !(currentState && currentState.suite && Array.isArray(currentState.suite.apps) && currentState.suite.apps.length > 0)) {
    kind = null;
  }
  activeFlyout = kind;

  if (root) {
    root.classList.toggle('help-view', activeFlyout === 'help');
    root.classList.toggle('suite-view', activeFlyout === 'suite');
  }

  for (const flyoutKind of ['help', 'suite']) {
    const el = getFlyoutElement(flyoutKind);
    const isOpen = activeFlyout === flyoutKind;
    if (el) {
      el.classList.toggle('is-open', isOpen);
      el.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    }
    const trigger = flyoutTriggers.get(flyoutKind);
    if (trigger) {
      trigger.classList.toggle('is-flyout-open', isOpen);
      trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }
  }
}

function scheduleFlyoutOpen(kind, immediate) {
  if (hoverCloseTimer) {
    clearTimeout(hoverCloseTimer);
    hoverCloseTimer = null;
  }
  if (hoverOpenTimer) {
    clearTimeout(hoverOpenTimer);
    hoverOpenTimer = null;
  }
  if (immediate) {
    setActiveFlyout(kind);
    return;
  }
  const delay = activeFlyout && activeFlyout !== kind ? HOVER_SWITCH_MS : HOVER_OPEN_MS;
  hoverOpenTimer = setTimeout(() => {
    hoverOpenTimer = null;
    setActiveFlyout(kind);
  }, delay);
}

function scheduleFlyoutClose() {
  if (hoverOpenTimer) {
    clearTimeout(hoverOpenTimer);
    hoverOpenTimer = null;
  }
  if (!activeFlyout) return;
  if (hoverCloseTimer) clearTimeout(hoverCloseTimer);
  hoverCloseTimer = setTimeout(() => {
    hoverCloseTimer = null;
    if (!isPointerInsideTrigger && !isPointerInsideFlyout) {
      setActiveFlyout(null);
    }
  }, HOVER_CLOSE_MS);
}

function makeSeparator() {
  const separator = document.createElement('div');
  separator.className = 'submenu-divider';
  separator.setAttribute('role', 'separator');
  return separator;
}

function makeDivider() {
  const divider = document.createElement('div');
  divider.className = 'divider';
  return divider;
}

function makeItem(def) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'item' + (def.danger ? ' danger' : '') + (def.tone ? ' ' + def.tone : '') + (def.pill ? ' pill-action' : '');
  btn.setAttribute('role', 'menuitem');

  const iconSpan = document.createElement('span');
  iconSpan.className = 'icon';
  if (def.img) {
    const img = document.createElement('img');
    img.className = 'app-icon';
    img.src = def.img;
    img.alt = '';
    img.draggable = false;
    img.addEventListener('error', () => {
      img.remove();
      // Suite (stacked) items fall back to the diamond brand icon; any
      // other imaged item falls back to its declared icon.
      iconSpan.innerHTML = ICONS[def.stacked ? 'diamond' : (def.icon || 'diamond')] || ICONS.diamond || '';
    }, { once: true });
    iconSpan.appendChild(img);
  } else {
    iconSpan.innerHTML = ICONS[def.icon] || '';
  }

  const label = document.createElement('span');
  if (def.stacked && def.desc && String(def.desc).trim()) {
    label.className = 'stacked-label';
    const name = document.createElement('span');
    name.className = 'label';
    name.textContent = def.label;
    const sub = document.createElement('span');
    sub.className = 'sub-desc';
    sub.textContent = String(def.desc).trim();
    label.appendChild(name);
    label.appendChild(sub);
  } else {
    label.className = 'label';
    label.textContent = def.label;
  }

  btn.appendChild(iconSpan);
  btn.appendChild(label);

  if (def.trailingIcon && ICONS[def.trailingIcon]) {
    const trailing = document.createElement('span');
    trailing.className = 'trailing-icon';
    trailing.innerHTML = ICONS[def.trailingIcon];
    trailing.setAttribute('aria-hidden', 'true');
    btn.appendChild(trailing);
  }

  if (def.shortcut && String(def.shortcut).trim()) {
    const sc = document.createElement('span');
    sc.className = 'shortcut';
    sc.textContent = String(def.shortcut).trim();
    btn.appendChild(sc);
  }

  if (def.flyout) {
    btn.dataset.flyout = def.flyout;
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', activeFlyout === def.flyout ? 'true' : 'false');
    btn.classList.toggle('is-flyout-open', activeFlyout === def.flyout);
    flyoutTriggers.set(def.flyout, btn);

    btn.addEventListener('pointerenter', () => {
      isPointerInsideTrigger = true;
      scheduleFlyoutOpen(def.flyout, false);
    });
    btn.addEventListener('pointerleave', () => {
      isPointerInsideTrigger = false;
      scheduleFlyoutClose();
    });
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clearHoverTimers();
      setActiveFlyout(activeFlyout === def.flyout ? null : def.flyout);
    });
  } else {
    if (!def.inFlyout) {
      btn.addEventListener('pointerenter', () => {
        if (hoverOpenTimer) {
          clearTimeout(hoverOpenTimer);
          hoverOpenTimer = null;
        }
        scheduleFlyoutClose();
      });
    }
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (api && typeof api.action === 'function') {
        api.action(def.action);
      }
    });
  }

  return btn;
}

const BRAND_ICON_SVG = '<svg class="head-icon" viewBox="0 0 1400 1400" fill-rule="evenodd" clip-rule="evenodd" aria-hidden="true" focusable="false"><path fill="var(--brand-base, #11161f)" d="M823 36l42 74 317 0c42,0 81,14 109,41 10,9 24,30 31,43 7,15 13,41 13,62l0 852c0,78 -63,122 -119,179 -60,59 -92,112 -186,112l-808 0c-90,0 -159,-60 -159,-146l0 -994c0,-88 66,-149 152,-149l319 0 65 -74 224 0z"/><path fill="var(--brand-mid, #249bb3)" d="M1050 1305l-21 0 0 -154c0,-36 25,-60 46,-60l169 0c0,47 -40,73 -85,119 -19,19 -85,95 -109,95zm-112 -170l0 170 -732 0c-37,0 -53,-31 -53,-70l0 -986c0,-30 19,-63 47,-63l302 0c0,52 36,71 87,71l218 0c52,0 86,-19 88,-71l302 0c29,0 47,34 47,69l0 742 -147 0c-92,0 -159,64 -159,138zm-436 -1043l-287 0c-86,0 -152,62 -152,151l0 1008c0,87 69,148 159,148l807 0c93,0 125,-53 186,-114 56,-57 119,-102 119,-181l0 -864c0,-21 -7,-47 -13,-62 -7,-14 -21,-35 -31,-45 -29,-26 -67,-41 -109,-41 -87,0 -199,0 -286,0 -1,-33 -51,-65 -97,-65 -66,0 -133,0 -199,0 -60,1 -96,26 -97,65z"/><path fill="var(--brand-line, #e6e8ec)" d="M331 517c0,30 13,53 49,53l636 0c67,0 67,-94 0,-94l-636 0c-24,0 -49,17 -49,41z"/><path fill="var(--brand-line, #e6e8ec)" d="M331 746c0,28 21,47 40,47l654 0c54,0 54,-91 0,-91l-654 0c-16,0 -40,16 -40,44z"/><path fill="var(--brand-line, #e6e8ec)" d="M331 965c0,31 13,53 49,53l328 0c67,0 66,-63 39,-83 -10,-8 -20,-11 -36,-11l-327 0c-17,0 -27,3 -37,11 -8,6 -16,17 -16,30z"/><rect fill="var(--brand-base, #11161f)" x="583" y="91" width="230" height="104" rx="38" ry="38"/></svg>';

function renderHead() {
  headEl.replaceChildren();
  headEl.setAttribute('role', 'button');
  headEl.setAttribute('tabindex', '0');
  headEl.setAttribute('aria-label', t('about'));
  headEl.title = t('about');
  headEl.insertAdjacentHTML('beforeend', BRAND_ICON_SVG);
  const title = document.createElement('span');
  title.className = 'head-title';
  const prefix = document.createElement('span');
  prefix.className = 'head-brand-prefix';
  prefix.textContent = 'Cyber';
  const suffix = document.createElement('span');
  suffix.className = 'head-brand-suffix';
  suffix.textContent = 'Notes';
  title.append(prefix, suffix);
  const version = currentState.version || '';
  if (version) {
    const ver = document.createElement('span');
    ver.className = 'head-ver';
    ver.textContent = 'v' + version;
    title.appendChild(ver);
  }
  if (currentState.dev) {
    const devChip = document.createElement('span');
    devChip.className = 'head-dev';
    devChip.textContent = 'Dev';
    title.appendChild(devChip);
  }
  headEl.appendChild(title);
}

function renderMainView() {
  flyoutTriggers.clear();
  const chevronIcon = getFlyoutSide() === 'left' ? 'chevronLeft' : 'chevron';
  const items = [
    makeItem({ action: 'toggle', icon: 'window', label: currentState.showLabel, shortcut: currentState.shortcut || '' })
  ];

  if (currentState.stickyCount > 0) {
    items.push(
      makeItem({ action: 'toggle-sticky', icon: 'sticky', label: currentState.toggleStickyLabel, shortcut: currentState.stickyShortcut || '' })
    );
  }

  items.push(
    makeItem({ action: 'new-sticky', icon: 'plus', label: currentState.newStickyLabel || t('newSticky') })
  );

  if (currentState.canLock) {
    items.push(makeItem({ action: 'lock', icon: 'lock', label: currentState.lockLabel }));
  }

  items.push(
    makeItem({ action: 'settings', icon: 'settings', label: currentState.settingsLabel }),
    makeItem({ flyout: 'help', icon: 'help', label: (currentState.help && currentState.help.label) || t('help'), trailingIcon: chevronIcon })
  );
  if (currentState.suite && Array.isArray(currentState.suite.apps) && currentState.suite.apps.length > 0) {
    items.push(
      makeItem({ flyout: 'suite', icon: 'diamond', label: currentState.suite.label || t('suite'), trailingIcon: chevronIcon })
    );
  }

  groupEl.replaceChildren(...items);
  exitGroupEl.replaceChildren(
    makeItem({ action: 'quit', icon: 'quit', label: currentState.exitLabel, danger: true })
  );
}

function renderHelpFlyout() {
  const help = currentState.help || {};
  const group = document.createElement('div');
  group.className = 'group';
  group.append(
    makeItem({ action: 'help-set-password', icon: 'key', label: help.setPasswordLabel || t('setPassword'), inFlyout: true }),
    makeSeparator(),
    makeItem({ action: 'help-shortcuts', icon: 'keyboard', label: help.shortcutsLabel || t('shortcuts'), inFlyout: true }),
    makeItem({ action: 'help-docs', icon: 'book', label: help.docsLabel || t('docs'), inFlyout: true }),
    makeItem({ action: 'help-faq', icon: 'help', label: help.faqLabel || t('faq'), inFlyout: true }),
    makeItem({ action: 'help-changelog', icon: 'tag', label: help.changelogLabel || t('changelog'), inFlyout: true }),
    makeItem({ action: 'help-report-issue', icon: 'bug', label: help.reportIssueLabel || t('reportIssue'), inFlyout: true }),
    makeItem({ action: 'help-copy-diagnostics', icon: 'clipboard', label: help.copyDiagnosticsLabel || t('copyDiagnostics'), inFlyout: true }),
    makeSeparator(),
    makeItem({ action: 'help-star', icon: 'star', label: (currentState && currentState.starLabel) || t('star'), inFlyout: true }),
    makeItem({ action: 'help-website', icon: 'diamond', label: help.websiteLabel || t('website'), inFlyout: true }),
    makeItem({ action: 'help-donate', icon: 'heart', label: help.donateLabel || t('donate'), tone: 'donate', inFlyout: true }),
    makeSeparator(),
    makeItem({ action: 'help-pin', icon: 'pin', label: help.pinLabel || t('pin'), inFlyout: true }),
    makeSeparator(),
    makeItem({ action: 'help-check-updates', icon: 'download', label: help.updatesLabel || t('updates'), inFlyout: true }),
    makeItem({ action: 'help-about', icon: 'about', label: help.aboutLabel || t('about'), inFlyout: true })
  );

  flyoutHelpEl.replaceChildren(group);
}

function renderSuiteFlyout() {
  const suite = currentState.suite || {};
  const apps = Array.isArray(suite.apps) ? suite.apps : [];
  if (apps.length === 0) {
    flyoutSuiteEl.replaceChildren();
    return;
  }

  const head = document.createElement('div');
  head.className = 'flyout-head';
  const brand = document.createElement('button');
  brand.type = 'button';
  brand.className = 'head-brand';
  brand.setAttribute('aria-label', 'CyberGems');
  brand.title = 'CyberGems';
  const logo = document.createElement('img');
  logo.className = 'brand-logo';
  logo.src = 'cybergems-logo.svg';
  logo.alt = '';
  logo.draggable = false;
  logo.addEventListener('error', () => {
    if (!logo.src.endsWith('.png')) logo.src = 'cybergems-logo.png';
  }, { once: true });
  brand.appendChild(logo);
  const brandText = document.createElement('span');
  brandText.textContent = 'CyberGems';
  brand.appendChild(brandText);
  brand.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (api && typeof api.action === 'function') {
      api.action('suite-home');
    }
  });
  head.appendChild(brand);

  const group = document.createElement('div');
  group.className = 'group';
  group.append(
    ...apps.map((a) => makeItem({ action: a.action, img: a.img, icon: 'diamond', label: a.name, desc: a.desc, stacked: true, inFlyout: true })),
    makeSeparator(),
    makeItem({ action: 'suite-view-all', icon: 'arrowRight', label: suite.viewAllLabel || t('viewAll'), pill: true, inFlyout: true })
  );

  flyoutSuiteEl.replaceChildren(head, makeDivider(), group);
}

let revealRaf = null;

function cancelPendingReveal() {
  if (revealRaf !== null) { cancelAnimationFrame(revealRaf); revealRaf = null; }
}

function sendMeasuredReady(prepared) {
  if (stageEl) void stageEl.offsetWidth;
  const cardRect = cardEl ? cardEl.getBoundingClientRect() : root.getBoundingClientRect();
  if (cardRect.width < 8 || cardRect.height < 8) return;
  const helpH = flyoutHelpEl ? flyoutHelpEl.getBoundingClientRect().height : 0;
  const hasSuite = currentState && currentState.suite && Array.isArray(currentState.suite.apps) && currentState.suite.apps.length > 0;
  const suiteH = hasSuite && flyoutSuiteEl ? flyoutSuiteEl.getBoundingClientRect().height : 0;
  const maxHeight = Math.ceil(Math.max(cardRect.height, helpH, suiteH));
  api.ready({ width: Math.ceil(cardRect.width), height: maxHeight, prepared: Boolean(prepared) });
}

function reportReady(prepared) {
  sendMeasuredReady(prepared);
}

function renderView(prepared = false) {
  if (!currentState) return;
  if (stageEl) {
    stageEl.dataset.flyoutSide = getFlyoutSide();
    stageEl.dataset.verticalAlign = currentState.verticalAlign === 'top' ? 'top' : 'bottom';
  }
  renderHead();
  renderMainView();
  renderHelpFlyout();
  renderSuiteFlyout();
  setActiveFlyout(activeFlyout);
  reportReady(prepared);
}

function applyState(state) {
  currentState = state;
  const theme = state?.theme || 'cyber-dark';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark';
  for (const [key, value] of Object.entries(state?.themeVars || {})) {
    if (key.startsWith('--') && typeof value === 'string') {
      document.documentElement.style.setProperty(key, value);
    }
  }
  if (state && state.resetView) {
    clearHoverTimers();
    isPointerInsideTrigger = false;
    isPointerInsideFlyout = false;
    activeFlyout = null;
  }
  renderView(Boolean(state && state.prepareReveal));
}

function getFocusableItems(container) {
  if (!container) return [];
  return [...container.querySelectorAll('.item')];
}

for (const flyoutEl of [flyoutHelpEl, flyoutSuiteEl]) {
  if (!flyoutEl) continue;
  flyoutEl.addEventListener('pointerenter', () => {
    isPointerInsideFlyout = true;
    if (hoverCloseTimer) {
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = null;
    }
  });
  flyoutEl.addEventListener('pointerleave', () => {
    isPointerInsideFlyout = false;
    scheduleFlyoutClose();
  });
  flyoutEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
}

document.addEventListener('pointerdown', (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  if (cardEl && cardEl.contains(target)) return;
  const openFlyout = activeFlyout ? getFlyoutElement(activeFlyout) : null;
  if (openFlyout && openFlyout.contains(target)) return;
  if (api && typeof api.hide === 'function') {
    api.hide();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    clearHoverTimers();
    if (activeFlyout) {
      const closed = activeFlyout;
      setActiveFlyout(null);
      const trigger = flyoutTriggers.get(closed);
      if (trigger) trigger.focus();
    } else if (api && typeof api.hide === 'function') {
      api.hide();
    }
    return;
  }

  const flyoutSide = getFlyoutSide();
  const openKey = flyoutSide === 'left' ? 'ArrowLeft' : 'ArrowRight';
  const closeKey = flyoutSide === 'left' ? 'ArrowRight' : 'ArrowLeft';
  const activeEl = document.activeElement instanceof Element ? document.activeElement : null;

  if (e.key === openKey && activeEl) {
    const flyoutKind = activeEl.getAttribute('data-flyout');
    if (flyoutKind === 'help' || flyoutKind === 'suite') {
      e.preventDefault();
      clearHoverTimers();
      setActiveFlyout(flyoutKind);
      const items = getFocusableItems(getFlyoutElement(flyoutKind));
      if (items.length > 0) items[0].focus();
      return;
    }
  }

  if (e.key === closeKey && activeFlyout) {
    const openEl = getFlyoutElement(activeFlyout);
    if (openEl && activeEl && openEl.contains(activeEl)) {
      e.preventDefault();
      const prev = activeFlyout;
      setActiveFlyout(null);
      const trigger = flyoutTriggers.get(prev);
      if (trigger) trigger.focus();
      return;
    }
  }

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const openEl = activeFlyout ? getFlyoutElement(activeFlyout) : null;
    const container = openEl && activeEl && openEl.contains(activeEl) ? openEl : cardEl;
    const items = getFocusableItems(container);
    if (items.length === 0) return;
    const idx = activeEl ? items.indexOf(activeEl) : -1;
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = idx === -1 ? (delta > 0 ? 0 : items.length - 1) : (idx + delta + items.length) % items.length;
    items[nextIdx].focus();
  }
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

if (api) {
  api.onState(applyState);
  api.onShow(() => {
    cancelPendingReveal();
    revealRaf = requestAnimationFrame(() => {
      revealRaf = null;
      if (stageEl) stageEl.classList.remove('is-offscreen');
    });
  });
  if (typeof api.onHide === 'function') {
    api.onHide(() => {
      cancelPendingReveal();
      clearHoverTimers();
      isPointerInsideTrigger = false;
      isPointerInsideFlyout = false;
      setActiveFlyout(null);
    });
  }
}

headEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (api && typeof api.action === 'function') {
    api.action('about');
  }
});
headEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.stopPropagation();
    if (api && typeof api.action === 'function') {
      api.action('about');
    }
  }
});
