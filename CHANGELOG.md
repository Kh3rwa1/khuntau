# Sohrai changes

[Play](https://khuntau.dulalkisku0.workers.dev/) · [Player guide](docs/PLAY.md) · [Web builds](https://github.com/Kh3rwa1/khuntau/actions/workflows/ci.yml) · [Android builds](https://github.com/Kh3rwa1/khuntau/actions/workflows/apk.yml)

This history follows the gameplay phases. Android package numbers and web cache versions are tracked separately.

## Unreleased

- Former supper guests choose return outings, remember places they have shared and beckon to the player. A delivery or sudden rain can delay their arrival.
- Fallen practice pots now deflect the football. A hard kick can break a pot into pieces that the player can mend. Bike dismounts check the path past fences before landing.
- Phone startup reuses the first character texture and batches shader preparation. The optional device report separates time to the first game frame from time to the first win and records whether the tester needed help.

- Named neighbours can remember a return pass, ask to come for supper and tell a friend. Share a meal at home to start a daily produce order and grow a stall at the market.
- Football rebounds from bamboo posts, bikes and the cart. A strong shot knocks courtyard pots over. Neighbours return the ball differently and keep working when their hands are full.
- Optional phone playtests can record feedback on controls, neighbours and village details. A local summary keeps frame spikes and incomplete sessions visible.

- Neighbours nod to passing walkers, take turns speaking and sometimes fetch water together. Carriers keep their hands on baskets and pots during greetings.
- Gogo watches the cousins play. The Majhi notices passers-by and dancers acknowledge one another between songs.
- River and Hill shopkeepers check their wares, greet customers and respond to completed trades. Hosts turn from their displays to visitors and acknowledge finished crafts.

- Riders now land beside a bike after a hard crash. The motorcycle lights the road at night and its rear light brightens under braking.
- Villagers make room for the bullock cart. Pen rails and loads on the ground at Lakeside block wheels. Lift a load to clear the path.
- The camera checks the whole line of sight past village walls, roofs and cloth racks. Distant parked oxen skip animation work on low graphics.
- The optional device report adds time to a first story step or pitha and one local feedback question. The numbers page shows the last seven complete days.

- A slow first view of a friend’s house can resume on the same connection. Closing the house or disconnecting still ends the visit.
- A motorcycle can knock over a parked bicycle. Hard crashes can throw you off, and either bike can be picked up by mounting it again.
- Cows and bulls now hit the centre post head first in solo and online rounds. The post also blocks a feint or a turn.
- The bullock cart checks both wheels and both oxen for obstacles. It picks up speed on the road and can be parked and remounted in River and Hill villages.

- The loading screen uses the Day 1 painting. Budget phones keep it behind the initial menu and lobby so Friends stays responsive. Play can open the ring while village assets download. A missing villager model no longer strands a waiting player.
- Phones draw fewer trees outside the camera view and prepare villagers’ animations as needed. Nearby villagers move more smoothly. Soft shadows follow the daylight and stay on the ground when you jump.
- In the ring, the player leans into turns, glances at a charging animal and reaches for the pitha. Reduced motion keeps the original clips.
- The village journal checks nearby discoveries as you move, even if the frame rate drops. Friends get your new location as soon as you step outside or change villages.
- Follow four seasons in the **Village calendar**. Watch the fields change, sow faster crops, follow your neighbours’ changing routines and earn festival ribbons for your farm. Choose **Auto** for seasonal weather.
- Return to Mina, Dumni and Gogo on later days. The repaired stall and Gogo’s sketchbook show the animal you chose.
- Save building progress and eight shared game photos in an invite-only village. Regular rooms remain temporary.
- Start fetching the two essential models while the page loads, avoid unused reflections on low settings and blend changes in pace and mood.
- Read frame spikes on a phone with `?bench`. The numbers page separates fresh-card sharing from taps and cancellations and compares complete next-day cohorts.

- Follow Mina home in **After the Rain**, help Gogo, rescue a calf and choose how to rebuild. The family journal remembers one of four endings.
- Use **Together** in a shared village for house visits, shared rice, gifts, motorcycle rides, fishing, two building projects, dancing and a room photo album.
- Start drawing after the two essential models load. The worker model loads after Play, village collision checks allocate less memory and the frame meter reports the 95th percentile.

## Profile recovery and village goals

- Keep home text readable against bright scenery. Let village scenery load in small steps even when frames are slow.
- Keep the better score when restoring progress, including after a delayed backup. Make pause controls easier to tap and separate the full-screen controls from the scrolling home card.
- See shared goals in the village, follow tasks directly from Today and get a reminder on your next visit. Recent room counts require proof of a prior visit.
- Choose a braid or swept hair. The sari follows the pedals and returns to its walking shape when you park.
- Prepare share cards, photo captions, ride tips and Village Cup labels for speaker-supplied translations.

## Falls and collisions

A glancing horn now throws you sideways. Your arms and legs scramble in midair, your knees bend on landing, and nearby spectators hop back in a wave. Roll into the post at an angle and you can glance off it.

A running jump lands with a crouch. Brush a wall on a bike and the wheels turn along it. Hit it squarely at speed and the rider bounces back into the saddle. Pots tip away from the ball, footballers bump shoulders and riders wobble over ruts in both races.

## Village life, navigation and physics

Villagers run errands, greet you and take shelter from rain. Explore the rebuilt River and Hill villages through **Pause → Things to do**. Use the same menu for directions to local activities. The ring has clearer charge warnings and landing reactions. Bikes bounce on impact, with a stronger reaction at speed.

Travel, festival and decorating code loads after the home village is ready. The renderer skips hidden home scenery while you are indoors or in another village.

## Phase 10 · Festival games

[PR #16](https://github.com/Kh3rwa1/khuntau/pull/16) adds a Baha flower trail, a Karam rhythm game and a Tusu paper tower. Collect a stamp and five coins on each first completion. Save a tower design, revisit it and replay any activity independently of the five-day Sohrai story.

## Phase 9 · Connected villages

[PR #15](https://github.com/Kh3rwa1/khuntau/pull/15) connects home, River village and Hill village. Carry pottery and cloth on two daily delivery routes worth six coins each. Friends can travel independently and meet again in the same village.

## Phase 8 · House customization

[PR #14](https://github.com/Kh3rwa1/khuntau/pull/14) adds twelve choices across bedding, rugs, walls and floors. Preview items in the room, buy designs with farm coins and switch between owned designs for free.

## Earlier gameplay

| Phase | Changes |
| --- | --- |
| [7 · Farming](https://github.com/Kh3rwa1/khuntau/pull/11) | Grow paddy, maize and pumpkin. Trade produce for coins, seeds and plots. |
| [6 · Weather](https://github.com/Kh3rwa1/khuntau/pull/9) | Rain, thunderstorms, sunset and moonlight change the village sky. |
| [5 · Village Cup](https://github.com/Kh3rwa1/khuntau/pull/8) | Play football or race bicycles and motorcycles solo or with friends. |
| [4 · Shared rides](https://github.com/Kh3rwa1/khuntau/pull/7) | See friends riding and complete a shared 25-metre ride. |
| [3 · Vehicles](https://github.com/Kh3rwa1/khuntau/pull/6) | Ride and park bicycles and motorcycles. |
| [2 · Village play](https://github.com/Kh3rwa1/khuntau/pull/5) | Bowl at pots, pump water, feed a goat and dance. |
| [1 · Ring physics](https://github.com/Kh3rwa1/khuntau/pull/3) | Joint movement, [dynamic tosses and landing reactions](https://github.com/Kh3rwa1/khuntau/pull/4). |

## Platform changes

- [Landscape support](https://github.com/Kh3rwa1/khuntau/pull/10) and [release fixes](https://github.com/Kh3rwa1/khuntau/pull/12) cover Android orientation, browser rotation and portrait fallback.
- [Village Cup test shutdown](https://github.com/Kh3rwa1/khuntau/pull/13) closes the online test after its checks complete.
