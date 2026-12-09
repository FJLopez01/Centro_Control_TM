const entero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });

export function formatoEntero(valor: number): string {
  return entero.format(valor);
}

export function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function fechaLarga(fecha: Date): string {
  return capitalizar(fecha.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }));
}

export function corte(fecha: Date): string {
  return `Corte al ${fecha.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export function saludo(fecha: Date): string {
  const h = fecha.getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}
