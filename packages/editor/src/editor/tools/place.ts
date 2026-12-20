import { type AreaShape, footprintOf, type MapDoodad, type MapObject, shapeAt, type Vec2 } from '@v12-engine/engine'
import { turnGround } from '#editor/editor/map/prefabs'
import type { PrefabModel } from '#editor/editor/parts/prefabGhost'
import { onGrid, snapsNow } from './snapping'
import type { Tool, ToolHost, ToolPointer } from './types'

/** Less than this, a press is taken for a click, not a drag that turns what was put down */
const TURN_DRAG = 0.4

/**
 * How what is put down faces and how big it is: the way `[` and `]` turned it, or a turn and size of its own each time
 * when the editor says so (`ToolHost.placing`)
 */
function placement(host: ToolHost): { facing: number; size: number } {
	const { randomTurn, randomSize } = host.tool.placing
	// from the map's own chances (`MapDocument.rng`): a seeded editor places the same way again
	const random = () => host.doc.rng.next()
	const facing = randomTurn ? Math.round(random() * Math.PI * 2 * 100) / 100 : host.tool.facing
	const size = randomSize ? Math.round((1 + (random() * 2 - 1) * randomSize) * 100) / 100 : 1
	return { facing, size }
}

/**
 * Puts things down one by one: what the palette picked, for the owner it picked, and again where the map's symmetry
 * says. A drag from where it went down turns it to face the way it is dragged
 */
export class PlaceTool implements Tool {
	readonly cursor = 'target'
	private press: { at: Vec2; placed: MapObject[]; wall?: boolean } | null = null

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.press !== null
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'place' || !pointer.ground) return
		// a piece of wall: a drag lays a line of them (`placeWall`), redone as the drag goes on
		if (host.registry.units.has(tool.type) && host.registry.unit(tool.type).wall) {
			host.doc.begin(`Lay ${host.registry.unit(tool.type).name}`)
			const placed = host.doc.batch.placeWall(tool.type, tool.owner, pointer.ground, pointer.ground)
			this.press = { at: pointer.ground, placed, wall: true }
			host.changed()
			return
		}
		const { facing, size } = placement(host)
		// a unit stands on the grid's crossings when the handles snap (Ctrl held: the other way round); a structure always
		// sits on its cells, which `ObjectsArea.snap` sees to
		const onUnit = host.registry.units.has(tool.type) && host.registry.unit(tool.type).kind === 'unit'
		const ground = onUnit && snapsNow(host.tool.gizmo.snap, !!pointer.ctrl) ? onGrid(pointer.ground, host.prefs.grid) : pointer.ground
		host.doc.begin(`Place ${host.registry.units.has(tool.type) ? host.registry.unit(tool.type).name : tool.type}`)
		const placed = host.doc.batch.placeMirrored(tool.type, tool.owner, ground, facing, { scale: size })
		if (!placed.length) {
			host.doc.cancel()
			host.say(host.doc.objects.whyNot(tool.type, ground) ?? 'It does not fit there')
			return
		}
		this.press = { at: ground, placed }
		host.changed()
	}

	pointerMove(pointer: ToolPointer): void {
		const { press, host } = this
		if (!press || !pointer.ground) return
		if (press.wall) {
			// the line from where it went down to here, in the place of the one before
			const { picked: tool } = host.tool
			if (tool.kind !== 'place') return
			host.doc.objects.removeObjects(press.placed.map((object) => object.id))
			press.placed = host.doc.batch.placeWall(tool.type, tool.owner, press.at, pointer.ground)
			host.changed()
			return
		}
		const dx = pointer.ground.x - press.at.x
		const dz = pointer.ground.z - press.at.z
		if (Math.hypot(dx, dz) < TURN_DRAG) return
		// the first faces the way it is dragged, the mirrored ones as the symmetry turns that
		const [first] = press.placed
		const mirrors = host.doc.batch.mirrors({ x: first.x, z: first.z, facing: Math.atan2(dx, dz) })
		for (const object of press.placed) {
			const mirror = mirrors.reduce((best, m) =>
				Math.hypot(m.x - object.x, m.z - object.z) < Math.hypot(best.x - object.x, best.z - object.z) ? m : best
			)
			host.doc.objects.transform([object.id], { facing: mirror.facing })
		}
		host.changed()
	}

	pointerUp(): void {
		if (!this.press) return
		this.press = null
		this.host.doc.commit()
		this.host.changed()
	}

	frame(ground: Vec2 | null): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'place' || !ground || this.press) host.screen.showGhost(null)
		else host.screen.showGhost(tool.type, ground, !host.doc.objects.whyNot(tool.type, ground))
	}

	cancel(): void {
		if (this.press) {
			this.press = null
			this.host.doc.cancel()
			this.host.changed()
		}
		this.host.screen.showGhost(null)
	}
}

/** Puts down a camp of the creeps picked for it */
export class CampTool implements Tool {
	readonly cursor = 'target'

	constructor(private readonly host: ToolHost) {}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'camp' || !pointer.ground) return
		if (host.doc.objects.addCamp(pointer.ground, tool.units)) host.changed()
		else host.say(tool.units.length ? 'A camp cannot stand in deep water' : 'Pick the creeps of the camp first')
	}
}

/** Sets where a player starts, with one click, and goes back to selecting */
export class StartTool implements Tool {
	readonly cursor = 'target'

	constructor(private readonly host: ToolHost) {}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'start' || !pointer.ground) return
		host.doc.players.setStart(tool.player, pointer.ground)
		host.changed()
		host.setTool({ kind: 'select' })
	}
}

/**
 * Puts down scenery (`MapDoodad`): the model the palette picked, where the ground is clicked, facing the way `[` and
 * `]` turn it, and again where the map's symmetry says. A drag from where it went down turns it. Many in a row: the
 * tool stays picked
 */
export class DoodadTool implements Tool {
	readonly cursor = 'target'
	private press: { at: Vec2; placed: MapDoodad[] } | null = null
	/** Whether the press snaps: the handles' setting, the other way round with Ctrl */
	private snapping = false

	constructor(private readonly host: ToolHost) {}

	get busy(): boolean {
		return this.press !== null
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'doodad' || !pointer.ground) return
		const { facing, size } = placement(host)
		// in steps of the grid and of the turn, when the handles snap (Ctrl held: the other way round)
		const snapping = snapsNow(host.tool.gizmo.snap, !!pointer.ctrl)
		const at = snapping ? onGrid(pointer.ground, host.prefs.grid) : pointer.ground
		this.snapping = snapping
		host.doc.begin('Put down a doodad')
		const placed = host.doc.batch.addDoodadMirrored(tool.model, at, { yaw: facing, scale: [size, size, size] })
		this.press = { at, placed }
		host.changed()
	}

	pointerMove(pointer: ToolPointer): void {
		const { press, host } = this
		if (!press || !pointer.ground) return
		const dx = pointer.ground.x - press.at.x
		const dz = pointer.ground.z - press.at.z
		if (Math.hypot(dx, dz) < TURN_DRAG) return
		let yaw = Math.atan2(dx, dz)
		if (this.snapping) {
			const step = (host.prefs.angleStep * Math.PI) / 180
			yaw = Math.round(yaw / step) * step
		}
		const [first] = press.placed
		const mirrors = host.doc.batch.mirrors({ x: first.x, z: first.z, facing: yaw })
		press.placed.forEach((doodad, i) => host.doc.markers.setDoodad(doodad.id, { yaw: mirrors[i]?.facing ?? yaw }))
		host.changed()
	}

	pointerUp(): void {
		if (!this.press) return
		this.press = null
		this.host.doc.commit()
		this.host.changed()
	}

	cancel(): void {
		if (!this.press) return
		this.press = null
		this.host.doc.cancel()
		this.host.changed()
	}
}

/** How far a prefab's parts are drawn ahead of the click: the prefab as it would stand, turned as the placing turn says */
function prefabParts(host: ToolHost, name: string, ground: Vec2, turn: number, size: number): { shape: AreaShape; fits: boolean }[] | undefined {
	const file = host.clipboard.prefabFile(name)
	if (!file) return undefined
	const cos = Math.cos(turn)
	const sin = Math.sin(turn)
	const place = (p: Vec2): Vec2 => {
		const x = p.x * size
		const z = p.z * size
		return { x: ground.x + x * cos + z * sin, z: ground.z - x * sin + z * cos }
	}
	const parts: { shape: AreaShape; fits: boolean }[] = []
	for (const object of file.contents.objects) {
		const at = place(object)
		const def = host.registry.units.has(object.type) ? host.registry.unit(object.type) : undefined
		const fits = !host.doc.objects.whyNot(object.type, at)
		if (def && def.kind !== 'unit') {
			const { w, d } = footprintOf(def)
			const snapped = host.doc.objects.snap(object.type, at)
			parts.push({ shape: { kind: 'rect', x: snapped.x, z: snapped.z, width: w * size, depth: d * size }, fits })
		} else parts.push({ shape: { kind: 'circle', x: at.x, z: at.z, radius: (def?.radius ?? 0.5) * size }, fits })
	}
	// the ground it brings, turned by quarters as it will be written
	if (file.ground) {
		const quarters = ((Math.round(turn / (Math.PI / 2)) % 4) + 4) % 4
		const g = turnGround(file.ground, quarters)
		parts.push({
			shape: { kind: 'rect', x: ground.x + g.x + g.width / 2, z: ground.z + g.z + g.depth / 2, width: g.width, depth: g.depth },
			fits: true
		})
	}
	for (const camp of file.contents.camps) parts.push({ shape: { kind: 'circle', ...place(camp), radius: 1.2 }, fits: true })
	for (const doodad of file.contents.doodads) parts.push({ shape: { kind: 'circle', ...place(doodad), radius: 0.4 * size }, fits: true })
	for (const region of file.contents.regions) {
		const at = place(region.shape)
		parts.push({
			shape: shapeAt(region.shape, at, size),
			fits: true
		})
	}
	return parts
}

/**
 * The models of a prefab as it would stand, for the ghost of it: its buildings, by their types, and its scenery, each
 * turned as the prefab is and on the ground under it. Units have none (a character is not drawn so)
 */
function prefabModels(host: ToolHost, name: string, ground: Vec2, turn: number, size: number): PrefabModel[] {
	const file = host.clipboard.prefabFile(name)
	if (!file) return []
	const cos = Math.cos(turn)
	const sin = Math.sin(turn)
	const place = (p: Vec2): Vec2 => ({ x: ground.x + (p.x * cos + p.z * sin) * size, z: ground.z + (-p.x * sin + p.z * cos) * size })
	const models: PrefabModel[] = []
	for (const object of file.contents.objects) {
		const def = host.registry.units.has(object.type) ? host.registry.unit(object.type) : undefined
		if (!def || def.kind === 'unit') continue
		const at = place(object)
		const snapped = host.doc.objects.snap(object.type, at)
		const s = object.scale * size
		models.push({ type: object.type, ...snapped, yaw: object.facing + turn, scale: [s, s, s], fits: !host.doc.objects.whyNot(object.type, at) })
	}
	for (const doodad of file.contents.doodads) {
		const at = place(doodad)
		const [sx, sy, sz] = doodad.scale
		models.push({
			model: doodad.model,
			...at,
			y: doodad.y ? doodad.y * size : undefined,
			yaw: doodad.yaw + turn,
			scale: [sx * size, sy * size, sz * size],
			fits: true
		})
	}
	return models
}

/** Whether a prefab has a building among its parts: then its middle snaps to whole cells, as buildings do */
function hasBuildings(host: ToolHost, name: string): boolean {
	const file = host.clipboard.prefabFile(name)
	return !!file?.contents.objects.some((object) => host.registry.units.has(object.type) && host.registry.unit(object.type).kind !== 'unit')
}

/**
 * Puts a prefab of the game's down where the ground is clicked, its middle there: an instance of it, as one step each
 * time. Before the click, its parts are drawn on the ground as they would stand (white, red where one does not fit),
 * with the models of its buildings and scenery over them as a ghost; [ and ] turn it, R a quarter, and Shift and the wheel a step (the placing turn, as for a unit), the Place panel's random turn and size vary each one, and the
 * prefab's own variation leaves parts out by their chance
 */
export class PrefabTool implements Tool {
	readonly cursor = 'target'

	constructor(private readonly host: ToolHost) {}

	/** Where the prefab's middle goes for a point of the ground: on whole cells when it has a building */
	private anchor(name: string, ground: Vec2): Vec2 {
		return hasBuildings(this.host, name) ? { x: Math.round(ground.x), z: Math.round(ground.z) } : ground
	}

	/** How this placement is turned and sized: the placing turn, or at random as the panel and the prefab say */
	private pose(name: string): { turn: number; size: number } {
		const file = this.host.clipboard.prefabFile(name)
		const { randomTurn, randomSize } = this.host.tool.placing
		const quarters = file?.variation?.turn === 'quarters'
		const random = () => this.host.doc.rng.next()
		const turn =
			file?.variation?.turn === 'random' || randomTurn
				? quarters
					? Math.floor(random() * 4) * (Math.PI / 2)
					: Math.round(random() * Math.PI * 2 * 100) / 100
				: quarters
					? Math.round(this.host.tool.facing / (Math.PI / 2)) * (Math.PI / 2)
					: this.host.tool.facing
		const size = randomSize ? Math.round((1 + (random() * 2 - 1) * randomSize) * 100) / 100 : 1
		return { turn, size }
	}

	pointerDown(pointer: ToolPointer): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'prefab' || !pointer.ground) return
		const file = host.clipboard.prefabFile(tool.name)
		if (!file) return host.say(`There is no prefab ${tool.name}`)
		const { turn, size } = this.pose(tool.name)
		// the parts left out by their chance, this time
		const without: Partial<Record<string, number[]>> = {}
		for (const [kind, chances] of Object.entries(file.variation?.chance ?? {}))
			for (const [id, chance] of Object.entries(chances ?? {})) if (host.doc.rng.next() >= chance) (without[kind] ??= []).push(Number(id))
		// an instance that stays linked to the prefab: moved as one, updated with it (what fits is said by the editor)
		host.said(host.clipboard.placePrefab(tool.name, this.anchor(tool.name, pointer.ground), { turn, scale: size, without }))
		host.screen.showPrefabDraft(null)
		host.screen.showPrefabModels(null)
	}

	frame(ground: Vec2 | null): void {
		const { host } = this
		const { picked: tool } = host.tool
		if (tool.kind !== 'prefab' || !ground) {
			host.screen.showPrefabDraft(null)
			host.screen.showPrefabModels(null)
			return
		}
		const quarters = host.clipboard.prefabFile(tool.name)?.variation?.turn === 'quarters'
		const turn = quarters ? Math.round(host.tool.facing / (Math.PI / 2)) * (Math.PI / 2) : host.tool.facing
		const at = this.anchor(tool.name, ground)
		host.screen.showPrefabDraft(prefabParts(host, tool.name, at, turn, 1) ?? null)
		host.screen.showPrefabModels(prefabModels(host, tool.name, at, turn, 1))
	}

	cancel(): void {
		this.host.screen.showPrefabDraft(null)
		this.host.screen.showPrefabModels(null)
	}
}
