/*
 * Putting classes together, as shadcn/ui does with `cn` and `cva`, without either: the kit's variants never give
 * classes that fight each other, so nothing has to merge them, only join them.
 */

/**
 * A part of a class list: a string, classes each with whether it is there (`{ 'opacity-50': off }`), or nothing
 * (false, null, undefined) to leave out
 *
 * @beta
 */
export type ClassValue = string | Record<string, unknown> | false | null | undefined

/**
 * The parts that are there, as one class list
 *
 * @public
 */
export function cn(...parts: ClassValue[]): string {
	let out = ''
	const add = (name: string) => (out = out ? `${out} ${name}` : name)
	for (const part of parts) {
		if (!part) continue
		if (typeof part === 'string') add(part)
		else for (const name in part) if (part[name]) add(name)
	}
	return out
}

/** The choices of a component's look: for each, its options and their classes */
type Choices = Record<string, Record<string, string>>

/** What is picked of each choice: an option by name, or `true`/`false` for one with `true` and `false` options */
export type Picked<C extends Choices> = { [K in keyof C]?: keyof C[K] extends 'true' | 'false' ? boolean : keyof C[K] }

/**
 * A look with choices, as a function of what is picked: `button({ variant: 'primary', size: 'sm' })`. What is not
 * picked is the default; `class` is put at the end, for one more class from where it is used
 *
 * @beta
 */
export function variants<C extends Choices>(definition: { base?: string; variants: C; defaults?: Picked<C> }): Styled<C> {
	const look = (picked: Picked<C> & { class?: ClassValue } = {}) => {
		const parts: ClassValue[] = [definition.base]
		for (const name of Object.keys(definition.variants)) {
			const value = (picked as Record<string, unknown>)[name] ?? (definition.defaults as Record<string, unknown> | undefined)?.[name]
			if (value === undefined) continue
			parts.push(definition.variants[name][String(value)])
		}
		parts.push(picked.class)
		return cn(...parts)
	}
	return Object.assign(look, { definition })
}

/** A look with choices (see `variants`), and what it was made of: its base, its choices, and their defaults */
export type Styled<C extends Choices = Choices> = ((picked?: Picked<C> & { class?: ClassValue }) => string) & {
	readonly definition: { base?: string; variants: C; defaults?: Picked<C> }
}
