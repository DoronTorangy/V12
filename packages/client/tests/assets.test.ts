/**
 * Assets of a game's own (item 32): what is in the game's folder comes from there, the rest from the shared folders
 */
import { type LogEntry, Logger } from '@v12-engine/engine'
import { describe, expect, it, vi } from 'vitest'
import { Assets, isAddress } from '#client/client/assets'

/** A web server with these files, as JSON */
const serve = (files: Record<string, unknown>) => (url: string) => Promise.resolve({ ok: url in files, json: () => Promise.resolve(files[url]) })

const SHARED = { sword: 5, click: 1, chime: 2 }

describe('assets', () => {
	it('come from the game’s folder for what it says it has, and from the shared folders for the rest', async () => {
		const assets = new Assets(
			'games/td',
			'/app/',
			serve({
				'/app/sounds/sounds.json': SHARED,
				'/app/games/td/assets.json': { sounds: { chime: 1, wind: 1, rattle: 3 }, models: ['units/lich.glb'], music: ['theme'] }
			})
		)
		await assets.ready
		// its own, by a name the shared folder has too: its own wins
		expect(assets.soundCount('chime')).toBe(1)
		expect(assets.soundUrl('chime')).toBe('/app/games/td/sounds/chime.mp3')
		expect(assets.soundCount('rattle')).toBe(3)
		expect(assets.soundUrl('rattle', 2)).toBe('/app/games/td/sounds/rattle_2.mp3')
		expect(assets.soundCount('sword')).toBe(5)
		expect(assets.soundUrl('sword', 4)).toBe('/app/sounds/sword_4.mp3')
		expect(assets.soundCount('nothing')).toBe(0)
		expect(assets.modelUrl('units/lich.glb')).toBe('/app/games/td/models/units/lich.glb')
		expect(assets.modelUrl('units/skeleton.glb')).toBe('/app/models/units/skeleton.glb')
		expect(assets.musicUrl('theme')).toBe('/app/games/td/sounds/music/theme.mp3')
		expect(assets.musicUrl('march')).toBe('/app/sounds/music/march.mp3')
	})

	it('are the shared ones only, for a game without a folder or with a folder that has no manifest', async () => {
		const plain = new Assets(undefined, '/', serve({ '/sounds/sounds.json': SHARED }))
		await plain.ready
		expect(plain.soundUrl('chime', 1)).toBe('/sounds/chime_1.mp3')
		expect(plain.manifest).toEqual({
			sounds: {},
			models: [],
			music: [],
			levels: {},
			textures: [],
			icons: [],
			images: [],
			videos: [],
			categories: {},
			tags: {},
			credits: {}
		})

		// said in the log of the game they are the assets of (S1), not on the console
		const said: LogEntry[] = []
		const log = new Logger()
		log.to((entry) => said.push(entry))
		const missing = new Assets('games/none', '/', serve({ '/sounds/sounds.json': SHARED }))
		missing.log = log
		await missing.ready
		expect(missing.soundCount('sword')).toBe(5)
		expect(missing.modelUrl('units/lich.glb')).toBe('/models/units/lich.glb')
		expect(said).toHaveLength(1)
		expect(said[0]).toMatchObject({ level: 'error', category: 'assets', fields: { folder: 'games/none' } })
	})
})

describe('files from anywhere (L21)', () => {
	const none = async () => ({ ok: false, json: async () => ({}) })

	it('takes a path that is an address as it is, wherever a file is named', async () => {
		const assets = new Assets('games/td', '/app/', none)
		await assets.ready
		for (const address of ['https://cdn.example.com/lich.glb', '/models/lich.glb', './lich.glb', 'blob:abc', 'data:image/png;base64,AA']) {
			expect(assets.modelUrl(address)).toBe(address)
			expect(assets.iconUrl(address)).toBe(address)
		}
		expect(assets.modelUrl('units/knight.glb')).toBe('/app/models/units/knight.glb')
		expect(isAddress('units/knight.glb')).toBe(false)
	})

	it('needs no shared sounds, and says nothing of them when there are none', async () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => {})
		const assets = new Assets(undefined, '/', none)
		await assets.ready
		expect(assets.soundNames()).toEqual([])
		expect(said).not.toHaveBeenCalled()
		said.mockRestore()
	})

	it('lets go of the addresses of a map’s own files when it is done', () => {
		const made: string[] = []
		const let_go: string[] = []
		vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
			made.push(`blob:${made.length}`)
			return made.at(-1)!
		})
		vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void let_go.push(url))
		const assets = new Assets(undefined, '/', none)
		assets.setPack({ 'models/rock.glb': new Uint8Array([1]), 'sounds/wind.mp3': new Uint8Array([2]) })
		assets.dispose()
		expect(let_go.sort()).toEqual(made.sort())
		vi.restoreAllMocks()
	})
})
