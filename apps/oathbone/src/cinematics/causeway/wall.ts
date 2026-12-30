/**
 * The wall, the first film of the game: an ordinary day of the war. What lies by the road in the rain, who is dragged away from it and who eats beside
 * that; and then the three on the wall. Harrow counts on one knee, with somebody's blood on his hands, and it is that one he has to wake at the end.
 * The sea over the fields is in the third picture, and nobody says a word about it
 */
import { beside, evened } from 'folk/view'
import { chance, dress, scattered, talk } from '../kit'
import {
	ALLY,
	at,
	backToPlay,
	bears,
	cold,
	downpour,
	faceOf,
	FARMERS,
	litter,
	lowFires,
	music,
	orsenAt,
	people,
	ridersAt,
	says,
	secondsOf,
	somebody,
	sound,
	staged,
	storm,
	torches,
	towards,
	treads,
	vaelaAt
} from './stage'

/** On the wall's walk north of the road: the king with his hand on the stakes; to his left, on the ground, a man who cannot stand, and Harrow over him */
const KING = at(128.3, 71.4)
const CAPTAIN = at(129.7, 69)
const DAUGHTER = at(130.8, 72.8)
/** What all of them look at */
const ENEMIES = at(60, 64)
/** The dusk of the storm these pictures have, and the one by the fire */
const DIM = { exposure: 1.12, contrast: 1.12, saturation: 0.86, vignette: 0.36 }
const FIRELIT = { exposure: 1, contrast: 1.14, saturation: 0.9, vignette: 0.42 }

export const wall = staged(84, { x: 140, z: 66, radius: 60 }, async (film) => {
	// (drawn nearer to each other in size: the one's hand has to reach the other's)
	const [his, theirs] = evened('whalebane', 'barbcaster')
	const down = beside('Help_Up', { id: 'whalebane', ...CAPTAIN, facing: towards(180), scale: his }, { id: 'barbcaster', scale: theirs })
	const nurse = at(143.4, 61.2)
	const [hers, whose] = evened('salt_villager_2', 'barbcaster')
	const held = beside('Hold_Dies', { id: 'salt_villager_2', ...nurse, facing: towards(70), scale: hers }, { id: 'barbcaster', scale: whose })
	const [orsen, harrow, vaela, cannot, watch, sitting, dies, nurses, drags, carries, dead, farmers, riders] = await Promise.all([
		orsenAt(film, KING, 270, true),
		somebody(film, 'whalebane', CAPTAIN, 180, { bare: true, scale: his }),
		vaelaAt(film, at(138.5, 74.4), 262, true),
		somebody(film, 'barbcaster', down, (down.facing * 180) / Math.PI, { bare: true, scale: theirs }),
		people(film, 'shoalguard', [at(128.2, 58), at(128.4, 54.6), at(128.3, 77.2), at(128.4, 60.4)], 270),
		people(film, 'shoalguard', [at(145.2, 58.4), at(148, 58.6), at(148.6, 61.6)], 0, { bare: true }),
		somebody(film, 'barbcaster', held, (held.facing * 180) / Math.PI, { bare: true, scale: whose }),
		somebody(film, 'salt_villager_2', nurse, 70, { owner: ALLY, bare: true, scale: hers }),
		people(film, 'shoalguard', [at(140, 64), at(141, 64)], 90, { bare: true }),
		people(film, 'shoalguard', [at(134, 80), at(134, 81)], 180, { bare: true }),
		people(film, 'barbcaster', [at(142.6, 63.4), at(142.8, 64.6), at(101.4, 62.2)], 180, { bare: true }),
		Promise.all(FARMERS.map((who, i) => somebody(film, who, at(146 + i * 2.6, 126.4 - i * 1.3), 200 + i * 50, { owner: ALLY }))),
		ridersAt(film, scattered(at(50, 64), 60, 2.7, 23, 5), 90),
		litter(film, [
			['dead_horse', 103.4, 61.4, 60],
			['blood_1', 101.6, 62.4, 20, 1.5],
			['crow', 103, 62.2, 210],
			['banner_fallen_salt', 105.4, 63.4, 100],
			['blood_1', 129.8, 67.2, 70, 1.2],
			['blood_1', 142.8, 63.6, 140, 1.5]
		])
	])
	for (const each of [orsen, vaela, ...watch, ...farmers]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 5 })
	for (const each of riders)
		each.play(0, 'Walking_A', { loop: true, from: each.seed * 5 }).walk(0, [at(each.place(0).x + 26, each.place(0).z * 0.7 + 19)], { speed: 0.42 })
	for (const each of dead) each.play(0, 'Lie_Dead', { loop: true })
	dead[2].face(0, towards(200), 0)
	// (one eats, and looks at nothing)
	sitting.forEach((each, i) => each.play(0, i === 1 ? 'Sit_Eat' : 'Sit_Fire', { loop: true, from: each.seed * 9 }).face(0, at(146.6, 60.4), 0))
	cannot.play(0, 'Fallen_Idle', { loop: true })

	film.grade(0, DIM)
	dress(film, { key: '#ffc891', rim: '#a9c8ff', much: 0.8, rimMuch: 1.25, air: 'spray' })
	cold(film)
	storm(film, [
		[1, 0.45],
		[10.2, 0.6],
		[25.2, 0.9]
	])
	film.fade(0, 1.4, 1, 0)
	await lowFires(film, 0.45)
	// (the calm of the wall under what the narrator says; and from the black line on, one low note that does not stop)
	music(film, 0, 'causeway-calm', { crossfade: 0, volume: 0.7 })
	music(film, 23.6, 'danger', { volume: 0.75 })

	// what lies by the road, and nobody has had the time for: somebody's face in the mud, and then the wall behind it
	downpour(film, 0, 6.6, at(103, 63), 34)
	film.shot(
		0,
		3.4,
		{ x: 101.8, z: 62.2, h: 0.45, distance: 4.2, yaw: 74, pitch: 6, lens: 32 },
		{ to: { distance: 3.7 }, of: [], ease: 'steady', aperture: 2, focus: [0, 6] }
	)
	sound(film, 1.6, 'crows-leave', at(103, 62), 0.4)
	// the road, straight as a blade
	film.grade(3.4, { exposure: 1.6 }, 0.01)
	film.shot(
		3.4,
		6.6,
		{ x: 96, z: 64, h: 2, distance: 40, yaw: 90, pitch: 20, lens: 38 },
		{ to: { x: 104, distance: 37, pitch: 17 }, of: [], ease: 'steady' }
	)
	// what lies beside it: three villages, and over them the black timber, and over that the sea
	film.shot(
		6.6,
		11.2,
		{ x: 132, z: 138, h: 5, distance: 58, yaw: 344, pitch: 9, lens: 38 },
		{ to: { distance: 51, yaw: 351 }, of: [], ease: 'steady' }
	)
	film.grade(6.6, { exposure: 1.5 }, 0.01)
	sound(film, 7.2, 'sea-spray', at(140, 160), 0.6)
	talk(film, 3, [says('narrator', 'causeway.wall.narrator', { seconds: 6.4 })])
	// an ordinary day: one is dragged to the others past those who eat, and nobody looks up
	downpour(film, 11.2, 24, at(138, 66), 44)
	bears('Drag_Body', [drags[0], drags[1]], ['shoalguard', 'shoalguard'], 9.4, at(148.6, 63.6), at(143.4, 64.8), 1.5)
	film.shot(
		11.2,
		15.2,
		{ x: 146.4, z: 61.4, h: 0.9, distance: 7.6, yaw: 196, pitch: 6, lens: 34 },
		{ to: { distance: 6.9, yaw: 202 }, of: [], keep: sitting, aperture: 5, focus: [-1.6, 0.6] }
	)
	sound(film, 11.6, 'duel-slide', at(146, 64), 0.4)
	sound(film, 13.4, 'duel-slide', at(145, 64), 0.4)
	// one is held until he does not have to be any more
	const gone = 14.7
	nurses.play(0, 'Hold_Dying', { loop: true }).play(gone, 'Hold_Dies', { then: 'Hold_Dead' })
	dies.play(0, 'Dying_Held', { loop: true }).play(gone, 'Dying_Dies', { then: 'Dead_Held' })
	film.shot(
		15.2,
		19.4,
		{ x: (held.x + nurse.x) / 2, z: (held.z + nurse.z) / 2, h: 0.65, distance: 4.4, yaw: 300, pitch: 7, lens: 30 },
		{ to: { distance: 3.8 }, of: [dies, nurses], aperture: 2.4 }
	)
	film.grade(11.2, FIRELIT, 0.01)
	film.grade(19.4, DIM, 0.01)

	// the king, from behind: his hand on the stakes, somebody carried past, and a black line that was not there yesterday
	orsen.play(20, 'Press_Stone', { then: 'Free_Idle' })
	sound(film, 21.3, 'press-wood', KING, 0.4)
	bears('Carry_Shoulder_Walk', [carries[0], carries[1]], ['shoalguard', 'shoalguard'], 17.6, at(131.6, 76.4), at(131.6, 60), 1.2)
	harrow.play(0, 'Hand_Over_Ash', { loop: true })
	film.shot(
		19.4,
		24,
		{ x: 128.8, z: 70.6, h: 1.8, distance: 8.6, yaw: 280, pitch: 5, lens: 36 },
		{ to: { distance: 7.2, h: 2.1 }, of: [orsen, harrow], keep: [cannot, ...carries, ...watch], ease: 'steady' }
	)
	film.shot(24, 28, { x: 62, z: 64, h: 2, distance: 40, yaw: 270, pitch: 3, lens: 17 }, { to: { distance: 34 }, of: [], ease: 'steady' })
	torches(film, riders, 23.9, 28.1)
	film.grade(24, { exposure: 0.8, saturation: 0.6 }, 0.01)
	film.grade(28, DIM, 0.01)
	sound(film, 24.3, 'far-horn', ENEMIES, 0.7)

	// (two men who have done this for thirty years, and do not look at each other)
	const said = talk(film, 28.4, [
		says(harrow, 'causeway.wall.harrow.count', { to: cannot, gesture: false, stands: true }),
		says(orsen, 'causeway.wall.orsen.we', { to: ENEMIES, gesture: false, after: 0.6 }),
		says(harrow, 'causeway.wall.harrow.eight', { to: cannot, gesture: false, stands: true }),
		says(orsen, 'causeway.wall.orsen.sleep', { to: ENEMIES, gesture: false, after: 0.7 }),
		says(harrow, 'causeway.wall.harrow.bed', { to: orsen, gesture: false, stands: true }),
		says(vaela, 'causeway.wall.vaela.send', { to: orsen, gesture: 'bothHands', after: 0.8 }),
		says(orsen, 'causeway.wall.orsen.no', { to: ENEMIES, gesture: false, after: 0.6, stands: true }),
		says(vaela, 'causeway.wall.vaela.people', { to: orsen, gesture: 'openHand' }),
		says(orsen, 'causeway.wall.orsen.order', { to: vaela, gesture: 'stop', after: 0.7 }),
		says(vaela, 'causeway.wall.vaela.what', { to: orsen, gesture: 'shakeHead', after: 0.5 }),
		says(orsen, 'causeway.wall.orsen.noon', { to: ENEMIES, gesture: false, after: 1.1 }),
		says(orsen, 'causeway.wall.orsen.wake', { to: harrow, gesture: false, after: 0.7 })
	])
	const [, we, eight, sleep, bed, send, no, six, order, what, noon, wake] = said
	const eyes = orsen.eyesAt(0)
	// he does not look up from the wound: from low over the man who has it
	film.shot(
		28,
		we[0] - 0.1,
		{ on: harrow, h: 1.2, distance: 4.4, yaw: 32, pitch: -7, lens: 28 },
		{ of: [harrow], keep: [cannot], to: { distance: 4 }, aperture: 2.2 }
	)
	faceOf(film, we[0] - 0.1, eight[0], orsen, ENEMIES, { near: 'face', turns: false })
	// all of it: who stands, who kneels, who cannot
	const cannotStand = eight[0] + 0.62 * (eight[1] - eight[0])
	film.shot(
		eight[0],
		cannotStand,
		{ x: 129, z: 69.8, h: 1.5, distance: 7.4, yaw: 78, pitch: 1, lens: 34 },
		{ to: { distance: 6.6 }, of: [orsen, harrow, cannot], keep: carries, handheld: 0.07 }
	)
	// (and he has heard it)
	film.shot(
		cannotStand,
		sleep[0] - 0.2,
		{ on: cannot, eyes: -0.12, distance: 3.6, yaw: 128, pitch: 2, lens: 26 },
		{ of: [cannot], keep: [harrow], to: { distance: 3.2 }, aperture: 2 }
	)
	cannot.acting.looksAt(cannotStand + 0.4, harrow)
	faceOf(film, sleep[0] - 0.2, sleep[1] + 0.1, orsen, ENEMIES, { near: 'face', aside: 44, turns: false })
	// (from behind the king, down on who kneels there)
	harrow.play(sleep[1] - 0.5, 'OneKnee_Idle', { loop: true, blend: 0.5 }).face(sleep[1] - 0.2, KING, 0.6)
	film.shot(
		sleep[1] + 0.1,
		bed[1] + 0.2,
		{ on: harrow, eyes: -0.12, distance: 4.6, yaw: 128, pitch: 6, lens: 26 },
		{ of: [harrow], keep: [cannot], to: { distance: 4.2 }, aperture: 2.2 }
	)
	// she comes up behind them, and he gets up from his knee
	const there = vaela.walk(bed[0] - 1, [at(134, 73.2), DAUGHTER], { speed: 2.4 })
	treads(film, vaela, bed[0] - 1, there)
	vaela.face(there + 0.3, KING, 0.3)
	harrow.play(bed[1] + 0.4, 'OneKnee_Up', { then: 'Free_Idle' }).face(send[0] + 2.4, DAUGHTER, 0.7)
	sound(film, bed[1] + 0.5, 'knee', CAPTAIN, 0.4)
	film.shot(
		bed[1] + 0.2,
		send[0] + 2.2,
		{ x: 130, z: 71.9, h: eyes - 0.7, distance: 6.6, yaw: 104, pitch: 1, lens: 32 },
		{ of: [vaela], keep: [orsen, harrow, ...carries], to: { distance: 5.6 } }
	)
	// (she names them, and one sees them: the lights in the windows, and who is up already)
	film.shot(
		send[0] + 2.2,
		send[1],
		{ x: 148.6, z: 125.4, h: 1.9, distance: 9.5, yaw: 352, pitch: 1, lens: 38 },
		{ to: { distance: 8.4 }, of: [], ease: 'steady' }
	)
	farmers[0].play(send[0] + 2, 'Wave', { then: 'Idle_A' })
	film.grade(send[0] + 2.2, { exposure: 1.9, vignette: 0.24 }, 0.01)
	film.grade(send[1], DIM, 0.01)
	// he does not even turn round for it
	film.shot(
		send[1],
		no[1] + 0.4,
		{ on: orsen, eyes: -0.16, distance: 4.6, yaw: 88, pitch: 0, lens: 26 },
		{ of: [orsen], keep: [vaela], to: { distance: 4.2 }, aperture: 2.2 }
	)
	film.shot(
		no[1] + 0.4,
		six[1] + 0.4,
		{ on: vaela, eyes: -0.12, distance: 6, yaw: 74, pitch: 3, lens: 24 },
		{ of: [vaela], keep: [orsen], to: { distance: 5.2 } }
	)
	// now he does; and what he says to her is said to all who stand there
	orsen.face(six[1] + 0.7, DAUGHTER, 0.7)
	const [third, last] = [order[0] + 0.4 * (order[1] - order[0]), order[1] - 1.7]
	faceOf(film, six[1] + 0.4, third, orsen, vaela, { aside: 34 })
	faceOf(film, third, last, harrow, vaela, { near: 'face', aside: 14 })
	faceOf(film, last, what[0] - 0.1, orsen, vaela, { near: 'face', aside: 6 })
	faceOf(film, what[0] - 0.1, what[1] + 0.4, vaela, orsen, { near: 'face', aside: -18 })
	// he does not answer her. He looks out over the stakes again
	orsen.face(what[1] + 1, at(60, 66), 0.9)
	film.shot(
		what[1] + 0.4,
		noon[1] + 0.3,
		{ ...KING, h: eyes - 0.4, distance: 6, yaw: 98, pitch: 0, lens: 28 },
		{ to: { distance: 5.1 }, of: [orsen], keep: [vaela, harrow], aperture: 2.2 }
	)
	orsen.face(wake[0] + 0.2, CAPTAIN, 0.7)
	faceOf(film, noon[1] + 0.3, wake[0] + 1.3, orsen, harrow, { near: 'face', aside: -16 })
	// and he holds out his hand to the one he counted
	const pull = wake[0] + 0.9
	harrow.face(wake[0] + 0.7, towards(180), 0.5).play(pull, 'Help_Up', { then: 'Free_Idle' })
	cannot.play(pull, 'Helped_Up', { then: 'Wounded_Stand' })
	sound(film, pull + 1.1, 'grasp', CAPTAIN, 0.5)
	const up = pull + secondsOf('Help_Up')
	film.shot(
		wake[0] + 1.3,
		up + 0.6,
		{ x: (CAPTAIN.x + down.x) / 2, z: (CAPTAIN.z + down.z) / 2, h: 1.5, distance: 6.6, yaw: 74, pitch: 0, lens: 34 },
		{ to: { distance: 6.2, h: 1.7 }, of: [harrow, cannot], keep: [orsen], handheld: 0.1 }
	)
	sound(film, up + 0.2, 'war-drums', at(80, 64), 0.8)
	// she stays where she is, and looks at the fields
	vaela.face(up + 0.9, at(140, 120), 0.8)
	film.shot(
		up + 0.6,
		up + 3.2,
		{ on: vaela, eyes: -0.25, distance: 5.6, yaw: 206, pitch: 0, lens: 30 },
		{ to: { distance: 5 }, of: [vaela], aperture: 2.2 }
	)
	for (const each of sitting) each.play(up + 3.3 + chance(each.seed * 90) * 0.8, 'Sit_Up', { then: 'Free_Idle' })
	film.shot(
		up + 3.2,
		up + 5.6,
		{ x: 146.4, z: 59.8, h: 1, distance: 7.6, yaw: 64, pitch: 3, lens: 34 },
		{ of: [...sitting.slice(0, 2)], handheld: 0.12 }
	)
	film.grade(up + 3.2, FIRELIT, 0.01)
	sound(film, up + 3.6, 'bell', at(150, 66), 0.6)
	downpour(film, 28, up + 5.6, at(134, 67), 44)
	backToPlay(film, up + 5.6, at(134, 64))
	await film.warm([0, 4, 7, 12, 16, 25, 29, send[0] + 2.4], ['duel-breath', 'duel-step'], CAPTAIN)
})
