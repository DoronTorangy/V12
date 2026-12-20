/**
 * The map editor's stage: what the editor draws with (`@v12-engine/render`). `EditorApp` makes one on its canvas
 * (`createEditorStage`); `EditorClient` takes its parts from it (`parts.ts`). The client's views come by the entries
 * that load none of the client on the page (`@v12-engine/client/common`, `/lite-views`).
 */
import { clientLog, SHADOW_MAPS } from '@v12-engine/client/common'
import type { EditorDrawing } from '#editor/editor/parts/drawing'
import { LiteCameraPaths } from './cameraPaths'
import { LitePanelLineStream } from './panelLines'
import { createRenderer, createScreenStages, LiteScreenPass, LiteTransitionPass, modelPicture, refusedScreenProcess, ViewTimers, ModelPreviews, notYet as saidOnce, notYetPart, type Renderer, type SideView } from './client'
import { createEngineFace } from './engineFace'
import { asGizmo, LiteSelectionGizmo } from './gizmo'
import { asDrawing, LiteEditorDrawing } from './LiteEditorDrawing'
import type { EditorLiteStage, EditorStageOptions } from './parts'
import { createLiteModelStage } from './modelStage'
import { LitePerf } from './perf'
import { asPicking, LiteEditorPicking } from './picking'
import { LiteViewports, writeNotice } from './viewports'

export type { EditorLiteStage, EditorStageOptions, ViewCapture, ViewCaptureOptions } from './parts'

/** Pixels read back (four bytes each, the top row first) as a picture's data URL */
async function dataUrl(pixels: Uint8ClampedArray, width: number, height: number, type: string): Promise<string> {
	const picture = new OffscreenCanvas(width, height)
	picture.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
	const blob = await picture.convertToBlob({ type, quality: 0.9 })
	return new Promise<string>((resolve, refuse) => {
		const reader = new FileReader()
		reader.onload = () => resolve(reader.result as string)
		reader.onerror = () => refuse(reader.error)
		reader.readAsDataURL(blob)
	})
}

/**
 * Milliseconds a renderer is waited for at most: a page whose browser never answers for its graphics card says so. A
 * page drawn in software (SwiftShader: the browser specs, the install test) sets `globalThis.v12RendererWait` higher
 * before the game loads: a renderer's setup there takes more than 8 s, a second one beside the first more than 30 s
 */
const rendererWait = (): number => (globalThis as { v12RendererWait?: number }).v12RendererWait ?? 8_000

/**
 * The editor's stage, made on `options.canvas`: thrown where the browser has no WebGPU or
 * the graphics card does not answer
 *
 * @beta
 */
export async function createEditorStage(options: EditorStageOptions): Promise<EditorLiteStage> {
	if (!('gpu' in navigator)) throw new Error('This browser has no WebGPU, which the editor is drawn with')
	const { canvas } = options
	const renderer: Renderer = await Promise.race([
		// (the map's size is not known yet, and changes as maps are opened: `mapTextures.ts`)
		createRenderer(canvas, { shadowMapSize: options.shadowMapSize ?? SHADOW_MAPS.high.size }),
		new Promise<never>((_, refuse) => setTimeout(() => refuse(new Error('The graphics card did not answer (WebGPU)')), rendererWait()))
	])
	const { face, engine } = createEngineFace(renderer, canvas)
	// a frame of the editor that throws is said and the loop goes on: the editor is not lost to one bad frame
	const offError = renderer.onError((error) => clientLog.error('editor', 'a frame of the editor threw', { error: String((error as Error)?.stack ?? error) }))
	const missing: string[] = []
	let drawing: LiteEditorDrawing | undefined
	let say: ((text: string) => void) | undefined
	let shots: Promise<SideView> | undefined
	const notYet = (what: string) => {
		if (missing.includes(what)) return
		missing.push(what)
		saidOnce(undefined, what)
		say?.(`${what}: not on the lite path yet`)
	}
	const world = () => {
		if (!drawing) throw new Error('The editor draws nothing yet')
		return drawing.lite
	}
	const stage: EditorLiteStage = {
		engine,
		drawing(host): EditorDrawing {
			say = (text) => host.say(text)
			drawing = new LiteEditorDrawing(host, { renderer, notYet, noStage: (stageCanvas, what) => stage.noStage(stageCanvas, what) })
			return asDrawing(drawing)
		},
		picking: (host) => asPicking(new LiteEditorPicking(host, world)),
		gizmo: (host) => asGizmo(new LiteSelectionGizmo(host, renderer, canvas, world)),
		perf: () => new LitePerf(renderer, face) as never,
		viewports: (editor) => new LiteViewports(editor, renderer, world, notYet) as never,
		pictures: (editor) => {
			const previews = new ModelPreviews(renderer, undefined, { modelUrl: (src) => editor.assets.modelUrl(src), levelsOf: (src) => editor.assets.levelsOf(src) })
			return (model) => modelPicture(previews, model as never)
		},
		async capture(options = {}) {
			// (1, 2 or 4 times the canvas, as the renderer captures)
			const scale = (options.scale ?? 1) >= 3 ? 4 : (options.scale ?? 1) >= 1.5 ? 2 : 1
			const taken = await renderer.capture({ scale })
			return { data: await dataUrl(taken.pixels, taken.width, taken.height, options.type ?? 'image/png'), width: taken.width, height: taken.height }
		},
		noStage(stageCanvas, what) {
			notYet(what)
			const { clientWidth, clientHeight } = stageCanvas
			if (clientWidth && clientHeight) Object.assign(stageCanvas, { width: clientWidth, height: clientHeight })
			writeNotice(stageCanvas, what)
			return true
		},
		async modelStage(stageCanvas, assets, stageOptions) {
			const loop = { run: (frame: () => void) => face.runRenderLoop(frame), stop: (frame: () => void) => face.stopRenderLoop(frame), delta: () => face.getDeltaTime() }
			return (await createLiteModelStage({ renderer, loop, notYet }, stageCanvas, assets, stageOptions))
		},
		cinematicPasses(_timers, heightAt, process) {
			// (the screen's fades and frame ease on timers of its own, moved on with the renderer's frames)
			const timers = new ViewTimers()
			const offTimers = renderer.onFrame((deltaMs) => timers.update(Math.min(deltaMs / 1000, 0.1)))
			const stages = (renderer.post.settings.screen ??= createScreenStages())
			const size = () => ({ width: canvas.width, height: canvas.height, clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight })
			const screen = new LiteScreenPass({ stages, size, picture: (source) => renderer.picture(source) }, timers)
			const disposeScreen = screen.dispose.bind(screen)
			screen.dispose = () => {
				offTimers()
				timers.clear()
				disposeScreen()
			}
			if (process) notYet(refusedScreenProcess())
			const projected = { x: 0, y: 0 }
			const transitions = new LiteTransitionPass(
				{
					stages,
					settings: () => renderer.post.settings,
					view: (viewOptions) => renderer.view(viewOptions),
					planes: () => ({ near: renderer.camera.near, far: renderer.camera.far }),
					size,
					project: (x, y, z) => {
						const width = canvas.clientWidth
						const height = canvas.clientHeight
						if (!width || !height || !world().maths.projectTo(x, y, z, projected)) return undefined
						return { x: projected.x / width, y: projected.y / height }
					}
				},
				heightAt
			)
			return { screen: screen as never, transitions: transitions as never }
		},
		cameraPaths: (onFrame) => new LiteCameraPaths(renderer, canvas, onFrame),
		panelLines: (name, onTop, onFrame) => new LitePanelLineStream(renderer, canvas, onFrame, { name, onTop }),
		async shot(camera, width, height) {
			// one view for every shot, drawn when asked and read back
			shots ??= renderer.view({ name: 'editor shots', shows: 'world', width, height })
			const view = await shots
			if (view.width !== width || view.height !== height) await view.resize(width, height)
			Object.assign(view.camera, { position: camera.position, target: camera.target, fov: camera.fov, roll: camera.roll })
			view.render()
			return dataUrl(await view.read(), width, height, 'image/jpeg')
		},
		part<T>(what: string, known: object = {}): T {
			notYet(what)
			return notYetPart<object>(undefined, what, known) as T
		},
		notYet,
		missing,
		dispose() {
			offError()
			face.dispose()
			renderer.dispose()
		}
	}
	return stage
}
