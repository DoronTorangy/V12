/**
 * The files of clips for films (`<id>.acting.glb`) cut down to what the films really play, for when they are all written. A clip stays where its
 * name stands in quotes somewhere in the films (`Rise_Dead_${n}` keeps all that begin so), where a gesture of a line is it, and with it the other
 * of its pair. Until then everybody keeps all: a file cut lacks the rest until it is baked again (`art/acting.py -- <id>`)
 *
 *   npm run filmed -w folk                  what would stay, and how big the files would be
 *   npm run filmed -w folk -- --cut         cuts them
 *   npm run filmed -w folk -- --films <a folder> [--films <another>]   films elsewhere than in apps/oathbone/src
 */
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'
import { actingClips } from '../src/acting'

const { values: asked } = parseArgs({ options: { cut: { type: 'boolean', default: false }, films: { type: 'string', multiple: true } } })
const films = asked.films ?? [fileURLToPath(new URL('../../../apps/oathbone/src', import.meta.url))]
const folder = fileURLToPath(new URL('../public/models/folk/', import.meta.url))

/** What the kit has another word for (`CLIP_OF` in the films' kit) */
const OTHER_WORDS: Record<string, string> = { heed: 'Listen' }
const ALWAYS = ['Free_Idle']
/** The kinds of numbers in these files, in bytes: times, places, turns */
const BYTES = { SCALAR: 4, VEC3: 12, VEC4: 8 }

interface Accessor {
	byteOffset: number
	count: number
	type: keyof typeof BYTES
}
interface Animation {
	name: string
	channels: unknown[]
	samplers: { input: number; output: number }[]
}
interface Told {
	animations: Animation[]
	accessors: Accessor[]
	bufferViews: { buffer: number; byteOffset: number; byteLength: number }[]
	buffers: { byteLength: number }[]
}

/** The clips that the films name */
function named(): Set<string> {
	const all = Object.keys(actingClips)
	const found = new Set<string>()
	const take = (word: string) => {
		const upper = (OTHER_WORDS[word] ?? word).replace(/^./, (first) => first.toUpperCase())
		for (const clip of [word, `Talk_${upper}`, `Free_${upper}`]) if (clip in actingClips) found.add(clip)
	}
	const files = films.flatMap((from) => readdirSync(from, { recursive: true, encoding: 'utf8' }).map((file) => join(from, file)))
	for (const file of files.filter((each) => each.endsWith('.ts'))) {
		const text = readFileSync(file, 'utf8')
		for (const [, , word] of text.matchAll(/(['"`])(\w+)\1/g)) take(word)
		for (const [, begins] of text.matchAll(/`(\w+_)\$\{/g))
			if (!/^(Talk|Free)_$/.test(begins)) all.filter((clip) => clip.startsWith(begins)).forEach(take)
	}
	ALWAYS.forEach(take)
	for (const [clip, { pair }] of Object.entries(actingClips)) {
		if (pair && (found.has(clip) || found.has(pair.other))) found.add(clip).add(pair.other)
	}
	return found
}

/** A file with these clips of it alone */
function cut(file: Buffer, keep: ReadonlySet<string>): { file: Buffer; clips: number } {
	const long = file.readUInt32LE(12)
	const told = JSON.parse(file.subarray(20, 20 + long).toString()) as Told
	const numbers = file.subarray(20 + long + 8)
	const accessors: Accessor[] = []
	const parts: Buffer[] = []
	const moved = new Map<number, number>()
	let end = 0
	const move = (index: number) => {
		const there = moved.get(index)
		if (there !== undefined) return there
		const accessor = told.accessors[index]
		const bytes = accessor.count * BYTES[accessor.type]
		parts.push(numbers.subarray(accessor.byteOffset, accessor.byteOffset + bytes))
		moved.set(index, accessors.push({ ...accessor, byteOffset: end }) - 1)
		end += bytes
		return accessors.length - 1
	}
	const animations = told.animations.filter(({ name }) => keep.has(name))
	for (const { samplers } of animations) {
		for (const sampler of samplers) {
			sampler.input = move(sampler.input)
			sampler.output = move(sampler.output)
		}
	}
	const said = JSON.stringify({
		...told,
		animations,
		accessors,
		bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: end }],
		buffers: [{ byteLength: end }]
	})
	const words = Buffer.from(said.padEnd(said.length + ((4 - (Buffer.byteLength(said) % 4)) % 4)))
	const head = Buffer.alloc(20)
	head.write('glTF')
	head.writeUInt32LE(2, 4)
	head.writeUInt32LE(28 + words.length + end, 8)
	head.writeUInt32LE(words.length, 12)
	head.write('JSON', 16)
	const before = Buffer.alloc(8)
	before.writeUInt32LE(end)
	before.write('BIN\0', 4)
	return { file: Buffer.concat([head, words, before, ...parts]), clips: animations.length }
}

const keep = named()
console.log(`${keep.size} of ${Object.keys(actingClips).length} clips are named by the films:\n${[...keep].sort().join(' ')}\n`)
let [was, is] = [0, 0]
for (const name of readdirSync(folder).filter((each) => each.endsWith('.acting.glb'))) {
	const path = join(folder, name)
	const packed = readFileSync(path)
	const made = cut(packed[0] === 0x1f ? gunzipSync(packed) : packed, keep)
	const file = gzipSync(made.file, { level: 9 })
	was += packed.length
	is += file.length
	console.log(`${name.padEnd(28)} ${made.clips} clips, ${Math.round(packed.length / 1024)} → ${Math.round(file.length / 1024)} KB`)
	if (!asked.cut) continue
	writeFileSync(`${path}.new`, file)
	renameSync(`${path}.new`, path)
}
console.log(`${(was / 1e6).toFixed(1)} → ${(is / 1e6).toFixed(1)} MB${asked.cut ? '' : ' (nothing was written: --cut does it)'}`)
