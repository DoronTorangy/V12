#!/usr/bin/env node
/**
 * The Beacon Tor as a mountain (`b2-06-moot`, `book-two.md` §11): the snow mountain's model (`public/models/nature/
 * snow_mountain.glb`) seen from above, the height of its highest triangle over each point of a grid, written as the
 * heights the map script lays on the ground (`scripts/maps/snow-mountain.json`): `size` points a side over its
 * footprint, in its metres, a hundredth of a metre each.
 *
 *     node scripts/mountain.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/functions'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const SIZE = 161

const document = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(join(project, 'public/models/nature/snow_mountain.glb'))
const { min, max } = getBounds(document.getRoot().listScenes()[0])
const heights = new Float32Array(SIZE * SIZE).fill(0)
/** A point of the grid, of a point of the model */
const gridOf = ([x, y, z]) => [((x - min[0]) / (max[0] - min[0])) * (SIZE - 1), y - min[1], ((z - min[2]) / (max[2] - min[2])) * (SIZE - 1)]
const apply = (m, [x, y, z]) => [
	m[0] * x + m[4] * y + m[8] * z + m[12],
	m[1] * x + m[5] * y + m[9] * z + m[13],
	m[2] * x + m[6] * y + m[10] * z + m[14]
]
for (const node of document.getRoot().listNodes()) {
	const mesh = node.getMesh()
	if (!mesh) continue
	const matrix = node.getWorldMatrix()
	for (const primitive of mesh.listPrimitives()) {
		const position = primitive.getAttribute('POSITION')
		const indices = primitive.getIndices()
		const points = Array.from({ length: position.getCount() }, (_, i) => gridOf(apply(matrix, position.getElement(i, []))))
		const count = indices ? indices.getCount() : position.getCount()
		for (let k = 0; k < count; k += 3) {
			const [a, b, c] = [0, 1, 2].map((j) => points[indices ? indices.getScalar(k + j) : k + j])
			const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
			if (Math.abs(d) < 1e-9) continue
			const [x0, x1] = [Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0], c[0])))]
			const [z0, z1] = [Math.max(0, Math.floor(Math.min(a[2], b[2], c[2]))), Math.min(SIZE - 1, Math.ceil(Math.max(a[2], b[2], c[2])))]
			for (let z = z0; z <= z1; z++)
				for (let x = x0; x <= x1; x++) {
					const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d
					const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
					if (u < -0.001 || v < -0.001 || u + v > 1.001) continue
					const y = u * a[1] + v * b[1] + (1 - u - v) * c[1]
					if (y > heights[z * SIZE + x]) heights[z * SIZE + x] = y
				}
		}
	}
}
const metres = [max[0] - min[0], max[2] - min[2]].map((each) => Math.round(each * 100) / 100)
writeFileSync(
	join(project, 'scripts/maps/snow-mountain.json'),
	`${JSON.stringify({ size: SIZE, metres, heights: Array.from(heights, (h) => Math.round(h * 100) / 100) })}\n`
)
console.log(`snow-mountain.json: ${SIZE}×${SIZE} over ${metres.join('×')} m, highest ${Math.max(...heights).toFixed(1)} m`)
