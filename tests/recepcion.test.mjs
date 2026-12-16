import test from 'node:test'
import assert from 'node:assert/strict'
import { indicadoresEquipos, pendientesAsignacion, filtrarEquipos, evento, asignarOrden } from '../src/clinica.ts'

const equipo={id:'OT-123',propietarioId:1,tipo:'notebook',marca:'Lenovo',modelo:'IdeaPad',estado:'registrado',tecnicoId:null,historial:[]}
const datos={propietarios:[{id:1,nombre:'Ana Pérez',rut:'12.345.678-5'}],equipos:[equipo]}

test('recepción física habilita la asignación y asignar retira el equipo',()=>{
  const d={...datos,equipos:[equipo]}
  assert.deepEqual(indicadoresEquipos(d.equipos),{registrados:1,porRecibir:1,porAsignar:0,enAtencion:0,listos:0,entregados:0})
  assert.deepEqual(pendientesAsignacion(d,''),[])
  const recibido=evento(equipo,'Recepción','Entrega física','recepcionado')
  assert.equal(recibido.tecnicoId,null)
  d.equipos=[recibido,{...recibido,id:'OT-2',tecnicoId:'a2'}]
  assert.deepEqual(indicadoresEquipos(d.equipos),{registrados:2,porRecibir:0,porAsignar:1,enAtencion:0,listos:0,entregados:0})
  for(const q of ['','ana','123456785','12.345.678-5','NOTEBOOK','Lenovo IdeaPad','ideapad']){
    assert.deepEqual(pendientesAsignacion(d,q),[recibido])
    assert.deepEqual(filtrarEquipos(datos,q,'pendientes',true),[equipo])
  }
  assert.deepEqual(pendientesAsignacion(d,'OT-123'),[])
  d.equipos[0]=asignarOrden(recibido,{id:'a1',nombre:'Leo',activo:true},'Recepción')
  assert.deepEqual(indicadoresEquipos(d.equipos),{registrados:2,porRecibir:0,porAsignar:0,enAtencion:1,listos:0,entregados:0})
  assert.deepEqual(pendientesAsignacion(d,''),[])
})

test('los indicadores cuentan todos los estados y conservan el total al buscar',()=>{
  const estados=['registrado','recepcionado','recepcionado','asignado','en_mantenimiento','revision','listo','notificado','entregado','anulado']
  const equipos=estados.map((estado,i)=>({...equipo,id:String(i),estado,modelo:'Modelo '+i}))
  const d={...datos,equipos}
  assert.equal(pendientesAsignacion(d,'Modelo 2').length,1)
  assert.equal(filtrarEquipos(d,'','cerrados',true).length,2)
  const totales=indicadoresEquipos(equipos)
  assert.deepEqual(totales,{registrados:9,porRecibir:1,porAsignar:2,enAtencion:3,listos:2,entregados:1})
  assert.equal(totales.porAsignar,pendientesAsignacion(d,'').length)
})
