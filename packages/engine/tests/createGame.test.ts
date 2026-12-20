/**
 * `createGame` (E2E plan AP4): one root object a game is registered on, whose rules (`toRules()`) are the module a
 * hand would have written, whose mission parts take ids made of the game's and the mission's, whose view is fetched
 * only as it is asked for, and which the hosts take in the place of the module
 */
import {
	createGame,
	createMap,
	defineComponent,
	defineEvent,
	type Rules,
	entityDied,
	hotGame,
	hotRules,
	isGame,
	rulesOf,
	type UnitTypeDef
} from '@v12-engine/engine'
import { mapMode } from '@v12-engine/engine/server'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it, vi } from 'vitest'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 10 }
const hall: UnitTypeDef = { id: 'hall', name: 'Hall', kind: 'building', radius: 2, footprint: { w: 4, d: 4 }, stats: { health: 1500 }, sight: 8 }

/** A small map of the game with a start for each of two players */
function field(name = 'Field', types: string[] = ['hall']) {
	const map = createMap({ name, width: 24, depth: 24, players: 2, game: 'td' })
	map.players[0].start = { x: 6, z: 6 }
	map.players[1].start = { x: 18, z: 18 }
	map.objects = types.map((type, i) => ({ id: i + 1, type, owner: 1, x: 6 + i * 3, z: 10, facing: 0, scale: 1 }))
	return map
}

describe('createGame', () => {
	it('makes the module a hand would have written: toRules() equals it, and is the same object each time', () => {
		const waves = defineComponent<number>({ id: 'td.waves', default: () => 0 })
		const waveCame = defineEvent<{ wave: number }>({ id: 'td.waveCame' })
		const game = createGame({ id: 'td', name: 'Tower defense', victory: null })
		expect(game.unit(scout)).toBe(scout)
		game.unit(hall)
		game.component(waves)
		game.event(waveCame)
		game.settings({ supply: { max: 50 } }).settings({ fog: { explored: 'nothing' } })
		const byHand: Rules = {
			id: 'td',
			name: 'Tower defense',
			victory: null,
			units: [scout, hall],
			components: [waves],
			events: [waveCame],
			settings: { supply: { max: 50 }, fog: { explored: 'nothing' } }
		}
		const rules = game.toRules()
		expect(rules).toEqual(byHand)
		expect(game.toRules()).toBe(rules)
		// what is registered after is put into the same object
		game.unit({ ...scout, id: 'runner' })
		expect(game.toRules()).toBe(rules)
		expect(rules.units.map((unit) => unit.id)).toEqual(['scout', 'hall', 'runner'])
		// a whole module is a game too
		expect(createGame(byHand).toRules()).toEqual(byHand)
		expect(isGame(game)).toBe(true)
		expect(isGame(rules)).toBe(false)
		expect(rulesOf(game)).toBe(rules)
	})

	it('takes a new version of the module it was made of, or of itself, into the rules the hosts hold (hot reload)', () => {
		const written: Rules = { id: 'td', name: 'Tower defense', units: [scout] }
		const game = createGame(written)
		const rules = game.toRules()
		// the module's own file saved: `hotRules` on it, as its module's accept does
		hotRules(undefined, written, { id: 'td', name: 'Tower defense', units: [{ ...scout, sight: 12 }] })
		expect(game.toRules()).toBe(rules)
		expect(rules.units[0].sight).toBe(12)
		// the file that makes the game saved: `hotGame` with the new module's game
		hotGame(undefined, game, createGame({ id: 'td', name: 'Tower defense', units: [{ ...scout, sight: 14 }] }))
		expect(rules.units[0].sight).toBe(14)
	})

	it("derives the ids of a mission's parts, its listeners' and its hooks' from the game's and the mission's", () => {
		const game = createGame({ id: 'td', name: 'Tower defense', units: [scout] })
		const homecoming = game.mission('homecoming', (m) => {
			const raze = m.objective({ id: 'raze', text: 'Raze the camp' })
			expect(raze.id).toBe('td.homecoming.raze')
			expect(m.sequence({ id: 'briefing', steps: [] }).id).toBe('td.homecoming.briefing')
			expect(m.timer({ id: 'reinforcements', run: () => {} }).id).toBe('td.homecoming.reinforcements')
			expect(m.component({ id: 'parley', default: () => ({}) }).id).toBe('td.homecoming.parley')
			m.on(entityDied, () => {})
			m.on(entityDied, () => {})
			m.on(entityDied, () => {}, { id: 'hallFell' })
			m.before('death', () => {})
		})
		game.after('afterDamage', () => {})
		expect(homecoming.id).toBe('td.homecoming')
		expect(homecoming.idOf('gate')).toBe('td.homecoming.gate')
		const rules = game.toRules()
		expect(rules.sequences?.map((sequence) => sequence.id)).toEqual(['td.homecoming.briefing'])
		expect(rules.timers?.map((timer) => timer.id)).toEqual(['td.homecoming.reinforcements'])
		expect(rules.components?.map((component) => component.id)).toEqual(['td.homecoming.parley'])
		expect(rules.listeners?.map((listener) => listener.id)).toEqual([
			`td.homecoming.on.${String(entityDied.id)}`,
			`td.homecoming.on.${String(entityDied.id)}.2`,
			'td.homecoming.hallFell'
		])
		expect(rules.hooks?.map(({ id, priority }) => [id, priority])).toEqual([
			['td.homecoming.before.death', -1],
			['td.after.afterDamage', 1]
		])
		expect(() => game.mission('homecoming', () => {})).toThrow(/given twice/)
	})

	it('finds what does not fit: a type a map places that no unit type is, an id given twice', async () => {
		const game = createGame({ id: 'td', name: 'Tower defense' })
		game.unit(scout)
		game.unit(hall)
		game.maps({ field: field('Field', ['hall']), later: () => Promise.resolve(field('Later', ['scout'])) })
		expect(await game.check()).toEqual([])
		game.unit({ ...scout, name: 'Another scout' })
		game.maps({ field: field('Field', ['hall', 'tower']), broken: () => Promise.resolve(field('Broken', ['barracks'])) })
		const problems = await game.check()
		expect(problems.map(({ level, where, id }) => [level, where, id])).toEqual(
			expect.arrayContaining([
				['error', 'units', 'scout'],
				['error', 'maps.field.objects', 'tower'],
				['error', 'maps.broken.objects', 'barracks']
			])
		)
	})

	it('fetches its view only as it is asked for, once, from a module or as given', async () => {
		const view = { units: { looks: {} } }
		const fetch = vi.fn(() => Promise.resolve({ view }))
		const game = createGame({ id: 'td', name: 'Tower defense', units: [scout] }).view(fetch)
		expect(game.hasView).toBe(true)
		game.toRules()
		expect(fetch).not.toHaveBeenCalled()
		expect(await game.toView()).toBe(view)
		expect(await game.toView()).toBe(view)
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(await createGame({ id: 'a', name: 'A' }).view(() => Promise.resolve({ default: view })).toView()).toBe(view)
		expect(await createGame({ id: 'b', name: 'B' }).view(view).toView()).toBe(view)
		await expect(createGame({ id: 'c', name: 'C' }).toView()).rejects.toThrow(/has no view/)
	})

	it('knows a map given as a loader among its maps once it is fetched, in the rules the hosts hold already', async () => {
		const game = createGame({ id: 'td', name: 'Tower defense', units: [scout, hall], victory: null })
		const later = field('Later')
		game.maps({ field: field('Field'), later: () => Promise.resolve(later) })
		const rules = game.toRules()
		expect(rules.maps?.map((map) => map.name)).toEqual(['Field'])
		await game.loadMap('later')
		// the same rules, which a save of a game on it reads its ground from
		expect(game.toRules()).toBe(rules)
		expect(rules.maps?.map((map) => map.name)).toEqual(['Field', 'Later'])
		expect(rules.maps?.[1]).toBe(later)
		// once, however often it is fetched
		await game.loadMap('later')
		expect(rules.maps).toHaveLength(2)
	})

	it("is what the hosts take: testWorld plays its rules, mapMode runs its start and the mission of the map's", async () => {
		const started: string[] = []
		const game = createGame({ id: 'td', name: 'Tower defense', units: [scout, hall], victory: null })
		game.onStart((world, { map }) => {
			started.push(`game on ${map?.name}`)
			for (const player of map?.players ?? []) if (player.start) world.spawn('scout', player.id, player.start)
		})
		game.mission('siege', (m) => m.plays('fort').onStart((_world, { fresh }) => void started.push(`siege, fresh: ${fresh}`)))
		game.maps({ field: field('Field'), fort: field('The Fort') })

		const world = await testWorld(game)
		const unit = world.spawn('scout', 1, { x: 10, z: 10 })
		run(world, 1)
		expect(unit.alive).toBe(true)
		world.dispose()

		const mode = mapMode(game, await game.loadMap('fort'))
		const made = await mode.makeWorld({})
		expect(started).toEqual(['game on The Fort', 'siege, fresh: true'])
		expect([...made.units.values()].filter((entity) => entity.def.id === 'scout')).toHaveLength(2)
		made.dispose()

		started.length = 0
		const other = await mapMode(game, await game.loadMap('field')).makeWorld({})
		expect(started).toEqual(['game on Field'])
		other.dispose()
	})
})
