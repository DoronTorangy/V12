import type { Entity } from '#engine/entity'
import type { AgentParams } from './navigation'

/** What the navigation is told of a unit when it takes it on as an agent: one place for every site that adds one again */
export function agentParamsOf(entity: Entity, speed: number): AgentParams {
	return { radius: entity.def.radius, speed, flying: entity.flying, naval: entity.def.naval }
}
