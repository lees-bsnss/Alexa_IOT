(function () {
  'use strict';

  var pageSize = 100;
  var sensorNames = ['plastic', 'paper', 'bio'];
  var sensors = [];
  var detections = [];
  var sensorHasMore = null;
  var detectionsHaveMore = null;
  var status = document.getElementById('dashboard-status');

  function display(value) {
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  function number(value) {
    if (value === null || value === undefined || value === '') return null;
    var parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function date(value) {
    if (!value) return '—';
    var parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleString();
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

  function latestBySensor() {
    var latest = {};
    sensors.forEach(function (reading) {
      if (!latest[reading.sensor_name]) latest[reading.sensor_name] = reading;
    });
    return latest;
  }

  function renderLatestBins() {
    var container = document.getElementById('latest-bins');
    var latest = latestBySensor();
    container.replaceChildren();

    sensorNames.forEach(function (name) {
      var reading = latest[name];
      var card = document.createElement('article');
      card.className = 'sensor-card';
      var title = document.createElement('h3');
      title.textContent = name + ' bin';
      card.appendChild(title);

      var fill = number(reading && reading.fill_percent);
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
      time.textContent = reading ? 'Updated ' + date(reading.created_at) : 'Awaiting first sample';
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

  function renderAnalysis() {
    var counts = { plastic: 0, paper: 0, bio: 0 };
    var confidenceTotal = 0;
    var confidenceCount = 0;
    detections.forEach(function (record) {
      var label = String(record.label || '').toLowerCase();
      if (label === 'biodegradable') label = 'bio';
      if (Object.prototype.hasOwnProperty.call(counts, label)) counts[label] += 1;
      var confidence = number(record.confidence);
      if (confidence !== null) {
        confidenceTotal += confidence;
        confidenceCount += 1;
      }
    });

    var latest = latestBySensor();
    var currentFills = sensorNames.map(function (name) {
      return number(latest[name] && latest[name].fill_percent);
    }).filter(function (value) { return value !== null; });
    var fullBins = sensorNames.filter(function (name) {
      var reading = latest[name];
      return reading && (reading.is_full === true || number(reading.fill_percent) >= 100);
    }).length;

    document.getElementById('metric-detections').textContent = String(detections.length);
    document.getElementById('metric-confidence').textContent = confidenceCount
      ? (confidenceTotal / confidenceCount).toFixed(1) + '%'
      : '—';
    document.getElementById('metric-full-bins').textContent = String(fullBins);
    document.getElementById('metric-average-fill').textContent = currentFills.length
      ? (currentFills.reduce(function (sum, value) { return sum + value; }, 0) / currentFills.length).toFixed(1) + '%'
      : '—';
    document.getElementById('analysis-count').textContent =
      'Category counts from ' + detections.length + ' loaded detection(s)';

    var analysis = document.getElementById('category-analysis');
    analysis.replaceChildren();
    var maximum = Math.max(1, counts.plastic, counts.paper, counts.bio);
    ['plastic', 'paper', 'bio'].forEach(function (label) {
      var row = document.createElement('div');
      row.className = 'analysis-row';
      var name = document.createElement('span');
      name.textContent = label.charAt(0).toUpperCase() + label.slice(1);
      var track = document.createElement('div');
      track.className = 'bar-track';
      var bar = document.createElement('div');
      bar.className = 'bar-fill';
      bar.style.width = (counts[label] / maximum * 100) + '%';
      track.appendChild(bar);
      var value = document.createElement('strong');
      value.textContent = String(counts[label]);
      row.append(name, track, value);
      analysis.appendChild(row);
    });
    if (!detections.length) {
      var empty = document.createElement('p');
      empty.className = 'analysis-empty';
      empty.textContent = 'No detections have been recorded yet.';
      analysis.appendChild(empty);
    }
  }

  function renderSensorHistory() {
    var body = document.getElementById('sensor-history-rows');
    if (!sensors.length) {
      emptyRow(body, 7, 'No sensor readings have been recorded yet.');
      return;
    }
    body.replaceChildren();
    sensors.forEach(function (reading) {
      var row = document.createElement('tr');
      var fill = number(reading.fill_percent);
      var distance = number(reading.distance_cm);
      addCell(row, date(reading.created_at));
      addCell(row, reading.device_id);
      addCell(row, reading.sensor_name);
      addCell(row, fill === null ? 'Unavailable' : fill.toFixed(1) + '%');
      addCell(row, distance === null ? '—' : distance.toFixed(1) + ' cm');
      addCell(row, reading.is_full === null || reading.is_full === undefined
        ? '—'
        : (reading.is_full ? 'Yes' : 'No'));
      addCell(row, reading.rssi === null || reading.rssi === undefined ? '—' : reading.rssi + ' dBm');
      body.appendChild(row);
    });
  }

  function renderDetectionHistory() {
    var body = document.getElementById('detection-history-rows');
    if (!detections.length) {
      emptyRow(body, 6, 'No detections have been recorded yet.');
      return;
    }
    body.replaceChildren();
    detections.forEach(function (record) {
      var row = document.createElement('tr');
      var confidence = number(record.confidence);
      addCell(row, date(record.created_at));
      addCell(row, record.device_id);
      addCell(row, record.label);
      addCell(row, confidence === null ? '—' : confidence.toFixed(1) + '%');
      addCell(row, record.image_name);
      addCell(row, record.rssi === null || record.rssi === undefined ? '—' : record.rssi + ' dBm');
      body.appendChild(row);
    });
  }

  function renderDetectionImages() {
    var gallery = document.getElementById('detection-image-gallery');
    var recent = detections.slice(0, 12);
    gallery.replaceChildren();

    if (!recent.length) {
      var empty = document.createElement('p');
      empty.className = 'analysis-empty';
      empty.textContent = 'No detection images have been recorded yet.';
      gallery.appendChild(empty);
      return;
    }

    recent.forEach(function (record) {
      var card = document.createElement('article');
      card.className = 'detection-card';

      var frame = document.createElement('div');
      frame.className = 'detection-image-frame';
      card.appendChild(frame);

      var imagePath = record.image_name;
      if (typeof imagePath !== 'string' || !imagePath) {
        var noImage = document.createElement('span');
        noImage.className = 'detection-image-placeholder';
        noImage.textContent = 'No image path saved for this detection.';
        frame.appendChild(noImage);
      } else {
        var link = document.createElement('a');
        link.className = 'detection-image-link';
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Open full detection image');

        var image = document.createElement('img');
        image.alt = 'Captured image classified as ' + display(record.label);
        image.loading = 'lazy';
        image.decoding = 'async';
        link.appendChild(image);
        frame.appendChild(link);

        var showImageError = function (error) {
          link.remove();
          var placeholder = document.createElement('span');
          placeholder.className = 'detection-image-placeholder';
          placeholder.textContent = 'Image unavailable. Check that the private Storage object exists and Admin image access is configured.';
          frame.appendChild(placeholder);
          if (error) {
            console.error('Could not load a detection image:', error.message || error);
          }
        };
        image.addEventListener('error', function () {
          showImageError(new Error('The signed image URL could not be loaded.'));
        }, { once: true });

        window.SupabaseDetections.getSignedImageUrl(imagePath).then(function (url) {
          link.href = url;
          image.src = url;
        }).catch(showImageError);
      }

      var meta = document.createElement('div');
      meta.className = 'detection-meta';
      var label = document.createElement('h3');
      label.textContent = display(record.label);
      var confidence = number(record.confidence);
      var confidenceText = document.createElement('p');
      confidenceText.textContent = 'Confidence: ' +
        (confidence === null ? '—' : confidence.toFixed(1) + '%');
      var timestamp = document.createElement('p');
      timestamp.textContent = date(record.created_at);
      meta.append(label, confidenceText, timestamp);
      card.appendChild(meta);
      gallery.appendChild(card);
    });
  }

  function updateLoadMore() {
    document.getElementById('sensor-load-more-wrap').hidden = sensorHasMore !== true;
    document.getElementById('detection-load-more-wrap').hidden = detectionsHaveMore !== true;
  }

  function render() {
    renderAnalysis();
    renderLatestBins();
    renderSensorHistory();
    renderDetectionHistory();
    renderDetectionImages();
    updateLoadMore();
  }

  function mergeLatest(latest, previous) {
    var ids = new Set(latest.map(function (row) { return String(row.id); }));
    return latest.concat(previous.filter(function (row) {
      var id = String(row.id);
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    }));
  }

  async function refresh() {
    status.textContent = 'Refreshing live Supabase data…';
    status.dataset.kind = '';
    try {
      var hadOlderSensors = sensors.length > pageSize;
      var hadOlderDetections = detections.length > pageSize;
      var pages = await Promise.all([
        window.SupabaseDetections.list(pageSize, 0),
        window.SupabaseSensors.list(pageSize, 0)
      ]);
      detections = mergeLatest(pages[0], detections);
      sensors = mergeLatest(pages[1], sensors);
      if (!hadOlderDetections && detectionsHaveMore === null) {
        detectionsHaveMore = pages[0].length === pageSize;
      }
      if (!hadOlderSensors && sensorHasMore === null) {
        sensorHasMore = pages[1].length === pageSize;
      }
      render();
      status.textContent = 'Loaded ' + detections.length + ' detection(s) and ' +
        sensors.length + ' sensor reading(s).' +
        ((sensorHasMore || detectionsHaveMore) ? ' Older records are available below.' : '');
    } catch (error) {
      status.textContent = error.message || 'Could not load Supabase data.';
      status.dataset.kind = 'error';
    }
  }

  async function loadOlder(kind) {
    var button = document.getElementById(kind + '-load-more');
    button.disabled = true;
    try {
      var rows = kind === 'sensor'
        ? await window.SupabaseSensors.list(pageSize, sensors.length)
        : await window.SupabaseDetections.list(pageSize, detections.length);
      if (kind === 'sensor') {
        sensors = mergeLatest(sensors, rows);
        sensorHasMore = rows.length === pageSize;
      } else {
        detections = mergeLatest(detections, rows);
        detectionsHaveMore = rows.length === pageSize;
      }
      render();
    } catch (error) {
      status.textContent = error.message || 'Could not load older records.';
      status.dataset.kind = 'error';
    } finally {
      button.disabled = false;
    }
  }

  async function start() {
    try {
      var current = await window.SupabaseAuth.requireRole('admin');
      if (!current) return;
      document.getElementById('current-user').textContent =
        current.profile.full_name || current.profile.username;
      document.getElementById('refresh-dashboard').addEventListener('click', refresh);
      document.getElementById('sensor-load-more').addEventListener('click', function () {
        loadOlder('sensor');
      });
      document.getElementById('detection-load-more').addEventListener('click', function () {
        loadOlder('detection');
      });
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
      status.textContent = error.message || 'Could not verify the administrator session.';
      status.dataset.kind = 'error';
    }
  }

  start();
}());
