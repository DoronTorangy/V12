import { createEffect, createMemo, createSignal, For, on, onMount, Show } from 'solid-js'
import { Button, Checkbox, Collapsible, Label, ListPanel, TextField } from '@v12-engine/client/kit'
import { type DataField, type DataKind, definitionIn, definitionsIn, type RulesProblem } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { DATA_KIND_NAMES, fieldWords } from '#editor/editor/data'
import { Select } from '@v12-engine/client/kit'
import { SearchField, splitTags } from '@v12-engine/client/kit'
import { hasTags } from '#editor/editor/dataSets'
import { CallingsList, SetsList, TagsList } from './DataLists'
import { ItemTreeDialog } from './ItemTree'
import { button } from '#editor/ui/looks'
import { ChoiceRow, EitherRow, NumberRow, TextRow, ToggleRow } from './rows'
import { control, iconButton, input, note, row, rowName, title, follow } from './shared'
import { RaceAi } from './RaceAi'
import { Icon } from './icons'
import { TechTreeDialog } from './TechTree'

/**
 * The game's data (S61): its definitions (units, abilities, buffs, items, upgrades) with the fields the game lets be
 * changed (`Rules.editable`), shown by their kind. A change is tried at once in the game played here; Keep writes
 * the changes into the game's `data.json`. Everything here is `editor.data`'s, for code to do as well
 */
export function DataPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'data', 'registries')
	const data = () => client().data
	const [words, setWords] = createSignal('')
	const [picked, setPicked] = createSignal<DataKind>()
	/** A part of the data kept by id shown in place of a kind's definitions: its tags, callings or default sets */
	const [part, setPart] = createSignal<'tags' | 'callings' | 'sets'>()
	/** The definitions picked in the list, several with Shift or Ctrl: tagged at once */
	const [selected, setSelected] = createSignal<string[]>([])
	const [tagging, setTagging] = createSignal('')
	// a definition shown (from the item tree, the Inspector, a problem) shows its kind again
	let shownBefore: unknown
	createEffect(
		on(
			() => data().showing(),
			(shown) => {
				if (shown !== shownBefore && shown) setPart(undefined)
				shownBefore = shown
			}
		)
	)
	/** The kind shown: the one of the definition shown, the one picked, or the first there is */
	const kind = () => data().showing()?.kind ?? picked() ?? data().kinds()[0]?.kind
	/** What is typed, its tags (`#attack`, `tag:attack`) apart: the definitions shown are those with every tag */
	const query = createMemo(() => splitTags(words()))
	const defs = createMemo(() => {
		const shown = kind()
		if (!shown) return []
		const { tags } = query()
		const all = data().defs(shown)
		return tags.length ? all.filter((def) => hasTags(definitionIn(client().registry, shown, def.id) as { tags?: unknown } | undefined, tags)) : all
	})
	/** Whether the definitions of the kind shown say tags: what can be tagged several at once */
	const tagged = () => ['items', 'abilities', 'buffs', 'units'].includes(kind() ?? '')
	const tagSelected = (on: boolean) => {
		const result = data().tag(kind()!, selected(), tagging(), on)
		setSaid(result.ok ? `${on ? 'Tagged' : 'Untagged'} ${selected().length} with ${tagging().trim()}: Keep writes it into data.json` : result.why)
		if (result.ok) setTagging('')
	}
	const shownId = () => (data().showing()?.kind === kind() ? data().showing()?.id : undefined)
	const fields = () => (kind() && shownId() ? data().fields(kind()!, shownId()!) : [])
	/** The fields under their headings: those of the things of a list of things are its own to show (`RowsField`) */
	const groups = createMemo(() => {
		const out = new Map<string, DataField[]>()
		const all = fields()
		const lists = all.filter((field) => field.kind === 'rows').map((field) => `${field.path}.`)
		for (const field of all) {
			if (lists.some((list) => field.path.startsWith(list))) continue
			out.set(field.group, [...(out.get(field.group) ?? []), field])
		}
		return [...out]
	})
	const unkept = () => data().list({ unkept: true }).length
	const [said, setSaid] = createSignal('')
	/** Whether the tech tree is open */
	const [tree, setTree] = createSignal(false)
	/** Whether the item tree is open */
	const [itemTree, setItemTree] = createSignal(false)
	/** The id and name of a copy being made of the definition shown (Copy as new), while its form is open */
	const [copying, setCopying] = createSignal<{ id: string; name: string }>()
	const copy = () => {
		const form = copying()
		if (!form || !kind() || !shownId()) return
		const made = data().copy(kind()!, shownId()!, form.id, form.name)
		if (!made.ok) setSaid(made.why)
		else {
			setCopying(undefined)
			setSaid(`${form.id} is a copy of ${shownId()}: keep it to have it in data.json`)
		}
	}
	/** The form of New while it is open: the id, the name, and what it is made of (nothing, or a definition's id) */
	const [making, setMaking] = createSignal<{ id: string; name: string; template: string; code?: boolean }>()
	const EMPTY = ''
	/** What of the kind shown New can write a stub of (CG2), where the project lists a folder for it */
	const stub = () => {
		const shown = kind()
		const of = shown === 'units' ? 'unit' : shown === 'abilities' ? 'ability' : undefined
		return of && client().code.scaffoldFolders().length ? of : undefined
	}
	onMount(() => void client().code.loadScaffolds())
	const make = () => {
		const form = making()
		if (!form || !kind()) return
		const of = form.code ? stub() : undefined
		if (of) {
			void client()
				.code.newWithCode(of, form.id, form.name)
				.then((written) => {
					if (!written.ok) return setSaid(written.why)
					setMaking(undefined)
					setSaid(`${written.value} is written and ${form.id} is new: keep it to have it in data.json`)
				})
			return
		}
		const made = data().make(kind()!, form.id, form.name, form.template === EMPTY ? undefined : form.template)
		if (!made.ok) setSaid(made.why)
		else {
			setMaking(undefined)
			setSaid(`${made.value} is new: keep it to have it in data.json`)
		}
	}
	const templates = () => {
		const shown = kind()
		if (!shown) return []
		const smallest = data().smallest(shown)
		const name = (id: string) => defs().find((def) => def.id === id)?.name ?? id
		return [
			{ value: EMPTY, label: 'Nothing: what it must have' },
			...(smallest ? [{ value: smallest, label: `The smallest: ${name(smallest)}` }] : []),
			...(shownId() && shownId() !== smallest ? [{ value: shownId()!, label: `This one: ${name(shownId()!)}` }] : [])
		]
	}
	const remove = () => {
		const id = shownId()
		if (!kind() || !id) return
		const done = data().remove(kind()!, id)
		setSaid(done.ok ? `${id} is taken out: Undo all brings it back, Keep writes it into data.json` : done.why)
	}
	/** What of the rules does not fit together as they are now, and the one gone to last (F8) */
	const problems = createMemo(() => data().problems())
	const [problemAt, setProblemAt] = createSignal(-1)
	let fieldsBox!: HTMLDivElement
	const goTo = (problem: RulesProblem) => {
		if (!problem.at) return
		data().show(problem.at.kind, problem.at.id)
		// the field it is in, or the one its path is under (a list's `trains` for `trains.0`)
		queueMicrotask(() => {
			for (let path = problem.at!.path; path; path = path.slice(0, Math.max(path.lastIndexOf('.'), 0))) {
				const found = fieldsBox?.querySelector<HTMLElement>(`[data-data-field="${path}"], [data-data-rows="${path}"]`)
				if (found) return found.scrollIntoView({ block: 'nearest' })
			}
		})
	}
	const step = (by: number) => {
		const all = problems()
		if (!all.length) return
		const next = (problemAt() + by + all.length) % all.length
		setProblemAt(next)
		goTo(all[next])
	}
	return (
		<aside
			class='flex h-full flex-col bg-panel text-[13px] text-foreground'
			data-data-panel
			onKeyDown={(e) => {
				if (e.key !== 'F8') return
				e.preventDefault()
				step(e.shiftKey ? -1 : 1)
			}}
		>
			<Show
				when={data().kinds().length}
				fallback={
					<p class={`${note} p-3`}>
						Nothing of the game's data can be changed here: the game says which fields can, in <code>editable</code> of its module
					</p>
				}
			>
				<div class='grid gap-1.5 border-b border-border p-3'>
					<Select
						searchable
						size='sm'
						value={part() ?? kind()}
						options={[
							...data()
								.kinds()
								.map((each) => ({ value: each.kind, label: `${each.name} (${each.count})` })),
							{ value: 'tags', label: `Tags (${data().tags().length})` },
							...(data().callings().length ? [{ value: 'callings', label: `Callings (${data().callings().length})` }] : []),
							...(data().sets().length ? [{ value: 'sets', label: `Default sets (${data().sets().length})` }] : [])
						]}
						onValue={(value) => {
							setSelected([])
							if (value === 'tags' || value === 'callings' || value === 'sets') return setPart(value)
							setPart(undefined)
							setPicked(value as DataKind)
							const first = data().defs(value as DataKind)[0]
							if (first) data().show(value as DataKind, first.id)
						}}
						data-tip='The kind of definition'
					/>
					<SearchField
						class={part() ? 'hidden' : undefined}
						placeholder={`Find among the ${DATA_KIND_NAMES[kind() ?? 'units'].toLowerCase()}${tagged() ? ', #tag' : ''}`}
						value={words()}
						onValue={setWords}
						data-data-find
					/>
					<div class='flex gap-1.5'>
						<Button
							variant='bare'
							class={control}
							tip={`New: one more of the ${DATA_KIND_NAMES[kind() ?? 'units'].toLowerCase()}, made of nothing or of one there is. Then Keep (data.json)`}
							onClick={() => setMaking({ id: '', name: '', template: EMPTY })}
							data-data-new
						>
							New
						</Button>
						<Button
							variant='bare'
							class={control}
							tip='The tech tree: what makes what and what needs what, by tier'
							onClick={() => setTree(true)}
							data-tech-open
						>
							Tech tree
						</Button>
						<Show when={data().defs('items').length}>
							<Button
								variant='bare'
								class={control}
								tip='The item tree: the items by tier, what each is made of, their prices and problems. Drag one onto another to make it a part'
								onClick={() => setItemTree(true)}
								data-item-tree-open
							>
								Item tree
							</Button>
						</Show>
					</div>
					<Show when={making()}>
						{(form) => (
							<div class='grid gap-1 rounded border border-border/40 p-1.5' data-data-new-form>
								{/* a stub says the whole definition, so what has code is made of nothing */}
								<Show when={!form().code}>
									<Select
										size='sm'
										value={form().template}
										options={templates()}
										onValue={(template) => setMaking({ ...form(), template })}
										aria-label='What it is made of'
										data-data-new-template
									/>
								</Show>
								<Show when={stub()}>
									<Label
										class='flex items-center gap-1.5'
										data-tip='A stub of it in a folder the project lists, never over a file, opened in the code editor'
									>
										<Checkbox checked={form().code === true} onValue={(code) => setMaking({ ...form(), code, template: EMPTY })} data-data-new-code />
										With code
									</Label>
								</Show>
								<TextField
									variant='bare'
									class={`${input} w-full`}
									placeholder='Its id'
									value={form().id}
									spellcheck={false}
									aria-label='The id of the new one'
									onInput={(e) => setMaking({ ...form(), id: e.currentTarget.value })}
									onKeyDown={(e) => e.key === 'Enter' && make()}
								/>
								<TextField
									variant='bare'
									class={`${input} w-full`}
									placeholder='Its name'
									value={form().name}
									aria-label='The name of the new one'
									onInput={(e) => setMaking({ ...form(), name: e.currentTarget.value })}
									onKeyDown={(e) => e.key === 'Enter' && make()}
								/>
								<div class='flex gap-1.5'>
									<Button variant='bare' class={control} onClick={make} data-data-new-make>
										Make
									</Button>
									<Button variant='bare' class={control} onClick={() => setMaking(undefined)}>
										Cancel
									</Button>
								</div>
							</div>
						)}
					</Show>
					<TechTreeDialog client={props.client} open={tree()} close={() => setTree(false)} />
					<ItemTreeDialog client={props.client} open={itemTree()} close={() => setItemTree(false)} />
				</div>
				<Show when={part()}>
					<div class='min-h-0 flex-1 overflow-y-auto px-3 py-2' data-data-part={part()}>
						<Show when={part() === 'tags'}>
							<TagsList
								client={props.client}
								find={(tag) => {
									setPart(undefined)
									setPicked('items')
									setWords(`#${tag}`)
								}}
							/>
						</Show>
						<Show when={part() === 'callings'}>
							<CallingsList client={props.client} />
						</Show>
						<Show when={part() === 'sets'}>
							<SetsList
								client={props.client}
								open={(of) => {
									setPart(undefined)
									const first = data().defs(of as DataKind)[0]
									setPicked(of as DataKind)
									if (first) data().show(of as DataKind, first.id)
								}}
							/>
						</Show>
					</div>
				</Show>
				<Show when={tagged() && selected().length > 1 && !part()}>
					<div class='flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-1.5' data-data-selected>
						<span class='tabular-nums'>{selected().length} picked</span>
						<TextField
							variant='bare'
							class={`${input} min-w-0 flex-1`}
							placeholder='A tag'
							value={tagging()}
							spellcheck={false}
							list='data-tags-in-use'
							onInput={(e) => setTagging(e.currentTarget.value)}
							onKeyDown={(e) => e.key === 'Enter' && tagSelected(true)}
							aria-label='A tag to give the definitions picked'
							data-data-selected-tag
						/>
						<Button variant='bare' class={control} onClick={() => tagSelected(true)} data-data-selected-add>
							Tag
						</Button>
						<Button variant='bare' class={control} onClick={() => tagSelected(false)}>
							Untag
						</Button>
					</div>
				</Show>
				<TagsInUse client={props.client} />
				<div class='flex min-h-0 flex-1' classList={{ hidden: !!part() }}>
					<div class='flex w-[38%] min-w-[110px] flex-col border-r border-border py-1' data-data-list>
						{/* the kit's list: the words typed above narrow it, the arrows walk it, a letter typed goes to a name */}
						<ListPanel
							items={defs()}
							id={(def) => def.id}
							label={(def) => def.name}
							words={(def) => def.id}
							query={query().words}
							selectionMode={tagged() ? 'extended' : 'single'}
							value={selected().length > 1 ? selected() : shownId() ? [shownId()!] : []}
							onValue={(ids) => {
								setSelected(ids)
								if (ids.length === 1) data().show(kind()!, ids[0])
							}}
							onOpen={(def) => data().show(kind()!, def.id)}
							render={(def) => (
								<span class='truncate' data-tip={def.id} data-data-def={def.id}>
									{def.name}
								</span>
							)}
							aria-label='The definitions'
							data-list='data'
							class='min-h-0 flex-1'
						/>
					</div>
					<div class='relative min-w-0 flex-1 overflow-y-auto px-2.5 py-1.5' data-data-fields ref={fieldsBox}>
						<Show when={shownId()} fallback={<p class={note}>Pick one here, or select a unit on the map and open its Data in the Inspector</p>}>
							<div class='mb-1 flex items-center justify-between gap-2'>
								<h3 class={title} data-tip={shownId()}>
									{defs().find((def) => def.id === shownId())?.name ?? shownId()}
								</h3>
								<div class='flex flex-none gap-0.5'>
									<Button
										variant='bare'
										class={iconButton}
										tip='Copy as new: a new one made of this one, by an id of its own. Change what it is, then Keep (copyOf in data.json)'
										aria-label='Copy as new'
										data-data-copy
										onClick={() => setCopying({ id: `${shownId()}2`, name: '' })}
									>
										<Icon name='duplicate' size={15} />
									</Button>
									<Button
										variant='bare'
										class={`${iconButton} hover:text-danger`}
										tip='Delete: takes it out of the game, and out of the lists that name it (removed in data.json). Undo all brings it back'
										aria-label='Delete'
										data-data-delete
										onClick={remove}
									>
										<Icon name='close' size={15} />
									</Button>
									<Show when={props.client.project.has() && !data().copyOf(kind()!, shownId()!)}>
										<Button
											variant='bare'
											class={iconButton}
											tip='Its code: opens where it is defined, in the code editor'
											aria-label='Its code'
											onClick={() =>
												void props.client.project.openDefinition(client().game, shownId()!).catch((error: Error) => setSaid(error.message))
											}
										>
											<Icon name='open-data' size={15} />
										</Button>
									</Show>
								</div>
							</div>
							<Show when={data().copyOf(kind()!, shownId()!)}>
								{(from) => (
									<p class={`${note} mt-0 mb-1`} data-data-copy-of={from()}>
										A copy of {from()}: looks as it does until the game gives it a look of its own
									</p>
								)}
							</Show>
							<Show when={copying()}>
								{(form) => (
									<div class='mb-2 grid gap-1 rounded border border-border/40 p-1.5' data-data-copy-form>
										<TextField
											variant='bare'
											class={`${input} w-full`}
											placeholder='Its id'
											value={form().id}
											spellcheck={false}
											aria-label='The id of the copy'
											onInput={(e) => setCopying({ ...form(), id: e.currentTarget.value })}
											onKeyDown={(e) => e.key === 'Enter' && copy()}
										/>
										<TextField
											variant='bare'
											class={`${input} w-full`}
											placeholder='Its name'
											value={form().name}
											aria-label='The name of the copy'
											onInput={(e) => setCopying({ ...form(), name: e.currentTarget.value })}
											onKeyDown={(e) => e.key === 'Enter' && copy()}
										/>
										<div class='flex gap-1.5'>
											<Button variant='bare' class={control} onClick={copy} data-data-copy-make>
												Copy
											</Button>
											<Button variant='bare' class={control} onClick={() => setCopying(undefined)}>
												Cancel
											</Button>
										</div>
									</div>
								)}
							</Show>
							<For each={groups()}>
								{([group, list]) => (
									<>
										<Show when={group}>
											<h4 class='mt-2 mb-0.5 text-[12px] font-semibold text-muted-foreground capitalize'>{group}</h4>
										</Show>
										<For each={list}>
											{(field) =>
												field.kind === 'rows' ? (
													<RowsField client={props.client} kind={kind()!} id={shownId()!} field={field} fields={fields()} />
												) : (
													<DataRow client={props.client} kind={kind()!} id={shownId()!} field={field} />
												)
											}
										</For>
									</>
								)}
							</For>
							{/* how the game's computers play a race (AR4) */}
							<Show when={kind() === 'races'}>
								<RaceAi client={props.client} race={shownId()!} />
							</Show>
						</Show>
					</div>
				</div>
				<Show when={problems().length}>
					<Collapsible.Root class='max-h-[30%] overflow-y-auto border-t border-border px-3 py-2' data-data-problems lazyMount defaultOpen>
						<Collapsible.Trigger
							class={`${title} cursor-pointer`}
							data-tip='What of the rules does not fit together as they are now (checkRules): a click goes to it, F8 to the next, Shift+F8 back'
						>
							<Collapsible.Indicator>▶</Collapsible.Indicator>
							Problems ({problems().length})
						</Collapsible.Trigger>
						<Collapsible.Content>
							<For each={problems()}>
								{(problem, place) => (
									<Button
										variant='bare'
										class={`flex w-full items-start gap-1.5 rounded px-1 py-0.5 text-left text-[12px] hover:bg-panel-deep ${place() === problemAt() ? 'bg-panel-deep' : ''}`}
										disabled={!problem.at}
										onClick={() => {
											setProblemAt(place())
											goTo(problem)
										}}
										data-data-problem={problem.where}
									>
										<Icon name={problem.level === 'error' ? 'error' : 'warning'} size={13} />
										<span class='min-w-0'>{problem.message}</span>
									</Button>
								)}
							</For>
						</Collapsible.Content>
					</Collapsible.Root>
				</Show>
				<div class='flex items-center gap-1.5 border-t border-border px-3 py-2.5'>
					{/* where Keep keeps them: the game's data.json, or this map's own definitions (RC8) */}
					<Select
						size='sm'
						class='w-[118px]'
						wide={false}
						searchable={false}
						aria-label='Keep in'
						data-tip='Where Keep keeps the changes: the game’s data.json, for every map, or this map’s own definitions, saved with it and played on it alone'
						value={data().scope}
						options={[
							{ value: 'game', label: 'The game' },
							{ value: 'map', label: 'This map' }
						]}
						onValue={(value) => value && (data().scope = value as 'game' | 'map')}
						data-data-scope
					/>
					<Button
						variant='bare'
						class={control}
						disabled={!unkept()}
						data-data-keep
						tip={
							props.client.project.has() ? "Writes the changes into the game's data.json, which it reads over its code" : 'Only with the dev server'
						}
						onClick={() => void data().keep().then(setSaid)}
					>
						Keep{unkept() ? ` ${unkept()}` : ''}
					</Button>
					<Button variant='bare' class={control} disabled={!unkept()} tip='Takes back every change not kept' onClick={() => data().reset()}>
						Undo all
					</Button>
					<Show when={said()}>
						<span class={`${note} mt-0 min-w-0 truncate`}>{said()}</span>
					</Show>
				</div>
			</Show>
		</aside>
	)
}

/** A field of a definition, by its kind, marked while it is changed and not kept, with a way back */
function DataRow(props: { client: PanelClient; kind: DataKind; id: string; field: DataField }) {
	const client = follow(props.client, 'data')
	const value = () => client().data.value(props.kind, props.id, props.field.path)
	const changed = () => client().data.isChanged(props.kind, props.id, props.field.path)
	const set = (to: unknown) => {
		if (to === undefined) return
		client().said(client().data.set(props.kind, props.id, props.field.path, to))
	}
	const hint = () => props.field.hint ?? props.field.path
	const row = () => {
		const { field } = props
		switch (field.kind) {
			case 'boolean':
				return <ToggleRow label={fieldWords(field.name)} hint={hint()} value={value()} onChange={set} />
			case 'text':
				return <TextRow label={fieldWords(field.name)} hint={hint()} value={value()} onChange={set} />
			case 'list':
				return <ListRow client={props.client} field={field} value={value()} hint={hint()} onChange={set} />
			case 'id':
				return <IdRow client={props.client} field={field} value={value()} hint={hint()} onChange={set} />
			case 'choice':
				return (
					<ChoiceRow
						label={fieldWords(field.name)}
						hint={hint()}
						value={value()}
						options={(field.options ?? []).map((each) => ({ value: each, label: each }))}
						onChange={set}
					/>
				)
			case 'either':
				return (
					<EitherRow
						label={fieldWords(field.name)}
						hint={hint()}
						value={value()}
						options={field.options}
						orNumber={field.orNumber}
						min={field.min}
						max={field.max}
						step={field.step}
						onChange={set}
					/>
				)
			default:
				return (
					<NumberRow
						label={fieldWords(field.name)}
						hint={hint()}
						value={value()}
						placeholder='none'
						min={field.min}
						max={field.max}
						step={field.step ?? (field.kind === 'integer' ? 1 : 0.1)}
						onChange={set}
					/>
				)
		}
	}
	return (
		<div class='relative pl-3' data-data-field={props.field.path} data-changed={changed() ? '' : undefined}>
			<Show when={changed()}>
				<Button
					variant='bare'
					class={`${button} absolute top-[11px] left-0 size-[8px] rounded-full border-0 bg-accent p-0`}
					aria-label='Back as it was'
					tip='Changed, not kept: back as it was'
					onClick={() => client().data.reset(props.kind, props.id, props.field.path)}
				/>
			</Show>
			{row()}
		</div>
	)
}

/**
 * A list of things changed whole (`rows`: an ability's effects, an upgrade's changes, a start's units): each thing with
 * its type (an effect's), up, down and out, its fields under it, the lists inside it the same; one more added at the end
 * (`editor.data.addRow`, `removeRow`, `moveRow`, `retypeRow`)
 */
function RowsField(props: { client: PanelClient; kind: DataKind; id: string; field: DataField; fields: DataField[] }) {
	const client = follow(props.client, 'data')
	const data = () => client().data
	const path = () => props.field.path
	const rows = () => data().rows(props.kind, props.id, path())
	const said = (result: Parameters<PanelClient['said']>[0]) => client().said(result)
	const changed = () => data().isChanged(props.kind, props.id, path())
	/** The fields of the thing at a place: its own, and the lists inside it, not their things' */
	const fieldsAt = (place: number) => {
		const at = `${path()}.${place}.`
		const own = props.fields.filter((field) => field.path.startsWith(at))
		const inner = own.filter((field) => field.kind === 'rows').map((field) => `${field.path}.`)
		return own.filter(
			(field) =>
				!inner.some((list) => field.path.startsWith(list)) &&
				// its type is picked above it; a number by level is changed level by level
				!(props.field.types && field.path === `${at}type`) &&
				!((field.kind === 'number' || field.kind === 'integer') && Array.isArray(data().value(props.kind, props.id, field.path)))
		)
	}
	const typeOptions = (now?: unknown) => {
		const types = [...(props.field.types ?? [])]
		if (typeof now === 'string' && !types.includes(now)) types.unshift(now)
		return types.map((type) => ({ value: type, label: type }))
	}
	return (
		<div class='relative py-1 pl-3' data-tip={props.field.hint ?? path()} data-data-rows={path()} data-changed={changed() ? '' : undefined}>
			<Show when={changed()}>
				<Button
					variant='bare'
					class={`${button} absolute top-[11px] left-0 size-[8px] rounded-full border-0 bg-accent p-0`}
					aria-label='Back as it was'
					tip='Changed, not kept: back as it was'
					onClick={() => data().reset(props.kind, props.id, path())}
				/>
			</Show>
			<div class='mb-0.5 text-muted-foreground'>{fieldWords(props.field.name)}</div>
			<For each={rows()}>
				{(row, place) => (
					<div class='mb-1 rounded border border-border/40 py-1 pr-1 pl-2' data-data-row={place()}>
						<div class='flex items-center gap-1'>
							<span class='w-4 flex-none text-muted-foreground tabular-nums'>{place() + 1}</span>
							<Show when={props.field.types} fallback={<span class='min-w-0 flex-1' />}>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									value={typeof row.type === 'string' ? row.type : undefined}
									options={typeOptions(row.type)}
									onValue={(type) => said(data().retypeRow(props.kind, props.id, path(), place(), type))}
									aria-label={`The type of ${fieldWords(props.field.name)} ${place() + 1}`}
									data-data-row-type
								/>
							</Show>
							<Button
								variant='bare'
								class={iconButton}
								disabled={place() === 0}
								aria-label='Up'
								tip='One up: it goes before the one above'
								onClick={() => said(data().moveRow(props.kind, props.id, path(), place(), place() - 1))}
							>
								<Icon name='up' size={13} />
							</Button>
							<Button
								variant='bare'
								class={iconButton}
								disabled={place() === rows().length - 1}
								aria-label='Down'
								tip='One down: it goes after the one below'
								onClick={() => said(data().moveRow(props.kind, props.id, path(), place(), place() + 1))}
							>
								<Icon name='down' size={13} />
							</Button>
							<Button
								variant='bare'
								class={`${iconButton} hover:text-danger`}
								aria-label='Take it out'
								tip='Takes it out of the list'
								onClick={() => said(data().removeRow(props.kind, props.id, path(), place()))}
								data-data-row-remove
							>
								<Icon name='close' size={13} />
							</Button>
						</div>
						<For each={fieldsAt(place())}>
							{(field) =>
								field.kind === 'rows' ? (
									<RowsField client={props.client} kind={props.kind} id={props.id} field={field} fields={props.fields} />
								) : (
									<DataRow client={props.client} kind={props.kind} id={props.id} field={field} />
								)
							}
						</For>
					</div>
				)}
			</For>
			<Show when={!rows().length}>
				<span class={`${note} mt-0`}>none</span>
			</Show>
			<div class='mt-1'>
				<Show
					when={props.field.types}
					fallback={
						<Button
							variant='bare'
							class={control}
							tip='One more at the end, a copy of the last'
							onClick={() => said(data().addRow(props.kind, props.id, path()))}
							data-data-row-add
						>
							Add
						</Button>
					}
				>
					<Select
						searchable
						size='sm'
						value=''
						none='Add…'
						options={typeOptions()}
						onValue={(type) => said(data().addRow(props.kind, props.id, path(), type))}
						data-tip='One more at the end, of the type picked'
						aria-label={`Add to ${fieldWords(props.field.name)}`}
						data-data-row-add
					/>
				</Show>
			</div>
		</div>
	)
}

/**
 * One id of a kind of definition (`DataField.of`: the hall a race starts with), picked from what the game has of that
 * kind, by name; typed where the field says no kind
 */
function IdRow(props: { client: PanelClient; field: DataField; value: unknown; hint: string; onChange: (to: string) => void }) {
	const client = follow(props.client, 'data')
	const options = createMemo(() => {
		const of = props.field.of
		if (!of) return undefined
		return definitionsIn(client().registry, of)
			.map((def) => ({ value: def.id, label: (def as { name?: string }).name ?? def.id }))
			.sort((a, b) => a.label.localeCompare(b.label))
			.map(({ value, label }) => ({ value, label: label === value ? value : `${label} (${value})` }))
	})
	return (
		<Show
			when={options()}
			fallback={<TextRow label={fieldWords(props.field.name)} hint={props.hint} value={props.value} onChange={(to) => to !== undefined && props.onChange(to)} />}
		>
			{(known) => (
				<Label class={row} data-tip={props.hint} data-data-id-field={props.field.path}>
					<span class={rowName}>{fieldWords(props.field.name)}</span>
					<Select
						searchable
						size='sm'
						class='min-w-0 flex-1'
						value={typeof props.value === 'string' ? props.value : undefined}
						placeholder='none'
						options={known()}
						onValue={(id) => props.onChange(id)}
						aria-label={fieldWords(props.field.name)}
					/>
				</Label>
			)}
		</Show>
	)
}

/**
 * A list of words, in order: each a chip to take out, and one more added at the end. Of ids (`DataField.of`), picked
 * from what the game has of that kind, by name; of words, typed
 */
function ListRow(props: { client: PanelClient; field: DataField; value: unknown; hint: string; onChange: (to: string[]) => void }) {
	const client = follow(props.client, 'data')
	// one id where it may be one (`DataField.one`: a building's upgradesTo) is a list of one
	const list = () =>
		Array.isArray(props.value) ? (props.value as string[]) : props.field.one && typeof props.value === 'string' ? [props.value] : []
	const names = createMemo(() => {
		const of = props.field.of
		return of ? new Map(definitionsIn(client().registry, of).map((def) => [def.id, (def as { name?: string }).name ?? def.id])) : undefined
	})
	const [typed, setTyped] = createSignal('')
	/** A list of tags (`tags`, `targets.tags`): its chips by the tags' names and colours, its picker offering those in use */
	const isTags = () => !props.field.of && /(^|\.)tags$/.test(props.field.path)
	const tagDef = (word: string) => (isTags() ? client().registry.tags.find(word) : undefined)
	const add = (word: string) => {
		if (word && !list().includes(word)) props.onChange([...list(), word])
	}
	return (
		<div class='py-1' data-tip={props.hint} data-data-list-field={props.field.path}>
			<div class='mb-0.5 text-muted-foreground'>{fieldWords(props.field.name)}</div>
			<div class='flex flex-wrap gap-1'>
				<For each={list()}>
					{(word) => (
						<span
							class='inline-flex items-center gap-1 rounded-full border border-border bg-panel-deep py-0.5 pr-1.5 pl-2.5 text-[12px]'
							data-data-chip={word}
						>
							<Show when={tagDef(word)?.color}>
								{(color) => <span class='size-[8px] rounded-full' style={{ background: color() }} />}
							</Show>
							{names()?.get(word) ?? tagDef(word)?.name ?? word}
							<Button
								variant='bare'
								class='grid place-content-center text-muted-foreground hover:text-danger'
								aria-label={`Take ${word} out`}
								onClick={() => props.onChange(list().filter((each) => each !== word))}
							>
								<Icon name='close' size={12} />
							</Button>
						</span>
					)}
				</For>
				<Show when={!list().length}>
					<span class={`${note} mt-0`}>none</span>
				</Show>
			</div>
			<div class='mt-1'>
				<Show
					when={names()}
					fallback={
						<TextField
							variant='bare'
							class={`${input} w-full`}
							placeholder={isTags() ? 'Add a tag (those in use offered), then Enter' : 'Add a word, then Enter'}
							value={typed()}
							spellcheck={false}
							list={isTags() ? 'data-tags-in-use' : undefined}
							onInput={(e) => setTyped(e.currentTarget.value)}
							onKeyDown={(e) => {
								if (e.key !== 'Enter') return
								add(typed().trim())
								setTyped('')
							}}
						/>
					}
				>
					{(known) => (
						<Select
							searchable
							size='sm'
							value=''
							none='Add…'
							options={[...known()]
								.filter(([id]) => !list().includes(id))
								.sort((a, b) => a[1].localeCompare(b[1]))
								.map(([id, name]) => ({ value: id, label: name === id ? id : `${name} (${id})` }))}
							onValue={(id) => add(id)}
							data-tip={`Adds one of the ${props.field.of} at the end`}
							aria-label={`Add to ${fieldWords(props.field.name)}`}
						/>
					)}
				</Show>
			</div>
		</div>
	)
}

/** The tags in use, offered by a tag's field and the tagging of several: a list the fields name (`list`) */
function TagsInUse(props: { client: PanelClient }) {
	const client = follow(props.client, 'data')
	return (
		<datalist id='data-tags-in-use'>
			<For each={client().data.tags()}>{(tag) => <option value={tag.id}>{tag.def?.name ?? tag.id}</option>}</For>
		</datalist>
	)
}
