'use strict';
// Consulta GET /api/health de FarmaControl en esta computadora, por IPv4 (127.0.0.1) y por IPv6 (::1).
// Lo usan iniciar-farmacontrol.bat y scripts/detener-local.js. No lee .env ni muestra credenciales.
// Uso: node scripts/salud-local.js <puerto> [segundos-de-espera] [--registro archivo.log]
//   --registro: deja de esperar en cuanto el registro del servidor muestra que no pudo arrancar.
// Codigo de salida: 0 = FarmaControl responde y su base de datos esta conectada;
//                   1 = nada responde en ese puerto (o el servidor no pudo arrancar);
//                   2 = el puerto lo usa otro programa (responde, pero no como FarmaControl).
const http = require('node:http');
const fs = require('node:fs');

// Campos propios de la respuesta de FarmaControl en /api/health (authController.estadoServicio).
const esFarmaControl = (status, d) =>
  status === 200 && !!d && d.status === 'ok' && typeof d.driver === 'string' && 'zona_horaria' in d;

function consultar(host, puerto) {
  return new Promise((resolve) => {
    const req = http.get({ host, port: puerto, path: '/api/health', timeout: 4000 }, (res) => {
      let cuerpo = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { cuerpo += c; });
      res.on('end', () => {
        let j = null;
        try { j = JSON.parse(cuerpo); } catch { /* no es JSON: no es FarmaControl */ }
        const d = j && (j.data || j);
        resolve(esFarmaControl(res.statusCode, d) ? { estado: 'farmacontrol', d } : { estado: 'otro', http: res.statusCode });
      });
    });
    req.on('timeout', () => req.destroy(new Error('sin respuesta')));
    req.on('error', () => resolve({ estado: 'nada' }));
  });
}

async function revisar(puerto, hosts = ['127.0.0.1', '::1']) {
  const r = await Promise.all(hosts.map((h) => consultar(h, puerto)));
  const fc = r.find((x) => x.estado === 'farmacontrol');
  if (fc) return { codigo: 0, d: fc.d };
  const otro = r.find((x) => x.estado === 'otro');
  if (otro) return { codigo: 2, http: otro.http };
  return { codigo: 1 };
}

// ¿El registro del servidor indica que el proceso terminó con error? (server.js escribe el motivo y sale)
function fallaEnRegistro(archivo) {
  if (!archivo) return false;
  let t = '';
  try { t = fs.readFileSync(archivo, 'utf8'); } catch { return false; }
  return /^(No se pudo conectar|Configuraci[oó]n|Error|Falta )/m.test(t) || /EADDRINUSE|Cannot find module/.test(t);
}

module.exports = { consultar, revisar, esFarmaControl };

if (require.main === module) {
  const args = process.argv.slice(2); const pos = []; let registro = null;
  for (let i = 0; i < args.length; i++) { if (args[i] === '--registro') registro = args[++i]; else pos.push(args[i]); }
  const puerto = Number(pos[0] || 3000);
  const limite = Date.now() + Number(pos[1] || 0) * 1000;
  (async function bucle() {
    const r = await revisar(puerto);
    const fallo = r.codigo !== 0 && fallaEnRegistro(registro);
    if (r.codigo !== 0 && !fallo && Date.now() < limite) { setTimeout(bucle, 1000); return; }
    if (r.codigo === 0) console.log(`  Servidor: OK - base de datos: ${r.d.driver} - hora de Peru: ${r.d.hora_peru || '-'}`);
    else if (fallo) console.log('  El servidor no pudo arrancar (vea el registro).');
    else if (r.codigo === 2) console.log(`  El puerto ${puerto} lo usa otro programa (HTTP ${r.http}); no es FarmaControl.`);
    else console.log(`  Nada responde en http://localhost:${puerto}.`);
    process.exit(fallo ? 1 : r.codigo);
  })();
}
