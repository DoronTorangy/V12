import { viewCaptureSize } from '#editor/editor/clientValues'
import type { ViewCapture, ViewCaptureOptions } from '#editor/lite/parts'
import type { EditorClient } from '#editor/editor/EditorClient'
import { byKind } from '#editor/editor/parts/selection'
import type { ViewOverlay } from '#editor/editor/viewOverlays'

/**
 * What the view's picture part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type ViewPictureHost = Pick<
	EditorClient,
	'drawing' | 'edit' | 'engine' | 'stage' | 'idle' | 'map' | 'mapFiles' | 'overlays' | 'say' | 'scene' | 'selection' | 'toggleOverlay'
>

/**
 * A picture of the view taken (`EditorViewPicture.take`), kept among the map's files where it was saved
 *
 * @beta
 */
export interface ViewPicture extends ViewCapture {
	/** Where it is among the map's files (`images/<name>.png`), once saved */
	path?: string
}

/** How wide a map's preview made of a picture of the view is, in pixels: lists of maps and loading screens show it */
const PREVIEW_WIDTH = 384

/** A picture's name in the map's files: letters, numbers and dashes */
const PICTURE_NAME = /^[a-z0-9][a-z0-9_-]*$/i

/** The bytes of a data URL */
function bytesOf(data: string): Uint8Array {
	const binary = atob(data.slice(data.indexOf(',') + 1))
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
	return bytes
}

/** The next frames drawn, or a moment where nothing is drawn (the editor left alone with drawing stopped) */
function framesDrawn(host: ViewPictureHost, count: number): Promise<void> {
	return new Promise((done) => {
		let left = count
		const timer = setTimeout(finish, 500)
		const seen = host.scene.onAfterRenderObservable.add(() => --left <= 0 && finish())
		function finish() {
			clearTimeout(timer)
			host.scene.onAfterRenderObservable.remove(seen)
			done()
		}
		host.idle?.wake()
	})
}

/**
 * Pictures of the view (campaign plan EQ13): what the camera looks at now, at 1×, 2× or 4× its pixels, with nothing
 * of the editor's in it (the overlays, the selection's rings, the flags at the starts; the gizmo is never in it),
 * saved among the map's files (`images/<name>.png`) for a loading screen or a page of the game, and made the map's
 * preview (`GameMap.preview`: what lists of maps and a campaign's loading screen show). What View › A picture of the
 * view does, in code
 *
 * A part of the editor, as it gives it (`editor.viewPicture`)
 *
 * @beta
 */
export class EditorViewPicture {
	/** @internal */
	constructor(private readonly host: ViewPictureHost) {}

	/** How big a picture at a scale is: the view's own pixels times it, no wider or taller than the GPU draws into */
	sizeAt(scale = 1): { width: number; height: number } {
		return viewCaptureSize(this.host.engine, scale)
	}

	/** A picture of the view as it is now, at a scale, with nothing of the editor's in it: not saved */
	async take(options: ViewCaptureOptions = {}): Promise<ViewPicture> {
		const { host } = this
		// the picture is the stage's: the view drawn once more and read back
		// nothing of the editor's for the frame: the overlays, the selection (its rings, its outlines), the flags
		const overlays: ViewOverlay[] = [...host.overlays]
		const selected = host.selection.targets()
		for (const overlay of overlays) host.overlays.delete(overlay)
		host.drawing.layOverlay()
		if (selected.length) host.selection.clear()
		host.drawing.showEditorMarks(false)
		try {
			await framesDrawn(host, 2)
			return await host.stage.capture(options)
		} finally {
			host.drawing.showEditorMarks(true)
			for (const overlay of overlays) host.overlays.add(overlay)
			host.drawing.layOverlay()
			if (selected.length) host.selection.replace(byKind(selected))
		}
	}

	/**
	 * A picture of the view taken and kept among the map's files as `images/<name>.png` (`.jpg` for a JPEG): a change of
	 * the map until it is saved (Ctrl+S), as its other files. Gives back the picture, with its path
	 */
	async save(name: string, options: ViewCaptureOptions = {}): Promise<ViewPicture> {
		if (!PICTURE_NAME.test(name)) throw new Error(`"${name}" is no name for a picture: letters, numbers and dashes`)
		const picture = await this.take(options)
		const path = `images/${name}.${options.type === 'image/jpeg' ? 'jpg' : 'png'}`
		this.host.mapFiles.addToPack(path, bytesOf(picture.data))
		this.host.say(`A picture of the view, ${picture.width} × ${picture.height}, in the map's files as ${path}`)
		return { ...picture, path }
	}

	/**
	 * Makes a picture the map's preview (`GameMap.preview`), a JPEG 384 pixels wide: what lists of maps and a campaign's
	 * loading screen show. One step of the history
	 */
	async usePreview(picture: Pick<ViewPicture, 'data'>): Promise<string> {
		const image = new Image()
		image.src = picture.data
		await image.decode()
		const canvas = document.createElement('canvas')
		canvas.width = Math.min(PREVIEW_WIDTH, image.naturalWidth)
		canvas.height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * canvas.width))
		canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
		const preview = canvas.toDataURL('image/jpeg', 0.85)
		this.host.edit((editor) => editor.info.setMapInfo({ preview }))
		this.host.say('The picture is the map’s preview')
		return preview
	}
}
