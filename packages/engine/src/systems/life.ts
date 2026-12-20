import { detection } from '#engine/entity'
import type { System } from '#engine/registry'
import type { World } from '#engine/world'

/** Counts down what only lasts a while: things that are gone after some time, invisibility setting in, being found, spots that are revealed */
export const lifeSystem: System = {
	name: 'life',
	phase: 'cleanup',
	update(world: World) {
		const { dt } = world
		for (const entity of world.units.values()) {
			if (!entity.alive) continue
			if (entity.unseenIn) entity.unseenIn = Math.max(entity.unseenIn - dt, 0)
			const detected = entity.get(detection)
			if (detected) {
				for (const [team, left] of detected) {
					if (left > dt) detected.set(team, left - dt)
					else detected.delete(team)
				}
				if (detected.size === 0) entity.remove(detection)
			}
			if (entity.expires !== null) {
				const left = entity.expireIn(entity.expires - dt)!
				if (left <= 0) world.kill(entity, undefined, false, 'expired')
			}
		}
		for (let i = world.reveals.length - 1; i >= 0; i--) {
			const reveal = world.reveals[i]
			reveal.left -= dt
			if (reveal.left <= 0) world.reveals.splice(i, 1)
		}
	}
}
