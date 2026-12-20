/**
 * The package's groups: each file is one a game reads, credited under a licence a game can be published with, listed
 * in the manifest and the index as the groups are now, and the whole as small as a package a game installs should be
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Document, NodeIO } from '@gltf-transform/core'
import sharp from 'sharp'
import * as index from '../index.js'
import { kindOf, matches, PACKAGE, readGlb, readGroups, readPicture, sizesOf, writeIndex } from '../scripts/lib.mjs'

const manifest = JSON.parse(readFileSync(join(PACKAGE, 'manifest.json'), 'utf8'))
const made = []
const scratch = () => {
	const where = mkdtempSync(join(tmpdir(), 'v12-assets-'))
	made.push(where)
	return where
}
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))

/** A package of one group at `root`, with these files copied from the real one and this group.json */
function packageWith(root, group, files, definition) {
	const folder = join(root, 'groups', group)
	mkdirSync(folder, { recursive: true })
	for (const [to, from] of Object.entries(files)) {
		mkdirSync(join(folder, to, '..'), { recursive: true })
		if (typeof from === 'string') cpSync(join(PACKAGE, 'groups', from), join(folder, to))
		else writeFileSync(join(folder, to), from)
	}
	writeFileSync(join(folder, 'group.json'), JSON.stringify(definition))
}

const KAYKIT = { author: 'Kay Lousberg', licence: 'CC0-1.0' }

describe('the groups', () => {
	it('are as their manifest, index and credits say, with nothing wrong', async () => {
		const { problems, stale } = await writeIndex(PACKAGE, { check: true })
		expect(problems).toEqual([])
		expect(stale).toEqual([])
	})

	it("write sizes.json: every model's size by its path in models/, as the manifest says it, in under an eighth of its bytes", () => {
		const sizes = JSON.parse(readFileSync(join(PACKAGE, 'sizes.json'), 'utf8'))
		expect(sizes['rts/barracks.glb']).toEqual(manifest.groups.rts.files['models/rts/barracks.glb'].size)
		let models = 0
		for (const group of Object.values(manifest.groups))
			for (const [path, file] of Object.entries(group.files))
				if (file.size && path.startsWith('models/')) {
					models++
					expect(sizes[path.slice('models/'.length)], path).toEqual(file.size)
				}
		expect(Object.keys(sizes)).toHaveLength(models)
		expect(statSync(join(PACKAGE, 'sizes.json')).size).toBeLessThan(statSync(join(PACKAGE, 'manifest.json')).size / 8)
	})

	it('are small enough to install: a group under 32 MB, all under 128 MB, their levels with them', async () => {
		const { groups } = await readGroups()
		const { sizes, total } = sizesOf(groups)
		for (const [id, size] of Object.entries(sizes)) expect(size, id).toBeLessThan(32 * 1024 * 1024)
		expect(total).toBeLessThan(128 * 1024 * 1024)
	})

	it("say each model's lighter levels, with what they keep, and list no level as a model", () => {
		const pine = manifest.groups.forest.files['models/forest/pine_1.glb']
		expect(pine.triangles).toBeGreaterThan(3000)
		expect(pine.levels.map((level) => level.file)).toEqual(['models/forest/pine_1.lod1.glb', 'models/forest/pine_1.lod2.glb'])
		expect(pine.levels.map((level) => level.ratio)).toEqual([0.4, 0.15])
		expect(pine.levels[0].triangles).toBeLessThan(pine.triangles * 0.5)
		expect(pine.levels[1].triangles).toBeLessThan(pine.levels[0].triangles)
		for (const group of Object.values(manifest.groups)) for (const path of Object.keys(group.files)) expect(path).not.toMatch(/\.lod\d+\.glb$/)
		// what is never seen from far has none; nor what is too small to be worth them
		expect(Object.values(manifest.groups.weapons.files).some((file) => file.levels)).toBe(false)
		expect(manifest.groups.forest.files['models/forest/pebble_round_1.glb'].levels).toBeUndefined()
	})

	it('hold no file of a licence a game cannot be published with', () => {
		for (const group of Object.values(manifest.groups))
			for (const credit of group.credits) expect(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-3.0', 'OFL-1.1', 'MIT']).toContain(credit.licence)
	})

	it('name every file of the index in the manifest, at the path a game gives it', () => {
		const folders = { models: 'models', textures: 'textures', icons: 'icons', images: 'images', music: 'sounds/music' }
		for (const [id, group] of Object.entries(manifest.groups)) {
			const names = index[id.replace(/-(.)/g, (_, next) => next.toUpperCase())]
			expect(names, id).toBeDefined()
			for (const [kind, entries] of Object.entries(names)) {
				for (const value of Object.values(entries)) {
					if (kind === 'sounds') expect(group.sounds?.[value], `${id} ${value}`).toBeGreaterThan(0)
					else expect(group.files[`${folders[kind]}/${value}${kind === 'music' ? '.mp3' : ''}`], `${id} ${value}`).toBeDefined()
				}
			}
		}
		expect(index.forest.models.pine2).toBe('forest/pine_2.glb')
		expect(index.rts.models.townCenter).toBe('rts/town_center.glb')
		expect(index.characters.models.knight).toBe('characters/knight.glb')
		expect(index.weaponBits.models.swordA).toBe('weapon-bits/sword_a.glb')
	})

	it('say what a model holds: its animations, its parts, how big it is', async () => {
		// a character of KayKit, with the clips of its rig: in a file beside it that its rig's characters share, which it names
		const knight = manifest.groups.characters.files['models/characters/knight.glb']
		expect(knight.animations).toEqual(expect.arrayContaining(['Idle_A', 'Walking_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Death_A', 'Chop']))
		expect(knight.clips).toEqual(['models/characters/rig_medium_clips.glb'])
		const rig = manifest.groups.characters.files['models/characters/rig_medium_clips.glb']
		expect(knight.animations).toEqual(rig.animations)
		expect(readGlb(new Uint8Array(readFileSync(join(PACKAGE, 'groups/characters/models/characters/knight.glb')))).animations).toEqual([])
		// a skeleton: the rig's, then the skeletons' own, in the order they were merged in
		const skeleton = manifest.groups.characters.files['models/characters/skeleton_minion.glb']
		expect(skeleton.clips).toEqual(['models/characters/rig_medium_clips.glb', 'models/characters/rig_medium_skeleton_clips.glb'])
		expect(skeleton.animations).toEqual([
			...rig.animations,
			...manifest.groups.characters.files['models/characters/rig_medium_skeleton_clips.glb'].animations
		])
		expect(skeleton.animations).toContain('Skeletons_Awaken_Floor')
		expect(knight.size[1]).toBeGreaterThan(2)
		const barracks = manifest.groups.rts.files['models/rts/barracks.glb']
		expect(barracks.size[1]).toBeGreaterThan(1)
		// quantized (KHR_mesh_quantization): its size read from its integers, a tree 3 to 6 tall
		const tree = readGlb(new Uint8Array(readFileSync(join(PACKAGE, 'groups/forest/models/forest/common_tree_1.glb'))))
		expect(tree.outside).toEqual([])
		expect(tree.size[1]).toBeGreaterThan(3)
		expect(tree.size[1]).toBeLessThan(6)
		// a model with a clip says its name
		const document = new Document()
		const node = document.createNode('bone')
		document.createScene().addChild(node)
		const buffer = document.createBuffer()
		const times = document
			.createAccessor()
			.setType('SCALAR')
			.setArray(new Float32Array([0, 1]))
			.setBuffer(buffer)
		const values = document
			.createAccessor()
			.setType('VEC3')
			.setArray(new Float32Array([0, 0, 0, 0, 1, 0]))
			.setBuffer(buffer)
		const sampler = document.createAnimationSampler().setInput(times).setOutput(values)
		const channel = document.createAnimationChannel().setTargetNode(node).setTargetPath('translation').setSampler(sampler)
		document.createAnimation('Idle').addSampler(sampler).addChannel(channel)
		expect(readGlb(await new NodeIO().writeBinary(document)).animations).toEqual(['Idle'])
	})

	it('say how big a picture is', async () => {
		const png = await sharp({ create: { width: 256, height: 128, channels: 3, background: '#4a7' } })
			.png()
			.toBuffer()
		expect(readPicture(new Uint8Array(png))).toEqual({ width: 256, height: 128 })
	})
})

describe('what is wrong with a group', () => {
	it('a file no credit is about, a licence a game cannot have, a credit without its author', async () => {
		const root = scratch()
		packageWith(
			root,
			'woods',
			{ 'models/nature/rock.glb': 'forest/models/forest/rock_medium_1.glb', 'models/nature/oak.glb': 'forest/models/forest/common_tree_1.glb' },
			{
				name: 'Woods',
				credits: [
					{ files: ['models/nature/oak.glb'], author: 'Someone', licence: 'All rights reserved' },
					{ files: ['models/nature/nothing.glb'], licence: 'CC0-1.0' }
				]
			}
		)
		const { problems, notes } = await readGroups(root)
		expect(problems.join('\n')).toMatch(/rock\.glb: no credit/)
		expect(problems.join('\n')).toMatch(/"All rights reserved" is not one a game can be published with/)
		expect(problems.join('\n')).toMatch(/credit 2: who made them/)
		expect(notes.join('\n')).toMatch(/credit 2: no file of the group is its/)
	})

	it('two groups with a file at the same address, a file of no kind, a model that is not a GLB', async () => {
		const root = scratch()
		const credit = { ...KAYKIT, files: ['**'] }
		packageWith(root, 'a', { 'models/nature/rock.glb': 'forest/models/forest/rock_medium_1.glb' }, { name: 'A', credits: [credit] })
		packageWith(
			root,
			'b',
			{
				'models/nature/rock.glb': 'forest/models/forest/rock_medium_2.glb',
				'models/notes.txt': Buffer.from('hi'),
				'models/fake.glb': Buffer.from('nope')
			},
			{ name: 'B', credits: [credit] }
		)
		const { problems } = await readGroups(root)
		expect(problems.join('\n')).toMatch(/groups\/b\/models\/nature\/rock\.glb: groups\/a\/models\/nature\/rock\.glb is served at the same address/)
		expect(problems.join('\n')).toMatch(/notes\.txt: not a kind of file/)
		expect(problems.join('\n')).toMatch(/fake\.glb: not a GLB/)
	})

	it('a group with no group.json, and one named against the rules', async () => {
		const root = scratch()
		mkdirSync(join(root, 'groups', 'Bad Name', 'models'), { recursive: true })
		const { problems } = await readGroups(root)
		expect(problems.join('\n')).toMatch(/lower case/)
		expect(problems.join('\n')).toMatch(/group\.json: there is none/)
	})

	it('is not written over: the manifest stays as it was while a group has a problem', async () => {
		const root = scratch()
		packageWith(root, 'a', { 'models/x.glb': Buffer.from('nope') }, { name: 'A', credits: [{ ...KAYKIT, files: ['**'] }] })
		const { problems, stale } = await writeIndex(root)
		expect(problems.length).toBeGreaterThan(0)
		expect(stale).toEqual([])
	})
})

describe('the rules a path is read by', () => {
	it('the kind of a file by where it is', () => {
		expect(kindOf('models/units/knight.glb')).toBe('model')
		expect(kindOf('sounds/chop_1.mp3')).toBe('sound')
		expect(kindOf('sounds/music/town.mp3')).toBe('music')
		expect(kindOf('sounds/deeper/chop.mp3')).toBeUndefined()
		expect(kindOf('textures/ground/grass.png')).toBe('texture')
		expect(kindOf('models/knight.fbx')).toBeUndefined()
	})

	it('a credit by its files: * within a folder, ** across them', () => {
		expect(matches('models/nature/*.glb', 'models/nature/oak.glb')).toBe(true)
		expect(matches('models/nature/*.glb', 'models/nature/deep/oak.glb')).toBe(false)
		expect(matches('models/**', 'models/nature/deep/oak.glb')).toBe(true)
		expect(matches('sounds/sword_4.mp3', 'sounds/sword_4.mp3')).toBe(true)
		expect(matches('sounds/sword_4.mp3', 'sounds/swordx4.mp3')).toBe(false)
	})
})
