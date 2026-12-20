/**
 * The camera's paths of a cinematic drawn in the editor's view (`EditorLiteStage.cameraPaths`), as lines of a stream
 * that shows through the ground, in the look of `CameraPathLook` (`cinematicPathMeshes.ts`). The line the camera's point
 * takes on the ground, its keys as beads on it (the picked ones white and bigger), a bezier's handles as smaller beads
 * on arms from their key. The shapes are worked out apart from any renderer (`cinematicPaths.ts`); this says them
 * again each frame while it is there. A bead is a stub of a line as thick as it is long.
 */
import type { CameraPathLook } from '#editor/editor/cinematicPathMeshes'
import type { CameraPathShape } from '#editor/editor/cinematicPaths'
import type { Renderer } from './client'
import { LineStream } from './lineStream'

/** How far above the ground the path is drawn, so the ground does not hide it on a slope (the meshes' own) */
const LIFT = 0.35
/** How thick the path's line, a key's bead, a picked key's and a handle's are, in pixels */
const LINE = 3
const KEY = 13
const PICKED = 18
const HANDLE = 9
const ARM = [1, 0.78, 0.3]
const WHITE = [1, 1, 1]
const HANDLE_COLOUR = [1, 0.85, 0.45]

/** A colour written as CSS (`#4a90d9`) as three numbers from 0 to 1: the camera lane's blue where it is not one */
export function colourOf(css: string): [number, number, number] {
	const digits = /^#([0-9a-f]{6})$/i.exec(css)?.[1]
	if (!digits) return [0.31, 0.56, 0.84]
	return [parseInt(digits.slice(0, 2), 16) / 255, parseInt(digits.slice(2, 4), 16) / 255, parseInt(digits.slice(4, 6), 16) / 255]
}

export class LiteCameraPaths {
	private readonly lines: LineStream
	private paths: readonly CameraPathShape[] = []
	private look?: CameraPathLook
	private readonly stop: () => void

	/** @param onFrame what runs something before each frame of the editor's, and gives back what stops it */
	constructor(
		renderer: Renderer,
		private readonly canvas: HTMLCanvasElement,
		onFrame: (run: () => void) => () => void
	) {
		this.lines = new LineStream(renderer, { name: 'editor camera paths', capacity: 2048, onTop: true, order: 93 })
		this.stop = onFrame(() => this.frame())
	}

	/** The paths as they are now, and how they are drawn */
	update(paths: readonly CameraPathShape[], look: CameraPathLook): void {
		this.paths = paths
		this.look = look
	}

	private frame(): void {
		const { lines, look } = this
		lines.clear()
		if (look) {
			const colour = colourOf(look.color)
			const y = (x: number, z: number) => look.heightAt(x, z) + LIFT
			const bead = (x: number, z: number, size: number, of: readonly number[]) => lines.line(x, y(x, z) - 0.05, z, x, y(x, z) + 0.05, z, size, of)
			for (const path of this.paths) {
				for (let i = 0; i + 1 < path.line.length; i++) {
					const [a, b] = [path.line[i], path.line[i + 1]]
					lines.line(a.x, y(a.x, a.z), a.z, b.x, y(b.x, b.z), b.z, LINE, colour, 0.9)
				}
				for (const key of path.keys) {
					for (const side of ['in', 'out'] as const) {
						const point = key[side]
						if (!point) continue
						lines.line(key.point.x, y(key.point.x, key.point.z), key.point.z, point.x, y(point.x, point.z), point.z, 1.5, ARM, 0.8)
						bead(point.x, point.z, HANDLE, HANDLE_COLOUR)
					}
					const picked = look.selected(key.ref)
					bead(key.point.x, key.point.z, picked ? PICKED : KEY, picked ? WHITE : colour)
				}
			}
		}
		lines.flush(this.canvas.clientWidth || 1, this.canvas.clientHeight || 1)
	}

	dispose(): void {
		this.stop()
		this.lines.dispose()
	}
}
