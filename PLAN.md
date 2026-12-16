# COCO release plan · 16 December 2026

## Phase 0 audit

The existing GitHub Pages site lives at https://abdir3.github.io/street-duo/ in Abdir3/abdir3.github.io. The development branch has vanilla HTML, CSS and JS, a static build, a Supabase Edge Function with private PostgreSQL tables, and a separate loopback development server using PGlite. The latest remote main at audit was f408e4c. Preserve its privacy page and the rest of the repository.

I ran the local truck QR path, changed two tacos, kept the basket across reload, checked the one-truck warning and observed the disabled checkout. I also ran the homepage order button through the same menu with an intercepted Stripe UI through receipt 42 and the ready status. Local counter, kitchen, pickup and revenue checks passed. These fixtures do not establish hosted service or payment readiness.

The app uses Stripe Payment Element and manually captured PaymentIntents. Database prices and availability are rechecked but server reconciliation can currently issue a paid ticket before a signed success event. Pickup numbers are global. The existing SMS outbox has one optional ready alert. QR generation derives the current host, so local codes point to the wrong machine. The hosted Google provider exists, but the new backend has not been deployed. The public menu, VAT and service details need operator verification.

## Execution order

1. Keep the existing ordering interface. Use canonical truck URLs with stable IDs, export PNG and printable PDF, distinguish closed trucks, and keep the basket recoverable. Require a name and validated mobile number, quote prices and VAT in øre on the server, and preserve the current Stripe integration with wallet support. Issue daily pickup numbers per truck only on signed success. Keep internal order IDs separate from visible numbers. Use a durable, deduplicated SMS queue with delivery status and protected receipt links. Test stale prices, races, failures, replay, cross-truck access and the mobile journey.
2. Inspect reachable git history for credentials before pushing. Prepare a clean, reproducible GitHub Pages build with environment-only secrets, bounded logging, migration review and safe rollback. Preserve existing site paths. Verify the hosted owner, domain, menu and payment account before opening. A real small purchase, two phone receipts and a refund require live approval and an available payer. Keep a record of what is actually verified.
3. Improve the phone dashboard and editing workflow, then add market sources, deadlines, map/list and application reviews. Keep unverified dates distinct. Keep provider calls server-only and bounded. No automatic application sends or fee acceptance.
4. Extend reviewed voice actions through the same restricted edit paths. Verify ambiguity handling, history and undo.

## Inputs and boundaries

- Abdir confirms the permanent address, music publication rights, menu, allergens, pickup locations, opening hours and accounting treatment before relevant release steps. A hosted owner grant is separate from the existing local-only choice.
- Yoshi coordinates the Coco Food merchant, wallet eligibility, webhook configuration and Twilio Norway sender. Enable neither live provider without explicit approval. Store provider secrets only on the host. Replace any credentials pasted into a conversation before use.
- The account-wide weekly meter started at 8%. Track the change with headroom below the requested 40 percentage point cap. Prioritize ordering and deployment. No paid subscriptions or destructive production changes.
