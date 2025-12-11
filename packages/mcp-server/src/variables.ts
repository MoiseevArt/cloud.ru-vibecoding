import process from 'node:process'
import assert from 'node:assert/strict'

function getEnvVariablesOrThrow(name: string): string {
	const value = process.env[name]
	assert.ok(value, `Expected ${name} environment variable to be provided`)
	return value
}

export const EVOLUTION_PROJECT_ID = getEnvVariablesOrThrow(
	'EVOLUTION_PROJECT_ID',
)
export const PROJECT_REGISTRY = getEnvVariablesOrThrow('PROJECT_REGISTRY')
