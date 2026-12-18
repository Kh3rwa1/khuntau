# Khuntau

Free 3D browser game about the Santal Sohrai bull-post ritual. Live: https://khuntau.dulalkisku0.workers.dev

Open this folder in Claude Code (`claude`); `CLAUDE.md` has everything it needs.
Quick start: `npm install`, then `npx wrangler dev` to play locally or `npx wrangler deploy` to publish.

## Village free play

Walk up to an activity and tap its action button or press **E**.

- At the akhra, stand on a red mark behind the ball. Step sideways to aim, then **BOWL**. Walk up to a fallen pot to **LIFT** it. After all three fall, the next throw starts a fresh round.
- Approach the dancers and choose **DANCE**. Move to leave the dance.
- At the hand pump, choose **PUMP** to fill the bucket and **SPLASH** to empty it.
- **PET** a goat, or **CUT** grass before approaching it and choose **FEED**. The goat follows for a short walk.

Festival actions take priority. Free play resets when you leave the village and does not change your festival day. Friends already in the village can see throws, lifted pots, the pump and the dancers' response. Animals wander independently on each device.

With the static test server running, use `node tests/courtyard.mjs` for the phone layout or `DESKTOP=1 node tests/courtyard.mjs` for keyboard controls. With a local Worker running, use `node tests/shared.mjs` to check the two-player sequence.

## Customize your house

After the first drink in the story, open **Pause → My house** to follow the marker home. Choose **ENTER** at the door, then **Decorate**. Pick a quilt, rug, wall decoration or floor finish to preview it in the room. Each has a fixed place.

The Sunrise quilt is free. Sell crops at the market to earn coins for the other designs (5–24 coins). **Buy and use** saves the change immediately. Switch between owned items and the original look for free with **Use**. Closing with ×, Escape or Android Back discards any unconfirmed preview. Your room is personal to your save.

Run `node tests/house.mjs` for prices and save validation. With `npm run serve` running, use `node tests/house-ui.mjs` for the phone playthrough or prefix it with `HI=1` for Hindi.

## Phone orientation

The Android app opens in landscape and supports either side up. Installed web apps request landscape. A phone browser asks for fullscreen and landscape on the first play or room tap. If the browser blocks the request, turn the phone sideways or keep playing in portrait.

With the static test server running, `node tests/landscape.mjs` checks the launch requests, resize and portrait fallback. Set `LANDSCAPE=1` to run `tests/impacts.mjs`, `tests/courtyard.mjs`, `tests/rides.mjs`, `tests/sports-ui.mjs` and the Worker-backed `tests/shared.mjs` at 780 × 390.
