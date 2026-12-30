/** How high a model of the game's stands, read from its file: for what must lie low, or lie on what lies there already */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MODELS = join(import.meta.dirname, '../../../public/models')
const known = new Map<string, { top: number; most: number }>()

/**
 * How high it is over what it stands on, as it was made: its highest point (`top`), and the height nearly all of it is under (`most`: a hand or
 * a spike that stands up is left out). For models whose corners are in metres (`art/duel`)
 */
export function heightOf(model: string): { top: number; most: number } {
	const kept = known.get(model)
	if (kept) return kept
	const file = readFileSync(join(MODELS, `${model}.glb`))
	const said = file.readUInt32LE(12)
	const json = JSON.parse(file.toString('utf8', 20, 20 + said)) as {
		meshes: { primitives: { attributes: { POSITION: number } }[] }[]
		accessors: { bufferView: number; byteOffset?: number; count: number }[]
		bufferViews: { byteOffset?: number; byteStride?: number }[]
	}
	const accessor = json.accessors[json.meshes[0].primitives[0].attributes.POSITION]
	const view = json.bufferViews[accessor.bufferView]
	const start = 20 + said + 8 + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
	const highs = Array.from({ length: accessor.count }, (_, i) => file.readFloatLE(start + i * (view.byteStride ?? 12) + 4)).sort((a, b) => a - b)
	const made = { top: highs[highs.length - 1], most: highs[Math.floor(highs.length * 0.93)] }
	known.set(model, made)
	return made
}
