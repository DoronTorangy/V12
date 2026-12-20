---
layout: home
title: V12 Engine, a real-time strategy game engine for the web
titleTemplate: false

hero:
  name: V12 Engine
  text: The real-time strategy game engine for the web
  tagline: Drawn by its own WebGPU renderer. Armies, heroes, fog of war, a map editor and multiplayer, in TypeScript. You write the rules and the look; V12 runs the rest, in the browser, on a server and in your tests.
  image:
    src: /logo.svg
    alt: V12 Engine
  actions:
    - theme: brand
      text: Get started
      link: /start/quick-start
    - theme: alt
      text: ▶ Browse the examples
      link: /examples/
      target: _blank
    - theme: alt
      text: Open the map editor
      link: /examples/?editor
      target: _blank

features:
  - title: Its own WebGPU renderer
    details: Every frame drawn by V12's own renderer, on WebGPU. Models, shadows, clustered lights, water, sky and post-processing, and a kit for drawing shapes and shaders of your own.
    link: /concepts/architecture
    linkText: How it fits together
  - title: A simulation you can trust
    details: 30 ticks a second, seeded and deterministic. Runs off the drawing thread, on a server in Node, and in a test with no page at all (testWorld).
    link: /testing
    linkText: Testing a game
  - title: Units, orders and pathfinding
    details: Selection, control groups, formations, patrol and hold. Recast navigation with crowds, flying units, high ground and fog of war.
    link: /movement
    linkText: Movement
  - title: Abilities as data
    details: Units, abilities, buffs, items and upgrades declared as data. Missiles, areas, dashes, summons, charges and channels, with hooks, events and timers for the rest.
    link: /abilities/
    linkText: Abilities
  - title: Effects and destruction
    details: 39 ready-made effects, GPU particles, your own WGSL or GLSL shaders. Buildings and trees split into pieces that break apart and fall.
    link: /fx/
    linkText: Effects
  - title: A living world
    details: Terrain, cliffs, rivers and waterfalls, grass and foliage that move in the wind and part for a walker, weather, and a day that turns to a night lit by torches.
    link: /world/lighting
    linkText: Lighting and weather
  - title: A map editor in the browser
    details: Sculpt and paint the ground, place units and scenery, name regions for your rules, play the map on the spot. Maps save as files in your repository, and the editor takes your own panels and tools.
    link: /editor/
    linkText: The editor
  - title: Multiplayer
    details: An authoritative server tells each player only what their side may see. Lobby, reconnection and computer players included.
    link: /multiplayer
    linkText: Multiplayer
  - title: Interface and story
    details: HUD, minimap, rebindable keys, saves and settings out of the box. Cinematics, dialogue, missions and languages, and an interface of your own in Solid or plain HTML.
    link: /ui/
    linkText: Interfaces
---

<div class="home-shots">
  <a href="/examples/?nature-lake" target="_blank"><img src="/home/nature-lake.jpg" alt="A lake and a waterfall, with its controls" loading="lazy"><span>A lake and a waterfall</span></a>
  <a href="/examples/?nature-forest" target="_blank"><img src="/home/nature-forest.jpg" alt="A forest glade in the wind" loading="lazy"><span>A forest in the wind</span></a>
  <a href="/examples/?destruction-meteor" target="_blank"><img src="/home/destruction-meteor.jpg" alt="A village a meteor is about to hit" loading="lazy"><span>Meteor on a village</span></a>
</div>

::: warning Alpha
V12 is in alpha and under active development. APIs, file formats and saves can change between releases, `@public` names included, and every change is listed in the packages' changelogs. Pin an exact version for anything you ship.
:::

## A game in ten lines

```ts
import { startApp } from '@v12-engine/client/app'
import { createGame, createMap } from '@v12-engine/engine'
import '@v12-engine/client/styles.css'

const game = createGame({ id: 'duel', name: 'Duel', victory: null })
game.unit({ id: 'knight', name: 'Knight', kind: 'unit', radius: 0.5, sight: 12, stats: { health: 400, moveSpeed: 4 } })
game.maps({ field: createMap({ name: 'Field', width: 32, depth: 32, game: 'duel' }) })
game.onStart((world) => [1, 2].forEach((owner) => world.spawn('knight', { at: { x: 8 + owner * 8, z: 16 }, owner })))
game.view({ units: { looks: { knight: { height: 1.6, shapes: [{ shape: 'box', size: [0.7, 1.4, 0.7], offset: [0, 0.7, 0], color: 'team' }] } } } })
startApp({ target: '#game', game })
```

A start screen, a field, two knights, fog, selection, orders, a HUD and a minimap. The same `game` runs on a server (`startServer({ game })`) and in tests (`testWorld(game)`).

## Start a project

```sh
npm create @v12-engine my-game
```

Pick a starter: an empty game, a melee RTS with workers and a computer player, a three-mission campaign, or the <a href="/examples/" target="_blank">examples</a>, 142 small scenes that each show one thing the engine does, ready to read and copy. Then the [Quick start](/start/quick-start).
