/** Kell, the end of the chapter: the last herd is in the water, and on the bank somebody is coming after them on foot. Then the field at night */
import type { Cut } from '@v12-engine/client'
import { acting, beside } from 'folk/view'
import { FORD, HUB } from '../../game/missions/stones/places'
import { environments } from '../../look/environments'
import { maps } from '../../maps'
import { type Actor, chance, dress, type Film, talk } from '../kit'
import { wades } from '../causeway/stage'
import {
	at,
	breath,
	cattle,
	fallen,
	faceOf,
	getsUp,
	HIS_SIZE,
	ilkaAt,
	KELLS_SIZE,
	kellOn,
	lies,
	lowEyes,
	music,
	NO_LIGHT,
	riders,
	says,
	scattered,
	somebody,
	sound,
	staged,
	stays,
	torrunAt,
	type Way
} from './stage'

/** The near bank of the ford */
const HE = at(FORD.x, FORD.z - 10.4)
const SHE = at(FORD.x + 2.6, FORD.z - 9.2)
const COMES = at(FORD.x - 1.5, FORD.z - 32)
/** How near he is let come */
const BEFORE = at(FORD.x - 0.6, FORD.z - 14)
/** Where he goes down on his knees with him */
const KNEELS = at(BEFORE.x + 0.2, BEFORE.z + 1.1)
const { x: X, z: Z } = HUB
/** The water of the ford, over everything */
const SURFACE = 3
/** The mouth of the Cold Mountain's furnace, very far off: small, and hung on the line from the last shot's camera to the mountain (at its true distance the haze takes it) */
const FAR = at(148.6, 158)

export const kell = staged(94, { x: 150, z: 160, radius: 120 }, async (film, cut) => {
	const [torrun, holding, dying, ilka, speaks, brother, herd, last] = await Promise.all([
		torrunAt(film, HE, 180),
		torrunAt(film, KNEELS, 180, true),
		kellOn.dead(film, KNEELS, 0, true),
		ilkaAt(film, SHE, 190),
		// (near by, and with nothing in her hands: a bow as long as she is hides whatever face is behind it)
		ilkaAt(film, SHE, 190, true),
		kellOn.dead(film, COMES, 0),
		cattle(film, [at(148, 201), at(151.6, 203.4), at(149.4, 206.4), at(153, 209), at(147, 210.4)], 0),
		riders(film, [at(155, 200.6), at(144.6, 203)], 0)
	])
	for (const each of [torrun, ...last]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 6 })
	// (in her usual rest she stretches with her bow, arms wide: not here)
	ilka.play(0, 'Talk_Listen', { loop: true })
	for (const cow of herd) cow.play(0, 'idle', { loop: true, from: cow.seed * 3 })
	// (his own way to stand: what the other dead do bends him double, and it is his face that matters)
	brother.play(0, 'Idle_A', { loop: true })
	film.set(0, () => cut.env.apply({ ...NO_LIGHT, lights: [] }, 0))
	film.grade(0, { exposure: 1.22, contrast: 1.12, saturation: 0.86, vignette: 0.36 })
	await darkHouses(film)
	const night = bank(film, { torrun, ilka, speaks, brother, holding, dying, herd, last })
	// the bank: what light there is comes off the water. The field: a moon, and what shines in the dead
	dress(film, { until: night, key: '#c6d0e4', rim: '#b4ccf6', much: 0.85, rimMuch: 1.1, air: 'ash' })
	dress(film, { from: night, key: '#7f96cc', rim: '#a9c2ff', much: 0.85, rimMuch: 1.2, air: 'ash' })
	await field(film, cut, night, [torrun, ilka, speaks, brother, holding, dying, ...herd, ...last])
	await film.warm([0, 6, night + 1, night + 9])
})

/** The farms' windows shine by themselves, on every map: here nobody lives any more, so for this film the houses stand there again without a light */
async function darkHouses(film: Film): Promise<void> {
	const { doodads } = await maps.stones()
	const houses = doodads.filter(({ model }) => /farmhouse|barn/.test(model))
	film.without(
		-1,
		film.seconds,
		houses.map(({ id }) => ({ kind: 'doodad' as const, id }))
	)
	await Promise.all(
		houses.map(({ model, x, z, yaw = 0 }) =>
			film.thing(
				{ src: model, scale: 1, fileColours: true, tint: [0.62, 0.6, 0.62], material: { lit: { emissive: [0, 0, 0], color: [0.5, 0.46, 0.44] } } },
				{ at: at(x, z), facing: yaw }
			)
		)
	)
}

type Those = Record<'torrun' | 'ilka' | 'speaks' | 'brother' | 'holding' | 'dying', Actor> & Record<'herd' | 'last', Actor[]>

/** The ford. Gives the second it is night */
function bank(film: Film, { torrun, ilka, speaks, brother, holding, dying, herd, last }: Those): number {
	film.fade(0, 1.4, 1, 0)
	music(film, 0, null, { crossfade: 1.4 })
	const over = (each: Actor) => [at(each.place(0).x, each.place(0).z + 24)]
	for (const cow of herd) cow.walk(cow.seed * 0.6, over(cow), { speed: 1.5, clip: 'move' })
	for (const each of last) each.walk(each.seed * 0.6, over(each), { speed: 1.9, clip: 'Walking_A' })
	for (const each of [...herd, ...last]) wades(film, each, 0.4, 9, SURFACE)
	for (const [i, each] of herd.entries()) sound(film, 0.5 + i * 0.8, 'water-hit', each.place(0), 0.3)
	breath(film, [torrun, ilka, speaks], 4, 23)
	sound(film, 0.4, 'highwater-hit', FORD, 0.4)
	film.shot(0, 4.6, { x: 150, z: 205, h: 1.6, distance: 14, yaw: 330, pitch: 7, lens: 38 }, { to: { distance: 12.6 }, of: [], ease: 'steady' })
	// one rider without a horse
	const arrives = brother.walk(0.5, [at(BEFORE.x - 0.4, BEFORE.z - 6), BEFORE], { speed: 1.35, clip: 'Walking_Dead', then: 'Idle_A' })
	brother.face(arrives + 0.1, HE, 0.4)
	film.shot(
		4.6,
		7.6,
		{ x: HE.x, z: HE.z - 1, h: 1.9, distance: 6.6, yaw: 168, pitch: 1, lens: 30 },
		{ of: [], keep: [torrun], to: { distance: 6 }, ease: 'steady', aperture: 2, focus: [0, 13] }
	)
	// what one hears of him: one foot that is set down, and one that is brought after it
	for (const when of [6.2, 7, 7.8, 8.6]) sound(film, when, 'duel-step', BEFORE, 0.6)
	film.shot(7.6, 9, { on: brother, h: 0.35, distance: 3, yaw: 148, pitch: 0, lens: 28 }, { of: [], keep: [brother], ease: 'steady', aperture: 2 })
	// (a yellow strip, and what one sees through him)
	shines(film, brother, 0, 27)
	stays(film, 7.6, 9, 'film-lamp', at(BEFORE.x + 2.6, BEFORE.z - 5), { much: 0.7, color: '#b4ccf6', range: 9 })
	film.shot(
		9,
		11.6,
		{ on: brother, eyes: -0.4, distance: 3.9, yaw: 166, pitch: -12, lens: 28 },
		{ of: [brother], to: { distance: 3.5 }, handheld: 0.06 }
	)
	for (const each of [ilka, speaks]) each.face(11.2, HE, 0.2)
	speaks.fade(-30, 0, 0).fade(11.6, 1, 0)
	ilka.fade(11.6, 0, 0)
	const [look, his, why] = talk(film, 11.6, [
		says(speaks, 'stones.kell.ilka.look', { to: torrun, gesture: 'shakeHead' }),
		says(torrun, 'stones.kell.torrun.brother', { to: brother, gesture: false, after: 1 }),
		says(speaks, 'stones.kell.ilka.why', { to: torrun, gesture: false, after: 0.7 })
	])
	// the tune of the morning, on one low string
	music(film, look[0], 'stones-kell', { crossfade: 3, volume: 0.7 })
	faceOf(film, 11.6, look[1] + 0.3, speaks, torrun, { aside: -20 })
	faceOf(film, look[1] + 0.3, his[1] + 0.4, torrun, brother, { near: 'face' })
	faceOf(film, his[1] + 0.4, why[1] + 0.5, speaks, torrun, { near: 'face', aside: -20 })

	// he goes to him
	const goes = why[1] + 0.4
	speaks.fade(goes + 0.1, 0, 0)
	ilka.fade(goes + 0.1, 1, 0)
	const meets = at(BEFORE.x + 0.2, BEFORE.z + 1.7)
	const there = torrun.walk(Math.max(goes, arrives - 1), [meets], { speed: 1.2 })
	torrun.face(there, BEFORE, 0.2)
	film.shot(
		goes + 0.1,
		there + 0.4,
		{ x: BEFORE.x, z: BEFORE.z + 1.4, h: 1.7, distance: 8, yaw: 84, pitch: 2, lens: 34 },
		{ of: [torrun, brother], to: { distance: 6.4 }, ease: 'steady' }
	)
	// the axe goes up. For a moment he stops
	const lifts = there + 0.6
	const lands = lifts + 4.1
	film.pace([lands - 0.1, lands + 1.4, 0.4])
	// (he dies without music: it is gone before the blow)
	music(film, lifts, null, { crossfade: 4 })
	brother.play(lifts, 'Melee_1H_Attack_Chop', { rate: 0.12 })
	film.shot(
		there + 0.4,
		lifts + 1.8,
		{ on: brother, eyes: -0.05, distance: 3.3, yaw: 200, pitch: -6, lens: 21 },
		{ of: [brother], to: { distance: 3 }, aperture: 1.8 }
	)
	faceOf(film, lifts + 1.8, lifts + 3.2, torrun, brother, { near: 'face', aside: -24, turns: false })
	film.strike(torrun, brother, film.world(lands), { kill: true, stands: true })
	const holds = lands + 2.2
	film.at(lands, () =>
		film.fx('duel-blood', {
			at: BEFORE,
			offset: [0, 1.35, 0],
			rotation: Math.PI,
			params: { much: 1.3, color: [0.16, 0.02, 0.012], tint: [0.1, 0.012, 0.01] }
		})
	)
	film.at(lands, () => film.fx('embers', { at: BEFORE, offset: [0, 1.3, 0], params: { size: 0.7, rate: 30, radius: 0.5 } })?.stop())
	sound(film, lands, 'duel-cut', BEFORE, 0.7)
	film.shot(
		lifts + 3.2,
		lands + 1,
		{ x: BEFORE.x, z: BEFORE.z + 0.3, h: 1.35, distance: 5.9, yaw: 276, pitch: 0, lens: 32 },
		{ of: [torrun, brother], to: { distance: 5.5 }, handheld: 0.2 }
	)
	// she said that she would do it
	speaks.fade(film.world(lands + 1), 1, 0).fade(film.world(holds), 0, 0)
	ilka.fade(film.world(lands + 1), 0, 0).fade(film.world(holds), 1, 0)
	speaks.acting.gesture(lands + 1, holds, 'flinch', 0.6)
	faceOf(film, lands + 1, holds, speaks, BEFORE, { near: 'face', aside: 16 })

	// he holds him until he lies still
	const w = (second: number) => film.world(second)
	lowEyes(holding, holding.tall * 0.5)
	lowEyes(dying, 0.75)
	const other = beside('Hold_Dies', { id: 'stormshepherd', ...KNEELS, facing: Math.PI, scale: HIS_SIZE }, { id: 'kell', scale: KELLS_SIZE })
	for (const each of [holding, dying]) each.fade(-30, 0, 0).fade(w(holds), 1, 0)
	for (const each of [torrun, brother]) each.fade(w(holds), 0, 0)
	const laid = holds + 6
	const shut = laid + 4.2
	holding.play(w(holds), 'Hold_Dies').play(w(laid), 'Lay_Down', { blend: 0 }).play(w(shut), 'Close_Eyes', { blend: 0 })
	dying
		.stand(w(holds) - 0.1, at(other.x, other.z), other.facing)
		.play(w(holds), 'Dying_Dies')
		.play(w(laid), 'Laid_Down', { blend: 0 })
		.play(w(shut), 'Eyes_Closed', { blend: 0 })
	film.shot(
		holds,
		holds + 3.4,
		{ x: other.x, z: other.z, h: 1, distance: 5.6, yaw: 300, pitch: 10, lens: 30 },
		{ of: [holding, dying], to: { distance: 5 }, ease: 'steady' }
	)
	film.shot(
		holds + 3.4,
		laid + 0.6,
		// (his face over the arm that holds him: from the other side the horns are before both)
		{ x: other.x * 0.7 + KNEELS.x * 0.3, z: other.z * 0.7 + KNEELS.z * 0.3, h: 0.95, distance: 3.6, yaw: 60, pitch: 14, lens: 25 },
		{ of: [dying], keep: [holding], to: { distance: 3 }, ease: 'steady', aperture: 1.8 }
	)
	// (what shone in him goes out as he does)
	for (let time = holds; time < holds + 4.4; time += 0.15)
		film.set(time, () => glows(film, at(other.x, other.z), 0.7, 0.8 * Math.max(0, 1 - Math.max(0, time - holds - 2) / 2.2)))
	// a hand over his eyes; she has not gone across. The land behind them is black to the end
	film.shot(
		laid + 0.6,
		shut + 0.6,
		{ x: other.x, z: other.z, h: 0.6, distance: 5, yaw: 246, pitch: 14, lens: 30 },
		{ of: [holding, dying], to: { distance: 4.4 }, ease: 'steady' }
	)
	// (and now she does look away)
	ilka.face(w(shut + 1.2), at(SHE.x + 4, SHE.z + 9), 1.4)
	sound(film, shut + 1.4, 'duel-wind', BEFORE, 0.4)
	film.shot(
		shut + 0.6,
		shut + 5,
		{ x: BEFORE.x, z: BEFORE.z, h: 1.5, distance: 17, yaw: 12, pitch: 8, lens: 36 },
		{ of: [holding, ilka], to: { distance: 23, pitch: 11 }, ease: 'steady' }
	)
	film.fade(shut + 3.4, shut + 5, 0, 1)
	return shut + 5.2
}

/** What shines through him, a little before his chest */
const glows = (film: Film, { x, z }: { x: number; z: number }, height: number, intensity: number) =>
	film.cut.env.apply({ lights: [{ id: 9392, x, z, height, color: [1, 0.62, 0.2], range: 3, intensity, when: 'always' }] }, 0)
function shines(film: Film, who: Actor, from: number, until: number): void {
	for (let time = from; time < until; time += 0.15)
		film.set(time, () => {
			const world = film.world(time)
			// (never quite even: it is a fire, and there is wind in it)
			glows(film, who.place(world), 1.5, (who.down(world) ? 0.4 : 0.85) * (0.86 + 0.14 * Math.sin(time * 9)))
		})
}

/** Nobody alive. He walks as one walks through a garden */
async function field(film: Film, cut: Cut, from: number, before: readonly Actor[]): Promise<void> {
	const w = (second: number) => film.world(second)
	const boy = at(X + 4, Z - 14)
	const stops = at(boy.x - 1.3, boy.z)
	const kinds = ['shoalguard', 'gustcleaver', 'shardrunner', 'barbcaster', 'kitelancer', 'gloomstitch'] as const
	// (nobody close to the child, nor in the way the last picture draws back)
	const spots = scattered(at(X, Z - 13), 34, 3.4, 21)
		.filter((each) => Math.hypot(each.x - boy.x, each.z - boy.z) > 2.8)
		.filter((each) => each.z < boy.z + 2 || Math.abs(each.x - boy.x - (each.z - boy.z) * 0.1) > 2.6 + (each.z - boy.z) * 0.08)
	const pull = beside('Help_Up', { id: 'skarneth', ...stops, facing: Math.PI / 2 }, { id: 'kiln_child_2' })
	const [skarneth, child, lie] = await Promise.all([
		somebody(film, 'skarneth', at(boy.x - 11, boy.z - 6), 62, { bare: true, owner: 6 }),
		film.actor(acting('kiln_child_2' as never, { armed: false }), {
			at: at(pull.x, pull.z),
			facing: pull.facing,
			owner: 1,
			type: 'kiln_child_2'
		}),
		Promise.all(spots.map((place, i) => fallen(film, kinds[i % kinds.length], place, chance(i * 9) * 360)))
	])
	// (they have had a day here)
	const body = lie.find((_, i) => i > 7)!.place(0)
	const crows = (
		await Promise.all([lies(film, 'crow', at(body.x + 0.7, body.z - 0.5), 300, 0.9), lies(film, 'crow', at(body.x - 0.9, body.z - 0.2), 60, 0.8)])
	).flatMap((one) => (one ? [one] : []))
	for (const crow of crows) crow.play(0, 'idle', { loop: true, from: crow.seed * 3 })
	for (const each of [child, ...lie, ...crows]) each.fade(-30, 0, 0).fade(w(from), 1, 0)
	// (first there is nobody at all)
	const enters = from + 5.6
	skarneth.fade(-30, 0, 0).fade(w(enters), 1, 0)
	for (const each of before) each.fade(w(from), 0, 0)
	// (as high over the field as the slopes that are seen above the wood)
	film.set(from, () => cut.env.apply({ ...environments.stonesNight, fx: [], lights: [] }, 0))
	film.grade(from, { exposure: 1.2, contrast: 1.12, saturation: 0.82, vignette: 0.4 }, 0.01)
	film.fade(from, from + 2, 1, 0)
	music(film, from, 'skarneth', { crossfade: 3, volume: 0.8 })
	sound(film, from + 1, 'duel-crows', body, 0.4)
	sound(film, from + 0.4, 'duel-wind', HUB, 0.4)
	film.shot(
		from,
		from + 2.9,
		{ ...body, h: 0.35, distance: 3.8, yaw: 350, pitch: 2, lens: 30 },
		{ of: [], keep: [...lie, ...crows], to: { distance: 3.3 }, ease: 'steady', aperture: 2 }
	)
	stays(film, from, from + 2.9, 'film-lamp', at(body.x + 2, body.z + 2.6), { much: 0.9, color: '#a9c2ff', range: 8 })
	stays(film, from, from + 2.9, 'film-lamp', at(body.x + 1.8, body.z - 2.6), { much: 0.55, color: '#a9c2ff', range: 7 })
	film.shot(
		from + 2.9,
		enters,
		{ x: X, z: Z - 10, h: 3, distance: 34, yaw: 350, pitch: 10, lens: 38 },
		{ to: { distance: 31 }, of: [], ease: 'steady' }
	)
	const there = skarneth.walk(w(enters - 0.6), [at(boy.x - 5, boy.z - 2.4), stops], { speed: 1.35, clip: 'Walking_A' })
	skarneth.face(there, Math.PI / 2, 0.4)
	const comes = film.filmed(there)
	// what walks there, and that it takes care where it steps: all of him is seen only when he has spoken
	film.shot(
		enters,
		(enters + comes - 0.8) / 2,
		{ on: skarneth, h: skarneth.tall * 0.12, distance: skarneth.tall * 0.95, yaw: 318, pitch: 2, lens: 26 },
		{ of: [], keep: [skarneth, ...lie], ease: 'steady', aperture: 2.4 }
	)
	// (and a hand at his side that touches nothing)
	film.shot(
		(enters + comes - 0.8) / 2,
		comes - 0.8,
		{ on: skarneth, h: skarneth.tall * 0.42, distance: skarneth.tall * 0.8, yaw: 24, pitch: -2, lens: 26 },
		{ of: [], keep: [skarneth, ...lie], ease: 'steady', aperture: 2 }
	)
	for (let time = enters + 0.3; time < comes; time += 1.1) sound(film, time, 'foot-giant', boy, 0.25)
	stays(film, enters, comes - 0.8, 'film-lamp', at(boy.x - 6, boy.z + 1.5), { much: 0.8, color: '#a9c2ff', range: 13 })
	// a hand held out. (what is made for two of one size leaves his far over a child: he bends to it as one bends to the ground)
	const reaches = comes + 0.3
	const helps = reaches + 2.6
	const down = at(stops.x + 0.3, stops.z + 0.35)
	skarneth
		.stand(w(comes - 0.8), down, Math.PI / 2)
		.play(w(reaches), 'Dig_Hands', { from: 0.55, rate: 0.11, blend: 1.1 })
		.stand(w(helps), stops, Math.PI / 2)
		.play(w(helps), 'Help_Up', { from: 1.1, then: 'Idle_A' })
	child.play(-20, 'Fallen_Idle', { loop: true }).play(w(reaches + 0.8), 'Helped_Up', { then: 'Idle_Dead' })
	film.shot(
		comes - 0.8,
		helps,
		{ x: boy.x - 0.1, z: boy.z - 0.1, h: 0.78, distance: 4.1, yaw: 338, pitch: 1, lens: 30 },
		{ of: [child], keep: [skarneth], to: { distance: 3.6 }, ease: 'steady', aperture: 2 }
	)
	film.shot(
		helps,
		helps + 2.4,
		{ x: boy.x - 0.2, z: boy.z, h: 0.95, distance: 4.4, yaw: 28, pitch: 4, lens: 26 },
		{ of: [child], keep: [skarneth], to: { distance: 4.1 }, ease: 'steady' }
	)
	const [gently] = talk(film, helps + 2.8, [says(skarneth, 'stones.kell.skarneth', { to: child, gesture: false, seconds: 4.4 })])
	const whole = gently[1] + 0.7
	const looks = whole + 3.6
	// (nobody has a light here but them: it is on the child, and on the face that is bent to it)
	const near = (intensity: number) => [
		{
			id: 9393,
			x: boy.x + 0.5,
			z: boy.z - 1.4,
			height: 1.3,
			color: [0.72, 0.8, 1] as [number, number, number],
			range: 6,
			intensity,
			when: 'always' as const
		},
		{
			id: 9394,
			x: boy.x + 0.5,
			z: boy.z + 1.5,
			height: skarneth.tall * 0.74,
			color: [0.62, 0.72, 1] as [number, number, number],
			range: 5,
			intensity: intensity * 1.5,
			when: 'always' as const
		}
	]
	film.set(comes - 0.8, () => cut.env.apply({ lights: near(0.8) }, 0))
	film.set(looks, () => cut.env.apply({ lights: near(0.7) }, 0))
	// his face, from the side and from below, the pale fire behind it
	film.shot(
		helps + 2.4,
		whole,
		{ x: stops.x + 0.34, z: stops.z - 0.34, h: skarneth.eyesAt(w(helps + 3)), distance: skarneth.tall * 0.66, yaw: 226, pitch: -9, lens: 22 },
		{ of: [skarneth], to: { distance: skarneth.tall * 0.54 }, ease: 'steady', aperture: 2 }
	)
	// and now all of him, and how small what he has by the hand
	film.shot(
		whole,
		looks,
		{ x: boy.x - 0.6, z: boy.z, h: skarneth.tall * 0.42, distance: skarneth.tall * 2.2, yaw: 12, pitch: 5, lens: 32 },
		{ of: [skarneth, child], to: { distance: skarneth.tall * 2.45 }, ease: 'steady' }
	)
	for (const [i, each] of lie.slice(0, 8).entries()) getsUp(each, w(looks - 2.4 + i * 0.5), (i % 3) as Way)
	// the mountains: one small light, and then none
	skarneth.face(w(looks), 0, 1.4)
	const out = looks + 3.8
	const all = out + 1.6
	film.shot(
		looks,
		all,
		{ x: boy.x - 1, z: boy.z + 1, h: skarneth.tall * 0.72, distance: skarneth.tall * 2, yaw: -14, pitch: -1, lens: 34 },
		{ of: [], keep: [skarneth, child], to: { distance: skarneth.tall * 2.4 }, ease: 'steady' }
	)
	film.during(looks - 0.1, out, () => {
		const furnace = film.fx('far-furnace', { at: { ...FAR, y: film.ground(boy.x, boy.z) + 12.4 } })
		return () => furnace?.stop({ mode: 'at-once', clear: true })
	})
	sound(film, out, 'kiln-stirs', undefined, 0.4)
	// the music goes with the light. Nothing more is said: a field full of small lights that stands and looks where he looks, and he has a child by
	// the hand. This is the last picture of the chapter, so it is given time
	music(film, out, null, { crossfade: 1.6 })
	for (const [i, each] of lie.entries()) {
		if (i >= 8) getsUp(each, w(all - 1.4 + chance(i * 5) * 3.6), (i % 3) as Way)
		each.face(w(all + 3.4 + chance(i * 3) * 1.6), 0, 1.6)
	}
	sound(film, all, 'ground-dies', HUB, 0.35)
	child.face(w(all - 0.6), 0, 0.5)
	film.set(all, () => cut.env.apply({ lights: [{ ...near(1.1)[0], x: boy.x + 0.5, z: boy.z + 1.7, range: 3.6 }] }, 0))
	film.shot(
		all,
		all + 11,
		{ x: boy.x - 0.3, z: boy.z, h: 0.95, distance: 5, yaw: 186, pitch: 1, lens: 34 },
		{ of: [], keep: [skarneth, child, ...lie], to: { x: boy.x - 0.6, distance: 19, h: 2.6, pitch: 7 }, ease: 'soft' }
	)
	film.fade(all + 7.4, all + 10.4, 0, 1)
	film.seconds = all + 11
}
