/**
 * The computers of Book II (T22), tested with no page on small grounds of their own: each seated as the mission seats
 * it, told what the mission tells it, and watched as it thinks (`watchComputer`)
 */
import { createMap, createWorldFromMap, type GameMap, type World } from '@v12-engine/engine'
import { run, watchComputer } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { bandBrain, blockadeBrain, cuttersBrain, harvestBrain, legionBrain, spireAgentsBrain } from '../src/game/ai/b2'
import { lightHearth } from '../src/game/systems/hearth'
import { loadBoat } from '../src/game/systems/boats'
import { ENEMY, PLAYER, rules, UNIT } from '../src/rules'

let world: World
afterEach(() => world?.dispose())

async function ground(more: (map: GameMap) => void = () => {}, size = 96): Promise<World> {
	const map = createMap({ width: size, depth: size, game: 'warden', name: 'Brains test' })
	more(map)
	world = await createWorldFromMap({ map, rules, seed: 15 })
	return world
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('the computers of Book II', () => {
	it('dig at the nearest cut, fight a Warden who comes down, and ride off when the tide is told', async () => {
		await ground()
		for (let z = 30; z < 60; z++) world.spawn(UNIT.dyke, PLAYER, { x: 40.5, z: z + 0.5 })
		const riders = [0, 1, 2].map((i) => world.spawn(UNIT.pickRider, ENEMY, { x: 60, z: 40 + i * 2 }))
		world.computers.seat(ENEMY, { brain: cuttersBrain })
		world.computers.tell(ENEMY, 'cuts', { cuts: [{ x: 40.5, z: 45 }] })
		const watch = watchComputer(world, ENEMY)
		run(world, 12)
		watch.assert()
		expect(watch.decisions.some((decision) => /digs at the dyke/.test(decision.line))).toBe(true)
		const dug = [...world.units.values()].filter((each) => each.def.id === UNIT.dyke && each.health < each.maxHealth)
		expect(dug.length).toBeGreaterThan(0)
		world.computers.tell(ENEMY, 'tide', { away: { x: 80, z: 45 } })
		// those who dug through ride round the dyke's end
		run(world, 20)
		expect(riders.every((each) => each.pos.x > 70)).toBe(true)
		watch.stop()
	})

	it('keep the galleys on their loops, off after a boat they see; Vey’s galley after nobody', async () => {
		await ground((map) => map.water.fill(2))
		const galley = world.spawn(UNIT.galley, ENEMY, { x: 20, z: 20 })
		const vey = world.spawn(UNIT.vey, ENEMY, { x: 70, z: 70 })
		world.computers.seat(ENEMY, { brain: blockadeBrain })
		world.computers.tell(ENEMY, 'loops', {
			loops: [
				{
					unit: galley.id,
					points: [
						{ x: 20, z: 20 },
						{ x: 20, z: 50 }
					]
				},
				{
					unit: vey.id,
					points: [
						{ x: 70, z: 70 },
						{ x: 50, z: 70 }
					]
				}
			]
		})
		const watch = watchComputer(world, ENEMY)
		run(world, 10)
		expect(galley.pos.z).toBeGreaterThan(30)
		const boat = world.spawn(UNIT.rowboat, PLAYER, { x: 30, z: 45 })
		loadBoat(boat, 20)
		world.spawn(UNIT.rowboat, PLAYER, { x: 60, z: 70 })
		run(world, 8)
		watch.assert()
		expect(watch.decisions.some((decision) => new RegExp(`galley ${galley.id} goes to board`).test(decision.line))).toBe(true)
		expect(watch.decisions.some((decision) => new RegExp(`galley ${vey.id}`).test(decision.line))).toBe(false)
		watch.stop()
	})

	it('hide the Spire’s agents in the alcoves, and run the one with the map for the way out', async () => {
		await ground()
		const agents = [0, 1].map((i) => world.spawn(UNIT.agent, ENEMY, { x: 40 + i * 2, z: 40 }))
		world.computers.seat(ENEMY, { brain: spireAgentsBrain })
		world.computers.tell(ENEMY, 'alcoves', {
			alcoves: [
				{ x: 30, z: 30 },
				{ x: 60, z: 30 }
			]
		})
		const watch = watchComputer(world, ENEMY)
		run(world, 10)
		expect(Math.min(...agents.map((each) => Math.min(distance(each.pos, { x: 30, z: 30 }), distance(each.pos, { x: 60, z: 30 }))))).toBeLessThan(2.5)
		world.computers.tell(ENEMY, 'map', { unit: agents[0].id, exit: { x: 80, z: 80 } })
		run(world, 20)
		watch.assert()
		expect(distance(agents[0].pos, { x: 80, z: 80 })).toBeLessThan(8)
		watch.stop()
	})

	it('ride the harvest at what stands outside the light, out of the light when in it, and off when told', async () => {
		await ground()
		lightHearth(world, PLAYER, { x: 48, z: 48 })
		const granary = world.spawn(UNIT.granary, PLAYER, { x: 64.5, z: 50.5 })
		const riders = [0, 1].map((i) => world.spawn(UNIT.horseArcher, ENEMY, { x: 50 + i, z: 50 }))
		world.computers.seat(ENEMY, { brain: harvestBrain })
		const watch = watchComputer(world, ENEMY)
		run(world, 15)
		watch.assert()
		expect(watch.decisions.some((decision) => /rides out of the light/.test(decision.line))).toBe(true)
		expect(granary.health).toBeLessThan(granary.maxHealth)
		world.computers.tell(ENEMY, 'harrowCame', { to: { x: 90, z: 10 } })
		run(world, 20)
		expect(riders.every((each) => distance(each.pos, { x: 90, z: 10 }) < 8)).toBe(true)
		watch.stop()
	})

	it('turn the band to fight when caught, and send Brannoc’s ten on into the bog', async () => {
		await ground()
		const riders = [0, 1, 2].map((i) => world.spawn(UNIT.horseArcher, ENEMY, { x: 40 + i, z: 40 }))
		const watchman = world.spawn(UNIT.watchRider, PLAYER, { x: 48, z: 40 })
		world.computers.seat(ENEMY, { brain: bandBrain })
		world.computers.tell(ENEMY, 'bog', { units: [riders[2].id], to: { x: 10, z: 80 } })
		world.computers.tell(ENEMY, 'caught', {})
		const watch = watchComputer(world, ENEMY)
		run(world, 8)
		watch.assert()
		expect(watchman.health).toBeLessThan(watchman.maxHealth)
		expect(riders[2].pos.z).toBeGreaterThan(50)
		watch.stop()
	})

	it('stand the legion in its squares on the road', async () => {
		await ground((map) => map.regions.push({ id: 900, name: 'legion', shape: { kind: 'rect', x: 40, z: 40, width: 8, depth: 8 } }))
		const legionaries = [0, 1, 2].map((i) => world.spawn(UNIT.legionary, ENEMY, { x: 38 + i * 2, z: 40 }))
		world.computers.seat(ENEMY, { brain: legionBrain })
		world.spawn(UNIT.warden, PLAYER, { x: 60, z: 40 })
		const watch = watchComputer(world, ENEMY)
		run(world, 10)
		watch.assert()
		expect(legionaries.every((each) => distance(each.pos, { x: 40, z: 40 }) < 8)).toBe(true)
		watch.stop()
	})
})
