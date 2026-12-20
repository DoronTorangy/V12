# @v12-engine/render

V12's own renderer on WebGPU, on Babylon Lite's low-level layer: the world's draws in WGSL, instanced, the sun's cascaded shadows, the picture's post-processing. `@v12-engine/client` draws with it; a tool that draws a world its own way can use it directly.

Part of [V12](https://github.com/DoronTorangy/V12), a game engine for real-time strategy. The quickest start is a whole project:

```sh
npm create @v12-engine my-game
```

Or add the package to a project of your own:

```sh
npm install @v12-engine/render
```

Docs: https://v12-docs.vercel.app

V12 is in alpha: APIs, file formats and saves can change between releases. Pin an exact version for anything you ship.

## Licence

Apache License 2.0 (`LICENSE`). A game or anything else that ships this package carries the text of its `NOTICE`, for example in the game's credits or a `NOTICE` file beside it.
