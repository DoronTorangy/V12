/**
 * Under-attack alerts (rts-features F1): told for what of the player's is hit where they are not looking, by kind,
 * and not again for the same kind near the same place for a while
 */
import { describe, expect, it } from 'vitest'
import { type EntityView, UnderAttack } from '@v12-engine/client'

/** Just what an alert looks at of an entity */
const entity = (id: number, x: number, z: number, kind: 'unit' | 'building' | 'hero', owner = 1) =>
	({
		id,
		owner,
		pos: { x, z },
		isUnit: kind !== 'building',
		isBuilding: kind === 'building',
		def: { hero: kind === 'hero' ? {} : undefined }
	}) as EntityView

describe('under-attack alerts', () => {
	const make = (onScreen = (_x: number, _z: number) => false) => new UnderAttack((e) => e.owner === 1, onScreen)

	it('tell the kind of what was hit, and keep the last to go to', () => {
		const alerts = make()
		expect(alerts.damaged(entity(1, 10, 10, 'building'), 0)?.kind).toBe('base')
		expect(alerts.damaged(entity(2, 60, 60, 'hero'), 0)?.kind).toBe('hero')
		expect(alerts.damaged(entity(3, 100, 10, 'unit'), 0)?.kind).toBe('forces')
		expect(alerts.last?.entity.id).toBe(3)
	})

	it('are quiet for a while near the same place, but not far from it, nor after the while', () => {
		const alerts = make()
		expect(alerts.damaged(entity(1, 10, 10, 'building'), 0)).toBeDefined()
		expect(alerts.damaged(entity(2, 15, 12, 'building'), 5000)).toBeUndefined()
		expect(alerts.damaged(entity(3, 15, 12, 'unit'), 5000)).toBeDefined()
		expect(alerts.damaged(entity(4, 80, 80, 'building'), 6000)).toBeDefined()
		expect(alerts.damaged(entity(2, 15, 12, 'building'), 21000)).toBeDefined()
	})

	it('are not for what is on the screen, nor for what is not the player’s', () => {
		const alerts = make((x) => x < 50)
		expect(alerts.damaged(entity(1, 10, 10, 'building'), 0)).toBeUndefined()
		expect(alerts.damaged(entity(2, 90, 10, 'building', 2), 0)).toBeUndefined()
		expect(alerts.damaged(entity(3, 90, 10, 'building'), 0)).toBeDefined()
	})
})
