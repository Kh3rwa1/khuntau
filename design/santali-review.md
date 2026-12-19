# Santali: what a speaker needs to fill

For Dulor, and for the Santali speaker he finds. No Santali has been written by Claude. Nothing here is machine-translated.

## How it works
- The sheet is `design/santali-strings.csv`. One row per line the game shows. Columns: where, English, Hindi, Santali.
- Fill the Santali column only. Leave a cell empty to keep English there.
- Then an engineer runs `node tools/santali-import.mjs`, the tests, and deploys.
- From that day the language button offers Santali (pause menu, and the language row on the home screen).
- Every screen switches: the tests prove it (`tests/santali-all.mjs` fills every row with a marker and finds no English left on home, album, wardrobe, pause menu, things to do, hens, farm, the ring and the results).
- Santali text is drawn in the Ol Chiki font the game already carries.

## Counts, by screen (19 Dec)
1002 lines, about 4,260 English words. 0 done.

| Screen | Lines | English words |
|---|---|---|
| Story: dialogue (Gogo, Majhi, elder) | 38 | 274 |
| Story: objectives | 6 | 25 |
| Ring, pause menu, How to play | 176 | 887 |
| Village and story (buttons, hints, festival days) | 226 | 974 |
| Rides (bicycle, motorcycle) | 10 | 32 |
| Yard play | 8 | 36 |
| Baha, Karam, Tusu stages | 22 | 37 |
| Travel: River and Hill villages, deliveries | 9 | 16 |
| Farm and market | 27 | 54 |
| House designs | 26 | 49 |
| Villagers | 8 | 30 |
| Weather and sky | 5 | 5 |
| Photo mode | 9 | 43 |
| Hens, orders, farm tools | 64 | 190 |
| Home screen | 36 | 159 |
| Ranks, levels, shirts, missions | 26 | 75 |
| Board and villages | 50 | 224 |
| Keep my progress, reminders | 16 | 115 |
| Friends: rooms, lobby, voice | 72 | 373 |
| Village Cup | 38 | 123 |
| Results and ring notices | 12 | 39 |
| Album | 18 | 99 |
| Village talk | 25 | 117 |
| Village talk: quick phrases | 7 | 25 |
| Wardrobe | 48 | 145 |
| Wardrobe: colour names | 11 | 13 |
| Share texts, cards, a few hints | 8 | 98 |
| The language's own name ("Santali") | 1 | 1 |

Suggested order, if time is short: story dialogue and objectives (44 lines), the home screen (36), the village and story lines (226), then the rest.
Recount at any time: `node tools/strings-audit.mjs --review` (writes `design/santali-review.counts.md`).

## Rules for the cells
- `#` is a number the game puts in. Keep every `#`, in any order the sentence needs.
- `{a}` is a name the game puts in. Keep it.
- `${...}` is code. Copy it exactly as it is (2 rows: a scolding line and the photo share text).
- Story dialogue: every line of one entry (for example all of `dialogue.wake.*`) must be filled, or that entry stays English.
- Rows named `ui.wardrobe` are wardrobe labels. "On" and "Off" appear twice (wardrobe and settings): one Santali word will serve both.

## What will still show English after the sheet is filled
These are drawn into pictures, not written on the page, and need an engineer before they can take Santali:
- The share pictures: the festival day card and the keepsake (album), the score card, the photo frame's tag line.
- The words drawn on the Village Cup pitch.
- 8 lines written straight into the code with their Hindi beside them (share texts, two ride hints). They are in the sheet; an engineer must route them.
- Players' own words (names, messages) are never translated, in any language.

## Questions for Dulor (yes/no or one line)
1. The language button needs the word for "Santali" in Santali (row `ui,Santali`). What should it say, in Ol Chiki?
2. In Santali, the five day names show in Latin letters beside their Ol Chiki ("Um Hilok" under ᱩᱢ ᱦᱤᱞᱚᱜ). Keep the Latin, or show Ol Chiki only?
3. Who will check the speaker's work before it goes live? (One name.)
4. Should Santali be offered as soon as part of the sheet is filled, or only when it is complete? (Today: as soon as one row is filled.)
5. Is Ol Chiki the only script you want for Santali, or should Latin-script Santali be possible too? (Today: Ol Chiki font, but the cell takes whatever is typed.)

## Housekeeping
- One sheet row is no longer used by the game: `ui.wardrobe, Keep 1 festival day to wear this (kept: #)`. Safe to delete.
- Four rows have a different Hindi in the sheet than in the game (TALK, On, Off, Paste white). The game's Hindi is what players see; the sheet's Hindi is only a guide for the speaker.
- All Hindi was written by Claude and is unreviewed. A Hindi reader should go through it once.
