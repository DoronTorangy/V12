import { MAP_NEUTRAL } from '@v12-engine/engine'
import type { FxDef, MapDecal, MapFx, MapLightSource } from '@v12-engine/client'
import { fxLength } from '#editor/editor/sides'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type BrushOptions, idIn } from '#editor/editor/MapEditor'
import { AREA_KINDS, type EditorTool, type GizmoOptions, type PickedMarker, type Measurement } from '#editor/editor/tools/types'

/**
 * What the tool's state reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type ToolStateHost = Pick<EditorClient, 'changes' | 'gameTools' | 'options' | 'selection'>

/**
 * The tool picked and what it works with: the brush, the facing and the random turn and size of what is put down, the
 * handles on the selection, what the measure tool measured, the next light and effect, what the region, point, path,
 * sound and area tools picked, and what the game's own tools are set to. Picking a tool is `editor.setTool`, which
 * does what goes with it (the tool before let go, the overlay of a layer of cells, what it starts on).
 *
 * A part of the editor, as it gives it (`editor.tool`), and of what a tool is made with (`ToolHost.tool`)
 *
 * @beta
 */
export class ToolState {
	/** The tool picked, with what it was picked with */
	picked: EditorTool = { kind: 'select' }
	/** What the brushes paint with: their size, strength, ground, scenery… Set by the editor as its map is first read */
	brush!: BrushOptions
	/** The handles on the selection: which ones, and how they go */
	/** The gizmo's options: snapping as the editor's settings say (`snapByDefault`), set as the editor reads them */
	readonly gizmo: GizmoOptions = { mode: 'move', snap: false, local: false }
	/** Direction what is put down faces */
	facing = 0
	/**
	 * What is put down gets a turn of its own each time, and a size up to so much bigger or smaller; and whose it is
	 * (a group of the palette may say otherwise: creeps are the creeps')
	 */
	readonly placing: { randomTurn: boolean; randomSize: number; owner: number } = { randomTurn: false, randomSize: 0, owner: MAP_NEUTRAL }
	/**
	 * A drag of the selection moves the things standing where the map's symmetry puts them again too, mirrored (RV100):
	 * opt in, in the select tool's options, while the map has a symmetry
	 */
	moveMirrors = false
	/** What the measure tool measured: from, to, and the way on foot between, when there is one */
	measurement: Measurement | null = null
	/** The unit type the measure tool times the way on foot for */
	measureFor?: string
	/** What the tools of the game's own were set to, by tool then by option */
	private readonly values = new Map<string, Record<string, unknown>>()
	private newEffectNow?: Partial<Omit<MapFx, 'id' | 'x' | 'z'>>
	// seen as soon as it is put down: on at every hour, bright enough to stand out by day, its glowing ball showing where it is
	private newLightNow: Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>> = { when: 'always', intensity: 2.5, range: 10, halo: 0.35 }

	constructor(private readonly host: ToolStateHost) {}

	/**
	 * What the next effect put down with the effect tool is, but where (`MapFx`): set in its bar or panel, or from an
	 * effect ("New ones like this"). The game's first effect that plays on (looped, or never ending: a fire, smoke) when
	 * nothing says, else its first: one that ends by itself (a burst of blood) is not what a map is dressed with
	 */
	get newEffect(): Partial<Omit<MapFx, 'id' | 'x' | 'z'>> {
		if (this.newEffectNow) return this.newEffectNow
		const defs = this.host.options.view.fx?.defs ?? {}
		const names = Object.keys(defs).sort()
		const resolve = (effect: string | FxDef) => (typeof effect === 'string' ? defs[effect] : effect)
		const plays = (name: string) => defs[name].loop || fxLength(defs[name], defs[name].params ?? {}, resolve) === Infinity
		return { fx: names.find(plays) ?? names[0] ?? '' }
	}
	set newEffect(look: Partial<Omit<MapFx, 'id' | 'x' | 'z'>>) {
		this.newEffectNow = look
		this.host.changes.mark('tool')
	}

	/**
	 * What the next decal laid with the decal tool is, but where and of what look (`MapDecal`): as big as its look says
	 * (`DecalLook.size`), turned as `[` and `]` turned the next one, and turned any way and sized as the placing says
	 * (`placing.randomTurn`). Its look's own tint and fade under its own
	 */
	newDecal(look: string): Omit<MapDecal, 'id' | 'x' | 'z'> {
		const size = this.host.options.view.ground?.decals?.[look]?.size ?? 2
		const { randomTurn, randomSize } = this.placing
		const facing = randomTurn ? Math.random() * Math.PI * 2 : this.facing
		const scale = randomTurn && randomSize ? 1 + (Math.random() * 2 - 1) * randomSize : 1
		return { look, size: Math.round(size * scale * 100) / 100, ...(facing && { facing: Math.round(facing * 1000) / 1000 }) }
	}

	/**
	 * What the next light put down with the light tool is, but where (`MapLightSource`): set in its panel, or from a
	 * light ("New ones like this")
	 */
	get newLight(): Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>> {
		return this.newLightNow
	}
	set newLight(look: Partial<Omit<MapLightSource, 'id' | 'x' | 'z'>>) {
		this.newLightNow = look
		this.host.changes.mark('tool')
	}

	/** The region picked with the region tool, by its id: the selection's `primary`, where it is a region */
	get region(): number | null {
		return idIn(this.host.selection.primary, 'regions') ?? null
	}

	/** The point or the path picked with their tools, and the point of a path picked: the selection's `primary` */
	get marker(): PickedMarker | null {
		const { primary, vertex } = this.host.selection
		const point = idIn(primary, 'points')
		if (point !== undefined) return { point }
		const path = idIn(primary, 'paths')
		return path === undefined ? null : { path, ...(vertex !== undefined && { vertex }) }
	}

	/** The decal picked with the decal tool, by its id: the selection's `primary`, where it is a decal */
	get decal(): number | null {
		return idIn(this.host.selection.primary, 'decals') ?? null
	}

	/** The sound of the map picked with the sound tool, by its id: the selection's `primary`, where it is a sound */
	get emitter(): number | null {
		return idIn(this.host.selection.primary, 'sounds') ?? null
	}

	/** The place picked with the area tool (of the mist, the weather or the clouds), by its id: the selection's `primary` */
	get area(): number | null {
		return this.picked.kind === 'area' ? (idIn(this.host.selection.primary, AREA_KINDS[this.picked.for]) ?? null) : null
	}

	/**
	 * What a tool of the game's own is set to (`GameToolDef.options`), by the options' ids: what was set on the bar over
	 * the scene or in code (`setOption`), or each one's default
	 */
	optionsOf(tool: string): Record<string, unknown> {
		const options = this.host.gameTools.find((def) => def.id === tool)?.options ?? []
		const defaults = Object.fromEntries(options.flatMap((option) => (option.default === undefined ? [] : [[option.id, option.default]])))
		return { ...defaults, ...this.values.get(tool) }
	}

	/**
	 * Sets something a tool of the game's own can be set to (`GameToolDef.options`), as its field on the bar over the
	 * scene does; `undefined` puts it back to what it is when nothing was said
	 */
	setOption(tool: string, id: string, value: unknown): void {
		const values = { ...this.values.get(tool) }
		if (value === undefined) delete values[id]
		else values[id] = value
		this.values.set(tool, values)
		this.host.changes.mark('tool')
	}
}
