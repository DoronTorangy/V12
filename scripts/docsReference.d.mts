/** The types of `docsReference.mjs`, for the test of it (`apps/example/tests/docsReference.test.ts`) */
import type { AbilityDef, BuffDef, CallingDef, ItemDef, TagDef, UnitTypeDef } from '@v12-engine/engine'

/** The pages, by their file name under `docs/reference/` */
export const PAGES: readonly string[]
/** The pages made from the melee game's heroes too (`heroes.ts`), not from the engine alone */
export const HERO_PAGES: readonly string[]
/** For every field of `BuffDef`: a MOBA-style example and an RTS-style one */
export const BUFF_EXAMPLES: Readonly<Record<string, readonly [string, string]>>

/** The data the pages are made from */
export interface ReferenceData {
	items: readonly ItemDef[]
	tags: readonly TagDef[]
	abilities: readonly AbilityDef[]
	buffs: readonly BuffDef[]
	spells: readonly AbilityDef[]
	spellBuffs: readonly BuffDef[]
	callings: readonly CallingDef[]
	heroes: readonly UnitTypeDef[]
	heroAbilities: readonly AbilityDef[]
	/** The text of `packages/engine/src/defs.ts` */
	defsSource: string
}

/** What the engine gives the pages: the module's names the data is read from */
export interface EngineSource {
	defaultItems: readonly ItemDef[]
	defaultItemTags: readonly TagDef[]
	defaultItemAbilities: readonly AbilityDef[]
	defaultItemBuffs: readonly BuffDef[]
	defaultHeroSpells(): AbilityDef[]
	defaultHeroSpellBuffs(): BuffDef[]
	defaultCallings(): CallingDef[]
}

/** A stat change as words: `+10 attack damage, +2.5% omnivamp` */
export function statChangeWords(change: { stats?: Record<string, unknown>; percent?: Record<string, unknown> } | undefined, options?: { signs?: boolean }): string
/** The data the pages are made from, as the engine and the melee game's `heroes.ts` give it */
export function dataOf(engine: EngineSource, heroes: { heroes: readonly UnitTypeDef[]; heroAbilities: readonly AbilityDef[] }): ReferenceData
/** The pages, by file name, from the data */
export function renderReference(data: ReferenceData): Record<string, string>
/** The pages as they are on disk, by file name: '' for one not there */
export function keptReference(): Record<string, string>
/** The pages that are not as the data makes them, by file name */
export function staleReference(made: Record<string, string>): string[]
