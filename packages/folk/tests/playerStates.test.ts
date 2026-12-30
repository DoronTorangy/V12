/** What has become of a player's people (`playerStates.ts`): all of theirs look it, whoever comes after too, and nobody else */
import { existsSync } from 'node:fs'
import { loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { afterEach, expect, it } from 'vitest'
import art from '../src/folk.json'
import { setState, stateOf, type Townsfolk } from '../src/index'
import { looks, townLooks } from '../src/looks'
import { stateModel, statesOf } from '../src/states'
import { game } from '../src/trial'

let world: World
afterEach(() => world?.dispose())

it('is on those there are and those to come, on nobody else, and can be taken back', async () => {
	world = await testWorld(game, { size: 64 })
	const put = (owner: 1 | 2, x: number, look?: string) => world.spawn('shardrunner', { at: { x, z: 32 }, owner, look })
	const [mine, theirs, own] = [put(1, 20), put(2, 30), put(1, 24, 'laststand')]
	setState(world, 1, 'corrupted')
	expect([mine.look, theirs.look, own.look]).toEqual(['corrupted', undefined, 'laststand'])
	expect([put(1, 22).look, put(1, 26, 'laststand').look, put(2, 32).look]).toEqual(['corrupted', 'laststand', undefined])
	expect(stateOf(world, 1)).toBe('corrupted')
	setState(world, 1, undefined)
	expect([mine.look, own.look, put(1, 28).look]).toEqual([undefined, 'laststand', undefined])
})

it('is still so after a saved game is loaded', async () => {
	world = await testWorld(game, { size: 64 })
	setState(world, 1, 'laststand')
	const loaded = await loadWorld(saveWorld(world), { rules: game.toRules() })
	world.dispose()
	world = loaded
	expect(world.spawn('shardrunner', { at: { x: 20, z: 32 }, owner: 1 }).look).toBe('laststand')
})

it("is the townsfolk's too, where a model of theirs was made for it (`STATES` in `art/townsfolk.py`)", () => {
	for (const [id, made] of Object.entries(art.town) as [Townsfolk, { states?: string[] }][]) {
		const states = made.states ?? []
		expect(statesOf(id)).toEqual(states)
		expect(Object.keys(townLooks[id].looks ?? {})).toEqual(states)
		for (const state of states) {
			expect(townLooks[id].looks![state].src).toBe(`folk/${id}.${state}.glb`)
			expect(existsSync(new URL(`../public/models/folk/${id}.${state}.glb`, import.meta.url))).toBe(true)
		}
	}
	const one = 'cinderhart'
	expect(stateModel(one, 'refugee'), 'who has no such state looks as always').toBe(looks[one].model)
})
