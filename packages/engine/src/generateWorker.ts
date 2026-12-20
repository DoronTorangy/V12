import { generateMap, type GeneratorOptions } from './generate'
import { createRegistry, type Rules } from './game'
import { type Game, rulesOf } from './createGame'
import type { GameMap } from './map'
import type { MapProblem } from './mapFields'
import type { NavigationPort, NavigationWorkerLike } from './navigation/builds'
import type { Registry } from './registry'

/**
 * A map a generator made (`generateMap`): the map, what is wrong with it, and the seed it came out of
 *
 * @beta
 */
export interface GeneratedMap {
	/** The map the generator made */
	map: GameMap
	/** What is wrong with the map, as `MapProblem`s found when it was checked */
	problems: MapProblem[]
	/** The seed the map came out of */
	seed: number
}

/**
 * Makes a map of options somewhere else than this thread (`mapGeneratorWorker`): a menu's preview of a random map that
 * does not stop the page while it is made
 *
 * @beta
 */
export type MapGenerating = (options: GeneratorOptions) => Promise<GeneratedMap>

interface GenerateAnswer {
	id: number
	made?: GeneratedMap
	error?: string
}

/**
 * What a worker's file of a game's maps does: it makes, with the game's generator (`Rules.generator`) and its
 * registry, the map of each set of options it is sent, and sends it back. A worker's file of two lines, the game's rules
 * imported and this called with them; `port` is where it hears, as for `serveNavigationBuilds`: the worker's own scope
 * when left out
 *
 * @beta
 */
export function serveMapGenerator(game: Game<unknown> | Rules, port: NavigationPort = globalThis as unknown as NavigationPort): void {
	const rules = rulesOf(game)
	let registry: Registry | undefined
	const asked = (message: unknown) => {
		const { id, options } = message as { id: number; options: GeneratorOptions }
		try {
			if (!rules.generator) throw new Error(`${rules.name} has no generator of maps (Rules.generator)`)
			registry ??= createRegistry(rules)
			port.postMessage({ id, made: generateMap(rules.generator, options, registry) } satisfies GenerateAnswer)
		} catch (error) {
			port.postMessage({ id, error: error instanceof Error ? error.message : String(error) } satisfies GenerateAnswer)
		}
	}
	if (port.on) port.on('message', asked)
	else port.addEventListener?.('message', (event) => asked(event.data))
}

/**
 * Maps made in a worker whose file serves them (`serveMapGenerator`): the page makes the worker as its bundler wants it,
 * `mapGeneratorWorker(() => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' }))`. Given
 * as a function, the worker is made at the first map asked for: a menu that is never opened fetches none of it
 *
 * @beta
 */
export function mapGeneratorWorker(given: NavigationWorkerLike | (() => NavigationWorkerLike)): MapGenerating {
	let next = 0
	const waiting = new Map<number, { done: (made: GeneratedMap) => void; failed: (error: Error) => void }>()
	const answered = (answer: GenerateAnswer) => {
		const wait = waiting.get(answer.id)
		if (!wait) return
		waiting.delete(answer.id)
		if (answer.made) wait.done(answer.made)
		else wait.failed(new Error(answer.error ?? 'The map could not be made'))
	}
	const broke = (error: unknown) => {
		const reason = new Error(
			`The maps' worker stopped: ${error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error)}`
		)
		for (const wait of waiting.values()) wait.failed(reason)
		waiting.clear()
	}
	let made: NavigationWorkerLike | undefined
	const worker = () => {
		if (made) return made
		made = typeof given === 'function' ? given() : given
		if (made.on) {
			made.on('message', (value) => answered(value as GenerateAnswer))
			made.on('error', broke)
		} else {
			made.addEventListener?.('message', (event) => answered(event.data as GenerateAnswer))
			made.addEventListener?.('error', broke)
		}
		return made
	}
	if (typeof given !== 'function') worker()
	return (options) =>
		new Promise<GeneratedMap>((done, failed) => {
			const id = ++next
			waiting.set(id, { done, failed })
			worker().postMessage({ id, options })
		})
}
