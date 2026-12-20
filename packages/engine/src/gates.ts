import { defineComponent } from './components'
import { defineEngineEvent } from './events'
import type { MapDoodad } from './map'
import { mapInfo } from './names'
import type { World } from './world'

/**
 * Which gates of the map are open, by name: kept with the world and in its save
 *
 * @internal
 */
export const gateStates = defineComponent<Record<string, boolean>>({ id: 'core.gates', default: () => ({}) })

/**
 * A gate opened or shut while the game runs: every screen hears it, to draw it open or shut
 *
 * @beta
 */
export const gateChanged = defineEngineEvent<{ name: string; open: boolean }>({ id: 'core.gateChanged', replicate: 'everyone' })

/** Obstacles of gates are kept apart from those of buildings, which go by entity id */
const GATE_KEYS = 1_000_000_000

const gatesOf = (world: World): MapDoodad[] => world.map.doodads.filter((doodad) => doodad.gate && doodad.name && doodad.radius)

/** What a shut gate keeps nothing from walking through: the square around it, as far as it reaches */
function shut(world: World, gate: MapDoodad): void {
	if (!world.nav.addObstacle(GATE_KEYS + gate.id, { x: gate.x, z: gate.z, hw: gate.radius!, hd: gate.radius! }))
		world.log.warn('navigation', `There is no room for another obstacle: the gate ${gate.name} does not block the way`, { gate: gate.id })
}

/**
 * Puts the gates of the map in the world as they are: shut ones in the way of what walks. When the world is made from
 * the map, and again when it is loaded from a save, which keeps which are open but not the obstacles
 */
export function setUpGates(world: World): void {
	const gates = gatesOf(world)
	// a world without gates keeps nothing of them
	if (!gates.length) return
	const states = world.state(gateStates)
	for (const gate of gates) {
		const open = states[gate.name!] ?? gate.open ?? false
		states[gate.name!] = open
		if (!open) shut(world, gate)
	}
	world.setState(gateStates, states)
}

/**
 * Whether a gate of the map is open, by its name. Nothing for a name that is no gate
 *
 * @beta
 */
export function isGateOpen(world: World, name: string): boolean | undefined {
	return world.state(gateStates)[name]
}

/**
 * Opens or shuts a gate of the map by its name, while the game runs: what walks goes through it or around, and every
 * screen draws it so (`gateChanged`). False when the map has no gate by that name
 *
 * @beta
 */
export function setGate(world: World, name: string, open: boolean): boolean {
	const gate = gatesOf(world).find((doodad) => doodad.name === name)
	if (!gate) return false
	const states = world.state(gateStates)
	if (states[name] === open) return true
	world.setState(gateStates, { ...states, [name]: open })
	if (open) world.nav.removeObstacle(GATE_KEYS + gate.id)
	else shut(world, gate)
	// the map as screens that join later are given it
	const info = world.state(mapInfo)
	world.setState(mapInfo, { ...info, doodads: (info.doodads ?? []).map((doodad) => (doodad.id === gate.id ? { ...doodad, open } : doodad)) })
	world.events.emit(gateChanged, { name, open })
	return true
}
