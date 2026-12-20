/**
 * Mods: changes made on top of a game, put together with it before anyone plays. Rush here is one of every kind of
 * change, on the fixture game (as the example's Gold Rush is on melee)
 */
import { bounty as bountyEvent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	composeGame,
	createRegistry,
	createWorld,
	defineComponent,
	defineHook,
	earn,
	foliagePack,
	ignite,
	gameHash,
	HEROES,
	type HeroesPack,
	type System,
	heroesPack,
	type Rules,
	loadWorld,
	type ModDef,
	saveWorld,
	satisfies
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, whose saves outlive a patch (`Rules.saves`) */
const fixture: Rules = { ...fixtureGame(), saves: { version: 1, migrate: {} } }

/** Gold that comes in by itself: 5 for every hall a player has, every ten seconds */
const trickle: System = {
	name: 'rush.trickle',
	phase: 'resolve',
	every: 300,
	update(world) {
		for (const player of world.players.values()) {
			let halls = 0
			for (const entity of world.index.ownedBy(player.id)) if (entity.operational && entity.def.id === 'hall') halls++
			if (halls) earn(player.resources, 'gold', 5 * halls)
		}
	}
}

/**
 * Rush: the fixture with more of everything. Rules (a bigger army, one more hero), unit types (cheaper workers,
 * richer mines), a hook in the place of the engine's (kills pay double bounty) and a system of its own (`trickle`)
 */
const rush: ModDef = {
	id: 'rush',
	name: 'Rush',
	version: '1.0.0',
	requires: ['fixture@^1'],
	apply(game) {
		game.settings({ supply: { max: 150 } })
		game.packs.override(HEROES, (pack) => heroesPack({ ...(pack as HeroesPack).options, maxHeroes: 4 }))
		game.units.override('worker', (def) => ({ ...def, cost: { ...def.cost, gold: 25 } }))
		game.units.override('mine', (def) => ({ ...def, resource: { ...def.resource!, amount: def.resource!.amount * 2 } }))
		game.hooks.add(
			defineHook({
				hook: 'death',
				id: 'bounty',
				run(world, { entity, killer }) {
					const { bounty } = entity.def
					const { currency } = world.registry
					if (!bounty || !currency || !killer || !world.areEnemies(killer.owner, entity.owner)) return
					const amount = world.rng.int(bounty[0], bounty[1]) * 2
					earn(world.player(killer.owner).resources, currency, amount)
					world.events.emit(bountyEvent, { entity, player: killer.owner, amount })
				}
			})
		)
		game.addSystem(trickle)
	}
}

const PLAYER = 1
const CREEPS = 3

const world = (game: Rules) =>
	createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 0, lumber: 0 } },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.4, 0.3, 0.2], creeps: true }
		]
	})

/** A mod that does one thing to a unit type */
const tweak = (id: string, unit: string, requires: string[] = ['fixture']): ModDef =>
	({ id, version: '1.0.0', requires, apply: (game) => game.units.override(unit, { name: `${unit} of ${id}` }) })

describe('a mod', () => {
	it('changes a game into another, and leaves the game as it was', async () => {
		const game = composeGame(fixture, [rush])
		expect(game.id).toBe('fixture+rush')
		expect(game.mods).toEqual([{ id: 'rush', version: '1.0.0' }])
		const registry = createRegistry(game)
		expect(registry.settings.supply.max).toBe(150)
		expect(registry.unit('worker').cost).toEqual({ gold: 25 })
		expect(registry.unit('mine').resource!.amount).toBe(20000)
		// the fixture itself is untouched
		expect(createRegistry(fixture).unit('worker').cost).toEqual({ gold: 50 })
		expect(fixture.units.find((unit) => unit.id === 'worker')!.cost).toEqual({ gold: 50 })
	})

	it('can put a hook in the place of the engine’s, and add a system of its own', async () => {
		// double bounty: the same kill, with the same seed, in the fixture and in Rush
		const bounty = async (game: Rules) => {
			const w = await world(game)
			w.kill(w.spawn('creep', CREEPS, { x: 40, z: 40 }), w.spawn('soldier', PLAYER, { x: 38, z: 40 }))
			return w.player(PLAYER).resources.gold
		}
		const plain = await bounty(fixture)
		expect(plain).toBeGreaterThan(0)
		expect(await bounty(composeGame(fixture, [rush]))).toBe(plain * 2)

		const w = await world(composeGame(fixture, [rush]))
		w.spawn('hall', PLAYER, { x: 20, z: 20 })
		// and the hall brings in 5 every ten seconds: at the start, and ten seconds in
		run(w, 10.1)
		expect(w.player(PLAYER).resources.gold).toBe(10)
	})

	it('is applied after what it requires, whatever order it is given in', () => {
		const base: ModDef = {
			id: 'base',
			version: '1.2.0',
			requires: ['fixture@^1'],
			apply: (game) => game.units.override('soldier', { name: 'Guard' })
		}
		const onTop: ModDef = {
			id: 'onTop',
			version: '1.0.0',
			requires: ['base@^1.1'],
			apply: (game) => game.units.override('soldier', (def) => ({ ...def, name: `${def.name} captain` }))
		}
		const game = composeGame(fixture, [onTop, base])
		expect(game.id).toBe('fixture+base+onTop')
		expect(createRegistry(game).unit('soldier').name).toBe('Guard captain')
	})

	it('that is missing, or of a version that does not fit, or that needs itself, is said so', () => {
		expect(() => composeGame(fixture, [tweak('a', 'soldier', ['nope'])])).toThrow(/"a" requires "nope", which is not there/)
		expect(() => composeGame(fixture, [tweak('a', 'soldier', ['fixture@^2'])])).toThrow(/requires fixture \^2, and it is 1\.0\.0/)
		const a = tweak('a', 'soldier', ['b'])
		const b = tweak('b', 'archer', ['a'])
		expect(() => composeGame(fixture, [a, b])).toThrow(/circle: a → b → a/)
		expect(() => composeGame(fixture, [a, a])).toThrow(/"a" is there twice/)
	})

	it('that changes what another changes, without knowing of it, is a conflict told before anyone plays', () => {
		expect(() => composeGame(fixture, [tweak('a', 'soldier'), tweak('b', 'soldier')])).toThrow(
			/unit type "soldier": changed by "a" and by "b", and neither requires the other/
		)
		// one that builds on the other may
		expect(() => composeGame(fixture, [tweak('a', 'soldier'), tweak('b', 'soldier', ['a'])])).not.toThrow()
		// different things are no conflict
		expect(() => composeGame(fixture, [tweak('a', 'soldier'), tweak('b', 'archer')])).not.toThrow()
	})

	it('cannot add what is there or change what is not', () => {
		const adding: ModDef = { id: 'adding', version: '1.0.0', apply: (game) => game.units.add(game.units.get('soldier')!) }
		const changing: ModDef = { id: 'changing', version: '1.0.0', apply: (game) => game.units.override('dragon', {}) }
		expect(() => composeGame(fixture, [adding])).toThrow(/"soldier" is in the game already: override it instead/)
		expect(() => composeGame(fixture, [changing])).toThrow(/"dragon" is not in the game/)
	})

	it('can take out the engine’s hooks and systems, and set what the game has one of', async () => {
		const quiet: ModDef = {
			id: 'quiet',
			version: '1.0.0',
			apply(game) {
				game.withoutHook('bounty')
				game.withoutSystem('victory')
				game.set('day', undefined)
				game.set('victory', null)
			}
		}
		const w = await world(composeGame(fixture, [quiet]))
		expect(w.hooks.handlers('death')).not.toContain('bounty')
		expect(w.systems.map((system) => system.name)).not.toContain('victory')
		expect(w.registry.day).toBeNull()
	})

	it('can add a layer of cells, and grass that burns on it', async () => {
		const grassy: ModDef = {
			id: 'grassy',
			version: '1.0.0',
			apply(game) {
				game.cellLayers.add({ id: 'grass', name: 'Grass', values: [{ value: 1, name: 'Meadow', foliage: { flammable: 1 } }] })
				game.packs.add(foliagePack({ layer: 'grass' }))
			}
		}
		const modded = composeGame(fixture, [grassy])
		expect(fixture.cellLayers?.some((def) => def.id === 'grass') ?? false).toBe(false)
		const w = await world(modded)
		expect(w.registry.cellLayers.map((def) => def.id)).toContain('grass')
		w.setCells('grass', { kind: 'circle', x: 10, z: 10, radius: 3 }, 1)
		expect(ignite(w, 'grass', { kind: 'circle', x: 10, z: 10, radius: 1 }).length).toBeGreaterThan(0)
		expect(() => composeGame(modded, [{ ...grassy, id: 'again' }])).toThrow(/layer of cells "grass" is in the game already/)
	})
})

describe('the version of a game', () => {
	it('is told by its hash: the same for the same game and mods, another for any change', () => {
		const once = gameHash(composeGame(fixture, [rush]))
		expect(gameHash(composeGame(fixture, [rush]))).toBe(once)
		expect(gameHash(composeGame(fixture, [{ ...rush, version: '1.0.1' }]))).not.toBe(once)
		expect(gameHash(fixture)).not.toBe(once)
	})

	it('is the same in every process: a component is its id, not the number its process gave it (bug 18)', () => {
		// a server's entry defines more of the engine's components before the game's than a player's page does, so the
		// same component has another number on each side
		const own = defineComponent({ id: 'test.bugEighteen', default: () => 0 })
		const here: Rules = { ...fixture, components: [own] }
		const elsewhere: Rules = { ...fixture, components: [{ ...own, slot: own.slot + 3 }] }
		expect(gameHash(elsewhere)).toBe(gameHash(here))
		expect(gameHash(elsewhere, { code: false })).toBe(gameHash(here, { code: false }))
		// and the component itself is still the game's: another one is another game
		expect(gameHash({ ...fixture, components: [defineComponent({ id: 'test.bugEighteenToo' })] })).not.toBe(gameHash(here))
	})

	it('is checked when a save is loaded', async () => {
		const modded = composeGame(fixture, [rush])
		const w = await world(modded)
		const save = saveWorld(w)
		expect(save.hash).toBe(createRegistry(modded).hash)
		// another game altogether, by its id
		await expect(loadWorld(save, { rules: fixture })).rejects.toThrow(/made with the game "fixture\+rush"/)
		// the same game with another version of the mod: other rules. A game that says nothing of its saves refuses it;
		// this one, whose saves outlive a patch (`Rules.saves`), loads it
		const newer = composeGame(fixture, [{ ...rush, version: '1.1.0' }])
		await expect(loadWorld({ ...save, version: 1 }, { rules: { ...newer, saves: undefined } })).rejects.toThrow(/another version/)
		expect(saveWorld(await loadWorld(save, { rules: newer })).hash).toBe(createRegistry(newer).hash)
		expect((await loadWorld(save, { rules: modded })).registry.settings.supply.max).toBe(150)
	})

	it('ranges: one version, or from one on within its major version', () => {
		expect(satisfies('1.2.3', '1.2.3')).toBe(true)
		expect(satisfies('1.2.4', '1.2.3')).toBe(false)
		expect(satisfies('1.3.0', '^1.2')).toBe(true)
		expect(satisfies('1.1.9', '^1.2')).toBe(false)
		expect(satisfies('2.0.0', '^1.2')).toBe(false)
	})
})
