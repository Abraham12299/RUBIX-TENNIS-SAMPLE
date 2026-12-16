# RUBIX TENNIS — setup

RUBIX runs on the same Firebase project as DUKETENNIS (`duketennis-gh`).
One login works in both apps, but RUBIX keeps its own data in `rubix_*`
collections, so DUKETENNIS bookings, attendance and rankings are untouched.

## Files
All files sit side by side at the top of the repository (no folders):

```
index.html  styles.css  manifest.json  icon.svg
core.js  courts-gh.js  discover.js  screens.js  shop.js  main.js
firestore.rules   (paste into Firebase — see below)
```

## One-time Firebase steps
1. **Rules (important):** Firebase Console → Firestore → Rules → replace everything with
   `firestore.rules` → Publish. This single file covers **both** DUKETENNIS and RUBIX.
   Don't publish an older DUKETENNIS-only file afterwards, or RUBIX will stop working.
2. **Sign-in method:** Authentication → Sign-in method → **Google** enabled. (Email/Password is no longer used — the login page only offers Google.)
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

- **Shop / vendors**: a player applies under Profile → Sell gear and must give a **WhatsApp number**. An admin approves them in Admin → Vendors.
  Approved vendors list items with photos and a price in GH₵; their shop appears on the map if they place a pin.
  Buyers tap **Chat on WhatsApp** on an item (or **WhatsApp shop** on the vendor page). WhatsApp opens with a message that names the item,
  price and link, and the deal continues in the vendor's WhatsApp DM. Ghana numbers like 024 412 3456 are converted to +233 automatically.
  Vendors without a number see a red notice and can't publish listings until they add one.
- **User ID**: after signing in with Google, players can create their RUBIX user ID any time (Profile → My RUBIX ID, or Edit profile).
  It is built from their Gmail address — kwame.mensah@gmail.com → **@kwame.mensah**, optionally with a tag (**@kwame.mensah-ace**).
  It never changes when they rename themselves, players can search by it, and QR codes / links use it (`#/u/kwame.mensah`).
- **RUBIX ID**: Me → My RUBIX ID shows a member card with a QR code linking to the player's profile.
  Share it, save it as an image, or tap "Scan a code" to scan someone else's.
- **Map courts**: besides RUBIX courts, the map shows tennis courts found on OpenStreetMap near you
  (marked "Unverified"). Anyone can tap "Add to RUBIX" to submit one for admin approval.

## Notes
- First-time setup: courts start empty. Add courts from **Courts → Add court** (admins' courts go live at once).
- Map tiles come from OpenStreetMap (Esri as backup). For heavy traffic, check their usage policies.
- Profile photos, covers and post images are compressed and stored in Firestore, so no Storage bucket is needed.

## Firestore rules — check these two fields
This version writes two new fields: `userId` on `rubix_players/{uid}` (the player's own doc) and a normalised
WhatsApp number in the existing `phone` field on `rubix_vendors/{uid}`. If your rules list allowed fields for
players, add `userId`; otherwise nothing needs changing.
