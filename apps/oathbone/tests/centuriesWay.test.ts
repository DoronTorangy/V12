/** How heroes and waves get about: round whoever is in the way and never through them, in rows down a lane, and standing still when told to */
import { createWorldFromMap, type Entity, fighting, lanesOf, sendWave } from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { SIDES } from '../src/centuries/numbers'
import { dressed } from '../src/centuries/maps/dressed'
import { tithefield } from '../src/centuries/maps/tithefield'
import { game, match, meet, US } from './centuriesMatch'

type Does = 'stands' | 'meets' | 'goes along' | 'fights'
interface Crowd {
	/** Whom they are of: minions of the hero's side or the other, beasts, or heroes of the hero's side */
	who?: 'ours' | 'theirs' | 'beasts' | 'heroes'
	rows: number
	across: number
	does: Does
}

/** A hero's walk down the lane through a crowd: the seconds it takes, and how far into anybody they ever were, in cells, other than as they slipped */
async function walked({ who = 'ours', rows, across, does }: Crowd, most = 15) {
	const { world, us, them } = await match()
	world.place(them, { x: 100, z: 22 })
	const all: Entity[] = []
	const line = (x: number, owner: number, type = 'shoalguard') => {
		for (let i = 0; i < across; i++) {
			const one = world.spawn(type, owner, { x, z: 22 + (i - (across - 1) / 2) * (type === 'tidesworn' ? 1.4 : 1) })
			one.health = one.maxHealth = 1e6
			all.push(one)
			if (does === 'stands') order(world, [one], { type: 'hold' })
			else if (does !== 'fights') order(world, [one], { type: 'move', point: { x: does === 'meets' ? 20 : 95, z: one.pos.z } })
		}
	}
	const [owner, type] = {
		ours: [SIDES.sworn.keeper, 'shoalguard'],
		theirs: [SIDES.forsworn.keeper, 'gustcleaver'],
		beasts: [0, 'goreram'],
		heroes: [SIDES.sworn.keeper, 'tidesworn']
	}[who] as [number, string]
	const from = does === 'meets' ? 64 : does === 'goes along' ? 49 : 54
	for (let row = 0; row < rows; row++) line(from + row * 1.1, owner, type)
	if (does === 'fights') line(54 + rows * 1.1 + 0.4, SIDES.forsworn.keeper, 'gustcleaver')
	world.place(us, { x: 44, z: 22 })
	// those who fight get into it first, and those who walk are walking
	run(world, does === 'fights' ? 3 : 0.3, () => ((us.health = us.maxHealth), false))
	world.place(us, { x: 44, z: 22 })
	order(world, [us], { type: 'move', point: { x: 68, z: 22 } })
	const since = world.time
	let into = 0
	let slipped = false
	run(world, most, () => {
		us.health = us.maxHealth
		if (us.buffs.some(({ id }) => id === 'rc.slips')) slipped = true
		else for (const one of all) into = Math.max(into, us.def.radius + one.def.radius - Math.hypot(one.pos.x - us.pos.x, one.pos.z - us.pos.z))
		return Math.hypot(us.pos.x - 68, us.pos.z - 22) < 0.7
	})
	const at = us.pos.x
	const took = world.time - since
	world.dispose()
	return { took, into, slipped, at }
}

describe('a hero among others', () => {
	// (they are gone round at full speed, and never walked through)
	it.each<[string, Crowd]>([
		['their own wave, standing', { rows: 3, across: 5, does: 'stands' }],
		['their own wave, coming', { rows: 2, across: 3, does: 'meets' }],
		['their own wave, on its way', { rows: 2, across: 3, does: 'goes along' }],
		['two waves at it', { rows: 2, across: 4, does: 'fights' }],
		['the wave of the others', { who: 'theirs', rows: 2, across: 4, does: 'stands' }],
		['the beasts of a camp', { who: 'beasts', rows: 1, across: 2, does: 'stands' }],
		['two heroes', { who: 'heroes', rows: 1, across: 2, does: 'stands' }]
	])('goes round %s, hardly the slower for it', async (_name, crowd) => {
		const { took, into, slipped } = await walked(crowd)
		const { took: alone } = await walked({ rows: 0, across: 0, does: 'stands' })
		expect(took).toBeLessThan(alone + 0.8)
		expect(into).toBeLessThan(0.1)
		expect(slipped).toBe(false)
	})

	it('is held up by a wave of the others that leaves no gap', async () => {
		const { at, slipped, into } = await walked({ who: 'theirs', rows: 2, across: 20, does: 'stands' }, 8)
		expect(at).toBeLessThan(54)
		expect(into).toBeLessThan(0.1)
		expect(slipped).toBe(false)
	})

	it('slips out between minions of their own side only once those hold them fast', async () => {
		const { took, slipped } = await walked({ rows: 2, across: 20, does: 'stands' })
		expect(slipped).toBe(true)
		expect(took).toBeLessThan(10)
	})

	it('strikes from the side they come from, though two of their own stand before whom they attack', async () => {
		const { world, us, them } = await match()
		world.place(them, { x: 56, z: 22 })
		world.place(us, { x: 46, z: 22 })
		const own = [21.25, 22.75].map((z) => world.spawn('tidesworn', SIDES.sworn.keeper, { x: 54.7, z }))
		order(world, own, { type: 'hold' })
		order(world, [them], { type: 'hold' })
		run(world, 0.5, () => ((them.health = them.maxHealth), false))
		order(world, [us], { type: 'attack', target: them.id })
		let into = 0
		const swings = () => us.get(fighting)!.swing > 0
		run(world, 6, () => {
			them.health = them.maxHealth
			for (const one of own) into = Math.max(into, us.def.radius + one.def.radius - Math.hypot(one.pos.x - us.pos.x, one.pos.z - us.pos.z))
			return swings()
		})
		expect(swings()).toBe(true)
		expect(into).toBeLessThan(0.1)
		expect(us.pos.x).toBeLessThan(them.pos.x + 0.5)
		world.dispose()
	})

	it('stands when told to stop, though hit, until the next order', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 2)
		run(world, 2)
		expect(them.health).toBeLessThan(them.maxHealth)
		world.issue({ type: 'stop', player: US, entities: [us.id] })
		run(world, 1)
		const then = (them.health = them.maxHealth / 2)
		run(world, 3, () => ((us.health = us.maxHealth), false))
		expect(them.health).toBeGreaterThanOrEqual(then)
		order(world, [us], { type: 'attack', target: them.id })
		run(world, 2)
		expect(them.health).toBeLessThan(then)
	})
})

describe('a hero sent off the land', () => {
	it.each([
		{ x: 400, z: 400 },
		{ x: 216, z: 120 },
		{ x: 120, z: 216 },
		{ x: 0, z: 0 },
		{ x: 108, z: -200 }
	])('goes to the nearest place to $x, $z, and is done there', async (point) => {
		// (the mountains round the field are high: what is nearest lies far below)
		const world = await createWorldFromMap({ map: tithefield(), rules: game, seed: 3 })
		const near = { x: Math.min(Math.max(point.x, 50), 166), z: Math.min(Math.max(point.z, 50), 166) }
		const hero = world.spawn('tidesworn', US, near)
		run(world, 0.1)
		order(world, [hero], { type: 'move', point })
		world.step()
		expect(hero.orders).toHaveLength(1)
		run(world, 25, () => ((hero.health = hero.maxHealth), !hero.orders.length))
		expect(hero.orders).toEqual([])
		const nearest = world.navFor(hero).closestPoint(point, 500)!
		expect(Math.hypot(hero.pos.x - nearest.x, hero.pos.z - nearest.z)).toBeLessThan(0.6)
		world.dispose()
	})
})

describe('a wave on its way', () => {
	it.each(['salt', 'gallows', 'ash'])('marches down %s in its rows, all at one pace', async (name) => {
		for (const side of [0, 1] as const) {
			const world = await createWorldFromMap({ map: await dressed(), rules: game, seed: 5 })
			const lane = lanesOf(world).find(({ path }) => path === name)!
			const points = side ? [...lane.points].reverse() : lane.points
			/** How far along the lane one is, in cells */
			const along = ({ pos }: Entity) => {
				let [nearest, gone, at] = [Infinity, 0, 0]
				for (let i = 1; i < points.length; i++) {
					const [a, b] = [points[i - 1], points[i]]
					const length = Math.hypot(b.x - a.x, b.z - a.z)
					const part = Math.min(1, Math.max(0, ((pos.x - a.x) * (b.x - a.x) + (pos.z - a.z) * (b.z - a.z)) / length ** 2))
					const off = Math.hypot(a.x + (b.x - a.x) * part - pos.x, a.z + (b.z - a.z) * part - pos.z)
					if (off < nearest) [nearest, at] = [off, gone + part * length]
					gone += length
				}
				return at
			}
			const types = side ? ['gustcleaver', 'boltwain', 'kitelancer'] : ['shoalguard', 'conchbreaker', 'barbcaster']
			world.step()
			const wave = sendWave(world, lane.ends[side]!.spawner.id, { wave: () => [0, 0, 0, 1, 2, 2, 2].map((i) => types[i]) })
			run(world, 3)
			const from = along(wave[0])
			let spread = 0
			run(world, 20, () => {
				const places = wave.map(along)
				spread = Math.max(spread, Math.max(...places) - Math.min(...places))
				return false
			})
			// (they came apart by up to thirty cells, and the first went at two thirds of its speed)
			expect(spread).toBeLessThan(5.5)
			expect((along(wave[0]) - from) / 20).toBeGreaterThan(2.55)
			world.dispose()
		}
	})
})
