(function () {
  'use strict';

  var sensorNames = ['plastic', 'paper', 'bio'];
  var freshnessLimitMs = 30 * 60 * 1000;
  var status = document.getElementById('dashboard-status');
  var refreshing = false;

  function display(value) {
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  function number(value) {
    if (value === null || value === undefined || value === '') return null;
    var parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function parsedDate(value) {
    if (!value) return null;
    var parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function date(value) {
    var parsed = parsedDate(value);
    return parsed ? parsed.toLocaleString() : '—';
  }

  function age(value) {
    var parsed = parsedDate(value);
    return parsed ? Date.now() - parsed.getTime() : null;
  }

  function relativeAge(milliseconds) {
    if (milliseconds === null) return 'time unavailable';
    if (milliseconds < 60000) return 'just now';
    var minutes = Math.floor(milliseconds / 60000);
    if (minutes < 60) return minutes + ' min ago';
    var hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' hr ago';
    return Math.floor(hours / 24) + ' day(s) ago';
  }

  function addCell(row, value) {
    var cell = document.createElement('td');
    cell.textContent = display(value);
    row.appendChild(cell);
  }

  function emptyRow(body, columns, message) {
    body.replaceChildren();
    var row = document.createElement('tr');
    var cell = document.createElement('td');
    cell.colSpan = columns;
    cell.className = 'table-empty';
    cell.textContent = message;
    row.appendChild(cell);
    body.appendChild(row);
  }

  function latestBySensor(readings) {
    var latest = {};
    readings.forEach(function (reading) {
      if (!latest[reading.sensor_name]) latest[reading.sensor_name] = reading;
    });
    return latest;
  }

  function renderBins(latest) {
    var container = document.getElementById('latest-bins');
    container.replaceChildren();

    sensorNames.forEach(function (name) {
      var reading = latest[name];
      var fill = number(reading && reading.fill_percent);
      var card = document.createElement('article');
      card.className = 'sensor-card';

      var title = document.createElement('h3');
      title.textContent = name + ' bin';
      card.appendChild(title);

      var value = document.createElement('strong');
      value.className = 'sensor-value';
      value.textContent = fill === null ? 'No data' : fill.toFixed(1) + '%';
      card.appendChild(value);

      var details = document.createElement('span');
      details.className = 'sensor-details';
      if (!reading) {
        details.textContent = 'No reading received yet.';
      } else {
        var distance = number(reading.distance_cm);
        details.textContent = (distance === null ? 'Distance unavailable' : distance.toFixed(1) + ' cm') +
          ' · ' + (reading.is_full === null || reading.is_full === undefined
            ? 'status unavailable'
            : (reading.is_full ? 'FULL' : 'not full'));
      }
      card.appendChild(details);

      var time = document.createElement('span');
      time.className = 'sensor-time';
      time.textContent = reading
        ? 'Updated ' + date(reading.created_at) + ' · ' + relativeAge(age(reading.created_at))
        : 'Awaiting first sample';
      card.appendChild(time);

      var track = document.createElement('div');
      track.className = 'progress-track';
      var bar = document.createElement('div');
      bar.className = 'progress-fill';
      bar.style.width = (fill === null ? 0 : Math.max(0, Math.min(100, fill))) + '%';
      if (fill !== null && fill >= 90) bar.dataset.level = 'critical';
      else if (fill !== null && fill >= 75) bar.dataset.level = 'warning';
      track.appendChild(bar);
      card.appendChild(track);
      container.appendChild(card);
    });
  }

  function renderAlerts(latest) {
    var container = document.getElementById('maintenance-alerts');
    var alerts = [];
    var hasAnyReading = sensorNames.some(function (name) { return Boolean(latest[name]); });

    if (!hasAnyReading) {
      alerts.push({
        level: 'critical',
        title: 'No sensor readings available',
        message: 'Check that the ESP32 is powered, connected to Wi-Fi, and successfully posting readings to Supabase.'
      });
    }

    sensorNames.forEach(function (name) {
      var reading = latest[name];
      if (!reading) {
        if (hasAnyReading) {
          alerts.push({
            level: 'warning',
            title: name + ' bin has no reading',
            message: 'Inspect this bin’s sensor and confirm the device is sending its reading.'
          });
        }
        return;
      }

      var fill = number(reading.fill_percent);
      var elapsed = age(reading.created_at);
      if (elapsed !== null && elapsed > freshnessLimitMs) {
        alerts.push({
          level: 'warning',
          title: name + ' bin reading may be stale',
          message: 'Last report was ' + relativeAge(elapsed) + '. Check the ESP32 connection and sensor.'
        });
      }
      if (fill === null && reading.is_full !== true) {
        alerts.push({
          level: 'warning',
          title: name + ' bin fill estimate is unavailable',
          message: 'Inspect the sensor and confirm the ESP32 is sending a valid fill percentage.'
        });
      } else if (fill !== null && (fill < 0 || fill > 100)) {
        alerts.push({
          level: 'critical',
          title: name + ' bin reports an invalid fill level',
          message: 'The received value is ' + fill + '%. Inspect the sensor calibration and firmware mapping.'
        });
      } else if (reading.is_full === true || (fill !== null && fill >= 100)) {
        alerts.push({
          level: 'critical',
          title: name + ' bin is full',
          message: 'Arrange collection, then confirm the bin is clear and the sensor reports normally.'
        });
      } else if (fill !== null && fill >= 90) {
        alerts.push({
          level: 'warning',
          title: name + ' bin is nearly full',
          message: 'Plan collection soon and recheck the fill estimate after service.'
        });
      } else if (fill !== null && fill >= 75) {
        alerts.push({
          level: 'warning',
          title: name + ' bin is filling up',
          message: 'Schedule a check or collection before it reaches capacity.'
        });
      }
    });

    container.replaceChildren();
    if (!alerts.length) {
      var allClear = document.createElement('article');
      allClear.className = 'alert-item';
      var title = document.createElement('strong');
      title.textContent = 'No immediate action indicated';
      var message = document.createElement('p');
      message.textContent = 'Latest readings are available and no bin has reached the configured high-fill threshold.';
      allClear.append(title, message);
      container.appendChild(allClear);
      return;
    }

    alerts.forEach(function (alert) {
      var item = document.createElement('article');
      item.className = 'alert-item';
      item.dataset.level = alert.level;
      var title = document.createElement('strong');
      title.textContent = alert.title;
      var message = document.createElement('p');
      message.textContent = alert.message;
      item.append(title, message);
      container.appendChild(item);
    });
  }

  function renderSensorHistory(readings) {
    var body = document.getElementById('sensor-history-rows');
    if (!readings.length) {
      emptyRow(body, 6, 'No sensor readings have been recorded yet.');
      return;
    }
    body.replaceChildren();
    readings.slice(0, 30).forEach(function (reading) {
      var row = document.createElement('tr');
      var fill = number(reading.fill_percent);
      var distance = number(reading.distance_cm);
      addCell(row, date(reading.created_at));
      addCell(row, reading.sensor_name);
      addCell(row, fill === null ? 'Unavailable' : fill.toFixed(1) + '%');
      addCell(row, distance === null ? '—' : distance.toFixed(1) + ' cm');
      addCell(row, reading.is_full === null ? '—' : (reading.is_full ? 'Yes' : 'No'));
      addCell(row, reading.device_id);
      body.appendChild(row);
    });
  }

  function renderDetectionHistory(detections) {
    var body = document.getElementById('detection-history-rows');
    if (!detections.length) {
      emptyRow(body, 4, 'No detections have been recorded yet.');
      return;
    }
    body.replaceChildren();
    detections.slice(0, 10).forEach(function (record) {
      var row = document.createElement('tr');
      var confidence = number(record.confidence);
      addCell(row, date(record.created_at));
      addCell(row, record.label);
      addCell(row, confidence === null ? '—' : confidence.toFixed(1) + '%');
      addCell(row, record.device_id);
      body.appendChild(row);
    });
  }

  function render(readings, detections) {
    var latest = latestBySensor(readings);
    var fullBins = sensorNames.filter(function (name) {
      var reading = latest[name];
      var fill = number(reading && reading.fill_percent);
      return reading && (reading.is_full === true || (fill !== null && fill >= 100));
    }).length;
    var highBins = sensorNames.filter(function (name) {
      var fill = number(latest[name] && latest[name].fill_percent);
      return fill !== null && fill >= 75;
    }).length;
    var newestSensorAge = readings.length ? age(readings[0].created_at) : null;
    var latestDetection = detections.length ? detections[0] : null;

    document.getElementById('metric-full-bins').textContent = String(fullBins);
    document.getElementById('metric-high-bins').textContent = String(highBins);
    document.getElementById('metric-last-report').textContent = readings.length
      ? relativeAge(newestSensorAge)
      : 'No data';
    document.getElementById('metric-latest-detection').textContent = latestDetection
      ? display(latestDetection.label)
      : 'No data';

    renderBins(latest);
    renderAlerts(latest);
    renderSensorHistory(readings);
    renderDetectionHistory(detections);
  }

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    status.textContent = 'Refreshing live Supabase data…';
    status.dataset.kind = '';
    try {
      var result = await Promise.all([
        window.SupabaseSensors.list(100, 0),
        window.SupabaseDetections.list(100, 0)
      ]);
      render(result[0], result[1]);
      status.textContent = 'Showing the latest ' + result[0].length +
        ' sensor reading(s) and ' + result[1].length + ' detection(s).';
    } catch (error) {
      status.textContent = error.message || 'Could not load Supabase data.';
      status.dataset.kind = 'error';
    } finally {
      refreshing = false;
    }
  }

  async function start() {
    try {
      var current = await window.SupabaseAuth.requireRole('maintenance');
      if (!current) return;
      document.getElementById('current-user').textContent =
        current.profile.full_name || current.profile.username;
      document.getElementById('refresh-dashboard').addEventListener('click', refresh);
      document.getElementById('logout-button').addEventListener('click', function () {
        window.SupabaseAuth.signOut().catch(function (error) {
          console.error('Sign-out request failed:', error);
        }).finally(function () {
          window.location.replace('login.html');
        });
      });
      await refresh();
      window.setInterval(refresh, 15000);
    } catch (error) {
      status.textContent = error.message || 'Could not verify the maintenance session.';
      status.dataset.kind = 'error';
    }
  }

  start();
}());
