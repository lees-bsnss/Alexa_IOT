(function () {
  'use strict';

  async function listRows(table, columns, limit, offset, label) {
    var config = window.SUPABASE_CONFIG;
    var rowLimit = Number(limit);
    var rowOffset = Number(offset || 0);
    if (!config || !config.url || !config.anonKey) {
      throw new Error('Supabase URL/key is not configured.');
    }
    if (!Number.isInteger(rowLimit) || rowLimit < 1 || rowLimit > 500) {
      throw new RangeError(label + ' limit must be from 1 to 500.');
    }
    if (!Number.isInteger(rowOffset) || rowOffset < 0) {
      throw new RangeError(label + ' offset must be a non-negative integer.');
    }
    if (!window.SupabaseAuth) {
      throw new Error('Supabase authentication is not available.');
    }

    var url = config.url.replace(/\/$/, '') +
      '/rest/v1/' + table + '?select=' + columns +
      '&order=created_at.desc&limit=' + rowLimit + '&offset=' + rowOffset;
    var response = await fetch(url, {
      headers: await window.SupabaseAuth.getRequestHeaders()
    });
    if (!response.ok) {
      throw new Error('Supabase returned HTTP ' + response.status);
    }

    var records = await response.json();
    if (!Array.isArray(records)) {
      throw new Error('Supabase returned an unexpected response.');
    }
    return records;
  }

  window.SupabaseDetections = {
    list: function (limit, offset) {
      return listRows(
        'detections',
        'id,device_id,label,confidence,image_name,rssi,created_at',
        limit,
        offset,
        'Detection'
      );
    }
  };

  window.SupabaseSensors = {
    list: function (limit, offset) {
      return listRows(
        'sensor_readings',
        'id,detection_id,device_id,sensor_name,distance_cm,fill_percent,is_full,rssi,created_at',
        limit,
        offset,
        'Sensor reading'
      );
    }
  };
}());
