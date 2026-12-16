import { useState } from 'react'
import type { DatosClinica, Equipo } from './types'
import { SERVICIOS, nombreServicios } from './clinica'
import { NOMBRE_SERVICIO } from './data'
import { fechaEntrega, fechaFicha, fichaEntregada, filtrarAtenciones, responsable } from './historial'

type FiltrosProps={
  datos:DatosClinica
  alumno:string
  servicio:string
  cambiar:(alumno:string,servicio:string)=>void
  historial?:boolean
}
export function FiltrosAtencion({datos,alumno,servicio,cambiar,historial}:FiltrosProps){
  const estudiantes=datos.estudiantes.filter(a=>a.activo||datos.equipos.some(e=>e.tecnicoId===a.id))
  return <>
    <select aria-label="Estudiante asignado" value={alumno} onChange={e=>cambiar(e.target.value,servicio)}>
      <option value="">Todos los estudiantes</option>
      {!historial&&<option value=":sin">Sin asignar</option>}
      {estudiantes.sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')).map(a=>
        <option key={a.id} value={a.id}>{a.nombre} · {a.id}</option>)}
    </select>
    <select aria-label="Mantenimiento solicitado" value={servicio} onChange={e=>cambiar(alumno,e.target.value)}>
      <option value="">Todos los mantenimientos</option>
      {SERVICIOS.map(s=><option key={s} value={s}>{NOMBRE_SERVICIO[s]}</option>)}
    </select>
  </>
}

function descargar(datos:DatosClinica,e:Equipo){
  const archivo=new Blob(['\uFEFF',fichaEntregada(datos,e)],{type:'text/plain;charset=utf-8'})
  const enlace=document.createElement('a')
  enlace.href=URL.createObjectURL(archivo)
  enlace.download='Ficha-'+e.id+'.txt'
  enlace.click()
  setTimeout(()=>URL.revokeObjectURL(enlace.href),1000)
}

export function HistorialAtenciones({datos}:{datos:DatosClinica}){
  const [consulta,setConsulta]=useState('')
  const [alumno,setAlumno]=useState('')
  const [servicio,setServicio]=useState('')
  const [id,setId]=useState('')
  const lista=filtrarAtenciones(datos,consulta,'cerrados',alumno,servicio)
    .filter(e=>e.estado==='entregado')
    .sort((a,b)=>(fechaEntrega(b)||'').localeCompare(fechaEntrega(a)||''))
  const ficha=lista.find(e=>e.id===id)
  return <section className="panel panel-tab historial-atenciones">
    <div className="filtros filtros-atencion">
      <input type="search" aria-label="Buscar atención entregada" placeholder="Nombre, RUT, marca o modelo" value={consulta} onChange={e=>{setConsulta(e.target.value);setId('')}}/>
      <FiltrosAtencion historial datos={datos} alumno={alumno} servicio={servicio} cambiar={(a,s)=>{setAlumno(a);setServicio(s);setId('')}}/>
    </div>
    <div className="filtros-resumen">
      <span role="status">Equipos entregados · {lista.length}</span>
      <button className="limpiar-filtros" onClick={()=>{setConsulta('');setAlumno('');setServicio('');setId('')}}>Limpiar filtros ×</button>
    </div>
    {ficha&&<section className="detalle">
      <div className="fila-entre wrap">
        <button className="enlace-accion" onClick={()=>descargar(datos,ficha)}>Descargar ficha</button>
        <button className="enlace-accion" onClick={()=>setId('')}>Cerrar ficha ×</button>
      </div>
      <pre>{fichaEntregada(datos,ficha)}</pre>
    </section>}
    <div className="tabla-wrapper"><table className="tabla">
      <thead><tr><th>Cliente</th><th>Equipo</th><th>Estudiante</th><th>Mantenimientos solicitados</th><th>Registro</th><th>Entrega</th><th>Acciones</th></tr></thead>
      <tbody>{lista.map(e=>{
        const p=datos.propietarios.find(p=>p.id===e.propietarioId)
        return <tr key={e.id}>
          <td>{p?.nombre||'—'}<small className="tabla-secundaria">{p?.rut}</small></td>
          <td>{e.marca} {e.modelo}</td><td>{responsable(datos,e)}</td>
          <td>{nombreServicios(e.serviciosSolicitados)}</td>
          <td>{fechaFicha(e.creadoEn)}</td><td>{fechaFicha(fechaEntrega(e))}</td>
          <td><div className="acciones-tabla">
            <button className="enlace-accion" onClick={()=>{setId(e.id);requestAnimationFrame(()=>document.querySelector('.historial-atenciones .detalle')?.scrollIntoView({block:'start'}))}}>Ver ficha</button>
            <button className="enlace-accion" onClick={()=>descargar(datos,e)}>Descargar ficha</button>
          </div></td>
        </tr>
      })}</tbody>
    </table>{!lista.length&&<div className="sin-registros">Sin entregas para estos filtros.</div>}</div>
  </section>
}
