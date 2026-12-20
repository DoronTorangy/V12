# @v12-engine/assets

## 0.5.0

### Minor Changes

- 1e6ef7d: The packages are under the Apache License 2.0 from this version (they were MIT): free to use, change and ship, a game included, with credit. Anything that ships them carries the text of their `NOTICE` (section 4(d)), in a game's credits or a `NOTICE` file beside it. The files `npm create @v12-engine` writes into a new project are under MIT-0: the project's own code is its maker's, with no conditions. Versions published before stay under MIT. In the examples starter, a few abilities have names of their own (Hailstorm, Bulwark Aura, Tracking Wave, Gale Screen, Gloomling, …) in place of other games' names

## 0.4.0

### Patch Changes

- 4c706cf: Frozen means still (architecture plan F1, F2): what flies bobbing, a boat rocking, a look's `pose` time and a cast's windup go by the frame's time, not the wall clock, so `client.freeze` (the pause menu) holds them too. Babylon (`@babylonjs/core`, `gui`, `loaders`, `serializers`, `inspector`) is asked for as `~9.31.0` in place of `^9.31.0`, peers included, and in the project `npm create @v12-engine` makes: the client reaches into Babylon's internals, so a minor version of Babylon is taken on purpose, not by an install.

## 0.3.0

No changes in this release.

## 0.2.0

### Summary

0.2.0 is a breaking release of all five packages, versioned together. The big changes, in plain words:

- **The vocabulary pass.** Names across the engine, the client and the editor were made consistent, as a clean break with no old names kept: `GameView` is grouped (`world`, `units`, `hud`, ...), a unit's drawn shapes are `shapes`, the HUD's pieces are widgets, and `@v12-engine/client/parts` is `@v12-engine/client/render`. The repository's `scripts/codemods/` rewrite a game's code.
- **`createGame`.** A game is one root object: `createGame({ id, name, ... })` registers its units, abilities, missions, maps and view, and every host (`testWorld`, `startServer`, `launch`, `startApp`, `openEditor`) takes it. `defineGame` is gone.
- **Ability primitives.** Escape hatches for abilities a game writes itself: running and landing effects as the engine does, a hook where any effect reaches a target, amounts given as code, aiming a game can add to, missiles, zones, channels and holds.
- **Water and waterfalls.** Waves rolling in to the shore, ripples down rivers, and waterfalls found wherever water spills to a lower level (or placed by hand).
- **Talking portraits.** The HUD's portrait box shows the unit's own model playing its idle, and the speaker talks there while a line is said.
- **TAA.** Temporal anti-aliasing is the default edge smoothing of the medium and high presets, without smearing as the camera pans.
- **Electron desktop shell.** `npm create @v12-engine -- --desktop` makes the game a desktop app too, full screen, with an Exit button on its start menu.
- **The docs rewritten.** The guides are reorganised into folders by topic (start, interface, scenes, cinematics, look and world, ...), and every public name has a doc comment.

Also: the camera's API, scene transitions and warm-up, one sound mixer for the app, photo mode, formation ghosts, cheaper shadows, lazy maps, and the attack-type damage table removed. The art in this package is unchanged; it moves to 0.2.0 with the other four.

## 0.1.1

No changes in this release.

## 0.1.0

### Minor Changes

- 84ccade: A new package of art a game may take, in groups (characters, buildings, nature, sounds, music, ground): every file CC0 and credited in its group's `CREDITS.md`; a manifest of what each file is (a model's animations, parts and size, a picture's size, a sound's takes) and an index that names each file in code, typed
- b5ade86: The editor makes the lighter levels of a shared model (the project's own under `public`, or `@v12-engine/assets`'s), into the project's own `public/models` beside where it is served, which `models/levels.json` then says: `EditorClient.makeModelLevels` and `removeModelLevels` for any model but one the map brings, `Assets.reloadSharedLevels`, `POST`/`DELETE levels?path=…` of the dev server with no folder (and `levels` requests reach it now, which they did not). `writeLevels` of `@v12-engine/assets/scripts/lod.mjs` takes `as`, the path the levels are named by and written beside. A unit selected on the map says its model's triangles, meshes, bones and levels under its name, with **Look into it** and **Make levels**; `EditorClient.modelOfType` and `inspectModelOf({ type, look })` for a type drawn in kinds

### Patch Changes

- ca0c577: The conventions a file of the package follows (licences, names, a model's unit, feet and facing, textures, sounds) in its README; in the repository, `npm run add -w @v12-engine/assets` takes a file into a group, checked and credited
- dfccdd3: The trees (the Stylized Trees pack) stand on their origin: each was where it stood in the pack's scene, up to ten cells away, and was drawn, picked and culled that far from its tree. `scripts/center.mjs` puts any model on its origin, and `fbx.mjs` does it as it converts
