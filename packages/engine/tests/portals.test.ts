/**
 * Portals (review RV95, `portalsPack`): a unit told to a waygate walks in and comes out where it leads (a point of the
 * map, as the editor's field keeps it, or a place said in code); a town portal takes a hero and its army home
 */
import { describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	createMap,
	createWorldFromMap,
	type Rules,
	MAP_NEUTRAL,
	portalUsed,
	setWaygate,
	townPortal,
	type UnitTypeDef,
	waygate,
	portalsPack
} from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'

const footman: UnitTypeDef = { id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, sight: 10, stats: { health: 400, moveSpeed: 5 } }
const gateType: UnitTypeDef = {
	id: 'waygate',
	name: 'Waygate',
	kind: 'building',
	radius: 1.5,
	sight: 4,
	footprint: { w: 3, d: 3 },
	stats: { health: 1000 },
	invulnerable: true,
	waygate: true
}
const hall: UnitTypeDef = { ...gateType, id: 'hall', name: 'Town Hall', waygate: undefined, invulnerable: undefined }
const scroll: AbilityDef = {
	id: 'townPortal',
	name: 'Town Portal',
	target: 'point',
	range: Infinity,
	effects: [{ type: 'townPortal', radius: 5, count: 2 }]
}
const game: Rules = {
	id: 'portals',
	name: 'Portals',
	units: [footman, gateType, hall],
	abilities: [scroll],
	victory: null,
	packs: [portalsPack()]
}

const near = (a: { x: number; z: number }, b: { x: number; z: number }, by = 2) => Math.hypot(a.x - b.x, a.z - b.z) < by

describe('the portals pack', () => {
	it('takes a unit told to a waygate where the map’s field says it leads', async () => {
		const map = createMap({ name: 'Gates', width: 64, depth: 64, players: 2, game: 'portals' })
		map.points.push({ id: 5, name: 'east', x: 50, z: 50, facing: 0 })
		map.objects.push({ id: 1, type: 'waygate', owner: MAP_NEUTRAL, x: 20, z: 10, facing: 0, scale: 1, data: { 'core.waygate': 5 } })
		const world = await createWorldFromMap({ map, rules: game, seed: 1 })
		const gate = [...world.entities.values()].find((entity) => entity.def.id === 'waygate')!
		expect(gate.get(waygate)).toBe('east')
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		const told: unknown[] = []
		world.events.on(portalUsed, (event) => told.push(event))
		run(world, 0.1)
		world.issue({ type: 'smart', player: 1, entities: [unit.id], point: gate.pos, target: gate.id })
		run(world, 6, () => near(unit.pos, { x: 50, z: 50 }))
		expect(near(unit.pos, { x: 50, z: 50 })).toBe(true)
		expect(told).toHaveLength(1)
		world.dispose()
	})

	it('leads where code says, and is walked up to like any building once shut', async () => {
		const world = await testWorld(game, { size: 64 })
		const gate = world.spawn('waygate', 0, { x: 20, z: 10 })
		setWaygate(gate, { x: 40, z: 40 })
		const unit = world.spawn('footman', 1, { x: 10, z: 10 })
		run(world, 0.1)
		order(world, [unit], { type: 'move', target: gate.id })
		world.step()
		expect(unit.currentOrder?.type).toBe('enterWaygate')
		run(world, 6, () => near(unit.pos, { x: 40, z: 40 }))
		expect(near(unit.pos, { x: 40, z: 40 })).toBe(true)
		setWaygate(gate, null)
		order(world, [unit], { type: 'move', target: gate.id })
		run(world, 8)
		expect(near(unit.pos, gate.pos, 4)).toBe(true)
		world.dispose()
	})

	it('takes the caster and as many of its units around it as it says to its side’s hall nearest the aim', async () => {
		const world = await testWorld(game, { size: 64 })
		world.spawn('hall', 1, { x: 50, z: 50 })
		world.spawn('hall', 1, { x: 50, z: 10 })
		const hero = world.spawn('footman', 1, { x: 10, z: 30 })
		const near1 = world.spawn('footman', 1, { x: 11, z: 30 })
		const near2 = world.spawn('footman', 1, { x: 10, z: 32 })
		const far = world.spawn('footman', 1, { x: 13.5, z: 30 })
		const enemy = world.spawn('footman', 2, { x: 9, z: 30 })
		hero.addAbility({ id: 'townPortal', level: 1, cooldown: 0, autocast: false })
		order(world, [hero], { type: 'cast', ability: 'townPortal', point: { x: 45, z: 45 } })
		run(world, 1)
		for (const unit of [hero, near1, near2]) expect(near(unit.pos, { x: 50, z: 50 }, 5)).toBe(true)
		expect(near(far.pos, { x: 13.5, z: 30 })).toBe(true)
		expect(near(enemy.pos, { x: 9, z: 30 })).toBe(true)
		// in code: none for a side with no home
		expect(townPortal(world, enemy, enemy.pos)).toEqual([])
		world.dispose()
	})
})
