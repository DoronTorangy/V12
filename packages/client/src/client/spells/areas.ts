/**
 * The ground an ability covers, as the screen for abilities draws it (`AbilityScreen`, `lite/spells/screen.ts`): an
 * area as told (`AreaState`) as an aim's shape and its two ends, and the ground a cast covers as it winds up. No
 * Babylon here: the client's screen and the lite one's share it
 */
import { type AbilityDef, type AimShape, type AreaState, aimOf, anyEffect, declaredAt, effectAt, type Vec2 } from '@v12-engine/engine'

/** The aim shape of an area as told (`AreaState`) */
export function areaShape(area: AreaState): AimShape {
	const { shape, radius } = area
	const length = area.length ?? 0
	const width = area.width ?? 1
	const angle = area.angle ?? 0
	switch (shape) {
		case 'circle':
			return { shape, radius }
		case 'ring':
			return { shape, radius, width }
		case 'cone':
			return { shape, length, angle }
		case 'arc':
			return { shape, radius, angle, width }
		default:
			return { shape, length, width }
	}
}

/** Where a shape is drawn from and to, as `AimIndicator` aims it, for one laid at a place the way it faces */
export function areaEnds(area: Pick<AreaState, 'shape' | 'x' | 'z' | 'heading'>): { from: Vec2; to: Vec2 } {
	const dx = Math.sin(area.heading)
	const dz = Math.cos(area.heading)
	const at = { x: area.x, z: area.z }
	// a cone, a line and an arc go off from where they are laid; the rest lie around it, turned its way
	return area.shape === 'cone' || area.shape === 'line' || area.shape === 'arc'
		? { from: at, to: { x: at.x + dx, z: at.z + dz } }
		: { from: { x: at.x - dx, z: at.z - dz }, to: at }
}

/**
 * The ground an ability covers as it is cast, for its telegraph: its aim (`aimOf`), else the widest circle of any effect
 * it holds (a delayed blast's, a zone's)
 */
export function castGround(ability: AbilityDef, level: number): AimShape | undefined {
	const aim = aimOf(ability, level)
	if (aim) return aim
	let radius = 0
	for (let i = 0, effect = effectAt(ability, 0); effect; effect = effectAt(ability, ++i))
		if (effect.type !== 'aura') radius = Math.max(radius, declaredAt(anyEffect(effect).radius, level))
	return radius > 0 ? { shape: 'circle', radius } : undefined
}
