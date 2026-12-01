'use strict';
// Crea el archivo .env a partir de .env.example con un JWT_SECRET aleatorio. No necesita permisos de administrador.
// - Nunca sobrescribe un .env existente.
// - No pide ni guarda contraseñas: con DB_AUTH=sql, DB_USER y DB_PASSWORD se escriben a mano en .env.
// - En Windows, con DB_AUTH=windows, detecta el controlador ODBC de SQL Server instalado (18, 17, 13 o el clásico).
// Uso: node scripts/crear-env.js [--auth windows|sql] [--servidor NOMBRE] [--puerto-db N] [--base NOMBRE]
//                                [--puerto-web N] [--odbc "ODBC Driver 17 for SQL Server"]
// Ejemplos:  node scripts/crear-env.js --auth windows --servidor "(localdb)\MSSQLLocalDB"
//            node scripts/crear-env.js --auth sql --servidor 10.0.0.5 --puerto-db 1433
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const raiz = path.join(__dirname, '..');
const destino = path.join(raiz, '.env');
const ejemplo = path.join(raiz, '.env.example');

const args = process.argv.slice(2); const op = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) op[args[i].slice(2)] = args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[++i] : '';

function odbcInstalado() {
  if (process.platform !== 'win32') return null;
  let salida = '';
  try { salida = execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\ODBC\\ODBCINST.INI\\ODBC Drivers'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
  const preferidos = ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'ODBC Driver 13 for SQL Server', 'SQL Server Native Client 11.0', 'SQL Server'];
  // Cada línea: "    <nombre del controlador>    REG_SZ    Installed"
  const nombres = salida.split(/\r?\n/).map((l) => l.trim().split(/\s{2,}|\t/)[0]).filter(Boolean);
  return preferidos.find((d) => nombres.includes(d)) || null;
}

function main() {
  if (!fs.existsSync(ejemplo)) { console.error('No se encontró .env.example en la carpeta del proyecto.'); return 1; }
  const auth = (op.auth || '').toLowerCase();
  if (auth && !['windows', 'sql'].includes(auth)) { console.error('--auth debe ser "windows" o "sql".'); return 2; }
  if (op['puerto-web'] && !/^\d{2,5}$/.test(op['puerto-web'])) { console.error('--puerto-web debe ser un número de puerto.'); return 2; }
  if (op['puerto-db'] && !/^\d{2,5}$/.test(op['puerto-db'])) { console.error('--puerto-db debe ser un número de puerto (o no lo indique).'); return 2; }
  if (op.base && !/^[A-Za-z][A-Za-z0-9_]{0,99}$/.test(op.base)) { console.error('--base: use letras, números y _.'); return 2; }

  if (fs.existsSync(destino)) { console.log('Ya existe .env: no se modifica. Edítelo directamente si necesita cambiar algún dato.'); return 0; }

  const valores = { JWT_SECRET: crypto.randomBytes(48).toString('base64') };
  if (op['puerto-web']) valores.PORT = op['puerto-web'];
  if (op.servidor) valores.DB_SERVER = op.servidor;
  if (op.base) valores.DB_NAME = op.base;
  if (auth) valores.DB_AUTH = auth;
  if (auth === 'windows') {
    valores.DB_PORT = op['puerto-db'] || ''; // sin puerto: memoria compartida o canalización (no requiere TCP/IP)
    valores.DB_USER = ''; valores.DB_PASSWORD = '';
    const odbc = op.odbc || odbcInstalado();
    if (odbc) valores.DB_ODBC_DRIVER = odbc;
    if (odbc === 'SQL Server') valores.DB_ENCRYPT = 'false'; // el controlador clásico de Windows no admite el cifrado moderno
    // LocalDB no admite conexiones cifradas («Encryption not supported on SQL Server», comprobado en la CI con LocalDB 17.0).
    // Solo acepta conexiones de la misma computadora, por lo que sin cifrado no se expone nada a la red.
    if (/^\(localdb\)/i.test(op.servidor || '')) valores.DB_ENCRYPT = 'false';
  } else if (op['puerto-db']) valores.DB_PORT = op['puerto-db'];
  if (op.odbc && auth !== 'windows') valores.DB_ODBC_DRIVER = op.odbc;

  const usadas = new Set();
  let texto = fs.readFileSync(ejemplo, 'utf8').split(/\r?\n/).map((l) => {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=/);
    if (m && m[1] in valores) { usadas.add(m[1]); return `${m[1]}=${valores[m[1]]}`; }
    return l;
  }).join('\n');
  for (const [k, v] of Object.entries(valores)) if (!usadas.has(k)) texto += `\n${k}=${v}`;
  fs.writeFileSync(destino, texto.replace(/\n*$/, '\n'), { encoding: 'utf8', flag: 'wx' });

  console.log('Se creó .env (no se sube a GitHub: está en .gitignore).');
  console.log(`  DB_AUTH=${valores.DB_AUTH || '(el de .env.example)'}  DB_SERVER=${valores.DB_SERVER || '(el de .env.example)'}  DB_NAME=${valores.DB_NAME || 'FarmaControlBD'}` +
    (valores.DB_ODBC_DRIVER ? `  DB_ODBC_DRIVER=${valores.DB_ODBC_DRIVER}` : '') + (valores.DB_ENCRYPT ? `  DB_ENCRYPT=${valores.DB_ENCRYPT}` : ''));
  console.log('  JWT_SECRET: generado al azar (no se muestra).');
  if ((valores.DB_AUTH || 'sql') === 'sql') console.log('  Falta escribir en .env DB_USER y DB_PASSWORD de su usuario de SQL Server.');
  if (auth === 'windows' && !valores.DB_ODBC_DRIVER && process.platform === 'win32')
    console.log('  Aviso: no se encontró un controlador ODBC de SQL Server; la autenticación de Windows lo necesita (vea INSTALACION_LOCAL.md).');
  return 0;
}

process.exit(main());
