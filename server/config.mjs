import fs from 'node:fs';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const MACHINE_PATH = /^[a-z0-9][a-z0-9/-]*$/;
const BASE_PATH = /^(\/[a-z0-9][a-z0-9-]*)*$/;

const DEFAULTS = Object.freeze({
  host: '127.0.0.1',
  port: 8130,
  probeTimeoutMs: 4000,
  cacheTtlMs: 15000,
  basePath: '',
});

const MACHINE_TEXT_FIELDS = ['title', 'platform', 'desc', 'icon'];
const SERVICE_TEXT_FIELDS = ['type', 'group', 'desc', 'title'];
const SERVICE_URL_FIELDS = ['url'];

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message) {
  throw new TypeError(message);
}

/**
 * Read and validate a portal config file.
 * @param {string} file absolute or relative path to server.config.json
 */
export function loadConfig(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read config ${file}: ${error.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Config ${file} is not valid JSON: ${error.message}`);
  }
  return normalizeConfig(parsed);
}

/**
 * Validate a config object and fill defaults.
 * Throws TypeError with a field-specific message on invalid input.
 */
export function normalizeConfig(input) {
  if (!isPlainObject(input)) fail('config must be a JSON object');

  const config = { ...DEFAULTS, ...input };

  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    fail('config.port must be an integer between 1 and 65535');
  }
  if (typeof config.host !== 'string' || config.host.trim() === '') {
    fail('config.host must be a non-empty string');
  }
  if (!Number.isInteger(config.probeTimeoutMs) || config.probeTimeoutMs < 100) {
    fail('config.probeTimeoutMs must be an integer of at least 100');
  }
  if (!Number.isInteger(config.cacheTtlMs) || config.cacheTtlMs < 0) {
    fail('config.cacheTtlMs must be a non-negative integer');
  }
  if (typeof config.basePath !== 'string' || !BASE_PATH.test(config.basePath)) {
    fail('config.basePath must be "" or a prefix like "/portal"');
  }

  if (!Array.isArray(config.machines) || config.machines.length === 0) {
    fail('config.machines must be a non-empty array');
  }

  const machineIds = new Set();
  config.machines = config.machines.map((machine, machineIndex) => {
    const where = `config.machines[${machineIndex}]`;
    if (!isPlainObject(machine)) fail(`${where} must be an object`);

    const id = machine.id;
    if (typeof id !== 'string' || !SLUG.test(id)) fail(`${where}.id must be a lowercase slug`);
    if (machineIds.has(id)) fail(`duplicate machine id: ${id}`);
    machineIds.add(id);

    const address = machine.address;
    if (typeof address !== 'string' || address.trim() === '') fail(`${where}.address must be a non-empty string`);
    if (address.includes('://') || /[/\s]/.test(address)) fail(`${where}.address must be host[:port] without scheme or path`);
    try {
      new URL(`http://${address}/`);
    } catch {
      fail(`${where}.address is not a valid host[:port]`);
    }

    const rawPath = machine.path === undefined ? id : machine.path;
    if (typeof rawPath !== 'string') fail(`${where}.path must be a string`);
    const machinePath = rawPath.replace(/^\/+|\/+$/g, '');
    if (machinePath !== '' && !MACHINE_PATH.test(machinePath)) {
      fail(`${where}.path must be lowercase letters, digits, dashes and slashes`);
    }

    if (!Array.isArray(machine.services) || machine.services.length === 0) {
      fail(`${where}.services must be a non-empty array`);
    }
    const serviceIds = new Set();
    const services = machine.services.map((service, serviceIndex) => {
      const serviceWhere = `${where}.services[${serviceIndex}]`;
      const entry = typeof service === 'string' ? { id: service } : service;
      if (!isPlainObject(entry)) fail(`${serviceWhere} must be a string or an object`);
      if (typeof entry.id !== 'string' || !SLUG.test(entry.id)) fail(`${serviceWhere}.id must be a lowercase slug`);
      if (serviceIds.has(entry.id)) fail(`duplicate service id ${entry.id} on machine ${id}`);
      serviceIds.add(entry.id);

      const normalized = { id: entry.id, mcp: entry.mcp !== false };
      for (const field of SERVICE_TEXT_FIELDS) {
        if (entry[field] === undefined) continue;
        if (typeof entry[field] !== 'string' || entry[field] === '') fail(`${serviceWhere}.${field} must be a non-empty string`);
        normalized[field] = entry[field];
      }
      for (const field of SERVICE_URL_FIELDS) {
        if (entry[field] === undefined) continue;
        if (typeof entry[field] !== 'string' || !/^(https?:\/\/|\/)[^\s]*$/.test(entry[field])) {
          fail(`${serviceWhere}.${field} must be an http(s) URL or a root-relative path`);
        }
        normalized[field] = entry[field];
      }
      return normalized;
    });

    const normalizedMachine = { id, address, path: machinePath, services };
    for (const field of MACHINE_TEXT_FIELDS) {
      if (machine[field] === undefined) continue;
      if (typeof machine[field] !== 'string' || machine[field] === '') fail(`${where}.${field} must be a non-empty string`);
      normalizedMachine[field] = machine[field];
    }
    return normalizedMachine;
  });

  return config;
}
