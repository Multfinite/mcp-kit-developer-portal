/* ==========================================================================
   MCP Kit — app.js
   Общий скрипт для всех страниц. Ванильный JS, без зависимостей и без сети.
   --------------------------------------------------------------------------
   01. Config
   02. Data: типы, группы, каталог сервисов, машины
   03. Helpers
   04. Routing (генерация относительных ссылок)
   05. Icons (inline SVG)
   06. UI components (шаблоны разметки)
   07. Theme
   08. Clipboard & toast
   09. Tabs & code highlight
   10. Site chrome (шапка / подвал)
   11. Pages: home, machine, service, nested, status, auth-error
   12. Boot
   ========================================================================== */

(function () {
  'use strict';

  /* ======================================================================
     01. CONFIG
     ====================================================================== */

  var CONFIG = {
    // 'query' — демо/статика: machine.html?m=host, service.html?m=host&s=git
    // 'path'  — боевые каталоги: /host/, /host/git/ (см. README, раздел «Деплой»)
    linkMode: 'query',
    themeKey: 'mcpkit:theme',
    toastMs: 2600,
    copiedMs: 1800
  };

  /* ======================================================================
     02. DATA
     Новый сервис = одна запись в CATALOG (если нужен новый тип сервиса)
     + id в списке services нужной машины.
     ====================================================================== */

  /** Типы сервисов: подпись и иконка */
  var TYPES = {
    mcp:      { label: 'MCP',         icon: 'mcp' },
    database: { label: 'База данных', icon: 'database' },
    memory:   { label: 'Память',      icon: 'memory' },
    search:   { label: 'Поиск',       icon: 'search' },
    browser:  { label: 'Браузер',     icon: 'browser' },
    files:    { label: 'Файлы',       icon: 'files' },
    git:      { label: 'Git',         icon: 'git' },
    code:     { label: 'Код',         icon: 'code' }
  };

  /** Группировка на странице машины (группа рендерится, только если в ней есть элементы) */
  var GROUPS = [
    { id: 'mcp',     title: 'MCP-серверы' },
    { id: 'service', title: 'Служебные сервисы' },
    { id: 'infra',   title: 'Инфраструктура' },
    { id: 'other',   title: 'Прочее' }
  ];

  /** Значения по умолчанию для любого сервиса */
  var SERVICE_DEFAULTS = {
    type: 'mcp',
    group: 'mcp',
    mcp: true,
    desc: 'MCP-сервер стенда.',
    transport: 'Streamable HTTP (JSON-RPC 2.0)',
    auth: 'OAuth2 Proxy · SSO (OIDC)',
    owner: 'dev · локальный стенд'
  };

  /** Каталог сервисов (общий для всех машин; поля можно переопределить в машине) */
  var CATALOG = {
    'opencode': {
      type: 'code', group: 'service', mcp: false,
      desc: 'Веб-интерфейс OpenCode — ИИ-агент для разработки. Содержит подстраницы: доска Ensemble, сессии и документация.',
      children: [
        { id: 'ensamble', title: 'Доска Ensemble', icon: 'board', desc: 'Канбан-доска задач и агентов Ensemble.' },
        { id: 'sessions', title: 'Сессии', icon: 'clock', desc: 'История сессий агента и журнал запусков.' },
        { id: 'docs', title: 'Документация', icon: 'docs', desc: 'Руководство по настройке и подключению MCP-серверов.' }
      ]
    },
    'desktop-commander': { type: 'files', desc: 'Файлы, процессы и терминал рабочей машины одним MCP-сервером.' },
    'windows-mcp': { type: 'mcp', desc: 'Управление окнами Windows: снимки экрана, клики, ввод текста.' },
    'filesystem': { type: 'files', desc: 'Чтение и запись файлов в разрешённых каталогах.' },
    'git': { type: 'git', desc: 'Статус, диффы, коммиты и ветки локальных репозиториев.' },
    'serena': { type: 'code', desc: 'Семантическая навигация и правка кода через LSP.' },
    'codegraph': { type: 'code', desc: 'Граф вызовов и зависимостей кодовой базы.' },
    'dbhub': { type: 'database', desc: 'Единая точка доступа к базам данных: схемы и SQL-запросы.' },
    'markitdown': { type: 'files', desc: 'Конвертация документов (PDF, DOCX, XLSX) в Markdown.' },
    'everything-search': { type: 'search', desc: 'Мгновенный поиск файлов по всему диску через Everything.' },
    'simple-files-vectorstore': { type: 'database', desc: 'Локальное векторное хранилище для семантического поиска по файлам.' },
    'playwright': { type: 'browser', desc: 'Автоматизация браузера: навигация, формы, скриншоты.' },
    'codebase-memory-mcp': { type: 'memory', desc: 'Долговременная память агента о структуре проекта.' },
    'obsidian': { type: 'files', desc: 'Чтение и поиск заметок в хранилище Obsidian.' },
    'yandex-music': { type: 'mcp', group: 'other', desc: 'Управление Яндекс Музыкой: поиск, плейлисты, воспроизведение.' },
    'vscode-as-mcp': { type: 'code', desc: 'Диагностика, символы и правки VS Code как MCP-инструменты.' },
    'cognee': { type: 'memory', desc: 'Граф знаний и память для ИИ-агентов поверх Docker-бэкендов.' },
    'graphiti': { type: 'memory', desc: 'Темпоральный граф знаний: факты с историей изменений.' },
    'memory-bank-mcp': { type: 'memory', desc: 'Банк памяти проекта: контекст и решения в Markdown.' },
    'gdrive': { type: 'files', desc: 'Поиск и чтение файлов в Google Drive.' },
    'sequentialthinking': { type: 'mcp', desc: 'Пошаговое структурированное рассуждение для сложных задач.' },
    'duckduckgo': { type: 'search', desc: 'Веб-поиск через DuckDuckGo без API-ключей.' },
    'fetch': { type: 'browser', desc: 'Загрузка веб-страниц и преобразование их в Markdown.' },
    'io-draw': { type: 'mcp', group: 'other', desc: 'Создание и правка диаграмм draw.io.' },
    'mcp-compass': { type: 'search', group: 'service', desc: 'Каталог MCP-серверов: подбор инструмента под задачу.' },
    'context7': { type: 'search', desc: 'Актуальная документация библиотек для контекста модели.' },
    'neo4j-global': { type: 'database', group: 'infra', desc: 'Графовая база Neo4j стенда global (Docker).' },
    'qdrant-global': { type: 'database', group: 'infra', desc: 'Векторная база Qdrant стенда global (Docker).' }
  };

  /**
   * Машины. services — id из CATALOG либо объект { id, ...переопределения }.
   * path — базовый путь в nginx (без слэшей по краям).
   */
  var MACHINES = [
    {
      id: 'host', icon: 'windows', platform: 'Windows · хост', address: '192.168.100.1', path: 'host',
      desc: 'Windows-хост разработчика: локальные MCP-серверы для файлов, git, браузера, заметок и IDE.',
      services: [
        'opencode', 'desktop-commander', 'windows-mcp', 'filesystem', 'git', 'serena', 'codegraph', 'dbhub',
        'markitdown', 'everything-search', 'simple-files-vectorstore', 'playwright', 'codebase-memory-mcp',
        'obsidian', 'yandex-music', 'vscode-as-mcp'
      ]
    },
    {
      id: 'host-docker', title: 'Host Docker', icon: 'terminal', platform: 'Docker Desktop · хост', address: '192.168.100.10', path: 'wsl/debian',
      desc: 'Docker-бэкенды в WSL Debian: графовая и векторная память, поиск, документация.',
      services: [
        'cognee', 'graphiti', 'memory-bank-mcp', 'gdrive', 'sequentialthinking', 'duckduckgo', 'fetch', 'io-draw',
        'mcp-compass', 'context7', 'neo4j-global', 'qdrant-global',
        { id: 'playwright', desc: 'Headless-браузер в Docker: навигация, формы, скриншоты.' }
      ]
    },
    {
      id: 'workstation', icon: 'vm', platform: 'Hyper-V · виртуальная машина', address: '192.168.100.11', path: 'workstation',
      desc: 'Виртуальная машина Hyper-V с отдельным окружением и собственным набором локальных серверов.',
      services: [
        'desktop-commander', 'windows-mcp', 'filesystem', 'git', 'serena', 'codegraph', 'dbhub', 'markitdown',
        'everything-search', 'simple-files-vectorstore', 'playwright', 'codebase-memory-mcp', 'obsidian'
      ]
    },
    {
      id: 'global', icon: 'container', platform: 'Docker · global-стенд', address: '192.168.100.10', path: 'global',
      desc: 'Общий Docker-стенд: сервисы памяти, документации и загрузки страниц для всех проектов.',
      services: ['cognee', 'graphiti', 'memory-bank-mcp', 'gdrive', 'sequentialthinking', 'fetch', 'context7']
    }
  ];

  /** Быстрые ссылки на главной */
  var QUICK_LINKS = [
    { title: 'OpenCode', desc: 'Веб-интерфейс ИИ-агента', icon: 'code', url: '/opencode/', path: '/opencode/', to: { machine: 'host', service: 'opencode' } },
    { title: 'Доска Ensemble', desc: 'Канбан задач и агентов', icon: 'board', url: '/opencode/ensamble/', path: '/opencode/ensamble/', to: { machine: 'host', service: 'opencode', child: 'ensamble' } },
    { title: 'Вход (SSO)', desc: 'Authelia · общий гейт', icon: 'key', url: '/auth/', path: '/auth/', to: { page: 'signin' } },
    { title: 'Doctor', desc: 'Проверка стенда и перезапуск', icon: 'activity', url: '/doctor/', path: '/doctor/', to: { page: 'status' } }
  ];

  /** Каталог шаблонов (галерея на главной) */
  var TEMPLATES = [
    { file: 'index.html', title: 'Главная', icon: 'home' },
    { file: 'machine.html', query: '?m=host-docker', title: 'Страница машины', icon: 'server' },
    { file: 'service.html', query: '?m=host-docker&s=cognee', title: 'Страница сервиса', icon: 'mcp' },
    { file: 'service-nested.html', query: '?m=host&s=opencode', title: 'Вложенный сервис', icon: 'layout' },
    { file: 'status.html', title: 'Статус сервисов', icon: 'activity' },
    { file: 'auth-signin.html', title: 'Вход (SSO)', icon: 'lock' },
    { file: 'auth-error.html', title: 'Ошибка доступа 401/403', icon: 'shield' },
    { file: 'oidc.html', title: 'OIDC-провайдер', icon: 'key' },
    { file: 'error-404.html', title: '404 — не найдено', icon: 'alert' },
    { file: 'error-500.html', title: '500 — ошибка сервера', icon: 'alert' },
    { file: 'error-502.html', title: '502 — bad gateway', icon: 'alert' },
    { file: 'error-503.html', title: '503 — недоступен', icon: 'alert' }
  ];

  /** Демо-статусы для /status/ (ключ: «машина/сервис»; по умолчанию — up) */
  var DEMO_STATUS = {
    'host-docker/io-draw': 'down',
    'workstation/obsidian': 'down',
    'host/yandex-music': 'unknown',
    'host/vscode-as-mcp': 'unknown',
    'host-docker/mcp-compass': 'unknown',
    'global/gdrive': 'unknown'
  };

  /**
   * Данные от бэкенда. Сгенерированные сервером страницы вставляют
   * window.__MCPKIT_BOOTSTRAP__ (каталог из server.config.json и живой статус).
   * Без него (статическая галерея, file://) работает встроенный демо-набор выше.
   */
  var BOOTSTRAP = window.__MCPKIT_BOOTSTRAP__ || null;
  if (BOOTSTRAP) {
    if (BOOTSTRAP.config) Object.assign(CONFIG, BOOTSTRAP.config);
    if (BOOTSTRAP.catalog) Object.assign(CATALOG, BOOTSTRAP.catalog);
    if (BOOTSTRAP.machines) MACHINES = BOOTSTRAP.machines;
    if (BOOTSTRAP.status) Object.assign(DEMO_STATUS, BOOTSTRAP.status);
  }

  /** Тексты страницы ошибки доступа */
  var AUTH_ERRORS = {
    '401': {
      badge: '401 · Unauthorized', title: 'Требуется вход',
      text: 'Сессия истекла или вы ещё не входили. Войдите заново, чтобы продолжить работу с MCP Kit.',
      reason: 'session_expired'
    },
    '403': {
      badge: '403 · Forbidden', title: 'Доступ запрещён',
      text: 'Вы вошли, но у вашей учётной записи нет прав на этот ресурс. Обратитесь к владельцу стенда или войдите под другой записью.',
      reason: 'access_denied'
    }
  };

  var WORDS = {
    service: ['сервис', 'сервиса', 'сервисов'],
    machine: ['машина', 'машины', 'машин']
  };

  /* ======================================================================
     03. HELPERS
     ====================================================================== */

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е'); }
  function tokenize(q) { return norm(q).split(/\s+/).filter(Boolean); }

  function plural(n, forms) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return forms[1];
    return forms[2];
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  function hash(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function encode(v) { return encodeURIComponent(v); }

  /** Подпись машины: title из конфига, иначе id. */
  function machineLabel(machine) { return machine.title || machine.id; }

  /** Адрес стенда глазами зрителя: через reverse proxy не показываем loopback. */
  function addressOf(machine) {
    if (/^https?:$/.test(window.location.protocol)) return window.location.host;
    return machine.address;
  }

  /** Origin для ссылок на сервисы: тот же сайт, если открыт по HTTP(S). */
  function siteOrigin(machine) {
    if (/^https?:$/.test(window.location.protocol)) return window.location.origin;
    return 'http://' + machine.address;
  }

  /** Префикс до корня сайта ('' | '../' | '../../') — по пути до app.js */
  var ROOT = (function () {
    var fromAttr = document.documentElement.getAttribute('data-root');
    if (fromAttr !== null) return fromAttr;
    var script = document.currentScript;
    var src = script && script.getAttribute('src');
    return src ? src.replace(/app\.js(\?.*)?$/, '') : '';
  })();

  /** Контекст страницы: data-атрибуты body (боевой режим) либо query (демо) */
  function context() {
    var d = document.body.dataset;
    var q = new URLSearchParams(window.location.search);
    return {
      machine: d.machine || q.get('m') || '',
      service: d.service || q.get('s') || '',
      child: d.child || q.get('c') || ''
    };
  }

  /* ---- Resolve data ---------------------------------------------------- */

  MACHINES.forEach(function (machine) {
    machine.items = machine.services.map(function (entry) {
      var e = typeof entry === 'string' ? { id: entry } : entry;
      var s = Object.assign({}, SERVICE_DEFAULTS, CATALOG[e.id] || {}, e);
      var type = TYPES[s.type] || TYPES.mcp;
      s.machine = machine;
      var mountPath = '/' + machine.path + '/' + s.id + '/';
      // s.url points at an externally served UI (another origin or port).
      s.rootPath = s.url || mountPath;
      s.mcpPath = s.mcp ? mountPath + 'mcp' : null;
      s.rootUrl = s.url ? new URL(s.url, siteOrigin(machine) + '/').href : (siteOrigin(machine) + mountPath);
      s.mcpUrl = s.mcp ? (siteOrigin(machine) + s.mcpPath) : null;
      s.search = norm([s.id, s.type, type.label, machine.id, mountPath].join(' '));
      return s;
    });
  });

  var ALL_SERVICES = MACHINES.reduce(function (acc, m) { return acc.concat(m.items); }, []);

  function findMachine(id) {
    return MACHINES.filter(function (m) { return m.id === id; })[0] || null;
  }
  function findService(machine, id) {
    return machine.items.filter(function (s) { return s.id === id; })[0] || null;
  }
  function childPath(service, child) { return service.rootPath + child.id + '/'; }

  function statusOf(service) {
    return DEMO_STATUS[service.machine.id + '/' + service.id] || (BOOTSTRAP ? 'unknown' : 'up');
  }

  /* ======================================================================
     04. ROUTING — все ссылки относительные
     ====================================================================== */

  var STATIC_ROUTES = {
    home:      { file: 'index.html',       dir: '' },
    status:    { file: 'status.html',      dir: 'status/' },
    docs:      { file: 'docs.html',        dir: 'docs/' },
    signin:    { file: 'auth-signin.html', dir: 'oauth2/sign_in' },
    autherror: { file: 'auth-error.html',  dir: 'oauth2/error' },
    oidc:      { file: 'oidc.html',        dir: 'oidc/' }
  };

  /** href('machine', {machine}) · href('service', {service, child}) · href('status') … */
  function href(page, p) {
    p = p || {};
    var pathMode = CONFIG.linkMode === 'path';
    if (page === 'machine') {
      return pathMode ? ROOT + p.machine.path + '/' : ROOT + 'machine.html?m=' + encode(p.machine.id);
    }
    if (page === 'service') {
      var s = p.service, m = s.machine;
      if (pathMode) return ROOT + m.path + '/' + s.id + '/' + (p.child ? p.child.id + '/' : '');
      return ROOT + (s.children ? 'service-nested.html' : 'service.html') +
        '?m=' + encode(m.id) + '&s=' + encode(s.id) + (p.child ? '&c=' + encode(p.child.id) : '');
    }
    var r = STATIC_ROUTES[page] || STATIC_ROUTES.home;
    return (ROOT + (pathMode ? r.dir : r.file)) || './';
  }

  function quickHref(q) {
    if (q.url) return q.url;
    if (!q.to.machine) return href(q.to.page);
    var m = findMachine(q.to.machine);
    var s = findService(m, q.to.service);
    var child = q.to.child ? s.children.filter(function (c) { return c.id === q.to.child; })[0] : null;
    return href('service', { service: s, child: child });
  }

  /** Ссылка на шаблон из галереи: query-режим ведёт на файл, path-режим — на маршрут бэкенда */
  function templateHref(t) {
    if (CONFIG.linkMode !== 'path') return ROOT + t.file + (t.query || '');
    var q = new URLSearchParams(t.query || '');
    var m = q.get('m') ? findMachine(q.get('m')) : null;
    var s = m && q.get('s') ? findService(m, q.get('s')) : null;
    switch (t.file) {
      case 'index.html': return href('home');
      case 'machine.html': return m ? href('machine', { machine: m }) : href('home');
      case 'service.html':
      case 'service-nested.html': return s ? href('service', { service: s }) : href('home');
      case 'status.html': return href('status');
      case 'auth-signin.html': return href('signin');
      case 'auth-error.html': return href('autherror');
      case 'oidc.html': return href('oidc');
      default: return ROOT + 'public/' + t.file;
    }
  }

  /* ======================================================================
     05. ICONS — собственный набор inline SVG (24×24, stroke)
     ====================================================================== */

  var ICONS = {
    logo: '<circle cx="12" cy="12" r="2.3"/><circle cx="5" cy="6" r="1.7"/><circle cx="19" cy="6" r="1.7"/><circle cx="12" cy="20" r="1.7"/><path d="M10.3 10.7 6.3 7.2M13.7 10.7l4-3.5M12 14.3v4"/>',
    mcp: '<path d="M9 3v4M15 3v4"/><path d="M6 7h12v4a6 6 0 0 1-12 0V7z"/><path d="M12 17v4"/>',
    database: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v6.5c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V5.5"/><path d="M4.5 12v6.5c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V12"/>',
    memory: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    browser: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9.5h18M6.5 7h.01M9 7h.01"/>',
    files: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    git: '<circle cx="6.5" cy="5.5" r="2.2"/><circle cx="6.5" cy="18.5" r="2.2"/><circle cx="17.5" cy="9" r="2.2"/><path d="M6.5 7.7v8.6M17.5 11.2V12a3.5 3.5 0 0 1-3.5 3.5H6.5"/>',
    code: '<path d="m8.5 8-4 4 4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V7.2A2.2 2.2 0 0 0 13.3 5H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2z"/>',
    monitor: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/>',
    'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    external: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 14v3.5a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2H10"/>',
    server: '<rect x="3.5" y="4" width="17" height="6.5" rx="2"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="2"/><path d="M7 7.25h.01M7 16.75h.01"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="m7.5 10 3 2.5-3 2.5M13 15h3.5"/>',
    container: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    windows: '<rect x="4" y="4" width="7" height="7" rx="1.3"/><rect x="13" y="4" width="7" height="7" rx="1.3"/><rect x="4" y="13" width="7" height="7" rx="1.3"/><rect x="13" y="13" width="7" height="7" rx="1.3"/>',
    vm: '<path d="m12 3.5 9 4.8-9 4.8-9-4.8 9-4.8z"/><path d="m3 12.5 9 4.8 9-4.8M3 16.7l9 4.8 9-4.8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2"/>',
    key: '<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8M15.5 7.5l2.5 2.5M13.5 9.5l2 2"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 8 7 9.5 4.1-1.5 7-5.2 7-9.5V6l-7-3z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4L12 4z"/><path d="M12 10v4.5M12 17.2v.01"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    home: '<path d="m3.5 11 8.5-7 8.5 7"/><path d="M5.5 9.5V19a1 1 0 0 0 1 1H10v-5h4v5h3.5a1 1 0 0 0 1-1V9.5"/>',
    activity: '<path d="M3 12h4l2.5-6 4 12L16 12h5"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14.3 4.5L20 15M20 20v-5h-5"/>',
    board: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M8 8v7M12 8v4M16 8v9"/>',
    layout: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5V20"/>',
    docs: '<path d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3V4.5z"/><path d="M5 17a3 3 0 0 1 3-3h9"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.5a2.4 2.4 0 1 1 3.4 2.2c-.7.4-1.1.9-1.1 1.8M12 16.7v.01"/>',
    'circle-check': '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-4.9"/>',
    'circle-x': '<circle cx="12" cy="12" r="8.5"/><path d="m9.3 9.3 5.4 5.4M14.7 9.3l-5.4 5.4"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    login: '<path d="M14 4.5h4a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-4M10 8l4 4-4 4M14 12H4"/>'
  };

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      (ICONS[name] || ICONS.mcp) + '</svg>';
  }

  /** Заменяет <span data-icon="name"> на inline SVG */
  function hydrateIcons(root) {
    $$('[data-icon]', root).forEach(function (el) {
      if (el.firstElementChild) return;
      el.innerHTML = icon(el.getAttribute('data-icon'), el.getAttribute('data-icon-class') || '');
    });
  }

  /* ======================================================================
     06. UI COMPONENTS
     ====================================================================== */

  function typeBadge(type, withIcon) {
    var t = TYPES[type] || TYPES.mcp;
    return '<span class="badge">' + (withIcon ? icon(t.icon) : '') + esc(t.label) + '</span>';
  }

  function statusBadge(status, large) {
    var map = {
      up:      { cls: 'badge--up',      icon: 'circle-check', label: 'Работает' },
      down:    { cls: 'badge--down',    icon: 'circle-x',     label: 'Недоступен' },
      unknown: { cls: 'badge--unknown', icon: 'help',         label: 'Неизвестно' }
    };
    var s = map[status] || map.unknown;
    return '<span class="badge ' + s.cls + (large ? ' badge--lg' : '') + '">' + icon(s.icon) + s.label + '</span>';
  }

  /* ---- Live-статус на обычных страницах --------------------------------- */

  /** Слот статуса: заполняется один раз после загрузки страницы из /portal/api/status. */
  function statusSlot(key) {
    return '<span class="badge badge--unknown" data-status-slot="' + esc(key) + '" title="Live-статус ещё не проверен">' +
      icon('help') + 'неизвестно</span>';
  }

  var statusRequest = null;

  function fetchStatus() {
    if (!BOOTSTRAP) return Promise.reject(new Error('нет бэкенда'));
    if (!statusRequest) {
      statusRequest = fetch(ROOT + 'portal/api/status', { headers: { accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (payload) {
          var map = {};
          (payload.services || []).forEach(function (item) { map[item.id] = item; });
          return map;
        });
    }
    return statusRequest;
  }

  function setStatusBadge(el, state, label, detail, checkedAt) {
    var large = el.classList.contains('badge--lg');
    var cls = state === 'up' ? 'badge--up' : (state === 'down' ? 'badge--down' : 'badge--unknown');
    el.className = 'badge ' + cls + (large ? ' badge--lg' : '');
    el.innerHTML = icon(state === 'up' ? 'circle-check' : (state === 'down' ? 'circle-x' : 'help')) + esc(label);
    var title = detail || '';
    if (checkedAt) title += (title ? ' · ' : '') + 'проверено ' + new Date(checkedAt).toLocaleTimeString('ru-RU');
    el.title = title;
  }

  function detailOf(item) {
    var detail = item.error ? item.error : (item.httpStatus ? 'HTTP ' + item.httpStatus : '');
    if (item.latencyMs != null) detail += (detail ? ' · ' : '') + item.latencyMs + ' ms';
    return detail;
  }

  function fillStatusSlot(el, map) {
    var key = el.getAttribute('data-status-slot');
    if (key.indexOf('machine:') === 0) {
      var m = findMachine(key.slice(8));
      if (!m) return;
      var items = m.items.filter(function (s) { return s.mcp; }).map(function (s) { return map[m.id + '/' + s.id]; }).filter(Boolean);
      var down = items.filter(function (item) { return item.state === 'down'; });
      var up = items.filter(function (item) { return item.state === 'up'; });
      var detail = down.slice(0, 3).map(function (item) { return item.id + ': ' + detailOf(item); }).join('; ');
      if (down.length) setStatusBadge(el, 'down', down.length + ' недоступно', detail);
      else if (items.length && up.length === items.length) setStatusBadge(el, 'up', 'все доступны', items.length + ' проверено');
      else setStatusBadge(el, 'unknown', 'неизвестно', 'Нет данных проверки');
      return;
    }
    var item = map[key];
    if (!item) {
      setStatusBadge(el, 'unknown', 'неизвестно', 'Сервис не проверялся');
      return;
    }
    setStatusBadge(el, item.state === 'up' ? 'up' : 'down', item.state === 'up' ? 'доступен' : 'недоступен', detailOf(item), item.checkedAt);
  }

  function decorateStatuses() {
    var slots = $$('[data-status-slot]');
    if (!slots.length) return;
    fetchStatus().then(function (map) {
      slots.forEach(function (el) { fillStatusSlot(el, map); });
    }).catch(function (err) {
      slots.forEach(function (el) {
        el.title = 'Live-статус недоступен: ' + ((err && err.message) || err);
      });
    });
  }

  function copyBtn(value, label) {
    return '<button type="button" class="copy-btn" data-copy="' + esc(value) + '" aria-label="' + esc(label) +
      '" title="' + esc(label) + '">' + icon('copy') + '</button>';
  }

  function copyField(value, label) {
    return '<div class="copy-field">' +
      '<code class="copy-field__value">' + esc(value) + '</code>' +
      '<button type="button" class="btn copy-field__btn" data-copy="' + esc(value) + '" aria-label="' + esc(label) + '">' +
      icon('copy') + '<span class="btn__label">Копировать</span></button></div>';
  }

  function breadcrumbs(items) {
    return '<nav class="breadcrumbs" aria-label="Хлебные крошки"><ol>' + items.map(function (it, i) {
      var cls = it.mono ? ' class="is-mono"' : '';
      return i === items.length - 1
        ? '<li><span aria-current="page"' + cls + '>' + esc(it.label) + '</span></li>'
        : '<li><a href="' + it.href + '"' + cls + '>' + esc(it.label) + '</a></li>';
    }).join('') + '</ol></nav>';
  }

  function emptyState(title, text, actionHtml) {
    return '<div class="empty" role="status"><span class="tile">' + icon('search', 'icon--lg') + '</span>' +
      '<h2 class="empty__title">' + esc(title) + '</h2><p class="empty__text">' + text + '</p>' + (actionHtml || '') + '</div>';
  }

  function machineCard(m) {
    var n = m.items.length;
    return '<article class="card card--interactive machine-card">' +
      '<div class="machine-card__head"><span class="tile">' + icon(m.icon, 'icon--lg') + '</span><div>' +
      '<h3 class="machine-card__title"><a class="stretched" href="' + href('machine', { machine: m }) + '">' + esc(machineLabel(m)) + '</a></h3>' +
      '<p class="machine-card__platform">' + esc(m.platform) + '</p></div></div>' +
      '<p class="machine-card__desc">' + esc(m.desc) + '</p>' +
      '<div class="machine-card__meta"><span class="tag" title="Адрес">' + esc(addressOf(m)) + '</span>' +
      '<span class="tag" title="Базовый путь">/' + esc(m.path) + '/</span>' + statusSlot('machine:' + m.id) + '</div>' +
      '<div class="machine-card__foot"><span class="machine-card__count"><strong>' + n + '</strong> ' + plural(n, WORDS.service) + '</span>' +
      '<span class="machine-card__cta">Открыть ' + icon('arrow-right') + '</span></div></article>';
  }

  function serviceCard(s) {
    var t = TYPES[s.type] || TYPES.mcp;
    var mcpRow = s.mcp
      ? '<code class="endpoint__path">' + esc(s.mcpPath) + '</code>' + copyBtn(s.mcpUrl, 'Копировать MCP URL: ' + s.id)
      : '<span class="endpoint__path is-off">нет MCP endpoint</span><span></span>';
    return '<article class="card card--interactive service-card" data-card data-type="' + esc(s.type) + '" data-search="' + esc(s.search) + '">' +
      '<div class="service-card__head"><span class="tile">' + icon(t.icon) + '</span><div class="service-card__titles">' +
      '<h3 class="service-card__title"><a class="stretched" href="' + href('service', { service: s }) + '">' + esc(s.id) + '</a></h3>' +
      typeBadge(s.type, false) + (s.mcp ? statusSlot(s.machine.id + '/' + s.id) : '') + '</div></div>' +
      '<p class="service-card__desc">' + esc(s.desc) + '</p>' +
      '<ul class="endpoints" aria-label="Адреса сервиса ' + esc(s.id) + '">' +
      '<li class="endpoint"><span class="endpoint__label">корень</span><code class="endpoint__path">' + esc(s.rootPath) + '</code>' +
      copyBtn(s.rootUrl, 'Копировать URL корня: ' + s.id) + '</li>' +
      '<li class="endpoint"><span class="endpoint__label">MCP</span>' + mcpRow + '</li></ul></article>';
  }

  function pageHead(opts) {
    return '<header class="page-head"><span class="tile tile--lg">' + icon(opts.icon) + '</span><div class="page-head__body">' +
      '<div class="page-head__top">' + opts.badges + '</div>' +
      '<h1 class="page-title page-title--mono">' + esc(opts.title) + '</h1>' +
      (opts.lead ? '<p class="page-lead">' + esc(opts.lead) + '</p>' : '') + (opts.meta || '') + '</div></header>';
  }

  function missingView(view, title, text) {
    document.title = title + ' · MCP Kit';
    view.innerHTML = emptyState(title, text,
      '<a class="btn btn--primary" href="' + href('home') + '">' + icon('home') + 'На главную</a>');
  }

  /** Подсветка совпадений поиска в тексте */
  function mark(text, tokens) {
    if (!tokens.length) return esc(text);
    var re = new RegExp(tokens.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'gi');
    var out = '', last = 0, m;
    while ((m = re.exec(text))) {
      if (!m[0]) { re.lastIndex++; continue; }
      out += esc(text.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }

  /* ======================================================================
     07. THEME — system | light | dark, выбор хранится в localStorage
     ====================================================================== */

  var mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  var THEME_OPTIONS = [
    { value: 'system', label: 'Системная тема', icon: 'monitor' },
    { value: 'light',  label: 'Светлая тема',   icon: 'sun' },
    { value: 'dark',   label: 'Тёмная тема',    icon: 'moon' }
  ];

  function storedTheme() {
    try {
      var v = window.localStorage.getItem(CONFIG.themeKey);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch (e) { return 'system'; }
  }

  function applyTheme(mode) {
    var resolved = mode === 'system' ? (mql && mql.matches ? 'dark' : 'light') : mode;
    var root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-theme-mode', mode);
    $$('[data-theme-value]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-theme-value') === mode));
    });
  }

  function setTheme(mode) {
    try {
      if (mode === 'system') window.localStorage.removeItem(CONFIG.themeKey);
      else window.localStorage.setItem(CONFIG.themeKey, mode);
    } catch (e) { /* localStorage недоступен — тема живёт до перезагрузки */ }
    applyTheme(mode);
  }

  function renderThemeSwitch() {
    $$('[data-theme-switch]').forEach(function (box) {
      box.className = 'theme-switch';
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'Тема оформления');
      box.innerHTML = THEME_OPTIONS.map(function (o) {
        return '<button type="button" class="theme-switch__btn" data-theme-value="' + o.value + '" aria-pressed="false" title="' +
          o.label + '">' + icon(o.icon) + '<span class="sr-only">' + o.label + '</span></button>';
      }).join('');
    });
    applyTheme(storedTheme());
  }

  // Применяем тему сразу, до построения DOM (нет «вспышки» при загрузке)
  applyTheme(storedTheme());
  if (mql) {
    var onSystemChange = function () { if (storedTheme() === 'system') applyTheme('system'); };
    if (mql.addEventListener) mql.addEventListener('change', onSystemChange);
    else if (mql.addListener) mql.addListener(onSystemChange);
  }

  /* ======================================================================
     08. CLIPBOARD & TOAST
     http://192.168.x.x — не «защищённый контекст», поэтому navigator.clipboard
     там недоступен: используем fallback через execCommand('copy').
     ====================================================================== */

  function legacyCopy(text) {
    var prev = document.activeElement;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (prev && prev.focus) prev.focus({ preventScroll: true });
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function flashCopied(btn) {
    if (!btn.hasAttribute('data-orig-html')) btn.setAttribute('data-orig-html', btn.innerHTML);
    var orig = btn.getAttribute('data-orig-html');
    var label = orig.indexOf('btn__label') !== -1
      ? '<span class="btn__label">Скопировано</span>'
      : '<span class="sr-only">Скопировано</span>';
    btn.innerHTML = icon('check') + label;
    btn.classList.add('is-copied');
    window.clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(function () {
      btn.innerHTML = orig;
      btn.classList.remove('is-copied');
      btn.removeAttribute('data-orig-html');
    }, CONFIG.copiedMs);
  }

  function ensureToastRegion() {
    var region = $('.toast-region');
    if (region) return region;
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
    return region;
  }

  function toast(message, opts) {
    opts = opts || {};
    var region = ensureToastRegion();
    var el = document.createElement('div');
    el.className = 'toast' + (opts.error ? ' toast--error' : '');
    el.innerHTML = icon(opts.error ? 'alert' : 'circle-check') + '<div class="toast__text">' + esc(message) +
      (opts.value ? '<span class="toast__value">' + esc(opts.value) + '</span>' : '') + '</div>';
    while (region.children.length >= 3) region.removeChild(region.firstChild);
    region.appendChild(el);
    window.setTimeout(function () {
      el.classList.add('is-leaving');
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }, CONFIG.toastMs);
  }

  function handleCopy(btn) {
    var text = btn.getAttribute('data-copy');
    var targetId = btn.getAttribute('data-copy-target');
    if (text === null && targetId) {
      var target = document.getElementById(targetId);
      text = target ? target.textContent : '';
    }
    if (!text) return;
    copyText(text).then(function (ok) {
      if (ok) {
        flashCopied(btn);
        toast('Скопировано', { value: text.replace(/\s+/g, ' ') });
      } else {
        toast('Не удалось скопировать — выделите текст вручную', { error: true });
      }
    });
  }

  /* ======================================================================
     09. TABS & CODE HIGHLIGHT
     ====================================================================== */

  function initTabs(root) {
    $$('[data-tabs]', root).forEach(function (box) {
      var list = $('[role="tablist"]', box);
      var tabs = $$('[role="tab"]', list);

      function select(tab, focus) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) panel.hidden = !on;
        });
        if (focus) tab.focus();
      }

      list.addEventListener('click', function (e) {
        var t = e.target.closest('[role="tab"]');
        if (t) select(t, false);
      });

      list.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next !== null) { e.preventDefault(); select(tabs[next], true); }
      });
    });
  }

  function highlightJson(src) {
    var re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g;
    var out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1]) out += '<span class="' + (m[2] ? 'tok-key' : 'tok-str') + '">' + esc(m[1]) + '</span>' + esc(m[2] || '');
      else out += '<span class="tok-lit">' + esc(m[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(src.slice(last));
  }

  function highlightShell(src) {
    var re = /'(?:[^']|\\.)*'|(?:^|\s)(--?[A-Za-z][\w-]*)(?=\s)|^curl\b|\\$/gm;
    var out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      var t = m[0];
      if (t.charAt(0) === "'") out += '<span class="tok-str">' + esc(t) + '</span>';
      else if (m[1]) out += esc(t.slice(0, t.length - m[1].length)) + '<span class="tok-flag">' + esc(m[1]) + '</span>';
      else if (t === 'curl') out += '<span class="tok-cmd">curl</span>';
      else out += '<span class="tok-dim">' + esc(t) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(src.slice(last));
  }

  function codeBlock(id, label, body, html) {
    return '<div class="code"><div class="code__head"><span>' + esc(label) + '</span>' +
      '<button type="button" class="btn btn--ghost btn--sm" data-copy-target="' + id + '" aria-label="Копировать: ' + esc(label) + '">' +
      icon('copy') + '<span class="btn__label">Копировать</span></button></div>' +
      '<pre class="code__pre"><code id="' + id + '">' + (html || esc(body)) + '</code></pre></div>';
  }

  /** Показные сниппеты подключения (демо-данные) */
  function connectionSnippets(s) {
    var url = s.mcpUrl;
    var json = JSON.stringify({ mcp: (function () { var o = {}; o[s.id] = { type: 'remote', url: url, enabled: true }; return o; })() }, null, 2);
    var init = JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'curl', version: '0.0.0' } }
    });
    var curl = [
      "curl -sS -X POST '" + url + "' \\",
      "  -H 'Content-Type: application/json' \\",
      "  -H 'Accept: application/json, text/event-stream' \\",
      "  -d '" + init + "'"
    ].join('\n');
    return [
      { id: 'url',  title: 'URL',                         label: 'MCP endpoint', body: url,  html: esc(url) },
      { id: 'json', title: 'OpenCode (mcp config JSON)',  label: 'opencode.json', body: json, html: highlightJson(json) },
      { id: 'curl', title: 'curl (initialize)',           label: 'bash',          body: curl, html: highlightShell(curl) }
    ];
  }

  function tabsMarkup(s) {
    var snippets = connectionSnippets(s);
    var tabs = snippets.map(function (sn, i) {
      return '<button type="button" role="tab" class="tabs__tab" id="tab-' + sn.id + '" aria-controls="panel-' + sn.id +
        '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '">' + esc(sn.title) + '</button>';
    }).join('');
    var panels = snippets.map(function (sn, i) {
      return '<div role="tabpanel" class="tabs__panel" id="panel-' + sn.id + '" aria-labelledby="tab-' + sn.id + '" tabindex="0"' +
        (i === 0 ? '' : ' hidden') + '>' + codeBlock('snippet-' + sn.id, sn.label, sn.body, sn.html) + '</div>';
    }).join('');
    return '<div class="tabs" data-tabs><div class="tabs__list" role="tablist" aria-label="Способы подключения">' + tabs + '</div>' + panels + '</div>';
  }

  /* ======================================================================
     10. SITE CHROME — общая шапка и подвал
     ====================================================================== */

  function renderChrome(ctx, page) {
    var header = $('[data-site-header]');
    if (header) {
      var links = MACHINES.map(function (m) {
        var current = ctx.machine === m.id ? (page === 'machine' ? ' aria-current="page"' : ' aria-current="true"') : '';
        return '<a class="site-nav__link site-nav__link--mono" href="' + href('machine', { machine: m }) + '"' + current + '>' + esc(machineLabel(m)) + '</a>';
      }).join('');
      links += '<a class="site-nav__link" href="' + href('status') + '"' + (page === 'status' ? ' aria-current="page"' : '') + '>Статус</a>';
      links += '<a class="site-nav__link" href="' + href('docs') + '"' + (page === 'docs' ? ' aria-current="page"' : '') + '>Документация</a>';
      links += '<a class="site-nav__link" href="' + ROOT + 'doctor/">Doctor</a>';
      header.classList.add('site-header');
      header.innerHTML = '<div class="container site-header__inner">' +
        '<a class="brand" href="' + href('home') + '" title="На главную"><span class="brand__mark">' + icon('logo') +
        '</span><span>MCP Kit</span> <span class="brand__tag">local</span></a>' +
        '<nav class="site-nav" aria-label="Основная навигация">' + links + '</nav>' +
        '<div class="site-header__tools"><div data-theme-switch></div></div></div>';
    }

    var footer = $('[data-site-footer]');
    if (footer) {
      var pathMode = CONFIG.linkMode === 'path';
      var foot = [
        ['Статус', href('status')], ['Документация', href('docs')], ['Doctor', ROOT + 'doctor/'],
        ['Вход', pathMode ? ROOT + 'auth/' : href('signin')],
        ['Ошибка доступа', pathMode ? href('autherror') : ROOT + 'auth-error.html'],
        ['404', pathMode ? ROOT + 'public/error-404.html' : ROOT + 'error-404.html'],
        ['502', pathMode ? ROOT + 'public/error-502.html' : ROOT + 'error-502.html']
      ].map(function (l) { return '<li><a href="' + l[1] + '">' + l[0] + '</a></li>'; }).join('');
      footer.classList.add('site-footer');
      footer.innerHTML = '<div class="container site-footer__inner"><div class="site-footer__brand">' +
        '<strong>MCP Kit</strong> · локальный стенд MCP-серверов' +
        '<p class="site-footer__note">Статический сайт на nginx. Работает офлайн, без внешних запросов.</p></div>' +
        '<nav aria-label="Служебные страницы"><ul class="footer-links">' + foot + '</ul></nav></div>';
    }
  }

  /* ======================================================================
     11. PAGES
     ====================================================================== */

  /* ---- Home ------------------------------------------------------------ */

  function initHome() {
    var machinesBox = $('[data-machines]');
    machinesBox.innerHTML = MACHINES.map(machineCard).join('');

    $('[data-quick-links]').innerHTML = QUICK_LINKS.map(function (q) {
      return '<article class="card card--interactive link-card"><span class="tile">' + icon(q.icon) + '</span>' +
        '<div class="link-card__body"><h3 class="link-card__title"><a class="stretched" href="' + quickHref(q) + '">' + esc(q.title) + '</a></h3>' +
        '<p class="link-card__desc">' + esc(q.desc) + '</p><p class="link-card__path">' + esc(q.path) + '</p></div>' +
        '<span class="link-card__arrow">' + icon('arrow-right') + '</span></article>';
    }).join('');

    $('[data-templates]').innerHTML = TEMPLATES.map(function (t) {
      return '<li><a class="template-link" href="' + templateHref(t) + '"><span class="tile tile--sm">' + icon(t.icon) + '</span>' +
        '<span class="template-link__body"><span class="template-link__title">' + esc(t.title) + '</span>' +
        '<span class="template-link__file">' + esc(t.file) + '</span></span>' + icon('arrow-right') + '</a></li>';
    }).join('');

    var stats = $('[data-hero-stats]');
    if (stats) {
      stats.innerHTML = '<li><strong>' + MACHINES.length + '</strong> ' + plural(MACHINES.length, WORDS.machine) + '</li>' +
        '<li><strong>' + ALL_SERVICES.length + '</strong> ' + plural(ALL_SERVICES.length, WORDS.service) + '</li>' +
        '<li>вход через <strong>SSO</strong> · OIDC</li>';
    }

    initHomeSearch();
  }

  function initHomeSearch() {
    var form = $('[data-search-form]');
    var input = $('[data-search-input]');
    var clear = $('[data-search-clear]');
    var hint = $('[data-search-hint]');
    var results = $('[data-search-results]');
    var list = $('[data-result-list]');
    var meta = $('[data-result-meta]');
    var hidden = $$('[data-hide-on-search]');

    function run() {
      var q = input.value.trim();
      var active = q.length > 0;
      hidden.forEach(function (el) { el.hidden = active; });
      results.hidden = !active;
      clear.hidden = !active;
      hint.hidden = active;
      if (!active) { list.innerHTML = ''; meta.textContent = ''; return; }

      var tokens = tokenize(q);
      var hits = ALL_SERVICES.filter(function (s) {
        return tokens.every(function (t) { return s.search.indexOf(t) !== -1; });
      });

      if (!hits.length) {
        meta.textContent = 'Ничего не найдено';
        list.innerHTML = emptyState('Ничего не найдено',
          'По запросу «' + esc(q) + '» сервисов нет. Проверьте написание или попробуйте часть названия, путь или тип.',
          '<button type="button" class="btn" data-search-reset>' + icon('x') + 'Сбросить поиск</button>');
        return;
      }
      meta.textContent = 'Найдено: ' + hits.length + ' ' + plural(hits.length, WORDS.service);
      list.innerHTML = '<ul class="result-list">' + hits.map(function (s) {
        var t = TYPES[s.type] || TYPES.mcp;
        return '<li class="result-row"><span class="tile tile--sm">' + icon(t.icon) + '</span><div>' +
          '<div class="result-row__name"><a class="stretched" href="' + href('service', { service: s }) + '">' + mark(s.id, tokens) + '</a></div>' +
          '<div class="result-row__path">' + mark(s.mcpPath || s.rootPath, tokens) + '</div></div>' +
          '<div class="result-row__aside"><span class="badge badge--mono">' + mark(s.machine.id, tokens) + '</span>' + typeBadge(s.type, false) + '</div></li>';
      }).join('') + '</ul>';
    }

    input.addEventListener('input', run);
    clear.addEventListener('click', function () { input.value = ''; run(); input.focus(); });
    list.addEventListener('click', function (e) {
      if (e.target.closest('[data-search-reset]')) { input.value = ''; run(); input.focus(); }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var first = $('.result-row a', results);
      if (first) window.location.href = first.getAttribute('href');
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (input.value) { input.value = ''; run(); } else input.blur(); }
    });
    run();
  }

  /* ---- Machine --------------------------------------------------------- */

  function initMachine(ctx) {
    var view = $('[data-view]');
    var m = findMachine(ctx.machine);
    if (!m) {
      return missingView(view, 'Машина не найдена', 'Машина «' + esc(ctx.machine || '—') + '» не описана в app.js.');
    }
    document.title = machineLabel(m) + ' · MCP Kit';

    // Типы, которые есть на машине (для фильтра-чипов)
    var counts = {};
    m.items.forEach(function (s) { counts[s.type] = (counts[s.type] || 0) + 1; });
    var typeIds = Object.keys(TYPES).filter(function (t) { return counts[t]; });

    var chips = '<button type="button" class="chip" data-type-chip="all" aria-pressed="true">Все<span class="chip__count">' + m.items.length + '</span></button>' +
      typeIds.map(function (t) {
        return '<button type="button" class="chip" data-type-chip="' + t + '" aria-pressed="false">' + icon(TYPES[t].icon) + esc(TYPES[t].label) +
          '<span class="chip__count">' + counts[t] + '</span></button>';
      }).join('');

    var groups = GROUPS.map(function (g) {
      var items = m.items.filter(function (s) { return s.group === g.id; });
      if (!items.length) return '';
      return '<section class="group" data-group aria-labelledby="group-' + g.id + '"><div class="group__head"><h2 class="group__title" id="group-' + g.id + '">' +
        esc(g.title) + '</h2><span class="group__count">' + items.length + '</span></div><div class="grid grid--services">' +
        items.map(serviceCard).join('') + '</div></section>';
    }).join('');

    var n = m.items.length;
    view.innerHTML = breadcrumbs([{ label: 'MCP Kit', href: href('home') }, { label: machineLabel(m), mono: true }]) +
      pageHead({
        icon: m.icon, title: machineLabel(m), lead: m.desc,
        badges: '<span class="badge badge--unknown badge--lg" data-status-slot="machine:' + esc(m.id) + '" title="Live-статус ещё не проверен">' + icon('help') + 'Статус: проверяется…</span>' +
          '<span class="badge badge--lg">' + esc(m.platform) + '</span>',
        meta: '<dl class="page-meta">' +
          '<div class="page-meta__item"><dt class="page-meta__label">Адрес</dt><dd><code class="tag">' + esc(addressOf(m)) + '</code></dd><dd>' + copyBtn(addressOf(m), 'Копировать адрес ' + addressOf(m)) + '</dd></div>' +
          '<div class="page-meta__item"><dt class="page-meta__label">Базовый путь</dt><dd><code class="tag">/' + esc(m.path) + '/</code></dd></div>' +
          '<div class="page-meta__item"><dt class="page-meta__label">Сервисов</dt><dd><strong class="mono">' + n + '</strong></dd></div></dl>'
      }) +
      '<div class="toolbar"><div class="toolbar__row"><form class="search" role="search" data-filter-form>' +
      '<label class="sr-only" for="filter-input">Фильтр сервисов по имени или типу</label>' +
      '<span class="search__icon">' + icon('search') + '</span>' +
      '<input class="search__input" id="filter-input" type="search" autocomplete="off" placeholder="Фильтр по имени или типу…" data-filter-input>' +
      '<span class="search__aside"><kbd data-filter-hint title="Нажмите «/» для фокуса">/</kbd>' +
      '<button type="button" class="search__clear" data-filter-clear hidden aria-label="Очистить фильтр">' + icon('x') + '</button></span></form></div>' +
      '<div class="chips" role="group" aria-label="Фильтр по типу">' + chips + '</div>' +
      '<p class="result-meta" data-result-meta aria-live="polite"></p></div>' +
      '<div class="section u-mt-20" data-groups>' + groups + '</div>' +
      '<div data-empty hidden>' + emptyState('Ничего не найдено',
        'Под этот фильтр на машине <code>' + esc(m.id) + '</code> нет сервисов. Измените запрос или сбросьте фильтры.',
        '<button type="button" class="btn" data-filter-reset>' + icon('x') + 'Сбросить фильтры</button>') + '</div>';

    var input = $('[data-filter-input]', view);
    var clear = $('[data-filter-clear]', view);
    var hint = $('[data-filter-hint]', view);
    var meta = $('[data-result-meta]', view);
    var empty = $('[data-empty]', view);
    var cards = $$('[data-card]', view);
    var groupEls = $$('[data-group]', view);
    var chipEls = $$('[data-type-chip]', view);
    var type = 'all';

    function apply() {
      var tokens = tokenize(input.value);
      var shown = 0;
      cards.forEach(function (c) {
        var ok = (type === 'all' || c.getAttribute('data-type') === type) &&
          tokens.every(function (t) { return c.getAttribute('data-search').indexOf(t) !== -1; });
        c.hidden = !ok;
        if (ok) shown++;
      });
      groupEls.forEach(function (g) { g.hidden = !$('[data-card]:not([hidden])', g); });
      empty.hidden = shown !== 0;
      clear.hidden = !input.value;
      hint.hidden = !!input.value;
      meta.textContent = shown === cards.length
        ? 'Всего: ' + cards.length + ' ' + plural(cards.length, WORDS.service)
        : 'Показано ' + shown + ' из ' + cards.length;
    }

    function reset() {
      input.value = '';
      type = 'all';
      chipEls.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-type-chip') === 'all')); });
      apply();
    }

    input.addEventListener('input', apply);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (input.value) { input.value = ''; apply(); } else input.blur(); }
    });
    clear.addEventListener('click', function () { input.value = ''; apply(); input.focus(); });
    $('[data-filter-form]', view).addEventListener('submit', function (e) { e.preventDefault(); });
    $('[data-filter-reset]', view).addEventListener('click', function () { reset(); input.focus(); });
    chipEls.forEach(function (chip) {
      chip.addEventListener('click', function () {
        type = chip.getAttribute('data-type-chip');
        chipEls.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
        apply();
      });
    });
    apply();
  }

  /* ---- Service --------------------------------------------------------- */

  function lookup(view, ctx) {
    var m = findMachine(ctx.machine);
    if (!m) { missingView(view, 'Машина не найдена', 'Машина «' + esc(ctx.machine || '—') + '» не описана в app.js.'); return null; }
    var s = findService(m, ctx.service);
    if (!s) { missingView(view, 'Сервис не найден', 'Сервиса «' + esc(ctx.service || '—') + '» нет на машине <code>' + esc(m.id) + '</code>.'); return null; }
    return { m: m, s: s };
  }

  function kvRow(key, valueHtml) {
    return '<tr><th scope="row">' + esc(key) + '</th><td>' + valueHtml + '</td></tr>';
  }

  function pathValue(path, url, label) {
    return '<div class="kv__value"><code>' + esc(path) + '</code>' + copyBtn(url, label) + '</div>';
  }

  function initService(ctx) {
    var view = $('[data-view]');
    var found = lookup(view, ctx);
    if (!found) return;
    var m = found.m, s = found.s;

    if (s.children && CONFIG.linkMode === 'query') { window.location.replace(href('service', { service: s })); return; }
    document.title = s.id + ' · ' + machineLabel(m) + ' · MCP Kit';

    var others = ALL_SERVICES.filter(function (x) { return x.id === s.id && x.machine !== m; });
    var othersHtml = others.length
      ? '<div class="kv__value">' + others.map(function (x) {
        return '<a class="badge badge--mono" href="' + href('service', { service: x }) + '">' + esc(machineLabel(x.machine)) + '</a>';
      }).join('') + '</div>'
      : '<span class="muted">только на этой машине</span>';

    var endpointLabel = s.mcp ? 'MCP endpoint (JSON-RPC)' : 'URL сервиса (MCP endpoint не предусмотрен)';
    var url = s.mcpUrl || s.rootUrl;
    var group = GROUPS.filter(function (g) { return g.id === s.group; })[0];

    var connect = '<section class="panel" aria-labelledby="connect-title"><h2 class="panel__title" id="connect-title">' + icon('mcp') + 'Подключение</h2>' +
      '<p class="panel__hint">' + (s.mcp
        ? 'MCP endpoint — это JSON-RPC API, а не веб-страница: открывать его в браузере не нужно, укажите URL в клиенте.'
        : 'У этого сервиса нет MCP endpoint — это обычная веб-страница.') + '</p>' +
      '<span class="field-label">' + esc(endpointLabel) + '</span>' + copyField(url, 'Копировать URL: ' + url) +
      (s.mcp ? '<div class="panel__body">' + tabsMarkup(s) + '</div>' : '') +
      '<p class="note">' + icon('info') + '<span>Сниппеты показные: адреса и параметры — демо-данные. Токены и секреты здесь не хранятся.</span></p></section>';

    var details = '<section class="panel" aria-labelledby="details-title"><h2 class="panel__title" id="details-title">' + icon('layout') + 'Детали</h2>' +
      '<div class="panel__body"><table class="kv"><caption class="sr-only">Параметры сервиса ' + esc(s.id) + '</caption><tbody>' +
      kvRow('Тип', typeBadge(s.type, true)) +
      kvRow('Группа', esc(group ? group.title : '—')) +
      kvRow('Путь (корень)', pathValue(s.rootPath, s.rootUrl, 'Копировать URL корня')) +
      (s.mcp ? kvRow('Путь MCP', pathValue(s.mcpPath, s.mcpUrl, 'Копировать MCP URL')) : '') +
      kvRow('Транспорт', esc(s.mcp ? s.transport : 'HTTP (веб-страница)')) +
      kvRow('Авторизация', esc(s.auth)) +
      kvRow('Машина', '<a href="' + href('machine', { machine: m }) + '"><code>' + esc(machineLabel(m)) + '</code></a> <span class="muted">· ' + esc(addressOf(m)) + '</span>') +
      kvRow('Владелец', esc(s.owner)) +
      kvRow('Также на', othersHtml) +
      '</tbody></table></div></section>';

    view.innerHTML = breadcrumbs([
        { label: 'MCP Kit', href: href('home') },
        { label: m.id, href: href('machine', { machine: m }), mono: true },
        { label: s.id, mono: true }
      ]) +
      pageHead({
        icon: (TYPES[s.type] || TYPES.mcp).icon, title: s.id, lead: s.desc,
        badges: typeBadge(s.type, true).replace('class="badge"', 'class="badge badge--accent badge--lg"') +
          '<span class="badge badge--mono badge--lg">' + esc(machineLabel(m)) + '</span>' + (s.mcp ? statusSlot(m.id + '/' + s.id) : '')
      }) +
      '<div class="service-layout">' + connect + details + '</div>' +
      '<p class="u-mt-28"><a class="back-link" href="' + href('machine', { machine: m }) + '">' + icon('arrow-left') +
      'Назад к <code>' + esc(machineLabel(m)) + '</code></a></p>';

    initTabs(view);
  }

  /* ---- Nested service (/host/opencode/ и подстраницы) ------------------ */

  function initNested(ctx) {
    var view = $('[data-view]');
    var found = lookup(view, ctx);
    if (!found) return;
    var m = found.m, s = found.s;

    if (!s.children) {
      if (CONFIG.linkMode === 'query') { window.location.replace(href('service', { service: s })); return; }
      s.children = [];
    }

    var child = ctx.child ? s.children.filter(function (c) { return c.id === ctx.child; })[0] : null;
    if (ctx.child && !child) {
      return missingView(view, 'Страница не найдена', 'У сервиса <code>' + esc(s.id) + '</code> нет подстраницы «' + esc(ctx.child) + '».');
    }

    var machineCrumb = { label: machineLabel(m), href: href('machine', { machine: m }), mono: true };
    var back = '<p class="u-mt-28"><a class="back-link" href="' + (child ? href('service', { service: s }) : href('machine', { machine: m })) + '">' +
      icon('arrow-left') + 'Назад к <code>' + esc(child ? s.id : m.id) + '</code></a></p>';

    if (child) {
      document.title = child.title + ' · ' + s.id + ' · MCP Kit';
      var path = childPath(s, child);
      var siblings = s.children.filter(function (c) { return c.id !== child.id; });
      view.innerHTML = breadcrumbs([
          { label: 'MCP Kit', href: href('home') }, machineCrumb,
          { label: s.id, href: href('service', { service: s }), mono: true }, { label: child.title }
        ]) +
        pageHead({
          icon: child.icon, title: child.title, lead: child.desc,
          badges: '<span class="badge badge--accent badge--lg">' + icon('layout') + 'Подстраница</span><span class="badge badge--mono badge--lg">' + esc(s.id) + '</span>'
        }) +
        '<div class="service-layout"><section class="panel" aria-labelledby="addr-title"><h2 class="panel__title" id="addr-title">' + icon('external') + 'Адрес страницы</h2>' +
        '<p class="panel__hint">Страница веб-интерфейса, а не MCP endpoint.</p>' +
        '<span class="field-label">URL</span>' + copyField(siteOrigin(m) + path, 'Копировать URL страницы') +
        (siblings.length ? '<h3 class="panel__title u-mt-28">Другие страницы ' + esc(s.id) + '</h3><div class="panel__body"><div class="grid">' +
          siblings.map(function (c) { return childCard(s, c); }).join('') + '</div></div>' : '') + '</section>' +
        '<section class="panel" aria-labelledby="details-title"><h2 class="panel__title" id="details-title">' + icon('layout') + 'Детали</h2><div class="panel__body">' +
        '<table class="kv"><caption class="sr-only">Параметры страницы</caption><tbody>' +
        kvRow('Путь', pathValue(path, siteOrigin(m) + path, 'Копировать URL')) +
        kvRow('Родитель', '<a href="' + href('service', { service: s }) + '"><code>' + esc(s.id) + '</code></a>') +
        kvRow('Авторизация', esc(s.auth)) +
        kvRow('Машина', '<a href="' + href('machine', { machine: m }) + '"><code>' + esc(machineLabel(m)) + '</code></a> <span class="muted">· ' + esc(addressOf(m)) + '</span>') +
        '</tbody></table></div></section></div>' + back;
      return;
    }

    document.title = s.id + ' · ' + machineLabel(m) + ' · MCP Kit';
    var n = s.children.length;
    view.innerHTML = breadcrumbs([{ label: 'MCP Kit', href: href('home') }, machineCrumb, { label: s.id, mono: true }]) +
      pageHead({
        icon: (TYPES[s.type] || TYPES.mcp).icon, title: s.id, lead: s.desc,
        badges: typeBadge(s.type, true).replace('class="badge"', 'class="badge badge--accent badge--lg"') +
          '<span class="badge badge--mono badge--lg">' + esc(machineLabel(m)) + '</span>'
      }) +
      '<section class="section u-mt-36" aria-labelledby="children-title"><div class="section__head"><h2 class="section__title" id="children-title">Подстраницы</h2>' +
      '<span class="section__hint">' + n + ' ' + plural(n, ['страница', 'страницы', 'страниц']) + '</span></div>' +
      '<div class="grid grid--links">' + s.children.map(function (c) { return childCard(s, c); }).join('') + '</div></section>' +
      '<div class="service-layout"><section class="panel" aria-labelledby="details-title"><h2 class="panel__title" id="details-title">' + icon('layout') + 'Детали</h2><div class="panel__body">' +
      '<table class="kv"><caption class="sr-only">Параметры сервиса ' + esc(s.id) + '</caption><tbody>' +
      kvRow('Путь (корень)', pathValue(s.rootPath, s.rootUrl, 'Копировать URL корня')) +
      kvRow('Транспорт', 'HTTP (веб-интерфейс)') +
      kvRow('MCP endpoint', '<span class="muted">не предусмотрен</span>') +
      kvRow('Авторизация', esc(s.auth)) +
      kvRow('Машина', '<a href="' + href('machine', { machine: m }) + '"><code>' + esc(machineLabel(m)) + '</code></a> <span class="muted">· ' + esc(addressOf(m)) + '</span>') +
      kvRow('Владелец', esc(s.owner)) +
      '</tbody></table></div></section></div>' + back;
  }

  function childCard(s, c) {
    return '<article class="card card--interactive link-card link-card--top"><span class="tile">' + icon(c.icon) + '</span>' +
      '<div class="link-card__body"><h3 class="link-card__title"><a class="stretched" href="' + href('service', { service: s, child: c }) + '">' + esc(c.title) + '</a></h3>' +
      '<p class="link-card__desc">' + esc(c.desc) + '</p><p class="link-card__path">' + esc(childPath(s, c)) + '</p></div>' +
      '<span class="link-card__arrow">' + icon('arrow-right') + '</span></article>';
  }

  /* ---- Status ---------------------------------------------------------- */

  function formatAgo(minutes) {
    try {
      return new Intl.RelativeTimeFormat('ru', { numeric: 'auto', style: 'short' }).format(-minutes, 'minute');
    } catch (e) { return minutes + ' мин назад'; }
  }

  function initStatus() {
    var view = $('[data-view]');
    var rows = ALL_SERVICES.map(function (s) {
      return { s: s, status: statusOf(s), error: null, httpStatus: null, latencyMs: null, checked: null };
    });
    var statusFilter = 'all';
    var machineFilter = 'all';
    var live = { checkedAt: null, error: null, busy: false };

    var statsBox = $('[data-stats]', view);
    var chipBox = $('[data-status-chips]', view);
    var machineSelect = $('[data-machine-filter]', view);
    var input = $('[data-filter-input]', view);
    var body = $('[data-status-body]', view);
    var tableCard = $('[data-table-card]', view);
    var empty = $('[data-empty]', view);
    var meta = $('[data-result-meta]', view);
    var liveNote = $('[data-live-note]', view);
    var refreshBtn = $('[data-refresh]', view);

    machineSelect.innerHTML = '<option value="all">Все машины</option>' + MACHINES.map(function (m) {
      return '<option value="' + esc(m.id) + '">' + esc(machineLabel(m)) + '</option>';
    }).join('');

    function totals() {
      var t = { up: 0, down: 0, unknown: 0 };
      rows.forEach(function (r) { t[r.status] = (t[r.status] || 0) + 1; });
      return t;
    }

    function renderStats() {
      var t = totals();
      statsBox.innerHTML = [
        ['', rows.length, 'Всего сервисов'],
        ['up', t.up, 'Работают'],
        ['down', t.down, 'Недоступны'],
        ['unknown', t.unknown, 'Не проверены']
      ].map(function (item) {
        return '<div class="stat-tile' + (item[0] ? ' stat-tile--' + item[0] : '') + '"><div class="stat-tile__value">' + item[1] +
          '</div><div class="stat-tile__label"><span class="stat-tile__dot" aria-hidden="true"></span>' + item[2] + '</div></div>';
      }).join('');
    }

    function renderChips() {
      var t = totals();
      chipBox.innerHTML = [['all', 'Все', rows.length], ['up', 'Работают', t.up], ['down', 'Недоступны', t.down], ['unknown', 'Не проверены', t.unknown]]
        .map(function (c) {
          return '<button type="button" class="chip" data-status-chip="' + c[0] + '" aria-pressed="' + (c[0] === statusFilter) + '">' + c[1] +
            '<span class="chip__count">' + c[2] + '</span></button>';
        }).join('');
      $$('[data-status-chip]', chipBox).forEach(function (chip) {
        chip.addEventListener('click', function () {
          statusFilter = chip.getAttribute('data-status-chip');
          renderChips();
          render();
        });
      });
    }

    function renderLive() {
      if (!liveNote) return;
      if (live.error) {
        liveNote.innerHTML = '<strong>live-check:</strong> ошибка <code>' + esc(live.error) + '</code>';
        return;
      }
      var when = live.checkedAt ? new Date(live.checkedAt).toLocaleTimeString('ru-RU') : '—';
      liveNote.innerHTML = '<strong>live-check:</strong> обновлено ' + esc(when) + ' · опрос каждые 15 с';
    }

    function render() {
      var tokens = tokenize(input.value);
      var list = rows.filter(function (r) {
        return (statusFilter === 'all' || r.status === statusFilter) &&
          (machineFilter === 'all' || r.s.machine.id === machineFilter) &&
          tokens.every(function (t) { return r.s.search.indexOf(t) !== -1; });
      });
      tableCard.hidden = !list.length;
      empty.hidden = list.length !== 0;
      meta.textContent = 'Показано ' + list.length + ' из ' + rows.length;
      body.innerHTML = list.map(function (r) {
        var s = r.s;
        var t = TYPES[s.type] || TYPES.mcp;
        var time = r.checked
          ? '<time datetime="' + new Date(r.checked).toISOString() + '" title="' + esc(new Date(r.checked).toLocaleString('ru-RU')) + '">' +
            esc(formatAgo(Math.max(0, Math.round((Date.now() - r.checked) / 60000)))) + '</time>'
          : '<span title="Проверка ещё не выполнялась">—</span>';
        var error = r.error
          ? '<code class="cell-path">' + esc(r.error) + '</code>'
          : (r.httpStatus
            ? '<span class="muted">HTTP ' + r.httpStatus + (r.latencyMs != null ? ' · ' + r.latencyMs + ' ms' : '') + '</span>'
            : '<span class="muted">—</span>');
        return '<tr><td><div class="cell-service"><span class="tile tile--sm">' + icon(t.icon) + '</span><div>' +
          '<div class="cell-service__name"><a href="' + href('service', { service: s }) + '">' + esc(s.id) + '</a></div>' +
          '<div class="cell-service__sub">' + esc(machineLabel(s.machine)) + '</div></div></div></td>' +
          '<td class="col-hide-sm"><span class="badge badge--mono">' + esc(machineLabel(s.machine)) + '</span></td>' +
          '<td class="col-hide-sm"><code class="cell-path">' + esc(s.mcpPath || s.rootPath) + '</code></td>' +
          '<td>' + statusBadge(r.status) + '</td>' +
          '<td class="cell-time">' + error + '</td>' +
          '<td class="cell-time">' + time + '</td></tr>';
      }).join('');
    }

    function applyStatus(payload) {
      var byId = {};
      (payload.services || []).forEach(function (svc) { byId[svc.id] = svc; });
      rows.forEach(function (r) {
        var svc = byId[r.s.machine.id + '/' + r.s.id];
        if (!svc) {
          r.status = 'unknown'; r.error = null; r.httpStatus = null; r.latencyMs = null; r.checked = null;
          return;
        }
        r.status = svc.state === 'up' ? 'up' : (svc.state === 'down' ? 'down' : 'unknown');
        r.error = svc.error || null;
        r.httpStatus = typeof svc.httpStatus === 'number' ? svc.httpStatus : null;
        r.latencyMs = typeof svc.latencyMs === 'number' ? svc.latencyMs : null;
        r.checked = svc.checkedAt ? Date.parse(svc.checkedAt) : null;
      });
      live.checkedAt = payload.checkedAt ? Date.parse(payload.checkedAt) : Date.now();
      live.error = null;
      renderStats();
      renderChips();
      renderLive();
      render();
    }

    function checkLive(force) {
      if (!BOOTSTRAP) { live.error = 'демо-режим: live-check доступен только с бэкендом'; renderLive(); return; }
      if (live.busy) return;
      live.busy = true;
      if (refreshBtn) refreshBtn.setAttribute('aria-busy', 'true');
      fetch(ROOT + 'portal/api/status' + (force ? '?refresh=1' : ''), { headers: { accept: 'application/json' } })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then(applyStatus)
        .catch(function (err) { live.error = (err && err.message) || String(err); renderLive(); })
        .then(function () { live.busy = false; if (refreshBtn) refreshBtn.removeAttribute('aria-busy'); });
    }

    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (input.value) { input.value = ''; render(); } else input.blur(); }
    });
    $('[data-filter-form]', view).addEventListener('submit', function (e) { e.preventDefault(); });
    machineSelect.addEventListener('change', function () { machineFilter = machineSelect.value; render(); });
    $('[data-filter-reset]', view).addEventListener('click', function () {
      input.value = ''; machineSelect.value = 'all'; machineFilter = 'all'; statusFilter = 'all';
      renderChips();
      render();
    });
    if (refreshBtn) refreshBtn.addEventListener('click', function () { checkLive(true); });

    renderStats();
    renderChips();
    renderLive();
    render();
    checkLive(false);
    setInterval(function () { if (!document.hidden) checkLive(false); }, 15000);
  }

  /* ---- Auth error ------------------------------------------------------ */

  function initAuthError() {
    var code = new URLSearchParams(window.location.search).get('code');
    if (!AUTH_ERRORS[code]) code = '403';
    var e = AUTH_ERRORS[code];
    var set = function (sel, text) { var el = $(sel); if (el) el.textContent = text; };
    set('[data-ae-badge]', e.badge);
    set('[data-ae-title]', e.title);
    set('[data-ae-text]', e.text);
    set('[data-ae-reason]', e.reason);
    document.title = e.title + ' · MCP Kit';
    $$('[data-ae-code]').forEach(function (a) {
      a.setAttribute('aria-current', String(a.getAttribute('data-ae-code') === code));
    });
  }

  /* ======================================================================
     12. BOOT
     ====================================================================== */

  var PAGES = {
    home: initHome,
    machine: initMachine,
    service: initService,
    nested: initNested,
    status: initStatus,
    'auth-error': initAuthError
  };

  function bindGlobalHandlers() {
    document.addEventListener('click', function (e) {
      var copy = e.target.closest('[data-copy], [data-copy-target]');
      if (copy) { e.preventDefault(); handleCopy(copy); return; }

      var theme = e.target.closest('[data-theme-value]');
      if (theme) { setTheme(theme.getAttribute('data-theme-value')); return; }

      var action = e.target.closest('[data-action]');
      if (action) {
        var name = action.getAttribute('data-action');
        if (name === 'reload') window.location.reload();
        if (name === 'back') {
          e.preventDefault();
          if (window.history.length > 1) window.history.back();
          else window.location.href = href('home');
        }
      }
    });

    // «/» — фокус на поле поиска/фильтра
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      var field = $('[data-search-input], [data-filter-input]');
      if (field) { e.preventDefault(); field.focus(); field.select(); }
    });

    // Демо-формы никуда не отправляются
    document.addEventListener('submit', function (e) {
      if (e.target.closest('[data-demo-form]')) {
        e.preventDefault();
        toast('Демо-форма: данные никуда не отправляются');
      }
    });
  }

  function boot() {
    var page = document.body.getAttribute('data-page') || '';
    var ctx = context();

    // Сервис с подстраницами рендерится тем же шаблоном nested.
    if (page === 'service') {
      var ctxMachine = findMachine(ctx.machine);
      var ctxService = ctxMachine && findService(ctxMachine, ctx.service);
      if (ctxService && ctxService.children && ctxService.children.length) page = 'nested';
    }

    ensureToastRegion();
    renderChrome(ctx, page);
    if (PAGES[page]) PAGES[page](ctx);
    if (page === 'home' || page === 'machine' || page === 'service' || page === 'nested') decorateStatuses();

    $$('[data-now]').forEach(function (el) {
      var d = new Date();
      el.textContent = d.toLocaleString('ru-RU');
      el.setAttribute('datetime', d.toISOString());
    });

    hydrateIcons(document);
    renderThemeSwitch();
    bindGlobalHandlers();
  }

  ready(boot);
})();





