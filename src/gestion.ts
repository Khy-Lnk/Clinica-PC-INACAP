import type { DatosClinica, Equipo, Estudiante } from './types.ts'
import { limpiarRut } from './rut.ts'
import { evento } from './clinica.ts'
import type { UsuarioSesion } from './types.ts'

export function finalizarTecnica(e:Equipo,u:UsuarioSesion){
  if(u.rol!=='alumno'||u.id!==e.tecnicoId||e.estado!=='notificado'||e.finalizada||e.observaciones.trim().length<15)return e
  return evento(e,u.nombre,'Atención técnica finalizada',e.estado,{finalizada:true})
}

export function errorCorreo(valor:string){
  const correo=valor.trim()
  if(!correo)return 'Ingresa el correo electrónico del propietario.'
  const [local,dominio,...extra]=correo.split('@')
  const etiquetas=dominio?.split('.')??[]
  if(correo.length>120||extra.length||!local||local.length>64||
    !/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+$/i.test(local)||local.startsWith('.')||local.endsWith('.')||local.includes('..')||
    etiquetas.length<2||etiquetas.some(v=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(v)))
    return 'Ingresa un correo electrónico válido, por ejemplo nombre@ejemplo.cl.'
  return ''
}

export function comprobanteRegistro(correo:string,equipos:Equipo[],interno:boolean){
  return {
    destinatario:interno?null:correo.trim(),
    ordenes:equipos.map(({id,marca,modelo})=>({id,marca,modelo}))
  }
}

export const activas=(d:DatosClinica,id:string)=>d.equipos.filter(e=>e.tecnicoId===id&&!['entregado','anulado'].includes(e.estado))
export function estudiantesPorCarga(d:DatosClinica){
  return d.estudiantes.filter(a=>a.activo)
    .map(a=>({...a,carga:activas(d,a.id).length}))
    .sort((a,b)=>a.carga-b.carga || a.nombre.localeCompare(b.nombre,'es'))
}
function informeCerradoPorAsignado(e:Equipo,u:UsuarioSesion){
  return u.rol==='alumno' && u.id===e.tecnicoId && e.estado==='notificado' &&
    e.finalizada===true && e.observaciones.trim().length>=15
}

export function puedeConfirmarPrueba(e:Equipo,u:UsuarioSesion){
  return informeCerradoPorAsignado(e,u) && !e.pruebaConjuntaEn
}

export function confirmarPrueba(e:Equipo,u:UsuarioSesion){
  if(!puedeConfirmarPrueba(e,u))return e
  return evento(e,u.nombre,'Prueba conjunta con el propietario confirmada',e.estado,{pruebaConjuntaEn:new Date().toISOString()})
}

export function entregable(e:Equipo,u:UsuarioSesion){
  return informeCerradoPorAsignado(e,u) && !!e.pruebaConjuntaEn
}

export function registrarEntrega(e:Equipo,u:UsuarioSesion){
  if(!entregable(e,u))return e
  return evento(e,u.nombre,'Entrega física al propietario confirmada','entregado',{entregadoEn:new Date().toISOString()})
}
export function conflicto(d:DatosClinica,e:Equipo,id:string){
  const rut=(p:string)=>limpiarRut(d.propietarios.find(x=>x.id===p)?.rut||'').replace(/^0+/,'')
  const titular=rut(e.propietarioId)
  return activas(d,id).some(x=>x.propietarioId===e.propietarioId||!!titular&&titular===rut(x.propietarioId))
}
export function baja(d:DatosClinica,id:string){
  if(activas(d,id).length) throw Error('Hay atenciones activas.')
  return d.equipos.some(e=>e.tecnicoId===id)
    ? d.estudiantes.map(a=>a.id===id?{...a,activo:false,eliminado:true,clave:''}:a)
    : d.estudiantes.filter(a=>a.id!==id)
}
export function cambiarActivo(d:DatosClinica,id:string,activo:boolean){
  if(!activo&&activas(d,id).length) throw Error('Hay atenciones activas.')
  return d.estudiantes.map(a=>a.id===id&&!a.eliminado?{...a,activo}:a)
}
export function nombreEstudiante(valor:string){
  const nombre=valor.trim().normalize()
  if(!/^\p{L}[\p{L}\p{M} .'-]{1,79}$/u.test(nombre)) throw Error('Revisa el nombre del estudiante.')
  return nombre
}
export const nuevaClave=()=> 'Demo-'+crypto.randomUUID().slice(0,12)
function correosOcupados(lista:Estudiante[]){
  return new Set(lista.filter(a=>!a.eliminado&&a.correo).map(a=>a.correo!.trim().toLowerCase()))
}
function validarCorreoEstudiante(valor:string,usados:Set<string>,id:string){
  const correo=valor.trim()
  if(errorCorreo(correo))throw Error('Ingresa un correo electrónico válido para '+id+'.')
  if(usados.has(correo.toLowerCase()))throw Error('Correo electrónico duplicado: '+correo)
  return correo
}
export function editarEstudiante(lista:Estudiante[],id:string,nombre:string,valor:string){
  const correo=validarCorreoEstudiante(valor,correosOcupados(lista.filter(a=>a.id!==id)),id)
  return lista.map(a=>a.id===id?{...a,nombre:nombreEstudiante(nombre),correo}:a)
}
export function admiteCorreo(a:Estudiante){
  return a.activo&&!a.eliminado&&!!a.clave&&!errorCorreo(a.correo||'')
}
export function correoAcceso(a:Estudiante,plataforma:string){
  if(!admiteCorreo(a))throw Error('Revisa el estado y el correo del estudiante.')
  const acceso=new URL('?acceso=1',plataforma).href
  const destino=a.correo!.trim()
  const asunto='Acceso a Clínica del PC · INACAP'
  const mensaje=[
    'Hola, '+a.nombre+',','',
    'Estos son tus datos de acceso al prototipo de Clínica del PC de INACAP.',
    'Usuario: '+a.id,'Credencial temporal: '+a.clave,'Acceso: '+acceso,'',
    'Esta credencial es personal. No la compartas.',
    'Equipo docente'
  ].join('\r\n')
  const enlace='mailto:'+encodeURIComponent(destino).replace('%40','@')+
    '?subject='+encodeURIComponent(asunto)+'&body='+encodeURIComponent(mensaje)
  return {destino,asunto,mensaje,enlace}
}
export function preparar(filas:string[][],actuales:Estudiante[]){
  const usados=new Set(actuales.map(a=>a.id.toLowerCase()))
  const correos=correosOcupados(actuales)
  if(!filas.length) throw Error('Faltan estudiantes.')
  return filas.map((fila,i)=>{
    const [id,nombre,valor='']=fila.map(v=>v.trim().normalize())
    if(fila.length>3||!id||!nombre||!/^[a-z0-9][a-z0-9_.-]{1,39}$/i.test(id)||/^(prof|recep)-01$/i.test(id))
      throw Error('Revisa ID y nombre del estudiante '+(i+1))
    if(usados.has(id.toLowerCase())) throw Error('ID duplicado: '+id)
    usados.add(id.toLowerCase())
    const correo=validarCorreoEstudiante(valor,correos,id)
    correos.add(correo.toLowerCase())
    return {id,nombre:nombreEstudiante(nombre),correo,activo:true,clave:nuevaClave()}
  })
}
export function csv(texto:string,actuales:Estudiante[]){
  const [cabecera,...lineas]=texto.trim().split(/\r?\n/)
  const sep=cabecera.includes(';')?';':','
  const separar=(s:string)=>s.split(sep).map(v=>v.trim().replace(/^"([^"]*)"$/,'$1'))
  return importarFilas([separar(cabecera),...lineas.filter(s=>s.trim()).map(separar)],actuales)
}
export function importarFilas(filas:unknown[][],actuales:Estudiante[]){
  const [cabecera,...datos]=filas.map(f=>f.map(v=>String(v??'').trim())).filter(f=>f.some(Boolean))
  const columnas=cabecera?.join('|').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'')
  if(!['id|nombre|correo electronico','id|nombre|correo'].includes(columnas))
    throw Error('Usa los encabezados ID, Nombre y Correo electrónico.')
  return preparar(datos,actuales)
}
