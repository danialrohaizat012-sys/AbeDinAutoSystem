# CRM dashboard SSO pilot (draft, not deployed)
Host the Edge Function only in abedinauto's Project. Never modify the main Supabase project.
The main dashboard presents its current access token to the bridge (not the CRM iframe).
The bridge verifies it against the main Auth /user endpoint, then reads the current profile with the caller's token and requires enabled owner. The database RPC checks an explicit UUID mapping to an active CRM owner, and returns a bounded, minimized snapshot. No automatic linking by email.
The only database grant proposed is schema usage and execution of the fixed RPC for the existing server role; no direct table grants. No secrets in repo.
Security limitation: a revoked access token may remain valid until expiry; pilot requires a token issued within five minutes, and rechecks Auth/profile on every request. This is not immediate revocation. No auto-refresh or password reset is introduced. Actual login, session revocation behavior, main profile RLS, exact owner mapping, deployment and CORS must be verified before enabling. No writes or WhatsApp/marketing actions. No real IDs or credentials in fixtures.
The draft directory must not be merged or published through GitHub Pages. Release only browser code after separate approval.
