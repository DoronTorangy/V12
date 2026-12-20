/** The first save of a new map: once its map file is written the map has its file, even if the files it brings fail */
import { createMap } from '@v12-engine/engine'
import { pageRuntime } from '@v12-engine/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EditorMapFiles } from '#editor/editor/parts/files'

/** The editor's project, as far as saving goes: there is one, and it writes what it is told */
const project = {
	has: vi.fn(() => true),
	listMaps: vi.fn(async () => [] as { name: string }[]),
	saveMap: vi.fn(async (_game: string, name: string) => ({ file: `${name}.vgmap.json` })),
	saveMapFiles: vi.fn(async () => undefined)
}

function setup() {
	const host = {
		runtime: pageRuntime,
		project,
		game: 'first-save',
		file: undefined as string | undefined,
		map: createMap({ width: 8, depth: 8, tileset: [] }),
		pack: {},
		prefabEditing: false,
		doc: { history: { position: 0 } },
		mapId: 'm',
		bus: { emit: vi.fn() },
		say: vi.fn()
	}
	host.map.name = 'Fresh'
	return { host, files: new EditorMapFiles(host as never) }
}

describe('the first save of a new map', () => {
	beforeEach(() => vi.clearAllMocks())

	it('gives the map its file once the map is written, so a failed pack leaves the next save to the same file', async () => {
		const { host, files } = setup()
		project.saveMapFiles.mockRejectedValueOnce(new Error('disk full'))
		expect(await files.save()).toBe(false)
		expect(host.file).toBe('fresh')
		// the map is in the project now: saving again is not refused as "a map file already"
		project.listMaps.mockResolvedValue([{ name: 'fresh' }])
		expect(await files.save()).toBe(true)
		expect(project.saveMap).toHaveBeenLastCalledWith('first-save', 'fresh', host.map, {})
	})
})
