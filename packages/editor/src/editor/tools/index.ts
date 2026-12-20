import { StrokeTool } from './brush'
import { CampTool, DoodadTool, PlaceTool, PrefabTool, StartTool } from './place'
import { decalTool, effectTool, lightTool, MeasureTool, PathTool, pointTool, soundTool, waterfallTool } from './markers'
import { PatchTool } from './patch'
import { RegionTool } from './region'
import { SelectTool } from './select'
import { ThingTool } from './things'
import type { EditorTool, GameToolDef, Tool, ToolHost, ToolPointer } from './types'

export { AREA_KINDS } from './types'
export type {
	AreaFor,
	AreaKind,
	EditorTool,
	GameToolDef,
	GizmoMode,
	GizmoOptions,
	PatchShape,
	PickedMarker,
	Measurement,
	Tool,
	ToolHost,
	ToolOptionDef,
	ToolPointer
} from './types'

/**
 * The tools of a game's own (`editor.tools`): those it declares (`EditorOptions.tools`), those an extension brings and
 * those code adds. Each is made with the editor as it is added, and taken apart as it goes; the strip of tools, the keys
 * that pick each and its own keys follow
 *
 * @beta
 */
export class EditorTools {
	private readonly defs: GameToolDef[] = []
	private readonly made = new Map<string, Tool>()
	private readonly addedListeners = new Set<(def: GameToolDef) => void>()
	private readonly removedListeners = new Set<(def: GameToolDef) => void>()

	constructor(
		/** What the tools are made with; none until the editor has made itself */
		private host: ToolHost | undefined,
		private readonly changed: () => void = () => {}
	) {}

	/** Adds a tool, or one in the place of the tool of its id. Gives back what takes it away */
	add(def: GameToolDef): () => void {
		const at = this.defs.findIndex((each) => each.id === def.id)
		// (one in the place of another, a new version of it: picked, it stays picked, made anew)
		if (at >= 0) {
			this.unmake(def.id, true)
			this.defs[at] = def
		} else this.defs.push(def)
		if (this.host) this.made.set(def.id, def.make(this.host))
		for (const listener of [...this.addedListeners]) listener(def)
		this.changed()
		return () => {
			if (this.defs.includes(def)) this.remove(def.id)
		}
	}
	/** Takes a tool away: taken apart, its keys gone; the select tool picked where it was the one picked */
	remove(id: string): void {
		const at = this.defs.findIndex((each) => each.id === id)
		if (at < 0) return
		const [def] = this.defs.splice(at, 1)
		this.unmake(id)
		for (const listener of [...this.removedListeners]) listener(def!)
		this.changed()
	}
	/** The definition of the game's tool with that id, or nothing */
	get(id: string): GameToolDef | undefined {
		return this.defs.find((each) => each.id === id)
	}
	/** Every tool of the game's own, in the order they came */
	list(): readonly GameToolDef[] {
		return this.defs
	}
	/** Whether the game has a tool of that id */
	has(id: string): boolean {
		return this.defs.some((each) => each.id === id)
	}
	/** Told of each tool added (or in the place of another). Gives back what stops it */
	onAdded(listener: (def: GameToolDef) => void): () => void {
		this.addedListeners.add(listener)
		return () => void this.addedListeners.delete(listener)
	}
	/** Told of each tool taken away. Gives back what stops it */
	onRemoved(listener: (def: GameToolDef) => void): () => void {
		this.removedListeners.add(listener)
		return () => void this.removedListeners.delete(listener)
	}

	/**
	 * The editor is made: the tools there are now are made with it
	 *
	 * @internal
	 */
	attach(host: ToolHost): void {
		this.host = host
		for (const def of this.defs) if (!this.made.has(def.id)) this.made.set(def.id, def.make(host))
	}
	/**
	 * The tool made of a definition, by its id
	 *
	 * @internal
	 */
	tool(id: string): Tool | undefined {
		return this.made.get(id)
	}
	/**
	 * Takes apart every tool made, letting go of what the one picked held
	 *
	 * @internal
	 */
	dispose(): void {
		for (const id of [...this.made.keys()]) this.unmake(id)
	}

	private unmake(id: string, replaced = false): void {
		const tool = this.made.get(id)
		this.made.delete(id)
		if (!tool) return
		// (the one picked lets go of what it held first)
		if (this.host?.tool.picked.kind === 'custom' && this.host.tool.picked.id === id) {
			tool.cancel?.()
			if (!replaced) this.host.setTool({ kind: 'select' })
		}
		tool.dispose?.()
	}
}

/** The tools of a game's own, as one tool of the editor's: the one picked (`{ kind: 'custom', id }`) is handed what comes */
class GameTools implements Tool {
	constructor(
		private readonly host: ToolHost,
		private readonly tools: EditorTools
	) {}

	private get current(): Tool | undefined {
		const { picked: tool } = this.host.tool
		return tool.kind === 'custom' ? this.tools.tool(tool.id) : undefined
	}

	get cursor(): Tool['cursor'] {
		return this.current?.cursor ?? 'target'
	}

	get busy(): boolean {
		return this.current?.busy ?? false
	}

	pointerDown(pointer: ToolPointer): void {
		this.current?.pointerDown?.(pointer)
	}

	pointerMove(pointer: ToolPointer): void {
		this.current?.pointerMove?.(pointer)
	}

	pointerUp(pointer: ToolPointer): void {
		this.current?.pointerUp?.(pointer)
	}

	key(event: KeyboardEvent): boolean {
		return this.current?.key?.(event) ?? false
	}

	frame(ground: Parameters<NonNullable<Tool['frame']>>[0], dt: number) {
		return this.current?.frame?.(ground, dt)
	}

	cancel(): void {
		this.current?.cancel?.()
	}

	escape(): boolean {
		return this.current?.escape?.() ?? false
	}

	dispose(): void {
		this.tools.dispose()
	}
}

/** The tools of an editor, by the kind the picked tool says, with the game's own (`GameToolDef`) */
export const createTools = (host: ToolHost, own: EditorTools): Record<EditorTool['kind'], Tool> => ({
	custom: new GameTools(host, own),
	select: new SelectTool(host),
	place: new PlaceTool(host),
	camp: new CampTool(host),
	start: new StartTool(host),
	brush: new StrokeTool(host),
	region: new RegionTool(host),
	area: new RegionTool(host),
	point: pointTool(host),
	light: lightTool(host),
	effect: effectTool(host),
	path: new PathTool(host),
	sound: soundTool(host),
	waterfall: waterfallTool(host),
	decal: decalTool(host),
	doodad: new DoodadTool(host),
	measure: new MeasureTool(host),
	prefab: new PrefabTool(host),
	thing: new ThingTool(host),
	patch: new PatchTool(host)
})
