/**
 * The interface examples on the rules' side. An interface is the screen's (`./looks.ts` and the files beside it): the
 * rules here only lay out a camp to look at, two small armies facing each other, and the commands the interfaces'
 * buttons send (charge, lay it out again, gather). Everything the interfaces show they read from the snapshots the
 * screen is sent, and everything they do goes back as a command, as a click on the HUD's own card does
 */
import { defineCommand, exactMath, type Game, point, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleCategory, exampleField } from '../define'

/** Where each side stands */
const OURS = { x: 24, z: 17 }
const THEIRS = { x: 24, z: 32 }

/** The camp: a knight with footmen, archers and a mage on one side; footmen, archers and a knight on the other */
export function camp(world: World): void {
	world.spawn(UNIT.knight, { at: { x: OURS.x, z: OURS.z + 2 }, owner: PLAYER, facing: 0, name: 'hero' })
	world.spawn(UNIT.mage, { at: { x: OURS.x + 3, z: OURS.z - 2.5 }, owner: PLAYER, facing: 0 })
	for (let i = 0; i < 6; i++) world.spawn(UNIT.footman, { at: { x: OURS.x - 3.5 + i * 1.4, z: OURS.z }, owner: PLAYER, facing: 0 })
	for (let i = 0; i < 4; i++) world.spawn(UNIT.archer, { at: { x: OURS.x - 2.1 + i * 1.4, z: OURS.z - 2 }, owner: PLAYER, facing: 0 })
	world.spawn(UNIT.knight, { at: { x: THEIRS.x, z: THEIRS.z - 2 }, owner: ENEMY, facing: Math.PI, name: 'warlord' })
	for (let i = 0; i < 6; i++) world.spawn(UNIT.footman, { at: { x: THEIRS.x - 3.5 + i * 1.4, z: THEIRS.z }, owner: ENEMY, facing: Math.PI })
	for (let i = 0; i < 4; i++) world.spawn(UNIT.archer, { at: { x: THEIRS.x - 2.1 + i * 1.4, z: THEIRS.z + 2 }, owner: ENEMY, facing: Math.PI })
}

/** Both sides at each other, fighting what they meet */
export const charge = defineCommand('gui.charge', {}, (world) => {
	for (const unit of world.units.values()) {
		if (!unit.alive || (unit.owner !== PLAYER && unit.owner !== ENEMY)) continue
		unit.order('attackMove', { x: unit.pos.x, z: unit.owner === PLAYER ? THEIRS.z + 4 : OURS.z - 4 })
	}
})

/** Every unit taken away and the camp laid out again */
export const resetCamp = defineCommand('gui.reset', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	camp(world)
})

/** The player's units gathered round a spot, in a loose ring: what the interfaces' own Gather buttons and keys send */
export const gather = defineCommand('gui.gather', { at: point }, (world, player, { at }) => {
	const mine = world.find({ owner: player }).filter((unit) => unit.alive)
	mine.forEach((unit, i) => {
		const ring = Math.floor(Math.sqrt(i))
		const angle = i * 2.4
		unit.order('move', { x: at.x + exactMath.cos(angle) * ring * 1.3, z: at.z + exactMath.sin(angle) * ring * 1.3 })
	})
})

/** Every map of the interface examples: the camp's field, two sides, a little room round them */
const field = (name: string) => () => exampleField({ name, players: 2 })

/** An example of the category: the camp on a field, its words and its files */
const example = (id: string, title: string, summary: string, tags: string[], files: string[] = []) => ({
	id: `gui-${id}`,
	category: 'gui' as const,
	title,
	summary,
	tags,
	map: field(title),
	start: (world: World) => camp(world),
	source: ['examples/gui/index.ts', 'examples/gui/looks.ts', ...files.map((file) => `examples/gui/${file}`)]
})

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		game.command(charge)
		game.command(resetCamp)
		game.command(gather)
	},
	examples: [
		example(
			'solid',
			'A HUD part in Solid',
			'A part of the HUD written as a Solid component (solid-js/html, no JSX build step) with the client’s kit: each side’s strength as a meter, the selection by type, buttons that select and send.',
			['solid', 'component', 'hud widget', 'kit', 'signals', 'Meter', 'Button', 'html'],
			['solidPart.ts']
		),
		example(
			'html',
			'A HUD part in plain HTML',
			'A roster of your army drawn with plain DOM, no framework: health bars kept up to date, a click on a row selects the unit and looks at it.',
			['html', 'dom', 'mount', 'hud widget', 'roster', 'vanilla', 'ui.watch'],
			['htmlPart.ts']
		),
		example(
			'hud-layout',
			'The HUD rearranged',
			'The HUD’s own parts moved, hidden and restyled while the game runs: the console centred or in the corners, a theme, parts on and off, its size and the minimap’s, or none of it at all.',
			['hud', 'layout', 'console', 'corners', 'theme', 'skin', 'hide', 'scale', 'places'],
			['layout.ts']
		),
		example(
			'plates',
			'Plates over units',
			'The plates over units’ heads, from bars when hurt to a hero card with a face, a level and mana: pick a design and how it is drawn (one canvas, or HTML).',
			['unit hud', 'plates', 'health bar', 'name plate', 'unitHud', 'UnitHudDef', 'nameplate'],
			['plates.ts']
		),
		example(
			'minimap',
			'A minimap of your own',
			'The HUD’s minimap replaced by one drawn on a canvas of your own: the field, the units as dots, the view’s frame; click it to look there. Or keep the client’s and draw a layer on it.',
			['minimap', 'canvas', 'radar', 'map', 'addMinimapLayer', 'replace a part'],
			['minimap.ts']
		),
		example(
			'radial',
			'A radial command menu',
			'Right-click the ground with units selected: a ring of orders opens where you clicked (move, attack there, hold, stop, gather). Your own menu in place of the smart order.',
			['radial', 'pie menu', 'command menu', 'right click', 'orders', 'onRightClick', 'attach'],
			['radial.ts']
		),
		example(
			'own-interface',
			'An interface of your own',
			'The whole HUD gone and an interface of the game’s own in its place: a top bar, a unit card for what is selected, order buttons, and a log of what happened.',
			['custom hud', 'own interface', 'hideHud', 'replace the hud', 'selection', 'card', 'html'],
			['ownInterface.ts']
		),
		example(
			'keys',
			'Keys of your own',
			'Actions of the game’s own on keys the player can rebind: R gathers your army, C makes it cheer, Z looks at the hero. A legend shows the keys; rebind one and it follows.',
			['keys', 'hotkeys', 'actions', 'bindings', 'rebind', 'shortcuts', 'keyboard'],
			['keys.ts']
		)
	]
}
