import { defineConfig } from 'vitest/config'
import { sourceLibrary } from '../../config/vite.ts'

export default defineConfig({ ...sourceLibrary(), test: { environment: 'node' } })
