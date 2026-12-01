'use strict';
// BORRA la base DB_NAME (FarmaControlBD por defecto) y la recrea desde cero con los datos de demostración (solo desarrollo).
// Uso: npm run db:reset -- --confirmar      (cierre antes el backend para liberar conexiones)
const path = require('node:path');
const { conectar, config, lotesSql } = require('./db-lib');
if (!process.argv.includes('--confirmar')) { console.error(`Esta acción ELIMINA la base de datos ${config.db.database}. Repita con: npm run db:reset -- --confirmar`); process.exit(2); }
(async () => {
  const dir = path.join(__dirname, '..', 'database'); const { pool } = await conectar('master'); let n = 0;
  for (const f of ['FarmaControl_Reset.sql', 'FarmaControl_Database.sql']) {
    for (const b of lotesSql(path.join(dir, f))) {
      try { await pool.request().batch(b); n++; } catch (e) { console.error(`Error en ${f}: ${e.message}`); await pool.close(); process.exit(1); }
    }
  }
  await pool.close(); console.log(`Base ${config.db.database} recreada desde cero (${n} lotes ejecutados). Ejecute "npm run db:check".`);
})().catch((e) => { console.error('db:reset falló:', e.message); process.exit(1); });
