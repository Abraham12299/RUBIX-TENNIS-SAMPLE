/* RUBIX settings for push alerts, calls and RUBIX RALLY (all on your free Supabase project).
   Only public values go here — this file is visible to everyone who opens the app.
   - supabaseUrl:   Supabase → Connect → Project URL
   - supabaseKey:   Supabase → Settings → API Keys → Publishable key (sb_publishable_…)
   - vapidPublicKey: the PUBLIC key from setup.html → "Push alert keys"
   NEVER put the secret key (sb_secret_… / service_role), the VAPID private key or the Firebase
   service account here. Those go into Supabase → Edge Functions → Secrets only.
   Leave the values empty and the app still works: alerts then only show while RUBIX is open,
   calls use public servers only, and RALLY runs in test mode. */
window.RUBIX_CONFIG = {
  supabaseUrl: "https://xrbrinmifkzwushurusl.supabase.co",
  supabaseKey: "sb_publishable_0-3-WXqGSaLlEry6eIo7Mg_zJpNbsu9",
  vapidPublicKey: "BBO93XQ3mYRDBdd1dRnpzxwEvFPhjP-FvqtA4-hz5yUZoYDPyK5cI0F0HEtM-LWAT23d3Pu_5RH9aZv0a4t1CCg",meteredApp: "rubixtennis",
meteredKey: "PASTE-YOUR-API-KEY-HERE"
};
