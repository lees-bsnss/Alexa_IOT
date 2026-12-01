(function(){
'use strict';
const $=s=>document.querySelector(s);
const navData=[
  {href:'maintenance_dashboard.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',label:'Dashboard'},
  {href:'maintenance_monitoring.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 15l3-3 3 2 4-5"></path></svg>',label:'Machine Monitoring'},
  {href:'maintenance_monitoring.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 15l3-3 3 2 4-5"></path></svg>',label:'Bin Monitoring'},
  {href:'maintenance_collection.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V5M4 19h17"></path><path d="m7 15 4-4 3 2 5-6"></path></svg>',label:'Collection Operations'},
  {href:'maintenance_detection.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v16H4z"></path><circle cx="12" cy="12" r="3"></circle></svg>',label:'AI Detection Records'},
  {href:'maintenance_logs.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"></path></svg>',label:'Maintenance Logs'},
  {href:'maintenance_alerts.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>',label:'Alerts'},
  {href:'maintenance_history.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V5M4 19h17"></path><path d="m7 15 4-4 3 2 5-6"></path></svg>',label:'Collection History'},
  {href:'maintenance_profile.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',label:'My Profile'}
];
async function fetchAuth(){
  const r=await fetch('api/check_auth.php',{credentials:'same-origin'});
  const d=await r.json();
  if(!d.logged_in){location.href='login.html';return null}
  if(!['maintenance','operator'].includes(d.user.role)){location.href='index.html';return null}
  return d.user;
}
function buildSidebar(user){
  const page=location.pathname.split('/').pop()||'maintenance_dashboard.html';
  const aside=document.createElement('aside');
  aside.className='maintenance-sidebar';
  aside.id='sidebar';
  let html='<div class="sidebar-logo"><h1>ECOBIN</h1><span>CSUCC</span></div><nav class="sidebar-nav">';
  navData.forEach(n=>{
    const active=page===n.href?' active':'';
    html+=`<a href="${n.href}" class="nav-item${active}">${n.icon}<span>${n.label}</span></a>`;
  });
  html+='</nav><div class="sidebar-leaf"><svg viewBox="0 0 100 100" fill="none" stroke="white" stroke-width="1"><path d="M50 10 Q30 30 30 50 Q30 70 50 90 Q70 70 70 50 Q70 30 50 10"></path><path d="M50 30 Q40 40 40 50 Q40 60 50 70 Q60 60 60 50 Q60 40 50 30"></path><line x1="50" y1="90" x2="50" y2="95"></line></svg></div><div class="sidebar-logout"><button class="nav-item logout-item" id="logoutBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg><span>Logout</span></button></div>';
  aside.innerHTML=html;
  document.body.insertBefore(aside,document.body.firstChild);
  $('#logoutBtn')?.addEventListener('click',async()=>{await fetch('api/logout.php',{method:'POST',credentials:'same-origin'});location.href='login.html';});
  const u=$('#session-user');
  if(u)u.textContent=`${user.username} · ${user.role}`;
  const headerUser=$('#user-name');
  if(headerUser)headerUser.textContent=user.username;
  const headerAvatar=$('#user-avatar');
  if(headerAvatar)headerAvatar.textContent=user.username.charAt(0).toUpperCase();
}
function initMobileHeader(){
  const btn=document.createElement('button');
  btn.className='mobile-menu-btn';
  btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
  btn.onclick=()=>$('#sidebar')?.classList.toggle('active');
  const mobileHeader=$('.mobile-header');
  if(mobileHeader && mobileHeader.firstChild!==btn)mobileHeader.prepend(btn);
}
function initBottomNav(){
  const page=location.pathname.split('/').pop()||'maintenance_dashboard.html';
  const nav=$('.mobile-bottom-nav');
  if(!nav)return;
  const items=[{href:'maintenance_dashboard.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>',label:'Home'},{href:'maintenance_monitoring.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M7 15l3-3 3 2 4-5"></path></svg>',label:'Bins'},{href:'maintenance_collection.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V5M4 19h17"></path><path d="m7 15 4-4 3 2 5-6"></path></svg>',label:'Collect'},{href:'maintenance_alerts.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>',label:'Alerts'},{href:'maintenance_profile.html',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06-.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',label:'Profile'}];
  nav.innerHTML=items.map(i=>`<a href="${i.href}" class="bottom-nav-item${page===i.href?' active':''}">${i.icon}<span>${i.label}</span></a>`).join('');
}
async function init(){
  const user=await fetchAuth();
  if(user){
    buildSidebar(user);
    initMobileHeader();
    initBottomNav();
  }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
// Toast notifications para sa bag-ong alerts (maintenance pages)
const __n=document.createElement('script');__n.src='js/notifications.js';document.body.appendChild(__n);
})();