# Axes in the dark (the night forest)

Dulor, 1 Jan 2027: something bigger, like an anime. Outside the village, in the jungle, is Jaher Than. Outsiders come at night
and steal its trees; we save it and fight them, with blood. They have a base in the jungle and catch our villagers; we free
them. 'Triple A style'.

Open it with `https://khuntau.dulalkisku0.workers.dev/?jaher` and tap PLAY. Nothing in the game leads to it until Dulor has
played it and said yes. In a browser only: in the Android app the link opens the ordinary game and the files are not packed
(Play allows no hidden features; see the 1.5.2 row in CLAUDE.md for what must change together to let it in).

## The story

1. **Axes in the dark.** Night. The Majhi wakes you with a lantern and gives you a staff. Thieves are cutting the five oldest
   sal trees. Hold the grove through four waves. Every tree that falls stays fallen in the story.
2. **The lamps on the trail.** While you fought they took three people. Follow the headlamps, get past the guards from behind
   or through them, and untie all three.
3. **The Contractor.** He runs at you with a chainsaw, like the bull. Make him run into a tree: the saw sticks, and that is
   your moment.
4. **Morning.** The village stands together. For a tree that fell, a new one is planted.

It is true to life: in Muturkham, Jharkhand, village women led by Jamuna Tudu have kept timber thieves out of their sal forest
since 1998, at first with sticks. Their name and face are **not** in the game; ask them first if they ever should be.

## What was decided, and why

| Asked for | What was built | Why |
|---|---|---|
| The enemies are the Diku | They are timber thieves, and their boss is the Contractor. Same skins as the villagers, no mark of a people or a faith, and never the village's own gamchha | Diku is a live political word for living people. A game where you kill people for who they are would hurt Santals first, and Google Play removes games for it. A thief is fought for what they do |
| Blood | Drawn red ink: splashes, stains on the ground, a black and red picture when the last one falls. A switch on the pause card (off = leaves). In the Android app it starts **off** | The app's age rating was given without blood. Dulor must answer Play's rating questions again before it may be on there |
| Triple A | An anime look: flat shading, ink outlines, moonlight, slow motion, film shots | A phone browser cannot be a 100-million-dollar game. A strong style is what it can be |
| Jaher Than | Five old sal trees in a clearing. Nothing sacred is drawn or explained | Only Santal people can say what may be shown |
| Our people speak | Only the Santali sentences that are already in `voices.js`. Everything else is English or Hindi text | Nothing is ever translated by a machine |

## Questions only Dulor can answer

1. Is a fight, with blood, inside Jaher Than all right at all? If not, the fight moves to the forest edge in front of it.
2. What does a real Jaher Than look like, and what may a game show of it? A photo helps.
3. How is Jaher Than written in Ol Chiki?
4. Who would really go out at night: one person, or the whole village?
5. The Santali lines for this story (the Majhi's call, the captives, the morning) need a speaker.

## How it is made

`public/jaher.js` (story, camera, screens), `public/jaher-fight.js` (people, fighting, effects), `public/jaher-world.js`
(forest, camp, light). Fetched only when it is opened. The village is not drawn meanwhile; the player's own body is borrowed and
given back. Saved in `khuntau-meta` as `jaher`. Numbers to tune: `KINDS`, `BOSS` and `LIVES` in jaher-fight.js, the waves in
`CH` in jaher.js. Every fall makes the next try a little slower (`S.ease`).

## The picture on a phone (2 Jan)
A dotted picture is worse than a slow one: Dulor said so at once. So a phone that cannot keep up loses plants first (`LESS` in jaher.js), then a few dots, and never goes under the
second number in `NIGHT` (index.html). Anything new drawn in the forest: no hard cut-out edges, no outline made from another shape than the thing itself (`hull` in jaher-fight.js), and
look at it at the phone's real density (`deviceScaleFactor: 2.8125`), not at 1: at 1 none of these faults showed in any test picture.

`tests/jaher.mjs` has a robot (`tests/jaher-robot.mjs`) that plays every chapter. Measured with it, three runs each: a good
player is hit 0 or 1 times in chapters 1 and 2; the Contractor beats a weak one in about half of the first tries.
Chapters 1 and 2 last a little over a minute each for a robot that never looks around, the Contractor 30 to 50 seconds.
