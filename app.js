(() => {
  'use strict';

  const API_BASE = 'https://pxevwfkhrlesfsllsoqm.supabase.co/functions/v1/abyss-api';
  const SESSION_KEY = 'abyss_supabase_session_v1';

  const $ = (id) => document.getElementById(id);
  const el = {
    apiBadge: $('apiBadge'),
    authView: $('authView'),
    dashView: $('dashView'),
    tabLogin: $('tabLogin'),
    tabRegister: $('tabRegister'),
    tabReset: $('tabReset'),
    loginForm: $('loginForm'),
    registerForm: $('registerForm'),
    resetForm: $('resetForm'),
    alertBox: $('alertBox'),
    dashAlert: $('dashAlert'),
    loginIdentifier: $('loginIdentifier'),
    loginPassword: $('loginPassword'),
    loginBtn: $('loginBtn'),
    regUsername: $('regUsername'),
    regEmail: $('regEmail'),
    regPassword: $('regPassword'),
    registerBtn: $('registerBtn'),
    userHint: $('userHint'),
    resetEmail: $('resetEmail'),
    resetBtn: $('resetBtn'),
    avatarBadge: $('avatarBadge'),
    profileName: $('profileName'),
    profileAbyssId: $('profileAbyssId'),
    profileEmail: $('profileEmail'),
    copyIdBtn: $('copyIdBtn'),
    copyTokenBtn: $('copyTokenBtn'),
    copySessionJsonBtn: $('copySessionJsonBtn'),
    refreshBtn: $('refreshBtn'),
    signOutBtn: $('signOutBtn'),
    addFriendForm: $('addFriendForm'),
    addFriendInput: $('addFriendInput'),
    friendsList: $('friendsList'),
    requestsList: $('requestsList'),
    friendCount: $('friendCount'),
    reqCount: $('reqCount'),
  };

  let session = loadSession();
  let userCheckTimer = null;

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.token ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveSession(next) {
    session = next;
    try {
      if (next && next.token) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      else localStorage.removeItem(SESSION_KEY);
    } catch {}
  }

  function showAlert(box, message, kind = 'error') {
    if (!message) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = message;
    box.className = `alert ${kind}`;
  }

  function setTab(mode) {
    showAlert(el.alertBox, '');
    el.tabLogin.classList.toggle('active', mode === 'login');
    el.tabRegister.classList.toggle('active', mode === 'register');
    el.tabReset.classList.toggle('active', mode === 'reset');
    el.loginForm.classList.toggle('hidden', mode !== 'login');
    el.registerForm.classList.toggle('hidden', mode !== 'register');
    el.resetForm.classList.toggle('hidden', mode !== 'reset');
  }

  async function api(path, { method = 'GET', body, auth = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      if (!session?.token) throw new Error('Please sign in first.');
      headers.Authorization = `Bearer ${session.token}`;
    }
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (HTTP ${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function checkHealth() {
    try {
      const res = await api('/api/health');
      el.apiBadge.textContent = `Supabase Online · v${res.version || '0.5.0'}`;
      el.apiBadge.className = 'status-pill online';
    } catch {
      el.apiBadge.textContent = 'API Unreachable';
      el.apiBadge.className = 'status-pill offline';
    }
  }

  async function tryRefreshSession() {
    if (!session?.refreshToken) return false;
    try {
      const data = await api('/api/launcher/refresh', {
        method: 'POST',
        body: { refreshToken: session.refreshToken },
      });
      if (!data.token) return false;
      saveSession({
        ...session,
        portalUrl: API_BASE,
        token: data.token,
        refreshToken: data.refreshToken || session.refreshToken,
        expiresAt: data.expiresAt || null,
      });
      return true;
    } catch {
      return false;
    }
  }

  function makeItem(title, sub, dotClass, actions = []) {
    const row = document.createElement('div');
    row.className = 'list-item';
    const left = document.createElement('div');
    const t = document.createElement('div');
    t.className = 'item-title';
    if (dotClass) {
      const d = document.createElement('span');
      d.className = `dot ${dotClass}`;
      t.appendChild(d);
    }
    t.appendChild(document.createTextNode(title));
    const s = document.createElement('div');
    s.className = 'item-sub';
    s.textContent = sub;
    left.appendChild(t);
    left.appendChild(s);
    row.appendChild(left);

    if (actions.length) {
      const grp = document.createElement('div');
      grp.className = 'btn-group';
      for (const act of actions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn xs ${act.cls || 'ghost'}`;
        b.textContent = act.label;
        b.addEventListener('click', act.onClick);
        grp.appendChild(b);
      }
      row.appendChild(grp);
    }
    return row;
  }

  function renderDashboard(data) {
    el.authView.classList.add('hidden');
    el.dashView.classList.remove('hidden');

    const p = data.profile || {};
    const name = p.username || 'Player';
    el.profileName.textContent = name;
    el.avatarBadge.textContent = name.charAt(0).toUpperCase();
    el.profileAbyssId.textContent = p.abyssId || 'ABY-XXXX-XXXX';
    el.profileEmail.textContent = p.email || '';

    const friends = Array.isArray(data.friends) ? data.friends : [];
    el.friendCount.textContent = String(friends.length);
    el.friendsList.innerHTML = '';
    if (!friends.length) {
      el.friendsList.appendChild(makeItem('No friends yet', 'Add a friend using their username or Abyss ID.', ''));
    } else {
      for (const f of friends) {
        const label = f.inGame ? `In Game${f.mcVersion ? ' · ' + f.mcVersion : ''}` : f.online ? 'Online' : 'Offline';
        el.friendsList.appendChild(makeItem(f.username || 'Friend', `${f.abyssId || ''} · ${label}`, f.inGame ? 'in_game' : f.online ? 'online' : ''));
      }
    }

    const incoming = Array.isArray(data.incoming) ? data.incoming : [];
    const worldInvites = Array.isArray(data.worldInvites) ? data.worldInvites : [];
    el.reqCount.textContent = String(incoming.length + worldInvites.length);
    el.requestsList.innerHTML = '';
    if (!incoming.length && !worldInvites.length) {
      el.requestsList.appendChild(makeItem('All caught up', 'No pending friend requests or world invites.', ''));
    }
    for (const inv of worldInvites) {
      el.requestsList.appendChild(
        makeItem(
          `World Invite: ${inv.worldName || 'World'}`,
          `From ${inv.hostName || 'Friend'} · Open Minecraft to join via P2P`,
          'in_game',
        ),
      );
    }
    for (const r of incoming) {
      el.requestsList.appendChild(
        makeItem(r.fromUsername || 'Player', `${r.fromAbyssId || ''} · Friend request`, '', [
          {
            label: 'Accept',
            cls: 'primary',
            onClick: async () => {
              try {
                await api('/api/friends/respond', { method: 'POST', body: { requestId: r.id, action: 'accept' }, auth: true });
                showAlert(el.dashAlert, `Accepted ${r.fromUsername || 'friend'}!`, 'ok');
                await loadDashboard();
              } catch (e) {
                showAlert(el.dashAlert, e.message, 'error');
              }
            },
          },
          {
            label: 'Reject',
            cls: 'ghost',
            onClick: async () => {
              try {
                await api('/api/friends/respond', { method: 'POST', body: { requestId: r.id, action: 'reject' }, auth: true });
                await loadDashboard();
              } catch (e) {
                showAlert(el.dashAlert, e.message, 'error');
              }
            },
          },
        ]),
      );
    }
  }

  async function loadDashboard() {
    if (!session?.token) {
      el.dashView.classList.add('hidden');
      el.authView.classList.remove('hidden');
      return;
    }
    try {
      const data = await api('/api/launcher/bootstrap', { auth: true });
      renderDashboard(data);
    } catch (err) {
      if (err.status === 401 && (await tryRefreshSession())) {
        const data = await api('/api/launcher/bootstrap', { auth: true });
        renderDashboard(data);
        return;
      }
      saveSession(null);
      el.dashView.classList.add('hidden');
      el.authView.classList.remove('hidden');
      showAlert(el.alertBox, 'Session expired. Please sign in again.', 'error');
    }
  }

  // Event bindings
  el.tabLogin.addEventListener('click', () => setTab('login'));
  el.tabRegister.addEventListener('click', () => setTab('register'));
  el.tabReset.addEventListener('click', () => setTab('reset'));

  document.querySelectorAll('.pw-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = $(btn.dataset.target);
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  el.regUsername.addEventListener('input', () => {
    clearTimeout(userCheckTimer);
    const val = el.regUsername.value.trim();
    if (val.length < 3) {
      el.userHint.textContent = '';
      return;
    }
    userCheckTimer = setTimeout(async () => {
      try {
        const res = await api(`/api/public/username-check/${encodeURIComponent(val)}`);
        el.userHint.textContent = res.available ? '✓ Available' : `✗ ${res.reason || 'Taken'}`;
        el.userHint.className = `hint ${res.available ? 'ok' : 'bad'}`;
      } catch {
        el.userHint.textContent = '';
      }
    }, 320);
  });

  el.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert(el.alertBox, '');
    el.loginBtn.disabled = true;
    el.loginBtn.textContent = 'Signing in…';
    try {
      const res = await api('/api/launcher/login', {
        method: 'POST',
        body: { identifier: el.loginIdentifier.value.trim(), password: el.loginPassword.value },
      });
      saveSession({
        portalUrl: res.portalUrl || API_BASE,
        token: res.token,
        refreshToken: res.refreshToken || null,
        expiresAt: res.expiresAt || null,
      });
      el.loginPassword.value = '';
      await loadDashboard();
    } catch (err) {
      showAlert(el.alertBox, err.message, 'error');
    } finally {
      el.loginBtn.disabled = false;
      el.loginBtn.textContent = 'Sign In';
    }
  });

  el.registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert(el.alertBox, '');
    el.registerBtn.disabled = true;
    el.registerBtn.textContent = 'Creating account…';
    try {
      const res = await api('/api/launcher/register', {
        method: 'POST',
        body: {
          username: el.regUsername.value.trim(),
          email: el.regEmail.value.trim(),
          password: el.regPassword.value,
        },
      });
      if (res.token) {
        saveSession({
          portalUrl: res.portalUrl || API_BASE,
          token: res.token,
          refreshToken: res.refreshToken || null,
          expiresAt: res.expiresAt || null,
        });
        el.regPassword.value = '';
        await loadDashboard();
      } else {
        setTab('login');
        el.loginIdentifier.value = el.regEmail.value.trim();
        showAlert(el.alertBox, res.message || 'Account created! Check your email to confirm, then sign in.', 'ok');
      }
    } catch (err) {
      showAlert(el.alertBox, err.message, 'error');
    } finally {
      el.registerBtn.disabled = false;
      el.registerBtn.textContent = 'Create Free Account';
    }
  });

  el.resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAlert(el.alertBox, '');
    el.resetBtn.disabled = true;
    try {
      const res = await api('/api/launcher/reset-password', {
        method: 'POST',
        body: { email: el.resetEmail.value.trim() },
      });
      showAlert(el.alertBox, res.message || 'Reset email sent if the account exists.', 'ok');
    } catch (err) {
      showAlert(el.alertBox, err.message, 'error');
    } finally {
      el.resetBtn.disabled = false;
    }
  });

  el.addFriendForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ref = el.addFriendInput.value.trim();
    if (!ref) return;
    try {
      await api('/api/friends/request', { method: 'POST', body: { ref }, auth: true });
      el.addFriendInput.value = '';
      showAlert(el.dashAlert, `Friend request sent to ${ref}!`, 'ok');
    } catch (err) {
      showAlert(el.dashAlert, err.message, 'error');
    }
  });

  el.copyIdBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(el.profileAbyssId.textContent.trim());
    showAlert(el.dashAlert, 'Abyss ID copied!', 'ok');
  });

  el.copyTokenBtn.addEventListener('click', async () => {
    if (!session?.token) return;
    await navigator.clipboard.writeText(session.token);
    showAlert(el.dashAlert, 'Session token copied! Keep it private.', 'ok');
  });

  el.copySessionJsonBtn.addEventListener('click', async () => {
    if (!session?.token) return;
    const payload = JSON.stringify({ portalUrl: API_BASE, token: session.token }, null, 2);
    await navigator.clipboard.writeText(payload);
    showAlert(el.dashAlert, 'session.json copied! Place in <gameDir>/abyss_essentials/session.json.', 'ok');
  });

  el.refreshBtn.addEventListener('click', () => loadDashboard());
  el.signOutBtn.addEventListener('click', async () => {
    try {
      await api('/api/launcher/logout', { method: 'POST', body: {}, auth: true });
    } catch {}
    saveSession(null);
    showAlert(el.dashAlert, '');
    await loadDashboard();
  });

  checkHealth();
  loadDashboard();
})();
