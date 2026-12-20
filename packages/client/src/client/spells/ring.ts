import type { SpellStyleFactory } from './types'

/** The plain one: a ring on the ground that grows to the size of what was hit */
export const ring: SpellStyleFactory = (context) => ({
	cast(event, visual) {
		context.ring(event.x, event.z, visual.color, 0.3, (event.radius ?? 0.7) * 2)
	}
})
