/** What the films of "The Uncharted Wood" share: who is in them, and the things of the map that a film has to move itself */
import type { ModelDef, SightThing } from '@v12-engine/client'
import type { MapDoodad, Vec2 } from '@v12-engine/engine'
import { acting, actingClips, actingStrides, beside, looks, townLooks } from 'folk/view'
import { ENEMY, PLAYER } from '../../ids'
import { maps } from '../../maps'
import type { Actor, Film, ShotLook } from '../kit'
import { towards } from '../causeway/stage'

export { at, faceOf, music, says, sound, staged, towards } from '../causeway/stage'
export { ENEMY, PLAYER }

export type Folk = Parameters<typeof acting>[0]
/** Who has the clips made for films beside their model (`packages/folk/art/ACTING.md`) */
const ACTS: ReadonlySet<string> = new Set([
	'cinderhart',
	'fusewick',
	'glazemother',
	'palewing',
	'duskregent',
	'gloomstitch',
	'duskneedle',
	'veildancer',
	'ashraker',
	'shardrunner',
	'kiln_child_1',
	'kiln_mother',
	'wood_mother',
	'wood_elder',
	'wood_child_1',
	'wood_child_2'
])
/** Whether somebody has a clip of acting: a place that depends on it has another way out */
export const canAct = (who: string, clip: string) => ACTS.has(who) && !!actingClips[clip]

const SOOT: ModelDef['tint'] = [0.74, 0.7, 0.7]
interface How {
	owner?: number
	/** With empty hands, as most acting is made for */
	bare?: boolean
	scale?: number
	tint?: ModelDef['tint']
	/** What has become of them: `scarred` is the Mothveil after the fire */
	state?: 'scarred' | 'laststand'
}
export function somebody(
	film: Film,
	who: Folk,
	place: Vec2,
	degrees: number,
	{ owner = PLAYER, bare, scale, tint, state }: How = {}
): Promise<Actor> {
	const { model: own, looks: kinds } = (looks as Record<string, { model?: ModelDef; looks?: Record<string, ModelDef> }>)[who] ?? {}
	const usual = own ?? townLooks[who as keyof typeof townLooks].model!
	// (who has no burnt look of their own yet is black with it all the same)
	const dyed = tint ?? (state && !kinds?.[state] ? SOOT : undefined)
	const model = {
		...(ACTS.has(who) ? acting(who, { armed: !bare, ...(state && { state }) }) : { ...usual, ...(bare && { hold: [] }) }),
		...(dyed && { tint: dyed })
	}
	return film.actor(model, {
		at: place,
		facing: towards(degrees),
		owner,
		scale,
		type: who,
		strides: ACTS.has(who) ? { ...actingStrides(who, scale) } : undefined
	})
}
export const people = (film: Film, who: Folk, places: readonly Vec2[], degrees: number, how?: How): Promise<Actor[]> =>
	Promise.all(places.map((place) => somebody(film, who, place, degrees, how)))

/** A thing of the scenery as somebody of the film, which moves and changes it. Nothing where it is not made yet */
export async function thing(
	film: Film,
	model: string,
	place: Vec2,
	{ yaw = 0, scale = 1, high = 0, tint, lights }: { yaw?: number; scale?: number; high?: number } & Pick<ModelDef, 'tint' | 'lights'> = {}
): Promise<Actor | undefined> {
	const one = await film
		.thing(
			{ src: `harrowfell/${model}.glb`, scale, fileColours: true, ...(tint && { tint }), ...(lights && { lights }) },
			{ at: place, facing: towards(yaw) }
		)
		.catch(() => undefined)
	return one?.lift(-1e6, high, 0)
}

/** A lamp that hangs beside those who speak, just out of the picture: warm, near, and from one side. It is lit at dusk and at night: by day, and in the burning wood, only with `when: 'always'` */
export const lampBeside = (
	film: Film,
	place: Vec2,
	high: number,
	intensity = 0.9,
	range = 5,
	more: Partial<NonNullable<ModelDef['lights']>[number]> = {}
): Promise<Actor | undefined> =>
	thing(film, 'candles', place, {
		scale: 0.01,
		high,
		lights: [{ offset: [0, 0, 0], color: [1, 0.72, 0.42], intensity, range, flicker: 0.08, ...more }]
	})

/** Things of the map by their names, for `film.without`, and where each stands */
export async function mapThings(...names: readonly string[]): Promise<{ things: SightThing[]; all: MapDoodad[] }> {
	const { doodads } = await maps.wood()
	const all = doodads.filter((each) => each.name && names.includes(each.name))
	return { things: all.map(({ id }) => ({ kind: 'doodad' as const, id })), all }
}
/** What of the wood's own trees stands within so much of a place, for `film.without`: before a camera near the ground there is always one */
export async function growing(near: Vec2, radius: number): Promise<SightThing[]> {
	const { doodads } = await maps.wood()
	return doodads
		.filter((one) => !one.name && !one.model.startsWith('harrowfell/') && Math.hypot(one.x - near.x, one.z - near.z) < radius)
		.map(({ id }) => ({ kind: 'doodad' as const, id }))
}
/** Things of the map near a place by what they are, for `film.without` */
export async function standing(near: Vec2, radius: number, what: RegExp): Promise<SightThing[]> {
	const { doodads } = await maps.wood()
	return doodads
		.filter((one) => what.test(one.model) && Math.hypot(one.x - near.x, one.z - near.z) < radius)
		.map(({ id }) => ({ kind: 'doodad' as const, id }))
}
/** The scenery's own name of a thing of the map */
export const nameOf = (one: MapDoodad) => one.model.replace(/^harrowfell\/|\.glb$/g, '')
/** A thing of the map again, as the film's own: at its place, as large and as high */
export const again = (film: Film, like: MapDoodad, model = nameOf(like)): Promise<Actor | undefined> =>
	thing(film, model, like, {
		yaw: ((like.yaw ?? 0) * 180) / Math.PI,
		scale: Array.isArray(like.scale) ? like.scale[0] : (like.scale ?? 1),
		high: like.y ?? 0,
		tint: like.tint
	})
/** Where the wood's trees stand near a place, no two close together: what a fire can be on */
export async function treesNear(near: Vec2, radius: number, most: number, apart = 3.4): Promise<Vec2[]> {
	const { doodads } = await maps.wood()
	const found: Vec2[] = []
	for (const { model, x, z } of doodads) {
		if (found.length >= most) break
		if (!/tree_old|moth\/(oak|bare_tree)/.test(model) || Math.hypot(x - near.x, z - near.z) > radius) continue
		if (found.every((other) => Math.hypot(other.x - x, other.z - z) > apart)) found.push({ x, z })
	}
	return found
}

/**
 * Something small in somebody's hand: it goes where they go, from one second of the world to another. It is at its height at `from`; with
 * `rise` it leaves the ground at `from`, and takes so long to come up with the hand
 */
export function held(what: Actor | undefined, by: Actor, from: number, until: number, { ahead = 0.42, high = 1.3, rise = 0 } = {}): void {
	if (!what) return
	const place = (time: number): Vec2 => {
		const [{ x, z }, facing] = [by.place(time), by.facing(time)]
		return { x: x + Math.sin(facing) * ahead, z: z + Math.cos(facing) * ahead }
	}
	what.stand(from, place(from), by.facing(from)).lift(from + rise, high, rise || 0.5)
	for (let time = from + 0.1; time <= until; time += 0.1) what.shift(time, place(time), 0.1, 'steady')
}

/** Trees, houses and what else burns, each from its second to the film's end */
export function fires(film: Film, places: readonly (readonly [Vec2, size: number, from?: number])[], until = film.seconds): void {
	for (const [place, size, from = 0] of places)
		film.during(from, until, () => {
			const burns = film.fx('forest-fire', { at: place, params: { size } })
			return () => burns?.stop()
		})
}
/** Their breath, which one sees: a small cloud every few seconds before each face */
export function breath(film: Film, who: readonly Actor[], from: number, until: number, high?: number): void {
	for (const one of who)
		for (let time = from + one.seed * 2.6; time < until; time += 2.6 + one.seed * 0.7)
			film.at(time, () => {
				const [{ x, z }, facing] = [one.place(film.world(time)), one.facing(film.world(time))]
				film.fx('cold-breath', {
					at: { x: x + Math.sin(facing) * 0.35, z: z + Math.cos(facing) * 0.35 },
					offset: [0, (high ?? one.eyesAt(film.world(time))) - 0.16, 0]
				})
			})
}

/** How much of somebody a shot holds: how far off for one 2.3 m tall, through which lens, how far under the eyes its middle is */
const HOLDS = {
	eyes: { distance: 2.7, lens: 15, under: 0.02 },
	face: { distance: 3.1, lens: 19, under: 0.08 },
	breast: { distance: 4, lens: 24, under: 0.3 },
	body: { distance: 6, lens: 32, under: 0.95 }
}
interface Seen extends ShotLook {
	near?: keyof typeof HOLDS
	/** Degrees the camera stands off the line they look along, to their left hand over 0 */
	aside?: number
	/** Degrees down it looks: under 0 from below them */
	pitch?: number
	/** What of its distance is left at its end */
	push?: number
	/** Metres its middle is higher than their stance has it, or lower: who is bent, or down on a knee */
	rise?: number
	/** They turn to what they look at: not when they kneel, carry or lie */
	turns?: boolean
	/** Over whose shoulder: the camera is behind that one, and the face as large as it would be without */
	past?: Actor
}
/** Somebody's face while they look at a place or at somebody, wherever their clip has it: standing, on a knee, sunk behind a bed */
export function seen(
	film: Film,
	from: number,
	until: number,
	who: Actor,
	toward: Vec2 | Actor,
	{ near = 'face', aside = 22, pitch = 0, push = 0.92, rise = 0, turns = true, past, ...look }: Seen = {}
): void {
	const holds = HOLDS[near]
	const size = who.tall / 2.3
	film.plan(() => {
		const middle = film.world((from + until) / 2)
		const [here, there] = [who.place(middle), 'acting' in toward ? toward.place(middle) : toward]
		const looks = Math.atan2(there.x - here.x, there.z - here.z)
		if (turns) who.face(film.world(from) - 0.05, looks, 0.4)
		const yaw = ((looks * 180) / Math.PI + 180 - aside + 720) % 360
		const behind = past?.place(middle)
		const alone = holds.distance * size
		const distance = behind ? Math.max(alone, Math.hypot(behind.x - here.x, behind.z - here.z) + 2.1) : alone
		const lens = (Math.atan((Math.tan((holds.lens * Math.PI) / 360) * alone) / distance) * 360) / Math.PI
		film.shot(
			from,
			until,
			{ on: who, h: who.eyesAt(middle) + who.high(middle) - holds.under * size + rise, distance, yaw, pitch, lens },
			{ of: [who], to: { distance: distance * push }, ...look, ...(past && { keep: [past, ...(look.keep ?? [])] }) }
		)
	})
}

/** A lamp of the set on something nobody stands beside (a bowl, a shoe, a bed), between two seconds of the film: low, or it is day there */
export function lit(
	film: Film,
	from: number,
	until: number,
	place: Vec2,
	{ high = 2, color = '#ffb070', much = 0.3, range = 5 }: { high?: number; color?: string; much?: number; range?: number } = {}
): void {
	film.during(from, until, () => {
		const lamp = film.fx('film-lamp', { at: place, offset: [0, high, 0], params: { color, much, range } })
		return () => lamp?.stop()
	})
}

/** Their feet heard, as long as they walk between two seconds of the film: a step every so many seconds, each a little otherwise */
export function steps(film: Film, who: Actor, from: number, until: number, { every = 0.62, volume = 0.3, name = 'duel-step' } = {}): void {
	for (let time = from + every * 0.5; time < until; time += every * (0.94 + who.seed * 0.12))
		film.at(time, () => {
			const [now, before] = [who.place(film.world(time)), who.place(film.world(time - 0.1))]
			if (Math.hypot(now.x - before.x, now.z - before.z) > 0.03) film.cut.audio.sound(name, { at: now, volume })
		})
}

/** Somebody in another's arms, on their arm or over their shoulder, from one second of the world to another: `clip` is the carrier's, who stands or walks */
export function carried(who: Actor, by: Actor, clip: string, from: number, until: number): void {
	const pace = by.playing(from + 0.01)?.rate ?? 1
	who.play(from, clip.replace('Carry', 'Carried'), { loop: true, rate: pace, from: by.seed, blend: 0 })
	for (let time = from; time <= until; time += 0.1) {
		const place = beside(clip, { id: by.type!, ...by.place(time), facing: by.facing(time) }, { id: who.type! })
		if (time === from) who.stand(time, place, place.facing).lift(time, place.y, 0)
		else who.shift(time, place, 0.1, 'steady').face(time, place.facing, 0.1)
	}
}
