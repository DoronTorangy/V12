/** What the films of "The Dead Get Up" share: who is in them, the cattle, and those who lie there and get up */
import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import { acting, evened, looks } from 'folk/view'
import { BRINE, DEAD, FORGE, MOTH } from '../../game/missions/stones/places'
import { environments } from '../../look/environments'
import { stonesLooks } from '../../look/stones'
import { at, type Folk, people, PLAYER, somebody, towards } from '../causeway/stage'
import { type Actor, chance, type Film, scattered } from '../kit'

export { at, backToPlay, faceOf, music, says, somebody, sound, staged, towards } from '../causeway/stage'

/** They are brothers, and one of them is drawn as a hero twice the other's size: in a film they are as large as brothers are, and Ilka with them */
export const [HIS_SIZE, KELLS_SIZE] = evened('stormshepherd', 'kell')
const [beside, ilkas] = evened('stormshepherd', 'skyquiver')
const ILKAS_SIZE = (HIS_SIZE * ilkas) / beside
/** Torrun, with empty hands where he talks */
export const torrunAt = (film: Film, place: Vec2, degrees: number, bare = false) =>
	somebody(film, 'stormshepherd', place, degrees, { bare, scale: HIS_SIZE })
export const ilkaAt = (film: Film, place: Vec2, degrees: number, bare = false) =>
	somebody(film, 'skyquiver', place, degrees, { bare, scale: ILKAS_SIZE })
export const kellOn = {
	foot: (film: Film, place: Vec2, degrees: number, bare = false) => somebody(film, 'kell', place, degrees, { bare, scale: KELLS_SIZE, name: 'kell' }),
	horse: (film: Film, place: Vec2, degrees: number) =>
		somebody(film, 'hornrider_kell', place, degrees, { model: looks.hornrider_kell.model!, name: 'kell' }),
	/** As he comes to the ford */
	dead: (film: Film, place: Vec2, degrees: number, bare = false) =>
		somebody(film, 'kell', place, degrees, { model: acting('kell', { armed: !bare, state: 'unburied' }), scale: KELLS_SIZE, name: 'kell' })
}

/** Who fights here, by whose they are */
const SIDES: Partial<Record<Folk, number>> = {
	shoalguard: BRINE,
	barbcaster: BRINE,
	reefpiker: BRINE,
	shardrunner: FORGE,
	slagbarrel: FORGE,
	gloomstitch: MOTH,
	duskneedle: MOTH
}
/** So many of one kind on foot, with the clips for films */
export const soldiers = (film: Film, who: Folk, places: readonly Vec2[], degrees: number, bare = false): Promise<Actor[]> =>
	people(film, who, places, degrees, { owner: SIDES[who] ?? PLAYER, bare })
/** An army on the move, seen from far: no clips but its own */
export const army = (film: Film, who: Folk, places: readonly Vec2[], degrees: number): Promise<Actor[]> =>
	film.crowd(looks[who].model!, places, { facing: towards(degrees), owner: SIDES[who] ?? PLAYER, type: who })
export const riders = (film: Film, places: readonly Vec2[], degrees: number): Promise<Actor[]> =>
	people(film, 'hornrider', places, degrees, { model: looks.hornrider.model! })

/** Thin cattle, each a little larger or smaller than the last */
export const cattle = (film: Film, places: readonly Vec2[], degrees: number): Promise<Actor[]> =>
	Promise.all(
		places.map((place, i) =>
			film.actor(stonesLooks.herdcow.looks![i % 3 === 1 ? 'grey' : 'dun'], {
				at: place,
				facing: towards(degrees + (chance(i * 5 + 1) - 0.5) * 50),
				owner: PLAYER,
				scale: 0.9 + chance(i * 3) * 0.2,
				type: 'herdcow',
				look: stonesLooks.herdcow
			})
		)
	)

/** Somebody who lies dead as the film begins, as what they will be once they get up */
export async function fallen(film: Film, who: Folk, place: Vec2, degrees: number, owner = DEAD): Promise<Actor> {
	const one = await film.actor(acting(who, { state: 'unburied' }), { at: place, facing: towards(degrees), owner, type: who })
	return one.play(-20, 'Death_A')
}
const RISES = ['Rise_Dead_1', 'Rise_Dead_2', 'Rise_Dead_3'] as const
export type Way = 0 | 1 | 2
/** They get up, in the wrong order, and stand as something stands that is hung up. Gives the second they are on their feet */
export function getsUp(who: Actor, when: number, way: Way = 0): number {
	who.play(when, RISES[way], { then: 'Idle_Dead' })
	return when + [3.86, 4.54, 4.03][way]
}
/** They walk on, as the dead do */
export const goesOn = (who: Actor, when: number, to: Vec2, runs = false): number =>
	who.walk(when, [to], {
		clip: runs ? 'Running_Dead' : who.seed < 0.5 ? 'Walking_Dead' : 'Walking_Dead_2',
		speed: runs ? 3.4 + who.seed : 0.7 + who.seed * 0.3,
		then: 'Idle_Dead'
	})

/** Places in rows with some disorder in them: who marches does so in ranks */
export const ranks = (middle: Vec2, across: number, deep: number, degrees: number, step = 1.9): Vec2[] => {
	const [sin, cos] = [Math.sin(towards(degrees)), Math.cos(towards(degrees))]
	const off = (k: number) => (chance(k) - 0.5) * 0.4
	return Array.from({ length: across * deep }, (_, i) => {
		const [side, back] = [((i % across) - (across - 1) / 2 + off(i * 3)) * step, (Math.floor(i / across) + off(i * 7)) * step]
		return at(middle.x + cos * side - sin * back, middle.z - sin * side - cos * back)
	})
}
export { scattered }

// ---- the hours of these films

const { stones, stonesDead } = environments
/** Before sunrise: the land is blue and black, a red slit where the sun will be (north-east, where the armies come from), and faces have the camp's fires alone */
export const FIRST_LIGHT: Partial<MapEnvironment> = {
	...stones,
	sky: [0.16, 0.19, 0.28],
	light: { ambient: 0.85, ambientColor: [0.48, 0.58, 0.9], ground: [0.24, 0.24, 0.3], sun: 0.9, sunColor: [1, 0.6, 0.42], sunAround: 128, sunUp: 9 },
	fog: { color: [0.24, 0.25, 0.32], start: 14, end: 170 },
	mist: { ground: { base: 3.8, top: 6.2, density: 0.06, color: [0.36, 0.37, 0.46] } },
	horizon: {
		...stones.horizon,
		sky: { high: [0.09, 0.13, 0.22], low: [0.36, 0.33, 0.38], glow: [1, 0.5, 0.28] },
		clouds: { cover: 0.8, lit: [0.36, 0.31, 0.36], shade: [0.1, 0.12, 0.18] }
	}
}
/** And the sun over the edge of it: everything between has a long shadow and a burning outline */
export const SUNRISE: Partial<MapEnvironment> = {
	...FIRST_LIGHT,
	sky: [0.34, 0.32, 0.36],
	light: { ambient: 0.8, ambientColor: [0.55, 0.58, 0.82], ground: [0.32, 0.28, 0.28], sun: 3, sunColor: [1, 0.66, 0.38], sunAround: 128, sunUp: 10 },
	fog: { color: [0.52, 0.4, 0.36], start: 40, end: 260 },
	mist: { ground: { base: 3.8, top: 5.4, density: 0.035, color: [0.66, 0.5, 0.42] } },
	horizon: {
		...stones.horizon,
		sky: { high: [0.2, 0.25, 0.36], low: [0.78, 0.5, 0.36], glow: [1.3, 0.8, 0.42] },
		clouds: { cover: 0.76, lit: [0.86, 0.56, 0.4], shade: [0.2, 0.2, 0.27] }
	}
}
/** Midday in the thick of it: the sun is a stain in the smoke, before the lens, and what fights is dark against it */
export const IN_THE_SMOKE: Partial<MapEnvironment> = {
	...stones,
	sky: [0.4, 0.36, 0.32],
	light: {
		ambient: 0.95,
		ambientColor: [0.64, 0.64, 0.76],
		ground: [0.32, 0.29, 0.27],
		sun: 2.6,
		sunColor: [1, 0.78, 0.54],
		sunAround: 160,
		sunUp: 32
	},
	fog: { color: [0.4, 0.35, 0.3], start: 7, end: 74 },
	horizon: {
		...stones.horizon,
		sky: { high: [0.3, 0.3, 0.32], low: [0.48, 0.41, 0.34], glow: [0.95, 0.72, 0.46] },
		clouds: { cover: 1, lit: [0.56, 0.48, 0.4], shade: [0.2, 0.19, 0.19] }
	}
}
/** What is left of a day the sun has gone out of: no wind, no shadow, and the fog comes near */
export const NO_LIGHT: Partial<MapEnvironment> = {
	...stonesDead,
	sky: [0.17, 0.18, 0.21],
	light: { ...stonesDead.light, ambient: 1.05, ambientColor: [0.5, 0.57, 0.76], sun: 1.5, sunColor: [0.72, 0.8, 0.95], sunAround: 150, sunUp: 26 },
	fog: { color: [0.2, 0.215, 0.25], start: 9, end: 92 },
	horizon: {
		...stonesDead.horizon,
		sky: { high: [0.1, 0.11, 0.14], low: [0.24, 0.25, 0.29], glow: [0.4, 0.42, 0.47] },
		clouds: { cover: 1.05, lit: [0.27, 0.28, 0.32], shade: [0.07, 0.075, 0.1] }
	}
}

// ---- what goes with bodies

/** Their breath in the cold: a small cloud before each face every few seconds, `high` over the ground where a beast's mouth is */
export function breath(film: Film, who: readonly Actor[], from: number, until: number, high?: number, ahead = 0.3): void {
	for (const one of who)
		for (let time = from + one.seed * 2.4; time < until; time += 2.3 + one.seed)
			film.at(time, () => {
				const world = film.world(time)
				if (!one.seen(world) || one.down(world)) return
				const [{ x, z }, facing] = [one.place(world), one.facing(world)]
				film.fx('duel-breath', {
					at: { x: x + Math.sin(facing) * ahead, z: z + Math.cos(facing) * ahead },
					offset: [0, (high ?? one.eyesAt(world) - 0.14) + one.high(world), 0],
					rotation: facing,
					params: { much: high ? 1.7 : 1.2 }
				})
			})
}

/** Dust behind each of them, for as long as they go */
export function dustBehind(film: Film, who: readonly Actor[], from: number, until: number, params: Record<string, unknown> = {}): void {
	film.during(from, until, () => {
		const trails = who.map((one) => film.fx('dust-trail', { on: one.prop.id, params: { size: 1.1, rate: 9, color: '#8c7a62', ...params } }))
		return () => trails.forEach((trail) => trail?.stop())
	})
}

/** Something that burns, smokes or hangs at a place between two seconds */
export function stays(film: Film, from: number, until: number, effect: string, place: Vec2, params: Record<string, unknown> = {}, scale = 1): void {
	film.during(from, until, () => {
		const there = film.fx(effect, { at: place, params, scale })
		return () => there?.stop()
	})
}

/** Something of the land's that only this film has: what lies about, what somebody died beside */
export const lies = (film: Film, model: string, place: Vec2, degrees = 0, scale = 1): Promise<Actor | undefined> =>
	film.thing({ src: `${model.includes('/') ? model : `harrowfell/${model}`}.glb`, scale, fileColours: true }, { at: place, facing: towards(degrees) })

/** The kit has the eyes of who holds somebody as high as if they stood: here they are where they are, for the lens and for the lamps */
export const lowEyes = (who: Actor, high: number): Actor => Object.assign(who, { eyesAt: () => high })
