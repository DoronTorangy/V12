// What the app is called and where it keeps its things: yours to settle before it is handed out. The identifier names
// the app's folder of the system (`~/Library/Application Support/<identifier>`, `%APPDATA%\<identifier>`): changing it
// after a release leaves the players' saves in the old one. The version is the project's `package.json`'s.

/** The app's name, on its window, its menu and its bundle */
export const NAME = 'The Warden of the Lowmarch'

/** The app's identifier: its bundle's on macOS, and its data folder's name everywhere */
export const IDENTIFIER = 'com.example.my-game'

/**
 * Where its releases are, for the updater (`updates.mjs`): a folder of static files by system and processor, as
 * Electron's docs lay it out (`<address>/darwin/arm64/RELEASES.json`, `<address>/win32/x64/RELEASES`). A placeholder,
 * which asks nothing: a host under `.invalid` is never asked. `docs/scenes/desktop.md`, Updates, says what goes here
 */
export const UPDATES = 'https://updates.invalid/REPLACE-WITH-THE-ADDRESS'
