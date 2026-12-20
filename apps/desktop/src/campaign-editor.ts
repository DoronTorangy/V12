import { defineEditorExtension, type EditorIcon, type SearchSource } from '@v12-engine/editor'
import { siegeWaves } from './campaign/waves'
import { waveLane } from './campaign/view/waveLane'
// the lane's ring on the editor's map (`waveRing.ts`)
import './campaign/view/waveRing'
import { wavesPanel } from './waves-panel'

/*
 * What the campaign adds to its map editor: the Waves panel (`src/waves-panel.ts`), its icon, each wave in the search
 * of everything, and its own lane of cinematics (`waveLane`). Declared as one extension (`defineEditorExtension`): the editor scene lists it
 * (`extensions`), and saved while the editor is open (`npm run dev`) it is taken as it is
 */

/** The campaign's own icons in its editor, by name: waves, drawn as the editor's own are (a line, in the colour of the words) */
export const editorIcons: Record<string, EditorIcon> = {
	'campaign.wave':
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>'
}

/** What the campaign adds to its editor's search: the missions' maps by name, to open */
export const editorSearch: SearchSource[] = [
	{
		id: 'campaign.waves',
		name: 'The siege',
		entries: (editor) =>
			siegeWaves(editor).map((wave, index) => ({
				id: `wave:${index}`,
				label: `Wave ${index + 1} of the siege`,
				kind: 'Wave',
				words: wave.units.map((unit) => unit.type).join(' '),
				run: (client) => client.panels.api('campaign.waves')?.pick(index)
			}))
	}
]

export const campaignEditor = defineEditorExtension({
	id: 'campaign',
	name: 'The campaign',
	panels: [wavesPanel],
	icons: editorIcons,
	search: editorSearch,
	// the game's own lane of cinematics: the view plays it (`lanes` there), and here it is in the Cinematic panel with
	// its fields, its ring on the map and its check, as the client's own lanes are
	lanes: [waveLane]
})
