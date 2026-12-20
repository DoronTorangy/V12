/**
 * The campaign starter's game, copied here as it is written (`src/campaign`, by the install test): it names the
 * library by its packages alone, so it is a project's game as much as the starter's. `/campaign.html` plays its siege,
 * `/campaign.html?editor` is its map editor
 */
import { launch } from '@v12-engine/client'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { campaignMap, PLAYER } from './campaign'
import { campaignGame } from './campaign/game'

if (new URLSearchParams(location.search).has('editor')) {
	const { openEditor } = await import('@v12-engine/editor')
	await import('@v12-engine/editor/styles.css')
	const opened = openEditor({ target: '#game', game: campaignGame })
	Object.assign(window, { opened })
} else {
	const map = campaignMap('fort')
	const launched = launch({
		target: '#game',
		game: campaignGame,
		map,
		player: PLAYER,
		debug: true
	})
	Object.assign(window, { launched })
}
