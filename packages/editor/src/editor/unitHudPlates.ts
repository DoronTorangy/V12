import type { UnitHudDef, UnitHudPlate } from '@v12-engine/client'
import { widgetKind } from '@v12-engine/client/common'

/*
 * The plates of a unit's HUD as the Unit HUD panel edits them (indicators-plan U5; its model is `createUnitHudModel`): a unit's HUD as data, its plates and the widgets of each as a tree
 * by path (`'2'`, `'2.0'`: the third item, its first child), changed by path (add, remove, move, set a field), and the
 * fields each kind of widget has, for the panel to draw a control of the kit's for each.
 */

/**
 * A widget of a plate, as a def has it: a gap where it is `false` or `null`
 *
 * @beta
 */
export type Widget = UnitHudPlate['items'][number]

/** Widgets that hold others, by the field their list is in */
const CONTAINERS = ['row', 'column', 'stack'] as const

/**
 * Which plate of a def: its place among the plates, or the one past `within`
 *
 * @beta
 */
export type PlateKey = number | 'far'

/**
 * A widget as it is in a plate: not a gap (`false`, `null`)
 *
 * @beta
 */
export type PlacedWidget = Exclude<Widget, false | null | undefined>

/**
 * The plates of a def as a list: one plate is a list of one
 *
 * @internal
 */
export const platesOf = (def: UnitHudDef): readonly UnitHudPlate[] => (Array.isArray(def.plates) ? def.plates : [def.plates as UnitHudPlate])

/**
 * A plate of a def by its key: none where it has no such plate
 *
 * @beta
 */
export const plateOf = (def: UnitHudDef, key: PlateKey): UnitHudPlate | undefined => (key === 'far' ? (def.far ?? undefined) : platesOf(def)[key])

/**
 * The list of a container widget
 *
 * @internal
 */
export const childrenOf = (widget: PlacedWidget): Widget[] | undefined => {
	for (const kind of CONTAINERS) if (kind in widget) return (widget as unknown as Record<string, Widget[]>)[kind]
	return undefined
}

/**
 * A widget at a path of a plate's items
 *
 * @internal
 */
export function widgetAt(items: readonly Widget[], path: string): PlacedWidget | undefined {
	let list: readonly Widget[] | undefined = items
	let found: Widget | undefined
	for (const step of path.split('.')) {
		found = list?.[Number(step)]
		if (!found) return undefined
		list = childrenOf(found)
	}
	return found || undefined
}

/** The list a path's widget is in, and its place in it */
function placeOf(items: Widget[], path: string): { list: Widget[]; index: number } | undefined {
	const steps = path.split('.').map(Number)
	const index = steps.pop()!
	let list: Widget[] | undefined = items
	for (const step of steps) {
		const widget: Widget | undefined = list?.[step]
		list = widget ? childrenOf(widget) : undefined
	}
	return list ? { list, index } : undefined
}

/**
 * A def to change: a copy of it all, the one given untouched
 *
 * @internal
 */
export const copyDef = (def: UnitHudDef): UnitHudDef => structuredClone(def)

/** The plate of a def copy to change: one plate is made a list of one where a second is asked for elsewhere */
function plateToChange(def: UnitHudDef, key: PlateKey): UnitHudPlate | undefined {
	if (key === 'far') return def.far ?? undefined
	if (Array.isArray(def.plates)) return def.plates[key]
	return key === 0 ? (def.plates as UnitHudPlate) : undefined
}

/**
 * What a new widget of each kind is, as it is added
 *
 * @internal
 */
export const NEW_WIDGETS: Record<string, { label: string; made: () => PlacedWidget }> = {
	bar: { label: 'Bar', made: () => ({ bar: 'health' }) },
	text: { label: 'Words', made: () => ({ text: 'Words', size: 12 }) },
	badge: { label: 'Badge', made: () => ({ badge: '1', size: 16 }) },
	icon: { label: 'Picture', made: () => ({ icon: '', size: 16 }) },
	abilities: { label: 'Abilities', made: () => ({ abilities: 'own' }) },
	buffs: { label: 'Buffs', made: () => ({ buffs: 'all', dots: true }) },
	portrait: { label: 'Portrait', made: () => ({ portrait: true }) },
	ring: { label: 'Ring', made: () => ({ ring: 'health' }) },
	row: { label: 'Row', made: () => ({ row: [] }) },
	column: { label: 'Column', made: () => ({ column: [] }) },
	stack: { label: 'Stack', made: () => ({ stack: [] }) },
	space: { label: 'Space', made: () => ({ space: 4 }) }
}

/**
 * A widget added to a def's plate: into the widget at `at` where it holds others, else after it, else at the end. The
 * def changed in place; the new widget's path
 *
 * @internal
 */
export function addWidget(def: UnitHudDef, key: PlateKey, widget: PlacedWidget, at?: string): string | undefined {
	const plate = plateToChange(def, key)
	if (!plate) return undefined
	const target = at ? widgetAt(plate.items, at) : undefined
	const inside = target && childrenOf(target)
	if (at && inside) {
		inside.push(widget)
		return `${at}.${inside.length - 1}`
	}
	const place = at ? placeOf(plate.items, at) : undefined
	if (place) {
		place.list.splice(place.index + 1, 0, widget)
		return [...at!.split('.').slice(0, -1), String(place.index + 1)].join('.')
	}
	plate.items.push(widget)
	return String(plate.items.length - 1)
}

/**
 * A widget taken out of a def's plate, in place
 *
 * @internal
 */
export function removeWidget(def: UnitHudDef, key: PlateKey, path: string): void {
	const plate = plateToChange(def, key)
	const place = plate && placeOf(plate.items, path)
	if (place) place.list.splice(place.index, 1)
}

/**
 * A widget moved up (-1) or down (1) among those beside it, in place: its path after, the same where it cannot go
 *
 * @internal
 */
export function moveWidget(def: UnitHudDef, key: PlateKey, path: string, by: -1 | 1): string {
	const plate = plateToChange(def, key)
	const place = plate && placeOf(plate.items, path)
	if (!place) return path
	const to = place.index + by
	if (to < 0 || to >= place.list.length) return path
	const [widget] = place.list.splice(place.index, 1)
	place.list.splice(to, 0, widget)
	return [...path.split('.').slice(0, -1), String(to)].join('.')
}

/**
 * A field of a widget set (`undefined` takes it out), in place: `ghost.color` sets inside `ghost`
 *
 * @internal
 */
export function setWidgetField(def: UnitHudDef, key: PlateKey, path: string, field: string, value: unknown): void {
	const plate = plateToChange(def, key)
	const widget = plate && widgetAt(plate.items, path)
	if (widget) setIn(widget as unknown as Record<string, unknown>, field, value)
}

/**
 * A field of an object set by its path (`a.b`), or taken out with `undefined`; an object made on the way
 *
 * @internal
 */
export function setIn(target: Record<string, unknown>, field: string, value: unknown): void {
	const steps = field.split('.')
	let at = target
	for (const step of steps.slice(0, -1)) {
		if (typeof at[step] !== 'object' || at[step] === null) at[step] = {}
		at = at[step] as Record<string, unknown>
	}
	const last = steps[steps.length - 1]
	if (value === undefined) delete at[last]
	else at[last] = value
}

/**
 * A field of an object by its path (`a.b`)
 *
 * @internal
 */
export function getIn(target: object, field: string): unknown {
	let at: unknown = target
	for (const step of field.split('.')) at = at && typeof at === 'object' ? (at as Record<string, unknown>)[step] : undefined
	return at
}

/**
 * A field of a plate set (`show`, `gap`, `lift`, `when.selected`...), in place; a plate that is the only one made a list for `when`
 *
 * @internal
 */
export function setPlateField(def: UnitHudDef, key: PlateKey, field: string, value: unknown): void {
	if (field.startsWith('when') && key !== 'far' && !Array.isArray(def.plates)) def.plates = [def.plates as UnitHudPlate]
	const plate = plateToChange(def, key)
	if (!plate) return
	setIn(plate as unknown as Record<string, unknown>, field, value)
	if ('when' in plate && plate.when && !Object.keys(plate.when).length) delete (plate as UnitHudPlate).when
}

/**
 * A plate added to a def (a copy of `from`'s widgets, or none), in place: its key
 *
 * @internal
 */
export function addPlate(def: UnitHudDef, from?: PlateKey): number {
	const plates = [...platesOf(def)] as UnitHudPlate[]
	const copy = from === undefined ? undefined : plateOf(def, from)
	plates.push(
		copy ? { ...structuredClone({ ...copy, when: undefined }), when: { selected: true } } : { items: [{ bar: 'health' }], when: { selected: true } }
	)
	// the new one goes first: the first whose `when` holds is drawn, and the old ones say nothing of when
	const added = plates.pop()!
	def.plates = [added, ...plates]
	return 0
}

/**
 * A plate taken out of a def, in place: none left is a plate of nothing; one left is a plate again
 *
 * @internal
 */
export function removePlate(def: UnitHudDef, key: PlateKey): void {
	if (key === 'far') {
		delete def.far
		return
	}
	const plates = platesOf(def).filter((_, i) => i !== key)
	def.plates = plates.length === 1 && !(plates[0] as UnitHudPlate).when ? plates[0] : plates.length ? (plates as UnitHudPlate[]) : { items: [] }
}

/**
 * A node of the widget tree, as the kit's tree shows it
 *
 * @beta
 */
export interface WidgetNode {
	/** Its path in the plate: `'2'`, `'2.0'` */
	id: string
	/** What its row says */
	label: string
	/** Its kind of widget: `bar`, `text`, `row`… */
	kind: string
	/** The widgets it holds */
	children?: WidgetNode[]
}

/**
 * What a widget is called in the tree: its kind, and what it shows
 *
 * @internal
 */
export function widgetLabel(widget: PlacedWidget): string {
	const kind = widgetKind(widget) ?? 'widget'
	const name = NEW_WIDGETS[kind]?.label ?? kind
	const value = (widget as unknown as Record<string, unknown>)[kind]
	const said = typeof value === 'function' ? 'in code' : typeof value === 'string' && value ? value : typeof value === 'number' ? String(value) : ''
	const forWhom = widget.for && widget.for !== 'everyone' ? ` · for ${widget.for}` : ''
	return `${name}${said && kind !== 'row' && kind !== 'column' ? `: ${said}` : ''}${forWhom}`
}

/**
 * A plate's widgets as a tree, by path
 *
 * @internal
 */
export function widgetTree(items: readonly Widget[], prefix = ''): WidgetNode[] {
	const out: WidgetNode[] = []
	items.forEach((widget, i) => {
		if (!widget) return
		const id = prefix ? `${prefix}.${i}` : String(i)
		const children = childrenOf(widget)
		out.push({ id, label: widgetLabel(widget), kind: widgetKind(widget) ?? 'widget', ...(children && { children: widgetTree(children, id) }) })
	})
	return out
}

/**
 * The ids of every node that holds others: the tree opened all the way
 *
 * @internal
 */
export const branchIds = (nodes: readonly WidgetNode[]): string[] =>
	nodes.flatMap((node) => (node.children ? [node.id, ...branchIds(node.children)] : []))

/**
 * What a plate is called in the panel: its place and when it is the one
 *
 * @internal
 */
export function plateLabel(def: UnitHudDef, key: PlateKey): string {
	if (key === 'far') return `Far: past ${def.within ?? 'within'} cells`
	const plate = plateOf(def, key) as UnitHudPlate | undefined
	const when = plate?.when
	if (!when) return platesOf(def).length > 1 ? `Plate ${key + 1}: otherwise` : 'The plate'
	const said = [
		when.relation?.length ? when.relation.join('/') : '',
		...(['selected', 'hovered', 'hurt', 'asleep', 'constructing', 'remembered'] as const).flatMap((field) =>
			when[field] === undefined ? [] : [when[field] ? field : `not ${field}`]
		),
		when.of ? 'code says' : ''
	].filter(Boolean)
	return `Plate ${key + 1}: ${said.join(', ') || 'always'}`
}

/**
 * A field of a widget the panel has a control for
 *
 * @internal
 */
export interface FieldSpec {
	/** Its path in the widget (`ghost.color` inside `ghost`) */
	key: string
	/** What its row says */
	label: string
	/** The control it is */
	type: 'number' | 'color' | 'text' | 'toggle' | 'select'
	/** A select's lines */
	options?: readonly { value: string; label: string }[]
	/** A colour that may be the owner's to who looks (`'owner'`) */
	owner?: boolean
	/** Shown only where another field is set (`ghost`) */
	under?: string
	/** A number's step */
	step?: number
	/** What its tooltip says */
	tip?: string
	/** What it is when left out, as the placeholder says (a select's first line) */
	placeholder?: string
	/** Words of the unit a text may say (`{level}`), each added to it by a chip beside the field */
	tokens?: readonly string[]
}

const BARS = [
	{ value: 'health', label: 'Health' },
	{ value: 'mana', label: 'Mana' },
	{ value: 'shield', label: 'Shield' },
	{ value: 'progress', label: 'Progress' },
	{ value: 'xp', label: 'Experience' }
]
const SHAPES = [
	{ value: 'circle', label: 'Circle' },
	{ value: 'square', label: 'Square' }
]

/**
 * Who a part of the HUD is for, as a select says it
 *
 * @internal
 */
export const AUDIENCE_OPTIONS = [
	{ value: 'everyone', label: 'Everyone' },
	{ value: 'owner', label: 'Its owner' },
	{ value: 'allies', label: 'Owner and allies' },
	{ value: 'enemies', label: 'Enemies and neutral' }
] as const

/**
 * What a text or a badge of a plate may say of its unit, read by the layer as it draws (`{level}`: its level, `{name}`:
 * its type's name)
 *
 * @internal
 */
export const PLATE_TOKENS = ['{level}', '{name}'] as const

/**
 * The fields of each kind of widget, after its kind's own value; every widget has `for`
 *
 * @internal
 */
export const WIDGET_FIELDS: Record<string, readonly FieldSpec[]> = {
	bar: [
		{ key: 'bar', label: 'Of', type: 'select', options: BARS },
		{ key: 'width', label: 'Width', type: 'number', placeholder: 'as big as it is', tip: 'Pixels' },
		{ key: 'height', label: 'Height', type: 'number', placeholder: '5 or 4', tip: 'Pixels' },
		{ key: 'color', label: 'Colour', type: 'color', tip: 'By how full for health, of its kind for the others, when left out' },
		{ key: 'background', label: 'Empty', type: 'color', tip: 'The colour of what is empty' },
		{
			key: 'label',
			label: 'Words',
			type: 'select',
			options: [
				{ value: 'value', label: 'Points: 340/500' },
				{ value: 'percent', label: 'Percent' }
			]
		},
		{ key: 'ticks', label: 'Mark every', type: 'number', tip: 'A mark every so many points' },
		{ key: 'segments', label: 'Segments', type: 'number', tip: 'Cut into so many equal parts: the pips of a pool' },
		{ key: 'smooth', label: 'Smooth', type: 'number', step: 0.05, tip: 'Seconds over which it follows its value' },
		{
			key: 'direction',
			label: 'Fills',
			type: 'select',
			options: [
				{ value: 'ltr', label: 'From the left' },
				{ value: 'rtl', label: 'From the right' },
				{ value: 'center', label: 'From the middle' }
			]
		},
		{ key: 'ghost', label: 'What was lost', type: 'toggle', tip: 'What was just lost shown a while in another colour, draining to the bar' },
		{ key: 'ghost.color', label: 'Its colour', type: 'color', under: 'ghost' },
		{ key: 'ghost.seconds', label: 'Drains in', type: 'number', step: 0.05, under: 'ghost', placeholder: '0.6' }
	],
	text: [
		{
			key: 'text',
			label: 'Words',
			type: 'text',
			tokens: PLATE_TOKENS,
			tip: 'What it says: {level} and {name} are the unit’s level and its type’s name'
		},
		{ key: 'size', label: 'Size', type: 'number', placeholder: '13' },
		{ key: 'bold', label: 'Bold', type: 'toggle' },
		{ key: 'color', label: 'Colour', type: 'color', owner: true },
		{ key: 'font', label: 'Font', type: 'text', placeholder: 'the overlay’s', tip: 'A CSS font family' }
	],
	badge: [
		{ key: 'badge', label: 'Says', type: 'text', tokens: PLATE_TOKENS, tip: 'A number or a few letters: {level} is the unit’s level' },
		{ key: 'shape', label: 'Shape', type: 'select', options: SHAPES },
		{ key: 'size', label: 'Size', type: 'number', placeholder: '18' },
		{ key: 'color', label: 'Letters', type: 'color' },
		{ key: 'background', label: 'Inside', type: 'color' },
		{ key: 'border', label: 'Edge', type: 'color', owner: true }
	],
	icon: [
		{ key: 'icon', label: 'Picture', type: 'text', tip: 'The address of an image file' },
		{ key: 'size', label: 'Size', type: 'number', placeholder: '16' }
	],
	abilities: [
		{ key: 'size', label: 'Size', type: 'number', placeholder: '18' },
		{ key: 'gap', label: 'Gap', type: 'number', placeholder: '2' },
		{ key: 'most', label: 'At most', type: 'number', placeholder: '6' },
		{
			key: 'show',
			label: 'Which',
			type: 'select',
			options: [
				{ value: 'all', label: 'All' },
				{ value: 'cooldown', label: 'On cooldown' },
				{ value: 'ready', label: 'Ready' }
			]
		}
	],
	buffs: [
		{ key: 'size', label: 'Size', type: 'number', placeholder: '14' },
		{ key: 'gap', label: 'Gap', type: 'number', placeholder: '2' },
		{ key: 'most', label: 'At most', type: 'number', placeholder: '8' },
		{ key: 'timers', label: 'Timers', type: 'toggle', tip: 'A sweep of the time left, where it is known' },
		{ key: 'dots', label: 'Dots', type: 'toggle', tip: 'A dot with the first letter for a buff with no picture' }
	],
	portrait: [
		{ key: 'size', label: 'Size', type: 'number', placeholder: '26' },
		{ key: 'shape', label: 'Shape', type: 'select', options: SHAPES },
		{ key: 'border', label: 'Edge', type: 'color', owner: true }
	],
	ring: [
		{ key: 'ring', label: 'Of', type: 'select', options: BARS },
		{ key: 'size', label: 'Size', type: 'number', placeholder: '22' },
		{ key: 'width', label: 'Thick', type: 'number', placeholder: '3' },
		{ key: 'color', label: 'Colour', type: 'color' },
		{ key: 'background', label: 'Empty', type: 'color' }
	],
	row: [{ key: 'gap', label: 'Gap', type: 'number', placeholder: '3' }],
	column: [{ key: 'gap', label: 'Gap', type: 'number', placeholder: '3' }],
	stack: [],
	space: [{ key: 'space', label: 'Pixels', type: 'number' }]
}
