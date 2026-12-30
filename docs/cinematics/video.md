# Make a video of a cinematic

Any cinematic can be written to an MP4 file, picture by picture, with its sound: for a trailer, a store page, or to play where the game is not. It is not a recording of the screen. The game's time goes on by one picture at a time, however long each takes to draw, so the video never stutters.

## Quick start

```sh
npm install -D playwright
npx v12 film '/?intro' --out intro.mp4
```

The page is opened in Chrome, out of sight, and the film it plays by itself ([`cinematicScene`](/cinematics/missions)) is written from its first frame to its end: 1920×1080, 60 pictures a second.

## Common tasks

### Film a cinematic of a mission

```sh
npx v12 film 'http://localhost:5173/?play&map=ford' ford.betrayal --out betrayal.mp4
```

The game is opened at that page, what it opens with is skipped, and the cinematic named is played in it. A page can be a whole address, or one of your project (`/?play&map=ford`), whose dev server is started for it.

### Choose the size, the rate and the part

```sh
npx v12 film '/?intro' --size 3840x2160 --fps 30 --from 40 --until 80 --out part.mp4
```

| Flag             | What it does                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `--out`          | The file. `<cinematic>.mp4` when left out.                                                                        |
| `--size`         | Pixels across and down: `1920x1080`.                                                                              |
| `--fps`          | Pictures a second: `60`.                                                                                          |
| `--from --until` | Only these seconds of it. What comes before is played, and not kept.                                              |
| `--quality`      | `best`, `high` or `small`; or the encoder's quantizer (`18`, less is finer); or megabits a second (`60M`). `high` |
| `--param`        | What the cinematic is handed, as `name=value`. As often as you like.                                              |
| `--no-captions`  | Without the lines said on the screen.                                                                             |
| `--no-sound`     | Without sound.                                                                                                    |
| `--limit`        | The most minutes, for a cinematic that never ends: `15`.                                                          |
| `--show`         | The browser in a window.                                                                                          |
| `--browser`      | `chrome`, `msedge`, or `chromium` for playwright's own.                                                           |

### Film from code

```ts no-check
const film = await client.cinematics.record('intro', {
	width: 1920,
	height: 1080,
	fps: 60,
	onProgress: ({ seconds, of }) => console.log(seconds, of)
})
link.href = URL.createObjectURL(film)
```

`record` keeps the file in memory. `recordTo(cinematic, sink, options)` hands it over in pieces as it is made, for a long one:

```ts no-check
await client.cinematics.recordTo('intro', { write: (bytes, at) => stream.write({ type: 'write', position: at, data: bytes }) })
```

In the editor, the film button of the Cinematic panel does the same with the cinematic that is open.

### Say where the film begins

A script that gets ready first (loads its people, shows its places once) says so, and says when it is done. The screen is black in between, and a loading screen that is up stays up, so nobody sees the bare map before the film:

```ts no-check
async function intro(cut) {
	cut.prepares()
	await getReady(cut)
	cut.begins(90) // the black is taken off; the video starts here, and lasts 90 seconds
	await cut.shot(/* … */)
}
```

## What is in the video

- The picture of the game, its letterbox, fades and flashes.
- What lies over it on the page: lines of dialog, title cards, what a script mounts with `cut.ui`.
- Everything heard, as the player's volumes have it: effects, voices, music, ambience.

The HUD, the hint that Esc skips and the pointer are not.

## Good to know

- It needs WebGPU and WebCodecs: Chrome or Edge, on `https` or `localhost`. The sound is AAC, and Opus in a browser that makes no AAC (playwright's own Chromium), which some players do not open.
- What lies over the picture is drawn apart from it: `backdrop-filter` and a `mix-blend-mode` against the game show nothing of the game.
- The sound of a [video clip](/cinematics/timeline) is not in the film. Its picture is.
- A game whose world runs in a worker or on a server goes on by the clock there. Play the cinematic held (`hold: true`), or film the game with its world in the page.
- Code that reads `new Date()` sees the clock on the wall. `performance.now()`, `Date.now()`, timeouts, `requestAnimationFrame` and CSS animations follow the film.
- `high` gives rain and fog the bits they need: count on some 350 MB a minute for a storm at 1080p60. `--quality small` is for sending about.
