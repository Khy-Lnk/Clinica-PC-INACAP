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
export const entregable=(e:Equipo)=>e.estado==='notificado'&&e.finalizada===true
export function conflicto(d:DatosClinica,e:Equipo,id:string){
  const rut=(p:string)=>limpiarRut(d.propietarios.find(x=>x.id===p)?.rut||'').replace(/^0+/,'')
  const titular=rut(e.propietarioId)
  return activas(d,id).some(x=>x.propietarioId===e.propietarioId||!!titular&&titular===rut(x.propietarioId))
}
export function baja(d:DatosClinica,id:string){
  if(activas(d,id).length) throw Error('Hay atenciones activas.')
  return d.equipos.some(e=>e.tecnicoId===id)
    ? d.estudiantes.map(a=>a.id===id?{...a,activo:false}:a)
    : d.estudiantes.filter(a=>a.id!==id)
}
export function preparar(filas:string[][],actuales:Estudiante[]){
  const usados=new Set(actuales.map(a=>a.id.toLowerCase()))
  if(!filas.length) throw Error('Faltan estudiantes.')
  return filas.map((fila,i)=>{
    const [id,nombre]=fila.map(v=>v.trim().normalize())
    if(fila.length!==2||!/^[a-z0-9][a-z0-9_.-]{1,39}$/i.test(id)||/^(prof|recep)-01$/i.test(id)||!/^\p{L}[\p{L}\p{M} .'-]{1,79}$/u.test(nombre))
      throw Error('Revisa ID y nombre del estudiante '+(i+1))
    if(usados.has(id.toLowerCase())) throw Error('ID duplicado: '+id)
    usados.add(id.toLowerCase())
    return {id,nombre,activo:true,clave:'Demo-'+crypto.randomUUID().slice(0,12)}
  })
}
export function csv(texto:string,actuales:Estudiante[]){
  const [cabecera,...lineas]=texto.trim().split(/\r?\n/)
  const sep=cabecera.includes(';')?';':','
  const separar=(s:string)=>s.split(sep).map(v=>v.trim().replace(/^"([^"]*)"$/,'$1'))
  if(separar(cabecera).join('|').toLowerCase()!=='id|nombre') throw Error('Usa la cabecera id;nombre.')
  return preparar(lineas.filter(s=>s.trim()).map(separar),actuales)
}
