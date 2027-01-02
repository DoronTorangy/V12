import type { HudClient } from '@v12-engine/client'
import { createSignal, onCleanup } from 'solid-js'

/** Whether a key is held down, for what is only there as long as it is */
export function held(client: HudClient, action: string): () => boolean {
	const [down, setDown] = createSignal(false)
	onCleanup(client.keys.on(action, (press) => (setDown(press.down !== false), true)))
	return down
}
