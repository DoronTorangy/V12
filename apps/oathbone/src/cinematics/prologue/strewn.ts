/**
 * What lies loose in the mud about the two who are left: helmets, skulls, long bones that four hundred years have brought up again. Their feet kick
 * them, and whoever falls among them drives them off (`../kit/loose.ts`)
 */
import type { ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, chance, type Film, LooseActor, type LooseKind } from '../kit'
import { DUEL, out } from './places'
import { WIPES } from './times'

const THINGS: readonly [name: string, kind: LooseKind][] = [
	['helmet_1', 'helmet'],
	['skull_1', 'skull'],
	['bone_1', 'bone'],
	['helmet_2', 'helmet'],
	['skull_2', 'cranium'],
	['bone_2', 'bone'],
	['skull_3', 'skull'],
	['bone_3', 'bone']
]
const COUNT = 30

/** Puts them there from the last of the years on. `walkers` go among them; at each of the `falls` (the world's second) somebody comes down */
export async function strewn(film: Film, walkers: readonly Actor[], falls: readonly { at: number; place: Vec2 }[]): Promise<void> {
	const begins = film.world(WIPES[3])
	const things = Array.from({ length: COUNT }, (_, i) => {
		const [name, kind] = THINGS[i % THINGS.length]
		const at = out(DUEL, chance(i * 7 + 2) * 360, 0.7 + Math.sqrt(chance(i * 3 + 5)) * 5.4)
		return { model: { src: `duel/${name}.glb`, scale: 1 } as ModelDef, kind, at, size: 1.35 + chance(i + 0.4) * 0.25, turned: chance(i * 11) * 6.3 }
	})
	const loose = await film.loose(things)
	const places = new Set(things.map(({ at }) => at))
	for (const each of film.actors) {
		if (!(each instanceof LooseActor) || !places.has(each.place(-1e6) as Vec2)) continue
		// (not there while the grass still stands)
		const pose = each.pose.bind(each)
		each.pose = (world) => {
			const { covers } = each
			each.covers = covers || world < begins
			pose(world)
			each.covers = covers
		}
	}
	for (const who of walkers)
		loose.pusher((world) => (world < begins || !who.seen(world) || who.down(world) ? undefined : { ...who.place(world), r: 0.24, h: 0.2 }))
	for (const { at, place } of falls) loose.burst(at, place, 2.6, 2.2)
	film.plan(() => {
		let last = -1
		for (const { at, x, z, speed } of [...loose.knocks].sort((a, b) => a.at - b.at)) {
			const second = film.filmed(at)
			if (speed < 1.1 || second - last < 0.25 || at < begins) continue
			last = second
			film.at(second, () => void film.cut.audio.sound('duel-skulls', { at: { x, z }, volume: Math.min(speed / 7, 0.6) }))
		}
	})
}
