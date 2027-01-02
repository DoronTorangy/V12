/**
 * What the match comes to next and when: the Oathbones at their dawns, the dead at nightfall, the Gaol, the Last Door. Their hours are the same in every
 * match (`numbers.ts`), so a clock is enough to say them; what is going on already is in the report
 */
import { BONES, DAY, DOOR, GAOL, LONG_NIGHT, MARCH, type Side } from '../numbers'
import type { MatchTold } from '../report'
import { BONE_NAMES, clock, ROADS } from './told'

export interface Objective {
	id: 'bone' | 'march' | 'gaol' | 'door'
	name: string
	picture: string
	/** Seconds until it comes, where it is not there yet */
	in?: number
	/** What stands in the place of the seconds while it is there */
	now?: string
	/** It is soon, or there: made more of */
	stage: 'later' | 'soon' | 'now'
	/** Whose it is at the moment, where it is anybody's */
	side?: Side
	/** What it is and what to do about it */
	says: string
}

/** Seconds from a day's first light until night falls */
export const DUSK = DAY.length * ((DAY.dusk - DAY.dawn) / 24)
const SOON = 60

/** What to do about each guardian, in a few words */
const TRICKS = {
	salt: 'Put out its lantern to hurt it.',
	ember: 'Heat it with blows, then lead it into the river.',
	storm: 'When you are marked, stand by a mast.',
	dusk: 'Carry the lamp to the one that throws a shadow.'
}
const stageOf = (left: number): Objective['stage'] => (left <= SOON ? 'soon' : 'later')
/** The next of these hours */
const nextOf = (hours: readonly number[], time: number): number | undefined => hours.find((at) => at > time)

/** The nights the Gaol walks, by when it comes up */
const GAOL_HOURS = Array.from({ length: 12 }, (_, day) => day * DAY.length + DUSK + GAOL.after).filter(
	(at) => at >= GAOL.from && at < LONG_NIGHT.from + DAY.length
)
/** The nightfalls of a match; in the Long Night the dead come again and again */
const MARCHES = [
	...Array.from({ length: 12 }, (_, day) => day * DAY.length + DUSK).filter((at) => at < LONG_NIGHT.from),
	...Array.from({ length: 60 }, (_, i) => LONG_NIGHT.from + i * MARCH.lateEvery)
]

function bone({ time, bone }: MatchTold, pits: number): Objective | undefined {
	const base = { id: 'bone', picture: '/images/icons/centuries/oathbone.webp' } as const
	if (bone) {
		const name = BONE_NAMES[bone.kind]
		const where = bone.z > pits ? 'the upper pit' : 'the lower pit'
		if (bone.phase === 'soon')
			return {
				...base,
				name,
				in: bone.in,
				stage: 'soon',
				says: `Wakes in ${where}. ${TRICKS[bone.kind]} Carry the bone home, and your side keeps its strength.`
			}
		if (bone.phase === 'guarded') return { ...base, name, now: 'Awake', stage: 'now', says: `In ${where}. ${TRICKS[bone.kind]}` }
		if (bone.phase === 'loose')
			return { ...base, name, now: clock(bone.in ?? 0), stage: 'now', says: 'It lies on the ground. Walk over it to take it up, and carry it home.' }
		return {
			...base,
			name,
			now: 'Carried',
			stage: 'now',
			side: bone.side,
			says: 'Whoever carries it is slower, and seen by everybody, until it is home.'
		}
	}
	const at = nextOf(BONES.dawns, time)
	if (at === undefined) return undefined
	return {
		...base,
		name: 'Oathbone',
		in: at - time,
		stage: stageOf(at - time),
		says: 'A guardian wakes in one of the two pits. Which one is told a minute before.'
	}
}

function march({ time, dead }: MatchTold, side: Side | undefined): Objective | undefined {
	const at = nextOf(MARCHES, time)
	if (at === undefined) return undefined
	const says = dead
		? `${dead.size} dead gather on ${ROADS[dead.lane] ?? 'a lane'}, against ${dead.against === side ? 'you' : 'them'}.`
		: 'At nightfall the dead of the day walk, on the lane where most fell, against the side that felled more.'
	return {
		id: 'march',
		name: 'Dead March',
		picture: '/images/folk/rendling.webp',
		in: at - time,
		stage: stageOf(at - time),
		...(dead && { side: dead.against === 'sworn' ? 'forsworn' : 'sworn' }),
		says
	}
}

function gaol({ time, gaol }: MatchTold): Objective | undefined {
	const base = { id: 'gaol', name: 'The Gaol', picture: '/images/folk/dreadhulk.webp' } as const
	if (gaol)
		return {
			...base,
			now: `${Math.round(gaol.health * 100)}%`,
			stage: 'now',
			says: 'It walks the river until dawn. Slay it, and freed giants walk every lane for your side.'
		}
	const at = nextOf(GAOL_HOURS, time)
	return at === undefined
		? undefined
		: {
				...base,
				in: at - time,
				stage: stageOf(at - time),
				says: 'A prison that walks the river by night and swallows who comes near. Slay it, and freed giants walk every lane for your side.'
			}
}

function door({ time, door }: MatchTold, side: Side | undefined): Objective | undefined {
	const base = { id: 'door', name: 'The Last Door', picture: '/images/icons/centuries/last_door_lit.webp' } as const
	if (door?.phase === 'open')
		return {
			...base,
			now: clock(door.in),
			stage: 'now',
			side: door.side,
			says:
				door.side === side
					? 'Walk into an arch: you are gone for a minute, and the Host takes that lane for your side.'
					: 'It is open to them. Whoever walks in sends the Host down that lane.'
		}
	if (door?.phase === 'lit')
		return {
			...base,
			now: door.side ? `${Math.round((door.part ?? 0) * 100)}%` : clock(door.in),
			stage: 'now',
			side: door.side,
			says: 'Stand by it in the middle of the map with nobody of the other side there, and it opens to you.'
		}
	const at = nextOf(DOOR.at, time)
	return at === undefined
		? undefined
		: {
				...base,
				in: at - time,
				stage: stageOf(at - time),
				says: 'It lights up in the middle of the map. The side that holds the ground by it may send one through, for the Host.'
			}
}

/** What is there now and what comes next, the soonest first. `pits`: the line between the two pits */
export function objectivesOf(match: MatchTold, side: Side | undefined, pits: number): Objective[] {
	const order = { now: 0, soon: 1, later: 1 }
	return [bone(match, pits), march(match, side), gaol(match), door(match, side)]
		.filter((one): one is Objective => !!one)
		.sort((a, b) => order[a.stage] - order[b.stage] || (a.in ?? 0) - (b.in ?? 0))
}

/** The hour as a part of the day or the night that is on: what is left of it, 0 to 1 */
export function hourOf(time: number): { night: boolean; left: number; in?: number } {
	if (time >= LONG_NIGHT.from) return { night: true, left: 1 }
	const into = time % DAY.length
	return into < DUSK
		? { night: false, left: (DUSK - into) / DUSK, in: DUSK - into }
		: { night: true, left: (DAY.length - into) / (DAY.length - DUSK), in: DAY.length - into }
}
