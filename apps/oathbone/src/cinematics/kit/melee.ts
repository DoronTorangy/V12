/**
 * Two groups who really fight: everybody finds a foe, closes with them, strikes in a time of their own, takes their blows and falls when told
 * to. Worked out once, step by step, before the film is shown, and written down as marks: so it is the same every time, in slow motion too,
 * and can be sought into
 */
import type { Vec2 } from '@v12-engine/engine'
import type { Actor } from './actor'
import type { Film } from './film'
import { blowFx, blowOf, hurt, reachOf, shotSpeed, swingsOf } from './strikes'
import { chance, clamp } from './sums'

/** How a fight goes (`Film.fight`) */
export interface Fight {
	/** Who falls, of the first group and of the second: so many, or these. Spread over the fight, each to a blow of the other side. Nobody when left out */
	falls?: readonly [some: number | readonly Actor[], others: number | readonly Actor[]]
	/** How fast they run to each other, in metres a second: 3.6 when left out */
	speed?: number
	/** How hard they go at it: 1 when left out, 2 with half the pauses */
	fury?: number
	/** What they do once it is over: stand (`Idle_A`), or `Cheer` */
	then?: string
	/** Who do not leave their places: a line that holds, those on a wall */
	holds?: readonly Actor[]
}

interface Fighter {
	who: Actor
	side: 0 | 1
	at: Vec2
	facing: number
	foe?: Fighter
	/** When it may strike again, and until when it is in a swing */
	ready: number
	busy: number
	runs: boolean
	/** Steps aside it has made since it came to its foe */
	aside: number
	/** When it is to fall, and when it has */
	due: number
	dead: number
	n: number
}

const STEP = 0.1
const RUN = 'Running_A'
/** Metres two fighters keep between them */
const roomOf = (one: Fighter, other: Fighter) => one.who.round + other.who.round + 0.7

/** Two groups fight each other between two seconds of the film: `Film.fight` */
export function fight(film: Film, some: readonly Actor[], others: readonly Actor[], from: number, until: number, how: Fight = {}): void {
	film.plan(() => fought(film, some, others, from, until, how))
}

function fought(film: Film, some: readonly Actor[], others: readonly Actor[], from: number, until: number, how: Fight): void {
	const [start, end] = [film.world(from), film.world(until)]
	const { speed = 3.6, fury = 1 } = how
	const holds = new Set(how.holds)
	const all: Fighter[] = [some, others].flatMap((group, side) =>
		group
			.filter((who) => who.seen(start) && !who.down(start))
			.map((who) => ({
				who,
				side: side as 0 | 1,
				at: { ...who.place(start) },
				facing: who.facing(start),
				ready: start,
				busy: start,
				runs: false,
				aside: 0,
				due: Infinity,
				dead: Infinity,
				n: 0
			}))
	)
	;[some, others].forEach((_, side) => {
		const told = how.falls?.[side] ?? 0
		const group = all.filter((each) => each.side === side)
		const falling =
			typeof told === 'number'
				? [...group].sort((a, b) => chance(a.who.seed * 977) - chance(b.who.seed * 977)).slice(0, told)
				: group.filter((each) => told.includes(each.who))
		falling.forEach((each, i) => (each.due = start + (end - start) * clamp(0.16 + (0.74 * (i + 0.2 + chance(i * 7 + side) * 0.6)) / falling.length)))
	})
	for (const each of all) {
		each.ready = start + chance(each.who.seed * 311) * 0.5
		each.who.stand(start, each.at)
	}

	const far = (a: Fighter, b: Fighter) => Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z)
	for (let now = start; now < end - 0.3; now += STEP) {
		const alive = all.filter((each) => each.dead > now)
		for (const each of alive) {
			// a foe: whoever is near and not yet taken on by others; whoever is due to fall is gone for
			if (!each.foe || each.foe.dead <= now) {
				let least = Infinity
				each.foe = undefined
				for (const other of alive) {
					if (other.side === each.side || other.dead < Infinity) continue
					const on = alive.filter((one) => one.foe === other).length
					const much = far(each, other) + on * 2.4 - (other.due <= now ? 4 : 0)
					if (much < least) [each.foe, least] = [other, much]
				}
				// (nobody comes to one who is about to fall already)
				if (!each.foe) {
					if (each.runs) stops(each, now)
					continue
				}
				turns(each, now)
			}
			const { foe } = each
			const reach = reachOf(each.who, foe.who)
			const away = far(each, foe)
			if (now < each.busy) continue
			const shoots = shotSpeed(each.who) !== undefined
			if (away > reach && !(shoots && holds.has(each.who))) {
				if (holds.has(each.who)) continue
				moves(each, foe, now, Math.min(speed * STEP * (0.9 + each.who.seed * 0.25), away - reach * 0.92), alive)
				continue
			}
			// (no two of a side on one spot: whoever comes to it later steps aside before they strike)
			if (each.runs && each.aside < 9 && alive.some((one) => one !== each && far(each, one) < roomOf(each, one) * 0.85 && one !== foe)) {
				each.aside++
				moves(each, foe, now, speed * STEP * 0.6, alive, 0.1)
				continue
			}
			each.aside = 0
			if (each.runs) stops(each, now)
			if (now >= each.ready) strikes(film, each, foe, now, fury, all)
		}
	}
	for (const each of all)
		if (each.dead === Infinity) {
			if (each.runs) stops(each, end)
			if (how.then) each.who.play(Math.max(end, each.busy) + each.who.seed * 0.6, how.then, { loop: true, from: each.who.seed, blend: 0.3 })
		}
}

function turns(each: Fighter, now: number): void {
	each.facing = Math.atan2(each.foe!.at.x - each.at.x, each.foe!.at.z - each.at.z)
	each.who.face(now + 0.3, each.facing, 0.3)
}

/** A step toward a foe, aside of whoever of its own side is in the way */
function moves(each: Fighter, foe: Fighter, now: number, step: number, alive: readonly Fighter[], ahead = 1): void {
	const long = Math.hypot(foe.at.x - each.at.x, foe.at.z - each.at.z) || 1
	let [x, z] = [((foe.at.x - each.at.x) / long) * ahead, ((foe.at.z - each.at.z) / long) * ahead]
	for (const other of alive) {
		if (other === each || other === foe) continue
		const [dx, dz] = [each.at.x - other.at.x, each.at.z - other.at.z]
		const near = Math.hypot(dx, dz)
		const room = roomOf(each, other)
		if (near < room && near > 1e-3) [x, z] = [x + (dx / near) * (1 - near / room) * 1.8, z + (dz / near) * (1 - near / room) * 1.8]
	}
	const way = Math.hypot(x, z) || 1
	if (!each.runs) {
		each.runs = true
		each.who.track(now, each.at)
		each.who.play(now, RUN, { loop: true, from: each.who.seed, rate: 0.95 + each.who.seed * 0.15, blend: 0.2 })
	}
	each.at = { x: each.at.x + (x / way) * step, z: each.at.z + (z / way) * step }
	each.who.track(now + STEP, each.at)
	const facing = Math.atan2(x, z)
	if (Math.abs(Math.sin((facing - each.facing) / 2)) > 0.08) {
		each.facing = facing
		each.who.face(now + 0.15, facing, 0.15)
	}
}

function stops(each: Fighter, now: number): void {
	each.runs = false
	each.who.track(now, each.at)
	each.who.play(now, 'Idle_A', { loop: true, from: each.who.seed * 9, blend: 0.18 })
}

/** One blow of a fight: struck, taken, and died of by who is due */
function strikes(film: Film, each: Fighter, foe: Fighter, now: number, fury: number, all: readonly Fighter[]): void {
	const { who } = each
	const roll = (n: number) => chance(who.seed * 613 + each.n * 17 + n * 5)
	each.n++
	const clips = swingsOf(who)
	const clip = clips[Math.floor(roll(1) * clips.length)]
	const { hit, long } = blowOf(who, clip)
	const rate = 0.95 + roll(2) * 0.3
	const speed = shotSpeed(who)
	const leaves = now + hit / rate
	const lands = leaves + (speed ? Math.hypot(foe.at.x - each.at.x, foe.at.z - each.at.z) / speed : 0)
	each.facing = Math.atan2(foe.at.x - each.at.x, foe.at.z - each.at.z)
	who.face(now + 0.2, each.facing, 0.2)
	who.play(now, clip, { rate, then: 'Idle_A', blend: 0.14 })
	each.busy = now + long / rate
	each.ready = each.busy + (0.1 + roll(3) * 0.75) / fury
	const kills = foe.due <= lands && foe.dead === Infinity
	const missed = !kills && roll(4) < 0.12
	blowFx(film, who, foe.who, { begins: now, leaves, lands, miss: missed, volume: 0.65 })
	if (missed || foe.dead <= lands) return
	if (kills) {
		foe.dead = lands
		// (a swing it had begun it does not end)
		for (const one of all) if (one.foe === foe && one !== each) one.foe = undefined
	}
	hurt(film, foe.who, lands, { from: { ...each.at }, kill: kills, heavy: roll(5) < 0.12 ? 0.3 : false, volume: 0.65 })
}
