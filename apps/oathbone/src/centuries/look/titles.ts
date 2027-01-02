/**
 * What is called out in the upper middle of the screen, and in what words: who fell to whom and what was special about it, what came down, whose the
 * objectives are. Worked out from two reports of the match, one after the other, so that it is the same online. `callouts.tsx` shows them
 */
import type { News, Striker } from '../deaths'
import type { MatchTold } from '../report'
import type { Side } from '../numbers'
import { BONE_NAMES, ROADS, sideOfPlayer } from './told'

export interface Title {
	/** One of its own, so that the same is never called out twice */
	id: string
	text: string
	/** Smaller, under it */
	under?: string
	/** Whose good news it is: the player's side's, the other's, or nobody's */
	tone: 'ours' | 'theirs' | 'plain'
	killer?: Striker
	victim?: Striker
	assists?: readonly Striker[]
	/** How much is made of it: 3 for what stops a fight, 1 for a word in passing */
	weight: 1 | 2 | 3
	sound?: string
}

const ROWS = ['', '', 'Double kill', 'Triple kill', 'Quadra kill', 'Penta kill']
const STREAKS = ['', '', '', 'Killing spree', 'Rampage', 'Unstoppable', 'Dominating', 'Godlike', 'Legendary']
export const rowName = (row: number): string => ROWS[Math.min(row, 5)]
export const streakName = (streak: number): string => STREAKS[Math.min(streak, 8)]

/** What a hero's fall is called, the strongest of it first and the rest under it; and the whole side down as a title of its own */
function ofDeath(news: News, me: { player: number; side: Side }, name: (one: Striker) => string): Title[] {
	const { killer, victim, row, streak, ended, gold, first, revenge, ace } = news
	const ours = sideOfPlayer(victim.player) !== me.side
	const tone = ours ? 'ours' : 'theirs'
	const shut = ended ? `Shut down${gold ? ` +${gold} gold` : ''}` : undefined
	const plain =
		victim.player === me.player
			? 'You have been slain'
			: killer?.player === me.player
				? 'You have slain an enemy'
				: ours
					? 'An enemy has been slain'
					: 'An ally has been slain'
	const mine = killer?.player === me.player
	const all = [
		victim.player === me.player && plain,
		first && 'First blood',
		row && row > 1 && rowName(row),
		mine && revenge && 'Revenge',
		shut && 'Shut down'
	].filter((each): each is string => !!each)
	const text = all[0] ?? plain
	const under = [
		...all.slice(1).filter((each) => each !== 'Shut down'),
		shut && (text === 'Shut down' ? gold && `+${gold} gold` : shut),
		!mine && revenge && 'Revenge',
		// (a streak is somebody's: whose is said)
		streak &&
			killer &&
			`${mine ? 'You are' : `${name(killer)} is`} ${streak >= 5 ? streakName(streak).toLowerCase() : `on a ${streakName(streak).toLowerCase()}`}`
	].filter((each): each is string => !!each)
	const special = (row ?? 0) > 2 || first
	return [
		{
			id: `fell ${news.id}`,
			text,
			...(under.length && { under: under.join(' · ') }),
			tone,
			...(killer && { killer }),
			victim,
			...(news.assists && { assists: news.assists }),
			weight: special || mine || victim.player === me.player ? 3 : 2,
			sound: victim.player === me.player ? 'hero-falls' : special ? 'title-slam' : mine ? 'hard-blow' : ours ? 'title-chain-swing' : 'bell-falls'
		},
		...(ace
			? [
					{
						id: `ace ${news.id}`,
						text: 'Ace',
						under: ours ? 'Their whole side is down' : 'Your whole side is down',
						tone,
						weight: 3,
						sound: 'title-slam'
					} satisfies Title
				]
			: [])
	]
}

function ofStructure(news: News, side: Side): Title {
	const { killer, victim, what } = news
	// (of a prize of the land, whose it was is who took it)
	const ours = what === 'gaol' ? !!killer && sideOfPlayer(killer.player) === side : sideOfPlayer(victim.player) !== side
	const said = {
		tower: ours ? ['Enemy tower destroyed'] : ['Your tower is destroyed'],
		gatehouse: ours
			? ['Enemy gatehouse destroyed', 'Giants walk with your waves on that lane']
			: ['Your gatehouse is destroyed', 'Giants walk with their waves on that lane'],
		gaol: ours ? ['Your side slew the Gaol', 'Freed giants walk every lane for you'] : ['They slew the Gaol', 'Freed giants walk every lane for them']
	}[what!]
	return {
		id: `fell ${news.id}`,
		text: said[0],
		...(said[1] && { under: said[1] }),
		tone: ours ? 'ours' : 'theirs',
		...(killer && { killer }),
		weight: 2,
		sound: ours ? 'quest-done' : 'quest-failed'
	}
}

/** What the land and its hours bring, by what two reports differ in */
function ofTheLand(before: MatchTold, now: MatchTold, side: Side): Title[] {
	const titles: Title[] = []
	const say = (id: string, text: string, under: string | undefined, tone: Title['tone'], weight: Title['weight'] = 1, sound?: string) =>
		titles.push({ id: `${id} ${now.time}`, text, ...(under && { under }), tone, weight, ...(sound && { sound }) })
	if (before.next.what !== now.next.what) {
		if (before.next.what === 'wave') say('waves', 'The first wave walks', undefined, 'plain')
		else if (before.next.what === 'night') {
			const { dead } = before
			say(
				'night',
				'Night falls',
				dead ? `The dead walk ${ROADS[dead.lane] ?? 'a lane'}, against ${dead.against === side ? 'you' : 'them'}` : undefined,
				'plain'
			)
		} else say('dawn', 'Day breaks', undefined, 'plain')
	}
	for (const each of ['sworn', 'forsworn'] as const)
		for (const kind of now.bones[each].slice(before.bones[each].length))
			say(
				`bone ${kind}`,
				each === side ? `Your side has the ${BONE_NAMES[kind]}` : `They have the ${BONE_NAMES[kind]}`,
				each === side ? 'Yours until the end of the match' : 'Theirs until the end of the match',
				each === side ? 'ours' : 'theirs',
				2
			)
	const { bone } = now
	if (bone && bone.phase !== before.bone?.phase) {
		if (bone.phase === 'guarded') say('bone wakes', `The ${BONE_NAMES[bone.kind]} is awake`, undefined, 'plain')
		else if (bone.phase === 'carried')
			say(
				'bone carried',
				bone.side === side ? `Your side carries the ${BONE_NAMES[bone.kind]}` : `They carry the ${BONE_NAMES[bone.kind]}`,
				bone.side === side ? undefined : 'Stop them before they are home',
				bone.side === side ? 'ours' : 'theirs'
			)
	}
	if (now.gaol && !before.gaol) say('gaol', 'The Gaol walks the river', undefined, 'plain')
	const { door } = now
	if (door && door.phase !== before.door?.phase) {
		if (door.phase === 'lit') say('door', 'The Last Door burns', 'Stand by it in the middle of the map', 'plain', 2)
		else if (door.phase === 'open')
			say(
				'door open',
				door.side === side ? 'The Last Door is open to you' : 'The Last Door is open to them',
				undefined,
				door.side === side ? 'ours' : 'theirs',
				2
			)
	}
	return titles
}

/** All there is to call out between two reports of a match, in the order it happened */
export function titlesOf(before: MatchTold, now: MatchTold, player: number, name: (one: Striker) => string): Title[] {
	const side = now.heroes.find((hero) => hero.player === player)?.side ?? 'sworn'
	const known = before.news.reduce((most, { id }) => Math.max(most, id), 0)
	return [
		...now.news
			.filter(({ id }) => id > known && !before.news.some((one) => one.id === id))
			.flatMap((news) => (news.what ? [ofStructure(news, side)] : ofDeath(news, { player, side }, name))),
		...ofTheLand(before, now, side)
	]
}

/** Seconds a title stands there: shorter while others wait, and never more waiting than can be read while it is still news */
const STANDS = { alone: 2.8, waited: 1.5, most: 4 }

/** The titles waiting, one shown after the other */
export interface Queue {
	shown?: Title
	since: number
	waiting: Title[]
}
export const emptyQueue = (): Queue => ({ since: 0, waiting: [] })
/** Puts more at the end. Too many: what weighs least goes, the oldest first */
export function enqueue(queue: Queue, titles: readonly Title[]): Queue {
	const waiting = [...queue.waiting, ...titles]
	while (waiting.length > STANDS.most) {
		const least = Math.min(...waiting.map(({ weight }) => weight))
		waiting.splice(
			waiting.findIndex(({ weight }) => weight === least),
			1
		)
	}
	return { ...queue, waiting }
}
/** The queue at a time, in seconds: the next one comes when the one shown has stood long enough. The same object while nothing changes */
export function advance(queue: Queue, now: number): Queue {
	const { shown, since, waiting } = queue
	if (shown && now - since < (waiting.length ? STANDS.waited : STANDS.alone)) return queue
	const [next, ...rest] = waiting
	if (!next) return shown ? { since: now, waiting } : queue
	return { shown: next, since: now, waiting: rest }
}
