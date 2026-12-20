import { Match, Show, Switch } from 'solid-js'
import type { FloatsFile } from '@v12-engine/client'
import { FLOATS_FILE, PRESET_FLOATS } from '@v12-engine/client/common'
import { createFloatsModel, FLOAT_ORIGIN_WORDS, floatKindName, PRESET_KINDS } from '#editor/editor/floatsModel'
import type { EditorPanelProps, PanelClient, PanelSearchEntry } from '#editor/editor/panels'
import { Button, ListPanel, SearchSelect, Tabs, TextField } from '@v12-engine/client/kit'
import { LifeFields, MergeFields } from './FloatsLife'
import { LookFields } from './FloatsLook'
import { Motions } from './FloatsMotions'
import { FloatsStage } from './FloatsStage'
import { chip, chips, note } from './shared'
import { usePanelFile } from './viewFile'

/*
 * The Words panel (indicators-plan F5): the floating words of each kind tuned by eye. The game's kinds listed (and one
 * added from the ready-made set, or a game event's), a unit type's model on a stage with the client's own floating text
 * drawn over it, fired by kind as the game floats its event ("Hit", "×10 fast", "Heal", "Level up"...), with the plate
 * under the words; each field of the kind's def a control of the kit's (what is worked out in code shown as such): its
 * look, its motions (added, taken away, moved, eased), its life, and how hits become one number. What is set is written
 * into the game's `floats.json`, laid over its code (`FLOATS_FILE`), saved with the map (Ctrl+S), undone with Ctrl+Z,
 * and floated at once in a game played here.
 *
 * What it shows and does is its model (`createFloatsModel`, design review D18): this puts the pieces together
 * (`FloatsStage`, `LookFields`, `Motions`, `LifeFields`, `MergeFields`)
 */

/** The search's entries: a kind's words */
const entryOf = (kind: string) => `floats:${kind}`

/**
 * The panel's entries in the editor's search: each kind the game floats, and the ready-made ones it could
 *
 * @beta
 */
export function floatsSearch(editor: PanelClient): PanelSearchEntry[] {
	const kinds = [...new Set([...Object.keys(editor.view.hud?.floats ?? {}), ...PRESET_KINDS])]
	return kinds.map((kind) => ({
		id: entryOf(kind),
		label: `${floatKindName(kind)} words`,
		detail: kind in (editor.view.hud?.floats ?? {}) ? 'floats.json' : 'ready-made',
		words: `floating text words combat numbers float ${kind}`
	}))
}

export function FloatsPanel(props: EditorPanelProps) {
	const { panel } = props
	// the file, as it is and as it changes on disk; written as a step of the history
	const floatsFile = usePanelFile<FloatsFile>(props.editor, FLOATS_FILE, {})
	const fileError = floatsFile.error
	const model = createFloatsModel(props.editor, panel, floatsFile)
	const { picked, tab, newKind, setNewKind, readsFile, codeOf, inFile, originOf, kindsListed, addable, shownRule, shownDef, editable, dropped } =
		model
	const { makeOwn, asCode, floatIt, floatNothing, copyAsJson, edit, setField, field, addKind, eases } = model
	const def = () => shownDef() ?? {}

	return (
		<aside
			class='relative flex h-full min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-panel px-3 pt-2 pb-3 text-[13px] text-foreground [&>*]:flex-none'
			data-floats-panel
		>
			<ListPanel
				items={kindsListed()}
				id={(item) => item.id}
				label={(item) => item.name}
				words={(item) => item.words}
				search
				placeholder='Find a kind'
				value={[picked()]}
				onValue={(ids) => ids[0] && picked.set(ids[0])}
				render={(item) => (
					<span class='flex min-w-0 flex-1 items-baseline gap-2' data-floats-kind={item.id}>
						<span class='truncate'>{item.name}</span>
						<span class='ml-auto flex-none text-[11px] text-faint-foreground'>
							{inFile(item.id) ? (originOf(item.id) === 'off' ? 'off' : 'floats.json') : 'code'}
						</span>
					</span>
				)}
				class='h-[200px] min-h-[96px] flex-none resize-y overflow-hidden'
				aria-label='The kinds of floating words'
			/>
			<div class='mt-1 flex items-center gap-1.5'>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					value={undefined}
					placeholder='Add a ready-made kind'
					onValue={(value) => value && addKind(value)}
					options={addable()}
					aria-label='Add a ready-made kind'
					data-tip='The ready-made words of a kind the game does not float yet'
				/>
			</div>
			<div class='mt-1 flex items-center gap-1.5'>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					value={newKind()}
					placeholder="A game event's id, resource.<pool>"
					onInput={(event) => setNewKind(event.currentTarget.value)}
					onKeyDown={(event) => event.key === 'Enter' && addKind(newKind())}
					aria-label='A kind of the game’s own'
					data-tip='The id of an event of the game’s that floats words (resource.<pool> for a pool of its own): added to the list to set'
				/>
				<Button
					variant='bare'
					class={chip}
					disabled={!newKind().trim()}
					onClick={() => addKind(newKind())}
					data-floats-add-own
					tip='Adds the kind typed to the list'
				>
					Add
				</Button>
			</div>
			<Show when={fileError()}>{(error) => <p class={`${note} text-danger!`}>floats.json: {error()}</p>}</Show>
			<Show when={!readsFile()}>
				<p class={note} data-floats-unread>
					The game's view does not read floats.json yet: what is set here floats here and in a game played here, and in its games once the view says{' '}
					<code>layFiles(view, [[FLOATS_FILE, floatsFile]])</code>.
				</p>
			</Show>

			<div class='mt-2 flex items-baseline gap-2'>
				<h3 class='m-0 truncate font-display text-[17px] font-bold text-accent' data-floats-name>
					{floatKindName(picked())}
				</h3>
				<span class='text-[11px] text-faint-foreground' data-floats-origin={originOf(picked())}>
					{FLOAT_ORIGIN_WORDS[originOf(picked())]}
				</span>
			</div>
			<div class={`${chips} mt-1`}>
				<Show when={!editable() && shownRule() !== null && originOf(picked()) !== 'none'}>
					<Button variant='bare' class={chip} onClick={makeOwn} data-floats-own tip='Copied into floats.json as it is now, to change'>
						Make its own
					</Button>
				</Show>
				<Show when={inFile(picked())}>
					<Button variant='bare' class={chip} onClick={asCode} data-floats-as-code tip='Takes away what floats.json says of it'>
						{codeOf(picked()) !== undefined ? "As the code's" : 'Take it out'}
					</Button>
				</Show>
				<Show
					when={shownRule() !== null && originOf(picked()) !== 'none'}
					fallback={
						<Button variant='bare' class={chip} onClick={floatIt} data-floats-on>
							Float it
						</Button>
					}
				>
					<Button variant='bare' class={chip} onClick={floatNothing} data-floats-off tip='Nothing floats for it (null in floats.json)'>
						Float nothing
					</Button>
				</Show>
				<Button variant='bare' class={chip} onClick={copyAsJson} tip='These words as JSON on the clipboard: for floats.json, or code'>
					Copy as JSON
				</Button>
			</div>
			<Show when={!editable() && dropped().length}>
				<p class={note} data-floats-code>
					Worked out in code: {dropped().join(', ')}. Made its own, those are left out.
				</p>
			</Show>

			<FloatsStage client={props.editor} model={model} panel={panel} />

			<Switch>
				<Match when={shownRule() === null || originOf(picked()) === 'none'}>
					<p class={note} data-floats-nothing>
						Nothing floats for it: Float it puts up {picked() in PRESET_FLOATS ? 'the ready-made words' : 'its number'} to change.
					</p>
				</Match>
				<Match when={typeof shownRule() === 'function'}>
					<p class={note} data-floats-function>
						Worked out in code for each float: make it its own to set it here, from what it gives for a sample.
					</p>
				</Match>
				<Match when={shownDef()}>
					<Tabs
						class='mt-2 grid-cols-[minmax(0,1fr)]'
						value={tab()}
						onValue={(id) => tab.set(id)}
						tabs={[
							{ id: 'look', label: 'Look', tip: 'What the words say and how: font, colour, outline, box, icon' },
							{ id: 'motion', label: 'Motion', tip: 'How they move: rise, drift, arc, pop, bounce…, each with its ease' },
							{ id: 'life', label: 'Life', tip: 'How long they last and fade, where they start, whether they follow the unit, how many at once' },
							{ id: 'merge', label: 'Merge', tip: 'Words of the same kind close together made one' }
						]}
					>
						{(shown) => (
							<div class='grid gap-[3px]' data-floats-fields={shown}>
								<Show when={shown === 'look'}>
									<LookFields field={field} set={setField} />
								</Show>
								<Show when={shown === 'motion'}>
									<Motions at='motion' motions={def().motion} eases={eases()} edit={edit} empty='None of its own: it rises 1.5 as the client does' />
								</Show>
								<Show when={shown === 'life'}>
									<LifeFields field={field} set={setField} />
								</Show>
								<Show when={shown === 'merge'}>
									<MergeFields field={field} set={setField} edit={edit} eases={eases()} />
								</Show>
							</div>
						)}
					</Tabs>
				</Match>
			</Switch>
		</aside>
	)
}
