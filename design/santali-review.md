# Santali: what a speaker needs to fill

For Dulor, and for the Santali speaker he finds. No Santali has been written by Claude. Nothing here is machine-translated.

## How it works
- The sheet is `design/santali-strings.csv`. One row per line the game shows. Columns: where, English, Hindi, Santali.
- Fill the Santali column only. Leave a cell empty to keep English there.
- Then an engineer runs `node tools/santali-import.mjs`, the tests, and deploys.
- From that day the language button offers Santali (pause menu, and the language row on the home screen).
- Every screen switches: the tests prove it (`tests/santali-all.mjs` fills every row with a marker and finds no English left on home, album, wardrobe, pause menu, things to do, hens, farm, the ring and the results).
- Santali text is drawn in the Ol Chiki font the game already carries.

## Current inventory

See the [counts by screen](santali-review.counts.md). The counts combine repeated UI text. Review the translation in each context before importing the sheet.

## Rules for the cells
- `#` is a number the game puts in. Keep every `#`, in any order the sentence needs.
- `{a}` is a name the game puts in. Keep it.
- Keep every placeholder such as `{a}`, `{b}`, `{c}` and `{d}` exactly once. They can move within a line. The game inserts names, numbers and links after it selects a translation.
- Story dialogue: every line of one entry (for example all of `dialogue.wake.*`) must be filled, or that entry stays English.
- Rows named `ui.wardrobe` are wardrobe labels. "On" and "Off" appear twice (wardrobe and settings): one Santali word will serve both.

## Review before release

- Check the day and completion cards, ring stamps, album, score card, photo caption, Village Cup pitch and ride hints on a phone. The card formatter can reorder slots while keeping names and links intact.
- Player names and chat messages stay as written. Verify proper nouns and untranslated text with a speaker. Hindi also needs review.
- Synthetic marker tests check the wiring only. No Santali translations were supplied for this update.

## Questions for Dulor (yes/no or one line)
1. The language button needs the word for "Santali" in Santali (row `ui,Santali`). What should it say, in Ol Chiki?
2. In Santali, the five day names show in Latin letters beside their Ol Chiki ("Um Hilok" under ᱩᱢ ᱦᱤᱞᱚᱜ). Keep the Latin, or show Ol Chiki only?
3. Who will check the speaker's work before it goes live? (One name.)
4. Should Santali be offered as soon as part of the sheet is filled, or only when it is complete? (Today: as soon as one row is filled.)
5. Is Ol Chiki the only script you want for Santali, or should Latin-script Santali be possible too? (Today: Ol Chiki font, but the cell takes whatever is typed.)
