/**
 * A picture of the view (EQ13): at the view's pixels times 1, 2 or 4, no bigger than the GPU draws into; nothing of the
 * editor's in it (the overlays, the selection, the flags), all of it back after, a failed picture too; kept among the
 * map's files as `images/<name>.png` or `.jpg`
 */
import { describe, expect, it } from 'vitest'

import { EditorViewPicture } from '#editor/editor/parts/viewPicture'

const shots: { size: unknown; type: string; hidden: unknown }[] = []
let failing = false
/** What the editor showed as the picture was taken, read by the stand-in of the stage's capture */
let showing: () => unknown = () => undefined

function hostOf(width = 800, height = 450, most = 4096) {
	const overlays = new Set(['grid', 'walkable'])
	let selected: unknown[] = [{ object: 3 }]
	let marks = true
	const pack: Record<string, Uint8Array> = {}
	const said: string[] = []
	const host = {
		engine: { getRenderWidth: () => width, getRenderHeight: () => height, getCaps: () => ({ maxRenderTextureSize: most }) },
		scene: { onAfterRenderObservable: { add: () => ({}), remove: () => {} } },
		stage: {
			// the stage's picture: the size it would be at the scale, as the renderer captures (1, 2 or 4 times the canvas)
			capture: async (options: { scale?: number; type?: string } = {}) => {
				const type = options.type ?? 'image/png'
				const scale = options.scale ?? 1
				const fit = Math.min(scale, most / width, most / height)
				const size = { width: Math.round(width * fit), height: Math.round(height * fit) }
				shots.push({ size, type, hidden: showing() })
				if (failing) throw new Error('lost the context')
				return { data: `data:${type};base64,${btoa('picture')}`, ...size }
			}
		},
		idle: { wake: () => {} },
		overlays,
		drawing: { layOverlay: () => {}, showEditorMarks: (shown: boolean) => void (marks = shown) },
		selection: {
			targets: () => selected,
			clear: () => void (selected = []),
			replace: (ids: { objects?: number[] }) => void (selected = (ids.objects ?? []).map((id) => ({ object: id })))
		},
		mapFiles: { addToPack: (path: string, data: Uint8Array) => void (pack[path] = data) },
		say: (words: string) => said.push(words)
	}
	showing = () => ({ overlays: [...overlays], selected: [...selected], marks })
	return { part: new EditorViewPicture(host as never), host, pack, said, state: () => ({ overlays: [...overlays], selected, marks }) }
}

describe('a picture of the view', () => {
	it('is the view’s pixels times its scale, no bigger than the GPU draws into', () => {
		const { part } = hostOf(800, 450)
		expect(part.sizeAt(1)).toEqual({ width: 800, height: 450 })
		expect(part.sizeAt(2)).toEqual({ width: 1600, height: 900 })
		expect(part.sizeAt(4)).toEqual({ width: 3200, height: 1800 })
		expect(hostOf(1920, 1080, 4096).part.sizeAt(4)).toEqual({ width: 4096, height: 2304 })
	})

	it('is taken with nothing of the editor’s, and all of it is back after', async () => {
		shots.length = 0
		const { part, state } = hostOf()
		const picture = await part.take({ scale: 2 })
		expect(picture).toMatchObject({ width: 1600, height: 900 })
		expect(shots).toEqual([{ size: { width: 1600, height: 900 }, type: 'image/png', hidden: { overlays: [], selected: [], marks: false } }])
		expect(state()).toEqual({ overlays: ['grid', 'walkable'], selected: [{ object: 3 }], marks: true })
		// a picture that fails puts it all back the same
		failing = true
		await expect(part.take()).rejects.toThrow('lost the context')
		failing = false
		expect(state()).toEqual({ overlays: ['grid', 'walkable'], selected: [{ object: 3 }], marks: true })
	})

	it('is kept among the map’s files by its name, a PNG or a JPEG', async () => {
		const { part, pack, said } = hostOf()
		expect((await part.save('loading', { type: 'image/jpeg', scale: 4 })).path).toBe('images/loading.jpg')
		expect(new TextDecoder().decode(pack['images/loading.jpg'])).toBe('picture')
		expect(said.at(-1)).toBe("A picture of the view, 3200 × 1800, in the map's files as images/loading.jpg")
		expect((await part.save('menu')).path).toBe('images/menu.png')
		await expect(part.save('../x')).rejects.toThrow('no name for a picture')
	})
})
