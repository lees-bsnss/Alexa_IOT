
(()=>{'use strict';
const $=s=>document.querySelector(s),
esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
date=x=>x?new Date(String(x).replace(' ','T')).toLocaleString():'—',
pct=x=>`${Number(x||0).toFixed(1)}%`,
val=x=>Number(x||0),
typeLabel=x=>esc(x||'Unknown'),
actionLabel=x=>{
 const m={QUEUED_FOR_SORTING:'Queued for Sorting',REJECTED_LOW_CONFIDENCE:'Pending Review',UNCLASSIFIED_WASTE:'Unclassified Waste',MANUALLY_CONFIRMED_FOR_SORTING:'Manually Confirmed',MANUALLY_RECLASSIFIED_FOR_SORTING:'Manually Reclassified',MANUALLY_APPROVED_FOR_SORTING:'Manually Approved',BLOCKED_BIN_FULL:'Blocked - Bin Full',SORTED_ON_DEVICE:'Sorted on Device',FLAP_GATE:'Gate Triggered',UNIDENTIFIED_OBJECT:'Unclassified Waste'};
 return esc(m[x]||x||'—');
};

const page=document.body.dataset.page,root=$('#content');
let user=null;

async function req(url,opts={}){
 const r=await fetch(url,{credentials:'same-origin',...opts,headers:{...(opts.body?{'Content-Type':'application/json'}:{}),...(opts.headers||{})}});
 let d;
 try{d=await r.json()}catch{throw Error('The server returned an unreadable response.')}
 if(!r.ok)throw Error(d.error||`Request failed (${r.status}).`);
 return d;
}

function message(msg,kind='notice'){
 root.innerHTML=`<div class="${kind}" role="status">${esc(msg)}</div>`;
}

function table(headers,rows,empty){
 const labelled=rows.map(row=>{
  let i=0;
  return row.replace(/<td(\s[^>]*)?>/g,(_,attrs='')=>`<td${attrs} data-label="${esc(headers[i++]||'Detail')}">`);
 });
 return labelled.length
 ?`<div class="table-wrap"><table><thead><tr>${headers.map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${labelled.join('')}</tbody></table></div>`
 :`<p class="empty">${esc(empty)}</p>`;
}

function badge(text,cls=''){
 return `<span class="badge ${esc(String(cls).toLowerCase().replace(/[^a-z0-9-]/g,''))}">${esc(text||'Unknown')}</span>`;
}
// Severity labels: low->Information, medium->Warning, high->High, critical->Critical
function severityLabel(p){
 const m={low:'Information',medium:'Warning',high:'High',critical:'Critical'};
 return m[String(p||'').toLowerCase()]||p||'Information';
}

function dssList(list=[]){
 return list.length
 ?`<div class="priority">${list.map(x=>`<div class="priority-row"><span class="priority-rank">#${esc(x.rank)}</span><span class="priority-name">${esc(x.waste_type)} bin<small>${pct(x.current_fill_level)} full · ${esc(x.trend_status==='insufficient_history'?'Limited trend history':`${x.historical_rate_per_day??'—'}%/day trend`)}</small></span><span>${badge(x.collection_recommendation,x.priority_score>=80?'critical':x.priority_score>=60?'high':x.priority_score>=40?'medium':'low')}</span><strong>${val(x.priority_score).toFixed(1)}</strong></div>`).join('')}</div>`
 :'<p class="empty">No DSS priority records are available.</p>';
}

function binTable(bins=[]){
 return table(['Bin','Waste stream','Fill','Distance','Status','Updated'],
 bins.map(b=>`<tr><td><strong>${esc(b.name)}</strong></td><td>${typeLabel(b.waste_type)}</td><td>${pct(b.fill_percent)}</td><td>${b.distance_cm==null?'—':`${esc(b.distance_cm)} cm`}</td><td>${badge(b.status,String(b.status).toLowerCase())}</td><td>${date(b.updated_at)}</td></tr>`),
 'No bin records are available.');
}

function alertTable(rows=[]){
 return table(['Alert','Bin','Priority','Status','Created'],
 rows.map(a=>`<tr><td>${esc(a.description||a.alert_type)}</td><td>${esc(a.bin_name||'—')}</td><td>${badge(severityLabel(a.priority),String(a.priority).toLowerCase())}</td><td>${badge(a.status,String(a.status).toLowerCase())}</td><td>${date(a.created_at)}</td></tr>`),
 'No alert records are available.');
}

function nav(){
 document.querySelectorAll('[data-admin-link]').forEach(a=>a.hidden=user?.role!=='admin');
 const u=$('#session-user');
 if(u)u.textContent=`${user?.username||'Account'} · ${user?.role||''}`;
}

function redirect(file){location.replace(file)}

async function auth(admin=false){
  try{
   const d=await req('api/check_auth.php');
   if(!d.logged_in){redirect('login.html');return false}
   user=d.user;
   if(admin&&user.role!=='admin'){
     redirect('maintenance_dashboard.html');return false
   }
   nav();
   return true;
  }catch(e){message(e.message,'error');return false}
 }

function authUsers(){
  return req('api/check_auth.php').then(d => {
    if(!d.logged_in) return false;
    user = d.user;
    // User Management is administrator-only
    if(user.role !== 'admin'){
      redirect('maintenance_dashboard.html');
      return false;
    }
    nav();
    return true;
  });
}

function dashboard(isAdmin,d){
 const s=d.summary||{},bins=d.bins||[],alerts=d.alerts||[],
 recent=d.recent_classifications||[],activities=d.activities||[];

 root.innerHTML=`<section class="grid">
 <article class="panel metric"><span>Classifications</span><strong>${val(s.total)}</strong><small>Recorded detections</small></article>
 <article class="panel metric"><span>Paper</span><strong>${val(s.Paper)}</strong><small>Recorded detections</small></article>
 <article class="panel metric"><span>Plastic</span><strong>${val(s.Plastic)}</strong><small>Recorded detections</small></article>
 <article class="panel metric"><span>Biodegradable</span><strong>${val(s.Biodegradable)}</strong><small>Recorded detections</small></article>
 <article class="panel metric"><span>Successful sorting</span><strong>${val(s.successful)}</strong><small>Recorded actions</small></article>
 <article class="panel metric"><span>Needs inspection</span><strong>${val(s.manual_inspection)}</strong><small>Open review records</small></article>

 ${isAdmin?`<article class="panel full">
 <div class="rail-head"><div><p class="eyebrow">Collection route · live bin state</p><h2>Field status rail</h2></div><a href="monitoring.html">Open monitoring →</a></div>
 ${bins.length?`<div class="route-rail">${bins.map(b=>{
 const fill=Math.max(0,Math.min(100,val(b.fill_percent)));
 return `<a class="route-stop" href="monitoring.html"><span class="stop-mark" aria-hidden="true"></span><strong>${esc(b.name)}</strong><small>${esc(b.waste_type)} · ${pct(fill)}</small><span class="bar"><i style="width:${fill}%"></i></span>${badge(b.status,String(b.status).toLowerCase())}</a>`;
 }).join('')}</div>`:'<p class="empty">No bin records are available for the route rail.</p>'}
 </article>`:''}

 <article class="panel ${isAdmin?'wide':'full'}"><h2>Collection priority · DSS</h2>${dssList(d.dss||[])}</article>
 <article class="panel ${isAdmin?'third':'full'}"><h2>Current bins</h2>${isAdmin?`<p class="muted">${bins.length} bin records · see live measurements on monitoring.</p><div class="link-list"><a href="monitoring.html">Open bin monitoring</a></div>`:binTable(bins)}</article>
 <article class="panel half"><h2>Active alerts</h2>${alertTable(alerts)}</article>
 <article class="panel half"><h2>Recent classifications</h2>${table(['Category','Confidence','Action','Time'],recent.map(x=>`<tr><td>${typeLabel(x.waste_type)}</td><td>${pct(x.confidence)}</td><td>${actionLabel(x.action_taken)}</td><td>${date(x.created_at)}</td></tr>`),'No classifications are recorded.')}</article>

 ${isAdmin?`<article class="panel half"><h2>Recent activity</h2>${activities.length?`<ul class="activity">${activities.map(a=>`<li>${esc(a.description)}<time>${esc(a.username||'System')} · ${date(a.created_at)}</time></li>`).join('')}</ul>`:'<p class="empty">No maintenance activity is recorded.</p>'}</article>
 <article class="panel half"><h2>Category counts</h2>${[['Paper',s.Paper],['Plastic',s.Plastic],['Biodegradable',s.Biodegradable]].map(([k,v])=>`<p>${esc(k)} <strong style="float:right">${val(v)}</strong></p>`).join('')}</article>`:''}
 </section>`;
}

async function loadDashboard(admin){
 if(!await auth(admin))return;
 try{
  const d=await req('api/dashboard_summary.php');
  dashboard(admin,d);
 }catch(e){message(e.message,'error')}
}

async function monitoring() {
    if (!await auth()) return;

    try {
        const d = await req('api/monitoring.php'),
            bins = d.bins || [],
            devices = d.devices || [],
            latest = d.latest_detection || null,
            esp32Readings = d.esp32_readings || [];

        root.innerHTML = `<section class="grid">

            <article class="panel full">
                <div class="rail-head">
                    <div>
                        <p class="eyebrow">Collection route · live bin state</p>
                        <h2>Field status rail</h2>
                    </div>
                    <span class="muted">${bins.length} reported bins</span>
                </div>

                ${bins.length ? `
                    <div class="route-rail">
                        ${bins.map(b => {
                            const fill = Math.max(0, Math.min(100, val(b.fill_percent)));

                            return `
                                <div class="route-stop">
                                    <span class="stop-mark" aria-hidden="true"></span>
                                    <strong>${esc(b.name)}</strong>
                                    <small>${esc(b.waste_type)} · ${pct(fill)}</small>
                                    <span class="bar">
                                        <i style="width:${fill}%"></i>
                                    </span>
                                    ${badge(b.status, String(b.status).toLowerCase())}
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : '<p class="empty">No bin records are available for the route rail.</p>'}
            </article>

            <!-- AI WASTE DETECTION PANEL -->
            <article class="panel full" id="latest-detection-panel">
                <h2>AI Waste Detection</h2>

                ${latest ? `
                    <div class="detection-result">
                        <p>Latest detected waste type</p>
                        <h3>${typeLabel(latest.waste_type).toUpperCase()}</h3>
                        <p>Confidence: ${pct(latest.confidence)}</p>
                        <p>Action: ${badge(actionLabel(latest.action_taken))}</p>
                        <small>Detected: ${date(latest.created_at)}</small>
                    </div>
                ` : '<p class="empty">No waste detection recorded yet.</p>'}
            </article>

            <!-- ESP32 SENSOR READINGS -->
            <article class="panel full">
                <h2>ESP32 Sensor Readings</h2>

                ${esp32Readings.length ? `
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Device</th>
                                    <th>Temperature</th>
                                    <th>Humidity</th>
                                    <th>Pressure</th>
                                    <th>RSSI</th>
                                    <th>Received</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${esp32Readings.map(x => `
                                    <tr>
                                        <td><strong>${esc(x.device_id)}</strong></td>
                                        <td>${x.temperature == null ? '—' : esc(x.temperature) + ' °C'}</td>
                                        <td>${x.humidity == null ? '—' : esc(x.humidity) + ' %'}</td>
                                        <td>${x.pressure == null ? '—' : esc(x.pressure) + ' hPa'}</td>
                                        <td>${x.rssi == null ? '—' : esc(x.rssi) + ' dBm'}</td>
                                        <td>${date(x.created_at)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : '<p class="empty">No ESP32 readings received yet.</p>'}
            </article>

            <!-- LIVE BIN MEASUREMENTS -->
            <article class="panel full">
                <h2>Live bin measurements</h2>

                ${bins.length ? `
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Bin</th>
                                    <th>Waste</th>
                                    <th>Fill level</th>
                                    <th>Distance</th>
                                    <th>Condition</th>
                                    <th>Device status</th>
                                    <th>Last update</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${bins.map(b => {
                                    const n = val(b.fill_percent),
                                        raw = String(b.status || '').toLowerCase().replace(/[_-]/g, ' '),
                                        cond = raw === 'full' ? 'Full' :
                                            raw === 'near full' ? 'Near full' :
                                            raw === 'normal' ? 'Normal' :
                                            (b.status || 'Unknown');

                                    return `
                                        <tr>
                                            <td><strong>${esc(b.name)}</strong></td>
                                            <td>${typeLabel(b.waste_type)}</td>
                                            <td>
                                                <div class="bar" aria-label="${pct(n)}">
                                                    <i style="width:${Math.max(0, Math.min(100, n))}%"></i>
                                                </div>
                                                ${pct(n)}
                                            </td>
                                            <td>${b.distance_cm == null ? '—' : `${esc(b.distance_cm)} cm`}</td>
                                            <td>${badge(cond, cond.toLowerCase().replace(/\s+/g, '-'))}</td>
                                            <td>${badge(b.status, String(b.status).toLowerCase())}</td>
                                            <td>${date(b.updated_at)}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : '<p class="empty">No bins are registered yet.</p>'}
            </article>

            <article class="panel half">
                <h2>DSS collection ranking</h2>
                ${dssList(d.dss || [])}
            </article>

            <article class="panel half">
                <h2>Device communication</h2>

                ${devices.length ? table(
                    ['Device', 'Address', 'Last contact', 'Communication'],
                    devices.map(x => {
                        const stale = val(x.seconds_since_update) > 300;

                        return `
                            <tr>
                                <td>${esc(x.device)}</td>
                                <td>${esc(x.ip || '—')}</td>
                                <td>${date(x.last_seen)}</td>
                                <td>${badge(
                                    stale ? 'Stale data · communication warning' : 'Recently seen',
                                    stale ? 'high' : 'normal'
                                )}</td>
                            </tr>
                        `;
                    }),
                    'No device records are available.'
                ) : '<p class="empty">No device status records are available.</p>'}
            </article>

            <article class="panel full">
                <h2>Recent fill readings</h2>

                ${table(
                    ['Bin ID', 'Waste', 'Fill', 'Distance', 'Recorded'],
                    (d.recent_readings || []).map(x => `
                        <tr>
                            <td>${esc(x.bin_id)}</td>
                            <td>${typeLabel(x.waste_type)}</td>
                            <td>${pct(x.fill_percent)}</td>
                            <td>${x.distance_cm == null ? '—' : `${esc(x.distance_cm)} cm`}</td>
                            <td>${date(x.recorded_at)}</td>
                        </tr>
                    `),
                    'No fill readings are available.'
                )}
            </article>

        </section>`;

    } catch (e) {
        message(e.message, 'error');
    }
}

function renderPagination(pagination) {
  const paginationEl = document.getElementById('pagination');
  if (!pagination || !pagination.total_pages || pagination.total_pages <= 1) {
    paginationEl.style.display = 'none';
    return;
  }

  const { page, total_pages } = pagination;
  let html = '';

  // Previous button
  if (page > 1) {
    html += `<button class="btn btn-secondary btn-sm" onclick="classifications_query(${page - 1})" style="min-width:auto;padding:8px 16px;">← Previous</button>`;
  }

  // Page numbers
  let startPage = Math.max(1, page - 2);
  let endPage = Math.min(total_pages, page + 2);
  
  if (startPage > 1) {
    html += `<button class="btn btn-secondary btn-sm" onclick="classifications_query(1)" style="min-width:auto;padding:8px 12px;">1</button>`;
    if (startPage > 2) {
      html += `<span class="pagination-ellipsis">...</span>`;
    }
  }

  for (let i = startPage; i <= endPage; i++) {
    if (i === page) {
      html += `<button class="btn btn-primary btn-sm" disabled style="min-width:auto;padding:8px 12px;">${i}</button>`;
    } else {
      html += `<button class="btn btn-secondary btn-sm" onclick="classifications_query(${i})" style="min-width:auto;padding:8px 12px;">${i}</button>`;
    }
  }

  if (endPage < total_pages) {
    if (endPage < total_pages - 1) {
      html += `<span class="pagination-ellipsis">...</span>`;
    }
    html += `<button class="btn btn-secondary btn-sm" onclick="classifications_query(${total_pages})" style="min-width:auto;padding:8px 12px;">${total_pages}</button>`;
  }

  // Next button
  if (page < total_pages) {
    html += `<button class="btn btn-secondary btn-sm" onclick="classifications_query(${page + 1})" style="min-width:auto;padding:8px 16px;">Next →</button>`;
  }

  paginationEl.innerHTML = html;
  paginationEl.style.display = 'flex';
}

// Expose query function for pagination buttons
window.classifications_query = function(page) {
  // We need to call the internal query function
  // Since it's inside the classifications function, we'll use a global reference
  if (window.classificationsInternalQuery) {
    window.classificationsInternalQuery(page);
  }
};

// Make query accessible globally
let classificationsInternalQuery = null;

async function classifications(){
  if(!await auth())return;
  const form=$('#filters');
  form.onsubmit=async e=>{e.preventDefault();await query(1)};

  async function query(page = 1){
    const q=new URLSearchParams(new FormData(form));
    q.set('page', page);
    q.set('limit', 20);
    try{
     const d=await req(`api/classification_records.php?${q}`),rows=d.records||[];
     const pagination = d.pagination;
     
     $('#results').innerHTML=table(['Category','Confidence','Action','Time','Review','Image'],rows.map(r=>`<tr><td>${typeLabel(r.waste_type)}</td><td>${pct(r.confidence)}</td><td>${actionLabel(r.action_taken||'—')}</td><td>${date(r.created_at)}</td><td>${r.review_status?badge(r.review_status):'—'} ${r.review_status==='needs_manual_inspection'?'<a href="alerts.html">Review in Alerts</a>':''}</td><td>${(()=>{const p=r.image_path?r.image_path:'';const u=p?(p.includes('/')?p:'uploads/'+p):'';return u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(p.split(/[\\/]/).pop())}</a>`:'—'})()}</td></tr>`),'No matching classification records exist.');
     
     // Render pagination
     renderPagination(pagination);
    }catch(e){$('#results').innerHTML=`<div class="error">${esc(e.message)}</div>`}
  }
  
  // Make query function accessible for pagination
  window.classificationsInternalQuery = query;
  
  await query();
}

async function exportFillHistory(){
  if(!await auth())return;
  const form=$('#fill-history-form');
  const from=form.elements.from, to=form.elements.to;
  to.value=new Date().toISOString().slice(0,10);
  from.value=new Date(Date.now()-30*864e5).toISOString().slice(0,10);
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type="submit"]');
    const status=$('#fill-status');
    btn.disabled=true; status.textContent='Preparing export…';
    try{
      const q=new URLSearchParams(new FormData(form));
      const res=await fetch(`api/export_fill_history.php?${q}`);
      if(!res.ok) throw new Error('Export failed');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url; a.download=`fill_level_history_${from.value}_to_${to.value}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      status.textContent='Export complete!';
    }catch(e){
      status.textContent='Error: '+e.message;
    }finally{btn.disabled=false}
  };
}

async function generateWeeklyPDF(){
  if(!await auth())return;
  const form=$('#weekly-form');
  const week=form.elements.week;
  week.value=new Date().toISOString().slice(0,10);
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type="submit"]');
    const status=$('#weekly-status');
    btn.disabled=true; status.textContent='Generating PDF…';
    try{
      const q=new URLSearchParams(new FormData(form));
      const res=await fetch(`api/weekly_report.php?${q}`);
      if(!res.ok) throw new Error('PDF generation failed');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url; a.download=`weekly_waste_report_${week.value}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      status.textContent='PDF generated!';
    }catch(e){
      status.textContent='Error: '+e.message;
    }finally{btn.disabled=false}
  };
}

async function generateMonthlyPDF(){
  if(!await auth())return;
  const form=$('#monthly-form');
  const month=form.elements.month;
  month.value=new Date().toISOString().slice(0,7);
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type="submit"]');
    const status=$('#monthly-status');
    btn.disabled=true; status.textContent='Generating PDF…';
    try{
      const q=new URLSearchParams(new FormData(form));
      const res=await fetch(`api/monthly_report.php?${q}`);
      if(!res.ok) throw new Error('PDF generation failed');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url; a.download=`monthly_waste_report_${month.value}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      status.textContent='PDF generated!';
    }catch(e){
      status.textContent='Error: '+e.message;
    }finally{btn.disabled=false}
  };
}

async function downloadSustainabilityTemplate(){
  if(!await auth())return;
  const form=$('#template-form');
  form.onsubmit=async e=>{
    e.preventDefault();
    const btn=form.querySelector('button[type="submit"]');
    const status=$('#template-status');
    btn.disabled=true; status.textContent='Downloading template…';
    try{
      const res=await fetch('api/sustainability_template.php');
      if(!res.ok) throw new Error('Download failed');
      const blob=await res.blob();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url; a.download=`sustainability_report_template_${date(new Date())}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      status.textContent='Template downloaded!';
    }catch(e){
      status.textContent='Error: '+e.message;
    }finally{btn.disabled=false}
  };
}

async function reports(){
  if(!await auth())return;
  
  // Initialize Fill-Level History Export form
  const fillForm=$('#fill-history-form');
  if(fillForm){
    const from=fillForm.elements.from, to=fillForm.elements.to;
    to.value=new Date().toISOString().slice(0,10);
    from.value=new Date(Date.now()-30*864e5).toISOString().slice(0,10);
    fillForm.onsubmit=async e=>{
      e.preventDefault();
      const btn=fillForm.querySelector('button[type="submit"]');
      const status=$('#fill-status');
      btn.disabled=true; status.textContent='Preparing export…';
      try{
        const q=new URLSearchParams(new FormData(fillForm));
        const res=await fetch(`api/export_fill_history.php?${q}`);
        if(!res.ok) throw new Error('Export failed');
        const blob=await res.blob();
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url; a.download=`fill_level_history_${from.value}_to_${to.value}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        status.textContent='Export complete!';
      }catch(e){
        status.textContent='Error: '+e.message;
      }finally{btn.disabled=false}
    };
  }

  // Initialize Weekly PDF form
  const weeklyForm=$('#weekly-form');
  if(weeklyForm){
    const week=weeklyForm.elements.week;
    week.value=new Date().toISOString().slice(0,10);
    weeklyForm.onsubmit=async e=>{
      e.preventDefault();
      const btn=weeklyForm.querySelector('button[type="submit"]');
      const status=$('#weekly-status');
      btn.disabled=true; status.textContent='Generating PDF…';
      try{
        const q=new URLSearchParams(new FormData(weeklyForm));
        const res=await fetch(`api/weekly_report.php?${q}`);
        if(!res.ok) throw new Error('PDF generation failed');
        const blob=await res.blob();
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url; a.download=`weekly_waste_report_${week.value}.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        status.textContent='PDF generated!';
      }catch(e){
        status.textContent='Error: '+e.message;
      }finally{btn.disabled=false}
    };
  }

  // Initialize Monthly PDF form
  const monthlyForm=$('#monthly-form');
  if(monthlyForm){
    const month=monthlyForm.elements.month;
    month.value=new Date().toISOString().slice(0,7);
    monthlyForm.onsubmit=async e=>{
      e.preventDefault();
      const btn=monthlyForm.querySelector('button[type="submit"]');
      const status=$('#monthly-status');
      btn.disabled=true; status.textContent='Generating PDF…';
      try{
        const q=new URLSearchParams(new FormData(monthlyForm));
        const res=await fetch(`api/monthly_report.php?${q}`);
        if(!res.ok) throw new Error('PDF generation failed');
        const blob=await res.blob();
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url; a.download=`monthly_waste_report_${month.value}.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        status.textContent='PDF generated!';
      }catch(e){
        status.textContent='Error: '+e.message;
      }finally{btn.disabled=false}
    };
  }

  // Initialize Sustainability Template form
  const templateForm=$('#template-form');
  if(templateForm){
    templateForm.onsubmit=async e=>{
      e.preventDefault();
      const btn=templateForm.querySelector('button[type="submit"]');
      const status=$('#template-status');
      btn.disabled=true; status.textContent='Downloading template…';
      try{
        const res=await fetch('api/sustainability_template.php');
        if(!res.ok) throw new Error('Download failed');
        const blob=await res.blob();
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url; a.download=`sustainability_report_template_${date(new Date())}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        status.textContent='Template downloaded!';
      }catch(e){
        status.textContent='Error: '+e.message;
      }finally{btn.disabled=false}
    };
  }
}

const ALERT_TYPE_NAMES={unclassified_waste:'Unclassified Waste',low_confidence_classification:'Low-Confidence Classification',dss_priority:'DSS Collection',bin_full:'Bin Full',bin_near_full:'Bin Near Full',device_offline:'Device Offline',sort_blocked_full:'Sorting Blocked'};
function alertTypeLabel(t){
 const k=String(t||'alert');
 return esc(ALERT_TYPE_NAMES[k]||k.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()));
}

// Short, readable notification message - walay technical details.
function noticeText(a){
 const t=a.alert_type||'',comp=a.bin_waste_type||a.bin_name||'the compartment';
 if(t==='unclassified_waste')return'An unidentified waste item has been detected. Please physically inspect the waste item.';
 if(t==='dss_priority')return a.priority==='critical'
  ?`The ${comp} compartment needs to be collected immediately.`
  :`The ${comp} compartment has reached High Priority. Please collect the waste as soon as possible.`;
 if(t==='low_confidence_classification')return'A waste item was classified below the confidence threshold and is pending verification.';
 if(t==='bin_full')return`${a.bin_name||'A bin'} is full and needs collection.`;
 if(t==='bin_near_full')return`${a.bin_name||'A bin'} is near full.`;
 if(t==='device_offline')return'The sorting device has stopped reporting. Please check the device power and Wi-Fi connection.';
 if(t==='sort_blocked_full')return'A compartment is full, so sorting is temporarily blocked. Please empty the bin.';
 return a.description||'A new alert requires attention.';
}

function alertImage(a){
 const p=a.detection_image||'';
 return p?(p.includes('/')?p:'uploads/'+p):'';
}
function physicalStatusLabel(s){
 const m={pending_physical_inspection:'Pending Physical Inspection',physically_sorted:'Physically Sorted',requires_further_inspection:'Requires Further Inspection'};
 return m[s]||s||'';
}
function alertStatusLabel(s){
 const m={open:'Open',acknowledged:'Acknowledged',admin_classified:'Admin Classified',resolved:'Resolved'};
 return m[s]||s||'';
}

function alertNotice(a,canAct,isResolved=false){
 const t=a.alert_type||'',
  active=['open','acknowledged','admin_classified'].includes(a.status),
  lvl=['critical','high','medium','low'].includes(a.priority)?a.priority:'medium',
  img=alertImage(a),
  isWasteReview=(t==='unclassified_waste'||t==='low_confidence_classification')&&a.review_id,
  canClassify=user?.role==='admin'&&isWasteReview&&a.review_status==='needs_manual_inspection'&&active,
  meta=[];
 if(a.bin_name||a.bin_waste_type)meta.push(`Bin: ${a.bin_name||a.bin_waste_type}`);
 if(a.detection_waste_type||a.detection_confidence!=null)meta.push(`AI: ${a.detection_waste_type||'Unknown'}${a.detection_confidence!=null?` · ${Number(a.detection_confidence).toFixed(1)}%`:''}`);
 if(a.detection_at)meta.push(`Detected: ${date(a.detection_at)}`);
 if(a.admin_waste_type)meta.push(`Admin verified: ${a.admin_waste_type}`);
 if(a.physical_status)meta.push(`Physical: ${physicalStatusLabel(a.physical_status)}`);
 if(a.physically_handled_at)meta.push(`Handled: ${date(a.physically_handled_at)}`);
 if(a.resolved_at)meta.push(`Resolved: ${date(a.resolved_at)}${a.resolved_by_name?` by ${a.resolved_by_name}`:''}`);
 if(a.resolution_note)meta.push(`Note: ${a.resolution_note}`);
 return `<div class="notice-row lvl-${lvl} ${esc(String(a.status||'').toLowerCase())}">
  ${img?`<a class="notice-thumb" href="${esc(img)}" target="_blank" rel="noopener" title="View captured image"><img src="${esc(img)}" alt="Captured waste"></a>`:''}
  <span class="notice-icon" aria-hidden="true">${lvl==='critical'?'!':'i'}</span>
  <div class="notice-body">
   <div class="notice-head"><span class="notice-type">${alertTypeLabel(t)}</span><span class="notice-time">${date(a.created_at)}</span></div>
   <p class="notice-msg">${esc(noticeText(a))}</p>
   ${meta.length?`<div class="notice-meta">${meta.map(esc).join(' · ')}</div>`:''}
  </div>
  <div class="notice-side">
   ${badge(severityLabel(a.priority),a.priority)}
   ${badge(alertStatusLabel(a.status),String(a.status).toLowerCase())}
   <div class="notice-actions">
    ${img?`<a class="btn btn-sm btn-secondary" href="${esc(img)}" target="_blank" rel="noopener">View Image</a>`:''}
    ${canClassify?`<button class="btn btn-sm" data-act="classify" data-id="${esc(a.id)}">Review Waste</button>`:''}
    ${canAct&&active?`${a.status==='open'?`<button class="btn btn-sm" data-act="acknowledge" data-id="${esc(a.id)}">Acknowledge</button>`:''}<button class="btn btn-sm btn-resolve" data-act="resolve" data-id="${esc(a.id)}">Resolve</button>`:''}
   </div>
  </div>
 </div>`;
}

// ---------- Admin-assisted classification panel ----------
let alertById={},alertReload=null;
function openClassifyPanel(a){
 const img=a.detection_image?(a.detection_image.includes('/')?a.detection_image:'uploads/'+a.detection_image):'';
 const overlay=document.createElement('div');
 overlay.style.cssText='position:fixed;inset:0;background:rgba(0,40,35,.55);z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px';
 overlay.innerHTML=`<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.3)">
  <h3 style="margin:0 0 4px;color:#003F38">Review Waste Item</h3>
  <p style="margin:0 0 14px;font-size:13px;color:#527C78">Admin review #${esc(a.review_id)} · AI predicted <strong>${esc(a.detection_waste_type||'unknown')}</strong> at ${esc(a.detection_confidence!=null?Number(a.detection_confidence).toFixed(1)+'%':'—')} · ${date(a.detection_at||a.created_at)}</p>
  ${img?`<img src="${esc(img)}" style="width:100%;max-height:280px;object-fit:contain;border-radius:10px;background:#F4FBF8;margin-bottom:14px" alt="Detected waste">`:'<p style="color:#B71C1C;font-size:13px">No image was captured for this detection.</p>'}
  <p style="font-size:13px;color:#003F38;margin:0 0 10px"><strong>Select the correct category:</strong></p>
  <div style="display:flex;gap:10px;margin-bottom:14px">
   ${['Plastic','Paper','Biodegradable'].map(t=>`<button class="btn btn-sm classify-pick" data-type="${t}" style="flex:1">${t}</button>`).join('')}
  </div>
  <div id="classify-msg" style="font-size:13px;min-height:18px;margin-bottom:8px"></div>
  <div style="display:flex;gap:10px;justify-content:flex-end">
   <button class="btn btn-secondary btn-sm" id="classify-cancel">Cancel</button>
   <button class="btn btn-sm" id="classify-confirm" disabled>Confirm Classification</button>
  </div>
 </div>`;
 document.body.appendChild(overlay);
 let picked='';
 overlay.querySelectorAll('.classify-pick').forEach(b=>b.onclick=()=>{
  picked=b.dataset.type;
  overlay.querySelectorAll('.classify-pick').forEach(x=>x.style.outline=x===b?'3px solid #159B73':'none');
  overlay.querySelector('#classify-confirm').disabled=false;
 });
 overlay.querySelector('#classify-cancel').onclick=()=>overlay.remove();
 overlay.querySelector('#classify-confirm').onclick=async()=>{
  if(!picked)return;
  const btn=overlay.querySelector('#classify-confirm'),msg=overlay.querySelector('#classify-msg');
  btn.disabled=true;msg.textContent='Saving…';msg.style.color='#527C78';
  try{
   await req('api/admin_review.php',{method:'POST',body:JSON.stringify({review_id:Number(a.review_id),action:'admin_classify',waste_type:picked})});
   msg.textContent=`Classified as ${picked}. Physical sorting guidance sent to Maintenance.`;msg.style.color='#159B73';
   setTimeout(()=>{overlay.remove();if(alertReload)alertReload()},1200);
  }catch(e){msg.textContent=e.message;msg.style.color='#B71C1C';btn.disabled=false}
 };
}

async function alertsPage(){
 if(!await auth())return;
 const canAct=['admin','operator','maintenance'].includes(user?.role),
  countEl=$('#active-count'),
  state={
   active:{page:1,per_page:10,q:'',type:'',priority:'',sort:'newest'},
   resolved:{page:1,per_page:10,q:'',type:'',priority:'',sort:'newest'}
  },
  PER_PAGE=[5,10,25,50,100],
  TYPE_OPTIONS=Object.keys(ALERT_TYPE_NAMES),
  searchTimers={};

 function alertQuery(scope,st){
  const q=new URLSearchParams({scope,page:String(st.page),per_page:String(st.per_page),sort:st.sort||'newest'});
  if(st.q)q.set('q',st.q);
  if(st.type)q.set('type',st.type);
  if(st.priority)q.set('priority',st.priority);
  return `api/alerts.php?${q}`;
 }

 function renderStats(s={}){
  const set=(id,v)=>{const el=$(id);if(el)el.textContent=val(v)};
  set('#stat-active',s.active);set('#stat-unclassified',s.unclassified);set('#stat-reviews',s.low_confidence);
  set('#stat-collection',s.dss);set('#stat-capacity',s.capacity);set('#stat-resolved',s.resolved);
  if(countEl){countEl.hidden=false;countEl.textContent=`${val(s.active)} active`}
 }

 function toolbarHtml(scope,st){
  const opt=(v,label,cur)=>`<option value="${esc(v)}" ${cur===v?'selected':''}>${esc(label)}</option>`;
  return `<div class="alert-toolbar">
   <div class="alert-filters">
    <div class="field"><label for="${scope}-q">Search</label><input id="${scope}-q" type="search" data-filter="q" data-scope="${scope}" value="${esc(st.q)}" placeholder="Search alerts…"></div>
    <div class="field"><label for="${scope}-type">Type</label><select id="${scope}-type" data-filter="type" data-scope="${scope}"><option value="">All types</option>${TYPE_OPTIONS.map(t=>opt(t,alertTypeLabel(t),st.type)).join('')}</select></div>
    <div class="field"><label for="${scope}-priority">Priority</label><select id="${scope}-priority" data-filter="priority" data-scope="${scope}"><option value="">All priorities</option>${['critical','high','medium','low'].map(p=>opt(p,severityLabel(p),st.priority)).join('')}</select></div>
    <div class="field"><label for="${scope}-sort">Sort</label><select id="${scope}-sort" data-filter="sort" data-scope="${scope}">${opt('newest','Newest first',st.sort)}${opt('oldest','Oldest first',st.sort)}${opt('priority','Priority',st.sort)}</select></div>
   </div>
   <div class="field rows-field"><label for="${scope}-per-page">Rows per page</label><select id="${scope}-per-page" data-rows-per-page="${scope}">${PER_PAGE.map(n=>opt(n,n,st.per_page)).join('')}</select></div>
  </div>`;
 }

 function paginationHtml(scope,p={}){
  const total=val(p.total),pages=Math.max(1,val(p.total_pages)||1),page=Math.min(Math.max(1,val(p.page)||1),pages);
  if(!total)return '';
  let nums=[];
  if(pages<=7){for(let i=1;i<=pages;i++)nums.push(i)}
  else{
   const start=Math.max(1,page-2),end=Math.min(pages,page+2);
   if(start>1){nums.push(1);if(start>2)nums.push('…')}
   for(let i=start;i<=end;i++)nums.push(i);
   if(end<pages){if(end<pages-1)nums.push('…');nums.push(pages)}
  }
  const numBtn=n=>typeof n==='number'
   ?`<button type="button" class="btn btn-sm btn-secondary page-num${n===page?' active':''}" data-page-num="${n}" data-scope="${scope}" ${n===page?'disabled':''}>${n}</button>`
   :`<span class="pagination-ellipsis">${n}</span>`;
  return `<div class="pagination-bar">
   <span class="pagination-info">Showing ${val(p.from)}–${val(p.to)} of ${total} alerts · Page ${page} of ${pages}</span>
   <div class="pagination-controls">
    <button type="button" class="btn btn-sm btn-secondary" data-page-action="prev" data-scope="${scope}" ${page<=1?'disabled':''}>Previous</button>
    ${nums.map(numBtn).join('')}
    <button type="button" class="btn btn-sm btn-secondary" data-page-action="next" data-scope="${scope}" ${page>=pages?'disabled':''}>Next</button>
   </div>
  </div>`;
 }

 function goPage(scope,page){state[scope].page=Math.max(1,page);loadScope(scope)}

 async function loadScope(scope){
  const st=state[scope],listEl=$(`#${scope}-list`),pagEl=$(`#${scope}-pagination`),totalEl=$(`#${scope}-total`);
  if(!listEl||!pagEl)return;
  try{
   const d=await req(alertQuery(scope,st)),rows=d.alerts||[],p=d.pagination||{};
   rows.forEach(a=>{alertById[a.id]=a});
   if(scope==='active'&&d.stats)renderStats(d.stats);
   if(totalEl)totalEl.textContent=`${val(p.total)} records`;
   if(!rows.length){
    listEl.innerHTML=`<p class="empty">${scope==='active'?'No active alerts match the current filters.':'No resolved alerts match the current filters.'}</p>`;
    pagEl.innerHTML='';return;
   }
   listEl.innerHTML=`<div class="notice-list">${rows.map(a=>alertNotice(a,canAct,scope==='resolved')).join('')}</div>`;
   pagEl.innerHTML=paginationHtml(scope,p);
   listEl.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
    if(b.dataset.act==='classify'){const a=alertById[Number(b.dataset.id)];if(a)openClassifyPanel(a);return}
    actAlert(Number(b.dataset.id),b.dataset.act,b);
   });
   pagEl.querySelectorAll('[data-page-num],[data-page-action]').forEach(b=>b.onclick=()=>{
    const s=b.dataset.scope;
    if(b.dataset.pageNum)goPage(s,Number(b.dataset.pageNum));
    else goPage(s,state[s].page+(b.dataset.pageAction==='next'?1:-1));
   });
  }catch(e){listEl.innerHTML=`<div class="error">${esc(e.message)}</div>`}
 }

 async function reloadAll(){
  alertById={};
  await Promise.all([loadScope('active'),loadScope('resolved')]);
 }
 alertReload=reloadAll;

 root.innerHTML=`<section class="grid">
  <article class="panel metric-card"><span class="metric-label">Total Active Alerts</span><strong id="stat-active">0</strong><small>Open, acknowledged, or admin classified</small></article>
  <article class="panel metric-card warn"><span class="metric-label">Unclassified Waste</span><strong id="stat-unclassified">0</strong><small>Awaiting physical inspection</small></article>
  <article class="panel metric-card warn"><span class="metric-label">Pending Reviews</span><strong id="stat-reviews">0</strong><small>Low-confidence classifications</small></article>
  <article class="panel metric-card warn"><span class="metric-label">Collection Alerts</span><strong id="stat-collection">0</strong><small>DSS priority notifications</small></article>
  <article class="panel metric-card"><span class="metric-label">Bin Capacity Warnings</span><strong id="stat-capacity">0</strong><small>Full or near-full bins</small></article>
  <article class="panel metric-card ok"><span class="metric-label">Resolved Alerts</span><strong id="stat-resolved">0</strong><small>Completed records</small></article>

  <article class="panel full" id="active-panel">
   <div class="rail-head"><div><p class="eyebrow">Needs attention</p><h2>Active alerts</h2></div><span class="muted" id="active-total">0 records</span></div>
   ${toolbarHtml('active',state.active)}
   <div id="active-list"><p class="loading">Loading alerts…</p></div>
   <div id="active-pagination"></div>
  </article>

  <article class="panel full" id="resolved-panel">
   <div class="rail-head"><div><p class="eyebrow">Audit trail</p><h2>Resolved alerts</h2></div><span class="muted" id="resolved-total">0 records</span></div>
   ${toolbarHtml('resolved',state.resolved)}
   <div id="resolved-list"><p class="loading">Loading alerts…</p></div>
   <div id="resolved-pagination"></div>
  </article>
 </section>`;

 ['active','resolved'].forEach(scope=>{
  const st=state[scope];
  $(`#${scope}-q`)?.addEventListener('input',e=>{
   clearTimeout(searchTimers[scope]);
   searchTimers[scope]=setTimeout(()=>{st.q=e.target.value.trim();st.page=1;loadScope(scope)},350);
  });
  $(`#${scope}-type`)?.addEventListener('change',e=>{st.type=e.target.value;st.page=1;loadScope(scope)});
  $(`#${scope}-priority`)?.addEventListener('change',e=>{st.priority=e.target.value;st.page=1;loadScope(scope)});
  $(`#${scope}-sort`)?.addEventListener('change',e=>{st.sort=e.target.value;st.page=1;loadScope(scope)});
  $(`#${scope}-per-page`)?.addEventListener('change',e=>{st.per_page=Number(e.target.value)||10;st.page=1;loadScope(scope)});
 });

 async function actAlert(id,action,btn){
  const note=action==='resolve'?(prompt('Resolution note (optional):')||''):'';
  btn.disabled=true;
  try{
   await req('api/alerts.php',{method:'POST',body:JSON.stringify({id,action,note})});
   await reloadAll();
  }catch(e){alert(e.message);btn.disabled=false}
 }

 await reloadAll();
}

async function users(){
 if(!await authUsers())return;
 let searchTimer=null;

 function render(){
  root.innerHTML=`<section class="grid">
   <article class="panel full">
    <div class="rail-head">
     <div><p class="eyebrow">Administration</p><h2>Maintenance staff accounts</h2></div>
     <button class="btn" id="toggle-create" type="button">+ Create Maintenance Staff Account</button>
    </div>
    <div id="create-wrap" hidden>
     <form class="filters" id="create-user">
      <div class="field"><label for="cu-name">Full Name</label><input type="text" id="cu-name" name="full_name" required maxlength="150" autocomplete="off"></div>
      <div class="field"><label for="cu-username">Username</label><input type="text" id="cu-username" name="username" required minlength="3" maxlength="50" autocomplete="off"></div>
      <div class="field"><label for="cu-email">Email Address</label><input type="email" id="cu-email" name="email" required autocomplete="off"></div>
      <div class="field"><label for="cu-password">Password</label><input type="password" id="cu-password" name="password" required minlength="8" autocomplete="new-password"></div>
      <div class="field"><label for="cu-confirm">Confirm Password</label><input type="password" id="cu-confirm" name="confirm_password" required minlength="8" autocomplete="new-password"></div>
      <div class="field"><label for="cu-status">Account Status</label><select id="cu-status" name="is_active"><option value="1">Active</option><option value="0">Inactive</option></select></div>
      <button class="btn" type="submit">Create Account</button>
      <button class="btn btn-secondary" type="button" id="cancel-create">Cancel</button>
     </form>
     <p id="user-message" class="form-message" role="status"></p>
    </div>
   </article>
   <article class="panel full">
    <div class="rail-head">
     <div><p class="eyebrow">Directory</p><h2>All accounts</h2></div>
     <div class="field" style="min-width:220px"><label for="user-search">Search</label><input type="search" id="user-search" placeholder="Name, username or email…"></div>
    </div>
    <div id="users-list"><p class="loading">Loading accounts…</p></div>
   </article>
  </section>`;

  $('#toggle-create').onclick=()=>{$('#create-wrap').hidden=!$('#create-wrap').hidden};
  $('#cancel-create').onclick=()=>{$('#create-wrap').hidden=true;$('#user-message').textContent=''};

  $('#create-user').onsubmit=async e=>{
   e.preventDefault();
   const f=e.target,b=f.querySelector('button[type="submit"]'),msg=$('#user-message');
   const fd=new FormData(f);
   if(fd.get('password')!==fd.get('confirm_password')){msg.textContent='Passwords do not match.';msg.style.color='var(--danger)';return}
   b.disabled=true;msg.textContent='Creating account…';msg.style.color='var(--muted)';
   try{
    await req('api/users.php',{method:'POST',body:JSON.stringify({
     full_name:fd.get('full_name'),username:fd.get('username'),email:fd.get('email'),
     password:fd.get('password'),confirm_password:fd.get('confirm_password'),is_active:Number(fd.get('is_active'))
    })});
    msg.textContent='Maintenance Staff account created.';msg.style.color='#2E7D32';
    f.reset();$('#create-wrap').hidden=true;
    await query();
   }catch(err){msg.textContent=err.message;msg.style.color='var(--danger)'}
   finally{b.disabled=false}
  };

  $('#user-search').oninput=e=>{
   clearTimeout(searchTimer);
   searchTimer=setTimeout(()=>query(e.target.value.trim()),300);
  };

  $('#users-list').addEventListener('click',async e=>{
   const btn=e.target.closest('[data-action]');if(!btn)return;
   const id=Number(btn.dataset.id),action=btn.dataset.action;btn.disabled=true;
   try{
    if(action==='edit'){
     const name=prompt('Full name:',btn.dataset.name);
     if(name===null)return;
     const email=prompt('Email address:',btn.dataset.email);
     if(email===null)return;
     await req('api/users.php',{method:'PATCH',body:JSON.stringify({id,full_name:name,email})});
    }else if(action==='reset'){
     const pw=prompt('New password (min 8 characters):');
     if(pw===null)return;
     await req('api/users.php',{method:'PATCH',body:JSON.stringify({id,password:pw})});
    }else if(action==='toggle'){
     await req('api/users.php',{method:'PATCH',body:JSON.stringify({id,is_active:Number(btn.dataset.active)})});
    }
    await query($('#user-search').value.trim());
   }catch(err){alert(err.message);btn.disabled=false}
  });
 }

 async function query(q=''){
  try{
   const d=await req(`api/users.php${q?`?q=${encodeURIComponent(q)}`:''}`);
   $('#users-list').innerHTML=table(['Name','Username','Email','Role','Status','Created','Actions'],(d.users||[]).map(u=>{
    const isSelf=String(u.id)===String(user.id),active=Number(u.is_active);
    const actions=[
     `<button class="btn btn-sm" data-action="edit" data-id="${esc(u.id)}" data-name="${esc(u.full_name||'')}" data-email="${esc(u.email)}">Edit</button>`,
     isSelf?`<span class="badge">Your Account</span>`:`<button class="btn btn-sm" data-action="reset" data-id="${esc(u.id)}">Reset Password</button>`,
     isSelf?'':`<button class="btn btn-sm" data-action="toggle" data-id="${esc(u.id)}" data-active="${active?0:1}">${active?'Deactivate':'Activate'}</button>`
    ].join(' ');
    return `<tr><td><strong>${esc(u.full_name||u.username)}</strong></td><td>${esc(u.username)}</td><td>${esc(u.email)}</td><td>${badge(u.role==='admin'?'Admin':'Maintenance Staff')}</td><td>${badge(active?'Active':'Inactive',active?'resolved':'high')}</td><td>${date(u.created_at)}</td><td>${actions}</td></tr>`;
   }),'No accounts found.');
  }catch(e){$('#users-list').innerHTML=`<div class="error">${esc(e.message)}</div>`}
 }

 render();
 await query();
}

async function logout(){
 try{await req('api/logout.php',{method:'POST'})}
 finally{redirect('login.html')}
}

$('#logout')?.addEventListener('click',logout);

const actions={
  admin:()=>loadDashboard(true),
  maintenance:()=>loadDashboard(false),
  maintenance_dashboard:()=>{},
  monitoring,
  classifications,
  reports,
  export_fill_history: exportFillHistory,
  weekly_report: generateWeeklyPDF,
  monthly_report: generateMonthlyPDF,
  sustainability_template: downloadSustainabilityTemplate,
  alerts: alertsPage,
  users
};

(actions[page]||(()=>message('Unknown page.','error')))();

})();
