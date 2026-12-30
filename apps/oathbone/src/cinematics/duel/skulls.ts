/**
 * What lies loose where they fight: some sixty-odd skulls, helmets and long bones, among all the others that are fixed in the mud. Every foot of the four
 * kicks them, whoever falls or slides among them drives them off, and a fall or a blow into the ground makes them jump (`../kit/loose.ts`). By `fight.json`
 * alone: a fight that is made anew has them where its feet are then
 */
import type { ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { chance, type Film, type Loose, type LooseKind, type LooseThing } from '../kit'
import { clamp } from '../kit/sums'
import { type Fighter, HAPPENS, modelOf, placed, type Part, where } from './fight'
import { fromC, K, round } from './places'

/** What there is of each, and how many times it is taken for one of another */
const THINGS: readonly [name: string, kind: LooseKind][] = [
	['skull_1', 'skull'],
	['skull_2', 'cranium'],
	['bone_1', 'bone'],
	['skull_3', 'skull'],
	['helmet_1', 'helmet'],
	['bone_2', 'bone'],
	['skull_1', 'skull'],
	['bone_3', 'bone'],
	['skull_2', 'cranium'],
	['helmet_2', 'helmet']
]
const modelled = (name: string): ModelDef => ({ src: `duel/${name}.glb`, scale: 1 })

/** Sixty-six of them: a good third close round C, where most of it is fought, the rest out to where the heaps begin */
export function strewn(count = 66): (LooseThing & { model: ModelDef })[] {
	const places: Vec2[] = []
	for (let tried = 0; places.length < count && tried < count * 60; tried++) {
		const near = places.length < 26
		const [a, b] = [chance(tried * 2 + 0.3), chance(tried * 2 + 1.3)]
		const at = round(a * 360, near ? 0.9 + Math.sqrt(b) * 2.9 : 3.6 + Math.sqrt(b) * 5.6)
		if (places.every((other) => Math.hypot(other.x - at.x, other.z - at.z) > 0.52)) places.push(at)
	}
	return places.map((at, i) => {
		const [name, kind] = THINGS[i % THINGS.length]
		return { model: modelled(name), kind, at, size: K * (0.92 + chance(i * 3 + 0.7) * 0.14), turned: chance(i * 5 + 0.1) * Math.PI * 2 }
	})
}

const FIGHTERS: readonly Fighter[] = ['ashka', 'skarneth', 'orsen', 'sylie']
/** How large a foot is, and a body where it lies, in the metres of the rigs: his are larger than anybody's */
const SIZES = { foot: 0.1, body: 0.2 }
const larger = (who: Fighter) => (who === 'skarneth' ? 1.45 : 1)

/** How high a part of somebody is as they stand on it, or as they lie: the lowest it comes in the whole fight */
function lowest(who: Fighter, part: Part): number {
	const { from, every, at } = modelOf(who)
	return at.reduce((low, _, i) => Math.min(low, where(who, part, from + i * every).h), Infinity)
}

/** Two feet each, and for who is down their whole body, from the hips to the head */
export function kicked(loose: Loose): void {
	for (const who of FIGHTERS) {
		const { from, every, at } = modelOf(who)
		const until = from + (at.length - 1) * every
		const there = (world: number) => world > from && world < until
		for (const foot of ['footL', 'footR'] as const) {
			const [ground, r] = [lowest(who, foot), SIZES.foot * K * larger(who)]
			loose.pusher((world) => {
				if (!there(world)) return undefined
				const { x, z, h } = where(who, foot, world)
				return { x, z, r, h: Math.max(h - ground, 0) + r * 0.9 }
			})
		}
		const r = SIZES.body * K * larger(who)
		loose.pusher((world) => {
			if (!there(world)) return undefined
			const hips = where(who, 'hips', world)
			if (hips.h > 0.62 * K * larger(who)) return undefined
			const head = where(who, 'head', world)
			return { x: hips.x, z: hips.z, h: Math.max(hips.h, r * 0.8), r, to: { x: head.x, z: head.z, h: Math.max(head.h, r * 0.8) } }
		})
	}
	// a body that comes down, a maul that hits the ground: all that lies near jumps
	for (const { what, at, t, much = 1 } of HAPPENS)
		if (at && (what === 'fall' || what === 'ground' || what === 'skulls')) loose.burst(t, placed(at), clamp(2.6 * much, 1.5, 5.5), 1.6 + 1.3 * much)
}

/** All of it: lies there, is kicked by the fight, and knocks against each other to be heard */
export async function skulls(film: Film): Promise<Loose> {
	const loose = await film.loose(strewn())
	kicked(loose)
	film.plan(() => {
		let last = -1
		// (the hard ones, not all of them: a rattle, never a drum)
		for (const { at, x, z, speed } of [...loose.knocks].sort((a, b) => a.at - b.at)) {
			const second = film.filmed(at)
			if (speed < 1.6 || second - last < 0.16 || fromC({ x, z }) > 12) continue
			last = second
			film.at(second, () => film.cut.audio.sound('duel-skulls', { at: { x, z }, volume: clamp(speed / 6, 0.15, 0.8) }))
		}
	})
	return loose
}
