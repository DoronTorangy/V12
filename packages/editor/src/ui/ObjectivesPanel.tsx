import { createSignal, Index, onCleanup, Show } from 'solid-js'
import type { MapObjective, MessageRef } from '@v12-engine/engine'
import { QuestLog } from '@v12-engine/client/hud'
import { Button, createReorder, reorderLine } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import { addButton, follow, h3, note, removeButton, selectionPanel } from './shared'
import { ChoiceRow, TextRow, ToggleRow } from './rows'
import { Icon } from './icons'

const GIVEN = [
	{ value: 'start', label: 'At the start' },
	{ value: 'rule', label: 'By a rule' }
]

/** The key of words as the field shows it: their key, without the params a file may give them */
const keyOf = (text: MessageRef | undefined): string => (text === undefined ? '' : typeof text === 'string' ? text : text.key)

/** Words given a new key, the params a file gave them kept */
const rekeyed = (was: MessageRef | undefined, key: string): MessageRef => (typeof was === 'object' && was.params ? { key, params: was.params } : key)

/**
 * The Objectives panel (campaign plan EQ3): the map's objectives (`GameMap.data.objectives`), each with its id, its
 * words (a message key, or the words themselves) and what they say in the view's words, more about it, whether the
 * mission needs it, and when it is given (at the start, or by a rule); dragged by the grip to another place; and the
 * quest log as the HUD draws it (`QuestLog`). Each change a step of the history; in code, `editor.objectives`
 */
export function ObjectivesPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'map', 'registries')
	const objectives = () => client().objectives.list()
	const reorder = createReorder({ onReorder: (from, to) => props.editor.objectives.move(from, to) })
	const set = (index: number, change: Partial<MapObjective>) => props.editor.objectives.set(index, change)
	// shown from a problem of the map's checks, or the search of everything: by its id, or its place where it has none
	const [shown, setShown] = createSignal<number>()
	let list: HTMLDivElement | undefined
	onCleanup(
		props.panel.onReveal((entry) => {
			const index = objectives().findIndex((objective, i) => objective.id === entry || (!objective.id && String(i) === entry))
			if (index < 0) return
			setShown(index)
			list?.querySelector(`[data-objective="${index}"]`)?.scrollIntoView({ block: 'nearest' })
		})
	)
	return (
		<aside class={selectionPanel} data-objectives-panel>
			<Show when={!client().objectives.given()}>
				<p class={`${note} mt-2!`} data-objectives-not-given>
					This game does not give a map’s objectives: they are given by the map objectives pack (`mapObjectives()` in its packs), or read by its own
					rules (`mapObjectivesOf`)
				</p>
			</Show>
			<Show when={!objectives().length}>
				<p class={note}>What the map sets its players to do: burn the camp, keep the hall. Given at the start, or by a rule</p>
			</Show>
			<div class='grid gap-2' ref={list}>
				<Index each={objectives()}>
					{(objective, index) => (
						<div
							class={cn('grid gap-0.5 rounded border border-border p-2', reorderLine(reorder.lineAt(index)), shown() === index && 'border-accent')}
							data-objective={index}
							data-objective-id={objective().id}
							{...reorder.target(index)}
						>
							<div class='mb-1 flex items-center gap-2'>
								<span
									class='-mx-1 flex cursor-grab items-center text-muted-foreground hover:text-foreground'
									data-tip='Drag to another place: the order they are given and shown in'
									data-objective-grip={index}
									{...reorder.handle(index)}
								>
									<Icon name='grip' size={14} />
								</span>
								<span class='min-w-0 flex-1 truncate text-[12px] text-muted-foreground'>
									{index + 1}. {client().objectives.words(objective().text) || 'No words'}
								</span>
								<Button
									variant='bare'
									class={removeButton}
									aria-label='Remove'
									data-tip='Take this objective away'
									onClick={() => props.editor.objectives.remove(index)}
								>
									<Icon name='delete' size={14} />
								</Button>
							</div>
							<TextRow
								label='Id'
								hint='What the rules know it by (giveMapObjective, world.objectives.complete): give it a prefix of the game’s'
								value={objective().id}
								placeholder='campaign.raze'
								onChange={(value) => set(index, { id: value ?? '' })}
							/>
							<TextRow
								label='Words'
								hint='A message key the game has words for (GameView.hud.messages), or the words themselves'
								value={keyOf(objective().text)}
								placeholder='obj.raze, or Burn the camp'
								onChange={(value) => set(index, { text: rekeyed(objective().text, value ?? '') })}
							/>
							<TextRow
								label='More about it'
								hint='Shown under it when the player opens it in the quest log: a message key, or the words'
								value={keyOf(objective().detail)}
								placeholder='none'
								onChange={(value) => set(index, { detail: value === undefined ? undefined : rekeyed(objective().detail, value) })}
							/>
							<ToggleRow
								label='The mission needs it'
								hint='All of them done is a victory, one failed a defeat (objectiveVictory). Optional ones are listed apart'
								value={objective().required !== false}
								onChange={(required) => set(index, { required })}
							/>
							<ChoiceRow
								label='Given'
								hint='At the start, to every player a person plays; or when the rules say, by its id (giveMapObjective)'
								value={objective().at}
								options={GIVEN}
								onChange={(at) => set(index, { at: at === 'rule' ? 'rule' : 'start' })}
							/>
						</div>
					)}
				</Index>
			</div>
			<Button variant='bare' class={`${addButton} mt-2 w-full`} data-add-objective tip='A new objective on this map: what the player is asked to do' onClick={() => props.editor.objectives.add()}>
				<Icon name='add' size={14} /> Add an objective
			</Button>
			<Show when={objectives().length}>
				<h3 class={h3}>In the quest log</h3>
				<p class={`${note} mb-2`}>As the player sees them once given, in the view’s words: a click opens more about one</p>
				<section class='panel w-[250px] max-w-full px-3 pt-2 pb-2.5 text-[13px]' aria-label='Quest log' data-objectives-preview>
					<QuestLog objectives={client().objectives.questLog()} />
				</section>
			</Show>
		</aside>
	)
}
