/**
 * The opening's fourth part, shots 25 to 50: the fight. Written in the film's seconds (the score's beats), and turned into the world's
 * where somebody moves (`at`): the film slows the world round the blows that matter (`PACE`). See `design/opening.md`
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, blow, chance, type Film, line, scattered, sound } from '../kit'
import { TALK } from './asking'
import { type Cast, eyes, MOVES, RING, STONE, toward } from './cast'

/** Where the film slows the world, and stops it: from a second of the film to another, at so much of its speed */
export const PACE: [number, number, number][] = [
	[92, 93, 0.3],
	[93, 93.12, 0],
	[108.5, 111, 0.4],
	[111, 111.1, 0],
	[120, 127.6, 0.15],
	[131, 136.2, 0.3],
	[136.2, 136.3, 0],
	[136.3, 139, 0.3],
	[139, 139.15, 0],
	[145, 147, 0.1],
	[147, 147.2, 0],
	[147.2, 151, 0.42],
	[151, 154, 0]
]

/** The second of a swing its blow lands at, by clip (`folk.json`) */
const LANDS = { Melee_2H_Attack_Chop: 0.471, Melee_2H_Attack_Slice: 0.439, Melee_2H_Attack_Spin: 0.52 }
type Swing = keyof typeof LANDS
/** The guard is up from its start, and takes the blow three tenths of a second in */
const GUARD_TAKES = 0.3
/** The Meetstone's clip `Break`: the second it bursts at, and the second it lies as the broken stone does (with its heart out, hanging) */
export const BURSTS = 0.3
export const BROKEN = 3

/** The line they fight along, south of the stone, and how far apart two of their size stand for a blow to land */
const LINE = TALK.orsen.z
const REACH = 2.7
/** Where the armies meet: east of the duel, across the Windhollow's ground */
const CLASH: Vec2 = { x: 118.5, z: 89 }
/** Where the king makes his last stand, the stone at his back; where she stands before him, and then to break it; where on it she strikes */
const LAST = { orsen: { x: 98.9, z: 97 }, ashka: { x: 98.9, z: 94.3 }, atStone: { x: 101.9, z: 96.2 }, stone: { x: 100.9, z: 98.8 } }

export function fight(film: Film, cast: Cast): void {
	const { orsen, ashka, oma, fusewick, torrun, harrow, vesh, sylie, lance } = cast
	const at = (second: number) => film.world(second)
	/** A swing whose blow lands at a second of the film; `slowly`: its wind-up is drawn out from that second on */
	const swing = (who: Actor, lands: number, clip: Swing, slowly?: number) => {
		const hit = LANDS[clip]
		if (slowly === undefined) return who.play(at(lands) - hit, clip, { then: 'Idle_A', blend: 0.12 })
		// the first two thirds of the wind-up take as long as there is; the rest and the blow are at their own speed
		const turns = at(lands) - hit / 3
		who.play(at(slowly), clip, { rate: (hit * 2) / 3 / (turns - at(slowly)), blend: 0.3 })
		return who.play(turns, clip, { from: (hit * 2) / 3, then: 'Idle_A' })
	}
	const guards = (who: Actor, lands: number) => who.play(at(lands) - GUARD_TAKES, MOVES.guard, { then: 'Idle_A', blend: 0.15 })
	const iron = (second: number, place: Vec2, shake = 0.5) =>
		film.at(second, () => {
			blow(film, { ...place, h: 2.4 }, { effects: ['spark-burst', 'hit-steel'], scale: 1.4, sound: 'hammer-on-anchor', shake })
			film.cut.fx('dust', { at: place, scale: 1.2 })
		})
	const west = -Math.PI / 2

	// ---- the duel

	// 24, 25: the hammer goes up slowly, comes down, and meets the anchor
	// (where each of the two stands is counted on as the fight goes: what happens at a place is given the place as it is then)
	let [king, queen] = [TALK.orsen.x, TALK.orsen.x + REACH]
	const first = { x: king + 1.1, z: LINE }
	ashka.shift(at(92.5), { x: queen, z: LINE }, 1.2)
	swing(ashka, 93, 'Melee_2H_Attack_Chop', 90.4)
	guards(orsen, 93)
	iron(93, first, 0.9)
	film.at(93, () => blow(film, first, { effects: ['dust', 'impact-ring'], scale: 1.4, flash: 0.35 }))
	film.shot(93, 94.6, { x: 98.6, z: LINE, h: 2.3, distance: 9.5, yaw: 170, pitch: -4, lens: 30 }, { to: { distance: 8.8 }, handheld: 0.1 })

	// 26: she drives him back along the line, a blow and a step at a time: one take, going round them to her face
	// (the camera keeps to the north of them, the side his shield arm is on, and never behind her wings)
	const STEP = 0.6
	const drive: [number, Swing][] = [
		[95.3, 'Melee_2H_Attack_Slice'],
		[96.7, 'Melee_2H_Attack_Chop'],
		[98.2, 'Melee_2H_Attack_Slice']
	]
	for (const [lands, clip] of drive) {
		swing(ashka, lands, clip)
		guards(orsen, lands)
		iron(lands, { x: king + 1.1, z: LINE })
		;[king, queen] = [king - STEP, queen - STEP]
		orsen.shift(at(lands) + 0.4, { x: king, z: LINE }, 0.45)
		ashka.shift(at(lands) + 0.8, { x: queen, z: LINE }, 0.55, 'soft')
	}
	// (from the north, the Meetstone's edge dark at one side: his free side and his face to the lens, as in the last stand)
	film.shot(
		94.6,
		99,
		{ on: ashka, x: -REACH / 2, h: 2.3, distance: 8.6, yaw: 172, pitch: -5, lens: 28 },
		{ to: { yaw: 186, distance: 8 }, handheld: 0.15, ease: 'steady', aperture: 5.6 }
	)

	// 28: his one answer; she springs back, and the anchor bites the flags
	swing(orsen, 100, 'Melee_2H_Attack_Slice')
	queen += 3
	const bitten = { x: king + 2.3, z: LINE }
	ashka
		.shift(at(100) + 0.1, { x: queen, z: LINE + 0.3 }, 0.5)
		.lift(at(100) - 0.15, 0.7, 0.25, 'out')
		.lift(at(100) + 0.1, 0, 0.25, 'in')
	film.at(100, () => blow(film, bitten, { effects: ['ground-crack', 'rubble-fall', 'dust'], scale: 1.4, sound: 'hard-blow', shake: 0.7 }))
	// (his face, from beside the Meetstone on his free side: the one blow he gives)
	film.shot(
		99,
		101,
		{ on: orsen, h: eyes(orsen) - 0.1, distance: 4.6, yaw: 215, pitch: -5, lens: 26 },
		{ to: { distance: 4.2 }, handheld: 0.12, aperture: 2.8 }
	)

	// 31, 32: he swings too far; she is inside it, and her hammer finds his shoulder
	swing(orsen, 107.4, 'Melee_2H_Attack_Chop')
	const inside = { x: king + 2.1, z: LINE - 0.3 }
	const [missed, shoulder] = [
		{ x: king + 2.5, z: LINE + 0.4 },
		{ x: king + 0.4, z: LINE - 0.1, h: 2.2 }
	]
	ashka.shift(at(106.4), { x: king + REACH + 0.6, z: LINE - 0.3 }, 0.8, 'soft').shift(at(108), inside, 0.5)
	film.at(107.4, () => blow(film, missed, { effects: ['dust', 'ground-crack'], sound: 'swing-heavy', shake: 0.3 }))
	swing(ashka, 109.8, 'Melee_2H_Attack_Slice')
	film.at(109.8, () => blow(film, shoulder, { effects: ['thud-slag', 'spark-burst'], scale: 1.4, sound: 'hard-blow', shake: 0.8 }))
	// (on her, from his side of the line: he swings past her and she is inside it)
	film.shot(
		106,
		108.5,
		{ on: ashka, h: eyes(ashka) - 0.2, distance: 6, yaw: 130, pitch: -5, lens: 20 },
		{ handheld: 0.15, to: { distance: 5.5 }, aperture: 2.8 }
	)
	film.shot(
		108.5,
		111,
		{ x: king + 1.1, z: LINE - 0.2, h: 2.3, distance: 8.4, yaw: 188, pitch: -5, lens: 28 },
		{ handheld: 0.1, to: { distance: 7.6 }, aperture: 5.6 }
	)
	orsen.play(at(109.8), 'Hit_A', { then: 'Idle_A' })
	king -= 1.4
	orsen.shift(at(109.8) + 0.6, { x: king, z: LINE }, 0.6)

	// 33 to 35: the storm-shepherd ends it his way: a bolt between them, and she is thrown
	const bolt = { x: king + 2.2, z: LINE - 0.7 }
	const thrown = { x: 102.6, z: 96.8 }
	torrun.face(at(109), bolt, 0.6).play(at(111) - 0.62, 'Ranged_Magic_Raise', { then: 'Idle_A', blend: 0.2 })
	film.at(111, () => blow(film, bolt, { effects: ['skybreak', 'lightning', 'shockwave'], scale: 1.4, sound: 'skybreak', shake: 1.4 }))
	film.flash(111, 0.95, 0.9)
	ashka
		.shift(at(111.1) + 0.8, thrown, 0.8)
		.lift(at(111.1) + 0.35, 1.3, 0.35, 'out')
		.lift(at(111.1) + 0.8, 0, 0.45, 'in')
	ashka
		.face(at(111.1), west, 0.1)
		.play(at(111.1), 'Death_A', { rate: 1.5, blend: 0.1 })
		.play(at(113.6), 'Death_A', { from: 1.9, rate: -1 })
		.play(at(115.5), 'Idle_A', { loop: true, blend: 0.3 })
	orsen.play(at(111.1), 'Hit_A', { then: 'Idle_A' }).face(at(112), thrown, 0.8)
	line(film, 112, 'stormshepherd', 'Enough!', 1.6)
	film.shot(111, 113, { ...bolt, h: 2.6, distance: 7.5, yaw: -20, pitch: 4, lens: 44 }, { handheld: 0.3 })
	// (she is down at the stone's foot, and gets up out of the picture: what is seen is the old woman who told her not to)
	film.shot(113, 115, { on: oma, h: eyes(oma), distance: 4, yaw: 32, pitch: 0, lens: 16 }, { to: { distance: 3.6 }, aperture: 2.2 })
	film.shot(115, 117, { on: torrun, h: eyes(torrun), distance: 3.2, yaw: 135, pitch: -8, lens: 26 }, { aperture: 2.8, handheld: 0.2 })

	// 36 to 38: the moth court's knife, out of nowhere behind the king; seen from the south-east, his face to us and the knife behind it
	const behind = { x: king - 2.5, z: LINE + 1.7 }
	const between = { x: (king + behind.x) / 2, z: (LINE + behind.z) / 2 }
	vesh.fade(at(115.5), 0, 1.2)
	vesh.stand(at(117.2), behind, Math.PI / 2).fade(at(118.6), 1, 0.8)
	vesh.lift(at(120.2), 1.7, 0.5, 'out').lift(at(127.6), 1.1, undefined, 'steady')
	vesh.play(at(119.3), 'Melee_Dualwield_Attack_Chop', { rate: 0.21, blend: 0.2 })
	film.at(117.6, () => blow(film, { ...behind, h: 1.6 }, { effects: ['veil-dust'], scale: 1.5 }))
	film.at(119, () => blow(film, { ...behind, h: 2 }, { effects: ['veil-dust', 'thread-drawn'], scale: 1.5, sound: 'redthread' }))
	orsen.face(at(127), behind, 1)
	film.shot(117, 119, { ...between, h: 2.3, distance: 8, yaw: -45, pitch: 8, lens: 30 }, { to: { distance: 7 } })
	film.shot(119, 122, { ...between, h: 2.7, distance: 5.6, yaw: -72, pitch: 12, lens: 30 }, { to: { distance: 5 }, handheld: 0.2, aperture: 4 })

	// 39 to 41: the captain sees it, and throws; the camera goes with the lance across the ring, and it takes the knife out of the air
	const thrower = { x: 92.2, z: 92 }
	const flight = toward(thrower, behind)
	const along = (flight * 180) / Math.PI
	harrow
		.face(harrow.walk(at(114), [thrower], { speed: 1.8 }) + 0.3, behind, 0.4)
		.play(at(123.6), 'Throw', { rate: 0.455 / (at(125) - at(123.6)), then: 'Idle_A', blend: 0.1 })
	sound(film, 125, 'throw')
	lance?.stand(at(125), thrower, flight).fade(at(125), 1, 0).lift(at(125), 2.5, 0)
	lance?.shift(at(127.55), behind, at(127.55) - at(125), 'steady').shift(at(127.55) + 0.3, { x: behind.x - 9, z: behind.z + 3.4 }, 0.3, 'steady')
	lance?.fade(at(127.55) + 0.3, 0, 0.1)
	vesh
		.play(at(127.55), 'Hit_A')
		.shift(at(127.55) + 0.5, { x: behind.x - 3.4, z: behind.z + 1.3 }, 0.5)
		.fade(at(127.55) + 0.5, 0, 0.3)
	film.at(127.55, () =>
		blow(film, { ...behind, h: 2.5 }, { effects: ['iron-hit', 'dies-moth', 'veil-dust'], scale: 1.5, sound: 'runthrough', shake: 0.6 })
	)
	line(film, 128.2, 'whalebane', "Don't thank me. I closed my eyes.", 2.6)
	film.shot(122, 123, { on: harrow, h: eyes(harrow), distance: 3.4, yaw: along + 180, pitch: 0, lens: 18 }, { aperture: 2.2 })
	film.shot(123, 125, { on: harrow, h: 2.1, distance: 7.6, yaw: 262, pitch: 1, lens: 30 }, { to: { distance: 7 }, handheld: 0.15 })
	film.shot(
		125,
		127.5,
		lance ? { on: lance, h: 2.7, distance: 4.5, yaw: along + 14, pitch: 4, lens: 40 } : { ...between, h: 2.5, distance: 12, yaw: along, lens: 34 },
		{ to: { distance: 3.6 }, aperture: 4 }
	)
	film.shot(127.5, 129, { ...between, h: 2.3, distance: 6.5, yaw: -45, pitch: 2, lens: 30 }, { handheld: 0.25 })
	film.shot(129, 131, { x: 105, z: 96, h: 2, distance: 46, yaw: 350, pitch: 24, lens: 40 }, { to: { distance: 62 }, ease: 'steady' })

	// 43 to 46: slowed: he sets his feet before the stone, she comes for him; one blow held, the next breaks his guard
	orsen.face(orsen.walk(at(128), [LAST.orsen], { speed: 2.6 }) + 0.4, LAST.ashka)
	ashka.face(ashka.walk(at(127.8), [LAST.ashka], { speed: 1.6 }) + 0.3, LAST.orsen)
	swing(ashka, 136.2, 'Melee_2H_Attack_Slice')
	guards(orsen, 136.2)
	iron(136.2, { x: LAST.orsen.x, z: 95.9 }, 0.8)
	swing(ashka, 139, 'Melee_2H_Attack_Spin')
	orsen.play(at(139) - GUARD_TAKES, MOVES.guard, { blend: 0.15 }).play(at(139.15), MOVES.down, { blend: 0.1 })
	orsen.shift(at(139.15) + 0.7, { x: LAST.orsen.x, z: 97.6 }, 0.7)
	film.at(139, () =>
		blow(
			film,
			{ x: LAST.orsen.x, z: 96, h: 2.3 },
			{ effects: ['spark-burst', 'thud-slag', 'impact-ring', 'dust'], scale: 1.6, sound: 'lastiron-hit', shake: 1.3, flash: 0.4 }
		)
	)
	// (the last stand is seen from the east: his free side to the lens, the wheel behind his head)
	film.shot(131, 132.5, { on: orsen, h: eyes(orsen) - 0.1, distance: 6.5, yaw: -40, pitch: -4, lens: 16 }, { to: { distance: 6 }, aperture: 2.8 })
	film.shot(132.5, 135.5, { x: LAST.orsen.x, z: 95.6, h: 2.4, distance: 9, yaw: 270, pitch: -4, lens: 28 }, { to: { distance: 8.2 }, aperture: 5.6 })
	film.shot(135.5, 137.5, { x: LAST.orsen.x, z: 96, h: 2.5, distance: 6.5, yaw: 258, pitch: -8, lens: 30 }, { to: { distance: 6 }, handheld: 0.1 })
	film.shot(137.5, 141, { x: LAST.orsen.x, z: 96, h: 2.2, distance: 9.5, yaw: 300, pitch: -3, lens: 30 }, { to: { distance: 8.5, yaw: 292 } })

	// 47 to 50: "next year", once more; her eyes go to the stone, and the hammer with them
	line(film, 141.6, 'tidesworn', 'Next year. I swear it.', 2.4)
	ashka.face(ashka.walk(at(142.4), [LAST.atStone], { speed: 1.4 }) + 0.2, LAST.stone, 0.4)
	swing(ashka, 147, 'Melee_2H_Attack_Chop', 145.2)
	oma.shift(at(146), { x: 104.6, z: 107.4 }, 1.2)
	film.shot(141, 143.5, { on: orsen, h: 1.7, distance: 4.6, yaw: -35, pitch: -6, lens: 24 }, { to: { distance: 5 }, aperture: 2.8 })
	film.shot(143.5, 145, { on: ashka, h: eyes(ashka), distance: 3.6, yaw: 230, pitch: -8, lens: 16 }, { aperture: 2 })
	// (from the stone's foot, looking up at her: her face under the hammer as it goes up)
	film.shot(145, 147, { x: 101.9, z: 96.2, h: 2.5, distance: 4.6, yaw: 192, pitch: -10, lens: 34 }, { to: { distance: 4.1 } })
	film.shot(147, 148, { ...STONE, h: 3, distance: 22, yaw: 0, pitch: 3, lens: 26 })

	// the heroes' own craft at their great moments (the spells' effects, on them)
	const craft = (second: number, who: Actor, effect: string) => film.at(second, () => film.cut.fx(effect, { on: who.prop.id }))
	craft(91.2, ashka, 'wings-open')
	craft(99.3, orsen, 'heaves-anchor')
	craft(109.6, torrun, 'storm-gathers')
	craft(123, harrow, 'iron-drawn')
	craft(138.2, ashka, 'wings-open')

	// ---- everybody else

	// the first blow goes through all of them
	for (const each of cast.everyone) each.play(at(93) + 0.1 + each.seed * 0.5, 'Hit_A', { then: 'Idle_A' })
	// the one who loves the loud part
	fusewick.play(at(94.5), 'Cheer', { loop: true }).play(at(110.5), 'Idle_A', { loop: true })
	oma.shift(at(96), { x: 105.2, z: 109.6 }, 1.4, 'soft')
	sylie.face(at(128.5), cast.malcor.place(0), 0.8)

	// 29, 30: the Brinehold and the Coldforge meet east of the duel; the Windhollow, whose ground it is, give way
	const spots = scattered(CLASH, cast.troops.kiln.length, 2.8, 8.5, 4)
	const melee = (fighter: Actor, stands: Vec2, foe: Vec2, leaves: number, falls?: number) => {
		const there = fighter.walk(at(leaves), [stands], { clip: 'Running_A', speed: 4.6 })
		fighter
			.face(there + 0.2, foe, 0.2)
			.play(there + 0.25 + fighter.seed * 0.6, 'attack', { loop: true, rate: 0.75 + fighter.seed * 0.35, blend: 0.15 })
		if (falls !== undefined) fighter.play(at(falls), 'Death_A', { blend: 0.12 })
		return fighter
	}
	const fallen = new Set<Actor>()
	spots.forEach((spot, i) => {
		const [kiln, salt] = [cast.troops.kiln[i].actor, cast.troops.salt[i]?.actor]
		const [here, there] = [
			{ x: spot.x + 0.6, z: spot.z + 0.75 },
			{ x: spot.x - 0.6, z: spot.z - 0.75 }
		]
		const leaves = 98.6 + chance(i * 17) * 1.6
		const dies = i % 4 === 1 ? salt : i % 4 === 3 ? kiln : undefined
		melee(kiln, here, there, leaves, dies === kiln ? 110 + i * 1.3 : undefined)
		if (salt) melee(salt, there, here, leaves + 0.2, dies === salt ? 106 + i : undefined)
		if (dies) fallen.add(dies)
	})
	cast.troops.wind.forEach(({ actor, stands }, i) => {
		const away = { x: stands.x + (stands.x - CLASH.x) * 0.4 + 5, z: stands.z + (stands.z - CLASH.z) * 0.4 - 7 }
		const gone = actor.walk(at(98.8 + chance(i * 5) * 1.5), [away], { clip: 'Running_A', speed: 3.8 })
		actor.face(gone + 0.5, CLASH, 0.38)
		// 42: by the end nobody is outside it
		if (i % 2 === 0) melee(actor, { x: CLASH.x + 4 + chance(i) * 5, z: CLASH.z - 6 + chance(i * 3) * 4 }, CLASH, 115 + chance(i * 9) * 1.5)
	})
	cast.troops.moth.forEach(({ actor }, i) => {
		if (i % 2 === 0) melee(actor, { x: 106 + chance(i * 7) * 5, z: 99 + chance(i * 5) * 5 }, CLASH, 116 + chance(i * 9) * 1.5)
	})
	film.shot(101, 102.4, { x: 112, z: 92, h: 1.5, distance: 36, yaw: 18, pitch: 26, lens: 40 }, { to: { yaw: 28, distance: 33 }, ease: 'steady' })
	// along the line of them, from inside it
	film.shot(
		102.4,
		106,
		{ x: CLASH.x + 1, z: CLASH.z - 0.5, h: 1.5, distance: 6.5, yaw: 50, pitch: 1, lens: 34 },
		{ handheld: 0.45, to: { x: CLASH.x - 4.5, z: CLASH.z + 1.5, yaw: 18, distance: 6 }, ease: 'steady' }
	)
	for (const second of [102.2, 103, 103.9, 104.4, 105, 105.5]) sound(film, second, 'blade-hit', { at: CLASH })

	// 50: the stone breaks, and everybody is thrown down away from it. The film's own stone stands in for the map's from the start, so
	// that it breaks in the film's time: it bursts three tenths of a second into its clip, and lies broken at the clip's end
	film.set(0, () => film.cut.units.hide('meetstone'))
	const bursts = at(147)
	cast.stone
		?.play(-1e6, 'Idle_A', { loop: true })
		.play(bursts - BURSTS, 'Break')
		.fade(bursts - BURSTS + BROKEN, 0, 0)
	cast.brokenStone?.fade(bursts - BURSTS + BROKEN, 1, 0)
	film.at(147, () =>
		blow(
			film,
			{ ...LAST.stone, h: 4.2 },
			{ effects: ['shockwave', 'impact-ring', 'rubble-fall', 'ground-crack', 'dust', 'sunburst'], scale: 2.4, shake: 2 }
		)
	)
	for (const each of [...cast.everyone, torrun]) {
		if (fallen.has(each)) continue
		const from = each.place(at(147.2))
		const far = Math.hypot(from.x - RING.x, from.z - RING.z) || 1
		const hit = at(147.25) + far / 40
		each.face(hit, RING, 0.12).play(hit, 'Death_A', { rate: 1.25, blend: 0.1 })
		each.shift(hit + 0.6, { x: from.x + ((from.x - RING.x) / far) * 2, z: from.z + ((from.z - RING.z) / far) * 2 }, 0.6)
	}
}
