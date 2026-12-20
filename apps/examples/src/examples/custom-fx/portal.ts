/**
 * Two portals, on the rules' side: footmen by the first, and a command that sends one through, from whichever portal
 * he is nearer to the other, with a flash at both ends that every player sees (`world.fx`). The portals themselves are
 * the screen's: an effect made in code with a shader of its own (`./portal.look.ts`)
 */
import { defineCommand, type Game, exactMath } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleDef } from '../define'

export const PORTALS = [
	{ x: 18, z: 25 },
	{ x: 30, z: 25 }
] as const

/** A footman steps through: put down at the other portal, walking on out of it, a flash where he left and where he came */
export const stepThrough = defineCommand('customFx.step', {}, (world) => {
	const footmen = [...world.units.values()].filter((unit) => unit.def.id === UNIT.footman && unit.alive)
	const away = (unit: { pos: { x: number; z: number } }, at: { x: number; z: number }) => exactMath.hypot(unit.pos.x - at.x, unit.pos.z - at.z)
	// the one nearest either portal
	const one = footmen.sort((a, b) => Math.min(away(a, PORTALS[0]), away(a, PORTALS[1])) - Math.min(away(b, PORTALS[0]), away(b, PORTALS[1])))[0]
	if (!one) return
	const [from, to] = away(one, PORTALS[0]) < away(one, PORTALS[1]) ? PORTALS : [PORTALS[1], PORTALS[0]]
	world.fx('customFx.warp', { at: { x: one.pos.x, z: one.pos.z } })
	world.place(one, { x: to.x, z: to.z - 0.8 })
	world.fx('customFx.warp', { at: { x: to.x, z: to.z - 0.8 } })
	// on out, a few steps the way he was going
	one.order('move', { x: to.x + (to.x - from.x) * 0.25 + (world.rng.next() - 0.5) * 3, z: to.z - 3 - world.rng.next() * 2 })
})

export const portal: ExampleDef = {
	id: 'custom-fx-portal',
	category: 'custom-fx',
	title: 'Portals (a shader)',
	summary:
		'Two gates, each an effect made in code: a frame, a swirl drawn by a shader of your own, motes drawn in, a light. Send footmen through: the rules move them and play a flash at both ends for every player.',
	tags: ['portal', 'shader', 'MaterialKind', 'make', 'teleport', 'world.fx', 'swirl'],
	environment: 'night',
	start: (world) => {
		for (let i = 0; i < 4; i++)
			world.spawn(UNIT.footman, { at: { x: PORTALS[0].x - 1.5 + (i % 2) * 3, z: PORTALS[0].z - 3 - Math.floor(i / 2) * 1.4 }, owner: PLAYER })
	},
	source: ['examples/custom-fx/portal.ts', 'examples/custom-fx/portal.look.ts', 'examples/custom-fx/kindLite.ts']
}

/** Registers the command */
export function portalRules(game: Game<any>): void {
	game.command(stepThrough)
}
