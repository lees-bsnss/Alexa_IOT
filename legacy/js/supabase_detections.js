(function () {
  'use strict';

  var status = document.getElementById('detections-status');
  var body = document.getElementById('detections-body');
  var refreshButton = document.getElementById('refresh-detections');
  if (!status || !body || !refreshButton) return;

  function addCell(row, value) {
    var cell = document.createElement('td');
    cell.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    row.appendChild(cell);
  }

  async function loadDetections() {
    status.textContent = 'Loading detections…';
    body.replaceChildren();

    try {
      var records = await window.SupabaseDetections.list(100);

      records.forEach(function (record) {
        var row = document.createElement('tr');
        var createdAt = record.created_at ? new Date(record.created_at).toLocaleString() : '—';
        var confidence = record.confidence === null ? '—' : Number(record.confidence).toFixed(1) + '%';
        var rssi = record.rssi === null ? '—' : record.rssi + ' dBm';
        addCell(row, createdAt);
        addCell(row, record.device_id);
        addCell(row, record.label);
        addCell(row, confidence);
        addCell(row, record.image_name);
        addCell(row, rssi);
        body.appendChild(row);
      });

      status.textContent = records.length
        ? 'Showing the latest ' + records.length + ' detection(s).'
        : 'No detections have been recorded yet.';
    } catch (error) {
      status.textContent = 'Could not load detections: ' + error.message;
    }
  }

  refreshButton.addEventListener('click', loadDetections);
  loadDetections();
}());
