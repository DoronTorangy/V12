/**
 * The game's data in the editor (S61): which fields of its definitions the game lets be changed (`editable`), what its
 * `data.json` says over its code (`layData`), a definition changed while the game runs (`world.redefine`, the debug
 * command the Data panel sends), kept with the world and in its save, and the file written by the dev server
 */
import { messageSent } from '@v12-engine/engine'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as engine from '@v12-engine/engine'
import {
	decodeSave,
	definitionChanged,
	editableFields,
	editableValues,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	saveWorld,
	SessionHost,
	type UnitTypeDef,
	layData,
	layValues
} from '@v12-engine/engine'
import { redefineCommand } from '@v12-engine/engine/debug'
import { buffApplied, damaged, statsOf } from '@v12-engine/engine'
import { run, testWorld as meleeWorld } from './helpers'
import { answer } from '../../../packages/editor/plugin/editorFiles'
import * as looksFile from '../../../packages/client/src/client/looksFile'
import { melee } from '#example/games/melee/index'
import { testWorld } from '@v12-engine/engine/testing'

/** Melee with only a building's name and health to be changed, as a game that says what may be */
const limited: Rules = { ...melee, id: 'limited', editable: { units: ['name', { path: 'stats.health', min: 1 }] } }
const PLAYER = 1
const ENEMY = 2
const FARM_HEALTH = melee.units.find((def) => def.id === 'farm')!.stats.health

const footman: UnitTypeDef = {
	id: 'footman',
	name: 'Footman',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 420, armor: 2 },
	sight: 8,
	bounty: [10, 12],
	cost: { gold: 135 },
	drops: [{ item: 'potion', chance: 0.5 }],
	corpse: () => true
}
const game = (editable: Rules['editable']): Rules => ({ id: 'test', name: 'Test', units: [footman], editable })

describe("the game's data", () => {
	it('can be changed in the fields the game says: all, some, or each definition’s in code', () => {
		expect(editableFields(game(undefined), 'units', footman)).toEqual([])
		const all = editableFields(game('all'), 'units', footman)
		// every number, word and yes or no, but what it is known by and what kind of thing it is; a list of things is the
		// code's; the lists of ids a unit has, though this one has none yet
		expect(all.map((field) => field.path)).toEqual([
			'name',
			'radius',
			'stats.health',
			'stats.armor',
			'sight',
			'bounty.0',
			'bounty.1',
			'cost.gold',
			'abilities',
			'requires',
			'targetableBy',
			// the words of the game's for what it is (AB6), offered though it has none
			'tags'
		])
		expect(all.find((field) => field.path === 'abilities')).toEqual({
			path: 'abilities',
			name: 'abilities',
			kind: 'list',
			group: 'lists',
			of: 'abilities'
		})
		expect(all.find((field) => field.path === 'stats.health')).toEqual({ path: 'stats.health', name: 'health', kind: 'number', group: 'stats' })
		expect(all.find((field) => field.path === 'name')?.kind).toBe('text')
		const some = editableFields(game({ units: ['stats.health', { path: 'cost.lumber', kind: 'integer', min: 0 }] }), 'units', footman)
		expect(some.map((field) => [field.path, field.kind])).toEqual([
			['stats.health', 'number'],
			['cost.lumber', 'integer']
		])
		const inCode = game({ units: (def) => (def.cost ? ['cost.gold'] : null) })
		expect(editableFields(inCode, 'units', footman).map((field) => field.path)).toEqual(['cost.gold'])
		expect(editableFields(inCode, 'units', { ...footman, cost: undefined })).toEqual([])
	})

	it('takes only values of those fields, each as its field takes it', () => {
		const fields = editableFields(
			game({
				units: [
					{ path: 'stats.health', min: 1, max: 1000 },
					{ path: 'cost.gold', kind: 'integer' }
				]
			}),
			'units',
			footman
		)
		const refused: string[] = []
		const values = editableValues(fields, { stats: { health: 5000, armor: 9 }, cost: { gold: 99.6 }, name: 7 }, (why) => refused.push(why))
		expect(values).toEqual({ stats: { health: 1000 }, cost: { gold: 100 } })
		expect(refused).toEqual(['stats.armor cannot be changed from the data', 'name cannot be changed from the data'])
	})

	it('goes over a copy, the code’s own left as it was', () => {
		const changed = layValues(footman, { stats: { health: 500 }, bounty: { 1: 20 } as never })
		expect(changed.stats).toEqual({ health: 500, armor: 2 })
		expect(changed.bounty).toEqual([10, 20])
		expect(changed.drops).toBe(footman.drops)
		expect(footman.stats.health).toBe(420)
	})

	it('from a data.json goes over the code, in what the game lets be changed', () => {
		const module = layData(game({ units: ['stats.health'] }), { units: { footman: { stats: { health: 300, armor: 50 } }, knight: { name: 'x' } } })
		expect(module.units[0].stats).toEqual({ health: 300, armor: 2 })
		expect(layData(game('all'), 'not a file').units[0]).toBe(footman)
		// the example's game reads its own
		expect(melee.editable).toBe('all')
	})

	it('is changed while the game runs by who may: its units take it at once, and a save keeps it', async () => {
		const world = await testWorld(limited)
		const farm = world.spawn('farm', PLAYER, { x: 20, z: 20 })
		farm.health -= 100
		const heard: unknown[] = []
		world.events.on(definitionChanged, (event) => heard.push(event))
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(redefineCommand.make({ kind: 'units', id: 'farm', path: 'stats.health', value: 900 }))
		world.step()
		expect(world.registry.unit('farm').stats.health).toBe(900)
		expect(heard).toEqual([{ kind: 'units', id: 'farm', values: { stats: { health: 900 } } }])
		// as much lost as before
		expect(farm.maxHealth).toBe(900)
		expect(farm.health).toBe(800)
		// what the module says is as it was: another world of it is not changed
		expect(limited.units.find((def) => def.id === 'farm')?.stats.health).toBe(FARM_HEALTH)
		// what the game does not let be changed is refused, and said
		const said: string[] = []
		world.events.on(messageSent, ({ message }) => said.push(message.key))
		session.send(redefineCommand.make({ kind: 'units', id: 'farm', path: 'radius', value: 3 }))
		world.step()
		expect(world.registry.unit('farm').radius).toBe(1)
		expect(said).toContain('dataRefused')

		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: limited })
		expect(loaded.registry.unit('farm').stats.health).toBe(900)
		expect(loaded.entities.get(farm.id)?.maxHealth).toBe(900)
		// without the debug tools, nothing changes
		const player = new LocalSession(loaded, ENEMY)
		player.send(redefineCommand.make({ kind: 'units', id: 'farm', path: 'stats.health', value: 10 }))
		loaded.step()
		expect(loaded.registry.unit('farm').stats.health).toBe(900)
		// in code, anything
		expect(loaded.redefine('abilities', 'holyLight', { cooldown: 3 })).toBe(true)
		expect(loaded.registry.ability('holyLight').cooldown).toBe(3)
		expect(loaded.redefine('units', 'nothing', { name: 'x' })).toBe(false)
	})

	it('changes lists of ids: what a building trains, what a unit can do', () => {
		const barracks: UnitTypeDef = { ...footman, id: 'barracks', name: 'Barracks', kind: 'building', trains: ['footman'] }
		const fields = editableFields(game('all'), 'units', barracks)
		expect(fields.find((field) => field.path === 'trains')).toMatchObject({ kind: 'list', of: 'units' })
		expect(fields.find((field) => field.path === 'researches')).toMatchObject({ kind: 'list', of: 'upgrades' })
		const module = layData(
			{ ...game('all'), units: [footman, barracks] },
			{ units: { barracks: { trains: ['footman', 'knight'] }, footman: { abilities: ['defend'] } } }
		)
		expect(module.units.find((def) => def.id === 'barracks')?.trains).toEqual(['footman', 'knight'])
		expect(module.units.find((def) => def.id === 'footman')?.abilities).toEqual(['defend'])
		// a list is words, not a number
		expect(editableValues(fields, { trains: 3 } as never, () => {})).toEqual({})
	})

	it('makes copies: a definition of its own made of another, with what is said over it, and copies of copies', () => {
		const warned: unknown[] = []
		const module = layData(game('all'), {
			units: {
				champion: { copyOf: 'footman', name: 'Champion', stats: { health: 700 } },
				hero: { copyOf: 'champion', name: 'Hero' },
				ghost: { copyOf: 'nothing' }
			}
		})
		const champion = module.units.find((def) => def.id === 'champion')!
		expect(champion).toMatchObject({ name: 'Champion', basedOn: 'footman', stats: { health: 700, armor: 2 }, sight: 8 })
		expect(champion).not.toHaveProperty('copyOf')
		expect(module.units.find((def) => def.id === 'hero')).toMatchObject({ name: 'Hero', basedOn: 'champion', stats: { health: 700 } })
		expect(module.units.some((def) => def.id === 'ghost')).toBe(false)
		// the code's own as it was
		expect(module.units.find((def) => def.id === 'footman')).toBe(footman)
		void warned
	})

	it('makes a copy while the game runs, by who may, and a save keeps it', async () => {
		const world = await testWorld(limited)
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(redefineCommand.make({ kind: 'units', id: 'bigFarm', path: 'copyOf', value: 'farm' }))
		world.step()
		expect(world.registry.unit('bigFarm')).toMatchObject({ basedOn: 'farm', stats: world.registry.unit('farm').stats })
		session.send(redefineCommand.make({ kind: 'units', id: 'bigFarm', path: 'stats.health', value: 2000 }))
		world.step()
		expect(world.registry.unit('bigFarm').stats.health).toBe(2000)
		expect(world.registry.unit('farm').stats.health).not.toBe(2000)
		const farm = world.spawn('bigFarm', PLAYER, { x: 20, z: 20 })
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: limited })
		expect(loaded.registry.unit('bigFarm').stats.health).toBe(2000)
		expect(loaded.entities.get(farm.id)?.def.id).toBe('bigFarm')
		// a copy of what there is not, or by an id there is, is nothing
		expect(world.redefine('units', 'other', { copyOf: 'nothing' })).toBe(false)
		expect(world.redefine('units', 'farm', { copyOf: 'bigFarm' })).toBe(true)
		expect(world.registry.unit('farm').basedOn).toBeUndefined()
	})

	it('changed while the game runs reaches every screen over the wire, and a player who comes later', async () => {
		const world = await testWorld(limited)
		const host = new SessionHost(world)
		const [client, server] = engine.loopback()
		host.connect(PLAYER, server)
		const remote = await engine.connect(client, { rules: limited })
		world.redefine('units', 'farm', { stats: { health: 1234 } })
		world.redefine('units', 'bigFarm', { copyOf: 'farm', name: 'Big Farm' })
		for (let i = 0; i < 4; i++) {
			host.update(0.05)
			// the wire hands it over a moment later
			await new Promise((resolve) => setTimeout(resolve, 2))
			remote.update(0.05)
		}
		expect(remote.registry.unit('farm').stats.health).toBe(1234)
		expect(remote.registry.unit('bigFarm')).toMatchObject({ name: 'Big Farm', basedOn: 'farm' })
		// one who joins now is welcomed with them
		const [late, lateServer] = engine.loopback()
		host.connect(ENEMY, lateServer)
		const joined = await engine.connect(late, { rules: limited })
		expect(joined.registry.unit('farm').stats.health).toBe(1234)
		expect(joined.registry.unit('bigFarm').name).toBe('Big Farm')
		// the game's own module as it was
		expect(limited.units.find((def) => def.id === 'farm')?.stats.health).toBe(FARM_HEALTH)
	})

	it('changes what an ability does: a copy’s effect by place, a list of effects whole (campaign plan RC2)', async () => {
		const game = layData(melee, {
			abilities: {
				fireball: { copyOf: 'rimeBolt', name: 'Fireball', manaCost: 0, effects: { 0: { amount: 50, damageType: 'true' } } },
				spark: { copyOf: 'rimeBolt', name: 'Spark', manaCost: 0, effects: [{ type: 'damage', amount: 7, damageType: 'true' }] }
			},
			units: { adept: { copyOf: 'footman', name: 'Adept', abilities: ['fireball', 'spark'] } }
		})
		const fireball = game.abilities!.find((def) => def.id === 'fireball')!
		expect(fireball.effects).toHaveLength(2)
		expect(fireball.effects![0]).toMatchObject({ type: 'damage', amount: 50, damageType: 'true' })
		// the code's own is as it was
		expect(melee.abilities!.find((def) => def.id === 'rimeBolt')!.effects![0]).toMatchObject({ amount: [80, 130, 180] })
		const world = await meleeWorld(undefined, { game })
		const adept = world.spawn('adept', PLAYER, { x: 20, z: 20 })
		const target = world.spawn('footman', ENEMY, { x: 23, z: 20 })
		const scaling = (fireball.effects![0] as { scaling?: { abilityPower?: number } }).scaling?.abilityPower ?? 0
		const dealt = 50 + scaling * statsOf(world, adept).abilityPower
		const dealtBy = new Map<string, number>()
		world.events.on(damaged, ({ ability, amount }) => ability && dealtBy.set(ability, (dealtBy.get(ability) ?? 0) + amount))
		const frozen: string[] = []
		world.events.on(buffApplied, ({ target: on, buff }) => on === target && frozen.push(buff))
		// seen first: an enemy is cast on once its side sees it
		world.step()
		const cast = (ability: string) => {
			world.issue({ type: 'cast', player: PLAYER, entities: [adept.id], ability, target: target.id })
			run(world, 1.5)
			return dealtBy.get(ability)
		}
		expect(cast('fireball')).toBeCloseTo(dealt, 3)
		// the copy's second effect kept: the bolt freezes
		expect(frozen).toContain('frozen')
		expect(cast('spark')).toBeCloseTo(7, 3)
	})

	it('makes a unit of nothing that a barracks trains, and takes one out of the game (campaign plan RC3)', async () => {
		const game = layData(melee, {
			units: { recruit: { new: true, name: 'Recruit' }, barracks: { trains: ['footman', 'rifleman', 'recruit'] } },
			removed: { units: ['rifleman'] }
		})
		expect(game.units.find((def) => def.id === 'recruit')).toMatchObject({ name: 'Recruit', kind: 'unit', stats: { health: 100 } })
		expect(game.units.some((def) => def.id === 'rifleman')).toBe(false)
		const world = await meleeWorld(undefined, { game })
		const barracks = world.spawn('barracks', PLAYER, { x: 24, z: 24 })
		world.step()
		world.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'recruit' })
		run(world, 30)
		expect([...world.entities.values()].filter((entity) => entity.owner === PLAYER && entity.def.id === 'recruit')).toHaveLength(1)
		// what still names the one taken out is the rules' check's to say, where
		const named = engine.checkRules(game).filter((problem) => problem.id === 'rifleman' && problem.level === 'error')
		expect(named.length).toBeGreaterThan(0)
		expect(named.map((problem) => problem.at)).toContainEqual({ kind: 'units', id: 'barracks', path: 'trains.1' })
	})

	it('is kept by the dev server in the game folder, merged, a null taking a field out', async () => {
		const root = await mkdtemp(join(tmpdir(), 'vg-data-'))
		try {
			await mkdir(join(root, 'src/games/test'), { recursive: true })
			const files = { ...engine, ...looksFile }
			const put = (query: string, body: unknown) => answer(files, root, 'PUT', `data?game=test&${query}`, JSON.stringify(body))
			expect((await put('kind=units&id=footman', { stats: { health: 500 } })).status).toBe(200)
			await put('kind=units&id=footman', { cost: { gold: 140 }, bounty: [1, 2] })
			await put('kind=abilities&id=slam', { cooldown: 4 })
			const read = async () => JSON.parse(await readFile(join(root, 'src/games/test/data.json'), 'utf8')) as unknown
			expect(await read()).toEqual({
				abilities: { slam: { cooldown: 4 } },
				units: { footman: { bounty: [1, 2], cost: { gold: 140 }, stats: { health: 500 } } }
			})
			const back = await put('kind=units&id=footman', { stats: { health: null } })
			expect(back.body).toEqual({ file: 'src/games/test/data.json', values: { bounty: [1, 2], cost: { gold: 140 } } })
			await put('kind=abilities&id=slam', { cooldown: null })
			expect(await read()).toEqual({ units: { footman: { bounty: [1, 2], cost: { gold: 140 } } } })
			expect((await answer(files, root, 'GET', 'data?game=test')).body).toEqual(await read())
			expect((await put('kind=weapons&id=x', {})).status).toBe(400)
			expect((await put('kind=units&id=../x', {})).status).toBe(400)
			expect((await put('kind=units&id=footman', { stats: { health: { deep: { er: { and: { deeper: { still: { more: 1 } } } } } } } })).status).toBe(
				400
			)
			expect((await put('kind=units&id=footman', [1])).status).toBe(400)
			// a definition taken out, what the file said of it gone, and put back (campaign plan RC3)
			await put('kind=units&id=knight', { name: 'Knight' })
			await answer(files, root, 'PUT', 'data?game=test&kind=units&id=knight&removed=1', '')
			expect(((await read()) as { removed: unknown; units: Record<string, unknown> }).removed).toEqual({ units: ['knight'] })
			expect(((await read()) as { units: Record<string, unknown> }).units.knight).toBeUndefined()
			await answer(files, root, 'PUT', 'data?game=test&kind=units&id=knight&removed=0', '')
			expect((await read()) as object).not.toHaveProperty('removed')
			// a list of things whole, and a place of it changed after (campaign plan RC2)
			await put('kind=abilities&id=bolt', {
				effects: [
					{ type: 'damage', amount: 5 },
					{ type: 'buff', buff: 'stun' }
				]
			})
			await put('kind=abilities&id=bolt', { effects: { 0: { amount: 9 } } })
			expect((await read()) as { abilities: unknown }).toMatchObject({
				abilities: {
					bolt: {
						effects: [
							{ type: 'damage', amount: 9 },
							{ type: 'buff', buff: 'stun' }
						]
					}
				}
			})
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})
