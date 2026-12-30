/**
 * People who cannot fight: they wait where they are until somebody of the player's comes by, follow whoever is nearest, stop and cower
 * with an enemy at them, and are safe once they are in a region of the map, or beside a unit of that name (a ship, a beast that
 * carries them).
 *
 *     followers(world, world.find({ owner: ALLY, area: 'mill' }), { group: 'millers', of: PLAYER, safe: 'harborGate' })
 *     mission.on(followersFound, (world, { group }) => { … })                       // the first time one of them is found
 *     mission.on(followersSafe, (world, { group, saved, lost }) => { … })           // nobody of the group is out there any more
 *     savedOf(world, 'millers')                                                     // { saved, lost, left }
 *
 * They are to be of a player who is an ally of the one they follow, so that nobody has to command them
 */
import {
	areaShapeOf,
	defineComponent,
	defineEvent,
	edgeDistance,
	type Entity,
	type GamePack,
	inShape,
	moving,
	type PlayerId,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { away, isSomeone, order, placeOf } from './units'

export interface Followers {
	group: string
	of: PlayerId
	/** The region they are safe in, or the name of the unit they are safe beside */
	safe: string
	/** Whether they stay in the world once safe: they go out of sight when left out */
	stay?: boolean
	/**
	 * Whether they go only with somebody on the way to where they are safe, or who stands beside them: an army that marches past to a fight, or away
	 * from there, does not have them running after it. They follow whoever has come near when left out
	 */
	homeward?: boolean
}
interface Group extends Followers {
	/** Everyone still on the way */
	out: number[]
	found: boolean
	saved: number
	lost: number
}

const RULE = {
	/** How near somebody has to come to be followed, and how far off one is lost sight of */
	sees: 7,
	loses: 22,
	/** How near an enemy has to be for them to stop */
	fears: 5,
	/** How near the unit they are to reach they are safe */
	aboard: 3,
	/** How far behind they stay */
	behind: 2.5,
	/** How much farther from where they are safe somebody may go and still be on the way there: to the next of them, a little to the side */
	aside: 4
}

export const followersFound = defineEvent<{ group: string; by: number }>({ id: 'oathbone.followersFound' })
export const followerSafe = defineEvent<{ group: string; unit: number }>({ id: 'oathbone.followerSafe' })
export const followersSafe = defineEvent<{ group: string; saved: number; lost: number }>({ id: 'oathbone.followersSafe' })
const groups = defineComponent<Record<string, Group>>({ id: 'oathbone.followers', default: () => ({}) })
/** Whom each follows */
const leader = defineComponent<number>({ id: 'oathbone.leader' })

export function followers(world: World, units: readonly Entity[], group: Followers): void {
	world.setState(groups, { ...world.state(groups), [group.group]: { ...group, out: units.map(({ id }) => id), found: false, saved: 0, lost: 0 } })
}

/** How many of a group are safe, dead, and still out there */
export function savedOf(world: World, group: string): { saved: number; lost: number; left: number } {
	const { saved = 0, lost = 0, out = [] } = world.state(groups)[group] ?? {}
	return { saved, lost, left: out.length }
}

/** Whether somebody stands about, or walks to a place no farther from where one is safe than they are now themselves */
function goesHome(world: World, who: Entity, one: Entity, safe: string): boolean {
	const told = who.currentOrder
	if (!told) return true
	if (told.type !== 'move' && told.type !== 'follow') return false
	const { point, target } = told.init as { point?: Vec2; target?: number }
	const to = point ?? world.get(target)?.pos
	const home = placeOf(world, safe)
	return !!to && away(to, home) < away(one.pos, home) + RULE.aside
}

function lead(world: World, one: Entity, { of, safe, homeward }: Group): Entity | undefined {
	const before = world.get(one.get(leader))
	const leads = (who: Entity) => !homeward || goesHome(world, who, one, safe)
	if (before?.alive && away(before.pos, one.pos) < RULE.loses && leads(before)) return before
	const near = world
		.query({ near: one, radius: RULE.sees, kinds: ['unit'] })
		.filter((other) => other.owner === of && other.def.attacks?.length && isSomeone(other) && leads(other))
		.sort((a, b) => away(a.pos, one.pos) - away(b.pos, one.pos) || a.id - b.id)[0]
	if (near) one.set(leader, near.id)
	else if (before || one.get(leader) !== undefined) one.remove(leader)
	return near
}

function goOn(world: World, one: Entity, group: Group): Entity | undefined {
	const { of } = group
	const first = lead(world, one, group)
	const afraid = world
		.query({ near: one, radius: RULE.fears, is: 'enemy', of, kinds: ['unit'] })
		.some((foe) => foe.def.attacks?.length && !world.player(foe.owner).neutral)
	const going = one.currentOrder?.type === 'follow'
	// (who has caught up stands about with no order: only such a one steps aside, and five who do not hold their leader fast)
	const caughtUp = !!first && one.get(moving)?.status !== 'moving' && away(first.pos, one.pos) <= RULE.behind
	if (!first || afraid || caughtUp) {
		if (going) world.issue({ type: 'stop', player: one.owner, entities: [one.id] })
	} else if (!going && away(first.pos, one.pos) > RULE.behind) order(world, [one], { type: 'follow', target: first.id })
	return first
}

const system = {
	name: 'oathbone.followers',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		for (const group of Object.values(world.state(groups))) {
			if (!group.out.length) continue
			const shape = areaShapeOf({ region: group.safe }, world.map.regions)
			const carrier = world.named(group.safe)
			const isSafe = (one: Entity) => (carrier ? edgeDistance(one, carrier) <= RULE.aboard : !!shape && inShape(shape, one.pos))
			const next = { ...group, out: [] as number[] }
			for (const id of group.out) {
				const one = world.get(id)
				if (!one?.alive) {
					next.lost++
					continue
				}
				if (next.found && isSafe(one)) {
					next.saved++
					one.remove(leader)
					world.events.emit(followerSafe, { group: group.group, unit: id })
					if (group.stay) world.issue({ type: 'stop', player: one.owner, entities: [id] })
					else world.setHidden(one, true)
					continue
				}
				next.out.push(id)
				const first = goOn(world, one, group)
				if (!first || next.found) continue
				next.found = true
				world.events.emit(followersFound, { group: group.group, by: first.id })
			}
			world.setState(groups, { ...world.state(groups), [group.group]: next })
			if (!next.out.length) world.events.emit(followersSafe, { group: group.group, saved: next.saved, lost: next.lost })
		}
	}
}

export const followersPack: GamePack = {
	id: 'oathbone.followers',
	components: [groups, leader],
	events: [followersFound, followerSafe, followersSafe],
	systems: [system]
}
