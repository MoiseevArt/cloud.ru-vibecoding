import process from 'node:process'
import assert from 'node:assert/strict'
import { z } from 'zod'

import { client } from './gen/client.gen'

let creds: {
	accessToken: string
	expiresAt: Date
} | null = null

const {
	EVOLUTION_SERVICE_ACCOUNT_KEY_ID,
	EVOLUTION_SERVICE_ACCOUNT_KEY_SECRET,
} = process.env
assert.ok(
	EVOLUTION_SERVICE_ACCOUNT_KEY_ID,
	`Expected EVOLUTION_SERVICE_ACCOUNT_KEY_ID env variable to be provided`,
)
assert.ok(
	EVOLUTION_SERVICE_ACCOUNT_KEY_SECRET,
	`Expected EVOLUTION_SERVICE_ACCOUNT_KEY_SECRET env variable to be provided`,
)

async function fetchAccessToken() {
	const response = await fetch('https://iam.api.cloud.ru/api/v1/auth/token', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			keyId: EVOLUTION_SERVICE_ACCOUNT_KEY_ID,
			secret: EVOLUTION_SERVICE_ACCOUNT_KEY_SECRET,
		}),
	})

	if (!response.ok || response.body == null) {
		throw new Error(
			`Error fetching access token (status code: ${response.status})`,
		)
	}

	const { access_token, expires_in } = z
		.object({
			access_token: z.string(),
			expires_in: z.number(),
		})
		.parse(await response.json())

	return {
		accessToken: access_token,
		expiresAt: new Date(new Date().getTime() + (expires_in - 15) * 1_000),
	}
}

client.setConfig({
	async auth(auth) {
		auth.scheme = 'bearer'

		if (creds == null || creds.expiresAt <= new Date()) {
			creds = await fetchAccessToken()
		}
		return creds.accessToken
	},
})

export * from './gen/client.gen'
export * from './gen'
