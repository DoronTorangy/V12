/** The unit types a mission speaks of anywhere: on its map, in its code, its films and its looks (a type's name in quotes, or as a key) */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap } from '@v12-engine/engine'

const SRC = join(import.meta.dirname, '../../src')

function filesUnder(path: string): string[] {
	const own = existsSync(`${path}.ts`) ? [`${path}.ts`] : []
	if (!existsSync(path)) return own
	const inside = readdirSync(path, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'))
	return [...own, ...inside.map((file) => join(path, file))]
}

export function castOf(mission: string, map: GameMap, types: ReadonlySet<string>): string[] {
	const code = ['game/missions', 'cinematics', 'look']
		.flatMap((folder) => filesUnder(join(SRC, folder, mission)))
		.map((file) => readFileSync(file, 'utf8'))
	const words = code.join('\n').matchAll(/'([a-z]\w+)'|\b([a-z]\w+)\s*:/g)
	const named = [...words].map(([, quoted, key]) => quoted ?? key)
	const stands = [...map.objects.map(({ type }) => type), ...(map.camps ?? []).flatMap(({ units }) => units)]
	return [...new Set([...named, ...stands])].filter((type) => types.has(type)).sort()
}
