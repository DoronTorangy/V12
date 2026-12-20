import type { AreaShape } from './areas'
import type { CellLayerDef, CellLayerValue } from './cellLayers'
import type { CommandDef } from './commands'
import { markPatchesStale } from './concealment'
import { defineDebugCommand } from './debugCommands'
import { type Check, Invalid, isObject, number, oneOf, optional, point, string } from './fields'
import { extinguish, FOLIAGE, foliageStyle, foliageStyleProblem, ignite, regrow, ruin } from './foliage'
import type { MapEnvironment } from './map/look'
import { mapInfo } from './names'

/*
 * The debug commands of grass and bushes (the editor's Play here, a game's debug panel): a layer's grass set alight,
 * put out, cut or grown back where it is clicked (`debug.foliage`), the wind turned and made stronger (`debug.wind`),
 * and a layer's styles as the editor has them now put in the place of the game's (`debug.cellStyles`): a style
 * changed while the game plays hides, burns and slows as it says from then on
 */

/**
 * What the foliage brush of the debug tools does where it is used (`debug.foliage`): `ignite` sets the grass alight,
 * `extinguish` puts it out, `cut` cuts it to stubble (`ruin` with `cut`), `regrow` has it grow back
 *
 * @beta
 */
export type FoliageBrushAct = 'ignite' | 'extinguish' | 'cut' | 'regrow'

/**
 * Grass of a layer done something to in a circle, for who may use the debug tools (`FoliageBrushAct`): what the
 * editor's Play here brushes send. A game without the foliage pack, or a layer it has not, is said to the sender and
 * nothing is done
 *
 * @beta
 */
export const foliageCommand = defineDebugCommand(
	'debug.foliage',
	{ act: oneOf('ignite', 'extinguish', 'cut', 'regrow'), layer: string, point, radius: number },
	(world, player, command) => {
		const refuse = (why: string) => world.message(player, { key: 'dataRefused', params: { why } })
		if (!world.registry.assembly?.rules.packs?.some((pack) => pack.id === FOLIAGE)) return refuse('The game has no foliage pack (foliagePack): its grass does not burn or grow')
		if (!world.registry.cellLayers.some((def) => def.id === command.layer)) return refuse(`The game has no layer of cells "${command.layer}"`)
		const shape: AreaShape = { kind: 'circle', x: command.point.x, z: command.point.z, radius: Math.min(Math.max(command.radius, 0.5), 32) }
		try {
			if (command.act === 'ignite') ignite(world, command.layer, shape)
			else if (command.act === 'extinguish') extinguish(world, command.layer, shape)
			else if (command.act === 'cut') ruin(world, command.layer, shape, { how: 'cut' })
			else regrow(world, command.layer, shape)
		} catch (error) {
			refuse(error instanceof Error ? error.message : String(error))
		}
	}
)

/**
 * The world's wind turned and made stronger or weaker (`MapEnvironment.wind`, as the client's `MapWind` says it), eased
 * into on the screens over a second, for who may use the debug tools: the editor's Play here wind dial. What is not
 * given stays as the wind was
 *
 * @beta
 */
export const windCommand = defineDebugCommand('debug.wind', { strength: optional(number), around: optional(number) }, (world, _player, command) => {
	const environment = world.state(mapInfo).environment as (MapEnvironment & { wind?: { around?: number; strength?: number } }) | undefined
	const was = environment?.wind
	const wind = {
		...was,
		around: (((command.around ?? was?.around ?? 0) % 360) + 360) % 360,
		strength: Math.min(Math.max(command.strength ?? was?.strength ?? 0, 0), 1)
	}
	world.setEnvironment({ wind } as Partial<MapEnvironment>, { over: 1 })
})

/** A colour of a value, three numbers of 0 to 1 */
const colour: Check<[number, number, number]> = (value, path) => {
	if (!Array.isArray(value) || value.length !== 3 || !value.every((part) => typeof part === 'number' && part >= 0 && part <= 1))
		throw new Invalid(`${path} is no colour, [r, g, b] from 0 to 1`)
	return [value[0], value[1], value[2]]
}

/** The values of a layer as the editor has them (`CellLayerValue`), each checked: 255 at most, 1 to 255 each, once */
const styleValues: Check<CellLayerValue[]> = (value, path) => {
	if (!Array.isArray(value) || value.length > 255) throw new Invalid(`${path} is a list of at most 255 values`)
	const seen = new Set<number>()
	return value.map((each, i) => {
		const at = `${path}[${i}]`
		if (!isObject(each)) throw new Invalid(`${at} is no value of a layer: { value, name, color?, foliage? }`)
		const n = each.value
		if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > 255 || seen.has(n as number)) throw new Invalid(`${at}.value is a number of 1 to 255, once`)
		seen.add(n as number)
		const out: CellLayerValue = { value: n as number, name: string(each.name, `${at}.name`) }
		if (each.color !== undefined) out.color = colour(each.color, `${at}.color`)
		if (each.foliage !== undefined) {
			const wrong = foliageStyleProblem(each.foliage, `${at}.foliage`)
			if (wrong) throw new Invalid(wrong)
			out.foliage = structuredClone(each.foliage) as CellLayerValue['foliage']
		}
		return out
	})
}

/**
 * A layer's values (its styles: name, colour and rules, `CellLayerValue`) put in the place of what the world's game
 * has, for who may use the debug tools: what the editor's Play here sends as a style is changed while the map plays,
 * the game's values with its data and the map's definitions laid over them. From then on the styles hide, burn and
 * slow as they say: the hiding patches are worked out again, the fire reads them at its next turn, and the ways are
 * weighed again where a style's speed changed or it stops one on foot now and did not (`walkable`), or the other way;
 * the layer painted later in play weighs them too, a layer that slowed nowhere before among them. The ways weigh the
 * ground only in a game whose ground slowed somewhere as the world was made (`hasGroundSpeeds`): in one that did not,
 * a style given a speed here slows who walks on it and not the ways. A layer the game has not is refused. Not kept in
 * a save as such: a save of the map is made with the map's definitions as they are
 *
 * @beta
 */
export const cellStylesCommand = defineDebugCommand('debug.cellStyles', { layer: string, values: styleValues }, (world, player, command) => {
	const { registry } = world
	const at = registry.cellLayers.findIndex((def) => def.id === command.layer)
	if (at < 0) return world.message(player, { key: 'dataRefused', params: { why: `The game has no layer of cells "${command.layer}"` } })
	const was = registry.cellLayers[at]
	const before = { cellLayers: registry.cellLayers, packs: registry.assembly?.rules.packs }
	const values = [...command.values].sort((a, b) => a.value - b.value)
	const now: CellLayerDef = { ...was, values }
	const layers = [...registry.cellLayers]
	layers[at] = now
	// what reads the styles works them out again for another list of layers (concealment, the fire, the ground's speeds)
	registry.cellLayers = layers
	const after = { cellLayers: layers, packs: before.packs }
	// the values whose speed changed, or that stop one on foot now and did not or the other way: the ways weighed again
	// where they are painted, as the ground's speeds read them (`groundSpeed.ts`)
	const ofLayer = was.speed !== undefined && was.speed >= 0 ? was.speed : 1
	const weighed = (game: typeof before, value: number) => {
		const style = foliageStyle(game, command.layer, value)
		if (style?.walkable === false) return -1
		return style?.speed !== undefined && style.speed >= 0 ? style.speed : ofLayer
	}
	const changed = new Uint8Array(256)
	let any = false
	// whether one of them is walked on now and was not, or the other way
	let walkability = false
	for (let value = 1; value < 256; value++) {
		const old = weighed(before, value)
		const current = weighed(after, value)
		if (old !== current) changed[value] = 1
		any ||= old !== current
		walkability ||= old < 0 !== current < 0
	}
	const cells = world.terrain.cells[command.layer]
	if (any && cells) {
		const where: number[] = []
		for (let c = 0; c < cells.length; c++) if (changed[cells[c]]) where.push(c)
		if (where.length) {
			world.nav.groundChanged?.(where, walkability)
			world.sidePaths?.groundChanged(where, walkability)
		}
	}
	// the hiding patches worked out again at the next ask; a burning cell of a style that no longer burns goes on as it
	// was lit, the fire reading the styles anew as it next tries to spread
	markPatchesStale(world, command.layer)
})

/**
 * The debug commands of grass and bushes, which every game has: they go through only for who may use them
 *
 * @beta
 */
export const foliageDebugCommands: CommandDef[] = [foliageCommand, windCommand, cellStylesCommand] as unknown as CommandDef[]
