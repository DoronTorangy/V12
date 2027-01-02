/**
 * Every map file of the repository reads and writes back as it is (E8a): `serializeMap(parseMap(file))` is the file,
 * part by part, and a second round is the first. What guards the map's one table of fields (`MAP_FIELDS`) as it is
 * moved to and read from
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { cloneMap, createMap, MAP_FORMAT, parseMap, serializeMap } from '@v12-engine/engine'

const ROOT = join(import.meta.dirname, '../../..')
const SKIP = new Set(['node_modules', 'dist', '.git', '.claude', 'temp', 'my-game', '.docs-check', '.rendered'])

function mapFiles(dir: string, found: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		if (SKIP.has(name)) continue
		const path = join(dir, name)
		if (statSync(path).isDirectory()) mapFiles(path, found)
		else if (name.endsWith('.vgmap.json')) found.push(path)
	}
	return found
}

const files = mapFiles(ROOT).sort()

describe('the repository’s map files', () => {
	it('are there to read', () => {
		expect(files.length).toBeGreaterThanOrEqual(15)
	})

	for (const path of files) {
		it(`read and write back as they are: ${relative(ROOT, path).replaceAll('\\', '/')}`, () => {
			const file = JSON.parse(readFileSync(path, 'utf8'))
			const map = parseMap(file)
			const written = JSON.parse(JSON.stringify(serializeMap(map)))
			// a file of this format is written back as it is; an older one as this format, the same each time
			if (file.format === MAP_FORMAT) expect(written).toEqual(file)
			else expect(written.format).toBe(MAP_FORMAT)
			expect(createHash('sha256').update(JSON.stringify(written)).digest('hex')).toMatchSnapshot()
			expect(JSON.parse(JSON.stringify(serializeMap(parseMap(written))))).toEqual(written)
			expect(JSON.parse(JSON.stringify(serializeMap(cloneMap(map))))).toEqual(written)
		})
	}
})

describe('a map file read by the table of fields', () => {
	const file = () => serializeMap(createMap({ width: 16, depth: 16 })) as unknown as Record<string, unknown>

	it('refuses a list entry that is not an object, and a thing of a list of things with ids that has none', () => {
		expect(() => parseMap({ ...file(), objects: [7] })).toThrow('Map file: objects[0] is not an object')
		expect(() => parseMap({ ...file(), regions: [{ name: 'north' }] })).toThrow('Map file: regions[0] has no id')
		expect(() => parseMap({ ...file(), randomGroups: [[1, 2]] })).toThrow('Map file: randomGroups[0] is not an object')
	})

	it('knows what is kept off cells: cleared, it stays cleared, and is never carried along as unknown', () => {
		const map = createMap({ width: 16, depth: 16 })
		map.pathing = new Uint8Array(16 * 16)
		map.pathing[5] = 2
		const read = parseMap(JSON.parse(JSON.stringify(serializeMap(map))))
		expect(read.pathing?.[5]).toBe(2)
		expect(read.extra).toBeUndefined()
		read.pathing!.fill(0)
		const again = parseMap(JSON.parse(JSON.stringify(serializeMap(read))))
		expect(again.pathing).toBeUndefined()
	})
})
