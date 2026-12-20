import { type AreaShape, areaShapeOf, farthestAcquisition, footprintCell, footprintOf, type MapThing, type Vec2 } from '@v12-engine/engine'
import { fallbackLook, GROUND_RINGS } from '@v12-engine/client/common'
import type { ScreenRect, ScreenLine, ScreenText } from '@v12-engine/client/common'
import { FrameList } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import { type KindShape, type MapKindDef, thingReach } from '#editor/editor/kinds'
import { kindCollection, named } from '#editor/editor/map/collections'
import { AREA_KINDS } from '#editor/editor/tools/index'

/** What mist in a place is drawn in when it has no colour of its own */
const MIST_COLOR = [0.78, 0.84, 0.92]
/** What weather in a place is drawn in */
const WEATHER_COLOR = [0.45, 0.65, 1]
/** What a patch of the cloud layer is drawn in, when the layer has no colour of its own */
const CLOUD_COLOR = [0.95, 0.95, 1]
/** A picture zone's outline: amber, as a lens's filter */
const PICTURE_COLOR = [1, 0.75, 0.3]

/** How far apart the points of the outline of a region are, in cells, and how high above the ground it is drawn */
const OUTLINE_STEP = 1
const OUTLINE_LIFT = 0.15
/** The colour of the brush's other circles: its mirrored places, its soft edge */
const BRUSH_RING = [1, 1, 1] as const

const CIRCLE_POINTS = 48
/** How big a point of the map is drawn, in cells */
export const MARKER_SIZE = 0.5
/** What a thing of a kind that says no colour is drawn in */
const THING_COLOR: [number, number, number] = [0.45, 0.95, 0.8]

/** The editor's mark for a thing of a game's own: a ring where it is, a tick the way it faces, and how far it reaches when its kind says */
function thingMark(kind: MapKindDef, thing: MapThing): KindShape[] {
	const facing = thing.facing ?? 0
	const ahead = { x: thing.x + Math.sin(facing) * MARKER_SIZE * 2.2, z: thing.z + Math.cos(facing) * MARKER_SIZE * 2.2 }
	const reach = thingReach(kind, thing)
	return [
		{ ring: { x: thing.x, z: thing.z, radius: MARKER_SIZE * 0.9 } },
		{ line: [thing, ahead], arrow: true },
		...(reach ? [{ ring: { x: thing.x, z: thing.z, radius: reach } }] : [])
	]
}

const NAME_COLOR = '#f3e6c4'
const NAME_SIZE = 13

/**
 * What the lines part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type LinesHost = Pick<
	EditorClient,
	| 'camera'
	| 'canvas'
	| 'dock'
	| 'doodads'
	| 'drawing'
	| 'doc'
	| 'editorState'
	| 'hidden'
	| 'kinds'
	| 'map'
	| 'options'
	| 'overlays'
	| 'picking'
	| 'registry'
	| 'scene'
	| 'selection'
	| 'tool'
>

/**
 * What is drawn over the map in lines and words: the outlines of regions, points and paths, sounds and cameras, what a
 * tool shows while it works (a box, a square brush, a region being marked out), and the names of what has one.
 *
 * A part of `EditorClient`, which hands on to it: what each thing here that the editor has too does is said there
 */
export class EditorLines {
	/** The outline of a square brush where it is, while there is one */
	/** The outlines of a square brush, where it is and where the map's symmetry strokes it again */
	private squareBrushes: AreaShape[] = []
	/** A region being marked out, before it is one */
	private regionDraft: AreaShape | null = null
	/** A prefab about to be put down: each part's footprint on the ground, white where it fits and red where it does not */
	private prefabDraft: { shape: AreaShape; fits: boolean }[] | null = null
	/** What has a name on the map, with where its name is written: above it */
	named: { name: string; x: number; z: number; height: number }[] = []
	private readonly labels = new FrameList<ScreenText>()
	/** The box a selection is dragged out with, while it is */
	box: ScreenRect | null = null
	/** The lasso a selection is drawn with (EQ4), its corners in order, while it is */
	lasso: readonly { x: number; y: number }[] | null = null

	/** @internal */
	constructor(private readonly host: LinesHost) {}

	/**
	 * Everything on the map that has a name written over it (`MapCollection.labelHeight`), and how high above the
	 * ground the name goes: not what is hidden, by itself or by its row of the Hierarchy
	 */
	namedThings(): EditorLines['named'] {
		const { looks } = this.host.options.view.units
		const heightOf = (type: string) => (looks[type] ?? fallbackLook).height
		const out: EditorLines['named'] = []
		for (const collection of this.host.doc.collections.all()) {
			if (!collection.labelHeight) continue
			for (const item of collection.list(this.host.map)) {
				const name = collection.nameOf(item)
				const at = name && collection.placeOf(item)
				if (!at || this.host.hidden.has(collection.groupOf(item)) || this.host.editorState.isHidden(named(collection.id, item.id))) continue
				out.push({ name: name!, x: at.x, z: at.z, height: collection.labelHeight(item, heightOf) })
			}
		}
		return out
	}

	/**
	 * The names of what has one, where they are on the screen this frame. While a world runs on the stage (the cinematic
	 * preview's, CN3) a unit's name goes with the world's unit of that name, where it has walked to, and away with it
	 */
	nameLabels(): FrameList<ScreenText> {
		const { labels } = this
		const { terrain } = this.host.doc
		labels.clear()
		if (!this.host.overlays.has('names')) return labels
		const { drawing } = this.host
		let walked: Map<string, { x: number; z: number }> | undefined
		if (drawing.worldShown) {
			walked = new Map()
			for (const view of drawing.state.entities.values()) if (view.state.name !== undefined) walked.set(view.state.name, view.pos)
		}
		for (const { name, x: atX, z: atZ, height } of this.named) {
			const unit = walked?.get(name)
			const x = unit?.x ?? atX
			const z = unit?.z ?? atZ
			const point = this.host.picking.project(x, terrain.heightAt(x, z) + height, z)
			if (point) labels.add({ x: point.x, y: point.y, text: name, color: NAME_COLOR, opacity: 1, size: NAME_SIZE })
		}
		return labels
	}

	showRegionDraft(shape: AreaShape | null): void {
		this.regionDraft = shape
	}

	showPrefabDraft(parts: { shape: AreaShape; fits: boolean }[] | null): void {
		this.prefabDraft = parts
	}

	/**
	 * The outlines of the regions on the screen this frame, following the ground: brighter while the region tool is
	 * picked, white for the one picked and the one being marked out
	 */
	/**
	 * The regions' outlines on the screen: hundreds of points each on a big map, kept while the camera, the map and
	 * what is picked stay as they are (a frame of the editor standing still, or dragging something, draws them again
	 * as they were)
	 */
	private regionOutlines(): ScreenLine[] {
		const { host } = this
		const shown = host.tool.picked.kind === 'region'
		const key = [
			host.scene.getTransformMatrix().m.join(','),
			host.canvas.clientWidth,
			host.canvas.clientHeight,
			host.doc.version,
			host.doc.terrainVersion,
			shown,
			host.tool.region,
			[...host.selection.ids('regions')].join(','),
			host.hidden.has('regions'),
			host.editorState.version
		].join('|')
		if (this.regionsDrawn?.key === key) return this.regionsDrawn.lines
		const lines: ScreenLine[] = []
		const css = (color: readonly number[], alpha: number) => `rgba(${color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`
		for (const region of host.hidden.has('regions') ? [] : host.map.regions) {
			if (host.editorState.isHidden({ region: region.id })) continue
			// picked with the region tool, or selected with the select tool: white
			const picked = (region.id === host.tool.region && shown) || host.selection.ids('regions').has(region.id)
			const color = picked ? [1, 1, 1] : (region.color ?? [1, 1, 1])
			lines.push(...this.outline(region.shape, css(color, shown || picked ? 1 : 0.55)))
		}
		this.regionsDrawn = { key, lines }
		return lines
	}
	private regionsDrawn?: { key: string; lines: ScreenLine[] }

	/**
	 * Lines kept while what they are of, the view and the ground are as they were (OD3: the points', paths', things' and
	 * sounds' lines were worked out every frame, most of what the editor left alone did): `made` when the key changed
	 */
	private kept(slot: string, of: unknown[], made: () => ScreenLine[]): ScreenLine[] {
		const { host } = this
		const key = [
			host.scene.getTransformMatrix().m.join(','),
			host.canvas.clientWidth,
			host.canvas.clientHeight,
			host.doc.version,
			host.doc.terrainVersion,
			host.editorState.version,
			host.tool.picked.kind,
			...of
		].join('|')
		const was = this.keptLines.get(slot)
		if (was?.key === key) return was.lines
		const lines = made()
		this.keptLines.set(slot, { key, lines })
		return lines
	}
	private readonly keptLines = new Map<string, { key: string; lines: ScreenLine[] }>()

	regionLines(): ScreenLine[] {
		const lines: ScreenLine[] = [...this.regionOutlines()]
		if (this.regionDraft) lines.push(...this.outline(this.regionDraft, 'rgba(255, 255, 255, 1)'))
		for (const part of this.prefabDraft ?? [])
			lines.push(...this.outline(part.shape, part.fits ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 90, 80, 1)'))
		for (const square of this.squareBrushes) lines.push(...this.outline(square, 'rgba(255, 255, 255, 0.9)'))
		lines.push(...this.markerLines())
		lines.push(...this.thingLines())
		lines.push(...this.emitterLines())
		lines.push(...this.waterfallLines())
		lines.push(...this.lightLines())
		lines.push(...this.effectLines())
		lines.push(...this.decalLines())
		lines.push(...this.mistLines())
		// the lasso a selection is drawn with, closed
		if (this.lasso && this.lasso.length > 1)
			lines.push({ points: [...this.lasso, this.lasso[0]], color: 'rgba(255, 255, 255, 0.9)', destination: false })
		// the room buildings and mines take
		if (this.host.overlays.has('footprints')) {
			for (const object of this.host.map.objects) {
				if (!this.host.registry.units.has(object.type)) continue
				const def = this.host.registry.unit(object.type)
				if (def.kind === 'unit') continue
				const { w, d } = footprintOf(def)
				const corner = footprintCell(object.x, object.z, w, d)
				lines.push(...this.outline({ kind: 'rect', x: corner.x + w / 2, z: corner.z + d / 2, width: w, depth: d }, 'rgba(255, 255, 255, 0.7)'))
			}
		}
		// how far the creeps of each camp notice who comes near
		if (this.host.overlays.has('camps')) {
			for (const camp of this.host.map.camps) {
				const reach = Math.max(
					0,
					...camp.units.filter((type) => this.host.registry.units.has(type)).map((type) => farthestAcquisition(this.host.registry.unit(type)))
				)
				if (reach) lines.push(...this.outline({ kind: 'circle', x: camp.x, z: camp.z, radius: reach }, 'rgba(255, 120, 90, 0.8)'))
			}
		}
		// the views saved under names: where they look, and an arrow from where they look from
		for (const camera of this.host.map.cameras) {
			const back = camera.distance * Math.cos(camera.pitch)
			const from = { x: camera.x - Math.sin(camera.yaw) * Math.min(back, 12), z: camera.z - Math.cos(camera.yaw) * Math.min(back, 12) }
			const color = 'rgba(255, 220, 120, 0.85)'
			lines.push(...this.outline({ kind: 'circle', x: camera.x, z: camera.z, radius: 0.6 }, color))
			lines.push(...this.polyline([from, camera], color, true))
		}
		// what the measure tool measured: straight, and on foot
		const measured = this.host.tool.measurement
		if (measured) {
			lines.push(...this.outline({ kind: 'circle', x: measured.from.x, z: measured.from.z, radius: 0.4 }, 'rgba(255, 255, 255, 1)'))
			if (measured.to) {
				lines.push(...this.polyline([measured.from, measured.to], 'rgba(255, 255, 255, 0.6)', false))
				if (measured.walk) lines.push(...this.polyline(measured.walk.points, 'rgba(120, 230, 255, 1)', true))
			}
		}
		// selected doodads: a white ring as far as they reach
		for (const id of this.host.selection.ids('doodads')) {
			const doodad = this.host.doc.markers.doodad(id)
			if (doodad)
				lines.push(
					...this.outline(
						{ kind: 'circle', x: doodad.x, z: doodad.z, radius: Math.max(this.host.doodads.reach(doodad), 0.3) },
						'rgba(255, 255, 255, 1)'
					)
				)
		}
		return lines
	}

	/**
	 * Mist, weather, clouds and the picture's zones in places: each area's outline in its colour (weather's a rain blue, a zone's amber), while
	 * the area tool is picked for it or the Look panel is open; the one picked white. An area over a region is drawn
	 * where the region is
	 */
	private mistLines(): ScreenLine[] {
		const { host } = this
		const looks = host.map.environment
		const kinds = [
			{
				for: 'mist',
				areas: looks?.mist?.areas ?? [],
				color: (area: { color?: readonly number[] }) => area.color ?? looks?.mist?.ground?.color ?? MIST_COLOR
			},
			{ for: 'weather', areas: looks?.weather?.areas ?? [], color: () => WEATHER_COLOR },
			{ for: 'clouds', areas: looks?.cloudLayer?.patches ?? [], color: () => looks?.cloudLayer?.color ?? CLOUD_COLOR },
			{ for: 'picture', areas: looks?.pictureZones ?? [], color: () => PICTURE_COLOR }
		] as const
		if (kinds.every((kind) => !kind.areas.length)) return []
		const lookOpen = host.dock?.stateOf('look') !== 'closed'
		const lines: ScreenLine[] = []
		const css = (color: readonly number[], alpha: number) => `rgba(${color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`
		for (const kind of kinds) {
			const picking = host.tool.picked.kind === 'area' && host.tool.picked.for === kind.for
			if (!picking && !lookOpen) continue
			const selected = host.selection.ids(AREA_KINDS[kind.for])
			for (const area of kind.areas) {
				const shape = areaShapeOf(area.shape, host.map.regions)
				if (!shape) continue
				// picked with the tool, or selected (in the Hierarchy, by a box)
				const picked = (picking && host.tool.area === area.id) || selected.has(area.id)
				const color = picked ? [1, 1, 1] : kind.color(area as { color?: readonly number[] })
				lines.push(...this.outline(shape, css(color, picking || picked ? 1 : 0.7)))
			}
		}
		return lines
	}

	/**
	 * The effects of the map: a sparkle where each is (white while selected), and the way it is turned while it is
	 * selected or their tool is picked. Faded where it is put out
	 */
	private effectLines(): ScreenLine[] {
		const pose = this.host.camera.pose()
		const key = [
			this.host.map.environment?.fx,
			this.host.tool.picked.kind,
			[...this.host.selection.ids('fx')].join(),
			pose.x,
			pose.z,
			pose.distance,
			pose.pitch,
			pose.yaw,
			// (a panel opened beside the view makes it narrower, the camera as it was)
			this.host.canvas.clientWidth,
			this.host.canvas.clientHeight,
			this.host.doc.terrainVersion,
			this.host.hidden.has('fx'),
			this.host.editorState.version
		]
		if (this.effectLinesKept && key.every((part, i) => part === this.effectLinesKept!.key[i])) return this.effectLinesKept.lines
		const lines: ScreenLine[] = []
		this.effectLinesKept = { key, lines }
		if (this.host.hidden.has('fx')) return lines
		const shown = this.host.tool.picked.kind === 'effect'
		const { focus } = this.host.camera
		const sees = pose.distance * 2.5
		for (const effect of this.host.map.environment?.fx ?? []) {
			if (this.host.editorState.isHidden({ effect: effect.id })) continue
			const chosen = this.host.selection.ids('fx').has(effect.id)
			if (!chosen && Math.hypot(effect.x - focus.x, effect.z - focus.z) > sees) continue
			const alpha = shown || chosen ? 1 : effect.on === false ? 0.3 : 0.75
			const color = chosen ? `rgba(255, 255, 255, ${alpha})` : `rgba(240, 140, 255, ${alpha})`
			// a four-pointed star, long along the map's axes and short between
			const star: Vec2[] = []
			for (let i = 0; i <= 8; i++) {
				const a = (i / 8) * Math.PI * 2
				const r = MARKER_SIZE * (i % 2 ? 0.35 : 1.15)
				star.push({ x: effect.x + Math.cos(a) * r, z: effect.z + Math.sin(a) * r })
			}
			lines.push(...this.polyline(star, color, false))
			if ((chosen || shown) && effect.turn !== undefined) {
				const way = { x: effect.x + Math.cos(effect.turn) * 1.8, z: effect.z - Math.sin(effect.turn) * 1.8 }
				lines.push(...this.polyline([effect, way], color, true))
			}
		}
		return lines
	}
	private effectLinesKept?: { key: unknown[]; lines: ScreenLine[] }

	/**
	 * The lights of the map: a small sun where each is, in its colour (white while selected), and how far it reaches
	 * while it is selected or their tool is picked; a spot's way, an arrow. Brighter while their tool is picked
	 */
	private lightLines(): ScreenLine[] {
		// the same as the frame before while nothing of them, the view or the selection changed
		const pose = this.host.camera.pose()
		const key = [
			this.host.map.environment?.lights,
			this.host.tool.picked.kind,
			[...this.host.selection.ids('lights')].join(),
			pose.x,
			pose.z,
			pose.distance,
			pose.pitch,
			pose.yaw,
			// (a panel opened beside the view makes it narrower, the camera as it was)
			this.host.canvas.clientWidth,
			this.host.canvas.clientHeight,
			this.host.doc.terrainVersion,
			this.host.hidden.has('lights'),
			this.host.editorState.version
		]
		if (this.lightLinesKept && key.every((part, i) => part === this.lightLinesKept!.key[i])) return this.lightLinesKept.lines
		const lines = this.drawLightLines()
		this.lightLinesKept = { key, lines }
		return lines
	}
	private lightLinesKept?: { key: unknown[]; lines: ScreenLine[] }

	private drawLightLines(): ScreenLine[] {
		const lines: ScreenLine[] = []
		if (this.host.hidden.has('lights')) return lines
		const shown = this.host.tool.picked.kind === 'light'
		const css = (color: readonly number[], alpha: number) => `rgba(${color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`
		// what is far past the view is not drawn: a map of hundreds of lights would spend the frame on it
		const { focus } = this.host.camera
		const sees = this.host.camera.pose().distance * 2.5
		const width = this.host.canvas.clientWidth
		const height = this.host.canvas.clientHeight
		for (const light of this.host.map.environment?.lights ?? []) {
			if (this.host.editorState.isHidden({ light: light.id })) continue
			const chosen = this.host.selection.ids('lights').has(light.id)
			if (!chosen && Math.hypot(light.x - focus.x, light.z - focus.z) > sees + (light.range ?? 8)) continue
			// off the screen by more than it reaches, once its middle and its reach are seen there: nothing of it shows
			if (!chosen) {
				const ground = this.host.doc.terrain.heightAt(light.x, light.z)
				const middle = this.host.picking.project(light.x, ground, light.z)
				if (!middle) continue
				const edge = shown ? this.host.picking.project(light.x + (light.range ?? 8), ground, light.z) : undefined
				const reach = edge ? Math.hypot(edge.x - middle.x, edge.y - middle.y) : 0
				const margin = reach + 24
				if (middle.x < -margin || middle.y < -margin || middle.x > width + margin || middle.y > height + margin) continue
			}
			const color = css(chosen ? [1, 1, 1] : (light.color ?? [1, 0.78, 0.5]), shown || chosen ? 1 : light.on === false ? 0.3 : 0.7)
			lines.push(...this.outline({ kind: 'circle', x: light.x, z: light.z, radius: MARKER_SIZE * 0.6 }, color, 12))
			// its rays
			for (let i = 0; i < 4; i++) {
				const a = (i / 4) * Math.PI * 2 + Math.PI / 4
				const from = { x: light.x + Math.cos(a) * MARKER_SIZE * 0.85, z: light.z + Math.sin(a) * MARKER_SIZE * 0.85 }
				const to = { x: light.x + Math.cos(a) * MARKER_SIZE * 1.25, z: light.z + Math.sin(a) * MARKER_SIZE * 1.25 }
				lines.push(...this.polyline([from, to], color, false))
			}
			if (light.kind === 'spot') {
				const [dx, , dz] = light.direction ?? [0, -1, 0]
				const flat = Math.hypot(dx, dz)
				if (flat > 0.05) lines.push(...this.polyline([light, { x: light.x + (dx / flat) * 2, z: light.z + (dz / flat) * 2 }], color, true))
			}
			if (chosen || shown) {
				const reach = light.range ?? 8
				// as many points as it is big: a small ring of 48 is mostly work for nothing
				const around = Math.min(CIRCLE_POINTS, Math.max(16, Math.round(reach * 4)))
				lines.push(
					...this.outline(
						{ kind: 'circle', x: light.x, z: light.z, radius: reach },
						css(chosen ? [1, 1, 1] : (light.color ?? [1, 0.78, 0.5]), 0.45),
						around
					)
				)
			}
		}
		return lines
	}

	/**
	 * The decals of the map: the square each covers, turned as it is, white while selected; every one's while their tool
	 * is picked, faint. Nothing of those hidden
	 */
	private decalLines(): ScreenLine[] {
		const { host } = this
		return this.kept('decals', [[...host.selection.ids('decals')].join(), host.hidden.has('decals')], () => {
			const lines: ScreenLine[] = []
			if (host.hidden.has('decals')) return lines
			const shown = host.tool.picked.kind === 'decal'
			const selected = host.selection.ids('decals')
			for (const decal of host.map.environment?.decals ?? []) {
				const picked = selected.has(decal.id)
				if ((!picked && !shown) || host.editorState.isHidden({ decal: decal.id })) continue
				const half = (decal.size ?? host.options.view.ground?.decals?.[decal.look]?.size ?? 2) / 2
				const cos = Math.cos(decal.facing ?? 0)
				const sin = Math.sin(decal.facing ?? 0)
				const corner = (across: number, along: number): Vec2 => ({
					x: decal.x + across * cos + along * sin,
					z: decal.z - across * sin + along * cos
				})
				const square = [corner(-half, -half), corner(half, -half), corner(half, half), corner(-half, half), corner(-half, -half)]
				lines.push(...this.polyline(square, picked ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 190, 90, 0.6)', false))
				// which way it is turned: its top
				if (picked) lines.push(...this.polyline([decal, corner(0, half)], 'rgba(255, 255, 255, 0.8)', false))
			}
			return lines
		})
	}

	/** The sounds of the map: a small ring where each is, and how far it is heard. Brighter while their tool is picked */
	private emitterLines(): ScreenLine[] {
		return this.kept('sounds', [this.host.tool.emitter, [...this.host.selection.ids('sounds')].join()], () => this.drawEmitterLines())
	}

	private drawEmitterLines(): ScreenLine[] {
		const lines: ScreenLine[] = []
		const shown = this.host.tool.picked.kind === 'sound'
		const selected = this.host.selection.ids('sounds')
		;(this.host.map.environment?.sounds ?? []).forEach((emitter) => {
			const picked = (shown && this.host.tool.emitter === emitter.id) || selected.has(emitter.id)
			const color = picked ? 'rgba(255, 255, 255, 1)' : `rgba(120, 200, 255, ${shown ? 0.95 : 0.5})`
			lines.push(...this.outline({ kind: 'circle', x: emitter.x, z: emitter.z, radius: MARKER_SIZE * 0.7 }, color))
			if (shown || picked)
				lines.push(
					...this.outline(
						{ kind: 'circle', x: emitter.x, z: emitter.z, radius: emitter.reach },
						picked ? 'rgba(255, 255, 255, 0.6)' : 'rgba(120, 200, 255, 0.4)'
					)
				)
		})
		return lines
	}

	/**
	 * The waterfalls put down by hand: the line of each one's lip and an arrow the way it falls, white while selected,
	 * brighter while their tool is picked. Not while they are hidden
	 */
	private waterfallLines(): ScreenLine[] {
		const { host } = this
		return this.kept('waterfalls', [[...host.selection.ids('waterfalls')].join(), host.hidden.has('waterfalls')], () => {
			const lines: ScreenLine[] = []
			if (host.hidden.has('waterfalls')) return lines
			const shown = host.tool.picked.kind === 'waterfall'
			const selected = host.selection.ids('waterfalls')
			for (const fall of host.map.environment?.waterfalls ?? []) {
				if (host.editorState.isHidden({ waterfall: fall.id })) continue
				const picked = selected.has(fall.id)
				const color = picked ? 'rgba(255, 255, 255, 1)' : `rgba(110, 210, 255, ${shown ? 0.95 : 0.55})`
				const ahead = { x: Math.sin(fall.facing), z: Math.cos(fall.facing) }
				const half = (fall.width ?? 2) / 2
				const side = (k: number) => ({ x: fall.x + ahead.z * half * k, z: fall.z - ahead.x * half * k })
				lines.push(...this.polyline([side(-1), side(1)], color, false))
				lines.push(...this.polyline([fall, { x: fall.x + ahead.x * 1.5, z: fall.z + ahead.z * 1.5 }], color, true))
			}
			return lines
		})
	}

	/**
	 * Things of the game's own kinds: each as its kind draws it (`MapKindDef.draw`), or the editor's mark for one: a
	 * ring where it is, a tick the way it faces, and how far it reaches. In the kind's colour, white while selected,
	 * brighter while the kind's tool is picked
	 */
	private thingLines(): ScreenLine[] {
		const { host } = this
		const selected = host.kinds.list().map((kind) => `${kind.id}:${[...host.selection.ids(kindCollection(kind.id))].join(',')}`)
		const hidden = host.kinds.list().map((kind) => host.hidden.has(kind.id))
		return this.kept('things', [host.tool.picked.kind === 'thing' ? host.tool.picked.thing : '', ...selected, ...hidden], () => this.drawThingLines())
	}

	private drawThingLines(): ScreenLine[] {
		const lines: ScreenLine[] = []
		const { host } = this
		const css = (color: readonly number[], alpha: number) => `rgba(${color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`
		for (const kind of host.kinds.list()) {
			if (host.hidden.has(kind.id)) continue
			const shown = host.tool.picked.kind === 'thing' && host.tool.picked.thing === kind.id
			const selected = host.selection.ids(kindCollection(kind.id))
			for (const thing of host.doc.things.of(kind.id)) {
				const chosen = !!selected?.has(thing.id)
				const color = css(chosen ? [1, 1, 1] : (kind.color ?? THING_COLOR), shown || chosen ? 1 : 0.7)
				const shapes: KindShape[] = kind.draw?.(thing, { selected: chosen, color }) ?? thingMark(kind, thing)
				for (const shape of shapes) {
					if ('ring' in shape) lines.push(...this.outline({ kind: 'circle', ...shape.ring }, shape.color ?? color))
					else lines.push(...this.polyline(shape.line, shape.color ?? color, !!shape.arrow))
				}
			}
		}
		return lines
	}

	/** Points with the way they face, and paths through their points: brighter while their tools are picked */
	private markerLines(): ScreenLine[] {
		const { host } = this
		return this.kept(
			'markers',
			[
				JSON.stringify(host.tool.marker ?? null),
				[...host.selection.ids('points')].join(','),
				[...host.selection.ids('paths')].join(','),
				host.hidden.has('points'),
				host.hidden.has('paths')
			],
			() => this.drawMarkerLines()
		)
	}

	private drawMarkerLines(): ScreenLine[] {
		const lines: ScreenLine[] = []
		const picked = this.host.tool.marker
		const css = (color: readonly number[], alpha: number) => `rgba(${color.map((c) => Math.round(c * 255)).join(', ')}, ${alpha})`
		const shown = this.host.tool.picked.kind === 'point' || this.host.tool.picked.kind === 'path'
		for (const point of this.host.hidden.has('points') ? [] : this.host.map.points) {
			if (this.host.editorState.isHidden({ point: point.id })) continue
			const chosen = picked?.point === point.id || this.host.selection.ids('points').has(point.id)
			const color = css(chosen ? [1, 1, 1] : (point.color ?? [1, 1, 1]), shown || chosen ? 1 : 0.6)
			lines.push(...this.outline({ kind: 'circle', x: point.x, z: point.z, radius: MARKER_SIZE }, color))
			// the way it faces, with a dot at the end
			const ahead = { x: point.x + Math.sin(point.facing) * MARKER_SIZE * 2.5, z: point.z + Math.cos(point.facing) * MARKER_SIZE * 2.5 }
			lines.push(...this.polyline([point, ahead], color, true))
		}
		for (const path of this.host.hidden.has('paths') ? [] : this.host.map.paths) {
			if (this.host.editorState.isHidden({ path: path.id })) continue
			const chosen = picked?.path === path.id || this.host.selection.ids('paths').has(path.id)
			const color = css(chosen ? [1, 1, 1] : (path.color ?? [1, 1, 1]), shown || chosen ? 1 : 0.6)
			lines.push(...this.polyline(path.points, color, false))
			// its points, to take hold of, while its tool is picked: the one picked bigger
			if (!shown) continue
			path.points.forEach((point, i) => {
				const vertex = picked?.path === path.id ? picked.vertex : undefined
				const size = vertex === i ? MARKER_SIZE * 0.8 : MARKER_SIZE * 0.4
				lines.push(...this.outline({ kind: 'circle', x: point.x, z: point.z, radius: size }, color))
			})
		}
		return lines
	}

	/** A line through points of the map, following the ground between them */
	private polyline(through: readonly Vec2[], color: string, destination: boolean): ScreenLine[] {
		const points: Vec2[] = []
		for (let i = 0; i < through.length; i++) {
			if (i === 0) {
				points.push(through[0])
				continue
			}
			const a = through[i - 1]
			const b = through[i]
			const steps = Math.max(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / OUTLINE_STEP), 1)
			for (let s = 1; s <= steps; s++) points.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps })
		}
		const lines = this.screenLines(points, color)
		if (destination && lines.length) lines[lines.length - 1].destination = true
		return lines
	}

	/** The outline of a shape on the screen, in as many pieces as it is seen in */
	private outline(shape: AreaShape, color: string, around = CIRCLE_POINTS): ScreenLine[] {
		const points: Vec2[] = []
		if (shape.kind === 'circle') {
			for (let i = 0; i <= around; i++) {
				const angle = (i / around) * Math.PI * 2
				points.push({ x: shape.x + Math.sin(angle) * shape.radius, z: shape.z + Math.cos(angle) * shape.radius })
			}
		} else {
			const corners =
				shape.kind === 'polygon'
					? shape.points.map((point) => ({ x: shape.x + point.x, z: shape.z + point.z }))
					: [
							{ x: shape.x - shape.width / 2, z: shape.z - shape.depth / 2 },
							{ x: shape.x + shape.width / 2, z: shape.z - shape.depth / 2 },
							{ x: shape.x + shape.width / 2, z: shape.z + shape.depth / 2 },
							{ x: shape.x - shape.width / 2, z: shape.z + shape.depth / 2 }
						]
			// a point every so often along each side, so that the line follows the hills
			for (let i = 0; i < corners.length; i++) {
				const a = corners[i]
				const b = corners[(i + 1) % corners.length]
				const steps = Math.max(Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / OUTLINE_STEP), 1)
				for (let s = 0; s < steps; s++) points.push({ x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps })
			}
			points.push(corners[0])
		}
		return this.screenLines(points, color)
	}

	/** Points of the map on the screen, on the ground: a line in as many pieces as it is seen in */
	private screenLines(points: readonly Vec2[], color: string): ScreenLine[] {
		const { terrain } = this.host.doc
		const lines: ScreenLine[] = []
		let piece: { x: number; y: number }[] = []
		for (const point of points) {
			const at = this.host.picking.project(point.x, terrain.heightAt(point.x, point.z) + OUTLINE_LIFT, point.z)
			// behind the camera: the line breaks there
			if (at) piece.push(at)
			else if (piece.length) {
				lines.push({ points: piece, color, destination: false })
				piece = []
			}
		}
		if (piece.length) lines.push({ points: piece, color, destination: false })
		return lines
	}

	showBox(box: ScreenRect | null): void {
		this.box = box
	}

	showBrush(point: Vec2 | null, radius: number, shape: 'round' | 'square' = 'round'): void {
		// the ring is round: a square brush is drawn as an outline on the ground instead
		this.host.drawing.renderer.setBrush(shape === 'round' ? point : null, radius)
		// where the map's symmetry strokes it again too
		const places = point ? this.host.doc.batch.mirrors({ ...point, facing: 0 }) : []
		this.squareBrushes =
			shape === 'square' ? places.map((at) => ({ kind: 'rect' as const, x: at.x, z: at.z, width: radius * 2, depth: radius * 2 })) : []
		const rings = this.host.drawing.renderer.kit.optional(GROUND_RINGS)
		if (!rings) return
		const round = shape === 'round'
		for (let i = 1; i < 4; i++) {
			const at = places[i]
			rings.set(
				`brush:mirror:${i}`,
				round && at ? { x: at.x, z: at.z, radius, width: Math.min(Math.max(radius * 0.03, 0.1), 0.3), color: BRUSH_RING, alpha: 0.5 } : null
			)
		}
		// how far in it works in full: a fainter circle where its soft edge begins
		const softness = this.host.tool.brush.softness ?? 0
		const inner = round && point && softness > 0.05 && softness < 0.95 ? radius * (1 - softness) : 0
		rings.set('brush:soft', inner && point ? { x: point.x, z: point.z, radius: inner, width: 0.06, color: BRUSH_RING, alpha: 0.35 } : null)
	}
}
