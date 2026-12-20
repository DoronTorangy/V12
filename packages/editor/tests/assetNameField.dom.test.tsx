/**
 * A field that names a file of the game's (CN37: the audio lane's sound, music, stinger, voice): the files there are
 * listed by their names (the map's, the game's, the shared ones), a name typed kept, an Upload that takes a file in and
 * names it, a file of the Assets panel dropped on it
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from '@v12-engine/client/kit'
import { mediaNames, mediaOptions, mediaUrl } from '#editor/editor/assets/media'
import { ASSET_DRAG_TYPE } from '#editor/editor/assets/panel'
import { AssetNameField, type AssetNameHost } from '#editor/ui/AssetNameField.tsx'
import { done, refused } from '#editor/editor/result'

afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

/** An editor with a map that brings a sound and a track, a game with its own, and the shared sounds */
function host(over: Partial<AssetNameHost> = {}): AssetNameHost {
	return {
		pack: {
			'sounds/wind_1.mp3': new Uint8Array(),
			'sounds/wind_2.mp3': new Uint8Array(),
			'sounds/music/storm.mp3': new Uint8Array(),
			'videos/cuts/ending.webm': new Uint8Array()
		},
		assets: {
			manifest: { sounds: { horn: 1 }, music: ['battle'], videos: ['intro.mp4'] },
			soundNames: () => ['drum', 'horn', 'wind'],
			soundCount: (name: string) => (name === 'wind' ? 2 : 1),
			soundUrl: (name: string, take?: number) => `/sounds/${name}${take ? `_${take}` : ''}.mp3`,
			musicUrl: (track: string) => `/sounds/music/${track}.mp3`,
			videoUrl: (path: string) => `/videos/${path}`
		},
		assetIndex: { all: [{ kind: 'music', path: 'sounds/music/calm.mp3', place: 'package' }] },
		changes: { of: () => undefined },
		importMedia: vi.fn(async () => done('fanfare')),
		say: vi.fn(),
		...over
	} as unknown as AssetNameHost
}

describe('the names of the files heard', () => {
	it('are the map’s, the game’s and the shared ones, each said once, by name', () => {
		expect([...mediaNames(host(), 'sound')]).toEqual([
			['drum', 'Shared'],
			['horn', 'Game'],
			['wind', 'Map']
		])
		expect([...mediaNames(host(), 'music')]).toEqual([
			['battle', 'Game'],
			['calm', 'Shared'],
			['storm', 'Map']
		])
	})

	it('of the videos are their paths in videos/, and are seen from there', () => {
		expect([...mediaNames(host(), 'video')]).toEqual([
			['cuts/ending.webm', 'Map'],
			['intro.mp4', 'Game']
		])
		expect(mediaUrl(host(), 'video', 'intro.mp4')).toBe('/videos/intro.mp4')
	})

	it('list the name a field gives that is none of them first, said so', () => {
		expect(mediaOptions(host(), 'sound', 'gong')[0]).toEqual({ value: 'gong', label: 'gong', detail: 'Not in the files' })
		expect(mediaOptions(host(), 'sound', 'horn').map((option) => option.value)).toEqual(['drum', 'horn', 'wind'])
	})

	it('are heard from a sound’s first take, or the track', () => {
		expect(mediaUrl(host(), 'sound', 'wind')).toBe('/sounds/wind_1.mp3')
		expect(mediaUrl(host(), 'sound', 'horn')).toBe('/sounds/horn.mp3')
		expect(mediaUrl(host(), 'music', 'battle')).toBe('/sounds/music/battle.mp3')
	})
})

/** Puts the field up; gives back what it was given */
function field(editor: AssetNameHost, value?: string, kind: 'sound' | 'music' | 'video' = 'sound') {
	const got: (string | undefined)[] = []
	const target = document.body.appendChild(document.createElement('div'))
	render(target, AssetNameField, { editor, kind, value, label: 'Sound', onValue: (name: string | undefined) => got.push(name) })
	return { got, root: target }
}

/** The page's file dialog answered with these files */
function choose(files: File[]) {
	vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
		Object.defineProperty(this, 'files', { value: files })
		this.dispatchEvent(new Event('change'))
	})
}

describe('the field', () => {
	it('uploads a file into the game’s files where its kind goes, and names it', async () => {
		const editor = host()
		const { got, root } = field(editor)
		const mp3 = new File([new Uint8Array([1])], 'Fanfare.mp3', { type: 'audio/mpeg' })
		choose([mp3])
		root.querySelector<HTMLButtonElement>('[data-asset-upload]')!.click()
		await settle()
		await settle()
		expect(editor.importMedia).toHaveBeenCalledWith(mp3, 'sound')
		expect(got).toEqual(['fanfare'])
	})

	it('says why a file was not taken, and names nothing', async () => {
		const editor = host({ importMedia: vi.fn(async () => refused('song.wav: not a kind the game reads')) })
		const { got, root } = field(editor, undefined, 'music')
		choose([new File([], 'song.wav')])
		root.querySelector<HTMLButtonElement>('[data-asset-upload]')!.click()
		await settle()
		await settle()
		expect(editor.say).toHaveBeenCalledWith('song.wav: not a kind the game reads')
		expect(got).toEqual([])
	})

	it('takes a sound of the Assets panel dropped on it, by its name', () => {
		const { got, root } = field(host())
		const data: Record<string, string> = { [ASSET_DRAG_TYPE]: 'sounds/gong_2.mp3', [`${ASSET_DRAG_TYPE}-sound`]: 'sounds/gong_2.mp3' }
		const transfer = { types: Object.keys(data), getData: (type: string) => data[type] ?? '', dropEffect: 'none' }
		const event = new Event('drop', { bubbles: true, cancelable: true })
		Object.defineProperty(event, 'dataTransfer', { value: transfer })
		root.querySelector('[data-asset-name]')!.dispatchEvent(event)
		expect(got).toEqual(['gong'])
	})

	it('shows a video named under it with ▶', () => {
		const { root } = field(host(), 'intro.mp4', 'video')
		root.querySelector<HTMLButtonElement>('[data-asset-listen]')!.click()
		expect(root.querySelector('[data-asset-seen]')?.getAttribute('src')).toBe('/videos/intro.mp4')
	})

	it('has ▶ to hear the file named, and none while it names none', () => {
		expect(field(host()).root.querySelector('[data-asset-listen]')).toBeNull()
		expect(field(host(), 'horn').root.querySelector('[data-asset-listen]')?.getAttribute('aria-label')).toBe('Hear horn')
	})
})
