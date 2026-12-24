# RUBIX TENNIS v8.2.1 — free call relay (24 Dec 2026)

Calls between different networks (Wi-Fi and mobile data) can use the free Metered relay
(Open Relay, 20 GB a month, no card). Add `meteredApp` and `meteredKey` to config.js on GitHub.
Upload: calls.js, index.html, sw.js, app8.js.

# RUBIX TENNIS v8.2 — each sport on its own (24 Dec 2026)

**Upload:** the files in RUBIX-TENNIS-v8.2-update.zip. No Firebase rules change this time.

- **Sports are fully separate.** Inside a sport you only see that sport's players, chats, groups,
  calls and alerts. The shop is the only shared place. Old chats count as tennis.
- **Sign-up:** sign in with Google, pick a sport, then a profile for that sport (its own level scale).
- **Switching sport:** tap a sport, then confirm. The first time in a new sport there is a short setup
  (level, plus whether to get alerts from that sport). "Not now" backs out.
- **Alerts per sport:** a switched-off sport sends nothing (requests, results, reminders, chats,
  groups). Only a call ringing right now still comes through. Every alert names its sport.
  Notification settings has an "Only RUBIX ..." button to focus on one sport.

# RUBIX TENNIS v8.1 — padel and pickleball (24 Dec 2026)

**Upload:** the files in RUBIX-TENNIS-v8.1-update.zip, keeping their folders, then
publish `firestore.rules` again (Firestore → Rules → paste → Publish). New file: `sports.js`.
Nothing changes in Supabase. Your `config.js` is not in the zip, so it stays as it is.

- **Sport front page** after sign-in: RUBIX TENNIS, RUBIX PADEL, RUBIX PICKLE, with the
  credit "Courtesy of Prince YB, Legon Tennis Court" faint at the bottom. Players can play
  several sports and switch at the top of the app. Each sport has its own level, map, courts,
  rankings, matches, communities, hitters and coaches. Old data counts as tennis.
- **Scoring:** tennis (best of 3/5, tie-break at 6-6, match tie-break to 10, tie-break to 7 or 10),
  padel (always doubles, golden point, match tie-break), pickleball (games to 11, 15 or 21,
  win by 2, side-out scoring with the 0-0-2 start, or rally scoring). Doubles results are
  confirmed by a player of the other team.
- **Admin** chooses which sport to run, or All sports, and can switch from the top.
- **Alerts per sport:** Notification settings → Sports. Tennis-only players get tennis alerts only.
- **Chats:** view-once photos, and edit a message for 15 minutes after sending.
- **One shop for all sports:** every product shows which sports it suits (T, P, PB or All courts).
  Shoppers pick All sports, Tennis, Padel or Pickleball. Sellers tick every sport an item fits.
- **Android fix:** the Discover panel no longer jumps up and sticks when you tap Courts/Players.
- **RUBIX RALLY:** opened from padel or pickleball, the game uses that court: padel in a glass
  box, always doubles, with padel rackets; pickleball with the kitchen, paddles and a
  pickleball, first to 11. Rooms are kept per sport.

# RUBIX TENNIS v8 — what's new and how to switch it on

v8 adds @usernames, WhatsApp-style chats and groups, voice and video calls, hitters,
the 3-minute Play now search, push alerts with 2-hour reminders, quiet updates that
keep what you typed, and RUBIX RALLY (admin switch). Firebase still holds all the data;
a free Supabase project only sends push alerts and reminders and hands out call relays.

The app works without Supabase too: everything shows, but phones only get alerts while
RUBIX is open, and calls connect only on simple networks (no relay).

## Upload
Replace everything in the repository with the contents of this zip (keep the folders:
`rally/` is the game, `supabase/` is for the Supabase dashboard and does not need uploading,
but it does no harm). New files: `config.js  app8.js  people.js  alerts.js  chat8.js  calls.js
hitters.js  playnow.js  v8boot.js  v8.css  setup.html  rally/`.

## 1. Firebase (5 minutes)
1. **Rules:** Firestore → Rules → replace everything with `firestore.rules` → Publish.
2. **Auto-delete old data (TTL):** Firestore → TTL policies → add a policy on the field
   `expireAt` for each of these collection groups: `messages`, `rubix_notifs`, `rubix_calls`.
   (`posts` already had one.) Chats then disappear after 30 days on their own.
3. Nothing else: no new indexes are needed.

## 2. Supabase (15 minutes, free plan)
1. Make a project at supabase.com (region: closest to Ghana, e.g. Frankfurt or London).
2. **SQL Editor** → paste `supabase/schema.sql` → replace `YOUR-PROJECT-REF` and
   `YOUR-CRON-SECRET` (make up a long random word) → Run.
3. **Edge Functions** → deploy `rubix-api` and `rubix-cron` from `supabase/functions/`
   (with the Supabase CLI: `supabase functions deploy rubix-api --no-verify-jwt` and the
   same for `rubix-cron`; the `_shared` folder goes with them). Both must have
   **Verify JWT turned off**: they check the Firebase sign-in themselves.
4. Open **`setup.html`** from your site (Admin → Features → Supabase setup). Paste the
   Project URL and the **publishable** key, test, then press **Make alert keys**.
5. **Edge Functions → Secrets** — type these in yourself (never in chat, never in config.js):
   - `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` — from setup.html
   - `VAPID_SUBJECT` — `mailto:abrahamsosu16@gmail.com`
   - `CRON_SECRET` — the same random word you put in schema.sql
   - `CF_TURN_KEY_ID` and `CF_TURN_API_TOKEN` — from Cloudflare (step 3)
   - `FIREBASE_SERVICE_ACCOUNT` — optional, only for the admin flag (step 4)
6. Copy the finished settings from setup.html into **`config.js`** and upload it.
   config.js only ever holds the URL, the publishable key and the VAPID **public** key.

## 3. Calls that work on any network (Cloudflare TURN, has a free allowance)
Cloudflare dashboard → Realtime → TURN → Create a TURN key. Put the key ID and the API
token into the Supabase secrets above. Without them calls still try, but some mobile
networks will fail to connect.

## 4. Admin flag (optional but recommended)
Firebase Console → Project settings → Service accounts → Generate new private key.
Open the file, copy all of it, and paste it as the `FIREBASE_SERVICE_ACCOUNT` secret in
Supabase. Delete the downloaded file afterwards. From then on, making someone an admin in
Admin → Players also marks their sign-in as admin, which the rules trust directly.

## 5. RUBIX RALLY
- Admins always see "Play RUBIX RALLY" (Me tab) and can play, including against the bots.
- Admin → Features → **Open to everyone for 5 minutes**: every signed-in player sees the
  tile with a countdown. When it ends, matches already being played finish, then RALLY
  closes by itself. The switch covers the phone match and the TV party.
- Names come from RUBIX (the @username), so nobody types a name.
- Online play uses the same Supabase project (Realtime → make sure it's enabled).

## Updates without losing anything
- Anything typed (chat box, forms) is saved on the phone and comes back after a refresh.
- A new version downloads in the background and shows "New version ready · Update".
  It switches over by itself when the player leaves the app, never mid-call.
- For an urgent fix: Admin → Features → "Must update to at least" (e.g. 8.0.1). Raise
  `APP_VERSION` in app8.js and `?v=` numbers in index.html / sw.js with every release.

## Honest limits
- 3 courts per hitter is checked by the app, not the database rules.
- "Notify me when someone is free" works while RUBIX is open.
- Supabase's free plan pauses a project after a week with no traffic; normal daily use keeps it awake.
- Group calls are not in v8 (1:1 only).

---

# RUBIX TENNIS — setup

RUBIX runs on the same Firebase project as DUKETENNIS (`duketennis-gh`).
One login works in both apps, but RUBIX keeps its own data in `rubix_*`
collections, so DUKETENNIS bookings, attendance and rankings are untouched.

## Files
All files sit side by side at the top of the repository (no folders):

```
index.html  styles.css  manifest.json  sw.js
core.js  courts-gh.js  discover.js  screens.js  courtinfo.js  shop.js  coach.js  meet.js  review.js  community.js  data.js  admin.js  privacy.js  main.js
admin.css
logo.png  logo-sm.png  icon-192.png  icon-512.png  icon-maskable-512.png  apple-touch-icon.png  favicon-32.png
firestore.rules   (paste into Firebase — see below)
```
(icon.svg is no longer used.)

## One-time Firebase steps
1. **Rules (important):** Firebase Console → Firestore → Rules → replace everything with
   `firestore.rules` → Publish. This single file covers **both** DUKETENNIS and RUBIX.
   Don't publish an older DUKETENNIS-only file afterwards, or RUBIX will stop working.
2. **Sign-in methods:** Authentication → Sign-in method → Google and Email/Password both enabled.
3. **Authorised domains:** Authentication → Settings → add the domain RUBIX is hosted on.
4. Serve over **HTTPS** (Firebase Hosting, Netlify, GitHub Pages all do). Browsers only
   allow GPS on secure pages.

No Firestore indexes need to be created.

## Admins
The three admin emails from DUKETENNIS are RUBIX admins automatically. An admin can make
other players admins from **Me → Admin → Players**. Admins approve courts, handle reports,
ban players and manage the national team list.

## How it works
- **Go available**: shares your position, rounded to about 200 m, only while you're available.
  You disappear from the map when you go offline, close the app, or after 20 minutes without an update.
- **Find a hitting partner**: sends a request to available players within 25 km at your level.
  The first to accept is matched with you and a chat opens. Requests expire (30 min for "Now").
- **Invite**: sends a request to one specific player, available or not.
- **Score live**: either player taps points; anyone can watch. When the match ends, the opponent
  confirms the result. Only confirmed results change ratings (Elo, starting at 1200).
- **Rankings**: worked out from confirmed matches, so nobody can edit points by hand.

- **Shop / vendors**: a player applies under Me → Sell gear. An admin approves them in Admin → Vendors.
  Approved vendors list items with photos and a price in GH₵; their shop appears on the map if they place a pin.
  Buyers tap "Message seller" and agree pickup and payment in chat (cash or Mobile Money on meeting).
- **RUBIX ID**: Me → My RUBIX ID shows a member card with a QR code linking to the player's profile.
  Share it, save it as an image, or tap "Scan a code" to scan someone else's.
- **Map courts**: besides RUBIX courts, the map shows tennis courts found on OpenStreetMap near you
  (marked "Unverified"). Anyone can tap "Add to RUBIX" to submit one for admin approval.

## Notes
- First-time setup: courts start empty. Add courts from **Courts → Add court** (admins' courts go live at once).
- Map tiles come from OpenStreetMap, with Esri as the automatic backup (see `TILES` in `discover.js`).
  OpenStreetMap's free tiles are for light use; if traffic grows, switch to a paid tile provider there.
- Profile photos, covers and post images are compressed and stored in Firestore, so no Storage bucket is needed.

## v4 changes (Dec 2026)
- **RUBIX TENNIS logo** in the top-left, on the sign-in screen and as the app icon. The app installs to the home screen and opens offline (`sw.js`).
- **Map panel on phones** starts tucked down so the map is clear. Tap the handle to bring it up, tap again to put it down. Tapping the map also puts it down.
- **Book this court**: selecting a court shows who to book with.
  - Rolider Sports Complex shows the DUKETENNIS coaches (Abraham, George), with Message, Call, WhatsApp and Email.
  - Other courts: an admin sets the booking contact under Court → Details → **Edit court** (a coach or admin on RUBIX, or a name and phone).
- **Coaches**: players apply under Me → **Become a coach** and pick their courts; admins approve in Admin → **Coaches**. Approved coaches show at their courts and in Discover → Players, online or offline, with Message and Pair buttons.
- **Live matches**: players see live matches of national-team players and of people they've played against. Admins see all.
- **Shop works**: the rules now include `rubix_vendors`, `rubix_listings` and listing photos (they were missing). Coaches are in `rubix_coaches`.
- **30-day expiry**: new chats, messages, posts and comments carry an `expireAt` date, and the app hides anything older than 30 days.

### Turn on automatic deletion (one-time, in Google Cloud)
Firebase Console → Firestore → **TTL** (or Google Cloud console → Firestore → Time-to-live) → **Create policy**, field `expireAt`, for each collection group:
`rubix_chats`, `messages`, `rubix_posts`, `comments`, `rubix_meetups`, and from v6 also `posts` (community boards) and `events` (community events, 30 days after they end).
Firestore then deletes expired items, usually within a day. (DUKETENNIS chat messages have no `expireAt`, so they are kept.)
For content created before this update, use Admin → **Clean-up** once.

### Optional
In `core.js`, set `DUKETENNIS_URL` to your DUKETENNIS web address to add a "Book on DUKETENNIS" button on the club court.

## v7 changes (Dec 2026) — admin console + court hours, prices and photos

**Publish the new `firestore.rules` with this version.** It is the combined DUKETENNIS + RUBIX file (based on
DUKETENNIS v6.2), so it is safe for both apps. Use this file in both repos from now on.

### New admin console (Me → Admin console, or `#/admin`)
Built from the Stitch designs. Desktop has a left sidebar; phones get an admin home with tiles.
- **Overview**: things waiting, player and match numbers, weekly charts, recent activity.
- **Approvals**: courts, vendors, coaches and communities in one queue. Reject always asks for a reason, which the applicant gets in Chats.
- **Reports**: open/resolved, by type. Send a warning (arrives in their Chats), ban for 7 days, 30 days or for good (with a reason they see), unban, delete a reported post or listing.
- **Matches**: disputed, waiting, live. Set the correct score, mark verified, void or delete. Players now give a reason when they dispute.
- **Players**: search, filters, sort; player page with rating chart, matches, reviews, reports and role switches.
- **National team**: drag (or use the arrows) to order the ranking, then Save order.
- **Courts**: every court with open/closed status and prices; full editor (photos, hours, prices, booking contact).
- **Shop** (vendors, hide/remove listings), **Coaches**, **Communities**, **Content** (feed posts, reported first).
- **Announcements**: send to all players, one community or one city. Players see it once at the top of the app.
- **Data and settings**: export/import, clean-up with a count first, list of admins.
- **Activity log**: who approved, rejected, banned or deleted what.

### Coaches manage their courts
Approved coaches (for the courts they picked), a court's booking contact and admins can open
**Court page → Manage court** (or **Me → My coaching profile → Your courts**) and set:
up to 5 photos, opening hours per day, prices (court hire, floodlit, coaching, membership…) and a booking note.
Players see "Open now / Closed", the hours and prices on the court page, the court cards and the map.
The DUKETENNIS club court shows the DUKETENNIS opening hours and court rates until a coach saves RUBIX ones.

### Bans now end by themselves
`banUntil` on a player: the app and the rules let them back in after that date. Banned players see the end date and reason.

### Turn on deletion for announcements (one-time)
Add a TTL policy on field `expireAt` for collection group **`rubix_announcements`** (same steps as above).

### Files in v7
New: `admin.js`, `admin.css`, `courtinfo.js`. Changed: `index.html`, `core.js`, `main.js`, `screens.js`, `discover.js`,
`coach.js`, `community.js`, `shop.js`, `sw.js`, `firestore.rules`, `README.md`. Unchanged files stay as they are.

## v5 changes (Dec 2026)
- **Confirmed emails only**: email/password sign-ups get a confirmation link and can't use RUBIX until they click it (Google accounts are already confirmed). The Firestore rules also refuse writes from unconfirmed accounts.
  - Members whose account the DUKETENNIS coach created by email will see the "Confirm your email" screen once in RUBIX. The link goes to their own inbox. DUKETENNIS itself is not affected.
- **Court photos**: add up to 3 photos when you add a court; admins add or remove them under Court → Edit court. The first photo is the cover on the court list, the map card and the court page.
- **Live route to your partner (Uber-style)**: when a play request is accepted, both players get a **Live route** (matched card, chat header and a banner at the top).
  - Each player taps **Share my live location** and sees the other on the map with a route line, distance and drive time, plus a **Navigate** button that opens Google Maps.
  - Exact location goes only to the matched partner, only while sharing, and stops when either player ends the meet-up or after 3 hours.
  - Road routes come from the free OpenStreetMap router (router.project-osrm.org, fine for light use). If it's busy, a dotted straight line is shown instead.

## v6 changes (Dec 2026) — launch build
**Publish the new `firestore.rules` and add the two new TTL policies (`posts`, `events`) before launch.**

### Fixes
- Rules: a like can only add or remove *your own* name; the comment counter can only move by one; a play request's
  "declined" list can only gain your own name; in a meet-up each player can only write their own live location
  (ending a meet-up still clears both).
- DUKETENNIS rules (same file, no DUKETENNIS code change needed): the booking reference counter can only
  start at 1 and go up by one; members can only send the alerts the app sends (to admins or to a chat
  partner, never to everyone, short, unread) and can only mark alerts as read for themselves.
- README: map tiles note corrected (OpenStreetMap + Esri, not CARTO).

### Shop
- Listings now have **Brand**, **Size** (shoes in EU sizes, apparel XS–3XL/Kids), **Grip** (racquets G0–G5),
  **For** (Men/Women/Unisex/Kids) and **Condition: New or Thrift** (thrift graded Like new / Good / Fair).
  Older listings still work: anything not marked "New" counts as Thrift.
- Shop page: category chips with counts, a New / Thrift switch, and a **Specs** button for brand, size, grip,
  who it's for and price. Leave Specs off to see everything.
- Grouped view: **shoes by size**, racquets, apparel and everything else **by brand**, "All" by category
  (swipe each row; "See all" turns a group into a filter). The grid button shows one plain grid instead.
- Item page: spec table, **Save** (heart; Shop → Saved), **Make an offer** (sent in chat), **WhatsApp** the
  vendor, similar items.

### Reviews after a game
- After a match (or an accepted play request that never got a score) each player gets a review box:
  confirm / dispute the score or log one, rate 1–5 stars, tick tags (On time, Good sport, No-show…),
  a private note for admins, report, or skip. It pops up once per session for 4 days and stays under
  **Live → Rate your recent games** for 14 days.
- Profiles show the average stars and top tags (not who left them) and your **head-to-head** with that player.
- A private note or a "No-show" tag also creates a report for admins.

### Communities
- **Me → Communities** (or "Community" in the top bar): find, join, or start one.
- Starting one sends it to admins (**Admin → Communities**). Once approved, the applicant is the **Head**.
- The Head picks **up to 5 assistants** (Members tab → ⋯). Head and assistants approve join requests, add
  events and keep the weekly schedule. Only the Head edits the details; only an admin can change the Head.
- Each community has: About (schedule, home court, stats, run-by, community ladder, recent results between
  members), Members (search, roles, ratings, invite), Events (with "I'm going" and optional spots),
  a members-only **Board** (pinned announcements; posts disappear after 30 days like the rest of RUBIX),
  and Manage for the team. Rankings get a **My community** ladder; profiles and the RUBIX ID show communities.
- Joining is either approved by the team or open to anyone (the Head chooses).

### Admin → Data (export / import)
- **Export JSON**: players, shops, listings, coaches, courts, matches, reviews, reports and communities (with
  their events and join requests), plus a head-to-head table and the current rankings. Tick the box to include
  photos (much bigger file). **Players (CSV)** gives a spreadsheet of members.
- **Import**: pick an export file, check the counts, import. It adds and updates; it never deletes.
  IDs are kept, so every player sees their own profile, shop, matches and communities again when they sign in.
- Moving to a *different* Firebase project: also move the logins with the Firebase CLI
  (`firebase auth:export users.json --project duketennis-gh`, then `firebase auth:import users.json --project NEW`)
  so each player keeps the same uid.
- Chats, messages, feed and board posts are not exported on purpose (private, and set to disappear).

## v6.1 (Dec 2026)
- **Privacy & Terms** page (Me → Privacy & Terms, the sign-in screen and the last onboarding step link to it).
  Set `CONTACT_EMAIL` and check `MIN_AGE` (16) at the top of `privacy.js` before launch.
- **Phone alerts while RUBIX is open in the background**: new play requests, accepted requests and new messages.
  RUBIX asks once when a player first goes available; switch it under Me → Alerts on this phone.
  These are not full push notifications: they don't arrive once the app is fully closed (that needs
  Firebase Cloud Messaging on the paid Blaze plan).
- Upload all files again: `index.html`, `sw.js` and the scripts load as `?v=61`, so phones pick up the new version.
