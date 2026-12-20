import { type Clip, type CutUiLayer, defineLane, type Vec2 } from '#client/client/cinematics/api'
import { isObject, number, oneOf, point, text } from '@v12-engine/engine'

/**
 * The interface lane (cinematic plan C4): a part of the game's own interface put up for a stretch, by its name among
 * the view's cinematic entry's (`ui: { title: TitleCard }`) or the script's (`cut.uiParts`): on the screen, over
 * everything, or pinned in the world to a unit (`on`: a name or a ref, followed) or a spot; handed the clip's `props`.
 * Taken away at the clip's end, at a seek past it, or when the cinematic is over. Seeked into, it is put up there
 */

/**
 * A clip of the interface lane: a part of the game's own interface put up for its stretch
 *
 * @beta
 */
export interface UiClip extends Clip {
	/** The name of the interface part among the cinematic entry's (`ui`) or the script's (`cut.uiParts`) */
	ui: string
	/** Where it goes: on the screen, over everything or pinned in the world (`CutUiLayer`) */
	layer?: CutUiLayer
	/** What it is pinned to in the world: a unit's name or a ref, or a spot */
	on?: string | Vec2
	/** How far above the spot it is put */
	height?: number
	/** How far off on the screen it is moved, in pixels along x and y */
	offset?: { x?: number; y?: number }
	/** Which part of the element is at the spot: its bottom middle (`above`), its middle (`center`) or its top (`below`) */
	anchor?: 'above' | 'center' | 'below'
	/** Its stacking among other elements of the layer */
	z?: number
	/** What the part is handed, as plain data */
	props?: Record<string, unknown>
	/** Of a title card (the part `title`, `TitleCard`): its title, the words under it, its look, its seconds of fading in and out */
	title?: string
	/** For a title card: the words under the title */
	subtitle?: string
	/** For a title card: the name of its look */
	style?: string
	/** For a title card: seconds it fades in over */
	in?: number
	/** For a title card: seconds it fades out over */
	out?: number
}

const LAYERS: readonly CutUiLayer[] = ['screen', 'hud', 'world']

export const uiLane = defineLane<UiClip>({
	kind: 'ui',
	name: 'Interface',
	length: (clip) => clip.for,
	read(item, what) {
		const clip: UiClip = { ...item, ui: text(item.ui, `${what}.ui`) }
		if (item.layer !== undefined) clip.layer = oneOf(...LAYERS)(item.layer, `${what}.layer`)
		if (item.on !== undefined) clip.on = typeof item.on === 'string' ? item.on : point(item.on, `${what}.on`)
		if (item.height !== undefined) clip.height = number(item.height, `${what}.height`)
		if (item.z !== undefined) clip.z = number(item.z, `${what}.z`)
		if (item.props !== undefined && !isObject(item.props)) throw new Error(`${what}.props are what the part is handed: { ... }`)
		for (const key of ['title', 'subtitle', 'style'] as const) if (item[key] !== undefined) clip[key] = text(item[key], `${what}.${key}`)
		for (const key of ['in', 'out'] as const) if (item[key] !== undefined) clip[key] = number(item[key], `${what}.${key}`)
		return clip
	},
	run(cut, clip) {
		const part = cut.uiParts.get(clip.ui)
		if (!part) {
			cut.log.warn('cinematic', `no part of interface is called "${clip.ui}" (the entry's ui, cut.uiParts)`, { ui: clip.ui })
			return
		}
		const mounted = cut.ui.mount(
			part,
			{
				...(clip.layer && { layer: clip.layer }),
				...(clip.on !== undefined && { at: clip.on }),
				...(clip.height !== undefined && { height: clip.height }),
				...(clip.offset && { offset: clip.offset }),
				...(clip.anchor && { anchor: clip.anchor }),
				...(clip.z !== undefined && { z: clip.z })
			},
			// what a title card shows, and how long it is up (for when it fades out): under the clip's own props
			{
				...Object.fromEntries(
					(['title', 'subtitle', 'style', 'in', 'out'] as const).filter((key) => clip[key] !== undefined).map((key) => [key, clip[key]])
				),
				...(clip.for !== undefined && { for: clip.for }),
				...clip.props
			}
		)
		return () => mounted.remove()
	},
	editor: {
		// as many on the screen at once as there are
		slot: () => null,
		hint: 'The game’s own interface for a stretch: a part of its cinematic entry (ui) on the screen, over everything, or pinned in the world to a unit, handed the clip’s props',
		color: '#d6d66c',
		icon: 'panel',
		fields: [
			{ key: 'ui', kind: 'text', label: 'Part', hint: 'Its name among the cinematic entry’s ui' },
			{ key: 'layer', kind: 'choice', label: 'Layer', options: LAYERS, optional: true },
			{ key: 'on', kind: 'unit', label: 'Pinned to', optional: true },
			// a title card's (the client's part `title`, or the game's of the name)
			{ key: 'title', kind: 'text', label: 'Title', when: (clip) => clip.ui === 'title', optional: true },
			{ key: 'subtitle', kind: 'text', label: 'Under it', when: (clip) => clip.ui === 'title', optional: true },
			{
				key: 'style',
				kind: 'choice',
				label: 'Look',
				options: ['title', 'chapter', 'lower-third'],
				when: (clip) => clip.ui === 'title',
				optional: true
			},
			{ key: 'in', kind: 'seconds', label: 'Fades in', when: (clip) => clip.ui === 'title', optional: true },
			{ key: 'out', kind: 'seconds', label: 'Fades out', when: (clip) => clip.ui === 'title', optional: true },
			{ key: 'for', kind: 'seconds', label: 'For', hint: 'Until the cinematic is over when left out' }
		],
		label: (clip) =>
			clip.ui === 'title' && clip.title ? `“${clip.title}”` : `${clip.ui}${clip.on && typeof clip.on === 'string' ? ` on ${clip.on}` : ''}`
	}
})
