import { createSignal, For, onMount, Show } from 'solid-js'
import { Button, Select } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { RunGame } from '#editor/editor/parts/run'
import type { RunScript } from '#editor/editor/project'
import { Icon } from './icons'
import { h3, iconButton, note, selectionPanel } from './shared'

const row = 'flex min-h-7 w-full min-w-0 items-center gap-1 text-[13px]'
const SHOWN_LINES = 12

const stateWords = (script: RunScript) => {
	if (script.state !== 'stopped') return script.state === 'running' ? 'running' : 'stopping'
	if (script.code === undefined) return 'stopped'
	return script.code === 0 ? 'ended' : `ended, code ${script.code ?? '?'}`
}

const gameWords = (game: RunGame) => {
	if (game.state === 'opening') return 'opening'
	const at = [game.scene ?? 'the list', `${game.fps ?? 0} fps`, ...(game.hidden ? ['in the background'] : [])].join(' · ')
	return game.state === 'quiet' ? `quiet, last ${at}` : at
}

/**
 * The Run panel (E2E plan EDF5, decision 4): the scripts the project lets the editor run, started and stopped by the dev
 * server, with their last lines, and the web game opened in a tab at a scene and a map, watched and closed. In code:
 * `editor.run`
 */
export function RunPanel(props: EditorPanelProps) {
	const running = () => props.editor.run
	const overview = () => props.editor.overview
	const has = () => props.editor.project.has()
	const act = (what: string, work: Promise<unknown>) => void props.panel.run(what, work)
	const [scene, setScene] = createSignal('')
	const [map, setMap] = createSignal('')
	onMount(() => {
		act('reading the scripts', running().load())
		// (what the game can open at, as the Project panel reads it)
		if (!overview().loaded()) act('reading the project', overview().load())
	})
	const scenes = () =>
		overview()
			.scenes()
			.filter((each) => each.id !== props.editor.scenes.editor)
	const open = () => running().openGame({ ...(scene() && { scene: scene() }), ...(map() && { map: map() }) })
	return (
		<aside class={selectionPanel} data-run-panel>
			<div class='flex items-center gap-1'>
				<span class='flex-1' />
				<Button
					variant='bare'
					class={iconButton}
					tip='Read the scripts again'
					aria-label='Read the scripts again'
					data-run-reload
					onClick={() => act('reading the scripts', running().load())}
				>
					<Icon name='refresh' size={14} />
				</Button>
			</div>
			<h3 class={h3}>The game in a tab</h3>
			<Select
				size='sm'
				class='mt-1 w-full'
				aria-label='The scene it opens at'
				data-tip='The scene the game opens at in its tab: the one it starts with, or one by its name'
				value={scene()}
				none='The scene it starts with'
				options={scenes().map((each) => ({ value: each.id, label: each.name }))}
				onValue={setScene}
				data-run-scene
			/>
			<Select
				size='sm'
				class='mt-1 w-full'
				aria-label='The map it opens with'
				data-tip='The map the game opens with in its tab: the scene’s own, or one of the project'
				value={map()}
				none='The scene’s own map'
				options={overview()
					.maps()
					.map((each) => ({ value: each.stored ?? each.name, label: each.name }))}
				onValue={setMap}
				data-run-map
			/>
			<Button size='sm' class='mt-1' data-run-open tip='Opens the game in a tab of its own, at this scene and map' onClick={open}>
				Open the game
			</Button>
			<For each={running().games()}>
				{(game) => (
					<div class={row} data-run-game={game.id} data-state={game.state}>
						<span class='min-w-0 flex-1 truncate' data-run-game-words>
							{gameWords(game)}
						</span>
						<Button
							variant='bare'
							class={iconButton}
							tip='Close its tab'
							aria-label='Close its tab'
							data-run-close
							onClick={() => running().closeGame(game.id)}
						>
							<Icon name='close' size={14} />
						</Button>
					</div>
				)}
			</For>
			<h3 class={h3}>Scripts</h3>
			<Show when={has()} fallback={<p class={note}>There is no project: the dev server with the editor’s plugin runs its scripts</p>}>
				<For
					each={running().scripts()}
					fallback={
						<p class={note}>
							{running().loaded()
								? "The project lets the editor run none: editorFiles({ run: ['dev', 'server', 'app'] }) in its vite.config"
								: 'Looking…'}
						</p>
					}
				>
					{(script) => (
						<div class='mt-1 min-w-0' data-run-script={script.script} data-state={script.state}>
							<div class={row}>
								<span class='min-w-0 flex-1 truncate' title={script.command}>
									{script.script}
									<span class='ml-1 text-[12px] text-faint-foreground' data-run-state>
										{script.command === undefined ? 'not in package.json' : stateWords(script)}
									</span>
								</span>
								<Show
									when={script.state === 'stopped'}
									fallback={
										<Button
											variant='bare'
											class={iconButton}
											tip={`Stop ${script.script}`}
											aria-label={`Stop ${script.script}`}
											data-run-stop
											onClick={() => act('stopping the script', running().stop(script.script))}
										>
											<Icon name='stop' size={14} />
										</Button>
									}
								>
									<Button
										variant='bare'
										class={iconButton}
										disabled={script.command === undefined}
										tip={`Start ${script.script}`}
										aria-label={`Start ${script.script}`}
										data-run-start
										onClick={() => act('starting the script', running().start(script.script))}
									>
										<Icon name='play' size={14} />
									</Button>
								</Show>
							</div>
							<Show when={script.lines.length}>
								<pre class='overflow-x-auto rounded-panel bg-panel-raised px-1 font-mono text-[11px] leading-4' data-run-lines>
									{script.lines.slice(-SHOWN_LINES).join('\n')}
								</pre>
							</Show>
						</div>
					)}
				</For>
				<Show when={running().scripts().length}>
					<p class={note}>All they print is in the Console. They stop with the dev server</p>
				</Show>
			</Show>
		</aside>
	)
}
