(function () {
  'use strict';

  var signedImageUrlCache = new Map();

  async function listRows(table, columns, limit, offset, label, orderBy) {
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
      '&order=' + encodeURIComponent(orderBy || 'created_at.desc') +
      '&limit=' + rowLimit + '&offset=' + rowOffset;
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
        'id,detection_id,device_id,label,confidence,image_name,rssi,created_at',
        limit,
        offset,
        'Detection'
      );
    },
    getSignedImageUrl: getSignedDetectionImageUrl,
    listReviews: function (limit, offset) {
      return listRows(
        'detection_reviews',
        'detection_id,predicted_label,is_correct,reviewed_by,reviewed_at',
        limit,
        offset,
        'Detection review',
        'reviewed_at.desc'
      );
    },
    saveReview: async function (review) {
      if (!review || typeof review.detection_id !== 'string' || !review.detection_id ||
          typeof review.predicted_label !== 'string' || !review.predicted_label ||
          typeof review.is_correct !== 'boolean' ||
          typeof review.reviewed_by !== 'string' || !review.reviewed_by) {
        throw new TypeError('A detection ID, predicted label, review result, and reviewer ID are required.');
      }

      var config = window.SUPABASE_CONFIG;
      if (!config || !config.url || !config.anonKey) {
        throw new Error('Supabase URL/key is not configured.');
      }
      if (!window.SupabaseAuth) {
        throw new Error('Supabase authentication is not available.');
      }

      var payload = Object.assign({}, review, {
        reviewed_at: new Date().toISOString()
      });
      var response = await fetch(
        config.url.replace(/\/$/, '') +
          '/rest/v1/detection_reviews?on_conflict=detection_id',
        {
          method: 'POST',
          headers: Object.assign({}, await window.SupabaseAuth.getRequestHeaders(), {
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          }),
          body: JSON.stringify(payload)
        }
      );
      if (!response.ok) {
        var text = await response.text();
        var result = null;
        if (text) {
          try {
            result = JSON.parse(text);
          } catch (error) {
            result = null;
          }
        }
        var message = result && (result.message || result.details || result.hint);
        throw new Error(message || ('Could not save detection review (HTTP ' + response.status + ').'));
      }

      return payload;
    }
  };

  window.SupabaseSensors = {
    list: function (limit, offset) {
      return listRows(
        'bin_readings',
        'id,detection_id,device_id,sensor_name,distance_cm,fill_percent,is_full,rssi,created_at',
        limit,
        offset,
        'Sensor reading'
      );
    }
  };
}());
