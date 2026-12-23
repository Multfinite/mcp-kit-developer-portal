# Развёртывание

## nginx и reverse proxy

Портал слушает `127.0.0.1:8130`, наружу его отдаёт nginx на `:12080`:

```nginx
location / {
  auth_request /oathkeeper-auth;
  auth_request_set $auth_user $upstream_http_x_user;
  error_page 401 = @authelia_signin;
  proxy_pass http://127.0.0.1:8130;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto https;
  proxy_set_header X-Forwarded-Host $host;
  proxy_http_version 1.1;
}

location @authelia_signin {
  return 302 /auth/?rd=https://$http_host$request_uri;
}
```

Более длинные префиксы перекрывают `/`: MCP endpoint'ы `/.../mcp`, реальные корни сервисов, `/auth/` (Authelia), `/doctor/`, `/public/`. Публичный вход - `https://multfinite-r7.a.2na.am/` (TLS терминирует edge, nginx работает по HTTP).

## Auth-стек

Вход - Authelia + Ory Oathkeeper, конфиги и compose лежат вне репозитория:

```
C:\Users\Multfinite\mcp-kit\auth\
  docker-compose.auth.yml
  authelia\configuration.yml, users_database.yml
  oathkeeper\config.yml, access-rules.yml
  keycheck\server.mjs, keys.json
  start-auth.ps1
```

- **Authelia** - портал `/auth/`, пользователи в `users_database.yml`;
- **Ory Oathkeeper** - Decisions API `:4456`, правило: `X-API-Key` → `Authorization: Bearer` → cookie сессии Authelia;
- **auth-bridge** - переводит ответ Authelia в формат сессии Oathkeeper и сверяет API-ключи из `keys.json`.

nginx вызывает Oathkeeper через `auth_request /oathkeeper-auth`; без ключа и без сессии - редирект на `/auth/`, с ключом - запрос проходит, upstream получает `X-User`.

## Задачи планировщика (автозапуск)

| Задача | Что запускает |
| --- | --- |
| `Multfinite-MCPKit-portal` | портал (`scripts/start-portal.ps1`) |
| `Multfinite-MCPKit-auth-autostart` | auth-стек (`auth\start-auth.ps1`, ждёт Docker) |
| `Multfinite-MCPKit-global-host-autostart` | MCP Kit global-стек в Docker Desktop |
| `Multfinite-MCPKit-local-bb9858754a6b3c03` | локальный MCP gateway Windows (`:13001`) |
| `nginx-multfinite-r7` | nginx (`P:\nginx\start-nginx.ps1`) |
| `tuna-r7-multfinite` | публичный туннель сайта `:12080` → `multfinite-r7.a.2na.am` |
| `tuna-r7-opencode`, `tuna-r7-opencode-ensamble` | туннели OpenCode UI и доски Ensemble |
| `tuna-r7-rdp`, `tuna-r7-planet-map` | туннели RDP и planet-map |
| `MCPKit-NATSwitch-gateway` | адрес `192.168.100.1` на Hyper-V адаптере при старте |

Туннели запускаются обёрткой `P:\scripts\start-tuna-tunnel.ps1`: при недоступности `api.tuna.am` (сеть/прокси ещё не поднялись после reboot) она повторяет запуск каждые 15 секунд, а watchdog задачи перезапускает саму обёртку каждые 5 минут. Docker Desktop сам стартует при входе (ключ автозапуска в реестре), а задачи ждут готовности Docker до 300 секунд.
