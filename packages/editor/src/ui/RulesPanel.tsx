import { createSignal, Index, onCleanup, Show } from 'solid-js'
import type { MissionRule } from '@v12-engine/engine'
import { Button, cn, createReorder, reorderLine } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import { addButton, follow, note, removeButton, selectionPanel } from './shared'
import { ChoiceRow, NumberRow, TextRow, ToggleRow } from './rows'
import { Icon } from './icons'
import { ConditionEditor, conditionWords, type RuleNames } from './RuleCondition'
import { ActionEditor, actionWords } from './RuleActions'

/** A choice standing for nothing picked, as a Select wants a value */
const FIRST = '*'

/**
 * The Rules panel (campaign plan MS1): the map's rules (`GameMap.data.rules`), each a card with its id, when it fires
 * (a condition of the computer players' language, as fields), whether once or every so often, as which player it is
 * asked, and what it does (a list of actions from the closed set); dragged by the grip to another order. Each change a
 * step of the history; in code, `editor.rules`
 */
export function RulesPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'map', 'registries', 'files')
	const rules = () => client().rules.list()
	const reorder = createReorder({ onReorder: (from, to) => props.editor.rules.move(from, to) })
	const set = (index: number, change: Partial<MissionRule>) => props.editor.rules.set(index, change)
	const names = (): RuleNames => {
		const editor = client()
		return {
			regions: editor.map.regions.map((region) => region.name),
			places: editor.rules.places(),
			units: editor.registry.units.all().map((unit) => ({ value: unit.id, label: unit.name ?? unit.id })),
			objectives: editor.objectives.list().map((objective) => objective.id),
			resources: editor.registry.resources.map((resource) => ({ value: resource.id, label: resource.name })),
			players: editor.map.players.map((player) => ({ value: String(player.id), label: `${player.name} (${player.id})` })),
			prefabs: editor.rules.prefabs().map((prefab) => ({ value: prefab.id, label: prefab.name })),
			cinematics: editor.rules.cinematics(),
			speakers: editor.rules.speakers(),
			named: editor.map.objects.flatMap((object) => (object.name ? [{ value: object.name, label: `${object.name} (${object.type})` }] : []))
		}
	}
	// shown from a problem of the map's checks, or the search of everything: by its id, or its place where it has none
	const [shown, setShown] = createSignal<number>()
	let list: HTMLDivElement | undefined
	onCleanup(
		props.panel.onReveal((entry) => {
			const index = rules().findIndex((rule, i) => rule.id === entry || (!rule.id && String(i) === entry))
			if (index < 0) return
			setShown(index)
			list?.querySelector(`[data-rule="${index}"]`)?.scrollIntoView({ block: 'nearest' })
		})
	)
	return (
		<aside class={selectionPanel} data-rules-panel>
			<Show when={!client().rules.run()}>
				<p class={`${note} mt-2!`} data-rules-not-run>
					This game does not run a map’s rules: they are run by the mission rules pack (`missionRules()` in its packs)
				</p>
			</Show>
			<Show when={!rules().length}>
				<p class={note}>
					What the mission does as the game goes: when the hero reaches the gate, give the objective and say a line. Each a condition and what it does
				</p>
			</Show>
			<div class='grid gap-2' ref={list}>
				<Index each={rules()}>
					{(rule, index) => (
						<div
							class={cn('grid gap-0.5 rounded border border-border p-2', reorderLine(reorder.lineAt(index)), shown() === index && 'border-accent')}
							data-rule={index}
							data-rule-id={rule().id}
							{...reorder.target(index)}
						>
							<div class='mb-1 flex items-center gap-2'>
								<span
									class='-mx-1 flex cursor-grab items-center text-muted-foreground hover:text-foreground'
									data-tip='Drag to another place: the order they are checked in'
									data-rule-grip={index}
									{...reorder.handle(index)}
								>
									<Icon name='grip' size={14} />
								</span>
								<span class='min-w-0 flex-1 truncate text-[12px] text-muted-foreground' data-rule-words>
									{index + 1}. When {conditionWords(rule().when)}
									{rule().do.length ? `: ${rule().do.map(actionWords).join(', ')}` : ''}
								</span>
								<Button
									variant='bare'
									class={removeButton}
									aria-label='Remove'
									data-tip='Take this rule away'
									onClick={() => props.editor.rules.remove(index)}
								>
									<Icon name='delete' size={14} />
								</Button>
							</div>
							<TextRow
								label='Id'
								hint='What the log and the checks know it by; no two the same'
								value={rule().id}
								placeholder='mission.gate'
								onChange={(value) => set(index, { id: value ?? '' })}
							/>
							<ConditionEditor value={rule().when} names={names()} onChange={(when) => set(index, { when })} />
							<ToggleRow
								label='Once'
								hint='The first time its condition turns true only, ever; else each time it does'
								value={rule().once === true}
								onChange={(once) => set(index, { once })}
							/>
							<NumberRow
								label='Again every'
								hint='Seconds: while its condition holds, fired again at most so often; left out, only as it turns true'
								value={rule().every}
								placeholder='never'
								min={1}
								onChange={(every) => set(index, { every })}
							/>
							<ChoiceRow
								label='Asked as'
								hint='The player the condition is about: whose “mine” and “enemy” are, whose objectives; the first player a person plays when left out'
								value={rule().as === undefined ? FIRST : String(rule().as)}
								options={[{ value: FIRST, label: 'The first person playing' }, ...names().players]}
								onChange={(as) => set(index, { as: as === FIRST ? undefined : Number(as) })}
							/>
							<div class='mt-1 grid gap-1' data-rule-actions>
								<Index each={rule().do}>
									{(action, at) => (
										<div class='grid grid-cols-[1fr_auto] items-start gap-1 rounded border border-border p-1.5' data-rule-action={at}>
											<ActionEditor
												value={action()}
												names={names()}
												blank={(kind) => props.editor.rules.blank(kind)}
												speakers={client()}
												onChange={(value) => props.editor.rules.setAction(index, at, value)}
											/>
											<Button
												variant='bare'
												class={`${removeButton} mt-1`}
												aria-label='Remove the action'
												data-tip='Take this action away'
												onClick={() => props.editor.rules.removeAction(index, at)}
											>
												<Icon name='delete' size={14} />
											</Button>
										</div>
									)}
								</Index>
								<Button variant='bare' class={`${addButton} w-full`} data-add-action onClick={() => props.editor.rules.addAction(index)}>
									<Icon name='add' size={14} /> Add an action
								</Button>
							</div>
						</div>
					)}
				</Index>
			</div>
			<Button
				variant='bare'
				class={`${addButton} mt-2 w-full`}
				data-add-rule
				tip='A new rule on this map: when something happens, if it holds, what is done'
				onClick={() => props.editor.rules.add()}
			>
				<Icon name='add' size={14} /> Add a rule
			</Button>
		</aside>
	)
}
