(function () {
  'use strict';
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
var icons = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',
    maintenance_dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg>',
    monitoring: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 15l3-3 3 2 4-5"></path></svg>',
    classification: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"></path><path d="M14 3v5h5M8 13h8M8 17h8"></path></svg>',
    alerts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V5M4 19h17"></path><path d="m7 15 4-4 3 2 5-6"></path></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06-.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>'
  };
  // Pages restricted to administrators. Maintenance Staff are redirected away.
  var adminOnlyPages = ['admin_dashboard.html', 'users.html', 'classification_records.html', 'collection_reports.html', 'settings.html', 'detections.html'];
  var adminItems = [
    ['index.html', 'Dashboard', icons.dashboard],
    ['monitoring.html', 'Bin Monitoring', icons.monitoring],
    ['detections.html', 'ESP32 Detections', icons.classification],
    ['classification_records.html', 'Classification Records', icons.classification],
    ['alerts.html', 'Alerts', icons.alerts],
    ['collection_reports.html', 'Collection Reports', icons.reports],
    ['users.html', 'User Management', icons.users]
  ];
  var maintenanceItems = [
    ['maintenance_dashboard.html', 'Maintenance Dashboard', icons.maintenance_dashboard],
    ['monitoring.html', 'Bin Monitoring', icons.monitoring],
    ['alerts.html', 'Alerts', icons.alerts]
  ];
  function makeSidebar(user) {
    var role = user && user.role;
    if (role !== 'admin' && adminOnlyPages.indexOf(page) !== -1) {
      location.replace('maintenance_dashboard.html');
      return;
    }
    var old = document.querySelector('.sidebar');
    if (old) old.remove();
    var aside = document.createElement('aside');
    aside.className = 'shared-sidebar';
    aside.setAttribute('aria-label', 'Primary navigation');
    aside.innerHTML = '<div class="sidebar-logo"><h1>CSUCC</h1><span>Smart Waste Monitoring</span></div><nav class="sidebar-nav"></nav>' +
      '<div class="sidebar-leaf" aria-hidden="true"><svg viewBox="0 0 100 100" fill="none" stroke="white" stroke-width="1"><path d="M50 10 Q30 30 30 50 Q30 70 50 90 Q70 70 70 50 Q70 30 50 10"></path><path d="M50 30 Q40 40 40 50 Q40 60 50 70 Q60 60 60 50 Q60 40 50 30"></path><line x1="50" y1="90" x2="50" y2="95"></line></svg></div>' +
      '<div class="sidebar-logout"></div>';
    var nav = aside.querySelector('.sidebar-nav');
    var items = role === 'admin' ? adminItems : maintenanceItems;
    items.forEach(function (item) {
      var a = document.createElement('a');
      var isActive = item[0] === page || (item[0] === 'index.html' && (page === 'admin_dashboard.html' || page === 'maintenance_dashboard.html')) || (item[0] === 'maintenance_dashboard.html' && page === 'maintenance_dashboard.html');
      a.className = 'nav-item' + (isActive ? ' active' : '');
      a.href = item[0];
      if (isActive) a.setAttribute('aria-current', 'page');
      a.innerHTML = '<span class="nav-icon" aria-hidden="true">' + item[2] + '</span><span>' + item[1] + '</span>';
      nav.appendChild(a);
    });
    if (role === 'admin') {
      var settings = document.createElement('a');
      settings.className = 'nav-item' + (page === 'settings.html' ? ' active' : '');
      settings.href = 'settings.html';
      settings.innerHTML = '<span class="nav-icon" aria-hidden="true">' + icons.settings + '</span><span>Settings</span>';
      if (page === 'settings.html') settings.setAttribute('aria-current', 'page');
      nav.appendChild(settings);
    }
    if (page === 'analytics.html' || page === 'reports.html') {
      var context = document.createElement('div');
      context.className = 'nav-item active';
      context.setAttribute('aria-current', 'page');
      context.setAttribute('role', 'status');
      context.innerHTML = '<span class="nav-icon" aria-hidden="true">' + (page === 'analytics.html' ? icons.reports : icons.classification) + '</span><span>' + (page === 'analytics.html' ? 'Analytics' : 'Legacy Reports') + '</span>';
      nav.insertBefore(context, nav.lastChild);
    }
    var logoutArea = aside.querySelector('.sidebar-logout');
    var logout = document.createElement('button');
    logout.type = 'button'; logout.className = 'nav-item'; logout.innerHTML = '<span class="nav-icon" aria-hidden="true">' + icons.logout + '</span><span>Logout</span>';
    logout.addEventListener('click', function () { fetch('api/logout.php', { method: 'POST', credentials: 'same-origin' }).finally(function () { location.href = 'login.html'; }); });
    logoutArea.appendChild(logout);
    document.body.insertBefore(aside, document.body.firstChild);
    document.body.classList.add('shared-sidebar-page');
  }
  function init() {
    fetch('api/check_auth.php', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { makeSidebar(d && d.logged_in ? d.user : null); })
      .catch(function () { makeSidebar(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // Toast notifications para sa bag-ong alerts (shared sa tanang operations pages)
  var __n = document.createElement('script');
  __n.src = 'js/notifications.js';
  document.body.appendChild(__n);
}());
