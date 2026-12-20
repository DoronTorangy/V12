// The app's main process (`main` in `package.json`): the shell, on the built page, or on the dev server where
// `npm run app` says one (`dev.mjs`). `V12_USER_DATA` puts the app's folder elsewhere, for a check that is not to touch
// the player's saves. (`V12_LITE=1` and `--lite`, of the versions that drew with Babylon by default, are taken and
// change nothing: the game is drawn by the library's own renderer)
import { app } from 'electron'
import { startShell } from './app.mjs'

const { V12_PAGE: page, V12_USER_DATA: userData, V12_UNSAFE_GPU: unsafeGpu } = process.env
// `V12_UNSAFE_GPU=1` (`npm run app -- --unsafe-gpu`): the browser's guards off, to measure what they cost: WebGPU's
// validation of each call and the bounds checks in shaders off (Dawn's toggles), its unsafe APIs on (timestamp queries
// at full precision), and the frame rate unlimited, vsync off. Never a player's: a call or a shader wrong then hangs the
// GPU or reads what it should not, where the guards would have stopped it
if (unsafeGpu) {
	app.commandLine.appendSwitch('enable-unsafe-webgpu')
	app.commandLine.appendSwitch('enable-dawn-features', 'skip_validation,disable_robustness,allow_unsafe_apis')
	app.commandLine.appendSwitch('disable-frame-rate-limit')
	app.commandLine.appendSwitch('disable-gpu-vsync')
}
// (no `await` at the top of the file: Electron's start waits for this file, and the app's being ready waits for that)
startShell({ ...(page && !app.isPackaged && { page }), ...(userData && { userData }) }).catch((error) => {
	console.error(error)
	app.exit(1)
})
