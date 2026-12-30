/**
 * What may stand in the way of a unit, kept as the scenery changes (`SeeThrough.reindexDoodads`): only what came, went
 * or changed is gone through anew, and it is the same as gone through whole
 */
import type { MapDoodad } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { SeeThrough, type SeeThroughHost } from '#client/lite/units/seeThrough'

interface Indexed {
	id: number
	x: number
	z: number
	radius: number
	base: number
	top: number
	bucket: number
}
/** What it knows of the scenery, by place, whatever order it came in */
function known(seeThrough: SeeThrough): { all: Indexed[]; placed: string[] } {
	const { doodads, grid, wide } = seeThrough as unknown as { doodads: Map<number, Indexed>; grid: Map<number, Indexed[]>; wide: Indexed[] }
	const plain = ({ id, x, z, radius, base, top, bucket }: Indexed): Indexed => ({ id, x, z, radius, base, top, bucket })
	return {
		all: [...doodads.values()].map(plain).sort((a, b) => a.id - b.id),
		placed: [...[...grid].flatMap(([bucket, list]) => list.map(({ id }) => `${bucket}:${id}`)), ...wide.map(({ id }) => `wide:${id}`)].sort()
	}
}

it('is after many changes what one that goes through all of it has', () => {
	const doodads = new Map<number, MapDoodad>()
	const sizes: Record<string, { y: number } | undefined> = { oak: { y: 6 }, house: { y: 5 } }
	const scenery = {
		version: 1,
		get all() {
			return [...doodads.values()]
		},
		reach: ({ model }: { model: string }) => (model === 'hall' ? 9 : 1.5),
		sizeOf: (model: string) => sizes[model]
	}
	let low = 0
	const host: SeeThroughHost = {
		eye: () => ({ x: 20, y: 20, z: 2 }),
		entities: () => [],
		selected: () => new Set(),
		friend: () => true,
		place: (_, out) => out,
		inView: () => true,
		size: () => undefined,
		ground: (x) => (x > 50 ? low : 0),
		doodads: scenery,
		show: () => {}
	}
	const started = () => {
		const seeThrough = new SeeThrough()
		seeThrough.look = { fade: 0.01 }
		seeThrough.attach(host)
		return seeThrough
	}
	const kept = started()
	let seed = 11
	const dice = (below: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % below
	const put = (id: number) =>
		doodads.set(id, { id, model: ['oak', 'house', 'hall', 'ruin'][dice(4)], x: dice(100), z: dice(100), yaw: 0, scale: [1, 1 + dice(3), 1] })
	for (let id = 0; id < 300; id++) put(id)
	for (let round = 0; round < 40; round++) {
		for (let i = 0; i < 6; i++)
			if (dice(3)) put(dice(320))
			else doodads.delete(dice(320))
		// a model that has loaded, and ground that sank under some of it
		if (round === 20) sizes.ruin = { y: 2 }
		if (round === 30) low = -1
		scenery.version++
		kept.frame(0.02)
		const whole = started()
		whole.frame(0.02)
		expect(known(kept)).toEqual(known(whole))
	}
})

it('leaves what did not change as it was: held, and as far faded', () => {
	const house = (id: number, x: number): MapDoodad => ({ id, model: 'house', x, z: 12, yaw: 0, scale: [1, 1, 1] })
	const all = [house(1, 20), house(2, 40)]
	const shown = new Map<number, number>()
	const scenery = { version: 1, all, reach: () => 1.5, sizeOf: () => ({ y: 5 }) }
	const seeThrough = new SeeThrough()
	seeThrough.look = { fade: 0.01, style: 'fade', opacity: 0.3 }
	seeThrough.attach({
		eye: () => ({ x: 20, y: 20, z: 2 }),
		entities: () => [],
		selected: () => new Set(),
		friend: () => true,
		place: (_, out) => out,
		inView: () => true,
		size: () => undefined,
		ground: () => 0,
		doodads: scenery,
		show: ({ id }, share) => shown.set(id, share)
	})
	seeThrough.frame(0.02)
	const letGo = seeThrough.hold('doodad', 1)
	seeThrough.frame(0.02)
	expect(shown.get(1)).toBeCloseTo(0.3)
	// the other falls
	scenery.all = [all[0], { ...house(2, 40), model: 'ruin' }]
	scenery.version++
	seeThrough.frame(0.02)
	expect(seeThrough.occluders.map(({ id }) => id)).toEqual([1])
	letGo()
	seeThrough.frame(0.02)
	seeThrough.frame(0.02)
	expect(shown.get(1)).toBe(1)
	expect(seeThrough.occluders).toHaveLength(0)
})
