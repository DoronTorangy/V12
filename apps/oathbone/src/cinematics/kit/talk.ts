/**
 * Lines, and people who say them. A line said by somebody who is in the film is seen to be said: the mouth goes with its words, they look at
 * who they speak to, their hands go with it; the others look round to them and take it in. All of that is worked out once the whole
 * film is known (`planLines`), from the words, and is the same every time it plays
 */
import { type MessageRef, toMessage } from '@v12-engine/engine'
import { HEROES } from '../../cast'
import { CLIP_OF, GESTURES, type Regard, SEEN } from './acting'
import type { Actor } from './actor'
import type { Film } from './film'
import { seenAt } from './sight'
import { chance, clamp, off, RADIANS } from './sums'
import { gesturesFor, readingTime, type Syllable, syllablesOf, spokenFor } from './words'

/** How a line is said, where its words do not tell */
export interface LineHow {
	/** Seconds it shows: as long as it takes to read when left out. It ends sooner where the next one begins */
	seconds?: number
	/** Who it is said to, or where the speaker looks: whom they name, else who spoke before, else who answers */
	to?: Regard | null
	/**
	 * What the body does with it, one or several after another: `point`, `openHand`, `bothHands`, `fist`, `stop`, `waveAway`, `ownBreast`, `shrug`,
	 * `shakeHead`, `nod`, `leanIn`, `lookDown`, `lookAway`, or any clip of acting by its name without `Talk_`. Chosen by the words when left out, none
	 * for `false` (they kneel, they carry somebody: the clip says enough)
	 */
	gesture?: string | readonly string[] | false
	/** How loud: 0.5 a whisper, 1.4 a shout. Told by an exclamation mark when left out */
	loud?: number
	/** The others do not look round to it (it is said aside, or they must not) */
	unheard?: boolean
	/** The body does not turn: only the head */
	stands?: boolean
	/** Seconds after the line before, in `talk`: a third of one when left out. Under 0 they are cut short */
	after?: number
}

/** A line of a film */
export interface Line {
	at: number
	until: number
	speaker: string
	words: string
	how: LineHow
	/** Who of the film's people says it: nobody for a voice from outside the picture */
	actor?: Actor
	said: Syllable[]
	planned?: boolean
}

/**
 * A line said at a second of the film, by an actor or by a speaker's id (then by whoever of the film's people is of that type). Shown as the
 * game shows its lines. `how`: the seconds it shows, or `LineHow`. Gives the second it ends. A film started later has missed it
 */
export function line(film: Film, at: number, speaker: string | Actor, text: string | MessageRef, how: number | LineHow = {}): number {
	const told: LineHow = typeof how === 'number' ? { seconds: how } : how
	const id = typeof speaker === 'string' ? speaker : (speaker.type ?? 'warden')
	const words = typeof text === 'string' ? text : (film.cut.stage?.words?.(text) ?? toMessage(text).key)
	const said: Line = { at, until: at + (told.seconds ?? readingTime(words)), speaker: id, words, how: told, said: [] }
	if (typeof speaker !== 'string') said.actor = speaker
	film.lines.push(said)
	// (a skipped film ends its lines with it: nothing to say about that)
	film.at(at, () => void film.cut.say(id, text, said.until - film.time).catch(() => {}))
	return said.until
}

/**
 * People speaking with each other from a second of the film on, line after line, each as long as it takes to read: `[who, words, how]`. Gives
 * the second each begins and ends, to cut by
 */
export function talk(
	film: Film,
	at: number,
	lines: readonly (readonly [who: string | Actor, words: string | MessageRef, how?: LineHow])[]
): [from: number, until: number][] {
	let from = at
	return lines.map(([who, words, how = {}], i) => {
		if (i) from += how.after ?? 0.33
		const span: [number, number] = [from, line(film, from, who, words, how)]
		from = span[1]
		return span
	})
}

/** Metres a line is heard: those nearer look round to who says it */
const HEARD = 11
/** How many who have no name look round at most */
const MOST = 6

/** Has everybody act the lines of a film: the lines not planned yet, in the order they are said */
export function planLines(film: Film): void {
	const lines = film.lines.sort((a, b) => a.at - b.at)
	const named = new Set(lines.map((each) => each.actor ?? whoIs(film, each)).filter((each) => !!each))
	const done = new Map<Actor, string>()
	lines.forEach((said, i) => {
		if (said.planned) return
		said.planned = true
		const next = lines[i + 1]
		// (two lines never wait for each other: the one before makes way)
		if (next && next.at < said.until) said.until = Math.max(next.at - 0.02, said.at + 0.3)
		const speaker = (said.actor ??= whoIs(film, said))
		if (!speaker) return
		const { at, until, words, how } = said
		const world = film.world(at)
		said.said = syllablesOf(words, until - at)
		const loud = how.loud ?? (/!/.test(words) ? 1.25 : 1)
		speaker.acting.speaks(at, until, said.said, loud)

		const to = how.to === undefined ? spokenTo(film, lines, i, speaker) : how.to
		const lens = towardLens(film, speaker, at, until)
		if (to !== undefined) speaker.acting.looksAt(at - 0.15, to, lens)
		if (to && !how.stands) turnTo(speaker, world, film.world(until), to, lens)

		// the hands
		const wanted =
			how.gesture === false
				? []
				: typeof how.gesture === 'string'
					? [how.gesture]
					: (how.gesture ?? chosen(words, i, done.get(speaker), speaker.idle(world)))
		const over = at + Math.min(spokenFor(said.said) + 0.35, until - at)
		wanted.forEach((gesture, n) => {
			const long = (over - at) / wanted.length
			const from = at + 0.12 + long * n
			gestureOf(film, speaker, gesture, from, Math.max(from + 0.9, from + Math.min(long, 3.4)), how.gesture === undefined)
			done.set(speaker, gesture)
		})

		// who hears it
		if (how.unheard) return
		const place = speaker.place(world)
		const far = (actor: Actor) => Math.hypot(actor.place(world).x - place.x, actor.place(world).z - place.z)
		const near = film.actors
			.filter((each) => each !== speaker && each.eyes > 0 && each.seen(world) && !each.down(world) && far(each) < HEARD)
			.sort((a, b) => far(a) - far(b))
		const hearing = [...near.filter((each) => named.has(each)), ...near.filter((each) => !named.has(each)).slice(0, MOST)]
		hearing.forEach((each, n) => {
			const late = 0.12 + chance(i * 31 + n * 7) * 0.45
			const known = named.has(each)
			each.acting.looksAt(at + late, speaker)
			if (each === to && !how.stands) turnTo(each, world + late, film.world(until), speaker)
			const takes = chance(i * 17 + n * 5)
			if (each === to && /!/.test(words)) each.acting.gesture(at + 0.35, at + 1.9, 'flinch', 0.9)
			else if (known && takes < 0.4) each.acting.gesture(mid(at, until, 0.75), mid(at, until, 0.75) + 1.2, 'heed')
			else if (known && takes < 0.6) each.acting.gesture(mid(at, until, 0.3), until + 0.6, 'tilt')
			// (once nobody has spoken for a while, they are themselves again)
			if (!next || next.at > until + 4) each.acting.looksAt(until + 1.6 + late * 2, null)
		})
		if (!next || next.at > until + 4) speaker.acting.looksAt(until + 1.8, null)
	})
}

const mid = (a: number, b: number, t: number) => a + (b - a) * t

/** Who of the film's people says a line: of the speaker's type, there to be seen, the nearest to where the camera looks */
function whoIs(film: Film, { speaker, at }: Line): Actor | undefined {
	const world = film.world(at)
	const all = film.actors.filter(({ type }) => type !== undefined && (type === speaker || type === SPEAKS_AS[speaker]))
	return all.find((each) => each.seen(world)) ?? undefined
}
/** The unit types of the speakers who are none by their own name (`cast.ts`) */
const SPEAKS_AS: Record<string, string> = {
	pell: 'netmender',
	dama: 'kiln_mother',
	hearthmother: 'kiln_mother',
	warden: 'shoalguard',
	raider: 'shardrunner'
}

const NAMES = new Map(Object.entries(HEROES).map(([type, { name }]) => [name, type]))

/** Whom a line is said to: whom it names, else who spoke before, else who answers, else whoever of the named is near */
function spokenTo(film: Film, lines: readonly Line[], i: number, speaker: Actor): Actor | undefined {
	const world = film.world(lines[i].at)
	const here = (actor: Actor | undefined) => {
		if (!actor || actor === speaker || !actor.seen(world)) return undefined
		const [a, b] = [actor.place(world), speaker.place(world)]
		return Math.hypot(a.x - b.x, a.z - b.z) < 25 ? actor : undefined
	}
	for (const [name, type] of NAMES) {
		// (a name set off by a comma or a full stop is a call, not talk of somebody)
		if (!new RegExp(`(^|[,.] )${name}[,.!?]`).test(lines[i].words)) continue
		const called = here(film.actors.find((each) => each.type === type && each.seen(world)))
		if (called) return called
	}
	for (let j = i - 1; j >= 0 && lines[j].until > lines[i].at - 8; j--) if (here(lines[j].actor)) return lines[j].actor
	for (let j = i + 1; j < lines.length && lines[j].at < lines[i].until + 6; j++) {
		const answers = here(lines[j].actor ?? whoIs(film, lines[j]))
		if (answers) return answers
	}
	const near = film.actors.filter((each) => each.type && Object.hasOwn(HEROES, each.type) && here(each))
	const far = (actor: Actor) => Math.hypot(actor.place(world).x - speaker.place(world).x, actor.place(world).z - speaker.place(world).z)
	return near.sort((a, b) => far(a) - far(b)).find((each) => far(each) < 9)
}

/** Has somebody who stands about turn their body toward another whom their head alone would not reach */
function turnTo(actor: Actor, world: number, until: number, to: Regard, lens?: number): void {
	const place = actor.place(world)
	const other = 'acting' in to ? to.place(world) : to
	const yaw = Math.atan2(other.x - place.x, other.z - place.z)
	const facing = actor.facing(world)
	const away = off(yaw, facing)
	const goes = (at: number) =>
		Math.hypot(actor.place(at).x - place.x, actor.place(at).z - place.z) > 0.05 || Math.abs(off(actor.facing(at), facing)) > 0.05
	if (Math.abs(away) < 55 * RADIANS || !actor.idle(world) || goes(world + 0.8) || goes(until)) return
	const goal = yaw - Math.sign(away) * 28 * RADIANS
	const turned = lens === undefined ? goal : lens + clamp(off(goal, lens), -SEEN, SEEN)
	if (Math.abs(off(turned, facing)) > 8 * RADIANS) actor.face(world + 0.75, turned, 0.7)
}

/**
 * The heading from who says a line to the camera, where the picture is of them and they face it: they do not turn their back to it to speak. Not
 * for a close shot that finds its own side (`Film.close`): that one goes round to their face
 */
function towardLens(film: Film, speaker: Actor, at: number, until: number): number | undefined {
	const overlap = (shot: Film['shots'][number], next = film.shots[film.shots.indexOf(shot) + 1]) =>
		Math.min(until, shot.until, next?.from ?? Infinity) - Math.max(at, shot.from)
	const [shot] = [...film.shots].sort((a, b) => overlap(b) - overlap(a))
	if (!shot || shot.finds || overlap(shot) <= 0) return undefined
	const time = clamp((Math.max(at, shot.from) + Math.min(until, shot.until)) / 2, at, until)
	const world = film.world(time)
	const lens = film.lensAt(shot, time)
	const place = speaker.place(world)
	const seen = seenAt(lens, { ...place, y: film.ground(place.x, place.z) + speaker.high(world) + speaker.eyesAt(world) })
	if (seen.ahead < 0.2 || seen.ahead > 14 || Math.abs(seen.across) > 1 || Math.abs(seen.up) > 1.2) return undefined
	const toward = Math.atan2(lens.eye.x - place.x, lens.eye.z - place.z)
	return Math.abs(off(toward, speaker.facing(film.world(at)))) < 100 * RADIANS ? toward : undefined
}

/** What the head does alone, for who has their hands full or is on their knees */
const HEAD = ['shakeHead', 'nod', 'lookDown']
/** The gestures of a line nobody chose any for: by its words, a second one for a long line, never the same twice in a row */
function chosen(words: string, i: number, before: string | undefined, free: boolean): string[] {
	const fits = gesturesFor(words).filter((each) => free || HEAD.includes(each))
	const fit = (fits.length ? fits : ['nod']).filter((each) => each !== before)
	const pick = (n: number, from: readonly string[]) => from[Math.floor(chance(i * 13 + n * 5 + words.length) ** 1.6 * from.length)]
	const first = pick(1, fit)
	const count = words.split(/\s+/).length
	if (count < 10) return first ? [first] : []
	const second = pick(
		2,
		['openHand', 'nod', 'leanIn', 'bothHands', 'shakeHead', 'ownBreast'].filter((each) => each !== first && (free || HEAD.includes(each)))
	)
	return [first, second].filter((each) => !!each)
}

/** One gesture: the clip made for it where the model has one and they stand about, else a turn of their bones */
function gestureOf(film: Film, actor: Actor, gesture: string, from: number, until: number, chosen: boolean): void {
	const world = film.world(from)
	const name = CLIP_OF[gesture] ?? gesture[0].toUpperCase() + gesture.slice(1)
	const { clips } = actor.prop
	const clip = [`Talk_${name}`, `Free_${name}`, gesture].find(
		(each) => clips.includes(each) && (each !== `Free_${name}` || /^Free_/.test(actor.moment(world)?.clip ?? ''))
	)
	if (clip && actor.idle(world)) {
		const rest = actor.moment(world)?.clip ?? 'Idle_A'
		const long = actor.prop.seconds(clip) ?? 1.5
		// (what the film has them do next goes before a gesture of theirs)
		const then = actor.marks.find((mark) => mark.at > world)
		if (!then || then.at > world + long * 0.8)
			return void actor.play(world, clip, { then: rest, blend: 0.25, rate: clamp(long / (until - from), 0.8, 1.25) })
	}
	if (!Object.hasOwn(GESTURES, gesture)) {
		if (!chosen) film.notes.push({ at: from, note: `${actor.type ?? 'somebody'} has no clip and no turn for the gesture "${gesture}"` })
		return
	}
	actor.acting.gesture(from, until, gesture, 0.85 + actor.seed * 0.15)
}
