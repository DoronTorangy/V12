/**
 * Formations: a group sent to a point lays itself out as rows, a ring, a filled square or a crowd on the point. The
 * order says which (`formation` of a `move`); the engine gives each unit its place and fits them to their places with
 * the fewest crossings, and those of a formation trade places on the way rather than jostle
 */
import { defineCommand, oneOf, type World, exactMath } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

/** The engine's formations, by id: what the card offers */
export const FORMATIONS = ['rows', 'circle', 'square', 'none'] as const

/** The two points the group goes between, across the field */
const ENDS = [
	{ x: 24, z: 14 },
	{ x: 24, z: 34 }
]

/** Twenty footmen and ten archers, scattered round the first point */
function army(world: World): void {
	for (let i = 0; i < 30; i++) {
		const angle = i * 2.4
		const away = 1.5 + (i % 7) * 0.9
		world.spawn(i < 20 ? UNIT.footman : UNIT.archer, {
			at: { x: ENDS[0].x + exactMath.cos(angle) * away, z: ENDS[0].z + exactMath.sin(angle) * away },
			owner: PLAYER
		})
	}
}

/**
 * Sends the player's units to the far end of the two in a formation: the end that is further from where most of them
 * stand. Through the order command, as a right click would (`world.issue`), so that it is the same order a player gives
 */
export const march = defineCommand('mechanics.march', { formation: oneOf(...FORMATIONS) }, (world, player, { formation }) => {
	const units = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player && unit.isUnit)
	if (!units.length) return
	const middle = units.reduce((sum, unit) => sum + unit.pos.z, 0) / units.length
	const to = Math.abs(middle - ENDS[0].z) < Math.abs(middle - ENDS[1].z) ? ENDS[1] : ENDS[0]
	world.issue({ type: 'order', player, entities: units.map((unit) => unit.id), order: { type: 'move', point: to, formation } })
})

/** Scatters the group again round the first point */
export const scatter = defineCommand('mechanics.scatter', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive && unit.owner === PLAYER) world.kill(unit, undefined, false, 'removed')
	army(world)
})

export const formations: ExampleDef = {
	id: 'mechanics-formations',
	category: 'mechanics',
	title: 'Formations',
	summary:
		'Thirty units sent across the field in rows, a ring, a filled square or no formation at all. Pick one and press March; your own right-clicks take it too, and a right-click drag turns it.',
	tags: ['formation', 'move', 'group', 'rows', 'circle', 'square', 'order'],
	start: (world) => army(world),
	source: ['examples/mechanics/formations.ts', 'examples/mechanics/looks.ts']
}
