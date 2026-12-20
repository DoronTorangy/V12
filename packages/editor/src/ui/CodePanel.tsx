import { createEffect, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Button, Select, TextField } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { ScaffoldKind } from '#editor/editor/project'
import { onProjectFilesChanged } from '#editor/editor/projectEvents'
import { Icon } from './icons'
import { control, h3, iconButton, input, note, selectionPanel } from './shared'

const LINE = 18

/** What New with code can make */
const STUBS: { value: ScaffoldKind; label: string }[] = [
	{ value: 'unit', label: 'A unit type' },
	{ value: 'ability', label: 'An ability' },
	{ value: 'order', label: 'An order' },
	{ value: 'system', label: 'A system' },
	{ value: 'mission', label: 'A mission' },
	{ value: 'panel', label: 'An editor panel' }
]

/**
 * The Code panel (E2E plan EDF6, decision 3): the game's code and data files, read only. The files of its folder with
 * the definitions found in them, a search through the names and through the file shown, and the way to open the file
 * in the code editor. VS Code stays the editor of code; what is written here is a new stub from a template (CG2, New
 * with code), never a change to a file. In code: `editor.code`
 */
export function CodePanel(props: EditorPanelProps) {
	const code = () => props.editor.code
	const has = () => props.editor.project.has()
	const run = (what: string, work: Promise<unknown>) => void props.panel.run(what, work)
	const reload = () => run('reading the code', code().load())
	onMount(reload)
	let waiting: ReturnType<typeof setTimeout> | undefined
	const stop = onProjectFilesChanged(() => {
		clearTimeout(waiting)
		waiting = setTimeout(reload, 300)
	})
	onCleanup(() => {
		stop?.()
		clearTimeout(waiting)
	})
	let view: HTMLDivElement | undefined
	// the marked line is brought into view when a file is shown at one
	createEffect(() => {
		const line = code().line()
		void code().text()
		if (line !== undefined && view) queueMicrotask(() => view && (view.scrollTop = Math.max(0, (line - 4) * LINE)))
	})
	/** The form of New with code while it is open */
	const [making, setMaking] = createSignal<{ kind: ScaffoldKind; id: string; name: string; folder?: string }>()
	const [why, setWhy] = createSignal('')
	const make = async () => {
		const form = making()
		if (!form) return
		const made = await code().newWithCode(form.kind, form.id, form.name, form.folder)
		setWhy(made.ok ? '' : made.why)
		if (made.ok) setMaking(undefined)
	}
	const lines = () => code().text()?.split('\n') ?? []
	const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '')
	const nameOf = (path: string) => path.slice(folderOf(path).length)
	return (
		<aside class={selectionPanel} data-code-panel>
			<div class='flex items-center gap-1'>
				<span class='flex-1' />
				<Button variant='bare' class={iconButton} tip='Read the files again' aria-label='Read the files again' data-code-reload onClick={reload}>
					<Icon name='refresh' size={14} />
				</Button>
			</div>
			<p class={note}>Read only: the code editor writes code</p>
			<Show when={has()}>
				<Show
					when={code().scaffoldFolders().length}
					fallback={
						<p class={note} data-code-new-none>
							New with code writes into folders the project lists:{' '}
							<code>
								editorFiles({'{'} scaffold: ['src/game'] {'}'})
							</code>
						</p>
					}
				>
					<Button
						variant='bare'
						class={`${control} mt-1 w-full`}
						tip='A stub of a unit type, ability, order, system, mission or editor panel, written into a folder the project lists, never over a file, and opened in the code editor'
						data-code-new
						onClick={() => setMaking((open) => (open ? undefined : { kind: 'unit', id: '', name: '' }))}
					>
						New with code
					</Button>
					<Show when={making()}>
						{(form) => (
							<div class='mt-1 grid gap-1 rounded border border-border/40 p-1.5' data-code-new-form>
								<Select
									size='sm'
									value={form().kind}
									options={STUBS}
									onValue={(kind) => setMaking({ ...form(), kind: kind as ScaffoldKind })}
									aria-label='What it is'
									data-code-new-kind
								/>
								<Show when={code().scaffoldFolders().length > 1}>
									<Select
										size='sm'
										value={form().folder ?? code().scaffoldFolders()[0]}
										options={code()
											.scaffoldFolders()
											.map((folder) => ({ value: folder, label: folder }))}
										onValue={(folder) => setMaking({ ...form(), folder })}
										aria-label='The folder it goes in'
										data-code-new-folder
									/>
								</Show>
								<TextField
									variant='bare'
									class={`${input} w-full`}
									placeholder='Its id'
									spellcheck={false}
									value={form().id}
									aria-label='The id of the new one'
									data-code-new-id
									onInput={(e) => setMaking({ ...form(), id: e.currentTarget.value })}
									onKeyDown={(e) => e.key === 'Enter' && run('writing the code', make())}
								/>
								<TextField
									variant='bare'
									class={`${input} w-full`}
									placeholder='Its name'
									value={form().name}
									aria-label='The name of the new one'
									data-code-new-name
									onInput={(e) => setMaking({ ...form(), name: e.currentTarget.value })}
									onKeyDown={(e) => e.key === 'Enter' && run('writing the code', make())}
								/>
								<Show when={why()}>
									<p class={note} data-code-new-why>
										{why()}
									</p>
								</Show>
								<Button variant='bare' class={control} data-code-new-make onClick={() => run('writing the code', make())}>
									Write it and open it
								</Button>
							</div>
						)}
					</Show>
				</Show>
			</Show>
			<TextField
				variant='bare'
				class={`${input} mt-1 w-full`}
				placeholder='Search files, definitions and the file shown'
				data-tip='Finds a file of the project by its name, a definition, or words in the file shown'
				data-code-search
				value={code().query()}
				onInput={(e) => code().search(e.currentTarget.value)}
			/>
			<Show when={has()} fallback={<p class={note}>There is no project: the dev server with the editor’s plugin shows the code</p>}>
				<div class='mt-2 max-h-48 overflow-y-auto' data-code-files>
					<For each={code().matching()} fallback={<p class={note}>{code().loaded() ? 'No file matches' : 'Looking…'}</p>}>
						{(file) => (
							<div class='min-w-0' data-code-file={file.path}>
								<Button
									variant='bare'
									class={`flex min-h-6 w-full min-w-0 items-center truncate rounded-panel px-1 text-left text-[13px] hover:bg-panel-raised ${
										code().path() === file.path ? 'bg-panel-raised' : ''
									}`}
									tip={file.path}
									onClick={() => run('reading the file', code().show(file.path))}
								>
									<span class='text-faint-foreground'>{folderOf(file.path)}</span>
									{nameOf(file.path)}
								</Button>
								<Show when={code().query().trim() && file.definitions.length}>
									<For each={file.definitions}>
										{(definition) => (
											<Button
												variant='bare'
												class='ml-4 block w-[calc(100%-1rem)] truncate rounded-panel px-1 text-left text-[12px] text-muted-foreground hover:bg-panel-raised'
												data-code-definition={definition.name}
												onClick={() => run('reading the file', code().show(file.path, definition.line))}
											>
												{definition.name}
												<span class='ml-1 text-faint-foreground'>
													{definition.kind === 'id' ? 'id' : 'define'} · {definition.line}
												</span>
											</Button>
										)}
									</For>
								</Show>
							</div>
						)}
					</For>
				</div>
				<Show when={code().path()}>
					{(path) => (
						<>
							<div class='mt-3 flex items-center gap-1'>
								<h3 class={`${h3} !mt-0 !mb-0 min-w-0 flex-1 truncate`} data-code-path>
									{path()}
								</h3>
								<Button
									variant='bare'
									class={iconButton}
									tip='Open it in the code editor'
									aria-label='Open it in the code editor'
									data-code-open
									onClick={() => run('opening the code', code().openInEditor())}
								>
									<Icon name='open-data' size={14} />
								</Button>
							</div>
							<Show when={code().definitions().length}>
								<div class='mt-1 flex flex-wrap gap-1' data-code-definitions>
									<For each={code().definitions()}>
										{(definition) => (
											<Button
												variant='bare'
												class='rounded-panel bg-panel-raised px-1 text-[12px]'
												tip={`${definition.kind === 'id' ? 'id' : 'define'}, line ${definition.line}`}
												data-code-definition={definition.name}
												onClick={() => run('reading the file', code().show(path(), definition.line))}
											>
												{definition.name}
											</Button>
										)}
									</For>
								</div>
							</Show>
							<Show when={code().hits().length}>
								<div class='mt-1 max-h-24 overflow-y-auto text-[12px]' data-code-hits>
									<For each={code().hits().slice(0, 200)}>
										{(hit) => (
											<Button
												variant='bare'
												class='flex w-full min-w-0 gap-2 rounded-panel px-1 text-left hover:bg-panel-raised'
												onClick={() => run('reading the file', code().show(path(), hit.line))}
											>
												<span class='w-8 flex-none text-right text-faint-foreground'>{hit.line}</span>
												<span class='truncate'>{hit.text}</span>
											</Button>
										)}
									</For>
								</div>
							</Show>
							<div
								ref={view}
								class='mt-2 max-h-[60vh] overflow-auto rounded-panel bg-panel-raised font-mono text-[12px]'
								style={{ 'line-height': `${LINE}px` }}
								data-code-view
							>
								<div class='relative flex min-w-max'>
									<Show when={code().line()}>
										{(line) => (
											<div
												class='absolute right-0 left-0 bg-accent/20'
												style={{ top: `${(line() - 1) * LINE}px`, height: `${LINE}px` }}
												data-code-mark
											/>
										)}
									</Show>
									<pre class='relative flex-none select-none px-2 text-right text-faint-foreground'>
										{lines()
											.map((_, i) => i + 1)
											.join('\n')}
									</pre>
									<pre class='relative flex-1 pr-3' data-code-text>
										{code().text()}
									</pre>
								</div>
							</div>
						</>
					)}
				</Show>
			</Show>
		</aside>
	)
}
