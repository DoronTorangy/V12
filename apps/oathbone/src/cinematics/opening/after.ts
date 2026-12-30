/**
 * The opening's last parts, shots 51 to 63: nothing; the heart comes out and leaves with her; the four borders let go; the dark, a mask,
 * slow applause; the title (`design/opening.md`)
 */
import { blow, chance, type Film, line, sound, title } from '../kit'
import { type Cast, eyes, HEART, MOVES, out, RING, STONE, toward } from './cast'
import { BROKEN, BURSTS } from './fight'

/** How long a fire of the game's burns before it is lit again, in seconds */
const BURNS = 2.6

/** The lighthouse in the bay, and how far over the sea's bed the water stands there (a thing of the film is put on the bed) */
const LIGHTHOUSE = { x: 51, z: 72.8 }
const SEA_BED = 1.4

export function after(film: Film, cast: Cast): void {
	const { ashka, malcorAlone, heart } = cast
	const { cut } = film
	const at = (second: number) => film.world(second)

	// 51: out of the white, from straight above: everybody down, away from the middle
	// (on the ground before it: the stone comes apart toward the lens, and its pieces hang)
	film.shot(148, 151, { ...STONE, h: 2.6, distance: 10.5, yaw: 8, pitch: -9, lens: 34 }, { to: { distance: 8.5, h: 3 }, ease: 'out', aperture: 5.6 })
	// 52: nothing moves but the camera
	film.shot(
		151,
		154,
		{ x: 108, z: 92.5, h: 1.3, distance: 7.5, yaw: 298, pitch: 3, lens: 30 },
		{ to: { x: 106, z: 93.5, yaw: 316 }, aperture: 2.8, ease: 'steady' }
	)

	// 53: the heart comes down out of the broken ring (the end of the stone's own clip), and hangs
	const hangs = at(147) - BURSTS + BROKEN
	heart?.fade(hangs, 1, 0).lift(hangs, HEART.h, 0)
	film.at(154, () => {
		void cut.audio.sound('heart-comes-out', { at: HEART })
		cut.fx('essence', { at: HEART, offset: [0, HEART.h, 0], scale: 2 })
	})
	film.when(hangs, () => heart && cut.fx('glow', { on: heart.prop.id, scale: 2.5 }))
	// (from beside the broken stone, so that she comes to the heart with her face to the lens)
	film.shot(154, 157.5, { ...HEART, h: 2.1, distance: 6, yaw: 118, pitch: -2, lens: 38 }, { to: { distance: 5 }, ease: 'out', aperture: 4 })

	// 54: she takes it out of the air, and walks away up her own road with it
	const before = { x: 101.4, z: 97.3 }
	const reaches = ashka.walk(at(154.3), [before], { speed: 1.1 })
	ashka.face(reaches, HEART, 0.4).play(reaches, MOVES.take, { rate: 1.6, blend: 0.3 })
	const leaves = reaches + 2.5
	const road = [
		{ x: 105.6, z: 100 },
		{ x: 107.7, z: 109 },
		{ x: 111.4, z: 117.2 },
		{ x: 118.4, z: 122.2 },
		{ x: 127.3, z: 122.9 }
	]
	const gone = ashka.walk(leaves, road, { speed: 1.7 })
	if (heart) {
		// it comes up to her hand, is drawn in to her breast, and goes there before her
		const carried = (second: number, heading: number, far: number) => {
			const her = ashka.place(second)
			return { x: her.x + Math.sin(heading) * far, z: her.z + Math.cos(heading) * far }
		}
		const first = toward(before, HEART)
		heart.shift(reaches + 1.2, carried(reaches, first, 0.85), 0.9, 'soft').lift(reaches + 1.2, 2.25, 0.9, 'soft')
		heart.shift(leaves, carried(reaches, first, 0.6), 1, 'soft').lift(leaves, 2.05, 1, 'soft')
		for (let second = leaves + 0.4; second < gone; second += 0.4)
			heart.shift(second, carried(second, toward(ashka.place(second - 0.4), ashka.place(second)), 0.6), 0.4, 'steady')
	}
	// (from up her road, backing away before her: her face, the heart at her breast, the broken stone and the fallen behind her)
	film.shot(157.5, 161, { on: ashka, h: 2.1, distance: 6.5, yaw: 205, pitch: -1, lens: 30 }, { aperture: 2.8, to: { distance: 5.5 } })

	// 55: the sea stands up and comes in at the lighthouse, seen from the shore behind those who stood looking at it; cut as it falls
	const edge = [
		{ x: 62.6, z: 72.2 },
		{ x: 63.4, z: 74.9 },
		{ x: 62.2, z: 76.6 },
		{ x: 64, z: 70.6 },
		{ x: 63.1, z: 78.4 }
	]
	cast.shoreFolk.forEach((each, i) => {
		const inland = { x: 80 + chance(i) * 4, z: edge[i].z + (i % 2 ? 5 : -4) + chance(i * 3) * 3 }
		each.stand(at(159), edge[i], -Math.PI / 2 + (chance(i * 7) - 0.5) * 0.4).fade(at(159), 1, 0)
		each.walk(at(163.2) + chance(i * 5) * 1.3, [inland], { clip: 'Running_A', speed: 5 + chance(i) })
		each.fade(at(168.2), 0, 0)
	})
	cast.waves.forEach((moments, i) => {
		// (the middle one at the lighthouse, the others beside it and a little behind: its lip is five metres before where it stands)
		const [z, back] = [LIGHTHOUSE.z + [0, 31, -31][i], i ? 5 : 0]
		// (one wave at three moments in one place: it rises, curls as it comes, and falls at the tower)
		const shown = [at(160.5), at(164), at(167.1), at(168.2)]
		moments.forEach((wave, moment) => {
			wave.stand(at(160), { x: 32 - back / 5, z }, Math.PI / 2)
			wave.fade(shown[moment], 1, moment ? 0.25 : 0.5).fade(shown[moment + 1] + (moment < 2 ? 0.25 : 0), 0, moment < 2 ? 0.25 : 0)
			wave.lift(at(160), -8, 0).lift(at(165), SEA_BED, 4.5, 'out')
			wave.shift(at(167.9), { x: LIGHTHOUSE.x - 5 - back, z }, at(167.9) - at(161.5), 'in')
		})
	})
	film.during(159, 168.2, () => {
		const lamp = cut.fx('glow', { at: LIGHTHOUSE, offset: [0, 9.5, 0], scale: 2 })
		return () => lamp?.stop()
	})
	for (const second of [166.4, 167, 167.5])
		film.at(second, () => {
			for (const z of [-14, 0, 14])
				cut.fx('sea-spray', { at: { x: LIGHTHOUSE.x - 7 - (167.9 - second) * 6, z: LIGHTHOUSE.z + z }, offset: [0, 6, 0], scale: 3 })
		})
	film.at(167.7, () => {
		for (const z of [-10, 0, 10]) blow(film, { x: LIGHTHOUSE.x + 2, z: LIGHTHOUSE.z + z }, { effects: ['splash', 'wave-hit', 'mist'], scale: 3 })
		cut.shake(1.2)
	})
	film.shot(
		161,
		168,
		{ ...LIGHTHOUSE, h: 5.6, distance: 17, yaw: 264, pitch: -3, lens: 56 },
		{ to: { h: 5.4, distance: 15, pitch: -12 }, handheld: 0.25, ease: 'steady' }
	)

	// 56: fire runs through the gold grass with the wind, a front of it from the left of the frame to the right; it burns on behind
	const FIRES = 64
	for (let i = 0; i < FIRES; i++) {
		const along = i / FIRES
		const place = out(112 + along * 46 + chance(i) * 2, 47 + chance(i * 3) * 9)
		const lit = 168.1 + along * 5.5
		const burn = () => blow(film, place, { effects: ['campfire', 'embers'], scale: 1.2 + chance(i * 7) ** 2 * 3 })
		film.at(lit, burn)
		// (a fire of the game's burns out in a few seconds: every other one is lit again, until the sun is out)
		if (i % 2 === 0) for (let again = lit + BURNS; again < 188; again += BURNS) film.at(again, burn)
	}
	// (low in the grass before it: the herd comes out of the smoke at the lens and past it)
	const [burning, lens] = [out(132, 52), out(132, 34)]
	cast.fireHerd.forEach((each, i) => {
		const aside = (i - 2.5) * 2.1
		const from = { x: burning.x + aside + chance(i) * 2, z: burning.z + chance(i * 3) * 4 }
		const past = { x: lens.x + aside * 1.5 - 14, z: lens.z + 14 }
		each.stand(at(167), from, toward(from, past)).fade(at(167.5), 1, 0)
		each.walk(at(168.3) + chance(i * 5) * 1.2, [past], { clip: 'Running_A', speed: 6.5 + chance(i) })
		each.fade(at(175), 0, 0)
	})
	film.shot(
		168,
		175,
		{ ...out(132, 44), h: 1.5, distance: 11, yaw: (toward(lens, burning) * 180) / Math.PI, pitch: -2, lens: 40 },
		{ to: { distance: 9, h: 1.3 }, handheld: 0.3 }
	)
	// 57: snow comes down into it
	film.shot(175, 182, { ...out(132, 50), h: 2.5, distance: 26, yaw: 150, pitch: 5, lens: 36 }, { to: { h: 4.5, pitch: -1, distance: 30 } })
	// 58: the whole Oathbone, and the sun going out over it
	film.shot(182, 190, { ...RING, h: 10, distance: 115, yaw: 118, pitch: 12, lens: 40 }, { to: { distance: 130, yaw: 124 }, ease: 'steady' })

	// 59 to 62: the dark; one lamp; the mask; slow applause
	film.fade(189.4, 190, 0, 1)
	film.fade(192, 195.5, 1, 0)
	const alone = { x: 100, z: 94.6 }
	for (const each of [...cast.everyone, cast.malcor, cast.torrun, cast.orsen, ashka]) each.fade(at(191), 0, 0.1)
	heart?.fade(at(191), 0, 0.1)
	// (the hands meet a second into each of his claps)
	const claps = [193.2, 195.2, 197.2, 199.2, 201.2, 203.2]
	malcorAlone
		.stand(at(191), alone, Math.PI)
		.fade(at(191), 1, 0)
		.play(at(claps[0]) - 1, MOVES.clap, { loop: true })
	film.set(191, () => {
		// (the one lamp: before him and below his face, warm on the mask against the violet all round)
		cut.fx('glow', { at: alone, offset: [0.8, 0.9, -1.3], params: { color: '#ffb060', size: 0.35, light: 3 } })
		cut.fx('torch', { at: alone, offset: [0.8, 1.9, -1.3], scale: 1.4 })
		cut.fx('veil-dust', { at: alone, offset: [1, 2.6, 0.6], scale: 1.6 })
	})
	for (const second of claps) sound(film, second, 'clap')
	line(film, 199.6, 'duskregent', 'Well struck.', 2.4)
	film.shot(190, 197, { x: 100.2, z: 96.5, h: 2.2, distance: 15, yaw: 358, pitch: 4, lens: 34 }, { to: { distance: 13 }, ease: 'steady' })
	film.shot(
		197,
		203,
		{ on: malcorAlone, h: eyes(malcorAlone) - 0.4, distance: 7, yaw: 356, pitch: 1, lens: 24 },
		{ to: { distance: 4.6, lens: 18 }, aperture: 2.8 }
	)
	film.shot(203, 213, { on: malcorAlone, h: eyes(malcorAlone), distance: 3, yaw: 4, pitch: -2, lens: 14 }, { aperture: 2 })
	film.fade(204.4, 205, 0, 1)

	// 63: the title
	title(film, 205.6, 212.6, { title: 'Oathbone', under: 'The Breaking' })
}
