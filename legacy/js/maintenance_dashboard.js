(function () {
  'use strict';

  var sensorNames = ['plastic', 'paper', 'bio'];
  var millisecondsPerDay = 24 * 60 * 60 * 1000;
  var freshnessLimitMs = 30 * 60 * 1000;
  var trendWindowMs = 7 * millisecondsPerDay;
  var sensorPageSize = 500;
  var historyPageSize = 25;
  var status = document.getElementById('dashboard-status');
  var refreshing = false;
  var historyReadings = [];
  var historyOffset = 0;
  var historyVisibleCount = historyPageSize;
  var historyComplete = false;
  var historyInitialized = false;
  var historyLoading = false;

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

  function trendRates(readings) {
    var cutoff = Date.now() - trendWindowMs;
    var bySensor = {};
    sensorNames.forEach(function (name) { bySensor[name] = []; });

    readings.forEach(function (reading) {
      if (!bySensor[reading.sensor_name]) return;
      var fill = number(reading.fill_percent);
      var recordedAt = parsedDate(reading.created_at);
      if (fill === null || fill < 0 || fill > 100 || !recordedAt || recordedAt.getTime() < cutoff) return;
      bySensor[reading.sensor_name].push({
        fill: fill,
        timestamp: recordedAt.getTime()
      });
    });

    var rates = {};
    sensorNames.forEach(function (name) {
      var samples = bySensor[name].sort(function (a, b) { return a.timestamp - b.timestamp; });
      if (samples.length < 2) {
        rates[name] = null;
        return;
      }

      var increase = 0;
      for (var index = 1; index < samples.length; index += 1) {
        increase += Math.max(0, samples[index].fill - samples[index - 1].fill);
      }
      var elapsedDays = Math.max(
        1 / 24,
        (samples[samples.length - 1].timestamp - samples[0].timestamp) / millisecondsPerDay
      );
      rates[name] = increase / elapsedDays;
    });
    return rates;
  }

  function priorityForScore(score) {
    if (score >= 80) {
      return { level: 'immediate', label: 'Collect Immediately' };
    }
    if (score >= 60) {
      return { level: 'high', label: 'High Priority' };
    }
    if (score >= 40) {
      return { level: 'moderate', label: 'Moderate Priority' };
    }
    return { level: 'low', label: 'Low Priority' };
  }

  function lowerBound(samples, timestamp) {
    var low = 0;
    var high = samples.length;
    while (low < high) {
      var middle = Math.floor((low + high) / 2);
      if (samples[middle].timestamp < timestamp) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  function upperBound(samples, timestamp) {
    var low = 0;
    var high = samples.length;
    while (low < high) {
      var middle = Math.floor((low + high) / 2);
      if (samples[middle].timestamp <= timestamp) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  function historicalPriorities(readings) {
    var samplesBySensor = {};
    sensorNames.forEach(function (name) { samplesBySensor[name] = []; });
    var oldestLoadedDate = readings.length
      ? parsedDate(readings[readings.length - 1].created_at)
      : null;

    readings.forEach(function (reading) {
      var samples = samplesBySensor[reading.sensor_name];
      var fill = number(reading.fill_percent);
      var recordedAt = parsedDate(reading.created_at);
      if (!samples || fill === null || fill < 0 || fill > 100 || !recordedAt) return;
      samples.push({ fill: fill, timestamp: recordedAt.getTime() });
    });

    var prefixIncreaseBySensor = {};
    sensorNames.forEach(function (name) {
      var samples = samplesBySensor[name];
      samples.sort(function (a, b) { return a.timestamp - b.timestamp; });
      var prefix = [0];
      for (var index = 0; index < samples.length; index += 1) {
        var increase = index === 0
          ? 0
          : Math.max(0, samples[index].fill - samples[index - 1].fill);
        prefix.push(prefix[index] + increase);
      }
      prefixIncreaseBySensor[name] = prefix;
    });

    return readings.map(function (reading) {
      var fill = number(reading.fill_percent);
      var recordedAt = parsedDate(reading.created_at);
      var validFill = fill !== null && fill >= 0 && fill <= 100;
      if (!validFill || !recordedAt || !samplesBySensor[reading.sensor_name]) {
        return { score: null, trend: null, trendNote: 'reading unavailable', recommendation: null };
      }

      var timestamp = recordedAt.getTime();
      var historyWindowIncomplete = !historyComplete &&
        oldestLoadedDate !== null &&
        timestamp - trendWindowMs < oldestLoadedDate.getTime();
      var rates = {};
      var validRates = [];
      sensorNames.forEach(function (name) {
        var samples = samplesBySensor[name];
        var start = lowerBound(samples, timestamp - trendWindowMs);
        var end = upperBound(samples, timestamp) - 1;
        if (end - start < 1) {
          rates[name] = null;
          return;
        }

        var elapsedDays = Math.max(
          1 / 24,
          (samples[end].timestamp - samples[start].timestamp) / millisecondsPerDay
        );
        rates[name] =
          (prefixIncreaseBySensor[name][end + 1] - prefixIncreaseBySensor[name][start + 1]) /
          elapsedDays;
        validRates.push(rates[name]);
      });

      var maxRate = validRates.length ? Math.max.apply(Math, validRates) : 0;
      var ownRate = rates[reading.sensor_name];
      var hasTrend = !historyWindowIncomplete &&
        ownRate !== null &&
        ownRate !== undefined &&
        maxRate > 0;
      var trend = hasTrend ? (ownRate / maxRate) * 100 : 50;
      var trendNote = hasTrend
        ? ''
        : (historyWindowIncomplete
          ? 'load older readings for full trend context'
          : (ownRate === null || ownRate === undefined
            ? 'insufficient history'
            : 'no fill increase recorded'));
      var score = Math.round(((0.7 * fill) + (0.3 * trend)) * 100) / 100;

      return {
        score: score,
        trend: trend,
        trendNote: trendNote,
        recommendation: priorityForScore(score)
      };
    });
  }

  function mergeHistoryReadings(current, incoming) {
    var byId = new Map();
    current.forEach(function (reading) { byId.set(String(reading.id), reading); });
    incoming.forEach(function (reading) { byId.set(String(reading.id), reading); });
    return Array.from(byId.values()).sort(function (a, b) {
      var timeDifference = (age(a.created_at) || 0) - (age(b.created_at) || 0);
      if (timeDifference !== 0) return timeDifference;
      return number(b.id) - number(a.id);
    });
  }

  function renderPriorityHistory() {
    var list = document.getElementById('priority-history-list');
    var message = document.getElementById('priority-history-status');
    var button = document.getElementById('load-older-alerts');
    var priorities = historicalPriorities(historyReadings);
    var visible = Math.min(historyVisibleCount, historyReadings.length);

    list.replaceChildren();
    if (!historyReadings.length) {
      var empty = document.createElement('li');
      empty.className = 'dss-history-empty';
      empty.textContent = 'No previous bin readings are available yet.';
      list.appendChild(empty);
    } else {
      historyReadings.slice(0, visible).forEach(function (reading, index) {
        var priority = priorities[index];
        var item = document.createElement('li');
        item.className = 'dss-history-item';
        item.dataset.priority = priority.recommendation
          ? priority.recommendation.level
          : 'unavailable';

        var heading = document.createElement('div');
        heading.className = 'dss-history-heading';
        var title = document.createElement('strong');
        title.textContent = reading.sensor_name === 'bio'
          ? 'Biodegradable'
          : String(reading.sensor_name || 'Unknown bin').charAt(0).toUpperCase() +
            String(reading.sensor_name || 'Unknown bin').slice(1);
        var badge = document.createElement('span');
        badge.className = 'dss-history-badge';
        badge.textContent = priority.recommendation
          ? priority.recommendation.label
          : 'Reading Unavailable';
        heading.append(title, badge);
        item.appendChild(heading);

        var details = document.createElement('p');
        details.className = 'dss-history-details';
        if (priority.score === null) {
          details.textContent = 'Fill level: unavailable · Priority score: unavailable · ' +
            date(reading.created_at) + ' · Device: ' + display(reading.device_id);
        } else {
          details.textContent = 'Priority score: ' + priority.score.toFixed(1) +
            ' · Fill level: ' + number(reading.fill_percent).toFixed(1) + '%' +
            ' · Trend: ' + priority.trend.toFixed(1) +
            (priority.trendNote ? ' (' + priority.trendNote + ')' : '') +
            ' · ' + date(reading.created_at) +
            ' · Device: ' + display(reading.device_id);
        }
        item.appendChild(details);
        list.appendChild(item);
      });
    }

    message.textContent = historyReadings.length
      ? 'Showing ' + visible + ' of ' + historyReadings.length +
        ' loaded reading alerts' + (historyComplete ? ' · all readings loaded' : '')
      : 'No reading alerts to display.';
    button.hidden = historyComplete && visible >= historyReadings.length;
    button.disabled = historyLoading;
    button.textContent = historyLoading
      ? 'Loading…'
      : (historyVisibleCount < historyReadings.length
        ? 'Show next 25 reading alerts'
        : 'Load older reading alerts');
  }

  async function loadOlderAlerts() {
    if (historyLoading || historyComplete) return;
    historyLoading = true;
    renderPriorityHistory();
    try {
      if (historyVisibleCount < historyReadings.length) {
        historyVisibleCount = Math.min(
          historyVisibleCount + historyPageSize,
          historyReadings.length
        );
      } else {
        var older = await window.SupabaseSensors.list(sensorPageSize, historyOffset);
        historyReadings = mergeHistoryReadings(historyReadings, older);
        historyOffset += older.length;
        historyComplete = older.length < sensorPageSize;
        historyVisibleCount = Math.min(
          historyVisibleCount + historyPageSize,
          historyReadings.length
        );
      }
    } catch (error) {
      document.getElementById('priority-history-status').textContent =
        error.message || 'Could not load older reading alerts.';
    } finally {
      historyLoading = false;
      renderPriorityHistory();
    }
  }

  function renderCollectionPriority(latest, readings) {
    var container = document.getElementById('collection-priority-list');
    var rates = trendRates(readings);
    var validRates = sensorNames.map(function (name) { return rates[name]; })
      .filter(function (rate) { return rate !== null; });
    var maxRate = validRates.length ? Math.max.apply(Math, validRates) : 0;
    var priorities = sensorNames.map(function (name) {
      var reading = latest[name];
      var fill = number(reading && reading.fill_percent);
      var validFill = fill !== null && fill >= 0 && fill <= 100;
      var hasTrend = rates[name] !== null && maxRate > 0;
      var historicalTrend = hasTrend ? (rates[name] / maxRate) * 100 : 50;
      var trendNote = hasTrend
        ? ''
        : (rates[name] === null
          ? ' (neutral; insufficient history)'
          : ' (neutral; no fill increase recorded)');
      var score = validFill
        ? Math.round(((0.7 * fill) + (0.3 * historicalTrend)) * 100) / 100
        : null;

      return {
        name: name,
        reading: reading,
        fill: validFill ? fill : null,
        historicalTrend: historicalTrend,
        hasTrend: hasTrend,
        trendNote: trendNote,
        score: score,
        recommendation: score === null ? null : priorityForScore(score)
      };
    }).sort(function (a, b) {
      if (a.score === null) return b.score === null ? sensorNames.indexOf(a.name) - sensorNames.indexOf(b.name) : 1;
      if (b.score === null) return -1;
      return b.score - a.score;
    });

    container.replaceChildren();
    priorities.forEach(function (priority, index) {
      var item = document.createElement('li');
      item.className = 'dss-item';
      item.dataset.priority = priority.recommendation
        ? priority.recommendation.level
        : 'unavailable';

      var heading = document.createElement('div');
      heading.className = 'dss-item-heading';

      var title = document.createElement('h3');
      var displayName = priority.name === 'bio' ? 'Biodegradable' : priority.name.charAt(0).toUpperCase() + priority.name.slice(1);
      title.textContent = (index + 1) + '. ' + displayName;

      var badge = document.createElement('strong');
      badge.className = 'dss-priority-label';
      badge.textContent = priority.recommendation ? priority.recommendation.label : 'Reading Unavailable';
      heading.append(title, badge);
      item.appendChild(heading);

      var message = document.createElement('p');
      message.className = 'dss-message';
      message.dataset.priority = item.dataset.priority;
      if (priority.recommendation) {
        if (priority.recommendation.level === 'immediate') {
          message.textContent = 'COLLECT IMMEDIATELY: ' + displayName + ' has reached critical collection priority (' +
            priority.fill.toFixed(1) + '% full). Collect now to reduce overflow risk.';
        } else if (priority.recommendation.level === 'high') {
          message.textContent = 'HIGH PRIORITY: ' + displayName + ' is ' + priority.fill.toFixed(1) +
            '% full. Schedule collection as soon as possible.';
        } else if (priority.recommendation.level === 'moderate') {
          message.textContent = 'MODERATE PRIORITY: ' + displayName + ' is ' + priority.fill.toFixed(1) +
            '% full. Monitor the fill level and prepare for collection.';
        } else {
          message.textContent = 'LOW PRIORITY: ' + displayName + ' is ' + priority.fill.toFixed(1) +
            '% full. Capacity remains available; no immediate collection is required.';
        }
      } else {
        message.textContent = 'A valid fill measurement is unavailable. Check this sensor and the ESP32 reading before deciding collection priority.';
      }
      item.appendChild(message);

      var details = document.createElement('p');
      details.className = 'dss-details';
      if (priority.score === null) {
        details.textContent = 'Priority score: unavailable · Fill level: unavailable · Historical trend: ' +
          priority.historicalTrend.toFixed(1) + priority.trendNote +
          ' · Updated: ' + (priority.reading ? date(priority.reading.created_at) : 'no reading');
      } else {
        details.textContent = 'Priority score: ' + priority.score.toFixed(1) +
          ' · Fill level: ' + priority.fill.toFixed(1) + '%' +
          ' · Historical trend: ' + priority.historicalTrend.toFixed(1) +
          priority.trendNote +
          ' · Updated: ' + date(priority.reading.created_at);
      }
      item.appendChild(details);
      container.appendChild(item);
    });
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
    renderCollectionPriority(latest, readings);
    if (!historyInitialized) {
      historyReadings = readings.slice();
      historyVisibleCount = Math.min(historyPageSize, historyReadings.length);
      historyComplete = readings.length < sensorPageSize;
      historyInitialized = true;
    } else {
      historyReadings = mergeHistoryReadings(historyReadings, readings);
    }
    historyOffset = historyReadings.length;
    renderPriorityHistory();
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
        window.SupabaseSensors.list(500, 0),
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
      document.getElementById('load-older-alerts').addEventListener('click', loadOlderAlerts);
      await refresh();
      window.setInterval(refresh, 15000);
    } catch (error) {
      status.textContent = error.message || 'Could not verify the maintenance session.';
      status.dataset.kind = 'error';
    }
  }

  start();
}());
