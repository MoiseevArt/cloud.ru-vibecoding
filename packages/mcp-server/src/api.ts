import { setTimeout as sleep } from 'node:timers/promises'
import {
	containerServiceCreate,
	containerServiceGet,
	containerServiceListOperations,
	containerServicePatch,
	type ContainerResponse,
} from '@cloud.ru-vibecoding/container-apps-sdk'
import { EVOLUTION_PROJECT_ID } from './variables'
import z from 'zod'

async function getContainer(name: string) {
	const response = await containerServiceGet({
		path: {
			name,
		},
		query: {
			projectId: EVOLUTION_PROJECT_ID,
		},
	})

	if (response.data == null) {
		const parsed = z
			.object({
				code: z.number(),
				message: z.string(),
			})
			.safeParse(response.error)
		if (
			parsed.success &&
			parsed.data.code === 1 &&
			parsed.data.message === 'Serverless with name is not found'
		) {
			return null
		}
		throw new Error(`Cannot get ${name} container service`, {
			cause: response.error,
		})
	}

	return response.data
}

async function waitForOperationToFinish(containerId: string, id: string) {
	while (true) {
		const response = await containerServiceListOperations({
			path: {
				id: containerId,
			},
		})

		if (response.data == null) {
			throw new Error(`Cannot list ${id} container operations`, {
				cause: response.error,
			})
		}

		const operation = response.data.data!.find((op) => op.id === id)

		// @ts-expect-error cloud.ru openapi spec is outdated :\
		if (operation?.done) {
			return
		}

		await sleep(3_000)
	}
}

async function createContainer(name: string, image: string) {
	const response = await containerServiceCreate({
		body: {
			projectId: EVOLUTION_PROJECT_ID,
			name,
			configuration: {
				privileged: true,
				ingress: {
					publiclyAccessible: true,
				},
			},
			template: {
				containers: [
					{
						image,
						resources: {
							cpu: '0.1',
							memory: '256Mi',
						},
						containerPort: 80,
					},
				],
			},
		},
	})

	if (response.data == null) {
		throw new Error(`Cannot create ${name} container service`, {
			cause: response.error,
		})
	}

	await waitForOperationToFinish(response.data.resourceId!, response.data.id!)
}

async function updateContainer(container: ContainerResponse, image: string) {
	const response = await containerServicePatch({
		path: {
			name: container.name!,
		},
		body: {
			projectId: EVOLUTION_PROJECT_ID,
			template: {
				containers: container.template!.containers!.map((c) => ({
					...c,
					image,
				})),
			},
		},
	})

	if (response.data == null) {
		throw new Error(`Cannot update ${name} container service`, {
			cause: response.error,
		})
	}

	await waitForOperationToFinish(response.data.resourceId!, response.data.id!)
}

export async function publishContainer(name: string, image: string) {
	const container = await getContainer(name)

	if (container == null) {
		await createContainer(name, image)
	} else {
		await updateContainer(container, image)
	}
}
