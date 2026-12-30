/** What the buttons over the map do: everyone the player's to command, a dummy that takes it all, and two armies the same */
import { createWorldFromMap, type World } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { allies, armyOf, commands, DUMMY, FIGHT, foeOf, massFight, putDummy } from '../src/controls'
import { FIGHTERS } from 'folk'
import { game } from '../src/rules'

let world: World
afterEach(() => world?.dispose())
const start = async (map: 'folk' | 'glade' | 'models' = 'folk') =>
	(world = await createWorldFromMap({ map: await game.loadMap(map), rules: game.toRules() }))
const issue = (command: { type: string }) => {
	const { type, ...fields } = command
	commands.find((each) => each.type === type)!.execute(world, 1, fields as never)
}
const alive = (owner?: number) => [...world.units.values()].filter((unit) => unit.alive && (owner === undefined || unit.owner === owner))

describe('the buttons', () => {
	it('make every race the player’s ally, to command, and leave the foe an enemy', async () => {
		await start()
		expect(alive().filter((unit) => world.sides.mayCommand(1, unit))).toHaveLength(alive(1).length)
		issue(allies.make({}))
		expect(alive().every((unit) => world.sides.mayCommand(1, unit))).toBe(true)
		for (const race of [2, 3, 4, 5]) expect(world.areAllies(1, race)).toBe(true)
		expect(foeOf(world, 1)).toBe(6)
		expect(world.areEnemies(1, 6) && world.areEnemies(5, 6)).toBe(true)
	})

	it('put down a dummy that nobody goes for by themselves, and that cannot die', async () => {
		await start()
		issue(allies.make({}))
		const hero = alive(1).find((unit) => unit.def.id === 'whalebane')!
		issue(putDummy.make({ at: { x: hero.pos.x + 2, z: hero.pos.z } }))
		const [dummy] = alive(6)
		expect(dummy.def.id).toBe(DUMMY)
		run(world, 3)
		expect(dummy.health).toBe(dummy.maxHealth)
		order(world, [hero], { type: 'attack', target: dummy.id })
		run(world, 6)
		expect(dummy.health).toBeLessThan(dummy.maxHealth)
		dummy.health = 1
		run(world, 3)
		expect(dummy.alive).toBe(true)
	})

	for (const map of ['folk', 'glade', 'models'] as const)
		it(`start a fight of as many as asked, the same on both sides (${map})`, async () => {
			await start(map)
			for (const count of [FIGHT.least, FIGHT.first]) {
				issue(massFight.make({ count }))
				expect(alive()).toHaveLength(count)
				const foe = foeOf(world, 1)!
				const types = (owner: number) =>
					alive(owner)
						.map((unit) => unit.def.id)
						.sort()
				expect(types(1)).toEqual(types(foe))
			}
			run(world, 25)
			expect(alive().length).toBeLessThan(FIGHT.first * 0.8)
		})

	it('have an army of every race with no worker in it, and no hero twice', () => {
		const army = armyOf(FIGHT.most / 2)
		expect(army).toHaveLength(FIGHT.most / 2)
		expect(army.some((id) => FIGHTERS[id].role === 'worker')).toBe(false)
		expect(new Set(army).size).toBe(45 + 15)
		for (const id of army.filter((id) => FIGHTERS[id].role === 'hero')) expect(army.filter((other) => other === id)).toHaveLength(1)
	})
})
