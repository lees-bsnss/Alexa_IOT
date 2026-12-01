// js/notifications.js - Simple toast notifications for new alerts.
// Polls api/alerts.php, shows a short toast for each NEW open alert,
// auto-dismisses, ug mo-dedup para dili mo-repeat kada polling cycle.
(function () {
  'use strict';
  if (window.__ecobinNotifier) return;
  window.__ecobinNotifier = true;

  var POLL_MS = 20000;
  var TOAST_MS = 7000;
  var seenKey = 'ecobin_alert_seen_id';
  var shown = {}; // id -> true, para sa instant dedup sa sulod sa session

  function seenId() {
    try { return parseInt(localStorage.getItem(seenKey) || '0', 10) || 0; }
    catch (e) { return 0; }
  }
  function markSeen(id) {
    try { if (id > seenId()) localStorage.setItem(seenKey, String(id)); } catch (e) {}
  }

  // Short, readable notification text - walay technical details.
  function messageFor(a) {
    var t = a.alert_type || '';
    var comp = a.bin_waste_type || a.bin_name || 'the compartment';
    if (t === 'unclassified_waste') {
      return { level: 'critical', title: 'Unclassified Waste Detected!',
        body: 'An unidentified waste item has been detected. Please physically inspect the waste item.' };
    }
    if (t === 'dss_priority') {
      if (a.priority === 'critical') {
        return { level: 'critical', title: 'Collect Immediately!',
          body: 'The ' + comp + ' compartment needs to be collected immediately.' };
      }
      return { level: 'high', title: 'High Collection Priority!',
        body: 'The ' + comp + ' compartment has reached High Priority. Please collect the waste as soon as possible.' };
    }
    if (t === 'low_confidence_classification') {
      return { level: 'medium', title: 'Low-Confidence Classification',
        body: 'A waste item was classified below the confidence threshold and is pending verification.' };
    }
    if (t === 'bin_full') {
      return { level: 'critical', title: 'Bin Full!',
        body: (a.bin_name || 'A bin') + ' is full and needs collection.' };
    }
    if (t === 'sort_blocked_full') {
      return { level: 'critical', title: 'Sorting Blocked - Bin Full!',
        body: 'A compartment is full. A waste item is being held at the camera. Please empty the bin.' };
    }
    if (t === 'device_offline') {
      return { level: 'high', title: 'Device Offline',
        body: 'The ESP32 sorting controller has stopped reporting. Please check the device.' };
    }
    if (t === 'bin_near_full') {
      return { level: 'high', title: 'Bin Near Full',
        body: (a.bin_name || 'A bin') + ' is near full.' };
    }
    return { level: 'medium', title: 'System Alert', body: a.description || 'A new alert requires attention.' };
  }

  function ensureStyles() {
    if (document.getElementById('ecobin-toast-css')) return;
    var css = document.createElement('style');
    css.id = 'ecobin-toast-css';
    css.textContent =
      '.ecobin-toasts{position:fixed;top:16px;right:16px;z-index:99999;display:flex;flex-direction:column;gap:10px;max-width:360px;pointer-events:none}' +
      '.ecobin-toast{pointer-events:auto;display:flex;gap:10px;align-items:flex-start;background:#fff;border-radius:12px;box-shadow:0 10px 30px rgba(0,63,53,.22);border-left:5px solid #78909C;padding:12px 14px;cursor:pointer;animation:ecobinToastIn .25s ease}' +
      '.ecobin-toast.critical{border-left-color:#E53935}.ecobin-toast.high{border-left-color:#FB8C00}.ecobin-toast.medium{border-left-color:#1E88E5}' +
      '.ecobin-toast.out{opacity:0;transform:translateX(20px);transition:all .3s ease}' +
      '.ecobin-toast .t-icon{flex:0 0 auto;font-size:20px;line-height:1.2}' +
      '.ecobin-toast .t-title{font-weight:700;font-size:14px;color:#003F38;line-height:1.25}' +
      '.ecobin-toast .t-body{font-size:12.5px;color:#527C78;margin-top:2px;line-height:1.35}' +
      '@keyframes ecobinToastIn{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}' +
      '@media(max-width:640px){.ecobin-toasts{left:12px;right:12px;max-width:none}}';
    document.head.appendChild(css);
  }

  function toastRoot() {
    var el = document.getElementById('ecobin-toasts');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ecobin-toasts';
      el.className = 'ecobin-toasts';
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(a) {
    var m = messageFor(a);
    var root = toastRoot();
    var el = document.createElement('div');
    el.className = 'ecobin-toast ' + m.level;
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="t-icon">' + (m.level === 'critical' ? '&#9888;' : m.level === 'high' ? '&#8505;' : '&#8505;') + '</span>' +
      '<div><div class="t-title"></div><div class="t-body"></div></div>';
    el.querySelector('.t-title').textContent = m.title;
    el.querySelector('.t-body').textContent = m.body;
    el.onclick = function () { location.href = 'alerts.html'; };
    root.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 350);
    }, TOAST_MS);
  }

  var baselineSet = false;

  async function poll() {
    try {
      var r = await fetch('api/alerts.php?scope=notifications&per_page=100', { credentials: 'same-origin' });
      if (!r.ok) return; // wala pa mag-login o maintenance lang - skip silently
      var d = await r.json();
      var alerts = (d && d.alerts) || [];
      var maxId = 0;
      alerts.forEach(function (a) { if (a.id > maxId) maxId = a.id; });

      if (!baselineSet) {
        // Unang load: itakda ang baseline dayon - walay toast sa karaan nang alerts.
        baselineSet = true;
        if (maxId > seenId()) markSeen(maxId);
        return;
      }

      var fresh = alerts
        .filter(function (a) { return a.id > seenId() && !shown[a.id] && a.status === 'open'; })
        .sort(function (x, y) { return x.id - y.id; });
      fresh.forEach(function (a) {
        shown[a.id] = true;
        showToast(a);
      });
      if (maxId > seenId()) markSeen(maxId);
    } catch (e) { /* offline/server error - try again next cycle */ }
  }

  function init() {
    ensureStyles();
    poll();
    setInterval(poll, POLL_MS);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
