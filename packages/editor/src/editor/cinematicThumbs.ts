import { THUMB_HEIGHT, THUMB_WIDTH } from './stageValues'
import type { EditorLiteStage } from '#editor/lite/parts'
import { createSignal } from 'solid-js'
import type { CameraShot } from '@v12-engine/client'
import type { CinematicModelHost } from './cinematicModel'

/*
 * Pictures of the camera's shots, small, for the timeline: what a camera key or clip sees, drawn from a camera of their
 * own off the screen (the stage's `shot`: the view is left where it is), one at a time as the editor is idle, kept by the pose they are of
 */

/** The RTS view's lens, in radians, where a shot says none */
const REST_FOV = (34 * Math.PI) / 180
/** How many pictures are kept: the least used go first */
const KEPT = 120

/**
 * Pictures of poses of the camera, made as they are asked for: `of(pose)` gives the picture (a data URL) once it is
 * made, nothing until then, and is asked again as it is
 *
 * @internal
 */
export function createCameraThumbs(editor: Pick<CinematicModelHost, 'doc' | 'map'> & { stage: Pick<EditorLiteStage, 'shot'> }) {
	const kept = new Map<string, string>()
	const asked: { key: string; pose: CameraShot }[] = []
	const [made, setMade] = createSignal(0)
	let busy = false
	let gone = false

	/** Where a shot looks, when it looks elsewhere than where it stands by: a point, or a unit placed on the map by its name */
	const lookOf = (pose: CameraShot): { x: number; z: number; y?: number } | undefined => {
		const look = pose.lookAt
		if (!look) return undefined
		if ('unit' in look) {
			const placed = editor.map.objects.find((object) => object.name === look.unit)
			return placed && { x: placed.x, z: placed.z, y: 1 }
		}
		return look
	}
	const keyOf = (pose: CameraShot) => {
		const look = lookOf(pose)
		return [
			pose.x,
			pose.z,
			pose.distance,
			pose.yaw,
			pose.pitch,
			pose.fov ?? '',
			pose.roll ?? '',
			pose.height ?? '',
			look ? `${look.x},${look.z},${look.y ?? 0}` : ''
		]
			.map((value) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value))
			.join('|')
	}

	type Stood = { position: [number, number, number]; target: [number, number, number]; fov: number; roll: number }
	/** Where the picture's camera stands and looks at the pose, as the RTS camera would be (its `apply`) */
	const place = (pose: CameraShot): Stood => {
		const { terrain } = editor.doc
		const horizontal = Math.cos(pose.pitch) * pose.distance
		const pivot: [number, number, number] = [pose.x, terrain.heightAt(pose.x, pose.z) + (pose.height ?? 0), pose.z]
		const look = lookOf(pose)
		return {
			position: [pivot[0] - Math.sin(pose.yaw) * horizontal, pivot[1] + Math.sin(pose.pitch) * pose.distance, pivot[2] - Math.cos(pose.yaw) * horizontal],
			target: look ? [look.x, terrain.heightAt(look.x, look.z) + (look.y ?? 0), look.z] : pivot,
			fov: pose.fov === undefined ? REST_FOV : (pose.fov * Math.PI) / 180,
			roll: pose.roll ?? 0
		}
	}

	const next = () => {
		if (busy || gone || !asked.length) return
		const { key, pose } = asked.shift()!
		if (kept.has(key)) return next()
		const taken = (data: string) => {
			if (gone) return
			kept.set(key, data)
			// the least used first out
			while (kept.size > KEPT) kept.delete(kept.keys().next().value!)
			setMade((n) => n + 1)
		}
		const then = () => {
			busy = false
			// the next as the editor is idle: a scrub is not slowed by them
			const idle = (globalThis as { requestIdleCallback?: (run: () => void) => void }).requestIdleCallback
			if (idle) idle(next)
			else setTimeout(next, 16)
		}
		busy = true
		editor.stage.shot(place(pose), THUMB_WIDTH, THUMB_HEIGHT).then(taken).catch(() => {}).finally(then)
	}

	return {
		/** The picture of a pose, once it is made: asked for, and the one asking told again as it is */
		of(pose: CameraShot): string | undefined {
			made()
			const key = keyOf(pose)
			const have = kept.get(key)
			if (have) {
				kept.delete(key)
				kept.set(key, have)
				return have
			}
			if (!asked.some((each) => each.key === key)) asked.push({ key, pose })
			queueMicrotask(next)
			return undefined
		},
		/** Every picture forgotten: the map changed under them */
		forget() {
			kept.clear()
			asked.length = 0
			setMade((n) => n + 1)
		},
		dispose() {
			gone = true
			asked.length = 0
		}
	}
}

export { THUMB_HEIGHT, THUMB_WIDTH } from './stageValues'
