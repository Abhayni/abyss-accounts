(() => {
  'use strict';

  const API_BASE = 'https://pxevwfkhrlesfsllsoqm.supabase.co/functions/v1/abyss-api';
  const SESSION_KEY = 'abyss_supabase_session_v1';
  const $ = (id) => document.getElementById(id);

  let codeCountdownTimer = null;
  let adminAttemptsCache = [];

  function getToken() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.token ? parsed.token : null;
    } catch {
      return null;
    }
  }

  async function secureApi(path, { method = 'GET', body } = {}) {
    const token = getToken();
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setAlert(id, msg, kind = 'error') {
    const box = $(id);
    if (!box) return;
    if (!msg) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.className = `alert ${kind}`;
  }

  function setStatePill(state) {
    const pill = $('codeStatePill');
    if (pill) pill.textContent = state;
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function makeRow(titleText, subText, rightNode) {
    const row = document.createElement('div');
    row.className = 'list-item';
    const left = document.createElement('div');
    const title = document.createElement('div');
    title.style.fontWeight = '600';
    title.textContent = titleText;
    const sub = document.createElement('div');
    sub.className = 'muted small';
    sub.textContent = subText;
    left.appendChild(title);
    left.appendChild(sub);
    row.appendChild(left);
    if (rightNode) row.appendChild(rightNode);
    return row;
  }

  async function inspectChallenge(code) {
    const clean = (code || '').trim().toUpperCase();
    const meta = $('verifyCodeMeta');
    if (!meta || !/^[A-Z0-9-]{6,16}$/.test(clean) || !getToken()) return;
    try {
      const info = await secureApi(`/auth/challenge/status?code=${encodeURIComponent(clean)}`);
      setStatePill(info.state || 'ACCOUNT_VERIFIED');
      if (codeCountdownTimer) clearInterval(codeCountdownTimer);
      const updateTimer = () => {
        const secs = Math.max(0, Math.round((Date.parse(info.expiresAt) - Date.now()) / 1000));
        meta.textContent = `Server: ${info.serverName || 'Abyss Server'} · Player: ${info.mcUsername || 'Unknown'} · Expires in ${secs}s`;
        if (secs <= 0 && info.state !== 'SUCCESS') {
          setStatePill('EXPIRED');
          clearInterval(codeCountdownTimer);
        }
      };
      updateTimer();
      codeCountdownTimer = setInterval(updateTimer, 1000);
    } catch (err) {
      meta.textContent = '';
      if (err.status === 404) setStatePill('WAITING_FOR_LOGIN');
    }
  }

  async function loadSessionsAndRole() {
    const list = $('sessionsList');
    if (!list || !getToken()) return;
    try {
      const data = await secureApi('/auth/sessions');
      clearEl(list);
      const sessions = Array.isArray(data.sessions) ? data.sessions : [];
      const active = sessions.filter((s) => !s.revoked_at);
      if (active.length === 0) {
        list.appendChild(makeRow('No active SecureAuth sessions yet', 'Sessions appear when you connect via Launcher, Mod, or Website.'));
      } else {
        for (const s of active) {
          const btn = document.createElement('button');
          btn.className = 'btn danger xs';
          btn.type = 'button';
          btn.textContent = 'Revoke';
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            try {
              await secureApi('/auth/session/revoke', { method: 'POST', body: { sessionId: s.id } });
              await loadSessionsAndRole();
            } catch (err) {
              setAlert('dashAlert', err.message, 'error');
              btn.disabled = false;
            }
          });
          const seen = s.last_seen_at ? new Date(s.last_seen_at).toLocaleString() : 'Unknown';
          list.appendChild(makeRow(`${(s.source || 'web').toUpperCase()} Session`, `Last seen: ${seen}`, btn));
        }
      }
      if (data.role === 'admin') {
        $('adminDashCard')?.classList.remove('hidden');
        await loadAdminDashboard();
      } else {
        $('adminDashCard')?.classList.add('hidden');
      }
    } catch {
      clearEl(list);
    }
  }

  function renderAdminAttempts() {
    const list = $('adminAttemptsList');
    if (!list) return;
    clearEl(list);
    const q = ($('adminFilterInput')?.value || '').trim().toLowerCase();
    const filtered = adminAttemptsCache.filter((a) => {
      if (!q) return true;
      return `${a.mc_username || ''} ${a.outcome || ''} ${a.source || ''} ${a.server_id || ''} ${a.reason || ''}`.toLowerCase().includes(q);
    });
    if (filtered.length === 0) {
      list.appendChild(makeRow('No matching authentication events', 'Events appear as players connect.'));
      return;
    }
    for (const a of filtered) {
      const badge = document.createElement('span');
      badge.className = 'count-pill';
      badge.textContent = a.outcome || 'UNKNOWN';
      const ts = a.created_at ? new Date(a.created_at).toLocaleString() : '';
      const lat = Number.isFinite(Number(a.latency_ms)) ? `${a.latency_ms}ms` : '-';
      list.appendChild(makeRow(
        `${a.mc_username || 'Unknown'} · ${(a.source || 'none').toUpperCase()}`,
        `${a.server_id || ''} · ${lat} · ${ts}${a.reason ? ' · ' + a.reason : ''}`,
        badge
      ));
    }
  }

  async function loadAdminDashboard() {
    try {
      const data = await secureApi('/auth/dashboard');
      const grid = $('adminSummaryGrid');
      if (grid && data.summary) {
        clearEl(grid);
        const s = data.summary;
        const stats = [
          ['Accounts', s.totalAccounts],
          ['Active Sessions', s.activeSessions],
          ['Devices', s.registeredDevices],
          ['Pending Limbo', s.pendingLimbo],
          ['Revoked', s.revokedSessions],
          ['Failed', s.failedAttempts],
          ['Suspicious', s.suspiciousEvents],
          ['Restrictions', s.activeRestrictions],
          ['Avg Latency', `${s.avgLatencyMs || 0}ms`],
        ];
        for (const [label, val] of stats) {
          const box = document.createElement('div');
          box.className = 'stat-box';
          const v = document.createElement('div');
          v.className = 'stat-val';
          v.textContent = String(val ?? 0);
          const l = document.createElement('div');
          l.className = 'stat-lbl';
          l.textContent = label;
          box.appendChild(v);
          box.appendChild(l);
          grid.appendChild(box);
        }
      }
      adminAttemptsCache = Array.isArray(data.recentAttempts) ? data.recentAttempts : [];
      renderAdminAttempts();
    } catch (err) {
      setAlert('dashAlert', err.message, 'error');
    }
  }

  function init() {
    const params = new URLSearchParams(window.location.search);
    const urlCode = (params.get('code') || '').trim().toUpperCase();
    const banner = $('pendingCodeBanner');
    const codeInput = $('verifyCodeInput');

    if (urlCode && codeInput) {
      codeInput.value = urlCode;
      if (banner) {
        banner.textContent = `Minecraft login code detected: ${urlCode}. Sign in or create an account to join automatically!`;
        banner.classList.remove('hidden');
      }
      setStatePill(getToken() ? 'ACCOUNT_VERIFIED' : 'WAITING_FOR_LOGIN');
    }

    $('verifyCodeForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = (codeInput?.value || '').trim().toUpperCase();
      if (!code) return;
      const btn = $('verifyCodeBtn');
      if (btn) btn.disabled = true;
      setStatePill('VERIFYING_CONNECTION');
      setAlert('verifyCodeAlert', '');
      try {
        const res = await secureApi('/auth/challenge/verify', { method: 'POST', body: { code } });
        setStatePill('SUCCESS');
        setAlert('verifyCodeAlert', res.message || 'Verified! Return to Minecraft — joining automatically.', 'ok');
        if (codeCountdownTimer) clearInterval(codeCountdownTimer);
        await loadSessionsAndRole();
      } catch (err) {
        setStatePill(err.status === 410 ? 'EXPIRED' : 'FAILED');
        setAlert('verifyCodeAlert', err.message, 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    $('revokeAllBtn')?.addEventListener('click', async () => {
      try {
        await secureApi('/auth/session/revoke', { method: 'POST', body: { all: true } });
        setAlert('dashAlert', 'All SecureAuth sessions revoked.', 'ok');
        await loadSessionsAndRole();
      } catch (err) {
        setAlert('dashAlert', err.message, 'error');
      }
    });

    $('refreshAdminBtn')?.addEventListener('click', () => loadAdminDashboard());
    $('adminFilterInput')?.addEventListener('input', () => renderAdminAttempts());

    // Automatically refresh SecureAuth cards whenever dashView becomes visible after login.
    const dashView = $('dashView');
    if (dashView) {
      const syncIfVisible = () => {
        if (!dashView.classList.contains('hidden') && getToken()) {
          if (urlCode) inspectChallenge(urlCode);
          loadSessionsAndRole();
        }
      };
      syncIfVisible();
      new MutationObserver(syncIfVisible).observe(dashView, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
