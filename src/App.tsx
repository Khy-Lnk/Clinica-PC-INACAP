import { comprobanteRegistro, errorCorreo, finalizarTecnica, conflicto, estudiantesPorCarga, activas, entregable, confirmarPrueba, puedeConfirmarPrueba, registrarEntrega } from './gestion'
import { Estudiantes } from './Estudiantes'
import { FiltrosAtencion, HistorialAtenciones } from './HistorialAtenciones'
import { filtrarAtenciones } from './historial'
import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { DatosClinica, Equipo, EquipoBorrador, Estado, Propietario, RespuestaChecklist, Rol, Servicio, UsuarioSesion } from './types';
import { NOMBRE_ESTADO, NOMBRE_SERVICIO, fechaLegible } from './data';
import { autenticar } from './auth-demo';
import { generarCodigo, guardarDatos, guardarSesion, cargarDatos, leerSesion } from './store';
import { Recuperacion, descargarDatos } from './Recuperacion';
import { digitoVerificadorValido, formatearRut, limpiarRut, rutValido } from './rut';
import { SERVICIOS, seccionesChecklist, seccionActividad, nombreServicios, pendientesAsignacion, disponibleAsignacion, indicadoresEquipos, crearRespuestas, respuestasValidas, evento, puedeAnular, crearCorreoDemo, asegurarBasico, actualizarEspecializados, asignarOrden, enlaceContacto } from './clinica';

type Pantalla = 'inicio'|'registro'|'consulta'|'login'|'panel'|'comprobante'|'encuesta';
type TabAlumno = 'equipos'|'ficha'|'historial';
type Tab = 'asignacion'|'equipos'|'registro'|'qr'|'plantillas'|'estudiantes'|'historial';
type Filtro = 'todos'|'pendientes'|'en_atencion'|'listos'|'cerrados';
const FILTROS:{id:Filtro;nombre:string}[]=[{id:'todos',nombre:'Todos'},{id:'pendientes',nombre:'Pendientes'},{id:'en_atencion',nombre:'En atención'},{id:'listos',nombre:'Listos para retirar'},{id:'cerrados',nombre:'Cerrados y anulados'}];
const NUEVO:EquipoBorrador={tipo:'',marca:'',modelo:'',serie:'',servicios:[],detalle:''};
const FORM_INICIAL={nombre:'',rut:'',telefono:'',correo:'',consentimiento:false};
const uid=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();


function Campo({titulo,obligatorio=false,children}:{titulo:string;obligatorio?:boolean;children:ReactNode}){return <label className="campo"><span className="etiqueta">{titulo}{obligatorio&&<span className="required"> *</span>}</span>{children}</label>}
function EstadoChip({estado,recepcion=false}:{estado:Estado;recepcion?:boolean}){return <span className={`estado estado-${estado}`}>{recepcion&&estado==='registrado'?'Pendiente de recepción':recepcion&&estado==='recepcionado'?'Pendiente de asignación':NOMBRE_ESTADO[estado]}</span>}
function ServicioChips({servicios}:{servicios:Servicio[]}){return <div className="chips">{servicios.map(s=><span className="chip" key={s}>{NOMBRE_SERVICIO[s]}</span>)}</div>}
function Aviso({children}:{children:ReactNode}){return <div className="alerta-informativa" role="note">🔒 {children}</div>}
function Titulo({kicker,titulo,descripcion}:{kicker:string;titulo:string;descripcion?:string}){return <div className="titulo-pagina"><span className="mini-label">{kicker}</span><h1>{titulo}</h1>{descripcion&&<p>{descripcion}</p>}</div>}
function ControlServicio({seleccionados,alCambiar,modo='checkbox'}:{seleccionados:Servicio[];alCambiar:(servicios:Servicio[])=>void;modo?:string}){
  return <fieldset className="radio-fieldset"><legend>{modo==='checkbox'?'Mantenimientos solicitados (puedes marcar varios)':'Checklists especializados (opcional)'} {modo==='checkbox'&&<span className="required">*</span>}</legend>
  {SERVICIOS.map(s=><label key={s} className={`radio-opcion ${seleccionados.includes(s)?'radio-seleccionada':''}`}><input type="checkbox" checked={seleccionados.includes(s)} onChange={e=>alCambiar(e.target.checked?[...seleccionados,s]:seleccionados.filter(x=>x!==s))}/><span><strong>{NOMBRE_SERVICIO[s]}</strong><small>{s==='formateo'?'Reinstalación autorizada del sistema':s==='logica'?'Diagnóstico y optimización de software':'Limpieza e inspección de componentes'}</small></span></label>)}
  </fieldset>
}
function SelectorAlumno({equipo,datos,value,onChange}:{equipo:Equipo;datos:DatosClinica;value:string;onChange:(id:string)=>void}){
  const [texto,setTexto]=useState('');
  const estudiantes=estudiantesPorCarga(datos);
  const elegido=estudiantes.find(a=>a.id===value);
  const carga=(n:number)=>n===1?'1 equipo activo':n+' equipos activos';
  const candidatos=estudiantes.filter(a=>a.nombre.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu,'').includes(texto.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu,'')));
  return <div className="selector-alumno">{elegido?<div className="alumno-elegido"><span><strong>{elegido.nombre}</strong><small>{carga(elegido.carga)}</small></span><button type="button" className="enlace-accion" onClick={()=>{onChange('');setTexto('')}}>Cambiar ×</button></div>:<><label className="campo"><span className="etiqueta">Buscar estudiante</span><input value={texto} onChange={e=>setTexto(e.target.value)} placeholder="Ej. ale"/></label><div className="candidatos">{candidatos.map(a=><button type="button" key={a.id} disabled={conflicto(datos,equipo,a.id)} className="candidato" onClick={()=>{onChange(a.id);setTexto('')}}><span>{a.nombre} · {a.id} {conflicto(datos,equipo,a.id)&&'· Ya atiende a este propietario'}</span><small>{carga(a.carga)}</small></button>)}{!candidatos.length&&<p className="sin-registros">Sin coincidencias.</p>}</div></>}</div>;
}
function FormRegistro({interno,datos,onGuardar,actor="Recepción"}:{interno:boolean;datos:DatosClinica;actor?:string;onGuardar:(d:DatosClinica,recibo:ReturnType<typeof comprobanteRegistro>)=>void}){
  const [cliente,setCliente]=useState(FORM_INICIAL);const [actual,setActual]=useState<EquipoBorrador>(NUEVO);
  const [extras,setExtras]=useState<EquipoBorrador[]>([]);const [error,setError]=useState('');
  function validarEquipo(e:EquipoBorrador):string {
    if(!e.tipo)return 'Debes seleccionar el tipo de equipo.';
    if(e.marca.trim().length<2||e.marca.trim().length>60)return 'La marca debe tener entre 2 y 60 caracteres.';
    if(e.modelo.trim().length<2||e.modelo.trim().length>80)return 'El modelo debe tener entre 2 y 80 caracteres.';
    if(e.servicios.length===0)return 'Debes seleccionar al menos un mantenimiento.';
    if(e.serie.length>70||e.detalle.length>500)return 'Revisa los límites del número de serie o detalles.';
    return '';
  }
  function agregar(){const err=validarEquipo(actual);if(err){setError(err);return;}setExtras(p=>[...p,{...actual,servicios:[...actual.servicios]}]);setActual(NUEVO);setError('');}
  function registrar(ev:FormEvent){ev.preventDefault();setError('');
    const nombre=cliente.nombre.trim().replace(/\s+/g,' ');
    if(nombre.length<5||nombre.length>100){setError('Escribe el nombre completo (5 a 100 caracteres).');return;}
    if(!rutValido(cliente.rut)){setError('RUT inválido. Revisa el formato (12.345.678-5) y el dígito verificador. El número no puede ser solo ceros.');return;}
    const telefono=cliente.telefono.replace(/[\s()-]/g,'');
    if(!/^(\+?56)?9\d{8}$/.test(telefono)){setError('El teléfono debe ser un móvil chileno válido, por ejemplo +56 9 1234 5678.');return;}
    const correo=cliente.correo.trim();
    const problema=errorCorreo(correo)
    if(problema){setError(problema);return;}
    if(!interno&&!cliente.consentimiento){setError('Debes aceptar el aviso de tratamiento de datos para completar la inscripción en línea.');return;}
    const tieneActual=Boolean(actual.tipo||actual.marca||actual.modelo||actual.serie||actual.detalle||actual.servicios.length);
    if(tieneActual){const err=validarEquipo(actual);if(err){setError(err);return;}}
    const borradores=[...extras,...(tieneActual?[actual]:[])];if(!borradores.length){setError('Debes registrar por lo menos un dispositivo.');return;}
    const existente=datos.propietarios.find(p=>limpiarRut(p.rut||'')===limpiarRut(cliente.rut));
    if(existente&&existente.nombre.trim().toLocaleLowerCase('es')!==nombre.toLocaleLowerCase('es')){setError('Este RUT ya está registrado con un nombre diferente. Recepción debe verificarlo.');return;}
    const prop:Propietario=existente||{id:uid(),nombre,rut:formatearRut(cliente.rut),telefono,correo,registradoEn:now(),consentimiento:!interno&&cliente.consentimiento,origenRegistro:interno?'recepcion':'publico'};
    const nuevos:Equipo[]=borradores.map(b=>{const base:Equipo={id:generarCodigo(),propietarioId:prop.id,tipo:b.tipo as Equipo['tipo'],marca:b.marca.trim(),modelo:b.modelo.trim(),serie:b.serie.trim(),servicio:b.servicios[0],serviciosSolicitados:[...b.servicios],serviciosTecnicos:[],detalle:b.detalle.trim(),estado:interno?'recepcionado':'registrado',creadoEn:now(),tecnicoId:null,checklist:[],completadas:[],respuestas:[],relatoCliente:'',observaciones:'',historial:[{fecha:now(),actor:interno?actor:'Inscripción pública',descripcion:interno?'Registro presencial y recepción del equipo':'Inscripción pública mediante enlace o QR'}]};return base;});
    onGuardar({...datos,propietarios:existente?datos.propietarios.map(p=>p.id===prop.id?{...p,correo:p.correo||correo,consentimiento:p.consentimiento||(!interno&&cliente.consentimiento)}:p):[...datos.propietarios,prop],equipos:[...datos.equipos,...nuevos]},comprobanteRegistro(correo,nuevos,interno));
  }
  return <div className="form-layout"><form className="panel panel-form" onSubmit={registrar} noValidate>
    {interno?<div className="form-section-title"><span className="seccion-num">01</span><div><h2>Datos del propietario</h2><p>Información para registrar y gestionar la atención.</p></div></div>:<h2>Datos del propietario</h2>}
    <div className="dos-columnas">
      <Campo titulo="Nombre completo" obligatorio><input value={cliente.nombre} onChange={e=>setCliente({...cliente,nombre:e.target.value})} maxLength={100} placeholder="María González Soto"/></Campo>
      <Campo titulo="RUT" obligatorio><input value={cliente.rut} onChange={e=>setCliente({...cliente,rut:e.target.value})} onBlur={()=>setCliente(x=>({...x,rut:rutValido(x.rut)?formatearRut(x.rut):x.rut}))} maxLength={16} placeholder="12.345.678-5"/></Campo>
      <Campo titulo="Teléfono móvil" obligatorio><input value={cliente.telefono} onChange={e=>setCliente({...cliente,telefono:e.target.value})} maxLength={25} placeholder="+56 9 1234 5678"/></Campo>
      <Campo titulo="Correo electrónico" obligatorio><input required autoComplete="email" type="email" value={cliente.correo} onChange={e=>setCliente({...cliente,correo:e.target.value})} maxLength={120} placeholder="correo@ejemplo.cl"/></Campo>
    </div>
    <div className="separador"/>
    {interno?<div className="form-section-title"><span className="seccion-num">02</span><div><h2>Datos del dispositivo</h2><p>Es posible inscribir más de un equipo y pedir varios servicios.</p></div></div>:<h2>Datos del dispositivo</h2>}
    {extras.length>0&&<div className="extras"><strong>{extras.length} equipo(s) agregado(s)</strong>{extras.map((b,i)=><div key={i} className="extra-item"><span>{b.marca} {b.modelo} · {nombreServicios(b.servicios)}</span><button type="button" onClick={()=>setExtras(p=>p.filter((_,j)=>j!==i))}>Quitar</button></div>)}</div>}
    <div className="dos-columnas">
      <Campo titulo="Tipo" obligatorio><select value={actual.tipo} onChange={e=>setActual({...actual,tipo:e.target.value as EquipoBorrador['tipo']})}><option value="">Seleccionar</option><option value="notebook">Notebook</option><option value="escritorio">PC escritorio</option></select></Campo>
      <Campo titulo="Marca" obligatorio><input value={actual.marca} maxLength={60} onChange={e=>setActual({...actual,marca:e.target.value})} placeholder="Lenovo"/></Campo>
      <Campo titulo="Modelo" obligatorio><input value={actual.modelo} maxLength={80} onChange={e=>setActual({...actual,modelo:e.target.value})} placeholder="IdeaPad 3"/></Campo>
      <Campo titulo="Número de serie"><input value={actual.serie} maxLength={70} onChange={e=>setActual({...actual,serie:e.target.value})} placeholder="Opcional"/></Campo>
    </div>
    <ControlServicio seleccionados={actual.servicios} alCambiar={servicios=>setActual({...actual,servicios})}/>
    <Campo titulo="Detalles y síntomas informados"><textarea value={actual.detalle} maxLength={500} rows={3} onChange={e=>setActual({...actual,detalle:e.target.value})} placeholder="Describe qué ocurre con el equipo..."/></Campo>

    <button type="button" className="boton boton-add" onClick={agregar}>＋ Agregar otro dispositivo</button>
    <div className="separador"/>
    {!interno&&<label className="consentimiento"><input type="checkbox" required checked={cliente.consentimiento} onChange={e=>setCliente({...cliente,consentimiento:e.target.checked})}/><span>Autorizo a la Clínica del PC de INACAP a utilizar mis datos personales para gestionar mi inscripción, coordinar la atención técnica y comunicarme el estado de mi solicitud.</span></label>}
    {error&&<div className="error" role="alert">{error}</div>}
    <button type="submit" className="boton boton-rojo boton-bloque">{interno?'Registrar equipo':'Registrar solicitud →'}</button>
  </form>{interno&&<aside className="aside-form"><div className="panel ayuda"><h3>Información de registro</h3><div className="ayuda-item"><span>01</span><p>Un propietario puede registrar varios dispositivos.</p></div><div className="ayuda-item"><span>02</span><p>Cada dispositivo recibe un código de atención diferente.</p></div><div className="ayuda-item"><span>03</span><p>El técnico puede seleccionar otros checklists según el diagnóstico.</p></div></div></aside>}</div>;
}

declare global {interface Window{ClinicaQr?:{make:(url:string)=>boolean[][]}}}
function QrRegistro(){
  const enlace=window.location.origin+window.location.pathname+'?registro=1';
  const matriz=useMemo(()=>{try{return window.ClinicaQr?.make(enlace)||null;}catch{return null;}},[enlace]);
  const size=matriz?.length||0;
  return <div className="qr-layout"><div className="qr-cuadro">{matriz?<svg role="img" aria-label="Código QR del enlace al formulario" viewBox={`-4 -4 ${size+8} ${size+8}`} width="286" height="286" shapeRendering="crispEdges"><rect x="-4" y="-4" width={size+8} height={size+8} fill="white"/>{matriz.flatMap((r,y)=>r.map((v,x)=>v?<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#171719"/>:null))}</svg>:<p>No se pudo generar el QR.</p>}</div>
    <div className="qr-contenido"><h3>Inscripción por QR</h3><p>La recepcionista puede mostrar este código en pantalla o imprimirlo. Al escanearlo se abre directamente el formulario público para el propietario.</p>
      <div className="campo"><span className="etiqueta">Enlace del formulario</span><input value={enlace} readOnly aria-label="Enlace para inscripción"/></div>
      <div className="fila-botones"><button className="boton boton-rojo" onClick={()=>void navigator.clipboard?.writeText(enlace)}>Copiar enlace</button><button className="boton boton-outline" onClick={()=>window.print()}>Imprimir QR</button></div>
      <div className="alerta-informativa"><strong>Recomendación:</strong> Ubique el código QR en un lugar visible y de fácil acceso para facilitar la inscripción de los clientes durante la jornada de atención.</div>
    </div>
  </div>;
}

function IndicadoresEquipos({equipos}:{equipos:Equipo[]}) {
  const totales=indicadoresEquipos(equipos);
  return <div className="metricas metricas-equipos" aria-live="polite">
    <Tarjeta titulo="Registrados" valor={totales.registrados}/>
    <Tarjeta titulo="Por recibir" valor={totales.porRecibir}/>
    <Tarjeta titulo="Por asignar" valor={totales.porAsignar}/>
    <Tarjeta titulo="En atención" valor={totales.enAtencion}/>
    <Tarjeta titulo="Listos para retirar" valor={totales.listos}/>
    <Tarjeta titulo="Entregados" valor={totales.entregados}/>
  </div>;
}
function Tarjeta({titulo,valor}:{titulo:string;valor:number}){return <div className="metrica"><span>{titulo}</span><strong>{valor}</strong></div>}
function Tabla({equipos,datos,ver,rapida,recepcion=false,recibir}:{recepcion?:boolean;recibir?:(e:Equipo)=>void;equipos:Equipo[];datos:DatosClinica;ver:(id:string)=>void;rapida?:(equipo:Equipo,id:string)=>boolean}){
  const [orden,setOrden]=useState<string|null>(null);const [tecnico,setTecnico]=useState('');
  return <div className="tabla-wrapper"><table className="tabla"><thead><tr><th>Cliente</th><th>Equipo</th><th>Solicitado</th><th>Estado / técnico</th><th>Acciones</th></tr></thead><tbody>{equipos.map(e=>{const p=datos.propietarios.find(x=>x.id===e.propietarioId);return <tr key={e.id}><td>{p?.nombre||'—'}<small className="tabla-secundaria">{p?.rut||''}</small></td><td>{e.marca} {e.modelo}</td><td><ServicioChips servicios={e.serviciosSolicitados}/></td><td><EstadoChip recepcion={recepcion} estado={e.estado}/><small className="tabla-secundaria">{datos.estudiantes.find(a=>a.id===e.tecnicoId)?.nombre||'Sin asignar'}</small></td><td><div className="acciones-tabla">
          {recibir&&e.estado==='registrado'&&<button className="boton boton-rojo boton-small" onClick={()=>recibir(e)}>Recibir equipo</button>}
          {rapida&&['registrado','recepcionado'].includes(e.estado)&&<button className="boton boton-rojo boton-small" onClick={()=>{setOrden(e.id);setTecnico('')}}>{e.estado==='registrado'?'Recibir y asignar':'Asignar estudiante'}</button>}<button className="enlace-accion" onClick={()=>ver(e.id)}>Ver ficha →</button></div></td></tr>})}</tbody></table>{equipos.length===0&&<div className="sin-registros">No hay dispositivos que coincidan con esta búsqueda o etapa.</div>}
  {rapida&&orden&&(()=>{const e=equipos.find(x=>x.id===orden);if(!e||!['registrado','recepcionado'].includes(e.estado))return null;return <div className="modal-fondo" onClick={()=>setOrden(null)}><section role="dialog" aria-modal="true" aria-label="Asignación rápida" className="modal-asignar" onClick={ev=>ev.stopPropagation()}><div className="fila-entre"><div><span className="mini-label">{e.id}</span><h2>{e.marca} {e.modelo}</h2></div><button className="boton boton-outline boton-small" onClick={()=>setOrden(null)}>Cerrar ×</button></div><p className="subtexto">{e.estado==='registrado'?'Confirma que recibiste físicamente el dispositivo y elige un estudiante.':'Selecciona al estudiante que realizará la mantención.'}</p><SelectorAlumno equipo={e} key={e.id} datos={datos} value={tecnico} onChange={setTecnico}/><div className="fila-botones"><button className="boton boton-rojo" disabled={!tecnico} onClick={()=>{if(rapida(e,tecnico))setOrden(null)}}>{e.estado==='registrado'?'Confirmar recepción y asignar':'Confirmar asignación'}</button><button className="boton boton-outline" onClick={()=>setOrden(null)}>Cancelar</button></div></section></div>})()}
  </div>;
}
type Seccion='basico'|Servicio;
function nombreSeccion(s:Seccion){return s==='basico'?'Checklist básico':NOMBRE_SERVICIO[s]}
function tituloGrupo(r:RespuestaChecklist){
  return nombreSeccion(seccionActividad(r))+(r.servicio==='personalizado'?' · Personalizada':'');
}
type CambioRespuesta=Partial<Pick<RespuestaChecklist,'resultado'|'observacion'>>;
type AlResponder=(id:string,cambio:CambioRespuesta)=>void;

function ChecklistTecnico({equipo,onRespuesta}:{equipo:Equipo;onRespuesta:AlResponder}){
  return <section className="caja-accion checklist-v6">
    <p>Responde cada actividad con Sí, No o No aplica. Las observaciones son opcionales.</p>
    {seccionesChecklist(equipo.respuestas).map(grupo=>
      <GrupoChecklist key={grupo.seccion} {...grupo} onRespuesta={onRespuesta}/>
    )}
  </section>;
}

function GrupoChecklist({seccion,completas,tareas,onRespuesta}:
  ReturnType<typeof seccionesChecklist>[number] & {onRespuesta:AlResponder}){
  const titulo=nombreSeccion(seccion);
  const opciones=[{v:'si',t:'Sí'},{v:'no',t:'No'},{v:'no_aplica',t:'No aplica'}] as const;
  return <details className="grupo-checklist" open={seccion==='basico'}>
    <summary>{titulo} <span>{completas} de {tareas.length}</span>
      <progress aria-label={titulo} max={tareas.length} value={completas}/>
    </summary>
    <div className="evaluaciones">
      {tareas.map((r,i)=><div className="evaluacion evaluacion-v6" key={r.id}>
        <div className="evaluacion-encabezado">
          <span className="seccion-num">{i+1}</span>
          <div>{r.servicio==='personalizado'&&<small>Personalizada</small>}<span>{r.tarea}</span></div>
        </div>
        <div className="evaluacion-controles">
          <fieldset className="resultado-opciones">
            <legend>Resultado *</legend>
            <div>{opciones.map(o=>
              <label key={o.v} className={r.resultado===o.v?'resultado-activo':''}>
                <input type="radio" name={`resultado-${r.id}`} checked={r.resultado===o.v}
                  onChange={()=>onRespuesta(r.id,{resultado:o.v})}/>
                <span>{o.t}</span>
              </label>
            )}</div>
          </fieldset>
          <Campo titulo="Observación (opcional)">
            <textarea rows={2} maxLength={250} value={r.observacion}
              onChange={ev=>onRespuesta(r.id,{observacion:ev.target.value})}
              placeholder="Escribe qué se verificó o por qué no aplica..."/>
          </Campo>
        </div>
      </div>)}
    </div>
  </details>;
}
function ContactoCliente({equipo,prop,onRegistrar}:{equipo:Equipo;prop:Propietario|null|undefined;onRegistrar:(canal:string)=>boolean}){
  const dispositivo=`${equipo.marca} ${equipo.modelo}`;
  const [canal,setCanal]=useState<'WhatsApp'|'Correo'>(prop?.telefono?'WhatsApp':'Correo');
  const [mensaje,setMensaje]=useState(`Hola, le escribe el equipo técnico de la Clínica del PC de INACAP. Necesitamos consultar algunos detalles sobre su equipo ${dispositivo}.`);
  const [hecho,setHecho]=useState(false);
  const [avisoCopia,setAvisoCopia]=useState('');
  const destino=canal==='WhatsApp'?prop?.telefono:prop?.correo;
  const url=enlaceContacto(canal,destino?.trim()||'',mensaje,dispositivo);
  async function copiar(){
    try{await navigator.clipboard.writeText(mensaje);setAvisoCopia('Mensaje copiado.')}
    catch{setAvisoCopia('Selecciona el mensaje y cópialo manualmente.')}
  }
  return <section className="contacto-v6">
    <h3>Contactar al propietario</h3>
    <p>Durante la demostración utiliza solo datos de prueba. No solicites contraseñas ni información sensible.</p>
    <div className="fila-botones">
      {(['WhatsApp','Correo'] as const).map(c=>
        <button key={c} className="boton boton-outline boton-small" aria-pressed={c===canal}
          disabled={c==='WhatsApp'?!prop?.telefono:!prop?.correo}
          onClick={()=>{if(c!==canal){setCanal(c);setHecho(false)}}}>{c}</button>)}
    </div>
    <div className="contacto-borrador">
      <p>{url?`Para ${destino}`:'No hay un destinatario válido para este canal.'}</p>
      <Campo titulo="Mensaje"><textarea rows={4} value={mensaje} maxLength={600}
        onChange={e=>{setMensaje(e.target.value);setHecho(false);setAvisoCopia('')}}/></Campo>
      <div className="fila-botones">
        <button className="boton boton-rojo" disabled={!url||!mensaje.trim()} onClick={()=>{
          if(!url)return;
          if(canal==='WhatsApp')window.open(url,'_blank','noopener,noreferrer');
          else window.location.href=url;
        }}>Abrir {canal==='Correo'?'correo':canal}</button>
        <button className="boton boton-outline" disabled={!mensaje.trim()} onClick={copiar}>Copiar texto</button>
      </div>
      {avisoCopia&&<small role="status">{avisoCopia}</small>}
      <p>Envía el mensaje desde la aplicación. Solo tu confirmación registra el contacto en el historial.</p>
      {hecho?<p role="status" className="exito-inline">Contacto registrado por {canal}.</p>:
        <button className="boton boton-outline boton-small" disabled={!destino||!mensaje.trim()}
          onClick={()=>{if(onRegistrar(canal))setHecho(true)}}>Confirmo que realicé el contacto por {canal}</button>}
    </div>
  </section>;
}


export default function App(){
  const [carga]=useState(cargarDatos);
  if(!carga.datos) return <Recuperacion original={carga.original ?? undefined}/>;
  return <Clinica inicial={carga.datos} original={carga.original}/>;
}

function Clinica({inicial,original}:{inicial:DatosClinica;original:string|null}){
  const q=new URLSearchParams(window.location.search);
  const [pantalla,setPantalla]=useState<Pantalla>(()=>q.has('encuesta')?'encuesta':q.has('registro')?'registro':q.has('acceso')?'login':leerSesion()?'panel':'inicio');
  const [sesion,setSesion]=useState<UsuarioSesion|null>(leerSesion);
  const [datos,setDatos]=useState(inicial);
  const [version,setVersion]=useState(original);
  const [tab,setTab]=useState<Tab>('equipos');const [tabAlumno,setTabAlumno]=useState<TabAlumno>('equipos');const [fichaId,setFichaId]=useState<string|null>(null);
  const [busqueda,setBusqueda]=useState('');const [filtro,setFiltro]=useState<Filtro>('todos');
  const [filtroAlumno,setFiltroAlumno]=useState('')
  const [filtroServicio,setFiltroServicio]=useState('')
  function limpiarFiltros(){
    setBusqueda('');setFiltro('todos');setFiltroAlumno('');setFiltroServicio('');setFichaId(null)
  }
  const [busquedaAsignacion,setBusquedaAsignacion]=useState('');
  const [loginUsuario,setLoginUsuario]=useState('');const [loginClave,setLoginClave]=useState('');const [loginError,setLoginError]=useState('');
  const [recibo,setRecibo]=useState<ReturnType<typeof comprobanteRegistro>|null>(null);const [codigoConsulta,setCodigoConsulta]=useState('');const [rutConsulta,setRutConsulta]=useState('');const [consultaError,setConsultaError]=useState('');const [consultaId,setConsultaId]=useState<string|null>(null);
  const [aviso,setAviso]=useState('');const [alumnoElegido,setAlumnoElegido]=useState('');
  const [anularId,setAnularId]=useState<string|null>(null);const [motivoAnular,setMotivoAnular]=useState('');
  const [plantillaActiva,setPlantillaActiva]=useState<Servicio>('logica');const [nuevaTarea,setNuevaTarea]=useState('');
  const [nombreEditar,setNombreEditar]=useState(''); const [serieEditar,setSerieEditar]=useState('');
  const [puntaje,setPuntaje]=useState(5);const [encuestaNota,setEncuestaNota]=useState('');const [encuestaCompleta,setEncuestaCompleta]=useState(false);
  const ficha=datos.equipos.find(e=>e.id===fichaId)||null;
  const propFicha=ficha?datos.propietarios.find(p=>p.id===ficha.propietarioId):null;
  const equiposAlumno=datos.equipos.filter(e=>e.tecnicoId===sesion?.id&&e.estado!=='anulado');
  const recepcion=sesion?.rol==='recepcionista'&&(tab==='equipos'||tab==='asignacion');
  const gestion=sesion?.rol!=='alumno'&&(tab==='equipos'||tab==='asignacion'||tab==='historial'||tab==='estudiantes');
  const listado=filtrarAtenciones(datos,busqueda,filtro,filtroAlumno,filtroServicio);
  const tokenEncuesta=new URLSearchParams(window.location.search).get('encuesta');
  const equipoEncuesta=datos.equipos.find(e=>e.encuestaToken&&e.encuestaToken===tokenEncuesta);


  function guardar(nuevo:DatosClinica){
    if(!guardarDatos(nuevo,version)){
      setAviso('No se guardaron los cambios. Los datos locales cambiaron o el almacenamiento no está disponible. Revisa el espacio y los permisos del navegador y recarga antes de continuar.');
      return false;
    }
    setVersion(JSON.stringify(nuevo));setDatos(nuevo);setAviso('');return true;
  }
  function cambiarEquipo(id:string,fn:(e:Equipo)=>Equipo){const nuevo={...datos,equipos:datos.equipos.map(e=>e.id===id?fn(e):e)};return guardar(nuevo);}
  function navegar(p:Pantalla){if(p==='panel'&&!sesion){p='login';}setPantalla(p);setAviso('');window.scrollTo(0,0);}
  function salir(){guardarSesion(null);setSesion(null);setFichaId(null);setTab('equipos');navegar('inicio');}
  async function entrar(e:FormEvent){e.preventDefault();setLoginError('');try{const u=await autenticar(loginUsuario,loginClave,datos.estudiantes);guardarSesion(u);setSesion(u);setLoginClave('');setTab('equipos');setTabAlumno('equipos');limpiarFiltros();setBusquedaAsignacion('');setPantalla('panel');window.scrollTo(0,0);}catch(err){setLoginError(err instanceof Error?err.message:'No se pudo ingresar.');}}
  function terminarRegistro(d:DatosClinica,registro:ReturnType<typeof comprobanteRegistro>){if(guardar(d)){setRecibo(registro);setTab('equipos');limpiarFiltros();navegar('comprobante');}}
  function abrirFicha(id:string){const eq=datos.equipos.find(e=>e.id===id);setNombreEditar(eq?.modelo||'');setSerieEditar(eq?.serie||'');setFichaId(id);setAlumnoElegido('');setAnularId(null);setMotivoAnular('');setAviso('');window.scrollTo({top:400,behavior:'smooth'});}
  function recibir(e:Equipo){if(!sesion||!['recepcionista','profesor'].includes(sesion.rol)||e.estado!=='registrado')return;cambiarEquipo(e.id,x=>evento(x,sesion.nombre,'Recepción presencial confirmada','recepcionado'));}

  function asignarRapido(e:Equipo,id:string){if(!sesion||!['recepcionista','profesor'].includes(sesion.rol))return false;if(sesion.rol==='recepcionista'&&!disponibleAsignacion(e))return false;const a=datos.estudiantes.find(x=>x.id===id);if(!a?.activo||conflicto(datos,e,id)){setAviso('Estudiante inactivo o con otra orden activa del propietario.');return false;}
    const carga=activas(datos,id).length;
    if(carga&&!window.confirm(`${a.nombre} ya tiene ${carga===1?'1 equipo activo':carga+' equipos activos'}. ¿Asignarle otro equipo?`))return false;
    try{return cambiarEquipo(e.id,x=>asignarOrden(x,a,sesion.nombre));}catch(err){setAviso(err instanceof Error?err.message:'No se pudo asignar.');return false;}}
  function anular(e:Equipo){if(sesion?.rol!=='profesor'||!puedeAnular(e))return;const m=motivoAnular.trim();if(m.length<8||m.length>200){setAviso('Indica un motivo de entre 8 y 200 caracteres.');return;}if(cambiarEquipo(e.id,x=>evento(x,sesion.nombre,`Registro anulado. Motivo: ${m}`,'anulado'))){setAnularId(null);setMotivoAnular('');}}
  function editarEquipo(e:Equipo){if(sesion?.rol!=='profesor'||!['registrado','recepcionado'].includes(e.estado))return;const nombre=nombreEditar.trim(),serie=serieEditar.trim();if(nombre.length<2||nombre.length>80||serie.length>70){setAviso('Modelo de 2–80 caracteres; serie hasta 70 caracteres.');return;}cambiarEquipo(e.id,x=>evento(x,sesion.nombre,'Datos técnicos corregidos',x.estado,{modelo:nombre,serie}));setNombreEditar('');}
  function iniciarAtencion(e:Equipo){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||e.estado!=='asignado')return;if(e.relatoCliente.trim().length<10){setAviso('Antes de comenzar, escribe lo que explica el cliente (al menos 10 caracteres).');return;}cambiarEquipo(e.id,x=>evento(x,sesion.nombre,'Se registró el relato del cliente y comenzó la atención','en_mantenimiento',{respuestas:asegurarBasico(x.respuestas)}));}
  function elegirServiciosTecnicos(e:Equipo,seleccionados:Servicio[]){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||e.estado!=='en_mantenimiento')return;
    const perdidos=e.respuestas.filter(r=>{
      const seccion=seccionActividad(r);
      return seccion!=='basico'&&!seleccionados.includes(seccion)&&(r.servicio==='personalizado'||r.resultado||r.observacion.trim());
    });
    if(perdidos.length){
      setAviso('Este checklist contiene actividades personalizadas, respuestas u observaciones. Puedes plegarlo para conservar los datos.');
      return;
    }
    cambiarEquipo(e.id,x=>evento(x,sesion.nombre,'Selección de checklists especializados actualizada',x.estado,{serviciosTecnicos:seleccionados,respuestas:actualizarEspecializados(x.respuestas,seleccionados,datos.plantillas)}));
  }
  function registrarContacto(e:Equipo,canal:string){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||!['asignado','en_mantenimiento','listo'].includes(e.estado))return false;return cambiarEquipo(e.id,x=>evento(x,sesion.nombre,`Contacto por ${canal} confirmado por el estudiante`));}

  function cambiarRespuesta(e:Equipo,id:string,cambio:CambioRespuesta){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||e.estado!=='en_mantenimiento')return;cambiarEquipo(e.id,x=>({...x,respuestas:x.respuestas.map(r=>r.id===id?{...r,...cambio}:r)}));}
  function finalizarAtencion(e:Equipo){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||e.estado!=='en_mantenimiento')return;
    if(e.relatoCliente.trim().length<10){setAviso('Debes registrar el relato inicial del cliente.');return;}
    if(!respuestasValidas(e.respuestas)){setAviso('Completa cada tarea con Sí, No o No aplica.');return;}

    cambiarEquipo(e.id,x=>evento(x,sesion.nombre,'Checklist completo; equipo listo para aviso al propietario','listo'));
  }
  function notificar(e:Equipo){if(sesion?.rol!=='alumno'||e.tecnicoId!==sesion.id||e.estado!=='listo')return;
    const prop=datos.propietarios.find(p=>p.id===e.propietarioId);const token=uid().replace(/-/g,'');

    const encuestaUrl=window.location.origin+window.location.pathname+'?encuesta='+encodeURIComponent(token);
    cambiarEquipo(e.id,x=>evento(x,sesion.nombre,prop?.correo?'Aviso y encuesta preparados (simulación, no enviado)':'Aviso sin correo registrado; encuesta pendiente (simulación)','notificado',{encuestaToken:token,correoSimulado:crearCorreoDemo(e,prop?.correo||'',encuestaUrl)}));
  }
  function enviarEncuesta(ev:FormEvent){ev.preventDefault();if(!equipoEncuesta||equipoEncuesta.encuestaRespondida)return;if(encuestaNota.length>500){setAviso('Máximo 500 caracteres.');return;}if(cambiarEquipo(equipoEncuesta.id,x=>evento(x,'Encuesta pública','Encuesta de satisfacción respondida',x.estado,{encuestaRespondida:{fecha:now(),calificacion:puntaje,comentario:encuestaNota.trim()}}))){setEncuestaCompleta(true);}}
  function consultar(e:FormEvent){e.preventDefault();const eq=datos.equipos.find(x=>x.id.toUpperCase()===codigoConsulta.trim().toUpperCase());const p=datos.propietarios.find(x=>x.id===eq?.propietarioId);
    if(!eq||!p||!digitoVerificadorValido(rutConsulta)||limpiarRut(p.rut)!==limpiarRut(rutConsulta)){setConsultaId(null);setConsultaError('No encontramos una atención que coincida con el código y RUT.');return;}setConsultaId(eq.id);setConsultaError('');
  }

  return <div className="app">
    <header className="cabecera"><div className="contenedor cabecera-interior"><button className="marca" onClick={()=>navegar('inicio')}><img src="/logo-inacap.png" alt="INACAP"/><span className="marca-separador"/><span className="marca-nombre">Clínica del PC<small>Servicio técnico gratuito</small></span></button>
    <nav className="navegacion" aria-label="Navegación principal">{sesion?<><span className="saludo">{sesion.nombre} · {sesion.rol}</span><button className="boton boton-outline boton-small" onClick={()=>navegar('panel')}>Mi panel</button><button className="boton boton-ghost boton-small" onClick={salir}>Cerrar sesión</button></>:<><button className="navegacion-simple" onClick={()=>navegar('consulta')}>Consultar estado</button><button className="boton boton-outline boton-small login-superior" onClick={()=>navegar('login')}>Iniciar sesión ↗</button></>}</nav></div></header>

    {pantalla==='inicio'&&<main><section className="hero"><div className="contenedor hero-grid"><div className="hero-texto"><div className="eyebrow"><span className="punto"/> INICIATIVA DE APOYO A LA COMUNIDAD</div><h1>Tu computador merece una <em>segunda oportunidad.</em></h1><p>Estudiantes de informática de INACAP realizan jornadas de soporte técnico gratuito. Inscribe uno o varios mantenimientos para tu equipo.</p><div className="hero-acciones"><button className="boton boton-rojo boton-grande" onClick={()=>navegar('registro')}>Inscribir mi equipo →</button><button className="boton boton-claro boton-grande" onClick={()=>navegar('consulta')}>Consultar mi solicitud</button></div><div className="hero-note">✓ Inscripción gratuita · ✓ Atención con estudiantes supervisados</div></div><div className="hero-dibujo"><div className="orbit orbit-1"/><div className="orbit orbit-2"/><div className="pc-figura"><div className="pc-pantalla"><div className="pantalla-interior"><div className="linea linea-1"/><div className="linea linea-2"/><div className="linea linea-3"/><div className="escudo">✓</div></div></div><div className="pc-base"/><div className="pc-pie"/></div><div className="tarjeta-flotante tarjeta-f1"><span className="flotante-icon">✓</span><div><strong>Registro en línea</strong><small>Acceso mediante QR</small></div></div><div className="tarjeta-flotante tarjeta-f2"><span className="flotante-icon rojo">⚙</span><div><strong>Mantención gratuita</strong><small>Atención supervisada</small></div></div></div></div></section>
      <section className="servicios contenedor"><div className="section-heading"><div><span className="mini-label">SERVICIOS DISPONIBLES</span><h2>¿Qué necesitas revisar?</h2></div><p>Elige uno o varios servicios; el técnico evaluará los checklists necesarios cuando reciba el equipo.</p></div><div className="tarjetas-servicios">{SERVICIOS.map((s,i)=><article className="servicio" key={s}><span className="servicio-num">0{i+1}</span><div className="servicio-icon">{s==='formateo'?'⟳':s==='logica'?'⚙':'▣'}</div><h3>{NOMBRE_SERVICIO[s]}</h3><p>{s==='formateo'?'Reinstalación autorizada del sistema operativo':s==='logica'?'Revisión y optimización del software':'Limpieza y revisión de componentes'}</p></article>)}</div></section>
      <section className="pasos"><div className="contenedor"><div className="section-heading"><div><span className="mini-label">CÓMO FUNCIONA</span><h2>Tu atención, paso a paso</h2></div></div><div className="pasos-grid">{[['1','Registra','Escanea el QR o abre el formulario.'],['2','Entrega','Recepción valida y asigna el equipo.'],['3','Mantención','El alumno realiza checklists y observaciones.'],['4','Retira','Recibe aviso, responde encuesta y confirma entrega.']].map(x=><div key={x[0]} className="paso"><span>{x[0]}</span><h3>{x[1]}</h3><p>{x[2]}</p></div>)}</div></div></section>
    </main>}

    {pantalla==='registro'&&<main className="pag-interior contenedor registro-publico"><button className="enlace-volver" onClick={()=>navegar('inicio')}>← Volver al inicio</button><h1>Registra tus dispositivos</h1><FormRegistro interno={false} datos={datos} onGuardar={terminarRegistro}/></main>}
    {pantalla==='comprobante'&&recibo&&<main className="pag-interior contenedor narrow">
      <div className={recibo.destinatario===null?'panel resultado':'panel resultado recibo-publico'}>
        <div className="resultado-icon" aria-hidden="true">✓</div>
        <h1>¡Inscripción exitosa!</h1>
        {recibo.destinatario!==null?<section className="confirmacion" role="status">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>
          </svg>
          <p>Se ha generado una confirmación de inscripción para {recibo.destinatario}</p>
        </section>:<p>La inscripción quedó guardada. Puedes volver a tu panel o registrar otro cliente.</p>}
        {recibo.destinatario!==null?<ul className="equipos-inscritos">
          {recibo.ordenes.map(({id,marca,modelo})=><li key={id}>{marca} {modelo}</li>)}
        </ul>:<div className="codigos">{recibo.ordenes.map(({id,marca,modelo})=>
          <div className="codigo" key={id}>
            <div><h2>{marca} {modelo}</h2><span>Código de atención</span> <strong>{id}</strong>
              {recibo.destinatario===null&&<small className="tabla-secundaria">Pendiente de asignación</small>}
            </div>
            <button className="boton boton-outline boton-small" aria-label={`Copiar código de ${marca} ${modelo}`} onClick={()=>void navigator.clipboard?.writeText(id)}>Copiar</button>
          </div>)}</div>}
        {recibo.destinatario!==null&&<p className="instrucciones-recepcion">Presenta tu RUT al entregar los dispositivos en recepción.</p>}
        <div className="fila-botones"><button className="boton boton-rojo" onClick={()=>navegar(sesion?'panel':'inicio')}>{sesion?'Volver al panel':'Continuar'}</button>{sesion&&sesion.rol!=='alumno'&&<button className="boton boton-outline" onClick={()=>{setTab('registro');navegar('panel')}}>Registrar otro cliente</button>}</div></div></main>}
    {pantalla==='consulta'&&<main className="pag-interior contenedor narrow"><Titulo kicker="CONSULTAR SOLICITUD" titulo="Estado de mi equipo" descripcion="Para consultar, ingresa el código de orden y el RUT registrado."/><form className="panel panel-form" onSubmit={consultar}><Campo titulo="Código de atención" obligatorio><input maxLength={25} value={codigoConsulta} onChange={e=>setCodigoConsulta(e.target.value)} placeholder="OT-..."/></Campo><Campo titulo="RUT" obligatorio><input value={rutConsulta} maxLength={16} onChange={e=>setRutConsulta(e.target.value)} placeholder="12.345.678-5"/></Campo>{consultaError&&<div role="alert" className="error">{consultaError}</div>}<button type="submit" className="boton boton-rojo boton-bloque">Consultar estado</button></form>{consultaId&&(()=>{const eq=datos.equipos.find(e=>e.id===consultaId);return eq?<div className="panel panel-tab seguimiento"><h2>{eq.marca} {eq.modelo}</h2><EstadoChip estado={eq.estado}/><p>Orden: {eq.id}</p><ServicioChips servicios={eq.serviciosSolicitados}/>{eq.correoSimulado&&<p className="subtexto">Se registró un aviso de retiro en la demostración.</p>}</div>:null;})()}</main>}
    {pantalla==='login'&&<main className="pag-interior contenedor login-wrapper"><div className="panel login-panel"><div className="login-avatar">◇</div><span className="mini-label">ACCESO DEL PERSONAL</span><h1>Iniciar sesión</h1><p>Un único formulario para recepcionista, profesor y estudiante. La vista se abre según las credenciales ingresadas.</p><Aviso>Accesos de demostración visibles en el código. No son autenticación segura ni están vinculados a INACAP.</Aviso><form className="login-form" onSubmit={entrar}><Campo titulo="Usuario" obligatorio><input value={loginUsuario} onChange={e=>setLoginUsuario(e.target.value)} placeholder="Correo o ID de estudiante" autoComplete="username" required/></Campo><Campo titulo="Contraseña" obligatorio><input type="password" value={loginClave} onChange={e=>setLoginClave(e.target.value)} autoComplete="current-password" required/></Campo>{loginError&&<div className="error" role="alert">{loginError}</div>}<button type="submit" className="boton boton-rojo boton-bloque">Ingresar a mi panel →</button></form><button className="enlace-volver" onClick={()=>navegar('inicio')}>← Volver al sitio público</button></div></main>}

    {pantalla==='panel'&&sesion&&<main className={gestion?'dashboard contenedor recepcion':sesion.rol==='alumno'?'dashboard contenedor alumno':'dashboard contenedor'}><div className="dashboard-encabezado"><div><span className="mini-label">{sesion.rol==='profesor'?'ADMINISTRACIÓN':sesion.rol==='recepcionista'?'RECEPCIÓN DE EQUIPOS':'ÁREA DE MANTENIMIENTO'}</span><h1>Hola, {sesion.nombre.split(' ')[0]} 👋</h1>{!gestion&&sesion.rol!=='alumno'&&<p>{sesion.rol==='profesor'?'Supervisa atenciones, busca por nombre o RUT y gestiona plantillas.':sesion.rol==='recepcionista'?'Recibe equipos, abre el QR, registra propietarios y asigna estudiantes.':'Revisa tus órdenes, registra lo que informa el cliente y completa las verificaciones.'}</p>}</div>{['recepcionista','profesor'].includes(sesion.rol)&&<button className="boton boton-rojo" onClick={()=>{setTab('registro');setFichaId(null)}}>＋ Registro presencial</button>}</div>
    {sesion.rol!=='alumno'?<>
      <IndicadoresEquipos equipos={datos.equipos}/>
      <div className="tabs"><button className={tab==='equipos'?'tab active':'tab'} onClick={()=>{setTab('equipos');setFichaId(null)}}>Dispositivos y clientes</button><button className={tab==="asignacion"?"tab active":"tab"} onClick={()=>{setTab("asignacion");setFichaId(null)}}>Asignación de equipos</button>
      <button className={tab==='registro'?'tab active':'tab'} onClick={()=>setTab('registro')}>Registro presencial</button>{sesion.rol==='recepcionista'&&<button className={tab==='qr'?'tab active':'tab'} onClick={()=>setTab('qr')}>Mostrar QR</button>}
      {sesion.rol==='profesor'&&<><button className={tab==='plantillas'?'tab active':'tab'} onClick={()=>setTab('plantillas')}>Checklists</button><button className={tab==='estudiantes'?'tab active':'tab'} onClick={()=>setTab('estudiantes')}>Estudiantes</button><button className={tab==='historial'?'tab active':'tab'} onClick={()=>setTab('historial')}>Historial de atenciones</button></>}
      </div>
      {tab==="asignacion"&&<section className="panel panel-tab">
        <div className="filtros">
          <input type="search" aria-label="Buscar por nombre, RUT o dispositivo" placeholder="Nombre, RUT o dispositivo" value={busquedaAsignacion} onChange={e=>setBusquedaAsignacion(e.target.value)}/>
        </div>
        <Tabla recepcion datos={datos} equipos={pendientesAsignacion(datos,busquedaAsignacion)} ver={id=>{setTab("equipos");abrirFicha(id)}} rapida={asignarRapido}/></section>}
      {tab==='registro'&&<div className="panel panel-tab"><h2>Registro presencial</h2><FormRegistro key="recepcion" interno actor={sesion.nombre} datos={datos} onGuardar={terminarRegistro}/></div>}
      {tab==='qr'&&sesion.rol==='recepcionista'&&<div className="panel panel-tab"><h2>QR para clientes</h2><p className="subtexto">Muestra el QR en la entrada o comparte el enlace al formulario público.</p><QrRegistro/></div>}
      {tab==='equipos'&&<div className="panel panel-tab">
        <div className="filtros filtros-atencion">
          <input type="search" value={busqueda} aria-label="Buscar por nombre, RUT, marca o modelo" onChange={e=>{setBusqueda(e.target.value);setFichaId(null)}} placeholder="Nombre, RUT, marca o modelo"/>
          <select value={filtro} aria-label="Filtrar por estado" onChange={e=>{setFiltro(e.target.value as Filtro);setFichaId(null)}}>{FILTROS.map(f=><option key={f.id} value={f.id}>{f.nombre}</option>)}</select>
          <FiltrosAtencion datos={datos} alumno={filtroAlumno} servicio={filtroServicio} cambiar={(a,s)=>{setFiltroAlumno(a);setFiltroServicio(s);setFichaId(null)}}/>
        </div>
        <div className="filtros-resumen"><span role="status">Mostrando <strong>{listado.length}</strong> de {datos.equipos.length} dispositivos.</span><button className="limpiar-filtros" onClick={limpiarFiltros}>Limpiar filtros ×</button></div>
        <Tabla equipos={[...listado].reverse()} datos={datos} ver={abrirFicha} recepcion={recepcion} recibir={recepcion?recibir:undefined} rapida={recepcion?undefined:asignarRapido}/>
        {ficha&&<section className="detalle" aria-label="Ficha de atención"><div className="fila-entre wrap"><div><span className="mini-label">ORDEN {ficha.id}</span><h2>{ficha.marca} {ficha.modelo}</h2><ServicioChips servicios={ficha.serviciosSolicitados}/></div><button className="boton boton-outline boton-small" onClick={()=>setFichaId(null)}>Cerrar ficha ×</button></div>
          <div className="detalle-grid"><div><strong>Propietario</strong><span>{propFicha?.nombre||'—'}</span></div><div><strong>RUT</strong><span>{propFicha?.rut||'—'}</span></div><div><strong>Teléfono</strong><span>{propFicha?.telefono||'—'}</span></div><div><strong>Correo</strong><span>{propFicha?.correo||'No registrado'}</span></div><div><strong>Estado</strong><EstadoChip recepcion={recepcion} estado={ficha.estado}/></div><div><strong>Estudiante</strong><span>{datos.estudiantes.find(a=>a.id===ficha.tecnicoId)?.nombre||'Sin asignar'}</span></div></div>
          {ficha.detalle&&<p className="detalle-problema"><strong>Problema informado en el registro:</strong> {ficha.detalle}</p>}
          {ficha.estado==='registrado'&&<div className="caja-accion"><h3>Recepcionar dispositivo</h3><p>Confirma que el equipo se entregó presencialmente antes de asignarlo.</p><button className="boton boton-rojo" onClick={()=>recibir(ficha)}>Confirmar recepción</button></div>}
          {!recepcion&&ficha.estado==='recepcionado'&&<div className="asignar"><h3>Asignar a estudiante</h3><p>Escribe parte del nombre o apellido del alumno. La asignación aparecerá en su cuenta.</p><SelectorAlumno key={ficha.id} equipo={ficha} datos={datos} value={alumnoElegido} onChange={setAlumnoElegido}/>

            <button className="boton boton-rojo" disabled={!alumnoElegido} onClick={()=>asignarRapido(ficha,alumnoElegido)}>Confirmar asignación</button></div>}
          {ficha.relatoCliente&&<div className="observaciones-admin"><h3>Relato del cliente registrado por el alumno</h3><p>{ficha.relatoCliente}</p></div>}{ficha.iniciales&&<p>Observaciones generales iniciales · {ficha.iniciales}</p>}
          {ficha.respuestas.length>0&&<div className="observaciones-admin"><h3>Checklist técnico</h3><ServicioChips servicios={ficha.serviciosTecnicos}/><div className="tabla-wrapper"><table className="tabla"><thead><tr><th>Actividad</th><th>Resultado</th><th>Observación</th></tr></thead><tbody>{ficha.respuestas.map(r=><tr key={r.id}><td>{r.tarea}<small className="tabla-secundaria">{tituloGrupo(r)}</small></td><td>{r.resultado==='si'?'Sí':r.resultado==='no'?'No':r.resultado==='no_aplica'?'No aplica':'Pendiente'}</td><td>{r.observacion||'—'}</td></tr>)}</tbody></table></div></div>}
          {ficha.observaciones&&<div className="observaciones-admin"><h3>Observación final</h3><p>{ficha.observaciones}</p></div>}
          {ficha.correoSimulado&&<div className="alerta-informativa">
            <strong>Aviso preparado en simulación, sin envío automático</strong>
            <p>{ficha.correoSimulado.destinatario} · {fechaLegible(ficha.correoSimulado.fecha)}</p>
            <p>{ficha.correoSimulado.mensaje}</p>
          </div>}
          {ficha.encuestaRespondida&&<div className="observaciones-admin"><h3>Encuesta de satisfacción</h3>
            <p>{ficha.encuestaRespondida.calificacion}/5 · {fechaLegible(ficha.encuestaRespondida.fecha)}</p>
            <p>{ficha.encuestaRespondida.comentario}</p>
          </div>}
          {ficha.estado==='revision'&&sesion.rol==='profesor'&&<div className="caja-accion"><h3>Orden heredada de la versión anterior</h3><p>La ficha quedó pendiente de revisión. Puedes aprobarla para continuar el flujo.</p><button className="boton boton-rojo" onClick={()=>cambiarEquipo(ficha.id,x=>evento(x,sesion.nombre,'Revisión aprobada','listo'))}>Aprobar revisión</button></div>}
          {ficha.estado==="notificado"&&!ficha.finalizada&&<p>Pendiente de cierre técnico del alumno.</p>}{ficha.estado==='notificado'&&ficha.finalizada&&sesion.rol==='profesor'&&<p>{ficha.pruebaConjuntaEn?'Entrega física pendiente.':'Prueba conjunta pendiente.'}</p>}
          {sesion.rol==='profesor'&&['registrado','recepcionado'].includes(ficha.estado)&&<div className="administrar-registro"><h3>Corrección de datos</h3><p className="subtexto">Actualiza modelo y serie antes de asignar. El cambio queda en el historial.</p><div className="dos-columnas"><Campo titulo="Modelo corregido"><input value={nombreEditar} onChange={e=>setNombreEditar(e.target.value)} placeholder={ficha.modelo}/></Campo><Campo titulo="Número de serie"><input value={serieEditar} onChange={e=>setSerieEditar(e.target.value)} placeholder={ficha.serie||'Opcional'}/></Campo></div><button className="boton boton-outline" onClick={()=>editarEquipo(ficha)}>Guardar corrección</button></div>}
          {sesion.rol==='profesor'&&puedeAnular(ficha)&&<div className="administrar-registro zona-peligro"><h3>Anular registro</h3><p>El registro no se borra y queda trazabilidad del motivo.</p>{anularId!==ficha.id?<button className="boton boton-peligro boton-small" onClick={()=>setAnularId(ficha.id)}>Anular registro</button>:<><Campo titulo="Motivo"><textarea maxLength={200} value={motivoAnular} onChange={e=>setMotivoAnular(e.target.value)} placeholder="Ej. inscripción duplicada..."/></Campo><div className="fila-botones"><button className="boton boton-peligro" onClick={()=>anular(ficha)}>Confirmar anulación</button><button className="boton boton-outline" onClick={()=>setAnularId(null)}>Cancelar</button></div></>}</div>}
          <h3 className="historial-titulo">Historial de acciones</h3><div className="historial">{(ficha.historial||[]).slice().reverse().map((h,i)=><div key={i}><span>●</span><p><strong>{h.descripcion}</strong><small>{fechaLegible(h.fecha)} · {h.actor}</small></p></div>)}</div>
        </section>}
      </div>}
      {tab==="estudiantes"&&sesion.rol==="profesor"&&<Estudiantes datos={datos} guardar={guardar}/>}
      {tab==='plantillas'&&sesion.rol==='profesor'&&<div className="panel panel-tab"><h2>Plantillas de checklist configurables</h2><p className="subtexto">Puedes agregar o quitar actividades. Las respuestas guardadas de cada equipo conservan una copia de las tareas originales.</p><div className="plantillas-selector"><label className="etiqueta">Mantenimiento</label><select value={plantillaActiva} onChange={e=>setPlantillaActiva(e.target.value as Servicio)}>{SERVICIOS.map(s=><option value={s} key={s}>{NOMBRE_SERVICIO[s]}</option>)}</select></div><div className="lista-plantilla">{datos.plantillas[plantillaActiva].map((x,i)=><div className="tarea-plantilla" key={i}><span>{i+1}. {x}</span><button onClick={()=>{if(datos.plantillas[plantillaActiva].length<=1){setAviso('Cada plantilla debe tener al menos una actividad.');return;}guardar({...datos,plantillas:{...datos.plantillas,[plantillaActiva]:datos.plantillas[plantillaActiva].filter((_,j)=>j!==i)}})}}>Quitar</button></div>)}</div><div className="agregar-plantilla"><input value={nuevaTarea} maxLength={120} onChange={e=>setNuevaTarea(e.target.value)} placeholder="Escribe nueva actividad..."/><button className="boton boton-rojo" onClick={()=>{const t=nuevaTarea.trim();if(t.length<5){setAviso('La tarea debe tener al menos 5 caracteres.');return;}if(datos.plantillas[plantillaActiva].some(x=>x.toLowerCase()===t.toLowerCase())){setAviso('Esa tarea ya existe.');return;}if(guardar({...datos,plantillas:{...datos.plantillas,[plantillaActiva]:[...datos.plantillas[plantillaActiva],t]}}))setNuevaTarea('')}}>Agregar</button></div></div>}
      {tab==='historial'&&sesion.rol==='profesor'&&<HistorialAtenciones datos={datos}/>}
      {tab==='historial'&&sesion.rol==='profesor'&&version!==null&&<button className="boton" onClick={()=>descargarDatos(version)}>Descargar respaldo local (incluye datos y credenciales de demostración)</button>}
    </>:<>
      <div className="metricas"><Tarjeta titulo="MIS ÓRDENES" valor={equiposAlumno.length}/><Tarjeta titulo="POR COMENZAR" valor={equiposAlumno.filter(e=>e.estado==='asignado').length}/><Tarjeta titulo="EN MANTENIMIENTO" valor={equiposAlumno.filter(e=>e.estado==='en_mantenimiento').length}/><Tarjeta titulo="ENTREGADAS" valor={equiposAlumno.filter(e=>e.estado==='entregado').length}/></div>
      <div className="tabs tabs-tecnico" aria-label="Navegación técnica"><button className={tabAlumno==='equipos'?'tab active':'tab'} onClick={()=>setTabAlumno('equipos')}>Mis equipos</button><button className={tabAlumno==='ficha'?'tab active':'tab'} disabled={!ficha||ficha.tecnicoId!==sesion.id} onClick={()=>setTabAlumno('ficha')}>Ficha y checklist</button><button className={tabAlumno==='historial'?'tab active':'tab'} onClick={()=>setTabAlumno('historial')}>Historial</button></div>
      {tabAlumno!=='ficha'&&<div className="panel panel-tab"><div className="mis-ordenes">{equiposAlumno.filter(e=>tabAlumno==='historial'?e.estado==='entregado':e.estado!=='entregado').map(e=><button key={e.id} className={`orden-card ${fichaId===e.id?'orden-card-activa':''}`} onClick={()=>{setFichaId(e.id);setTabAlumno('ficha');setAviso('')}}>{tabAlumno==='historial'&&<small className="mini-label">{e.id}</small>}<strong>{e.marca} {e.modelo}</strong><span className="chips">{e.serviciosSolicitados.map(s=><span className="chip" key={s}>{NOMBRE_SERVICIO[s]}</span>)}</span><EstadoChip estado={e.estado}/>{e.estado==='notificado'&&<small>{!e.finalizada?'Informe pendiente':e.pruebaConjuntaEn?'Entrega pendiente':'Prueba conjunta pendiente'}</small>}<span className="enlace-accion">Abrir ficha →</span></button>)}</div>{!equiposAlumno.some(e=>tabAlumno==='historial'?e.estado==='entregado':e.estado!=='entregado')&&<div className="sin-registros">{tabAlumno==='equipos'?'No tienes equipos pendientes. Recepción puede asignarte una orden.':'Todavía no tienes órdenes entregadas.'}</div>}</div>}
      {tabAlumno==='ficha'&&ficha&&ficha.tecnicoId===sesion.id&&ficha.estado!=='anulado'&&<div className="panel panel-tab ficha-tecnica-v6"><div className="fila-entre wrap"><div><span className="mini-label">FICHA TÉCNICA · {ficha.id}</span><h2>{ficha.marca} {ficha.modelo}</h2><EstadoChip estado={ficha.estado}/></div><button className="boton boton-outline boton-small" onClick={()=>setTabAlumno('equipos')}>← Mis equipos</button></div>
        <div className="datos-solicitud"><h3>Servicios solicitados por el cliente</h3><ServicioChips servicios={ficha.serviciosSolicitados}/><p><strong>Problema informado al inscribirse:</strong> {ficha.detalle||'Sin detalles adicionales.'}</p></div>
        {['asignado','en_mantenimiento','listo'].includes(ficha.estado)&&<ContactoCliente key={ficha.id} equipo={ficha} prop={propFicha} onRegistrar={canal=>registrarContacto(ficha,canal)}/>}
        {['asignado','en_mantenimiento'].includes(ficha.estado)&&<div className="caja-accion"><h3>Relato inicial del cliente</h3><p>Registra lo que explica el propietario al entregar el equipo. Mínimo 10 caracteres.</p><Campo titulo="Observación inicial"><textarea rows={3} maxLength={1000} value={ficha.relatoCliente} onChange={e=>cambiarEquipo(ficha.id,x=>({...x,relatoCliente:e.target.value}))} placeholder="El cliente explica que..."/></Campo><Campo titulo="Observaciones generales iniciales"><textarea rows={3} maxLength={1500} value={ficha.iniciales||""} onChange={e=>cambiarEquipo(ficha.id,x=>({...x,iniciales:e.target.value}))}/></Campo>{ficha.estado==='asignado'&&<button className="boton boton-rojo" disabled={ficha.relatoCliente.trim().length<10} onClick={()=>iniciarAtencion(ficha)}>Iniciar mantenimiento y abrir checklist</button>}</div>}
        {ficha.estado==='en_mantenimiento'&&<><div className="caja-accion"><p>El checklist básico se carga automáticamente. Agrega especialidades según tu diagnóstico, incluso si el cliente no las solicitó.</p><ControlServicio modo="tecnico" seleccionados={ficha.serviciosTecnicos} alCambiar={v=>elegirServiciosTecnicos(ficha,v)}/></div>
        <ChecklistTecnico key={ficha.id} equipo={ficha} onRespuesta={(id,c)=>cambiarRespuesta(ficha,id,c)}/>
        <div className="caja-accion"><div className="fila-botones"><button className="boton boton-rojo" disabled={!respuestasValidas(ficha.respuestas)||ficha.relatoCliente.trim().length<10} onClick={()=>finalizarAtencion(ficha)}>Finalizar checklist</button><button className="boton boton-outline" onClick={()=>{if(guardar(datos))setTabAlumno('equipos')}}>Guardar y volver</button></div><small className="subtexto">Los cambios se guardan localmente al editar cada campo.</small></div></>}
        {ficha.estado==='listo'&&<div className="caja-accion aviso-retiro"><h3>Equipo listo para retirar</h3><div className="mensaje-preview">Estimado/a cliente: el mantenimiento de su equipo {ficha.marca} {ficha.modelo} ha finalizado. Puede retirarlo en la Clínica del PC de INACAP. Gracias por participar. Se incluirá una encuesta de satisfacción.</div><p>El botón registra el aviso y genera la encuesta de demostración, sin enviar un correo ni WhatsApp real.</p><button className="boton boton-rojo" onClick={()=>notificar(ficha)}>Simular aviso de equipo listo ↗</button></div>}
        {['notificado','entregado'].includes(ficha.estado)&&<div className="alerta-informativa"><strong>{ficha.estado==='entregado'?'Equipo entregado y atención cerrada.':'Aviso de retiro registrado (simulación).'}</strong> {ficha.correoSimulado?.canal==='correo_simulado'?'No se envió correo real.':'No se registró un destinatario de correo.'}{ficha.correoSimulado?.encuestaUrl&&<div className="fila-botones"><button className="boton boton-outline boton-small" onClick={()=>void navigator.clipboard?.writeText(ficha.correoSimulado!.encuestaUrl)}>Copiar enlace de encuesta</button></div>}</div>}
        {ficha.estado==="notificado"&&!ficha.finalizada&&        <div className="caja-accion"><h3>Observaciones generales finales</h3><p>Describe lo realizado, lo que no se pudo hacer y recomendaciones. Mínimo 15 caracteres.</p><Campo titulo="Observación final"><textarea rows={5} maxLength={1500} value={ficha.observaciones} onChange={e=>cambiarEquipo(ficha.id,x=>({...x,observaciones:e.target.value}))} placeholder="Se completó la revisión..."/></Campo><button className="boton boton-rojo" disabled={ficha.observaciones.trim().length<15} onClick={()=>cambiarEquipo(ficha.id,x=>finalizarTecnica(x,sesion))}>Finalizar atención técnica</button></div>}{ficha.finalizada&&<p>Atención técnica finalizada.</p>}
        {!['asignado','en_mantenimiento'].includes(ficha.estado)&&<div className="informe-alumno">
          <h3>Informe técnico guardado</h3>
          <section>
            <h4>Observaciones iniciales</h4>
            <p><strong>Relato del cliente</strong>{ficha.relatoCliente||'Sin registro previo'}</p>
            <p><strong>Observaciones generales iniciales</strong>{ficha.iniciales||'Sin registro'}</p>
          </section>
          <section>
            <h4>Observaciones posteriores al checklist</h4>
            <div className="tabla-wrapper"><table className="tabla tabla-informe"><thead><tr><th>Actividad</th><th>Resultado</th><th>Observación</th></tr></thead><tbody>{ficha.respuestas.map(r=><tr key={r.id}><td>{r.tarea}<small className="tabla-secundaria">{tituloGrupo(r)}</small></td><td>{r.resultado==='si'?'Sí':r.resultado==='no'?'No':r.resultado==='no_aplica'?'N/A':'Pendiente'}</td><td>{r.observacion||'—'}</td></tr>)}</tbody></table></div>
          </section>
          {ficha.finalizada&&<section className="informe-cierre">
            <h4>Informe final</h4>
            <p>{ficha.observaciones||'Sin registro'}</p>
          </section>}
        </div>}
        {ficha.estado!=='entregado'&&<div className="caja-accion">
          <h3>Entrega al propietario</h3>
          {!ficha.finalizada?<p>Finaliza el checklist, registra el aviso de retiro y completa el informe final para continuar.</p>
            :ficha.pruebaConjuntaEn?<p>Prueba conjunta confirmada. Registra la entrega cuando el propietario reciba el equipo.</p>
            :<p>Prueba el equipo junto con el propietario antes de entregarlo.</p>}
          <div className="fila-botones">
            {!ficha.pruebaConjuntaEn&&<button className="boton boton-outline" disabled={!puedeConfirmarPrueba(ficha,sesion)}
              onClick={()=>cambiarEquipo(ficha.id,x=>confirmarPrueba(x,sesion))}>Confirmar prueba conjunta</button>}
            <button className="boton boton-rojo" disabled={!entregable(ficha,sesion)}
              onClick={()=>cambiarEquipo(ficha.id,x=>registrarEntrega(x,sesion))}>Confirmar entrega</button>
          </div>
        </div>}
        <h3 className="historial-titulo">Historial de la orden</h3><div className="historial">{ficha.historial.slice().reverse().map((h,i)=><div key={i}><span>●</span><p><strong>{h.descripcion.replace(/preparados para [^ ]+ \(simulación, no enviado\)/,'preparados (simulación, no enviado)')}</strong><small>{fechaLegible(h.fecha)} · {h.actor}</small></p></div>)}</div>
      </div>}

    </>}
    {aviso&&<div className="error aviso-general" role="alert">{aviso}</div>}
    </main>}

    {pantalla==='encuesta'&&<main className="pag-interior contenedor narrow"><Titulo kicker="ENCUESTA DE SATISFACCIÓN" titulo="Tu opinión nos ayuda" descripcion="Evaluación de atención de la Clínica del PC. Esta encuesta es solo una demostración local."/>{!equipoEncuesta?<div className="panel panel-form"><p>Este enlace de encuesta no existe en los registros de este navegador.</p></div>:equipoEncuesta.encuestaRespondida||encuestaCompleta?<div className="panel panel-form"><h2>¡Gracias por responder!</h2><p>Tu opinión quedó registrada en esta demostración.</p></div>:<form className="panel panel-form" onSubmit={enviarEncuesta}><p>{equipoEncuesta.marca} {equipoEncuesta.modelo}</p><Campo titulo="¿Cómo calificarías la atención?" obligatorio><select value={puntaje} onChange={e=>setPuntaje(Number(e.target.value))}>{[5,4,3,2,1].map(x=><option key={x} value={x}>{x} de 5</option>)}</select></Campo><Campo titulo="Comentario opcional"><textarea value={encuestaNota} onChange={e=>setEncuestaNota(e.target.value)} rows={3} maxLength={500}/></Campo><button type="submit" className="boton boton-rojo boton-bloque">Enviar encuesta de demostración</button></form>}</main>}
    <footer className="footer"><div className="contenedor footer-interior"><span>Clínica del PC <strong>· INACAP</strong></span><p>Prototipo académico</p></div></footer>
  </div>;
}
