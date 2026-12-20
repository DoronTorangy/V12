import type { GroupInfo } from '#client/client/ui'
import type { Hands } from './hands'
import { DOUBLE_TAP_TIME } from './selection'

/** Control groups: selections kept under a number. They exist on this screen only, the game does not know about them */
export class ControlGroups {
	private readonly groups = new Map<number, number[]>()
	/** Goes up whenever the player changes a group: what the HUD shows of them may be different then */
	version = 0
	private lastRecall = { group: -1, time: 0 }

	constructor(private readonly hands: Hands) {}

	/** Makes the selection control group `number`. Assigning an empty selection clears the group */
	assign(number: number): void {
		this.version++
		const ids = this.hands.selector.commandable().map((entity) => entity.id)
		if (ids.length) this.groups.set(number, ids)
		else this.groups.delete(number)
	}

	/** Selects a control group. Doing it twice in a row looks at it as well */
	recall(number: number, add = false): boolean {
		const { state, selector: selection } = this.hands
		const ids = this.groups.get(number)?.filter((id) => this.commanded(id))
		if (!ids?.length) return false
		selection.select(add ? [...new Set([...selection.commandable().map((entity) => entity.id), ...ids])] : ids)

		const now = performance.now()
		if (this.lastRecall.group === number && now - this.lastRecall.time < DOUBLE_TAP_TIME) {
			const members = ids.map((id) => state.get(id)!).filter((entity) => !entity.hidden)
			if (members.length) {
				const x = members.reduce((sum, entity) => sum + entity.pos.x, 0) / members.length
				const z = members.reduce((sum, entity) => sum + entity.pos.z, 0) / members.length
				this.hands.onFocus?.({ x, z })
			}
		}
		this.lastRecall = { group: number, time: now }
		return true
	}

	/** Forgets a control group. What was in it stays where it is */
	delete(number: number): void {
		this.version++
		this.groups.delete(number)
	}

	/** Gives a group another number. A group that has that number takes the one that is freed: they trade places */
	move(from: number, to: number): void {
		this.version++
		const moved = this.groups.get(from)
		if (!moved || from === to) return
		const other = this.groups.get(to)
		this.groups.set(to, moved)
		if (other) this.groups.set(from, other)
		else this.groups.delete(from)
	}

	/**
	 * Drops members the player no longer knows about or may no longer command (taken by another player: a charm, a
	 * possession, a control no longer shared), and groups with none left: a group is what the player commands, as
	 * `assign` makes it, and a recall would select the taken one among their own
	 */
	prune(): void {
		for (const [number, ids] of this.groups) {
			// most frames nothing is gone: nothing new is made then
			if (this.allCommanded(ids)) continue
			const kept = ids.filter((id) => this.commanded(id))
			if (kept.length === 0) this.groups.delete(number)
			else if (kept.length !== ids.length) this.groups.set(number, kept)
			this.version++
		}
	}

	/** Whether the screen knows the entity and the player may command it */
	private commanded(id: number): boolean {
		const entity = this.hands.state.get(id)
		return !!entity && this.hands.state.mayCommand(entity)
	}

	/** Whether every one of these is known and the player's to command. A plain loop: it runs every frame */
	private allCommanded(ids: readonly number[]): boolean {
		for (const id of ids) if (!this.commanded(id)) return false
		return true
	}

	/** The groups the way the HUD shows them, in the order of their numbers, 0 last */
	describe(): GroupInfo[] {
		const { state, icons } = this.hands
		const selected = new Set(this.hands.selector.ids)
		const result: GroupInfo[] = []
		for (const [number, ids] of [...this.groups].sort((a, b) => (a[0] || 10) - (b[0] || 10))) {
			const members = ids.map((id) => state.get(id)).filter((entity) => !!entity)
			if (members.length === 0) continue
			const kinds = new Map<string, number>()
			for (const member of members) kinds.set(member.def.id, (kinds.get(member.def.id) ?? 0) + 1)
			result.push({
				number,
				count: members.length,
				name: this.hands.nameOf('unit', members[0].def.id),
				icon: icons.units?.[members[0].def.id],
				members: [...kinds].map(([unit, count]) => this.hands.wordsOf({ key: 'groups.members', params: { count, unit } })!).join(', '),
				active: members.length === selected.size && members.every((entity) => selected.has(entity.id))
			})
		}
		return result
	}
}
