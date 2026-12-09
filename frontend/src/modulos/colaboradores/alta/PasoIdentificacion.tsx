import { ImagePlus } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { limpiar } from '../reglas';
import type { PropsPaso } from './props';
import { Campo, Contador, Segmento, aria } from './campos';

const MAX_FOTO = 2 * 1024 * 1024;

export function PasoIdentificacion({ f, errores, cambiar }: PropsPaso) {
  const [errorFoto, setErrorFoto] = useState('');

  function foto(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!/^image\/(jpeg|png)$/.test(archivo.type)) return setErrorFoto('La fotografía debe ser JPG o PNG.');
    if (archivo.size > MAX_FOTO) return setErrorFoto('La fotografía supera 2 MB.');
    setErrorFoto('');
    const lector = new FileReader();
    lector.onload = () => typeof lector.result === 'string' && cambiar('foto', lector.result);
    lector.readAsDataURL(archivo);
  }

  return (
    <div className="md-sec">
      <div className="ph-up">
        <span className="ph-pv">{f.foto ? <img src={f.foto} alt="Fotografía seleccionada" /> : <ImagePlus size={28} strokeWidth={1.6} aria-hidden="true" />}</span>
        <div className="flex flex-col gap-1.5">
          <b className="text-[15px]">Fotografía</b>
          <span className="text-[13px] text-tinta-3">JPG o PNG de hasta 2 MB. Si no la tienes ahora, la credencial mostrará las iniciales.</span>
          <div className="flex flex-wrap gap-2">
            <label className="pill-btn">
              <input type="file" accept="image/jpeg,image/png" onChange={foto} className="sr" />
              {f.foto ? 'Cambiar fotografía' : 'Subir fotografía'}
            </label>
            {f.foto && (
              <button className="pill-btn ghost" type="button" onClick={() => cambiar('foto', '')}>
                Quitar
              </button>
            )}
          </div>
          {errorFoto && <span className="fe" role="alert">{errorFoto}</span>}
        </div>
      </div>
      <div className="fg">
        <Campo id="rg-num" etiqueta="Número de empleado" obligatorio error={errores.numero}>
          <input {...aria('rg-num', errores.numero)} className="in num" inputMode="numeric" maxLength={6} placeholder="Ej. 10482" autoComplete="off" value={f.numero} onChange={(e) => cambiar('numero', limpiar.numero(e.target.value))} />
        </Campo>
        <Campo etiqueta="Género" obligatorio error={errores.genero}>
          <Segmento etiqueta="Género" valor={f.genero} opciones={[{ valor: 'F', etiqueta: 'Femenino' }, { valor: 'M', etiqueta: 'Masculino' }]} alElegir={(v) => cambiar('genero', v)} />
        </Campo>
        <Campo id="rg-nom" etiqueta="Nombre(s)" obligatorio error={errores.nombre} ancho>
          <input {...aria('rg-nom', errores.nombre)} className="in" autoComplete="off" value={f.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
        </Campo>
        <Campo id="rg-apP" etiqueta="Apellido paterno" obligatorio error={errores.apellidoPaterno}>
          <input {...aria('rg-apP', errores.apellidoPaterno)} className="in" autoComplete="off" value={f.apellidoPaterno} onChange={(e) => cambiar('apellidoPaterno', e.target.value)} />
        </Campo>
        <Campo id="rg-apM" etiqueta="Apellido materno">
          <input id="rg-apM" className="in" autoComplete="off" value={f.apellidoMaterno} onChange={(e) => cambiar('apellidoMaterno', e.target.value)} />
        </Campo>
        <Campo id="rg-fn" etiqueta="Fecha de nacimiento" obligatorio error={errores.fechaNacimiento}>
          <input {...aria('rg-fn', errores.fechaNacimiento)} className="in num" type="date" value={f.fechaNacimiento} onChange={(e) => cambiar('fechaNacimiento', e.target.value)} />
        </Campo>
        <Campo id="rg-tel" etiqueta="Teléfono" obligatorio error={errores.telefono}>
          <input {...aria('rg-tel', errores.telefono)} className="in num" inputMode="tel" maxLength={10} placeholder="10 dígitos" autoComplete="off" value={f.telefono} onChange={(e) => cambiar('telefono', limpiar.telefono(e.target.value))} />
        </Campo>
        <Campo id="rg-curp" etiqueta="CURP" obligatorio error={errores.curp}>
          <input {...aria('rg-curp', errores.curp)} className="in mono" maxLength={18} autoComplete="off" spellCheck={false} value={f.curp} onChange={(e) => cambiar('curp', limpiar.curp(e.target.value))} />
          <Contador actual={f.curp.length} maximo={18} />
        </Campo>
        <Campo id="rg-rfc" etiqueta="RFC" obligatorio error={errores.rfc}>
          <input {...aria('rg-rfc', errores.rfc)} className="in mono" maxLength={13} autoComplete="off" spellCheck={false} value={f.rfc} onChange={(e) => cambiar('rfc', limpiar.rfc(e.target.value))} />
          <Contador actual={f.rfc.length} maximo={13} />
        </Campo>
        <Campo id="rg-mail" etiqueta="Correo electrónico" obligatorio error={errores.correo} ancho>
          <input {...aria('rg-mail', errores.correo)} className="in" type="email" autoComplete="off" placeholder="nombre@dominio.com" value={f.correo} onChange={(e) => cambiar('correo', limpiar.correo(e.target.value))} />
        </Campo>
      </div>
    </div>
  );
}
