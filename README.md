# Smart Waste System

The project connects the ESP32 sorting hardware, Flask/YOLO image detection, Supabase storage, and a role-based web dashboard.

## System flow

1. The ESP32-CAM provides an image stream to the Flask service. Flask runs YOLO and decides the waste label and confidence.
2. Flask saves the detection (and a private image object path) in Supabase, then makes the result available to the main ESP32.
3. The main ESP32 sorts the item and reports completion to Flask.
4. The ESP32 posts the plastic, paper, and bio readings directly to Supabase `bin_readings`, linked by the detection UUID.
5. The website signs users in through Supabase Auth. Admins can review detection/sensor history and analysis; Maintenance users see current bin levels, derived alerts, and recent history.

The browser and ESP32 use the Supabase publishable key; Row Level Security controls their access. Flask keeps the Supabase secret/service-role key on the server and validates the device API key for detection/completion requests. The ESP32's publishable key is public, so the direct-write RLS policy is only a prototype-level restriction; use an authenticated Edge Function for stronger device authentication.

## Supabase setup

1. In Supabase SQL Editor, run [`database/supabase_detections_read.sql`](database/supabase_detections_read.sql). It expects the existing `public.detections` table with `device_id`, `label`, `confidence`, `image_name`, `rssi`, and `created_at` columns. The script creates role profiles, legacy sensor history, read policies, a private image bucket, and the server-only write function.
2. After confirming `public.bin_readings` exists, run [`database/bin_readings_esp32_direct_insert.sql`](database/bin_readings_esp32_direct_insert.sql). It grants the ESP32's anon role scoped select/insert access for REST upserts and grants monitoring users read access.
3. Run [`database/detection_reviews.sql`](database/detection_reviews.sql). It creates the Admin-only review table used by the True/False classification checks and accuracy summary.
4. In **Authentication → Providers**, enable Email/Password sign-in and disable public sign-ups. Accounts should only be created by an administrator.
5. In **Authentication → Users**, create a confirmed user with email `admin@smartwaste.local` and a strong password that you choose and store privately.
6. Back in SQL Editor, run the Admin profile `INSERT` snippet at the bottom of the SQL setup file. It assigns the Auth user the `admin` role and username `admin`.
7. Install the Supabase CLI on Windows with Scoop (once; if `scoop` is not recognized, install Scoop from [scoop.sh](https://scoop.sh/) and reopen PowerShell):

   ```powershell
   scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
   scoop install supabase
   ```

8. From the repository root, initialize the Supabase CLI project once, sign in, link the hosted project, and deploy the account-creation function:

   ```powershell
   supabase --version
   supabase init
   supabase login
   supabase link --project-ref txablghthxlydmrzeyuc
   supabase functions deploy create-maintenance-user
   ```

   `supabase init` creates the local CLI configuration; it does not start local Supabase services, and `supabase start` is not needed to deploy this function. The function uses Supabase's server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment values. Never put a service-role/secret key in browser code or firmware. The function verifies the caller's JWT and Admin profile before creating a Maintenance user.
9. Confirm [`legacy/js/supabase_config.js`](legacy/js/supabase_config.js) has the correct project URL and publishable key. This key is intended for browser use; access is controlled by Auth and RLS.

The login accepts usernames (not email addresses). Internally, the website maps them to `username@smartwaste.local`. Maintenance accounts are created on the Admin **Maintenance accounts** page; their passwords must be at least eight characters.

## Deploy the website to Vercel

The repository root is a mixed legacy project with PHP files, which Vercel does not run as a normal PHP/MySQL site. The Vercel build uses [`scripts/build-vercel.mjs`](scripts/build-vercel.mjs) to copy only the current Supabase login, Admin, Maintenance, and account pages into `dist/`. PHP endpoints, `.env`, firmware, and old screens are not included in the deployed output. [`vercel.json`](vercel.json) configures this build.

1. In Vercel, open the project's **Settings → Build and Deployment** and set **Root Directory** to the repository root (not `legacy`).
2. Set **Framework Preset** to **Other**. The build command and output directory are read from `vercel.json`: `node scripts/build-vercel.mjs` and `dist`.
3. Ensure the connected Git repository's production branch is the branch you push to. Commit and push the Vercel build files; Vercel will rebuild and deploy automatically.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to the production Vercel URL and add the production/custom domains to the redirect URL allowlist.
5. Open the deployment URL. The deployed root redirects to the login page. Check Supabase Auth/RLS and the `create-maintenance-user` Edge Function are configured for this project.

The only Supabase value in the browser is the publishable key in `legacy/js/supabase_config.js`. Do not add a service-role/secret key to Vercel's frontend environment variables. The Edge Function remains deployed to Supabase, not Vercel.

Vercel hosts the website only. The Flask/YOLO service and ESP32 API must run on a separate Python-capable host with a public HTTPS address reachable by the ESP32. Do not deploy the continuously running camera/inference process as a Vercel static site or expose Flask's server-side credentials.

## Run locally

Serve the repository through Apache/PHP (for example, in XAMPP) and open the project root. `index.php` redirects to `legacy/login.html`. Do not open the HTML using `file://`; the browser needs an HTTP origin to call Supabase.

After signing in, select the matching role on the login screen:

- **Admin:** all detections and sensor history, category/confidence analysis, latest bin readings, and Maintenance account creation.
- **Maintenance:** latest bin status, fill-level/staleness recommendations, and recent detection/sensor history.

The Maintenance dashboard includes a collection-priority DSS. Its score is `70% × current fill + 30% × seven-day trend score`; the trend score normalizes each bin's positive fill increase per day against the fastest bin. Scores 80–100 mean Collect Immediately, 60–79 High Priority, 40–59 Moderate Priority, and below 40 Low Priority. With fewer than two valid readings in the seven-day window (or no measurable trend), the DSS uses a neutral trend score of 50 and labels the trend accordingly. The collection-priority alert history is derived from saved `bin_readings`, not stored in a separate alert-log table; use **Load older reading alerts** to page through all readings. Sensor freshness warnings use a 30-minute threshold. The dashboard derives prompts from Supabase readings; it does not send push notifications or create collection records.

## Flask and firmware configuration

For a standalone Flask server, keep credentials in a private server-side `.env`, not in the repository. If using the Jupyter notebook version, enter the server-only values in its settings cell and keep that notebook private:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SUPABASE_SECRET
WASTE_API_KEY=YOUR_RANDOM_DEVICE_API_KEY
```

Set the firmware's `DEVICE_API_KEY` to the same `WASTE_API_KEY`, and set `SUPABASE_PUBLISHABLE_KEY` to the project's publishable key. Never put the Supabase secret/service-role key in the firmware. Keep the `.env`, server secret, device key, Wi-Fi credentials, and firmware `secrets.h` out of version control. Set the Flask stream URL to the ESP32-CAM address and the firmware API URL to the Flask server address reachable on the local network.

The current data model saves a detection when Flask accepts it and saves one set of sensor readings to `bin_readings` when a sorting cycle completes. A missing sensor row means no completed cycle has uploaded that sensor sample; it is not a continuous heartbeat. Images are stored in the private `detection-images` bucket. The Admin dashboard creates 15-minute signed image links under an Admin-only Storage read policy; images are not made public.

## Setup verification

- Sign in as `admin` and confirm the Admin dashboard loads without a Supabase permission error.
- Create a Maintenance account in the Admin account page; sign out and verify that account can access only the Maintenance dashboard.
- Verify public registration is disabled and the old no-login preview redirects to sign-in.
- Run one test sorting cycle and confirm one detection and its sensor readings appear in both dashboards.

Live website reads require the SQL setup, Auth users, and account-creation Edge Function above. Direct ESP32 inserts require `database/bin_readings_esp32_direct_insert.sql` and the publishable key in the firmware. Flask detection writes require its server-only Supabase secret. Do not copy real Supabase secret keys or device credentials into issues, screenshots, source files, or chat messages.
