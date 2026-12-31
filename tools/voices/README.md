# The villagers' Santali voices

`lines.json` holds what they say (Dulor's own words, or words Dulor corrected) and who says it. The voices are invented by
OmniVoice (https://github.com/k2-fsa/OmniVoice) from a short description ("male, elderly, low pitch"). No real person's
voice was copied, and none should be without that person's yes.

**Licence.** OmniVoice's code is Apache 2.0, its trained model is CC BY-NC: free for use without earning money. Sohrai is free,
has no ads and sells nothing. If that ever changes, these files (`public/audio/v-*.mp3`) must come out first, or be recorded by people.

**Never machine-translate a line.** A Santali speaker writes it, then it goes into `lines.json`.

Make them again, or add a line (about 8 seconds a clip on 4 processor cores, no graphics card needed):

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
`pack.py` leaves a clip out when the recogniser hears more than about one letter in eight differently, and says so.
