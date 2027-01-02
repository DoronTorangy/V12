/** The light on the player's hero as a point goes into an ability. The interface is not given the effects, and asks for it here */
import type { LiteRendererFactory } from '@v12-engine/client'

const lights = new WeakMap<object, (id: number) => void>()
/** Keeps what plays the effects of this game. It draws nothing by itself */
export const shines: LiteRendererFactory = ({ state, fx }) => {
	// (less than for a level of their own)
	lights.set(state, (id) => void fx?.play('rc:levelup', { on: id, scale: 0.7 }))
	return { sync() {}, frame() {}, dispose: () => void lights.delete(state) }
}
export const shineOn = (state: object | undefined, id: number): void => (state ? lights.get(state)?.(id) : undefined)
