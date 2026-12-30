/**
 * A menu's stage: a small map played as a scene with nobody's hands on it, the menu's things standing in it. Three come to
 * it, each when it is ready, and it lives once all are there:
 *
 * - the **kit** of the game's own renderers (`LiteRenderKit`): what its things are drawn with, and what tells them of the pointer;
 * - the **cut** of the scene's cinematic, which never ends: what puts its figures down, and plays its sounds;
 * - the **client** of the game played: its camera, its settings, the bones of what stands in it.
 *
 * A place (`places/*.ts`) says what stands on its stage (`build`) and how the camera looks at it. The menu's page (`page.ts`)
 * says what each thing that can be pressed does: its controls. A thing knows its control by its id, and asks the stage to
 * run it (`run`); the page's own list of plain buttons, for the keys and the screen readers, lights a thing (`focus`) and
 * presses it (`press`) through the stage the same way
 */
import type { Cut, GameClient, LiteFeatureRenderer, LiteRenderKit } from '@v12-engine/client'
import type { GameMap } from '@v12-engine/engine'
import { StageCamera } from './camera'
import type { Point } from './motion'

/** What the stage is made of, once all three have come */
export interface Parts {
	kit: LiteRenderKit
	cut: Cut
	client: GameClient
}

/** Something on the stage that moves by itself */
export interface Thing {
	frame?(dt: number): void
	dispose?(): void
}

/** A thing that can be pressed: what the page's buttons reach by its control's id */
export interface Pressable extends Thing {
	readonly id: string
	/** The keys' focus on it, or off it */
	focus(on: boolean): void
	/** Pressed from the keys: it plays its press, and runs its control */
	press(): void
	/** Where it is in the world: its middle */
	middle(): Point
}

/** A control of the menu: what a thing that can be pressed does, and what it says to who cannot see it */
export interface Control {
	id: string
	label: string
	run(): void
	/** Not to be pressed now: a mission still locked */
	disabled?: () => boolean
	/** For one that holds a value: what it is now, in words (a volume: `70%`) */
	value?: () => string
	/** For one that holds a value: one step down or up from the keys */
	step?: (by: -1 | 1) => void
}

/** What the page gives the stage while its menu shows */
export interface Page {
	controls: readonly Control[]
	/** What the place's things read of the menu's state: the campaign, the settings */
	model?: unknown
}

/** A place: the stage of one menu screen */
export interface Place {
	id: string
	/** Somebody shows there how they fight: the game's own sounds are heard on it, not only the menus' */
	fights?: boolean
	/** What stands on it: asked once, as the stage first lives */
	build(stage: Stage, parts: Parts): Promise<void> | void
	/** The menu's page shows on it (again): the camera comes to where it stands */
	arrive?(stage: Stage): void
}

export class Stage {
	parts: Parts | undefined
	/** Whether everything of the place stands: what the page waits for before the picture comes alive */
	alive = false
	/** Seconds it has lived */
	time = 0
	readonly camera = new StageCamera(this)
	/** The pointer over the picture: shares of its width and height from its middle (-1 to 1), and when it last moved */
	readonly pointer = { x: 0, y: 0, moved: -100, inside: false }
	/** The thing the pointer is over, or the keys are on: what a figure may look at */
	interest: Pressable | undefined
	/** What says this frame that it is that thing: taken as the frame ends */
	noticed: Pressable | undefined
	private readonly things: Thing[] = []
	private page: Page | undefined
	/** What the page is going to be, as far as is known, while the world is put up ahead of it (`expect`) */
	private ahead: Page | undefined
	private readonly hearing = new Set<() => void>()
	private kit: LiteRenderKit | undefined
	private cut: Cut | undefined
	private client: GameClient | undefined
	private building = false
	private undo: (() => void)[] = []

	constructor(
		readonly place: Place,
		/** The map it is on: its named points are where the place's things stand */
		private readonly map: () => GameMap
	) {}

	/** The scenery of the map it is on: where each thing stands */
	get scenery(): GameMap['doodads'] {
		return this.map().doodads
	}

	/** A point of the map by its name (`scripts/maps/menu-*.ts`) */
	spot(name: string): { x: number; z: number } {
		const point = this.map().points.find((each) => each.name === name)
		if (!point) throw new Error(`The map of "${this.place.id}" has no point "${name}"`)
		return { x: point.x, z: point.z }
	}

	// ---- what comes to it

	/** The game's own renderer of this stage: made by the client as the world stands */
	readonly renderer = (kit: LiteRenderKit): LiteFeatureRenderer => {
		this.kit = kit
		const moved = (event: PointerEvent) => {
			const box = kit.root.getBoundingClientRect()
			this.pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1
			this.pointer.y = ((event.clientY - box.top) / box.height) * 2 - 1
			this.pointer.moved = this.time
			this.pointer.inside = true
		}
		const left = () => (this.pointer.inside = false)
		kit.root.addEventListener('pointermove', moved)
		kit.root.addEventListener('pointerleave', left)
		this.undo.push(
			() => kit.root.removeEventListener('pointermove', moved),
			() => kit.root.removeEventListener('pointerleave', left)
		)
		this.gather()
		return { frame: (_alpha, dt) => this.frame(dt), dispose: () => this.down() }
	}

	/** The scene's cinematic: it holds the cut for as long as the scene is there */
	readonly cinematic = async (cut: Cut): Promise<void> => {
		this.cut = cut
		// the world goes on under a cinematic that holds it: wind, water, what lives there
		void cut.speed.run(1, 24 * 3600).catch(() => {})
		this.gather()
		await new Promise<void>(() => {})
	}

	/** The client of the game played, as the page hears of it */
	setClient(client: GameClient): void {
		this.client = client
		this.gather()
	}

	private gather(): void {
		const { kit, cut, client } = this
		if (!kit || !cut || !client || this.parts || this.building) return
		this.building = true
		const parts = { kit, cut, client }
		client.camera.held = true
		void Promise.resolve(this.place.build(this, parts))
			.then(() => {
				// (its world was taken away while it was put up: what was built went with the kit, and it is not this stage's any more)
				if (this.kit !== kit) return
				this.parts = parts
				this.alive = true
				if (this.page) this.place.arrive?.(this)
				for (const hear of this.hearing) hear()
			})
			.catch((error: unknown) => {
				if (this.kit === kit) console.error(`The menu's place "${this.place.id}" could not be put up`, error)
			})
	}

	/** Taken down with the world: what was built on it is the kit's and the cut's, and goes with them */
	private down(): void {
		for (const thing of this.things.splice(0)) thing.dispose?.()
		for (const undo of this.undo.splice(0)) undo()
		this.parts = this.kit = this.cut = this.client = undefined
		this.alive = this.building = false
		this.interest = undefined
	}

	// ---- what stands on it

	/** Takes one thing off the stage again, and what it holds with it: somebody who leaves while the place stays */
	remove(thing: Thing): void {
		const at = this.things.indexOf(thing)
		if (at < 0) return
		this.things.splice(at, 1)
		thing.dispose?.()
	}

	add<T extends Thing>(thing: T): T {
		this.things.push(thing)
		return thing
	}

	private frame(dt: number): void {
		if (!this.parts) return
		const step = Math.min(dt, 0.1)
		this.time += step
		this.noticed = undefined
		for (const thing of this.things) thing.frame?.(step)
		this.interest = this.noticed
		this.camera.frame(step)
	}

	/** Whether the player asked for less motion: things then are where they go at once, the camera stands */
	get still(): boolean {
		if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return true
		const root = this.kit?.root
		return !!root && getComputedStyle(root).getPropertyValue('--vg-motion').trim() === '0'
	}

	/** A sound of the menu's, heard as it is wherever the camera stands */
	sound(name: string, volume = 1): void {
		this.cut?.audio.sound(name, { volume })
	}

	/** How many times as wide as it is high the picture is */
	get wide(): number {
		const root = this.kit?.root
		return root?.clientHeight ? root.clientWidth / root.clientHeight : 16 / 9
	}

	/** The ground's height at a place */
	ground(x: number, z: number): number {
		return this.kit?.terrain.heightAt(x, z) ?? 0
	}

	// ---- the page

	/** The page's menu shows: its controls are what the things do. What it gives back takes them away again */
	open(page: Page): () => void {
		this.page = page
		if (this.alive) this.place.arrive?.(this)
		return () => {
			if (this.page === page) this.page = undefined
		}
	}

	/**
	 * Says what the page will be before there is one: a world put up ahead of its menu (`prepareWorld`) is built from this,
	 * and the page itself takes its place as it opens
	 */
	expect(page: Page | undefined): void {
		this.ahead = page
	}

	/** What the page gave of its menu's state */
	model<T>(): T | undefined {
		return (this.page ?? this.ahead)?.model as T | undefined
	}

	control(id: string): Control | undefined {
		return (this.page ?? this.ahead)?.controls.find((each) => each.id === id)
	}

	/** Whether a thing can be pressed now: its control there, and not disabled */
	can(id: string): boolean {
		const control = this.control(id)
		return !!control && !control.disabled?.()
	}

	/** Runs a thing's control */
	run(id: string): void {
		if (this.can(id)) this.control(id)!.run()
	}

	private pressables(): Pressable[] {
		return this.things.filter((thing): thing is Pressable => 'press' in thing && 'id' in thing)
	}

	/** The keys' focus on a control's thing (nothing: on none) */
	focus(id: string | undefined): void {
		for (const thing of this.pressables()) thing.focus(thing.id === id)
	}

	/** A control pressed from the keys: its thing plays its press and runs it; with no thing of it, run as it is */
	press(id: string): void {
		const thing = this.pressables().find((each) => each.id === id)
		if (thing) thing.press()
		else this.run(id)
	}

	/** Hears when the stage first lives; what it gives back stops it */
	onAlive(hear: () => void): () => void {
		if (this.alive) hear()
		else this.hearing.add(hear)
		return () => void this.hearing.delete(hear)
	}

	/** Every thing that can be pressed, with where it is on the picture: several may share a control (a way back on each of three posts) */
	wheres(): { id: string; x: number; y: number }[] {
		const kit = this.kit
		if (!kit) return []
		return this.pressables().flatMap((thing) => {
			const at = thing.middle()
			const on = kit.view.project(at.x, at.y, at.z)
			return on ? [{ id: thing.id, x: on.x, y: on.y }] : []
		})
	}

	/** Where a control's thing is on the picture, in CSS pixels: for who tries the menus with a real pointer */
	where(id: string): { x: number; y: number } | null {
		const thing = this.pressables().find((each) => each.id === id)
		const at = thing?.middle()
		return at && this.kit ? this.kit.view.project(at.x, at.y, at.z) : null
	}
}
