/**
 * An energy shield, on the rules' side: a warden who takes the blows and heals them as fast, archers round him who
 * shoot at him of themselves. The shield is the screen's: a renderer of the game's own that draws it with a shader of
 * its own and is told of every blow (`./shield.look.ts`)
 */
import { exactMath } from '@v12-engine/engine'
import type { Game } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

export const WARDEN = 'customFxWarden'
export const WARDEN_AT = { x: 24, z: 24 }

export const shield: ExampleDef = {
	id: 'custom-fx-shield',
	category: 'custom-fx',
	title: 'An energy shield (a shader)',
	summary:
		"A bubble drawn by a shader of your own, in WGSL: bright at its rim, a grid crawling over it, and a ripple spreading from every arrow that strikes it. A renderer of the game's own places it on the warden and hears each blow. Change its colour; walk him about.",
	tags: ['shader', 'MaterialKind', 'WGSL', 'renderer', 'RendererFactory', 'shield', 'fresnel', 'ripple'],
	environment: 'dusk',
	map: () => exampleField({ name: 'Ring', players: 2 }),
	start: (world) => {
		world.spawn(WARDEN, { at: WARDEN_AT, owner: PLAYER })
		for (let i = 0; i < 4; i++) {
			const angle = (i / 4) * Math.PI * 2 + 0.4
			world.spawn(UNIT.archer, { at: { x: WARDEN_AT.x + exactMath.cos(angle) * 6.5, z: WARDEN_AT.z + exactMath.sin(angle) * 6.5 }, owner: ENEMY })
		}
	},
	source: ['examples/custom-fx/shield.ts', 'examples/custom-fx/shield.look.ts', 'examples/custom-fx/kindLite.ts']
}

/** Registers the warden: he cannot fall, nor strike back */
export function shieldRules(game: Game<any>): void {
	game.unit({
		id: WARDEN,
		name: 'Warden',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 3000, healthRegen: 200, armor: 40, moveSpeed: 3.5 },
		sight: 12
	})
}
