/**
 * Somebody simple who plays "The Black Accord": clears the ground before the gate and lets the kilnbacks at it, goes from tower to tower on foot
 * with the kilnbacks far behind, sends a few to the south door once somebody has given up, and brings the kilnbacks up again for the inner gate
 */
import { castRange, type Entity, type Vec2, type World } from '@v12-engine/engine'
import { away, order } from '../../src/game/lib/index'
import { CAMP, CHAPEL, GATE, GREAT_GATE, OUTER_Z, SOUTH_DOOR, SQUARE, TOWERS } from '../../src/game/missions/gallowmere/places'
import { isStone } from '../../src/game/missions/gallowmere/types'
import { PLAYER } from '../../src/ids'
import { isOver, mine, quests } from './stonesPlayer'
import { play } from './world'

const foesNear = (world: World, near: Vec2, radius: number) =>
	world
		.query({ near, radius, is: 'enemy', of: PLAYER, kinds: ['unit'] })
		.filter((one) => !one.def.ignored && !isStone(one) && world.nameOf(one) !== 'castellan')

function casts(world: World): void {
	for (const hero of mine(world).filter((one) => one.def.hero)) {
		for (const { id: ability, level } of hero.abilities.filter((state) => state.level > 0 && state.cooldown <= 0)) {
			const def = world.registry.ability(ability)
			const foes = foesNear(world, hero.pos, def.target === 'none' ? 4 : castRange(world, hero, def, level))
			if (foes.length < (def.target === 'unit' ? 1 : 2)) continue
			const { id: target, pos } = foes[0]
			world.issue({ type: 'order', player: PLAYER, entities: [hero.id], order: { type: 'cast', ability, target, point: { x: pos.x, z: pos.z } } })
			break
		}
	}
}
function trains(world: World, second: number): void {
	const pits = world.find({ owner: PLAYER, type: 'slagpit' }).filter((one) => one.alive)
	const pit = pits[(second / 5) % pits.length]
	if (pit && second % 5 === 0) world.issue({ type: 'train', player: PLAYER, building: pit.id, unitType: second % 3 ? 'shardrunner' : 'slagbarrel' })
}
/** The workers dig from the first second */
export function digs(world: World): void {
	const [vein] = world.find({ type: 'goldvein' })
	const hands = world.find({ owner: PLAYER, type: 'ashraker' })
	if (vein) world.issue({ type: 'order', player: PLAYER, entities: hands.map(({ id }) => id), order: { type: 'harvest', target: vein.id } })
}

export interface Way {
	/** Whether some of them go to the south door */
	door?: boolean
	stop?: () => boolean
	watch?: (second: number) => void
}

/** Plays to the end, or to where `stop` says */
export function besieges(world: World, { door = true, stop = () => false, watch = () => {} }: Way = {}): void {
	digs(world)
	for (let second = 0; second < 3000 && !isOver(world) && !stop(); second++) {
		watch(second)
		trains(world, second)
		if (second % 3 !== 0) casts(world)
		else {
			const all = mine(world)
			const beasts = all.filter(({ def }) => def.id === 'kilnback' || def.id === 'kilnhurler')
			const foot = all.filter((one) => !beasts.includes(one) && !(one.def.hero && one.health < one.maxHealth * 0.5))
			const hurt = all.filter((one) => one.def.hero && one.health < one.maxHealth * 0.5)
			const goes = (units: Entity[], to: Vec2) => order(world, units, { type: 'attackMove', point: to })
			const strikes = (units: Entity[], what: Entity | undefined) => what?.alive && order(world, units, { type: 'attack', target: what.id })
			const free = (units: Entity[]) => units.filter((one) => !foesNear(world, one.pos, 9).length)
			const said = quests(world)
			const soldiers = foot.filter((one) => !one.def.hero)
			const middle = soldiers.length ? { x: sum(soldiers, 'x') / soldiers.length, z: sum(soldiers, 'z') / soldiers.length } : CAMP
			if (said.towers === undefined) {
				const before = { x: GATE.x, z: OUTER_Z - 12 }
				goes(free(foot), before)
				if (!foesNear(world, before, 13).length && foot.filter((one) => away(one.pos, before) < 14).length > foot.length * 0.4)
					strikes(beasts, world.named('stone-gate'))
				else order(world, beasts, { type: 'move', point: { x: GATE.x, z: OUTER_Z - 36 } })
			} else if (said.chapel === undefined) {
				const next = [1, 3, 2, 0].map((k) => ({ at: TOWERS[k], tower: world.named(`stone-tower-${k + 1}`) })).find(({ tower }) => tower?.alive)
				const guards = door && said.door === 'open' ? foot.filter((one, i) => !one.def.hero && i % 5 === 0) : []
				const army = foot.filter((one) => !guards.includes(one))
				goes(free(guards), { x: SOUTH_DOOR.x, z: OUTER_Z + 8 })
				if (next) {
					const foes = foesNear(world, next.at, 12).length
					goes(
						free(army).filter((one) => away(one.pos, next.at) > 9),
						{ x: next.at.x + 1, z: next.at.z - 5 }
					)
					if (foes < 3)
						strikes(
							army.filter((one) => away(one.pos, next.at) <= 11),
							next.tower
						)
				}
				order(world, beasts, { type: 'move', point: { x: GATE.x, z: OUTER_Z - 8 } })
			} else {
				const gate = world.named('stone-great-gate')
				const before = { x: GREAT_GATE.x, z: GREAT_GATE.z - 8 }
				if (gate?.alive) {
					goes(free(foot), before)
					if (foesNear(world, before, 12).length < 3) strikes(beasts, gate)
				} else {
					const spot = foesNear(world, SQUARE, 26).length > 4 ? SQUARE : { x: CHAPEL.x, z: CHAPEL.z - 8 }
					goes([...foot, ...beasts], spot)
				}
			}
			// (a queen who runs ahead of her soldiers is a dead one)
			const ahead = foot.filter((one) => one.def.hero && away(one.pos, middle) > 9)
			order(world, ahead, { type: 'move', point: middle })
			// (fired clay does not heal: who is cracked stays well behind, until there is nobody left to be afraid of)
			const safe = foesNear(world, SQUARE, 30).length <= 4 && said.chapel === 'open'
			order(world, hurt, safe ? { type: 'attackMove', point: SQUARE } : { type: 'move', point: { x: middle.x, z: middle.z - 15 } })
		}
		play(world, 1)
	}
}
const sum = (all: readonly Entity[], of: 'x' | 'z') => all.reduce((total, { pos }) => total + pos[of], 0)
