/** What the films of "The Endless War" share: who is in them, and the map's things that a film has to move itself */
import type { Cinematic, Cut, ModelDef, SightThing } from '@v12-engine/client'
import type { MapDoodad, MapEnvironment, Vec2 } from '@v12-engine/engine'
import { acting, actingClips, actingStrides, beside, looks, townLooks } from 'folk/view'
import type { Speaker } from '../../cast'
import { ALLY, PLAYER } from '../../ids'
import { environments } from '../../look/environments'
import { calm, tempest } from '../../look/horizon/tempest'
import { maps } from '../../maps'
import type { Word } from '../../words/en'
import { type Actor, chance, type Film, type LineHow, makeFilm, type ShotLook } from '../kit'

export const at = (x: number, z: number): Vec2 => ({ x, z })
/** A heading, from degrees: 0 looks up the map (north, to the sea), 90 to the east */
export const towards = (degrees: number) => (degrees * Math.PI) / 180

/** How the game's own camera looks: every film that goes on into play ends there */
const PLAYED = { distance: 30, yaw: 0, pitch: 54, lens: 34 }

/** A film whose stand-ins take the places of everybody's units near a spot, for as long as it plays (also when it is skipped) */
export const staged =
	(seconds: number, near: Vec2 & { radius: number }, make: (film: Film, cut: Cut, params?: Record<string, unknown>) => Promise<void>): Cinematic =>
	async (cut, params) => {
		const away = cut.state
			.entities()
			.filter((one) => Math.hypot(one.x - near.x, one.z - near.z) < near.radius)
			.map(({ id }) => id)
		const hide = (hidden: boolean) => away.forEach((id) => cut.stage.hide(id, hidden))
		hide(true)
		try {
			const film = makeFilm(cut, { seconds, from: Number(params?.t ?? 0) })
			film.set(0, () => cut.env.apply({ seeThrough: { on: false } }, 0))
			await make(film, cut, params)
			await film.play()
		} finally {
			hide(false)
		}
	}

export type Folk = keyof typeof looks
export type Town = keyof typeof townLooks
/** With the blade and without the shield, which would be before his face */
const BLADE_ALONE = { ...acting('shoalguard'), hold: looks.shoalguard.model!.hold!.filter((each) => each.at === 'handslot.r') }
type Hands = { owner?: number; bare?: boolean; model?: ModelDef; name?: Speaker; scale?: number }
/** Somebody of the folk or the towns, with the clips for films. `bare`: with empty hands */
export const somebody = (
	film: Film,
	who: Folk | Town,
	place: Vec2,
	degrees: number,
	{ owner = PLAYER, bare, model, name, scale }: Hands = {}
): Promise<Actor> =>
	film.actor(model ?? acting(who as Folk, { armed: !bare }), {
		at: place,
		facing: towards(degrees),
		owner,
		type: name ?? who,
		...(scale && { scale })
	})
export const wardenAt = (film: Film, place: Vec2, degrees: number) =>
	somebody(film, 'shoalguard', place, degrees, { model: BLADE_ALONE, name: 'warden' })
export const orsenAt = (film: Film, place: Vec2, degrees: number, bare = false) => somebody(film, 'tidesworn', place, degrees, { bare })
export const harrowAt = (film: Film, place: Vec2, degrees: number, bare = false) => somebody(film, 'whalebane', place, degrees, { bare })
export const vaelaAt = (film: Film, place: Vec2, degrees: number, bare = false) => somebody(film, 'krakenbride', place, degrees, { bare })
export const people = (film: Film, who: Folk | Town, places: readonly Vec2[], degrees: number, how: Hands = {}): Promise<Actor[]> =>
	Promise.all(places.map((place) => somebody(film, who, place, degrees, how)))
/** Windhollow on its horses. They have their own clips for the wave (`Shy`, `Rear`, `Swept`), and none of acting */
export const ridersAt = (film: Film, places: readonly Vec2[], degrees: number, who: Folk | Town = 'hornrider'): Promise<Actor[]> =>
	people(film, who, places, degrees, { owner: 3, model: (looks[who as Folk] ?? townLooks[who as Town]).model! })
export const FARMERS = ['salt_villager_1', 'salt_villager_2', 'salt_villager_3'] as const satisfies readonly Town[]
export { ALLY, PLAYER }

/** Rings on the water round somebody who stands in it, and drops at each step, between two seconds of the film */
export function wades(film: Film, who: Actor, from: number, until: number, surface: number): void {
	const wet = (time: number) => {
		const { x, z } = who.place(film.world(time))
		const deep = surface - film.ground(x, z)
		return deep > 0.15 && deep < who.tall ? { x, y: surface + 0.05, z } : undefined
	}
	const color = '#8c98a6'
	for (let time = from; time < until; time += 0.45) {
		film.during(time, time + 0.45, () => {
			const here = wet(time)
			const before = wet(time - 0.3)
			if (!here) return
			const steps = before && Math.hypot(here.x - before.x, here.z - before.z) > 0.1
			if (steps) film.fx('splash', { at: here, params: { size: 0.5, color } })
			const rings = film.fx('ripple', { at: here, params: { size: 1.6, rate: 2, color } })
			return () => rings?.stop()
		})
	}
}

/** A line of the chapter's words, for `talk` and `line` */
export const says = (who: Actor | Speaker, key: Word, how?: LineHow) => [who, { key }, how] as const

/** Things of the map by their names, for `film.without`, and where each stands */
export async function mapThings(...names: readonly string[]): Promise<{ things: SightThing[]; of(name: string): MapDoodad }> {
	const { doodads } = await maps.causeway()
	const found = doodads.filter((each) => each.name && names.includes(each.name))
	return {
		things: found.map(({ id }) => ({ kind: 'doodad' as const, id })),
		of: (name) => {
			const one = found.find((each) => each.name === name)
			if (!one) throw new Error(`causeway: the map has no "${name}"`)
			return one
		}
	}
}
/** A thing of the scenery as somebody of the film, to be moved and broken by it: where the map has its own, as high as that stands */
export async function thing(film: Film, model: string, like: MapDoodad): Promise<Actor> {
	const one = await film.actor(
		{ src: `harrowfell/${model}.glb`, scale: Array.isArray(like.scale) ? like.scale[0] : (like.scale ?? 1), fileColours: true },
		{ at: at(like.x, like.z), facing: like.yaw ?? 0, eyes: 0 }
	)
	return one.lift(0, like.y ?? 0, 0)
}

/**
 * A lamp of the film's own, so high over the ground: a post one sees (`model`), or only its light, just out of the picture beside somebody's face.
 * `stand` takes it to the next one
 */
export async function lamp(
	film: Film,
	place: Vec2,
	high: number,
	{ model, intensity = 1.1, range = 6 }: { model?: string; intensity?: number; range?: number } = {}
): Promise<Actor> {
	const scale = model ? 1 : 0.01
	const one = await film.actor(
		{
			src: `harrowfell/${model ?? 'lantern'}.glb`,
			scale,
			fileColours: true,
			lights: [{ offset: [0, model ? high : 0, 0], color: [1, 0.7, 0.4], intensity, range, flicker: 0.12, when: 'always' }]
		},
		{ at: place, facing: 0, eyes: 0 }
	)
	return model ? one : one.lift(-1e6, high, 0)
}

/** The camp's fires burnt down to so much of their light, for as long as the film plays: who sits by one is not lit like a stove */
export async function lowFires(film: Film, share: number): Promise<void> {
	const { environment } = await maps.causeway()
	const fires = environment?.fx?.filter((each) => each.fx === 'campfire') ?? []
	const byFire = ({ x, z }: Vec2) => fires.some((fire) => Math.hypot(fire.x - x, fire.z - z) < 0.5)
	const fx = environment?.fx?.map((each) =>
		each.fx === 'campfire' ? { ...each, params: { ...each.params, light: 1.8 * share, size: 0.55, rate: 30 } } : each
	)
	const lights = environment?.lights?.map((each) => (byFire(each) ? { ...each, intensity: (each.intensity ?? 1) * share } : each))
	film.set(0, () => film.cut.env.apply({ fx, lights }, 0))
}

/** A sound of the film's, everywhere, or at a place */
export function sound(film: Film, time: number, name: string, place?: Vec2, volume = 1): void {
	film.at(time, () => film.cut.audio.sound(name, { ...(place && { at: place }), volume }))
}

/**
 * The film's music from a second on (null: none), coming in over `crossfade` seconds. It goes back under every voice by itself, and what the
 * mission played comes back with the film's end
 */
export function music(
	film: Film,
	time: number,
	piece: string | null,
	{ crossfade = 3, volume = 0.8 }: { crossfade?: number; volume?: number } = {}
): void {
	film.set(time, () => {
		film.cut.audio.music(piece, { crossfade, volume })
		// (a piece that plays already goes on as it is, as loud as it was: how loud is said besides)
		if (piece) film.cut.audio.musicVolume(volume, crossfade)
	})
}

/** How near a face is: how far off, through which lens, how far under the eyes the picture's middle is */
const NEAR = { face: { distance: 3.1, lens: 19, under: 0.06 }, breast: { distance: 4.1, lens: 23, under: 0.22 } }
/**
 * Somebody's face while they look at a place or at somebody: they turn to it, and the camera stands a little beside what they look at, so
 * that no hat, hair or shoulder is before it. `aside`: degrees off that line, to their left hand over 0
 */
export function faceOf(
	film: Film,
	from: number,
	until: number,
	who: Actor,
	toward: Vec2 | Actor,
	{ aside = 22, near = 'breast', turns = true, ...look }: ShotLook & { aside?: number; near?: keyof typeof NEAR; turns?: boolean } = {}
): void {
	const { distance, lens, under } = NEAR[near]
	const size = who.tall / 2.3
	film.plan(() => {
		const middle = film.world((from + until) / 2)
		const [here, there] = [who.place(middle), 'acting' in toward ? toward.place(middle) : toward]
		const looks = Math.atan2(there.x - here.x, there.z - here.z)
		if (turns) who.face(film.world(from) - 0.05, looks, 0.4)
		const yaw = ((looks * 180) / Math.PI + 180 - aside + 720) % 360
		film.shot(
			from,
			until,
			{ on: who, h: who.eyesAt(middle) - under * size, distance: distance * size, yaw, pitch: 0, lens },
			{ of: [who], to: { distance: distance * size * 0.92 }, ...look }
		)
	})
}

/** A cut to a place as the player will see it, in the game's own light, held for a moment, and the film is over: the camera never climbs there */
export function backToPlay(film: Film, from: number, place: Vec2): void {
	film.seconds = from + 1.7
	film.set(from, () => film.cut.env.apply(DAY, 0))
	film.grade(from, { exposure: 1, contrast: 1, saturation: 1, vignette: 0 }, 0.01)
	film.shot(from, film.seconds, { ...place, h: 0, ...PLAYED }, { of: [] })
}

// ---- the storm these films play in

type Rgb = [number, number, number]
const { sky, light, fog, horizon } = environments.causeway
/** The light of the mission, as the player has it */
const DAY = { sky, light, fog, horizon }
/** The same morning with the clouds down on it: little light, all of it from the sea, so that it draws edges and leaves faces to the lamps */
const STORM = {
	sky: [0.15, 0.19, 0.25] as Rgb,
	light: {
		...light,
		ambient: 1.12,
		ambientColor: [0.5, 0.63, 0.88] as Rgb,
		ground: [0.32, 0.37, 0.46] as Rgb,
		sun: 2.1,
		sunColor: [0.72, 0.86, 1] as Rgb
	},
	fog: { color: [0.215, 0.255, 0.305] as Rgb, start: 14, end: 210 },
	horizon: {
		...horizon,
		sky: { high: [0.14, 0.18, 0.24] as Rgb, low: [0.25, 0.3, 0.36] as Rgb, glow: [0.52, 0.6, 0.68] as Rgb },
		clouds: { ...horizon.clouds, lit: [0.24, 0.29, 0.35] as Rgb, shade: [0.035, 0.045, 0.065] as Rgb }
	}
}
/** What a stroke of lightning makes of each colour of it */
const STRUCK = {
	sky: [0.42, 0.52, 0.66],
	ambient: [0.74, 0.84, 1],
	fog: [0.36, 0.44, 0.56],
	high: [0.26, 0.33, 0.44],
	low: [0.44, 0.54, 0.68]
} as const
const mixed = (from: readonly number[], to: readonly number[], t: number) => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as Rgb
const struck = (much: number): Partial<MapEnvironment> => ({
	sky: mixed(STORM.sky, STRUCK.sky, much),
	light: {
		...STORM.light,
		ambient: STORM.light.ambient + 0.25 * much,
		ambientColor: mixed(STORM.light.ambientColor, STRUCK.ambient, much),
		sun: 2.1 + 2.4 * much
	},
	fog: { ...STORM.fog, color: mixed(STORM.fog.color, STRUCK.fog, much) },
	horizon: {
		...STORM.horizon,
		sky: { ...STORM.horizon.sky, high: mixed(STORM.horizon.sky.high, STRUCK.high, much), low: mixed(STORM.horizon.sky.low, STRUCK.low, much) }
	}
})
/** How a stroke blinks: how long after it, how bright */
const BLINKS = [
	[0, 1],
	[0.06, 0.2],
	[0.13, 0.9],
	[0.21, 0.25],
	[0.3, 0.6],
	[0.44, 0.2],
	[0.62, 0]
] as const

/**
 * The storm of the chapter, from the film's first second: its light, its wind to be heard, and lightning over the sea at the seconds given, each with so
 * much light (1 the hill as bright as day) and its thunder after it. Heard `until` a second: another light comes then
 */
export function storm(film: Film, strikes: readonly (readonly [second: number, much: number])[] = [], rain = 0.5, until = Infinity): void {
	film.set(0, () => film.cut.env.apply(struck(0), 0))
	for (const [second, much] of strikes) {
		for (const [after, bright] of BLINKS)
			film.set(second + after, () => {
				film.cut.env.apply(struck(bright * much), 0)
				tempest.flash = bright * much
			})
		sound(film, second + (much > 0.7 ? 0.5 : 1.5), much > 0.7 ? 'duel-thunder-near' : 'duel-thunder-far', undefined, 0.35 + 0.45 * much)
	}
	loop(film, 'duel-rain', 0, until, rain)
	loop(film, 'duel-wind', 0, until, rain * 0.7)
}

/** A sound that goes on between two seconds of the film */
export const loop = (film: Film, name: string, from: number, until: number, volume: number): void =>
	film.during(from, until, () => {
		const played = film.cut.audio.sound(name, { volume, loop: true })
		return () => played?.stop()
	})

/** Rain as one sees it who stands in it, between two seconds: drops before the lens, crowns on the ground, and mud with water standing in it round a place */
export const downpour = (film: Film, from: number, until: number, middle: Vec2, reach = 40): void =>
	film.flow(from, until, () => {
		Object.assign(tempest, {
			wet: { middle, reach, level: film.ground(middle.x, middle.z) - 0.055, pools: reach / 2 },
			wind: { x: 2.6, z: -2.2 },
			rain: 0.8
		})
		return {
			frame: (time) => {
				tempest.clock = film.world(time)
				tempest.rate = (film.world(time + 0.05) - tempest.clock) / 0.05
			},
			end: calm
		}
	})

/** Breath before the mouth of everybody a near shot is of, for as long as it is on them: between two seconds of the film */
export function cold(film: Film, from = 0, until = Infinity): void {
	const done = new Set<Film['shots'][number]>()
	film.last(() => {
		for (const shot of film.shots) {
			if (done.has(shot) || shot.from < from || shot.from >= until || (shot.view.distance ?? 30) > 10) continue
			done.add(shot)
			for (const who of film.subjectsOf(shot)) {
				if (!who.eyes) continue
				const size = who.tall / 2.3
				for (let time = shot.from + 0.2 + who.seed * 1.4; time < Math.min(shot.until, film.seconds) - 0.3; time += 2.3 + who.seed * 0.9)
					film.at(time, () => {
						const world = film.world(time)
						if (who.down(world)) return
						const [{ x, z }, way] = [who.place(world), who.facing(world)]
						const before = 0.42 * size
						film.fx('duel-breath', {
							at: { x: x + Math.sin(way) * before, z: z + Math.cos(way) * before },
							offset: [0, who.eyesAt(world) + who.high(world) - 0.16 * size, 0],
							rotation: way,
							params: { much: 0.9 * size }
						})
					})
			}
		}
	})
}

/** Somebody's steps in the mud, to be heard and seen, between two seconds of the film */
export function treads(film: Film, who: Actor, from: number, until: number, heavy = false): void {
	const every = heavy ? 0.56 : 0.46
	for (let time = from; time < until; time += every)
		film.at(time, () => {
			const here = who.place(film.world(time))
			const next = who.place(film.world(time + 0.1))
			if (Math.hypot(next.x - here.x, next.z - here.z) < 0.04) return
			film.fx('duel-step', { at: here, params: { much: heavy ? 0.7 : 0.4 } })
			film.cut.audio.sound(heavy ? 'duel-step-heavy' : 'duel-step', { at: here, volume: heavy ? 0.5 : 0.35 })
		})
}

/** What lies about where they fight, in a film: a dead horse, somebody's arms, blood in the mud. They are for a near shot, and gone with the film */
export const litter = (
	film: Film,
	things: readonly (readonly [model: string, x: number, z: number, turned: number, scale?: number])[]
): Promise<Actor[]> =>
	Promise.all(
		things.map(async ([model, x, z, turned, scale = 1]) => {
			const one = await film.actor({ src: `harrowfell/${model}.glb`, scale, fileColours: true }, { at: at(x, z), facing: towards(turned), eyes: 0 })
			one.tall = 0.4
			return one
		})
	)

/** Two who go one way together, the one carrying or dragging the other, straight from a place to another. `ids`: who they are, for how large each is */
export function bears(
	clip: 'Carry_Shoulder_Walk' | 'Carry_Arms_Walk' | 'Drag_Body',
	[who, other]: readonly [Actor, Actor],
	ids: readonly [Folk, Folk],
	from: number,
	a: Vec2,
	b: Vec2,
	rate = 1
): number {
	const speed = Math.abs(actingStrides(ids[0])[clip] ?? 0.6) * rate
	const until = from + Math.hypot(b.x - a.x, b.z - a.z) / speed
	const facing = Math.atan2(b.x - a.x, b.z - a.z) + (clip === 'Drag_Body' ? Math.PI : 0)
	const pair = beside(clip, { id: ids[0], x: 0, z: 0, facing }, { id: ids[1] })
	const by = ({ x, z }: Vec2) => at(x + pair.x, z + pair.z)
	who
		.stand(from, a, facing)
		.shift(until, b, until - from, 'steady')
		.play(from, clip, { loop: true, rate })
	other
		.stand(from, by(a), pair.facing)
		.shift(until, by(b), until - from, 'steady')
		.lift(from, pair.y, 0)
		.play(from, pair.clip, { loop: true, rate })
	return until
}

/** Points of fire some of a crowd carry, between two seconds of the film */
export const torches = (film: Film, who: readonly Actor[], from: number, until: number, share = 0.6): void =>
	film.during(from, until, () => {
		const lit = who
			.filter((each) => chance(each.seed * 77) < share)
			.map((each) => film.fx('torch', { on: each.prop.id, offset: [0.9, each.tall + 0.15, 0.4], scale: 1 }))
		return () => lit.forEach((each) => each?.stop())
	})

/** Rain that comes through a roof, at some places of a floor: a drop now and then, and the ring it leaves */
export function leaks(film: Film, places: readonly Vec2[], high: number, from: number, until: number): void {
	places.forEach((place, i) => {
		for (let time = from + chance(i) * 0.8; time < until; time += 0.7 + chance(time + i) * 0.5)
			film.at(time, () => film.fx('splash', { at: place, offset: [0, high, 0], params: { size: 0.16, color: '#9fb0c4' } }))
	})
}

export const secondsOf = (clip: string): number => actingClips[clip].seconds
