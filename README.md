# MCP Kit — локальный портал MCP-серверов

Статический навигационный сайт для стенда MCP-серверов (host, wsl-debian, workstation, global).
Чистые HTML + CSS + ванильный JS: без фреймворков, без бэкенда, без внешних запросов
(ни CDN, ни веб-шрифтов, ни внешних иконок) — работает офлайн и в локальной сети.

## Что внутри

| Файл | Назначение |
| --- | --- |
| `index.html` | Главная: карточки машин, поиск по сервисам, быстрые ссылки, галерея шаблонов |
| `public/machine.html` | Страница машины: крошки, шапка, группы сервисов, фильтр, пустое состояние |
| `public/service.html` | Страница сервиса: «Подключение» (URL + вкладки-сниппеты) и «Детали» |
| `public/service-nested.html` | Сервис с подстраницами (`/host/opencode/`, `/host/opencode/ensamble/`) |
| `public/status.html` | Статус сервисов: up / down / unknown, время последней проверки |
| `public/auth-signin.html` | «Вход» — заглушка перед редиректом на OAuth (кнопка «Войти через SSO») |
| `public/auth-error.html` | «Ошибка доступа» 401/403 (`?code=401`), кнопка «Войти заново» |
| `public/oidc.html` | Минималистичная карточка OIDC-провайдера |
| `public/error-404.html`, `error-500.html`, `error-502.html`, `error-503.html` | Страницы ошибок с подсказкой «проверьте, что сервис запущен» |
| `public/styles.css` | Единый дизайн-язык: токены (CSS custom properties) + компоненты |
| `public/app.js` | Данные + тема, поиск/фильтры, копирование, табы, toast, рендер страниц |
| `server/` | Node.js-бэкенд: статика портала + JSON API статуса MCP-серверов |
| `server.config.json` | Конфигурация бэкенда: адрес, порт, машины, сервисы, таймауты |

> Почему `index.html` лежит в корне, а остальное — в `public/`: превью собирается Vite
> (`npm run build` → `dist/`). `src/site-entry.ts` лишь подключает `public/styles.css` и
> `public/app.js` к `index.html`, чтобы `dist/index.html` был автономным файлом. Остальные
> страницы подключают те же `styles.css` и `app.js` обычными `<link>`/`<script>`.
> На своём nginx достаточно отдавать содержимое `dist/` — либо положить все файлы в одну
> папку и в `index.html` заменить `<script type="module" src="/src/site-entry.ts">` на
> `<link rel="stylesheet" href="styles.css">` и `<script src="app.js"></script>`.

Во всех страницах URL относительные — сайт работает и в корне, и в подкаталоге.

## Как добавить сервис

Все данные — в начале `public/app.js`.

1. Если сервис новый, добавьте запись в `CATALOG`:

   ```js
   'my-service': {
     type: 'search',          // database | memory | search | browser | files | git | code | mcp
     group: 'mcp',            // mcp | service | infra | other  (по умолчанию mcp)
     desc: 'Короткое описание сервиса.',
     // mcp: false,           // если у сервиса нет MCP endpoint (обычная веб-страница)
     // children: [ { id: 'board', title: 'Доска', icon: 'board', desc: '…' } ], // подстраницы
   },
   ```

2. Добавьте его `id` в `services` нужной машины. Для переопределения полей на конкретной машине
   передайте объект: `{ id: 'playwright', desc: 'Headless-браузер в Docker' }`.

Всё остальное — карточки, группы, счётчики, поиск, страница сервиса, сниппеты, строка в таблице
статуса — строится автоматически. Группа на странице машины рендерится, только если в ней есть сервисы.

## Как добавить машину

Добавьте объект в массив `MACHINES`:

```js
{
  id: 'lab', icon: 'server',            // иконка из ICONS: windows, terminal, vm, container, server…
  platform: 'Ubuntu · bare metal', address: '192.168.100.20', path: 'lab',  // path → /lab/…
  desc: 'Короткое описание машины.',
  services: ['git', 'filesystem', 'fetch']
}
```

Ссылка в шапке, карточка на главной, страница машины и счётчики появятся сами. MCP endpoint
формируется как `http://<address>/<path>/<service>/mcp`.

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

## Режимы ссылок и деплой

`CONFIG.linkMode` в `app.js`:

* `'query'` (по умолчанию) — работает «из коробки» на любой статике:
  `machine.html?m=host`, `service.html?m=wsl-debian&s=cognee`.
* `'path'` — боевые адреса `/host/`, `/wsl/debian/cognee/`. Для каждого адреса нужна папка
  с `index.html`: скопируйте шаблон, поправьте пути к `styles.css`/`app.js` (`../../styles.css`)
  и добавьте на `<body>` атрибуты `data-machine="wsl-debian" data-service="cognee"`
  (подстраница: ещё `data-child="ensamble"`). Префикс до корня скрипт определяет по пути к `app.js`
  (или по `<html data-root="../../">`).

Пример nginx:

```nginx
server {
  listen 80;
  root /srv/mcp-kit;          # содержимое dist/
  index index.html;

  error_page 404 /error-404.html;
  error_page 500 /error-500.html;
  error_page 502 /error-502.html;
  error_page 503 /error-503.html;
  location ~ ^/error-\d+\.html$ { internal; }
}
```

**Страницы ошибок и относительные пути.** nginx отдаёт `error-*.html` по *исходному* URL
(например, `/host/foo/bar`), поэтому относительные `styles.css`/`app.js` там не найдутся.
В каждой странице ошибок/аутентификации есть закомментированный `<base href="/">` —
раскомментируйте его (для подкаталога укажите `"/mcp-kit/"`).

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

Адреса, статусы (`DEMO_STATUS`), сниппеты подключения и время проверок — показные.
Токены и секреты на сайте не хранятся.

## Бэкенд (Node.js)

`server/` поднимает портал и API без единой зависимости (только стандартная библиотека, Node.js 20+).

```sh
npm start   # http://127.0.0.1:8130/  (порт и хост из server.config.json; PORT / HOST переопределяют)
npm test    # node:test: конфиг, пробы, кэш, статика, API
```

| Метод и путь | Ответ |
| --- | --- |
| `GET /api/health` | `{ "status": "ok", "uptimeSec": 12, "now": "…" }` |
| `GET /api/status` | статус каждого MCP endpoint: `state` (`up`/`down`), `httpStatus` или `error`, `latencyMs`, `checkedAt`, `summary`, `cached` |
| `GET /api/status?refresh=1` | принудительный опрос вне кэша |

* Конфиг — `server.config.json` (путь переопределяется `MCPKIT_PORTAL_CONFIG`). `address` машины — это entry point `host[:port]`; на текущем стенде nginx слушает `12080`, поэтому используется `192.168.100.1:12080`.
* Проба — `GET <root>/mcp` с таймаутом `probeTimeoutMs`. Любой HTTP-статус < 500 (`302`, `401`, `406`…) считается «up»: сервер отвечает. `5xx`, таймаут и сетевая ошибка — «down». Результат кэшируется на `cacheTtlMs`; `?refresh=1` обходит кэш.
* Статика: `/` → `dist/index.html` (если собран) или `index.html`; отдаются только `dist/` и `public/`, без листинга каталогов, dot-файлов и выхода за корень.
* Лог: одна строка на запрос, например `GET /api/status 200 34ms`.
