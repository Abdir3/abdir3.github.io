# COCO Street Food · Release guide

**17 December 2026** · [Website](https://abdir3.github.io/street-duo/) · [Source](https://github.com/Abdir3/abdir3.github.io/tree/main/street-duo) · [Initial audit](https://github.com/Abdir3/abdir3.github.io/blob/main/PLAN.md)

The approved Rhythm film, QR links, demo menus and booking enquiry form are public on GitHub Pages. The Supabase backend is deployed. **The public checkout uses Stripe Sandbox with D numbers. Real charges are off. Optional Twilio messages on the public test checkout are real and billable. Anyone can open this link.** Booking enquiries are real. The approved Owner can review them in [Management](https://abdir3.github.io/street-duo/#manage) after signing in with Google.

**Use these QR downloads for the demo only.** [GitHub’s Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) exclude sites primarily dedicated to commercial transactions. The server keeps online sales closed on a GitHub Pages domain. Approve a sales host and print fresh signs from that host before taking orders.

## Open the right screen

| Entry | What opens |
| --- | --- |
| [Homepage](https://abdir3.github.io/street-duo/) | The film starts with music when allowed. If playback starts muted, tap the film or lower corner speaker to hear it. The speaker or **M** saves your choice. **Bestill mat** goes straight to the trucks. |
| [Market QR](https://abdir3.github.io/street-duo/#market) | Direct truck selection, skipping the film. |
| [COCO Taco](https://abdir3.github.io/street-duo/#menu-taco) · [Holy Crêpe](https://abdir3.github.io/street-duo/#menu-crepe) | Six dishes in total. Customize a dish, review the basket, enter a first name and mobile number, then continue to the Stripe test card. |
| [Holy Gyros](https://abdir3.github.io/street-duo/#menu-gyros) · [Thai Food](https://abdir3.github.io/street-duo/#menu-thai) | Closed until menus are supplied. Two additional truck slots remain drafts. |
| [Management](https://abdir3.github.io/street-duo/#manage) | Google login. The server decides who can open the dashboard. |
| [Order Mode](https://abdir3.github.io/street-duo/#kitchen) | Staff queue, truck filter, oldest ticket, late timers, pause, sold out and handoff. |
| [Pickup display](https://abdir3.github.io/street-duo/#display) | Public truck, number and stage. Customer names and contact details stay private. |

Customer screens default to Norwegian. Staff screens default to Persian. Choose English with the globe. Customer and staff language preferences are independent.

## Test the normal checkout on the website

1. Open a normal QR link. Customers need no login. For kitchen testing open **Ordremodus** in a staff browser and select the truck or all trucks. A test ticket can wait until you open the kitchen on the same phone. A real sale still requires a kitchen heartbeat.
2. Pick Pollo Asado, **Uten løk**, extra guacamole and quantity two. At the starting prices this is 288 kr. Save to go directly to **Bestillingen din**. Change quantities here or use **Legg til mer** to add a different dish or a second version of the same dish. Each line has its own extras, omissions and kitchen note. Use **Endre** to revise one line, the bin to remove it and **Angre** to undo the last removal, even in an empty basket.
3. Enter a first name and a mobile number. The prefix starts at **+47**. Tap it to search in Norwegian, English or Persian, or paste the complete number with + or 00. The server checks the mobile number. **Fortsett til betaling** includes two Coco Food order texts when available. **Fortsett uten SMS** validates the number and discards it. Use only your own number.
4. Press **Fortsett til betaling**, check the Visa ending in 4242, then press **Testbetal**. This calls Stripe Sandbox using its [test PaymentMethod](https://docs.stripe.com/testing). The page never asks for real card details. Only the signed payment success event releases a D ticket to the kitchen and schedules the optional receipt SMS. Reloading resumes the same intent.
5. Staff can start preparing, mark ready and record collection. Marking ready schedules the second optional SMS. The receipt includes an opt-out and works independently of SMS. Test orders appear in Order Mode, the test queue count and pickup display. They add no revenue, fees, tax or food sales to the ledger. Counter sales and refunds are locked.
6. Use **Ny bestilling** for another truck. A basket belongs to one truck. Switching before confirmation asks whether to keep or clear it. After confirmation the customer can switch pickup tickets under **Andre bestillinger**. Check both the truck and the number. Separate trucks can have the same number.

### What guests see in the queue

After payment the receipt shows **2 foran deg** and **Nr. 3 av 5** when two earlier orders at this truck are still waiting or cooking. The numbers update with the receipt. Ready orders move into a separate group. Food may finish in a different order. A staff undo restores the original place. Collected and cancelled orders drop out.

The guest’s own number is highlighted. Tap **Vis hentenummer** on a ready ticket to show the pickup number and truck at full size. The pass closes on collection, undo or loss of contact. A guest whose live kitchen stops checking in sees instructions to show the existing order at the truck. A missed estimate stops counting as a reliable pickup time. Up to six tickets appear together. A longer line shows the nearest numbers with **Vis hele køen** to reveal the rest. When the guest’s order becomes ready, the screen returns to the pickup number. If connection drops, the live line disappears until the receipt refreshes. Customers can reopen the saved receipt in the same browser through [Følg ordren](https://abdir3.github.io/street-duo/#order) or use their private SMS link.

The receipt token establishes the truck. The optional `withQueue` field on `track` reads both the receipt and the line in one database snapshot, sorted by arrival time. Other tickets expose only pickup number and stage. The browser never saves these extra numbers. Site tests include active, unexpired D tickets from the previous demo kitchen. The live ledger remains separate.

**Queue capacity.** The older unpaid rehearsal allows 40,000 active tickets. Collection frees a slot. Stripe orders have no 300-customer cap. The public test flow has no daily SMS budget, store-wide attempt quota or per-order cooldown. The fixed order notifications remain unique by order and kind. General HTTP abuse controls and provider restrictions still apply. A GitHub Pages URL can be shared and found publicly. Keep an eye on Twilio spending and [destination permissions](https://www.twilio.com/docs/messaging/guides/sms-geo-permissions). Sender support varies by country. Use the web receipt and call out a number if delivery fails.

Long queues show up to 48 numbers per customer page. Use **Min ordre** to jump back. Each kitchen lane loads up to 24 tickets independently and keeps its full count. The pickup board rotates batches of up to 96 numbers per side. Each truck has its own series, so check both truck and number. Tap **Hentet** when handing over the food. **Angre** is available for 10 seconds. A repeat of the same ready event will not send another SMS.

The test checkout allows 50 separate lines and 99 of each line. A changed menu flags affected lines before checkout. A sold-out dish can be removed without losing the others. Offline edits are saved locally. After reconnecting, checkout requires the current menu again. Contact fields survive in-page edits, with the customer asked to re-enter them after a reload. The browser keeps the most recent pickup and shows up to seven additional references from the last four hours. The references contain pickup information only. The server supplies the current preparation stage.

### Deployment and rollback

The shared store and staff permissions remain authoritative. The new private `coco_site_test` schema holds separate test orders, numbers, presence, payment events, ticket audit records and SMS jobs. Only the server can use these tables. Site tests never mark a draft dish or its allergens as verified. The server reprices the selections at checkout and before capture. The legacy one-order owner sandbox remains locked and separate.

- Apply the site-test migration, deploy both `coco` and `coco-sandbox`, then publish the matching static site. Keep `PAYMENTS_ENABLED=false`, `SMS_ENABLED=false` and the original owner window closed. Set `COCO_SITE_TEST=enabled` to select the sandbox-only transport. Set `COCO_SITE_SMS=orders` for order updates to validated mobile numbers on the public test checkout. `COCO_SITE_SMS=approved` restricts this to the existing private recipient digest. Other values disable messaging. The owner sandbox always retains its own recipient and one-order lock. Only `COCO_TEST_` provider credentials are used for test orders. No production key can be substituted.
- The existing sandbox Stripe endpoint checks signatures, account, event type and both test-mode flags before looking up the intent and dispatching to the correct order database. The public test mode does not accept Stripe events on the sales endpoint. Twilio signs the site-specific callback on `coco/twilio`. The sender, recipient and controlled test message are checked again at dispatch.
- To pause ordering, pause the trucks. Let outstanding events and jobs settle before switching modes. To stop new SMS immediately, set `COCO_SITE_SMS=off`. To return to the legacy D-only rehearsal, leave live switches off, set `COCO_SITE_TEST=off`, `BROWSE_DRAFT_MENU=true` and `DEMO_ORDERS_ENABLED=true`. No database reset is required. Prior D-only tickets in `coco_demo.tickets` remain visible for their original 24 hours during site testing. Do not roll back while guests still need the new site-test receipts.
- Run `node tests/hosted.mjs --site-test` for read-only hosted checks. `node --test tests/site-test.test.mjs` and `node tests/site-test.mjs` use in-memory databases and intercepted provider requests. `node tests/queue.mjs` checks both phone layouts, Norwegian, English, Persian, connection loss, undo and synthetic queues up to 40,000 tickets. `npm run test:capacity` checks SQL boundaries and paged responses. `npm run test:festival` is an optional longer exercise of 40,000 local orders in groups of 400. Both use a local in-memory database. The tests use simulated Stripe and messaging providers and do not certify simultaneous hosted users.

## Owner sandbox

Use the [private test screen](https://abdir3.github.io/street-duo/sandbox.html) only for the single approved COCO Taco test. Sign in to [Management](https://abdir3.github.io/street-duo/#manage) with the owner’s Google account in the same browser. The shell is public. Server-side owner authorization protects the controls. Only someone holding the private receipt link can follow that order without a staff account. Use the ordinary truck QR for the public Stripe test.

The `coco-sandbox` function uses a separate private `coco_sandbox` schema in FOODTRUCK. It shares the Supabase project and Google identity service with the main site. Separate tables, pickup numbers, webhook events, message jobs and browser storage keep the test out of the demo queue, real kitchen, sales and analytics. The only shared browser entry is the staff login. The commercial build excludes the sandbox page.

### Connect the sandbox

1. In **Coco Food → Sandbox → [Workbench](https://docs.stripe.com/webhooks)** add one webhook destination. Choose **Your account** and **Snapshot** events. Use this exact endpoint.

   `https://lkqjzsjpmlqiunhvhgtj.supabase.co/functions/v1/coco-sandbox/stripe`

   Select `payment_intent.amount_capturable_updated`, `payment_intent.succeeded`, `payment_intent.canceled`, `payment_intent.payment_failed` and `charge.updated`. Copy the signing secret for this specific destination directly into the secrets editor.

2. Open **Finish setup** on the [owner screen](https://abdir3.github.io/street-duo/sandbox.html). Save only the fields marked missing or invalid in [FOODTRUCK Edge Function Secrets](https://supabase.com/dashboard/project/lkqjzsjpmlqiunhvhgtj/functions/secrets). All names begin with `COCO_TEST_`. Keep secret values out of chat, commits, screenshots and client code.

   | Secret name | Value to store |
   | --- | --- |
   | `COCO_TEST_STRIPE_SECRET_KEY` | Sandbox server key for the same account |
   | `COCO_TEST_STRIPE_WEBHOOK_SECRET` | Signing secret for the destination above |
   | `COCO_TEST_TWILIO_ACCOUNT_SID` | Owning account SID for the real Norwegian Messaging Service |
   | `COCO_TEST_TWILIO_KEY` | [Twilio API key SID](https://www.twilio.com/docs/iam/api-keys) |
   | `COCO_TEST_TWILIO_SECRET` | Matching API key secret |
   | `COCO_TEST_TWILIO_AUTH_TOKEN` | Account Auth Token for [status callback signature verification](https://www.twilio.com/docs/usage/webhooks/webhooks-security) |

   The deployment already has `COCO_TEST_STRIPE_ACCOUNT`, `COCO_TEST_STRIPE_PUBLISHABLE_KEY`, `COCO_TEST_TWILIO_MESSAGING_SERVICE_SID` and `COCO_TEST_RECIPIENT_SHA256`. The recipient restriction is a digest of the single approved E.164 phone number. Twilio gets the callback URL and job identifier from the server with each send. Leave `COCO_TEST_WINDOW_UNTIL` unset during setup. Leave the shop’s `PAYMENTS_ENABLED` and `SMS_ENABLED` off.

3. Refresh the owner screen. **Saved** means the expected fields passed local format checks. **Check connections** reads the [Stripe account](https://docs.stripe.com/api/accounts/retrieve), [webhook settings](https://docs.stripe.com/api/webhook_endpoints/list) and [Norwegian sender assignment](https://www.twilio.com/docs/messaging/api/destination-alphasender-resource). Resolve any mismatch or unknown result before proceeding. A restricted key may lack read access. This check cannot verify a signing secret, handset delivery or the ability to take live payments.

### Run one authorized test

- Immediately before the approved session, the operator can set `COCO_TEST_WINDOW_UNTIL` to a UTC ISO timestamp up to one hour ahead. Remove it when finished. No scheduled runs. The time limit never enables the public checkout.
- Open the sandbox **Order Mode** first. Keep that tab active on a second screen for the kitchen heartbeat. Use the sandbox **COCO Taco** link on the customer device with the same owner login. Select two Pollo Asado, omit onion and add guacamole to both. Review the **288 kr** total. Only that selection, the approved number and explicit SMS consent are accepted. Use [Stripe’s test card](https://docs.stripe.com/testing) ending in 4242. Real cards and live credentials are outside this test.
- A signed payment success event releases the kitchen ticket. Check one pickup number, receipt SMS and private status link. Advance through Preparing and Ready, check the pickup text and then mark the order collected. The two messages are real and may incur carrier charges. **Sent** records provider acceptance. **Delivered** means a signed Twilio callback reported delivery. A [carrier report](https://www.twilio.com/docs/messaging/api/message-resource) cannot prove that the customer saw the message. Check the phone as well.
- If a guest cannot find a text, first check spam and blocked messages. The web receipt stays usable throughout. For missing messages, use **Check SMS with Twilio** on the [owner page](https://abdir3.github.io/street-duo/sandbox.html). This reads the existing Twilio records even after the window closes. It compares the sender, service, recipient and body on the server and shows the provider status, error code, time and segment count. It never submits another message. Keep the phone, receipt link and provider credentials out of tickets. Record the two message references privately if a provider trace is needed.
- If interrupted, resume the same order. A database constraint blocks a second one, even after cancellation. Never delete the row to bypass that limit. If confirmation stalls, inspect the original Stripe event and its delivery before retrying. If a message is delayed, check the original Twilio job. Never resend blindly. The receipt works independently of SMS.

## Opening a shift

1. On the phone, use **Mer → Sjekk nettbestilling** (More → Check online ordering). Review the service status separately for each truck. Before opening, check the approved sales host, provider status and staff access.
2. Use **Rediger** to review the truck name, photo, precise pickup point, hours in Oslo time and open state. When a name changes, keep the same truck record. The QR uses its ID. Deleting and recreating a truck changes the ID.
3. In **Meny**, verify the recipe, serving size, picture, NOK price, VAT rate, allergens, exclusions and extras for each dish. Review allergens on each extra too. Publish only verified information. The example tax settings have no accounting approval. Reorder by drag or the move controls.
4. In **Mer → QR-koder**, choose the destination and download a PNG or the branded A4 PDF. Keep any signs marked **DEMO** out of the permanent print run. Use actual iPhone and Android cameras on the printed sample. Check the truck name, HTTPS address, status and menu. Keep white space around the code.
5. Open **Ordremodus** for the correct truck, enable sound and keep the device awake and connected. A verified menu, pickup point, active service hours, payment availability and a kitchen heartbeat within 75 seconds are required to accept online orders.
6. **Neste** marks the oldest waiting ticket for a truck. Amber warns at 80% of its estimate. Red signals an overrun. Start preparation, tap **Klar** once, check both truck and number, then record collection. The ten-second undo cannot recall a text already sent.
7. Pause orders if service stops. Mark unavailable dishes sold out. Check unresolved payments in Stripe before asking anyone to pay again. A saved pickup number cannot establish that food is ready.

**Salg i dag** opens the paid-order chart. **I kø nå** opens Order Mode. The queue includes ready orders until collection. A late warning counts unready orders that passed their promised estimate. The figures refresh about every five seconds while the dashboard is visible. A dash means unavailable. Zero means the server returned no sales or no queue.

Use **I dag**, **Denne uken** or **Denne måneden**. Touch a bar or use the arrows for an hour or day. Choose a truck for its trend and top three dishes. The figures use Oslo calendar time, Monday as the start of the week and NOK after refunds attributed to the original sale. Fully refunded orders count as orders and contribute zero sales. Dish counts include the original quantities on partially refunded orders because a partial refund is an amount only. Reconcile **Økonomi → Regnskap** against the POS, processor and settlement records.

The menu groups dishes by truck. **På lager** controls stock. Review and approve a dish separately before offering it for sale. Tap the dish photo or name to edit it.

The microphone uses a fixed list of edit actions in Norwegian, English and Persian. A command such as “Sett prisen på Birria til hundre og femtini kroner” opens a preview. Resolve ambiguous items, check the affected trucks and confirm. Use **Endringer** for history and undo. Typing and manual editing remain available. Test speech on the actual device in a noisy kitchen.

## Markets and Grok

Open **Markeder** to explore the full-screen regional map. Select Norway or Sweden, tap a numbered marker to separate nearby events or choose a date to fly to the venue. **Omvisning** moves through dated events. Touch the map to pause. Tap **Detaljer** to review the lead. The list remains available through the list button. Open the map information button for deadline colours and credits.

Toggle **3D** for relief and tilt on supported devices. Phones without WebGL 2 use a flat map. COCO loads its regional map from local assets and requests OpenStreetMap tiles only near street level. When street tiles fail, the regional map and event details remain available. The [map credits](street-duo/assets/nord-sources.txt) cover relief, boundaries and the rendering libraries. Rebuild the regional layers with `python server/build-nordic.py` using the dependencies listed in that file.

Search for a town, village, municipality or county. Search both countries or limit the results to Norway or Sweden. Spellings like Tromso, Aalesund and Gothenburg work. Check the municipality and county for places with the same name. The frame button returns to both mainland countries. The directory also includes Svalbard settlements.

Selecting a place shows mapped opportunities within 50 km by default. Change the radius or use **Vis alle** for the full list, including opportunities without coordinates. Distances are straight line. The map uses OpenStreetMap. Open a market for directions in Google Maps, organizer sources and the application status. Confirm the entrance or stall with the organizer. Adding a new market can suggest the selected locality, and leaves the exact venue coordinates for the operator to verify.

Place names and market opportunities have separate sources. The two static country files load on first search. Search terms stay in the browser unless the operator follows an external search link. The online map requests tiles for the viewed area. For data sources and licenses see the [place search credits](street-duo/assets/places-notice.txt). The snapshot covers all 357 Norwegian and 290 Swedish municipalities, SSB urban settlements for 2026, SCB urban localities for 2025, and smaller places from Kartverket and GeoNames. SCB publishes codes for the 3,058 small statistical areas. The directory cannot guarantee every local nickname, recent change or historical name.

**Grok → Markeder** runs in the existing desktop bot on Monday, Wednesday and Friday around 09:00 Oslo time. Open **Grok** on the map, or **Grok-rapporter** in the list. Staff can read the most recent report, expand the summary, search the findings and return to any active pin. The view checks for new deliveries while open and leaves active edits alone. After four days without a delivery, check the bot and the local pending folder. A report with no hits still records a delivery.

- For targeted research, pick a place and radius, then tap **Be Grok undersøke området** and confirm. The bot reads up to five queued public directory areas per run. A staff member can remove a request before completion. The receipt names any areas covered, including searches with no hits. Free text, staff identities, customer data, company profile and bookings never go into this queue.
- **Manuelt søk og import** remains available if the bot is offline. Open the organizer source before saving a suggestion. A new or changed deadline needs manual review. Stored bookings, published stops and applications remain separate from research.
- Delivery uses signed HTTPS requests to the public COCO Edge Function. `COCO_MARKET_REPORT_KEY` is a base64-encoded raw Ed25519 **public** key. Keep the private key only inside the desktop bot workspace. Removing the public key stops inbound reports and research reads. Existing reports remain available to authorized managers.
- For maintenance, the bot signs the UTF-8 domain, line feed, Unix seconds, line feed and exact UTF-8 JSON body. Headers are `X-Coco-Time` and `X-Coco-Signature` (base64). Use domain `COCO-MARKET-REQUESTS-1` for POST `/market-requests` with `{}`. Use `COCO-MARKETS-1` for POST `/market-reports` with `id` (UUID v4), `createdAt` (UTC), `summary`, `items` and optional completed `requestIds`. Each item needs a title, place, country (NO or SE), organizer source, checked date and supporting facts. Include a source for coordinates. The receiver caps each report at 100 items and 512 KiB. Resign the same ID and raw bytes on retry. A new body needs a new ID. A partial import reports skipped row numbers and leaves area requests pending.
- Save the company profile in management. Use **Søk selv** to reach the organizer or **Lag utkast** to review a draft. **Utkast med Grok Bot** copies a request beginning with **Utkast COCO** and the public organizer URL. The customer and company records remain outside the clipboard request. Paste the answer into the draft and check the fee and terms.
- For a web form, copy the prepared answers and open the organizer's own form. The owner handles submission. For configured email applications the owner reviews the exact recipient, subject, text, fees and terms before sending. COCO stores that submission. Check provider records before retrying any uncertain send.
- COCO’s separate server-side discovery, paid xAI requests and application email remain off. To enable the optional server path after approval, rotate any previously shared key, set `XAI_API_KEY` and an eligible `XAI_MODEL` in the host, and choose `XAI_DAILY_LIMIT`. The current ceiling is two requests a day with at most one search. The request ceiling does not limit actual cost. Set a provider spending limit separately. `XAI_ENABLED` and `MARKET_DISCOVERY_ENABLED` are independent switches. For business email, verify a sender in Resend, set `APPLICATION_FROM` and `RESEND_API_KEY` and enable `APPLICATION_EMAIL_ENABLED` only when approved.


## Before taking a real order

### 1. Confirm responsibility and access

- The business must confirm the operator, customer support and [privacy contact](https://abdir3.github.io/street-duo/personvern.html), retention policy, POS/accounting workflow, VAT rules, allergens, pickup locations and hours. Confirm whether the six trucks share one merchant. This release uses a single Stripe merchant with truck-level reporting. Separate settlement accounts require additional work before sales.
- The approved Owner is configured privately in [FOODTRUCK Edge Function secrets](https://supabase.com/dashboard/project/lkqjzsjpmlqiunhvhgtj/functions/secrets). The server matches `OWNER_EMAIL` against the verified Google identity. Owner access includes staff grants, all trucks and refunds. Keep the address out of client authorization logic.
- The Google provider uses `https://lkqjzsjpmlqiunhvhgtj.supabase.co/auth/v1/callback`. The frontend return URL and Supabase Site URL are `https://abdir3.github.io/street-duo/`. The configured browser origin is `https://abdir3.github.io`. COCO checks the verified Google identity and staff membership on the server. New accounts have no staff privileges by default.
- Sign in at **Management**. Verify Owner access, invite a separate kitchen account to one truck and confirm that only that truck is visible. Verify a signed-in uninvited account cannot enter. Remove temporary access. The Google redirect has been checked. Completing the human login and role checks is still necessary.

### Choose the sales address before printing

The existing public test site remains at the approved address. The sales build can use a new host with the same truck IDs and customer experience. A business-controlled domain lets the business change providers without reprinting signs. No account or domain has been purchased for this purpose.

1. Obtain approval for the host, plan and HTTPS URL. A deployment option is [Cloudflare Pages from the existing GitHub repository](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/). Check the provider’s plan and terms for the intended use. Keep the project root at the repository root, choose branch `main`, build command `npm run build` and output directory `.coco/site`. Publish only that directory. The build includes a [host headers file](https://developers.cloudflare.com/pages/configuration/headers/) and the two film cuts are below the [single-asset limit](https://developers.cloudflare.com/pages/platform/limits/).
2. Use the approved base including the trailing slash for `PUBLIC_SITE_URL` in both the build settings and the Supabase Edge Function. The static build also takes `PUBLIC_SUPABASE_URL`, the project’s HTTPS origin. Only set `PUBLIC_SMS_SUPPORT` to approved, public support information. Keep all merchant, server, owner and model credentials off the static host.
3. Set `SITE_ORIGIN` in the sales backend to the origin of that same HTTPS URL with no path. A backend accepts one browser origin. Retire the demo deliberately at cutover or keep a separate demo backend so the existing Pages copy never reaches the sales database. Keep sales and SMS disabled while moving. Plan a rollback before changing a live origin.
4. Update Google’s allowed browser origin and privacy link. In Supabase set the Site URL and exact allowed redirect to the new frontend URL. The Google callback to Supabase remains unchanged for the same project. Repeat the hosted sign-in checks on the sales address and verify the new receipt links, checkout return and printed truck QRs. The operator checklist detects a missing or mismatched shop address.

### 2. Prepare Stripe with the payment administrator

Keep `PAYMENTS_ENABLED=false` during setup. Use the separate Norwegian Coco Food account. The server checks that the configured account matches Stripe, the key modes match, and charges, payouts and account details are enabled. The live merchant path rejects sandbox keys. Only the explicit site-test mode above handles Stripe test intents on the public test origin.

1. Finish business verification, bank details and any pending requirements. Confirm the merchant ID, POS flow and required capabilities. In [payment method domains](https://docs.stripe.com/payments/payment-methods/pmd-registration), register the approved **sales hostname** for the correct account. Enable eligible cards, Apple Pay and Google Pay. Check domain verification and wallet availability with supported real devices.
2. In [Stripe Workbench](https://docs.stripe.com/webhooks) add a signed snapshot webhook for the account at `https://lkqjzsjpmlqiunhvhgtj.supabase.co/functions/v1/coco/stripe`. Subscribe to `payment_intent.amount_capturable_updated`, `payment_intent.succeeded`, `payment_intent.canceled`, `payment_intent.payment_failed`, `refund.created`, `refund.updated`, `refund.failed` and `charge.updated`.
3. In FOODTRUCK secrets set `STRIPE_ACCOUNT`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY` and the endpoint's `STRIPE_WEBHOOK_SECRET`. The Payment Element needs the publishable identifier. Private keys and the signing secret stay on the server.
4. Check that signed events reach COCO. Reconcile any payment waiting on a success event in Stripe before taking another payment. Once the cause is fixed, use the original signed event's redelivery. Never mark an order paid manually to bypass the webhook.

### 3. Prepare pickup messages with the messaging administrator

Keep `SMS_ENABLED=false` during setup. In [Twilio Messaging Services](https://www.twilio.com/docs/messaging/services) confirm the **Coco Food** Norwegian sender is still assigned to **Coco Food Pickup**. Confirm destination permissions and the [rules for Norway](https://www.twilio.com/en-us/guidelines/no/sms). Verify the sender behavior for the countries you serve.

Set `TWILIO_ACCOUNT_SID`, `TWILIO_MESSAGING_SERVICE_SID`, `TWILIO_KEY` (API key SID), `TWILIO_SECRET`, `TWILIO_AUTH_TOKEN` (signature verification) and `SMS_SUPPORT` privately. Set `TWILIO_CALLBACK` to `https://lkqjzsjpmlqiunhvhgtj.supabase.co/functions/v1/coco/twilio`. The server appends a job identifier and verifies the signed status callback. Keep any publicly displayed counter-contact value separate.

Online checkout offers one payment button with two order texts and a second way to proceed without SMS when messaging is enabled. The receipt includes a private status link. Ready includes the pickup number, truck and pickup point. Live receipts and pickup texts use the checkout language (Norwegian, English or Persian). Persian or longer texts can use multiple billable SMS segments. The public Stripe test uses a compact Norwegian or English test message, with English for Persian checkout. A database constraint limits each notification type to one job per order. Rate limits retry with backoff. An ambiguous timeout waits for a signed delivery report to reduce duplicate sends. Web status and pickup remain usable independently of delivery. Guests who opted into texts see a short spam-folder tip just below the order progress.

**Checking pickup texts during service**

- When you mark food ready, the ticket and the bottom of Order Mode show the pickup text status. **SMS sent** is still waiting for confirmation. **SMS delivered** comes from a verified carrier report. A phone may still filter the message into spam.
- If delivery fails or is uncertain, call out the pickup number and keep following the web receipt. Recording collection does not send another text. If the customer arrives before the pickup text is sent, the job can be cancelled and shown as **SMS not sent**.
- Tap the status after collection or under the queue on the management overview. The most recent eight pickup texts for orders paid in the past 24 hours show the pickup number, truck, time food was marked ready and delivery status. Staff only see their permitted trucks. Delivery badges stay on staff screens.
- The homepage soundtrack choice is separate from kitchen and display sounds. QR entries load the menu directly. Reduced motion and data saving keep the poster until the visitor starts playback.

### Vipps cost for a COCO checkout

Pricing checked for Norway on 17 December 2026. The customer opens a COCO menu from a QR code and pays in a web checkout. The relevant product is [integrated online payment](https://vippsmobilepay.com/nb-NO/priser-betaling-pa-nett). Vipps lists transaction-based pricing with no minimum on the standard plan. The public tariff lists no separate activation or monthly charge for this product. Ask Vipps to confirm the actual agreement and whether the six trucks can pool volume. A POS partner may price its own integration separately.

| Annual processed volume | Per payment | 129 kr | 200 kr | 288 kr |
| --- | --- | ---: | ---: | ---: |
| Under 10 million kr | 2.99% + 1 kr | 4.86 kr | 6.98 kr | 9.61 kr |
| Over 10 million kr, subject to agreement | 1.99% + 1 kr | 3.57 kr | 4.98 kr | 6.73 kr |

At 200 kr per basket, 200 or 300 payments a day cost 1,396 or 2,094 kr at the standard rate. For 40,000 payments in a year the same basket generates 8 million kr and costs 279,200 kr. A 288 kr basket generates 11.52 million kr at that volume. If all of those payments qualify for the lower rate, the estimated fee is 269,248 kr versus 384,448 kr at standard pricing. Annual examples use unrounded arithmetic. Actual settlements depend on per-transaction rounding, eligibility, merchant structure and the share paid via Vipps. Do not count every COCO order as a Vipps payment.

**Implementation estimate** for one merchant agreement, no special POS integration, and reuse of the existing COCO ledger, tracking, kitchen and outbox is 24–48 engineering hours. At an assumed 1,000 kr/hour that is 24,000–48,000 kr excluding VAT. This is an internal planning estimate. There is no purchase, contract or invoice for Vipps in this release.

1. Verify the merchant, sales units, settlement accounts and the [direct integration checklist](https://developer.vippsmobilepay.com/docs/APIs/epayment-api/checklist/). The existing counter label records a transaction taken elsewhere.
2. Add the [ePayment flow](https://developer.vippsmobilepay.com/docs/APIs/epayment-api/) with server-held credentials, an idempotent reference, app handoff and a browser return. Reprice before capture. Reconcile provider status using authenticated events and a server-side status check. Release one ticket only when funds are captured.
3. Exercise cancellation, interrupted handoffs, retries, duplicate callbacks, returns, refunds, reconciliation and a real-device test environment before enabling it for any truck. Model the Vipps operation separately from Stripe card processing and reconcile fees by actual provider.

### 4. Validate checkout before launch

1. Use a separate Stripe Sandbox, isolated test data, sandbox keys and the matching sandbox webhook secret. The [one-order owner sandbox](#owner-sandbox) uses a private schema in the existing project. Use [Stripe’s documented test payment methods](https://docs.stripe.com/testing). Keep test activity separate from the live merchant account and sales ledger. The local mock suite checks the application independently of provider connectivity.
2. Verify the signed success event, one pickup number, the correct kitchen, preparation and collection. Verify refunds separately in an approved non-production environment. The single-order test excludes refunds. Check retry and reconnect behavior against the same order. Use a simulated messaging provider unless there is separate permission for a specific real recipient and message count.
3. Before commercial operation confirm merchant verification, pricing, allergens, VAT, staff permissions and kitchen readiness. Set `BROWSE_DRAFT_MENU=false` and `DEMO_ORDERS_ENABLED=false` on the approved sales host. Get explicit owner approval for enabling payments and for enabling SMS. Keep unready trucks paused.
4. Reserve live mode for genuine customer purchases. Monitor settlement, the receipt and order status during service. Reconcile any legitimate refund through owner controls. Keep sales paused if readiness is uncertain.

No live charge, customer text, refund, paid research call or application submission was used to verify this release.


## Engineering notes

- HTML, CSS and plain JavaScript under `street-duo/` are the deployed application. The existing Pages configuration publishes `main`. Keep the trailing slash and the permanent hash IDs. The customer homepage uses the wide or tall Rhythm MP4 with a matching still. Those cuts contain the approved soundtrack. The production site uses the public project URL in `site.js` and requests a publishable sign-in identifier only when required.
- FOODTRUCK runs both `coco` and `coco-sandbox` with eight SQL migrations under `supabase/migrations/`. The 17 December review found row-level security enabled on all 30 COCO tables across `coco`, `coco_site_test`, `coco_demo` and `coco_sandbox`. Neither browser role had direct read or write access. Public catalog, display and receipt actions have separate data shapes. The handler checks staff identity, membership, truck scope, signatures and the worker credential by action.
- The server recomputes prices and included tax in øre from its menu, validates mobile numbers, checks availability and retains the submitted item snapshot. One basket belongs to one truck. Stable attempt IDs, Stripe idempotency, transaction locks and unique event and message records protect reconnects and repeats.
- PaymentIntents use NOK, manual capture and order and truck identifiers in metadata. Availability is checked again before capture. Only a verified `payment_intent.succeeded` for a matching reserved online order issues a paid ticket. A return page only resumes the attempt. Staff-entered counter sales have their own channel.
- Pickup numbers count separately per truck on the Oslo calendar day. Active numbers crossing midnight are skipped. Order Mode and the public board poll about once a second in the foreground. An open receipt normally checks every 1.5 seconds. Waiting guests in queues larger than 300 check every five seconds. Collection slows this to 30 seconds after the kitchen undo window. Hidden tabs pause until the guest returns. Signal loss shows a warning. A recent confirmed pickup point and number can be displayed for four hours. Initial use still requires a network connection.
- The service worker caches static GETs within the application path. It requests fresh core files when installing a new release and retains the previous cache if installation fails. Change the cache name in `street-duo/sw.js` when publishing updated shell files. A tab already open keeps its running version until it reloads. It excludes API requests, authorization headers, query-string returns and movie files. A saved public menu can be shown for 24 hours. Checkout requires a fresh quote. Do not share a receipt URL or the contents of browser storage.
- The Edge Function runs follow-up work after relevant callbacks and kitchen traffic. It removes guest names and phone numbers from completed or rejected orders on a cleanup pass once the order is more than 24 hours old. This does not purge order notes, bookings, sales records or provider data. Confirm a retention process before launch.
- For unattended reconciliation, provision a private `WORK_TOKEN` and arrange an authorized server-side POST to `https://lkqjzsjpmlqiunhvhgtj.supabase.co/functions/v1/coco/work` with bearer authentication. No recurring job was installed. This path can run discovery only when enabled. Monitor failures, unresolved intents, undelivered texts, stuck application sends and stale kitchen connections. Keep payloads, addresses, tokens and signatures out of logs.

### Local verification

To refresh the place directory, use Python with `pyproj` and `shapely` and run `python server/build-places.py --refresh`. Review source years and attribution in `street-duo/assets/places-notice.txt`, check both generated country files and run `node --test tests/places.test.mjs` before release. Regular builds use the checked-in files and need no source downloads.

Use Node 22 or newer, the locked dependencies, Chrome and Playwright WebKit. The print checks use Poppler's `pdftoppm` and `pdfinfo` when installed.

1. Run `npm ci` and `npm start`. Keep the loopback server running for the layout and dish tests. It binds to `127.0.0.1` on port `47820`. It stores local PGlite state under `.coco/`. A local operator shortcut is generated there each time the server starts. Never share, commit or deploy it.
2. For a separate local demo use `COCO_DEMO_ORDERS=true` with a private local `COCO_DIR` when starting the server. The browser suite starts disposable demo databases automatically. In a second terminal run `npm run check`, `npm test`, `npm run test:rush` and `npm run test:browser`. The stress test uses a local database and simulated transports. It exercises 300 orders and 75 overlapping retries, 500 signed success deliveries, six queues, repeated Ready taps and 600 accepted local message jobs. These numbers do not establish hosted capacity.
3. For the optional private identity fixture, `npm run check:google` reads `.coco/private/google-staff.env` with `OWNER_EMAIL`, `SUPABASE_URL` and `COCO_PUBLISHABLE_KEY`. It simulates Auth responses. The separate `start:google` profile requires an approved development callback. Leave production's Site URL unchanged.
4. `npm run review` captures the simulated order #042 and management examples into `.coco/COCO-review.html` and checks both device views offline. `node tests/qr.mjs` regenerates the demonstration signs under `.coco/qr/`. No local URL should be printed.
5. `node --test tests/sandbox.test.mjs` and `node tests/sandbox.mjs` use local provider fixtures. The browser test intercepts all traffic, verifies customer and kitchen screens and opens the SMS receipt as a signed-out guest. No real payment or SMS is submitted.
6. `node tests/basket.mjs` exercises mixed orders, changed prices and extras, fast taps, delayed replies, offline and storage failures, two tabs, cancellation, large baskets, multiple trucks and pickup switching in Chromium and WebKit. Local fixtures handle every request. No external order, payment or SMS is made.
7. Run `node tools/history-audit.mjs` with full repository history and all intended files staged. This is a pattern check across reachable objects and the index. Review every finding before pushing. If a real credential is exposed, replace it at its source, including any shared in conversation.

### Publishing and recovery

- Review staged files and use a fast-forward push to the existing `main` branch. Commit only public site files, server source, tests and documentation. Leave unrelated repository paths intact. Keep `.coco/`, local state, credentials and raw media out of the release. [Environment template](https://github.com/Abdir3/abdir3.github.io/blob/main/.env.example) lists names only.
- The portable sales build requires the two public addresses described above and exports only allowlisted files. The private operator shortcut, local state and server source stay out. GitHub Pages serves the demo in `street-duo/` directly. Supabase changes have their own release process.
- For backend changes, check the target project, inspect pending migrations against the remote migration ledger and take a restorable backup before any destructive operation. Apply reviewed pending migrations once. Deploy the `coco` function with the checked-in `supabase/config.toml`. Deploy `coco-sandbox` independently for the private test. Changes to shared modules require review of both entry points. Maintain the per-action authentication checks for the shared public and signed routes. Never embed secrets in deploy commands, browser bundles or source control.
- Check the deployed files and run `node tests/hosted.mjs --site-test` for the public Stripe test. Use `--demo` only after switching back to the legacy demo. The public check visits truck links and checks the film, order review and login page. It blocks order submissions and leaves the demo queue untouched. For a separate shop, set the same two public build addresses and use `node tests/hosted.mjs --shop` to check the deployment. Test actual phones, wallets, SMS delivery, voice and separate staff accounts before advertising service.
- To stop sales, pause trucks and disable `PAYMENTS_ENABLED`. Retain keys and callbacks for any in-flight authorizations, existing paid orders and refunds. Check outstanding transactions and queue state before any rollback. Revert the affected Pages commit with a new commit, or redeploy the last compatible function. Preserve orders, accounting history and existing data. Never roll the database back by dropping live tables.
