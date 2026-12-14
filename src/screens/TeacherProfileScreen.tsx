// src/screens/TeacherProfileScreen.tsx
/**
 * Perfil Institucional y Gestor del Muro Público del Artista — ATRIL v5.0.
 * Permite al docente verificado:
 * - Gestionar su biografía, trayectoria artística, cátedras certificadas (100 % online)
 *   y hasta 6 muestras de audio/video en plataformas confiables HTTPS.
 * - Previsualizar exactamente cómo ven su Muro Público los visitantes y estudiantes.
 * - Consultar las reseñas verificadas recibidas y sus datos privados de cuenta.
 */
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import TeacherReviewsSection from '../components/TeacherReviewsSection';
import CursosPanel from '../components/CursosPanel';
import ArtistMediaWall from '../components/ArtistMediaWall';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import ChangePasswordCard from '../components/ChangePasswordCard';
import ConfirmModal from '../components/ConfirmModal';
import FormInput from '../components/FormInput';
import SkeletonCardList from '../components/SkeletonLoader';
import { PerfilUsuarioAtril } from '../services/authService';
import {
  AREAS_CATEDRAS_OFICIALES,
  guardarMuroPublicoArtista,
  obtenerPerfilDocentePropio,
} from '../services/teacherCatalogService';
import {
  MAX_BIO_LENGTH,
  MAX_MUESTRAS_MULTIMEDIA,
  MAX_TRAYECTORIA_LENGTH,
  validarMuestraMultimedia,
  validarMuroPublicoArtista,
} from '../lib/validation';
import {
  DocenteCatalogoItem,
  MuestraMultimediaArtista,
  ResumenValoracionDocente,
  TipoMuestraMultimedia,
} from '../types/atril.types';

export interface TeacherProfileScreenProps {
  usuario: PerfilUsuarioAtril;
  onGoToChats: () => void;
  onLogout?: () => void;
  onGlobalSignOut?: () => Promise<void> | void;
}

type ModoPerfilDocente = 'editar' | 'preview' | 'cursos';

export default function TeacherProfileScreen({
  usuario,
  onGlobalSignOut,
}: TeacherProfileScreenProps) {
  const [modo, setModo] = useState<ModoPerfilDocente>('editar');
  const [cargando, setCargando] = useState<boolean>(true);
  const [fichaCatalogo, setFichaCatalogo] = useState<DocenteCatalogoItem | null>(null);
  const [resumenValoracion, setResumenValoracion] =
    useState<ResumenValoracionDocente | null>(null);

  // Campos editables del Muro Público del Artista
  const [bio, setBio] = useState<string>('');
  const [trayectoria, setTrayectoria] = useState<string>('');
  const [areasSeleccionadas, setAreasSeleccionadas] = useState<string[]>([
    usuario.area_docente || AREAS_CATEDRAS_OFICIALES[0],
  ]);
  const [muroPublico, setMuroPublico] = useState<boolean>(true);
  const [mostrarOtraCatedra, setMostrarOtraCatedra] = useState<boolean>(false);
  const [otraCatedraInput, setOtraCatedraInput] = useState<string>('');
  const [errorOtraCatedra, setErrorOtraCatedra] = useState<string | null>(null);
  const [muestras, setMuestras] = useState<MuestraMultimediaArtista[]>([]);

  // Sub-formulario para agregar nueva muestra de audio/video
  const [nuevoTitulo, setNuevoTitulo] = useState<string>('');
  const [nuevoTipo, setNuevoTipo] = useState<TipoMuestraMultimedia>('video');
  const [nuevaUrl, setNuevaUrl] = useState<string>('');
  const [nuevaDescripcion, setNuevaDescripcion] = useState<string>('');
  const [errorMuestra, setErrorMuestra] = useState<string | null>(null);
  const [muestraPorEliminar, setMuestraPorEliminar] =
    useState<MuestraMultimediaArtista | null>(null);

  // Estados de guardado (feedback en 3 estados)
  const [erroresForm, setErroresForm] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState<boolean>(false);
  const [guardadoOk, setGuardadoOk] = useState<boolean>(false);
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);

  useEffect(() => {
    let montado = true;
    (async () => {
      setCargando(true);
      try {
        const ficha = await obtenerPerfilDocentePropio(usuario.id);
        if (!montado) return;
        if (ficha) {
          setFichaCatalogo(ficha);
          setBio(ficha.bio || '');
          setTrayectoria(ficha.trayectoria || '');
          setAreasSeleccionadas(
            ficha.areasCertificadas.length > 0
              ? ficha.areasCertificadas
              : [usuario.area_docente || AREAS_CATEDRAS_OFICIALES[0]]
          );
          setMuroPublico(ficha.muroPublico ?? true);
          setMuestras(ficha.muestrasMultimedia || []);
        } else {
          const areaInicial = usuario.area_docente || AREAS_CATEDRAS_OFICIALES[0];
          setAreasSeleccionadas([areaInicial]);
          setMuroPublico(true);
          setBio(
            `Docente acreditado por el consejo académico de Fundaoboe en la cátedra de ${areaInicial}.`
          );
        }
      } finally {
        if (montado) setCargando(false);
      }
    })();
    return () => {
      montado = false;
    };
  }, [usuario.id, usuario.area_docente]);

  const nivelCredencial =
    fichaCatalogo?.nivel_docente || 'Docente Certificado · Aval Fundaoboe';

  const toggleArea = (area: string) => {
    setGuardadoOk(false);
    setErroresForm((prev) => {
      const next = { ...prev };
      delete next.areasCertificadas;
      return next;
    });
    setAreasSeleccionadas((prev) => {
      if (prev.includes(area)) {
        if (prev.length === 1) return prev; // Siempre mantener al menos 1 cátedra
        return prev.filter((a) => a !== area);
      }
      return [...prev, area];
    });
  };

  const catedrasPersonalizadas = areasSeleccionadas.filter(
    (a) => !AREAS_CATEDRAS_OFICIALES.includes(a)
  );

  const handleAgregarOtraCatedra = () => {
    const limpia = otraCatedraInput.trim();
    if (limpia.length < 2) {
      setErrorOtraCatedra('Ingresa el nombre de la cátedra (mínimo 2 caracteres).');
      return;
    }
    const yaExiste = areasSeleccionadas.some(
      (a) => a.toLowerCase() === limpia.toLowerCase()
    );
    if (yaExiste) {
      setErrorOtraCatedra('Esa cátedra ya está agregada en tu perfil.');
      return;
    }
    const oficialCoincidente = AREAS_CATEDRAS_OFICIALES.find(
      (a) => a.toLowerCase() === limpia.toLowerCase()
    );
    const valorFinal = oficialCoincidente || limpia;
    setAreasSeleccionadas((prev) => [...prev, valorFinal]);
    setOtraCatedraInput('');
    setErrorOtraCatedra(null);
    setGuardadoOk(false);
    setAvisoGuardado(null);
    setErroresForm((prev) => {
      const next = { ...prev };
      delete next.areasCertificadas;
      return next;
    });
  };

  const handleAgregarMuestra = () => {
    setErrorMuestra(null);
    if (muestras.length >= MAX_MUESTRAS_MULTIMEDIA) {
      setErrorMuestra(
        `Has alcanzado el máximo de ${MAX_MUESTRAS_MULTIMEDIA} muestras en tu muro.`
      );
      return;
    }

    const res = validarMuestraMultimedia({
      titulo: nuevoTitulo,
      tipo: nuevoTipo,
      url: nuevaUrl,
      descripcion: nuevaDescripcion,
    });

    if (!res.esValida || !res.muestraNormalizada) {
      setErrorMuestra(res.error || 'Verifica el título y el enlace HTTPS.');
      return;
    }

    const yaExiste = muestras.some(
      (m) => m.url.toLowerCase() === res.muestraNormalizada!.url.toLowerCase()
    );
    if (yaExiste) {
      setErrorMuestra('Este enlace ya está agregado en tu muro.');
      return;
    }

    setMuestras((prev) => [...prev, res.muestraNormalizada!]);
    setNuevoTitulo('');
    setNuevaUrl('');
    setNuevaDescripcion('');
    setGuardadoOk(false);
    setAvisoGuardado(null);
  };

  const confirmarEliminarMuestra = () => {
    if (!muestraPorEliminar) return;
    setMuestras((prev) => prev.filter((m) => m.id !== muestraPorEliminar.id));
    setMuestraPorEliminar(null);
    setGuardadoOk(false);
  };

  const handleGuardarMuro = async () => {
    if (guardando) return;
    setErrorGuardado(null);
    setAvisoGuardado(null);

    const validacion = validarMuroPublicoArtista({
      bio,
      trayectoria,
      areasCertificadas: areasSeleccionadas,
      muestrasMultimedia: muestras,
    });

    if (!validacion.esValido) {
      setErroresForm(validacion.errores);
      return;
    }

    setErroresForm({});
    setGuardando(true);
    try {
      const { perfil, avisoCompatibilidad } = await guardarMuroPublicoArtista({
        userId: usuario.id,
        nombrePublico: usuario.nombre_completo,
        bio,
        trayectoria,
        areaPrincipal: areasSeleccionadas[0] || AREAS_CATEDRAS_OFICIALES[0],
        areasCertificadas: areasSeleccionadas,
        nivelDocente: nivelCredencial,
        muestrasMultimedia: muestras,
        muroPublico,
      });
      setFichaCatalogo(perfil);
      setGuardadoOk(true);
      setAvisoGuardado(
        avisoCompatibilidad || 'Tu Muro Público del Artista se actualizó correctamente.'
      );
    } catch (err) {
      setErrorGuardado(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar tu muro en este momento.'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Cabecera Institucional del Artista */}
      <View style={styles.heroCard}>
        <View style={styles.topBadgeRow}>
          <View style={styles.verifiedBadge}>
            <AppIcon name="shield" size={13} color={THEME.gold} />
            <Text style={styles.verifiedText}>Profesor verificado · Fundaoboe</Text>
          </View>
          {resumenValoracion && resumenValoracion.totalResenas > 0 && (
            <View style={styles.ratingBadge}>
              <AppIcon name="starFilled" size={13} color={THEME.gold} />
              <Text style={styles.ratingBadgeText}>
                {resumenValoracion.promedio.toFixed(1)} ({resumenValoracion.totalResenas})
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.teacherName}>{usuario.nombre_completo}</Text>
        <Text style={styles.teacherLevel}>{nivelCredencial}</Text>
        <Text style={styles.modalityBadge}>
          {muestras.length} muestra{muestras.length === 1 ? '' : 's'} ·{' '}
          {muroPublico ? 'Muro público' : 'Muro privado (solo comunidad)'}
        </Text>
      </View>

      {/* Selector de vista: Gestionar muro vs Vista previa pública */}
      <View style={styles.modeSwitch} accessibilityRole="tablist">
        <TouchableOpacity
          style={[styles.modeBtn, modo === 'editar' && styles.modeBtnActive]}
          onPress={() => setModo('editar')}
          accessibilityRole="tab"
          accessibilityState={{ selected: modo === 'editar' }}
        >
          <Text style={[styles.modeBtnText, modo === 'editar' && styles.modeBtnTextActive]}>
            Gestionar mi muro
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, modo === 'preview' && styles.modeBtnActive]}
          onPress={() => setModo('preview')}
          accessibilityRole="tab"
          accessibilityState={{ selected: modo === 'preview' }}
        >
          <Text style={[styles.modeBtnText, modo === 'preview' && styles.modeBtnTextActive]}>
            Vista previa pública
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, modo === 'cursos' && styles.modeBtnActive]}
          onPress={() => setModo('cursos')}
          accessibilityRole="tab"
          accessibilityState={{ selected: modo === 'cursos' }}
        >
          <Text style={[styles.modeBtnText, modo === 'cursos' && styles.modeBtnTextActive]}>
            Cursos y horarios
          </Text>
        </TouchableOpacity>
      </View>

      {cargando ? (
        <SkeletonCardList count={2} />
      ) : modo === 'editar' ? (
        <View style={styles.stack}>
          {/* Bloque 1: Biografía, trayectoria, visibilidad y cátedras */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Muro del Artista</Text>
            <Text style={styles.cardSub}>
              Configura la visibilidad y la presentación artística de tu perfil en Fundaoboe.
            </Text>

            <View style={styles.visibilityBox}>
              <Text style={styles.fieldLabel}>Visibilidad del muro</Text>
              <View style={styles.visibilitySegment}>
                <TouchableOpacity
                  style={[
                    styles.visibilityBtn,
                    muroPublico && styles.visibilityBtnActive,
                  ]}
                  onPress={() => {
                    setMuroPublico(true);
                    setGuardadoOk(false);
                    setAvisoGuardado(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: muroPublico }}
                >
                  <Text
                    style={[
                      styles.visibilityBtnTitle,
                      muroPublico && styles.visibilityBtnTitleActive,
                    ]}
                  >
                    Muro público
                  </Text>
                  <Text
                    style={[
                      styles.visibilityBtnDesc,
                      muroPublico && styles.visibilityBtnDescActive,
                    ]}
                  >
                    Visible para visitantes externos y en el Muro de Artistas
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.visibilityBtn,
                    !muroPublico && styles.visibilityBtnActive,
                  ]}
                  onPress={() => {
                    setMuroPublico(false);
                    setGuardadoOk(false);
                    setAvisoGuardado(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !muroPublico }}
                >
                  <Text
                    style={[
                      styles.visibilityBtnTitle,
                      !muroPublico && styles.visibilityBtnTitleActive,
                    ]}
                  >
                    Muro privado
                  </Text>
                  <Text
                    style={[
                      styles.visibilityBtnDesc,
                      !muroPublico && styles.visibilityBtnDescActive,
                    ]}
                  >
                    Oculto para visitantes externos; solo visible para estudiantes verificados dentro de la app
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <FormInput
              label={`Biografía y enfoque pedagógico (${bio.length}/${MAX_BIO_LENGTH})`}
              placeholder="Ej. Especialista en técnica de embocadura y repertorio sinfónico..."
              helperText="Describe cómo trabajas tus clases y tu enfoque pedagógico (mínimo 20 caracteres)."
              value={bio}
              onChangeText={(t) => {
                setBio(t.slice(0, MAX_BIO_LENGTH));
                setGuardadoOk(false);
                setErroresForm((p) => ({ ...p, bio: '' }));
              }}
              errorText={erroresForm.bio || undefined}
              multiline
              numberOfLines={4}
            />

            <FormInput
              label={`Trayectoria artística y docente (${trayectoria.length}/${MAX_TRAYECTORIA_LENGTH})`}
              placeholder="Ej. Solista principal en orquesta sinfónica, egresado de conservatorio, años de experiencia..."
              helperText="Comparte orquestas, estudios, premios o escenarios relevantes (opcional)."
              value={trayectoria}
              onChangeText={(t) => {
                setTrayectoria(t.slice(0, MAX_TRAYECTORIA_LENGTH));
                setGuardadoOk(false);
                setErroresForm((p) => ({ ...p, trayectoria: '' }));
              }}
              errorText={erroresForm.trayectoria || undefined}
              multiline
              numberOfLines={4}
            />

            <Text style={styles.fieldLabel}>
              Cátedras certificadas (la primera marcada es tu cátedra principal)
            </Text>
            <View style={styles.chipsWrap}>
              {AREAS_CATEDRAS_OFICIALES.map((area) => {
                const active = areasSeleccionadas.includes(area);
                const esPrincipal = areasSeleccionadas[0] === area;
                return (
                  <TouchableOpacity
                    key={area}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => toggleArea(area)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {area}
                      {esPrincipal ? ' ★' : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              {catedrasPersonalizadas.map((area) => {
                const esPrincipal = areasSeleccionadas[0] === area;
                return (
                  <TouchableOpacity
                    key={area}
                    style={[styles.chip, styles.chipActive, styles.customChip]}
                    onPress={() => toggleArea(area)}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar cátedra personalizada ${area}`}
                    accessibilityState={{ selected: true }}
                  >
                    <Text style={[styles.chipText, styles.chipTextActive]}>
                      {area}
                      {esPrincipal ? ' ★' : ''}
                    </Text>
                    {areasSeleccionadas.length > 1 && (
                      <AppIcon name="close" size={13} color={THEME.surface} />
                    )}
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={[styles.chip, mostrarOtraCatedra && styles.chipActive]}
                onPress={() => {
                  setMostrarOtraCatedra((v) => !v);
                  setErrorOtraCatedra(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: mostrarOtraCatedra }}
              >
                <Text
                  style={[
                    styles.chipText,
                    mostrarOtraCatedra && styles.chipTextActive,
                  ]}
                >
                  Otro
                </Text>
              </TouchableOpacity>
            </View>

            {mostrarOtraCatedra && (
              <View style={styles.customAreaBox}>
                <View style={styles.customAreaRow}>
                  <TextInput
                    style={styles.customAreaInput}
                    value={otraCatedraInput}
                    onChangeText={(t) => {
                      setOtraCatedraInput(t);
                      if (errorOtraCatedra) setErrorOtraCatedra(null);
                    }}
                    placeholder="Ej. Arpa, Piano, Clarinete"
                    placeholderTextColor={THEME.textSubtle}
                    returnKeyType="done"
                    onSubmitEditing={handleAgregarOtraCatedra}
                    accessibilityLabel="Nombre de otra cátedra"
                  />
                  <AppButton
                    label="Añadir"
                    variant="secondary"
                    icon="plus"
                    compact
                    onPress={handleAgregarOtraCatedra}
                  />
                </View>
                {errorOtraCatedra ? (
                  <Text style={styles.inlineError}>{errorOtraCatedra}</Text>
                ) : null}
              </View>
            )}
            {erroresForm.areasCertificadas ? (
              <Text style={styles.inlineError}>{erroresForm.areasCertificadas}</Text>
            ) : null}
          </View>

          {/* Bloque 2: Gestor de muestras de audio y video */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Muestras de audio y video ({muestras.length}/{MAX_MUESTRAS_MULTIMEDIA})
            </Text>
            <Text style={styles.cardSub}>
              Agrega enlaces HTTPS de YouTube, Vimeo, SoundCloud, Spotify o Google Drive para
              mostrar tu trabajo artístico y pedagógico.
            </Text>

            {muestras.length < MAX_MUESTRAS_MULTIMEDIA && (
              <View style={styles.addSampleBox}>
                <FormInput
                  label="Título de la obra o muestra"
                  placeholder="Ej. Concierto en Do mayor — Mozart (1er movimiento)"
                  value={nuevoTitulo}
                  onChangeText={(t) => {
                    setNuevoTitulo(t.slice(0, 90));
                    setErrorMuestra(null);
                  }}
                />

                <Text style={styles.fieldLabel}>Tipo de muestra</Text>
                <View style={styles.typeToggleRow}>
                  {(
                    [
                      ['video', 'Video', 'video'],
                      ['audio', 'Audio', 'headphones'],
                    ] as [TipoMuestraMultimedia, string, 'video' | 'headphones'][]
                  ).map(([val, lbl, iconName]) => {
                    const sel = nuevoTipo === val;
                    return (
                      <TouchableOpacity
                        key={val}
                        style={[styles.typeToggleBtn, sel && styles.typeToggleBtnActive]}
                        onPress={() => setNuevoTipo(val)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: sel }}
                      >
                        <AppIcon
                          name={iconName}
                          size={14}
                          color={sel ? THEME.surface : THEME.primary}
                        />
                        <Text
                          style={[
                            styles.typeToggleText,
                            sel && styles.typeToggleTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <FormInput
                  label="Enlace HTTPS de la muestra"
                  placeholder="https://www.youtube.com/watch?v=..."
                  helperText="Solo YouTube, Vimeo, SoundCloud, Spotify o Google Drive (sin enlaces de contacto o pago)."
                  value={nuevaUrl}
                  onChangeText={(t) => {
                    setNuevaUrl(t);
                    setErrorMuestra(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />

                <FormInput
                  label="Nota breve (opcional)"
                  placeholder="Ej. Grabación en recital 2026 con ensamble de cámara"
                  value={nuevaDescripcion}
                  onChangeText={(t) => setNuevaDescripcion(t.slice(0, 180))}
                />

                {errorMuestra ? (
                  <Text style={styles.inlineError}>{errorMuestra}</Text>
                ) : null}

                <AppButton
                  label="Agregar muestra al muro"
                  variant="secondary"
                  icon="plus"
                  fullWidth
                  onPress={handleAgregarMuestra}
                />
              </View>
            )}

            {muestras.length > 0 && (
              <View style={{ marginTop: 14 }}>
                <ArtistMediaWall
                  muestras={muestras}
                  onRemoveMuestra={(m) => setMuestraPorEliminar(m)}
                />
              </View>
            )}

            {errorGuardado ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Text style={styles.errorBannerText}>{errorGuardado}</Text>
              </View>
            ) : null}

            {avisoGuardado ? (
              <View style={styles.successBanner} accessibilityRole="alert">
                <Text style={styles.successBannerText}>{avisoGuardado}</Text>
              </View>
            ) : null}

            <AppButton
              label="Guardar muro público"
              variant="primary"
              icon="check"
              fullWidth
              loading={guardando}
              loadingLabel="Guardando cambios..."
              done={guardadoOk}
              doneLabel="Muro público guardado"
              onPress={handleGuardarMuro}
              style={{ marginTop: 14 }}
            />
          </View>
        </View>
      ) : modo === 'cursos' ? (
        <CursosPanel gestion profesorId={usuario.id} />
      ) : (
        /* Vista previa exacta de cómo ven los visitantes/estudiantes el muro */
        <View style={styles.stack}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Biografía y enfoque pedagógico</Text>
            <Text style={styles.previewBody}>{bio}</Text>

            <Text style={[styles.cardTitle, { marginTop: 14 }]}>Cátedras certificadas</Text>
            <View style={styles.chipsWrap}>
              {areasSeleccionadas.map((a) => (
                <View key={a} style={[styles.chip, styles.chipActive]}>
                  <Text style={[styles.chipText, styles.chipTextActive]}>{a}</Text>
                </View>
              ))}
            </View>
          </View>

          <ArtistMediaWall trayectoria={trayectoria} muestras={muestras} />
        </View>
      )}

      {/* Datos privados de la cuenta */}
      <View style={[styles.card, { marginTop: 14 }]}>
        <Text style={styles.cardTitle}>Datos privados de tu cuenta</Text>
        <View style={styles.infoList}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Correo registrado</Text>
            <Text style={styles.infoValue} selectable>
              {usuario.email}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Cédula de identidad</Text>
            <Text style={styles.infoValue} selectable>
              {usuario.cedula_identidad || 'No especificada'}
            </Text>
          </View>
          {usuario.telefono ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Teléfono</Text>
              <Text style={styles.infoValue} selectable>
                {usuario.telefono}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.privacyHint}>
          Estos datos son privados y nunca se muestran en tu Muro Público del Artista.
        </Text>
      </View>

      <View style={{ marginTop: 14 }}>
        <ChangePasswordCard onGlobalSignOut={onGlobalSignOut} />
      </View>

      <TeacherReviewsSection
        profesorId={usuario.id}
        nombreProfesor={usuario.nombre_completo}
        areasDisponibles={areasSeleccionadas}
        allowSubmit={false}
        onResumenChange={setResumenValoracion}
      />

      <ConfirmModal
        visible={muestraPorEliminar !== null}
        title="¿Quitar esta muestra del muro?"
        description={
          muestraPorEliminar
            ? `Se quitará "${muestraPorEliminar.titulo}" de tu lista. Recuerda pulsar "Guardar muro público" para aplicar el cambio.`
            : ''
        }
        confirmLabel="Quitar muestra"
        cancelLabel="Cancelar"
        destructive
        onCancel={() => setMuestraPorEliminar(null)}
        onConfirm={confirmarEliminarMuestra}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 20,
  },
  stack: {
    gap: 14,
  },
  heroCard: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    marginBottom: 12,
    ...SHADOWS.card,
  },
  topBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
  },
  verifiedText: {
    color: THEME.gold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  ratingBadgeText: {
    color: THEME.surface,
    fontSize: 12,
    fontWeight: '700',
  },
  teacherName: {
    color: THEME.surface,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  teacherLevel: {
    color: THEME.surfaceSub,
    fontSize: 13.5,
  },
  modalityBadge: {
    color: THEME.gold,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  modeBtn: {
    flex: 1,
    minHeight: LAYOUT.minTapTarget,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  modeBtnActive: {
    backgroundColor: THEME.primary,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  modeBtnTextActive: {
    color: THEME.surface,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 16,
    ...SHADOWS.card,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 6,
  },
  cardSub: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textTitle,
    marginBottom: 8,
    marginTop: 4,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textBody,
  },
  chipTextActive: {
    color: THEME.surface,
  },
  customChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  customAreaBox: {
    marginTop: 10,
    gap: 6,
  },
  customAreaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customAreaInput: {
    flex: 1,
    minHeight: LAYOUT.minTapTarget,
    backgroundColor: THEME.background,
    borderWidth: 1.2,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    color: THEME.textTitle,
  },
  visibilityBox: {
    marginBottom: 14,
  },
  visibilitySegment: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  visibilityBtn: {
    flex: 1,
    minWidth: 180,
    backgroundColor: THEME.background,
    borderWidth: 1.25,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    padding: 11,
    gap: 3,
  },
  visibilityBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  visibilityBtnTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  visibilityBtnTitleActive: {
    color: THEME.surface,
  },
  visibilityBtnDesc: {
    fontSize: 11.5,
    color: THEME.textMuted,
    lineHeight: 16,
  },
  visibilityBtnDescActive: {
    color: THEME.surfaceSub,
  },
  addSampleBox: {
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    padding: 12,
  },
  typeToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  typeToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: LAYOUT.minTapTarget,
    borderRadius: RADII.sm,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
  },
  typeToggleBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  typeToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.primary,
  },
  typeToggleTextActive: {
    color: THEME.surface,
  },
  inlineError: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.dangerText,
    marginBottom: 10,
  },
  errorBanner: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginTop: 12,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.dangerText,
  },
  successBanner: {
    backgroundColor: THEME.successTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginTop: 12,
  },
  successBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.successText,
    lineHeight: 19,
  },
  previewBody: {
    fontSize: 14,
    color: THEME.textBody,
    lineHeight: 21,
  },
  infoList: {
    gap: 10,
  },
  infoRow: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderSoft,
    paddingBottom: 8,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '500',
    color: THEME.textBody,
  },
  privacyHint: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 10,
    lineHeight: 18,
  },
});
