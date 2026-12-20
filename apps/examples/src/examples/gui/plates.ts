/**
 * The plates over units' heads, set while the game runs (`client.unitHud`): a plate is a column of widgets (bars,
 * words, a face, a badge, a ring) and a def picks one for whom and when (`UnitHudDef`). Each design below is set on
 * every unit type of the camp (`client.unitHud.defs.set`); how they are drawn is the defaults' (`client.unitHud.look`):
 * on the canvas over the picture, or as HTML elements
 */
import type { GameClientApi, UnitHudDef } from '@v12-engine/client'
import { UNIT } from '../common/units'

/** The camp's unit types, which the designs are set on */
const TYPES = [UNIT.footman, UNIT.archer, UNIT.mage, UNIT.knight]

/** A unit's name as its plate says it: the knights by their own */
const nameOf = (unit: { def: { name: string }; state: { name?: string } }) =>
	unit.state.name === 'hero' ? 'Sir Aldwin' : unit.state.name === 'warlord' ? 'The Warlord' : unit.def.name

/** The designs to pick from, by their names in the example's select */
export const DESIGNS: Record<string, UnitHudDef> = {
	// a thin bar, only while hurt (and while selected or hovered), as most RTS games do
	'Bars when hurt': {
		plates: [
			{ when: { selected: true }, show: 'always', items: [{ bar: 'health', width: 46, height: 5, ghost: { seconds: 0.5 } }] },
			{ show: 'hurt', items: [{ bar: 'health', width: 46, height: 5, ghost: { seconds: 0.5 } }] }
		]
	},
	// a name over a bar with ticks every 100 points, always
	'Name and bar': {
		plates: [
			{
				show: 'always',
				items: [
					{ text: nameOf, size: 11, color: 'owner', bold: true },
					{ bar: 'health', width: 64, height: 7, ticks: 100, ghost: { seconds: 0.6 } }
				]
			}
		]
	},
	// the full card: a face, the name, the level, health with its points and mana; enemies get a plain bar
	'Hero card': {
		plates: [
			{
				when: { relation: ['self', 'ally'] },
				show: 'always',
				items: [
					{
						row: [
							{ portrait: true, size: 28, border: 'owner', shape: 'circle' },
							{
								column: [
									{ text: nameOf, size: 12, color: 'owner', bold: true },
									{ bar: 'health', width: 86, height: 8, label: 'value', ghost: { seconds: 0.6 } },
									{ bar: 'mana', width: 86, height: 3 }
								]
							},
							{ badge: (unit) => unit.level ?? 1, size: 16 }
						],
						gap: 4
					}
				]
			},
			{
				show: 'always',
				items: [
					{ text: nameOf, size: 11, color: 'owner' },
					{ bar: 'health', width: 64, height: 6 }
				]
			}
		]
	},
	// a ring round a dot, filling as health is lost: small and clean
	Rings: { plates: [{ show: 'always', items: [{ ring: 'health', size: 18, width: 3 }] }] },
	// names alone, no bars at all
	'Names only': { plates: [{ show: 'always', items: [{ text: nameOf, size: 12, color: 'owner', bold: true }] }] }
}

/** Sets a design on every type of the camp */
export function setDesign(client: GameClientApi, name: string): void {
	const def = DESIGNS[name]
	if (!def) return
	for (const type of TYPES) client.unitHud.defs.set(type, def)
}

/** The plates as the types' own again, drawn on the canvas */
export function restorePlates(client: GameClientApi): void {
	for (const type of TYPES) client.unitHud.defs.set(type, undefined)
	client.unitHud.look.render = 'canvas'
}
