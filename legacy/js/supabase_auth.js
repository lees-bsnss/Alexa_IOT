(function () {
  'use strict';

  var storageKey = 'smartwaste.auth.session';
  var emailDomain = 'smartwaste.local';

  function config() {
    var value = window.SUPABASE_CONFIG;
    if (!value || !value.url || !value.anonKey) {
      throw new Error('Supabase URL and publishable key are not configured.');
    }
    return value;
  }

  function clearSession() {
    sessionStorage.removeItem(storageKey);
  }

  function readSession() {
    var serialized = sessionStorage.getItem(storageKey);
    if (!serialized) return null;
    try {
      return JSON.parse(serialized);
    } catch (error) {
      clearSession();
      return null;
    }
  }

  function saveSession(session) {
    if (!session.expires_at && session.expires_in) {
      session.expires_at = Math.floor(Date.now() / 1000) + Number(session.expires_in);
    }
    sessionStorage.setItem(storageKey, JSON.stringify(session));
    return session;
  }

  async function responseData(response) {
    var text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new Error('Supabase returned an unreadable response.');
    }
  }

  async function request(path, options) {
    var settings = options || {};
    var project = config();
    var headers = { apikey: project.anonKey };
    if (settings.token) headers.Authorization = 'Bearer ' + settings.token;
    if (settings.body !== undefined) headers['Content-Type'] = 'application/json';

    var response = await fetch(project.url.replace(/\/$/, '') + path, {
      method: settings.method || 'GET',
      headers: headers,
      body: settings.body === undefined ? undefined : JSON.stringify(settings.body)
    });
    var data = await responseData(response);
    if (!response.ok) {
      var message = data && (data.msg || data.message || data.error_description || data.error);
      throw new Error(message || ('Supabase returned HTTP ' + response.status));
    }
    return data;
  }

  async function refreshSession(session) {
    if (!session || !session.refresh_token) {
      clearSession();
      return null;
    }
    try {
      var refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh_token }
      });
      return saveSession(refreshed);
    } catch (error) {
      if (/HTTP (400|401)|refresh token|invalid grant/i.test(error.message)) {
        clearSession();
        return null;
      }
      throw error;
    }
  }

  async function validSession() {
    var session = readSession();
    if (!session || !session.access_token) return null;
    var expiresAt = Number(session.expires_at || 0);
    if (expiresAt && expiresAt <= Math.floor(Date.now() / 1000) + 60) {
      session = await refreshSession(session);
    }
    return session;
  }

  function usernameEmail(username) {
    var normalized = String(username || '').trim().toLowerCase();
    if (normalized.indexOf('@') !== -1) return normalized;
    if (!/^[a-z0-9_.-]{1,64}$/.test(normalized)) {
      throw new Error('Enter a valid username.');
    }
    return normalized + '@' + emailDomain;
  }

  async function profileFor(session) {
    if (!session || !session.user || !session.user.id) {
      throw new Error('The signed-in account has no user identity.');
    }
    var query = '/rest/v1/profiles?select=user_id,username,full_name,role&user_id=eq.' +
      encodeURIComponent(session.user.id);
    var headers = await requestHeadersFor(session);
    var response = await fetch(config().url.replace(/\/$/, '') + query, {
      headers: headers
    });
    var rows = await responseData(response);
    if (!response.ok) {
      var message = rows && (rows.message || rows.details || rows.hint);
      throw new Error(message || ('Could not load the account role (HTTP ' + response.status + ').'));
    }
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error('This account has no assigned role. Ask an administrator to finish account setup.');
    }
    return rows[0];
  }

  async function requestHeadersFor(session) {
    var project = config();
    return {
      apikey: project.anonKey,
      Authorization: 'Bearer ' + session.access_token
    };
  }

  async function signIn(username, password) {
    var email = usernameEmail(username);
    var session = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: email, password: password }
    });
    saveSession(session);
    try {
      var profile = await profileFor(session);
      return { session: session, profile: profile };
    } catch (error) {
      clearSession();
      throw error;
    }
  }

  async function getCurrentProfile() {
    var session = await validSession();
    if (!session) return null;
    try {
      var user = await request('/auth/v1/user', { token: session.access_token });
      session.user = user;
      saveSession(session);
      return { session: session, profile: await profileFor(session) };
    } catch (error) {
      if (error.message.indexOf('HTTP 401') !== -1 || error.message.indexOf('Invalid') !== -1) {
        clearSession();
        return null;
      }
      throw error;
    }
  }

  function dashboardFor(role) {
    return role === 'admin' ? 'admin_dashboard.html' : 'maintenance_dashboard.html';
  }

  async function requireRole(role) {
    var current = await getCurrentProfile();
    if (!current) {
      window.location.replace('login.html');
      return null;
    }
    if (current.profile.role !== role) {
      if (current.profile.role === 'admin' || current.profile.role === 'maintenance') {
        window.location.replace(dashboardFor(current.profile.role));
      } else {
        clearSession();
        window.location.replace('login.html');
      }
      return null;
    }
    return current;
  }

  async function getRequestHeaders() {
    var session = await validSession();
    if (!session) throw new Error('Your session expired. Please sign in again.');
    return requestHeadersFor(session);
  }

  async function createMaintenanceAccount(account) {
    var session = await validSession();
    if (!session) throw new Error('Your session expired. Please sign in again.');
    return request('/functions/v1/create-maintenance-user', {
      method: 'POST',
      token: session.access_token,
      body: account
    });
  }

  async function listProfiles(role) {
    var session = await validSession();
    if (!session) throw new Error('Your session expired. Please sign in again.');
    var query = '/rest/v1/profiles?select=user_id,username,full_name,role,created_at' +
      '&role=eq.' + encodeURIComponent(role) + '&order=created_at.desc';
    var response = await fetch(config().url.replace(/\/$/, '') + query, {
      headers: await requestHeadersFor(session)
    });
    var rows = await responseData(response);
    if (!response.ok) {
      throw new Error('Could not load accounts (HTTP ' + response.status + ').');
    }
    if (!Array.isArray(rows)) throw new Error('Supabase returned an unexpected account list.');
    return rows;
  }

  async function signOut() {
    var session = readSession();
    clearSession();
    if (session && session.access_token) {
      await request('/auth/v1/logout', { method: 'POST', token: session.access_token });
    }
  }

  window.SupabaseAuth = Object.freeze({
    signIn: signIn,
    getCurrentProfile: getCurrentProfile,
    requireRole: requireRole,
    getRequestHeaders: getRequestHeaders,
    createMaintenanceAccount: createMaintenanceAccount,
    listProfiles: listProfiles,
    dashboardFor: dashboardFor,
    signOut: signOut
  });
}());
