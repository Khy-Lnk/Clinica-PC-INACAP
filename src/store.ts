import { iniciales } from './auth-demo.ts';
import { asegurarBasico } from './clinica.ts';
import { NOMBRE_ESTADO, NOMBRE_SERVICIO } from './data.ts';
import type { DatosClinica, UsuarioSesion, Servicio, Equipo } from './types';
// Misma clave de datos de la V4: se conservan registros anteriores en el mismo origen del navegador.
export const DATA_KEY = 'clinica-pc-demo-v2';
const SESSION_KEY = 'clinica-pc-sesion-demo-v5';
export const PLANTILLAS_BASE: Record<Servicio, string[]> = {
  formateo: ['Comprobar encendido y estado inicial', 'Verificar autorización del propietario y respaldo', 'Preparar instalación del sistema operativo', 'Instalar controladores y actualizaciones', 'Comprobar encendido y funciones al finalizar'],
  logica: ['Comprobar encendido y estado inicial', 'Evaluar software y almacenamiento', 'Revisar programas y errores del sistema', 'Aplicar mantención lógica autorizada', 'Verificar funcionamiento posterior'],
  fisica: ['Comprobar estado externo y funcionamiento inicial', 'Inspeccionar carcasa, puertos y conexiones', 'Verificar autorización para abrir el equipo', 'Realizar limpieza autorizada', 'Comprobar ventilación y funcionamiento posterior']
};
function migrarEquipo(e: Equipo): Equipo {
  const solicitado = Array.isArray(e.serviciosSolicitados) && e.serviciosSolicitados.length ? e.serviciosSolicitados : [e.servicio || 'logica'];
  const tecnico = Array.isArray(e.serviciosTecnicos) ? e.serviciosTecnicos : e.checklist?.length ? [e.servicio || 'logica'] : [];
  const respuestas = Array.isArray(e.respuestas) ? e.respuestas : (e.checklist || []).map((tarea, i) => ({ id: `${e.servicio || 'logica'}-${i}`, servicio: e.servicio || 'logica', tarea, resultado: e.completadas?.includes(i) ? 'si' as const : '' as const, observacion: '' }));
  return { ...e,finalizada:e.finalizada??(e.estado==="entregado"),iniciales:e.iniciales??"",serviciosSolicitados:solicitado,serviciosTecnicos:tecnico,respuestas:e.estado==='en_mantenimiento'?asegurarBasico(respuestas):respuestas,relatoCliente:e.relatoCliente || '',historial:Array.isArray(e.historial)?e.historial:[],observaciones:e.observaciones||'',completadas:e.completadas||[],checklist:e.checklist||[] };
}
function registros(valor: unknown): boolean {
  return Array.isArray(valor) && valor.every(x => x && typeof x === 'object' && !Array.isArray(x));
}

function identificados(filas: {id:string}[]) {
  return registros(filas) && filas.every(x => typeof x.id === 'string' && x.id.trim())
    && new Set(filas.map(x => x.id)).size === filas.length;
}

function equipoValido(e: Equipo) {
  return Object.hasOwn(NOMBRE_ESTADO,e.estado)
    && [e.serviciosSolicitados,e.serviciosTecnicos].every(a => a === undefined ||
      (Array.isArray(a) && a.every(s => typeof s === 'string' && Object.hasOwn(NOMBRE_SERVICIO,s))))
    && (e.checklist === undefined || (Array.isArray(e.checklist) && e.checklist.every(t => typeof t === 'string')))
    && (e.completadas === undefined || (Array.isArray(e.completadas) && e.completadas.every(Number.isInteger)))
    && (e.historial === undefined || registros(e.historial))
    && (e.respuestas === undefined || (registros(e.respuestas) && e.respuestas.every(r => typeof r.tarea === 'string')))
    && [e.marca,e.modelo,e.serie,e.detalle,e.relatoCliente,e.observaciones].every(v => v === undefined || typeof v === 'string');
}

export function interpretarDatos(raw: string): DatosClinica {
  const d = JSON.parse(raw) as DatosClinica;
  if (!d || !identificados(d.propietarios) || !identificados(d.equipos)
    || d.propietarios.some(p => typeof p.nombre !== 'string' || typeof p.rut !== 'string')
    || !d.equipos.every(equipoValido)
    || (d.estudiantes !== undefined && (!identificados(d.estudiantes)
      || d.estudiantes.some(a => typeof a.nombre !== 'string' || typeof a.clave !== 'string' || typeof a.activo !== 'boolean')))
    || (d.plantillas !== undefined && (!d.plantillas || typeof d.plantillas !== 'object' || Array.isArray(d.plantillas)
      || Object.values(d.plantillas).some(a => !Array.isArray(a) || a.some(t => typeof t !== 'string'))))) {
    throw new Error('Estructura de datos inválida');
  }
  return { estudiantes:d.estudiantes ?? structuredClone(iniciales),
    propietarios:d.propietarios.map(x=>({...x,origenRegistro:x.origenRegistro||'publico'})),
    equipos:d.equipos.map(migrarEquipo), plantillas:{...structuredClone(PLANTILLAS_BASE),...d.plantillas} };
}

export function cargarDatos() {
  let original: string | null;
  try { original = localStorage.getItem(DATA_KEY); }
  catch { return {error:'acceso' as const}; }
  try {
    const datos = interpretarDatos(original === null ? '{"propietarios":[],"equipos":[]}' : original);
    return {datos,original};
  } catch { return {error:'contenido' as const,original}; }
}

export function leerDatos(): DatosClinica {
  const carga = cargarDatos();
  if (!carga.datos) throw new Error('No se pudieron leer los datos locales.');
  return carga.datos;
}

export function guardarDatos(d: DatosClinica, esperado?: string | null): boolean {
  try {
    const actual = localStorage.getItem(DATA_KEY);
    if (esperado !== undefined && actual !== esperado) return false;
    const texto = JSON.stringify(d);
    const nuevo = interpretarDatos(texto);
    if (actual !== null) {
      const anterior = interpretarDatos(actual);
      // Anular una orden cambia su estado, nunca elimina la orden ni su titular.
      for (const lista of ['propietarios','equipos'] as const) {
        const ids = new Set(nuevo[lista].map(x => x.id));
        if (anterior[lista].some(x => !ids.has(x.id))) return false;
      }
    }
    localStorage.setItem(DATA_KEY,texto);
    return true;
  } catch { return false; }
}

export function restaurarDatos(original: string, copia: string): boolean {
  try {
    if (localStorage.getItem(DATA_KEY) !== original) return false;
    try { interpretarDatos(original); return false; } catch { /* Solo recuperar contenido ilegible. */ }
    const datos = interpretarDatos(copia);
    if (!datos.propietarios.length && !datos.equipos.length) return false;
    const respaldo = DATA_KEY + '-original-' + crypto.randomUUID();
    if (localStorage.getItem(respaldo) !== null) return false;
    localStorage.setItem(respaldo,original);
    if (localStorage.getItem(respaldo) !== original || localStorage.getItem(DATA_KEY) !== original) return false;
    localStorage.setItem(DATA_KEY,copia);
    return true;
  } catch { return false; }
}
export function leerSesion(): UsuarioSesion | null {
  try { const s:unknown=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null'); if(!s||typeof s!=='object')return null;
    const u=s as Partial<UsuarioSesion>; if(!['profesor','recepcionista','alumno'].includes(u.rol||'') || !u.id || !u.nombre) return null;
    if(u.rol==="alumno"&&!leerDatos().estudiantes.some(a=>a.id===u.id&&a.activo))return null;
    return {id:u.id,nombre:u.nombre,rol:u.rol!}; } catch{return null;}
}
export function guardarSesion(s: UsuarioSesion | null) { if(s)sessionStorage.setItem(SESSION_KEY,JSON.stringify(s));else sessionStorage.removeItem(SESSION_KEY); }
export function generarCodigo(): string {const b=new Uint8Array(6);crypto.getRandomValues(b);return 'OT-'+Array.from(b).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();}
