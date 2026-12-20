/**
 * Beams, tethers and chains, on the rules' side: a mage in the middle, two footmen walking back and forth past him,
 * and a row of dummies for lightning to leap along. The links are the screen's (`./links.look.ts`); here, the rules
 * play one too, every player seeing it (`world.fx` with `toward`), from the command `fx.ray`
 */
import { defineCommand, defineTimer, type Game } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

export const LINK_MAGE_AT = { x: 24, z: 22 }

/** What puts the rules' ray out, set to go off as it is played: a timer, so a save and a replay keep it */
const rayEnds = defineTimer<{ fx: number }>({ id: 'fx.rayEnds', run: (world, { fx }) => world.stopFx(fx, { fade: 0.4 }) })

/** The rules play a ray from the mage to the farthest dummy: an effect drawn between two, sent to every screen */
export const ray = defineCommand('fx.ray', {}, (world) => {
	const mage = [...world.units.values()].find((unit) => unit.def.id === UNIT.mage && unit.alive)
	const dummies = [...world.units.values()].filter((unit) => unit.def.id === UNIT.dummy && unit.alive)
	const far = dummies.sort((a, b) => b.pos.x - a.pos.x)[0]
	if (!mage || !far) return
	const id = world.fx('ray', { on: mage, toward: far, params: { color: '#ffcf6a' } })
	// it lasts as long as the rules say: two seconds
	world.timers.after(2, rayEnds, { fx: id })
})

export const links: ExampleDef = {
	id: 'fx-links',
	category: 'fx',
	title: 'Beams, tethers and chains',
	summary:
		'Effects drawn between two, each end followed as it moves: a beam, a rope that sags, lightning that leaps from one to the next. The footmen walk; the links keep hold. One ray is played by the rules, for every player.',
	tags: ['linkFx', 'ray', 'beam', 'tether', 'chain', 'lightning', 'toward', 'link'],
	map: () => exampleField({ name: 'Field', players: 2 }),
	start: (world) => {
		world.spawn(UNIT.mage, { at: LINK_MAGE_AT, owner: PLAYER })
		// two footmen walking to and fro past the mage
		world.spawn(UNIT.footman, { at: { x: 17, z: 24 }, owner: PLAYER }).order('patrol', { x: 31, z: 24 })
		world.spawn(UNIT.footman, { at: { x: 31, z: 18.5 }, owner: PLAYER }).order('patrol', { x: 17, z: 18.5 })
		// dummies for the chain, in a line
		for (let i = 0; i < 6; i++) world.spawn(UNIT.dummy, { at: { x: 16 + i * 3.2, z: 33 + (i % 2) * 1.2 }, owner: ENEMY })
	},
	source: ['examples/fx/links.ts', 'examples/fx/links.look.ts']
}

/** Registers the command */
export function linksRules(game: Game<any>): void {
	game.command(ray)
	game.timer(rayEnds)
}
