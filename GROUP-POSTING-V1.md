# AbeDin Auto · Auto Post Group V1

A compliant assisted posting queue, not a Facebook publishing bot. Meta removed third-party direct publishing to Facebook Groups; V1 does not use credentials, scraping, browser bots or API calls to submit group posts. Facebook Page scheduling remains separate in Metricool.

## Functionality
- Owner-only menu `Auto Post Group` from the existing admin page.
- 30 targeted Facebook Group search links, labelled as search terms (NOT verified real groups).
- Register a real group URL, region, its selling rules and owner confirmation. Disable group when needed.
- Generate editable Malay captions using original templates, without paid AI, prices, finance promises or stock claims.
- Pick an optional Drive file link from the authorized Auto Post folder; owner manually verifies folder membership (no Google OAuth or automated Drive reading in V1).
- Malaysia-time queue, group/day and repeat-caption guards; paste caption and attach selected media in Facebook manually when due.
- Record submitted, rejected, cancelled or published statuses. A published record requires a same-group Facebook post permalink supplied by the owner. No independent Facebook publication verification.
- Queue is on-demand. No server-side recurring jobs, no background notifications, and no automatic posting. Nothing is sent to Facebook from the app.

## Staging and deployment
1. Run unit tests: `node --test tests/group-posting.test.mjs`, and inspect desktop/mobile layout in a staging browser.
2. Use a staging/test Supabase database matching production `profiles` schema and RLS. Apply the proposed SQL setup `sql/group-posting-v1.sql` only after backup and confirmation. It creates **two** new tables, their RLS policies/indexes and a status transition trigger; it does not modify existing tables. Repoint test-only client URLs/keys when testing against staging; do not use service-role credentials in browser.
3. Test owner access, disabled owner and staff denial at database level, group rules approval, duplicate schedule rejection, canonical links, valid transitions and concurrent updates.
4. After owner authorizes deployment, run SQL on the approved existing project, then merge the reviewed branch. Verify via a test owner session. No new Supabase subscription/project required for production.
5. Without schema setup the module shows a clear unavailable status and does not simulate persisted data.
6. No posting after any date is created automatically; each queue item is explicitly saved by the owner. Future enhancement: official group scheduling for groups you administer remains in Facebook itself.

## Verification
- Node tests for search targets, canonical URL validation, timezone conversion, original captions, approval, due status and duplicate detection.
- Frontend syntax and HTML IDs checked.
- No live migrations or postings made and no paid API used.
- Database/RLS runtime and authenticated visual browser testing pending staging. 
