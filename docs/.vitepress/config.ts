import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import { examplesApp } from './examplesApp'

/** The API reference is made from the doc comments (`npm run docs:api`): its pages are listed only once they are there */
const hasReference = existsSync(fileURLToPath(new URL('../api/index.md', import.meta.url)))
/** Its entries, as the reference lists them (`docs/api/sidebar.json`, `scripts/reference.mjs`) */
const referenceEntries: { text: string; link: string }[] = hasReference
	? JSON.parse(readFileSync(fileURLToPath(new URL('../api/sidebar.json', import.meta.url)), 'utf8'))
	: []

export default defineConfig({
	title: 'V12 Engine',
	description:
		'V12 Engine: a real-time strategy game engine for the web, drawn by a WebGPU renderer of its own. The simulation, the game on a page, a map editor and a server',
	cleanUrls: true,
	// the page list (one entry per reference page, about 4,000) goes in one chunk shared by every page, not inlined in each
	metaChunk: true,
	lastUpdated: true,
	// the guides link to the code they talk about (`../packages/...`), which is not a page of the site
	// the reference's pages are not links to check when it was skipped (CI's `docs` job)
	ignoreDeadLinks: [/^\.\.\/(packages|apps|scripts)\//, /\.(ts|tsx|mjs|json|txt)$/, ...(hasReference ? [] : [/^\/api\//])],
	// the design notes under design/ are the repository's working notes, not pages of the site
	srcExclude: ['README.md', 'design/**'],
	// the reference writes types such as `{ x: number; y: number; }`, which the attributes syntax would read as attributes
	markdown: { attrs: { disable: true } },
	// the Examples and Editor buttons' app at /examples/ while the docs are written (a build has it built in: docs:examples)
	vite: { plugins: [examplesApp()] },
	head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }]],
	themeConfig: {
		logo: '/logo.svg',
		nav: [
			{
				text: 'Guide',
				link: '/start/introduction',
				activeMatch:
					'^/(start|how-do-i|tutorials|concepts|making-a-game|modding|missions|economy|score|game-state|scenes|camera|world|abilities|fx|engagement|movement|creeps|ui|languages|indicators|effects|water|cinematics|destruction|editor|panels|assets|ai|multiplayer|components|mods|heroes|testing|grass)'
			},
			{ text: 'How do I…', link: '/how-do-i/', activeMatch: '^/how-do-i/' },
			{ text: 'Use cases', link: '/use-cases/', activeMatch: '^/use-cases/' },
			{ text: 'API', link: hasReference ? '/api/' : '/api-entries', activeMatch: '^/(api|api-entries)' },
			// the examples app, built into the site at /examples/ (`npm run docs:examples`), a page of its own, not one of VitePress's
			{ text: 'Examples', link: '/examples/', target: '_blank' },
			{ text: 'Editor', link: '/examples/?editor', target: '_blank' }
		],
		sidebar: {
			'/api/': [
				{ text: 'Core', link: '/api/' },
				{ text: 'Advanced', items: referenceEntries }
			],
			'/use-cases/': [
				{
					text: 'Use cases',
					items: [
						{ text: 'Overview', link: '/use-cases/' },
						{ text: 'A melee RTS', link: '/use-cases/melee' },
						{ text: 'A campaign', link: '/use-cases/campaign' },
						{ text: 'A MOBA (lanes)', link: '/use-cases/lanes' },
						{ text: 'A tower defense', link: '/use-cases/tower-defense' },
						{ text: 'An online game', link: '/use-cases/online' },
						{ text: 'Large battles', link: '/use-cases/large-battles' },
						{ text: 'Your own interface', link: '/use-cases/own-interface' },
						{ text: 'Four MOBA-style abilities', link: '/use-cases/moba-abilities' },
						{ text: 'Detail by distance', link: '/world/detail' },
						{ text: 'Maps and tools for your team', link: '/world/maps' },
						{ text: 'A map lit at night', link: '/world/lighting' },
						{ text: 'A desktop game, offline', link: '/scenes/desktop' }
					]
				}
			],
			'/': [
				// Getting started (docs/start, docs/making-a-game.md)
				{
					text: 'Getting started',
					items: [
						{ text: 'What is V12', link: '/start/introduction' },
						{ text: 'Install', link: '/start/new-project' },
						{ text: 'Packages', link: '/start/packages' },
						{ text: 'Quick start: a game in 5 minutes', link: '/start/quick-start' },
						{ text: 'Project layout', link: '/start/project-layout' },
						{ text: 'Making a game', link: '/making-a-game' }
					]
				},
				// How do I… (docs/how-do-i), grouped by task
				{
					text: 'How do I…',
					link: '/how-do-i/',
					items: [
						{
							text: 'Units & buildings',
							collapsed: true,
							items: [
								{ text: 'Add a unit type', link: '/how-do-i/add-a-unit-type' },
								{ text: 'Add a building', link: '/how-do-i/add-a-building' },
								{ text: 'Build a building, start to finish', link: '/how-do-i/show-a-building-being-built' },
								{ text: 'Break a building to pieces', link: '/how-do-i/break-a-building-to-pieces' },
								{ text: 'Add resources, supply and tech', link: '/how-do-i/add-a-resource-supply-and-tech' },
								{ text: 'Add a race', link: '/how-do-i/add-a-race' },
								{ text: 'Give my game heroes', link: '/how-do-i/give-my-game-heroes' },
								{ text: 'Bring in a model', link: '/how-do-i/bring-in-a-model' }
							]
						},
						{
							text: 'Abilities & effects',
							collapsed: true,
							items: [
								{ text: 'Add an ability or a spell', link: '/how-do-i/add-an-ability' },
								{ text: 'Make an effect of my own', link: '/how-do-i/make-an-effect-of-my-own' },
								{ text: 'Show an effect', link: '/how-do-i/show-an-effect' },
								{ text: 'Time an attack to its animation', link: '/how-do-i/time-an-attack-to-its-animation' },
								{ text: 'Add the classic RTS rules', link: '/how-do-i/add-classic-rts-rules' }
							]
						},
						{
							text: 'Rules & code',
							collapsed: true,
							items: [
								{ text: 'Change how something behaves', link: '/how-do-i/change-how-something-behaves' },
								{ text: 'Add an order', link: '/how-do-i/add-an-order' },
								{ text: 'Add a system', link: '/how-do-i/add-a-system' },
								{ text: 'Change a rule with a hook', link: '/how-do-i/listen-or-change-a-rule-with-a-hook' },
								{ text: 'Turn an engine rule off', link: '/how-do-i/turn-a-classic-rule-off' },
								{ text: 'Keep a score', link: '/how-do-i/keep-a-score' },
								{ text: 'Make a mod', link: '/how-do-i/make-a-mod' }
							]
						},
						{
							text: 'Maps & editor',
							collapsed: true,
							items: [
								{ text: 'Make a map and load it', link: '/how-do-i/make-a-map-and-load-it' },
								{ text: 'Reuse things: prefabs', link: '/how-do-i/reuse-a-group-of-things' },
								{ text: 'Make an editor panel', link: '/how-do-i/make-an-editor-panel' },
								{ text: 'See units behind trees', link: '/how-do-i/see-units-behind-trees' },
								{ text: 'Pick what is drawn far away', link: '/how-do-i/pick-what-is-drawn-far-away' }
							]
						},
						{
							// the grass pages have a section of their own (docs/grass), with these in it
							text: 'Grass & bushes',
							link: '/grass/'
						},
						{
							text: 'Missions & story',
							collapsed: true,
							items: [
								{ text: 'Make a mission', link: '/how-do-i/make-a-mission' },
								{ text: 'Make a cinematic', link: '/how-do-i/make-a-cinematic' },
								{ text: 'Add a scene', link: '/how-do-i/add-a-scene' }
							]
						},
						{
							text: 'UI & HUD',
							collapsed: true,
							items: [
								{ text: 'Add a HUD part', link: '/how-do-i/add-a-hud-part' },
								{ text: 'Change the plate over a unit', link: '/how-do-i/change-a-unit-plate' },
								{ text: 'Float a number over a unit', link: '/how-do-i/float-a-number' },
								{ text: 'Add a ping', link: '/how-do-i/add-a-ping' },
								{ text: 'Add sounds and music', link: '/how-do-i/add-sounds-and-music' }
							]
						},
						{
							text: 'AI',
							collapsed: true,
							items: [{ text: 'Add a computer player', link: '/how-do-i/write-a-computer-player' }]
						},
						{
							text: 'Multiplayer & saving',
							collapsed: true,
							items: [
								{ text: 'Run a server and join it', link: '/how-do-i/run-a-server-and-join-it' },
								{ text: 'Save and load', link: '/how-do-i/save-and-load' },
								{ text: 'Watch and save a replay', link: '/how-do-i/watch-a-replay-and-save-one' }
							]
						},
						{
							text: 'Ship it',
							collapsed: true,
							items: [
								{ text: 'Test my rules', link: '/how-do-i/test-my-rules' },
								{ text: 'Ship it', link: '/how-do-i/ship-it' }
							]
						}
					]
				},
				// Tutorials (docs/tutorials)
				{
					text: 'Tutorials',
					collapsed: true,
					items: [
						{ text: 'Step by step', link: '/tutorials/' },
						{
							text: 'Let’s make a basic campaign',
							link: '/tutorials/campaign/',
							collapsed: true,
							items: [
								{ text: '1. The project', link: '/tutorials/campaign/01-the-project' },
								{ text: '2. Units, a building, a hero', link: '/tutorials/campaign/02-units-and-a-hero' },
								{ text: '3. Mission one: the base', link: '/tutorials/campaign/03-mission-one-the-base' },
								{ text: '4. Mission two: the siege', link: '/tutorials/campaign/04-mission-two-the-siege' },
								{ text: '5. Mission three: the hero', link: '/tutorials/campaign/05-mission-three-the-hero' },
								{ text: '6. The intro and the outro', link: '/tutorials/campaign/06-the-intro-and-the-outro' },
								{ text: '7. The campaign menu', link: '/tutorials/campaign/07-the-campaign-menu' },
								{ text: '8. Tests', link: '/tutorials/campaign/08-tests' },
								{ text: '9. Ship it', link: '/tutorials/campaign/09-ship-it' }
							]
						},
						{
							text: 'Let’s add a hero with abilities and items',
							link: '/tutorials/hero/',
							collapsed: true,
							items: [
								{ text: '1. The hero type', link: '/tutorials/hero/01-the-hero-type' },
								{ text: '2. Two abilities', link: '/tutorials/hero/02-two-abilities' },
								{ text: '3. An item and a shop', link: '/tutorials/hero/03-an-item-and-a-shop' },
								{ text: '4. The HUD and a test', link: '/tutorials/hero/04-the-hud-and-a-test' }
							]
						}
					]
				},
				// Guides that cut across systems: the defaults and how to replace each, and classic campaign missions
				{
					text: 'Customize the defaults',
					collapsed: true,
					items: [
						{ text: 'Customize the defaults', link: '/customize/' },
						{ text: 'Your own HUD', link: '/customize/hud' },
						{ text: 'Your own menus, and starting scenes', link: '/customize/menus-and-scenes' }
					]
				},
				{
					text: 'Classic missions',
					collapsed: true,
					items: [
						{ text: 'Missions the classic way', link: '/classic-missions/' },
						{ text: 'Objective recipes', link: '/classic-missions/objectives' },
						{ text: 'AI for missions and campaigns', link: '/ai/missions' }
					]
				},
				// Systems: the feature pages. One block a section, each owned by its own pages' authors: edit only your block
				// Systems: game rules
				{
					text: 'Core engine',
					collapsed: true,
					items: [
						{ text: 'Overview', link: '/core/' },
						{ text: 'Querying the world', link: '/core/query' },
						{ text: 'Systems', link: '/core/systems' },
						{ text: 'Hooks', link: '/core/hooks' },
						{ text: 'Events and listeners', link: '/core/events' },
						{ text: 'Timers and sequences', link: '/core/timers' },
						{ text: 'Components and world state', link: '/core/components' },
						{ text: 'Orders and commands', link: '/core/orders' },
						{ text: 'Checks, logs and errors', link: '/core/checks-and-errors' },
						{ text: 'Saving and loading', link: '/game-state' },
						{ text: 'Mods and content packs', link: '/mods' },
						{ text: 'Score and stats', link: '/score' },
						{ text: 'Testing your rules', link: '/testing' }
					]
				},
				{
					text: 'Systems: units & economy',
					collapsed: true,
					items: [
						{ text: 'Combat and targeting', link: '/engagement' },
						{ text: 'Movement and formations', link: '/movement' },
						{ text: 'Heroes, items and shops', link: '/heroes' },
						{ text: 'Callings', link: '/heroes/callings' },
						{ text: 'Innates', link: '/heroes/innates' },
						{ text: 'Hero spells', link: '/heroes/spells' },
						{ text: 'The hero loop: assists, streaks, buyback', link: '/heroes/hero-loop' },
						{ text: 'The eight heroes', link: '/reference/heroes' },
						{ text: 'Every hero spell', link: '/reference/hero-spells' },
						{ text: 'Every calling', link: '/reference/callings' },
						{ text: 'Creeps and neutral camps', link: '/creeps' },
						{ text: 'Economy: resources, supply, races', link: '/economy' }
					]
				},
				// Systems: items (docs/items/)
				{
					text: 'Items',
					collapsed: true,
					items: [
						{ text: 'Items', link: '/items/' },
						{ text: 'Consumables', link: '/items/consumables' },
						{ text: 'Legendaries, uniques and groups', link: '/items/legendaries' },
						{ text: 'Tags', link: '/items/tags' },
						{ text: 'Shops and the shop window', link: '/items/shops' },
						{ text: 'The default set', link: '/items/default-set' },
						{ text: 'Every default item', link: '/reference/default-items' }
					]
				},
				// Systems: abilities (docs/abilities/) and visual effects (docs/fx/)
				{
					text: 'Abilities',
					collapsed: false,
					items: [
						{ text: 'Abilities', link: '/abilities/' },
						{ text: 'Damage and heal', link: '/abilities/damage-and-heal' },
						{ text: 'Buffs and auras', link: '/abilities/buffs-and-auras' },
						{ text: 'Missiles', link: '/abilities/missiles' },
						{ text: 'Areas and shapes', link: '/abilities/areas-and-shapes' },
						{ text: 'Dash, blink, knockback, pull', link: '/abilities/moves' },
						{ text: 'Crowd control', link: '/abilities/crowd-control' },
						{ text: 'Triggers and passives', link: '/abilities/triggers-and-passives' },
						{ text: 'Recasts, charges and holds', link: '/abilities/recasts-charges-holds' },
						{ text: 'Mana, energy, ammo', link: '/abilities/resources' },
						{ text: 'Summons, traps, walls, wards', link: '/abilities/summons-and-ground-objects' },
						{ text: 'Vision and stealth', link: '/abilities/vision' },
						{ text: 'Conditions and chance', link: '/abilities/conditions-and-chance' },
						{ text: 'Changing abilities at runtime', link: '/abilities/changing-abilities' },
						{ text: 'Write your own effect', link: '/abilities/your-own-effect' },
						{ text: 'Cookbook: RTS and MOBA', link: '/abilities/cookbook' },
						{ text: 'Buffs and debuffs: every field', link: '/reference/buffs' },
						{ text: 'Effects: every type', link: '/reference/effects' }
					]
				},
				{
					text: 'Visual effects',
					collapsed: false,
					items: [
						{ text: 'Show an effect', link: '/fx/' },
						{ text: 'Ability visuals', link: '/fx/ability-visuals' },
						{ text: 'Make your own effect', link: '/fx/make-your-own' },
						{ text: 'Attacks, casts and game feel', link: '/fx/attacks-and-casts' },
						{ text: 'Pings, floating numbers, plates', link: '/fx/indicators' },
						{ text: 'Destruction and debris', link: '/fx/destruction' }
					]
				},
				// Grass and bushes (docs/grass/): its own pages, then the how-do-i pages, the system's reference and the editor's page
				{
					text: 'Grass and bushes',
					collapsed: true,
					items: [
						{ text: 'Overview', link: '/grass/' },
						{ text: 'Customising grass and bushes', link: '/grass/customization' },
						{ text: 'Cookbook: real-world recipes', link: '/grass/cookbook' },
						{
							text: 'How do I…',
							collapsed: true,
							items: [
								{ text: 'Make a meadow', link: '/how-do-i/make-a-meadow' },
								{ text: 'Give a patch its own grass', link: '/how-do-i/give-a-patch-its-own-grass' },
								{ text: 'Hide units in tall grass', link: '/how-do-i/hide-units-in-tall-grass' },
								{ text: 'Set grass on fire', link: '/how-do-i/set-grass-on-fire' },
								{ text: 'Stop a fire spreading', link: '/how-do-i/stop-a-fire-spreading' },
								{ text: 'Burn grass with an ability', link: '/how-do-i/burn-grass-with-an-ability' },
								{ text: 'Cut or crush grass', link: '/how-do-i/cut-or-crush-grass' },
								{ text: 'Make grass grow back', link: '/how-do-i/make-grass-grow-back' },
								{ text: 'Make grass follow the wind', link: '/how-do-i/make-grass-follow-the-wind' },
								{ text: 'Leave trails in grass', link: '/how-do-i/leave-trails-in-grass' },
								{ text: 'Grow grass on ground tiles', link: '/how-do-i/grow-grass-on-ground-tiles' },
								{ text: 'Make bushes of my own', link: '/how-do-i/make-bushes-of-my-own' },
								{ text: 'Let trees burn', link: '/how-do-i/let-trees-burn' }
							]
						},
						{ text: 'Reference: every field and call', link: '/world/grass' },
						{ text: 'In the editor', link: '/editor/grass' }
					]
				},
				// Systems: missions, scenes and cinematics
				{
					text: 'Systems: missions & scenes',
					collapsed: true,
					items: [
						{ text: 'Missions, objectives and triggers', link: '/missions' },
						{ text: 'Missions the classic way', link: '/classic-missions/' },
						{ text: 'Objective recipes', link: '/classic-missions/objectives' },
						{
							text: 'Cinematics',
							collapsed: true,
							items: [
								{ text: 'Cinematics', link: '/cinematics/' },
								{ text: 'Make a cinematic in 5 steps', link: '/cinematics/make-a-cinematic' },
								{ text: 'The timeline', link: '/cinematics/timeline' },
								{ text: 'Cameras and shots', link: '/cinematics/cameras' },
								{ text: 'Dialogue', link: '/cinematics/dialogue' },
								{ text: 'Music and sound', link: '/cinematics/sound' },
								{ text: 'Triggering from a mission', link: '/cinematics/missions' },
								{ text: 'Make a video', link: '/cinematics/video' },
								{ text: 'File format reference', link: '/cinematics/reference' }
							]
						},
						{
							text: 'Scenes and menus',
							collapsed: true,
							items: [
								{ text: 'Scenes', link: '/scenes/' },
								{ text: 'The start screen', link: '/scenes/start-screen' },
								{ text: 'Your own menus, and starting scenes', link: '/customize/menus-and-scenes' },
								{ text: 'Menus', link: '/scenes/menus' },
								{ text: 'The campaign menu', link: '/scenes/campaign-menu' },
								{ text: 'Loading and error screens', link: '/scenes/loading' },
								{ text: 'Replays', link: '/scenes/replays' },
								{ text: 'A desktop app', link: '/scenes/desktop' }
							]
						}
					]
				},
				// Systems: the interface
				{
					text: 'Systems: UI & HUD',
					collapsed: true,
					items: [
						{ text: 'The interface', link: '/ui/' },
						{ text: 'HUD layout and places', link: '/ui/hud' },
						{ text: 'Your own HUD', link: '/customize/hud' },
						{ text: 'The command card', link: '/ui/command-card' },
						{ text: 'Keys and hotkeys', link: '/ui/keys' },
						{ text: 'Game controllers', link: '/ui/gamepad' },
						{ text: 'Unit portraits', link: '/ui/portraits' },
						{ text: 'The selection panel', link: '/ui/selection' },
						{ text: 'Floating text and bars', link: '/ui/floating-text' },
						{ text: 'Menus, settings and motion', link: '/ui/menus' },
						{ text: 'Sounds', link: '/ui/sounds' },
						{ text: 'Graphics quality', link: '/ui/quality' },
						{ text: 'The UI kit', link: '/ui/kit' },
						{ text: 'Search', link: '/ui/search' },
						{ text: 'Languages', link: '/languages' }
					]
				},
				// Systems: the map editor (docs/editor/)
				{
					text: 'Map editor',
					collapsed: true,
					items: [
						{ text: 'Map editor', link: '/editor/' },
						{ text: 'Camera, selection and shortcuts', link: '/editor/getting-around' },
						{ text: 'Terrain and painting', link: '/editor/terrain' },
						{ text: 'Grass and bushes', link: '/editor/grass' },
						{ text: 'Place units, doodads and prefabs', link: '/editor/placing' },
						{ text: 'Water and waterfalls', link: '/editor/water' },
						{ text: 'Data panel, tech and item trees', link: '/editor/data' },
						{ text: 'Attacks and casts', link: '/editor/attacks' },
						{ text: 'Look: light, weather, fog', link: '/editor/look' },
						{ text: 'Models and animation', link: '/editor/animation' },
						{ text: 'Cinematic panel', link: '/editor/cinematics' },
						{ text: 'Objectives, rules, campaign', link: '/editor/missions' },
						{ text: 'Play here and test', link: '/editor/play' },
						{ text: 'Files and projects', link: '/editor/files' },
						{ text: 'Make your own panel', link: '/editor/panels' },
						{ text: 'Metrics and debug views', link: '/editor/debug' }
					]
				},
				// Systems: the look and the world (docs/world/)
				{
					text: 'Systems: look & world',
					collapsed: true,
					items: [
						{ text: 'Camera', link: '/camera' },
						{ text: 'Lighting and weather', link: '/world/lighting' },
						{ text: 'Water and waterfalls', link: '/world/water' },
						{ text: 'Land that dies', link: '/world/dying-land' },
						{ text: 'Ground and cliffs', link: '/world/ground' },
						{ text: 'Grass and bushes', link: '/world/grass' },
						{ text: 'Detail and far scenery', link: '/world/detail' },
						{ text: 'Scenery and halls seen from close', link: '/world/surfaces' },
						{ text: 'Warm-up and first-seen hitches', link: '/world/warm-up' },
						{ text: 'Models and assets', link: '/world/assets' },
						{ text: 'Materials', link: '/world/materials' },
						{ text: 'Maps', link: '/world/maps' },
						{ text: 'Drawing your own', link: '/world/renderers' }
					]
				},
				// Systems: AI and multiplayer
				{
					text: 'Systems: AI & multiplayer',
					collapsed: true,
					items: [
						{ text: 'Make the computer play', link: '/ai/' },
						{ text: 'AI difficulty and personality', link: '/ai/difficulty' },
						{ text: 'AI build orders and production', link: '/ai/build-plans' },
						{ text: 'AI attack waves', link: '/ai/attack-waves' },
						{ text: 'Script a computer player', link: '/ai/scripting' },
						{ text: 'AI for missions and campaigns', link: '/ai/missions' },
						{ text: 'AI reference', link: '/ai/reference' },
						{ text: 'Multiplayer and servers', link: '/multiplayer' }
					]
				},
				// Use cases (docs/use-cases)
				{ text: 'Use cases', collapsed: true, items: [{ text: 'What to make', link: '/use-cases/' }] },
				// Concepts (docs/concepts)
				{
					text: 'Concepts',
					collapsed: true,
					items: [
						{ text: 'How it fits together', link: '/concepts/architecture' },
						{ text: 'The world', link: '/concepts/world' },
						{ text: 'Rules and their look', link: '/concepts/game' },
						{ text: 'Sessions: who sees what', link: '/concepts/sessions' },
						{ text: 'Maps', link: '/concepts/maps' },
						{ text: 'Declared, or in code', link: '/concepts/control' },
						{ text: 'Glossary', link: '/concepts/glossary' }
					]
				},
				// Reference (generated: docs/api)
				{
					text: 'Reference',
					items: [{ text: 'Entry points', link: '/api-entries' }, ...(hasReference ? [{ text: 'API reference', link: '/api/' }] : [])]
				}
			]
		},
		// the reference is a page a name (`scripts/reference.mjs`), its members sections of it: each is searched
		search: { provider: 'local' },
		outline: [2, 3],
		socialLinks: [{ icon: 'github', link: 'https://github.com/DoronTorangy/V12' }],
		editLink: { pattern: 'https://github.com/DoronTorangy/V12/edit/main/docs/:path', text: 'Edit this page' }
	}
})
