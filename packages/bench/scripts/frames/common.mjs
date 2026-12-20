// What the scenarios of `run.mjs` (frames-plan.md) share: their arguments, the warning that the machine is busy, and opening a game
// (a scene of the list by its name, or a map file played as the editor's Play plays it).
import { cpus, loadavg } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** `--name value` from the command line, else the fallback */
export const arg = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`)
	return at < 0 ? fallback : process.argv[at + 1]
}

/** Whether `--name` is on the command line */
export const flag = (name) => process.argv.includes(`--${name}`)

/**
 * Says so when the machine is busy: another agent's benchmarks, the browser tests or a build on the same CPU and GPU
 * skew every number by milliseconds (the same still picture read 3.8 and 14.2 ms of GPU ten minutes apart). Looked at
 * as a script starts and again as it ends: a run with the warning is to be taken again
 */
export function warnIfBusy(when = 'starting') {
	const [load] = loadavg()
	const cores = cpus().length
	if (load > cores / 2)
		console.warn(`⚠ the machine is busy ${when} (load ${load.toFixed(1)} on ${cores} cores): its numbers are not to be trusted, measure again alone`)
}

const engineMap = resolve(dirname(fileURLToPath(import.meta.url)), '../../../engine/src/map.ts')

/**
 * Opens a game on a page and waits until it has run `ticks` ticks: the scene of the list named `scene` (the start of
 * its name; the first that matches), or, with `map`, a map file played as the editor's Play plays it (a name in
 * melee's maps, `large`, or a path from `apps/example`, `src/games/td/maps/one.vgmap.json`); `change`, the source of a
 * function given the map before it is opened (`(map) => { map.doodads.push(...) }`). `made`, a map made in the page by a
 * module's function, played as a map file is: `{ module, call, args }`, the module's absolute path, the name of its
 * function and what it is given after the editor (`(editor, ...args) => GameMap`: `foliageScenes.ts`'s `editorFoliageMap`)
 */
export async function openGame(page, { port = '3000', scene = 'Dev sandbox', map, made, ticks = 30, navigate = true, change } = {}) {
	// (`navigate: false`: on the page as it is, at the list of scenes, for what a script set up on it first)
	if (navigate) await page.goto(`http://localhost:${port}/`)
	if (map || made) {
		await page
			.getByRole('button', { name: /^Map editor(?!,)/ })
			.first()
			.click()
		await page.waitForFunction(() => window.editor?.dock !== undefined, undefined, { timeout: 120_000 })
		const path = !map ? undefined : map.includes('/') ? `/${map.replace(/^\//, '')}` : `/src/games/melee/maps/${map}.vgmap.json`
		const id = made ? `${made.call}-${(made.args ?? []).join('-')}` : path.replace(/^.*\//, '').replace(/\.vgmap\.json$/, '')
		await page.evaluate(
			async ({ path, made, engineMap, id, change }) => {
				let parsed
				if (made) parsed = await (await import(`/@fs${made.module}`))[made.call](window.editor, ...(made.args ?? []))
				else {
					const { parseMap } = await import(`/@fs${engineMap}`)
					const response = await fetch(path)
					if (!response.ok) throw new Error(`No map at ${path}`)
					parsed = parseMap(await response.json())
				}
				// what a script changes of the map before it is played (`change`, a function's source given the map)
				if (change) new Function('map', `(${change})(map)`)(parsed)
				window.editor.open(parsed, id)
				// (a map made in the page is played unsaved: saved, the editor writes it into the game's maps, and the dev
				// server reloads the page for the new file)
				if (!made) await window.editor.save()
				await window.editor.plays.play()
			},
			{ path, made, engineMap, id, change }
		)
	} else {
		const escaped = scene.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		await page
			.getByRole('button', { name: new RegExp(`^${escaped}(?!,)`) })
			.first()
			.click()
	}
	await page.waitForFunction((ticks) => window.game && window.game.state.tick > ticks, ticks, { timeout: 120_000 })
	// the dev server reloads the page as a source file changes (an agent at work): the game is gone to the list of
	// scenes, with no error (frames-plan F17). A run it happens in measures nothing of the game
	page.on('framenavigated', (frame) => {
		if (frame === page.mainFrame())
			console.warn('⚠ the page reloaded (a source file changed under the dev server): the game is gone and this run is void')
	})
}
