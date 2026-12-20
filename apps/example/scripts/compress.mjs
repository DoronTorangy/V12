/**
 * `npm run compress -- <model or folder> <out> [--meshes meshopt|draco|none] [--textures webp|ktx2|none]`: smaller
 * models (S42). Packs the meshes of each .glb (meshopt, the default; or Draco) and its textures (WebP, the default; or
 * KTX2, which the graphics card keeps packed too), and writes it under `out` at the same path. Babylon reads each, with
 * a decoder it loads the first time (`setDecoders` in `@v12-engine/client` says where those are; Babylon's CDN otherwise).
 *
 * Draco needs `npm i -D draco3dgltf`, and KTX2 the `toktx` command of KTX-Software (github.com/KhronosGroup/KTX-Software),
 * which this asks for when it is used and not there. meshopt and WebP need nothing more.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { draco, listTextureSlots, meshopt, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const USAGE = 'usage: npm run compress -- <model or folder> <out> [--meshes meshopt|draco|none] [--textures webp|ktx2|none]'

/** What it was asked: where from, where to, and how */
function parse(args) {
	const positional = []
	const options = { meshes: 'meshopt', textures: 'webp' }
	for (let i = 0; i < args.length; i++) {
		if (args[i] === '--meshes' || args[i] === '--textures') options[args[i].slice(2)] = args[++i]
		else positional.push(args[i])
	}
	if (positional.length !== 2) throw new Error(USAGE)
	if (!['meshopt', 'draco', 'none'].includes(options.meshes)) throw new Error(`--meshes is meshopt, draco or none, not ${options.meshes}`)
	if (!['webp', 'ktx2', 'none'].includes(options.textures)) throw new Error(`--textures is webp, ktx2 or none, not ${options.textures}`)
	return { from: positional[0], to: positional[1], ...options }
}

/** The .glb files under a folder, or the one file */
function modelsIn(path) {
	if (!statSync(path).isDirectory()) return [path]
	return readdirSync(path, { recursive: true })
		.map((name) => join(path, String(name)))
		.filter((file) => file.endsWith('.glb'))
		.sort()
}

/** The textures of a model as KTX2 (UASTC, with mipmaps), through `toktx`: colours as sRGB, the rest as data */
function toKtx2(document) {
	try {
		execFileSync('toktx', ['--version'], { stdio: 'pipe' })
	} catch {
		throw new Error('KTX2 needs the toktx command of KTX-Software: github.com/KhronosGroup/KTX-Software/releases')
	}
	const folder = mkdtempSync(join(tmpdir(), 'vg-ktx2-'))
	try {
		document
			.getRoot()
			.listTextures()
			.forEach((texture, i) => {
				if (texture.getMimeType() === 'image/ktx2') return
				const colour = listTextureSlots(texture).some((slot) => /baseColor|emissive|diffuse/i.test(slot))
				const input = join(folder, `${i}.png`)
				const output = join(folder, `${i}.ktx2`)
				writeFileSync(input, texture.getImage())
				execFileSync(
					'toktx',
					['--t2', '--encode', 'uastc', '--zcmp', '18', '--genmipmap', '--assign_oetf', colour ? 'srgb' : 'linear', output, input],
					{
						stdio: 'pipe'
					}
				)
				texture
					.setImage(readFileSync(output))
					.setMimeType('image/ktx2')
					.setURI(texture.getURI().replace(/\.[^.]*$/, '') + '.ktx2')
			})
		document.createExtension(KHRTextureBasisu).setRequired(true)
	} finally {
		rmSync(folder, { recursive: true, force: true })
	}
}

/** Makes the models smaller, and says by how much. 0 when all went well */
export async function main(args) {
	const { from, to, meshes, textures } = parse(args)
	await MeshoptEncoder.ready
	const io = new NodeIO()
		.registerExtensions(ALL_EXTENSIONS)
		.registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
	if (meshes === 'draco') {
		let draco3d
		try {
			draco3d = (await import('draco3dgltf')).default
		} catch {
			throw new Error('Draco needs draco3dgltf: npm i -D draco3dgltf')
		}
		io.registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() })
	}
	const files = modelsIn(from)
	if (!files.length) throw new Error(`There is no .glb in ${from}`)
	const single = !statSync(from).isDirectory()
	let before = 0
	let after = 0
	for (const file of files) {
		const document = await io.read(file)
		document.setLogger(new Logger(Logger.Verbosity.WARN))
		if (textures === 'webp') await document.transform(textureCompress({ encoder: sharp, targetFormat: 'webp' }))
		if (textures === 'ktx2') toKtx2(document)
		if (meshes === 'meshopt') await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
		if (meshes === 'draco') await document.transform(draco())
		const out = single ? (to.endsWith('.glb') ? to : join(to, file.split(/[\\/]/).pop())) : join(to, relative(from, file))
		mkdirSync(dirname(out), { recursive: true })
		await io.write(out, document)
		const [was, is] = [statSync(file).size, statSync(out).size]
		before += was
		after += is
		const shown = relative(process.cwd(), out)
		console.log(`${shown.startsWith('..') ? out : shown}: ${kb(was)} → ${kb(is)}`)
	}
	console.log(`${files.length} model${files.length === 1 ? '' : 's'}: ${kb(before)} → ${kb(after)} (${Math.round((100 * after) / before)}%)`)
	return 0
}

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	// the paths it is given are where npm was run from, not this workspace's folder
	if (process.env.INIT_CWD) process.chdir(process.env.INIT_CWD)
	main(process.argv.slice(2)).then(
		(code) => (process.exitCode = code),
		(error) => {
			console.error(error instanceof Error ? error.message : error)
			process.exitCode = 1
		}
	)
}
