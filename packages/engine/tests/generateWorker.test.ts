/**
 * Maps made in a worker (RV90): a worker's file serves the game's generator (`serveMapGenerator`), the page asks it
 * for maps (`mapGeneratorWorker`) and gets what `generateMap` makes here, the same map of the same options; a game with
 * no generator, or a worker that stops, is said
 */
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import { createRegistry, defineTile, type Rules, generateMap, mapGeneratorWorker, presetGenerator, serveMapGenerator } from '#engine/index'

const game: Rules = {
	id: 'woods',
	name: 'Woods',
	units: [{ id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 5 }, sight: 8 }],
	tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'dirt', name: 'Dirt' })],
	victory: null,
	generator: presetGenerator({ trees: ['nature/tree_single_a.glb'] })
}
const options = { seed: 11, width: 48, depth: 48, players: 2, symmetry: 'x' as const }

const channels: MessageChannel[] = []
afterEach(() => channels.splice(0).forEach((channel) => (channel.port1.close(), channel.port2.close())))

/** A worker of the game's maps, at the other end of a channel */
function worker(rules: Rules) {
	const channel = new MessageChannel()
	channels.push(channel)
	serveMapGenerator(rules, channel.port2)
	return channel.port1
}

describe('maps made in a worker', () => {
	it('are what the generator makes here, of the same options', async () => {
		const generate = mapGeneratorWorker(worker(game))
		const [made, again] = await Promise.all([generate(options), generate({ ...options, seed: 12 })])
		const here = generateMap(game.generator!, options, createRegistry(game))
		expect(made.seed).toBe(here.seed)
		expect(made.map).toEqual(here.map)
		expect(made.problems).toEqual(here.problems)
		expect(again.map.generated?.seed).not.toBe(made.map.generated?.seed)
	})

	it('make the worker at the first map asked for, when given what makes it', async () => {
		let made = 0
		const generate = mapGeneratorWorker(() => (made++, worker(game)))
		expect(made).toBe(0)
		await generate(options)
		await generate(options)
		expect(made).toBe(1)
	})

	it('say a game with no generator, and a worker that stops', async () => {
		await expect(mapGeneratorWorker(worker({ ...game, generator: undefined }))(options)).rejects.toThrow('Woods has no generator')
		const listeners: ((error: unknown) => void)[] = []
		const silent = {
			postMessage: () => {},
			on: (type: string, listener: (value: unknown) => void) => void (type === 'error' && listeners.push(listener))
		}
		const asked = mapGeneratorWorker(silent)(options)
		listeners.forEach((listener) => listener(new Error('out of memory')))
		await expect(asked).rejects.toThrow("The maps' worker stopped: out of memory")
	})
})
