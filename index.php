<?php
require_once __DIR__ . '/config/config.php';

// index.php
// Main dashboard page - displays ESP32 data fetched from the API
$pageTitle = 'ESP32Dev Data Dashboard';
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= htmlspecialchars($pageTitle) ?></title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container {
            max-width: 1000px;
            margin: 0 auto;
            background: white;
            border-radius: 12px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
            overflow: hidden;
        }
        header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 24px 32px;
            text-align: center;
        }
        header h1 { font-size: 24px; font-weight: 600; }
        header p { opacity: 0.9; font-size: 14px; margin-top: 4px; }
        .content { padding: 32px; }
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 16px;
            margin-bottom: 24px;
        }
        .stat-card {
            background: #f8f9fa;
            border-radius: 8px;
            padding: 20px;
            text-align: center;
            border-left: 4px solid #667eea;
        }
        .stat-card h3 { font-size: 12px; text-transform: uppercase; color: #666; margin-bottom: 8px; letter-spacing: 1px; }
        .stat-card .value { font-size: 32px; font-weight: 700; color: #333; }
        .stat-card .unit { font-size: 14px; color: #888; }
        table {
            width: 100%;
            border-collapse: collapse;
            background: white;
        }
        th, td {
            padding: 14px 16px;
            text-align: left;
            border-bottom: 1px solid #eaeaea;
        }
        th {
            background: #f8f9fa;
            font-weight: 600;
            color: #555;
            font-size: 14px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        tr:hover { background: #f5f7ff; }
        .badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 12px;
            font-size: 12px;
            font-weight: 600;
        }
        .badge-online { background: #d4edda; color: #155724; }
        .badge-offline { background: #f8d7da; color: #721c24; }
        .empty {
            text-align: center;
            padding: 40px;
            color: #888;
        }
        .refresh-btn {
            background: #667eea;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 14px;
            margin-bottom: 16px;
        }
        .refresh-btn:hover { background: #5568d3; }
        .api-info {
            background: #e7f3ff;
            border: 1px solid #b8daff;
            border-radius: 6px;
            padding: 16px;
            margin-top: 24px;
            font-size: 13px;
        }
        .api-info code { background: #fff; padding: 2px 6px; border-radius: 4px; font-family: monospace; }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>ESP32Dev Data Dashboard</h1>
            <p>Real-time sensor data from your ESP32Dev connected to your website</p>
        </header>
        <div class="content">
            <button class="refresh-btn" onclick="loadData()">&#8635; Refresh Data</button>

            <div class="stats" id="statsContainer">
                <!-- Stats will be injected here -->
            </div>

            <table>
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Device ID</th>
                        <th>Temperature</th>
                        <th>Humidity</th>
                        <th>Pressure</th>
                        <th>RSSI</th>
                        <th>Received At</th>
                    </tr>
                </thead>
                <tbody id="dataTableBody">
                    <!-- Data rows will be injected here -->
                </tbody>
            </table>

            <div class="api-info">
                <strong>ESP32 API Endpoint:</strong><br>
                <code><?= htmlspecialchars(SITE_URL) ?>/api/receive.php</code><br>
                <strong>Header:</strong> <code>X-API-KEY: esp32_secret_key_2026</code><br>
                <strong>Body (JSON):</strong> <code>{"device_id":"ESP32_DEV_01","temperature":24.5,"humidity":60.2}</code>
            </div>
        </div>
    </div>

    <script>
        async function loadData() {
            try {
                const response = await fetch('api/get_data.php?limit=100');
                const result = await response.json();

                const tbody = document.getElementById('dataTableBody');
                const statsContainer = document.getElementById('statsContainer');

                tbody.innerHTML = '';
                statsContainer.innerHTML = '';

                if (!result.success || !result.data || result.data.length === 0) {
                    tbody.innerHTML = '<tr><td colspan="7" class="empty">No data received yet. Make sure your ESP32 is sending data to the API.</td></tr>';
                    return;
                }

                const data = result.data;

                const latest = data[0];

                const statsHtml =
                    '<div class="stat-card">' +
                    '<h3>Total Readings</h3>' +
                    '<div class="value">' + data.length + '</div>' +
                    '</div>' +
                    '<div class="stat-card">' +
                    '<h3>Latest Temperature</h3>' +
                    '<div class="value">' + (latest && latest.temperature !== null ? latest.temperature : 'N/A') + '</div>' +
                    '<div class="unit">&deg;C</div>' +
                    '</div>' +
                    '<div class="stat-card">' +
                    '<h3>Latest Humidity</h3>' +
                    '<div class="value">' + (latest && latest.humidity !== null ? latest.humidity : 'N/A') + '</div>' +
                    '<div class="unit">%</div>' +
                    '</div>' +
                    '<div class="stat-card">' +
                    '<h3>Devices</h3>' +
                    '<div class="value">' + new Set(data.map(d => d.device_id)).size + '</div>' +
                    '</div>';
                statsContainer.innerHTML = statsHtml;

                data.forEach((row, index) => {
                    const tempCell = row.temperature !== null ? row.temperature + '&deg;C' : '-';
                    const humidCell = row.humidity !== null ? row.humidity + '%' : '-';
                    const pressCell = row.pressure !== null ? row.pressure + ' hPa' : '-';
                    const rssiCell = row.rssi !== null ? row.rssi + ' dBm' : '-';

                    const rowHtml =
                        '<tr>' +
                        '<td>' + (index + 1) + '</td>' +
                        '<td><strong>' + htmlEscape(row.device_id) + '</strong></td>' +
                        '<td>' + tempCell + '</td>' +
                        '<td>' + humidCell + '</td>' +
                        '<td>' + pressCell + '</td>' +
                        '<td>' + rssiCell + '</td>' +
                        '<td>' + htmlEscape(row.created_at) + '</td>' +
                        '</tr>';
                    tbody.innerHTML += rowHtml;
                });

            } catch (err) {
                console.error(err);
                document.getElementById('dataTableBody').innerHTML =
                    '<tr><td colspan="7" class="empty">Error loading data: ' + htmlEscape(err.message) + '</td></tr>';
            }
        }

        function htmlEscape(text) {
            const div = document.createElement('div');
            div.textContent = text ?? '';
            return div.innerHTML;
        }

        loadData();
        setInterval(loadData, 30000);
    </script>
</body>
</html>