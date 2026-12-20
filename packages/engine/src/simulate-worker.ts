/**
 * A worker thread of `simulate`: told a file and a seed, it imports the simulation the file gives (its `default`, or
 * `simulation`) and plays a game of it, and says how it ended. Built next to `testing.js`, and not one of the names
 * of the engine: `simulate` starts it
 */
import { parentPort } from 'node:worker_threads'
import { playGame, type Simulation } from './simulate'

const loaded = new Map<string, Promise<Simulation>>()

parentPort?.on('message', async ({ module, seed }: { module: string; seed: number }) => {
	try {
		let simulation = loaded.get(module)
		if (!simulation) {
			simulation = import(module).then((imported: { default?: Simulation; simulation?: Simulation }) => {
				const found = imported.default ?? imported.simulation
				if (!found) throw new Error(`${module} gives no simulation: its default, or one named simulation`)
				return found
			})
			loaded.set(module, simulation)
		}
		parentPort!.postMessage({ game: await playGame(await simulation, seed) })
	} catch (error) {
		parentPort!.postMessage({ error: error instanceof Error ? (error.stack ?? error.message) : String(error) })
	}
})
