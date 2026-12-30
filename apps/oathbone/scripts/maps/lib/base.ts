/** Where a camp of a race is built: its start, its goldvein, open ground to build on, and a wood behind that can be felled */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { type Field, disc, ease } from './fields'
import { fellableIn, wood } from './growth'
import { keep } from './keep'
import { flatten } from './land'
import { neutral, point } from './map'
import type { WoodKind } from './plants'

export interface BaseOptions {
	/** Its points are named by it: `<name>` where its hall stands, `<name>-gold` at its vein */
	name: string
	at: Vec2
	/** Where its back is, in degrees: 0 up the play camera's screen (+z), 90 right (+x). The vein and the wood lie there, its gate opposite */
	back: number
	/** What wood stands behind it. None when left out: grow one there yourself, its trees near the base are fellable all the same */
	wood?: WoodKind
	/** How far from its middle is open ground: 15 cells when left out, room for a hall and a dozen buildings */
	radius?: number
	gold?: number
}

/**
 * Lays a base's ground: flat and free of scenery, the vein nine cells behind the hall's middle, and round its back a belt
 * of trees that are the rules' own (`tree`), of the same models and as thick as the wood they stand in. Call it before the
 * woods round it are grown: any `wood` that reaches the belt gives fellable trees there
 */
export function base(map: GameMap, options: BaseOptions): { hall: Vec2; gold: Vec2; belt: Field } {
	const { name, at, radius = 15 } = options
	const turn = (options.back * Math.PI) / 180
	const [bx, bz] = [Math.sin(turn), Math.cos(turn)]
	flatten(map, at, radius, { edge: 9 })
	keep(map, disc(at.x, at.z, radius, 1), 'open')
	const hall = point(map, name, { x: Math.round(at.x), z: Math.round(at.z) }, turn + Math.PI)
	const vein = neutral(map, 'goldvein', { x: at.x + bx * 9.5, z: at.z + bz * 9.5 })
	if (options.gold) vein.amount = options.gold
	const gold = point(map, `${name}-gold`, vein)
	// nothing at all between the hall and the vein, where the workers go to and fro
	keep(map, disc((hall.x + gold.x) / 2, (hall.z + gold.z) / 2, 7, 1), 'bare')
	// the belt: seven cells deep, round the half of the base that is its back
	const belt: Field = (x, z) => {
		const away = Math.hypot(x - at.x, z - at.z)
		const behind = ((x - at.x) * bx + (z - at.z) * bz) / (away || 1)
		return Math.min(ease(radius - 1, radius + 1.5, away) * ease(radius + 9, radius + 6, away), ease(-0.35, 0.05, behind))
	}
	fellableIn(map, belt)
	if (options.wood) wood(map, belt, options.wood, { density: 3, glades: 0, seed: 500 + map.objects.length })
	return { hall, gold, belt }
}
