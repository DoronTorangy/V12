import { Pages } from './Pages'
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js'
import { type ActionDef, type Actions, type Binding, isHeldKey, isPad, pressed } from '#client/client/actions'
import { ACTION_GROUPS } from '#client/client/gameActions'
import { inputDevice } from '#client/client/pad/device'
import { pads } from '#client/client/pad/reader'
import { Button, KeyText, Kbd, Text } from '#client/ui/kit/index'
import { SearchField } from '#client/ui/kit/components.tsx'
import { fuzzyBy } from '#client/ui/kit/search'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'
import type { Words } from '#client/client/language'

/** What an action is called in the player's language (`action.<id>`), else as it is defined */
const labelOf = (words: Words, def: { id: string; label: string }) => words.textOr(`action.${def.id}`, def.label)

/**
 * The keys, for the player to put where they like (`client.keys`): every action under its heading with the keys it is
 * on, each to take off, another to add by pressing it, and the way back to the keys it comes with. Two actions on one
 * key are said. A key is the place it has on the keyboard, shown as the player's keyboard has it.
 *
 * Any set of actions is listed so: the map editor's are (`editor.keys`). `when` gives the words for when an action
 * counts (`ActionDef.when`), where they are not the game's own
 *
 * @beta
 */
export function KeysList<C>(props: {
	keys: Actions<C>
	when?: Record<string, string>
	/** Which actions are listed, where not all are: those of any use in the game (`actionApplies`) */
	applies?: (def: ActionDef<C>) => boolean
	/** One group of them at a time, their names down the side, where the settings are on pages too (`GameSettings.pages`) */
	paged?: boolean
	/** Which actions are listed after the rest, in their order (those that count in one place alone: they are asked first, but used last) */
	last?: (def: ActionDef<C>) => boolean
}) {
	const { keys } = props
	const words = useWords()
	const [find, setFind] = createSignal('')
	/** The action a key is being picked for */
	const [picking, setPicking] = createSignal<string | null>(null)

	const groups = createMemo(() => {
		const sought = find().trim()
		const by = new Map<string, ActionDef<C>[]>()
		const { last } = props
		const all = keys.list()
		const ordered = (last ? [...all.filter((each) => !last(each)), ...all.filter(last)] : all).filter((def) => !props.applies || props.applies(def))
		// by its name, or by a key it is on: the best first, a typo's nearest last (the kit's search)
		const shown = sought
			? fuzzyBy(ordered, sought, [
					{ name: 'name', get: (def) => labelOf(words, def) },
					{ name: 'keys', words: true, get: (def) => keys.keys(def.id) }
				]).map((hit) => hit.item)
			: ordered
		for (const def of shown) by.set(def.group, [...(by.get(def.group) ?? []), def])
		// the client's headings first, in their order, then the game's own
		const known = Object.keys(ACTION_GROUPS).filter((group) => by.has(group))
		return [...known, ...[...by.keys()].filter((group) => !(group in ACTION_GROUPS))].map((group) => ({ group, defs: by.get(group)! }))
	})

	// a key for an action: the next one pressed, with what is held with it. A key that is held with others (Alt) is
	// the key itself once let go of with nothing else pressed. Esc leaves the action as it is
	createEffect(() => {
		const id = picking()
		const def = id ? keys.def(id) : undefined
		if (!id || !def) return
		let alone: string | undefined
		const take = (event: Event) => {
			event.preventDefault()
			event.stopImmediatePropagation()
		}
		const down = (event: KeyboardEvent) => {
			take(event)
			if (event.repeat) return
			if (event.code === 'Escape') return void setPicking(null)
			// a button's action is not put on a key
			if (def.pointer) return
			if (isHeldKey(event.code)) return void (alone = event.code)
			keys.add(id, pressed(event))
			setPicking(null)
		}
		const up = (event: KeyboardEvent) => {
			take(event)
			if (def.pointer || event.code !== alone) return
			keys.add(id, { code: alone })
			setPicking(null)
		}
		// a press anywhere else is not a key: it leaves the action as it is
		const away = (event: PointerEvent) => {
			if (!(event.target instanceof Element && event.target.closest(`[data-picking]`))) setPicking(null)
		}
		// a button of a controller, or one with another held: alone it is known as it is let go of. Start leaves the action as it is
		let button: string | undefined
		const unheard = pads.listen((press) => {
			if (press.repeat) return true
			if (press.button === 'Start') setPicking(null)
			else if (press.down && !press.held.length) button = press.code
			else if (press.down || press.code === button) {
				keys.add(id, press.down ? { code: press.code, pad: press.held[0] } : { code: press.code })
				setPicking(null)
			}
			return true
		}, 100)
		onCleanup(unheard)
		window.addEventListener('keydown', down, true)
		window.addEventListener('keyup', up, true)
		window.addEventListener('pointerdown', away, true)
		onCleanup(() => {
			window.removeEventListener('keydown', down, true)
			window.removeEventListener('keyup', up, true)
			window.removeEventListener('pointerdown', away, true)
		})
	})

	const rows = (defs: () => ActionDef<C>[]) => (
		<For each={defs()}>
			{(def) => <ActionRow keys={keys} def={def} when={props.when} picking={picking() === def.id} pick={(on) => setPicking(on ? def.id : null)} />}
		</For>
	)
	const named = (group: string) => words.textOr(`action.group.${group}`, ACTION_GROUPS[group] ?? group)
	const all = () => (
		<div class='scroll-thin grid max-h-[50vh] gap-4 overflow-y-auto pe-1'>
			<For each={groups()} fallback={<Text kind='note'>{words.text('ui.keys.nothing')}</Text>}>
				{(group) => (
					<section class='grid gap-1.5' data-group={group.group}>
						<Text kind='heading'>{named(group.group)}</Text>
						{rows(() => group.defs)}
					</section>
				)}
			</For>
		</div>
	)
	return (
		<div class='grid gap-3' data-keys={props.paged ? 'pages' : ''}>
			<div class='grid gap-1'>
				<SearchField size='sm' placeholder={words.text('ui.keys.find')} aria-label={words.text('ui.keys.find')} value={find()} onValue={setFind} />
				<Text kind='note'>{words.text('ui.keys.note')}</Text>
			</div>
			{/* (one looked for is looked for in every group) */}
			<Show when={props.paged && !find().trim()} fallback={all()}>
				<Pages pages={groups().map(({ group, defs }) => ({ id: group, label: named(group), defs }))} label={words.text('ui.menu.keys')}>
					{(page) => rows(() => page().defs)}
				</Pages>
			</Show>
			<div class='flex justify-end'>
				<Button size='sm' variant='ghost' disabled={!keys.changed()} onClick={() => keys.reset()}>
					{words.text('ui.keys.reset')}
				</Button>
			</div>
		</div>
	)
}

/** One action: its name, the keys it is on, one more to pick, and what else is on a key of its own */
function ActionRow<C>(props: { keys: Actions<C>; def: ActionDef<C>; when?: Record<string, string>; picking: boolean; pick: (on: boolean) => void }) {
	const { keys, def } = props
	const words = useWords()
	const label = () => labelOf(words, def)
	const shared = createMemo(() => {
		const others = new Map<string, { label: string; clash: boolean }>()
		for (const each of keys.sharing(def.id))
			others.set(each.action.id, { label: labelOf(words, each.action), clash: each.clash || !!others.get(each.action.id)?.clash })
		return [...others.values()]
	})
	const clashing = () => shared().filter((other) => other.clash)
	const others = () => shared().filter((other) => !other.clash)
	/** A button pressed on the one that picks, while it picks for an action of the pointer's: that button is it */
	const pressButton = (event: PointerEvent) => {
		if (!props.picking || !def.pointer) return
		event.preventDefault()
		event.stopPropagation()
		keys.add(def.id, pressed(event))
		props.pick(false)
	}
	return (
		<div class='grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5' data-action={def.id}>
			<span class='text-[14px]' data-tip={def.hint === undefined ? undefined : words.textOr(`action.${def.id}.hint`, def.hint)}>
				{label()}
				<Show when={def.when && (props.when?.[def.when] ?? words.textOr(`ui.keys.when.${def.when}`, def.when))}>
					{(when) => <span class='text-muted-foreground'> · {when()}</span>}
				</Show>
				<Show when={def.held}>
					<span class='text-muted-foreground'> · {words.text('ui.keys.held')}</span>
				</Show>
			</span>
			<span class='flex flex-wrap items-center justify-end gap-1.5'>
				<For
					each={[...keys.bindings(def.id), ...keys.padBindings(def.id)] as readonly Binding[]}
					fallback={<Text kind='note'>{words.text('ui.keys.noKey')}</Text>}
				>
					{(bound) => (
						<Button
							variant='bare'
							class='group inline-flex items-center gap-1 rounded-[3px] hover:text-danger'
							tip={words.text('ui.keys.remove')}
							aria-label={words.text('ui.keys.remove.of', { key: keys.show(bound), action: label() })}
							onClick={() => keys.remove(def.id, bound)}
						>
							<Kbd tone='accent' class='h-6 px-1.5 text-[12px] group-hover:border-danger group-hover:text-danger'>
								<KeyText text={keys.show(bound)} pad={isPad(bound)} />
							</Kbd>
						</Button>
					)}
				</For>
				<Button
					size='sm'
					variant={props.picking ? 'chosen' : 'default'}
					class={cn(!props.picking && 'w-7 px-0')}
					data-picking={props.picking ? '' : undefined}
					aria-label={words.text('ui.keys.add.of', { action: label() })}
					tip={props.picking ? undefined : words.text('ui.keys.add')}
					onContextMenu={(event) => event.preventDefault()}
					onPointerDown={pressButton}
					onClick={() => (!def.pointer || inputDevice() === 'gamepad') && props.pick(!props.picking)}
					onPointerUp={(event) => def.pointer && !props.picking && event.button === 0 && props.pick(true)}
				>
					{props.picking
						? words.text(inputDevice() === 'gamepad' ? 'ui.keys.pressPad' : def.pointer ? 'ui.keys.pressButton' : 'ui.keys.pressKey')
						: '+'}
				</Button>
				<Show when={keys.changed(def.id)}>
					<Button
						size='sm'
						variant='ghost'
						class='w-7 px-0'
						aria-label={words.text('ui.keys.restore.of', { action: label() })}
						tip={words.text('ui.keys.restore')}
						onClick={() => keys.reset(def.id)}
					>
						↺
					</Button>
				</Show>
			</span>
			<Show when={clashing().length}>
				<span class='col-span-2 text-end text-[12px] text-danger' data-clash>
					{words.text('ui.keys.clash', {
						actions: clashing()
							.map((other) => other.label)
							.join(', ')
					})}
				</span>
			</Show>
			<Show when={others().length && keys.changed(def.id)}>
				<span class='col-span-2 text-end text-[12px] text-muted-foreground' data-shared>
					{words.text('ui.keys.shared', {
						actions: others()
							.map((other) => other.label)
							.join(', ')
					})}
				</span>
			</Show>
		</div>
	)
}
