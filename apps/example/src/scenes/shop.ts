import { asGameScene, type GameScene } from '@v12-engine/client/app'
import { assembleClient, prepareGame } from '@v12-engine/client'
import { composeGame } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { sandboxTools } from './sandboxCommands'
import { sandboxWorld } from './sandboxWorld'

/**
 * The shop window on melee's items: the
 * sandbox's heroes by the shop, gold to spend, the Oathbreaker selected and the shop open as the scene comes up
 */
export const shopScene: GameScene = asGameScene({
	id: 'shop',
	name: 'Shop',
	async load({ canvas, overlay, client: asked }) {
		const game = composeGame(melee, [sandboxTools])
		const { world, human, shop, base } = await sandboxWorld(game, { full: false })
		world.player(human).resources.gold += 4000
		const prepared = await prepareGame({
			game: { id: game.id, rules: game, view: meleeView },
			world: () => world,
			player: human,
			debug: true,
			lookAt: shop?.pos ?? base
		})
		const client = await assembleClient(prepared, { ...asked, canvas, overlay, view: meleeView })
		const open = () => {
			const hero = [...client.state.entities.values()].find((entity) => entity.owner === human && entity.def.id === 'oathbreaker')
			if (!hero) return void setTimeout(open, 200)
			client.controller.select([hero.id])
			setTimeout(() => client.controller.toggleShop(), 100)
		}
		setTimeout(open, 300)
		Object.assign(window, { shopScene: client })
		return client
	}
})
