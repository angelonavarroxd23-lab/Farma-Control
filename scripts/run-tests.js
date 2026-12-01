'use strict';
// Lanzador multiplataforma: node scripts/run-tests.js [memory|mssql] [--base-de-pruebas]
// Las suites se ejecutan EN SERIE: comparten la misma base de datos y varias pruebas comparan contadores globales.
// --base-de-pruebas (solo mssql): crea o actualiza una base aparte (DB_NAME_PRUEBAS, o <DB_NAME>_Pruebas) y ejecuta
// las pruebas allí, para no agregar datos de prueba a la base de trabajo.
const fs = require('node:fs'); const path = require('node:path'); const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
const driver = args.find((a) => !a.startsWith('--')) || process.env.DB_DRIVER || 'memory';
const aislada = args.includes('--base-de-pruebas');
const dir = path.join(__dirname, '..', 'tests');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js')).sort().map((f) => path.join(dir, f));
const env = { ...process.env, DB_DRIVER: driver };

if (aislada) {
  if (driver !== 'mssql') { console.error('--base-de-pruebas solo se usa con el controlador mssql.'); process.exit(2); }
  const { config } = require('../config/config'); // lee .env
  const trabajo = config.db.database;
  const pruebas = process.env.DB_NAME_PRUEBAS || `${trabajo}_Pruebas`;
  if (pruebas.toLowerCase() === trabajo.toLowerCase()) { console.error(`La base de pruebas no puede ser la base de trabajo (${trabajo}).`); process.exit(2); }
  env.DB_NAME = pruebas;
  console.log(`Preparando la base de pruebas ${pruebas} (la base de trabajo ${trabajo} no se modifica).`);
  const setup = spawnSync(process.execPath, [path.join(__dirname, 'db-setup.js')], { stdio: 'inherit', env });
  if (setup.status !== 0) process.exit(setup.status ?? 1);
}

console.log(`Ejecutando ${files.length} suites con el controlador: ${driver}${aislada ? ` (base ${env.DB_NAME})` : ''}`);
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=spec', ...files], { stdio: 'inherit', env });
process.exit(r.status ?? 1);
