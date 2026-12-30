/**
 * The wheel: the end of the chapter, and what everybody will remember of it. A small room and four men who all know each other; then
 * one man's weight on a wheel; then the sea. And in the evening a lake, very quiet
 */
import type { Cut } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { actingClips, beside, evened } from 'folk/view'
import { GATE, HOUSE, LAKE } from '../../game/missions/causeway/places'
import { environments } from '../../look/environments'
import { flood, floodReaches, lake } from '../flood'
import { dress, type Actor, chance, type Film, scattered, talk } from '../kit'
import {
	ALLY,
	at,
	cold,
	faceOf,
	FARMERS,
	harrowAt,
	lamp,
	leaks,
	litter,
	music,
	mapThings,
	orsenAt,
	people,
	ridersAt,
	says,
	somebody,
	sound,
	staged,
	storm,
	thing,
	towards,
	wades,
	wardenAt
} from './stage'

const { x: X, z: Z } = HOUSE
/** The floor of the gate house over the ground it stands on */
const FLOOR = 0.2

// ---- the water: in at the gate, over the ditches, down to the marsh
const WAY: Vec2[] = [at(106, 161), at(106, 150), at(105, 136), at(106, 118), at(108, 90)]
const WATER = { path: WAY, width: 120, surface: LAKE, front: 3.4, pours: 7.8, mouth: { width: 13, opens: 36 } }
/** The room is dim, with what light the slit lets in; outside it is the storm's */
const INSIDE = { exposure: 1.02, contrast: 1.14, saturation: 0.9, vignette: 0.42 }
/** The same room for the king's own face: his crown and the wheel on his back keep the light off it */
const KINGS = { ...INSIDE, exposure: 1.16 }
const OUTSIDE = { exposure: 1.7, contrast: 1.12, saturation: 0.84, vignette: 0.34 }
/** What it meets on its way, and is thrown up by: the towers of the gate, ricks, the houses and the mill of the villages */
const STRIKES = [
	[101.5, 159, 2],
	[110.5, 159, 2],
	[116, 138.5, 1.8],
	[124.5, 139.5, 2.2],
	[116, 119, 3.2],
	[109, 121, 3],
	[119, 108, 3],
	[100, 109, 3],
	[115, 102, 3],
	[103, 119, 0.8],
	[140, 132, 2.8],
	[146, 132, 3.2],
	[155, 129, 3],
	[159, 121, 3],
	[138, 120, 3.2],
	[155, 114, 3],
	[71, 115, 3],
	[61, 121, 3]
].map(([x, z, radius]) => ({ x, z, radius }))
/** The one great blow in `causeway-wave`, in seconds from its beginning (`art/music/early.py`) */
const WAVE_FALLS = 44.5
/** How far it has come, so many seconds after the leaves gave: for one second it only shoots through the gap; then slow at first, and then not slow */
const [GAP, SLOW, FASTER] = [2, 3, 0.7]
const gone = (seconds: number) => (seconds < 1 ? GAP * Math.max(seconds, 0) : GAP + SLOW * (seconds - 1) + FASTER * (seconds - 1) ** 2)
const farTo = ({ x, z }: Vec2) => floodReaches(WATER, x, z)
/** How long after the leaves gave it is at a place */
const comesTo = (place: Vec2) => 1 + (Math.sqrt(SLOW ** 2 + 4 * FASTER * Math.max(farTo(place) - GAP, 0)) - SLOW) / (2 * FASTER)

export const wheel = staged(150, { x: 128, z: 130, radius: 200 }, async (film, cut, params) => {
	const map = await mapThings('sea-gate', 'gate-wheel', 'mill')
	const [orsen, harrow, warden, guards, itself, gate, boards, mill, riders, near, loose] = await Promise.all([
		orsenAt(film, at(X, Z - 1.6), 0, true),
		harrowAt(film, at(X - 2.1, Z - 3.1), 15, true),
		wardenAt(film, at(X, Z + 0.5), 180),
		people(film, 'shoalguard', [at(X + 2.6, Z - 3.7), at(X + 4, Z - 3.9), at(X - 4, Z - 1.6)], 340, { bare: true }),
		thing(film, 'gate_wheel', map.of('gate-wheel')),
		thing(film, 'sea_gate', map.of('sea-gate')),
		thing(film, 'gate_burst', map.of('sea-gate')),
		thing(film, 'dyke_mill', map.of('mill')),
		ridersAt(film, [...scattered(at(108, 116), 32, 3.6, 28, 3), ...scattered(at(140, 110), 9, 5, 14, 8)], 0),
		ridersAt(film, [at(130, 128), at(125.6, 123), at(134.6, 123.6), at(139.4, 129.4), at(119.6, 128.6)], 90),
		// (whose riders are not coming back for them)
		ridersAt(film, [at(128.6, 134), at(120.6, 133), at(134.6, 135.4)], 200, 'steppehorse')
	])
	film.without(0, film.seconds, map.things)
	orsen.play(0, 'Free_Idle', { loop: true }).lift(0, FLOOR, 0)
	for (const each of [harrow, ...guards]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 5 }).lift(0, FLOOR, 0)
	for (const each of [...riders, ...near, ...loose]) each.play(0, 'Idle_A', { loop: true, from: each.seed * 5 })
	warden.play(0, 'Guard_Shaking', { loop: true }).lift(0, FLOOR, 0)
	mill.play(0, 'turn', { loop: true })
	film.grade(0, INSIDE)

	const on = room(film, { orsen, harrow, warden, guards })
	const broke = wheelTurns(film, on, { orsen, warden, itself, gate, boards })
	const saved = !!params?.saved
	// (who was not warned is still there: two of them, before their door)
	const [wife, man] = await Promise.all([
		somebody(film, 'salt_villager_2', DOORSTEP, 20, { owner: ALLY }),
		somebody(film, 'salt_villager_1', at(DOORSTEP.x + 0.75, DOORSTEP.z + 0.35), 20, { owner: ALLY })
	])
	const dark = water(film, broke, { riders, near, loose, mill, left: saved ? undefined : [wife, man] })
	storm(
		film,
		[
			[1, 0.7],
			[14.2, 0.45],
			[on + 1.2, 0.8],
			[broke + 1.2, 0.8],
			[broke + 5.6, 0.6]
		],
		0.4,
		dark
	)
	// (the room has its lamps; outside there are none, only what the sea throws up)
	dress(film, { until: broke - 0.6, key: '#ffb87c', rim: '#a4c2ff', much: 0.85, rimMuch: 1.2, air: 'dust' })
	dress(film, { from: broke - 0.6, until: dark, key: '#cfe0ff', rim: '#dce9ff', much: 0.7, air: 'spray', soft: 0.6 })
	dress(film, { from: dark, key: '#ffb98a', rim: '#8fa8e6', much: 0.42, rimMuch: 1.7 })
	cold(film)
	leaks(film, [at(X - 1.2, Z - 0.6), at(X + 1.5, Z - 1.9), at(X + 0.6, Z + 0.9)], FLOOR, 0, broke - 0.6)
	await evening(film, cut, dark, { orsen, harrow, all: [warden, wife, man, ...guards, ...riders, ...near, ...loose] }, saved)
	await film.warm([0, on, broke, broke + 4, dark + 1])
})

/** Before a door of Low Haven, with the dyke over the roofs */
const DOORSTEP = at(149.6, 124.4)

/** Before the wheel. Gives the second Orsen's hands are on it */
function room(film: Film, { orsen, harrow, warden, guards }: Record<'orsen' | 'harrow' | 'warden', Actor> & { guards: Actor[] }): number {
	film.fade(0, 1.4, 1, 0)
	sound(film, 0.2, 'sea-spray', at(X, Z + 8), 0.6)
	// one man between the wheel and all the others
	film.shot(0, 3, { x: X, z: Z - 0.3, h: 1.7, distance: 7, yaw: 286, pitch: 1, lens: 50 }, { to: { distance: 6.2 }, of: [], ease: 'steady' })
	// (what he holds out against his king is not still for a moment)
	film.shot(
		3,
		4.4,
		{ x: X, z: Z - 0.5, h: 1.3, distance: 3.2, yaw: 58, pitch: 2, lens: 26 },
		{ to: { distance: 2.9 }, of: [], aperture: 1.9, handheld: 0.12 }
	)
	sound(film, 3.1, 'heartbeat', undefined, 0.5)
	const [villages, riders, wife, sorry, no] = talk(film, 3, [
		says(warden, 'causeway.wheel.warden.people', { to: orsen, gesture: false }),
		says(orsen, 'causeway.wheel.orsen.riders', { to: warden, gesture: 'openHand', after: 0.6 }),
		says(warden, 'causeway.wheel.warden.wife', { to: orsen, gesture: false, after: 0.8 }),
		says(orsen, 'causeway.wheel.orsen.sorry', { to: warden, gesture: 'lookDown', after: 1.5 }),
		says(warden, 'causeway.wheel.warden.no', { to: orsen, gesture: false, after: 1 })
	])
	faceOf(film, 4.4, villages[1] + 0.3, warden, orsen, { turns: false })
	faceOf(film, villages[1] + 0.3, riders[0] + 3.6, orsen, warden, { near: 'face' })
	for (const [from, until] of [
		[villages[1] + 0.3, riders[0] + 3.6],
		[sorry[0] - 0.2, sorry[1] + 0.3]
	]) {
		film.grade(from, KINGS, 0.01)
		film.grade(until, INSIDE, 0.01)
	}
	// (those behind him have wives there too)
	guards[0].play(riders[0] + 3.9, 'Talk_LookDown', { then: 'Idle_A' })
	guards[1].play(riders[0] + 3.2, 'Talk_LookAway', { then: 'Idle_A' })
	film.shot(
		riders[0] + 3.6,
		riders[1] + 0.4,
		{ on: guards[0], h: guards[0].eyesAt(0) - 0.25, distance: 4.4, yaw: 150, pitch: 1, lens: 28 },
		{ of: [guards[0]], keep: guards, to: { distance: 4 } }
	)
	faceOf(film, riders[1] + 0.4, wife[1] + 0.5, warden, orsen, { near: 'face', turns: false })
	faceOf(film, wife[1] + 0.5, sorry[0] - 0.2, harrow, warden, { near: 'face', aside: -20 })
	faceOf(film, sorry[0] - 0.2, sorry[1] + 0.3, orsen, warden, { near: 'face' })
	faceOf(film, sorry[1] + 0.3, no[1] + 0.6, warden, orsen, { near: 'face', aside: 12, turns: false })

	// (and the one who has to look on does not)
	harrow.play(no[1] + 1.6, 'Free_TurnBack', { then: 'Free_BackTurned' })
	guards[2].play(no[1] + 1.2, 'Talk_LookDown', { then: 'Idle_A' })
	// he takes him by the shoulder and puts him to one side, as one does a child
	const aside = no[1] + 0.9
	const apart = beside('Move_Aside', { id: 'tidesworn', x: 0, z: 0, facing: 0 }, { id: 'shoalguard' }).z
	orsen.walk(no[1] + 0.1, [at(X, Z + 0.5 - apart)], { speed: 1.2 })
	orsen.play(aside, 'Move_Aside', { then: 'Free_Idle' })
	warden.play(aside, 'Guard_GivesWay', { then: 'Idle_A' }).walk(aside + 2.9, [at(X + 1.9, Z + 0.1)], { speed: 1.1 })
	warden.face(aside + 5, at(X, Z + 1.3), 0.5)
	film.shot(
		no[1] + 0.6,
		aside + 3,
		{ x: X + 0.1, z: Z - 0.2, h: 2, distance: 5.2, yaw: 284, pitch: 3, lens: 46 },
		{ of: [], to: { distance: 4.8 }, ease: 'steady' }
	)
	const there = orsen.walk(aside + 3, [at(X, Z + 1.1)], { speed: 1.1 })
	orsen.face(there, 0, 0.3)
	film.shot(aside + 3, there + 0.5, { x: X, z: Z + 1.6, h: 2.3, distance: 6.4, yaw: 336, pitch: 3, lens: 40 }, { of: [], to: { distance: 5.6 } })
	return there + 0.3
}

/** The whole of his weight. Gives the second the leaves of the gate give way */
function wheelTurns(
	film: Film,
	on: number,
	{ orsen, warden, itself, gate, boards }: Record<'orsen' | 'warden' | 'itself' | 'gate' | 'boards', Actor>
): number {
	orsen.play(on, 'Wheel_Start').play(on + actingClips.Wheel_Start.seconds, 'Wheel_Turn', { loop: true, rate: 0.6, blend: 0 })
	// (it gives at 3.05 of his clip, and at 2.1 of its own)
	itself.play(on + 0.95, 'turn')
	// his face over his arms, with what light the sea has on it
	dress(film, { from: on + 0.2, until: on + 3, key: '#ffc792', rim: '#a4c2ff', much: 1.1, rimMuch: 0.3, air: 'dust' })
	film.shot(
		on + 0.2,
		on + 3,
		{ ...at(X, Z + 1.3), h: orsen.eyesAt(0) - 0.5, distance: 4.4, yaw: 134, pitch: 1, lens: 28 },
		{ of: [orsen], keep: [itself], to: { distance: 3.9 }, handheld: 0.1, aperture: 2.6 }
	)
	sound(film, on + 0.5, 'press-wood', HOUSE, 0.7)
	sound(film, on + 0.9, 'voice-orsen-effort', HOUSE, 0.7)
	sound(film, on + 1.95, 'duel-scrape', HOUSE, 0.35)
	sound(film, on + 2.6, 'voice-orsen-effort', HOUSE, 0.9)
	film.at(on + 3.05, () => {
		film.cut.shake(0.18)
		for (const x of [-1.2, 0.4, 1.4]) film.fx('dust', { at: at(X + x, Z + 1.9), offset: [0, 3.2, 0], params: { size: 0.35, amount: 7, bits: false } })
	})
	film.shot(on + 3, on + 5.2, { x: X, z: Z + 1.8, h: 2, distance: 4.4, yaw: 300, pitch: 6, lens: 36 }, { of: [], handheld: 0.14 })
	sound(film, on + 3.05, 'stone-breaks', HOUSE, 0.6)
	// timber screams
	const opens = on + 4.6
	gate.play(opens, 'open')
	boards.play(opens, 'burst')
	sound(film, opens, 'gate-opens', GATE, 1)
	film.at(opens + 0.8, () => film.cut.shake(0.12))
	film.grade(on + 5.2, OUTSIDE, 0.01)
	film.grade(on + 6.4, INSIDE, 0.01)
	film.shot(on + 5.2, on + 6.4, { ...GATE, h: 4.2, distance: 17, yaw: 12, pitch: -5, lens: 34 }, { to: { distance: 15 }, of: [], handheld: 0.2 })
	// (he hears it, and knows what it is)
	warden.play(on + 5.7, 'Talk_LookDown', { then: 'Idle_A' })
	faceOf(film, on + 6.4, opens + 2.8, warden, orsen)
	return opens + 3.4
}

/** What comes. Gives the second at which it is over */
function water(
	film: Film,
	broke: number,
	{ riders, near, loose, mill, left }: Record<'riders' | 'near' | 'loose', Actor[]> & { mill: Actor; left?: readonly [Actor, Actor] }
): number {
	const [first, turns, falls] = near
	film.grade(broke - 0.6, OUTSIDE, 0.01)
	// a rider lifts his head
	for (const each of near) {
		const hears = broke + 0.8 + (each === first ? 0.8 : 0.5 + each.seed * 0.9)
		// (the first only looks, long enough to understand it: then the horse has seen it too)
		each.play(each === first ? broke + 2.7 : hears, each.seed < 0.6 ? 'Shy' : 'Rear', { then: 'Idle_A' }).face(hears + 0.1, GATE, 0.5)
	}
	// everybody turns. There is nowhere to turn to
	for (const each of [...riders, ...near.slice(3)]) flees(each, broke)
	// (but one lifts his lance against it, as if it were cavalry; and one's horse goes down among the others)
	stays(turns, broke)
	stumbles(falls, broke, broke + 5.9)
	for (const each of loose) flees(each, broke, 'Bolt')
	const reached = flees(first, broke)
	// a second of the world drawn out, as it takes the first of them
	const [slow, long, rate] = [reached - 0.25, 1.9, 0.32]
	const past = slow + long + 0.4
	// (the street, the mill and the view from above are each of the moment it gets there: the world goes back a little at each cut. Behind
	// the black it is level with the film again)
	const street = past + 2.3
	// (between the street and the mill, where there still is somebody)
	const sees = left ? 2.4 : 0
	const [stand, turning, gulls] = [street + sees, street + sees + 3.6, street + sees + 9]
	// (it begins to rise while he is still being asked, hardly to be heard, and its one blow falls as the water is in the street)
	const rises = Math.max(0, street - WAVE_FALLS)
	music(film, rises, 'causeway-wave', { crossfade: 4, volume: 0.4 })
	film.set(broke - 3.4, () => film.cut.audio.musicVolume(1, 3))
	const black = gulls
	const back = (from: number, until: number, world: number): [number, number][] => [
		[from + 0.001, world],
		[until, world + until - from]
	]
	film.sync(
		[slow, slow],
		[slow + long, slow + long * rate],
		[past, slow + long * rate + 0.4],
		...back(past, street, broke + comesTo(at(109, 121)) - 0.6),
		...(left ? back(street, stand, broke + comesTo(DOORSTEP) - 2.9) : []),
		...back(stand, turning, broke + comesTo(mill.place(0)) - 0.5),
		...back(turning, gulls, broke + 6.4),
		[black + 0.5, black + 0.5]
	)
	const clock = (second: number) => film.world(second)
	flood(film, {
		...WATER,
		strikes: STRIKES,
		jet: { x: GATE.x, z: 159, width: 12, height: 7 },
		from: broke,
		until: black + 0.6,
		at: (second) => gone(clock(second) - broke),
		clock
	})

	// boards first, then both leaves thrown like doors in a wind, and the sea behind them, higher than whoever is below
	film.shot(
		broke - 0.6,
		broke + 1.8,
		{ x: GATE.x - 0.5, z: GATE.z - 3, h: 3.6, distance: 21, yaw: 20, pitch: -4, lens: 44 },
		{ to: { distance: 23.5 }, of: [], handheld: 0.4 }
	)
	film.shot(
		broke + 1.8,
		broke + 3.3,
		{ on: first, h: 2.55, distance: 5, yaw: 164, pitch: -1, lens: 28 },
		{ of: [first], keep: near, to: { distance: 4.2 }, aperture: 2 }
	)
	// from low before it: it comes over the ricks, and whoever still can runs past
	film.shot(
		broke + 3.3,
		broke + 5.3,
		{ x: 119.2, z: 141, h: 2.6, distance: 14, yaw: 4, pitch: -2, lens: 46 },
		{ to: { distance: 15.6 }, of: [], handheld: 0.45 }
	)
	sound(film, past + 0.1, 'sea-stands-up', at(109, 121), 0.8)
	sound(film, stand + 0.4, 'sea-stands-up', mill.place(0), 0.8)
	for (const [second, much] of [
		[broke, 0.5],
		[broke + 3.4, 0.25],
		[slow + 0.25 / rate, 0.45],
		[past + 0.6, 0.35]
	] as const)
		film.at(second, () => film.cut.shake(much))
	sound(film, broke, 'wall-blown', GATE, 1)
	sound(film, broke + 1.4, 'sea-stands-up', GATE, 1)
	sound(film, broke + 4.2, 'stampede', at(108, 126), 1)
	// from the side, beside the first of them, as long as there is a first of them
	film.shot(broke + 5.3, past, { on: first, h: 2.4, distance: 13, yaw: 292, pitch: 3, lens: 38 }, { of: [first], handheld: 0.25 })
	sound(film, slow + 0.25 / rate, 'sea-stands-up', first.place(reached), 1)
	// into Saltmarsh, between the houses and over them
	film.shot(past, street, { x: 107, z: 114, h: 3, distance: 25, yaw: 0, pitch: 9, lens: 44 }, { to: { distance: 27 }, of: [], handheld: 0.35 })
	sound(film, past + 0.5, 'wall-blown', at(109, 121), 0.8)
	// the mill of Low Haven stands in it for a moment
	mill.play(broke + comesTo(mill.place(0)) - 0.5, 'fall')
	sound(film, stand + 2.2, 'stone-breaks', mill.place(0), 0.9)
	film.at(stand + 2.2, () => film.cut.shake(0.3))
	if (left) {
		// they have come out to see what the noise is. One sees them see it, and no more than that
		const [wife, man] = left
		for (const each of left) each.play(0, 'Idle_A', { loop: true })
		wife.face(0, GATE, 0).play(film.world(street + 1), 'Startled')
		man.face(0, GATE, 0).play(film.world(street + 0.5), 'Free_LookAway', { then: 'Free_Idle' })
		film.shot(
			street,
			stand,
			{ x: DOORSTEP.x + 0.2, z: DOORSTEP.z, h: 1.35, distance: 2.9, yaw: 126, pitch: -2, lens: 34 },
			{ to: { distance: 3.2 }, of: left, handheld: 0.1, aperture: 2.2 }
		)
		dress(film, { from: street, until: stand, key: '#ffcb94', much: 0.8, air: 'spray' })
		film.grade(street, { exposure: 1.2 }, 0.01)
		film.grade(stand, OUTSIDE, 0.01)
		sound(film, street + 0.1, 'bell', at(148.5, 117), 0.7)
	}
	film.shot(stand, turning, { ...mill.place(0), h: 4.6, distance: 30, yaw: 38, pitch: 7, lens: 36 }, { to: { distance: 27 }, of: [], handheld: 0.12 })
	film.grade(turning, { exposure: 2.3 }, 0.01)
	// and all of it, from where the gulls are. One hears it going away, and then one hears nothing
	film.shot(
		turning,
		black + 0.6,
		{ x: 112, z: 112, h: 0, distance: 88, yaw: 18, pitch: 27, lens: 40 },
		{ to: { distance: 98, pitch: 29 }, of: [], ease: 'steady' }
	)
	film.fade(black - 1.4, black, 0, 1)
	return black + 0.6
}

/** One runs from it, and it is faster. Gives the second it has them */
function flees(who: Actor, broke: number, clip = 'Running_A'): number {
	const from = who.place(0)
	const turns = Math.min(broke + 3.6 + who.seed * 1.3, broke + comesTo(from) - 0.7)
	who.walk(turns, [at(from.x + (chance(who.seed * 70) - 0.5) * 16, from.z - 46)], { speed: 6 + chance(who.seed * 33) * 1.8, clip })
	let taken = turns
	while (taken < broke + 16 && gone(taken - broke) < farTo(who.place(taken)) + 1) taken += 0.05
	if (taken >= broke + 16) return taken
	const falls = who.place(taken)
	who
		.halt(taken)
		.play(taken, 'Swept', { rate: 1.2 })
		.shift(taken + 1.6, at(falls.x + (who.seed - 0.5) * 6, falls.z - 15), 1.6, 'steady')
		.lift(taken + 0.8, 2.2, 0.8)
		.fade(taken + 1.7, 0, 0.5)
	return taken
}

/** One does not run. His horse goes up before it, and comes down, and goes up again */
function stays(who: Actor, broke: number): void {
	const taken = broke + comesTo(who.place(0)) - 0.15
	who.face(broke + 3.2, GATE, 0.4)
	for (let at = broke + 3.4; at < taken - 0.4; at += 1.9) who.play(at, 'Rear', { then: 'Idle_A' })
	who
		.play(taken, 'Swept', { rate: 1.2 })
		.lift(taken + 0.8, 2.2, 0.8)
		.fade(taken + 1.7, 0, 0.5)
}

/** One runs with the others, and his horse goes down under him at a second. Then it is there */
function stumbles(who: Actor, broke: number, down: number): void {
	const from = who.place(0)
	who.walk(broke + 3.5, [at(from.x - 1, from.z - 46)], { speed: 7, clip: 'Running_A' })
	who.halt(down).play(down, 'Death_A')
	const lies = who.place(down)
	who.shift(down + 0.5, at(lies.x, lies.z - 2.4), 0.5).fade(broke + comesTo(lies) + 0.6, 0, 0.4)
}

/** How deep it is where she pulls him out: over her knees, and he still lies above it (the clip has both on one floor) */
const KNEES = 0.5
/** The place near the drowned end of the high road where the water is so deep for her, and as deep for whoever she pulls out of it */
function kneeDeep(film: Film, other: (from: Vec2) => Vec2): Vec2 {
	const deep = ({ x, z }: Vec2) => LAKE - film.ground(x, z)
	const off = (place: Vec2) =>
		Math.abs(deep(place) - KNEES) + 0.6 * Math.abs(deep(other(place)) - KNEES) + 0.02 * Math.hypot(place.x - 188, place.z - 160)
	let best = at(188, 158)
	for (let x = 180; x <= 202; x += 0.5) for (let z = 144; z <= 166; z += 0.5) if (off(at(x, z)) < off(best)) best = at(x, z)
	return best
}

/** The nearest dry ground to a place, on the way up to the dyke's crown */
function dry(film: Film, { x, z }: Vec2, top: Vec2): Vec2 {
	for (let way = 0; way < 1; way += 0.05) {
		const here = at(x + (top.x - x) * way, z + (top.z - z) * way)
		if (film.ground(here.x, here.z) > LAKE + 0.15) return here
	}
	return top
}

/** A lake where the fields were */
async function evening(film: Film, cut: Cut, from: number, was: { orsen: Actor; harrow: Actor; all: Actor[] }, saved: boolean): Promise<void> {
	const { orsen, harrow, all } = was
	/** The end of the dyke's crown over the water, where the high road goes under */
	const stands = at(184.4, 167.4)
	// (in the game she is almost twice as tall as he is, and her hand would not reach his collar)
	const [hers, his] = evened('krakenbride', FARMERS[0])
	const pull = (from: Vec2) => beside('Pull_Out', { id: 'krakenbride', ...from, facing: towards(255), scale: hers }, { id: FARMERS[0], scale: his })
	const drowned = kneeDeep(film, (from) => pull(from))
	const pulled = pull(drowned)
	const [vaela, him, post, light, others, row, floats] = await Promise.all([
		somebody(film, 'krakenbride', drowned, 255, { bare: true, scale: hers }),
		somebody(film, FARMERS[0], at(pulled.x, pulled.z), (pulled.facing * 180) / Math.PI, { owner: ALLY, scale: his }),
		// (a lamp of the drowned road, which still burns; and one beside whoever speaks, never seen)
		lamp(film, at(drowned.x - 2.4, drowned.z + 1.6), 2.7, { model: 'lamp_post', intensity: 1.6, range: 8 }),
		lamp(film, at(drowned.x - 2.2, drowned.z - 0.6), 2, { intensity: 0.8, range: 5 }),
		Promise.all(
			[1, 2, 0].map((k, i) => somebody(film, FARMERS[k], dry(film, at(192.6 + i * 1.1, 163.4 - i * 1.4), stands), 230 + i * 20, { owner: ALLY }))
		),
		// (those she did not pull out in time, laid side by side on the crown, near him: as many as were not warned)
		Promise.all(
			Array.from({ length: saved ? 2 : 6 }, (_, i) =>
				somebody(film, FARMERS[(i * 2 + 1) % 3], at(181.6 - i * 1.15, 169.2 + (i % 2) * 0.15), 176 + chance(i) * 10, {
					owner: ALLY,
					...(i === 3 && { scale: 0.64 })
				})
			)
		),
		litter(film, [
			['dead_horse', 151.6, 119.2, 130],
			['dead_horse', 157, 125.4, 20],
			['banner_fallen_wind', 154, 121.6, 60],
			['dead_cow', 162.4, 124, 250]
		])
	])
	// (they lie in it to the flank, and go up and down with it, hardly)
	for (const each of floats) {
		const { x, z } = each.place(0)
		const high = LAKE - film.ground(x, z) - 0.55
		for (let time = from; time < from + 14; time += 2) each.lift(time, high + (chance(time + each.seed) - 0.5) * 0.14, time === from ? 0 : 2, 'soft')
	}
	for (const each of [...row, ...floats]) each.fade(0, 0, 0).fade(from, 1, 0)
	for (const each of row) each.play(0, 'Lie_Dead', { loop: true })
	for (const each of [post, light]) each.fade(0, 0, 0).fade(from, 1, 0)
	post.lift(from, -1.3, 0)
	for (const each of [vaela, him, ...others])
		each
			.fade(0, 0, 0)
			.fade(from, 1, 0)
			.play(0, 'Idle_A', { loop: true, from: each.seed * 5 })
	for (const each of all) each.fade(from, 0, 0)
	film.set(from, () => cut.env.apply(environments.causewayEvening, 0))
	// (the silt has sunk: what is left is dark and still, and has the sky in it)
	lake(film, { path: WAY, width: 196, surface: LAKE, color: [0.19, 0.225, 0.26], from, until: film.seconds + 1 })
	film.grade(from, { exposure: 1.5, contrast: 1.12, saturation: 0.8, vignette: 0.36 }, 0.01)
	const t = from + 0.6
	// (nothing at first but the water. Then somebody hums, in one of the houses that still stand)
	music(film, from, null, { crossfade: 2 })
	music(film, t + 6.4, 'causeway-after', { crossfade: 5, volume: 0.6 })
	film.fade(t, t + 2.4, 1, 0)
	// quiet: roofs, and what floats
	film.shot(
		from,
		t + 6.4,
		{ x: 132, z: 130, h: 4, distance: 62, yaw: 296, pitch: 9, lens: 40 },
		{ to: { distance: 56, yaw: 302 }, of: [], ease: 'steady' }
	)
	film.shot(t + 6.4, t + 11, { x: 150, z: 118, h: 4.8, distance: 24, yaw: 62, pitch: 8, lens: 34 }, { to: { distance: 21 }, of: [], ease: 'steady' })
	// one arm, and she has it
	const pulls = t + 10.5
	// (the clip has both on one floor, and the bank falls away under him)
	him.lift(from, film.ground(drowned.x, drowned.z) - film.ground(pulled.x, pulled.z), 0)
	const rests = { then: 'Free_Idle' }
	vaela.play(pulls, 'Pull_Out', rests)
	him.play(pulls, 'Pulled_Out', { then: 'Shiver' })
	for (const each of others) each.play(from, 'Shiver', { loop: true, from: each.seed * 5 })
	film.shot(
		t + 11,
		t + 15.8,
		{ x: drowned.x - 1, z: drowned.z + 0.2, h: 1.5, distance: 5.6, yaw: 12, pitch: 4, lens: 32 },
		{ to: { distance: 4.8, yaw: 18 }, of: [vaela], keep: [him, post], handheld: 0.06 }
	)
	// and who stands on the dyke
	orsen.stand(from, stands, towards(200)).lift(from, 0, 0).play(from, 'Free_Idle', { loop: true })
	harrow.stand(from, at(170, 168), towards(90)).lift(from, 0, 0)
	film.shot(
		t + 15.8,
		t + 19.6,
		{ ...stands, h: 2.4, distance: 15, yaw: 28, pitch: -2, lens: 34 },
		{ to: { distance: 13 }, of: [orsen], ease: 'steady' }
	)
	wades(film, vaela, t + 9, t + 60, LAKE)
	wades(film, him, t + 9, t + 24, LAKE)
	// (the light goes to whoever is asked, and to whoever answers)
	const asks = at(187.4, 165.2)
	const up = vaela.walk(t + 15.8, [at(189.6, 161.4), asks], { speed: 1.5 })
	him.lift(t + 16, 0, 2.5).walk(t + 16, [at(191.6, 161)], { speed: 1 })
	vaela.face(up + 0.2, stands, 0.3)
	orsen.face(up - 0.4, asks, 0.9)
	const [warned, run, counts] = talk(film, Math.max(up + 0.2, t + 19.8), [
		says(vaela, 'causeway.wheel.vaela.warned', { to: orsen, gesture: false }),
		says(orsen, 'causeway.wheel.orsen.run', { to: vaela, gesture: 'lookDown', after: 1 }),
		says(vaela, saved ? 'causeway.wheel.vaela.lived' : 'causeway.wheel.vaela.counting', { to: orsen, gesture: 'shakeHead', after: 1.1 })
	])
	faceOf(film, t + 19.6, warned[1] + 0.5, vaela, orsen)
	faceOf(film, warned[1] + 0.5, run[1] + 0.4, orsen, vaela, { aside: -20 })
	film.grade(warned[1] + 0.5, { exposure: 1.62 }, 0.01)
	const lit = (second: number, who: Vec2, toward: Vec2, high: number, turned: number) => {
		const way = Math.atan2(toward.x - who.x, toward.z - who.z) + turned
		light.stand(second, at(who.x + 2 * Math.sin(way), who.z + 2 * Math.cos(way))).lift(second, high, 0)
	}
	lit(t + 15.8, stands, asks, 2.9, -0.5)
	lit(t + 19.6, asks, stands, 2.4, 0.4)
	lit(warned[1] + 0.5, stands, asks, 2.9, -0.5)
	lit(run[1] + 0.4, asks, stands, 2.4, 0.4)
	lit(counts[1] + 0.3, stands, asks, 2.9, 0)
	film.grade(run[1] + 0.4, { exposure: 1.15 }, 0.01)
	film.grade(counts[0] + 0.5 * (counts[1] - counts[0]), { exposure: 2 }, 0.01)
	film.grade(counts[1] + 0.3, { exposure: 1.4 }, 0.01)
	const half = counts[0] + 0.5 * (counts[1] - counts[0])
	faceOf(film, run[1] + 0.4, half, vaela, orsen, { near: 'face' })
	// (whom she counts, or who lived)
	if (saved)
		film.shot(
			half,
			counts[1] + 0.3,
			{ on: others[1], eyes: -0.2, distance: 4.2, yaw: 40, pitch: 3, lens: 30 },
			{ of: others, to: { distance: 3.9 }, aperture: 2.4 }
		)
	else {
		light.stand(half, at(178.4, 167.4)).lift(half, 1.7, 0)
		film.shot(
			half,
			counts[1] + 0.3,
			{ x: 179.4, z: 169, h: 0.35, distance: 5, yaw: 292, pitch: 9, lens: 30 },
			{ of: [], to: { distance: 4.5 }, aperture: 2.2, focus: [-1.2, 0.8] }
		)
	}
	// she goes back down into it
	vaela.stand(counts[1] + 0.3, at(189.4, 161.8), towards(210)).walk(counts[1] + 0.3, [drowned, at(drowned.x - 4, drowned.z - 3)], { speed: 1.5 })
	const comes = harrow.walk(counts[1] - 4, [at(181.8, 167.8)], { speed: 2.2 })
	harrow.face(comes + 0.1, stands, 0.2)
	orsen.face(counts[1] + 2.6, at(181.8, 167.8), 0.8)
	film.shot(counts[1] + 0.3, counts[1] + 3.2, { x: 187, z: 161, h: 3, distance: 13, yaw: 14, pitch: 7, lens: 38 }, { of: [], to: { distance: 12 } })
	const [message, wood, now] = talk(film, Math.max(comes, counts[1] + 3.2), [
		says(harrow, 'causeway.wheel.harrow.message', { to: orsen, gesture: 'openHand' }),
		says(orsen, 'causeway.wheel.orsen.wood', { to: harrow, gesture: 'shakeHead', after: 0.6 }),
		says(harrow, 'causeway.wheel.harrow.now', { to: orsen, gesture: false, after: 0.8 })
	])
	film.shot(
		counts[1] + 3.2,
		message[0] + 2.4,
		{ x: 183.2, z: 167.6, h: orsen.eyesAt(0) - 0.6, distance: 6.6, yaw: 330, pitch: 2, lens: 32 },
		{ of: [orsen, harrow], to: { distance: 6 } }
	)
	faceOf(film, message[0] + 2.4, message[1] + 0.2, harrow, orsen)
	faceOf(film, message[1] + 0.2, wood[1] + 0.4, orsen, harrow, { near: 'face', aside: -20 })
	faceOf(film, wood[1] + 0.4, now[1] + 0.7, harrow, orsen, { near: 'face' })
	// what it was for: the city, all its lights lit; and what it cost, before it
	film.shot(
		now[1] + 0.7,
		now[1] + 7.4,
		{ x: 186, z: 168, h: 5, distance: 46, yaw: 58, pitch: 5, lens: 36 },
		{ to: { distance: 52, h: 6 }, of: [], ease: 'steady' }
	)
	film.fade(now[1] + 5, now[1] + 7.2, 0, 1)
	film.seconds = now[1] + 7.6
}
