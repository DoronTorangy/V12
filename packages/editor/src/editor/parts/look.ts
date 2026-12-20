import { type Vec2 } from '@v12-engine/engine'
import type { CameraPose } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import { VIEW_FACE_YAW, type ViewFace } from '#editor/editor/viewCube'

/** How close the view comes, but for a close look */
const CLOSEST = 12
/** Steeper than this, in radians, the view is straight down for a side: it eases back to the usual slant */
const STEEP = 1.4

/**
 * What the look part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type FramingHost = Pick<EditorClient, 'camera' | 'changed' | 'changes' | 'doc' | 'editorState' | 'keys' | 'map' | 'say' | 'selection' | 'tool'>

/**
 * Where the view looks: at what is selected, straight down, closely, through a camera of the map.
 *
 * A part of the editor, as it gives it (`editor.look`)
 *
 * @beta
 */
export class EditorFraming {
	/** The view as it was before looking closely at something (`closeLook`) */
	private beforeCloseLook?: CameraPose
	constructor(private readonly host: FramingHost) {}

	/** Frames what is selected, of every kind (each as far as it reaches; a path by every point of it); the whole map with nothing selected */
	frameSelection(): boolean {
		const { map, selection } = this.host
		const box = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity }
		const take = (at: Vec2, reach: number) => {
			box.minX = Math.min(box.minX, at.x - reach)
			box.maxX = Math.max(box.maxX, at.x + reach)
			box.minZ = Math.min(box.minZ, at.z - reach)
			box.maxZ = Math.max(box.maxZ, at.z + reach)
		}
		for (const collection of this.host.doc.collections.all()) {
			const ids = selection.ids(collection.id)
			if (!ids.size) continue
			for (const item of collection.list(map)) {
				if (!ids.has(item.id)) continue
				const reach = collection.reach?.(item) ?? 1
				for (const at of collection.placesOf?.(item) ?? [collection.placeOf(item)]) if (at) take(at, reach)
			}
		}
		const any = box.minX !== Infinity
		this.host.camera.frame(any ? box : { minX: 0, minZ: 0, maxX: map.width, maxZ: map.depth })
		return any
	}

	/** Keeps the view as it is on a number, to go back to (`goToView`): with the map, in the editor's own of it (`GameMap.editor`) */
	keepView(key: number): void {
		this.host.editorState.setView(key, this.host.camera.pose())
		this.host.say(`The view is kept on ${key}`)
	}

	/** Goes back to the view kept on a number. False when none is */
	goToView(key: number): boolean {
		const pose = this.host.editorState.view(key)
		if (pose) this.host.camera.setPose(pose)
		return !!pose
	}

	/** The numbers views are kept on, with the map, in order (View › Views kept on keys) */
	keptViews(): number[] {
		return this.host.editorState.viewKeys()
	}

	/** Forgets the view kept on a number, or every one kept with the map */
	forgetViews(key?: number): void {
		if (!this.host.editorState.viewKeys().length) return
		this.host.editorState.forgetView(key)
		this.host.say(key === undefined ? 'The views kept on keys are forgotten' : `The view kept on ${key} is forgotten`)
	}

	/** Looks straight down at the map, or back at the usual slant */
	topView(on = true): void {
		this.host.camera.topDown(on)
	}

	/**
	 * Looks from a face of the view cube: from above, or from a side of the map (turned to it, at the slant it has, or
	 * the usual one when it was straight down)
	 */
	lookFrom(face: ViewFace): void {
		if (face === 'top') return this.topView()
		const { camera } = this.host
		const pose = camera.pose()
		camera.setPose({ ...pose, yaw: VIEW_FACE_YAW[face] })
		// from straight down, a side is seen at the usual slant
		if (pose.pitch > STEEP) camera.topDown(false)
	}

	/**
	 * Draws the view without perspective, looking straight down (campaign plan EQ14: an orthographic top view, Numpad 5),
	 * or (`false`) with it again, as steep as it was left. Turned the other way when nothing is said
	 */
	orthoView(on = !this.host.camera.ortho): void {
		this.host.camera.ortho = on
		if (on) this.host.camera.topDown()
		this.host.changes.mark('view')
		this.host.say(on ? 'The view without perspective, from above (Numpad 5 again for perspective)' : 'The view with perspective')
	}

	/** Whether the view is drawn without perspective (`orthoView`) */
	isOrtho(): boolean {
		return this.host.camera.ortho
	}

	/** Back to the view the editor starts with: as steep, as far, not turned. It still looks where it looks */
	resetView(): void {
		this.host.camera.resetView()
	}

	/**
	 * Looks closely at what is in the middle of the view, from near and low, or goes back to the view before. The view
	 * comes closer than the game lets it while it does
	 */
	closeLook(): void {
		const before = this.beforeCloseLook
		if (before) {
			this.beforeCloseLook = undefined
			this.host.camera.setLimits({ min: CLOSEST })
			this.host.camera.setPose(before)
			return
		}
		this.beforeCloseLook = this.host.camera.pose()
		this.host.camera.setLimits({ min: 2 })
		this.host.camera.setPose({ ...this.beforeCloseLook, distance: 7, pitch: 0.38 })
		this.host.say(`Looking closely: ${this.host.keys.key('close-look') || 'the same again'} goes back, the wheel comes closer`)
	}

	/** Saves where the editor's camera is as a view of the map, under a name (`MapCamera`) */
	saveView(): void {
		const camera = this.host.doc.markers.addCamera(this.host.camera.pose())
		if (camera) {
			this.host.changed()
			this.host.say(`Saved the view ${camera.name}`)
		}
	}

	/** Looks through a view of the map saved under a name */
	lookThrough(id: number): void {
		const camera = this.host.doc.markers.camera(id)
		if (camera) this.host.camera.setPose({ x: camera.x, z: camera.z, distance: camera.distance, yaw: camera.yaw, pitch: camera.pitch })
	}

	/** Moves the view to a point */
	focusOn(point: Vec2): void {
		this.host.camera.lookAt(point)
	}
}
