/**
 * The units' parts on the renderer: every part of every unit made of plain solids (`ShapeDef`) is a copy of its
 * solid, in a batch of that solid's, carrying its own colour. Five solids, so five draws for every such unit of a
 * map whatever their looks and their owners' colours (the client: a mesh a part, then a merged mesh a look and
 * colour, C10); a part shown only while its unit carries something comes and goes by its slot.
 *
 * A batch is of a solid, of how its copies cast (the parts of what is small stop casting far from the eye, as the
 * client's shadows leave small things out: `MapShadows.small`, `near`, `smallFade`) and of a variant of the shader:
 * whole; `dither` for a unit that is not all there; `reveal` for a building going up behind its glowing edge;
 * `unlit` and `mark` for the marks on units (a ball that glows, a flag: neither casts a shadow); and `shadowless`
 * beside any of them for what casts none but is drawn as the rest (the debris' pieces: `SHADOWLESS`). A
 * unit's parts stand in the batches of its variant now, and move when that changes. A batch is made the first time
 * a part stands in it, as long as the view was told (`capacity`).
 */
import type { Geometry, Material, Outline, Renderer } from '@v12-engine/render'
import type { ShapeDef, ShapeKind } from '#client/client/looks'
import { Copies } from './copies'
import type { MeshPick } from './drawnMesh'
import type { Rgb } from './looks'
import { partInto, underInto } from './place'
import { PART_BINDINGS, PART_FLOATS, PART_HOLES_AT, UNIT_PARTS } from './shaders'
import { seeHolesBinding } from './seeThrough'
import { type Solid, solid, type SolidKind } from './solids'

/** How the units' small parts leave the shadows (the client's `SHADOW_DEFAULTS`) */
export interface PartShadows {
	/** A unit no larger than this across is small */
	small: number
	/** Small things cast no shadow farther than this from the eye, each stopping over the last `smallFade` before it */
	near: number
	smallFade: number
}
/**
 * The small parts' shadows as the client leaves them: no larger than 2 across, none past 70 from the eye, over the last 10
 *
 * @beta
 */
export const PART_SHADOWS: PartShadows = { small: 2, near: 70, smallFade: 10 }

/** A look's parts as they are drawn: worked out once for a look */
export interface PartsLook {
	parts: readonly ShapeDef[]
	/** Each part's matrix on its unit, 16 floats each */
	locals: Float32Array
	/** The box around the parts that always show, on the unit: its lowest corner, then its highest */
	box: Float32Array
	/** Whether it is larger than what the shadows take for small */
	large: boolean
}

/** The parts of one unit, where they stand in the batches */
export interface PartsBody {
	look: PartsLook
	/** The batch each part stands in (nothing: not shown now) and its handle there */
	sets: (Copies | undefined)[]
	handles: Int32Array
	/** The variant its parts stand in */
	variant: string
	/** How it is outlined, and as what thing: marked on its parts wherever they stand */
	outlined?: { style: Outline; thing: number }
}

/** What a unit's parts carry, all alike but for their colours */
export interface PartCarried {
	team: Rgb
	/** How much of it is there */
	share: number
	/** The colour laid over it and how much */
	over: readonly [number, number, number, number]
	/** Going up behind an edge: the height of the cut, the height of the band under it, the band's colour */
	reveal?: { height: number; edge: number; colour: Rgb }
}

const CORNER = new Float32Array(3)
/** The matrices of a unit's parts as they leave the batches of one variant for another's, and which stood */
let PAST = new Float32Array(16 * 16)
const WAS: boolean[] = []

/** A word of a variant for parts that cast no shadow, drawn as the variant without it (the client's debris was never a caster) */
export const SHADOWLESS = 'shadowless'

/** What the units' casters are to the game's code that decides what casts (`Renderer.casters.casts`) */
export const UNIT_CASTER = { unit: true } as const

export class UnitParts {
	private readonly geometries = new Map<SolidKind, Geometry>()
	private readonly materials = new Map<string, Material>()
	private readonly sets = new Map<string, Copies>()
	private readonly looks = new WeakMap<readonly ShapeDef[], PartsLook>()
	/** Every batch made, to flush */
	private readonly all: Copies[] = []

	constructor(
		private readonly renderer: Renderer,
		private readonly capacity: number,
		private readonly shadows: PartShadows,
		/** Whether the parts are in the velocity's layer (the temporal blend follows them): false for a page that shows it without */
		private readonly velocity = true,
		/** The see-through's holes, which the `hole` variant binds (`seeThrough.ts`): none, and it is dithered alone */
		private readonly holes?: unknown
	) {
		// the pipelines of the variants made ahead, off the frame, the layers' with them (`Renderer.prepare`): the first unit
		// half there, the first building going up behind its edge, the first flag or marker laid (`marks.ts`: `mark`,
		// `unlit mark`) does not wait for them
		for (const variant of ['', 'dither', 'reveal', 'mark', 'unlit mark', ...(holes === undefined ? [] : ['dither hole'])]) void renderer.prepare?.(this.materialOf(variant))
	}

	private materialOf(given: string): Material {
		const holed = given.includes('hole') && this.holes !== undefined
		const variant = holed ? given : given.replace('hole', '').trim()
		let material = this.materials.get(variant)
		if (!material) {
			material = holed
				? this.renderer.kindMaterial(UNIT_PARTS, { flags: variant, bindings: [seeHolesBinding(PART_HOLES_AT)], resources: { seeHoles: this.holes } })
				: this.renderer.kindMaterial(UNIT_PARTS, { flags: variant, bindings: PART_BINDINGS, resources: {} })
			this.materials.set(variant, material)
		}
		return material
	}

	/** A look's parts, worked out the first time */
	lookOf(parts: readonly ShapeDef[]): PartsLook {
		let look = this.looks.get(parts)
		if (look) return look
		const locals = new Float32Array(parts.length * 16)
		const box = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
		parts.forEach((part, index) => {
			partInto(locals, index * 16, part)
			if (part.carrying) return
			const m = index * 16
			for (let corner = 0; corner < 8; corner++) {
				const x = corner & 1 ? 0.5 : -0.5
				const y = corner & 2 ? 0.5 : -0.5
				const z = corner & 4 ? 0.5 : -0.5
				CORNER[0] = x * locals[m] + y * locals[m + 4] + z * locals[m + 8] + locals[m + 12]
				CORNER[1] = x * locals[m + 1] + y * locals[m + 5] + z * locals[m + 9] + locals[m + 13]
				CORNER[2] = x * locals[m + 2] + y * locals[m + 6] + z * locals[m + 10] + locals[m + 14]
				for (let axis = 0; axis < 3; axis++) {
					box[axis] = Math.min(box[axis], CORNER[axis])
					box[3 + axis] = Math.max(box[3 + axis], CORNER[axis])
				}
			}
		})
		if (box[0] === Infinity) box.fill(0)
		const large = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]) > this.shadows.small
		look = { parts, locals, box, large }
		this.looks.set(parts, look)
		return look
	}

	/** The batch of a solid for copies that cast as `large` says, in a variant: made the first time */
	private setOf(shape: ShapeKind, large: boolean, variant: string): Copies {
		const key = `${shape}|${large ? 'large' : 'small'}|${variant}`
		let set = this.sets.get(key)
		if (set) return set
		const { renderer } = this
		let geometry = this.geometries.get(shape)
		if (!geometry) {
			const data = solid(shape)
			geometry = renderer.geometry({ positions: data.positions, normals: data.normals, indices: data.indices })
			this.geometries.set(shape, geometry)
		}
		const shadowless = variant.includes(SHADOWLESS)
		const material = this.materialOf(shadowless ? variant.replace(SHADOWLESS, '').trim() : variant)
		// (what stands whole is most of them: the variants begin a quarter as long)
		set = new Copies(renderer, geometry, material, variant ? Math.max(16, this.capacity >> 2) : this.capacity, {
			// (`mark`: what is drawn on the ground or over a head for the player alone casts nothing; nor what says so)
			castsShadows: !variant.includes('mark') && !shadowless,
			moving: true,
			velocity: this.velocity,
			smallCasts: large ? undefined : { near: this.shadows.near, fade: this.shadows.smallFade },
			caster: UNIT_CASTER
		})
		this.sets.set(key, set)
		this.all.push(set)
		return set
	}

	/** A unit's parts, none standing yet */
	body(parts: readonly ShapeDef[]): PartsBody {
		const look = this.lookOf(parts)
		return { look, sets: new Array<Copies | undefined>(parts.length).fill(undefined), handles: new Int32Array(parts.length).fill(-1), variant: '' }
	}

	/**
	 * The parts of a unit that show now stand in their batches, the others do not: those that always show, and
	 * those of what it carries (`carrying`). `shown` false: none (hidden in the fog of war). Says whether any came or went
	 */
	stand(body: PartsBody, shown: boolean, carrying: string | undefined, variant: string): boolean {
		const { parts, large } = body.look
		let changed = false
		// its parts into the batches of another variant: each was, a frame ago, where its copy there had it
		const moved = variant !== body.variant
		if (moved) {
			if (PAST.length < parts.length * 16) PAST = new Float32Array(parts.length * 16)
			for (let i = 0; i < parts.length; i++) {
				const set = body.sets[i]
				WAS[i] = !!set
				if (set) PAST.set(set.matrices.subarray(set.place(body.handles[i]) * 16, set.place(body.handles[i]) * 16 + 16), i * 16)
				this.leave(body, i)
			}
			body.variant = variant
			changed = true
		}
		for (let i = 0; i < parts.length; i++) {
			const part = parts[i]
			const wanted = shown && (!part.carrying || part.carrying === carrying)
			if (wanted === body.handles[i] >= 0) continue
			changed = true
			if (!wanted) this.leave(body, i)
			else {
				const set = this.setOf(part.shape, large, variant)
				body.sets[i] = set
				const handle = (body.handles[i] = set.add())
				if (moved && WAS[i]) set.past(handle, PAST, i * 16)
				if (body.outlined) set.outline(handle, body.outlined.style, body.outlined.thing)
			}
		}
		return changed
	}

	/** How a unit's parts are outlined from now on (`Batch.outline`), as part of a thing, or no longer: those that stand, and those that stand after */
	outline(body: PartsBody, style: Outline | undefined, thing = 0): void {
		const now = body.outlined
		if (style ? now?.style === style && now.thing === thing : !now) return
		body.outlined = style && { style, thing }
		for (let i = 0; i < body.handles.length; i++) body.sets[i]?.outline(body.handles[i], style, thing)
	}

	private leave(body: PartsBody, index: number): void {
		const set = body.sets[index]
		if (!set) return
		set.remove(body.handles[index])
		body.sets[index] = undefined
		body.handles[index] = -1
	}

	/** Every part that stands put where its unit is: its own matrix then its unit's (`unit`, 16 floats) */
	follow(body: PartsBody, unit: Float32Array): void {
		const { locals } = body.look
		const { sets, handles } = body
		for (let i = 0; i < handles.length; i++) {
			const set = sets[i]
			if (!set) continue
			underInto(locals, i * 16, unit, 0, set.matrices, set.place(handles[i]) * 16)
			set.touched()
		}
	}

	/** A unit's parts that stand, as they do now, tried against the ray of a pick */
	pick(body: PartsBody, pick: MeshPick): void {
		const { parts } = body.look
		for (let i = 0; i < parts.length; i++) {
			const set = body.sets[i]
			if (!set) continue
			const { shape } = parts[i]
			let made = this.solids.get(shape)
			if (!made) this.solids.set(shape, (made = solid(shape)))
			pick.solid(made.positions, made.indices, set.matrices, set.place(body.handles[i]) * 16)
		}
	}
	private readonly solids = new Map<SolidKind, Solid>()

	/** What the parts that stand carry, written: their colours (the team's where a part is `team`), their share, what is laid over them */
	carry(body: PartsBody, carried: PartCarried): void {
		const { parts } = body.look
		const { sets, handles } = body
		const { team, share, over, reveal } = carried
		for (let i = 0; i < handles.length; i++) {
			const set = sets[i]
			if (!set) continue
			const colour = parts[i].color === 'team' ? team : (parts[i].color as Rgb)
			const { extra, floats } = set
			const at = set.place(handles[i]) * floats
			extra[at] = colour[0]
			extra[at + 1] = colour[1]
			extra[at + 2] = colour[2]
			extra[at + 3] = share
			extra[at + 4] = over[0]
			extra[at + 5] = over[1]
			extra[at + 6] = over[2]
			extra[at + 7] = over[3]
			if (floats > PART_FLOATS && reveal) {
				extra[at + 8] = reveal.height
				extra[at + 9] = reveal.edge
				extra[at + 12] = reveal.colour[0]
				extra[at + 13] = reveal.colour[1]
				extra[at + 14] = reveal.colour[2]
			}
			set.carriedChanged()
		}
	}

	/** Once a frame, after every unit is placed: the renderer told what changed */
	flush(): void {
		for (const set of this.all) set.flush()
	}

	/** What is drawn now: batches made, copies standing, and how many batches were made again larger */
	get stats(): { batches: number; copies: number; grown: number } {
		let copies = 0
		let grown = 0
		for (const set of this.all) {
			copies += set.count
			grown += set.grown
		}
		return { batches: this.all.length, copies, grown }
	}

	dispose(): void {
		for (const set of this.all) set.dispose()
		for (const geometry of this.geometries.values()) geometry.dispose()
		this.all.length = 0
		this.sets.clear()
	}
}
