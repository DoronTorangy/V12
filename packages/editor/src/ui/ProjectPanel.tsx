import { For, type JSX, onCleanup, onMount, Show } from 'solid-js'
import { loadMap } from '@v12-engine/client/common'
import { Button } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import { LIST_PICTURE } from '#editor/editor/parts/files'
import type { OverviewMap } from '#editor/editor/parts/overview'
import { onProjectFilesChanged } from '#editor/editor/projectEvents'
import { MapThumb } from './MapThumb'
import { Icon } from './icons'
import { h3, iconButton, note, selectionPanel } from './shared'

const row = 'flex min-h-7 w-full min-w-0 items-center gap-1 text-[13px]'
const wordsOf = 'min-w-0 flex-1 truncate'
const small = 'ml-1 text-[12px] text-faint-foreground'

/** The button that opens something in the code editor: only where there is a project to open it in */
function CodeButton(props: { has: boolean; what: string; run: () => void }) {
	return (
		<Show when={props.has}>
			<Button
				variant='bare'
				class={iconButton}
				tip={`${props.what}, in the code editor`}
				aria-label={`${props.what}, in the code editor`}
				data-project-code
				onClick={props.run}
			>
				<Icon name='code' size={14} />
			</Button>
		</Show>
	)
}

/** A line of what the project is: a label, its words, and the way to its code */
function Fact(props: { label: string; children: JSX.Element; data?: string; code?: () => void; has: boolean }) {
	return (
		<div class={row} data-project-fact={props.data}>
			<span class='w-20 flex-none text-muted-foreground'>{props.label}</span>
			<span class={wordsOf}>{props.children}</span>
			<Show when={props.code}>{(code) => <CodeButton has={props.has} what={props.label} run={code()} />}</Show>
		</div>
	)
}

/**
 * The Project panel (E2E plan EDF4): the game as a whole. The scenes of its app (opened in a tab of the editor where they
 * show a map or a cinematic, in the game), its maps with their pictures, sizes and players, its cinematics and campaign,
 * what the project is and what its code imports; each with the way to its code. In code: `editor.overview`
 */
export function ProjectPanel(props: EditorPanelProps) {
	const overview = () => props.editor.overview
	const has = () => props.editor.project.has()
	const run = (what: string, work: Promise<unknown>) => void props.panel.run(what, work)
	const reload = () => run('reading the project', overview().load())
	onMount(reload)
	// read again as a file of the project changes on disk (a map saved, a script added, a pull)
	let waiting: ReturnType<typeof setTimeout> | undefined
	const stop = onProjectFilesChanged(() => {
		clearTimeout(waiting)
		waiting = setTimeout(reload, 300)
	})
	onCleanup(() => {
		stop?.()
		clearTimeout(waiting)
	})
	const facts = () => overview().facts()
	const mapWords = (map: OverviewMap) =>
		map.error
			? map.error
			: [
					map.width !== undefined && `${map.width}×${map.depth}`,
					map.players !== undefined && `${map.players} ${map.players === 1 ? 'player' : 'players'}`,
					map.stored !== undefined && 'in this browser'
				]
					.filter(Boolean)
					.join(' · ')
	return (
		<aside class={selectionPanel} data-project-panel>
			<div class='flex items-center'>
				<h3 class={`${h3} flex-1`}>Scenes</h3>
				<Button
					variant='bare'
					class={iconButton}
					tip='Read the project again'
					aria-label='Read the project again'
					data-project-reload
					onClick={reload}
				>
					<Icon name='refresh' size={14} />
				</Button>
			</div>
			<For each={overview().scenes()} fallback={<p class={note}>This editor is no scene of an app: startApp hands it the app’s list</p>}>
				{(scene) => (
					<div class={row} data-project-scene={scene.id}>
						<span class={wordsOf}>
							{scene.name}
							<span class={small}>
								{scene.id} · {scene.kind}
							</span>
						</span>
						<Show when={scene.map !== undefined || scene.cinematic !== undefined}>
							<Button
								variant='bare'
								class={iconButton}
								tip={scene.map !== undefined ? `Open its map, ${scene.map}, in a tab here` : `Open its cinematic, ${scene.cinematic}, here`}
								aria-label='Open it in the editor'
								data-project-edit-scene
								onClick={() => run('opening the scene', overview().editScene(scene.id))}
							>
								<Icon name='edit' size={14} />
							</Button>
						</Show>
						<Show when={scene.id !== props.editor.scenes.editor}>
							<Button
								variant='bare'
								class={iconButton}
								tip='Open it in the game: the editor is left'
								aria-label='Open it in the game'
								data-project-play-scene
								onClick={() => run('opening the scene', overview().playScene(scene.id))}
							>
								<Icon name='play' size={14} />
							</Button>
						</Show>
						<CodeButton has={has()} what={scene.name} run={() => run('opening the code', overview().openSceneCode(scene.id))} />
					</div>
				)}
			</For>

			<h3 class={h3}>Maps</h3>
			<For each={overview().maps()} fallback={<p class={note}>{overview().loaded() ? 'The game has no map yet: Save makes one' : 'Looking…'}</p>}>
				{(map) => (
					<div class={row} data-project-map={map.name}>
						<Button
							variant='bare'
							class='flex min-w-0 flex-1 items-center gap-2 rounded-panel p-0.5 text-left hover:bg-panel-raised'
							tip='Open it in a tab'
							data-project-open-map
							disabled={Boolean(map.error)}
							onClick={() => run('opening the map', overview().openMap(map.name))}
						>
							<MapThumb
								picture={map.preview}
								kept={`overview:${map.stored ?? map.name}:${map.version}`}
								make={
									map.error
										? undefined
										: async () => {
												const key = `overview:${map.stored ?? map.name}:${map.version}`
												const loaded =
													map.stored === undefined
														? await props.editor.project.loadMap(props.editor.game, map.name)
														: await loadMap(map.stored, props.editor.runtime.storage)
												return loaded ? props.editor.pictureOf(loaded, LIST_PICTURE, {}, key) : undefined
											}
								}
							/>
							<span class={wordsOf}>
								{map.title ?? map.name}
								<small class={`block ${map.error ? 'text-danger' : 'text-faint-foreground'}`} data-project-map-facts>
									{mapWords(map)}
								</small>
							</span>
						</Button>
						<Show when={map.stored === undefined}>
							<CodeButton has={has()} what={map.name} run={() => run('opening the code', overview().openMapCode(map.name))} />
						</Show>
					</div>
				)}
			</For>

			<h3 class={h3}>Cinematics</h3>
			<For each={overview().cinematics()} fallback={<p class={note}>The game has none: the Cinematic panel makes one</p>}>
				{(cinematic) => (
					<div class={row} data-project-cinematic={cinematic.id}>
						<Button
							variant='bare'
							class={`${wordsOf} rounded-panel px-1 text-left hover:bg-panel-raised`}
							tip='Open it in the Cinematic panel'
							onClick={() => overview().openCinematic(cinematic.id)}
						>
							{cinematic.name}
						</Button>
						<CodeButton has={has()} what={cinematic.name} run={() => run('opening the code', overview().openCinematicCode(cinematic.id))} />
					</div>
				)}
			</For>

			<h3 class={h3}>Campaign</h3>
			<Show when={overview().campaign()} fallback={<p class={note}>The game has none: the Campaign panel makes one</p>}>
				{(campaign) => (
					<div data-project-campaign={campaign().id}>
						<div class={row}>
							<Button
								variant='bare'
								class={`${wordsOf} rounded-panel px-1 text-left hover:bg-panel-raised`}
								tip='Open the Campaign panel'
								onClick={() => overview().openCampaign()}
							>
								{campaign().name}
							</Button>
							<CodeButton has={has()} what={campaign().name} run={() => run('opening the code', overview().openCampaignCode())} />
						</div>
						<For each={campaign().missions}>
							{(mission) => (
								<div class={`${row} pl-3`} data-project-mission={mission.id}>
									<Button
										variant='bare'
										class={`${wordsOf} rounded-panel px-1 text-left hover:bg-panel-raised`}
										tip={mission.map ? `Open its map, ${mission.map}, in a tab` : 'It names no map'}
										disabled={!mission.map}
										onClick={() => run('opening the map', props.editor.campaign.openMap(mission.id))}
									>
										{mission.name}
									</Button>
									<CodeButton has={has()} what={mission.name} run={() => run('opening the code', overview().openCampaignCode(mission.id))} />
								</div>
							)}
						</For>
					</div>
				)}
			</Show>

			<h3 class={h3}>Project</h3>
			<Show
				when={facts()}
				fallback={
					<p class={note}>
						{has()
							? 'Reading the project…'
							: 'No project here: a dev server with the editor’s plugin (editorFiles) says what it is, and has the code to open'}
					</p>
				}
			>
				{(project) => (
					<div data-project-facts>
						<Fact
							label='Name'
							data='name'
							has={has()}
							code={project().file ? () => run('opening package.json', overview().openCode({ file: project().file })) : undefined}
						>
							{project().name ?? 'none'}
							<Show when={project().version}>
								<span class={small}>{project().version}</span>
							</Show>
						</Fact>
						<Fact
							label='Node'
							data='node'
							has={has()}
							code={project().node.file ? () => run('opening the code', overview().openCode({ file: project().node.file })) : undefined}
						>
							{project().node.running}
							<Show when={project().node.wanted}>
								<span class={small}>asks for {project().node.wanted}</span>
							</Show>
						</Fact>
						<Fact label='Layers' data='layers' has={has()}>
							{project().layers.join(', ') || 'none told'}
						</Fact>
						<Fact
							label='Desktop'
							data='desktop'
							has={has()}
							code={project().desktop ? () => run('opening the code', overview().openCode({ file: `${project().desktop}/app.mjs` })) : undefined}
						>
							{project().desktop ? `Electron, in ${project().desktop}` : 'none'}
						</Fact>
						<Show when={project().workspaces}>
							{(workspaces) => (
								<Fact label='Workspaces' data='workspaces' has={has()} code={() => run('opening the code', overview().openCode(workspaces()))}>
									{workspaces().patterns.join(', ')}
								</Fact>
							)}
						</Show>
						<h3 class={h3}>Library</h3>
						<For each={project().library} fallback={<p class={note}>It depends on none of the library’s packages</p>}>
							{(item) => (
								<Fact
									label={item.name.split('/')[1]}
									data={`library-${item.name.split('/')[1]}`}
									has={has()}
									code={() => run('opening the code', overview().openCode(item))}
								>
									{item.installed ?? 'not installed'}
									<span class={small}>asks for {item.wanted}</span>
								</Fact>
							)}
						</For>
						<h3 class={h3}>Scripts</h3>
						<For each={project().scripts} fallback={<p class={note}>None in its package.json</p>}>
							{(script) => (
								<Fact
									label={script.name}
									data={`script-${script.name}`}
									has={has()}
									code={() => run('opening the code', overview().openCode(script))}
								>
									<span data-tip={script.command}>{script.command}</span>
								</Fact>
							)}
						</For>
						<h3 class={h3}>Servers</h3>
						<For each={project().servers} fallback={<p class={note}>No script is named for one, and no file starts one</p>}>
							{(server) => (
								<Fact
									label={server.script ?? 'code'}
									data={`server-${server.script ?? server.file}`}
									has={has()}
									code={server.file ? () => run('opening the code', overview().openCode(server)) : undefined}
								>
									{server.command ?? server.file}
								</Fact>
							)}
						</For>
					</div>
				)}
			</Show>

			<Show when={facts()}>
				{(project) => (
					<>
						<h3 class={h3}>Entries imported</h3>
						<For each={project().entries} fallback={<p class={note}>Its code imports nothing of the library</p>}>
							{(entry) => (
								<div class={row} data-project-entry={entry.entry}>
									<span class={wordsOf}>
										{entry.entry}
										<span class={small}>
											{entry.files} {entry.files === 1 ? 'file' : 'files'}
										</span>
									</span>
									<CodeButton has={has()} what={entry.entry} run={() => run('opening the code', overview().openCode(entry))} />
								</div>
							)}
						</For>
					</>
				)}
			</Show>
		</aside>
	)
}
