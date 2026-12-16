import type { DatosClinica, Equipo } from './types.ts'
import { filtrarEquipos, nombreServicios } from './clinica.ts'
import { fechaLegible } from './data.ts'

export function filtrarAtenciones(datos:DatosClinica,busqueda:string,estado:string,alumno:string,servicio:string){
  return filtrarEquipos(datos,busqueda,estado,true,false).filter(e=>
    (!alumno || (alumno===':sin' ? !e.tecnicoId : e.tecnicoId===alumno)) &&
    (!servicio || e.serviciosSolicitados.some(s=>s===servicio)))
}

export function fechaEntrega(e:Equipo){
  return e.entregadoEn || e.historial.slice().reverse().find(h=>/entrega confirmada|entregad[oa] (?:a|al) |entrega (?:del equipo|al propietario)/i.test(h.descripcion))?.fecha
}
export const fechaFicha=(fecha?:string)=>fecha&&Number.isFinite(Date.parse(fecha))?fechaLegible(fecha):'Sin fecha'
export const responsable=(datos:DatosClinica,e:Equipo)=>datos.estudiantes.find(a=>a.id===e.tecnicoId)?.nombre||e.tecnicoId||'Sin asignar'

export function fichaEntregada(datos:DatosClinica,e:Equipo){
  const p=datos.propietarios.find(p=>p.id===e.propietarioId)
  const aviso=e.correoSimulado
  const encuesta=e.encuestaRespondida
  return [
    'INACAP · Clínica del PC · Ficha de atención '+e.id,
    'Registro: '+fechaFicha(e.creadoEn),'Entrega: '+fechaFicha(fechaEntrega(e)),
    'Cliente: '+(p?.nombre||'—')+' · '+(p?.rut||'—'),
    'Estudiante: '+responsable(datos,e),
    'Equipo: '+e.marca+' '+e.modelo+' · Serie: '+(e.serie||'—'),
    'Mantenimientos solicitados: '+nombreServicios(e.serviciosSolicitados),
    'Problema informado: '+(e.detalle||'—'),
    'Relato inicial: '+(e.relatoCliente||'—'),
    'Observaciones iniciales: '+(e.iniciales||'—'),
    '', 'Checklist básico y especialidades: '+(nombreServicios(e.serviciosTecnicos)||'Sin especialidades'),
    ...e.respuestas.map(r=>r.tarea+' · '+({si:'Sí',no:'No',no_aplica:'No aplica','':'Pendiente'}[r.resultado])+(r.observacion?' · '+r.observacion:'')),
    'Observaciones finales: '+(e.observaciones||'—'),
    '', 'Comunicaciones y encuesta',
    ...(aviso?['Aviso preparado en simulación, sin envío automático · '+fechaFicha(aviso.fecha),aviso.destinatario,aviso.asunto,aviso.mensaje,aviso.encuestaUrl]:[]),
    encuesta?fechaFicha(encuesta.fecha)+' · '+encuesta.calificacion+'/5 · '+encuesta.comentario:'Sin respuesta de encuesta',
    '', 'Historial de acciones',
    ...e.historial.map(h=>fechaFicha(h.fecha)+' · '+h.actor+' · '+h.descripcion)
  ].join('\n')
}
