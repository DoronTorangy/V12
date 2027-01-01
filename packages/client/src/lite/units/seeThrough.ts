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
 * `SEE_HOLE_SLOTS`; then the picture in tiles, each with the holes that reach into it, so that a pixel looks at a few of
 * them and an army has as many as it needs), and what stands in the way is told to draw itself in its `hole` variant (`show(thing, 1, true)`),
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
export const SEE_HOLE_SLOTS = 120
/** The picture's tiles, across and down, and how many holes one lists: a byte each, 1 more than the hole's place, 0 for none */
const ACROSS = 32
const DOWN = 18
const PER_TILE = 8
/** Where the tiles begin in the block, in floats */
const TILES_AT = 4 + SEE_HOLE_SLOTS * 4
/** Floats of the holes' block: the look (the share left out, how many), each unit's middle and its hole's radius, the tiles */
export const SEE_HOLE_FLOATS = TILES_AT + ACROSS * DOWN * (PER_TILE / 4)

/** The holes' binding in a kind's group (1) at `at`: a `hole` variant binds the world's block there (`holes`) */
export const seeHolesBinding = (at: number): Binding => uniformBinding('seeHoles', at)

/**
 * The holes' block at a binding of group 1 and how much of a point is left by them (`holeShare`): 1 outside every
 * hole, less inside one, in front of its unit, soft at its rim (the client's `cut`, line for line). A kind's `hole`
 * variant leaves out the pattern's pixels its share does not reach. Needs the frame's block (`FRAME`) before it
 */
export const SEE_HOLES = (at: number): string => /* wgsl */ `
struct SeeHoles {
	// how much of what is in a hole is left out (1 - opacity), how many units, -, how near the eye nothing is drawn
	look: vec4f,
	units: array<vec4f, ${SEE_HOLE_SLOTS}>,
	// the holes of each tile of the picture, a byte each, two tiles a vector
	tiles: array<vec4u, ${(ACROSS * DOWN) / 2}>,
}
@group(1) @binding(${at}) var<uniform> seeHoles: SeeHoles;
// A pixel's place in the holes' own pattern, 0 to 1: noise whose every 3 by 3 pixels hold all of its range, moved on each
// frame while the frames are blended (\`frameTurn\`), which blend it even: an ordered pattern's dots stay
fn holeGrain(at: vec2f) -> f32 {
	return fract(52.9829189 * fract(dot(floor(at) + 5.588238 * 8.0 * frameTurn(), vec2f(0.06711056, 0.00583715))));
}
fn holeShare(at: vec3f) -> f32 {
	let eye = frame.eye.xyz;
	let seen = at - eye;
	var see = 0.0;
	let clip = frame.viewProjection * vec4f(at, 1.0);
	let tile = vec2u(clamp((clip.xy / clip.w * 0.5 + 0.5) * vec2f(${ACROSS}.0, ${DOWN}.0), vec2f(0.0), vec2f(${ACROSS - 1}.0, ${DOWN - 1}.0)));
	let place = tile.y * ${ACROSS}u + tile.x;
	let pair = seeHoles.tiles[place >> 1u];
	let listed = select(pair.xy, pair.zw, (place & 1u) == 1u);
	for (var i = 0u; i < ${PER_TILE}u; i++) {
		let one = (listed[i >> 2u] >> ((i & 3u) * 8u)) & 255u;
		if (one == 0u) { break; }
		let middle = seeHoles.units[one - 1u];
		let toward = middle.xyz - eye;
		let far = max(length(toward), 1e-4);
		let way = toward / far;
		let along = dot(seen, way);
		if (middle.w > 0.0 && along < far - middle.w * 0.5) {
			let r = middle.w * along / far;
			see = max(see, 1.0 - smoothstep(r * 0.55, r, length(seen - way * along)));
		}
	}
	let near = seeHoles.look.w;
	let close = select(1.0, smoothstep(near * 0.82, near, length(seen)), near > 0.0);
	return (1.0 - see * seeHoles.look.x) * close;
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
	buildings: false,
	near: 0,
	pointer: 0,
	silhouettes: 0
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
	show(thing: Pick<SeeThroughThing, 'kind' | 'id'>, share: number, hole?: boolean): void
	/** From the world to the picture, as last drawn (column by column): what the holes are put in the picture's tiles by */
	viewProjection?(): ArrayLike<number>
	/** How far the camera is from the ground it looks at, in cells (`near` is a share of it); nothing while a film has it */
	away?(): number | undefined
	/** The ground under the pointer, where it is over the world */
	pointer?(): { x: number; z: number } | undefined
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
	/** Of scenery: the doodad it was made of, how high its model was then, and the last look at all of it that it was in (`reindexDoodads`) */
	doodad?: IndexedDoodad
	tall?: number
	pass?: number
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
/** A thing that reaches farther round than this is looked at for every unit, not found by its bucket: a few, that would have every unit look far */
const WIDE = 6
/** How many units are looked at in a frame: of more, each every second frame, or third… */
const LOOKED_AT = 16
/** How far on a unit's shape stays drawn where it is hidden once nothing is found before it, in seconds, and how near it another may stand before it, in cells: a taller one from farther */
const SHAPED_ON = 0.35
const BESIDE = 3

/** Whether a unit may be drawn over another, from the eye: it is hardly farther than it, and no more to the side of it than the two are wide with what they hold */
function standsBefore(eye: { x: number; z: number }, unit: SeeThroughTarget, other: SeeThroughTarget): boolean {
	const ex = eye.x - other.x
	const ez = eye.z - other.z
	const flat = Math.hypot(ex, ez)
	if (flat < 1) return true
	const dx = unit.x - other.x
	const dz = unit.z - other.z
	// (what they hold reaches out of them, before them less than to their sides)
	const both = unit.radius + other.radius
	const tall = Math.max(unit.height, other.height)
	return (dx * ex + dz * ez) / flat > -both - tall * 0.5 && Math.abs(dx * ez - dz * ex) / flat < both + tall
}
/** What hides a unit: so many times as tall and as wide as it at the least. A tuft of reeds, a fence or a low rock leaves it to be seen */
const HIDES = { height: 1.25, width: 1.5 }
/** What is not this high, in cells, may be as near the camera as it likes (`near`) */
const LOW = 1.5
/** The pointer's own hole, among the units' */
const POINTER = -1
/** What stands before a unit: something seen through, something that hides it */
const CUT = 1
const HIDDEN = 2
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
	private readonly wide: Entry[] = []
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
	/** The units something was found before, by the frame it was last (`stride`: how many frames that holds for) */
	private readonly foundAt = new Map<number, number>()
	private stride = 1
	/** The units hidden by anything, a building and the ground too, and for how many seconds yet */
	private readonly hidden = new Map<number, number>()
	/** Units to draw the shape of where they are hidden (`silhouettes`) */
	readonly shaped = new Set<number>()
	private readonly covered: SeeThroughTarget[] = []
	/** Those beside them that are not hidden: they may stand before one that is, and would be painted over with its shape */
	readonly beside = new Set<number>()
	private readonly under: SeeThroughTarget = { id: POINTER, x: 0, y: 0, z: 0, height: 0, radius: 0 }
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
			buildings: map?.buildings ?? look?.buildings ?? SEE_THROUGH_DEFAULTS.buildings,
			near: map?.near ?? look?.near ?? SEE_THROUGH_DEFAULTS.near,
			pointer: map?.pointer ?? look?.pointer ?? SEE_THROUGH_DEFAULTS.pointer,
			silhouettes: map?.silhouettes ?? look?.silhouettes ?? SEE_THROUGH_DEFAULTS.silhouettes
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
		this.wide.length = 0
		this.eased.clear()
		this.doodadVersion = -1
		for (const entity of host.entities()) this.add(entity)
	}

	/** Whether a tree or a building is seen through now, at least in part */
	through(id: number): boolean {
		const entry = this.entities.get(id)
		return !!entry && (entry.fade > 0 || entry.holed)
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

	/** What code took out of the picture (`clear`), by its kind and id */
	private readonly cleared = new Map<string, Pick<SeeThroughThing, 'kind' | 'id'>>()

	/**
	 * Takes things out of the picture whole and at once, whatever the look says of seeing through (it may be off): what
	 * a cinematic has out of the way of a shot. Those taken out before and not among them are as they were at once
	 */
	clear(things: readonly Pick<SeeThroughThing, 'kind' | 'id'>[]): void {
		const { cleared } = this
		const now = new Map(things.map((thing) => [thing.kind + thing.id, thing]))
		for (const [key, thing] of cleared) {
			if (now.has(key)) continue
			cleared.delete(key)
			const entry = (thing.kind === 'doodad' ? this.doodads : this.entities).get(thing.id)
			this.host?.show(thing, entry?.shown ?? 1, entry?.holed ?? false)
		}
		for (const [key, thing] of now) {
			if (cleared.has(key)) continue
			cleared.set(key, thing)
			this.host?.show(thing, 0, false)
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
		if (entry.radius > WIDE) {
			entry.bucket = -1
			this.wide.push(entry)
			if (entry.top - entry.base > this.maxTop) this.maxTop = entry.top - entry.base
			return
		}
		entry.bucket = keyOf(Math.floor(entry.x / BUCKET), Math.floor(entry.z / BUCKET))
		let list = this.grid.get(entry.bucket)
		if (!list) this.grid.set(entry.bucket, (list = []))
		list.push(entry)
		this.grow(entry)
	}

	private unindex(entry: Entry): void {
		const list = entry.bucket === -1 ? this.wide : this.grid.get(entry.bucket)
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

	/** How often the scenery was gone through (`Entry.pass`) */
	private passes = 0

	/**
	 * The scenery indexed again, after doodads came, went or loaded: what came or changed anew, what is as it was left
	 * where it is. A map has thousands, and a town that falls changes a few of them many times a second
	 */
	private reindexDoodads(): void {
		const doodads = this.host?.doodads
		if (!doodads || doodads.version === this.doodadVersion) return
		this.doodadVersion = doodads.version
		const pass = ++this.passes
		for (const doodad of doodads.all) {
			const size = doodads.sizeOf(doodad.model)
			const tall = size === undefined ? undefined : 'y' in size ? size.y : (size as readonly number[])[1]
			const base = (this.host?.ground(doodad.x, doodad.z) ?? 0) + (doodad.y ?? 0)
			const top = base + (tall !== undefined ? tall * Math.abs(doodad.scale[1]) : UNSIZED.top)
			const before = this.doodads.get(doodad.id)
			if (before && before.doodad === doodad && before.tall === tall) {
				before.pass = pass
				if (before.base === base) continue
				before.base = base
				before.top = top
				this.grow(before)
				continue
			}
			if (before) {
				this.unindex(before)
				this.eased.delete(before)
			}
			const fades = before && (before.fade > 0 || before.held > 0) ? before : undefined
			const entry: Entry = {
				kind: 'doodad',
				id: doodad.id,
				x: doodad.x,
				z: doodad.z,
				radius: doodads.reach(doodad),
				base,
				top,
				fade: fades?.fade ?? 0,
				doodad,
				tall,
				pass,
				sized: true,
				wanted: -1,
				held: fades?.held ?? 0,
				bucket: 0,
				shown: fades?.shown ?? 1,
				holed: fades?.holed ?? false
			}
			this.doodads.set(doodad.id, entry)
			this.index(entry)
			if (fades) this.eased.add(entry)
		}
		for (const [id, entry] of this.doodads) {
			if (entry.pass === pass) continue
			this.unindex(entry)
			this.eased.delete(entry)
			this.doodads.delete(id)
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
		const at = this.settings.pointer > 0 ? host.pointer?.() : undefined
		if (at) list.push(Object.assign(this.under, { x: at.x, y: host.ground(at.x, at.z), z: at.z }))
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
			const stride = (this.stride = Math.max(Math.ceil(targets.length / LOOKED_AT), 1))
			for (let i = 0; i < targets.length; i++) {
				const target = targets[i]
				const { id } = target
				if (stride > 1 && id !== undefined && (id + this.frameNo) % stride) continue
				const way = this.inTheWay(eye, target, settings)
				if (id === undefined) continue
				if (way & CUT) this.foundAt.set(id, this.frameNo)
				if (settings.silhouettes > 0 && id !== POINTER && (way & HIDDEN || this.underGround(eye, target))) this.hidden.set(id, SHAPED_ON)
			}
			for (const [id, at] of this.foundAt)
				if (this.frameNo - at < stride) found.add(id)
				else this.foundAt.delete(id)
			if (settings.style === 'cutout' && settings.near > 0) this.tooNear(eye, (host.away?.() ?? 0) * settings.near)
		}
		this.shape(dt, settings)
		// the easing: in while in the way (or held), out once not
		const fades = settings.on && settings.style === 'fade'
		const cuts = settings.on && settings.style === 'cutout'
		for (const entry of this.eased) {
			const want = this.frameNo - entry.wanted < this.stride || entry.held > 0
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

	/** The units whose shapes are drawn, and those beside them */
	private shape(dt: number, settings: SeeThroughSettings): void {
		const { hidden, shaped, beside, list } = this
		shaped.clear()
		beside.clear()
		if (!settings.on || settings.silhouettes <= 0) {
			hidden.clear()
			return
		}
		for (const [id, left] of hidden)
			if (left <= dt) hidden.delete(id)
			else hidden.set(id, left - dt)
		if (!hidden.size) return
		for (const unit of list) if (unit.id !== undefined && hidden.has(unit.id)) shaped.add(unit.id)
		if (!shaped.size) return
		// (the few hidden, apart: each of an army is held against them alone, not against the army)
		const { covered } = this
		covered.length = 0
		for (const unit of list) if (hidden.has(unit.id!)) covered.push(unit)
		const eye = this.host?.eye()
		for (const unit of list) {
			if (unit.id === undefined || unit.id === POINTER || hidden.has(unit.id)) continue
			const reach = Math.max(BESIDE, unit.height * 1.5 + unit.radius)
			for (const other of covered) {
				const dx = other.x - unit.x
				const dz = other.z - unit.z
				if (dx * dx + dz * dz > reach * reach) continue
				if (eye && !standsBefore(eye, unit, other)) continue
				beside.add(unit.id)
				break
			}
		}
	}

	/** What stands within `near` cells of the eye: drawn with its holes, which leave out what is that near */
	private tooNear(eye: { x: number; y: number; z: number }, near: number): void {
		this.nearNow = near
		if (near <= 0) return
		const look = (entry: Entry): void => {
			if (!entry.sized) this.size(entry)
			// (what is low is in the way of nothing, however near a hill brings the camera)
			if (entry.top < eye.y - near || entry.top - entry.base < LOW) return
			const flat = Math.max(Math.hypot(entry.x - eye.x, entry.z - eye.z) - entry.radius, 0)
			const down = Math.max(eye.y - entry.top, 0)
			if (flat * flat + down * down > near * near) return
			entry.wanted = this.frameNo
			this.eased.add(entry)
		}
		const reach = near + this.maxRadius
		for (let bx = Math.floor((eye.x - reach) / BUCKET); bx <= Math.floor((eye.x + reach) / BUCKET); bx++)
			for (let bz = Math.floor((eye.z - reach) / BUCKET); bz <= Math.floor((eye.z + reach) / BUCKET); bz++)
				this.grid.get(keyOf(bx, bz))?.forEach(look)
		this.wide.forEach(look)
	}
	private nearNow = 0

	/** Whether the ground itself stands before a unit's middle: a cliff's edge, a hill */
	private underGround(eye: { x: number; y: number; z: number }, target: SeeThroughTarget): boolean {
		const { host } = this
		const dx = eye.x - target.x
		const dz = eye.z - target.z
		const flat = Math.hypot(dx, dz)
		if (!host || flat < 1) return false
		const middle = target.y + target.height * 0.5
		const rise = (eye.y - middle) / flat
		for (let on = 1; on <= Math.min(flat, 9); on++)
			if (host.ground(target.x + (dx / flat) * on, target.z + (dz / flat) * on) > middle + rise * on) return true
		return false
	}

	private tell(entry: Entry, share: number, hole: boolean): void {
		if (share === entry.shown && hole === entry.holed) return
		entry.shown = share
		entry.holed = hole
		if (!this.cleared.has(entry.kind + entry.id)) this.host?.show(entry, share, hole)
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
				data[at + 3] = (unit.id === POINTER ? settings.pointer : settings.radius) * fade
				count++
			}
		const near = settings.on && settings.style === 'cutout' ? this.nearNow : 0
		this.nearNow = 0
		data[0] = 1 - Math.min(Math.max(settings.opacity, 0), 1)
		data[1] = count
		data[2] = settings.style === 'cutout' ? 1 : 0
		data[3] = near
		this.tile(data, count)
		if (holes && (count || near || this.holesWritten)) holes.write()
		this.holesWritten = count || near
	}

	/** How near each tile's middle each of its holes is, in tiles squared: a tile that is full keeps the nearest */
	private readonly tileDistance = new Float32Array(ACROSS * DOWN * PER_TILE)
	private readonly tileCount = new Uint8Array(ACROSS * DOWN)
	private tileWords?: Uint32Array

	/** Puts the holes into the tiles of the picture each reaches into */
	private tile(data: Float32Array, count: number): void {
		const { tileDistance: distance } = this
		if (this.tileWords?.buffer !== data.buffer)
			this.tileWords = new Uint32Array(data.buffer, data.byteOffset + TILES_AT * 4, ACROSS * DOWN * (PER_TILE / 4))
		const words = this.tileWords
		words.fill(0)
		const { tileCount: counts } = this
		counts.fill(0)
		const m = this.host?.viewProjection?.()
		const eye = this.host?.eye()
		if (!count || !m || !eye) return
		// how much of the picture a cell at one cell's distance takes: its lens, by the rows of its matrix
		const wide = Math.hypot(m[0], m[4], m[8]) * 0.5 * ACROSS
		const high = Math.hypot(m[1], m[5], m[9]) * 0.5 * DOWN
		for (let hole = 0; hole < count; hole++) {
			const at = 4 + hole * 4
			const x = data[at]
			const y = data[at + 1]
			const z = data[at + 2]
			const radius = data[at + 3]
			const w = m[3] * x + m[7] * y + m[11] * z + m[15]
			if (w <= 0.1) continue
			const cx = (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * ACROSS
			const cy = (((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5 + 0.5) * DOWN
			// (somewhat more than it takes: the matrix may be the last frame's, and a round is an oval off the middle)
			const rx = (radius / w) * wide * 1.2 + 0.4
			const ry = (radius / w) * high * 1.2 + 0.4
			const x1 = Math.min(Math.floor(cx + rx), ACROSS - 1)
			const y1 = Math.min(Math.floor(cy + ry), DOWN - 1)
			for (let ty = Math.max(Math.floor(cy - ry), 0); ty <= y1; ty++)
				for (let tx = Math.max(Math.floor(cx - rx), 0); tx <= x1; tx++) {
					const tile = ty * ACROSS + tx
					const far = (tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2
					let slot = -1
					if (counts[tile] < PER_TILE) slot = counts[tile]++
					else {
						let farthest = far
						for (let i = 0; i < PER_TILE; i++) {
							if (distance[tile * PER_TILE + i] <= farthest) continue
							farthest = distance[tile * PER_TILE + i]
							slot = i
						}
					}
					if (slot < 0) continue
					const word = tile * 2 + (slot >> 2)
					const shift = (slot & 3) * 8
					words[word] = (words[word] & ~(255 << shift)) | ((hole + 1) << shift)
					distance[tile * PER_TILE + slot] = far
				}
		}
	}

	/** Finds what stands between the camera and a unit's middle: whether anything seen through does (`CUT`), and anything big enough to hide it (`HIDDEN`) */
	private inTheWay(eye: { x: number; y: number; z: number }, target: SeeThroughTarget, settings: SeeThroughSettings): number {
		const tx = target.x
		const tz = target.z
		const ty = target.y + target.height * 0.55
		const dy = eye.y - ty
		if (dy <= 0.1) return 0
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
		let any = 0
		const shapes = settings.silhouettes > 0
		for (let bx = x0; bx <= x1 + 1; bx++)
			for (let bz = z0; bz <= z1; bz++) {
				// (the last round is of those looked at for every unit)
				const list = bx > x1 ? (bz === z0 ? this.wide : undefined) : this.grid.get(keyOf(bx, bz))
				if (!list) continue
				for (let i = 0; i < list.length; i++) {
					const entry = list[i]
					const through = entry.kind === 'tree' ? settings.trees : entry.kind === 'doodad' ? settings.doodads : settings.buildings
					if (!through && !shapes) continue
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
					if (entry.top - entry.base >= target.height * HIDES.height && entry.radius >= target.radius * HIDES.width) any |= HIDDEN
					if (!through || (this.decide && this.decide(entry, target) === false)) continue
					any |= CUT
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
		this.clear([])
		for (const entry of this.eased) this.tell(entry, 1, false)
		this.eased.clear()
		this.cut.clear()
		this.host = undefined
	}
}
