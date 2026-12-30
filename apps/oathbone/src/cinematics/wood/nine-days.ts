/**
 * Nine days: the opening. A vault in the mountain, forty children's beds in it, two of them empty, and an old woman whose hands
 * touch a face and cover it. Then why a queen goes into a wood nobody came out of
 */
import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import { CAMP, FLOOR, NURSERY } from '../../game/missions/wood/places'
import { environments } from '../../look/environments'
import { type Actor, dress, line, talk } from '../kit'
import { at, breath, growing, lit, music, people, says, seen, somebody, sound, staged, standing, steps, thing } from './stage'

const { x: X, z: Z } = NURSERY
/** Whose face is touched last, on the north side, and between which beds she kneels for it */
const LAST = at(X - 3.25, Z + 2.2)
const BESIDE = at(LAST.x + 0.78, LAST.z - 0.1)
/** How high one lies in such a bed */
const LIES = 0.42

/** In the mountain: what light there is comes from three candles and an oven */
const INSIDE = {
	...environments.wood,
	sky: [0.05, 0.05, 0.07],
	light: {
		...environments.wood.light,
		ambient: 0.42,
		ambientColor: [0.5, 0.56, 0.78],
		ground: [0.3, 0.26, 0.26],
		sun: 0.3,
		sunColor: [0.6, 0.72, 1],
		sunAround: 300,
		sunUp: 24
	},
	fog: { color: [0.05, 0.055, 0.08], start: 12, end: 46 },
	weather: undefined
} satisfies MapEnvironment
/** On the road, before it is day */
const NIGHT = {
	...environments.wood,
	sky: [0.06, 0.075, 0.12],
	light: { ...environments.wood.light, ambient: 0.55, ambientColor: [0.4, 0.48, 0.8], sun: 0.6, sunColor: [0.62, 0.74, 1] },
	fog: { color: [0.085, 0.1, 0.16], start: 10, end: 62 },
	weather: { kind: 'snow', amount: 1, size: 0.25 },
	horizon: {
		...environments.wood.horizon,
		sky: { high: [0.05, 0.065, 0.11], low: [0.09, 0.11, 0.17], glow: [0.16, 0.2, 0.3] },
		clouds: { cover: 1, lit: [0.12, 0.14, 0.2], shade: [0.04, 0.05, 0.08] }
	}
} satisfies MapEnvironment

export const nineDays = staged(84, { ...CAMP, radius: 60 }, async (film, cut) => {
	const [oma, ashka, fusewick] = await Promise.all([
		somebody(film, 'glazemother', at(X + 1.6, Z + 0.3), 280, { bare: true }),
		somebody(film, 'cinderhart', at(X - 7.6, Z + 0.2), 90, { bare: true }),
		somebody(film, 'fusewick', at(X - 8, Z - 1.7), 80, { bare: true })
	])
	// (the beds stand 1.5 apart from the oven to the door; two of them nobody lies in any more)
	const north = [8.25, 6.75, 3.75 - 1.5, 0.75, 6.75 - 9, 3.75 - 7.5, -6.75, -8.25].map((x) => at(X + x, Z + 2.2))
	const south = [8.25, 6.75, 3.75, 2.25, 0.75, -2.25, -3.75, -5.25].map((x) => at(X + x, Z - 2.2))
	const asleep = await Promise.all([
		...north.map((place, i) => somebody(film, 'kiln_child_1', at(place.x, place.z + 0.05), 180, { scale: 0.86 + (i % 3) * 0.04, bare: true })),
		...south.map((place, i) => somebody(film, 'kiln_child_1', at(place.x, place.z - 0.05), 0, { scale: 0.86 + (i % 2) * 0.05, bare: true }))
	])
	for (const each of asleep) each.play(0, ['Sleep_Back', 'Sleep', 'Death_A'], { loop: true, from: each.seed * 7 }).lift(0, LIES, 0)
	const covers = await Promise.all(
		[...north.map((place) => [place, 180] as const), ...south.map((place) => [place, 0] as const)].map(([place, yaw]) =>
			thing(film, 'nursery_blanket_1', place, { yaw })
		)
	)
	const nearest = (x: number) => north.reduce((best, place, i) => (Math.abs(place.x - x) < Math.abs(north[best].x - x) ? i : best), 0)
	const mine = nearest(LAST.x)
	/** In the next bed, who is awake, and has seen it */
	const next = nearest(X - 2.25)
	const awake = asleep[next]
	const over = await thing(film, 'nursery_blanket_2', north[mine], { yaw: 180 })
	over?.fade(0, 0, 0)
	/** All that lies in the room stays in the picture, whoever it is of: a row of beds with nobody in them says something else */
	const room = [...asleep, ...covers, over].filter((one): one is Actor => !!one)

	film.set(0, () => cut.env.apply(INSIDE, 0))
	film.grade(0, { exposure: 1.95, contrast: 1.12, vignette: 0.42, saturation: 0.74 })
	film.fade(0, 1.8, 1, 0)
	line(film, 0.8, 'narrator', { key: 'wood.nine.narrator' }, { seconds: 5.4 })
	sound(film, 0, 'squall', undefined, 0.45)
	// (nothing but breath and the storm, until a blanket is drawn over a face)
	music(film, 0, null, { crossfade: 1.5 })
	breath(film, [oma, ashka, fusewick], 1, 62)
	/** They breathe where their heads lie; one of them only until she comes to him */
	const there = 4.6
	for (const one of asleep)
		for (let time = 0.6 + one.seed * 2.4; time < 62; time += 2.7 + one.seed * 0.8)
			if (one !== asleep[mine] && (one !== awake || time < there + 6))
				film.at(time, () => {
					const { x, z } = one.place(0)
					film.fx('cold-breath', { at: { x, z: z + (z > Z ? 0.72 : -0.72) }, offset: [0, 0.86, 0] })
				})

	// two beds nobody lies in any more, and behind them all the others, and she who goes from one to the next
	oma.stand(0, at(X + 1.4, Z + 0.4), -1.4).walk(0.4, [at(X - 1.6, Z + 0.7)], { speed: 0.8 })
	steps(film, oma, 0.4, 4.4, { every: 0.8, volume: 0.25 })
	film.shot(
		0,
		there,
		{ x: X - 7.2, z: Z - 2, h: 0.6, distance: 3.2, yaw: 100, pitch: 13, lens: 38 },
		{ to: { x: X - 6.6, z: Z - 1.5, h: 0.95, distance: 4, pitch: 6 }, of: [], ease: 'soft', aperture: 2.4, focus: [0, 5.5] }
	)
	lit(film, 0, there, at(X - 5.4, Z - 0.7), { high: 1.8, much: 0.2, range: 5 })
	// her hands: one on a cheek, and then what they do for it
	// (as large as she is, her hand would be a metre over the bed: as long as only her hands and her face are seen, she kneels lower than the floor)
	oma.stand(there, BESIDE, -Math.PI / 2).lift(there, -0.95, 0)
	oma.play(there, ['Touch_Child', 'Interact'], { blend: 0, then: 'OneKnee_Idle' })
	film.grade(there, { exposure: 0.96, contrast: 1.12, vignette: 0.44, saturation: 0.72 }, 0)
	film.grade(there + 5.6, { exposure: 1.42, contrast: 1.12, vignette: 0.42, saturation: 0.74 }, 0)
	const covered = there + 2.1
	sound(film, covered - 0.4, 'on-silk', north[mine], 0.8)
	music(film, covered + 0.6, 'loss-under', { crossfade: 1, volume: 0.65 })
	covers[mine]?.fade(covered, 0, 0.3)
	asleep[mine].fade(covered + 0.3, 0, 0)
	over?.fade(covered, 1, 0.3)
	film.shot(
		there,
		there + 3.4,
		{ x: north[mine].x + 0.1, z: north[mine].z + 0.62, h: 0.72, distance: 2.5, yaw: 74, pitch: 26, lens: 30 },
		{ of: [], to: { distance: 1.8, pitch: 20 }, ease: 'steady', aperture: 2.6 }
	)
	lit(film, there, there + 3.4, at(north[mine].x - 1.3, north[mine].z - 0.6), { high: 1.9, much: 0.16 })
	// and only then she herself. (bent over the bed: seen from below, or there is nothing of her but the hat)
	film.shot(
		there + 3.4,
		there + 5.6,
		{ on: oma, h: 1.15, distance: 4.8, yaw: 62, pitch: -4, lens: 24 },
		{ of: [oma], keep: room, to: { distance: 4.2 }, ease: 'steady', aperture: 2.2 }
	)
	// somebody small in the next bed has sat up
	covers[next]?.fade(there + 3.4, 0, 0)
	awake
		.stand(there + 3.4, at(north[next].x, north[next].z + 0.1), -2.2)
		.lift(there + 3.4, LIES + 0.12, 0)
		.play(there + 3.4, ['Shiver_Sit', 'Sit_Fire', 'Sleep'], { loop: true, blend: 0 })
	// she who has to be told stands by the door, and has seen it too
	for (const one of [ashka, fusewick]) one.fade(0, 0, 0).fade(there, 1, 0)
	seen(film, there + 5.6, there + 8, ashka, north[mine], { near: 'breast', aside: -24, keep: room })
	sound(film, there + 5.8, 'voice-ashka-breath', at(X - 6.4, Z), 0.3)
	const said = there + 10.4
	const child = at(north[next].x, north[next].z)
	lit(film, there + 8, said + 0.1, at(child.x - 2.6, child.z - 1.4), { high: 2.2, much: 0.26 })
	film.shot(
		there + 8,
		said + 0.1,
		{ x: north[mine].x + 0.7, z: north[mine].z + 0.3, h: 0.85, distance: 4.4, yaw: 24, pitch: 13, lens: 32 },
		{ of: [], to: { distance: 3.9 }, ease: 'steady', aperture: 3, focus: [-0.4, 0.5] }
	)
	// (she has stepped back from it, and stands over it at its foot)
	oma
		.lift(there + 8, 0, 0)
		.stand(there + 8, at(north[mine].x + 2.5, Z - 0.3), -0.8)
		.play(there + 8, ['Stand_Over', 'Free_Idle'], { loop: true, blend: 0 })

	// what she came for
	ashka.walk(there + 6.4, [at(X - 6.2, Z + 0.4)], { speed: 1 })
	steps(film, ashka, there + 6.4, there + 7.8, { every: 0.8, volume: 0.35 })
	fusewick.play(there, ['Shiver', 'Free_Idle'], { loop: true })
	const [third, left, nine, not, too, wood, nobody, ten, all] = talk(film, said, [
		says(oma, 'wood.nine.oma.third', { to: north[mine], gesture: false, stands: true }),
		says(ashka, 'wood.nine.ashka.left', { to: oma, gesture: false, after: 0.7 }),
		says(oma, 'wood.nine.oma.nine', { to: awake, gesture: false, stands: true, after: 0.5 }),
		says(ashka, 'wood.nine.ashka.not', { to: oma, gesture: 'shakeHead', after: 0.9 }),
		says(oma, 'wood.nine.oma.too', { to: ashka, gesture: false, stands: true, after: 0.6 }),
		says(fusewick, 'wood.nine.fusewick.wood', { to: ashka, gesture: ['point', 'openHand', 'shrug'], stands: true, after: 0.8 }),
		says(ashka, 'wood.nine.ashka.nobody', { to: north[mine], gesture: false, stands: true }),
		says(fusewick, 'wood.nine.fusewick.ten', { to: ashka, gesture: ['bothHands', 'ownBreast'], after: 0.3 }),
		says(ashka, 'wood.nine.ashka.cut', { to: oma, gesture: 'fist', after: 1 })
	])
	seen(film, said + 0.1, third[1] + 0.2, oma, north[mine], { aside: 52, keep: room, turns: false, pitch: -3, rise: 0.16 })
	lit(film, third[1] + 0.2, left[1] + 0.2, at(X - 3.8, Z - 1.3), { high: 3.2, much: 0.34 })
	seen(film, third[1] + 0.2, left[1] + 0.2, ashka, oma, { near: 'breast', aside: -20, keep: room })
	// she says it to neither of them: she has knelt down again, to the one beside it, whose cheek is still warm
	const kneels = left[1] + 0.2
	oma
		.stand(kneels, at(child.x + 0.85, child.z - 0.1), -Math.PI / 2)
		.lift(kneels, -0.95, 0)
		.play(kneels, ['Touch_Child', 'OneKnee_Idle', 'Interact'], { from: 0.7, rate: 0.35, blend: 0, then: 'OneKnee_Idle' })
	awake.acting.looksAt(kneels - 0.4, oma)
	const [n, w, a] = [nine[0], wood[0], all[0]]
	film.shot(
		kneels,
		n + 3.4,
		{ x: child.x + 0.35, z: child.z, h: 1.2, distance: 4.2, yaw: 52, pitch: 7, lens: 26 },
		{ of: [awake], keep: [oma, ...room], to: { distance: 3.7 }, ease: 'steady' }
	)
	// which ones
	film.shot(
		n + 3.4,
		nine[1] - 0.6,
		{ x: child.x, z: child.z, h: 1.05, distance: 2.8, yaw: 38, pitch: 5, lens: 20 },
		{ of: [awake], keep: room, to: { distance: 2.5 }, ease: 'steady', aperture: 1.8 }
	)
	seen(film, nine[1] - 0.6, not[1] + 0.3, ashka, child, { aside: -20, keep: room, turns: false, push: 0.88 })
	film.shot(
		not[1] + 0.3,
		too[1] + 0.4,
		{ on: oma, h: 1.05, distance: 4, yaw: 72, pitch: 9, lens: 20 },
		{ of: [oma], keep: room, to: { distance: 3.7 }, ease: 'steady' }
	)
	// he has kept behind her with his arms about him; now he comes into the light
	fusewick.walk(too[1] + 0.2, [at(X - 6.9, Z - 1.3)], { speed: 1.2 })
	seen(film, too[1] + 0.4, w + 3.6, fusewick, at(X, Z - 2), { near: 'breast', aside: -12, keep: room, pitch: 4 })
	// (she goes to the bed while he talks: it is that one she answers)
	ashka.acting.looksAt(w + 3.1, { ...child, h: 1 })
	const foot = at(north[mine].x - 0.1, Z + 0.15)
	seen(film, w + 3.6, w + 5.1, ashka, child, { aside: -24, keep: room, turns: false })
	film.plan(() => ashka.face(film.world(ashka.walk(w + 5, [foot], { speed: 1.3 })) + 0.4, north[mine], 0.4))
	steps(film, ashka, w + 5, w + 7, { volume: 0.35 })
	seen(film, w + 5.1, wood[1] + 0.1, fusewick, foot, { aside: -24, keep: room, turns: false })
	seen(film, wood[1] + 0.1, nobody[1] + 0.1, ashka, north[mine], { aside: -44, keep: room, turns: false, pitch: -3 })
	seen(film, nobody[1] + 0.1, ten[1] + 0.3, fusewick, foot, { near: 'breast', aside: -26, keep: room, pitch: 3 })
	seen(film, ten[1] + 0.3, a + 2.7, ashka, oma, { near: 'breast', aside: -26, keep: room })
	// (she hears it who will be asked again in nine days, her hand where it was)
	film.shot(
		a + 2.7,
		a + 4.1,
		{ x: child.x + 0.35, z: child.z, h: 1.2, distance: 4, yaw: 52, pitch: 7, lens: 24 },
		{ of: [awake], keep: [oma, ...room], to: { distance: 3.8 }, ease: 'steady' }
	)
	seen(film, a + 4.1, all[1] + 0.4, ashka, oma, { near: 'eyes', aside: 20, keep: room, push: 0.86, turns: false })

	const out = all[1] + 0.4
	dress(film, { until: out, key: '#ffa865', rim: '#7f9dff', much: 0.8, rimMuch: 1.15, air: 'dust' })
	film.seconds = out + 16.1
	await theRoad(film, out)
	film.set(film.seconds - 0.05, () => cut.env.apply(environments.wood, 0))
	await film.warm([0, 7, said, out + 1, out + 8])

	/** The wagons, the snow, the long line of torches; and the edge of a wood with its leaves on */
	async function theRoad(_: typeof film, from: number): Promise<void> {
		// (south of the road, where the first old trees stand straight behind the last snow)
		const edge = at(CAMP.x - 13, CAMP.z - 38)
		const row = (count: number, first: number, apart: number, aside: number): Vec2[] =>
			Array.from({ length: count }, (__, i) => at(first - i * apart, 88 + aside + Math.sin(i * 1.7) * 0.5))
		dress(film, { from, until: from + 6.4, key: '#ff9a4a', rim: '#7f9dff', much: 0.9, air: 'snow' })
		dress(film, { from: from + 6.4, key: '#ffd9b0', rim: '#a9c4ff', much: 0.8, air: 'snow' })
		const [walkers, bearers, carts, [queen, smith]] = await Promise.all([
			people(film, 'ashraker', [...row(9, 46, 3.4, 1.6), ...row(8, 44.6, 3.8, -1.7)], 90),
			people(film, 'shardrunner', row(8, 47.5, 4.6, 3), 90),
			Promise.all([40, 31, 22].map((x) => thing(film, 'cart_baggage', at(x, 88), { yaw: 180, scale: 1.1 }))),
			Promise.all([somebody(film, 'cinderhart', at(39, 91.2), 90), somebody(film, 'fusewick', at(37.4, 92.4), 90)])
		])
		// (what grows between the camera and the road is not there for this)
		const pines = await growing(at(54, 80), 13)
		const pace = 1.25
		for (const one of [...walkers, ...bearers, queen, smith]) {
			const begins = one.place(0)
			// (only as far as the road is seen: these two are somewhere else after it)
			const far = one === queen || one === smith ? pace * 7.3 : 22
			one.walk(from - 1, [at(begins.x + far, begins.z)], { speed: pace, clip: one === queen || one === smith ? 'Walking_A' : 'Tired_Walk' })
		}
		for (const cart of carts) cart?.shift(from - 1, at(cart.place(0).x + 22, 88), 22 / pace, 'steady')
		// (a torch to every second man)
		for (const one of bearers)
			film.flow(from, film.seconds, () => {
				const flame = film.fx('torch', { at: { ...one.place(from), y: FLOOR + 2.4 }, params: { size: 0.55, light: 1.7 } })
				return {
					frame: (time) => {
						const { x, z } = one.place(film.world(time))
						flame?.move({ at: { x: x + 0.3, y: FLOOR + 2.4, z } })
					},
					end: () => flame?.stop()
				}
			})
		film.without(from, from + 6.4, pines)
		// (nobody has a camp here yet: snow, those who come, and the wood)
		const camp = await standing(
			at(CAMP.x - 14, CAMP.z),
			62,
			/banner|tent|refugee|campfire|brazier|signpost|grave|crates|barrels|cart|bare_tree|log_old|stump/
		)
		film.without(from, film.seconds, camp)
		film.during(from, film.seconds, () => {
			const theirs = cut.state.entities().filter((one) => Math.hypot(one.x - CAMP.x, one.z - CAMP.z) < 60)
			const hide = (hidden: boolean) => theirs.forEach(({ id }) => cut.stage.hide(id, hidden))
			hide(true)
			return () => hide(false)
		})
		film.set(from, () => cut.env.apply(NIGHT, 0))
		film.grade(from, { exposure: 1.5, contrast: 1.14, saturation: 0.78, vignette: 0.42 }, 0)
		sound(film, from, 'squall', undefined, 0.9)
		// (the mission's own piece: it goes on into play without a cut)
		music(film, from, 'wood-calm', { crossfade: 2.5 })
		// boots first, and a wheel
		film.shot(
			from,
			from + 2.3,
			{ x: 42.2, z: 86.8, h: 0.6, distance: 4.4, yaw: 336, pitch: 3, lens: 34 },
			{ to: { x: 43.2 }, of: [], ease: 'steady', handheld: 0.12, aperture: 2.8 }
		)
		for (const one of [...walkers.slice(0, 3), ...walkers.slice(9, 12)]) steps(film, one, from, from + 6.4, { every: 0.7, volume: 0.22 })
		// one of them goes down, and the line goes on: nobody has a hand free
		const falls = from + 3.4
		walkers[1].halt(falls).play(falls, ['Collapse', 'Death_A'], { rate: 1.35, then: 'Collapsed' })
		sound(film, falls + 1, 'knee', walkers[1].place(falls), 0.7)
		sound(film, falls + 1.8, 'duel-fall', walkers[1].place(falls), 0.35)
		film.shot(
			from + 2.3,
			from + 6.4,
			{ x: 41.5, z: 88.2, h: 1.3, distance: 13, yaw: 284, pitch: 4, lens: 36 },
			{ to: { distance: 11.5, x: 43.5 }, of: [], ease: 'steady', handheld: 0.12 }
		)
		// she comes to its edge and stops there. Nobody goes before her, and it is a great deal larger than she is
		film.set(from + 6.4, () => cut.env.apply(environments.wood, 0))
		for (const one of [...walkers, ...bearers]) one.fade(from + 6.4, 0, 0)
		queen.stand(from + 6.4, at(edge.x - 3, edge.z), Math.PI / 2).walk(from + 6.6, [edge], { speed: 1.5, clip: 'Walking_A' })
		smith
			.stand(from + 6.4, at(edge.x - 4.6, edge.z + 3), Math.PI / 2)
			.walk(from + 6.8, [at(edge.x - 1.8, edge.z + 2.8)], { speed: 1.4, clip: 'Walking_A' })
		film.without(from + 6.4, from + 16, await growing(at(edge.x - 6, edge.z), 7))
		film.grade(from + 6.4, { exposure: 0.98, contrast: 1.12, saturation: 0.78, vignette: 0.36 }, 0)
		steps(film, queen, from + 6.6, from + 9, { volume: 0.4 })
		film.shot(
			from + 6.4,
			from + 10.8,
			{ x: edge.x, z: edge.z + 0.8, h: 2.2, distance: 12, yaw: 80, pitch: -5, lens: 46 },
			{ to: { distance: 10.4, h: 2.8, pitch: -9 }, of: [queen], ease: 'steady' }
		)
		// leaves, in the middle of winter: he looks up at them, and has nothing to say; one comes down past her face
		for (const [time, aside] of [
			[9.6, 1.5],
			[11, -0.8],
			[12.6, 0.7],
			[13.6, -0.4]
		])
			film.at(from + time, () =>
				film.fx('leaves', {
					at: at(edge.x + 0.9, edge.z + aside),
					offset: [0, 3.7, 0],
					params: { size: 0.75, amount: 5, color: '#7a3a22', tint: '#a8862f' }
				})
			)
		smith.acting.looksAt(from + 10.4, { x: edge.x + 4, z: edge.z + 3, h: 9 })
		queen.acting.looksAt(from + 12, { x: edge.x + 5, z: edge.z + 1, h: 7 })
		seen(film, from + 10.8, from + 12.5, smith, at(edge.x + 10, edge.z + 6), { aside: 34, pitch: -8 })
		seen(film, from + 12.5, from + 16, queen, at(edge.x + 10, edge.z + 5), { aside: 24, pitch: -7, push: 0.86 })
		sound(film, from + 13, 'voice-ashka-breath', edge, 0.4)
		breath(film, [queen, smith], from + 7, from + 15.6)
		film.fade(from + 15, from + 16, 0, 1)
	}
})
