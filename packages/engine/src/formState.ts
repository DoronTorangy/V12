/**
 * What a hero in one of its forms carries (E2E-PLAN LB2): the `form` component, and what it learns there. Apart from
 * `forms.ts`, which turns it into the form and back, so that what reads it (the heroes' learning) loads nothing of morphing
 */
import { defineComponent } from './components'
import type { FormCooldowns, MorphBack } from './defs'
import type { AbilityState, Entity } from './entity'

/**
 * A hero in one of its forms (`form`, `takeForm`): what it was, what turns it back, what it learns in the form and
 * what of its own it put away meanwhile
 *
 * @beta
 */
export interface Form {
	/** The unit type it was, and turns back into */
	from: string
	/** The ability that made it, whose cast in the form turns it back (with `ability` in `back`) */
	by?: string
	/** The game's time, in seconds, it took the form */
	at: number
	/** The game's time it turns back at, for a form that lasts a while (`back` has `time`) */
	until?: number
	/** What turns it back */
	back: MorphBack[]
	/** What it learns in the form, in order: what the HUD's card and hero panel show, and what its points go into */
	learns: string[]
	/**
	 * Of what it learns in the form, those whose level is that of one of its own (`HeroForm.levels`), by id: a point put
	 * into one in the form goes to its own too
	 */
	linked?: Record<string, string>
	/** What becomes of the cooldowns of what is put away and what is brought (`HeroForm.cooldowns`): run down by the time away when left out */
	cooldowns?: FormCooldowns
	/** What it could cast as itself and cannot in the form, as it was: given back as it turns back, their cooldowns run down meanwhile */
	kept: AbilityState[]
	/** What it could cast as itself, by id, in its order */
	own: string[]
}

/**
 * What every player who sees a hero in a form is told of it (`form`)
 *
 * @beta
 */
export interface FormSent {
	/** The unit type it is as itself */
	from: string
	/** The ability that made it */
	by?: string
	/** The game's time it turns back at, for a form that lasts a while */
	until?: number
	/** What it learns in the form, in order */
	learns: string[]
}

/**
 * On a hero in one of its forms: see `Form`. Saved with it, told to everyone who sees it, and filed in the world's index
 *
 * @beta
 */
export const form = defineComponent<Form, FormSent>({ id: 'core.form', replicate: 'everyone',
	index: true,
	snapshot: ({ from, by, until, learns }) => ({ from, by, until, learns }),
	same: (a, b) => a.from === b.from && a.by === b.by && a.until === b.until && a.learns.join() === b.learns.join(),
	refs: (saved) => {
		const value = saved as Form
		return { units: [value.from], abilities: [...value.learns, ...value.own, ...Object.values(value.linked ?? {})] }
	} })

/**
 * The form a hero is in, none when it is itself (`form`)
 *
 * @beta
 */
export const formOf = (entity: Entity): Form | undefined => entity.get(form)

/**
 * What a hero learns, in order: what its form says while it is in one (`takeForm`), its type's (`HeroDef.learns`)
 * otherwise. Nothing for what is no hero
 *
 * @beta
 */
export function learnsOf(entity: Entity): readonly string[] {
	return entity.get(form)?.learns ?? entity.def.hero?.learns ?? []
}

/**
 * A point put into an ability in a form goes to the hero's own whose level it has too (`Form.linked`), so that it has
 * it as itself. Called by `learn`
 *
 * @internal
 */
export function learnedInForm(entity: Entity, ability: string): void {
	const own = entity.get(form)?.linked?.[ability]
	if (!own || own === ability) return
	const kept = entity.get(form)!.kept.find((kept) => kept.id === own)
	if (kept) kept.level++
}
