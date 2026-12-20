import { createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import type { DataSetChoice } from '@v12-engine/engine'
import { Button, ColorField, Select, TextField } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import type { SetRow } from '#editor/editor/dataSets'
import { TextRow, ToggleRow } from './rows'
import { chip, control, iconButton, input, note, title, follow } from './shared'
import { Icon } from './icons'

/*
 * The parts of the game's data kept by id, in the Data panel (items-and-spells plan, phase 9): its tags named and given
 * a look (Tags), its callings (Callings), and what it takes of each default set it took (Default sets). Each change is
 * `editor.data`'s (`setTag`, `setCalling`, `removeCalling`, `setChoice`), kept in data.json with Keep
 */

/** The dot of an entry changed and not kept yet, which takes it back */
function Changed(props: { changed: boolean; onReset: () => void }) {
	return (
		<Show when={props.changed}>
			<Button
				variant='bare'
				class='size-[8px] flex-none rounded-full border-0 bg-accent p-0'
				aria-label='Back as it was'
				tip='Changed, not kept: back as it was'
				onClick={props.onReset}
			/>
		</Show>
	)
}

/** A colour as a tag or a calling says it (`#e0a030`), or none */
function ColourRow(props: { value: string | undefined; onChange: (color: string | undefined) => void }) {
	return (
		<div class='field-row mb-1.5 flex items-center gap-1.5' data-tip='The colour it is shown in'>
			<span class='w-[38%] flex-none text-muted-foreground'>Colour</span>
			<ColorField value={props.value ?? '#888888'} onCommit={(value) => props.onChange(value)} />
			<Show when={props.value}>
				<Button variant='bare' class={chip} onClick={() => props.onChange(undefined)}>
					None
				</Button>
			</Show>
		</div>
	)
}

/** An entry with its fields, each set whole with the rest: undefined fields left out */
const without = <T extends object>(entry: T, change: Partial<T>): T => {
	const next: Record<string, unknown> = { ...entry, ...change }
	for (const key of Object.keys(next)) if (next[key] === undefined || next[key] === '') delete next[key]
	return next as T
}

/**
 * The tags of the game: every word its definitions say (`tags`) and those it names, how many say each; one opened
 * names it and gives it a look, and makes it one of a shop's filters (`TagDef`). `find` shows the definitions with it
 */
export function TagsList(props: { client: PanelClient; find: (tag: string) => void }): JSX.Element {
	const client = follow(props.client, 'data')
	const data = () => client().data
	const [open, setOpen] = createSignal<string>()
	const [adding, setAdding] = createSignal('')
	const said = (result: Parameters<PanelClient['said']>[0]) => client().said(result)
	const add = () => {
		const id = adding().trim().toLowerCase().replace(/^#/, '')
		if (!id) return
		said(data().setTag(id, { name: id }))
		setAdding('')
		setOpen(id)
	}
	return (
		<div class='grid gap-1' data-data-tags>
			<p class={`${note} mt-0`}>
				The words the game's definitions say in their tags. Name one, give it a colour and an icon, and make it a shop's filter; a tag with none
				of it still works, shown as its word. Data's search finds by them: <code>#attack</code>.
			</p>
			<For each={data().tags()}>
				{(tag) => {
					const def = () => tag.def ?? {}
					const set = (change: Record<string, unknown>) => said(data().setTag(tag.id, without(def(), change)))
					const count = () => Object.values(tag.uses).reduce((sum, n) => sum + (n ?? 0), 0)
					return (
						<div class='rounded border border-border/40 px-1.5 py-1' data-data-tag={tag.id}>
							<div class='flex items-center gap-1.5'>
								<Changed changed={data().isSectionChanged('tags', tag.id)} onReset={() => data().reset('tags', tag.id)} />
								<span class='size-[10px] flex-none rounded-full border border-border' style={{ background: def().color ?? 'transparent' }} />
								<Button variant='bare' class='min-w-0 flex-1 truncate text-left' onClick={() => setOpen(open() === tag.id ? undefined : tag.id)}>
									{def().name ?? tag.id}
									<Show when={def().name && def().name !== tag.id}>
										<span class='ml-1 text-faint-foreground'>#{tag.id}</span>
									</Show>
								</Button>
								<Show when={def().filter}>
									<span class={`${note} mt-0`} data-tip='One of a shop’s filters'>
										filter
									</span>
								</Show>
								<Button variant='bare' class={`${chip} tabular-nums`} tip='Shows the definitions with it' onClick={() => props.find(tag.id)} data-data-tag-find>
									{count()}
								</Button>
							</div>
							<Show when={open() === tag.id}>
								<div class='mt-1 pl-3'>
									<TextRow label='Name' hint='What the player sees it called: its word when left out' value={def().name} onChange={(name) => set({ name })} />
									<TextRow label='Line' hint='A line about it, shown when the pointer is over it' value={def().description} onChange={(description) => set({ description })} />
									<TextRow label='Icon' hint='An icon of its own, by path or by a name of the game’s icons' value={def().icon} onChange={(icon) => set({ icon })} />
									<ColourRow value={def().color} onChange={(color) => set({ color })} />
									<ToggleRow label='A shop’s filter' hint='One of the shop’s filters, a chip to pick' value={def().filter ?? false} onChange={(filter) => set({ filter: filter || undefined })} />
									<Show when={tag.def}>
										<Button variant='bare' class={control} onClick={() => said(data().setTag(tag.id, undefined))} data-data-tag-plain>
											Its word only
										</Button>
									</Show>
								</div>
							</Show>
						</div>
					)
				}}
			</For>
			<div class='mt-1 flex gap-1.5'>
				<TextField
					variant='bare'
					class={`${input} min-w-0 flex-1`}
					placeholder='A tag to name: burn'
					value={adding()}
					spellcheck={false}
					onInput={(event) => setAdding(event.currentTarget.value)}
					onKeyDown={(event) => event.key === 'Enter' && add()}
					aria-label='A tag to name'
					data-data-tag-new
				/>
				<Button variant='bare' class={control} onClick={add}>
					Add
				</Button>
			</div>
		</div>
	)
}

/**
 * The callings heroes may have (`CallingDef`), as they are now: each named, described, pictured and coloured over the
 * game's, one of its own added, one taken out (one of the default set by leaving it out of what is taken of it)
 */
export function CallingsList(props: { client: PanelClient }): JSX.Element {
	const client = follow(props.client, 'data')
	const data = () => client().data
	const [open, setOpen] = createSignal<string>()
	const [adding, setAdding] = createSignal({ id: '', name: '' })
	const said = (result: Parameters<PanelClient['said']>[0]) => client().said(result)
	const add = () => {
		const { id, name } = adding()
		if (!id.trim()) return
		said(data().setCalling(id.trim(), { name: name.trim() || id.trim() }))
		setAdding({ id: '', name: '' })
	}
	return (
		<div class='grid gap-1' data-data-callings>
			<p class={`${note} mt-0`}>
				What heroes are good at, each hero strong in some of them (its Callings, 1 to 3). They lock nothing: the shop's suggestions, the
				tooltips and the computer players go by them. Taken out, a calling of the default set is left out of it (Default sets).
			</p>
			<For each={data().callings()}>
				{(calling) => {
					const set = (change: Record<string, unknown>) => {
						const { id: _id, ...rest } = calling
						said(data().setCalling(calling.id, without(rest, change)))
					}
					return (
						<div class='rounded border border-border/40 px-1.5 py-1' data-data-calling={calling.id}>
							<div class='flex items-center gap-1.5'>
								<Changed changed={data().isSectionChanged('callings', calling.id)} onReset={() => data().reset('callings', calling.id)} />
								<span class='size-[10px] flex-none rounded-full border border-border' style={{ background: calling.color ?? 'transparent' }} />
								<Button variant='bare' class='min-w-0 flex-1 truncate text-left' onClick={() => setOpen(open() === calling.id ? undefined : calling.id)}>
									{calling.name}
									<span class='ml-1 text-faint-foreground'>{calling.id}</span>
								</Button>
								<Button
									variant='bare'
									class={`${iconButton} hover:text-danger`}
									aria-label={`Take ${calling.name} out`}
									tip='Takes it out of the game’s callings'
									onClick={() => said(data().removeCalling(calling.id))}
									data-data-calling-remove
								>
									<Icon name='close' size={13} />
								</Button>
							</div>
							<Show when={open() === calling.id}>
								<div class='mt-1 pl-3'>
									<TextRow label='Name' hint='What the player sees it called' value={calling.name} onChange={(name) => set({ name: name ?? calling.id })} />
									<TextRow label='Line' hint='What a hero of it does, in a few words' value={calling.description} onChange={(description) => set({ description })} />
									<TextRow label='Icon' hint='An image’s address, or a glyph the HUD draws' value={calling.icon} onChange={(icon) => set({ icon })} />
									<ColourRow value={calling.color} onChange={(color) => set({ color })} />
								</div>
							</Show>
						</div>
					)
				}}
			</For>
			<div class='mt-1 flex gap-1.5'>
				<TextField
					variant='bare'
					class={`${input} w-[40%]`}
					placeholder='Its id'
					value={adding().id}
					spellcheck={false}
					onInput={(event) => setAdding({ ...adding(), id: event.currentTarget.value })}
					aria-label='The id of a new calling'
					data-data-calling-new
				/>
				<TextField
					variant='bare'
					class={`${input} min-w-0 flex-1`}
					placeholder='Its name'
					value={adding().name}
					onInput={(event) => setAdding({ ...adding(), name: event.currentTarget.value })}
					onKeyDown={(event) => event.key === 'Enter' && add()}
					aria-label='The name of a new calling'
				/>
				<Button variant='bare' class={control} onClick={add}>
					Add
				</Button>
			</div>
		</div>
	)
}

/** How a set's choice is picked: its way, and the ids it names */
type Way = 'all' | 'except' | 'only' | 'none'

const wayOf = (choice: DataSetChoice): Way => (typeof choice === 'string' ? choice : choice.only ? 'only' : choice.except ? 'except' : 'all')
const idsOf = (choice: DataSetChoice): string[] => (typeof choice === 'string' ? [] : (choice.only ?? choice.except ?? []))

/**
 * What the game takes of each default set it took (`useDefaults`): all of it, all but some, only some, or none (start
 * empty). Its own definitions are made beside it with New, and the set's are changed like any other
 */
export function SetsList(props: { client: PanelClient; open: (kind: string) => void }): JSX.Element {
	const client = follow(props.client, 'data')
	const data = () => client().data
	return (
		<div class='grid gap-2' data-data-sets>
			<p class={`${note} mt-0`}>
				The engine's sets the game takes in its code. Start from all of one, leave some out, take only some, or start empty; add your own
				with New, and change the set's like any other. Keep writes the choice into data.json (<code>defaults</code>).
			</p>
			<For each={data().sets()} fallback={<p class={note}>The game takes no default set (useDefaults).</p>}>
				{(set) => <SetChoice client={props.client} set={set} open={props.open} />}
			</For>
		</div>
	)
}

function SetChoice(props: { client: PanelClient; set: SetRow; open: (kind: string) => void }): JSX.Element {
	const client = follow(props.client, 'data')
	const data = () => client().data
	const way = () => wayOf(props.set.choice)
	const ids = () => idsOf(props.set.choice)
	const names = createMemo(() => new Map(props.set.defs.map((def) => [def.id, def.name])))
	const choose = (next: Way, list: string[] = ids()) =>
		client().said(data().setChoice(props.set.id, next === 'all' || next === 'none' ? next : next === 'only' ? { only: list } : { except: list }))
	return (
		<div class='rounded border border-border/40 p-1.5' data-data-set={props.set.id}>
			<div class='flex items-center gap-1.5'>
				<Changed changed={data().isSectionChanged('defaults', props.set.id)} onReset={() => data().reset('defaults', props.set.id)} />
				<span class={`${title} min-w-0 flex-1 truncate`} data-tip={props.set.description}>
					{props.set.name}
				</span>
				<span class={`${note} mt-0 tabular-nums`} data-data-set-taken>
					{props.set.taken.length} of {props.set.defs.length}
				</span>
			</div>
			<Select
				searchable={false}
				size='sm'
				class='mt-1 w-full'
				value={way()}
				options={[
					{ value: 'all', label: 'All of it: start from the defaults' },
					{ value: 'except', label: 'All but some' },
					{ value: 'only', label: 'Only some' },
					{ value: 'none', label: 'None: start empty' }
				]}
				onValue={(value) => choose(value as Way, value === 'only' ? [...props.set.taken] : value === 'except' ? [] : ids())}
				aria-label={`What the game takes of ${props.set.name}`}
				data-data-set-way
			/>
			<Show when={way() === 'except' || way() === 'only'}>
				<div class='mt-1 flex flex-wrap gap-1'>
					<For each={ids()}>
						{(id) => (
							<span class='inline-flex items-center gap-1 rounded-full border border-border bg-panel-deep py-0.5 pr-1.5 pl-2.5 text-[12px]' data-data-set-id={id}>
								{names().get(id) ?? id}
								<Button
									variant='bare'
									class='grid place-content-center text-muted-foreground hover:text-danger'
									aria-label={`Take ${id} off the list`}
									onClick={() =>
										choose(
											way(),
											ids().filter((each) => each !== id)
										)
									}
								>
									<Icon name='close' size={12} />
								</Button>
							</span>
						)}
					</For>
					<Show when={!ids().length}>
						<span class={`${note} mt-0`}>{way() === 'only' ? 'nothing yet' : 'none left out yet'}</span>
					</Show>
				</div>
				<Select
					searchable
					size='sm'
					class='mt-1 w-full'
					value=''
					none={way() === 'only' ? 'Take one…' : 'Leave one out…'}
					options={props.set.defs.filter((def) => !ids().includes(def.id)).map((def) => ({ value: def.id, label: `${def.name} (${def.id})` }))}
					onValue={(id) => id && choose(way(), [...ids(), id])}
					aria-label={`Add to the list of ${props.set.name}`}
					data-data-set-add
				/>
			</Show>
			<Show when={['units', 'abilities', 'buffs', 'items', 'upgrades', 'races'].includes(props.set.kind)}>
				<Button variant='bare' class={`${control} mt-1`} onClick={() => props.open(props.set.kind)} data-data-set-open>
					Its {props.set.kind}, and your own beside them
				</Button>
			</Show>
		</div>
	)
}
