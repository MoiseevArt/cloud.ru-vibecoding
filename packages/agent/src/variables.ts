import process from 'node:process'
import assert from 'node:assert/strict'

function getEnvVariableOrThrow(name: string): string {
	const value = process.env[name]
	assert.ok(value, `Expected ${name} environment variable to be provided`)
	return value
}

// https://cloud.ru/docs/ai-agents/ug/topics/concepts__variables-agents
export const LLM_API_BASE_URL =
	process.env.LLM_API_BASE ?? 'https://foundation-models.api.cloud.ru/v1'
export const LLM_API_KEY = getEnvVariableOrThrow('LLM_API_KEY')
export const LLM_MODEL_NAME = getEnvVariableOrThrow('LLM_MODEL').replaceAll(
	/^hosted_vllm\//g,
	'',
)
export const MCP_URLS = getEnvVariableOrThrow('MCP_URL').split(',')

export const PROJECT_BUILDER_URL = getEnvVariableOrThrow('PROJECT_BUILDER_URL')
export const PROJECT_BUILDER_AUTH_TOKEN = getEnvVariableOrThrow(
	'PROJECT_BUILDER_AUTH_TOKEN',
)
