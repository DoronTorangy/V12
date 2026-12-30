/**
 * The campaign's place from the sixth chapter on: Lantern Harbor has fallen. The same sea wall (`menu-campaign.ts`), breached,
 * the lighthouse dark, the town under it burning
 */
import type { GameMap } from '@v12-engine/engine'
import menuCampaign from './menu-campaign'

export default function menuCampaignLost(): GameMap {
	return menuCampaign(true)
}
