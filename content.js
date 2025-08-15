(() => {
  // ------------------ State ------------------
  const state = {
    queue: [],
    seen: new WeakSet(),
    processed: 0,
    autoFillNote: false,
    note: '',
    autoSend: false,
    dailyCap: 10,
    running: false,
    observer: null,
    scanning: false,
    uiMounted: false,
    launcherMounted: false,
    lastPath: location.pathname
  };

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const iconUrl = chrome.runtime.getURL('icons/icon.png');

  // Match /mynetwork and /mynetwork/grow
  const isSupportedPath = (p) => /^\/mynetwork(\/grow)?(\/.*)?$/.test(p || location.pathname);

  // ------------------ UI ------------------
  function createLauncher() {
    if (state.launcherMounted) return;
    state.launcherMounted = true;
    const fab = document.createElement('button');
    fab.id = 'lch-launcher';
    fab.title = 'Open LinkedIn Connect Helper';
    Object.assign(fab.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      width: '44px',
      height: '44px',
      borderRadius: '50%',
      border: '1px solid var(--lch-border, #e5e7eb)',
      background: '#fff',
      boxShadow: '0 8px 20px rgba(0,0,0,.18)',
      zIndex: 2147483647,
      padding: 0,
      cursor: 'pointer',
      display: 'none'
    });
    fab.innerHTML = `<img src="${iconUrl}" alt="Open" style="width:100%;height:100%;border-radius:50%;">`;
    fab.addEventListener('click', () => {
      const panel = document.getElementById('lch-control');
      if (panel) panel.style.display = 'block';
      fab.style.display = 'none';
    });
    document.body.appendChild(fab);
  }

  function showLauncher() {
    const fab = document.getElementById('lch-launcher');
    if (fab) fab.style.display = 'block';
  }

  function hideLauncher() {
    const fab = document.getElementById('lch-launcher');
    if (fab) fab.style.display = 'none';
  }

  function createUI() {
    if (state.uiMounted) return;
    state.uiMounted = true;

    const root = document.createElement('div');
    root.id = 'lch-control';

    root.innerHTML = `
      <header>
        <div style="display:flex;align-items:center;gap:8px;flex:1;">
          <img id="lch-logo" alt="LinkedIn Helper Icon" />
          LinkedIn Connect Helper
        </div>
        <button id="lch-close" style="
          background:none;border:none;font-size:16px;font-weight:bold;cursor:pointer;
          color:var(--lch-muted);padding:0 4px;line-height:1;" title="Close">×</button>
      </header>

      <div class="section">
        <div class="row">
          <button id="lch-scan"  class="btn primary">Scan visible</button>
          <button id="lch-start" class="btn primary">Start</button>
          <button id="lch-stop"  class="btn secondary">Stop</button>
        </div>
        <div id="lch-counter">Queue: 0 · Processed: 0</div>
      </div>

      <div class="section">
        <label class="lch-switch">
          <input type="checkbox" id="lch-autofill"/>
          <span class="track"><span class="thumb"></span></span>
          <span>Auto‑fill note</span>
        </label>
        <textarea id="lch-note" placeholder="Optional note (≤300 chars)"></textarea>

        <label class="lch-switch">
          <input type="checkbox" id="lch-autosend"/>
          <span class="track"><span class="thumb"></span></span>
          <span>Auto‑click Send (not recommended)</span>
        </label>

        <div class="row" style="margin-top:6px">
          <span style="color:var(--lch-muted);font-size:12.5px;">Daily cap</span>
          <input id="lch-cap" type="number" min="1" max="50" value="10" style="width:88px"/>
          <span style="color:var(--lch-muted);font-size:12.5px;">per session</span>
        </div>
      </div>

      <div class="section" style="border-top:1px solid var(--lch-border);">
        <small style="color:var(--lch-muted);">Tip: keep this page focused; avoid other actions while running. Use responsibly.</small>
      </div>
    `;

    document.body.appendChild(root);
    root.querySelector('#lch-logo').src = iconUrl;

    // Close => hide and show launcher
    root.querySelector('#lch-close').addEventListener('click', () => {
      root.style.display = 'none';
      showLauncher();
    });

    // Bind controls
    document.getElementById('lch-scan').addEventListener('click', scanVisibleButtons);
    document.getElementById('lch-start').addEventListener('click', start);
    document.getElementById('lch-stop').addEventListener('click', stop);
    document.getElementById('lch-autofill').addEventListener('change', e => state.autoFillNote = e.target.checked);
    document.getElementById('lch-autosend').addEventListener('change', e => state.autoSend = e.target.checked);
    document.getElementById('lch-note').addEventListener('input', e => state.note = e.target.value.slice(0, 300));
    document.getElementById('lch-cap').addEventListener('input', e => state.dailyCap = Math.max(1, Math.min(50, Number(e.target.value || 10))));

    // Ensure launcher exists
    createLauncher();
    hideLauncher();
  }

  function destroyUI() {
    const root = document.getElementById('lch-control');
    if (root) root.remove();
    state.uiMounted = false;
    state.queue = [];
    state.seen = new WeakSet();
    state.processed = 0;
    state.running = false;
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
  }

  function updateCounter() {
    const el = document.getElementById('lch-counter');
    if (el) el.textContent = `Queue: ${state.queue.length} · Processed: ${state.processed}`;
  }

  // ------------------ Helpers ------------------
  const CONNECT_RX =
    /(\+?\s*connect\b|\binvite\b|\bse\s*connecter\b|\binviter\b|\bconectar\b|\bconnetti\b|\bverbinden\b)/i;

  function looksLikeConnect(el) {
    const txt  = (el.textContent || '').toLowerCase();
    const aria = (el.getAttribute('aria-label') || '').toLowerCase();
    const dcn  = (el.getAttribute('data-control-name') || '').toLowerCase();
    return CONNECT_RX.test(txt) || CONNECT_RX.test(aria) || /connect|invite/.test(dcn);
  }

  const isVisible = (el) => !!(el && el.offsetParent !== null && !el.disabled);

  function markButton(btn) {
    if (btn.dataset.lchTagged) return;
    btn.dataset.lchTagged = '1';
    const tag = document.createElement('span');
    tag.className = 'lch-tag';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.addEventListener('change', () => {
      if (cb.checked) {
        if (!state.queue.includes(btn)) state.queue.push(btn);
      } else {
        state.queue = state.queue.filter(b => b !== btn);
      }
      updateCounter();
    });
    tag.appendChild(cb);
    tag.appendChild(document.createTextNode('queue'));
    btn.insertAdjacentElement('afterend', tag);
  }

  // ------------------ Scanner ------------------
  function scanVisibleButtons() {
    if (state.scanning) return;
    state.scanning = true;

    const candidates = document.querySelectorAll('button, [role="button"], a[role="button"]');
    let added = 0;

    for (const el of candidates) {
      if (!looksLikeConnect(el)) continue;
      if (!isVisible(el)) continue;
      if (state.seen.has(el)) continue;

      state.seen.add(el);
      markButton(el);
      if (!state.queue.includes(el)) {
        state.queue.push(el);
        added++;
      }
    }

    try { console.log(`LCH scan: +${added} (queue=${state.queue.length})`); } catch {}
    updateCounter();
    state.scanning = false;
  }

  // ------------------ Processor ------------------
  async function start() {
    if (state.running) return;
    state.running = true;

    // Observe for new items when scrolling
    if (!state.observer) {
      const root = document.querySelector('main') || document.body;
      state.observer = new MutationObserver(() => {
        if (!state.running) return;
        scanVisibleButtons();
      });
      state.observer.observe(root, { childList: true, subtree: true });
    }

    scanVisibleButtons();

    while (state.running && state.processed < state.dailyCap) {
      if (state.queue.length === 0) {
        scanVisibleButtons();
        window.scrollBy({ top: 800, behavior: 'smooth' });
        await sleep(1000 + Math.random() * 500);
        continue;
      }

      const btn = state.queue.shift();
      updateCounter();
      if (!btn || !isVisible(btn)) continue;

      // Open invite
      btn.click();
      await sleep(400 + Math.random() * 300);

      // Optional: add note
      if (state.autoFillNote) {
        const addNoteBtn = Array.from(document.querySelectorAll('button,[role="button"]'))
          .find(b => /add a note|ajouter une note|aggiungi nota|aggiungi un messaggio|eine nachricht hinzufügen|agregar nota/i
            .test(b.textContent || b.innerText || ''));
        if (addNoteBtn) {
          addNoteBtn.click();
          await sleep(250 + Math.random() * 250);
        }
        const textbox = document.querySelector('textarea[name="message"]') || document.querySelector('textarea');
        if (textbox && state.note) {
          textbox.focus();
          textbox.value = state.note.slice(0, 300);
          textbox.dispatchEvent(new Event('input', { bubbles: true }));
          await sleep(120 + Math.random() * 120);
        }
      }

      // Optional: auto-send
      if (state.autoSend) {
        const sendBtn = Array.from(document.querySelectorAll('button,[role="button"]'))
          .find(b => /send|envoyer|invia|senden|enviar/i.test(b.textContent || b.innerText || ''));
        if (sendBtn) {
          sendBtn.click();
          await sleep(400 + Math.random() * 300);
        }
      }

      state.processed++;
      updateCounter();
      await sleep(1500 + Math.random() * 900);
    }

    state.running = false;
  }

  function stop() { state.running = false; }

  // ------------------ SPA Path Watcher ------------------
  function watchPath() {
    const check = () => {
      if (location.pathname !== state.lastPath) {
        state.lastPath = location.pathname;
        // Re-init on supported pages, destroy elsewhere
        if (isSupportedPath(location.pathname)) {
          if (!document.getElementById('lch-control')) createUI();
        } else {
          destroyUI();
          showLauncher();  // still allow reopen if user wants
        }
      }
      setTimeout(check, 800);
    };
    check();

    // Hook history API to catch SPA navs immediately
    const pushState = history.pushState;
    history.pushState = function () { pushState.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); };
    const replaceState = history.replaceState;
    history.replaceState = function () { replaceState.apply(this, arguments); window.dispatchEvent(new Event('locationchange')); };
    window.addEventListener('popstate', () => window.dispatchEvent(new Event('locationchange')));
    window.addEventListener('locationchange', () => {
      state.lastPath = location.pathname;
      if (isSupportedPath(location.pathname)) {
        if (!document.getElementById('lch-control')) createUI();
      } else {
        destroyUI();
        showLauncher();
      }
    });
  }

  // ------------------ Boot ------------------
  function init() {
    if (!isSupportedPath()) { createLauncher(); showLauncher(); return; }
    createLauncher();
    createUI();
  }

  window.addEventListener('load', init);
  init();
  watchPath();
})();
