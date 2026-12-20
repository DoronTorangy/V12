# The Long Road, as a desktop app

The campaign starter (`npm create @v12-engine -- --starter campaign`) in an Electron shell: three missions on the long road home, a hero carried from one to the next, played in a window of its own with no network. It starts over the whole screen, with the Dock and the menu bar hidden on macOS and Esc the game's; the Windowed setting gives it a window, whose size is kept. What a player saves and sets is files in the app's own folder of the system; closing the window saves the game being played; what goes wrong is a line of an error log.

| To                                          | Run                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Play it in a browser, while developing      | `npm run dev`, and open `http://localhost:3100`                                               |
| Play it as an app, while developing         | `npm run app` (Electron is fetched the first time)                                            |
| Make the app to hand out, on this system    | `npm run package`, into `out/` (`-- --zip` zips it too)                                       |
| Open that app, ask it, and press its Exit   | `node measure/packaged-check.mjs` (`--play`: a mission, then closed: the autosave looked for) |
| Read its full screen back, on macOS         | `npx electron measure/fullscreen-probe.mjs` (about 40 s, and it quits)                        |
| Make it for macOS and Windows, as a release | push a tag `desktop-v1.2.3`: `.github/workflows/desktop-release.yml`                          |
| Test the rules and the shell's parts        | `npm test`                                                                                    |
| Check the types                             | `npm run typecheck`                                                                           |

## What is where

Every file but these is what the create package makes of the campaign starter with `--desktop`, made again by `npm run install-test -- --write apps/desktop` (its tests fail when one drifts):

- `tests/desktop.test.ts`: the campaign in a pretend shell
- `measure/`: the app opened for real on a Mac, by its own process: `packaged-check.mjs` asks the packaged app through the browser's debug port, `fullscreen-probe.mjs` reads back the presentation options as the game goes in and out of full screen (the plan's FS3 checks). macOS refuses an agent real keys and a moved pointer: Esc is posted inside the app, and whether the Dock stays away from a real pointer at the edge is for a hand to try

From the layer, then, and not to be changed here: `electron/` (the main process: `config.mjs`, the app's name, identifier and updater's address; `app.mjs`, the window and what the page may ask; `preload.cjs`, the bridge; `files.mjs`, `serve.mjs`, `updates.mjs`; `presentation.m`, the addon; `dev.mjs` and `package.mjs`, the scripts), `src/shell.ts` (everything the page asks of the shell, and what each is in a browser), `src/desktop.ts` (`desktopView`: the view with Windowed as a setting and the folders and Quit on the pause menu; `desktop()`: the stores and the game being played for `startApp`, what the start menu's Exit asks, updates offered in a toast), and `tests/shell.test.ts`, `tests/main.test.ts`.

Saves are in `~/Library/Application Support/com.example.desktop` on macOS. How it all works, the updater's address among it: [docs/scenes/desktop.md](../../docs/scenes/desktop.md).
