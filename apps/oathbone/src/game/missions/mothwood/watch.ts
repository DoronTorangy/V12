/**
 * Malcor's watch in the wood: who stands where and walks which way, the rose lamps, and what an alarm brings. A lamp that goes out is
 * looked at by whoever stands nearest, which leaves a gap where they stood
 */
import { type Entity, entityDied, type Mission, stance, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { ENEMY, PLAYER } from '../../../ids'
import {
	alarmed,
	away,
	byDifficulty,
	calmAgain,
	hunted,
	isSomeone,
	keepWatch,
	lure,
	noticed,
	placeOf,
	reinforce,
	standDown,
	type Watch,
	watching
} from '../../lib/index'
import { freed } from './held'
import { mine } from './places'

interface Station {
	group: string
	type: Folk
	/** A point to stand at, or a path to walk */
	at?: string
	rounds?: string
}

const STATIONS: Station[] = [
	{ group: 'road', type: 'gloomstitch', at: 'firstGuard' },
	{ group: 'clearing', type: 'gloomstitch', rounds: 'clearingRound' },
	{ group: 'clearing', type: 'duskneedle', at: 'clearingGuard' },
	{ group: 'mere', type: 'gloomstitch', at: 'mereGuard' },
	{ group: 'mere', type: 'lampkeeper', rounds: 'shoreEast' },
	{ group: 'mere', type: 'veildancer', rounds: 'shoreWest' },
	{ group: 'isle', type: 'gloomstitch', at: 'isleGuard' },
	{ group: 'isle', type: 'duskneedle', rounds: 'isleRound' },
	{ group: 'row', type: 'gloomstitch', at: 'rowGuard' },
	{ group: 'row', type: 'gloomstitch', rounds: 'rowWest' },
	{ group: 'row', type: 'lampkeeper', rounds: 'rowEast' },
	{ group: 'web', type: 'veildancer', at: 'webGuard' },
	{ group: 'web', type: 'gloomstitch', rounds: 'webRound' },
	{ group: 'nursery', type: 'gloomstitch', at: 'nurseryGuard' },
	{ group: 'nursery', type: 'duskneedle', at: 'nurseryGuard2' },
	{ group: 'nursery', type: 'veildancer', rounds: 'nurseryRound' },
	{ group: 'gate', type: 'gloomstitch', at: 'gateGuard1' },
	{ group: 'gate', type: 'gloomstitch', at: 'gateGuard2' },
	{ group: 'gate', type: 'lampkeeper', rounds: 'gateRound' },
	{ group: 'east', type: 'duskneedle', rounds: 'eastRound' }
]

/** What each sees in: a lampkeeper of Malcor's carries her light with her, and it shows who is faded, as a lamp on its post does */
const SIGHTS: Partial<Record<Folk, Pick<Watch, 'sight' | 'shows'>>> = {
	gloomstitch: { sight: { range: 8.5, angle: 66 } },
	veildancer: { sight: { range: 7.5, angle: 84 } },
	duskneedle: { sight: { range: 11, angle: 44 } },
	lampkeeper: { sight: { range: 4.6 }, shows: true }
}
const LAMP: Pick<Watch, 'sight' | 'shows'> = { sight: { range: 5.4 }, shows: true }
/** Seconds in somebody's sight before they are sure of it */
const NOTICES = { easy: 2, normal: 1.4, hard: 1 }
/** How far a lamp's going out is seen, and how many go to look */
const LURES = { within: 17, count: 1 }
/** Who comes when an alarm lasts this long, once for each group */
const HELP = { after: 12, band: { easy: { gloomstitch: 1 }, normal: { gloomstitch: 1, duskneedle: 1 }, hard: { gloomstitch: 2, duskneedle: 1 } } }
/** Where help comes from: the nearest of them the player has nobody near to */
const COMES_FROM = ['beforeGate', 'veshAcross', 'webGuard', 'southEntry']
const UNSEEN = 20

const patient = (world: World): Pick<Watch, 'notices' | 'calms'> => ({ notices: byDifficulty(world, NOTICES), calms: 11 })

/** While nobody is after them the player's own strike only at what they are told to: nobody is given away by a friend who could not hold back */
function hush(world: World, quiet: boolean): void {
	for (const one of mine(world))
		if (quiet) one.set(stance, 'holdFire')
		else if (one.get(stance) === 'holdFire') one.remove(stance)
}

export function theWatch(mission: Mission) {
	const helped = mission.component<string[]>({ id: 'helped', default: () => [] })

	const helpComes = mission.timer<{ group: string }>({
		id: 'help',
		run(world, { group }) {
			if (!alarmed(world, group) || world.state(helped).includes(group)) return
			const after = mine(world)[0]
			if (!after) return
			const free = COMES_FROM.filter((name) => mine(world).every((one) => away(one.pos, placeOf(world, name)) > UNSEEN))
			const [from] = free.sort((a, b) => away(placeOf(world, a), after.pos) - away(placeOf(world, b), after.pos))
			if (!from) return
			world.setState(helped, [...world.state(helped), group])
			for (const one of reinforce(world, { player: ENEMY, units: byDifficulty(world, HELP.band), at: from, to: after.pos, exact: true }))
				keepWatch(world, [one], { group, ...SIGHTS[one.def.id as Folk]!, ...patient(world) })
			// (said once: after that one knows)
			if (world.state(helped).length === 1) world.dialog.say(PLAYER, { speaker: 'palewing', text: 'mothwood.more', seconds: 2.5 })
		}
	})
	mission.on(noticed, (world, { group }) => {
		hush(world, false)
		world.timers.after(HELP.after, helpComes, { group })
	})

	const calmer = (world: World) => {
		if (world.index.with(watching).size && !world.index.with(hunted).size) hush(world, true)
	}
	mission.on(calmAgain, calmer)
	mission.on(freed, calmer)

	mission.on(entityDied, (world, { entity }) => {
		if (entity.def.id !== 'nightlamp') return
		const near = [...world.index.with(watching)].filter(
			(one) => one.isUnit && one.alive && world.nameOf(one) !== 'vesh' && away(one.pos, entity.pos) < LURES.within
		)
		near.sort((a, b) => away(a.pos, entity.pos) - away(b.pos, entity.pos))
		lure(world, near.slice(0, LURES.count), entity.pos)
	})

	return {
		begin(world: World): void {
			const posted: { group: string; one: Entity }[] = []
			for (const { group, type, at, rounds } of STATIONS) {
				const from = at ? world.map.point(at) : world.map.path(rounds!).at(0)
				const one = world.spawn(type, { at: { x: from.x, z: from.z }, owner: ENEMY, facing: from.facing })
				keepWatch(world, [one], { group, ...SIGHTS[type]!, ...patient(world), ...(rounds && { rounds }) })
				posted.push({ group, one })
			}
			// a lamp calls those who stand nearest to it
			for (const lamp of world.find({ type: 'nightlamp' })) {
				const nearest = posted.reduce((best, each) => (away(each.one.pos, lamp.pos) < away(best.one.pos, lamp.pos) ? each : best))
				keepWatch(world, [lamp], { group: nearest.group, ...LAMP, ...patient(world) })
			}
			hush(world, true)
		},
		/** The wood has turned: those who watched it for Malcor are gone, their lamps see nobody any more */
		end(world: World): void {
			const all = [...world.index.with(watching)]
			standDown(world, all)
			hush(world, false)
			for (const one of all) if (one.isUnit && isSomeone(one)) world.kill(one, undefined, false, 'removed')
		}
	}
}
export type TheWatch = ReturnType<typeof theWatch>
