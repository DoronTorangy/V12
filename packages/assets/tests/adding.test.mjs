/**
 * Taking a file into a group (`npm run add`): where it goes, its credit, a sound's takes, what is refused, and that a
 * file refused leaves nothing written
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { addFile, plainName } from '../scripts/adding.mjs'
import { PACKAGE } from '../scripts/lib.mjs'

const made = []
const scratch = () => {
	const where = mkdtempSync(join(tmpdir(), 'v12-adding-'))
	made.push(where)
	return where
}
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))

const real = (path) => join(PACKAGE, 'groups', path)
const CC0 = { author: 'Someone', licence: 'CC0-1.0', work: 'A pack' }

/** A file to add, outside the package, under a name of its own */
function file(root, name, from) {
	const where = join(root, 'in', name)
	mkdirSync(join(where, '..'), { recursive: true })
	if (typeof from === 'string') cpSync(real(from), where)
	else writeFileSync(where, from)
	return where
}

/** A GLB whose JSON says what is given, and no binary chunk */
function glb(json) {
	const text = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, ' '))
	const header = Buffer.alloc(20)
	header.writeUInt32LE(0x46546c67, 0)
	header.writeUInt32LE(2, 4)
	header.writeUInt32LE(20 + text.length, 8)
	header.writeUInt32LE(text.length, 12)
	header.writeUInt32LE(0x4e4f534a, 16)
	return Buffer.concat([header, text])
}

describe('a file added', () => {
	it('makes a group with its name, goes where its kind goes under a plain name, credited, with its name in code', async () => {
		const root = scratch()
		const added = await addFile(
			file(root, 'Old Oak.glb', 'forest/models/forest/common_tree_1.glb'),
			'woods',
			{ credit: CC0, group: { name: 'Woods' } },
			root
		)
		expect(added.path).toBe('groups/woods/models/woods/old_oak.glb')
		expect(added.name).toBe('woods.models.oldOak')
		expect(added.notes.join()).toMatch(/its name is old_oak/)
		const group = JSON.parse(readFileSync(join(root, 'groups/woods/group.json'), 'utf8'))
		expect(group).toMatchObject({ name: 'Woods', credits: [{ files: ['models/woods/old_oak.glb'], author: 'Someone', licence: 'CC0-1.0' }] })
		const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
		expect(manifest.groups.woods.files['models/woods/old_oak.glb']).toMatchObject({ kind: 'model', credit: 0 })
		expect(readFileSync(join(root, 'groups/woods/CREDITS.md'), 'utf8')).toContain('old_oak.glb')
		expect(readFileSync(join(root, 'index.js'), 'utf8')).toContain('"oldOak": "woods/old_oak.glb"')
	})

	it('goes where it is told, under the credit there is for it, or one of the same work', async () => {
		const root = scratch()
		await addFile(
			file(root, 'a.glb', 'forest/models/forest/rock_medium_1.glb'),
			'woods',
			{ credit: CC0, group: { name: 'Woods' }, as: 'rocks/Big Rock.glb' },
			root
		)
		const second = await addFile(file(root, 'b.glb', 'forest/models/forest/rock_medium_2.glb'), 'woods', { credit: CC0, as: 'rocks/small.glb' }, root)
		expect(second.path).toBe('groups/woods/models/rocks/small.glb')
		const group = JSON.parse(readFileSync(join(root, 'groups/woods/group.json'), 'utf8'))
		expect(group.credits).toHaveLength(1)
		expect(group.credits[0].files).toEqual(['models/rocks/big_rock.glb', 'models/rocks/small.glb'])
		// a pattern of a credit there is: no credit asked for
		group.credits[0].files = ['models/rocks/*']
		writeFileSync(join(root, 'groups/woods/group.json'), JSON.stringify(group))
		const third = await addFile(file(root, 'c.glb', 'forest/models/forest/rock_medium_3.glb'), 'woods', { as: 'rocks/tiny.glb' }, root)
		expect(third.path).toBe('groups/woods/models/rocks/tiny.glb')
	})

	it('a sound by a name there is is its next take, and the lone one there is its first', async () => {
		const root = scratch()
		const one = await addFile(
			file(root, 'hit.mp3', Buffer.from([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0])),
			'noise',
			{ credit: CC0, group: { name: 'Noise' } },
			root
		)
		expect(one.path).toBe('groups/noise/sounds/hit.mp3')
		const two = await addFile(file(root, 'hit.mp3', Buffer.from([0xff, 0xfb, 0x90, 0x64, 1, 1, 1, 1])), 'noise', { credit: CC0 }, root)
		expect(two.path).toBe('groups/noise/sounds/hit_2.mp3')
		expect(readdirSync(join(root, 'groups/noise/sounds')).sort()).toEqual(['hit_1.mp3', 'hit_2.mp3'])
		expect(two.name).toBe('noise.sounds.hit')
		expect(JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')).groups.noise.sounds).toEqual({ hit: 2 })
	})

	it('says what is not as the conventions say, and takes it all the same', async () => {
		const root = scratch()
		const wide = file(
			root,
			'wide.png',
			Buffer.concat([
				Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]),
				Buffer.from([0, 0, 1, 0, 0, 0, 0, 128])
			])
		)
		const added = await addFile(wide, 'woods', { credit: CC0, group: { name: 'Woods' } }, root)
		expect(added.notes.join()).toMatch(/256×128: a texture repeats best square/)
	})
})

describe('a file refused', () => {
	it('with no credit, or a licence a game cannot be published with', async () => {
		const root = scratch()
		const oak = file(root, 'oak.glb', 'forest/models/forest/common_tree_1.glb')
		await expect(addFile(oak, 'woods', { group: { name: 'Woods' } }, root)).rejects.toThrow(/who made it \(--author\) and its licence/)
		await expect(
			addFile(oak, 'woods', { group: { name: 'Woods' }, credit: { author: 'A studio', licence: 'All rights reserved' } }, root)
		).rejects.toThrow(/not a licence a game can be published with/)
		expect(existsSync(join(root, 'groups/woods'))).toBe(false)
	})

	it('a model that needs files beside it, a file of no kind, a group that is not there', async () => {
		const root = scratch()
		const outside = file(
			root,
			'house.glb',
			glb({ asset: { version: '2.0' }, buffers: [{ uri: 'house.bin', byteLength: 4 }], images: [{ uri: 'house.png' }] })
		)
		await expect(addFile(outside, 'woods', { group: { name: 'Woods' }, credit: CC0 }, root)).rejects.toThrow(
			/needs files beside it \(house\.bin, house\.png\)/
		)
		await expect(addFile(file(root, 'house.fbx', Buffer.from('x')), 'woods', { group: { name: 'Woods' }, credit: CC0 }, root)).rejects.toThrow(
			/not a kind of file/
		)
		await expect(addFile(file(root, 'oak.glb', 'forest/models/forest/common_tree_1.glb'), 'woods', { credit: CC0 }, root)).rejects.toThrow(
			/no group "woods"/
		)
	})

	it('a file at a path there is, unless it is to be replaced', async () => {
		const root = scratch()
		const oak = file(root, 'oak.glb', 'forest/models/forest/common_tree_1.glb')
		await addFile(oak, 'woods', { group: { name: 'Woods' }, credit: CC0 }, root)
		await expect(addFile(oak, 'woods', {}, root)).rejects.toThrow(/is there already: --replace/)
		const replaced = await addFile(file(root, 'oak.glb', 'forest/models/forest/common_tree_2.glb'), 'woods', { replace: true }, root)
		expect(replaced.path).toBe('groups/woods/models/woods/oak.glb')
	})

	it('leaves nothing written where the package would have a problem with it', async () => {
		const root = scratch()
		await addFile(
			file(root, 'oak.glb', 'forest/models/forest/common_tree_1.glb'),
			'woods',
			{ group: { name: 'Woods' }, credit: CC0, as: 'trees/oak.glb' },
			root
		)
		const manifest = readFileSync(join(root, 'manifest.json'), 'utf8')
		// another group with a file at the same address
		await expect(
			addFile(
				file(root, 'oak.glb', 'forest/models/forest/common_tree_2.glb'),
				'forest',
				{ group: { name: 'Forest' }, credit: CC0, as: 'trees/oak.glb' },
				root
			)
		).rejects.toThrow(/served at the same address/)
		expect(existsSync(join(root, 'groups/forest'))).toBe(false)
		expect(readFileSync(join(root, 'manifest.json'), 'utf8')).toBe(manifest)
	})
})

describe('a plain name', () => {
	it('is lower case, numbers and underscores', () => {
		expect(plainName('Old Oak (v2)')).toBe('old_oak_v2')
		expect(plainName('---')).toBe('file')
	})
})
