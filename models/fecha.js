'use strict';
// Hora oficial del negocio: Perú (America/Lima, UTC−5, sin horario de verano).
// Todas las fechas y horas que genera la aplicación (operaciones, «hoy» para vencimientos y reportes) se calculan
// en esta zona, sin depender de la zona horaria del servidor (un contenedor o Codespaces suele estar en UTC).
// En SQL Server la misma regla la aplica dbo.fn_AhoraPeru() (versión 2.3).
const ZONA_HORARIA = 'America/Lima';
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

function partes(d = new Date()) {
  const o = {}; for (const p of FMT.formatToParts(d)) o[p.type] = p.value;
  if (o.hour === '24') o.hour = '00';
  return o;
}
/** Fecha de Perú en formato AAAA-MM-DD. */
const fechaPeru = (d = new Date()) => { const p = partes(d); return `${p.year}-${p.month}-${p.day}`; };
/** Fecha y hora de Perú en formato AAAA-MM-DD HH:MM:SS (el mismo que guarda la base). */
const ahoraPeru = (d = new Date()) => { const p = partes(d); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`; };

module.exports = { ZONA_HORARIA, fechaPeru, ahoraPeru };
