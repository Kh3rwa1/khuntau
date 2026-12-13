# Sohrai: the numbers (Phase 0 of `plan-10.md`)

Pulled 12 Dec 2026 from the live `/api/stats?days=90`. Raw copy: `design/numbers-raw-2026-12-12.json`.
The server holds 22 days (21 Nov to 12 Dec); that is all there is. 12 Dec is a part day.

## Read this first: what a number here is

- **Every count is page loads, not players.** The page sends each step name once per load; the server keeps day, name
  and a count. No ids, no times. One person who opens the game five times is five opens.
- **Two periods.** 24 and 25 Nov hold 539 of the 828 opens (launch, plus heavy testing against the live site by
  sessions and about 33 emulator app builds). Since 29 Nov there are 2 to 16 opens a day. Use the last 14 days; the
  22-day ratios mostly describe two test-heavy days.
- **Small sample.** 116 opens in 14 days. No percentage below is stable. 10 Dec (6 new opens, no returns, both
  languages switched) looks like somebody's check, not six players.
- **Nearly half of the opens are the installed app** (`open.app` 53 of 116): launches by people who already
  installed, not new arrivals. Offline play in the app is never counted.
- **Dulor's own play is in the numbers** and cannot be taken out.
- The plan misreads two names: `leave` is the LEAVE-with-bonus button in the ring, not where people quit; `play` is a
  ring round started, not the PLAY tap (that is `village`). `?debug` shows no frame counter; `?fps` does.

## The funnel, 29 Nov to 12 Dec (14 days)

All loads:

| Step | Loads | Of opens |
|---|---|---|
| Opened the game (`open`) | 116 | 100% |
| PLAY became ready (`ready.*`) | 113 | 97% |
| Started anything: village 66 + quick round 6 + challenge link 2 | at most 74 | at most 64% |
| Started a ring round (`play`) | 50 | 43% |
| Finished a ring round (`round_end`) | 38 | 33% |
| Shared a score (`share.score`) | 7 | 6% |

New players (first load on a phone). These are not one strict group, see the notes:

| Step | Loads |
|---|---|
| First-ever open (`open.new`) | 50 |
| Free to move in the house (`fm.free`) | 28 |
| Walked (`fm.walk`) | 27 |
| Drank the handi, the first story step (`ch.1`) | 26 |
| Taught round: lesson 1 / 4 / first pitha (`coach.1` / `coach.4` / `coach.done`) | 26 / 24 / 19 |
| Finished festival day 1 / 2 / 3 / 4 / 5 (`fest.N`) | 10 / 6 / 6 / 1 / 2 |

Notes: `coach.*` also counts returning players and quick rounds, so only lesson 1 -> first pitha (26 -> 19) is a true
sequence. `fest.N` are different days and partly different people.

Story steps over all 22 days (`ch.1` to `ch.5`): 172 -> 130 -> 102 -> 37 -> 20. **Corrected 12 Dec, after walking the path: this is not a one-sitting funnel, and the 64% is mostly not the drum
chart.** See "The drum chart, diagnosed" below.

## What it shows

1. **Nobody is coming.** About 8 opens a day, 3 a day over the last four days, and half of those are app launches by
   people already installed. Inbound links in 14 days: challenge 4, shared card 1, WhatsApp poster 0.
2. **The home screen loses more than any step in the game.** At least 36% of loads reach a working PLAY button and
   start nothing; 50 first-ever opens became 28 players free in the house. How much of that is checks, reloads or
   bots cannot be told without ids.
3. **The first minute works.** 27 of 28 walked, 26 drank, 24 of 26 reached the last lesson. The plan's Phase 1 says
   the ring is behind five chores: it is not (a khunt round is offered from the first visit, a taught round exists).
4. **The story stops at `ch.3` -> `ch.4`** (102 -> 37). First read as the drum chart; mostly a festival bug (below).
   Then day 1 (26 first steps, 10 days finished).
5. **Next-day return is about nothing.** `ret.d1` in 14 days: 2 loads, both on 4 Dec, against 48 first opens.
6. **Loading in the field is slower than in the lab.** Buckets for 14 days: under 3 s 7, 3-6 s 45, 6-10 s 42,
   10-20 s 13, over 20 s 6 (54% over 6 s). App launches (files on the phone) and returning visits (cached) are in
   there, so first-time web visitors on mobile data are probably worse.

## Load, measured on the live site (12 Dec, sw 7868d7fd50)

Headless Chromium as a 390x780 phone, cache off, service worker blocked, DevTools Fast 4G, 6 runs each. The counter
and chat calls were blocked so the live numbers were not touched. A datacenter machine is not a phone: the seconds
are a best case and good to about half a second (a seventh run in another session was 0.4 s slower). The 831 KB is
the 14 files PLAY waits for; on an unthrottled link 1,416 KB had arrived by then, because the music and title font got in first.
Not measured: a returning player with the offline copy, and a first visit while the offline copy downloads.

| Condition | PLAY ready | A tap really opens the village | Bytes before PLAY |
|---|---|---|---|
| Fast 4G | 2.4 s (2.2-2.6) | 4.2 s (4.0-4.3) | 831 KB |
| Fast 4G, CPU 4x slower | 3.9 s (3.5-4.1) | 5.9 s (5.6-6.2) | 831 KB |

- Unasked, the page then pulls about 1.7 MB more plus part of the music; the offline copy is 85 files, 9.8 MB on disk.
- Both music files start downloading when the script starts. On Fast 4G that cost nothing before PLAY; on fast 3G
  it cost about 2 s (290-311 KB of music in the way; two runs each way).
- The plan's weight list is mostly aimed at files that do not touch time to PLAY: the title font already loads after
  PLAY and is already a 105-character subset; no page load fetches the 512 px icons; `khuntau.mp3` is already 96 kbps
  and Chrome stops buffering it at about 0.4-0.6 MB. Re-encoding it shrinks the offline copy and the app only.

## The nine targets

| # | Target | Today | Measurable? |
|---|---|---|---|
| 1 | First win within 60 s of Play | unknown | No: nothing was timed. From 12 Dec: `win.*` |
| 2 | 60% of opens finish a round or a story step | between 33% and 64% | Bounds only. From 12 Dec: `did` / `open` |
| 3 | 25% come back the next day | about 0 to 2 of 48 | Not per player. From 12 Dec: `u.d1` / `open.new`, `u.d1p` / `did.d0` |
| 4 | 30 fps on a Galaxy A34 | unknown | By hand with `?fps`; Dulor's phone |
| 5 | Playable in 5 s on 4G; first download under 1.5 MB | lab: 2.4 s and 831 KB, 5.9 s on a slow CPU; field: 54% over 6 s | Lab yes; field by `ready.*`, mixed |
| 6 | 3 strangers finish Day 1 unhelped | not done | Dulor watches them |
| 7 | 10% of day finishers share the card | 7 shares to 25 cards shown (28%), tiny sample | Roughly (`keep.share` also fires from the album) |
| 8 | 100 players a day for a week | about 8 opens a day | No history was kept. From 12 Dec: `here` and `u.day` |
| 9 | Customs and Santali checked by two elders | customs answered by Dulor; no Santali text exists | People, not code |

By the plan's own rule (unmeasured = failed), none of the nine holds today.

## Counters added 12 Dec (so the next reading counts people)

Sent once per phone, kept in the phone's storage; still no ids. Test: `tests/counts.mjs`.

- `u.day`: this phone came today. `here` (server side): players with the game open today, kept for 120 days.
- `u.d1`, `u.d3`, `u.d7`: the phone came 1 / 3 / 7 days after its first day. `u.d1p`: and had done something that day.
- `did`: this visit finished a round, the taught round, a story step, a festival day or a daily thing.
  `did.d0`: a new phone did so on its first day.
- `win.lt60`, `win.60_120`, `win.120_300`, `win.gt300`: seconds from that phone's first tap on PLAY to the first such
  thing, first day only.

- `here` is phones with the game open and the village talk reachable, not people: the same person in the browser and
  in the app is two, and made-up player ids sent to `/api/here` would add to it.
- New means: the phone had no trace of the game when it first loaded this code. Phones that first came before 12 Dec
  are never counted as new, so the return figures start clean from 13 Dec.

What a visit that starts nothing was (also 12 Dec, once per load): `home.tap` (anybody touched the home screen at all;
`open` minus this = nobody did), `tap.play`, `play.wait` (PLAY was tapped before the village could open), `home.other`
(a tap on the board, the album, the talk...), `open.reload`, `open.bg` (opened in a background tab), `fail.story` (the
village could not be loaded).

Readings: target 1 = `win.lt60` / all `win.*`; target 2 = `did` / `open`; target 3 = `u.d1` / `open.new` of the day
before (and `u.d1p` / `did.d0` for players who actually played); target 8 = `here` per day.
Still loads, not people: every older name. Still unknown: days are IST calendar days (a first open at 23:50 and a
reload at 00:10 is a "next day"), a phone with a wrong clock lands in the wrong bucket, cleared storage is a new phone.

## Changed on 12 Dec for the home screen and speed (step 2)

- The two music tracks are no longer asked for when the page starts; they come at the first touch or when the village
  is ready.
- `story.js` is asked for when PLAY is ready, beside the villager models, not after them and four other files.
- The offline copy starts when the village is ready, not while it is still loading.
- If `story.js` cannot be loaded (asked for twice), PLAY starts a round at the khunt. Before, it said "Opening the
  village…" for ever.
- Test: `tests/loadorder.mjs`.
- Measured again on the live site after the deploy (sw 84127f713a, same method, 6 runs each):

| Condition | PLAY ready, before -> after | Tap opens the village, before -> after | PLAY to village |
|---|---|---|---|
| Fast 4G | 2.38 -> 2.65 s (inside the noise: not a change) | 4.18 -> 3.51 s (real) | 1.82 -> 0.89 s (real) |
| Fast 4G, CPU 4x slower | 3.94 -> 4.27 s (not proven either way) | 5.91 -> 5.41 s (borderline) | 2.04 -> 1.19 s (real) |
| Fast 3G (after only) | 7.10 s | 11.46 s | |

  So: the village opens about 0.7 s sooner and the wait after PLAY is halved. Time to PLAY itself did not get better.
  On fast 3G the game still takes 7 s to offer PLAY: the 833 KB before PLAY is the next thing to cut.
- Not done, on purpose: hiding the today panel from new players, cutting Gogo's first line, a new line under PLAY.
  These change what a player sees; wait for `home.tap` / `tap.play` / `play.wait` to say which of them is needed.

## The drum chart, diagnosed (12 Dec) and fixed

Three checks (a simulation of players, a walk of the real path with the festival on, a robot on slow frames), each
re-checked by a second pass. What they found:

1. **Most of the `ch.3` -> `ch.4` loss is a festival bug, not the chart.** Day 1's part is "oil the horns", but
   oiling never closed the day. The button went on to GARLAND; one scolding later the garland counted `ch.3` and, in
   the same call, closed day 1: "Day 1 done. Day 2 opens tomorrow". The drums were first pointed at two calendar days
   later. So `ch.3` -> `ch.4` mostly measured "came back two days later". How many of the 65 lost that is: unknown,
   nothing counted a chart start.
2. **The chart taught nothing.** No line before the notes, no mark where to hit, the pad (and the thumb) covered the
   ball 0.1 to 0.6 s before its time, "13 needed" was said only after failing, for about a second, and a fail dropped
   you back to walking. A player on one pad could not win at all (11 notes on a pad, 13 needed).
3. **Timing was not the problem** for anyone who understood the task: taps centred on the click with 100 ms of
   scatter won every simulated chart. The simulated personas are assumptions, not measurements.

Fixed the same day (`tests/drumteach.mjs`, 33 checks):
- Oiling closes day 1 at once; a scolding is saved, so a reload does not repeat it.
- First story chart: two balls that wait for you, one per drum, with a held line (EN + HI) and a ring on the pad.
- A ring above each pad is the hit point; the ball stays in view to the end. Judge words stay 0.4 s (were 0.06 s).
- The goal is on screen ("3 / 10") and turns green. Story chart: 10 of 22, then 8, then 6 after each fail, and it
  starts again by itself. The daily chart keeps 13. Touch window 0.23 -> 0.30 s. A Leave button.
- Counted: `drum.start`, `drum.taught`, `drum.fail`, `drum.low` (under 6 hits), `drum.retry`, `drum.win`, `drum.quit`.

**How to read the next numbers:** `ch.3` will fall (it now means "garlanded on Khuntau day"); that is honesty, not a
regression. `drum.start` against `drum.win` is the chart's real loss. Not proven: that a real first-timer understands
the lesson; that anyone comes back on day 3 at all (`fest.1` 10 -> `fest.3` 6 in 14 days says few do).

## Phases, reordered by these numbers

1. **Fix the measuring** (done 12 Dec, above).
2. **The home screen and speed** (was Phase 2): find why loads with a working PLAY start nothing; stop the music
   loading before PLAY; make the tap open the village sooner on a slow phone.
3. **Getting players** (was Phase 4): the largest gap. Already built: link preview, the packed Android app
   (`com.skyward.ascent`, not a TWA). Left: the Play upload (Dulor), posts (Dulor), share links that open into a round.
4. **A reason to come back** (was Phase 3), with the drum chart and the day-1 fault (both fixed 12 Dec). Already built: one day per real day,
   the 6 pm push (it does not name the day), a rolling 7-day village leader (no declared winner or banner).
5. **Trust and polish** (was Phase 5): blocked on people. The plan's "Santali" strength is wrong: names only.
6. **The first minute** (was Phase 1): dropped. Already built, and the numbers say it works.

## Per day

| Day | open | open.new | open.app | village | play | round_end | fm.free | ch.1 | coach.done | fest.1 | ret.d1 | keep.share | ready <3 / 3-6 / 6-10 / 10-20 / >20 s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-21 | 4 | 2 | 0 | 1 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 1 / 1 / 1 / 0 / 0 |
| 2026-11-22 | 28 | 14 | 0 | 16 | 9 | 3 | 0 | 5 | 0 | 0 | 5 | 0 | 11 / 6 / 10 / 1 / 0 |
| 2026-11-23 | 29 | 9 | 9 | 17 | 7 | 6 | 0 | 4 | 0 | 1 | 3 | 0 | 12 / 4 / 6 / 7 / 0 |
| 2026-11-24 | 252 | 139 | 20 | 154 | 83 | 65 | 0 | 82 | 0 | 57 | 5 | 0 | 65 / 82 / 63 / 28 / 9 |
| 2026-11-25 | 287 | 73 | 32 | 112 | 92 | 75 | 38 | 32 | 25 | 15 | 84 | 3 | 82 / 97 / 60 / 31 / 4 |
| 2026-11-26 | 61 | 28 | 12 | 24 | 14 | 8 | 13 | 12 | 9 | 9 | 15 | 1 | 16 / 18 / 15 / 7 / 3 |
| 2026-11-27 | 37 | 10 | 17 | 25 | 15 | 11 | 10 | 11 | 7 | 6 | 4 | 1 | 7 / 20 / 9 / 1 / 0 |
| 2026-11-28 | 14 | 3 | 6 | 7 | 3 | 3 | 0 | 0 | 1 | 0 | 2 | 0 | 6 / 4 / 1 / 2 / 0 |
| 2026-11-29 | 15 | 7 | 7 | 9 | 7 | 4 | 2 | 2 | 1 | 0 | 0 | 1 | 1 / 4 / 7 / 2 / 2 |
| 2026-11-30 | 13 | 5 | 8 | 8 | 3 | 3 | 3 | 3 | 2 | 2 | 0 | 3 | 0 / 7 / 3 / 2 / 1 |
| 2026-12-01 | 13 | 4 | 5 | 6 | 6 | 4 | 2 | 2 | 3 | 2 | 0 | 0 | 0 / 4 / 5 / 2 / 1 |
| 2026-12-02 | 9 | 6 | 5 | 6 | 4 | 2 | 3 | 3 | 1 | 1 | 0 | 0 | 2 / 4 / 2 / 2 / 0 |
| 2026-12-03 | 4 | 2 | 2 | 3 | 1 | 0 | 2 | 2 | 1 | 0 | 0 | 0 | 1 / 1 / 2 / 0 / 0 |
| 2026-12-04 | 12 | 4 | 6 | 5 | 4 | 4 | 2 | 2 | 1 | 1 | 2 | 0 | 0 / 5 / 2 / 3 / 0 |
| 2026-12-05 | 16 | 7 | 8 | 10 | 10 | 7 | 6 | 6 | 4 | 2 | 0 | 1 | 1 / 8 / 6 / 0 / 1 |
| 2026-12-06 | 8 | 2 | 3 | 5 | 5 | 5 | 2 | 2 | 2 | 2 | 0 | 1 | 0 / 6 / 2 / 0 / 0 |
| 2026-12-07 | 5 | 3 | 2 | 2 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 0 | 0 / 1 / 4 / 0 / 0 |
| 2026-12-08 | 8 | 2 | 4 | 6 | 5 | 4 | 2 | 1 | 2 | 0 | 0 | 0 | 1 / 3 / 3 / 1 / 0 |
| 2026-12-09 | 3 | 0 | 2 | 3 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 1 | 0 / 1 / 2 / 0 / 0 |
| 2026-12-10 | 6 | 6 | 1 | 2 | 2 | 2 | 2 | 2 | 1 | 0 | 0 | 0 | 0 / 0 / 3 / 1 / 0 |
| 2026-12-11 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 / 1 / 0 / 1 |
| 2026-12-12 | 2 | 2 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 / 1 / 0 / 0 / 0 |
