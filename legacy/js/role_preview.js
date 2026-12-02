(function () {
  'use strict';

  var tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  var panels = [
    document.getElementById('admin-panel'),
    document.getElementById('maintenance-panel')
  ];
  var status = document.getElementById('preview-status');
  var refreshButton = document.getElementById('refresh-preview');
  var sensorNames = ['plastic', 'paper', 'bio'];

  function activateTab(index, moveFocus) {
    tabs.forEach(function (tab, tabIndex) {
      var active = tabIndex === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach(function (panel, panelIndex) {
      panel.hidden = panelIndex !== index;
    });
    if (moveFocus) tabs[index].focus();
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      activateTab(index, false);
    });
    tab.addEventListener('keydown', function (event) {
      var nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      activateTab(nextIndex, true);
    });
  });

  function displayValue(value) {
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  function normalizeLabel(value) {
    var label = String(value || '').toLowerCase();
    return label === 'biodegradable' ? 'bio' : label;
  }

  function addCell(row, value) {
    var cell = document.createElement('td');
    cell.textContent = displayValue(value);
    row.appendChild(cell);
  }

  function renderDetectionRows(element, records, emptyMessage) {
    element.replaceChildren();
    if (!records.length) {
      var emptyRow = document.createElement('tr');
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 6;
      emptyCell.textContent = emptyMessage;
      emptyRow.appendChild(emptyCell);
      element.appendChild(emptyRow);
      return;
    }

    records.slice(0, 20).forEach(function (record) {
      var row = document.createElement('tr');
      var time = record.created_at ? new Date(record.created_at).toLocaleString() : '—';
      var confidence = record.confidence === null ? '—' : Number(record.confidence).toFixed(1) + '%';
      var rssi = record.rssi === null ? '—' : record.rssi + ' dBm';
      addCell(row, time);
      addCell(row, record.device_id);
      addCell(row, record.label);
      addCell(row, confidence);
      addCell(row, record.image_name);
      addCell(row, rssi);
      element.appendChild(row);
    });
  }

  function renderSensorHistory(element, readings) {
    element.replaceChildren();
    if (!readings.length) {
      var emptyRow = document.createElement('tr');
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 7;
      emptyCell.textContent = 'No sensor readings have been recorded yet.';
      emptyRow.appendChild(emptyCell);
      element.appendChild(emptyRow);
      return;
    }

    readings.slice(0, 30).forEach(function (reading) {
      var row = document.createElement('tr');
      var time = reading.created_at ? new Date(reading.created_at).toLocaleString() : '—';
      var fill = reading.fill_percent === null
        ? 'Unavailable'
        : Number(reading.fill_percent).toFixed(1) + '%';
      var distance = reading.distance_cm === null
        ? '—'
        : Number(reading.distance_cm).toFixed(1) + ' cm';
      var full = reading.is_full === null ? '—' : (reading.is_full ? 'Yes' : 'No');
      var rssi = reading.rssi === null ? '—' : reading.rssi + ' dBm';
      addCell(row, time);
      addCell(row, reading.device_id);
      addCell(row, reading.sensor_name);
      addCell(row, fill);
      addCell(row, distance);
      addCell(row, full);
      addCell(row, rssi);
      element.appendChild(row);
    });
  }

  function renderSensorCards(element, readings) {
    element.replaceChildren();
    var latest = {};
    readings.forEach(function (reading) {
      if (!latest[reading.sensor_name]) latest[reading.sensor_name] = reading;
    });

    sensorNames.forEach(function (name) {
      var card = document.createElement('article');
      card.className = 'sensor-card';
      var title = document.createElement('h3');
      title.textContent = name.charAt(0).toUpperCase() + name.slice(1) + ' bin';
      card.appendChild(title);

      var reading = latest[name];
      var fill = document.createElement('strong');
      fill.className = 'sensor-fill';
      fill.textContent = !reading || reading.fill_percent === null
        ? 'No data'
        : Number(reading.fill_percent).toFixed(1) + '%';
      card.appendChild(fill);

      var details = document.createElement('p');
      if (!reading) {
        details.textContent = 'No sensor reading received yet.';
      } else {
        var distance = reading.distance_cm === null
          ? 'distance unavailable'
          : Number(reading.distance_cm).toFixed(1) + ' cm';
        var full = reading.is_full === null ? 'status unavailable' : (reading.is_full ? 'FULL' : 'not full');
        details.textContent = distance + ' · ' + full;
      }
      card.appendChild(details);
      element.appendChild(card);
    });
  }

  function renderDashboard(records, readings) {
    var counts = { plastic: 0, paper: 0, bio: 0 };
    var confidenceTotal = 0;
    var confidenceCount = 0;

    records.forEach(function (record) {
      var label = normalizeLabel(record.label);
      if (Object.prototype.hasOwnProperty.call(counts, label)) counts[label] += 1;
      if (record.confidence !== null && Number.isFinite(Number(record.confidence))) {
        confidenceTotal += Number(record.confidence);
        confidenceCount += 1;
      }
    });

    document.getElementById('admin-total').textContent = String(records.length);
    document.getElementById('admin-plastic').textContent = String(counts.plastic);
    document.getElementById('admin-paper').textContent = String(counts.paper);
    document.getElementById('admin-bio').textContent = String(counts.bio);
    document.getElementById('admin-average').textContent = confidenceCount
      ? (confidenceTotal / confidenceCount).toFixed(1) + '%'
      : '—';

    var latest = records[0];
    document.getElementById('maintenance-device').textContent = latest
      ? displayValue(latest.device_id)
      : 'No data';
    document.getElementById('maintenance-last').textContent = latest && latest.created_at
      ? new Date(latest.created_at).toLocaleString()
      : 'No data';
    document.getElementById('maintenance-rssi').textContent = latest && latest.rssi !== null
      ? latest.rssi + ' dBm'
      : '—';
    document.getElementById('maintenance-sensor-count').textContent = String(readings.length);

    renderDetectionRows(document.getElementById('admin-detections'), records, 'No detections recorded yet.');
    renderDetectionRows(document.getElementById('maintenance-activity'), records, 'No device activity recorded yet.');
    renderSensorCards(document.getElementById('admin-sensor-cards'), readings);
    renderSensorCards(document.getElementById('maintenance-sensor-cards'), readings);
    renderSensorHistory(document.getElementById('admin-sensors'), readings);
    renderSensorHistory(document.getElementById('maintenance-sensors'), readings);
  }

  async function loadData() {
    status.textContent = 'Loading live detections and sensor readings…';
    try {
      var results = await Promise.all([
        window.SupabaseDetections.list(100),
        window.SupabaseSensors.list(100)
      ]);
      var records = results[0];
      var readings = results[1];
      renderDashboard(records, readings);
      status.textContent = 'Loaded ' + records.length + ' detection(s) and ' +
        readings.length + ' sensor reading(s) from Supabase.';
    } catch (error) {
      status.textContent = 'Could not load live Supabase data: ' + error.message;
    }
  }

  refreshButton.addEventListener('click', loadData);
  activateTab(0, false);
  loadData();
  window.setInterval(loadData, 15000);
}());
