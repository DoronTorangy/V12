/**
 * The blows and gestures made for the twenty-five of the Red Centuries (`art/strikes/`, built by `art/moves.py`): each has three blows that go
 * over into one another, a gesture for each of four abilities, and some one more. They lie in a file of their own beside each model
 * (`folk/tidesworn.moves.glb`, clips alone), and nobody loads them who does not ask: `moved(model, id)`
 */
import type { BlendDef, ClipDef, ModelDef } from '@v12-engine/client'
import told from './moves.json'

/** What a clip of theirs is */
export interface Move {
	seconds: number
	/** At which second it strikes, or lets go */
	hit?: number
	/** Played on the upper body alone: the legs go on with what they do */
	mask?: 'upper'
}

/** Every one of them, by who it is for and its name: `Strike_1`, `Strike_2`, `Strike_3`, `Cast_Q`, … */
export const moves = told as unknown as Readonly<Record<string, Readonly<Record<string, Move>> | undefined>>

const clipOf = ({ seconds, hit, mask }: Move): ClipDef => ({
	...(hit !== undefined && { marks: [{ name: 'hit', at: hit / seconds }] }),
	...(mask && { mask })
})

/** A blow comes fast out of whatever one did before, faster still out of the last blow: melted slowly, its wind-up would be half gone */
const BLENDS: BlendDef[] = [
	...['Strike_1', 'Strike_2', 'Strike_3'].flatMap((to) => [
		{ to, seconds: 0.08 },
		...['Strike_1', 'Strike_2', 'Strike_3'].filter((from) => from !== to).map((from) => ({ from, to, seconds: 0.05 }))
	]),
	...['Cast_Q', 'Cast_W', 'Cast_E', 'Cast_R', 'Cast_R2'].map((to) => ({ to, seconds: 0.07 }))
]

/** A model of one of them with its moves ahead of its own clips, as it is where it has none. Any state of theirs has the same bones */
export function moved(model: ModelDef, id: string): ModelDef {
	const own = moves[id]
	if (!own) return model
	const clips = Object.fromEntries(Object.entries(own).map(([name, move]) => [name, clipOf(move)]))
	return { ...model, clipsFile: `folk/${id}.moves.glb`, clips: { ...model.clips, ...clips }, blends: [...BLENDS, ...(model.blends ?? [])] }
}
