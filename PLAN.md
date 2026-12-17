# COCO release plan · 16 December 2026

## Release status · 17 December 2026

The public demo, film, stable QR routes, booking form, management interface and Supabase backend are deployed. Online sales and SMS remain closed. See the [release guide](COCO.md) for instructions to build the device walkthrough, actual production checks, activation steps, provider settings and recovery procedure.

[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) rule out a transactional shop on Pages. A separate static storefront build now ties checkout, QR and SMS URLs to the approved sales address. Keep the current signs for demonstrations until a sales host is selected and verified.

## Phase 0 audit · before implementation

The existing GitHub Pages site lives at https://abdir3.github.io/street-duo/ in Abdir3/abdir3.github.io. The development branch has vanilla HTML, CSS and JS, a static build, a Supabase Edge Function with private PostgreSQL tables, and a separate loopback development server using PGlite. The latest remote main at audit was f408e4c. Preserve its privacy page and the rest of the repository.

I ran the local truck QR path, changed two tacos, kept the basket across reload, checked the one-truck warning and observed the disabled checkout. I also ran the homepage order button through the same menu with an intercepted Stripe UI through receipt 42 and the ready status. Local counter, kitchen, pickup and revenue checks passed. These fixtures do not establish hosted service or payment readiness.

At the start of the release, the app used Stripe Payment Element and manually captured PaymentIntents. It rechecked prices and availability, but reconciliation could issue a ticket before a signed success event. Pickup numbers were global. The SMS outbox had one optional ready alert. Codes generated locally pointed at the development host. Google was configured and the new backend had yet to be deployed. The menu, VAT and service details still needed operator verification.

## Execution order

1. Keep the existing ordering interface. Use canonical truck URLs with stable IDs, export PNG and printable PDF, distinguish closed trucks, and keep the basket recoverable. Require a name and validated mobile number, quote prices and VAT in øre on the server, and preserve the current Stripe integration with wallet support. Issue daily pickup numbers per truck only on signed success. Keep internal order IDs separate from visible numbers. Use a durable, deduplicated SMS queue with delivery status and protected receipt links. Test stale prices, races, failures, replay, cross-truck access and the mobile journey.
2. Inspect reachable git history for credentials before pushing. Prepare a clean, reproducible GitHub Pages build with environment-only secrets, bounded logging, migration review and safe rollback. Preserve existing site paths. Verify the hosted owner, domain, menu and payment account before opening. A real small purchase, two phone receipts and a refund require live approval and an available payer. Keep a record of what is actually verified.
3. Improve the phone dashboard and editing workflow, then add market sources, deadlines, map/list and application reviews. Keep unverified dates distinct. Keep provider calls server-only and bounded. No automatic application sends or fee acceptance.
4. Extend reviewed voice actions through the same restricted edit paths. Verify ambiguity handling, history and undo.

## Decisions and remaining checks

- The owner chose the existing GitHub Pages address, approved publishing the supplied soundtrack, and approved the current dishes as a demonstration only. The four public truck IDs survive renames. Two extra slots remain in draft.
- Payment, pickup and text delivery code now uses signed payment success, truck-specific numbers and separate receipt and ready jobs. Isolated tests passed. The live checks and first refund still need approval, credentials and a real payer.
- Google sign-in routing is configured. Confirm the hosted Owner separately from local development and complete the staff checks. Verify the operator, privacy contact, accounting, POS, hours, menus, allergens and pickup locations before accepting payment.
- Market research can move from the desktop bot into staff review. Scheduled discovery, paid model calls and email delivery remain off. Each application requires owner review. Keep private settings on the host and replace credentials shared in chat.
- Keep the 17 December handover in [COCO.md](COCO.md) up to date with each data, provider or access change.
