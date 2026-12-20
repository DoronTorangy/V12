import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Key } from '@solid-primitives/keyed'
import { languageName } from '@v12-engine/client/common'
import { Button, cn, createWindow, filterBy, pickFiles, SearchField, Select, TextField, WindowMore } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { WordFrom, WordRow } from '#editor/editor/languageWords'
import { follow, labelButton, note } from './shared'
import { Icon } from './icons'

/** What the rows are cut down to: all of them, those a language has no words for, those whose source changed since */
type Shown = 'all' | 'missing' | 'stale'

const SHOWN: { value: Shown; label: string }[] = [
	{ value: 'all', label: 'Every key' },
	{ value: 'missing', label: 'Not translated' },
	{ value: 'stale', label: 'Stale' }
]

/** Where a key is from, as its row says it */
const FROM: Record<WordFrom, string> = {
	client: 'client',
	engine: 'engine',
	game: 'game',
	map: 'map',
	campaign: 'campaign',
	cinematic: 'cinematic',
	name: 'name',
	table: 'only a table'
}

/** How many rows are drawn at a time: a page more as the end is scrolled to */
const PAGE = 150

/** Hands words to the browser to download as a file */
function download(name: string, text: string): void {
	const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
	const link = document.createElement('a')
	link.href = url
	link.download = name
	link.click()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * The Languages panel (campaign plan LO2): the game's words in each of its languages (`GameView.languages`) as a table,
 * a row a key or a name (the client's, the engine's, the game's, its maps', its campaign's, its cinematics', what its
 * definitions are called) and a column a language: its source (what the game's first language says) and its words in
 * each other one, typed in the cell, written to `languages/<id>.json` as a step of the history. Words translated from a
 * source that changed since are marked stale, a click on the mark keeping them. Out to CSV and back in. In code,
 * `editor.languages`
 */
export function LanguagesPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'files', 'map', 'registries')
	const languages = () => client().languages
	const others = () => languages().ids().slice(1)
	const [words, setWords] = createSignal('')
	const shown = props.panel.state<Shown>('shown', 'all')
	const run = (what: string, work: Promise<unknown>) => void props.panel.run(what, work)
	const stops: (() => void)[] = []
	onCleanup(() => stops.forEach((stop) => stop()))
	onMount(() => {
		run(
			'reading the languages',
			props.editor.languages.load().then(() => {
				// read again as one changes on disk
				for (const id of props.editor.languages.ids())
					stops.push(props.editor.files.watch(props.editor.languages.path(id), (text) => void props.editor.languages.load(id, text ?? '{}')))
			})
		)
	})
	const rows = createMemo(() => languages().rows())
	const cut = createMemo(() => {
		const ids = others()
		const which = shown()
		const kept =
			which === 'stale'
				? rows().filter((row) => row.stale.length)
				: which === 'missing'
					? rows().filter((row) => ids.some((id) => row.words[id] === undefined))
					: rows()
		return filterBy(kept, words(), (row) => `${row.key} ${row.source} ${Object.values(row.words).join(' ')}`)
	})
	const window = createWindow(cut, { page: PAGE })
	const counts = () =>
		others().map((id) => ({
			id,
			done: rows().filter((row) => row.words[id] !== undefined).length,
			stale: rows().filter((row) => row.stale.includes(id)).length
		}))
	const exportCsv = () => {
		const text = props.editor.languages.exportCsv()
		download(`${props.editor.game}.words.csv`, text)
		props.editor.say(`Exported ${rows().length} keys in ${others().join(', ') || 'no language but the first'} (${props.editor.game}.words.csv)`)
	}
	const importCsv = async () => {
		const [file] = await pickFiles({ accept: '.csv,text/csv' })
		if (!file) return
		try {
			const done = await props.editor.languages.importCsv(await file.text())
			const strangers = done.unknown.length ? `; ${done.unknown.length} of its keys the game has not said yet` : ''
			const columns = done.columns.length ? `; its columns ${done.columns.join(', ')} are no language of the game’s` : ''
			props.editor.say(
				`${done.changed} word${done.changed === 1 ? '' : 's'} from ${file.name} in ${done.languages.join(', ') || 'no language'}${strangers}${columns}`
			)
		} catch (error) {
			props.editor.say(`The table does not read: ${error instanceof Error ? error.message : String(error)}`)
		}
	}
	const readMaps = () =>
		run(
			'reading the maps',
			props.editor.languages.readMaps().then((read) => props.editor.say(`The words of ${read} other map${read === 1 ? '' : 's'} read`))
		)
	const dir = (id: string): 'ltr' | 'rtl' => languages().table(id).dir ?? 'ltr'
	return (
		<div class='relative grid h-full grid-rows-[auto_auto_1fr] bg-panel text-[13px] text-foreground' data-languages-panel>
			<div class='flex flex-wrap items-center gap-2 px-3 pt-2'>
				<SearchField size='sm' class='w-56' value={words()} onValue={setWords} placeholder='Find a key or words' aria-label='Find a key or words' />
				<Select size='sm' wide={false} class='w-40' value={shown()} onValue={(value) => shown.set(value)} options={SHOWN} aria-label='Which keys' data-tip='Which keys the table lists' />
				<Button
					variant='bare'
					class={labelButton}
					data-words-export
					tip='The table as CSV: key, table, source and a column a language'
					onClick={exportCsv}
				>
					Export CSV
				</Button>
				<Button
					variant='bare'
					class={labelButton}
					data-words-import
					tip='A table of CSV back in: each language column’s words in the place of what that language says, one step of the history'
					onClick={() => void importCsv()}
				>
					<Icon name='import' size={14} /> Import CSV…
				</Button>
				<Show when={props.editor.project.has()}>
					<Button
						variant='bare'
						class={labelButton}
						data-words-maps
						tip='The objectives and the rules’ lines of every map of the game, not only the one open'
						onClick={readMaps}
					>
						Read every map
					</Button>
				</Show>
			</div>
			<p class={`${note} px-3`} data-words-counts>
				<Show when={others().length} fallback='The game has one language: give it another in GameView.languages to translate it'>
					{rows().length} keys.{' '}
					<For each={counts()}>
						{(count) => (
							<span class='me-2' data-words-count={count.id}>
								{languageName(count.id, languages().table(count.id))}: {count.done} translated
								<Show when={count.stale}>, {count.stale} stale</Show>
								<Show when={languages().error(count.id)}>{(wrong) => <span class='text-danger'> ({wrong()})</span>}</Show>
							</span>
						)}
					</For>
				</Show>
			</p>
			<div class='min-h-0 overflow-auto px-3 pb-2' data-search-scope>
				<table class='w-full table-fixed border-collapse'>
					<thead class='sticky top-0 z-[1] bg-panel text-start text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'>
						<tr>
							<th class='w-56 py-1 text-start'>Key</th>
							<th class='py-1 text-start'>Source ({languages().first() ?? 'none'})</th>
							<For each={others()}>{(id) => <th class='py-1 text-start'>{languageName(id, languages().table(id))}</th>}</For>
						</tr>
					</thead>
					<tbody>
						<Key each={window.shown()} by={(row) => `${row.table}:${row.key}`}>
							{(row) => <WordLine row={row()} languages={others()} dir={dir} editor={props.editor} />}
						</Key>
					</tbody>
				</table>
				<i ref={window.sentinel} class='block h-px' />
				<WindowMore window={window} class={note} data-words-more />
				<Show when={!cut().length}>
					<p class={note}>No key has those words</p>
				</Show>
			</div>
		</div>
	)
}

/** A row of the table: its key and where it is from, its source, and a field a language, marked where it is stale */
function WordLine(props: { row: WordRow; languages: readonly string[]; dir: (id: string) => 'ltr' | 'rtl'; editor: EditorPanelProps['editor'] }) {
	return (
		<tr class='border-t border-border align-top' data-word-row={props.row.key} data-word-table={props.row.table}>
			<td class='py-1 pe-2'>
				<div class='truncate font-mono text-[12px]' data-tip={props.row.key}>
					{props.row.key}
				</div>
				<div class='text-[11px] text-faint-foreground'>{FROM[props.row.from]}</div>
			</td>
			<td class='py-1 pe-2 break-words whitespace-pre-wrap text-muted-foreground' data-word-source>
				{props.row.source}
			</td>
			<For each={props.languages}>
				{(id) => (
					<td class='py-1 pe-2' data-word-cell={id}>
						<div class='flex items-center gap-1'>
							<TextField
								size='sm'
								class={cn('min-w-0 flex-1', props.row.stale.includes(id) && 'border-warning')}
								dir={props.dir(id)}
								lang={id}
								value={props.row.words[id] ?? ''}
								placeholder={props.row.source}
								aria-label={`${props.row.key} in ${id}`}
								data-tip={`What ${id} says for ${props.row.key}: empty, the source’s words are said`}
								onChange={(event) => void props.editor.languages.set(id, props.row.key, event.currentTarget.value, props.row.table)}
							/>
							<Show when={props.row.stale.includes(id)}>
								<Button
									variant='bare'
									class='flex-none text-warning'
									data-word-stale={id}
									aria-label='Stale'
									tip='Its source changed since it was translated: a click keeps it as it is'
									onClick={() => void props.editor.languages.keep(id, props.row.key, props.row.table)}
								>
									<Icon name='warning' size={14} />
								</Button>
							</Show>
						</div>
					</td>
				)}
			</For>
		</tr>
	)
}
