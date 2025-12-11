# cloud.ru vibecoding

## Подготовка окружения

- Node.js 24.4+
- Docker/Podman

Для установки зависимостей необходимо выполнить:

```bash
pnpm install
```

## Деплой

Перед началом необходимо [аутентифицироваться в Artifact Registry на локальной машине](https://cloud.ru/docs/artifact-registry-evolution/ug/topics/guides__auth).

### Шаг 1. Создание реестров образов

Необходимо [создать](https://cloud.ru/docs/artifact-registry-evolution/ug/topics/guides__registry-create) 2 реестра для Docker-образов: приватный и публичный.

> По хорошему все можно было делать в приватном реестре, однако, по непонятной причине, в моем аккаунте невозможно создать контейнер из образа из приватного реестра (тикет в поддержке 267494).

Название для реестров можно выбрать любое.
В этом гайде `ml-horizons-private.cr.cloud.ru` - приватный реестр, `ml-horizons-private.cr.cloud.ru` - публичный реестр.

```bash
pnpm build
podman build -t ml-horizons-private.cr.cloud.ru/agent:latest           packages/agent
podman build -t ml-horizons-private.cr.cloud.ru/mcp-server:latest      packages/mcp-server
podman build -t ml-horizons-public.cr.cloud.ru/project-builder:latest  packages/project-builder
podman push ml-horizons-private.cr.cloud.ru/agent:latest
podman push ml-horizons-private.cr.cloud.ru/mcp-server:latest
podman push ml-horizons-public.cr.cloud.ru/project-builder:latest
```

### Шаг 2. Создание персонального ключа доступа для Project builder

> Аутентифицироваться в Artifact Registry можно через сервисный аккаунт, но у меня при создании в нем ключей вылезает 500 Internal Server Error, поэтому я решил делать доступ через персональный ключ.

Необходимо создать ключ [по этому](https://cloud.ru/docs/console_api/ug/topics/guides__api_key) гайду.

### Шаг 3. Создание секретов

[Гайд](https://cloud.ru/docs/scsm/ug/topics/guides__add-secret)

Нужно создать 3 секрета:

1. Project builder registry access key id - key id из шага 1
2. Project builder registry access key secret - secret из шага 1
3. Project builder auth token - любая случайная строчка, например `head -c 30 /dev/random | base64`

### Шаг 4. Запуск Project builder

Необходимо [создать](https://cloud.ru/docs/container-apps-evolution/ug/topics/guides__container-create) контейнер со следующими параметрами:

- Привилегированный режим
- Минимум 2 vCPU - 8192 MB (мы не хотим ждать билд по полчаса в одноядерном контейнере)
- Образ `ml-horizons-public.cr.cloud.ru/project-builder:latest`
- Порт - любой
- Переменные:
  - `PROJECT_REGISTRY` - адрес публичного реестра (`ml-horizons-public.cr.cloud.ru`)
  - `AUTH_TOKEN` - "Project builder auth token" секрет из шага 3
  - `REGISTRY_USERNAME` - "Project builder registry access key id" секрет из шага 3
  - `REGISTRY_PASSWORD` - "Project builder registry access key secret" секрет из шага 3

### Шаг 5. Запуск MCP сервера

Необходимо [создать](https://cloud.ru/docs/ai-agents/ug/topics/guides__create-mcp-server) MCP сервер со следующими параметрами:

- Образ `ml-horizons-private.cr.cloud.ru/mcp-server:latest`
- Переменные:
  - `PROJECT_REGISTRY` - адрес публичного реестра (`ml-horizons-public.cr.cloud.ru`)
- Порт - любой

### Шаг 6. Запуск AI агента

Необходимо [создать](cloud.ru/docs/ai-agents/ug/topics/guides__create-agent) AI агента со следующими параметрами:

- Образ `ml-horizons-private.cr.cloud.ru/agent:latest`
- (Для тестов использовалась модель `Qwen/Qwen3-Coder-480B-A35B-Instruct`)
- Переменные:
  - `PROJECT_BUILDER_URL` - публичный URL контейнера из шага 2
  - `PROJECT_BUILDER_AUTH_TOKEN` - "Project builder auth token" секрет из шага 3
- Ресурсы 2 vCPU - 4 GB RAM
- Порт - любой
- MCP сервер - сервер из шага 5
