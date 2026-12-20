/**
 * A Mixamo character and its clips, as downloaded (FBX), made one GLB for a game: the character's mesh and skeleton
 * with every clip on it, each named after its file, its pictures as WebP no bigger than `--texture` pixels, its keys
 * thinned where nothing moves. What the clips carry of moving the body about the ground (the hips walking off) is taken
 * out: the game moves the unit, the clip moves its limbs. Its height is kept, so a jump still rises and a fall falls.
 *
 *   node scripts/mixamo.mjs <folder> <out.glb> [--character <file.fbx>] [--texture 1024] [--lift 1] [--fbx2gltf <path>]
 *
 * `--lift` brightens its colour pictures so many times: a character of black plate, all but black at dusk, lifted 2.5
 *
 * `<folder>` holds the character (`--character`, else the biggest FBX: the one with its mesh) and its clips, each an
 * FBX of the same skeleton, with skin or without (a pack's zip, unzipped, is such a folder). A clip's name is its file's
 * without `.fbx`, put in lower case, with what is not a letter or a digit a `_`: `Sword And Shield Slash (2).fbx` is
 * `sword_and_shield_slash_2`. FBX is read by FBX2glTF (`npm i fbx2gltf`, or `--fbx2gltf` its program): an x86 program on
 * a Mac, which runs under Rosetta
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'

const USAGE = 'usage: node scripts/mixamo.mjs <folder> <out.glb> [--character <file.fbx>] [--texture 1024] [--lift 1] [--fbx2gltf <path>]'

/** The bone whose ground moves are taken out of every clip: Mixamo's root */
const ROOT = /(^|:)Hips$/

/** What it was asked */
function parse(args) {
	const positional = []
	const options = { texture: 1024 }
	for (let i = 0; i < args.length; i++) {
		if (args[i] === '--character' || args[i] === '--fbx2gltf') options[args[i].slice(2)] = args[++i]
		else if (args[i] === '--texture' || args[i] === '--lift') options[args[i].slice(2)] = Number(args[++i])
		else positional.push(args[i])
	}
	if (positional.length !== 2) throw new Error(USAGE)
	return { folder: resolve(positional[0]), out: resolve(positional[1]), ...options }
}

/** The FBX2glTF program: the one given, else the `fbx2gltf` package's for this machine */
function converter(given) {
	if (given) return resolve(given)
	try {
		const binaries = join(dirname(createRequire(import.meta.url).resolve('fbx2gltf/package.json')), 'bin')
		const system = { darwin: 'Darwin', linux: 'Linux', win32: 'Windows_NT' }[process.platform]
		return join(binaries, system, process.platform === 'win32' ? 'FBX2glTF.exe' : 'FBX2glTF')
	} catch {
		throw new Error('FBX needs FBX2glTF: npm i fbx2gltf, or --fbx2gltf <its program>')
	}
}

/** A clip's name, from its file's */
export const clipName = (file) =>
	basename(file, '.fbx')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '')

/** An FBX made a GLB in `scratch`, read */
async function read(io, program, fbx, scratch) {
	const out = join(scratch, `${clipName(fbx)}-${statSync(fbx).size}`)
	execFileSync(program, ['--binary', '--input', fbx, '--output', out], { stdio: 'pipe' })
	return io.read(`${out}.glb`)
}

/**
 * Mixamo's materials as a game lights them: FBX2glTF makes their Phong 40% metal, which shows black where nothing
 * is reflected, and some an emissive of full white with nothing to say where, which glows all over. Made not metal,
 * as rough as cloth and leather, and lit only where a picture of the material says so
 */
function asLit(document) {
	for (const material of document.getRoot().listMaterials()) {
		material.setMetallicFactor(0)
		material.setRoughnessFactor(Math.max(material.getRoughnessFactor(), 0.75))
		if (!material.getEmissiveTexture()) material.setEmissiveFactor([0, 0, 0])
	}
}

/** The ground moves of the root taken out of a clip: its translation kept at where it starts, but for its height */
function stayInPlace(animation) {
	for (const channel of animation.listChannels()) {
		if (channel.getTargetPath() !== 'translation' || !ROOT.test(channel.getTargetNode()?.getName() ?? '')) continue
		const output = channel.getSampler().getOutput()
		const values = output.getArray().slice()
		const [x, , z] = [values[0], values[1], values[2]]
		for (let i = 0; i < values.length; i += 3) {
			values[i] = x
			values[i + 2] = z
		}
		output.setArray(values)
	}
}

/**
 * A clip of another document (the same skeleton) put on the character as `name`: each of its channels on the
 * character's bone of the same name, its keys copied. Channels of bones the character has not are left out
 */
function addClip(into, from, name) {
	const bones = new Map(
		into
			.getRoot()
			.listNodes()
			.map((node) => [node.getName(), node])
	)
	const buffer = into.getRoot().listBuffers()[0]
	const made = into.createAnimation(name)
	let channels = 0
	for (const animation of from.getRoot().listAnimations()) {
		for (const channel of animation.listChannels()) {
			const bone = bones.get(channel.getTargetNode()?.getName() ?? '')
			if (!bone) continue
			const sampler = channel.getSampler()
			const copy = (accessor) => into.createAccessor().setType(accessor.getType()).setArray(accessor.getArray().slice()).setBuffer(buffer)
			const copied = into
				.createAnimationSampler()
				.setInput(copy(sampler.getInput()))
				.setOutput(copy(sampler.getOutput()))
				.setInterpolation(sampler.getInterpolation())
			made.addSampler(copied).addChannel(into.createAnimationChannel().setTargetNode(bone).setTargetPath(channel.getTargetPath()).setSampler(copied))
			channels++
		}
	}
	stayInPlace(made)
	return channels
}

/** Its colour pictures made `lift` times as bright */
async function lifted(document, lift) {
	const done = new Set()
	for (const material of document.getRoot().listMaterials()) {
		const texture = material.getBaseColorTexture()
		if (!texture || done.has(texture)) continue
		done.add(texture)
		const image = await sharp(Buffer.from(texture.getImage())).modulate({ brightness: lift }).png().toBuffer()
		texture.setImage(new Uint8Array(image)).setMimeType('image/png')
	}
}

export async function main(args) {
	const { folder, out, character: asked, texture, lift, fbx2gltf } = parse(args)
	const program = converter(fbx2gltf)
	const files = readdirSync(folder)
		.filter((file) => file.toLowerCase().endsWith('.fbx'))
		.map((file) => join(folder, file))
	if (!files.length) throw new Error(`${folder} has no FBX`)
	const character = asked ? resolve(folder, asked) : files.reduce((big, file) => (statSync(file).size > statSync(big).size ? file : big))
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
	const scratch = mkdtempSync(join(tmpdir(), 'v12-mixamo-'))
	try {
		const document = await read(io, program, character, scratch)
		// the character's own clip (a T-pose of no length, or the clip it was downloaded with) is not one of the game's
		for (const animation of document.getRoot().listAnimations()) animation.dispose()
		const names = new Set()
		for (const file of files.filter((each) => each !== character).sort()) {
			const name = clipName(file)
			if (names.has(name)) throw new Error(`Two clips would be named ${name}: rename one of their files`)
			names.add(name)
			const channels = addClip(document, await read(io, program, file, scratch), name)
			if (!channels) console.warn(`${basename(file)}: none of its bones are the character's, left out`)
		}
		asLit(document)
		if (lift && lift !== 1) await lifted(document, lift)
		await document.transform(
			resample(),
			dedup(),
			prune({ keepLeaves: true }),
			textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texture, texture], quality: 82 })
		)
		mkdirSync(dirname(out), { recursive: true })
		await io.write(out, document)
		console.log(`${basename(out)}: ${names.size} clips, ${Math.round(statSync(out).size / 1024)} KB`)
	} finally {
		rmSync(scratch, { recursive: true, force: true })
	}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	main(process.argv.slice(2)).catch((error) => {
		console.error(error.message)
		process.exit(1)
	})
}
