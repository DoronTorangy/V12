import { Show } from 'solid-js'
import type { FxModel } from '#editor/editor/fxModel'
import { FX_TEMPLATES } from '#editor/editor/fxTemplates'
import type { PanelClient } from '#editor/editor/panels'
import { searchEntries } from '#editor/editor/search'
import { Button, SearchSelect, Select, TextField } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton, labelButton, note, row, rowName } from './shared'

/*
 * The Effects panel's bar (design review D18): an effect found by name and by what it is, a new one; what is wrong with fx.json, whether the game's view
 * reads it, and the field a name is asked in. What it does is the model's
 */

/**
 * The Effects panel's bar, and the field a name is asked in under it
 *
 * @internal
 */
export function FxBar(props: { model: FxModel; client: PanelClient; fileError: () => string | undefined }) {
	const { picked, listed, makeNew, readsFile, asking, setAsking } = props.model
	return (
		<>
			<div class={row}>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					placeholder='Find an effect…'
					value={picked() || undefined}
					options={listed()}
					find={(options, query) =>
						searchEntries(
							options.map((option) => ({ ...option, id: option.value, kind: option.detail ?? '', run: () => {}, source: '' })),
							query
						).map((entry) => ({ value: entry.id, label: entry.label, detail: entry.kind, words: entry.words }))
					}
					onValue={(value) => picked.set(value)}
					aria-label='Find an effect'
					data-tip='Every effect of the game, then the ready-made ones: type to find one by its name or what it is'
				/>
				<Select
					size='sm'
					class='w-[120px] flex-none'
					wide={false}
					value={undefined}
					none='From a template'
					aria-label='New effect from a template'
					data-tip='A new effect of the game, made from one of these'
					onValue={(id) => id && props.model.fromTemplate(id)}
					options={Object.entries(FX_TEMPLATES).map(([value, template]) => ({ value, label: template.label, detail: template.about }))}
				/>
				<Button variant='bare' class={iconButton} tip='A new effect of the game' onClick={makeNew} data-fx-new>
					<Icon name='add' size={16} />
				</Button>
			</div>
			<Show when={props.fileError()}>{(error) => <p class={`${note} text-danger!`}>fx.json: {error()}</p>}</Show>
			<Show when={!readsFile()}>
				<p class={note} data-fx-unread>
					The game's view does not read fx.json yet: what is tuned here is drawn in the editor, and in its games once the view says{' '}
					<code>layFiles(view, [[FX_FILE, fxFile]])</code>.
				</p>
			</Show>
			<Show when={asking()}>
				{(asked) => (
					<form
						class={row}
						data-fx-ask
						onSubmit={(event) => {
							event.preventDefault()
							const { name: typed, then } = asked()
							const name = typed.trim()
							if (!/^[a-z0-9][a-z0-9_.:-]*$/i.test(name)) return props.client.say(`"${name}" cannot be the name of an effect`)
							setAsking(undefined)
							then(name)
						}}
					>
						<span class={rowName}>{asked().label}</span>
						<TextField size='sm' class='min-w-0 flex-1' value={asked().name} onValue={(name) => setAsking({ ...asked(), name })} autofocus />
						<Button variant='bare' class={labelButton} type='submit'>
							OK
						</Button>
						<Button variant='bare' class={iconButton} onClick={() => setAsking(undefined)} tip='Cancel'>
							<Icon name='close' size={14} />
						</Button>
					</form>
				)}
			</Show>
		</>
	)
}
