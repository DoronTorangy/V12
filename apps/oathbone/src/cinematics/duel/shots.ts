/**
 * Where the duel is seen from (`design/duel.md`). The first shots go by the film's seconds, all others by the fight's: a cut lands on the same beat of
 * a blow however slowly it is shown. The camera keeps to the south of the two, she on the left, he on the right, and goes along with bodies, low, at
 * the height of a hip or a knee; it goes round to the north only with somebody who is thrown there
 */
import type { Film, ShotLook, View } from '../kit'
import type { Fighters } from './cast'
import { type Fighter, middle, type Part, placed } from './fight'
import { C } from './places'
import { BEGINS, BLACK } from './times'

type Seen = Omit<View, 'along' | 'on'>
type Of = Fighter | readonly [Fighter, Part]

/** From further off than this, what lies before them is part of the picture */
const NEAR = 12
/** Nothing nearer than who it is of reaches higher in the picture (`ShotLook.open`) */
const OPEN = -0.45
const nameOf = (one: Of): Fighter => (typeof one === 'string' ? one : one[0])

export function shots(film: Film, cast: Fighters): void {
	/** What lies before those a near shot is of is out of its way: the hill is deep in dead. None of the four is: they fight each other */
	const clear = (view: Seen, names: readonly Fighter[]): ShotLook =>
		view.distance === undefined || view.distance > NEAR
			? { of: [], open: OPEN }
			: { of: names.flatMap((who) => cast[who].all), keep: Object.values(cast).flatMap(({ all }) => all), open: OPEN }
	/** The cuts of the fight, each from its second to the next one's */
	const cuts: { from: number; view: View; look: ShotLook; lit?: Fighter }[] = []
	/** From a second of the fight on: going along with somebody, or with the middle of some */
	const on = (from: number, of: Of | readonly Of[], view: Seen, to?: Seen, look: ShotLook = {}) => {
		const all = (Array.isArray(of) && typeof of[1] !== 'string' ? of : [of]) as readonly Of[]
		// (a pair of fighters by their names alone reads as one and a part of theirs: told apart by the part)
		const parts = Array.isArray(of) && typeof of[1] === 'string' && !PARTS.has(of[1]) ? (of as readonly Of[]) : all
		cuts.push({ from, view: { along: middle(...parts), ...view }, look: { to, ...clear(view, parts.map(nameOf)), ...look }, lit: nameOf(parts[0]) })
	}
	/** The same, staying at a place of the fight */
	const by = (from: number, place: readonly [number, number, number], view: Seen, to?: Seen, look: ShotLook = {}) => {
		const { x, z, h } = placed(place)
		cuts.push({
			from,
			view: { x, z, ...view, h: h + (view.h ?? 0) },
			look: { to: to && { ...to, h: h + (to.h ?? view.h ?? 0) }, ...clear(view, EVERYONE), ...look },
			lit: 'skarneth'
		})
	}

	// ---- before it: the rain, the dead, and two who are left
	film.fade(0, 1.6, 1, 0)
	const land = (from: number, until: number, view: View, to: View, look: ShotLook = {}) =>
		film.shot(from, until, view, { to, of: [], ease: 'steady', ...look })
	land(0, 3, { x: C.x - 2.6, z: C.z + 2.6, h: 0.25, distance: 3.6, yaw: 25, pitch: 7, lens: 30 }, { distance: 2.9, yaw: 20 }, { aperture: 2 })
	land(3, 5.6, { x: C.x - 11, z: C.z + 8, h: 0.7, distance: 6.5, yaw: 40, pitch: 5, lens: 32 }, { x: C.x - 8.5 }, { aperture: 2.8 })
	land(5.6, BEGINS + 1.5, { ...C, h: 3, distance: 30, yaw: 0, pitch: 1, lens: 28 }, { distance: 26.5 })

	// ---- the two
	on(1.5, 'ashka', { h: 0.1, distance: 4, yaw: 312, pitch: 1, lens: 22 }, { distance: 3.6 }, { aperture: 2 })
	on(2.25, 'skarneth', { h: 0, distance: 6, yaw: 52, pitch: -9, lens: 24 }, { distance: 5.4 }, { aperture: 2 })
	on(
		3,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0.2, distance: 17, yaw: 0, pitch: 1, lens: 32 },
		{ distance: 11 },
		{ handheld: 0.2, ease: 'in' }
	)
	on(3.95, ['ashka', 'footL'], { h: 0.15, distance: 4.2, yaw: 330, pitch: 2, lens: 32 }, undefined, { handheld: 0.3 })
	on(4.3, 'skarneth', { h: -0.6, distance: 8, yaw: 78, pitch: -5, lens: 34 }, { distance: 6 }, { handheld: 0.3 })
	by(4.68, [0.1, 0.05, 1.98], { distance: 7.6, yaw: 12, pitch: -7, lens: 32 }, { distance: 5.6, yaw: -4 }, { ease: 'out' })
	on(5.45, ['ashka', 'skarneth'], { h: -0.7, distance: 9.5, yaw: 338, pitch: 1, lens: 34 }, { yaw: 356 }, { handheld: 0.25 })
	on(7, ['ashka', 'skarneth'], { h: -0.8, distance: 8, yaw: 32, pitch: -2, lens: 34 }, { yaw: 18 }, { handheld: 0.25 })
	on(
		8.6,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0, distance: 6.6, yaw: 18, pitch: -2, lens: 34 },
		{ yaw: 6, distance: 5.8 }
	)
	on(9.75, 'skarneth', { h: -0.3, distance: 6.4, yaw: 78, pitch: -7, lens: 30 }, { distance: 5.8 }, { handheld: 0.15 })

	// ---- the lock
	on(11.1, ['ashka', 'skarneth'], { h: 0, distance: 7, yaw: 356, pitch: -1, lens: 28 }, { distance: 5 }, { handheld: 0.15, ease: 'steady' })
	on(12.8, ['ashka', 'footL'], { h: 0.1, distance: 4.4, yaw: 336, pitch: 3, lens: 32 }, undefined, { handheld: 0.2 })
	on(13.5, 'ashka', { h: 0.05, distance: 4.4, yaw: 330, pitch: -1, lens: 24 }, { distance: 3.8 }, { aperture: 2.4, handheld: 0.2 })
	on(
		14.45,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0.3, distance: 10.5, yaw: 15, pitch: 1, lens: 34 },
		{ distance: 9.4 },
		{ handheld: 0.2 }
	)

	// ---- thrown
	on(15.7, ['ashka', 'hips'], { h: 0.4, distance: 8.4, yaw: 16, pitch: -3, lens: 34 }, { distance: 7.4, h: 0.5, pitch: 6 })
	on(17.15, 'ashka', { h: 0.5, distance: 5, yaw: 76, pitch: 8, lens: 32 }, { distance: 4.4 }, { aperture: 4, handheld: 0.15 })
	// (from where her sword is: her face, and him behind her)
	by(19.2, [-7.15, 2.7, 0.3], { h: 0.1, distance: 4.2, yaw: 74, pitch: 5, lens: 30 }, { distance: 3.8 }, { aperture: 4 })
	by(20.3, [-6.5, 1.9, 1.1], { distance: 8.5, yaw: 300, pitch: 3, lens: 36 }, { distance: 7.6 })

	// ---- fury
	on(21.55, 'ashka', { h: 0, distance: 5.4, yaw: 316, pitch: -3, lens: 28 }, { distance: 4.2 }, { ease: 'in' })
	on(22.95, ['ashka', 'skarneth'], { h: -0.7, distance: 9, yaw: 6, pitch: -2, lens: 34 }, { yaw: 350 }, { handheld: 0.3 })
	on(24.35, 'skarneth', { h: -0.6, distance: 7, yaw: 52, pitch: -4, lens: 34 }, undefined, { handheld: 0.3 })
	on(25.08, 'skarneth', { h: -0.1, distance: 5.4, yaw: 34, pitch: -4, lens: 30 }, { distance: 4.6, yaw: 26 }, { ease: 'out' })
	on(
		25.9,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0.4, distance: 11, yaw: 354, pitch: 2, lens: 32 },
		{ distance: 10 }
	)
	on(27.3, 'skarneth', { h: 0.1, distance: 5, yaw: 50, pitch: 2, lens: 24 }, { distance: 4.3 }, { aperture: 2 })
	on(29.7, 'skarneth', { h: -0.5, distance: 9, yaw: 112, pitch: -9, lens: 32 }, { distance: 8.2 }, { ease: 'steady' })

	// ---- he stops playing
	on(30.85, ['ashka', 'skarneth'], { h: -0.2, distance: 6.6, yaw: 8, pitch: -3, lens: 30 }, { distance: 5.8 })
	on(31.95, ['ashka', 'hips'], { h: 0.4, distance: 7, yaw: 338, pitch: -2, lens: 32 }, { distance: 6 })
	on(33.35, 'ashka', { h: 0, distance: 4.2, yaw: 306, pitch: 0, lens: 24 }, { distance: 3.8 }, { aperture: 2 })
	on(
		34.9,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0.7, distance: 15, yaw: 2, pitch: 1, lens: 30 },
		{ distance: 13 },
		{ ease: 'steady' }
	)
	on(36.3, 'skarneth', { h: 0.4, distance: 9, yaw: 62, pitch: -17, lens: 34 }, { distance: 8.2 })
	on(37.35, 'ashka', { h: 0, distance: 3.8, yaw: 298, pitch: -2, lens: 22 }, { distance: 3.3 }, { aperture: 1.8, ease: 'steady' })

	// ---- stopped
	by(38.12, [-1.45, 0.3, 1.35], { distance: 5.8, yaw: 12, pitch: -4, lens: 32 }, { distance: 4.6, yaw: 4 }, { ease: 'out' })
	on(38.5, 'orsen', { h: 0, distance: 5.4, yaw: 338, pitch: -4, lens: 26 }, { distance: 4.6 })
	on(39.2, ['orsen', 'skarneth'], { h: -0.4, distance: 10.5, yaw: 350, pitch: -2, lens: 34 })
	on(39.85, 'skarneth', { h: -0.2, distance: 8, yaw: 322, pitch: -5, lens: 32 }, { distance: 7 })
	on(40.65, ['skarneth', 'hips'], { h: 0, distance: 10, yaw: 2, pitch: -2, lens: 34 }, { distance: 9 })
	// (Orsen, who stands between them and the lens here, is not in it)
	on(42, ['ashka', 'sylie'], { h: -0.3, distance: 6, yaw: 318, pitch: 0, lens: 28 }, { distance: 5.2 }, { aperture: 3, keep: [] })
	on(43.7, 'skarneth', { h: 0, distance: 6.4, yaw: 62, pitch: -6, lens: 28 }, { distance: 5 }, { handheld: 0.2 })

	// ---- three against one (his ship's wheel hides them from the south: from the west, and from before them)
	on(45, ['ashka', 'orsen', 'sylie'], { h: -0.4, distance: 9, yaw: 254, pitch: -1, lens: 32 }, { distance: 8 }, { handheld: 0.15 })
	on(45.85, 'skarneth', { h: -0.9, distance: 10.5, yaw: 120, pitch: -2, lens: 34 }, { yaw: 110 }, { handheld: 0.3 })
	on(47.1, 'skarneth', { h: -0.7, distance: 9, yaw: 306, pitch: -3, lens: 34 }, { yaw: 318 }, { handheld: 0.3 })
	on(48.6, 'skarneth', { h: -0.7, distance: 9, yaw: 118, pitch: -3, lens: 34 }, { yaw: 108 }, { handheld: 0.3 })

	// ---- he hits back
	on(49.6, ['orsen', 'skarneth'], { h: -0.2, distance: 7, yaw: 336, pitch: -7, lens: 32 }, { distance: 6.4 })
	on(50.85, ['orsen', 'hips'], { h: 0.2, distance: 6.4, yaw: 24, pitch: 1, lens: 34 }, { distance: 5.8 })
	on(51.55, ['sylie', 'skarneth'], { h: -0.3, distance: 9, yaw: 42, pitch: -8, lens: 34 }, { distance: 8 })
	on(52.55, ['sylie', 'hips'], { h: 0.3, distance: 6.6, yaw: 152, pitch: 2, lens: 32 }, { distance: 6 })
	on(53.15, ['ashka', 'hips'], { h: 0.3, distance: 8, yaw: 74, pitch: 0, lens: 34 }, { distance: 6.6 }, { handheld: 0.15 })
	on(54.15, 'skarneth', { h: 0, distance: 6.6, yaw: 40, pitch: 0, lens: 28 }, { distance: 5.8 }, { handheld: 0.15 })
	on(55.35, 'orsen', { h: 0, distance: 6, yaw: 222, pitch: 0, lens: 28 }, { distance: 5.4 }, { aperture: 3 })

	// ---- the horn, and all three of them
	// (from the west: from the south it is all behind the wheel on Orsen's back)
	by(56.3, [2.8, 0.2, 2.15], { distance: 9.4, yaw: 104, pitch: -9, lens: 36 }, { distance: 7.8, yaw: 94, h: 0.75, pitch: -11 }, { ease: 'out' })
	on(56.95, ['sylie', 'skarneth'], { h: -0.3, distance: 9, yaw: 312, pitch: -4, lens: 34 }, { yaw: 320 }, { handheld: 0.15 })
	by(58.35, [2.7, 0.2, 1.5], { distance: 10, yaw: 192, pitch: -3, lens: 34 }, { distance: 8 })
	on(59.12, ['skarneth', 'footR'], { h: 0.6, distance: 7, yaw: 326, pitch: 3, lens: 34 }, undefined, { handheld: 0.25 })
	on(60, 'skarneth', { h: -1, distance: 16, yaw: 0, pitch: 1, lens: 30 }, { distance: 14 })

	// ---- step by step
	on(61.6, 'skarneth', { h: -0.9, distance: 10.5, yaw: 142, pitch: -2, lens: 34 }, { yaw: 152 }, { handheld: 0.3 })
	on(62.7, 'skarneth', { h: -0.6, distance: 8.4, yaw: 306, pitch: -3, lens: 34 }, undefined, { handheld: 0.3 })
	on(63.4, 'skarneth', { h: -0.8, distance: 9, yaw: 150, pitch: -2, lens: 34 }, undefined, { handheld: 0.3 })
	on(64.4, 'skarneth', { h: -0.1, distance: 6, yaw: 34, pitch: -4, lens: 28 }, undefined, { handheld: 0.3 })
	on(65.2, ['ashka', 'skarneth'], { h: -0.8, distance: 12.5, yaw: 184, pitch: 0, lens: 32 }, { distance: 11 }, { handheld: 0.2 })
	on(66.6, 'skarneth', { h: -0.7, distance: 9, yaw: 146, pitch: -4, lens: 34 }, undefined, { handheld: 0.3 })
	on(67.55, 'skarneth', { h: -0.3, distance: 7, yaw: 28, pitch: -3, lens: 32 }, { distance: 5.6 }, { ease: 'out' })

	// ---- he laughs
	on(
		68.7,
		[
			['ashka', 'hips'],
			['skarneth', 'hips']
		],
		{ h: 0.7, distance: 15, yaw: 0, pitch: 1, lens: 30 },
		{ distance: 13.5 },
		{ ease: 'steady' }
	)
	on(70.55, 'skarneth', { h: 0, distance: 6, yaw: 32, pitch: 0, lens: 26 }, { distance: 5.2 }, { aperture: 2.4 })
	on(72.7, ['ashka', 'orsen', 'sylie'], { h: 0, distance: 6, yaw: 292, pitch: -1, lens: 28 }, { distance: 5.5 }, { aperture: 3 })
	on(73.8, 'skarneth', { h: 0, distance: 7.4, yaw: 140, pitch: -6, lens: 32 }, { distance: 9 }, { ease: 'steady' })
	on(76.4, 'skarneth', { h: -0.7, distance: 13, yaw: 114, pitch: 11, lens: 36 }, { distance: 22 }, { ease: 'steady' })
	const { x, z } = C
	cuts.push({
		from: 79.4,
		view: { x: x + 24, z: z - 1, h: 2, distance: 14, yaw: 56, pitch: 8, lens: 34 },
		look: { to: { z: z + 2, yaw: 42 }, ease: 'steady', aperture: 5.6, open: OPEN }
	})

	// ---- and what stands behind them
	on(81.9, 'ashka', { h: 0.05, distance: 4.4, yaw: 296, pitch: 0, lens: 24 }, { distance: 4 }, { aperture: 4 })
	on(83.4, 'ashka', { h: 0, distance: 17, yaw: 270, pitch: 0, lens: 36 }, { distance: 14 }, { ease: 'steady', open: OPEN })
	cuts.push({
		from: 85.9,
		view: { x: x + 4, z: z - 4.5, h: 2.3, distance: 7.5, yaw: 282, pitch: -2, lens: 38 },
		look: { to: { x: x + 4.6, distance: 6 }, ease: 'steady', aperture: 5.6, open: OPEN }
	})
	cuts.push({
		from: 88,
		view: { x: x + 12, z, h: 2.4, distance: 24, yaw: 0, pitch: 7, lens: 34 },
		look: { to: { distance: 17 }, ease: 'steady', open: -0.3 }
	})

	// ---- face to face
	on(90.7, ['ashka', 'skarneth'], { h: 0, distance: 8.6, yaw: 0, pitch: 0, lens: 26 }, { distance: 7 }, { ease: 'steady', aperture: 8 })
	on(
		93.6,
		['ashka', 'orsen', 'sylie'],
		{ h: 0, distance: 5.2, yaw: 350, pitch: 0, lens: 24 },
		{ yaw: 358, distance: 4.8 },
		{ ease: 'steady', aperture: 8 }
	)
	on(95.2, 'skarneth', { h: 0, distance: 4.6, yaw: 14, pitch: 0, lens: 24 }, { distance: 4 }, { ease: 'steady', aperture: 4 })
	// (and it stays there: the black comes down on their eyes)
	on(96.4, ['ashka', 'skarneth'], { h: 0, distance: 7.4, yaw: 0, pitch: 0, lens: 24 }, { distance: 5.9 }, { ease: 'steady', aperture: 8 })

	cuts.forEach(({ from, view, look, lit }, i) => {
		const next = cuts[i + 1]
		const [starts, ends] = [film.filmed(from), next ? film.filmed(next.from) : BLACK]
		film.shot(starts, ends, view, { of: [], ...look })
		if (!lit || (view.distance ?? 0) > FAR) return
		// (as a set is lit, for each shot anew: one from beside the camera, a stronger one from behind them, that draws their edges in the rain)
		film.during(starts, ends, () => {
			const lights = LIGHTS.map(({ turned, away, h, much }) => {
				const way = (((view.yaw ?? 0) + turned) * Math.PI) / 180
				const offset = [-Math.sin(way) * away, h, -Math.cos(way) * away] as const
				return film.fx('duel-key', { on: cast[lit].at(film.world(film.time)).prop.id, offset, params: { much } })
			})
			return () => lights.forEach((light) => light?.stop())
		})
	})
}

/** The lights of a shot: how far round from the camera they stand, how far from who is lit, how high, how strong */
const LIGHTS = [
	{ turned: 50, away: 6, h: 5, much: 0.45 },
	{ turned: 205, away: 5, h: 6, much: 1.1 }
]
const FAR = 18
const EVERYONE: readonly Fighter[] = ['ashka', 'skarneth', 'orsen', 'sylie']
const PARTS: ReadonlySet<string> = new Set<Part>(['hips', 'head', 'footL', 'footR', 'grip', 'tip'])
