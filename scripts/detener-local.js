'use strict';
// Detiene el servidor de FarmaControl de esta computadora (Windows). Lo usa detener-farmacontrol.bat.
// Solo detiene un proceso si cumple las dos condiciones: es node.exe y, en la direccion donde escucha,
// responde como FarmaControl en /api/health. Nunca toca SQL Server ni otros programas que usen el mismo puerto.
// No necesita permisos de administrador (el servidor lo inicio el mismo usuario).
// Uso: node scripts/detener-local.js [--simular]   (--simular: solo informa que se detendria)
const { execFileSync } = require('node:child_process');
const { config } = require('../config/config');
const { consultar, revisar } = require('./salud-local');

const puerto = config.port;
const simular = process.argv.includes('--simular');

// Procesos que escuchan en el puerto. Primero con PowerShell (Get-NetTCPConnection); si PowerShell no esta
// disponible o esta restringido, con netstat (una conexion en escucha tiene la direccion remota con puerto 0).
function escuchando(p) {
  try {
    const ps = `Get-NetTCPConnection -State Listen -LocalPort ${Number(p)} -ErrorAction SilentlyContinue | Select-Object LocalAddress,OwningProcess | ConvertTo-Json -Compress; exit 0`;
    const salida = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (!salida) return [];
    const datos = JSON.parse(salida);
    return (Array.isArray(datos) ? datos : [datos]).map((x) => ({ direccion: String(x.LocalAddress), pid: Number(x.OwningProcess) }));
  } catch {
    const salida = execFileSync('netstat.exe', ['-ano'], { encoding: 'utf8' });
    const lista = [];
    for (const linea of salida.split(/\r?\n/)) {
      const c = linea.trim().split(/\s+/);
      if (c[0] !== 'TCP' || c.length < 5) continue;
      const local = c[1]; const remota = c[2]; const pid = Number(c[c.length - 1]);
      const i = local.lastIndexOf(':');
      if (Number(local.slice(i + 1)) === Number(p) && /:0$/.test(remota) && pid > 0)
        lista.push({ direccion: local.slice(0, i).replace(/^\[|\]$/g, ''), pid });
    }
    return lista;
  }
}

function nombreProceso(pid) {
  const s = execFileSync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).trim();
  const m = s.match(/^"([^"]+)"/);
  return m ? m[1] : 'desconocido';
}

// Direccion a la que se pregunta segun la direccion de escucha (:: y 0.0.0.0 escuchan en todas).
const hostDe = (dir) => (dir === '::' ? '::1' : dir === '0.0.0.0' ? '127.0.0.1' : dir);

async function main() {
  if (process.platform !== 'win32') throw new Error('Este script es para Windows; en otros sistemas detenga el servidor con Ctrl+C.');
  console.log(`\n FarmaControl - detener (puerto ${puerto})${simular ? ' [simulacion]' : ''}`);
  console.log(' ----------------------------------------');
  const porPid = new Map();
  for (const l of escuchando(puerto)) porPid.set(l.pid, [...new Set([...(porPid.get(l.pid) || []), l.direccion])]);
  let detenidos = 0; let errores = 0;
  for (const [pid, dirs] of porPid) {
    const nombre = nombreProceso(pid);
    let esFc = false;
    if (/^node(\.exe)?$/i.test(nombre)) {
      for (const d of dirs) if ((await consultar(hostDe(d), puerto)).estado === 'farmacontrol') { esFc = true; break; }
    }
    if (!esFc) { console.log(` Aviso: el puerto ${puerto} [${dirs.join(', ')}] lo usa ${nombre} (PID ${pid}); no es FarmaControl y no se detiene.`); continue; }
    if (simular) { console.log(` Se detendria: ${nombre} (PID ${pid}) en [${dirs.join(', ')}].`); detenidos++; continue; }
    try { process.kill(pid); detenidos++; console.log(` Servidor detenido: ${nombre} (PID ${pid}).`); }
    catch (e) { errores++; console.log(` [ERROR] No se pudo detener ${nombre} (PID ${pid}): ${e.message}`); }
  }
  if (!detenidos && !errores) console.log(` FarmaControl no estaba en ejecucion en el puerto ${puerto}.`);
  if (simular) return 0;
  await new Promise((r) => setTimeout(r, 1000));
  if ((await revisar(puerto)).codigo === 0) {
    console.log(` [ERROR] FarmaControl sigue respondiendo en el puerto ${puerto}. Cierre la ventana "FarmaControl - servidor".`);
    return 1;
  }
  console.log(` Comprobado: FarmaControl ya no responde en http://localhost:${puerto}.`);
  return errores ? 1 : 0;
}

main().then((c) => process.exit(c)).catch((e) => { console.error(` [ERROR] ${e.message}`); process.exit(1); });
