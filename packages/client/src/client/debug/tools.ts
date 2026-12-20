/**
 * What the debug panel's tools say (`client.debugTools`): what a click on the map spawns or plays, the effects it lists,
 * the cheats it switches. Types alone
 */
import type { PlayerId, Vec2 } from '@v12-engine/engine'
import type { FxParams } from '#client/client/fx/types'

/**
 * Debug tool: what the next click on the map creates
 *
 * @beta
 */
export interface SpawnTool {
	/** The player the spawned unit belongs to */
	player: PlayerId
	/** The unit type name to spawn, as `UnitTypeDef` keys it */
	unitType: string
	/** A prefab of the game's put down in place of `unitType`, which is then not read (`world.spawnPrefab`; not with a `brush`) */
	prefab?: string
	/** Units only */
	count: number
	/** Makes it a brush of this radius: dragging fills the circle, for things that stand on the grid like trees */
	brush?: number
	/** What is invisible, like a ward, is out of sight from the start instead of after a moment */
	hidden?: boolean
}

/**
 * Where the debug panel plays an effect (`DebugTools.playFx`): on each unit selected (it follows them), where the
 * camera looks, or at a place of the map
 *
 * @beta
 */
export type FxLaunchAt = 'selected' | 'focus' | Vec2

/**
 * An effect the debug panel can play (`DebugTools.fxOptions`): the game's by name, then every ready-made one
 * (`preset:` before its name)
 *
 * @beta
 */
export interface FxOption {
	/** What it is played by: the game's name, or `preset:` and the ready-made one's */
	value: string
	/** Its name, as listed */
	label: string
	/** Where it comes from: the game's, or ready-made */
	detail: string
	/** What it is found by in the panel's search */
	words: string
}

/**
 * What the next click on the map plays (`DebugTools.setFxTool`)
 *
 * @beta
 */
export interface FxTool {
	/** The effect, as `fxOptions` names it */
	fx: string
	/** Its knobs, over the effect's own */
	params?: FxParams
}

/**
 * A switch for trying things out (`DebugTools.cheat`, the `debug.cheat` command): abilities used again at once, abilities
 * that cost no mana, the units of those who may use the debug tools unharmed
 *
 * @beta
 */
export type DebugCheat = 'noCooldowns' | 'noManaCosts' | 'invulnerable'
