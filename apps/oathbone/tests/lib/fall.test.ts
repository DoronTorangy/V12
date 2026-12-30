/** Kingdoms that fall: what burns and comes down when, what is left of it, what a save keeps */
import { loadWorld, type MapDoodad, saveWorld, type World } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { type Act, bringDown, burn, cameDown, type FallStep, fallStep, signal, smoke, standing, timetable } from '../../src/game/lib/fall'
import { rules } from '../../src/game/rules'
import { ALLY } from '../../src/ids'
import { play, worldOf } from './world'

const house = (id: number, x: number, z: number, more: Partial<MapDoodad> = {}): MapDoodad => ({
	id,
	model: 'harrowfell/fisher_house_1',
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	blocks: 'walk',
	radius: 2,
	name: `house ${id}`,
	...more
})
const street = [1, 2, 3, 4, 5].map((id) => house(id, 8 + id * 8, 12))

async function town(doodads: MapDoodad[] = street) {
	const world = await worldOf({ doodads })
	const steps: FallStep[] = []
	world.events.on(fallStep, (step) => steps.push(step))
	const fell: (string | undefined)[] = []
	world.events.on(cameDown, ({ name }) => fell.push(name))
	return { world, steps, fell }
}
const models = (world: World) => world.map.doodads.map(({ model }) => model)
const wayOpen = (world: World, x: number, z: number) => world.terrain.blocked[Math.floor(z) * world.terrain.width + Math.floor(x)] === 0

it('burns a street one house after another, from one end', async () => {
	const { world, steps, fell } = await town()
	burn(world, 'house *', { over: 60, from: { x: 0, z: 12 }, lasts: 20 })
	play(world, 2)
	expect(steps.map(({ id, step }) => [id, step])).toEqual([[1, 'cracked']])
	expect(standing(world, 'house *')).toBe(5)
	play(world, 120)
	expect(fell).toHaveLength(5)
	expect(fell[0]).toBe('house 1')
	expect(fell[4]).toBe('house 5')
	expect(steps.filter(({ id }) => id === 3).map(({ step }) => step)).toEqual(['cracked', 'burning', 'falling', 'down'])
	// nothing of the houses is left but what they were made of, and one walks where a wall was
	expect(models(world)).not.toContain('harrowfell/fisher_house_1')
	expect(models(world).length).toBeGreaterThan(20)
	expect(wayOpen(world, 17.5, 12)).toBe(true)
	expect(wayOpen(world, 48, 12)).toBe(false)
	expect(standing(world, 'house *')).toBe(0)
})

it('brings down at once what is told to fall while it burns', async () => {
	const { world, steps, fell } = await town()
	burn(world, 'house *', { over: 1, lasts: 200 })
	play(world, 40)
	expect(fell).toEqual([])
	bringDown(world, 'house *', { over: 2 })
	expect(standing(world, 'house *')).toBe(0)
	play(world, 8)
	expect(fell).toHaveLength(5)
	expect(steps.filter(({ id, step }) => id === 2 && step === 'burning')).toHaveLength(1)
})

it('leaves nothing of what slides or sinks but beams on the water', async () => {
	const { world, fell } = await town([house(1, 16, 12), house(2, 40, 12)])
	const { terrain } = world
	// (the second stands in a lake)
	for (let z = 4; z < 20; z++) for (let x = 32; x < 48; x++) terrain.water[z * terrain.width + x] = 1
	bringDown(world, 'house *', { how: 'sink' })
	play(world, 20)
	expect(fell).toHaveLength(2)
	const left = world.map.doodads
	expect(left.length).toBeGreaterThan(0)
	expect(left.every(({ model, x }) => model.startsWith('wilds/log_') && x > 32)).toBe(true)
	expect(wayOpen(world, 16, 12)).toBe(true)
})

it('leaves the ends of a bridge, and lets nobody over where it was', async () => {
	const { world } = await town([
		{ ...house(1, 32, 32), model: 'harrowfell/bridge_stone', blocks: undefined, bridge: true, radius: 5, name: 'bridge' }
	])
	bringDown(world, 'bridge')
	play(world, 20)
	const left = world.map.doodads
	expect(left.filter(({ model }) => model.includes('ruin_column'))).toHaveLength(4)
	expect(left.some(({ model }) => model.includes('log'))).toBe(false)
	expect(left.some(({ blocks, bridge }) => blocks || bridge)).toBe(false)
})

it('goes by the clock, by signals, and by what has come down', async () => {
	const { world, fell } = await town()
	const acts: Act[] = [
		{ at: 5, fall: 'house 1' },
		{ when: 'house 1', after: 4, fall: 'house 2', how: 'topple', to: { x: 60, z: 12 } },
		{ when: 'the wall', smoke: 'house 3' }
	]
	timetable(world, acts)
	play(world, 4)
	expect(fell).toEqual([])
	play(world, 9)
	expect(fell).toEqual(['house 1'])
	play(world, 9)
	expect(fell).toEqual(['house 1', 'house 2'])
	signal(world, 'the wall')
	play(world, 40)
	// what only smokes stands
	expect(standing(world, 'house *')).toBe(3)
	expect(fell).toHaveLength(2)
})

it('takes the buildings of a region with its houses', async () => {
	const { world, fell } = await town([house(1, 34, 50, { name: undefined })])
	const hall = world.spawn('gravefurnace', ALLY, { x: 24, z: 24 })
	burn(world, { kind: 'rect', x: 32, z: 32, width: 60, depth: 60 }, { lasts: 6 })
	play(world, 14)
	expect(hall.health).toBeLessThan(hall.maxHealth * 0.6)
	play(world, 20)
	expect(hall.alive).toBe(false)
	expect(fell).toHaveLength(2)
	expect(world.map.doodads.some(({ x, z }) => Math.hypot(x - 24, z - 24) < 4)).toBe(true)
})

it('sends those who live there running, until they are out of it', async () => {
	const { world } = await town()
	burn(world, 'house 3', { lasts: 60, people: { who: ['salt_villager_1', 'salt_villager_3'], to: { x: 32, z: 30 }, owner: ALLY, each: 3 } })
	const people = () => [...world.units.values()].filter(({ alive, owner }) => alive && owner === ALLY).length
	play(world, 14, () => people() > 0)
	expect(people()).toBeGreaterThan(0)
	play(world, 30)
	expect(people()).toBe(0)
})

it('nobody who cannot fight stays beside a fire', async () => {
	const { world } = await town()
	const one = world.spawn('salt_villager_2', ALLY, { x: 32, z: 16 })
	burn(world, 'house 3', { lasts: 40 })
	play(world, 20)
	expect(Math.hypot(one.pos.x - 32, one.pos.z - 12)).toBeGreaterThan(7)
})

it('goes on from a save where it was', async () => {
	const { world, fell } = await town()
	timetable(world, [{ at: 1, burn: 'house *', over: 20, lasts: 15 }])
	play(world, 18)
	const loaded = await loadWorld(saveWorld(world), { rules: rules.toRules() })
	play(world, 50)
	play(loaded, 50)
	expect(fell).toHaveLength(5)
	expect(loaded.map.doodads).toEqual(world.map.doodads)
	smoke(loaded, 'house 1')
})

it('goes through the models of its steps, and changes the ways once', async () => {
	const { world, steps } = await town([house(1, 30, 30, { model: 'harrowfell/farmhouse_1.glb', radius: 1.9 }), house(2, 46, 30)])
	const looks = new Set<string>()
	/** How often the cells people walk on changed while each of them came down */
	let [cuts, last] = [0, world.terrain.blocked.join('')]
	burn(world, 'house *', { over: 0, lasts: 8 })
	for (let i = 0; i < 50 * 6; i++) {
		play(world, 1 / 6)
		for (const { id, model } of world.map.doodads) if (id === 1) looks.add(model)
		const now = world.terrain.blocked.join('')
		if (now !== last) cuts++
		last = now
	}
	expect(steps.filter(({ step }) => step === 'down')).toHaveLength(2)
	expect([...looks]).toEqual(['harrowfell/farmhouse_1.glb', 'harrowfell/farmhouse_1_burning.glb', 'harrowfell/farmhouse_1_ruin.glb'])
	expect(cuts).toBeLessThanOrEqual(2)
	// what is left of its walls keeps people off, and the rest is open
	expect(wayOpen(world, 30, 30)).toBe(false)
	expect(wayOpen(world, 33.2, 30)).toBe(true)
	expect(wayOpen(world, 46, 30)).toBe(false)
})

it('never changes the scenery for two things in one tick, however many are told at once', async () => {
	const { world, steps, fell } = await town([...street, ...street.map((each) => ({ ...each, id: each.id + 5, name: `house ${each.id + 5}`, z: 30 }))])
	const ticks = new Map<number, number>()
	world.events.on(fallStep, ({ step }) => {
		// (a fall and what is left of it are told by a step of their own; smoke changes nothing)
		if (step === 'burning' || step === 'falling' || step === 'down') ticks.set(world.tick, (ticks.get(world.tick) ?? 0) + 1)
	})
	burn(world, 'house *', { over: 0, lasts: 3 })
	play(world, 40)
	expect(fell).toHaveLength(10)
	expect(Math.max(...ticks.values())).toBe(1)
	expect(steps.filter(({ step }) => step === 'burning')).toHaveLength(10)
})
