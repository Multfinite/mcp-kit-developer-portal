import fs from 'node:fs';
import path from 'node:path';

const TITLES = {
  home: 'MCP Kit — локальный стенд MCP-серверов',
  status: 'Статус сервисов · MCP Kit',
  signin: 'Вход · MCP Kit',
  authError: 'Требуется вход · MCP Kit',
  oidc: 'Вход через OIDC · MCP Kit',
  notFound: '404 — страница не найдена · MCP Kit',
  docs: 'Документация · MCP Kit',
};

const DESCRIPTIONS = {
  home: 'MCP Kit: навигация по MCP-серверам на машинах host, wsl-debian, workstation и global.',
  status: 'Состояние MCP-серверов стенда MCP Kit: up, down и время последней проверки.',
  signin: 'Вход в MCP Kit через единый провайдер аутентификации.',
  authError: 'Доступ к MCP Kit требует повторного входа.',
  oidc: 'Вход в MCP Kit через OIDC-провайдера.',
  notFound: 'Запрошенная страница MCP Kit не существует.',
  docs: 'Установка, конфигурация и развёртывание портала MCP Kit.',
};

const TEMPLATES = {
  home: 'index.html',
  machine: 'machine.html',
  service: 'service.html',
  status: 'status.html',
  signin: 'auth-signin.html',
  authError: 'auth-error.html',
  oidc: 'oidc.html',
  notFound: 'error-404.html',
  docs: 'docs.html',
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Minimal server-side templating over the HTML files in public/:
 * rewrites asset URLs for the deployment prefix, sets the page context,
 * injects the bootstrap payload and the per-page title/description.
 */
export function createRenderer({ publicDir, basePath = '' }) {
  const cache = new Map();

  function template(name) {
    const file = TEMPLATES[name];
    if (!file) throw new TypeError(`unknown template: ${name}`);
    if (!cache.has(file)) {
      cache.set(file, fs.readFileSync(path.join(publicDir, file), 'utf8'));
    }
    return cache.get(file);
  }

  return function render(name, { machine, service, child, bootstrap, title, description, content } = {}) {
    let html = template(name);
    const prefix = basePath;

    html = html.replace('<html lang="ru">', `<html lang="ru" data-root="${prefix}/">`);

    if (content) html = html.replace('<!-- docs-content -->', content);

    if (bootstrap) {
      const payload = JSON.stringify(bootstrap).replaceAll('<', '\\u003c');
      html = html.replace(
        '<script src="app.js"></script>',
        `<script>window.__MCPKIT_BOOTSTRAP__=${payload};</script>\n    <script src="app.js"></script>`,
      );
    }

    html = html.replaceAll('href="styles.css"', `href="${prefix}/styles.css"`);
    html = html.replaceAll('src="app.js"', `src="${prefix}/app.js"`);
    // Relative "back home" links in the auth/error templates must not resolve
    // against the current route (e.g. /status/index.html).
    html = html.replaceAll('href="index.html"', `href="${prefix}/"`);
    html = html.replaceAll('href="/"', `href="${prefix}/"`);
    html = html.replaceAll('href="oidc.html"', `href="${prefix}/oidc/"`);
    html = html.replaceAll('href="auth-signin.html"', `href="${prefix}/oauth2/sign_in"`);
    html = html.replaceAll('href="auth-error.html?code=401"', `href="${prefix}/oauth2/error?code=401"`);
    html = html.replaceAll('href="auth-error.html?code=403"', `href="${prefix}/oauth2/error?code=403"`);

    const attributes = [];
    if (machine) attributes.push(`data-machine="${escapeHtml(machine)}"`);
    if (service) attributes.push(`data-service="${escapeHtml(service)}"`);
    if (child) attributes.push(`data-child="${escapeHtml(child)}"`);
    if (attributes.length) {
      html = html.replace(/<body([^>]*)>/, (match, attrs) => `<body${attrs} ${attributes.join(' ')}>`);
    }

    const finalTitle = title ?? TITLES[name];
    if (finalTitle) html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(finalTitle)}</title>`);

    const finalDescription = description ?? DESCRIPTIONS[name];
    if (finalDescription) {
      html = html.replace(
        /<meta name="description" content="[^"]*" \/>/,
        `<meta name="description" content="${escapeHtml(finalDescription)}" />`,
      );
    }

    return html;
  };
}

