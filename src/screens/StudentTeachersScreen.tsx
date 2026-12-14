// src/screens/StudentTeachersScreen.tsx
/**
 * Directorio de Docentes Verificados — ATRIL v5.0 (ROB-02, ROB-03, UX-03..06).
 * - Debounce de 300 ms + cancelación de consultas viejas al escribir en el buscador.
 * - Chips de las 8 cátedras en ScrollView horizontal (evita empujar los profesores abajo del pliegue).
 * - SkeletonCardList al cargar, error con `Reintentar` y empty state con botón `Limpiar filtros`.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import {
  AREAS_CATEDRAS_OFICIALES,
  obtenerCatalogoDocentes,
} from '../services/teacherCatalogService';
import { obtenerResumenValoracionesMultiples } from '../services/reviewService';
import {
  DocenteCatalogoItem,
  ResumenValoracionDocente,
} from '../types/atril.types';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import SkeletonCardList from '../components/SkeletonLoader';

export interface StudentTeachersScreenProps {
  nombreEstudiante: string;
  onSelectTeacher: (docente: DocenteCatalogoItem) => void;
}

function obtenerIniciales(nombre: string): string {
  const limpio = nombre.replace(/^(Prof\.?|Mtro\.?)\s*/i, '').trim();
  const partes = limpio.split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] ?? ''}${partes[1][0] ?? ''}`.toUpperCase();
}

export default function StudentTeachersScreen({
  nombreEstudiante,
  onSelectTeacher,
}: StudentTeachersScreenProps) {
  const [docentes, setDocentes] = useState<DocenteCatalogoItem[]>([]);
  const [resumenes, setResumenes] = useState<Record<string, ResumenValoracionDocente>>({});
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [busquedaInput, setBusquedaInput] = useState<string>('');
  const [busquedaDebounced, setBusquedaDebounced] = useState<string>('');
  const [areaSeleccionada, setAreaSeleccionada] = useState<string>('Todas');
  const [otraCatedraInput, setOtraCatedraInput] = useState<string>('');
  const [otraCatedraDebounced, setOtraCatedraDebounced] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);

  const reqSeqRef = useRef(0);
  const otraCatedraRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  // ROB-03: Debounce de 300 ms para no disparar 2 queries a Supabase por cada letra
  useEffect(() => {
    const timer = setTimeout(() => {
      setBusquedaDebounced(busquedaInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [busquedaInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOtraCatedraDebounced(otraCatedraInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [otraCatedraInput]);

  const cargarProfesores = useCallback(async () => {
    const reqId = ++reqSeqRef.current;
    setCargando(true);
    setErrorCarga(null);
    try {
      const terminoOtro =
        areaSeleccionada === 'Otro' ? otraCatedraDebounced : '';
      const terminoArea =
        busquedaDebounced.length > 0
          ? busquedaDebounced
          : terminoOtro.length > 0
          ? terminoOtro
          : areaSeleccionada !== 'Todas' && areaSeleccionada !== 'Otro'
          ? areaSeleccionada
          : undefined;

      const lista = await obtenerCatalogoDocentes({
        area: terminoArea,
        limit: 50,
      });

      if (reqId !== reqSeqRef.current) return;
      setDocentes(lista);

      if (lista.length > 0) {
        const mapa = await obtenerResumenValoracionesMultiples(
          lista.map((d) => d.profesor_id)
        );
        if (reqId === reqSeqRef.current) {
          setResumenes(mapa);
        }
      } else {
        setResumenes({});
      }
    } catch (err) {
      if (reqId === reqSeqRef.current) {
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar el directorio de profesores.'
        );
      }
    } finally {
      if (reqId === reqSeqRef.current) {
        setCargando(false);
      }
    }
  }, [areaSeleccionada, busquedaDebounced, otraCatedraDebounced]);

  useEffect(() => {
    cargarProfesores();
  }, [cargarProfesores]);

  const limpiarFiltros = () => {
    setBusquedaInput('');
    setBusquedaDebounced('');
    setOtraCatedraInput('');
    setOtraCatedraDebounced('');
    setAreaSeleccionada('Todas');
  };

  const hayFiltros =
    busquedaInput.trim().length > 0 ||
    otraCatedraInput.trim().length > 0 ||
    areaSeleccionada !== 'Todas';

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <Text style={styles.welcomeText}>Hola, {nombreEstudiante}</Text>
        <Text style={styles.title}>Directorio de cátedras y profesores</Text>
        <Text style={styles.subtitle}>
          Docentes verificados y acreditados por Fundaoboe.
        </Text>
      </View>

      {/* Buscador accesible con foco y target 44px para limpiar */}
      <View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
        <AppIcon
          name="search"
          size={17}
          color={searchFocused ? THEME.primary : THEME.textSubtle}
        />
        <TextInput
          style={styles.searchInput}
          value={busquedaInput}
          onChangeText={setBusquedaInput}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          placeholder="Buscar por cátedra o nombre del profesor..."
          placeholderTextColor={THEME.textSubtle}
          returnKeyType="search"
          accessibilityLabel="Buscar profesor o cátedra"
        />
        {busquedaInput.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => setBusquedaInput('')}
            accessibilityRole="button"
            accessibilityLabel="Limpiar búsqueda"
          >
            <AppIcon name="close" size={16} color={THEME.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* UX-05: Chips de las 8 cátedras + Otro en carrusel horizontal compacto */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsScroll}
        style={styles.chipsBar}
      >
        {['Todas', ...AREAS_CATEDRAS_OFICIALES, 'Otro'].map((area) => {
          const active = areaSeleccionada === area;
          return (
            <TouchableOpacity
              key={area}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => {
                setAreaSeleccionada(area);
                if (area === 'Otro') {
                  setTimeout(() => otraCatedraRef.current?.focus(), 60);
                } else {
                  setOtraCatedraInput('');
                  setOtraCatedraDebounced('');
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {area}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {areaSeleccionada === 'Otro' && (
        <View style={[styles.searchBox, styles.otroSearchBox]}>
          <AppIcon name="music" size={16} color={THEME.primary} />
          <TextInput
            ref={otraCatedraRef}
            style={styles.searchInput}
            value={otraCatedraInput}
            onChangeText={setOtraCatedraInput}
            placeholder="Escribe otra cátedra (ej. Arpa, Flauta...)"
            placeholderTextColor={THEME.textSubtle}
            autoFocus
            returnKeyType="search"
            accessibilityLabel="Filtrar por otra cátedra personalizada"
          />
          {otraCatedraInput.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => {
                setOtraCatedraInput('');
                setOtraCatedraDebounced('');
              }}
              accessibilityRole="button"
              accessibilityLabel="Limpiar cátedra personalizada"
            >
              <AppIcon name="close" size={16} color={THEME.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {cargando && docentes.length === 0 ? (
        <SkeletonCardList count={3} />
      ) : errorCarga ? (
        <View style={styles.errorCard} accessibilityRole="alert">
          <Text style={styles.errorTitle}>No se pudo cargar el directorio</Text>
          <Text style={styles.errorDesc}>{errorCarga}</Text>
          <AppButton
            label="Reintentar"
            variant="secondary"
            icon="refresh"
            compact
            onPress={cargarProfesores}
          />
        </View>
      ) : docentes.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No encontramos profesores con ese filtro</Text>
          <Text style={styles.emptyDesc}>
            Prueba otra cátedra oficial o limpia los filtros activos para ver todo el directorio.
          </Text>
          {hayFiltros && (
            <AppButton
              label="Limpiar filtros"
              variant="secondary"
              compact
              onPress={limpiarFiltros}
              style={{ marginTop: 12 }}
            />
          )}
        </View>
      ) : (
        <View style={styles.list}>
          {docentes.map((doc) => {
            const resumen = resumenes[doc.profesor_id];
            return (
              <TouchableOpacity
                key={doc.id}
                style={styles.teacherCard}
                activeOpacity={0.85}
                onPress={() => onSelectTeacher(doc)}
                accessibilityRole="button"
                accessibilityLabel={`Ver ficha de ${doc.nombre}`}
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{obtenerIniciales(doc.nombre)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.teacherName}>{doc.nombre}</Text>
                    <Text style={styles.teacherArea}>{doc.areaPrincipal}</Text>
                  </View>
                  {resumen && resumen.totalResenas > 0 && (
                    <View style={styles.ratingPill}>
                      <AppIcon name="starFilled" size={12} color="#D97706" />
                      <Text style={styles.ratingText}>
                        {resumen.promedio.toFixed(1)} ({resumen.totalResenas})
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.bioText} numberOfLines={2}>
                  {doc.bio}
                </Text>

                <View style={styles.cardFooter}>
                  <View style={styles.onlineTag}>
                    <AppIcon
                      name={doc.esDemo ? 'info' : 'shield'}
                      size={13}
                      color={doc.esDemo ? THEME.warnText : THEME.success}
                    />
                    <Text
                      style={[
                        styles.onlineTagText,
                        doc.esDemo && { color: THEME.warnText },
                      ]}
                    >
                      {doc.esDemo ? 'Perfil de muestra' : 'Verificado Fundaoboe'}
                    </Text>
                  </View>
                  <Text style={styles.viewMoreText}>Ver ficha →</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 16,
  },
  headerBlock: {
    marginBottom: 14,
  },
  welcomeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
    marginBottom: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.textMuted,
    marginTop: 3,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1.25,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    minHeight: LAYOUT.minTapTarget,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 10,
  },
  searchBoxFocused: {
    borderColor: THEME.borderFocus,
    borderWidth: 1.75,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: THEME.textBody,
    paddingVertical: 10,
  },
  clearBtn: {
    width: LAYOUT.minTapTarget,
    height: LAYOUT.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsBar: {
    marginBottom: 14,
  },
  otroSearchBox: {
    borderColor: THEME.primary,
    marginBottom: 14,
  },
  chipsScroll: {
    gap: 8,
    paddingRight: 12,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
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
  errorCard: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.lg,
    padding: 18,
    gap: 8,
    alignItems: 'flex-start',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.dangerText,
  },
  errorDesc: {
    fontSize: 13,
    color: THEME.dangerText,
  },
  emptyCard: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 20,
    alignItems: 'flex-start',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 4,
  },
  emptyDesc: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
  },
  list: {
    gap: 12,
  },
  teacherCard: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 15,
    ...SHADOWS.subtle,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    backgroundColor: THEME.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: THEME.gold,
    fontSize: 15,
    fontWeight: '700',
  },
  teacherName: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  teacherArea: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
    marginTop: 2,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.warnText,
  },
  bioText: {
    fontSize: 13.5,
    color: THEME.textBody,
    lineHeight: 19.5,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
    paddingTop: 10,
  },
  onlineTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  onlineTagText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.success,
  },
  viewMoreText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.primary,
  },
});
