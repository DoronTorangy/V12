/**
 * The door: the turn. Through a slit one sees the wheel, and beyond it the sea, higher than the land; and only now somebody says it. Those who have
 * come this far with the king are hurt and out of breath, and know the voice behind the door
 */
import { GATE, HOUSE } from '../../game/missions/causeway/places'
import { dress, talk } from '../kit'
import {
	at,
	backToPlay,
	cold,
	downpour,
	faceOf,
	harrowAt,
	litter,
	music,
	orsenAt,
	people,
	says,
	sound,
	staged,
	storm,
	treads,
	wardenAt
} from './stage'

const { x: X, z: Z } = HOUSE
/** Before the step of the door, which looks at the fields */
const KING = at(X + 0.3, Z - 7.2)
const CAPTAIN = at(X - 1.7, Z - 8)
/** Past the corner of the house, over the stakes: what he means to let in */
const SEAWARD = at(X - 12, Z + 1)
const VILLAGES = at(140, 124)
const DIM = { exposure: 1.12, contrast: 1.12, saturation: 0.86, vignette: 0.36 }

export const door = staged(58, { x: X, z: Z - 6, radius: 34 }, async (film) => {
	const [orsen, harrow, guards, warden] = await Promise.all([
		orsenAt(film, at(X + 1.2, Z - 13), 0, true),
		harrowAt(film, at(X - 1.6, Z - 14.4), 0, true),
		people(film, 'shoalguard', [at(X + 3.6, Z - 11.4), at(X - 4, Z - 11), at(X + 1.6, Z - 12.4), at(X - 5.4, Z - 13), at(X + 5.4, Z - 13.4)], 0),
		// (he is behind the door: all one sees of him is that he stands before the wheel)
		wardenAt(film, at(X + 0.5, Z + 0.2), 180),
		// (somebody has come as far as the step)
		litter(film, [
			['blood_1', X + 3.4, Z - 11.6, 40, 0.8],
			['fallen_arms_1', X - 3.4, Z - 9.4, 80]
		])
	])
	for (const each of [orsen, harrow, ...guards]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 5 })
	warden.play(0, 'Guard_Shaking', { loop: true }).lift(0, 0.2, 0)

	// they come up to it out of breath, and it is shut. Not all of them stand straight any more
	const comes = orsen.walk(0, [KING], { speed: 2.6 })
	orsen.face(comes + 0.2, 0, 0.2)
	harrow.face(harrow.walk(0.2, [CAPTAIN], { speed: 2.7 }) + 0.2, 0, 0.2)
	treads(film, orsen, 0, comes, true)
	guards[0].play(0, 'Wounded_Stand', { loop: true })
	guards[2].walk(0.4, [at(X + 1.9, Z - 10.4)], { speed: 0.5, clip: 'Wounded_Stagger', then: 'Wounded_Stand' })
	guards[1].play(1, 'Look_Round', { then: 'Idle_A' })
	film.grade(0, DIM)
	dress(film, { key: '#ffc08a', rim: '#a9c8ff', much: 0.8, rimMuch: 1.25, air: 'spray' })
	cold(film)
	storm(film, [
		[1.3, 0.7],
		[7.4, 0.9],
		[11.6, 0.6],
		[21.4, 0.8],
		[37.6, 0.5]
	])
	downpour(film, 0, 5.6, at(X, Z - 10), 26)
	// (no music until one has seen how high the sea stands)
	music(film, 0, null, { crossfade: 1.5 })
	music(film, 10.4, 'danger', { crossfade: 4, volume: 0.6 })
	film.shot(
		0,
		3.4,
		{ x: X + 0.4, z: Z - 6, h: 2.2, distance: 17, yaw: 20, pitch: 4, lens: 40 },
		{ to: { distance: 13.5 }, of: [], ease: 'steady', handheld: 0.1 }
	)
	// (his weight against it, up to where another door would give)
	orsen.play(3, 'Push_Door').play(5.65, 'Free_Idle', { loop: true })
	sound(film, 4.2, 'press-wood', HOUSE, 0.7)
	sound(film, 4.9, 'on-wood', HOUSE, 0.5)
	film.shot(
		3.4,
		5.6,
		{ ...KING, h: orsen.eyesAt(0) - 0.5, distance: 4.6, yaw: 296, pitch: 0, lens: 30 },
		{ of: [orsen], to: { distance: 4.1 }, handheld: 0.14, aperture: 2.4 }
	)
	// through the slit: the wheel, somebody before it, and behind both of them the sea, as a stroke of lightning lights it
	film.shot(5.6, 10.4, { x: X, z: Z + 2.2, h: 2, distance: 7.2, yaw: 338.6, pitch: 0, lens: 34 }, { to: { distance: 5.6 }, of: [], ease: 'steady' })
	film.grade(5.6, { exposure: 1 }, 0.01)
	film.grade(10.4, { exposure: 1.4 }, 0.01)
	film.grade(15.4, DIM, 0.01)
	sound(film, 6, 'heartbeat', undefined, 0.6)
	sound(film, 8.2, 'heartbeat', undefined, 0.6)
	// and what the wheel holds: along the crown, the sea on the one hand and the land on the other, one so much lower
	film.shot(10.4, 15.4, { x: 70, z: 167, h: 1.6, distance: 22, yaw: 268, pitch: 12, lens: 50 }, { to: { distance: 16 }, of: [], ease: 'steady' })
	sound(film, 10.6, 'sea-spray', at(GATE.x, 172), 0.9)
	sound(film, 13.2, 'breaker', at(80, 172), 0.8)

	harrow.face(15.2, orsen.place(15), 0.5)
	const [gate, deep, below, named, home, breaks] = talk(film, 15.9, [
		says(harrow, 'causeway.door.harrow.gate', { to: orsen, gesture: false }),
		says(orsen, 'causeway.door.orsen.deep', { to: SEAWARD, gesture: false, after: 0.7 }),
		says(harrow, 'causeway.door.harrow.villages', { to: VILLAGES, gesture: 'point', after: 0.4 }),
		says(orsen, 'causeway.door.orsen.named', { to: harrow, gesture: false, after: 2.8 }),
		says('warden', 'causeway.door.warden', { after: 1.1 }),
		says(orsen, 'causeway.door.orsen.break', { to: guards[0], gesture: ['shakeHead', 'waveAway'], after: 1 })
	])
	// (who hears it stands behind him, and has not known it either)
	const known = gate[0] + 0.45 * (gate[1] - gate[0])
	faceOf(film, 15.4, known, harrow, orsen, { aside: -40 })
	guards[0].face(gate[0] + 0.6, KING, 0.5)
	film.shot(
		known,
		gate[1] + 0.2,
		{ on: guards[0], eyes: -0.08, distance: 3.3, yaw: 150, pitch: 1, lens: 24 },
		{ of: [guards[0]], keep: guards, to: { distance: 3 }, aperture: 2 }
	)
	faceOf(film, gate[1] + 0.2, deep[1] + 0.1, orsen, SEAWARD, { near: 'face' })
	faceOf(film, deep[1] + 0.1, below[1] + 0.2, harrow, VILLAGES)
	// what he points at: smoke from the chimneys, and somebody on the way to the well. Nobody says anything
	film.shot(
		below[1] + 0.2,
		named[0] - 0.2,
		{ x: 126, z: 167.6, h: 2.6, distance: 3.6, yaw: 158, pitch: 8, lens: 27 },
		{ to: { lens: 23 }, of: [], ease: 'steady' }
	)
	film.grade(below[1] + 0.2, { exposure: 2.4, vignette: 0.3 }, 0.01)
	film.grade(named[0] - 0.2, DIM, 0.01)
	// (he looks where the other has pointed before he says it, and then nowhere)
	orsen.face(below[1] + 0.4, CAPTAIN, 0.8)
	orsen.play(named[0] + 1.4, 'Free_LookDown', { then: 'Free_Idle' })
	faceOf(film, named[0] - 0.2, named[1] + 0.2, orsen, harrow, { near: 'face', aside: -20 })
	faceOf(film, named[1] + 0.2, home[0] - 0.1, harrow, orsen, { near: 'face' })
	// the voice behind the door: a blade that shakes, and those who know whose it is
	orsen.face(home[0] + 0.3, 0, 0.5)
	for (const each of guards) each.face(home[0] + 0.2 + each.seed * 0.5, HOUSE, 0.5)
	film.shot(
		home[0] - 0.1,
		home[0] + 1.7,
		{ x: X + 0.2, z: Z - 5.2, h: 1.9, distance: 6.4, yaw: 325, pitch: 2, lens: 44 },
		{ to: { distance: 5.7 }, of: [] }
	)
	film.shot(
		home[0] + 1.7,
		home[0] + 3.2,
		{ x: X + 0.3, z: Z - 0.8, h: 1.45, distance: 3.4, yaw: 62, pitch: 2, lens: 26 },
		{ of: [], to: { distance: 3.1 }, aperture: 2, handheld: 0.12 }
	)
	film.shot(
		home[0] + 3.2,
		home[1] + 0.4,
		{ on: guards[0], eyes: -0.1, distance: 3.1, yaw: 188, pitch: 1, lens: 24 },
		{ of: [guards[0]], keep: guards, to: { distance: 2.8 }, aperture: 2 }
	)
	guards[0].play(home[0] + 3.9, 'Talk_LookDown', { then: 'Wounded_Stand' })
	faceOf(film, home[1] + 0.4, breaks[1] - 0.9, orsen, guards[0], { aside: 24 })
	// it is done as it was said: they lift what they have against their own door
	for (const each of guards.slice(0, 2)) each.play(breaks[1] - 0.9 + each.seed * 0.3, 'Battle_Cry', { then: 'Idle_A' })
	film.shot(
		breaks[1] - 0.9,
		breaks[1] + 1.2,
		{ x: X + 2.6, z: Z - 12, h: 1.7, distance: 6.4, yaw: 172, pitch: -3, lens: 36 },
		{ of: [guards[0], guards[2]], keep: [...guards, orsen], to: { distance: 5.8 }, handheld: 0.18 }
	)
	downpour(film, 15.4, below[1] + 0.2, at(X, Z - 10), 26)
	downpour(film, named[0] - 0.2, home[0] + 1.7, at(X, Z - 10), 26)
	downpour(film, home[0] + 3.2, breaks[1] + 1.2, at(X, Z - 10), 26)
	backToPlay(film, breaks[1] + 1.2, at(X, Z - 7))
	await film.warm([0, 6, 11, 16], ['duel-breath', 'duel-step'], KING)
})
