# MCP Kit — локальный портал MCP-серверов

Портал для стенда MCP-серверов (host, wsl-debian, workstation, global).
Node.js-бэкенд генерирует страницы машин и сервисов из `server.config.json`,
а фронтенд (HTML + CSS + ванильный JS) рисует их в едином дизайн-языке и
показывает живой статус MCP endpoint'ов.

Без фреймворков, без внешних запросов (ни CDN, ни веб-шрифтов, ни внешних
иконок) — работает офлайн и в локальной сети.

## Что внутри

| Файл | Назначение |
| --- | --- |
| `server/index.mjs` | Точка входа бэкенда (`npm start`), читает конфиг, слушает порт |
| `server/app.mjs` | HTTP-слой: генерация страниц по маршрутам, JSON API, раздача ассетов |
| `server/render.mjs` | Серверный шаблонизатор: подставляет bootstrap, `data-*` и пути с учётом `basePath` |
| `server/config.mjs` | Загрузка и валидация `server.config.json` |
| `server/probe.mjs` | Проба MCP endpoint'ов (`GET <root>/mcp`, таймаут) |
| `server/status.mjs` | Статус всех сервисов с кэшем и дедупликацией параллельных проверок |
| `server/test/` | Тесты `node:test`: конфиг, пробы, кэш, страницы, API |
| `server.config.json` | Конфигурация: адрес/порт, машины, сервисы, таймауты, `basePath` |
| `scripts/start-portal.ps1` | Запуск портала для задачи Windows «Multfinite-MCPKit-portal» |
| `public/index.html` | Главная: карточки машин, поиск по сервисам, быстрые ссылки, галерея шаблонов |
| `public/machine.html` | Страница машины: крошки, шапка, группы сервисов, фильтр, пустое состояние |
| `public/service.html` | Страница сервиса: «Подключение» (URL + вкладки-сниппеты) и «Детали» |
| `public/service-nested.html` | Сервис с подстраницами (`/host/opencode/`, `/host/opencode/ensamble/`) |
| `public/status.html` | Статус сервисов: up / down / unknown, время последней проверки |
| `public/auth-signin.html` | «Вход» — заглушка перед редиректом на OAuth (кнопка «Войти через SSO») |
| `public/auth-error.html` | «Ошибка доступа» 401/403 (`?code=401`), кнопка «Войти заново» |
| `public/oidc.html` | Минималистичная карточка OIDC-провайдера |
| `public/error-404.html`, `error-500.html`, `error-502.html`, `error-503.html` | Страницы ошибок с подсказкой «проверьте, что сервис запущен» |
| `public/styles.css` | Единый дизайн-язык: токены (CSS custom properties) + компоненты |
| `public/app.js` | Каталог метаданных + тема, поиск/фильтры, копирование, табы, toast, рендер страниц |

## Быстрый старт

```sh
npm start   # http://127.0.0.1:8130/  (порт и хост из server.config.json; PORT / HOST переопределяют)
npm test    # node --test server/test
```

Нужен только Node.js 20+ — у проекта нет зависимостей.

## Маршруты

Бэкенд сам создаёт страницу для каждой машины и каждого сервиса из конфига:

| Путь | Страница |
| --- | --- |
| `/` | Главная: машины, поиск, быстрые ссылки, галерея шаблонов |
| `/<путь машины>/` | Страница машины, например `/host/` или `/wsl/debian/` |
| `/<путь машины>/<сервис>/` | Страница сервиса, например `/host/git/` |
| `/<путь машины>/<сервис>/<подстраница>/` | Подстраница сервиса, например `/host/opencode/ensamble/` |
| `/status/` | Статус сервисов |
| `/oauth2/sign_in`, `/oauth2/error`, `/oidc/` | Страницы аутентификации |
| `/public/*` | Статическая галерея шаблонов (без бэкенда) |

Неизвестная машина, сервис или лишний сегмент пути → страница 404.
Структура страниц берётся из конфига, поэтому новый сервис появляется на сайте
сразу после добавления в `server.config.json` и перезапуска.

## API

| Метод и путь | Ответ |
| --- | --- |
| `GET /portal/api/health` | `{ "status": "ok", "uptimeSec": 12, "now": "…" }` |
| `GET /portal/api/catalog` | Машины и сервисы из конфига + текущий `basePath` |
| `GET /portal/api/status` | Статус каждого MCP endpoint: `state` (`up`/`down`), `httpStatus` или `error`, `latencyMs`, `checkedAt`, `summary`, `cached` |
| `GET /portal/api/status?refresh=1` | Принудительный опрос вне кэша |

Карточки машин и сервисов на всех страницах показывают live-статус из
`/portal/api/status`: значок up/down/unknown, а в подсказке — ошибка, HTTP-код,
задержка и время проверки.

## Конфигурация

`server.config.json` (путь переопределяется `MCPKIT_PORTAL_CONFIG`):

```jsonc
{
  "host": "127.0.0.1",
  "port": 8130,
  "probeTimeoutMs": 4000,
  "cacheTtlMs": 15000,
  "basePath": "",                       // публичный префикс, например "/portal"
  "machines": [
    {
      "id": "host",
      "address": "192.168.100.1:12080",  // entry point host[:port]
      "path": "host",                   // URL-префикс машины
      "icon": "windows", "platform": "Windows · хост", "desc": "…",
      "services": ["git", { "id": "opencode", "mcp": false }]
    }
  ]
}
```

`basePath` влияет только на ссылки в сгенерированных страницах: за nginx портал
живёт в подкаталоге, а nginx срезает префикс перед проксированием.

Проба — `GET <root>/mcp` с таймаутом `probeTimeoutMs`. Любой HTTP-статус < 500
(`302`, `401`, `406`…) считается «up»: сервер отвечает. `5xx`, таймаут и сетевая
ошибка — «down». Результат кэшируется на `cacheTtlMs`; `?refresh=1` обходит кэш.

## Как добавить сервис

1. Добавьте `id` сервиса в `services` нужной машины в `server.config.json`.
   Объект `{ "id": "playwright", "mcp": true }` позволяет переопределить поля.
2. (Опционально) Добавьте метаданные в `CATALOG` в начале `public/app.js`:
   описание, тип, группу, подстраницы.

```js
'my-service': {
  type: 'search',          // database | memory | search | browser | files | git | code | mcp
  group: 'mcp',            // mcp | service | infra | other  (по умолчанию mcp)
  desc: 'Короткое описание сервиса.',
  // mcp: false,           // если у сервиса нет MCP endpoint (обычная веб-страница)
  // children: [ { id: 'board', title: 'Доска', icon: 'board', desc: '…' } ], // подстраницы
}
```

Без метаданных карточка тоже отрисуется: тип `mcp` и описание по умолчанию.
Группа на странице машины рендерится, только если в ней есть сервисы.

## Как добавить машину

Добавьте объект в `machines` в `server.config.json` — карточка на главной,
страница машины, ссылка в шапке и счётчики появятся сами:

```json
{
  "id": "lab", "address": "192.168.100.20:12080", "path": "lab",
  "icon": "server", "platform": "Ubuntu · bare metal", "desc": "Короткое описание.",
  "services": ["git", "filesystem", "fetch"]
}
```

MCP endpoint формируется как `http://<address>/<path>/<service>/mcp`.

## Тема и акцентный цвет

* **Тема.** По умолчанию — системная (`prefers-color-scheme`). Переключатель в шапке:
  «система / светлая / тёмная». Выбор лежит в `localStorage` (ключ `mcpkit:theme`);
  режим «система» ключ удаляет. Токены тёмной темы — блок `:root[data-theme="dark"]` в `styles.css`
  (плюс зеркальный `@media (prefers-color-scheme: dark)` как fallback без JS — держите их в синхроне).
* **Акцент.** Один цвет, задаётся токенами в начале `styles.css`:
  `--accent`, `--accent-hover`, `--accent-contrast`, `--accent-ink` (цвет акцентного текста),
  `--accent-soft`, `--accent-mark`, `--accent-line`, `--focus`. Значения для светлой темы — в
  `:root`, для тёмной — в `:root[data-theme="dark"]`.
  Проверяйте контраст AA: `--accent` под белый текст ≥ 4.5:1, `--accent-ink` на светлом фоне ≥ 4.5:1.
* **Готовый пресет** — изумрудный: `<html lang="ru" data-accent="emerald">`.
  Свой пресет делается копированием блоков `:root[data-accent="emerald"]` (светлый и тёмный).

## Режимы ссылок

`CONFIG.linkMode` в `app.js`:

* `'path'` (по умолчанию для страниц бэкенда) — боевые адреса `/host/`,
  `/wsl/debian/cognee/`; включён в bootstrap от сервера.
* `'query'` — для статической галереи без бэкенда:
  `machine.html?m=host`, `service.html?m=wsl-debian&s=cognee`.

Префикс до корня сайта страница получает из `<html data-root="…">` (его ставит
сервер); в статической галерее он вычисляется по пути к `app.js`.

## Развёртывание на стенде

Портал опубликован на этом стенде за nginx в корне сайта:
`http://<host>:12080/` (вход через общий гейт Authelia + Ory Oathkeeper,
nginx `auth_request`, как у остальных маршрутов). Он заменяет старую навигацию: `/`, `/<машина>/`, `/<машина>/<сервис>/`
и `/status/` отдаёт портал, а MCP endpoint'ы `/.../mcp`, реальные корни сервисов
(cognee, graphiti, …), `/oauth2/` и `/oidc/` остаются за своими upstream'ами —
у nginx они выигрывают как более длинные префиксы.

nginx:

```nginx
location / {
  auth_request /_gate;
  error_page 401 = @oauth2_signin;
  proxy_pass http://127.0.0.1:8130;   # без слэша: URI сохраняется
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto https;
  proxy_set_header X-Forwarded-Host $host;
  proxy_http_version 1.1;
}
```

Автозапуск на Windows — задача планировщика `Multfinite-MCPKit-portal`
(при входе пользователя), она выполняет `scripts/start-portal.ps1` и
перезапускает процесс при падении. `MCPKIT_PORTAL_BASE` на этом стенде пуст
(корень); для публикации в подкаталоге задайте префикс, например `/portal`.
Лог пишется в `portal.log` в корне репозитория.

OpenCode web UI и доска Ensemble вынесены с основного сайта на отдельный origin
`:12082`: SPA OpenCode требует корень origin'а (его роутер знает только `/`,
`/settings`, `/connect`, `/components`, `/new-session` и `/server/...`), поэтому
подпутём она работать не может. Там же тот же OAuth-гейт:

* `http://<host>:12082/` — OpenCode;
* `http://<host>:12082/ensamble/` — доска Ensemble (плагин).

## Копирование и HTTP

`navigator.clipboard` работает только в «защищённом контексте» (HTTPS или localhost), а сайт открывают
по `http://192.168.x.x`. Поэтому кнопки копирования автоматически переключаются на запасной
вариант (`document.execCommand('copy')`). Состояние «Скопировано» и toast показываются в обоих случаях.

## Доступность и адаптивность

* Контраст AA в обеих темах, `:focus-visible`, skip-link, `aria-current`, `aria-pressed`,
  `aria-live` для счётчиков и toast, вкладки по WAI-ARIA (стрелки, Home/End).
* Клавиша `/` — фокус на поиск, `Esc` — очистка. На главной `Enter` открывает первый результат.
* Поддержка `prefers-reduced-motion`.
* 1 колонка на мобильном, 2–3 на планшете/десктопе; горизонтального скролла на 360 px нет.

## Иконки

Собственный набор inline SVG (≈ 45 штук) — объект `ICONS` в `app.js`; в HTML достаточно
`<span data-icon="copy"></span>`. Эмодзи в роли иконок не используются.

## Демо-данные

Статусы (`DEMO_STATUS`), сниппеты подключения и время проверок в статической галерее —
показные. На сгенерированных страницах статус приходит из `/portal/api/status`, а список
машин и сервисов — из `server.config.json`. Токены и секреты на сайте не хранятся.

## Лицензия

MIT.

