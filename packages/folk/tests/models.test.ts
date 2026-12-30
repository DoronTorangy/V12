/** Every one of the five races has its model, and what it holds */
import { existsSync } from 'node:fs'
import { run, testWorld } from '@v12-engine/engine/testing'
import { expect, it } from 'vitest'
import art from '../src/folk.json'
import { looks } from '../src/looks'
import { type Townsfolk, townsfolk } from '../src/roster'
import { game } from '../src/trial'

/** The file of one of the folk, or of what they hold */
const model = (name: string) => new URL(`../public/models/folk/${name}.glb`, import.meta.url)

it('has a picture of the face of each', () => {
	for (const name of Object.keys({ ...art.folk, ...art.town }))
		expect(existsSync(new URL(`../public/images/folk/${name}.webp`, import.meta.url)), name).toBe(true)
})

it('has a model for each of them, and for what each holds', () => {
	const units = Object.entries(art.folk)
	expect(new Set(units.map(([, unit]) => unit.race)).size).toBe(5)
	for (const [name, unit] of units) {
		expect(existsSync(model(name)), name).toBe(true)
		for (const held of unit.hold) expect(existsSync(model(held.src)), held.src).toBe(true)
	}
})

it('has the townsfolk, who can walk, run and cower', () => {
	expect(Object.keys(art.town).length).toBe(12)
	for (const [name, one] of Object.entries(art.town)) {
		expect(existsSync(model(name)), name).toBe(true)
		expect(Object.keys(one.clips)).toEqual(expect.arrayContaining(['Idle_A', 'Walking_A', 'Running_A', 'Cower']))
	}
})

it('has a type and a look for each of the townsfolk, who hit nobody and are nobody’s to train', async () => {
	expect(townsfolk.map(({ id }) => id).sort()).toEqual(Object.keys(art.town).sort())
	const world = await testWorld(game, { size: 64 })
	const pairs = townsfolk.map(({ id, name }, i) => {
		expect(looks[id as Townsfolk].portrait, id).toBeDefined()
		expect(name).not.toBe(id)
		const [one, foe] = [
			world.spawn(id, { at: { x: 6 + i * 8, z: 20 }, owner: 1 }),
			world.spawn('netmender', { at: { x: 6 + i * 8, z: 21.2 }, owner: 2 })
		]
		return { one, foe, health: foe.health }
	})
	run(world, 4)
	// (whoever is beside them hits them, and none of them hits back)
	for (const { one, foe, health } of pairs) {
		expect(one.health, one.def.id).toBeLessThan(one.maxHealth)
		expect(foe.health, one.def.id).toBe(health)
	}
	world.dispose()
})
