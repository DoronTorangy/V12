import { setDebugChecks } from '@v12-engine/engine/debug'

// every test also runs the engine's self checks: cached stats against stats added up from scratch, scenery that should have been woken up...
setDebugChecks(true)
