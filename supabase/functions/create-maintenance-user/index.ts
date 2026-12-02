import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "POST required." });
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SUPABASE_SECRET_KEY");
  if (!token || !url || !serviceKey) {
    return jsonResponse(401, { error: "A valid signed-in admin session is required." });
  }

  const adminClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) {
    return jsonResponse(401, { error: "The sign-in session is invalid or expired." });
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify the administrator role:", profileError.message);
    return jsonResponse(500, { error: "Could not verify the administrator role." });
  }
  if (profile?.role !== "admin") {
    return jsonResponse(403, { error: "Administrator role required." });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: "Expected a JSON request body." });
  }

  const username = String(payload.username ?? "").trim().toLowerCase();
  const fullName = String(payload.full_name ?? "").trim();
  const password = typeof payload.password === "string" ? payload.password : "";
  if (!/^[a-z0-9_.-]{3,32}$/.test(username) || username === "admin") {
    return jsonResponse(422, { error: "Use a unique username of 3-32 letters, numbers, dots, dashes, or underscores." });
  }
  if (!fullName || fullName.length > 80) {
    return jsonResponse(422, { error: "Full name is required and must be 80 characters or fewer." });
  }
  if (password.length < 8 || password.length > 128) {
    return jsonResponse(422, { error: "Password must be 8-128 characters." });
  }

  const email = `${username}@smartwaste.local`;
  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username, full_name: fullName },
  });
  if (createError || !created.user) {
    console.error("Maintenance account creation failed:", createError?.message ?? "No user returned");
    return jsonResponse(409, { error: "Could not create the account. The username may already be in use." });
  }

  const { error: insertError } = await adminClient.from("profiles").insert({
    user_id: created.user.id,
    username,
    full_name: fullName,
    role: "maintenance",
  });
  if (insertError) {
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(created.user.id);
    if (deleteError) {
      console.error("Could not remove the incomplete Auth user:", deleteError.message);
    }
    console.error("Maintenance profile creation failed:", insertError.message);
    return jsonResponse(500, { error: "The account profile could not be saved." });
  }

  return jsonResponse(201, {
    ok: true,
    account: { username, full_name: fullName, role: "maintenance" },
  });
});
