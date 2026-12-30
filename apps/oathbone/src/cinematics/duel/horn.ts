/** Skarneth's left horn, off with Orsen's blow from below: over their heads, turning, down among the dead, and there it lies */
import type { ModelDef } from '@v12-engine/client'
import { type Film, LooseActor } from '../kit'
import { HAPPENS, modelOf, placed } from './fight'
import { K } from './places'

const HORN: ModelDef = { src: 'duel/horn.glb', scale: 1 }
/** Metres a second it leaves him with, how fast it falls, how much of its speed each bounce leaves it, how many times round in a second */
const SPEED = 6.6
const FALLS = 11
const KEEPS = 0.3
const ROUND = 1.7
/** How high its middle is over the ground where it lies */
const LIES = 0.16
/** End over end, a little askew */
const AXIS = [0.88, 0.2, 0.43] as const

/** One arc of its way: from when, how high it starts, how fast it goes up, until it is down again */
interface Arc {
	from: number
	high: number
	up: number
	until: number
	/** How far it has gone and turned as the arc begins, and how fast it does */
	gone: number
	turned: number
	share: number
}

/** Its arcs: off his head, then a bounce lower and slower than the one before */
function arcs(high: number, up: number): Arc[] {
	const all: Arc[] = []
	let arc: Arc = { from: 0, high, up, until: 0, gone: 0, turned: 0, share: 1 }
	for (let bounces = 0; bounces < 4; bounces++) {
		const long = (arc.up + Math.sqrt(arc.up ** 2 + 2 * FALLS * Math.max(arc.high - LIES, 0))) / FALLS
		arc.until = arc.from + long
		all.push(arc)
		const down = FALLS * long - arc.up
		arc = {
			from: arc.until,
			high: LIES,
			up: down * KEEPS,
			until: 0,
			gone: arc.gone + long * arc.share,
			turned: arc.turned + long * arc.share,
			share: arc.share * 0.45
		}
	}
	return all
}

export async function horn(film: Film): Promise<void> {
	const broken = HAPPENS.find(({ what }) => what === 'horn')
	if (!broken?.at || !broken.way) return
	const off = placed(broken.at)
	const [east, south, up] = broken.way.map((part) => (part / Math.hypot(...broken.way!)) * SPEED)
	const way = arcs(off.h, up)
	const prop = await film.cut.prop(HORN, off, { facing: -Math.PI / 2, scale: K * modelOf('skarneth').size })
	if (!prop) return
	const lies = way.at(-1)!
	film.actors.push(
		new LooseActor(
			prop,
			0.5,
			off,
			(world, out) => {
				const since = world - broken.t
				if (since < 0) return
				const arc = way.find(({ until }) => since < until) ?? lies
				const t = Math.min(since, arc.until) - arc.from
				const gone = arc.gone + t * arc.share
				const half = Math.PI * ROUND * (arc.turned + t * arc.share)
				const [x, z] = [off.x + east * gone, off.z - south * gone]
				const long = Math.hypot(...AXIS)
				out.push(x, film.ground(x, z) + arc.high + arc.up * t - (FALLS / 2) * t * t)
				out.push(z, ...AXIS.map((part) => (part / long) * Math.sin(half)), Math.cos(half))
			},
			(x, z) => film.ground(x, z)
		)
	)
	const down = way[0].until
	const at = { x: off.x + east * down, z: off.z - south * down }
	film.when(broken.t + down, () => void film.cut.audio.sound('duel-skulls', { at, volume: 0.9 }))
}
