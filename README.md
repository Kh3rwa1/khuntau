<p align="center">
  <a href="https://khuntau.dulalkisku0.workers.dev/"><img src="public/og.jpg" alt="Sohrai. A player waves a hide as a bull charges beside the khunt." width="800"></a>
</p>

<h1 align="center">Sohrai</h1>

<p align="center">
  A 3D game about the Santal harvest festival, made by Dulor (Tumdah).
</p>

<p align="center">
  <strong><a href="https://khuntau.dulalkisku0.workers.dev/">Play in your browser</a></strong> ·
  <a href="docs/PLAY.md">Player guide</a> ·
  <a href="docs/DEVELOPMENT.md">Developer guide</a> ·
  <a href="CHANGELOG.md">What's new</a>
</p>

<p align="center">
  <a href="https://github.com/Kh3rwa1/khuntau/actions/workflows/ci.yml"><img alt="Web tests and deployment" src="https://github.com/Kh3rwa1/khuntau/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/Kh3rwa1/khuntau/actions/workflows/apk.yml"><img alt="Android build" src="https://github.com/Kh3rwa1/khuntau/actions/workflows/apk.yml/badge.svg?branch=main"></a>
</p>

Wave the hide to draw a charge. Roll aside, then dash to the **khunt**, the wooden post, to grab a pitha while the bull is dizzy. Three pitha win the story round.

Choose **Quick round at the khunt** to try it straight away. On a new phone in portrait, tap **More** to find it. Choose **Play** to wake up at home and follow the five days of Sohrai, from painting the walls to fishing for the feast. Open **Pause → Things to do** for directions, village travel and festival games.

## Around the village

| [Make a home](docs/PLAY.md#home-and-farm) | [Travel and trade](docs/PLAY.md#visit-neighbouring-villages) | [Festival games](docs/PLAY.md#festival-games) |
| :---: | :---: | :---: |
| ![Previewing an indigo quilt on a rope bed](docs/images/house-bed.jpg) | ![Following the marker to the pottery stall beside the river](docs/images/route-river.jpg) | ![A three-tier paper tower decorated for Tusu](docs/images/gather-tusu.jpg) |
| Grow crops, sell the harvest and spend coins on quilts, rugs, garlands and tiles. | Carry pots and cloth between River and Hill villages. Meet friends on the way. | Follow the Baha flower trail, echo Karam drum patterns and decorate a Tusu tower. |

**Play together.** Create a room and share its four-character code. Explore the village, try the ring or enter the Village Cup for football and bicycle or motorcycle races.

**Play offline.** Let the game finish loading once while online. The browser caches solo play. Rooms, leaderboards and online backups need a connection. The [Android build](https://github.com/Kh3rwa1/khuntau/tree/apk-build) includes the game files and opens in landscape.

## Controls

| Action | Phone | Keyboard and mouse |
| --- | --- | --- |
| Walk and look | Drag left to move, right to look | WASD or arrows, drag to look |
| Zoom in the village | Pinch | Mouse wheel |
| Interact or jump | Action button or Jump | E or Space |
| Draw a charge, dodge, grab | Hide, Roll, Grab | Q, Space, E |
| Beat the drums | Tamak and Tumdak | F and J |
| Pause | Pause button | Esc or P |

## Run locally

Use Node.js 22 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:8787](http://localhost:8787). Wrangler runs the game and its Cloudflare Worker locally. For the browser-only version, run `npm run serve` and open [localhost:8791](http://localhost:8791).

See the [developer guide](docs/DEVELOPMENT.md) for the source map, local tests, asset updates and release workflows.

## Culture, language and credits

The story follows one village's account of Sohrai. See the [customs notes](design/customs-check.md) for the details Dulor reviewed. The optional festival challenges are original games inspired by regional celebrations. English and Hindi are available. Santali text in Ol Chiki is being added with speaker review. [Translation inventory](design/santali-strings.csv)

The game is called **Sohrai**. Its original name, **Khuntau**, remains in the repository, public URL and save keys so existing links and progress keep working.

[Credits and asset rights](README.txt) · [Sound sources](design/sound-sources.tsv) · [Privacy](https://khuntau.dulalkisku0.workers.dev/privacy) · [Report a bug](https://github.com/Kh3rwa1/khuntau/issues/new)
