import { useEffect, useId, useRef, useState } from 'react'
import type { DatosClinica, Estudiante } from './types'
import { activas, admiteCorreo, baja, cambiarActivo, correoAcceso, csv, editarEstudiante, importarFilas, nuevaClave, preparar } from './gestion'

type Panel='agregar'|'importar'|'editar'|'credenciales'|'correos'|null
const normalizar=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()

function RevisionAccesos({alumnos,cerrar}:{alumnos:Estudiante[];cerrar:()=>void}){
  const ventana=useRef<HTMLDialogElement>(null)
  const [indice,setIndice]=useState(0)
  const [mostrar,setMostrar]=useState(false)
  const alumno=alumnos[indice]
  const correo=correoAcceso(alumno,window.location.href)
  useEffect(()=>{
    const dialogo=ventana.current!
    dialogo.showModal()
    return ()=>dialogo.close()
  },[])
  return <dialog ref={ventana} className="revision-accesos" aria-labelledby="titulo-accesos" onCancel={cerrar}>
    <div className="fila-entre wrap">
      <h3 id="titulo-accesos">Revisar accesos</h3>
      <button className="enlace-accion" onClick={cerrar}>Cerrar ×</button>
    </div>
    {alumnos.length>1&&<label className="campo">Borrador {indice+1} de {alumnos.length}
      <select value={indice} onChange={e=>{setMostrar(false);setIndice(Number(e.target.value))}}>
        {alumnos.map((a,i)=><option key={a.id} value={i}>{a.nombre} · {a.id}</option>)}
      </select>
    </label>}
    <div aria-live="polite">
      <p>Para <strong>{alumno.nombre}</strong> · {correo.destino}</p>
      <p>{correo.asunto}</p>
      <pre>{mostrar?correo.mensaje:correo.mensaje.replace('Credencial temporal: '+alumno.clave,'Credencial temporal: ••••••••')}</pre>
    </div>
    <button className="enlace-accion" onClick={()=>setMostrar(!mostrar)}>{mostrar?'Ocultar':'Mostrar'} credencial</button>
    <p>Usa solo datos de prueba. Las cuentas funcionan en el navegador donde se registraron. Cada mensaje se envía por separado desde tu gestor de correo.</p>
    <button className="boton boton-rojo" onClick={()=>{window.location.href=correo.enlace}}>Abrir gestor de correo</button>
  </dialog>
}

function MenuEstudiante({alumno,bloqueado,leyendo,credenciales,activar,eliminar}:{
  alumno:Estudiante;bloqueado:boolean;leyendo:boolean
  credenciales:()=>void;activar:()=>void;eliminar:()=>void
}){
  const id=useId()
  const menu=useRef<HTMLDivElement>(null)
  const boton=useRef<HTMLButtonElement>(null)
  function ejecutar(accion:()=>void){
    menu.current?.hidePopover()
    accion()
  }
  function accionBaja(texto:string,accion:()=>void){
    const ayuda=id+texto
    return <div className="accion-baja">
      <button aria-disabled={bloqueado} aria-describedby={bloqueado?ayuda:undefined}
        onClick={e=>{if(bloqueado)e.currentTarget.focus();else ejecutar(accion)}}>{texto}</button>
      {bloqueado&&<small id={ayuda} role="tooltip">Baja bloqueada por atenciones activas.</small>}
    </div>
  }
  return <>
    <button ref={boton} className="icono-estudiante" disabled={leyendo} popoverTarget={id}
      aria-label={'Más acciones de '+alumno.nombre} title="Más acciones">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">{[5,12,19].map(y=><circle key={y} cx="12" cy={y} r="2"/>)}</svg>
    </button>
    <div ref={menu} id={id} popover="auto" className="menu-estudiante" role="group" aria-label={'Acciones de '+alumno.nombre}
      onToggle={e=>{
        const panel=e.currentTarget
        if(!panel.matches(':popover-open'))return
        const r=boton.current!.getBoundingClientRect()
        panel.style.left=Math.max(8,Math.min(innerWidth-8,r.right)-panel.offsetWidth)+'px'
        panel.style.top=Math.max(8,Math.min(innerHeight-panel.offsetHeight-56,r.bottom+6))+'px'
        panel.querySelector('button')?.focus()
      }}>
      <button onClick={()=>ejecutar(credenciales)}>Credenciales</button>
      {accionBaja(alumno.activo?'Desactivar':'Activar',activar)}
      {accionBaja('Eliminar',eliminar)}
    </div>
  </>
}

export function Estudiantes({datos,guardar}:{datos:DatosClinica;guardar:(d:DatosClinica)=>boolean}){
  const [panel,setPanel]=useState<Panel>(null)
  const [id,setId]=useState('')
  const [busqueda,setBusqueda]=useState('')
  const [previa,setPrevia]=useState<Estudiante[]>([])
  const [error,setError]=useState('')
  const [leyendo,setLeyendo]=useState(false)
  const [visible,setVisible]=useState(false)
  const [seleccion,setSeleccion]=useState<string[]>([])
  const lista=datos.estudiantes
  const seleccionado=lista.find(a=>a.id===id)
  const resultados=lista.filter(a=>!a.eliminado&&normalizar([a.nombre,a.id,a.correo].join(' ')).includes(normalizar(busqueda.trim())))
  const disponibles=resultados.filter(admiteCorreo)
  const todosMarcados=disponibles.length>0&&disponibles.every(a=>seleccion.includes(a.id))
  const destinatarios=lista.filter(a=>seleccion.includes(a.id)&&admiteCorreo(a))

  function marcar(alumnos:Estudiante[],marcado:boolean){
    const ids=alumnos.map(a=>a.id)
    setSeleccion(prev=>marcado?[...new Set([...prev,...ids])]:prev.filter(v=>!ids.includes(v)))
  }

  function abrir(modo:Panel,alumno=''){
    setPanel(modo);setId(alumno);setError('');setPrevia([]);setVisible(false)
    if(modo&&modo!=='correos')requestAnimationFrame(()=>document.querySelector('.gestion-estudiantes .caja-accion')?.scrollIntoView({block:'nearest'}))
  }
  function aplicar(operacion:()=>Estudiante[]){
    try{
      const estudiantes=operacion()
      if(guardar({...datos,estudiantes})){
        setSeleccion(prev=>prev.filter(v=>estudiantes.some(a=>a.id===v&&admiteCorreo(a))))
        if(panel==='agregar'||panel==='importar')setBusqueda('')
        abrir(null)
      }
    }catch(err){setError(err instanceof Error?err.message:String(err))}
  }
  async function leer(archivo:File){
    setLeyendo(true);setPrevia([]);setError('')
    try{
      if(/\.csv$/i.test(archivo.name))setPrevia(csv(await archivo.text(),lista))
      else if(/\.xlsx$/i.test(archivo.name)){
        const {readSheet}=await import('read-excel-file/browser')
        const filas=await readSheet(archivo).catch(()=>{throw Error('No se pudo leer el archivo Excel. Revisa la primera hoja.')})
        setPrevia(importarFilas(filas,lista))
      }else throw Error('Selecciona un archivo .xlsx o .csv.')
    }catch(err){setError(err instanceof Error?err.message:String(err))}
    finally{setLeyendo(false)}
  }
  return <section className="panel panel-tab gestion-estudiantes">
    <div className="filtros">
      <input type="search" aria-label="Buscar estudiante" placeholder="Nombre, ID o correo" value={busqueda} onChange={e=>setBusqueda(e.target.value)}/>
      <button disabled={leyendo} className="boton boton-rojo" onClick={()=>abrir('agregar')}>Agregar estudiante</button>
      <button disabled={leyendo} className="boton boton-outline" onClick={()=>abrir('importar')}>Importar estudiantes</button>
    </div>
    {panel==='correos'&&<RevisionAccesos alumnos={seleccionado?[seleccionado]:destinatarios} cerrar={()=>abrir(null)}/>}
    {panel&&panel!=='correos'&&<div className="caja-accion" key={panel+id}>
      <div className="fila-entre wrap">
        <h3>{{agregar:'Nuevo estudiante',editar:'Editar estudiante',importar:'Importar estudiantes',credenciales:'Credenciales de prueba'}[panel]}</h3>
        <button className="enlace-accion" disabled={leyendo} onClick={()=>abrir(null)}>Cerrar ×</button>
      </div>
      {(panel==='agregar'||panel==='editar')&&<form onSubmit={e=>{
        e.preventDefault()
        const campos=new FormData(e.currentTarget)
        const nombre=String(campos.get('nombre'))
        const correo=String(campos.get('correo'))
        aplicar(()=>panel==='agregar'?[...preparar([[String(campos.get('id')),nombre,correo]],lista),...lista]:
          editarEstudiante(lista,id,nombre,correo))
      }}>
        <div className="dos-columnas">
          <label className="campo">ID<input required name="id" defaultValue={id} readOnly={panel==='editar'} placeholder="al-100"/></label>
          <label className="campo">Nombre<input required name="nombre" defaultValue={seleccionado?.nombre} placeholder="Andrea Demo"/></label>
          <label className="campo">Correo electrónico<input required autoFocus={panel==='editar'&&!seleccionado?.correo} type="email" name="correo" maxLength={120} defaultValue={seleccionado?.correo||''} placeholder="andrea.demo@example.invalid"/></label>
        </div>
        <button className="boton boton-rojo">Guardar estudiante</button>
      </form>}
      {panel==='importar'&&<>
        <p>Usa solo datos ficticios. Incluye las columnas ID, Nombre y Correo electrónico en la primera hoja.</p>
        <div className="fila-botones">
          <a className="enlace-accion" download href="/estudiantes.xlsx">Descargar plantilla Excel</a>
          <a className="enlace-accion" download href="/estudiantes.csv">Descargar plantilla CSV</a>
        </div>
        <label className="campo">Excel (.xlsx) o CSV (.csv)
          <input type="file" accept=".xlsx,.csv" disabled={leyendo} onChange={e=>{
            const archivo=e.target.files?.[0];e.target.value=''
            if(archivo)void leer(archivo)
          }}/>
        </label>
        {leyendo&&<p role="status">Leyendo archivo…</p>}
        {!!previa.length&&<>
          <h3>Vista previa ({previa.length})</h3>
          <div className="lista-previa">{previa.map(a=><p key={a.id}>{a.id} · {a.nombre} · {a.correo}</p>)}</div>
          <button className="boton boton-rojo" onClick={()=>aplicar(()=>[...previa,...lista])}>Confirmar importación</button>
        </>}
      </>}
      {panel==='credenciales'&&seleccionado&&<>
        <p>{seleccionado.nombre} · {id}</p>
        <label className="campo">Clave del prototipo<input readOnly type={visible?'text':'password'} value={seleccionado.clave}/></label>
        <div className="fila-botones">
          <button className="boton boton-outline" onClick={()=>setVisible(!visible)}>{visible?'Ocultar':'Mostrar'} clave</button>
          <button className="boton boton-rojo" onClick={()=>{
            if(window.confirm('¿Reemplazar la clave de '+seleccionado.nombre+'?')){
              const clave=nuevaClave()
              if(guardar({...datos,estudiantes:lista.map(a=>a.id===id?{...a,clave}:a)}))setVisible(true)
            }
          }}>Generar nueva clave</button>
        </div>
      </>}
    </div>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="fila-botones seleccion-correos">
      <button className="boton boton-outline boton-small" disabled={leyendo||!destinatarios.length} onClick={()=>abrir('correos')}>
        Enviar accesos ({destinatarios.length})
      </button>
      {!!seleccion.length&&<button className="enlace-accion" onClick={()=>marcar(destinatarios,false)}>Limpiar selección</button>}
    </div>
    <div className="tabla-wrapper"><table className="tabla">
      <thead><tr><th><input type="checkbox" aria-label="Seleccionar estudiantes disponibles de la búsqueda"
        checked={todosMarcados} disabled={!disponibles.length} onChange={e=>marcar(disponibles,e.target.checked)}/></th>
        <th>Estudiante</th><th>Estado</th><th>Activas</th><th>Acciones</th></tr></thead>
      <tbody>{resultados.map(a=>{
        const cantidad=activas(datos,a.id).length
        return <tr key={a.id}>
          <td><input type="checkbox" aria-label={'Seleccionar a '+a.nombre} disabled={!admiteCorreo(a)}
            checked={seleccion.includes(a.id)} onChange={e=>marcar([a],e.target.checked)}/></td>
          <td>{a.nombre} · {a.id}<small className="tabla-secundaria">{a.correo||'Correo pendiente'}</small></td>
          <td>{a.activo?'Activo':'Inactivo'}</td><td>{cantidad}</td>
          <td><div className="acciones-estudiante">
            <button disabled={leyendo||!admiteCorreo(a)} className="icono-estudiante"
              aria-label={'Preparar correo para '+a.nombre} title={a.correo?'Preparar correo':'Completa el correo en Editar'}
              onClick={()=>abrir('correos',a.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></svg>
            </button>
            <button disabled={leyendo} className="icono-estudiante" aria-label={'Editar a '+a.nombre}
              title={a.correo?'Editar estudiante':'Editar y completar correo'} onClick={()=>abrir('editar',a.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="m3 21 5-1L21 7l-4-4L4 16zM14 6l4 4"/></svg>
            </button>
            <MenuEstudiante alumno={a} bloqueado={!!cantidad} leyendo={leyendo}
              credenciales={()=>abrir('credenciales',a.id)}
              activar={()=>aplicar(()=>cambiarActivo(datos,a.id,!a.activo))}
              eliminar={()=>{
                if(window.confirm('¿Eliminar a '+a.nombre+'? Se conservará el historial de atenciones.'))aplicar(()=>baja(datos,a.id))
              }}/>
          </div></td>
        </tr>
      })}</tbody>
    </table>{!resultados.length&&<div className="sin-registros">Sin estudiantes que coincidan.</div>}</div>
  </section>
}
