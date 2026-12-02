(function () {
  'use strict';

  var sensorNames = ['plastic', 'paper', 'bio'];

  function addCell(row, value) {
    var cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    row.appendChild(cell);
  }

  function renderSensorCards(container, readings) {
    container.replaceChildren();
    var latest = {};
    readings.forEach(function (reading) {
      if (!latest[reading.sensor_name]) latest[reading.sensor_name] = reading;
    });

    sensorNames.forEach(function (name) {
      var card = document.createElement('article');
      card.className = 'supabase-sensor-card';
      var title = document.createElement('h3');
      title.textContent = name.charAt(0).toUpperCase() + name.slice(1) + ' bin';
      card.appendChild(title);

      var reading = latest[name];
      var fill = document.createElement('strong');
      fill.textContent = !reading || reading.fill_percent === null
        ? 'No data'
        : Number(reading.fill_percent).toFixed(1) + '%';
      card.appendChild(fill);

      var details = document.createElement('p');
      if (!reading) {
        details.textContent = 'No reading received yet.';
      } else {
        var distance = reading.distance_cm === null
          ? 'distance unavailable'
          : Number(reading.distance_cm).toFixed(1) + ' cm';
        var full = reading.is_full === null ? 'status unavailable' : (reading.is_full ? 'FULL' : 'not full');
        details.textContent = distance + ' · ' + full;
      }
      card.appendChild(details);
      container.appendChild(card);
    });
  }

  function renderSensorHistory(body, readings) {
    body.replaceChildren();
    if (!readings.length) {
      var emptyRow = document.createElement('tr');
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 7;
      emptyCell.textContent = 'No sensor readings have been recorded yet.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
      return;
    }

    readings.slice(0, 30).forEach(function (reading) {
      var row = document.createElement('tr');
      addCell(row, reading.created_at ? new Date(reading.created_at).toLocaleString() : '—');
      addCell(row, reading.device_id);
      addCell(row, reading.sensor_name);
      addCell(row, reading.fill_percent === null ? 'Unavailable' : Number(reading.fill_percent).toFixed(1) + '%');
      addCell(row, reading.distance_cm === null ? '—' : Number(reading.distance_cm).toFixed(1) + ' cm');
      addCell(row, reading.is_full === null ? '—' : (reading.is_full ? 'Yes' : 'No'));
      addCell(row, reading.rssi === null ? '—' : reading.rssi + ' dBm');
      body.appendChild(row);
    });
  }

  function renderDetections(body, records) {
    body.replaceChildren();
    if (!records.length) {
      var emptyRow = document.createElement('tr');
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 6;
      emptyCell.textContent = 'No detections have been recorded yet.';
      emptyRow.appendChild(emptyCell);
      body.appendChild(emptyRow);
      return;
    }

    records.slice(0, 20).forEach(function (record) {
      var row = document.createElement('tr');
      addCell(row, record.created_at ? new Date(record.created_at).toLocaleString() : '—');
      addCell(row, record.device_id);
      addCell(row, record.label);
      addCell(row, record.confidence === null ? '—' : Number(record.confidence).toFixed(1) + '%');
      addCell(row, record.image_name);
      addCell(row, record.rssi === null ? '—' : record.rssi + ' dBm');
      body.appendChild(row);
    });
  }

  async function loadDashboard(root) {
    var status = root.querySelector('[data-dashboard-status]');
    status.textContent = 'Loading live Supabase data…';
    try {
      var results = await Promise.all([
        window.SupabaseDetections.list(100),
        window.SupabaseSensors.list(100)
      ]);
      renderSensorCards(root.querySelector('[data-sensor-cards]'), results[1]);
      renderSensorHistory(root.querySelector('[data-sensor-history]'), results[1]);
      renderDetections(root.querySelector('[data-detection-history]'), results[0]);
      status.textContent = 'Loaded ' + results[0].length + ' detections and ' +
        results[1].length + ' sensor readings. Refreshes every 15 seconds.';
    } catch (error) {
      status.textContent = 'Could not load Supabase data: ' + error.message;
    }
  }

  document.querySelectorAll('[data-supabase-dashboard]').forEach(function (root) {
    var refresh = root.querySelector('[data-dashboard-refresh]');
    var refreshNow = function () { loadDashboard(root); };
    refresh.addEventListener('click', refreshNow);
    refreshNow();
    window.setInterval(refreshNow, 15000);
  });
}());
