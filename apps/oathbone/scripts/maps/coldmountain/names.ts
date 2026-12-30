/** The points and regions the mission and its films read */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { camera, circle, point, rect, region } from '../lib'
import { AT, thinIce } from './land'
import type { Ways } from './ways'

/** Where the vents stand: one on each way up, one behind each camp */
export const VENTS: Vec2[] = [{ x: 131, z: 97 }, { x: 41, z: 119 }, AT.tunnelVent, { x: 157, z: 157 }, { x: 82, z: 157 }]
/** Where the people of Ashfoot sit round fires that have gone out */
export const HEARTHS: Vec2[] = [
	{ x: 99, z: 99 },
	{ x: 123, z: 108 },
	{ x: 120, z: 92 }
]
/** Where the lamps of the last fight stand, and where the children are while it goes on */
export const LAMPS: Vec2[] = [
	{ x: 96, z: 180 },
	{ x: 128, z: 180 },
	{ x: 112, z: 173 }
]
export const NURSERIES: Vec2[] = [
	{ x: 95.5, z: 190 },
	{ x: 128.5, z: 190 }
]

const POINTS: Record<string, Vec2> = {
	ashfoot: AT.ashfoot,
	beforeGate: { x: 112, z: 118 },
	behindGate: { x: 112, z: 139 },
	court: AT.court,
	lakehead: { x: 54, z: 120 },
	tunnelMouth: AT.tunnelMouth,
	sleepers: AT.sleepers,
	tunnelEnd: AT.tunnelEnd,
	shelf: { x: 112, z: 178 },
	kilnMouth: { x: 112, z: 192 },
	fromWest: { x: 96, z: 176 },
	fromEast: { x: 129, z: 177 },
	fromSouth: { x: 112, z: 164 },
	beforeCamp: { x: 110, z: 68 }
}

export const NAMES = [
	...Object.keys(POINTS),
	...VENTS.map((_, i) => `vent${i + 1}`),
	...HEARTHS.map((_, i) => `hearth${i + 1}`),
	...LAMPS.map((_, i) => `lamp${i + 1}`),
	...thinIce.map(({ name }) => name),
	...['camp', 'cinderyard', 'mothcamp', 'home', 'cinderhall', 'mothhall', 'orsen', 'vaela', 'torrun', 'sylie'],
	...['shelf', 'yards', 'gateApproach', 'kilnApproach', 'sleepersHollow', 'ashfootGround'],
	...['road', 'crown', 'lakeside', 'lakehead', 'silkway', 'oldrail', 'yardway', 'tunnel']
]

export function named(map: GameMap, _laid: Ways): void {
	for (const [name, at] of Object.entries(POINTS)) point(map, name, at)
	for (const [i, at] of VENTS.entries()) point(map, `vent${i + 1}`, at)
	for (const [i, at] of HEARTHS.entries()) {
		point(map, `hearth${i + 1}`, at)
		region(map, `hearthside${i + 1}`, circle(at.x, at.z, 5))
	}
	for (const [i, at] of LAMPS.entries()) point(map, `lamp${i + 1}`, at)
	for (const { name, x, z, radius } of thinIce) region(map, name, circle(x, z, radius))
	region(map, 'ashfootGround', circle(AT.ashfoot.x, AT.ashfoot.z, 20))
	region(map, 'gateApproach', circle(112, 119, 9))
	region(map, 'yards', rect(112, 153, 140, 30))
	region(map, 'kilnApproach', circle(AT.kiln.x, 178, 13))
	region(map, 'sleepersHollow', circle(AT.sleepers.x, AT.sleepers.z, 8))
	camera(map, 'above', { x: 112, z: 112, distance: 60, yaw: 0, pitch: 0.95 })
}
