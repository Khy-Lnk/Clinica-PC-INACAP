import test from 'node:test'
import assert from 'node:assert/strict'
import { estudiantesPorCarga, conflicto } from '../src/gestion.ts'
import { actualizarEspecializados, agregarActividad, editarActividad, seccionesChecklist,
  respuestasValidas, crearCorreoDemo, enlaceContacto } from '../src/clinica.ts'
import { PLANTILLAS_BASE, guardarDatos, leerDatos } from '../src/store.ts'

test('ordena por carga activa sin excluir por cantidad y mantiene el bloqueo por RUT',()=>{
  const estudiantes=['Ana','Beto','Camila','Diego'].map((nombre,id)=>({id,nombre,activo:id!==3}))
  const equipos=Array.from({length:12},(_,i)=>({tecnicoId:0,propietarioId:i+1,estado:'asignado'}))
  equipos.push({tecnicoId:1,estado:'revision'},{tecnicoId:2,estado:'entregado'},{tecnicoId:2,estado:'anulado'})
  const propietarios=[{id:1,rut:'12.345.678-5'},{id:13,rut:'123456785'}]
  const datos={estudiantes,equipos,propietarios}
  assert.deepEqual(estudiantesPorCarga(datos).map(a=>[a.nombre,a.carga]),[['Camila',0],['Beto',1],['Ana',12]])
  assert.ok(conflicto(datos,{propietarioId:13},0))
  assert.equal(conflicto(datos,{propietarioId:14},0),false)
})

test('avance por sección, tareas antiguas y personalizadas sobreviven al guardado',()=>{
  let respuestas=actualizarEspecializados([],['fisica','formateo','logica'],PLANTILLAS_BASE)
  respuestas=agregarActividad(respuestas,'Actividad antigua','vieja')
  respuestas=respuestas.map(r=>({...r,resultado:'si'}))
  respuestas=agregarActividad(respuestas,'Probar bisagra','nueva','fisica')
  respuestas=editarActividad(respuestas,'nueva','Probar ambas bisagras')
  respuestas.at(-1).observacion='Revisar al cierre'
  let raw=null
  globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>{raw=v}}
  assert.equal(guardarDatos({propietarios:[],equipos:[{id:'OT-01',estado:'en_mantenimiento',respuestas,serviciosTecnicos:['fisica','formateo','logica']}]}),true)
  const guardadas=leerDatos().equipos[0].respuestas
  assert.deepEqual(guardadas,respuestas)
  const grupos=seccionesChecklist(guardadas)
  assert.deepEqual(grupos.map(g=>g.seccion),['basico','formateo','logica','fisica'])
  assert.equal(grupos[0].tareas.at(-1).id,'vieja')
  assert.equal(grupos[3].completas,grupos[3].tareas.length-1)
  assert.equal(grupos[3].tareas.at(-1).id,'nueva')
  assert.equal(respuestasValidas(guardadas),false)
  guardadas.at(-1).resultado='no_aplica'
  assert.ok(respuestasValidas(guardadas))
  assert.ok(seccionesChecklist(guardadas).every(g=>g.completas===g.tareas.length))
})

test('los mensajes identifican el dispositivo y conservan el texto editado',()=>{
  const equipo={id:'OT-123',marca:'Marca',modelo:'Modelo 2'}
  const mensaje='Consulta sobre Marca Modelo 2\n¿Puede confirmar? & gracias'
  const correo='ana+demo@example.invalid'
  const email=new URL(enlaceContacto('Correo',correo,mensaje,'Marca Modelo 2'))
  assert.equal(decodeURIComponent(email.pathname),correo)
  assert.match(email.searchParams.get('subject'),/Marca Modelo 2/)
  assert.equal(email.searchParams.get('body'),mensaje)
  const wa=new URL(enlaceContacto('WhatsApp','+56 9 1234 5678',mensaje,'Marca Modelo 2'))
  assert.equal(wa.pathname,'/56912345678')
  assert.equal(wa.searchParams.get('text'),mensaje)
  const aviso=crearCorreoDemo(equipo,correo,'https://example.invalid/?encuesta=token')
  for(const texto of [aviso.asunto,aviso.mensaje]){
    assert.match(texto,/Marca Modelo 2/)
    assert.ok(!texto.includes(equipo.id))
  }
})
