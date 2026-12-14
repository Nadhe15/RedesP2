import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabase';

const CATEDRAS = ['Oboe Sinfónico', 'Guitarra Clásica', 'Cuatro Venezolano', 'Fagot', 'Violín', 'Canto', 'Armonía', 'Lenguaje Musical'];
const NIVELES = ['Inicial', 'Intermedio', 'Avanzado'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const CURSO = { titulo: '', catedra: '', nivel: '', horario: '', descripcion: '', cupos: '' };

type Props = { profesorId?: string; gestion?: boolean; admin?: boolean };

export default function CursosPanel({ profesorId, gestion = false, admin = false }: Props) {
  const [cursos, setCursos] = useState<any[]>([]);
  const [horas, setHoras] = useState<any[]>([]);
  const [c, setC] = useState(CURSO);
  const [h, setH] = useState({ dia: '', inicio: '', fin: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function cargar() {
    let qc = supabase.from('cursos').select('*').order('titulo');
    let qh = supabase.from('horarios_disponibles').select('*').order('inicio');
    if (profesorId) { qc = qc.eq('docente_id', profesorId); qh = qh.eq('docente_id', profesorId); }
    if (admin) qc = qc.eq('estado', 'pendiente');
    else if (!gestion) qc = qc.eq('estado', 'publicado');
    const [rc, rh] = await Promise.all([qc, qh]);
    const error = rc.error ?? rh.error;
    if (error) setMsg(`No se pudo cargar: ${error.message}`);
    setCursos(rc.data ?? []);
    setHoras((rh.data ?? []).sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia)));
  }
  useEffect(() => { cargar(); }, [profesorId]);

  async function ejecutar(accion: () => PromiseLike<{ error: any }>, ok: string, limpiar?: () => void) {
    setBusy(true);
    setMsg('');
    const { error } = await accion();
    if (error) setMsg(`No se pudo completar: ${error.message}`);
    else { setMsg(ok); limpiar?.(); await cargar(); }
    setBusy(false);
  }

  function publicar() {
    const cupos = Number(c.cupos);
    if (!c.catedra || !c.nivel || c.titulo.trim().length < 3 || c.horario.trim().length < 5 || c.descripcion.trim().length < 10)
      return setMsg('Completa todo: título, cátedra, nivel, horario y descripción (mínimo 10 letras).');
    if (!Number.isInteger(cupos) || cupos < 1 || cupos > 100) return setMsg('Los cupos deben ser un número entre 1 y 100.');
    ejecutar(() => supabase.from('cursos').insert({ ...c, cupos }), 'Curso enviado. Se verá cuando el administrador lo apruebe.', () => setC(CURSO));
  }

  function agregarHora() {
    if (!h.dia || !HORA.test(h.inicio) || !HORA.test(h.fin) || h.fin <= h.inicio)
      return setMsg('Elige el día y escribe horas como 14:00; el fin debe ser posterior al inicio.');
    ejecutar(() => supabase.from('horarios_disponibles').insert(h), 'Horario publicado.', () => setH({ dia: '', inicio: '', fin: '' }));
  }

  const borrar = (tabla: string, id: string) =>
    ejecutar(() => supabase.from(tabla).delete().eq('id', id), 'Eliminado.');

  const campo = (label: string, value: string, onChangeText: (t: string) => void, extra = {}) => (
    <View><Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={value} onChangeText={onChangeText} accessibilityLabel={label} autoCapitalize="none" {...extra} /></View>
  );
  const opciones = (label: string, lista: string[], actual: string, elegir: (v: string) => void) => (
    <View><Text style={s.label}>{label}</Text><View style={s.row}>
      {lista.map((o) => (
        <TouchableOpacity key={o} onPress={() => elegir(o)} style={[s.chip, o === actual && s.chipOn]} accessibilityState={{ selected: o === actual }}>
          <Text style={o === actual ? s.btnText : s.text}>{o}</Text>
        </TouchableOpacity>
      ))}
    </View></View>
  );
  const boton = (texto: string, onPress: () => void) => (
    <TouchableOpacity style={s.btn} onPress={onPress} disabled={busy}>
      <Text style={s.btnText}>{busy ? 'Procesando…' : texto}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={s.body}>
      <Text style={s.title}>{admin ? 'Cursos por aprobar' : 'Cursos y horarios'}</Text>
      {!!msg && <Text style={s.msg} accessibilityLiveRegion="polite">{msg}</Text>}
            {gestion && (
              <>
                <View style={s.card}>
                  <Text style={s.sub}>Agregar horario disponible</Text>
                  {opciones('Día', DIAS, h.dia, (dia) => setH({ ...h, dia }))}
                  {campo('Desde (HH:MM)', h.inicio, (inicio) => setH({ ...h, inicio }))}
                  {campo('Hasta (HH:MM)', h.fin, (fin) => setH({ ...h, fin }))}
                  {boton('Publicar horario', agregarHora)}
                </View>
                <View style={s.card}>
                  <Text style={s.sub}>Publicar curso online</Text>
                  {campo('Título', c.titulo, (titulo) => setC({ ...c, titulo }), { maxLength: 80 })}
                  {opciones('Cátedra', CATEDRAS, c.catedra, (catedra) => setC({ ...c, catedra }))}
                  {opciones('Nivel', NIVELES, c.nivel, (nivel) => setC({ ...c, nivel }))}
                  {campo('Horario (ej. Martes 15:00 a 16:00)', c.horario, (horario) => setC({ ...c, horario }), { maxLength: 100 })}
                  {campo('Descripción', c.descripcion, (descripcion) => setC({ ...c, descripcion }), { multiline: true, maxLength: 500 })}
                  {campo('Cupos', c.cupos, (cupos) => setC({ ...c, cupos }), { keyboardType: 'number-pad' })}
                  {boton('Enviar curso', publicar)}
                </View>
              </>
            )}
                        {!cursos.length && <Text style={s.text}>{admin ? 'No hay cursos pendientes.' : 'Todavía no hay cursos.'}</Text>}
            {cursos.map((x) => (
              <View key={x.id} style={s.card}>
                <Text style={s.sub}>{x.titulo}</Text>
                <Text style={s.text}>{x.catedra}, nivel {x.nivel}{gestion ? '' : `, con ${x.docente_nombre ?? 'profesor'}`}</Text>
                <Text style={s.text}>Horario: {x.horario}. Cupos: {x.cupos}</Text>
                <Text style={s.text}>{x.descripcion}</Text>
                {admin && boton('Aprobar curso', () => ejecutar(() => supabase.from('cursos').update({ estado: 'publicado' }).eq('id', x.id), 'Curso aprobado.'))}
                {gestion && (
                  <>
                    <Text style={s.label}>{x.estado === 'publicado' ? 'Publicado' : 'Pendiente de aprobación'}</Text>
                    <TouchableOpacity onPress={() => borrar('cursos', x.id)} disabled={busy}><Text style={s.link}>Eliminar curso</Text></TouchableOpacity>
                  </>
                )}
              </View>
            ))}
            {!admin && (<>
            <Text style={s.sub}>Horarios disponibles</Text>
            {!horas.length && <Text style={s.text}>Todavía no hay horarios.</Text>}
            {horas.map((x) => {
              return (
                <View key={x.id} style={s.card}>
                  <Text style={s.text}>{x.dia}, {x.inicio.slice(0, 5)} a {x.fin.slice(0, 5)}</Text>
                  {gestion && <TouchableOpacity onPress={() => borrar('horarios_disponibles', x.id)} disabled={busy}><Text style={s.link}>Eliminar horario</Text></TouchableOpacity>}
                </View>
              );
            })}
            </>)}
    </View>
  );
}

const s = StyleSheet.create({
  body: { gap: 12, marginTop: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: '#0A192F' },
  sub: { fontSize: 16, fontWeight: '700', color: '#0A192F' },
  text: { color: '#475569', fontSize: 14 },
  label: { color: '#0A192F', fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#64748B', borderRadius: 8, padding: 10, color: '#0A192F' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: '#64748B', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: '#003580', borderColor: '#003580' },
  btn: { backgroundColor: '#003580', borderRadius: 8, padding: 12, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '700' },
  link: { color: '#0047AB', fontWeight: '700', paddingVertical: 6 },
  msg: { backgroundColor: '#EBF2FA', color: '#0A192F', padding: 10, borderRadius: 8 },
});
