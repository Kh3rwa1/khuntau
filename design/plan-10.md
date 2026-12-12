# Khuntau: plan to 10/10

Written 12 Dec 2026 from the live game (khuntau.dulalkisku0.workers.dev), not from the source.
Put this file in the project as `design/plan-10.md` and work through it in order.

## Where the game is today: 7.5/10

Seen on the live site at phone size:
- Strong: Santali + Hindi + English, five festival days, painted portraits, album of 16, photo mode, village chat,
  village-vs-village board, look-speed and sound settings, a clear walk hint, usage tracking (`/api/ev`).
- Weak: the home screen said "2 came today" and "Nobody has scored today". The game is good and almost nobody is
  playing it. That, not missing features, is what separates it from 10.

## What 10/10 means (numbers, not opinion)

| # | Target | How it is measured |
|---|---|---|
| 1 | A new player gets their first win within 60 seconds of tapping Play | `/api/ev`: time from `open` to first `round_end` or first story step |
| 2 | 60% of people who open the game finish one round or one story step | `/api/ev` funnel |
| 3 | 25% come back the next day | `/api/ev` by player and day |
| 4 | 30 fps in the village and the ring on a Galaxy A34 | on-device frame counter (`?debug`) |
| 5 | Playable within 5 seconds on 4G; first download under 1.5 MB | Chrome DevTools, "Fast 4G" |
| 6 | 3 strangers finish Day 1 on their own phones with no help | watch them; write down every stall |
| 7 | 10% of people who finish a day share its card | `/api/ev` share event (add if missing) |
| 8 | 100 players a day for a week | `/api/here` daily count |
| 9 | Customs and Santali text checked by two elders or speakers | sign-off list in `design/` |

The game is 10/10 when all nine hold for a week. Until a number is measured, it counts as failed.

## Phase 0: measure first (1 day, no new features)

1. Pull the last 14 days from `/api/ev`: opens per day, funnel (open → play → first step → round_end → day done),
   where people leave (`leave`), next-day return. Write the table into `design/numbers.md`.
2. Play Day 1 to Day 5 on the Galaxy A34 with the frame counter on. Note every place under 30 fps.
3. Hand the phone to three people who have never played. Say nothing. Note every stall and every question.
4. Load the game in Chrome with "Fast 4G" and cache off. Note seconds to the Play button and total download.

Phases 1 to 5 below are my best guess before the numbers. Reorder them by what Phase 0 shows.

## Phase 1: the first minute

Problem: Play opens the story, and the story starts with waking up, a dialogue and a walk to a pot. The ring, which
is the fun, is behind five chores. "Quick round at the khunt" is a small link.
- First-ever Play starts in the ring: a 30-second guided round (wave, roll, grab one pitha), then the village.
- Returning players land where they left off.
- Cut the opening dialogue to one line before the player can move.

## Phase 2: weight and speed

- `audio/khuntau.mp3` is 2.2 MB and is precached. Stream it or load it after the first round; re-encode at 64–96 kbps.
- Rubik Dirt is 367 KB across two files; subset it to the characters used.
- `icon-512.png` is 192 KB and the maskable one 138 KB; compress.
- Each model is 190–250 KB; load cow and worker models only when needed (cow already is).
- Fix whatever the A34 run showed under 30 fps.

## Phase 3: a reason to come back

Only after the numbers show where people drop.
- A real calendar: the five days unlock one per real day; a push at 6 pm says what today's day is.
- Village-vs-village board gets a weekly winner and a banner for the winning village.
- One new thing to find each week (the album has room).

## Phase 4: getting players (the biggest gap)

A 10/10 game with 2 players a day is a 5/10 product.
- Play Store listing through a TWA (Bubblewrap), package `com.tumdah.khuntau`.
- Share cards (day cards, photo mode) carry the link and open straight into a round.
- Launch posts on the Instagram page and Tumdah YouTube using the existing trailers and photo-mode shots; one
  post per festival day.
- A link preview image and title that show the game, for WhatsApp shares.

## Phase 5: trust and polish

- Elders or speakers check the customs for each day and the Santali text; fix what they flag.
- Real-phone drum timing check (the calibration exists; confirm the default suits budget phones).
- Villagers: sliding past instead of stopping, if the watch test shows people getting stuck.

## Rules while working this plan

- No new feature unless a number in the table calls for it.
- Every change is tested at phone size and on the A34 before deploy.
- After each deploy, wait two days and re-read the numbers before the next change.
