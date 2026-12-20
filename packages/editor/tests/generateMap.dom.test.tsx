/**
 * New map from a generator (world plan G2): the game's parameters as controls, the size, players, symmetry and seed,
 * a preview of the map it makes with its problems, and Make, which opens it
 */
import { SharedValues } from '#editor/editor/shared'
import type { PanelClient } from '#editor/editor/panels'
import { pageRuntime } from '@v12-engine/client'
import {
	createRegistry,
	defineTile,
	type GameMap,
	type Rules,
	generateMap,
	type GeneratorOptions,
	presetGenerator,
	serveMapGenerator
} from '@v12-engine/engine'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeneratorForm, treesOf, trianglesOf } from '@v12-engine/client/hud'
import { GenerateMap } from '#editor/ui/GenerateMap.tsx'
import { render } from '@v12-engine/client/kit'
import { type GoTo, randomMapScene, sceneRef, type SceneRef } from '@v12-engine/client/app'
import type { SceneArgs } from '@v12-engine/client/app'
import { createScenes } from '@v12-engine/client/app'
import type { LoadedGame } from '@v12-engine/client'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

// each test here makes maps of 128 × 128 on the test's own thread (two, where the dice are thrown), a second or so
// each on a machine busy with the other packages' tests: more than the five seconds a test has otherwise
vi.setConfig({ testTimeout: 30_000 })

/** What `what` finds, once it finds it: asked again until `wait` milliseconds of the clock have gone (not a count of turns, which a busy machine takes longer over) */
async function until<T>(what: () => T | null | undefined | false, wait = 10_000): Promise<T> {
	const end = Date.now() + wait
	for (;;) {
		const found = what()
		if (found) return found
		if (Date.now() > end) throw new Error('never')
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

const game: Rules = {
	id: 'woods',
	name: 'Woods',
	units: [{ id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 5 }, sight: 8 }],
	tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'rock', name: 'Rock' })],
	maxPlayers: 4,
	victory: null,
	generator: presetGenerator({ trees: ['nature/tree_single_a.glb'] })
}
const registry = createRegistry(game)

/**
 * The seed a map of `options` comes out of: the one asked for, or another where the generator tried again (about one
 * seed in thirty here), which is the one the form shows and the map keeps
 */
const seedOf = (options: GeneratorOptions) => generateMap(game.generator!, options, registry).seed

function editor() {
	const made: GeneratorOptions[] = []
	const opened: { options: GeneratorOptions; map?: GameMap }[] = []
	// the editor's shared values: what the dialog was set to last is kept among them
	const values = new SharedValues(() => game.id)
	const client = {
		shared: (key: string, initial: unknown) => values.shared(key, initial),
		options: { rules: game },
		generator: game.generator,
		generate: (options: GeneratorOptions) => {
			made.push(options)
			return generateMap(game.generator!, options, registry)
		},
		pictureOf: () => 'data:image/png;base64,',
		// the tree's model drawn in the editor already: 120 triangles
		doodads: { modelTriangles: (model: string) => (model === 'nature/tree_single_a.glb' ? 120 : undefined) },
		openGenerated: async (options: GeneratorOptions, map?: GameMap) => {
			opened.push({ options, map })
			return true
		}
	} as unknown as PanelClient
	return { client, made, opened }
}

function open(client: PanelClient, close: () => void = () => undefined): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <GenerateMap client={client} close={close} />, {}))
	return host
}

describe('New map from a generator', () => {
	it('shows the game’s parameters, and a preview of the map it makes', async () => {
		const { client, made } = editor()
		open(client)
		const dialog = await until(() => document.querySelector<HTMLElement>('[data-generate-map]'))
		for (const id of ['levels', 'water', 'roughness', 'hills', 'trees', 'rocks'])
			expect(dialog.querySelector(`[data-generate-param="${id}"] [role="slider"]`), id).not.toBeNull()
		expect(dialog.querySelector('[data-generate-param="water"] [role="slider"]')!.getAttribute('aria-valuenow')).toBe('0.15')
		const said = await until(() => document.querySelector('[data-generate-made]')?.textContent)
		expect(said).toMatch(/128 × 128, seed \d+/)
		expect(made).toHaveLength(1)
		expect(made[0]).toMatchObject({ width: 128, depth: 128, players: 2, symmetry: 'none' })
		expect(document.querySelector('[data-generate-preview] img')).not.toBeNull()
		// the trees it comes to, counted from the map made
		const trees = Number(document.querySelector('[data-generate-trees]')?.textContent?.match(/^(\d+) trees/)?.[1])
		expect(trees).toBeGreaterThan(0)
		expect(trees).toBe(treesOf(generateMap(game.generator!, made[0], registry).map, game))
		// and the triangles its doodads come to, of the models the editor has drawn
		const doodads = generateMap(game.generator!, made[0], registry).map.doodads.length
		expect(document.querySelector('[data-generate-triangles]')?.textContent).toBe(`${(doodads * 120).toLocaleString('en')} triangles`)
	})

	it('counts trees as doodads and resources one cell big, not mines or units', () => {
		const withTrees: Rules = {
			...game,
			units: [
				...game.units!,
				{ id: 'oak', name: 'Oak', kind: 'resource', radius: 0.5, stats: { health: 1 }, sight: 0 },
				{ id: 'mine', name: 'Mine', kind: 'resource', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 1 }, sight: 0 }
			]
		}
		const object = (type: string) => ({ id: 1, type, owner: 0, x: 1, z: 1 })
		const map = { doodads: [{}, {}], objects: [object('oak'), object('oak'), object('mine'), object('scout')] } as unknown as GameMap
		expect(treesOf(map, withTrees)).toBe(4)
	})

	it('counts the triangles of the doodads whose models are known, and the doodads of models not loaded apart (RP2)', () => {
		const map = { doodads: [{ model: 'pine.glb' }, { model: 'pine.glb' }, { model: 'rock.glb' }, { model: 'bush.glb' }] } as unknown as GameMap
		const known: Record<string, number> = { 'pine.glb': 300, 'rock.glb': 40 }
		let asked = 0
		const drawn = trianglesOf(map, (model) => (asked++, known[model]))
		expect(drawn).toEqual({ triangles: 640, unknown: 1 })
		// a model asked once, however many doodads are of it
		expect(asked).toBe(3)
	})

	it('makes another with another seed, and Make opens the map shown', async () => {
		const { client, made, opened } = editor()
		let closed = 0
		open(client, () => closed++)
		await until(() => made.length === 1)
		const first = made[0].seed
		;(document.querySelector('[data-generate-dice]') as HTMLButtonElement).click()
		await until(() => made.length === 2)
		expect(made[1].seed).not.toBe(first)
		const came = seedOf(made[1])
		await until(() => document.querySelector('[data-generate-made]')?.textContent?.includes(`seed ${came}`))
		;(document.querySelector('[data-generate-make]') as HTMLButtonElement).click()
		expect(opened).toHaveLength(1)
		expect(opened[0].options.seed).toBe(made[1].seed)
		expect(opened[0].map?.generated?.seed).toBe(came)
		// closed once the map is opened: after the question whether the one open may go (RV65)
		await until(() => closed > 0)
	})
})

/** The scene draws in a root of its own: what it is given to draw under the app's tree is not asked for */
const unused = () => () => {}

describe('A random map, before a game', () => {
	it('shows the generator’s form, and Play opens the game’s scene with the map shown', async () => {
		const host = document.createElement('div')
		document.body.append(host)
		const went: { scene?: string; args?: SceneArgs }[] = []
		const goTo = ((to?: string | SceneRef<object>, args?: SceneArgs) => void went.push({ scene: typeof to === 'string' ? to : to?.id, args })) as GoTo
		const scene = randomMapScene({ game: { rules: game, view: {} } as unknown as LoadedGame, play: sceneRef('play'), back: { scene: sceneRef('home') } })
		undo.push(scene.open(host, { args: {}, goTo, scenes: createScenes(), runtime: pageRuntime, render: unused, hold: () => () => {} }))
		const said = await until(() => host.querySelector('[data-generate-made]')?.textContent)
		const seed = Number(said.match(/seed (\d+)/)![1])
		expect(host.querySelectorAll('[data-generate-param]').length).toBe(6)
		;(host.querySelector('[data-random-play]') as HTMLButtonElement).click()
		expect(went).toEqual([{ scene: 'play', args: { generated: expect.objectContaining({ seed, width: 128, depth: 128, players: 2 }) } }])
	})

	it('makes its preview in the worker it is given, made as the first map is asked for (RV90)', async () => {
		const host = document.createElement('div')
		document.body.append(host)
		let workers = 0
		const scene = randomMapScene({
			game: { rules: game, view: {} } as unknown as LoadedGame,
			play: sceneRef('play'),
			generatorWorker: () => {
				workers++
				const channel = new MessageChannel()
				undo.push(() => (channel.port1.close(), channel.port2.close()))
				serveMapGenerator(game, channel.port2)
				return channel.port1
			}
		})
		expect(workers).toBe(0)
		undo.push(scene.open(host, { args: {}, goTo: () => {}, scenes: createScenes(), runtime: pageRuntime, render: unused, hold: () => () => {} }))
		const said = await until(() => host.querySelector('[data-generate-made]')?.textContent)
		expect(said).toMatch(/seed \d+/)
		expect(workers).toBe(1)
	})

	it('shows the newest map asked for, not one that comes back after it (RV90)', async () => {
		const host = document.createElement('div')
		document.body.append(host)
		const waiting: { options: GeneratorOptions; answer: () => void }[] = []
		const generate = (options: GeneratorOptions) =>
			new Promise<ReturnType<typeof generateMap>>((done) =>
				waiting.push({ options, answer: () => done(generateMap(game.generator!, options, registry)) })
			)
		undo.push(
			render(host, () => <GeneratorForm rules={game} generator={game.generator!} generate={generate} picture={() => 'data:image/png;base64,'} />, {})
		)
		await until(() => waiting.length === 1)
		;(host.querySelector('[data-generate-dice]') as HTMLButtonElement).click()
		await until(() => waiting.length === 2)
		// the newer first, then the older: the older is dropped
		waiting[1].answer()
		const newest = seedOf(waiting[1].options)
		await until(() => host.querySelector('[data-generate-made]')?.textContent?.includes(`seed ${newest}`))
		waiting[0].answer()
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(host.querySelector('[data-generate-made]')?.textContent).toContain(`seed ${newest}`)
	})

	it('is refused for a game with no generator', () => {
		expect(() =>
			randomMapScene({ game: { rules: { ...game, generator: undefined }, view: {} } as unknown as LoadedGame, play: sceneRef('play') })
		).toThrow(/no generator/)
	})
})
