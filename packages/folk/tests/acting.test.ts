/** The clips for cutscenes: everybody has the file of them, each clip says what it is, and two who play together stand where they reach each other */
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { acting, actingClips, actingStrides, beside, evened } from '../src/acting'
import told from '../src/acting.json'
import art from '../src/folk.json'

const file = (name: string) => new URL(`../public/models/folk/${name}.glb`, import.meta.url)
const listed = readFileSync(new URL('../art/ACTING.md', import.meta.url), 'utf8')
const onLegs = Object.keys(told.bodies)

/** What a file of clips says of itself */
function read(name: string): { nodes: { name: string }[]; animations: { name: string }[] } {
	const packed = readFileSync(file(name))
	expect([...packed.subarray(0, 2)], `${name} is gzipped`).toEqual([0x1f, 0x8b])
	const bytes = gunzipSync(packed)
	return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
}

it('is there for whoever walks on legs, the townsfolk with them', () => {
	expect(onLegs).toEqual(expect.arrayContaining(Object.keys(art.town).filter((id) => id !== 'steppehorse')))
	expect(onLegs.length).toBeGreaterThan(45)
	for (const name of onLegs) {
		expect(existsSync(file(`${name}.acting`)), name).toBe(true)
		expect(existsSync(file(`${name}.dead`)), name).toBe(true)
	}
})

it('has each clip in the list of who makes films, and none in a hero’s file that is not told of', () => {
	for (const name of Object.keys(actingClips)) expect(listed, name).toContain(`\`${name}\``)
	const clips = read('tidesworn.acting').animations.map(({ name }) => name)
	expect(Object.keys(actingClips)).toEqual(expect.arrayContaining(clips))
	// (these stay when the files are cut to what the films name: scripts/filmed.ts)
	expect(clips).toEqual(expect.arrayContaining(['Free_Idle', 'Talk_Point', 'Kneel_Down']))
	expect(read('tidesworn.dead').animations.map(({ name }) => name)).toEqual(
		expect.arrayContaining(['Idle_Dead', 'Walking_Dead', 'Walking_Dead_2', 'Running_Dead', 'Rise_Dead_1', 'Rise_Dead_2', 'Rise_Dead_3'])
	)
})

it('has two clips for two, as long as each other, but where one lets go and the other stumbles on', () => {
	const pairs = Object.entries(actingClips).filter(([, { pair }]) => pair)
	expect(pairs.length).toBeGreaterThan(20)
	for (const [name, { pair, seconds, loop }] of pairs) {
		const other = actingClips[pair!.other]
		expect(other, name).toBeDefined()
		expect(other.loop, name).toBe(loop)
		// (a child makes two steps for one: hand in hand each keeps its own time)
		if (name === 'Lead_Child_Walk') continue
		if (/^(Grab_LetGo|Shove|Shove_Down)$/.test(name)) expect(other.seconds, name).toBeGreaterThan(seconds)
		else expect(other.seconds, name).toBeCloseTo(seconds, 1)
	}
})

it('stands the other where the first reaches: before the face, and as high as it is carried', () => {
	const facing = beside('Grab_Collar', { id: 'cinderhart', x: 10, z: 10, facing: 0 }, { id: 'tidesworn' })
	expect(facing.x).toBeCloseTo(10)
	expect(facing.z).toBeGreaterThan(10.4)
	expect(Math.cos(facing.facing)).toBeCloseTo(-1)
	expect(facing.clip).toBe('Grabbed')
	const child = beside('Carry_Child', { id: 'kiln_mother', x: 0, z: 0, facing: 1 }, { id: 'kiln_child_1' })
	expect(child.y).toBeGreaterThan(0.3)
	expect(() => beside('Kneel_Down', { id: 'tidesworn', x: 0, z: 0, facing: 0 }, { id: 'cinderhart' })).toThrow('not a clip of two')
})

it('gives the same model for the same words, with the clips laid on it', () => {
	const model = acting('tidesworn', { armed: false })
	expect(model).toBe(acting('tidesworn', { armed: false }))
	expect(model.clipsFile).toBe('folk/tidesworn.acting.glb')
	expect(model.hold).toEqual([])
	expect(acting('tidesworn').hold).not.toEqual([])
	expect(actingStrides('tidesworn').Refugee_Walk_1).toBeGreaterThan(0.2)
})

it('draws two who touch nearly as large as each other, and leaves alone who are', () => {
	const [hero, villager] = evened('krakenbride', 'salt_villager_1')
	expect(hero).toBeLessThan(1)
	expect(villager).toBeGreaterThan(1)
	expect(evened('salt_villager_1', 'krakenbride')).toEqual([villager, hero])
	expect(evened('tidesworn', 'cinderhart')).toEqual([1, 1])
})
