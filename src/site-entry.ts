/**
 * Vite-обвязка для превью.
 *
 * Сайт — обычная статика (HTML + CSS + ванильный JS), общие файлы лежат в public/.
 * Этот модуль только подтягивает их в index.html, чтобы dist/index.html собирался
 * как автономный файл (стили и скрипт встраиваются). Остальные страницы
 * подключают public/styles.css и public/app.js обычными <link> и <script>.
 */
import "../public/styles.css";
import "../public/app.js";
