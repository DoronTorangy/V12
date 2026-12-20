import type { AreaShape } from '@v12-engine/engine'
import type { BrushTool } from './MapEditor'

/* The editor's tools by name, for the strip of tools, the panels and the search */

export interface BrushButton {
	brush: BrushTool
	label: string
	hint: string
}

/**
 * The brushes, in their families
 *
 * @beta
 */
export const BRUSH_GROUPS: { name: string; brushes: BrushButton[] }[] = [
	{
		name: 'Height',
		brushes: [
			{ brush: 'raise', label: 'Raise', hint: 'Lifts the land into hills. Hold the button down to go on' },
			{ brush: 'lower', label: 'Lower', hint: 'Sinks the land into valleys' },
			{ brush: 'smooth', label: 'Smooth', hint: 'Evens out bumps' },
			{ brush: 'flatten', label: 'Flatten', hint: 'Brings the land to the height where the stroke began: for bases' },
			{ brush: 'setHeight', label: 'Set height', hint: 'Brings the land to the height set below: I picks the height under the pointer' },
			{ brush: 'noise', label: 'Roughen', hint: 'Bumps and hollows: rough land, rather than smooth hills' },
			{ brush: 'terrace', label: 'Terraces', hint: 'Steps the land into flat shelves, as high apart as set below' },
			{ brush: 'erode', label: 'Erode', hint: 'Weathers the land: what is steep slides down to its foot, as scree, the land kept as much' }
		]
	},
	{
		name: 'Cliffs',
		brushes: [
			{ brush: 'cliffUp', label: 'Cliff up', hint: 'High ground: one level above where the stroke began, behind a cliff' },
			{ brush: 'cliffDown', label: 'Cliff down', hint: 'One level below where the stroke began' },
			{ brush: 'ramp', label: 'Ramp', hint: 'Paint across a cliff edge for a way up. Wider than 4 to be walkable' },
			{ brush: 'unramp', label: 'No ramp', hint: 'Turns a ramp back into a cliff' }
		]
	},
	{
		name: 'Water',
		brushes: [
			{ brush: 'deepWater', label: 'River', hint: 'Deep water: nothing on foot crosses it, flyers do' },
			{ brush: 'shallowWater', label: 'Shallows', hint: 'Water everyone wades through: fords. Nothing is built on it' },
			{ brush: 'dry', label: 'Dry land', hint: 'Takes the water away' },
			{
				brush: 'flood',
				label: 'Flood',
				hint: 'A click fills the land lower than the height set with water, as far as it goes from there: deep a unit below it'
			}
		]
	},
	{
		name: 'Things',
		brushes: [
			{ brush: 'scatter', label: 'Scatter', hint: 'Puts down many at once, like a forest. Strength is how thick it grows' },
			{ brush: 'erase', label: 'Erase', hint: 'Takes away everything under the brush, doodads too, or one kind of thing' }
		]
	}
]

/**
 * The shapes a region is drawn in
 *
 * @beta
 */
export const REGION_SHAPES: { shape: AreaShape['kind']; label: string; hint: string }[] = [
	{
		shape: 'rect',
		label: 'Rectangle',
		hint: 'Drag to mark out a region the rules watch by its name. Click one to pick it, drag its edge to resize it'
	},
	{ shape: 'circle', label: 'Circle', hint: 'Drag out from the middle to mark out a round region. Click one to pick it, drag its edge to resize it' },
	{
		shape: 'polygon',
		label: 'Shape',
		hint: 'Click its corners one after another, and its first again to close it: a region of any shape. Drag a corner of the one picked to move it; Esc lets go of one being marked out'
	}
]

/**
 * The key of each tool of the strip, or of each family of tools, by its id on the strip: a family's picks the one of
 * it used last, and its next one when it is the one picked. Q, W, E and R are the handles' (`GIZMO_KEYS`)
 */
export const TOOL_KEYS: Readonly<Record<string, string>> = {
	'family.height': 'H',
	'family.cliffs': 'C',
	'family.water': 'V',
	'family.things': 'T',
	'family.paint': 'B',
	'family.regions': 'G',
	point: 'P',
	light: 'I',
	effect: 'X',
	path: 'L',
	measure: 'M'
}
