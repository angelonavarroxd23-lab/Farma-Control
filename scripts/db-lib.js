'use strict';
// Utilidades compartidas por db:check, db:setup y db:reset (usan la misma configuración que la API).
const fs = require('node:fs');
const { config } = require('../config/config');
const { MssqlStore } = require('../models/mssql');

async function conectar(database) {
  const c = { ...config.db, database: database || config.db.database };
  const win = c.auth === 'windows';
  const sql = win ? require('mssql/msnodesqlv8') : require('mssql');
  try {
    const pool = await new sql.ConnectionPool({ ...MssqlStore.poolConfig(c), pool: { max: 1, min: 1 }, requestTimeout: 120000 }).connect();
    return { sql, pool };
  } catch (e) {
    throw new Error(`No se pudo conectar a SQL Server (${c.server}, base ${c.database}, auth ${c.auth}): ${await MssqlStore.motivoConexion(e, c)}.`);
  }
}

// Lee un script .sql y lo separa en lotes por "GO". Si DB_NAME no es FarmaControlBD (por ejemplo, la base de
// pruebas FarmaControlBD_Pruebas), el nombre de la base se sustituye en el script para crear y usar esa base.
function lotesSql(file) {
  const nombre = config.db.database;
  if (!/^[A-Za-z][A-Za-z0-9_]{0,99}$/.test(nombre)) throw new Error(`DB_NAME no válido: "${nombre}" (use letras, números y _).`);
  let texto = fs.readFileSync(file, 'utf8');
  if (nombre !== 'FarmaControlBD') texto = texto.replace(/\bFarmaControlBD\b/g, nombre);
  return texto.split(/^\s*GO\s*(?:--.*)?$/im).map((b) => b.trim()).filter(Boolean);
}

module.exports = { conectar, config, lotesSql };
