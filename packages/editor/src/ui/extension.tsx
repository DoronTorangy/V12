import { defineEditorExtension } from '#editor/editor/extensions'
import { editorOwn } from '#editor/editor/panels'
import { HierarchyPanel } from './Outliner'
import { PlacePanel } from './PlacePanel'
import { ContentPanel } from './Content'
import { AssetsPanel } from './AssetsPanel'
import { TerrainPanel } from './TerrainPanel'
import { MarkersPanel } from './MarkersPanel'
import { MapPanel } from './MapPanel'
import { LookPanel } from './LookPanel'
import { DataPanel } from './DataPanel'
import { ObjectivesPanel } from './ObjectivesPanel'
import { RulesPanel } from './RulesPanel'
import { SoundsPanel } from './SoundsPanel'
import { CampaignPanel } from './CampaignPanel'
import { ProjectPanel } from './ProjectPanel'
import { CodePanel } from './CodePanel'
import { RunPanel } from './RunPanel'
import { LanguagesPanel } from './LanguagesPanel'
import { StatisticsPanel } from './StatisticsPanel'
import { FxPanel } from './FxPanel'
import { MaterialPanel } from './MaterialPanel'
import { UnitHudPanel, unitHudSearch } from './UnitHudPanel'
import { FloatsPanel, floatsSearch } from './FloatsPanel'
import { InspectorPin, PinnedInspector } from './PinnedInspector'
import { SearchedFields } from './fieldGroups'
import { PlayedCheats, PlayedInspector } from './Played'
import { ConsolePanel, HistoryPanel, MetricsPanel, ProblemsPanel, VersionsPanel } from './DrawerPanels'
import { CINEMATIC_ACTIONS, CinematicPanel } from './CinematicPanel'
import { ANIMATION_ACTIONS, AnimationPanel } from './AnimationPanel'
import { cinematicSearch } from '#editor/editor/cinematicCatalog'
import { snippetSearch } from '#editor/editor/cinematicAuthoring'

/*
 * The editor's own extension (editor-panels G1): its panels said as a game's are (`EditorPanelDef`, drawn by a
 * component given `{ editor, panel }`), and made of what a game's panel can use (the architecture test checks it).
 * All else the editor says of each (its title, icon, rail, help, docs, size) is `EDITOR_PANELS`, there without a
 * screen too (the actions that open them); a game's panel of the same id takes the place of one.
 */

export const EDITOR_EXTENSION = defineEditorExtension({
	id: 'editor',
	name: 'The editor',
	panels: [
		editorOwn({ id: 'hierarchy', component: HierarchyPanel }),
		editorOwn({ id: 'place', component: (props) => <PlacePanel client={props.editor} /> }),
		editorOwn({ id: 'terrain', component: (props) => <TerrainPanel client={props.editor} /> }),
		editorOwn({ id: 'markers', component: (props) => <MarkersPanel client={props.editor} /> }),
		// the game as a whole: its scenes, maps, cinematics, campaign, and what the project is
		editorOwn({ id: 'project', component: ProjectPanel }),
		// the game's files, read only
		editorOwn({ id: 'code', component: CodePanel }),
		// the project run from here: its scripts and the game in a tab
		editorOwn({ id: 'run', component: RunPanel }),
		// what is selected (while the map is played here: what is selected in the game, live)
		editorOwn({
			id: 'inspector',
			// its fields found by their names: the search's button, Ctrl+F or / (a game's sections' too)
			component: (props) => (
				<SearchedFields filter={props.panel.filter({ placeholder: 'Find a field' })} actions={<InspectorPin client={props.editor} />}>
					<PlayedInspector client={props.editor} map={() => <PinnedInspector client={props.editor} />} />
				</SearchedFields>
			)
		}),
		editorOwn({ id: 'map', component: (props) => <MapPanel client={props.editor} /> }),
		editorOwn({
			id: 'look',
			component: (props) => (
				<aside class='relative h-full overflow-y-auto bg-panel text-[13px] text-foreground' data-look-panel>
					<LookPanel client={props.editor} />
				</aside>
			)
		}),
		editorOwn({ id: 'data', component: (props) => <DataPanel client={props.editor} /> }),
		// the map's objectives, with the quest log they make; a count of them on its icon
		editorOwn({
			id: 'objectives',
			component: ObjectivesPanel,
			badge: (editor) => (editor.changes.of('map'), editor.objectives.list().length || undefined)
		}),
		// the map's rules: when each fires and what it does; a count of them on its icon
		editorOwn({
			id: 'rules',
			component: RulesPanel,
			badge: (editor) => (editor.changes.of('map'), editor.rules.list().length || undefined)
		}),
		// how each sound is played, written to sounds.json
		editorOwn({ id: 'sounds', component: SoundsPanel }),
		// the game's campaign, written to campaign.json
		editorOwn({ id: 'campaign', component: CampaignPanel }),
		// the game's words in each of its languages, written to languages/<id>.json
		editorOwn({ id: 'languages', component: LanguagesPanel }),
		// what is on the map, counted, a click on a count selecting what it counts
		editorOwn({ id: 'statistics', component: StatisticsPanel }),
		editorOwn({ id: 'fx', component: FxPanel }),
		// a unit type's model's materials, written to looks.json
		editorOwn({ id: 'material', component: MaterialPanel }),
		// the plates over units: the default's and each type's, found by ⌘K by the type's name
		editorOwn({ id: 'unitHud', component: UnitHudPanel, search: unitHudSearch }),
		// the floating words: each kind's, found by ⌘K by its name
		editorOwn({ id: 'floats', component: FloatsPanel, search: floatsSearch }),
		// the drawers, at the bottom
		editorOwn({ id: 'content', component: ContentPanel }),
		// every file the editor knows, from the one index; its own search field, its own scrolling
		editorOwn({ id: 'assets', component: AssetsPanel }),
		editorOwn({ id: 'problems', component: (props) => <ProblemsPanel client={props.editor} /> }),
		editorOwn({ id: 'history', component: (props) => <HistoryPanel client={props.editor} /> }),
		// the map at its last saves, kept in this browser
		editorOwn({ id: 'versions', component: (props) => <VersionsPanel client={props.editor} /> }),
		editorOwn({
			id: 'cinematic',
			component: CinematicPanel,
			// the game's cinematics and their markers, found by ⌘K ("c intro" alone): picked, the panel opens there; its
			// templates and snippets: picked, put in at the playhead
			search: async (editor) => [...cinematicSearch(editor), ...(await snippetSearch(editor))]
		}),
		// a model's clips as keys on a timeline, on a stage of the panel's own (E2E plan AN4)
		editorOwn({ id: 'animation', component: AnimationPanel }),
		// the game's debug tools while the map is played here (`when: 'play'`, as `EDITOR_PANELS` says)
		editorOwn({ id: 'cheats', component: (props) => <PlayedCheats client={props.editor} /> }),
		editorOwn({ id: 'console', component: (props) => <ConsolePanel client={props.editor} /> }),
		editorOwn({ id: 'metrics', component: (props) => <MetricsPanel client={props.editor} /> })
	],
	// the Cinematic and Animation panels' keys: in the list of every key, heard while the keyboard is in the panel
	actions: { add: [...CINEMATIC_ACTIONS, ...ANIMATION_ACTIONS] }
})
