/**
 * Who and what is in the opening, and where: the ring, the four courts' quarters, the twelve who have names, the troops behind them, and
 * the things. What is still a stand-in for something on its way is said here and nowhere else (`MOVES`, `THINGS`)
 */
import type { ModelDef } from '@v12-engine/client'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { looks } from 'folk/view'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../ids'
import { type Actor, chance, type Film } from '../kit'

/** The middle of the ring, where the Meetstone stands (the map's point `ring`) */
export const RING: Vec2 = { x: 100, z: 100 }

/** Where the Meetstone stands (the map's object), and where its heart hangs once it is out: so far before the stone, so high */
export const STONE: Vec2 = { x: 100.5, z: 100.5 }
export const HEART = { x: 100.5, z: 98.75, h: 2.05 }

/** A place so far from the ring, so many degrees round from north by east: the kiln mountains lie at 45, the grass at 135, the coast at 225, the moth wood at 315 */
export const out = (degrees: number, far: number, from: Vec2 = RING): Vec2 => ({
	x: from.x + Math.sin((degrees * Math.PI) / 180) * far,
	z: from.z + Math.cos((degrees * Math.PI) / 180) * far
})

/** The heading (radians) of somebody at `from` who looks at `to` */
export const toward = (from: Vec2, to: Vec2) => Math.atan2(to.x - from.x, to.z - from.z)

type Folk = keyof typeof looks
const model = (type: Folk): ModelDef => {
	const made = looks[type].model as ModelDef
	// (the moves made for the film are laid on who they were made for: `art/film.py`)
	return FILMED.includes(type) ? { ...made, clipsFile: `folk/film_${type}.glb` } : made
}
/** Who has a file of the film's own moves */
const FILMED: readonly Folk[] = ['cinderhart', 'tidesworn', 'duskregent']
/** How high the eyes of the named are over the ground, in metres (measured on their rigs); the troops' are four fifths of their height */
const EYES: Partial<Record<Folk, number>> = {
	tidesworn: 2.63,
	whalebane: 2.98,
	cinderhart: 2.68,
	glazemother: 2.88,
	fusewick: 2.23,
	stormshepherd: 2.8,
	skyquiver: 2.86,
	herdfather: 2.63,
	duskregent: 3.03,
	silkreaver: 2.63,
	palewing: 2.78
}
const eyesOf = (type: Folk, scale = 1) => EYES[type] ?? ((looks[type].height ?? 2.2) - 0.35) * 0.8 * scale

/** How high over the ground somebody's eyes are, and their breast */
export const eyes = (who: Actor) => who.eyes
export const breast = (who: Actor) => who.eyes * 0.78

/**
 * The moves the film asks of its people, each by the clips that can play it, best first: a clip made for the film (`Film_…`, in
 * `folk/film_<who>.glb`, not made yet where the list goes on) and then what stands in for it from the game's own
 */
export const MOVES = {
	/** Ashka holds out an open hand */
	ask: ['Film_Ask', 'Idle_A'],
	/** Ashka turns her palm up to the snowflake and looks at it */
	palm: ['Film_Palm', 'Idle_A'],
	/** Ashka reaches up for the heart, and takes it */
	take: ['Film_Take', 'Idle_A'],
	/** Orsen looks down, and shakes his head a little */
	refuse: ['Film_Refuse', 'Idle_A'],
	/** The maul held across the body against a blow, that lands three tenths of a second in */
	guard: ['Film_Guard', 'Hit_A'],
	/** Orsen goes down on a knee, and looks up */
	down: ['Film_Down', 'Death_A'],
	/** Malcor claps, slowly: the hands meet a second into it, every two */
	clap: ['Film_Clap', 'Cheer']
} as const

/** The things of the film that others make, by the names they will have: nothing is drawn of one that is not there yet */
export const THINGS = {
	/** The Meetstone (its clip `Break` ends as the broken one lies), the broken one, and the heart as it is carried */
	stone: 'meetstone',
	brokenStone: 'meetstone_broken',
	heart: { src: 'folk/heartstone.glb' } as ModelDef,
	lance: { src: 'folk/lance_shot.glb', scale: 2.4 } as ModelDef,
	/** The sea standing up: scenery's breaker, a wall of water 40 long whose hollow face looks where it is turned to, at three moments of it that stand in one place */
	wave: ['rise', 'curl', 'fall'].map((moment) => ({ src: `harrowfell/breaker_${moment}.glb`, scale: 1 }) as ModelDef)
}

/** How many breakers side by side make the wall of water: each 40 long, their ends under one another */
const WAVES = 3

interface Court {
	/** Degrees round the ring its quarter lies at, and the map's road it comes in by */
	lies: number
	road: string
	owner: number
	/** Its named three: the first leads, and stands a step before the others */
	named: readonly Folk[]
	troops: readonly (readonly [Folk, number])[]
	/** The film's second its people set out for the ring, and the second they are first there to be seen (a cut, with the camera elsewhere) */
	leaves: number
	appears: number
}

const COURTS = {
	salt: {
		lies: 225,
		road: 'saltroad',
		owner: PLAYER,
		named: ['tidesworn', 'whalebane'],
		troops: [
			['shoalguard', 5],
			['reefpiker', 3],
			['barbcaster', 3],
			['pearlseer', 1]
		],
		leaves: 27,
		appears: 27
	},
	kiln: {
		lies: 45,
		road: 'kilnroad',
		owner: ENEMY,
		named: ['cinderhart', 'glazemother', 'fusewick'],
		troops: [
			['shardrunner', 5],
			['slagbarrel', 3],
			['embermaw', 2],
			['emberwright', 2]
		],
		leaves: 33,
		appears: 33
	},
	wind: {
		lies: 135,
		road: 'grassroad',
		owner: ALLY,
		named: ['stormshepherd', 'skyquiver', 'herdfather'],
		troops: [
			['gustcleaver', 5],
			['kitelancer', 3],
			['hawkflint', 2],
			['drumcaller', 2]
		],
		leaves: 38,
		appears: 36.5
	},
	moth: {
		lies: 315,
		road: 'mothroad',
		owner: RIVAL,
		named: ['duskregent', 'silkreaver', 'palewing'],
		troops: [
			['gloomstitch', 5],
			['duskneedle', 3],
			['veildancer', 2],
			['lampkeeper', 2]
		],
		leaves: 42,
		appears: 40
	}
} satisfies Record<string, Court>

export type CourtName = keyof typeof COURTS

/** How far up its road a court waits, in metres along it, and how fast its named walk in: the troops, shorter in the leg, a little slower */
const WAY_IN = 27
const PACE = 1.8
const TROOPS_PACE = 1.5

/** A court's road as it is walked in: from so far up it down to the ring, kept so far to a side of its middle (metres, to the walker's right) */
function wayIn(road: readonly Vec2[], from: number, aside: number): Vec2[] {
	const way: Vec2[] = []
	let gone = 0
	for (let i = 0; i + 1 < road.length && gone < from; i++) {
		const [a, b] = [road[i], road[i + 1]]
		const long = Math.hypot(b.x - a.x, b.z - a.z)
		// (the road is said from the ring outward: to somebody walking in, its right is the other side)
		way.push({ x: a.x + ((b.z - a.z) / long) * aside, z: a.z - ((b.x - a.x) / long) * aside })
		gone += long
	}
	return way.reverse()
}

/** Where the named stand, the first on the road's mouth and the others at its sides, and the troops behind them in a loose arc: nobody in a row */
function quarter(court: Court): { named: Vec2[]; troops: Vec2[] } {
	const named = court.named.map((_, i) => out(court.lies + [0, -11, 11][i], i === 0 ? 12.3 : 14.6))
	const count = court.troops.reduce((sum, [, many]) => sum + many, 0)
	const troops = Array.from({ length: count }, (_, i) => {
		const rank = i % 3
		const along = (Math.floor(i / 3) + chance(i * 5 + court.lies) * 0.7) / Math.ceil(count / 3)
		return out(court.lies - 34 + along * 68, 18 + rank * 2.6 + chance(i * 11 + court.lies) * 1.5)
	})
	return { named, troops }
}

/** Everybody in the film, once their models are loaded */
export interface Cast {
	orsen: Actor
	harrow: Actor
	ashka: Actor
	oma: Actor
	fusewick: Actor
	torrun: Actor
	ilka: Actor
	bram: Actor
	malcor: Actor
	/** Him again for the last picture: his staff put down, his hands free */
	malcorAlone: Actor
	vesh: Actor
	sylie: Actor
	/** The troops of each court, where they stand once they have come in */
	troops: Record<CourtName, { actor: Actor; stands: Vec2 }[]>
	lance?: Actor
	stone?: Actor
	brokenStone?: Actor
	heart?: Actor
	/** The breakers side by side, each as it rises, curls and falls */
	waves: Actor[][]
	/** Those who stand on the shore when the sea comes */
	shoreFolk: Actor[]
	/** The herd that runs out of the burning grass */
	fireHerd: Actor[]
	/** Everybody but the two who never fall */
	everyone: Actor[]
}

/** Places everybody where they set out from, and walks each court in to its quarter of the ring */
export async function gather(film: Film, land: GameMap): Promise<Cast> {
	const courts = await Promise.all(
		(Object.entries(COURTS) as [CourtName, Court][]).map(async ([name, court]) => {
			const stands = quarter(court)
			// (they come in along their own bearing, each from as far out as they will stand)
			const road = (land.paths ?? []).find((path) => path.name === court.road)?.points ?? [out(court.lies, 9), out(court.lies, 60)]
			// each comes down the road a little to a side of it, and is there `late` seconds after the first of them
			const comesIn = (actor: Actor, place: Vec2, aside: number, late: number, speed: number) => {
				// (down the road as far as where they will stand, not past it and back)
				const far = Math.hypot(place.x - RING.x, place.z - RING.z)
				const way = [...wayIn(road, WAY_IN, aside).filter((point) => Math.hypot(point.x - RING.x, point.z - RING.z) > far + 0.5), place]
				const long = way.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - way[i].x, point.z - way[i].z), 0)
				actor.stand(-1e6, way[0], toward(way[0], way[1])).fade(-1e6, 0).fade(court.appears, 1, 0)
				const there = actor.walk(court.leaves + WAY_IN / PACE + late - long / speed, way.slice(1), { speed })
				actor.face(there + 0.6, RING, 0.6)
			}
			const named = await Promise.all(court.named.map((type) => film.actor(model(type), { at: road[0], owner: court.owner, eyes: eyesOf(type) })))
			named.forEach((actor, i) => comesIn(actor, stands.named[i], [0, -1.7, 1.7][i], i === 0 ? 0 : 1, PACE))
			const types = court.troops.flatMap(([type, many]) => Array.from({ length: many }, () => type))
			const troops = await Promise.all(
				types.map(async (type, i) => {
					const place = stands.troops[(i * 5) % types.length]
					const scale = 0.96 + chance(i * 13) * 0.08
					const actor = await film.actor(model(type), { at: road[0], owner: court.owner, scale, eyes: eyesOf(type, scale) })
					comesIn(actor, place, (chance(i * 7 + court.lies) - 0.5) * 5, 2.5 + (i / types.length) * 3.5 + chance(i * 3 + court.lies), TROOPS_PACE)
					return { actor, stands: place }
				})
			)
			return { name, named, troops }
		})
	)
	const [lance, stone, brokenStone, heart, waves] = await Promise.all([
		film.thing(THINGS.lance, { at: RING }),
		film.thing(THINGS.stone, { at: STONE }),
		film.thing(THINGS.brokenStone, { at: STONE }),
		film.thing(THINGS.heart, { at: HEART }),
		Promise.all(
			Array.from({ length: WAVES * THINGS.wave.length }, (_, i) => i).map((i) =>
				film.thing(THINGS.wave[i % THINGS.wave.length], { at: out(250, 68 + i), facing: Math.PI / 2, owner: PLAYER })
			)
		)
	])
	const shoreFolk = await film.crowd(
		model('netmender'),
		[0, 1, 2, 3, 4].map((i) => out(250, 40 + i)),
		{ owner: PLAYER }
	)
	const fireHerd = await film.crowd(
		model('thunderram'),
		[0, 1, 2, 3, 4, 5].map((i) => out(135, 60 + i * 2)),
		{ owner: ALLY, scale: 0.8 }
	)
	for (const hidden of [lance, brokenStone, heart, ...waves, ...shoreFolk, ...fireHerd]) hidden?.fade(-1e6, 0)
	const by = Object.fromEntries(courts.map((court) => [court.name, court])) as Record<CourtName, (typeof courts)[number]>
	const [orsen, harrow] = by.salt.named
	const [ashka, oma, fusewick] = by.kiln.named
	const [torrun, ilka, bram] = by.wind.named
	const [malcor, vesh, sylie] = by.moth.named
	const malcorAlone = await film.actor({ ...model('duskregent'), hold: [] }, { at: RING, owner: RIVAL, eyes: eyesOf('duskregent') })
	malcorAlone.fade(-1e6, 0)
	const troops = Object.fromEntries(courts.map((court) => [court.name, court.troops])) as Cast['troops']
	const everyone = [
		orsen,
		harrow,
		oma,
		fusewick,
		torrun,
		ilka,
		bram,
		vesh,
		sylie,
		...courts.flatMap((court) => court.troops.map((each) => each.actor))
	]
	return {
		orsen,
		harrow,
		ashka,
		oma,
		fusewick,
		torrun,
		ilka,
		bram,
		malcor,
		malcorAlone,
		vesh,
		sylie,
		troops,
		lance,
		stone,
		brokenStone,
		heart,
		waves: Array.from({ length: WAVES }, (_, i) => waves.slice(i * THINGS.wave.length, (i + 1) * THINGS.wave.length).filter((wave) => !!wave)),
		shoreFolk,
		fireHerd,
		everyone
	}
}
