/**
 * Saves that survive a patch (ship-plan S4). A save is of a format, the engine's, and of a version, its game's: an
 * older one is brought up to date as it is read, by the engine's steps and then the game's, one at a time. What a
 * game does about a save made with other rules is the game's to say, and a save that cannot be read is refused
 * before anything is built for it, with why
 */
import { describe, expect, it } from 'vitest'
import {
	createRegistry,
	decodeSave,
	defineComponent,
	defineTimer,
	encodeSave,
	type Rules,
	loadWorld,
	SAVE_FORMAT,
	SaveError,
	saveHeader,
	saveProblem,
	saveWorld,
	type UnitTypeDef,
	updateSave,
	type WorldSave
} from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 400, attackDamage: 20, attackSpeed: 1, attackRange: 0.5, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
}

/** The colour of the banner, as the game first kept it; then the colours, as it keeps them since version 3 */
const banner = defineComponent<{ colour?: string; colours?: string[] }>({ id: 'saves-test.banner', default: () => ({ colour: 'red' }) })
const bell = defineTimer({ id: 'saves-test.bell', run: () => {} })

/** The game as it first shipped: it says nothing of its saves */
const shipped: Rules = { id: 'saves-test', name: 'Saves', units: [knight], components: [banner], timers: [bell], victory: null }

/** The same game, saying that its saves outlive a patch */
const kept: Rules = { ...shipped, saves: {} }

/** A patch of nothing a save cares about: the knight is tougher */
const tuned = (game: Rules): Rules => ({ ...game, units: [{ ...knight, stats: { ...knight.stats, health: 500 } }] })

/** How often each step ran */
const ran = { one: 0, two: 0 }

/**
 * The game two patches on. The knight became a paladin (version 2), and the banner has several colours (version 3):
 * neither is something a save made before can be read through as it is
 */
const patched: Rules = {
	...shipped,
	units: [{ ...knight, id: 'paladin', name: 'Paladin' }],
	saves: {
		version: 3,
		migrate: {
			1: (save) => {
				ran.one++
				for (const entity of save.entities) if (entity.type === 'knight') entity.type = 'paladin'
			},
			// a step may give another save as well as change the one it is given
			2: (save) => {
				ran.two++
				const { colour } = save.state[banner.id] as { colour: string }
				return { ...save, state: { ...save.state, [banner.id]: { colours: [colour] } } }
			}
		}
	}
}

/** A save of a game with a knight, a banner and a bell set to ring: through text and back, as a save is kept */
async function saved(game: Rules): Promise<WorldSave> {
	const world = await testWorld(game)
	world.spawn(game.units[0].id, 1, { x: 10, z: 10 })
	world.state(banner)
	world.timers.after(60, bell)
	world.step()
	const save = decodeSave(encodeSave(saveWorld(world)))
	world.dispose()
	return save
}

const refusal = async (load: Promise<unknown>): Promise<SaveError> => {
	const error = await load.then(
		() => undefined,
		(thrown: unknown) => thrown
	)
	expect(error).toBeInstanceOf(SaveError)
	return error as SaveError
}

describe('a save', () => {
	it('says its format, and the version of its game: 1 for a game that says none', async () => {
		expect(await saved(shipped)).toMatchObject({ format: SAVE_FORMAT, game: 'saves-test', version: 1 })
		expect(await saved({ ...shipped, saves: { version: 4, migrate: () => {} } })).toMatchObject({ version: 4 })
	})

	it('made with other rules is loaded by a game that declares its saves, and refused by one that does not', async () => {
		const save = await saved(shipped)
		// the game that says nothing reads its very own saves and no other, as it always did
		const error = await refusal(loadWorld(save, { rules: tuned(shipped) }))
		expect(error.reason).toBe('rules')
		expect(error.message).toMatch(/another version of "saves-test".*Rules\.saves/)
		// whoever loads may say otherwise
		const forced = await loadWorld(save, { rules: tuned(shipped), anyVersion: true })
		forced.dispose()
		// the game that declares them, even empty, loads it: the unit is there, by the rules of now
		const loaded = await loadWorld(save, { rules: tuned(kept) })
		expect(loaded.find({ type: 'knight' })).toHaveLength(1)
		expect(loaded.registry.unit('knight').stats.health).toBe(500)
		// and what is saved from there is the game's of now
		expect(saveWorld(loaded).hash).toBe(loaded.registry.hash)
		expect(saveWorld(loaded).hash).not.toBe(save.hash)
		loaded.dispose()
	})

	it('made with other rules is refused by a game that says so, or by what it says for each', async () => {
		const save = await saved(shipped)
		const strict = tuned({ ...shipped, saves: { onMismatch: 'refuse' } })
		expect((await refusal(loadWorld(save, { rules: strict }))).reason).toBe('rules')
		const asked: string[] = []
		const choosy = (answer: 'load' | 'refuse') =>
			tuned({
				...shipped,
				saves: {
					onMismatch: (given, hash) => {
						asked.push(`${given.hash === save.hash} ${hash !== save.hash} ${given.tick}`)
						return answer
					}
				}
			})
		expect((await refusal(loadWorld(save, { rules: choosy('refuse') }))).reason).toBe('rules')
		const loaded = await loadWorld(save, { rules: choosy('load') })
		expect(asked).toEqual([`true true ${save.tick}`, `true true ${save.tick}`])
		loaded.dispose()
		// its very own rules are never asked about
		const own = choosy('refuse')
		const again = await loadWorld(await saved(own), { rules: own })
		expect(asked).toHaveLength(2)
		again.dispose()
	})

	it('of an older version is brought up to date by the steps of the game, one version at a time', async () => {
		const first = await saved(shipped)
		const before = structuredClone(first)
		ran.one = ran.two = 0
		const loaded = await loadWorld(first, { rules: patched })
		expect(ran).toEqual({ one: 1, two: 1 })
		expect(loaded.find({ type: 'paladin' })).toHaveLength(1)
		expect(loaded.state(banner)).toEqual({ colours: ['red'] })
		expect(saveWorld(loaded)).toMatchObject({ version: 3, hash: loaded.registry.hash })
		loaded.dispose()
		// the save handed in is its owner's: nothing in it changed
		expect(first).toEqual(before)

		// one of the version between takes the steps from there only
		const second = { ...structuredClone(first), version: 2 }
		for (const entity of second.entities) entity.type = 'paladin'
		const later = await loadWorld(second, { rules: patched })
		expect(ran).toEqual({ one: 1, two: 2 })
		expect(later.state(banner)).toEqual({ colours: ['red'] })
		later.dispose()

		// and one of the version of now takes none
		const newest = await loadWorld(await saved(patched), { rules: patched })
		expect(ran).toEqual({ one: 1, two: 2 })
		newest.dispose()
	})

	it('is brought up to date by one function, for a game that would rather write one', async () => {
		const told: number[][] = []
		const game: Rules = {
			...patched,
			saves: {
				version: 3,
				migrate: (save, from, to) => {
					told.push([from, to])
					for (const entity of save.entities) entity.type = 'paladin'
					save.state[banner.id] = { colours: ['red'] }
				}
			}
		}
		const loaded = await loadWorld(await saved(shipped), { rules: game })
		expect(told).toEqual([[1, 3]])
		expect(loaded.find({ type: 'paladin' })).toHaveLength(1)
		loaded.dispose()
		// nothing to do for a save of now
		const again = await loadWorld(await saved(game), { rules: game })
		expect(told).toHaveLength(1)
		again.dispose()
	})

	it('of a newer version than the game, or of one the game has no step from, is refused saying so', async () => {
		const save = await saved(shipped)
		const newer = await refusal(loadWorld({ ...save, version: 2 }, { rules: kept }))
		expect(newer.reason).toBe('newer')
		expect(newer.message).toMatch(/version 2 .* newer than this game reads \(1\)/)
		const format = await refusal(loadWorld({ ...save, format: (SAVE_FORMAT + 1) as never }, { rules: kept }))
		expect(format.reason).toBe('newer')
		// the step from 2 is missing: the saves of version 1 and 2 are the ones the game gave up on
		const gaveUp: Rules = { ...patched, saves: { version: 3, migrate: { 1: () => {} } } }
		const noWay = await refusal(loadWorld(save, { rules: gaveUp }))
		expect(noWay.reason).toBe('noWay')
		expect(noWay.message).toMatch(/no way from 2 to 3/)
		// what is no save at all
		const registry = createRegistry(kept)
		expect(() => updateSave('a save', registry)).toThrow(/not a save/)
		expect(() => updateSave({ ...save, format: 'two' }, registry)).toThrow(/format two/)
		expect(() => updateSave({ ...save, version: 1.5 }, registry)).toThrow(/version 1.5/)
		expect((await refusal(loadWorld(save, { rules: { ...kept, id: 'another' } }))).reason).toBe('game')
	})

	it('that has what the game no longer has is refused with all of it named, before anything is built', async () => {
		const save = await saved(shipped)
		save.state['saves-test.forgotten'] = { since: 1 }
		save.entities[0].buffs = [{ id: 'blessed', level: 1, remaining: 5, elapsed: 0, source: 0 }]
		// a patch took the knight and the bell out, and wrote no step for the saves that have them
		const without: Rules = { ...kept, units: [{ ...knight, id: 'paladin' }], timers: [] }
		const error = await refusal(loadWorld(save, { rules: without }))
		expect(error.reason).toBe('missing')
		expect(error.missing).toEqual({ component: ['saves-test.forgotten'], unit: ['knight'], buff: ['blessed'], timer: ['saves-test.bell'] })
		expect(error.message).toMatch(/the unit types "knight"/)
		expect(error.message).toMatch(/the timers "saves-test.bell"/)
		expect(error.message).toMatch(/Rules\.saves\.migrate/)
		// a step of the game's says what becomes of them, and the save loads
		const withStep: Rules = {
			...without,
			saves: {
				version: 2,
				migrate: {
					1: (old) => {
						delete old.state['saves-test.forgotten']
						for (const entity of old.entities) {
							entity.type = 'paladin'
							entity.buffs = []
						}
						const timers = old.state['core.timers'] as { list: { timer: string }[] }
						timers.list = timers.list.filter((timer) => timer.timer !== bell.id)
					}
				}
			}
		}
		const loaded = await loadWorld(save, { rules: withStep })
		expect(loaded.find({ type: 'paladin' })).toHaveLength(1)
		loaded.dispose()
	})

	it('is known for one a game loads or not by its header alone, for a list of saves', async () => {
		const save = await saved(shipped)
		const header = saveHeader(save)
		expect(header).toEqual({ format: SAVE_FORMAT, game: 'saves-test', version: 1, hash: save.hash })
		expect(saveProblem(header, createRegistry(shipped))).toBeUndefined()
		expect(saveProblem(header, createRegistry(tuned(kept)))).toBeUndefined()
		expect(saveProblem(header, createRegistry(patched))).toBeUndefined()
		expect(saveProblem(header, createRegistry(tuned(shipped)))?.reason).toBe('rules')
		expect(saveProblem({ ...header, version: 2 }, createRegistry(kept))?.reason).toBe('newer')
		expect(saveProblem({ ...header, game: 'another' }, createRegistry(kept))?.reason).toBe('game')
		expect(saveProblem(header, createRegistry({ ...patched, saves: { version: 2 } }))?.reason).toBe('noWay')
		// a save of an older format of the engine's is refused: there is no way up from it
		expect(saveProblem({ format: SAVE_FORMAT - 1, game: 'saves-test', hash: save.hash }, createRegistry(patched))?.reason).toBe('noWay')
	})
})

describe('what a game says of its saves', () => {
	it('is checked as the game is read: a version that is one, and steps the game is past', () => {
		expect(() => createRegistry({ ...shipped, saves: { version: 0 } })).toThrow(/whole number from 1/)
		expect(() => createRegistry({ ...shipped, saves: { version: 1.5 } })).toThrow(/whole number from 1/)
		expect(() => createRegistry({ ...shipped, saves: { version: 2, migrate: { 2: () => {} } } })).toThrow(/step for saves of version 2/)
		expect(() => createRegistry({ ...shipped, saves: { version: 2, migrate: { 1: () => {} } } })).not.toThrow()
	})
})
