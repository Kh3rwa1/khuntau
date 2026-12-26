# The people's bodies

`export.py` makes `public/models/man.json`, `woman.json`, `elder.json` (Gogo and the older women), `wear.json` (what a man can put on
in the wardrobe) and `public/art/people.webp` (skin, brows, eyes, hair, cloth). Nothing here runs in the game.

- Bodies, face shapes, skins, eyes, brows: MakeHuman data, released CC0. No MakeHuman or MPFB code is copied here.
- Bones and movements: the stock Quaternius models (CC0), kept in `design/people/`. The legs are made longer, the heads
  human-sized, and every clip is carried over (`retarget.py`), so all code that poses people still works.
- Clothes, sari, hair, beads: cut or draped on the finished body in `build.py`.

## Run it
Needs Python 3.13 with `bpy==5.3.1 numpy scipy pillow` (Blender as a module, 430 MB). In an empty work folder outside the repo:

1. `addon/`: unzip MPFB 2.0.18 from https://extensions.blender.org (only its `data/` is read)
2. `sys/`: unzip https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
3. `mkdir out`, then from that folder:

```
for k in man woman worker; do python <repo>/tools/people/export.py $k & done; wait
python <repo>/tools/people/export.py atlas
python <repo>/tools/people/build.py man      # a picture only: out/b-man.jpg
```

Faces and builds are the `OPT` table at the foot of `build.py`. Each part keeps the name `tint()` and the wardrobe look for
(Skin, Shirt, Pants, Belt, Gamchha, Hair, Face = the eyeballs, Sari, SariBorder, Pallu, Necklace, Bangles). Phones cache the
model files, so give a changed model a new file name if its vertex layout and the page must change together.

## Faces and woven cloth (26 Dec)
- `faces.py man|woman|worker` (one after another or together), then `faces.py join`: `public/models/faces.json`. The vertex order must match the people models, so run it again after every `export.py`.
- `build.py` `skirt()` makes the stepped saree and the dhoti. Each point carries its place on the cloth in metres (`Part.cl`, exported as `_CL`); the game's shader draws the panchi weave from it.
