/** How long the player's own hero is still down, for what runs out meanwhile: the ring around their face, the line under who did it */
import type { HudClient } from '@v12-engine/client'
import { fallenFor } from '../numbers'
import { SOON } from '../practice'
import { mine, told } from './told'

/**
 * `back`: the whole seconds until they stand again, 0 while they do. `to`: the part of it all that will be left a second from now, 0..1. As the whole
 * seconds change, just so many are left: what runs evenly to `to` within the second (`--gone`, `bar.css`) is right all along, and is put right each second
 */
export function comingBack(client: HudClient) {
	const back = () => mine(client)?.back ?? 0
	const whole = () => Math.max(told(client)?.practice ? SOON : fallenFor(mine(client)?.level ?? 1), back(), 1)
	return { back, to: () => Math.max(back() - 1, 0) / whole() }
}
