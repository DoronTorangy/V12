/**
 * The portraits' stage on `@v12-engine/render` (the client's `portraitStage.ts`, DL1), all of it that needs no
 * skinned unit: the stage, its boxes, each box's lights and camera fitted to what stands in it, when a box is drawn,
 * and how its picture reaches the page.
 *
 * A box is a side view of the renderer on the box's own canvas (`renderer.view({ canvas })`): its own camera, its
 * own sky and key light, the model that stands in it as batches of that view. It is drawn inside the renderer's
 * frame every so many frames while it is shown and holds a model, straight onto the canvas: no target read back,
 * which the client's stage did each time (`TargetReadback`). A canvas that already has a 2D context (one the page
 * drew a still on) cannot take the card's: its box is read back and put on it, as the client did. A box that is
 * hidden, or empty, costs nothing: its view is not drawn, its batches not culled.
 *
 * **The slot for the unit** is `PortraitFigures`: what stands a subject in a view and gives back a `PortraitFigure`
 * (its box as it stands, its head, its clips moved on, its talk). The units' view (`lite/units`) is to give one that
 * stands a skinned model or a type's parts with their idle, their talk and a nodding head (the client's `stand`,
 * `playTalk`, `nod` and `partsCharacter`, which need a skeleton and are not ported here). `staticFigures` below
 * stands a model's file as the scenery reads it, at rest: enough for a building, and for trying the stage.
 */
import type { Batch, Renderer, SideView } from '@v12-engine/render'
import { framePortrait, type PortraitFraming, portraitShot, type PortraitSubject } from '#client/client/cinematics/portrait'
import type { SceneryModels } from '../scenery/models'
import { type Point, turnMatrix } from './framing'
import { WHOLE } from './ModelPreviews'

/** The key light of a portrait where its look does not say: from above, in front and to its right */
const KEY: Point = [-0.45, -0.7, -0.75]
const KEY_COLOUR: Point = [1, 0.96, 0.9]
/**
 * How a type of parts is framed where its look does not say: a little from its right, so that its solids show their
 * depth, and a figure (one with a head) nearly whole, the camera at a little over half its height, room over its head
 */
const PARTS_ANGLE = 0.45
const PARTS_FRAME = 0.95
const PARTS_AIM = 0.57

/** What stands in a box: THE SLOT the units' view fills (see the top of this file) */
export interface PortraitFigure {
	/** Its box as it stands now, in the stage's space (it faces +Z, its feet at the least y) */
	bounds(): { min: Point; max: Point }
	/** Its head's place, where it has one (a `head` bone, the head of a figure of parts) */
	head?(): Point | undefined
	/** Whether it is talking, and in what mood: its talk's clip, or its head's nod */
	talk?(talking: boolean, emotion?: string): void
	/** Its clips moved on by `seconds`, before it is drawn */
	update?(seconds: number): void
	/** Framed and played otherwise (the editor's fields as they are moved): false where it must be stood anew */
	reframe?(subject: PortraitSubject): boolean
	dispose(): void
}

/** Stands a subject in a box's view: its batches made with `{ view }` */
export interface PortraitFigures {
	stand(subject: PortraitSubject, view: SideView): Promise<PortraitFigure> | PortraitFigure
}

/**
 * The stage the live portraits are drawn on: its boxes, each a side view on a canvas of its own (see the top of this
 * file)
 *
 * @beta
 */
export class PortraitStage {
	private readonly boxes = new Set<StageBox>()
	private readonly stopFrames: () => void

	constructor(
		/** The renderer the boxes are views of */
		readonly renderer: Renderer,
		private readonly figures: PortraitFigures
	) {
		this.stopFrames = renderer.onFrame((deltaMs) => this.frame(Math.min(deltaMs / 1000, 0.1)))
	}

	/** How many views the boxes hold */
	get targetCount(): number {
		let n = 0
		for (const box of this.boxes) if (box.hasTarget) n++
		return n
	}

	/** A box on a canvas, drawn every so many frames; told when what it shows is first on the canvas, or cannot be */
	box(canvas: HTMLCanvasElement, every = 1, drawn?: (drawn: boolean) => void): StageBox {
		const box = new StageBox(this.renderer, this.figures, canvas, Math.max(1, Math.round(every)), () => this.boxes.delete(box), drawn)
		this.boxes.add(box)
		return box
	}

	/** A frame of the renderer: the boxes that are due drawn, while any is shown */
	private frame(seconds: number): void {
		for (const box of this.boxes) box.frame(seconds)
	}

	/** Every box and what stands in it taken away */
	dispose(): void {
		for (const box of [...this.boxes]) box.stop()
		this.stopFrames()
	}
}

/**
 * A view's lights as a portrait's look says (`PortraitStage.light` of the client): the sky all round as bright as
 * `ambient`, the key light in the model's space, the usual one turned with the camera
 */
export function lightPortrait(view: Pick<SideView, 'sun' | 'sky'>, framing: PortraitFraming, turn: number): void {
	const light = framing.light ?? {}
	const ambient = light.ambient ?? 0.7
	const bright = light.intensity ?? 1.1
	const colour = light.color ?? KEY_COLOUR
	const [x, y, z] = light.direction ?? KEY
	const by = light.direction ? 0 : turn
	view.sky.direction = [0.1, 1, 0.3]
	view.sky.colour = [ambient, ambient, ambient]
	view.sky.ground = [0.3 * ambient, 0.28 * ambient, 0.26 * ambient]
	view.sun.direction = [x * Math.cos(by) + z * Math.sin(by), y, -x * Math.sin(by) + z * Math.cos(by)]
	view.sun.colour = [colour[0] * bright, colour[1] * bright, colour[2] * bright]
	view.sun.shadows = false
}

/**
 * How a subject is framed: its framing, over the parts' own angle where a unit stands as its parts (a building of
 * parts is seen as any building is)
 */
export function framingOf(subject: PortraitSubject): PortraitFraming {
	const { framing, model, kind } = subject
	return model || (kind !== undefined && kind !== 'unit') ? framing : { angle: PARTS_ANGLE, ...framing }
}

/** Where the camera goes for what stands in a box: from its bounds, its head as it stands now and its kind (`StageBox.frameOf` of the client) */
export function frameFigure(subject: PortraitSubject, bounds: { min: Point; max: Point }, at: Point | undefined): ReturnType<typeof framePortrait> {
	const { kind, zoom } = subject
	const framing = framingOf(subject)
	// a building, a resource, a wide thing with no head: seen whole, whatever ball sits on its top
	if (portraitShot(bounds, at, kind, !subject.model) === 'whole') return framePortrait(bounds, undefined, framing, zoom, kind)
	// a figure of parts nearly whole, over its head (a ball is no face to come close to), not its staff or its shield
	const model = !!subject.model
	const figure = !model && !!at && framing.frame === undefined && framing.height === undefined
	const head = model || figure ? at : undefined
	return framePortrait(bounds, head, figure ? { ...framing, frame: PARTS_FRAME, height: (bounds.max[1] - bounds.min[1]) * PARTS_AIM } : framing, zoom, kind)
}

/** A box on the stage: one canvas, one view made once (again only at a new size), the model it shows swapped as it is asked */
export class StageBox {
	private view?: SideView
	private making?: Promise<void>
	/** A canvas that draws in 2D already: the view's pixels are read back and put on it */
	private flat?: { context: CanvasRenderingContext2D; pixels?: ImageData; reading: boolean }
	private standing?: { subject: PortraitSubject; figure: PortraitFigure; framed?: ReturnType<typeof framePortrait> }
	/** The key of what it is asked to show, while its model loads */
	private wanted?: string
	private talking = false
	private emotion?: string
	private visible = true
	private count = 0
	private stopped = false
	private readonly background: string
	/** The key of what is on the canvas now */
	private onCanvas?: string

	constructor(
		private readonly renderer: Renderer,
		private readonly figures: PortraitFigures,
		private readonly canvas: HTMLCanvasElement,
		private readonly every: number,
		private readonly gone: () => void,
		private readonly drawn?: (drawn: boolean) => void
	) {
		this.background = canvas.style.background
	}

	/** Whether it holds a view */
	get hasTarget(): boolean {
		return !!this.view
	}

	/** Whether it has a model to draw, and is in sight */
	get shows(): boolean {
		return !!this.standing && this.visible && !this.stopped
	}

	/** Shows a model (nothing: empty), talking or not; the same one again only changes its talk */
	show(subject: PortraitSubject | undefined, talking: boolean, emotion?: string): void {
		if (this.stopped) return
		if (subject && subject.key === (this.standing?.subject.key ?? this.wanted)) {
			if (subject.key === this.onCanvas) this.drawn?.(true)
			return this.setTalking(talking, emotion)
		}
		this.talking = talking
		this.emotion = emotion
		this.wanted = subject?.key
		this.onCanvas = undefined
		this.canvas.style.background = subject?.framing.background ?? this.background
		if (!subject) {
			this.leave()
			this.empty()
			return
		}
		// the same model framed or played otherwise (the editor's fields as they are moved): it stays, framed anew
		const standing = this.standing
		if (standing?.figure.reframe?.(subject)) {
			standing.subject = subject
			standing.framed = undefined
			standing.figure.talk?.(this.talking, this.emotion)
			return
		}
		const key = subject.key
		void this.viewFor()
			.then((view) => this.figures.stand(subject, view))
			.then(
				(figure) => {
					if (this.stopped || this.wanted !== key) return figure.dispose()
					this.leave()
					this.standing = { subject, figure }
					figure.talk?.(this.talking, this.emotion)
				},
				() => {
					// what shows its picture till then keeps it
					if (this.stopped || this.wanted !== key) return
					this.leave()
					this.empty()
					this.drawn?.(false)
				}
			)
	}

	/** What it shows taken off the stage */
	private leave(): void {
		const standing = this.standing
		this.standing = undefined
		standing?.figure.dispose()
	}

	/** Nothing on the canvas: the view drawn with nothing in it, or the canvas wiped */
	private empty(): void {
		if (this.flat) this.flat.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
		else this.view?.render()
	}

	setTalking(talking: boolean, emotion?: string): void {
		if (talking === this.talking && emotion === this.emotion) return
		this.talking = talking
		this.emotion = emotion
		this.standing?.figure.talk?.(talking, emotion)
	}

	setVisible(visible: boolean): void {
		this.visible = visible
	}

	/** @internal A frame: its clips moved on, and drawn when due */
	frame(seconds: number): void {
		const standing = this.standing
		const view = this.view
		if (!standing || !view || !this.visible || this.stopped) return
		standing.figure.update?.(seconds)
		if (this.count++ % this.every) return
		const width = Math.max(this.canvas.width, 8)
		const height = Math.max(this.canvas.height, 8)
		// (the canvas at another size: the view's targets made again at it, the box drawn once they are)
		if (!this.flat && (view.width !== width || view.height !== height)) {
			this.making ??= view.resize(width, height).finally(() => (this.making = undefined))
			return
		}
		const framed = (standing.framed ??= frameFigure(standing.subject, standing.figure.bounds(), standing.figure.head?.()))
		const camera = view.camera
		camera.position = framed.eye
		camera.target = framed.target
		camera.fov = framed.fov
		camera.near = framed.near
		camera.far = framed.far
		lightPortrait(view, framingOf(standing.subject), framed.angle)
		view.render()
		const key = standing.subject.key
		const flat = this.flat
		if (!flat) return this.put(key)
		if (flat.reading) return
		flat.reading = true
		const pixels = (flat.pixels ??= new ImageData(view.width, view.height))
		void view.read(pixels.data).then(
			() => {
				flat.reading = false
				if (this.stopped) return
				flat.context.putImageData(pixels, 0, 0)
				this.put(key)
			},
			() => (flat.reading = false)
		)
	}

	/** What is drawn is on the canvas: said once for each thing shown */
	private put(key: string): void {
		if (key === this.onCanvas || key !== this.standing?.subject.key) return
		this.onCanvas = key
		this.drawn?.(true)
	}

	/** Its one view, the canvas's size: made the first time it is asked to show something */
	private async viewFor(): Promise<SideView> {
		if (this.view) return this.view
		const width = Math.max(this.canvas.width, 8)
		const height = Math.max(this.canvas.height, 8)
		// see-through round the model: the box's own look behind it. Straight onto the canvas where it can take the card
		const direct = !this.flat && !!this.canvas.getContext('webgpu')
		if (!direct && !this.flat) {
			const context = this.canvas.getContext('2d')
			if (!context) throw new Error('A portrait’s canvas gives no context to draw on')
			this.flat = { context, reading: false }
		}
		const view = await this.renderer.view({ name: 'portrait', width, height, canvas: direct ? this.canvas : undefined, clear: [0, 0, 0, 0] })
		if (this.stopped) {
			view.dispose()
			throw new Error('the box was taken away')
		}
		return (this.view = view)
	}

	/** Takes the box away: its model, its view */
	stop(): void {
		if (this.stopped) return
		this.stopped = true
		this.leave()
		this.view?.dispose()
		this.view = undefined
		this.canvas.style.background = this.background
		this.gone()
	}
}

/**
 * Figures at rest: a subject's model as the scenery's loader reads its file, its pieces a batch each in the box's
 * view, scaled and turned as the subject says. No skeleton, no clips, no parts: the units' view gives those
 */
export function staticFigures(renderer: Renderer, models: SceneryModels): PortraitFigures {
	return {
		async stand(subject, view) {
			const model = subject.model
			if (!model) throw new Error(`The portrait "${subject.key}" has no model: a type's parts stand with the units' view`)
			const drawn = await models.load(model.src)
			const scale = (model.scale ?? 1) * (subject.framing.scale ?? 1)
			const turn = model.turn ?? 0
			const matrix = turnMatrix(turn)
			for (const k of [0, 2, 5, 8, 10]) matrix[k] *= scale
			const batches: Batch[] = drawn.pieces.map((piece) => renderer.batch(piece.geometry, piece.look.material(false), matrix, 1, { view, extra: WHOLE }))
			// its box as it stands: the file's, scaled and turned
			const c = Math.cos(turn)
			const s = Math.sin(turn)
			const min: Point = [Infinity, drawn.min[1] * scale, Infinity]
			const max: Point = [-Infinity, drawn.max[1] * scale, -Infinity]
			for (const x of [drawn.min[0], drawn.max[0]])
				for (const z of [drawn.min[2], drawn.max[2]]) {
					const tx = (x * c + z * s) * scale
					const tz = (z * c - x * s) * scale
					min[0] = Math.min(min[0], tx)
					max[0] = Math.max(max[0], tx)
					min[2] = Math.min(min[2], tz)
					max[2] = Math.max(max[2], tz)
				}
			return {
				bounds: () => ({ min, max }),
				dispose: () => {
					for (const batch of batches) batch.dispose()
				}
			}
		}
	}
}
