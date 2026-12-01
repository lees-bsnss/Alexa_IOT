/**
 * js/maintenance_dashboard.js
 * Maintenance staff dashboard controller.
 * Loads data from maintenance APIs and renders the operational dashboard.
 */
(function(){
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"').replace(/'/g, '"\'');
const pct = v => `${(Number(v)||0).toFixed(1)}%`;

function emptyState(title, desc, icon) { icon = icon || '🗑️'; return `<div class="empty-state"><div class="empty-state-icon">${icon}</div><h3 class="empty-state-title">${esc(title)}</h3><p class="empty-state-description">${esc(desc)}</p></div>`; }
function greeting() { const h = new Date().getHours(); const el = $('#greeting'); if (el) el.textContent = h < 12 ? 'Good morning' : (h < 18 ? 'Good afternoon' : 'Good evening'); }
function updateWelcomeDate() { const e = $('#welcome-date'); if (!e) return; const d = new Date(); e.textContent = d.toLocaleDateString('en-US', {weekday:'long', year:'numeric', month:'long', day:'numeric'}); }

function getStatusClass(secondsSinceUpdate) {
    return secondsSinceUpdate < 300 ? 'online' : 'offline';
}

function getBinStatusClass(fillPercent, status) {
    if (status === 'Offline') return 'offline';
    if (fillPercent >= 90 || status === 'Full') return 'full';
    if (fillPercent >= 70 || status === 'Near Full' || status === 'Almost Full') return 'nearly-full';
    return 'normal';
}

function getBinStatusText(fillPercent, status) {
    if (status === 'Offline') return 'Offline';
    if (fillPercent >= 90 || status === 'Full') return 'Full';
    if (fillPercent >= 70 || status === 'Near Full' || status === 'Almost Full') return 'Nearly Full';
    return 'Normal';
}

function getBinEmoji(wasteType) {
    if (!wasteType) return '🗑️';
    if (wasteType.includes('Paper')) return '📄';
    if (wasteType.includes('Plastic')) return '🥤';
    if (wasteType.includes('Biodegradable')) return '🌱';
    return '🗑️';
}

function getActionClass(action) {
    if (['QUEUED_FOR_SORTING','MANUALLY_CONFIRMED_FOR_SORTING','MANUALLY_RECLASSIFIED_FOR_SORTING','MANUALLY_APPROVED_FOR_SORTING'].includes(action)) return 'success';
    if (['UNCLASSIFIED_WASTE','UNIDENTIFIED_OBJECT','REJECTED_LOW_CONFIDENCE','BLOCKED_BIN_FULL'].includes(action)) return 'warning';
    return 'info';
}

function getActionLabel(action) {
    const m = {
        QUEUED_FOR_SORTING: 'Queued for Sorting',
        REJECTED_LOW_CONFIDENCE: 'Pending Review',
        UNCLASSIFIED_WASTE: 'Unclassified Waste',
        UNIDENTIFIED_OBJECT: 'Unclassified Waste',
        MANUALLY_CONFIRMED_FOR_SORTING: 'Manually Confirmed',
        MANUALLY_RECLASSIFIED_FOR_SORTING: 'Manually Reclassified',
        MANUALLY_APPROVED_FOR_SORTING: 'Manually Approved',
        BLOCKED_BIN_FULL: 'Blocked - Bin Full',
        SORTED_ON_DEVICE: 'Sorted on Device'
    };
    return m[action] || action || '—';
}

async function req(url, opts) {
  const r = await fetch(url, {credentials:'same-origin', headers:{'Content-Type':'application/json'}, ...opts});
  let d;
  try { d = await r.json(); } catch { throw Error('Unreadable response'); }
  if (!r.ok) throw Error(d.error || 'Request failed (' + r.status + ')');
  return d;
}

async function loadDashboard() {
  try {
    const [stat, monitor, dss, det, alerts, history, collection] = await Promise.all([
      req('api/maintenance_dashboard.php'),
      req('api/maintenance_monitoring.php'),
      req('api/maintenance_dss.php'),
      req('api/latest_detection.php'),
      req('api/maintenance_alerts.php'),
      req('api/maintenance_history.php'),
      req('api/maintenance_collection.php')
    ]).catch(e => { console.error('Dashboard API error:', e); throw e; });

    const s = stat.stats || {};
    const machineComponents = [
        { key: 'esp32', label: 'ESP32 Device', icon: '📡', type: 'IoT / Sensors' },
        { key: 'ultrasonic', label: 'Ultrasonic Sensors', icon: '📏', type: 'Fill Level' },
        { key: 'webcam', label: 'Webcam / AI Classifier', icon: '📷', type: 'Waste Detection' },
        { key: 'conveyor', label: 'Conveyor Motor', icon: '⚙️', type: 'Waste Transport' },
        { key: 'sorting', label: 'Sorting Mechanism', icon: '🔄', type: 'Gate & Motor' }
    ];

    // Map devices to components
    const deviceMap = {};
    if (monitor.devices) {
        monitor.devices.forEach(d => {
            const name = (d.device || '').toLowerCase();
            if (name.includes('esp') || name.includes('esp32')) deviceMap.esp32 = d;
            else if (name.includes('ultra') || name.includes('sensor')) deviceMap.ultrasonic = d;
            else if (name.includes('cam') || name.includes('webcam')) deviceMap.webcam = d;
            else if (name.includes('motor') || name.includes('conveyor')) deviceMap.conveyor = d;
            else if (name.includes('sort') || name.includes('gate')) deviceMap.sorting = d;
        });
    }

    // Update summary stats
    $('#stat-machine-status').textContent = Object.values(deviceMap).some(d => d.seconds_since_update < 300) ? 'Operational' : 'Offline';
    $('#stat-pending-collection').textContent = s.needs_collection ?? 0;
    $('#stat-completed-today').textContent = s.collected_today ?? 0;
    $('#stat-active-alerts').textContent = s.active_alerts ?? 0;

    greeting();
    updateWelcomeDate();

    // Machine Status Grid
    const machineGrid = $('#machine-status-grid');
    if (machineGrid) {
        machineGrid.innerHTML = machineComponents.map(comp => {
            const device = deviceMap[comp.key];
            const isOnline = device && device.seconds_since_update < 300;
            const lastSeen = device ? `${Math.floor(device.seconds_since_update)}s ago` : 'No data';
            const ip = device ? device.ip : 'N/A';
            const info = device ? device.info : 'Status unavailable';
            
            return `
                <div class="machine-status-card ${isOnline ? 'online' : 'offline'}">
                    <div class="machine-header">
                        <span class="machine-icon">${comp.icon}</span>
                        <div class="machine-info">
                            <h4>${comp.label}</h4>
                            <small>${comp.type}</small>
                        </div>
                        <span class="machine-status ${isOnline ? 'online' : 'offline'}">${isOnline ? 'Operational' : 'Offline'}</span>
                    </div>
                    <div class="machine-details">
                        <div class="detail-row"><span>IP Address:</span><span>${esc(ip)}</span></div>
                        <div class="detail-row"><span>Last Communication:</span><span>${esc(lastSeen)}</span></div>
                        <div class="detail-row"><span>Details:</span><span>${esc(info)}</span></div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Collection Tasks Summary
    const collectionSummary = $('#collection-tasks-summary');
    if (collectionSummary) {
        const binsNeeding = collection.bins_needing_collection || [];
        if (binsNeeding.length > 0) {
            collectionSummary.innerHTML = binsNeeding.slice(0, 3).map(bin => {
                const fillPercent = parseFloat(bin.fill_percent) || 0;
                const status = bin.status || 'Normal';
                const priorityScore = bin.priority_score ? parseFloat(bin.priority_score) : 0;
                const priorityClass = priorityScore >= 80 ? 'critical' : priorityScore >= 60 ? 'high' : priorityScore >= 40 ? 'medium' : 'low';
                const statusClass = getBinStatusClass(fillPercent, status);
                const statusText = getBinStatusText(fillPercent, status);
                const isInProgress = status === 'In Collection';
                
                return `
                    <div class="collection-task-card ${statusClass} ${priorityClass}">
                        <div class="task-header">
                            <div class="task-info">
                                <h4>${bin.waste_type} - ${bin.name}</h4>
                                <p class="task-detail">DSS Priority: ${priorityScore.toFixed(1)}% - ${priorityScore >= 80 ? 'Collect Immediately' : priorityScore >= 60 ? 'High Priority' : priorityScore >= 40 ? 'Moderate Priority' : 'Low Priority'}</p>
                            </div>
                            <span class="task-status ${statusClass}">${statusText}</span>
                        </div>
                        <div class="task-metrics">
                            <div class="metric">
                                <label>Fill Level</label>
                                <div class="metric-value">${fillPercent.toFixed(1)}%</div>
                            </div>
                            <div class="metric">
                                <label>Recommendation</label>
                                <div class="metric-value">${bin.collection_recommendation || 'N/A'}</div>
                            </div>
                        </div>
                        <div class="fill-progress-bar">
                            <div class="fill-progress ${statusClass}" style="width: ${Math.min(100, fillPercent)}%"></div>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            collectionSummary.innerHTML = emptyState('No Collection Tasks', 'All bins are at normal fill levels.', '✓');
        }
    }

    // Bin Monitoring Grid
    const binGrid = $('#bin-monitoring-grid');
    if (binGrid) {
        const bins = monitor.bins || [];
        if (bins.length > 0) {
            binGrid.innerHTML = bins.map(bin => {
                const hasSensorReading = Number(bin.sensor_available) === 1;
                const fillPercent = hasSensorReading ? parseFloat(bin.fill_percent) || 0 : 0;
                const status = hasSensorReading ? (bin.status || 'Normal') : 'Offline';
                const statusClass = getBinStatusClass(fillPercent, status);
                const statusText = getBinStatusText(fillPercent, status);
                const distance = hasSensorReading && bin.distance_cm !== null ? `${bin.distance_cm}cm` : 'Unavailable';
                const lastUpdate = hasSensorReading ? new Date(bin.updated_at).toLocaleString() : 'No sensor readings';
                const fillLevel = hasSensorReading ? `${fillPercent.toFixed(1)}%` : 'Unavailable';
                
                return `
                    <div class="bin-monitoring-card ${statusClass}">
                        <div class="bin-header">
                            <h4>${bin.waste_type}</h4>
                            <span class="bin-status ${statusClass}">${statusText}</span>
                        </div>
                        <div class="bin-metrics">
                            <div class="metric">
                                <label>Fill Level</label>
                                <div class="metric-value">${fillLevel}</div>
                            </div>
                            <div class="metric">
                                <label>Distance</label>
                                <div class="metric-value">${distance}</div>
                            </div>
                            <div class="metric">
                                <label>Condition</label>
                                <div class="metric-value">${hasSensorReading ? status : 'Sensor data unavailable'}</div>
                            </div>
                            <div class="metric">
                                <label>Last Update</label>
                                <div class="metric-value">${lastUpdate}</div>
                            </div>
                        </div>
                        <div class="fill-progress-bar">
                            <div class="fill-progress ${statusClass}" style="width: ${fillPercent}%"></div>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            binGrid.innerHTML = emptyState('No Bin Data', 'No waste bins are currently registered.', '📊');
        }
    }

    // Latest Detection
    const latestDiv = $('#latest-detection');
    if (latestDiv) {
        if (det.ok) {
            latestDiv.innerHTML = `
                <div class="detection-summary-card ${getActionClass(det.action_taken)}">
                    <div class="detection-summary-header">
                        <div class="detection-type">
                            <span class="detection-icon">${getBinEmoji(det.waste_type)}</span>
                            <div>
                                <h4>${det.waste_type}</h4>
                                <p>Confidence: <strong>${det.confidence}%</strong></p>
                            </div>
                        </div>
                        <span class="status-badge ${getActionClass(det.action_taken)}">${getActionLabel(det.action_taken)}</span>
                    </div>
                    <div class="detection-summary-details">
                        <div class="detail-item"><span class="detail-label">Detected At</span><span class="detail-value">${new Date(det.created_at).toLocaleString()}</span></div>
                        <div class="detail-item"><span class="detail-label">Action Taken</span><span class="detail-value">${getActionLabel(det.action_taken)}</span></div>
                        ${det.gate_angle ? `<div class="detail-item"><span class="detail-label">Gate Angle</span><span class="detail-value">${det.gate_angle}°</span></div>` : ''}
                    </div>
                </div>
            `;
        } else {
            latestDiv.innerHTML = emptyState('No AI Detections Yet', 'Waiting for the webcam-based classifier to produce a result.', '🔍');
        }
    }

    // Alerts
    const alertList = $('#alert-list');
    if (alertList) {
        const alertsData = alerts.alerts || [];
        if (alertsData.length > 0) {
            alertList.innerHTML = alertsData.slice(0, 5).map(alert => `
                <div class="alert-item ${alert.priority} ${alert.status === 'open' ? 'unread' : ''}">
                    <div class="alert-content">
                        <h4 class="alert-title">${esc(({unclassified_waste:'Unclassified Waste',low_confidence_classification:'Low-Confidence Classification',dss_priority:'DSS Collection Alert',bin_full:'Bin Full',bin_near_full:'Bin Near Full'})[alert.alert_type]||String(alert.alert_type).replace(/_/g,' '))}</h4>
                        <p class="alert-description">${esc(alert.description)}</p>
                        ${alert.bin_name ? `<p class="alert-bin">Bin: ${esc(alert.bin_name)} (${esc(alert.waste_type)})</p>` : ''}
                        <p class="alert-time">${new Date(alert.created_at).toLocaleString()}</p>
                    </div>
                    <div class="alert-badges">
                        <span class="alert-badge ${alert.priority}">${esc(alert.priority)}</span>
                        <span class="alert-badge status-${alert.status}">${esc(alert.status)}</span>
                    </div>
                </div>
            `).join('');
        } else {
            alertList.innerHTML = emptyState('No Alerts', 'No active alerts at this time.', '🔔');
        }
    }

    // Recent Operations
    const recentOps = $('#recent-operations');
    if (recentOps) {
        const ops = [...(history.history || []), ...(collection.recent_operations || [])]
            .sort((a, b) => new Date(b.collected_at || b.created_at) - new Date(a.collected_at || a.created_at))
            .slice(0, 5);
        
        if (ops.length > 0) {
            recentOps.innerHTML = ops.map(op => {
                const time = op.collected_at || op.created_at;
                const type = op.waste_type ? `${op.waste_type} ${op.collection_status ? 'Collection' : 'Detection'}` : op.activity_type ? op.activity_type.replace('_', ' ') : 'Activity';
                const user = op.collected_by || op.performed_by || 'System';
                const note = op.note || op.description || '';
                
                return `
                    <div class="recent-op-item">
                        <div class="recent-op-info">
                            <h4>${esc(type)}</h4>
                            <p>${esc(op.bin_name || '')} \u00b7 by ${esc(user)}</p>
                            <small>${new Date(time).toLocaleString()}</small>
                            ${note ? `<p class="recent-op-note">${esc(note)}</p>` : ''}
                        </div>
                        <span class="recent-op-status ${op.collection_status || ''}">${esc(op.collection_status || op.status || '')}</span>
                    </div>
                `;
            }).join('');
        } else {
            recentOps.innerHTML = emptyState('No Recent Operations', 'No operational activities recorded yet.', '📋');
        }
    }

  } catch (err) {
    console.error('Dashboard error:', err);
    // Don't overwrite the whole content, just show error in specific sections
  }
}

loadDashboard();
setInterval(loadDashboard, 30000);
})();