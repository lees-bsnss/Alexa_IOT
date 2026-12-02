# Smart Waste System

The project connects the ESP32 sorting hardware, Flask/YOLO image detection, Supabase storage, and a role-based web dashboard.

## System flow

1. The ESP32-CAM provides an image stream to the Flask service. Flask runs YOLO and decides the waste label and confidence.
2. Flask saves the detection (and a private image object path) in Supabase, then makes the result available to the main ESP32.
3. The main ESP32 sorts the item and sends the completed-cycle sensor readings to Flask.
4. Flask writes the detection update and the plastic, paper, and bio sensor readings to Supabase.
5. The website signs users in through Supabase Auth. Admins can review detection/sensor history and analysis; Maintenance users see current bin levels, derived alerts, and recent history.

The browser uses only the Supabase publishable key. Supabase Row Level Security protects monitoring data, while Flask keeps its Supabase secret/service-role key and device API key on the server.

## Supabase setup

1. In Supabase SQL Editor, run [`database/supabase_detections_read.sql`](database/supabase_detections_read.sql). It expects the existing `public.detections` table with `device_id`, `label`, `confidence`, `image_name`, `rssi`, and `created_at` columns. The script creates role profiles, sensor history, read policies, a private image bucket, and the server-only write function.
2. In **Authentication → Providers**, enable Email/Password sign-in and disable public sign-ups. Accounts should only be created by an administrator.
3. In **Authentication → Users**, create a confirmed user with email `admin@smartwaste.local` and a strong password that you choose and store privately.
4. Back in SQL Editor, run the Admin profile `INSERT` snippet at the bottom of the SQL setup file. It assigns the Auth user the `admin` role and username `admin`.
5. Deploy the account-creation Edge Function from the repository root after installing/authenticating/linking the Supabase CLI:

   ```powershell
   supabase login
   supabase link --project-ref txablghthxlydmrzeyuc
   supabase functions deploy create-maintenance-user
   ```

   The function uses Supabase's server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment values. Never put a service-role/secret key in browser code or firmware. The function verifies the caller's JWT and Admin profile before creating a Maintenance user.
6. Confirm [`legacy/js/supabase_config.js`](legacy/js/supabase_config.js) has the correct project URL and publishable key. This key is intended for browser use; access is controlled by Auth and RLS.

The login accepts usernames (not email addresses). Internally, the website maps them to `username@smartwaste.local`. Maintenance accounts are created on the Admin **Maintenance accounts** page; their passwords must be at least eight characters.

## Run the website

Serve the repository through Apache/PHP (for example, in XAMPP) and open the project root. `index.php` redirects to `legacy/login.html`. Do not open the HTML using `file://`; the browser needs an HTTP origin to call Supabase.

After signing in, select the matching role on the login screen:

- **Admin:** all detections and sensor history, category/confidence analysis, latest bin readings, and Maintenance account creation.
- **Maintenance:** latest bin status, fill-level/staleness recommendations, and recent detection/sensor history.

The dashboard derives its operational prompts from readings; it does not send push notifications or create collection records. Sensor freshness warnings use a 30-minute threshold. Reading history is loaded from Supabase, not mock data.

## Flask and firmware configuration

Keep Flask credentials in a private server-side `.env`, not in the repository:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SUPABASE_SECRET
WASTE_API_KEY=YOUR_RANDOM_DEVICE_API_KEY
```

Set the firmware's local `DEVICE_API_KEY` to the same `WASTE_API_KEY`. Keep the `.env`, service-role/secret key, device key, Wi-Fi credentials, and firmware `secrets.h` out of version control. Set the Flask stream URL to the ESP32-CAM address and the firmware API URL to the Flask server address reachable on the local network.

The current data model saves a detection when Flask accepts it and saves sensor readings when a sorting cycle completes. A missing sensor row means no completed cycle has uploaded that sensor sample; it is not a continuous heartbeat. Images are stored in the private `detection-images` bucket and the dashboard displays object paths rather than public image URLs.

## Setup verification

- Sign in as `admin` and confirm the Admin dashboard loads without a Supabase permission error.
- Create a Maintenance account in the Admin account page; sign out and verify that account can access only the Maintenance dashboard.
- Verify public registration is disabled and the old no-login preview redirects to sign-in.
- Run one test sorting cycle and confirm one detection and its sensor readings appear in both dashboards.

Live reads/writes require the SQL setup, Auth users, and Edge Function deployment above. Do not copy real Supabase secret keys or device credentials into issues, screenshots, source files, or chat messages.
