/**
 * The lite twin of `loadingAhead.dom.test.tsx`, in part: loading ahead for a loading screen (LD5) on the lite client
 * (`LiteGameClient.preload`): the sounds and pictures named loaded, and how far each kind is told; with nothing named,
 * the sounds of what the game starts with (the rest later) and the ground; the models named, and with nothing named
 * those of the unit types the game starts with first, the rest behind once it has started (LD3: `modelsBehind`), a
 * type's by its look on the renderer (`lite.visuals`) read by the units (`UnitsView.prepare`). The decoders' files (Draco, meshopt, KTX2) are Babylon's
 * loader's: lite's reads no file that needs one (refused by name), so warming them is not on lite. The loading
 * screen's pieces (`GameMount.tsx`) are the page's, on no renderer
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { LiteGameClient, loadModelsAhead } from '#client/lite/client/LiteGameClient'

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

/** What preload reads of a lite client: its sounds, its view, its ground, its session */
function standIn(view: Record<string, unknown> = { sounds: { preload: ['hit'] }, units: { looks: {} } }) {
	const loaded: Record<string, unknown> = {}
	const sounds = {
		load: vi.fn(async (names: string[], progress: (done: number, total: number) => void) => {
			loaded['sounds'] = [...names]
			progress(0, names.length)
			progress(names.length, names.length)
		}),
		loadLater: vi.fn(async () => {})
	}
	const client = {
		sounds,
		view,
		world: { terrainView: { texturesReady: Promise.resolve() } },
		log: { error: vi.fn() },
		session: { registry: { unit: (id: string) => ({ id }), units: { all: () => [] } }, snapshot: () => ({ entities: [] }) }
	}
	return { client, sounds, loaded }
}
const preload = (client: unknown, ...args: Parameters<LiteGameClient['preload']>) =>
	LiteGameClient.prototype.preload.apply(client as LiteGameClient, args)

describe('LiteGameClient.preload (loadingAhead.dom.test.tsx)', () => {
	it('loads exactly what is named, and tells how far each kind is', async () => {
		const { client, sounds, loaded } = standIn()
		vi.stubGlobal(
			'Image',
			class {
				decode = () => Promise.resolve()
				set src(_: string) {}
			}
		)
		const told: { done: number; total: number; parts: Record<string, { done: number; total: number }> }[] = []
		await preload(client, { sounds: ['hit', 'cheer'], textures: ['splash.png'] }, (progress) => told.push(progress))
		expect(loaded).toEqual({ sounds: ['hit', 'cheer'] })
		expect(sounds.loadLater).not.toHaveBeenCalled()
		const last = told.at(-1)!
		expect(last).toMatchObject({ done: 3, total: 3 })
		expect(last.parts).toMatchObject({ sounds: { done: 2, total: 2 }, textures: { done: 1, total: 1 } })
	})

	it('with nothing named, loads what the game needs: its sounds, its ground', async () => {
		const { client, sounds } = standIn({ sounds: { preload: ['hit'] }, units: { looks: {} } })
		const told: { done: number; total: number }[] = []
		await preload(client, undefined, (progress) => told.push(progress))
		expect(sounds.load).toHaveBeenCalledOnce()
		// (the sounds none the game names, the ground 1 of 1)
		expect(told.at(-1)).toMatchObject({ done: 1, total: 1 })
	})
})

describe('LiteGameClient.preload, the models (loadingAhead.dom.test.tsx)', () => {
	const knight = { src: 'knight.glb', scale: 1 }
	const knightBaked = { src: 'knight-low.glb', scale: 1 }
	const boss = { src: 'boss.glb', scale: 2 }
	/** A lite client whose units read models (`UnitsView.prepare`), its looks on the renderer under `lite.visuals` */
	function withModels(view: Record<string, unknown>, on: { type: string }[] = []) {
		const read: string[][] = []
		const prepare = vi.fn(async (models: readonly { src: string }[]) => {
			read.push(models.map((model) => model.src))
		})
		const client = {
			sounds: { load: vi.fn(async () => {}), loadLater: vi.fn(async () => {}) },
			view: {
				...view,
				lite: {
					visuals: {
						knight: { shapes: [], model: knight, baked: { model: knightBaked } },
						boss: { shapes: [], model: boss },
						peasant: { shapes: [] }
					}
				}
			},
			world: { terrainView: { texturesReady: Promise.resolve() }, units: { prepare } },
			log: { error: vi.fn() },
			session: { registry: { unit: (id: string) => ({ id }), units: { all: () => [] } }, snapshot: () => ({ entities: on }) },
			modelsBehind: [] as string[]
		}
		return { client, read, prepare }
	}

	it('loads exactly the models named: a unit type’s by its look on the renderer, a model as it is', async () => {
		const { client, read } = withModels({})
		const told: { done: number; total: number; parts: Record<string, { done: number; total: number }> }[] = []
		await preload(client, { models: ['knight', { src: 'own.glb', scale: 2 }], sounds: [] }, (progress) => told.push(progress))
		expect(read.flat().sort()).toEqual(['knight-low.glb', 'knight.glb', 'own.glb'])
		expect(told.at(-1)!.parts).toMatchObject({ models: { done: 3, total: 3 } })
		expect(client.modelsBehind).toEqual([])
	})

	it('with nothing named, has first what stands on the map, the rest behind it; every type with `all`; the late ones never', async () => {
		const run = async (view: Record<string, unknown>, on: { type: string }[]) => {
			const { client, read } = withModels(view, on)
			const told: { parts: Record<string, { done: number; total: number }> }[] = []
			await preload(client, undefined, (progress) => told.push(progress))
			return { first: read.flat().sort(), behind: [...client.modelsBehind].sort(), models: told.at(-1)!.parts['models'] }
		}
		expect(await run({}, [{ type: 'knight' }])).toEqual({
			first: ['knight-low.glb', 'knight.glb'],
			behind: ['boss', 'peasant'],
			models: { done: 2, total: 2 }
		})
		expect(await run({ files: { preload: 'all' } }, [{ type: 'knight' }])).toEqual({
			first: ['boss.glb', 'knight-low.glb', 'knight.glb'],
			behind: [],
			models: { done: 3, total: 3 }
		})
		expect(await run({}, [])).toEqual({ first: ['boss.glb', 'knight-low.glb', 'knight.glb'], behind: [], models: { done: 3, total: 3 } })
		expect(await run({ files: { later: ['boss'] } }, [])).toEqual({
			first: ['knight-low.glb', 'knight.glb'],
			behind: [],
			models: { done: 2, total: 2 }
		})
		// (a list: those and no more, neither before the game nor behind it)
		expect(await run({ files: { preload: ['boss'] } }, [{ type: 'knight' }])).toEqual({
			first: ['boss.glb'],
			behind: [],
			models: { done: 1, total: 1 }
		})
		expect(await run({ files: { preload: [] } }, [])).toEqual({ first: [], behind: [], models: { done: 0, total: 0 } })
	})

	it('has behind the game only who may come on the map, where the game says (`files.behind`)', async () => {
		const behindOn = async (map: string) => {
			const { client } = withModels({ files: { behind: (name: string) => (name === 'The bridge' ? ['peasant'] : undefined) } }, [{ type: 'knight' }])
			Object.setPrototypeOf(client.session, LocalSession.prototype)
			await preload(Object.assign(client, { session: Object.defineProperty(client.session, 'world', { value: { map: { name: map } } }) }), undefined)
			return [...client.modelsBehind].sort()
		}
		expect(await behindOn('The bridge')).toEqual(['peasant'])
		expect(await behindOn('The ford')).toEqual(['boss', 'peasant'])
	})

	it('counts a model that does not load, and loads none where no unit is drawn', async () => {
		const failing = vi.fn(async () => Promise.reject(new Error('gone')))
		const counted: [number, number][] = []
		await loadModelsAhead({ prepare: failing }, [knight, knight, boss], (done, total) => counted.push([done, total]))
		expect(failing).toHaveBeenCalledTimes(2)
		expect(counted.at(-1)).toEqual([2, 2])
		const none: [number, number][] = []
		await loadModelsAhead(undefined, [knight], (done, total) => none.push([done, total]))
		expect(none).toEqual([[0, 0]])
	})

	it('loads the models behind once the game has started, a type at a time, after its first seconds', async () => {
		vi.useFakeTimers()
		try {
			const { client, read } = withModels({}, [{ type: 'knight' }])
			await preload(client, undefined)
			read.length = 0
			// (the client's own steps on the stand-in: what it has of its own over them)
			const started = Object.setPrototypeOf(
				Object.assign(client, { started: false, resting: true, stop_: false, disposed: false, lite: { start: vi.fn() } }),
				LiteGameClient.prototype
			) as LiteGameClient
			started.start()
			await vi.advanceTimersByTimeAsync(2000)
			expect(read).toEqual([])
			await vi.advanceTimersByTimeAsync(2000)
			expect(read.flat().sort()).toEqual(['boss.glb'])
			expect(client.modelsBehind).toEqual([])
		} finally {
			vi.useRealTimers()
		}
	})
})
