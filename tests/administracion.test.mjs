import test from 'node:test'
import assert from 'node:assert/strict'
import { readSheet } from 'read-excel-file/node'
import { readFile } from 'node:fs/promises'
import { admiteCorreo, baja, cambiarActivo, correoAcceso, csv, editarEstudiante, importarFilas, preparar } from '../src/gestion.ts'
import { fechaEntrega, fichaEntregada, filtrarAtenciones } from '../src/historial.ts'
import { autenticar } from '../src/auth-demo.ts'
import { indicadoresEquipos } from '../src/clinica.ts'

const alumno={id:'al-01',nombre:'Ale Demo',activo:true,clave:'Prueba123!'}
const fecha='2026-12-01T15:00:00Z'
const equipo={id:'OT-987',propietarioId:'p',tecnicoId:alumno.id,estado:'entregado',creadoEn:fecha,
  marca:'Acer',modelo:'Swift',serie:'oculta',serviciosSolicitados:['logica','fisica'],serviciosTecnicos:['fisica'],
  historial:[{actor:'Docente',fecha,descripcion:'Prueba conjunta con el propietario y entrega confirmadas'}],
  respuestas:[{tarea:'Verificar conexiones',resultado:'si',observacion:'Correcto'}],
  correoSimulado:{mensaje:'Aviso ficticio',fecha,destinatario:'demo@example.invalid',asunto:'Equipo listo'},
  encuestaRespondida:{calificacion:4,comentario:'Muy bien',fecha}}
const datos={equipos:[equipo],propietarios:[{id:'p',nombre:'Ana Demo',rut:'12.345.678-5'}],estudiantes:[alumno]}

test('la plantilla Excel real y CSV admiten las mismas columnas y rechazan duplicados',async()=>{
  const filas=await readSheet(await readFile(new URL('../public/estudiantes.xlsx',import.meta.url)))
  const [nuevo]=importarFilas(filas,[])
  assert.equal(nuevo.nombre,'Andrea Demo')
  assert.equal(nuevo.id,'al-100')
  const plantilla=await readFile(new URL('../public/estudiantes.csv',import.meta.url),'utf8')
  assert.equal(nuevo.correo,'andrea.demo@example.invalid')
  assert.equal(csv(plantilla,[])[0].correo,nuevo.correo)
  assert.throws(()=>importarFilas(filas,[nuevo]),/duplicado/)
  assert.throws(()=>importarFilas([...filas,['AL-100','Ana','ana@example.invalid']],[]),/duplicado/)
  assert.throws(()=>csv('id;nombre;correo\nAL-100;Ana;ana@example.invalid',[nuevo]),/duplicado/)
  assert.throws(()=>importarFilas([['nombre','id'],['Ana','al-100']],[]),/encabezados/)
  assert.deepEqual(datos.estudiantes,[alumno])
})

test('alta, edición e importación requieren un único correo válido por estudiante',()=>{
  const cabecera=['ID','Nombre','Correo electrónico']
  for(const correo of ['','  ','ana@demo','a@b.cl,c@d.cl','a@b.cl?cc=otro@demo.cl','a@b.cl\r\nBcc:otro@demo.cl']){
    const fila=['a1','Ana Demo',correo]
    assert.throws(()=>preparar([fila],[]),/correo electrónico/)
    assert.throws(()=>importarFilas([cabecera,fila],[]),/correo electrónico/)
    assert.throws(()=>editarEstudiante([alumno],alumno.id,alumno.nombre,correo),/correo electrónico/)
  }
  assert.throws(()=>csv('id;nombre\na1;Ana',[]),/encabezados/)
  assert.throws(()=>importarFilas([cabecera,['a1','Ana']],[]),/correo electrónico/)
  const filas=[['a1','Ana','ana@example.invalid'],['a2','Luis','ANA@example.invalid']]
  assert.throws(()=>preparar(filas,[]),/duplicado/)
  assert.throws(()=>preparar([filas[1]],preparar([filas[0]],[])),/duplicado/)
})

test('agregar correo a una cuenta antigua conserva sus credenciales y atenciones',async()=>{
  const d={...datos,estudiantes:editarEstudiante(datos.estudiantes,alumno.id,alumno.nombre,' ana@example.invalid ')}
  assert.deepEqual(d.estudiantes[0],{...alumno,correo:'ana@example.invalid'})
  assert.equal((await autenticar(alumno.id,alumno.clave,d.estudiantes)).id,equipo.tecnicoId)
  assert.equal(d.equipos,datos.equipos)
  assert.equal(admiteCorreo(alumno),false)
  assert.equal(admiteCorreo({...d.estudiantes[0],activo:false}),false)
})

test('cada borrador de acceso contiene solo los datos de un alumno y no cambia los registros',()=>{
  const alumnos=preparar([['a1','Ana Pérez','ana+demo@example.invalid'],['b2','Luis Soto','luis@example.invalid']],[])
  const originales=structuredClone(alumnos)
  const url='https://demo.invalid/clinica/?encuesta=anterior#detalle'
  const borradores=alumnos.map(a=>correoAcceso(a,url))
  borradores.forEach((b,i)=>{
    const a=alumnos[i],otro=alumnos[1-i],enlace=new URL(b.enlace)
    assert.equal(enlace.protocol,'mailto:')
    assert.equal(decodeURIComponent(enlace.pathname),a.correo)
    assert.deepEqual([...enlace.searchParams.keys()],['subject','body'])
    assert.equal(enlace.searchParams.get('body'),b.mensaje)
    for(const texto of [a.nombre,'Usuario: '+a.id,a.clave,'https://demo.invalid/clinica/?acceso=1'])assert.ok(b.mensaje.includes(texto))
    for(const texto of [otro.nombre,otro.clave,otro.correo,'encuesta='])assert.ok(!decodeURIComponent(b.enlace).includes(texto))
  })
  assert.deepEqual(alumnos,originales)
  assert.throws(()=>correoAcceso(alumno,url))
})

test('desactivar y reactivar conserva la clave, la baja conserva la referencia histórica',async()=>{
  const inactivos=cambiarActivo(datos,alumno.id,false)
  await assert.rejects(autenticar(alumno.id,alumno.clave,inactivos))
  const activos=cambiarActivo({...datos,estudiantes:inactivos},alumno.id,true)
  assert.equal((await autenticar(alumno.id,alumno.clave,activos)).nombre,alumno.nombre)
  const archivados=baja(datos,alumno.id)
  assert.ok(archivados[0].eliminado)
  assert.ok(fichaEntregada({...datos,estudiantes:archivados},equipo).includes(alumno.nombre))
  await assert.rejects(autenticar(alumno.id,alumno.clave,archivados))
  assert.throws(()=>csv('id,nombre,correo\nAL-01,Ana,ana@example.invalid',archivados),/duplicado/)
  const ocupado={...datos,equipos:[{...equipo,estado:'notificado'}]}
  assert.throws(()=>baja(ocupado,alumno.id),/activas/)
  assert.throws(()=>cambiarActivo(ocupado,alumno.id,false),/activas/)
})

test('filtros combinados por estado, alumno y cualquiera de los mantenimientos solicitados',()=>{
  const d={...datos,equipos:[equipo,{...equipo,id:'otro',tecnicoId:null,estado:'recepcionado'}]}
  for(const q of ['ana','123456785','ACER','swift']){
    assert.deepEqual(filtrarAtenciones(d,q,'cerrados',alumno.id,'fisica'),[equipo])
  }
  for(const q of ['OT-987','oculta'])assert.deepEqual(filtrarAtenciones(d,q,'todos','',''),[])
  assert.equal(filtrarAtenciones(d,'','todos',':sin','logica').length,1)
  assert.equal(filtrarAtenciones(d,'','todos','','formateo').length,0)
  assert.equal(indicadoresEquipos(d.equipos).entregados,1)
})

test('la ficha distingue avisos preparados y encuestas, incluso posteriores a la entrega',()=>{
  const e={...equipo,historial:[...equipo.historial,{fecha:'2026-12-02',descripcion:'Encuesta respondida',actor:'Cliente'}]}
  assert.equal(fechaEntrega(e),fecha)
  assert.equal(fechaEntrega({...e,historial:[]}),undefined)
  const ficha=fichaEntregada(datos,e)
  for(const texto of ['Muy bien','4/5','Correcto','Aviso ficticio','sin envío automático','Ana Demo','Ale Demo'])
    assert.ok(ficha.includes(texto),texto)
})
