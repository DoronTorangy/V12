/**
 * What stands in a cinematic's way (`Stage.sight`, `lite/world/sight.ts`): what a look from the camera to a face goes through, scenery, buildings
 * and the game's trees, the nearest first; and taken out of the picture at once and whole, and back (`SeeThrough.clear`)
 */
import { describe, expect, it } from 'vitest'
import { PickIndex } from '#client/lite/picking/index'
import { SeeThrough, type SeeThroughHost } from '#client/lite/units/seeThrough'
import { type StandingTree, WorldSight } from '#client/lite/world/sight'
import { flatTerrain } from './helpers'

/** A thing a cell wide and three high, its foot at a place */
const post = (x: number, z: number) => ({
	matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1],
	box: { min: { x: -0.5, y: 0, z: -0.5 }, max: { x: 0.5, y: 3, z: 0.5 } }
})

function world(trees: StandingTree[] = []) {
	const picks = new PickIndex()
	const seeThrough = new SeeThrough()
	const told: string[] = []
	seeThrough.attach({
		eye: () => undefined,
		entities: () => [],
		show: (thing, share) => void told.push(`${thing.kind}:${thing.id} ${share}`)
	} as Partial<SeeThroughHost> as SeeThroughHost)
	return { picks, seeThrough, told, sight: new WorldSight(flatTerrain(), picks, seeThrough, () => trees) }
}
const EYE = { x: 10, y: 2, z: 5 }
const FACE = { x: 10, y: 2, z: 15 }
const names = (things: { kind: string; id: number }[]) => things.map((each) => `${each.kind}:${each.id}`).join(' ')

describe('what stands between a cinematic’s camera and a face', () => {
	it('is told the nearest first, each once, and nothing beside the look or past it', () => {
		const { picks, sight } = world([
			{ id: 9, x: 10.5, z: 9, radius: 1.5, base: 0, top: 5 },
			{ id: 10, x: 14, z: 9, radius: 1.5, base: 0, top: 5 },
			{ id: 11, x: 10, z: 7, radius: 1.5, base: 0, top: 1.5 }
		])
		picks.set('entity', 1, post(10, 12))
		picks.set('doodad', 2, post(10, 8))
		picks.set('unit', 3, post(10, 13.5))
		picks.set('doodad', 4, post(13, 10))
		picks.set('doodad', 5, post(10, 18))
		expect(names(sight.between(EYE, FACE))).toBe('doodad:2 building:1 unit:3 tree:9')
		expect(names(sight.between(EYE, FACE, (thing) => thing.kind === 'building' || thing.id === 9))).toBe('doodad:2 unit:3')
	})

	it('is taken out at once and whole, and what is no longer in the way is back', () => {
		const { sight, told } = world()
		sight.clear([
			{ kind: 'doodad', id: 2 },
			{ kind: 'building', id: 1 }
		])
		expect(told.splice(0)).toEqual(['doodad:2 0', 'building:1 0'])
		sight.clear([{ kind: 'doodad', id: 2 }], [{ x: 10, z: 6, radius: 2 }])
		expect(told.splice(0)).toEqual(['building:1 1'])
		expect(sight.grass).toEqual([{ x: 10, z: 6, radius: 2 }])
		sight.clear(null)
		expect(told).toEqual(['doodad:2 1'])
		expect(sight.grass).toEqual([])
	})

	it('stays out though the see-through of the game goes on', () => {
		const { seeThrough, sight, told } = world()
		seeThrough.look = {}
		sight.clear([{ kind: 'doodad', id: 2 }])
		for (let i = 0; i < 5; i++) seeThrough.frame(0.1)
		expect(told).toEqual(['doodad:2 0'])
	})
})
