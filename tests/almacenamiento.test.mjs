import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA_KEY, cargarDatos, guardarDatos, leerDatos, restaurarDatos } from '../src/store.ts';

const roto = '{"propietarios":[';
const vacio = {propietarios:[], equipos:[]};
const anterior = JSON.stringify({
  propietarios:[{id:'p1',nombre:'Persona Demo',rut:'00.000.000-0'}],
  equipos:[{id:'OT-1',propietarioId:'p1',estado:'registrado',servicio:'fisica'}]
});

function aislar(t, texto) {
  const previo = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const mapa = new Map(texto === null ? [] : [[DATA_KEY,texto]]);
  const storage = {
    getItem: k => mapa.get(k) ?? null,
    setItem: (k,v) => mapa.set(k,v)
  };
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
  t.after(() => {
    if (previo) Object.defineProperty(globalThis,'localStorage',previo);
    else delete globalThis.localStorage;
  });
  return {mapa,storage};
}

test('H-02 solo una clave ausente inicializa sin escribir', t => {
  const {mapa} = aislar(t,null);
  const {datos,original} = cargarDatos();
  assert.equal(original,null);
  assert.deepEqual(datos.equipos,[]);
  assert.equal(mapa.size,0);
  assert.equal(guardarDatos(datos,original),true);
  assert.deepEqual(leerDatos(),datos);
});

test('H-02 informa contenido ilegible y bloquea escrituras', t => {
  const {mapa} = aislar(t,null);
  for (const texto of [roto,'','null','[]','{"propietarios":[{"id":"p1"}]}',
    ...[{equipos:[null]},{equipos:[{}]},{propietarios:[{}]},{estudiantes:{}},
      {plantillas:{logica:42}},{equipos:[{id:'a',estado:'registrado',historial:{}}]}]
      .map(d=>JSON.stringify({...vacio,...d}))]) {
    mapa.set(DATA_KEY,texto);
    assert.deepEqual(cargarDatos(),{error:'contenido',original:texto});
    assert.throws(leerDatos);
    assert.equal(guardarDatos(vacio),false);
    assert.equal(mapa.get(DATA_KEY),texto);
  }
});

test('H-02 acceso bloqueado y reintento sin pérdida', t => {
  const {storage,mapa} = aislar(t,anterior);
  const leer = storage.getItem;
  storage.getItem = () => {throw Error('Acceso denegado')};
  assert.deepEqual(cargarDatos(),{error:'acceso'});
  assert.equal(guardarDatos(vacio),false);
  storage.getItem = leer;
  assert.equal(leerDatos().equipos[0].id,'OT-1');
  assert.equal(mapa.get(DATA_KEY),anterior);
});

test('H-02 evita pérdidas de registros, cambios externos y escrituras inválidas', t => {
  const {mapa} = aislar(t,anterior);
  const {datos,original} = cargarDatos();
  assert.equal(guardarDatos({...datos,propietarios:[]},original),false);
  assert.equal(guardarDatos({...datos,equipos:[]},original),false);
  assert.equal(guardarDatos({...datos,plantillas:42},original),false);
  assert.equal(mapa.get(DATA_KEY),original);
  for (const texto of [anterior+' ',roto,null]) {
    if (texto === null) mapa.delete(DATA_KEY);
    else mapa.set(DATA_KEY,texto);
    assert.equal(guardarDatos(datos,original),false);
    assert.equal(mapa.get(DATA_KEY) ?? null,texto);
  }
});

test('H-02 restaura una copia antigua conservando el texto original exacto', t => {
  const {mapa} = aislar(t,roto);
  assert.equal(restaurarDatos(roto,anterior),true);
  assert.equal(mapa.size,2);
  assert.equal(mapa.get(DATA_KEY),anterior);
  assert.ok([...mapa].some(([k,v])=>k.startsWith(DATA_KEY+'-original-') && v===roto));
  const datos = leerDatos();
  assert.deepEqual(datos.equipos[0].serviciosSolicitados,['fisica']);
  assert.equal(datos.propietarios[0].rut,'00.000.000-0');
  assert.equal(restaurarDatos(anterior,anterior),false);
});

test('H-02 no restaura copias vacías, dañadas ni sobre datos modificados', t => {
  const {mapa} = aislar(t,roto);
  for (const copia of [roto,'{}',JSON.stringify(vacio)]) {
    assert.equal(restaurarDatos(roto,copia),false);
  }
  assert.equal(restaurarDatos('otro',anterior),false);
  assert.deepEqual([...mapa],[[DATA_KEY,roto]]);
});

test('H-02 cuota agotada al respaldar o restaurar conserva la clave activa', t => {
  const {storage,mapa} = aislar(t,roto);
  for (const fallaEnPrincipal of [false,true]) {
    storage.setItem = (k,v) => {
      if ((k===DATA_KEY)===fallaEnPrincipal) throw Error('Cuota agotada');
      mapa.set(k,v);
    };
    assert.equal(restaurarDatos(roto,anterior),false);
    assert.equal(mapa.get(DATA_KEY),roto);
  }
});
