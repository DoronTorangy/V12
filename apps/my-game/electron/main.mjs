// The app's main process (`main` in `package.json`): the shell, on the built page, or on the dev server where
// `npm run app` says one (`dev.mjs`). `V12_USER_DATA` puts the app's folder elsewhere, for a check that is not to touch
// the player's saves
import { app } from 'electron'
import { startShell } from './app.mjs'

const { V12_PAGE: page, V12_USER_DATA: userData } = process.env
// (no `await` at the top of the file: Electron's start waits for this file, and the app's being ready waits for that)
startShell({ ...(page && !app.isPackaged && { page }), ...(userData && { userData }) }).catch((error) => {
	console.error(error)
	app.exit(1)
})
