/**
 * The triangles, vertices, joints and animations of every `.glb` under a folder, the heaviest first, and how big the file is.
 *
 *     node scripts/modelTriangles.mjs public/models
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const walk = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const p = join(dir, name)
		return statSync(p).isDirectory() ? walk(p) : p.endsWith('.glb') ? [p] : []
	})
const rows = []
for (const file of walk(process.argv[2])) {
	const buf = readFileSync(file)
	const len = buf.readUInt32LE(12)
	const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'))
	let tris = 0,
		verts = 0,
		prims = 0
	for (const mesh of json.meshes ?? [])
		for (const p of mesh.primitives) {
			prims++
			tris += json.accessors[p.indices ?? p.attributes.POSITION].count / 3
			verts += json.accessors[p.attributes.POSITION].count
		}
	const images = (json.images ?? []).map((i) => i.mimeType?.replace('image/', '') ?? i.uri?.split('.').pop()).join(',')
	rows.push([
		file.replace(process.argv[2] + '/', ''),
		Math.round(tris),
		verts,
		prims,
		json.skins?.[0]?.joints.length ?? 0,
		(json.animations ?? []).length,
		(buf.length / 1024).toFixed(0) + 'K',
		images,
		(json.extensionsUsed ?? []).join(',')
	])
}
rows.sort((a, b) => b[1] - a[1])
console.log('file | tris | verts | prims | joints | anims | size | images | ext')
for (const r of rows) console.log(r.join(' | '))
