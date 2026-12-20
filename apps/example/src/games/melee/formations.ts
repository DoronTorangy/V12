/**
 * Melee's own formation, beside the engine's (`rows`, `circle`, `square`): the classic battle line, the fighters in front, those
 * who shoot behind them and the casters (healers, those with no attack) at the back. Picked by the formation button
 * beside the minimap, for every order to a point from then on
 */
import type { Entity, EntityId, FormationDef, Vec2, World } from '@v12-engine/engine'
import { statsOf } from '@v12-engine/engine'

/**
 * Who stands in which row: 0 at the front for those who fight at arm's length, 1 for those who shoot, 2 for casters (those
 * with mana: priests, sorceresses) and those with no attack
 */
function rowOf(world: World, unit: Entity): number {
	if (!unit.def.attacks?.length || (unit.def.stats.mana ?? 0) > 0) return 2
	const reach = statsOf(world, unit).attackRange ?? 0
	return reach <= 1.5 ? 0 : 1
}

/**
 * The battle line: a row of each kind across the way they go, as wide as needs be, the front row the fighters', each
 * row's units in the order they stand side by side so that their ways do not cross
 *
 * @beta
 */
export const battleLine: FormationDef = {
	id: 'battleLine',
	name: 'Battle line',
	points(context) {
		const { world, units, centre, right, spacing, snap } = context
		const rows: Entity[][] = [[], [], []]
		for (const unit of units) rows[rowOf(world, unit)].push(unit)
		const filled = rows.filter((row) => row.length)
		const sideways = (unit: Entity) => (unit.pos.x - centre.x) * right.x + (unit.pos.z - centre.z) * right.z
		const points = new Map<EntityId, Vec2>()
		filled.forEach((row, index) => {
			// the rows a step and a half apart: room to turn and to shoot past those in front
			const back = (index - (filled.length - 1) / 2) * spacing * 1.5
			const members = [...row].sort((a, b) => sideways(a) - sideways(b) || a.id - b.id)
			members.forEach((unit, i) => points.set(unit.id, snap(context.place((i - (members.length - 1) / 2) * spacing, -back))))
		})
		return points
	}
}

/** Melee's formations, beside the engine's */
export const formations: FormationDef[] = [battleLine]
