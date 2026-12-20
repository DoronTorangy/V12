/**
 * What the fight's models do that their files have no clip for, placed in code each frame after the client has put
 * them where they stand (`UnitLook.pose`, on either renderer's node: `custom-animation/posed.ts`): the dragon's
 * file has one clip (it stands and breathes), the botchling's none
 */
import type { EntityView } from '@v12-engine/client'
import type { Posed } from '../../custom-animation/posed'
import { DRAGON_BUFF } from './abilities'

/** A pose on either renderer's node (`custom-animation/posed.ts`) */
type Pose = (entity: EntityView, root: Posed, frame: { dt: number; time: number }) => void

/** How far a unit went since the last picture of it: more than nothing while it walks */
const moved = (entity: Parameters<Pose>[0]): number => Math.hypot(entity.pos.x - entity.prevPos.x, entity.pos.z - entity.prevPos.z)

/** How low the dragon sinks wrapped in its wings, and how fast it goes down and comes up again (a part a second) */
const HUNKER = { low: 0.72, wide: 1.08, pace: 3 }
/** How far down each dragon is now, 0 standing to 1 wrapped: eased toward where it should be, frame by frame */
const hunkered = new WeakMap<object, number>()

/** The dragon wrapped in its wings (Wing Shield): pressed low and broad while the buff lasts, up again as it ends */
export const hunkering: Pose = (entity, root, { dt }) => {
	const wrapped = entity.state.buffs?.includes(DRAGON_BUFF.wingShield) ? 1 : 0
	const before = hunkered.get(root) ?? 0
	const now = before + Math.sign(wrapped - before) * Math.min(Math.abs(wrapped - before), HUNKER.pace * dt)
	hunkered.set(root, now)
	if (now === 0) return
	const ease = now * now * (3 - 2 * now)
	root.scaling.y *= 1 + (HUNKER.low - 1) * ease
	root.scaling.x *= 1 + (HUNKER.wide - 1) * ease
	root.scaling.z *= 1 + (HUNKER.wide - 1) * ease
}

/** A botchling's hop: how high, and how many a second */
const HOP = { height: 0.28, rate: 3.2, lean: 0.25 }

/** The botchling has no clip: it hops along while it runs, leaning into it, each a little out of step with the next */
export const hopping: Pose = (entity, root, { time }) => {
	if (moved(entity) < 1e-4) return
	const beat = Math.abs(Math.sin((time + entity.id * 0.37) * Math.PI * HOP.rate))
	root.position.y += beat * HOP.height
	root.rotation.x += HOP.lean
}
