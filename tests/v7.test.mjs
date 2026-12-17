import test from 'node:test'
import assert from 'node:assert/strict'
import { baja, conflicto, csv, entregable, confirmarPrueba, registrarEntrega, preparar, finalizarTecnica, comprobanteRegistro, errorCorreo } from '../src/gestion.ts'
import { indicadoresEquipos } from '../src/clinica.ts'

test('correo obligatorio y formato en el formulario compartido',()=>{
  for(const valor of ['', '   ', 'ana', '@demo.cl', 'a@b', 'a..b@demo.cl','a@-demo.cl','a@demo..cl','a b@demo.cl','a@b@demo.cl','a@'+ 'b'.repeat(60)+'.'+'c'.repeat(60)+'.cl'])
    assert.ok(errorCorreo(valor),valor)
  assert.equal(errorCorreo(' ana.demo+pc@correo.example.cl '),'')
})
test('el comprobante público asocia cada equipo con su código y muestra el destinatario',()=>{
  const equipos=[{id:'OT-1',marca:'Marca A',modelo:'Uno',serie:'X'},{id:'OT-2',marca:'Marca B',modelo:'Dos'}]
  const recibo=comprobanteRegistro(' demo@example.invalid ',equipos,false)
  assert.equal(recibo.destinatario,'demo@example.invalid')
  assert.deepEqual(recibo.ordenes,[{id:'OT-1',marca:'Marca A',modelo:'Uno'},equipos[1]])
  assert.equal(comprobanteRegistro('demo@example.invalid',equipos,true).destinatario,null)
})
test('solo el alumno asignado puede cerrar tras aviso e informe',()=>{
  const alumno={id:'a1',nombre:'Ana',rol:'alumno'}
  const e={tecnicoId:'a1',estado:'notificado',observaciones:'Informe de prueba',historial:[]}
  for(const cambios of [{estado:'listo'},{observaciones:''},{tecnicoId:'a2'}]){
    const pendiente={...e,...cambios}
    assert.equal(finalizarTecnica(pendiente,alumno),pendiente)
    assert.equal(confirmarPrueba(pendiente,alumno),pendiente)
  }
  const fin=finalizarTecnica(e,alumno)
  assert.equal(registrarEntrega(fin,alumno),fin)
  const probado=confirmarPrueba(fin,alumno)
  assert.ok(probado.pruebaConjuntaEn)
  assert.equal(confirmarPrueba(probado,alumno),probado)
  for(const otro of [{...alumno,id:'a2'},{...alumno,rol:'profesor'},{...alumno,rol:'recepcionista'}]){
    assert.equal(finalizarTecnica(e,otro),e)
    assert.equal(confirmarPrueba(fin,otro),fin)
    assert.equal(registrarEntrega(probado,otro),probado)
  }
  for(const cambios of [{estado:'listo'},{finalizada:false},{observaciones:''}]){
    assert.equal(entregable({...probado,...cambios},alumno),false)
  }
  assert.ok(entregable(probado,alumno))
  const cerrado=registrarEntrega(probado,alumno)
  assert.equal(cerrado.estado,'entregado')
  assert.ok(cerrado.entregadoEn)
  assert.equal(cerrado.observaciones,e.observaciones)
  assert.deepEqual(cerrado.historial.map(h=>h.actor),['Ana','Ana','Ana'])
  assert.equal(registrarEntrega(cerrado,alumno),cerrado)
  assert.equal(indicadoresEquipos([probado]).listos,1)
  assert.equal(indicadoresEquipos([cerrado]).listos,0)
  assert.equal(indicadoresEquipos([cerrado]).entregados,1)
  assert.equal(finalizarTecnica(fin,alumno).historial.length,1)
})
import { autenticar } from '../src/auth-demo.ts'
import { leerDatos, guardarDatos } from '../src/store.ts'

test('importación Excel, validación y credenciales',async()=>{
  const lista=csv('\uFEFFid;nombre;Correo electrónico\r\nA1;Álex Demo;alex@example.invalid\r\nA2;Ana Demo;ana@example.invalid',[])
  assert.notEqual(lista[0].clave,lista[1].clave)
  assert.equal((await autenticar('a1',lista[0].clave,lista)).nombre,'Álex Demo')
  assert.throws(()=>csv('id,nombre,correo\na1,Ana,otra@example.invalid',lista),/ID duplicado/)
  assert.throws(()=>csv('id,nombre,correo\na1,Ana,ana@example.invalid\nA1,Luis,luis@example.invalid',[]),/ID duplicado/)
  assert.throws(()=>preparar([['a3','','ana3@example.invalid']],lista))
  assert.throws(()=>csv('id;nombre',[]))
})
test('migración v6 y persistencia de eliminaciones',async()=>{
  let raw=JSON.stringify({propietarios:[],equipos:[{id:'ot',estado:'notificado',observaciones:'Informe anterior'}]})
  globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>{raw=v}}
  const d=leerDatos()
  assert.equal(d.equipos[0].observaciones,'Informe anterior')
  const alumno={id:'al-01',rol:'alumno',nombre:'Ana'}
  const anterior={...d.equipos[0],tecnicoId:alumno.id,finalizada:true}
  assert.equal(entregable(anterior,alumno),false)
  assert.ok(entregable(confirmarPrueba(anterior,alumno),alumno))
  await autenticar('al-01','AlumnoDemo01!',d.estudiantes)
  guardarDatos({...d,estudiantes:baja(d,'al-01')})
  await assert.rejects(autenticar('al-01','AlumnoDemo01!',leerDatos().estudiantes))
})
test('mismo RUT en otra inscripción, carga activa e historial',async()=>{
  const estudiantes=preparar([['a1','Ana','ana@example.invalid']],[])
  const d={estudiantes,propietarios:[{id:1,rut:'12.345.678-5'},{id:2,rut:'123456785'}],equipos:[{propietarioId:1,estado:'asignado',tecnicoId:'a1'}]}
  assert.ok(conflicto(d,{propietarioId:2},'a1'))
  assert.equal(conflicto(d,{propietarioId:3},'a1'),false)
  assert.throws(()=>baja(d,'a1'))
  d.equipos[0].estado='entregado'
  assert.equal(conflicto(d,{propietarioId:2},'a1'),false)
  const lista=baja(d,'a1')
  assert.equal(lista[0].activo,false)
  await assert.rejects(autenticar('a1',lista[0].clave,lista))
})
