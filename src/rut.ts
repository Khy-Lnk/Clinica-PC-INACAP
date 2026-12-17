/** Normaliza el RUT y comprueba el dígito verificador mediante módulo 11. */
export function limpiarRut(valor: string): string {
  return valor.replace(/[^0-9kK]/g, '').toUpperCase();
}

export function rutValido(valor: string): boolean {
  const entrada = valor.trim();
  if (!/^(?:\d{7,8}-?|\d{1,2}\.\d{3}\.\d{3}-)[0-9Kk]$/.test(entrada)) return false;
  if (/^0+$/.test(limpiarRut(entrada).slice(0, -1))) return false;
  return digitoVerificadorValido(entrada);
}

// La consulta de órdenes anteriores conserva la normalización de la versión 7.
export function digitoVerificadorValido(valor: string): boolean {
  const limpio = limpiarRut(valor);
  if (!/^\d{7,8}[0-9K]$/.test(limpio)) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  let suma = 0;
  let factor = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  const esperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
  return dv === esperado;
}

export function formatearRut(valor: string): string {
  const limpio = limpiarRut(valor);
  if (limpio.length < 2) return limpio;
  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpo}-${limpio.slice(-1)}`;
}
