/**
 * What of Adam's kit data cannot say, as the game's code:
 *
 * - Bull Rush (E). While its buff lasts, each tick looks at the way he is going: an enemy ahead of him, within the
 *   rush's sight and cone, makes him run faster (`adamCharging`); once he is within dashing range of it, the rush is
 *   spent and he dashes at it (`rushDash`), and the screens are told (`adamRushed`) to play the dash's clip. The enemy
 *   he was sent at, when it is ahead, is the one; else the nearest ahead
 * - Berserk (R): nothing that holds or slows a unit lands on him while it lasts (an unstoppable unit is still slowed)
 */
import {
	applyBuff,
	defineEvent,
	type Entity,
	exactMath,
	type Game,
	hasBuff,
	isCleansable,
	removeBuff,
	runEffects,
	type System,
	type World
} from '@v12-engine/engine'
import { ADAM_ABILITY, ADAM_BUFF, ADAM_TUNING, rushDash } from './adam'

const { atan2, cos, hypot, sin } = exactMath

/** Adam dashed at an enemy with Bull Rush: every screen plays the dash */
export const adamRushed = defineEvent<{ id: number; target: number }>({ id: 'demo.adamRushed', replicate: 'everyone' })

/** How far a unit must have gone since the last tick to count as running somewhere */
const MOVING = 1e-3

/** The enemy a unit runs at: the nearest ahead of the way it goes, in the rush's sight and cone. None standing still */
export function runningAt(world: World, runner: Entity): Entity | undefined {
	const dx = runner.pos.x - runner.prevPos.x
	const dz = runner.pos.z - runner.prevPos.z
	if (hypot(dx, dz) < MOVING) return undefined
	const heading = atan2(dx, dz)
	const ahead = (other: Entity) => {
		const to = atan2(other.pos.x - runner.pos.x, other.pos.z - runner.pos.z)
		return Math.abs(atan2(sin(to - heading), cos(to - heading))) <= ADAM_TUNING.rush.cone
	}
	// the one he was sent at
	const sent = runner.orders[0]?.init.target
	const chased = typeof sent === 'number' ? world.entities.get(sent) : undefined
	if (chased?.alive && world.areEnemies(runner.owner, chased.owner) && ahead(chased)) return chased
	let best: Entity | undefined
	let nearest = Infinity
	for (const other of world.spatial.query(runner.pos.x, runner.pos.z, ADAM_TUNING.rush.sight)) {
		if (!other.alive || other.hidden || !other.isUnit || !world.areEnemies(runner.owner, other.owner)) continue
		if (!ahead(other)) continue
		const away = hypot(other.pos.x - runner.pos.x, other.pos.z - runner.pos.z)
		if (away < nearest) [best, nearest] = [other, away]
	}
	return best
}

/** The gap between two units, edge to edge */
const gap = (a: Entity, b: Entity) => hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) - a.def.radius - b.def.radius

/** Spends the rush: the dash at `target`, in the name of Bull Rush, and he fights it after */
function dash(world: World, runner: Entity, target: Entity): void {
	removeBuff(world, runner, ADAM_BUFF.adamRushing)
	removeBuff(world, runner, ADAM_BUFF.adamCharging)
	const ability = world.registry.ability(ADAM_ABILITY.adamBullRush)
	runEffects({ world, caster: runner, ability, level: 1, point: { x: target.pos.x, z: target.pos.z }, target }, rushDash)
	world.events.emit(adamRushed, { id: runner.id, target: target.id })
	runner.order('attack', target)
}

const bullRush: System = {
	name: 'demo.bullRush',
	update(world) {
		for (const runner of world.units.values()) {
			if (!runner.alive || !hasBuff(runner, ADAM_BUFF.adamRushing)) continue
			const target = runningAt(world, runner)
			if (!target) continue
			if (gap(runner, target) <= ADAM_TUNING.rush.dashFrom) dash(world, runner, target)
			// running at it: faster, a quarter of a second at a time, kept on while he keeps running at it
			else applyBuff(world, runner, ADAM_BUFF.adamCharging, undefined, runner)
		}
	}
}

/** What Adam's kit adds to the game in code */
export function adamFeats(game: Game<any>): void {
	game.event(adamRushed)
	game.system(bullRush)
	game.before('beforeBuff', (_world, put) => {
		if (!put.cancelled && isCleansable(put.buff) && hasBuff(put.target, ADAM_BUFF.adamBerserking)) put.cancel()
	})
}
