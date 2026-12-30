/**
 * Blows, with all that belongs to them: the swing or the shot by the one's own look (`UnitLook.attacks`), what it does where it lands, and
 * how the other takes it (its blood, its skin's sound, a flinch, or its own death). A film says who strikes whom and when it lands
 */
import type { FxPlay, ShotFx } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { FIGHTERS, type Folk } from 'folk'
import { soundsOf } from '../../look/sounds'
import type { Actor } from './actor'
import { shotFx } from './effects'
import type { Film } from './film'
import { chance, clamp, mix } from './sums'

/** How a blow is struck, where that is not said by who strikes it */
export interface StrikeHow {
	/** The clip it is struck with: one of its own attacks when left out, never twice the same running */
	clip?: string
	/** How fast that is played: 1 when left out */
	rate?: number
	/** What they do after it: stand as before */
	then?: string
	/** The other dies of it */
	kill?: boolean
	/** The clip they take it or die with: `Hit_A` or `Death_A` when left out; false for none (they do something of their own) */
	react?: string | false
	/** The other wards it off: sparks and no blood; with a clip where one is named, that begins so that the blow meets it */
	guard?: boolean | string
	/** It strikes nobody: past them, into the ground or the air behind */
	miss?: boolean
	/** A heavy one: more blood, the picture shaken, the other pushed back (metres; half a metre for `true`) */
	heavy?: boolean | number
	/** They do not turn to each other: the film has them stand right */
	stands?: boolean
	/** No streak behind what they swing (`true`): a tired blow, or one seen from close by */
	plain?: boolean
	/** How loud: 1 when left out */
	volume?: number
}

const attackOf = (who: Actor) => who.look?.attacks?.[0]
const fighter = (who: Actor) => (who.type && Object.hasOwn(FIGHTERS, who.type) ? FIGHTERS[who.type as Folk] : undefined)

/** Metres a second what somebody shoots flies, and nothing for who strikes by hand */
export const shotSpeed = (who: Actor): number | undefined => {
	const shot = attackOf(who)?.shot && fighter(who)?.shot
	if (!shot) return undefined
	return typeof shot === 'number' ? shot : ((shot as { speed?: number }).speed ?? 18)
}

/** How far off somebody strikes, in metres from their middle to the other's */
export function reachOf(who: Actor, whom: Actor): number {
	if (shotSpeed(who)) return ((fighter(who) as { range?: number } | undefined)?.range ?? 7) * 0.85
	return who.round + whom.round + 0.45 + who.tall * 0.12
}

/** The clips somebody attacks with, of those their model has */
export function swingsOf(who: Actor): string[] {
	const { clip } = attackOf(who) ?? {}
	const all = clip === undefined ? [] : typeof clip === 'string' ? [clip] : [...clip]
	const has = all.filter((name) => who.prop.clips.includes(name))
	if (has.length) return has
	const own = who.model?.animations?.attack
	return [typeof own === 'string' ? own : 'attack']
}

/** When in a clip the blow falls, and how long the clip is, in its own seconds */
export function blowOf(who: Actor, clip: string): { hit: number; long: number } {
	const own = who.model?.animations?.[clip as 'attack']
	const name = typeof own === 'string' ? own : clip
	const long = who.prop.seconds(clip) ?? 1
	const mark = who.model?.clips?.[name]?.marks?.find((each) => each.name === 'hit')
	return { hit: (mark?.at ?? 0.45) * long, long }
}

const named = (fx: ShotFx | undefined | false) => {
	if (!fx) return undefined
	if (typeof fx === 'string') return { name: fx }
	return 'fx' in fx && typeof fx.fx === 'string' ? { name: fx.fx, params: fx.params, scale: fx.scale } : undefined
}
/** Plays an effect a look names, as the look has it */
export function lookFx(film: Film, fx: ShotFx | undefined | false, play: Omit<FxPlay, 'on'> & { on?: number }) {
	const said = named(fx)
	return said && film.fx(said.name, { ...play, ...(said.params && { params: said.params }), ...(said.scale && { scale: said.scale }) })
}

/** Where somebody's middle is at a second of the world */
export function middleOf(film: Film, who: Actor, world: number, share = 0.5) {
	const place = who.place(world)
	return { ...place, y: film.ground(place.x, place.z) + who.high(world) + (who.down(world) ? 0.3 : who.tall * share) }
}

/** One strikes another: `Film.strike`. `lands` in the film's seconds */
export function strike(film: Film, who: Actor, whom: Actor, lands: number, how: StrikeHow = {}): { begins: number; lands: number } {
	const world = film.world(lands)
	const clips = swingsOf(who)
	const clip = how.clip ?? clips[Math.floor(chance(world * 7 + who.seed * 31) * clips.length)]
	const { rate = 1 } = how
	const { hit } = blowOf(who, clip)
	const speed = shotSpeed(who)
	const [a, b] = [who.place(world), whom.place(world)]
	const far = Math.hypot(a.x - b.x, a.z - b.z)
	const flies = speed ? far / speed : 0
	const begins = world - flies - hit / rate
	if (film.filmed(Math.max(begins, 0)) < 0 || begins < 0)
		film.notes.push({ at: lands, note: `${who.type}'s blow lands ${(-begins).toFixed(1)} s too early for its swing` })
	if (!speed && far > reachOf(who, whom) + 1.4) film.notes.push({ at: lands, note: `${who.type} strikes ${whom.type} from ${far.toFixed(1)} m away` })
	const before = who.playing(begins)
	const rest = how.then ?? (before?.loop && /Idle/.test(who.clipOf(before.clip)) ? who.clipOf(before.clip) : 'Idle_A')
	who.play(begins, clip, { rate, then: rest, blend: 0.14 })
	if (!how.stands) {
		film.plan(() => {
			who.face(begins + 0.18, whom.place(world), 0.3)
			if (!how.miss && !whom.down(begins) && whom.idle(begins)) whom.face(world - 0.1, who.place(world), 0.35)
		})
	}
	blowFx(film, who, whom, { begins, leaves: world - flies, lands: world, miss: how.miss, plain: how.plain, volume: how.volume })
	if (how.miss) return { begins: film.filmed(begins), lands }
	if (how.guard) {
		if (typeof how.guard === 'string') {
			const met = blowOf(whom, how.guard)
			whom.play(world - Math.min(met.hit, 0.35), how.guard, { then: 'Idle_A', blend: 0.12 })
		}
		film.when(world, () => {
			film.fx('hit-steel', { at: between(film, who, whom, world) })
			film.cut.shake(0.08)
		})
		film.plan(() => push(whom, who, world, typeof how.heavy === 'number' ? how.heavy : 0.18))
	} else film.plan(() => hurt(film, whom, world, { from: who, kill: how.kill, react: how.react, heavy: how.heavy, volume: how.volume }))
	return { begins: film.filmed(begins), lands }
}

const between = (film: Film, who: Actor, whom: Actor, world: number) => {
	const [a, b] = [middleOf(film, who, world, 0.65), middleOf(film, whom, world, 0.65)]
	return { x: mix(b.x, a.x, 0.35), y: mix(b.y, a.y, 0.35), z: mix(b.z, a.z, 0.35) }
}

/** What is seen and heard of a blow, all but what it does to whom it strikes: the times in the world's seconds */
export function blowFx(
	film: Film,
	who: Actor,
	whom: Actor,
	at: { begins: number; leaves: number; lands: number; miss?: boolean; plain?: boolean; volume?: number }
): void {
	const attack = attackOf(who)
	who.struck.add(at.begins)
	const sounds = who.type ? soundsOf(who.type) : {}
	const { leaves, lands, miss, volume = 1 } = at
	const shot = shotSpeed(who) ? attack?.shot : undefined
	const heard = (sound: unknown, of: Actor, much: number) => {
		if (typeof sound === 'string' && film.near(of)) film.cut.audio.sound(sound, { at: of.place(film.world(film.time)), volume: much * volume })
	}
	film.when(shot ? leaves : Math.max(at.begins, leaves - 0.26), () => heard(attack?.sound ?? sounds.attack, who, 1))
	film.when(lands, () => miss || heard(attack?.hitSound ?? sounds.hit, whom, 1))
	const impact = (fx: ShotFx | undefined | false) =>
		film.when(lands, () => {
			if (!miss && film.near(whom)) lookFx(film, fx, { at: middleOf(film, whom, lands, 0.55), rotation: heading(who, whom, lands) })
		})
	if (!shot) {
		if (!at.plain) streak(film, who, Math.max(at.begins, leaves - 0.3), lands + 0.13)
		film.when(lands, () => film.near(who) && lookFx(film, attack?.launch, { on: who.prop.id, point: 'launch' }))
		return impact(attack?.impact)
	}
	film.when(leaves, () => film.near(who) && lookFx(film, attack?.launch, { on: who.prop.id, point: shot.from ?? 'launch' }))
	film.flow(film.filmed(leaves), film.filmed(lands), () => {
		if (!film.near(who) && !film.near(whom)) return
		const left = who.prop.point?.(shot.from ?? 'launch') ?? middleOf(film, who, leaves, 0.65)
		const played = [shot.model ? shotFx(shot.model) : undefined, shot.fx].map((fx) =>
			lookFx(film, fx, { at: left, rotation: heading(who, whom, leaves) })
		)
		return {
			frame: (time) => {
				const world = film.world(time)
				const to = middleOf(film, whom, world, 0.55)
				// (one that misses goes by, over the shoulder)
				if (miss) Object.assign(to, { x: to.x + (to.x - left.x) * 0.5 + 0.9, z: to.z + (to.z - left.z) * 0.5, y: to.y + 0.5 })
				const t = clamp((world - leaves) / Math.max(lands - leaves, 1e-3))
				const [dx, dy, dz] = [to.x - left.x, to.y - left.y, to.z - left.z]
				const flat = Math.hypot(dx, dz)
				const high = flat * (shot.arc ?? 0)
				const at = { x: left.x + dx * t, y: left.y + dy * t + Math.sin(t * Math.PI) * high, z: left.z + dz * t }
				const pitch = -Math.atan2(dy + Math.cos(t * Math.PI) * Math.PI * high, flat)
				for (const each of played) each?.move({ at, rotation: Math.atan2(dx, dz), pitch })
			},
			end: () => {
				for (const each of played) each?.stop()
			}
		}
	})
	impact(shot.impact)
}

/** The streak behind a swing between two seconds of the world, in the colour of its look */
function streak(film: Film, who: Actor, from: number, until: number): void {
	const trail = attackOf(who)?.trail
	if (trail === false) return
	film.during(film.filmed(from), film.filmed(until), () => {
		if (!film.near(who)) return
		const color = Array.isArray(trail?.color) ? trail.color : [0.8, 0.84, 0.9]
		const played = film.fx('film-swing', { on: who.prop.id, point: 'edge', params: { color: [...color] as never, width: trail?.width ?? 0.18 } })
		return () => played?.stop()
	})
}

const heading = (from: Actor | Vec2, to: Actor, world: number) => {
	const [a, b] = ['acting' in from ? from.place(world) : from, to.place(world)]
	return Math.atan2(b.x - a.x, b.z - a.z)
}

/** What being struck does to somebody */
export interface Hurt {
	/** Who or what it came from: the blood goes away from there */
	from?: Actor | Vec2
	kill?: boolean
	react?: string | false
	heavy?: boolean | number
	/** Magic draws no blood */
	bloodless?: boolean
	volume?: number
}

/** Somebody is hit, or dies of it, at a second of the world: their blood, their sounds, their flinch or their fall. For after everybody's marks are written (`Film.plan`) */
export function hurt(film: Film, whom: Actor, world: number, how: Hurt = {}): void {
	const { kill, from, heavy, volume = 1 } = how
	if (whom.down(world - 0.05) || !whom.seen(world)) return
	const sounds = whom.type ? soundsOf(whom.type) : {}
	const now = whom.moment(world)
	const busy = !!now && !now.loops && !/^Hit/.test(now.clip)
	const react = how.react ?? (kill ? 'Death_A' : 'Hit_A')
	if (kill) {
		whom.halt(world)
		// (nothing written for later has the dead walk and talk again)
		if (react) whom.play(world, [react, 'Death_A'], { blend: 0.1, rate: 0.92 + whom.seed * 0.2 })
		whom.ends(world)
		if (whom.high(world) > 0.6) whom.lift(world + 0.75, 0, 0.75, 'in')
	} else if (react && !busy && !how.bloodless) {
		const rest = now?.loops ? now.clip : 'Idle_A'
		whom.play(world, react, { then: rest, blend: 0.08, rate: 1 + whom.seed * 0.2 })
	}
	if (from) push(whom, from, world, typeof heavy === 'number' ? heavy : heavy ? 0.5 : kill ? 0.25 : 0.08)
	film.when(world, () => {
		if (!film.near(whom)) return
		const heard = (sound: unknown, much: number, cents = 0) => {
			if (typeof sound === 'string') film.cut.audio.sound(sound, { at: whom.place(world), volume: much * volume, ...(cents && {}) })
		}
		heard(sounds.skin, 0.5)
		if (kill) heard(sounds.death, 0.9)
		if (heavy) film.cut.shake(0.14)
		if (!how.bloodless || kill) bleed(film, whom, world, kill ? 'death' : 'hit', from && heading(from, whom, world), heavy ? 1.6 : 1)
	})
	if (!kill) return
	const death = whom.look?.death
	const fx = typeof death === 'object' ? death.fx : undefined
	for (const each of fx ? [fx].flat() : []) {
		const { delay = 0 } = typeof each === 'object' ? (each as { delay?: number }) : {}
		film.when(world + delay, () => film.near(whom) && lookFx(film, each as ShotFx, { on: whom.prop.id, follow: false }))
	}
}

/** The blood of a hit or a death, in the colour of whose it is: as `Bleeding` of the client plays it */
function bleed(film: Film, whom: Actor, world: number, kind: 'hit' | 'death', rotation: number | undefined, much: number): void {
	const { look } = whom
	const blood = look?.blood
	if (!look || !blood || typeof blood === 'function') return
	const said = typeof blood === 'object' ? blood : {}
	const { color } = said
	const at = middleOf(film, whom, world, 0)
	const amount = (said.amount ?? 14) * much * (kind === 'death' ? 2 : 1)
	const params = {
		amount,
		speed: kind === 'death' ? 4.5 : 3.5,
		height: look.height * 0.55,
		...(color && { color: [...color], tint: color.map((part) => part * 0.6) })
	}
	film.fx(typeof said.spray === 'string' ? said.spray : 'blood-spray', { at, params: params as never, rotation })
	const size = (said.pool ?? 0.5) * (kind === 'death' ? 2.4 : 0.9)
	film.fx('blood-pool', { at: { x: at.x, z: at.z }, params: { size, seconds: 60, ...(color && { color: [...color] as never }) } })
}

/** Somebody is moved away from where a blow came from, by so many metres */
export function push(whom: Actor, from: Actor | Vec2, world: number, far: number, over = 0.28): void {
	if (far <= 0) return
	const way = heading(from, whom, world)
	const place = whom.place(world)
	// (who is on their way somewhere goes on: only one who stands is moved, and stays there)
	const later = whom.place(world + over + 0.4)
	if (Math.hypot(later.x - place.x, later.z - place.z) > 0.05) return
	whom.shift(world + over, { x: place.x + Math.sin(way) * far, z: place.z + Math.cos(way) * far }, over)
}

/** Metres off a foe may stand for a swing of nobody in particular to strike them */
const [NEAR, SHOTS] = [3.2, 16]

/**
 * The blows of who swings over and over with nobody named (a crowd that plays `attack` in a loop): each lands, as it would have, on the nearest foe
 * before them, with its effects and its sound; the other flinches where they only stand there. And the streak behind a single swing
 */
export function liveBlows(film: Film): void {
	const end = film.world(film.seconds)
	const swings = film.actors.filter((who) => who.look?.attacks?.length)
	for (const who of swings) {
		const own = new Set([...swingsOf(who), 'attack'])
		who.marks.forEach((mark, i) => {
			const clip = who.clipOf(mark.clip)
			const { hit, long } = blowOf(who, clip)
			if (!own.has(clip) || mark.rate <= 0) return
			if (!mark.loop) {
				const lands = mark.at + (hit - mark.from) / mark.rate
				if (!who.struck.has(mark.at) && !shotSpeed(who) && lands > mark.at) streak(film, who, Math.max(mark.at, lands - 0.3), lands + 0.13)
				return
			}
			const until = Math.min(who.marks[i + 1]?.at ?? end, end)
			const speed = shotSpeed(who)
			for (let at = mark.at + ((((hit - mark.from) % long) + long) % long) / mark.rate; at < until; at += long / mark.rate) {
				const foe = foeBefore(film, who, at, speed ? SHOTS : NEAR)
				if (!foe) continue
				const [a, b] = [who.place(at), foe.place(at)]
				const flies = speed ? Math.hypot(a.x - b.x, a.z - b.z) / speed : 0
				blowFx(film, who, foe, { begins: at - hit / mark.rate, leaves: at, lands: at + flies, volume: 0.6 })
				film.when(at + flies, () => {
					if (!foe.down(at + flies) && film.near(foe)) bleed(film, foe, at + flies, 'hit', heading(who, foe, at), 0.8)
				})
			}
		})
	}
}

function foeBefore(film: Film, who: Actor, at: number, reach: number): Actor | undefined {
	const [from, facing] = [who.place(at), who.facing(at)]
	let best: Actor | undefined
	let least = reach
	if (!who.seen(at)) return undefined
	for (const each of film.actors) {
		if (each === who || !each.look || !film.foes(who, each) || !each.seen(at) || each.down(at)) continue
		const place = each.place(at)
		const far = Math.hypot(place.x - from.x, place.z - from.z)
		if (far >= least || Math.cos(Math.atan2(place.x - from.x, place.z - from.z) - facing) < 0.5) continue
		;[best, least] = [each, far]
	}
	return best
}
