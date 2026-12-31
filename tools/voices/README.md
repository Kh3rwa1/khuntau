# The villagers' Santali voices

`lines.json` holds what they say and who says it: Dulor's own words or words Dulor corrected, and (with `src`) whole sentences that
Santali speakers wrote for two open collections: Tatoeba (tatoeba.org, CC BY 2.0) and IN22-Conv (AI4Bharat, CC BY 4.0). `sources.tsv`
gives the number and author of each; both are named in the game's Credits, as their licences ask. The voices are invented by
OmniVoice (https://github.com/k2-fsa/OmniVoice) from a short description ("male, elderly, low pitch"). No real person's
voice was copied, and none should be without that person's yes.

**Licence.** OmniVoice's code is Apache 2.0, its trained model is CC BY-NC: free for use without earning money. Sohrai is free,
has no ads and sells nothing. If that ever changes, these files (`public/audio/v-*.mp3`) must come out first, or be recorded by people.

**Never machine-translate a line.** A Santali speaker writes it, then it goes into `lines.json`. (Tried once more on 31 Dec with IndicTrans2,
the best open one: 'Have you eaten?' came out as nonsense.) To borrow a sentence, take it whole and add it to `sources.tsv`.

Dialogue pages are speeches: `SPEECH` in `public/voices.js` puts two to four of these lines together. A line used there must be recorded in
every voice that can say it (`tests/voices.mjs` checks).

`say` may hold sounds between square brackets: `[laughter]`, `[sigh]`, `[surprise-ah]`, `[surprise-wa]`, `[dissatisfaction-hnn]`.

Make them again, or add a line (8 to 20 seconds a clip, six at once, on 4 processor cores with nothing else running, no graphics card needed;
`DT=bfloat16` only if `grep amx_bf16 /proc/cpuinfo` finds something, else `DT=float32`: the wrong one is four times slower):

    python3 -m venv venv && venv/bin/pip install torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu
    venv/bin/pip install omnivoice onnx-asr onnxruntime soundfile
    # the recogniser that checks them: huggingface.co/OpenVoiceOS-Model-Exports/ai4bharat-indicconformer-sat-onnx -> asr_sat/
    DT=bfloat16 N=5 venv/bin/python tools/voices/make.py work refs     # five tries at each person's voice
    venv/bin/python tools/voices/hear.py work asr_sat refs             # what the machine heard, how high each voice is
    # choose one a person in work/refs.json: {"gogo":"gogo-4.wav", ...}; the chosen ones are kept in refs/ here
    DT=bfloat16 STEPS=20 N=2 venv/bin/python tools/voices/make.py work takes
    venv/bin/python tools/voices/hear.py work asr_sat takes            # writes takes-heard.json; add "no":1 to a take Dulor does not like
    venv/bin/python tools/voices/pack.py work                          # public/audio/v-*.mp3 and the table in public/voices.js

To add lines in the same voices, copy `refs/*` into `work/refs/` and `refs.json` into `work/`: then everybody sounds as before.
`pack.py` leaves a clip out when the recogniser hears more than about one letter in eight differently (a single letter is allowed in a short
word), and says so. `ROUGH=1 N=4 ... make.py work takes` then records only those again.

`page/` is Dulor's page (an artifact with a store, collection `answers`): it plays every clip, and has a box for each long line of Gogo and
the Majhi that nobody has written in Santali yet. `v-*.mp3`, `lines.json` (the table in voices.js) and `story.json` go beside it.
