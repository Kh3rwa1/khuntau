# Sohrai recording packs

The shipped catalogue of recordings is empty. Existing instruments, effects and subtitles work offline. No microphone or remote voice service is used for this feature.

Before adding any clip, obtain permission for public game distribution on web and Android, including offline copies. Ask a community reviewer to check the performance, pronunciation, speaker, meaning and scene. Record the scope, credit, approval date, reviewer and any withdrawal process privately. Verify the actual file against that record. Keep consent documents, private identities and contact details out of Git.

Place approved, trimmed, level-matched mono MP3s under public/audio with lower-case names. Add each path to the service worker and one entry per cue in public/recordings.js. Every entry needs file, cue, credit, permission and review. The last two fields are references to the approval records. The game checks for these fields. A human must verify the approvals.

- For a single drum stroke use dhamsa, madalHi or madalLo. Trim any leading silence to preserve rhythm.
- For a line use voice.wakeFest.0 or another dialogue key and zero-based line index from T_EN in public/story.js. Include language set to sat and speakerConsent set to true. Review again if a line changes.

Check credits in Pause, enable a group, and test the cue, mute, skipping dialogue, slow loading and offline play. Regenerate files.json and the service worker version before shipping. When withdrawing a recording, remove the catalogue entry, public file and cache entry and refresh those versions. Already downloaded or redistributed copies may remain.

## The invented Santali voices (31 Dec 2026)

This page is about recordings of real people. The villagers' everyday Santali is a separate thing: invented voices made with OmniVoice from words Dulor wrote or corrected (`public/voices.js`, `tools/voices/README.md`). No real voice is copied, so there is no speaker's permission to record; the model's licence is non-commercial. A real recording of a story line, once it is in `public/recordings.js`, is played instead of the invented voice.
