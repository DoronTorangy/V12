/**
 * What is seen through where it hides units: the client's `WorldSeeThrough` (`client/seeThrough.ts`) with no scene,
 * as far as it decides. Each frame the units that matter (the player's own, by default) are looked at from the
 * camera: whatever of the buildings, the trees and the scenery stands on the way from the camera to a unit's middle,
 * found by the buckets of an index the way crosses (not a test a thing a unit), is faded out over `fade` seconds,
 * and back in once nothing is behind it. The sums are the client's line for line (`inTheWay`, the easing, `hold`,
 * `decide`, `targets`, the settings: the map's over the game's over the defaults).
 *
 * What it does with a thing in the way is not a uniform of every material, as the client's plugin has it, but a word
 * to who draws the thing (`SeeThroughHost.show`): how much of it is left, from 1 (whole) down to the look's
 * `opacity`. The units' view draws a building so told in its `dither` variant, which leaves out the pixels of the
 * client's own 4 by 4 pattern its share does not reach (`shaders.ts`, `ditheredOut`: the client's
 * `if (see > (order + 0.5) / 16.0) discard`, `see` being the fade times what is left out), and in its plain variant
 * again once it is whole: only what is in the way is drawn by a shader that can `discard`, which on Apple's cards
 * costs the hidden-surface removal (the client's `hot` meshes, for the same reason).
 *
 * Or, in the `cutout` style, a hole is cut round each unit through what is in front of it (the client's cone from the
 * eye to the unit's middle, `radius` wide at the unit, soft at its rim): each unit something stands in front of is
 * eased in over `fade` as the client's (`cut`), written into a block of uniforms the views bind (`holes`: the share
 * left out, how many, each unit's middle and its hole's radius times how far it is eased in, the first
 * `SEE_HOLE_SLOTS`), and what stands in the way is told to draw itself in its `hole` variant (`show(thing, 1, true)`),
 * which leaves out the pattern's pixels inside a hole as the dither does a share (`SEE_HOLES`, `holeShare`).
 *
 * Unlike the client's: a thing fades whole, as its copies of a mesh do (`SEE_THROUGH_INSTANCE`); the client fades a
 * building and what is merged by each vertex, inside the round of what is faded, soft at its rim. A building's round
 * is its own reach (the radius of its box), so whole is what the client fades but that rim; a doodad merged into a
 * chunk is taken out of it onto a copy of its own while it is faded (`SceneryView.seeThrough`), so the rest of its
 * chunk stays whole. No sixteen at most of what fades: every thing in the way is told. Shadows are left be, as the
 * client's.
 */
import type { SeeThroughEntity, SeeThroughLook, SeeThroughTarget, SeeThroughThing } from '#client/client/seeThrough'
import type { MapSeeThrough } from '#client/client/maps/looks'
import { type Binding, uniformBinding } from '@v12-engine/render'

/** How many units holes are cut round at once (`cutout`), as the client's `SEE_THROUGH_SLOTS`: those found first */
export const SEE_HOLE_SLOTS = 16
/** Floats of the holes' block: the look (the share left out, how many), then each unit's middle and its hole's radius */
export const SEE_HOLE_FLOATS = 4 + SEE_HOLE_SLOTS * 4

/** The holes' binding in a kind's group (1) at `at`: a `hole` variant binds the world's block there (`holes`) */
export const seeHolesBinding = (at: number): Binding => uniformBinding('seeHoles', at)

/**
 * The holes' block at a binding of group 1 and how much of a point is left by them (`holeShare`): 1 outside every
 * hole, less inside one, in front of its unit, soft at its rim (the client's `cut`, line for line). A kind's `hole`
 * variant leaves out the pattern's pixels its share does not reach. Needs the frame's block (`FRAME`) before it
 */
export const SEE_HOLES = (at: number): string => /* wgsl */ `
struct SeeHoles {
	// how much of what is in a hole is left out (1 - opacity), how many units
	look: vec4f,
	units: array<vec4f, ${SEE_HOLE_SLOTS}>,
}
@group(1) @binding(${at}) var<uniform> seeHoles: SeeHoles;
fn holeShare(at: vec3f) -> f32 {
	let eye = frame.eye.xyz;
	let seen = at - eye;
	var see = 0.0;
	let count = min(u32(seeHoles.look.y), ${SEE_HOLE_SLOTS}u);
	for (var i = 0u; i < count; i++) {
		let middle = seeHoles.units[i];
		let toward = middle.xyz - eye;
		let far = max(length(toward), 1e-4);
		let way = toward / far;
		let along = dot(seen, way);
		if (middle.w > 0.0 && along < far - middle.w * 0.5) {
			let r = middle.w * along / far;
			see = max(see, 1.0 - smoothstep(r * 0.7, r, length(seen - way * along)));
		}
	}
	return 1.0 - see * seeHoles.look.x;
}
`

/** What is seen through when the game and the map say nothing of a part of it (the client's `SEE_THROUGH_DEFAULTS`) */
export const SEE_THROUGH_DEFAULTS = Object.freeze({
	who: 'own' as const,
	style: 'fade' as const,
	opacity: 0.3,
	fade: 0.25,
	radius: 1.6,
	trees: true,
	doodads: true,
	buildings: false
})

export type SeeThroughSettings = Required<Omit<MapSeeThrough, 'who'>> & { who: NonNullable<SeeThroughLook['who']> }

/** A doodad of the scenery as the index reads one */
interface IndexedDoodad {
	id: number
	x: number
	z: number
	y?: number
	model: string
	scale: readonly number[]
}

/** What is handed over to find what stands in the way, and to tell it (the client's `SeeThroughSources`) */
export interface SeeThroughHost {
	/** Where the camera is */
	eye(): { x: number; y: number; z: number } | undefined
	/** The entities the screen knows of: units to see, trees and buildings to see through */
	entities(): Iterable<SeeThroughEntity>
	/** Those selected now */
	selected(): ReadonlySet<number>
	/** Whether an entity is the player's or an ally's */
	friend(entity: SeeThroughEntity): boolean
	/** Where a unit is drawn this frame, its feet and how tall and wide it is */
	place(entity: SeeThroughEntity, out: SeeThroughTarget): SeeThroughTarget
	/** Whether a point is in the view, with some slack */
	inView(x: number, y: number, z: number): boolean
	/** How far round a tree or a building reaches and how high, as drawn: nothing until that is known */
	size(entity: SeeThroughEntity): { radius: number; top: number } | undefined
	ground(x: number, z: number): number
	/** The map's scenery: its doodads, how far each reaches, how big its model is (`SceneryView` as it is) */
	doodads?: {
		readonly version: number
		readonly all: readonly IndexedDoodad[]
		reach(doodad: IndexedDoodad): number
		sizeOf(model: string): readonly number[] | { y: number } | undefined
	}
	/**
	 * How much of a thing is drawn from now on: 1 whole, less while it stands in the way (down to the look's
	 * `opacity`); `hole` while it stands in front of a unit cut round (`cutout`): drawn with the holes cut through it
	 */
	show(thing: SeeThroughThing, share: number, hole?: boolean): void
	/** The holes' block the views bind (`SEE_HOLES`): written here each frame something is or was cut, and sent */
	holes?: { readonly data: Float32Array; write(): void }
}

interface Entry extends SeeThroughThing {
	kind: SeeThroughThing['kind']
	x: number
	z: number
	radius: number
	base: number
	top: number
	fade: number
	entity?: SeeThroughEntity
	sized: boolean
	/** The frame it was last found in the way in */
	wanted: number
	/** Held seen through by code (`hold`) */
	held: number
	bucket: number
	/** The share it was last told, and whether with the holes */
	shown: number
	holed: boolean
}

/** How big a bucket of the index is, in cells on a side */
const BUCKET = 4
const keyOf = (bx: number, bz: number): number => (bx + 4096) * 8192 + (bz + 4096)
/** What a thing not sized yet is taken to be */
const UNSIZED = { radius: 1, top: 4 }

/** How much of a thing is left at a fade: all of it at 0, the look's `opacity` at 1 (the client's `see * seeThroughLook.x`) */
export const sharedAt = (fade: number, opacity: number): number => 1 - fade * (1 - Math.min(Math.max(opacity, 0), 1))

export class SeeThrough {
	/** What the game says (`GameView.world.seeThrough`): nothing said is nothing seen through, unless the map says */
	look: SeeThroughLook | undefined
	/** What the map says (`MapEnvironment.seeThrough`), over the game's */
	map: MapSeeThrough | undefined
	/** The units to see through to, in code, in place of `who`: given the scene's own to start from */
	targets?: (units: readonly SeeThroughTarget[]) => Iterable<SeeThroughTarget>
	/** Whether a thing is seen through for a unit it stands in front of, in code: nothing as found */
	decide?: (thing: SeeThroughThing, unit: SeeThroughTarget) => boolean | undefined
	/** What it took of the last frames, in milliseconds a frame, smoothed; things and units looked at in the last */
	cost = 0
	tested = 0
	units = 0

	private host?: SeeThroughHost
	private readonly grid = new Map<number, Entry[]>()
	private readonly entities = new Map<number, Entry>()
	private readonly doodads = new Map<number, Entry>()
	private doodadVersion = -1
	private readonly eased = new Set<Entry>()
	private frameNo = 0
	private maxRadius = 2
	private maxTop = 6
	private list: SeeThroughTarget[] = []
	private readonly pool: SeeThroughTarget[] = []
	/** Units cut round (`cutout`), by id, and how far eased in */
	private readonly cut = new Map<number, number>()
	private readonly found = new Set<number>()
	/** How many holes were written last */
	private holesWritten = 0

	/** What is in force: the map's over the game's over the defaults. `on` once either says anything, unless one says no */
	get settings(): SeeThroughSettings {
		const { look, map } = this
		const said = look !== undefined || map !== undefined
		return {
			on: map?.on ?? look?.on ?? said,
			who: map?.who ?? look?.who ?? SEE_THROUGH_DEFAULTS.who,
			style: map?.style ?? look?.style ?? SEE_THROUGH_DEFAULTS.style,
			opacity: map?.opacity ?? look?.opacity ?? SEE_THROUGH_DEFAULTS.opacity,
			fade: map?.fade ?? look?.fade ?? SEE_THROUGH_DEFAULTS.fade,
			radius: map?.radius ?? look?.radius ?? SEE_THROUGH_DEFAULTS.radius,
			trees: map?.trees ?? look?.trees ?? SEE_THROUGH_DEFAULTS.trees,
			doodads: map?.doodads ?? look?.doodads ?? SEE_THROUGH_DEFAULTS.doodads,
			buildings: map?.buildings ?? look?.buildings ?? SEE_THROUGH_DEFAULTS.buildings
		}
	}

	get on(): boolean {
		return this.settings.on
	}

	/** What stands in the way now, or is fading back in: each with how faded it is */
	get occluders(): readonly SeeThroughThing[] {
		return [...this.eased]
	}

	/** Hands over what is looked at and what is told */
	attach(host: SeeThroughHost): void {
		for (const entry of this.eased) this.tell(entry, 1, false)
		this.cut.clear()
		this.host = host
		this.entities.clear()
		this.doodads.clear()
		this.grid.clear()
		this.eased.clear()
		this.doodadVersion = -1
		for (const entity of host.entities()) this.add(entity)
	}

	/** Entities that came into view or went: trees felled, buildings put up */
	sync(changes: { added: readonly SeeThroughEntity[]; removed: readonly SeeThroughEntity[] }): void {
		for (const entity of changes.removed) {
			const entry = this.entities.get(entity.id)
			if (!entry) continue
			this.unindex(entry)
			this.entities.delete(entity.id)
			this.eased.delete(entry)
		}
		for (const entity of changes.added) this.add(entity)
	}

	/** Holds a thing seen through, whatever stands behind it, until what this gives back is called */
	hold(kind: SeeThroughThing['kind'], id: number): () => void {
		const entry = kind === 'doodad' ? this.doodads.get(id) : this.entities.get(id)
		if (!entry || entry.kind !== kind) return () => {}
		entry.held++
		this.eased.add(entry)
		let held = true
		return () => {
			if (!held) return
			held = false
			entry.held--
		}
	}

	private add(entity: SeeThroughEntity): void {
		if (this.entities.has(entity.id) || !(entity.isResource || entity.isBuilding)) return
		const base = this.host?.ground(entity.pos.x, entity.pos.z) ?? 0
		const entry: Entry = {
			kind: entity.isBuilding ? 'building' : 'tree',
			id: entity.id,
			x: entity.pos.x,
			z: entity.pos.z,
			radius: UNSIZED.radius,
			base,
			top: base + UNSIZED.top,
			fade: 0,
			entity,
			sized: false,
			wanted: -1,
			held: 0,
			bucket: 0,
			shown: 1,
			holed: false
		}
		this.entities.set(entity.id, entry)
		this.index(entry)
	}

	private index(entry: Entry): void {
		entry.bucket = keyOf(Math.floor(entry.x / BUCKET), Math.floor(entry.z / BUCKET))
		let list = this.grid.get(entry.bucket)
		if (!list) this.grid.set(entry.bucket, (list = []))
		list.push(entry)
		this.grow(entry)
	}

	private unindex(entry: Entry): void {
		const list = this.grid.get(entry.bucket)
		if (!list) return
		const at = list.indexOf(entry)
		if (at >= 0) {
			list[at] = list[list.length - 1]
			list.pop()
		}
	}

	private grow(entry: Entry): void {
		if (entry.radius > this.maxRadius) this.maxRadius = entry.radius
		if (entry.top - entry.base > this.maxTop) this.maxTop = entry.top - entry.base
	}

	/** The scenery indexed again, after doodads came, went or loaded */
	private reindexDoodads(): void {
		const doodads = this.host?.doodads
		if (!doodads || doodads.version === this.doodadVersion) return
		this.doodadVersion = doodads.version
		const fades = new Map<number, Entry>()
		for (const entry of this.doodads.values()) {
			this.unindex(entry)
			if (entry.fade > 0 || entry.held) fades.set(entry.id, entry)
			this.eased.delete(entry)
		}
		this.doodads.clear()
		for (const doodad of doodads.all) {
			const size = doodads.sizeOf(doodad.model)
			const tall = size === undefined ? undefined : 'y' in size ? size.y : (size as readonly number[])[1]
			const base = (this.host?.ground(doodad.x, doodad.z) ?? 0) + (doodad.y ?? 0)
			const before = fades.get(doodad.id)
			const entry: Entry = {
				kind: 'doodad',
				id: doodad.id,
				x: doodad.x,
				z: doodad.z,
				radius: doodads.reach(doodad),
				base,
				top: base + (tall !== undefined ? tall * Math.abs(doodad.scale[1]) : UNSIZED.top),
				fade: before?.fade ?? 0,
				sized: true,
				wanted: -1,
				held: before?.held ?? 0,
				bucket: 0,
				shown: before?.shown ?? 1,
				holed: before?.holed ?? false
			}
			this.doodads.set(doodad.id, entry)
			this.index(entry)
			if (entry.fade > 0 || entry.held) this.eased.add(entry)
		}
	}

	/** The units to see, as `who` says, or as code says (`targets`) */
	private collect(host: SeeThroughHost, who: SeeThroughLook['who']): readonly SeeThroughTarget[] {
		const { pool } = this
		const list = this.list
		list.length = 0
		const selected = who === 'selected' ? host.selected() : undefined
		for (const entity of host.entities()) {
			if (!entity.isUnit || entity.hidden) continue
			if (typeof who === 'function') {
				if (!who(entity)) continue
			} else if (who === 'own') {
				if (!entity.own) continue
			} else if (who === 'selected') {
				if (!selected!.has(entity.id)) continue
			} else if (who === 'allies') {
				if (!host.friend(entity)) continue
			} else if (!entity.inSight) continue
			const target = pool[list.length] ?? (pool[list.length] = { x: 0, y: 0, z: 0, height: 0, radius: 0 })
			host.place(entity, target)
			target.id = entity.id
			if (!host.inView(target.x, target.y + target.height / 2, target.z)) continue
			list.push(target)
		}
		if (!this.targets) return list
		const own = [...this.targets(list)]
		this.list = own
		return own
	}

	/** Every frame: what stands between the camera and each unit to see is found and faded out, what no longer does fades back in, and who draws each is told */
	frame(dt: number): void {
		const started = performance.now()
		const { host, settings } = this
		this.frameNo++
		const eye = host?.eye()
		this.tested = 0
		this.units = 0
		const step = dt / Math.max(settings.fade, 1e-3)
		const { found } = this
		found.clear()
		if (host && eye && settings.on) {
			this.reindexDoodads()
			const targets = this.collect(host, settings.who)
			this.units = targets.length
			for (const target of targets) if (this.inTheWay(eye, target, settings) && target.id !== undefined) found.add(target.id)
		}
		// the easing: in while in the way (or held), out once not
		const fades = settings.on && settings.style === 'fade'
		const cuts = settings.on && settings.style === 'cutout'
		for (const entry of this.eased) {
			const want = entry.wanted === this.frameNo || entry.held > 0
			entry.fade = want ? Math.min(1, entry.fade + step) : Math.max(0, entry.fade - step)
			this.tell(entry, fades ? sharedAt(entry.fade, settings.opacity) : 1, cuts && entry.fade > 0)
			if (!want && entry.fade === 0) this.eased.delete(entry)
		}
		// the units cut round, eased in while something is in front of them and out once not (the client's `cut`)
		for (const id of found) if (!this.cut.has(id)) this.cut.set(id, 0)
		for (const [id, fade] of this.cut) {
			const next = found.has(id) ? Math.min(1, fade + step) : Math.max(0, fade - step)
			if (next === 0 && !found.has(id)) this.cut.delete(id)
			else this.cut.set(id, next)
		}
		this.writeHoles(settings)
		this.cost = this.cost * 0.9 + (performance.now() - started) * 0.1
	}

	private tell(entry: Entry, share: number, hole: boolean): void {
		if (share === entry.shown && hole === entry.holed) return
		entry.shown = share
		entry.holed = hole
		this.host?.show(entry, share, hole)
	}

	/** The units cut round now (`cutout`), the first `SEE_HOLE_SLOTS` of this frame's: each one's middle and its hole's radius as far as it is eased in */
	get holes(): Float32Array {
		return this.host?.holes?.data ?? this.ownHoles
	}
	private readonly ownHoles = new Float32Array(SEE_HOLE_FLOATS)

	/** The holes' block written as the client's uniforms are, and sent where anything is or was cut */
	private writeHoles(settings: SeeThroughSettings): void {
		const holes = this.host?.holes
		const data = holes?.data ?? this.ownHoles
		let count = 0
		if (settings.on && settings.style === 'cutout')
			for (const unit of this.list) {
				if (count >= SEE_HOLE_SLOTS) break
				const fade = unit.id === undefined ? 1 : (this.cut.get(unit.id) ?? 0)
				if (fade <= 0) continue
				const at = 4 + count * 4
				data[at] = unit.x
				data[at + 1] = unit.y + unit.height * 0.5
				data[at + 2] = unit.z
				data[at + 3] = settings.radius * fade
				count++
			}
		data[0] = 1 - Math.min(Math.max(settings.opacity, 0), 1)
		data[1] = count
		data[2] = settings.style === 'cutout' ? 1 : 0
		if (holes && (count || this.holesWritten)) holes.write()
		this.holesWritten = count
	}

	/** Finds what stands between the camera and a unit's middle; whether anything does */
	private inTheWay(eye: { x: number; y: number; z: number }, target: SeeThroughTarget, settings: SeeThroughSettings): boolean {
		const tx = target.x
		const tz = target.z
		const ty = target.y + target.height * 0.55
		const dy = eye.y - ty
		if (dy <= 0.1) return false
		const margin = target.radius * 0.5
		// the way from the camera, from as high as the tallest thing: what is above that is in the way of nothing
		const highest = ty + this.maxTop
		const from = Math.min(Math.max((eye.y - highest) / dy, 0), 1)
		const ax = eye.x + (tx - eye.x) * from
		const az = eye.z + (tz - eye.z) * from
		const reach = this.maxRadius + margin
		const x0 = Math.floor((Math.min(ax, tx) - reach) / BUCKET)
		const x1 = Math.floor((Math.max(ax, tx) + reach) / BUCKET)
		const z0 = Math.floor((Math.min(az, tz) - reach) / BUCKET)
		const z1 = Math.floor((Math.max(az, tz) + reach) / BUCKET)
		// which way the camera is from the unit, on the ground: what is behind the unit is in the way of nothing
		const ex = eye.x - tx
		const ez = eye.z - tz
		const el = Math.hypot(ex, ez) || 1
		const towardX = ex / el
		const towardZ = ez / el
		let any = false
		for (let bx = x0; bx <= x1; bx++)
			for (let bz = z0; bz <= z1; bz++) {
				const list = this.grid.get(keyOf(bx, bz))
				if (!list) continue
				for (let i = 0; i < list.length; i++) {
					const entry = list[i]
					if (entry.kind === 'tree' ? !settings.trees : entry.kind === 'doodad' ? !settings.doodads : !settings.buildings) continue
					if (entry.entity && entry.entity.id === target.id) continue
					this.tested++
					if (!entry.sized) this.size(entry)
					// the part of the way below its top
					const t = Math.min(Math.max((eye.y - entry.top) / dy, 0), 1)
					if (t >= 1) continue
					const sx = eye.x + (tx - eye.x) * t
					const sz = eye.z + (tz - eye.z) * t
					const dx = tx - sx
					const dz = tz - sz
					const length = dx * dx + dz * dz
					const u = length > 0 ? Math.min(Math.max(((entry.x - sx) * dx + (entry.z - sz) * dz) / length, 0), 1) : 1
					const px = sx + dx * u - entry.x
					const pz = sz + dz * u - entry.z
					const r = entry.radius + margin
					if (px * px + pz * pz > r * r) continue
					// behind the unit, as the camera sees it
					if ((entry.x - tx) * towardX + (entry.z - tz) * towardZ < -0.25 * entry.radius) continue
					if (this.decide && this.decide(entry, target) === false) continue
					any = true
					entry.wanted = this.frameNo
					this.eased.add(entry)
				}
			}
		return any
	}

	/** A tree's or a building's size, from what draws it once that is known */
	private size(entry: Entry): void {
		const size = entry.entity && this.host?.size(entry.entity)
		if (!size) return
		entry.sized = true
		entry.radius = size.radius
		entry.top = entry.base + size.top
		this.grow(entry)
	}

	/** Everything drawn whole again */
	dispose(): void {
		for (const entry of this.eased) this.tell(entry, 1, false)
		this.eased.clear()
		this.cut.clear()
		this.host = undefined
	}
}
