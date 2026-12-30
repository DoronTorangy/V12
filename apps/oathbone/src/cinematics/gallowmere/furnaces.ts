/**
 * The furnaces: the ending. The mountain is warm, and for once she smiles. Under it Oma goes along the ovens and asks what burns in them.
 * What it is, nobody shows: a ring in a grate, a face before a fire, and the graves behind the mountain, open, as neat as drawers
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { CHAPEL, FURNACES, GRAVES, NURSERY } from '../../game/missions/gallowmere/places'
import { type Film, talk } from '../kit'
import { ashkaAt, at, faceOf, GOLD, lamp, music, omaAt, people, says, sleepers, SNOW, sound, staged, thing, WARM } from './stage'

const { x: X, z: Z } = NURSERY
const { x: FX, z: FZ } = FURNACES
const { x: GX, z: GZ } = GRAVES
/** Before the middle furnace's mouth */
const MOUTH = at(FX, FZ + 2.1)
const BEFORE = at(FX - 0.1, FZ - 0.1)
/** Where the ring is seen from near */
const GRATE = at(FX, FZ - 1.6)
/** A step at the west end of the nursery, the oven's light on her */
const STEP = at(X - 4.6, Z + 0.2)
const COMES = at(X - 8.2, Z - 0.6)
const OMA = at(X - 6, Z - 0.9)

const HALL: Pick<MapEnvironment, 'lights'> = {
	lights: [
		lamp(20, at(X + 6.4, Z), 1.6, GOLD, 1.2, 14),
		lamp(21, at(X - 2.6, Z - 1), 2.5, GOLD, 0.7, 7),
		lamp(22, at(X - 7.4, Z + 1), 2.7, GOLD, 0.45, 7)
	]
}
/**
 * For her smile alone: the oven's light, low and from her left, on one half of her face. The other half falls into brown: a smile this small
 * is only seen by the shadow at the corner of the mouth
 */
const ONE_SIDE: MapEnvironment = {
	...WARM,
	light: { ...WARM.light, ambient: 0.33, ambientColor: [0.78, 0.56, 0.42], sun: 0.08 },
	lights: [lamp(27, at(STEP.x + 1.1, STEP.z + 1.9), 1.15, GOLD, 2.4, 5), lamp(28, at(STEP.x - 3.2, STEP.z - 1), 2.2, GOLD, 0.3, 5)]
}
const VAULT: Pick<MapEnvironment, 'lights'> = {
	lights: [
		lamp(23, at(FX, FZ + 1), 1.8, GOLD, 1.1, 9),
		lamp(24, at(FX - 11, FZ + 1), 1.8, GOLD, 0.9, 11),
		lamp(25, at(FX + 11, FZ + 1), 1.8, GOLD, 0.9, 11)
	]
}

export const furnaces = staged(92, { ...CHAPEL, radius: 70 }, async (film, cut) => {
	const [ashka, oma, { children }, running, grate, lantern] = await Promise.all([
		ashkaAt(film, STEP, 90),
		omaAt(film, at(FX - 12.5, FZ - 1.4), 90),
		sleepers(film, 40),
		people(film, 'kiln_child_1', [at(X + 6, Z - 0.6), at(X + 4.8, Z + 0.5), at(X - 7, Z - 0.7), at(X - 8.2, Z + 0.6)], 270, {
			bare: true,
			scale: 0.92
		}),
		thing(film, 'furnace_grate', GRATE, { high: 1.1 }),
		thing(film, 'lantern', at(FX - 12.5, FZ - 1.4), { scale: 0.55, high: 0.9 })
	])
	film.fade(0, 2.6, 1, 0)

	// every window golden, and snow. (What lies under them is not in the picture yet)
	film.set(0, () => cut.env.apply({ ...SNOW, lights: [] }, 0))
	film.grade(0, { exposure: 1.25, vignette: 0.3, saturation: 1 })
	music(film, 0, null, { crossfade: 2 })
	film.shot(0, 6, { x: GX, z: GZ + 10, h: 10.5, distance: 25, yaw: 8, pitch: -6, lens: 36 }, { of: [], to: { distance: 23 }, ease: 'steady' })

	// children run through a hall where there was ice
	const inside = 6
	film.set(inside, () => cut.env.apply({ ...WARM, ...HALL }, 0))
	film.grade(inside, { exposure: 1.06, vignette: 0.26, saturation: 1.02 }, 0)
	const laps = [
		[at(X - 7.4, Z - 0.7), at(X + 5, Z - 0.9)],
		[at(X - 7.8, Z + 0.7), at(X + 4, Z + 0.4)],
		[at(X + 5.6, Z - 0.3), at(X - 7, Z - 0.6)],
		[at(X + 6, Z + 0.7), at(X - 7, Z + 0.7)]
	]
	for (const [i, child] of running.entries()) {
		let time = inside - 1 + i * 0.35
		for (let lap = 0; lap < 3; lap++)
			for (const place of laps[i]) time = child.walk(time, [place], { speed: 2.7 + child.seed * 0.7, clip: 'Running_A' })
	}
	const smiles = inside + 5
	// (she sits before the lens in this one: she is seen in the next)
	ashka.fade(inside, 0, 0).fade(smiles, 1, 0)
	ashka.lift(-20, 0.22, 0).play(-20, ['Sit_Fire'], { loop: true })
	film.shot(
		inside,
		inside + 5,
		{ x: X + 1, z: Z, h: 0.95, distance: 7.6, yaw: 82, pitch: 7, lens: 36 },
		{ of: [], to: { distance: 6.8 }, ease: 'steady' }
	)
	// she sits on a step and lets it be warm on her face
	// (the one minute that is good. It stops as the furnace door is opened, and stays away until they march)
	film.set(smiles, () => cut.env.apply(ONE_SIDE, 0))
	film.grade(smiles, { exposure: 1, vignette: 0.34, saturation: 1 }, 0)
	// (the children run through the picture before this one, and not behind her)
	for (const each of running) each.fade(smiles, 0, 0)
	music(film, smiles, 'accord-furnace', { crossfade: 3, volume: 0.55 })
	film.shot(
		smiles,
		smiles + 6,
		{ on: ashka, h: ashka.tall * 0.54, distance: 3, yaw: 292, pitch: 0, lens: 24 },
		{ of: [ashka], to: { distance: 2.5 }, ease: 'steady', aperture: 2.2 }
	)

	// (a small one, tired, and gone again before the picture is. It is played in a loop so that no blink is laid over it)
	ashka.play(smiles + 0.9, ['Sit_Warm'], { loop: true }).play(smiles + 6.5, ['Sit_Fire'], { loop: true })

	const ring = below(film, smiles + 6)
	const back = behind(film, ring)

	// nobody asks it. Somebody says it
	film.set(back, () => cut.env.apply({ ...WARM, ...HALL, light: { ...WARM.light, ambient: 0.44 } }, 0))
	film.grade(back, { exposure: 1.06, vignette: 0.32, saturation: 0.94 }, 0)
	for (const each of running) each.fade(back, 0, 0)
	const arrives = oma.stand(back, COMES, Math.PI / 2).walk(back, [OMA], { speed: 1.1 })
	oma.face(arrives, STEP, 0.4).play(arrives, 'Free_Idle', { loop: true })
	film.shot(
		back,
		back + 3.4,
		{ x: STEP.x - 0.6, z: Z - 0.2, h: oma.tall * 0.52, distance: 6.4, yaw: 326, pitch: 6, lens: 46 },
		{ of: [ashka, oma], to: { distance: 5.9 }, ease: 'steady' }
	)
	const [know, dont, found, asleep, yes, warm, is, march] = talk(film, back + 3.5, [
		says(oma, 'gallowmere.furnaces.oma.know', { to: ashka, gesture: false }),
		says(ashka, 'gallowmere.furnaces.ashka.dont', { to: null, gesture: false, stands: true, after: 0.8 }),
		says(oma, 'gallowmere.furnaces.oma.ring', { to: ashka, gesture: false, after: 0.9, seconds: 5.2 }),
		says(ashka, 'gallowmere.furnaces.ashka.asleep', { to: null, gesture: false, stands: true, after: 1.4 }),
		says(oma, 'gallowmere.furnaces.oma.yes', { to: ashka, gesture: false, after: 0.7 }),
		says(ashka, 'gallowmere.furnaces.ashka.warm', { to: null, gesture: false, stands: true, after: 0.6 }),
		says(oma, 'gallowmere.furnaces.oma.warm', { to: ashka, gesture: false, after: 0.9 }),
		says(ashka, 'gallowmere.furnaces.ashka.march', { to: null, gesture: false, stands: true, after: 1.6, seconds: 4 })
	])
	// (her face comes up as she hears it, and stays there: held before the smile, which does not come. At the end it sinks again)
	ashka
		.play(know[1] - 0.6, ['Sit_Warm'], { loop: true })
		.play(know[1] + 0.35, ['Sit_Warm'], { loop: true, from: 0.95, rate: 0.01 })
		.play(march[1] + 0.5, ['Sit_Fire'], { loop: true })
	music(film, know[0], null, { crossfade: 2 })
	const HERS = { turns: false, aside: -24, near: 'face' } as const
	const OVEN = at(X + 7, Z)
	faceOf(film, back + 3.4, know[1] + 0.3, oma, ashka, { near: 'face', aside: 18 })
	faceOf(film, know[1] + 0.3, dont[1] + 0.5, ashka, OVEN, HERS)
	faceOf(film, dont[1] + 0.5, found[1] + 0.4, oma, ashka, { near: 'face', aside: 18 })
	faceOf(film, found[1] + 0.4, asleep[1] + 0.3, ashka, OVEN, HERS)
	// (they are: that is the whole of her answer)
	film.shot(
		asleep[1] + 0.3,
		yes[1] + 0.4,
		{ x: X + 1.6, z: Z + 2.3, h: 0.7, distance: 3.2, yaw: 322, pitch: 20, lens: 28 },
		{ of: [], keep: children, to: { distance: 2.8 }, ease: 'steady' }
	)
	faceOf(film, yes[1] + 0.4, warm[1] + 0.3, ashka, OVEN, HERS)
	faceOf(film, warm[1] + 0.3, is[1] + 0.5, oma, ashka, { near: 'face', aside: 18 })
	const ends = march[1] + 2.6
	faceOf(film, is[1] + 0.5, ends, ashka, OVEN, HERS)
	music(film, march[1], 'loss-under', { crossfade: 2, volume: 0.7 })
	film.fade(ends - 1.4, ends, 0, 1)
	film.seconds = ends + 0.4
	await film.warm([0, inside, smiles, smiles + 7, ring + 1, back, back + 4])

	/** Oma goes along the furnaces with a lamp she no longer needs, and opens a door. Gives the second she has shut it again */
	function below(_: Film, from: number): number {
		film.set(from, () => cut.env.apply({ ...WARM, ...VAULT }, 0))
		film.grade(from, { exposure: 1.15, vignette: 0.36, saturation: 1 }, 0)
		music(film, from, null, { crossfade: 2.4 })
		const opens = oma.walk(from, [at(FX - 3, FZ - 1.5), BEFORE], { speed: 1.9 })
		held(from, opens)
		film.shot(
			from,
			from + 4.6,
			{ x: FX - 7, z: FZ + 0.6, h: 2.4, distance: 9, yaw: 12, pitch: 5, lens: 50 },
			{ of: [], keep: [oma], to: { x: FX - 4 }, ease: 'steady' }
		)
		film.shot(
			from + 4.6,
			opens,
			{ x: BEFORE.x - 1, z: BEFORE.z, h: oma.tall * 0.6, distance: 7.6, yaw: 330, pitch: 3, lens: 36 },
			{ of: [oma], to: { distance: 6.8 }, ease: 'steady' }
		)
		oma.face(opens - 0.1, MOUTH, 0.3).play(opens, 'Push_Door', { rate: 0.8 })
		const open = opens + 2.9
		sound(film, open, 'gate-opens', MOUTH, 0.45)
		const OPEN = [...VAULT.lights!, lamp(26, at(FX, FZ + 1.5), 1.7, GOLD, 0.85, 5)]
		// the fire is on her face before one knows what she sees
		film.set(open, () => cut.env.apply({ lights: OPEN }, 0.5))
		oma.play(open + 0.6, 'Free_Idle', { loop: true })
		const looks = open + 3.2
		film.shot(
			opens,
			open + 1.2,
			{ x: FX + 0.2, z: FZ + 0.4, h: oma.tall * 0.58, distance: 7, yaw: 52, pitch: 4, lens: 38 },
			{ of: [oma], ease: 'steady', to: { distance: 6.6 } }
		)
		film.shot(
			open + 1.2,
			looks,
			{ on: oma, h: oma.eyesAt(open) - 0.08, distance: 3.2, yaw: 196, pitch: 2, lens: 22 },
			{ of: [oma], to: { distance: 2.9 }, ease: 'steady' }
		)
		// a ring. (The grate is brought out before the fire for this, or its glow would drown what is so small; and it has one small light of its own)
		oma.fade(looks, 0, 0).fade(looks + 3, 1, 0)
		grate
			?.fade(-30, 0, 0)
			.fade(looks, 1, 0)
			.fade(looks + 3, 0, 0)
		film.set(looks, () => cut.env.apply({ lights: [lamp(29, at(GRATE.x + 1.1, GRATE.z + 0.5), 1.9, GOLD, 0.55, 4)] }, 0))
		film.set(looks + 3, () => cut.env.apply({ lights: OPEN }, 0))
		if (grate)
			film.shot(
				looks,
				looks + 3,
				{ on: grate, h: 0.14, distance: 1.15, yaw: 14, pitch: 66, lens: 26 },
				{ of: [], to: { distance: 0.85 }, ease: 'steady' }
			)
		// she looks for a long time
		const shuts = looks + 8
		film.shot(
			looks + 3,
			shuts,
			{ on: oma, h: oma.eyesAt(open) - 0.05, distance: 2.7, yaw: 192, pitch: 1, lens: 20 },
			{ of: [oma], to: { distance: 2.4 }, ease: 'steady' }
		)
		oma.play(looks + 5.4, 'Free_LookDown')
		film.set(shuts - 0.9, () => cut.env.apply(VAULT, 0.4))
		sound(film, shuts - 0.8, 'gate-shuts', MOUTH, 0.6)
		return shuts
	}
	function held(from: number, until: number): void {
		if (!lantern) return
		for (let time = from; time < until; time += 0.1) {
			const { x, z } = oma.place(time)
			const facing = oma.facing(time)
			lantern.shift(
				time,
				at(x + Math.sin(facing) * 0.45 + Math.cos(facing) * 0.4, z + Math.cos(facing) * 0.45 - Math.sin(facing) * 0.4),
				0.1,
				'steady'
			)
		}
		lantern.fade(until + 0.1, 0, 0)
	}
	/** Behind the mountain: the first picture again, and now what lies under the golden windows. Gives the second it is over */
	function behind(_: Film, from: number): number {
		film.set(from, () => cut.env.apply({ ...SNOW, lights: [] }, 0))
		film.grade(from, { exposure: 1.3, vignette: 0.34, saturation: 0.95 }, 0)
		film.shot(
			from,
			from + 6.4,
			{ x: GX, z: GZ + 10, h: 10.5, distance: 25, yaw: 8, pitch: -6, lens: 36 },
			{ of: [], to: { z: GZ + 1, h: 1, pitch: 26 }, ease: 'soft' }
		)
		return from + 6.4
	}
})
