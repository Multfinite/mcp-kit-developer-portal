# Установка

## Требования

- Node.js 20 или новее (на стенде - 26.x).
- Свободный порт 8130 (по умолчанию слушается на `127.0.0.1`).
- nginx - только для публикации в локальной сети.

У проекта **нет npm-зависимостей**: `npm install` не нужен.

## Запуск вручную

```sh
cd P:\mcp-kit-developer-portal
npm start
```

Портал поднимется на `http://127.0.0.1:8130/`. Порт и хост берутся из `server.config.json`; переменные окружения `PORT` и `HOST` переопределяют их, `MCPKIT_PORTAL_CONFIG` - путь к конфигу, `MCPKIT_PORTAL_BASE` - публичный префикс.

## Тесты

```sh
npm test
```

Запускается `node --test server/test`: валидация конфига, пробы, кэш статусов, генерация страниц, статика и API.

## Автозапуск (Windows)

Задача планировщика `Multfinite-MCPKit-portal` срабатывает при входе пользователя и выполняет `scripts/start-portal.ps1`:

```powershell
Get-ScheduledTask -TaskName Multfinite-MCPKit-portal
```

Скрипт держит процесс живым (перезапускает при падении) и пишет лог в `portal.log` в корне репозитория. Портал не зависит от Docker; если Docker нужен другим частям стенда, это отдельные задачи (см. «Развёртывание»).

## Где что лежит

- `P:\mcp-kit-developer-portal` - рабочая копия репозитория;
- `P:\multfinite-mcp-kit\developer-portal` - тот же репозиторий как сабмодуль;
- `https://github.com/Multfinite/mcp-kit-developer-portal` - origin.
