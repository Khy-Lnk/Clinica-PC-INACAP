import { useState } from 'react';
import type { FormEvent } from 'react';
import { autenticar } from './auth-demo';
import { interpretarDatos, restaurarDatos } from './store';

export function descargarDatos(texto: string) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([texto], {type:'application/json'}));
  enlace.download = 'clinica-pc-' + Date.now() + '.json';
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

export function Recuperacion({original}: {original?: string}) {
  const [autorizado,setAutorizado] = useState(false);
  const [aviso,setAviso] = useState('');

  async function ingresar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const form = new FormData(evento.currentTarget);
    try {
      const persona = await autenticar(String(form.get('usuario')),String(form.get('clave')));
      if (persona.rol !== 'profesor') throw new Error();
      setAutorizado(true);
      setAviso('');
    } catch { setAviso('Se requiere la cuenta del profesor administrador.'); }
  }

  async function recuperar(archivo: File) {
    if (original === undefined) return;
    setAviso('');
    try {
      const texto = await archivo.text();
      const datos = interpretarDatos(texto);
      if (!datos.propietarios.length && !datos.equipos.length) {
        setAviso('El respaldo no contiene propietarios ni equipos. Selecciona otro archivo.');
        return;
      }
      if (!window.confirm(`¿Restaurar ${datos.propietarios.length} propietarios y ${datos.equipos.length} equipos? Se conservará el original local y se reemplazará todo el contenido activo por el respaldo.`)) return;
      if (restaurarDatos(original,texto)) window.location.reload();
      else setAviso('No se pudo restaurar. Revisa el espacio, los permisos y si otra pestaña cambió los datos. Vuelve a intentar la lectura.');
    } catch { setAviso('No se pudo leer el respaldo. Selecciona un archivo JSON válido de la clínica.'); }
  }

  return <main className="pag-interior contenedor narrow">
    <section className="panel panel-form">
      <h1>Error de almacenamiento local</h1>
      <p role="alert" className="error">{original === undefined
        ? 'El navegador no permitió leer los datos. Revisa los permisos de almacenamiento del sitio.'
        : 'No se pudieron interpretar los datos guardados. El contenido original sigue intacto.'}</p>
      <p>El registro y la edición están bloqueados para proteger los datos. No borres el almacenamiento del sitio.</p>
      <button className="boton boton-rojo" onClick={()=>window.location.reload()}>Reintentar lectura</button>
      {original !== undefined && (autorizado ? <>
        <p>Guarda una copia del original antes de continuar. Puede contener datos personales y credenciales de demostración. Consérvala en un lugar privado.</p>
        <button className="boton" onClick={()=>descargarDatos(original)}>Descargar original</button>
        <label className="campo">Selecciona un respaldo JSON de confianza o una copia reparada
          <input type="file" accept=".json,application/json" onChange={e=>{
            const archivo=e.target.files?.[0];
            e.target.value='';
            if(archivo) void recuperar(archivo);
          }}/>
        </label>
      </> : <form className="panel-form" onSubmit={ingresar}>
        <h2>Recuperación por el profesor</h2>
        <label className="campo">Usuario<input name="usuario" autoComplete="username" required/></label>
        <label className="campo">Contraseña<input name="clave" type="password" autoComplete="current-password" required/></label>
        <button className="boton">Acceder a recuperación</button>
      </form>)}
      {aviso && <p role="alert" className="error">{aviso}</p>}
    </section>
  </main>;
}
