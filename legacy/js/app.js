// js/app.js - Dashboard: fill levels + logs gikan sa DB (api/get_status.php)
// Protected: redirects to login.html if not authenticated
async function checkAuth() {
  const r = await fetch('api/check_auth.php');
  const d = await r.json();
  if (!d.logged_in) { window.location.href = 'login.html'; return false; }
  return true;
}

// Initialize SSE connection for real-time updates from server
function initSSE() {
  if (typeof EventSource !== 'undefined') {
    const source = new EventSource('api/get_status.php');
    
    source.onopen = function() {
      console.log('SSE connection opened');
    };
    
    source.onerror = function(err) {
      console.error('SSE error', err);
      source.close();
    };
    
    // Handle device_status events - update wireless device indicators
    source.addEventListener('device_status', function(e) {
      const data = JSON.parse(e.data);
      updateDeviceStatus(data.device, data.ip, data.secs_ago);
    });
    
    // Handle new_command events - show queued commands for ESP32 Dev Module
    source.addEventListener('new_command', function(e) {
      const data = JSON.parse(e.data);
      updateCommandQueue(data.id, data.waste_type, data.confidence, data.gate_angle);
    });
    
    // Handle new_detection events - add to recent detections list
    source.addEventListener('new_detection', function(e) {
      const data = JSON.parse(e.data);
      addNewDetection(data);
    });
    
    // Handle fill_update events - update bin fill levels
    source.addEventListener('fill_update', function(e) {
      const data = JSON.parse(e.data);
      updateBinFill(data.id, data.fill_percent, data.status);
    });
    
    return source;
  }
  return null;
}

// Update wireless device status indicators (heartbeat)
function updateDeviceStatus(device, ip, secsAgo) {
  const labels = ['esp32cam', 'esp32dev'];
  const elements = ['📷 ESP32-CAM', '⚙️ ESP32 Dev'];
  
  const statusBar = document.getElementById('devBar');
  if (!statusBar) return;
  
  // Remove old indicators for this device
  statusBar.querySelectorAll('span').forEach(el => {
    if (el.textContent.includes(elements[labels.indexOf(device)])) {
      el.remove();
    }
  });
  
  // Add new status indicator
  const online = secsAgo !== null && secsAgo < 30;
  const dot = online ? '🟢' : '🔴';
  const timeStr = secsAgo !== null ? secsAgo + 's ago' : '';
  
  const span = document.createElement('span');
  span.style.marginRight = '10px';
  span.innerHTML = dot + ' ' + elements[labels.indexOf(device)] + ' (' + ip + ' ' + timeStr + ')';
  statusBar.appendChild(span);
}

// Update command queue display (for ESP32 Dev Module)
function updateCommandQueue(id, wasteType, confidence, gateAngle) {
  const countEl = document.getElementById('queueCount');
  if (countEl) {
    countEl.textContent = parseInt(countEl.textContent) + 1;
  }
  console.log('New command queued:', { id, wasteType, confidence, gateAngle });
}

// Add a new detection to the recent logs table
function addNewDetection(data) {
  const tbody = document.getElementById('logBody');
  if (!tbody) return;
  
  const tr = document.createElement('tr');
  tr.innerHTML = '<td>' + data.created_at + '</td><td>' + data.waste_type + '</td><td>' + data.confidence + '%</td><td>' + data.action_taken + '</td><td>' + (data.gate_angle !== null ? data.gate_angle + '°' : '—') + '</td>';
  tbody.insertBefore(tr, tbody.firstChild);
  
  // Keep only last 10 entries
  if (tbody.children.length > 10) {
    tbody.removeChild(tbody.lastChild);
  }
}

// Update bin fill levels from fill_update events
function updateBinFill(binId, fillPercent, status) {
  const bins = document.querySelectorAll('.bin');
  bins.forEach(bin => {
    const h3 = bin.querySelector('h3');
    if (h3 && h3.textContent.includes(String(binId).replace('Bin ', ''))) {
      const pct = bin.querySelector('.pct');
      const fill = bin.querySelector('.fill');
      const statusDiv = bin.querySelector('.status');
      
      if (pct) pct.textContent = fillPercent.toFixed(1) + '%';
      if (fill) fill.style.height = fillPercent + '%';
      if (statusDiv) statusDiv.textContent = status;
    }
  });
}

async function refreshStatus() {
  if (!(await checkAuth())) return;
  try {
    const r = await fetch('api/get_status.php');
    const data = await r.json();
    document.getElementById('queueCount').textContent = data.queue ?? 0;

    // Device status (wireless heartbeat)
    if (data.devices) {
      let html = '';
      [['esp32cam', '📷 ESP32-CAM'], ['esp32dev', '⚙️ ESP32 Dev']].forEach(([key, label]) => {
        const d = data.devices[key];
        if (d && d.ip) {
          const ago = d.secs_ago !== null ? d.secs_ago + 's ago' : '';
          const online = d.secs_ago !== null && d.secs_ago < 30;
          html += `<span style="margin-right:10px">${online ? '🟢' : '🔴'} ${label} (${d.ip} ${ago})</span>`;
        } else {
          html += `<span style="margin-right:10px">⚪ ${label} (offline)</span>`;
        }
      });
      let devBar = document.getElementById('devBar');
      if (!devBar) {
        devBar = document.createElement('div');
        devBar.id = 'devBar';
        devBar.style.cssText = 'padding:8px 22px;background:#0f172a;font-size:13px';
        document.querySelector('.topbar').after(devBar);
      }
      devBar.innerHTML = html;
    }

    const wrap = document.getElementById('bins');
    wrap.innerHTML = '';
    (data.bins || []).forEach(b => {
      const pct = parseFloat(b.fill_percent);
      let cls = '';
      if (pct >= 95) cls = 'full';
      else if (pct >= 75) cls = 'warn';
      const div = document.createElement('div');
      div.className = 'bin';
      div.innerHTML = `
        <h3>${b.waste_type === 'Paper' ? '📄' : b.waste_type === 'Plastic' ? '🍶' : '🍌'} ${b.name}</h3>
        <div class="bar"><div class="fill ${cls}" style="height:${pct}%"></div></div>
        <div class="pct">${pct.toFixed(1)}%</div>
        <div class="status">${b.status} ${b.distance_cm ? '• ' + b.distance_cm + 'cm' : ''}</div>`;
      wrap.appendChild(div);
    });

    const tbody = document.getElementById('logBody');
    tbody.innerHTML = '';
    if (!data.recent_detections || !data.recent_detections.length) {
      tbody.innerHTML = '<tr><td colspan="5">No detections yet.</td></tr>';
    } else {
      data.recent_detections.forEach(d => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${d.created_at}</td><td>${d.waste_type}</td><td>${d.confidence}%</td><td>${d.action_taken}</td><td>${d.gate_angle !== null ? d.gate_angle + '°' : '—'}</td>`;
        tbody.appendChild(tr);
      });
    }
  } catch (e) { console.error(e); }
}

// Initialize SSE connection for real-time updates from server
const sseSource = initSSE();

// Update clock every second
setInterval(() => document.getElementById('clock').textContent = new Date().toLocaleString(), 1000);

// If SSE is not supported, fallback to 3-second polling
if (!sseSource) {
  setInterval(refreshStatus, 3000);
} else {
  // SSE is active - refreshStatus is called via events, but do a light poll every 10s for safety
  setInterval(refreshStatus, 10000);
}
