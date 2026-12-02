(function () {
  'use strict';

  var form = document.getElementById('login-form');
  var button = document.getElementById('login-button');
  var message = document.getElementById('auth-message');

  function showMessage(text, kind) {
    message.textContent = text;
    message.dataset.kind = kind;
    message.style.display = 'block';
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    message.style.display = 'none';
    if (!form.reportValidity()) return;

    var selectedRole = form.querySelector('input[name="role"]:checked');
    if (!selectedRole) {
      showMessage('Choose Administrator or Maintenance before signing in.', 'error');
      return;
    }

    button.disabled = true;
    button.textContent = 'Signing in…';
    try {
      var result = await window.SupabaseAuth.signIn(
        document.getElementById('username').value,
        document.getElementById('password').value
      );
      if (result.profile.role !== selectedRole.value) {
        try {
          await window.SupabaseAuth.signOut();
        } catch (signOutError) {
          console.error('Could not revoke the mismatched session:', signOutError);
        }
        showMessage('This account is not assigned to the selected role. Choose its correct workspace or contact an administrator.', 'error');
        return;
      }
      window.location.assign(window.SupabaseAuth.dashboardFor(result.profile.role));
    } catch (error) {
      showMessage(error.message || 'Sign in failed. Check your username and password.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Sign in';
    }
  });

  window.SupabaseAuth.getCurrentProfile().then(function (current) {
    if (current && (current.profile.role === 'admin' || current.profile.role === 'maintenance')) {
      window.location.replace(window.SupabaseAuth.dashboardFor(current.profile.role));
    }
  }).catch(function (error) {
    showMessage(error.message, 'error');
  });
}());
