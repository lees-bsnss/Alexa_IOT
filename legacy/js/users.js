(function () {
  'use strict';

  var status = document.getElementById('account-status');
  var form = document.getElementById('account-form');
  var createButton = document.getElementById('create-account');

  function setStatus(message, kind) {
    status.textContent = message;
    status.dataset.kind = kind || '';
  }

  function addCell(row, value) {
    var cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === ''
      ? '—'
      : String(value);
    row.appendChild(cell);
  }

  function renderAccounts(accounts) {
    var body = document.getElementById('account-rows');
    body.replaceChildren();
    if (!accounts.length) {
      var row = document.createElement('tr');
      var cell = document.createElement('td');
      cell.colSpan = 4;
      cell.className = 'table-empty';
      cell.textContent = 'No Maintenance accounts have been created yet.';
      row.appendChild(cell);
      body.appendChild(row);
      return;
    }

    accounts.forEach(function (account) {
      var row = document.createElement('tr');
      addCell(row, account.full_name);
      addCell(row, account.username);
      addCell(row, account.role);
      var created = account.created_at ? new Date(account.created_at) : null;
      addCell(row, created && !Number.isNaN(created.getTime()) ? created.toLocaleString() : '—');
      body.appendChild(row);
    });
  }

  async function loadAccounts() {
    setStatus('Loading Maintenance accounts…');
    try {
      var accounts = await window.SupabaseAuth.listProfiles('maintenance');
      renderAccounts(accounts);
      setStatus('Loaded ' + accounts.length + ' Maintenance account(s).');
    } catch (error) {
      setStatus(error.message || 'Could not load Maintenance accounts.', 'error');
    }
  }

  async function start() {
    try {
      var current = await window.SupabaseAuth.requireRole('admin');
      if (!current) return;
      document.getElementById('current-user').textContent =
        current.profile.full_name || current.profile.username;
      document.getElementById('refresh-accounts').addEventListener('click', loadAccounts);
      document.getElementById('logout-button').addEventListener('click', function () {
        window.SupabaseAuth.signOut().catch(function (error) {
          console.error('Sign-out request failed:', error);
        }).finally(function () {
          window.location.replace('login.html');
        });
      });

      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!form.reportValidity()) return;
        createButton.disabled = true;
        createButton.textContent = 'Creating…';
        setStatus('Creating the account…');
        try {
          await window.SupabaseAuth.createMaintenanceAccount({
            username: document.getElementById('username').value.trim(),
            full_name: document.getElementById('full-name').value.trim(),
            password: document.getElementById('password').value
          });
          form.reset();
          setStatus('Maintenance account created successfully.');
          await loadAccounts();
        } catch (error) {
          setStatus(error.message || 'Could not create the Maintenance account.', 'error');
        } finally {
          createButton.disabled = false;
          createButton.textContent = 'Create account';
        }
      });

      await loadAccounts();
    } catch (error) {
      setStatus(error.message || 'Could not verify the administrator session.', 'error');
    }
  }

  start();
}());
