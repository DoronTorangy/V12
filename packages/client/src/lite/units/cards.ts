/**
 * Entities drawn at a picture's level (`draw: 'impostor'`, OE10: trees as entities far off, anything whose levels say
 * so): a card for each among its picture's, as the client's `PictureCards` draws them. The picture is the scenery's
 * own (`SceneryModels.impostor`: the model's file read as the scenery reads it, baked once from the views round it),
 * so a tree as an entity and a tree of the map's scenery far off look alike. Each card stands at its entity's middle
 * above its foot, as big as its model is drawn, facing the camera, showing the view the camera sees of it by the way
 * it faces (`placeCard`, `cardView`); one batch a picture. With shadows, a card of its own into the shadows alone,
 * flat to the sun. The cards face the camera again once it has turned by more than a little, and the sun's once it has.
 *
 * The entity stays the units' (`UnitsView`): its box in the pick index is kept as it was drawn, so the card is
 * picked as the entity it is.
 */
import type { Renderer } from '@v12-engine/render'
import { cardView, lookOf, placeCard } from '../scenery/place'
import { type DrawnImpostor, SceneryModels } from '../scenery/models'
import { Copies } from './copies'
import type { UnitAssets } from './models'

/** How far the camera or the sun turns before the cards face it again: the scenery's pictures' */
const TURNED = (3 * Math.PI) / 180

/** Where an entity's card stands: its foot, which way it faces (its model's own turn in it), how big its model is drawn */
export interface CardPlace {
	x: number
	y: number
	z: number
	yaw: number
	scale: number
}

interface Card {
	src: string
	place: CardPlace
	view: Copies
	viewHandle: number
	cast?: Copies
	castHandle?: number
}

export class EntityCards {
	private readonly models: SceneryModels
	/** The batches of each picture: the view's, and the shadow's */
	private readonly batches = new Map<string, { view: Copies; cast?: Copies }>()
	private readonly cards = new Map<number, Card>()
	private readonly asked = new Set<string>()
	private readonly seen = { yaw: Number.NaN, pitch: Number.NaN }
	private readonly sunSeen = [0, -1, 0]
	private sunKnown = false
	private readonly forward = [0, 0, 1]
	private readonly looking = { yaw: 0, pitch: 0 }
	/** How bright the pictures are lit (the scenery's `pictureLight`) */
	pictureLight = 1

	constructor(
		private readonly renderer: Renderer,
		assets: UnitAssets,
		private readonly options: { casts: boolean } = { casts: true }
	) {
		this.models = new SceneryModels(renderer, { modelUrl: (src) => assets.modelUrl(src), levelsOf: () => undefined })
	}

	/**
	 * Whether a model's picture is there to draw now: asked for otherwise (its file read, then baked), the entity
	 * drawn at the finer level till it is. False for good where it cannot be made
	 */
	ready(src: string): boolean {
		if (this.models.impostorNow(src)) return true
		if (!this.asked.has(src)) {
			this.asked.add(src)
			void this.models
				.load(src)
				.then((full) => this.models.impostor(full))
				.catch(() => undefined)
		}
		return false
	}

	/** An entity drawn as its model's picture there, or moved: its card (and its shadow's) where it stands now */
	show(id: number, src: string, place: CardPlace): void {
		const impostor = this.models.impostorNow(src)
		if (!impostor) return
		let card = this.cards.get(id)
		if (card && card.src !== src) {
			this.hide(id)
			card = undefined
		}
		if (!card) {
			const { view, cast } = this.batchesOf(src, impostor)
			card = { src, place: { ...place }, view, viewHandle: view.add(), cast, castHandle: cast?.add() }
			this.cards.set(id, card)
			this.write(card, impostor)
			return
		}
		const was = card.place
		if (was.x === place.x && was.y === place.y && was.z === place.z && was.yaw === place.yaw && was.scale === place.scale) return
		Object.assign(card.place, place)
		this.write(card, impostor)
	}

	/** An entity no longer drawn as a picture: its cards go */
	hide(id: number): void {
		const card = this.cards.get(id)
		if (!card) return
		card.view.remove(card.viewHandle)
		if (card.cast && card.castHandle !== undefined) card.cast.remove(card.castHandle)
		this.cards.delete(id)
	}

	/** Whether an entity is drawn as a card now */
	has(id: number): boolean {
		return this.cards.has(id)
	}

	/** Once a frame: the cards face the camera again where it turned, their shadows' the sun where it did; told to the renderer */
	frame(): void {
		const { camera, sun } = this.renderer
		const eye = camera.position
		for (let k = 0; k < 3; k++) this.forward[k] = camera.target[k] - eye[k]
		const look = lookOf(this.forward, this.looking)
		const uniforms = this.models.impostorUniforms
		if (uniforms.data[0] !== look.yaw || uniforms.data[1] !== this.pictureLight) {
			uniforms.data[0] = look.yaw
			uniforms.data[1] = this.pictureLight
			uniforms.write()
		}
		const turned =
			!(Math.abs(Math.atan2(Math.sin(look.yaw - this.seen.yaw), Math.cos(look.yaw - this.seen.yaw))) <= TURNED) || !(Math.abs(look.pitch - this.seen.pitch) <= TURNED)
		const way = sun.direction
		const sunTurned =
			!this.sunKnown ||
			way[0] * this.sunSeen[0] + way[1] * this.sunSeen[1] + way[2] * this.sunSeen[2] <
			Math.cos(TURNED) * Math.hypot(way[0], way[1], way[2]) * Math.hypot(this.sunSeen[0], this.sunSeen[1], this.sunSeen[2])
		if (turned) {
			this.seen.yaw = look.yaw
			this.seen.pitch = look.pitch
		}
		if (sunTurned) for (let k = 0; k < 3; k++) this.sunSeen[k] = way[k]
		this.sunKnown = true
		if (turned || sunTurned)
			for (const card of this.cards.values()) {
				const impostor = this.models.impostorNow(card.src)
				if (impostor) this.write(card, impostor, turned, sunTurned)
			}
		for (const { view, cast } of this.batches.values()) {
			view.flush()
			cast?.flush()
		}
	}

	get stats(): { cards: number; pictures: number } {
		return { cards: this.cards.size, pictures: this.batches.size }
	}

	dispose(): void {
		for (const { view, cast } of this.batches.values()) {
			view.dispose()
			cast?.dispose()
		}
		this.batches.clear()
		this.cards.clear()
		this.models.dispose()
	}

	private batchesOf(src: string, impostor: DrawnImpostor): { view: Copies; cast?: Copies } {
		let made = this.batches.get(src)
		if (!made) {
			const { renderer } = this
			made = {
				view: new Copies(renderer, impostor.card, impostor.material, 8, { seen: true, castsShadows: false, moving: false, velocity: false }),
				cast: this.options.casts ? new Copies(renderer, impostor.card, impostor.material, 8, { seen: false, castsShadows: true, moving: false, velocity: false }) : undefined
			}
			this.batches.set(src, made)
		}
		return made
	}

	private write(card: Card, impostor: DrawnImpostor, view = true, cast = true): void {
		const { place } = card
		const placed = { x: place.x, y: place.y, z: place.z, yaw: place.yaw, scale: [place.scale, place.scale, place.scale] }
		// (before the first frame, the camera as it is)
		const look = Number.isNaN(this.seen.yaw) ? lookOf(this.forward, this.looking) : this.seen
		const shown = cardView(look.pitch, place.yaw)
		const sides: [Copies, number, boolean][] = [[card.view, card.viewHandle, view]]
		if (card.cast && card.castHandle !== undefined) sides.push([card.cast, card.castHandle, cast])
		for (const [copies, handle, due] of sides) {
			if (!due) continue
			const at = copies.place(handle)
			placeCard(placed, 0, impostor.size, impostor.middle, look, copies === card.cast ? this.sunSeen : undefined, copies.matrices, at * 16)
			const floats = copies.floats
			copies.extra.fill(0, at * floats, (at + 1) * floats)
			copies.extra[at * floats] = copies.extra[at * floats + 1] = copies.extra[at * floats + 2] = copies.extra[at * floats + 3] = 1
			copies.extra[at * floats + 4] = shown
			copies.touched()
			copies.carriedChanged()
		}
	}
}
