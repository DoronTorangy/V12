/**
 * What a unit with a model is drawn with, frame by frame: the client's `UnitBodies` and `UnitCrowds` as far as the
 * renderer's units go. A unit of a model is a copy in the model's batches (`models.ts`), drawn one of two ways:
 *
 * - with **a skeleton of its own**: its clips played on the CPU (`Animator`, `skeleton.ts`), its pose a row of the
 *   poses' texture (`pose.ts`), written each frame its pose changes;
 * - as **a baked copy**: the rows of its model's baked clips, two frames blended by the shader (`bake.ts`), nothing
 *   posed on the CPU.
 *
 * Which, by the client's rule (C1b, `UnitCrowds.closeUp`): a skeleton within the look's `near` of the camera (a
 * quarter further once within) while the unit is in view or a few cells from it (more as the camera moves, and for
 * two seconds after it was last there); a copy otherwise, and always where the look says `baked: true`; a skeleton
 * always where it says `baked: false` (its clips held still while it is out of view). The two are one shader's
 * variants over one geometry, so a switch is a copy moving from one batch to another, the clip going on from the
 * same moment unblended (`PlayState`); nothing is built, no pipeline is made.
 *
 * Beside that rule: a unit is held with a skeleton while something needs its bones exactly (`hold` `skeleton`: a clip
 * of the game's, a clip its bake has not got, a building's nodes shown by stage), and counted up close whatever its
 * distance while it casts or was struck this second (`full`), and kept as it is while it dies (`level`). Where the
 * game caps how many have skeletons for being up close (`most`), the nearest so many have, as the frame before
 * ranked them, one that has one keeping it 15% further. A model with no clips (a building) is a copy of its rest.
 *
 * A unit is drawn at **a level** of its model (`UnitModel.levels`: lighter triangles from other files, the same
 * skin): its copies stand in the batches of that level, and a switch is, again, a copy moving. Its shadow may be
 * cast by another level's triangles (`DetailLevel.shadow`): then its copies in the view cast none and a copy of the
 * other level, drawn in the shadows alone, carries the same pose.
 */
import type { Outline, Renderer } from '@v12-engine/render'
import type { ModelDef } from '#client/client/looks'
import type { DrawnPose, MeshPick } from './drawnMesh'
import { Animator } from './Animator'
import { BakedAnimator, rowsOf, showInto } from './bake'
import type { Copies } from './copies'
import type { Rgb, UnitVisual } from './looks'
import type { UnitModel } from './models'
import { composeInto, underInto } from './place'
import { type ModelPoint, pointInto } from './points'
import type { Hanging } from './hanging'
import type { PoseRows } from './pose'
import { MODEL_FLOATS, TEAM_FLOATS } from './shaders'
import { type ClipPlayer, maskOf, posedWorlds, Skeleton } from './skeleton'

/** How near the camera a unit of a type baked by default has a skeleton of its own, in cells (`GameView.units.baked`) */
export const DEFAULT_BAKED_NEAR = 25
/** Cells around the view within which a unit up close has its own skeleton already */
export const VIEW_MARGIN = 3
/** Seconds of the camera's own motion the margin reaches ahead besides, at most so many cells more */
const VIEW_LEAD = 0.3
const MOST_LEAD = 12
/** Milliseconds a unit up close keeps its skeleton after it was last in view or near it */
export const SEEN_LINGER = 2000
/** Milliseconds a unit given its skeleton near the view plays its clips there before it is seen */
const BLEND_IN = 500
/** Round a skinned model's joints, what is drawn reaches this far in its own units */
export const BODY_MARGIN = 0.28
/** How much further than the last of the nearest (`most`) a unit with a skeleton keeps it: one on the line does not flicker */
export const MOST_SLACK = 1.15

/**
 * Why a unit is held as it is drawn, whatever the rule says: with a skeleton of its own (`skeleton`), up close for
 * the rule (`full`: a skeleton where it is in view), or as it is (`level`)
 */
export type BodyHold = 'skeleton' | 'full' | 'level' | undefined

/** How a type is baked, from its look and the game (the client's `bakedChoice`): how near it has a skeleton, or nothing for one never baked */
export function bakedNear(own: UnitVisual['baked'], game: false | { near?: number } | undefined): number | undefined {
	if (own !== undefined) {
		if (!own) return undefined
		return own === true ? 0 : (own.near ?? 0)
	}
	if (game === false) return undefined
	return game?.near ?? DEFAULT_BAKED_NEAR
}

/** Whether a ball is in a view or within `margin` of it: on the inner side of each of its planes (a, b, c, d each) */
export function nearView(planes: Float32Array, x: number, y: number, z: number, radius: number, margin: number): boolean {
	for (let p = 0; p < planes.length; p += 4)
		if (planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] < -(radius + margin)) return false
	return true
}

/** A unit as its model draws it */
export interface ModelBody {
	model: UnitModel
	def: ModelDef
	/** The model on its unit: its size and its turn */
	local: Float32Array
	/** The model's own matrix in the world, as last placed */
	matrix: Float32Array
	kind: 'skeleton' | 'crowd'
	skeleton?: Skeleton
	animator: Animator | BakedAnimator
	/** Its row of the poses' texture (a handle), with a skeleton */
	row: number
	rowVersion: number
	/** A baked copy's settings: the row shown, the row left and how much of it */
	settings: Float32Array
	/** The row a baked copy showed the frame before (its copies' `pose.y`: the velocity's), and the frame it last changed in */
	was: number
	shownAt: number
	/** The frame it was last placed in: placed the frame before, its copies in other batches now were where it was */
	placedAt: number
	/** How it is outlined, and as what thing: marked on its copies wherever they stand */
	outlined?: { style: Outline; thing: number }
	sets: Copies[]
	handles: Int32Array
	variant: string
	standing: boolean
	/** The level of its model it is drawn at, and the one its shadow is cast by (the same: by itself) */
	level: number
	shadowLevel: number
	/** Its copies in the shadows alone, where another level casts for it */
	shadowSets: Copies[]
	shadowHandles: Int32Array
	/** The clip held at a frame over what it plays (a building's as it goes up), on its skeleton */
	scrubbed?: { name: string; player: ClipPlayer }
	/** Which of its nodes are drawn, where not all (`Skeleton.show`): kept for the skeleton it is next given */
	shown?: ReadonlyMap<string, boolean>
	/** Within its `near` of the camera */
	close: boolean
	inSight: boolean
	inView: boolean
	seenAt?: number
	dressedAt: number
	/** Told each mark of a clip it plays as it is reached: whichever way it is drawn */
	onMark?: (mark: string, clip: string) => void
	/**
	 * What code said of its parts by their names (a model kept in parts, `ModelDef.merge: false`: `ModelPiece.part`):
	 * hidden, or its colour times another, that part alone (`UnitsView.setPart`). Changed: written again as it is placed
	 */
	parts?: ReadonlyMap<string, PartSay>
	/** What hangs from it (`ModelDef.hangs`), swung on this skeleton of its own */
	hanging?: { of: Skeleton; swings: Hanging }
	partsChanged?: boolean
}

/** What code says of a part of a unit's model by its name (`UnitsView.setPart`): hidden, or its colour times `tint` */
export interface PartSay {
	hidden?: boolean
	tint?: Rgb
}

/** What a model's copies carry beside their pose, alike for all its pieces */
export interface BodyCarried {
	tint: Rgb
	/** Its owner's colour, for a model whose picture has cells that take it */
	team?: Rgb
	share: number
	over: readonly [number, number, number, number]
	reveal?: { height: number; edge: number; colour: Rgb }
}

const BOX = new Float32Array(6)
/** A pose as a pick reads it: one for all */
const POSE: DrawnPose = { data: undefined, at: 0, next: 0, share: 0, leaving: 0, leavingNext: 0, leavingShare: 0, leavingWeight: 0 }

export class UnitBodies {
	/** The view's four sides: the renderer's own, of the frame it last drew (`Renderer.viewPlanes`: the margin is for what moved since) */
	private readonly planes: Float32Array
	private margin = VIEW_MARGIN
	private readonly eye = [0, 0, 0]
	private eyeKnown = false
	private now = 0
	/** Frames counted (`watch`) */
	private frameNo = 0
	/** How many units at most have a skeleton for being up close (`GameView.units.baked`'s `most`): no cap when left out */
	most?: number
	/** The distances of the units up close and in view this frame, and the furthest of the nearest `most` the frame before */
	private ranks = new Float32Array(256)
	private ranked = 0
	private cutoff = Infinity
	/** How many units are drawn each way, and how many skeletons were posed this frame */
	readonly stats = { skeletons: 0, copies: 0, posed: 0, switched: 0 }

	constructor(
		private readonly renderer: Renderer,
		/** The rows of the poses (each model's of its rig's size: `UnitModel.poses`, `PoseRows.for`) */
		readonly poses: PoseRows,
		/** How the types whose looks say nothing of it are baked (`GameView.units.baked`): the game's say, changed as it runs too (`kit.looks.baked`) */
		public game: false | { near?: number } | undefined
	) {
		this.planes = renderer.viewPlanes
	}

	/** A frame begins: the camera's view read once for every unit, and its margin, more as the camera moves */
	watch(dt: number): void {
		this.now = performance.now()
		this.frameNo++
		const { camera } = this.renderer
		const speed =
			this.eyeKnown && dt > 0
				? Math.hypot(camera.position[0] - this.eye[0], camera.position[1] - this.eye[1], camera.position[2] - this.eye[2]) / dt
				: 0
		this.margin = VIEW_MARGIN + Math.min(speed * VIEW_LEAD, MOST_LEAD)
		this.eye[0] = camera.position[0]
		this.eye[1] = camera.position[1]
		this.eye[2] = camera.position[2]
		this.eyeKnown = true
		this.stats.posed = 0
		// the furthest a unit may be and have a skeleton, where the game caps them: the `most`-th nearest of the frame before
		const most = this.most !== undefined && Number.isFinite(this.most) ? Math.max(Math.floor(this.most), 0) : undefined
		if (most === undefined) this.cutoff = Infinity
		else if (most === 0) this.cutoff = -1
		else this.cutoff = this.ranked > most ? this.ranks.subarray(0, this.ranked).sort()[most - 1] : Infinity
		this.ranked = 0
	}

	/** Whether a unit up close and in view is among the nearest `most`: always where there is no cap */
	private among(body: ModelBody, distance: number): boolean {
		if (this.most === undefined) return true
		if (this.ranked === this.ranks.length) {
			const longer = new Float32Array(this.ranks.length * 2)
			longer.set(this.ranks)
			this.ranks = longer
		}
		this.ranks[this.ranked++] = distance
		return distance <= (body.kind === 'skeleton' ? this.cutoff * MOST_SLACK : this.cutoff)
	}

	/** A unit's body of a model, standing nowhere yet */
	body(model: UnitModel, def: ModelDef, state?: ReturnType<Animator['state']>): ModelBody {
		const local = new Float32Array(16)
		// (a file made z up is stood upright: tipped back a quarter round x)
		composeInto(local, 0, 0, 0, 0, def.turn ?? 0, def.up === 'z' ? -Math.PI / 2 : 0, 0, def.scale, def.scale, def.scale)
		const body: ModelBody = {
			model,
			def,
			local,
			matrix: new Float32Array(16),
			kind: 'crowd',
			animator: undefined as unknown as Animator,
			row: -1,
			rowVersion: -1,
			settings: new Float32Array(4),
			was: 0,
			shownAt: -1,
			placedAt: -2,
			sets: [],
			handles: new Int32Array(model.pieces.length).fill(-1),
			variant: '',
			standing: false,
			level: 0,
			shadowLevel: 0,
			shadowSets: [],
			shadowHandles: new Int32Array(0),
			close: false,
			inSight: false,
			inView: false,
			dressedAt: 0
		}
		// (as a copy where it has its clips baked: `place` gives it a skeleton where it is up close)
		if (model.baked) this.asCopy(body, state)
		else this.asSkeleton(body, state)
		return body
	}

	private asCopy(body: ModelBody, state: ReturnType<Animator['state']> | undefined): void {
		body.kind = 'crowd'
		body.settings.fill(0)
		body.was = 0
		body.shownAt = -1
		const animator = new BakedAnimator(body.model.baked!.frames, (row, from, weight) => this.showRow(body, row, from, weight), body.def)
		if (state) animator.resume(state)
		animator.onMark = body.onMark
		body.animator = animator
	}

	private asSkeleton(body: ModelBody, state: ReturnType<Animator['state']> | undefined): boolean {
		const { model } = body
		const row = model.poses.add()
		if (row < 0) return false
		const skeleton = new Skeleton(model.rig)
		const animator = new Animator(body.def, {
			names: model.clipNames,
			make: (name) => {
				const clip = model.clips.get(name)
				return clip && skeleton.player(clip)
			},
			bones: model.bones,
			mask: (kept) => maskOf(model.rig, kept)
		})
		if (state) animator.resume(state)
		animator.onMark = body.onMark
		if (body.shown) skeleton.show(body.shown)
		body.kind = 'skeleton'
		body.skeleton = skeleton
		body.animator = animator
		body.row = row
		body.rowVersion = -1
		body.dressedAt = this.now
		return true
	}

	/** A baked copy shown a row: its settings, written on its copies where they changed, with the row it showed before */
	private showRow(body: ModelBody, row: number, from?: number, weight?: number): void {
		const before = body.settings[0]
		if (!showInto(body.settings, 0, row, from, weight)) return
		// (the first row it is shown: it was nowhere else; shown twice in a frame: where the frame before had it)
		if (body.shownAt < 0) body.was = row
		else if (body.shownAt !== this.frameNo) body.was = before
		body.shownAt = this.frameNo
		if (!body.standing) return
		const { settings } = body
		for (let pass = 0; pass < 2; pass++) {
			const sets = pass ? body.shadowSets : body.sets
			const handles = pass ? body.shadowHandles : body.handles
			for (let i = 0; i < sets.length; i++) {
				const set = sets[i]
				const at = set.place(handles[i]) * set.floats
				set.extra[at] = settings[0]
				set.extra[at + 1] = body.was
				set.extra[at + 2] = settings[2]
				set.extra[at + 3] = settings[3]
				set.carriedChanged()
				set.posedChanged()
			}
		}
	}

	/**
	 * How a unit is outlined from now on (`Batch.outline`), as part of a thing, or no longer: every copy of it the
	 * view draws, in the batches it stands in now and in those it stands in after (another level, a skeleton or a
	 * baked copy, another variant). A baked copy is outlined as it is: no skeleton is lent for the line
	 */
	outline(body: ModelBody, style: Outline | undefined, thing = 0): void {
		const now = body.outlined
		if (style ? now?.style === style && now.thing === thing : !now) return
		body.outlined = style && { style, thing }
		for (let i = 0; i < body.sets.length; i++) body.sets[i].outline(body.handles[i], style, thing)
	}

	/** Whether a unit is in the camera's view or near it, or was within the last `SEEN_LINGER` */
	private seen(body: ModelBody, x: number, y: number, z: number, half: number, radius: number): boolean {
		const reach = Math.max(half, radius)
		body.inSight = nearView(this.planes, x, y + half, z, reach, this.margin)
		body.inView = body.inSight && nearView(this.planes, x, y + half, z, reach, 0)
		if (body.inSight) body.seenAt = this.now
		return body.seenAt !== undefined && this.now - body.seenAt < SEEN_LINGER
	}

	/**
	 * Which way a unit is drawn now, by where it is: a skeleton up close and in view, a copy otherwise. Its state is
	 * carried over where that changed. `hold`: what holds it as it is drawn (`BodyHold`). Says whether it changed
	 */
	choose(body: ModelBody, visual: UnitVisual, x: number, y: number, z: number, scale: number, radius: number, hold: BodyHold, far = false): boolean {
		const { model } = body
		// (a model with no clips is a copy of its rest wherever it is: one draw for every building of it)
		const near = model.baked ? (model.still ? 0 : bakedNear(visual.baked, this.game)) : undefined
		const half = ((visual.height || 1) * scale) / 2
		const seen = this.seen(body, x, y, z, half, radius)
		let wanted: 'skeleton' | 'crowd' = 'skeleton'
		if (hold === 'level') wanted = body.kind
		else if (near !== undefined && hold !== 'skeleton') {
			const distance = Math.hypot(x - this.eye[0], y - this.eye[1], z - this.eye[2])
			body.close = hold === 'full' ? !model.still : near > 0 && distance < (body.close ? near * 1.25 : near)
			// (`far`: its level of detail says a copy, whatever its distance)
			wanted = body.close && seen && !(far && hold !== 'full') && this.among(body, distance) ? 'skeleton' : 'crowd'
		}
		if (wanted === body.kind) return false
		const state = body.animator.state()
		if (wanted === 'crowd') {
			this.leave(body)
			if (body.row >= 0) body.model.poses.remove(body.row)
			body.row = -1
			body.skeleton = undefined
			body.scrubbed = undefined
			this.asCopy(body, state)
		} else {
			// (no row to take: it stays a copy)
			if (!this.asSkeleton(body, state)) return false
			this.leave(body)
		}
		this.stats.switched++
		return true
	}

	/** Out of its batches */
	leave(body: ModelBody): void {
		if (!body.standing) return
		for (let i = 0; i < body.sets.length; i++) body.sets[i].remove(body.handles[i])
		for (let i = 0; i < body.shadowSets.length; i++) body.shadowSets[i].remove(body.shadowHandles[i])
		body.sets = []
		body.shadowSets = []
		body.handles.fill(-1)
		body.standing = false
	}

	/**
	 * The level of its model a unit is drawn at from now on, and the one that casts its shadow (the same: by itself;
	 * -1: none): its copies stand in those batches the next time it is placed
	 */
	atLevel(body: ModelBody, level: number, shadowLevel = level): void {
		if (level === body.level && shadowLevel === body.shadowLevel) return
		this.leave(body)
		body.level = level
		body.shadowLevel = shadowLevel
	}

	/** Which of its nodes are drawn, by name (`Skeleton.show`): all of them where nothing is given */
	show(body: ModelBody, shown: ReadonlyMap<string, boolean> | undefined): void {
		body.shown = shown
		body.skeleton?.show(shown)
	}

	/**
	 * A clip of its model held at a frame over what it plays (a building's birth, along with its progress): `at` the
	 * frame, by the clip's own first and last (`scrubbedFrame`). With its skeleton alone; false where it has none, or no such clip
	 */
	scrub(body: ModelBody, name: string, at: (from: number, to: number) => number): boolean {
		const { skeleton } = body
		if (!skeleton) return false
		if (body.scrubbed?.name !== name) {
			const clip = body.model.clips.get(name)
			if (!clip) return false
			body.scrubbed?.player.stop()
			const player = skeleton.player(clip)
			// (written after everything it plays: its last word on the nodes it moves)
			player.playOrder = 2
			player.start(false, 1)
			player.pause()
			body.scrubbed = { name, player }
		}
		const { player } = body.scrubbed!
		player.goToFrame(at(player.from, player.to))
		return true
	}

	/** The clip held at a frame let go of */
	unscrub(body: ModelBody): void {
		body.scrubbed?.player.stop()
		body.scrubbed = undefined
	}

	/** How far a point of the world is from the camera, this frame */
	distance(x: number, y: number, z: number): number {
		return Math.hypot(x - this.eye[0], y - this.eye[1], z - this.eye[2])
	}

	/** How tall a unit's model stands at rest on its unit, the unit's own size aside: the top of its rest's box under its size and turn */
	tall(body: ModelBody): number {
		const { min, max } = body.model
		const m = body.local
		let top = -Infinity
		for (let corner = 0; corner < 8; corner++) {
			const x = corner & 1 ? max[0] : min[0]
			const y = corner & 2 ? max[1] : min[1]
			const z = corner & 4 ? max[2] : min[2]
			top = Math.max(top, x * m[1] + y * m[5] + z * m[9] + m[13])
		}
		return top
	}

	/** Out for good: its row let go of */
	drop(body: ModelBody): void {
		body.scrubbed = undefined
		this.leave(body)
		if (body.row >= 0) body.model.poses.remove(body.row)
		body.row = -1
		body.skeleton = undefined
	}

	/**
	 * A unit's copies stand in the batches of the way it is drawn and of a variant of the shader, where its unit's
	 * matrix has them, carrying what they carry. `moved`: the unit's matrix changed
	 */
	place(body: ModelBody, unit: Float32Array, variant: string, carried: BodyCarried, moved: boolean, carriedChanged: boolean): void {
		let stood = false
		// (placed the frame before: copies of it that stand elsewhere from now on were where its matrix has it)
		const known = body.placedAt === this.frameNo - 1
		body.placedAt = this.frameNo
		if (!body.standing || body.variant !== variant) {
			this.leave(body)
			const { model, level, shadowLevel } = body
			const baked = body.kind === 'crowd'
			// (a level not read yet, or gone: its own triangles)
			const drawn = level < model.levels.length ? level : 0
			const casts = shadowLevel < model.levels.length ? shadowLevel : drawn
			body.sets = model.sets(baked, variant, drawn, casts === drawn ? 'both' : 'view')
			if (body.handles.length !== body.sets.length) body.handles = new Int32Array(body.sets.length)
			for (let i = 0; i < body.sets.length; i++) {
				const set = body.sets[i]
				const handle = (body.handles[i] = set.add())
				if (known) set.past(handle, body.matrix)
				if (body.outlined) set.outline(handle, body.outlined.style, body.outlined.thing)
			}
			body.shadowSets = casts === drawn || casts < 0 ? [] : model.sets(baked, variant, casts, 'shadow')
			if (body.shadowHandles.length !== body.shadowSets.length) body.shadowHandles = new Int32Array(body.shadowSets.length)
			for (let i = 0; i < body.shadowSets.length; i++) body.shadowHandles[i] = body.shadowSets[i].add()
			body.variant = variant
			body.standing = true
			stood = true
		}
		if (stood || moved) underInto(body.local, 0, unit, 0, body.matrix, 0)
		const rowMoved = body.kind === 'skeleton' && body.rowVersion !== body.model.poses.version
		// (what code said of its parts changed: each piece's matrix and colour written again)
		const said = body.partsChanged === true
		body.partsChanged = false
		const { parts } = body
		const carry = stood || carriedChanged || rowMoved || said
		if (carry) body.rowVersion = body.model.poses.version
		const { tint, team, share, over, reveal } = carried
		const { model } = body
		for (let pass = 0; pass < 2; pass++) {
			const sets = pass ? body.shadowSets : body.sets
			const handles = pass ? body.shadowHandles : body.handles
			// (the pieces its sets draw, in their order: a part's say by its name)
			const pieces = parts && model.levels[Math.min(pass ? body.shadowLevel : body.level, model.levels.length - 1)]
			for (let i = 0; i < sets.length; i++) {
				const set = sets[i]
				const place = set.place(handles[i])
				const part = pieces?.[i]?.part
				const own = part === undefined ? undefined : parts!.get(part)
				if (stood || moved || said) {
					// a part hidden is drawn nowhere: its copy of no size
					if (own?.hidden) set.matrices.fill(0, place * 16, place * 16 + 16)
					else set.matrices.set(body.matrix, place * 16)
					set.touched()
				}
				if (!carry) continue
				const { extra, floats } = set
				let at = place * floats
				if (body.kind === 'skeleton') {
					extra[at] = body.model.poses.rowOf(body.row)
					extra[at + 1] = extra[at + 2] = extra[at + 3] = 0
				} else {
					extra.set(body.settings, at)
					extra[at + 1] = body.was
				}
				const recoloured = own?.tint
				extra[at + 4] = tint[0] * (recoloured?.[0] ?? 1)
				extra[at + 5] = tint[1] * (recoloured?.[1] ?? 1)
				extra[at + 6] = tint[2] * (recoloured?.[2] ?? 1)
				extra[at + 7] = share
				extra[at + 8] = over[0]
				extra[at + 9] = over[1]
				extra[at + 10] = over[2]
				extra[at + 11] = over[3]
				at += MODEL_FLOATS
				if (body.model.team) {
					extra[at] = team?.[0] ?? 1
					extra[at + 1] = team?.[1] ?? 1
					extra[at + 2] = team?.[2] ?? 1
					at += TEAM_FLOATS
				}
				if (reveal && variant.includes('reveal')) {
					extra[at] = reveal.height
					extra[at + 1] = reveal.edge
					extra[at + 4] = reveal.colour[0]
					extra[at + 5] = reveal.colour[1]
					extra[at + 6] = reveal.colour[2]
				}
				set.carriedChanged()
			}
		}
	}

	/** Whether a skeleton's clips are played this frame: in view, or near it for a moment after it was given its skeleton */
	plays(body: ModelBody): boolean {
		return body.inView || (body.inSight && this.now - body.dressedAt < BLEND_IN)
	}

	/**
	 * A frame of a unit's clips, after its animator was told what it does: a skeleton posed and its row written, where
	 * its pose changed. `turns`: a game's turns of its bones over the clips' pose (`UnitsView.afterClips`), between the
	 * clips and the row
	 */
	pose(body: ModelBody, dt: number, turns?: (skeleton: Skeleton, dt: number) => void): void {
		if (body.kind === 'crowd') {
			this.stats.copies++
			// a frame after the row it shows last changed: it was, from now on, where it is
			if (body.shownAt !== this.frameNo && body.was !== body.settings[0]) {
				body.was = body.settings[0]
				for (let i = 0; i < body.sets.length; i++) {
					const set = body.sets[i]
					set.extra[set.place(body.handles[i]) * set.floats + 1] = body.was
					set.carriedChanged()
				}
			}
			return
		}
		this.stats.skeletons++
		const skeleton = body.skeleton!
		skeleton.update(dt)
		if (turns) {
			skeleton.turning(true)
			turns(skeleton, dt)
		}
		if (!skeleton.changed) return
		const { poses } = body.model
		skeleton.palette(poses.data, poses.offsetOf(body.row))
		poses.wrote(body.row)
		this.stats.posed++
		// (its copies carry the same row: the cascades they stand in are drawn again, and the velocity's layer has them)
		for (const set of body.sets) set.posedChanged()
		for (const set of body.shadowSets) set.posedChanged()
	}

	/**
	 * Where a place of a unit's model is in the world now (`UnitModel.point`): by the row it is drawn from, its own
	 * pose's or the frame of its bake it shows (the nearer of the two it is between). False where its model has no such place
	 */
	/**
	 * The row of poses a unit is drawn from now, as `pointInto` reads one: its own row of the poses' texture, or the row of
	 * its model's bake its copy shows (sixteen floats a joint from `at`). None for a model with no joints posed
	 */
	palette(body: ModelBody): { row: Float32Array | undefined; at: number } {
		if (body.kind === 'skeleton' && body.row >= 0) return { row: body.model.poses.data, at: body.model.poses.offsetOf(body.row) }
		const frames = body.model.baked?.frames
		return { row: frames?.data, at: frames ? Math.min(Math.round(body.settings[0]), frames.rows - 1) * frames.floats : 0 }
	}

	/**
	 * A unit's triangles as it is drawn now tried against the ray of a pick (`MeshPick`): its model's lightest level in the
	 * very rows the shader reads, less the parts and the nodes of it that are not drawn
	 */
	pick(body: ModelBody, pick: MeshPick): void {
		const { model, settings } = body
		if (body.kind === 'skeleton' && body.row >= 0) {
			POSE.data = model.poses.data
			POSE.at = model.poses.offsetOf(body.row)
			POSE.share = POSE.leavingWeight = 0
		} else {
			const frames = model.baked?.frames
			POSE.data = frames?.data
			if (frames) {
				const last = frames.rows - 1
				const row = Math.min(Math.floor(settings[0]), last)
				const left = Math.min(Math.floor(settings[2]), last)
				POSE.at = row * frames.floats
				POSE.next = Math.min(row + 1, last) * frames.floats
				POSE.share = settings[0] - Math.floor(settings[0])
				POSE.leaving = left * frames.floats
				POSE.leavingNext = Math.min(left + 1, last) * frames.floats
				POSE.leavingShare = settings[2] - Math.floor(settings[2])
				POSE.leavingWeight = settings[3]
			}
		}
		pick.mesh(model.drawnMesh(), POSE, body.matrix, body.parts)
	}

	/** How much farther than its box (`box`, `localBox`: round its joints) anything it is drawn with may reach, in cells: a blade held out */
	reach(body: ModelBody, scale: number): number {
		return Math.max(body.model.drawnMesh().reach * Math.abs(body.def.scale * scale) - BODY_MARGIN * Math.abs(body.def.scale), 0)
	}

	point(body: ModelBody, name: string, out: { x: number; y: number; z: number }, offset?: readonly [number, number, number]): boolean {
		const point: ModelPoint | undefined = body.model.point(name, offset)
		if (!point) return false
		if (body.kind === 'skeleton' && body.row >= 0) pointInto(point, body.model.poses.data, body.model.poses.offsetOf(body.row), body.matrix, out)
		else {
			const frames = body.model.baked?.frames
			pointInto(point, frames?.data, frames ? Math.min(Math.round(body.settings[0]), frames.rows - 1) * frames.floats : 0, body.matrix, out)
		}
		return true
	}

	/**
	 * The box round a unit's joints as it is posed now, in its unit's own space (under the unit's matrix, not the
	 * world's axes): what a pick takes it by, turned as the unit is. Each joint reaching the body's margin round it.
	 * Into `out` (its lowest corner, then its highest); false where it has none
	 */
	localBox(body: ModelBody, scale: number, out: Float32Array): boolean {
		const margin = (BODY_MARGIN * Math.abs(body.def.scale)) / (Math.abs(scale) || 1)
		const m = body.local
		out[0] = out[1] = out[2] = Infinity
		out[3] = out[4] = out[5] = -Infinity
		if (body.kind === 'skeleton' && body.skeleton) {
			const { rig } = body.model
			const posed = posedWorlds(rig, body.skeleton.pose)
			for (let joint = 0; joint < rig.joints.length; joint++) {
				const at = rig.joints[joint] * 16
				const x = posed[at + 12]
				const y = posed[at + 13]
				const z = posed[at + 14]
				for (let axis = 0; axis < 3; axis++) {
					const value = x * m[axis] + y * m[4 + axis] + z * m[8 + axis] + m[12 + axis]
					if (value < out[axis]) out[axis] = value
					if (value > out[3 + axis]) out[3 + axis] = value
				}
			}
		} else {
			const joints = body.model.baked?.frames.joints
			if (!joints) return false
			// the frame it shows, and the one it leaves while it blends from it: both rows each is mixed from
			for (let pass = 0; pass < (body.settings[3] > 0 ? 2 : 1); pass++) {
				const { row, next } = rowsOf(body.settings[pass * 2])
				for (let from = row * 6; from <= next * 6 && from + 6 <= joints.length; from += 6)
					for (let corner = 0; corner < 8; corner++) {
						const x = joints[from + (corner & 1 ? 3 : 0)]
						const y = joints[from + (corner & 2 ? 4 : 1)]
						const z = joints[from + (corner & 4 ? 5 : 2)]
						for (let axis = 0; axis < 3; axis++) {
							const value = x * m[axis] + y * m[4 + axis] + z * m[8 + axis] + m[12 + axis]
							if (value < out[axis]) out[axis] = value
							if (value > out[3 + axis]) out[3 + axis] = value
						}
					}
			}
		}
		if (out[0] > out[3]) return false
		for (let axis = 0; axis < 3; axis++) {
			out[axis] -= margin
			out[3 + axis] += margin
		}
		return true
	}

	/** The box a unit's model is drawn in now, in the world: round its joints as posed, into `out`. False where it has none */
	box(body: ModelBody, out: Float32Array): boolean {
		const margin = BODY_MARGIN * Math.abs(body.def.scale)
		if (body.kind === 'skeleton' && body.skeleton) {
			body.skeleton.box(body.matrix, margin, out)
			return true
		}
		const joints = body.model.baked?.frames.joints
		if (!joints) return false
		out[0] = out[1] = out[2] = Infinity
		out[3] = out[4] = out[5] = -Infinity
		const m = body.matrix
		// the frame it shows, and the one it leaves while it blends from it: both rows each is mixed from
		for (let pass = 0; pass < (body.settings[3] > 0 ? 2 : 1); pass++) {
			const { row, next } = rowsOf(body.settings[pass * 2])
			for (let from = row * 6; from <= next * 6 && from + 6 <= joints.length; from += 6)
				for (let corner = 0; corner < 8; corner++) {
					const x = joints[from + (corner & 1 ? 3 : 0)]
					const y = joints[from + (corner & 2 ? 4 : 1)]
					const z = joints[from + (corner & 4 ? 5 : 2)]
					for (let axis = 0; axis < 3; axis++) {
						const value = x * m[axis] + y * m[4 + axis] + z * m[8 + axis] + m[12 + axis]
						if (value < out[axis]) out[axis] = value
						if (value > out[3 + axis]) out[3 + axis] = value
					}
				}
		}
		if (out[0] > out[3]) return false
		for (let axis = 0; axis < 3; axis++) {
			out[axis] -= margin
			out[3 + axis] += margin
		}
		return true
	}

	/** A scratch box for `box` */
	static readonly BOX = BOX
}
