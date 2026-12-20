// The app's updates, by Electron's own `autoUpdater` (Squirrel) from a folder of static files, the way of Electron's
// docs' "Updating Applications" that needs no server and no package: on macOS a `RELEASES.json` beside the zipped app,
// on Windows Squirrel.Windows' `RELEASES` beside its installer's packages. Squirrel.Mac installs only into an app signed
// with a real certificate, and Squirrel.Windows only into an app its installer put there (Electron Forge's
// `maker-squirrel`): the ad hoc signed app of `npm run package` finds nothing, and asks nothing while the address is a
// placeholder (`config.mjs`). No Electron here: it is handed in, so that the tests run it in Node.

/**
 * The feed for this system and processor (`setFeedURL`'s options), or nothing where there is none: a placeholder's
 * address (a host under `.invalid`), or a system Squirrel does not update (Linux)
 */
export function feedOf(address, platform = process.platform, arch = process.arch) {
	let host
	try {
		host = new URL(address).hostname
	} catch {
		return undefined
	}
	if (host.endsWith('.invalid') || (platform !== 'darwin' && platform !== 'win32')) return undefined
	const folder = `${address.replace(/\/+$/, '')}/${platform}/${arch}`
	return platform === 'darwin' ? { url: `${folder}/RELEASES.json`, serverType: 'json' } : { url: folder }
}

/**
 * What the page asks of updates: `check()`, a newer version downloaded and ready (its name and notes), or nothing; and
 * `install()`, which quits and starts the new one. `updater` is Electron's `autoUpdater`, `feed` what `feedOf` gave,
 * `packaged` whether this is a packaged app (`app.isPackaged`: one run from the project has nothing to update)
 */
export function updatesOf(updater, feed, packaged) {
	let fed = false
	let asking
	return {
		check() {
			if (!feed || !packaged) return Promise.resolve(undefined)
			if (asking) return asking
			if (!fed) {
				updater.setFeedURL(feed)
				fed = true
			}
			asking = new Promise((resolve, reject) => {
				const done = () => {
					updater.off('update-downloaded', downloaded)
					updater.off('update-not-available', none)
					updater.off('error', failed)
					asking = undefined
				}
				// (Squirrel downloads what it finds before it says so: "downloaded" is the one to wait for)
				const downloaded = (_event, notes, name) => {
					done()
					resolve({ version: name || 'new', ...(notes && { notes: String(notes) }) })
				}
				const none = () => {
					done()
					resolve(undefined)
				}
				const failed = (error) => {
					done()
					reject(error)
				}
				updater.on('update-downloaded', downloaded)
				updater.on('update-not-available', none)
				updater.on('error', failed)
				updater.checkForUpdates()
			})
			return asking
		},
		install() {
			updater.quitAndInstall()
		}
	}
}
