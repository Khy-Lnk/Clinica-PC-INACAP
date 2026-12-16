import { useState } from 'react'
import type { DatosClinica, Estudiante } from './types'
import { activas, baja, csv, preparar } from './gestion'

export function Estudiantes({datos,guardar}:{datos:DatosClinica;guardar:(d:DatosClinica)=>boolean}){
  const [previa,setPrevia]=useState<Estudiante[]>([])
  const [error,setError]=useState('')
  const [leyendo,setLeyendo]=useState(false)
  const lista=datos.estudiantes
  function confirmar(nuevos:Estudiante[]){
    if(!guardar({...datos,estudiantes:[...nuevos,...lista]}))return false
    setPrevia([])
    setError('')
    return true
  }
  return <section className="panel panel-tab">
    <h2>Estudiantes</h2>
    <p>Solo datos ficticios. Usa un ID único de 2 a 40 caracteres con letras sin tilde, números, punto, guion o guion bajo.</p>
    <form className="caja-accion" onSubmit={e=>{
      e.preventDefault()
      const campos=new FormData(e.currentTarget)
      try{
        if(confirmar(preparar([[String(campos.get('id')),String(campos.get('nombre'))]],lista)))e.currentTarget.reset()
      }catch(err){setError(String(err))}
    }}>
      <div className="dos-columnas">
        <label className="campo">ID<input required name="id" placeholder="al-100"/></label>
        <label className="campo">Nombre<input required name="nombre" placeholder="Andrea Demo"/></label>
      </div>
      <button disabled={leyendo} className="boton boton-rojo">Agregar estudiante</button>
    </form>
    <div className="caja-accion">
      <h3>Importar CSV de Excel</h3>
      <a download="estudiantes.csv" href="data:text/csv;charset=utf-8,%EF%BB%BFid%3Bnombre%0D%0Aal-100%3BAndrea%20Demo%0D%0A">Descargar plantilla CSV</a>
      <label className="campo">Archivo CSV en UTF-8<input type="file" accept=".csv" disabled={leyendo} onChange={async e=>{
        const archivo=e.target.files?.[0]
        e.target.value=''
        setPrevia([])
        setError('')
        if(!archivo)return
        setLeyendo(true)
        try{setPrevia(csv(await archivo.text(),lista))}
        catch(err){setError(String(err))}
        finally{setLeyendo(false)}
      }}/></label>
      {!!previa.length&&<>
        <h3>Vista previa ({previa.length})</h3>
        {previa.map(a=><p key={a.id}>{a.id} · {a.nombre}</p>)}
        <button className="boton boton-rojo" onClick={()=>confirmar(previa)}>Confirmar importación</button>
        <button className="boton boton-outline" onClick={()=>setPrevia([])}>Cancelar</button>
      </>}
    </div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="tabla-wrapper"><table className="tabla">
      <thead><tr><th>Nombre</th><th>ID</th><th>Clave ficticia</th><th>Activas</th><th>Acción</th></tr></thead>
      <tbody>{lista.map(a=>{
        const cantidad=activas(datos,a.id).length
        const accion=datos.equipos.some(e=>e.tecnicoId===a.id)?'Desactivar':'Eliminar'
        return <tr key={a.id}><td>{a.nombre}</td><td>{a.id}</td><td>{a.activo?a.clave:'Inactivo'}</td><td>{cantidad}</td>
          <td>{a.activo&&(cantidad?'Tiene atenciones activas':<button className="boton boton-outline boton-small" onClick={()=>{
            if(window.confirm('¿'+accion+' a '+a.nombre+'?'))guardar({...datos,estudiantes:baja(datos,a.id)})
          }}>{accion}</button>)}</td></tr>
      })}</tbody>
    </table></div>
  </section>
}
