(function () {
  'use strict';

  var signedImageUrlCache = new Map();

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

  async function getSignedDetectionImageUrl(imageName) {
    if (typeof imageName !== 'string' ||
        !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.jpg$/i.test(imageName)) {
      throw new Error('The saved detection image path is invalid.');
    }

    var cached = signedImageUrlCache.get(imageName);
    if (cached && cached.promise) return cached.promise;
    if (cached && cached.expiresAt > Date.now()) return cached.url;

    var config = window.SUPABASE_CONFIG;
    if (!config || !config.url || !config.anonKey) {
      throw new Error('Supabase URL/key is not configured.');
    }
    if (!window.SupabaseAuth) {
      throw new Error('Supabase authentication is not available.');
    }

    var projectUrl = config.url.replace(/\/$/, '');
    var storageUrl = projectUrl + '/storage/v1/object/sign/detection-images/' +
      imageName.split('/').map(encodeURIComponent).join('/');
    var entry = { url: null, expiresAt: 0, promise: null };
    entry.promise = (async function () {
      var headers = Object.assign({}, await window.SupabaseAuth.getRequestHeaders(), {
        'Content-Type': 'application/json'
      });
      var response = await fetch(storageUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ expiresIn: 900 })
      });
      var text = await response.text();
      var result = null;
      if (text) {
        try {
          result = JSON.parse(text);
        } catch (error) {
          if (response.ok) {
            throw new Error('Supabase returned an unreadable signed-image response.');
          }
        }
      }
      if (!response.ok) {
        var message = result && (result.message || result.error || result.error_description);
        throw new Error(message || ('Could not create an image link (HTTP ' + response.status + ').'));
      }

      var signedPath = result && (result.signedURL || result.signedUrl);
      if (typeof signedPath !== 'string' || !signedPath) {
        throw new Error('Supabase did not return a signed image URL.');
      }
      if (/^https?:\/\//i.test(signedPath)) return signedPath;
      if (signedPath.indexOf('/storage/v1/') === 0) return projectUrl + signedPath;
      return projectUrl + '/storage/v1/' + signedPath.replace(/^\/+/, '');
    }());

    signedImageUrlCache.set(imageName, entry);
    try {
      entry.url = await entry.promise;
      entry.expiresAt = Date.now() + 14 * 60 * 1000;
      entry.promise = null;
      return entry.url;
    } catch (error) {
      if (signedImageUrlCache.get(imageName) === entry) {
        signedImageUrlCache.delete(imageName);
      }
      throw error;
    }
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
    },
    getSignedImageUrl: getSignedDetectionImageUrl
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
