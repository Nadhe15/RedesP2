// src/screens/AdminDashboardScreen.tsx
/**
 * Consola de Acreditación Fundaoboe — ATRIL v5.0 (Endurecida: SEG-02, ROB-02, ROB-03, UX-01..07).
 * - Elimina suscripción espejo a `movimientos_escrow` y el polling agresivo de 5s.
 * - Buscador por nombre, correo o cédula (`UX-05`).
 * - Modal de confirmación explícito antes de suspender una cuenta (`ConfirmModal`, sin doble negación — UX-03).
 * - Feedback de carga por tarjeta, banner de error con `Reintentar` y empty state con `Restablecer filtros`.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import CursosPanel from '../components/CursosPanel';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import { supabase } from '../lib/supabase';
import { PerfilUsuarioAtril } from '../services/authService';
import {
  aprobarUsuario,
  FiltroEstadoVerificacion,
  listarUsuariosVerificacion,
  suspenderUsuario,
} from '../services/adminService';
import { Usuario } from '../types/atril.types';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import ConfirmModal from '../components/ConfirmModal';
import SkeletonCardList from '../components/SkeletonLoader';

export interface AdminDashboardScreenProps {
  adminUser: PerfilUsuarioAtril;
  onLogout: () => void;
}

type FiltroRol = 'todos' | 'docente' | 'estudiante';

export default function AdminDashboardScreen({
  adminUser,
  onLogout,
}: AdminDashboardScreenProps) {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exitoBanner, setExitoBanner] = useState<string | null>(null);

  const [filtroEstado, setFiltroEstado] = useState<FiltroEstadoVerificacion>('pendiente');
  const [filtroRol, setFiltroRol] = useState<FiltroRol>('todos');
  const [busqueda, setBusqueda] = useState<string>('');
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [usuarioASuspender, setUsuarioASuspender] = useState<Usuario | null>(null);

  const cargarUsuarios = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setErrorBanner(null);
    try {
      const lista = await listarUsuariosVerificacion('todos', { limit: 100 });
      setUsuarios(lista);
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las solicitudes desde Supabase.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarUsuarios();

    // ROB-03 / SEG-02: Suscripción Realtime únicamente sobre `public.usuarios` (sin espejo ni polling 5s)
    const canal = supabase
      .channel('admin-usuarios-realtime-v5')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'usuarios' },
        () => cargarUsuarios(true)
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(canal);
      } catch {
        // Ignorar al desmontar
      }
    };
  }, [cargarUsuarios]);

  const handleAprobar = async (u: Usuario) => {
    if (procesandoId) return;
    setProcesandoId(u.id);
    setErrorBanner(null);
    setExitoBanner(null);
    try {
      await aprobarUsuario(u.id);
      setExitoBanner(`Cuenta de ${u.nombre_completo} aprobada correctamente.`);
      await cargarUsuarios(true);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'No se pudo aprobar la cuenta.'
      );
    } finally {
      setProcesandoId(null);
    }
  };

  const confirmarSuspension = async () => {
    if (!usuarioASuspender || procesandoId) return;
    const objetivo = usuarioASuspender;
    setProcesandoId(objetivo.id);
    setErrorBanner(null);
    setExitoBanner(null);
    try {
      await suspenderUsuario(objetivo.id);
      setUsuarioASuspender(null);
      setExitoBanner(`Cuenta de ${objetivo.nombre_completo} suspendida.`);
      await cargarUsuarios(true);
    } catch (err) {
      setUsuarioASuspender(null);
      setErrorBanner(
        err instanceof Error ? err.message : 'No se pudo suspender la cuenta.'
      );
    } finally {
      setProcesandoId(null);
    }
  };

  const pendientesCount = usuarios.filter(
    (u) => u.estado_verificacion === 'pendiente' && u.rol_v5 !== 'admin'
  ).length;

  const termino = busqueda.trim().toLowerCase();
  const filtrados = usuarios.filter((u) => {
    if (u.rol_v5 === 'admin') return false;
    if (filtroEstado !== 'todos' && u.estado_verificacion !== filtroEstado) return false;
    if (filtroRol !== 'todos' && u.rol_v5 !== filtroRol) return false;
    if (termino) {
      const match =
        u.nombre_completo.toLowerCase().includes(termino) ||
        u.email.toLowerCase().includes(termino) ||
        u.cedula_identidad.toLowerCase().includes(termino) ||
        (u.nombre_representante || '').toLowerCase().includes(termino);
      if (!match) return false;
    }
    return true;
  });

  const restablecerFiltros = () => {
    setFiltroEstado('todos');
    setFiltroRol('todos');
    setBusqueda('');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.centered}>
          {/* Cabecera Admin */}
          <View style={styles.headerCard}>
            <View style={styles.headerTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTag}>Consola de acreditación · Fundaoboe</Text>
                <Text style={styles.headerTitle}>Panel de verificación</Text>
                <Text style={styles.headerSub}>Sesión: {adminUser.nombre_completo}</Text>
              </View>
              <AppButton
                label="Salir"
                variant="ghost"
                icon="logout"
                compact
                onPress={onLogout}
                style={styles.logoutOnDark}
              />
            </View>
          </View>

          {/* Buscador + Botón Actualizar */}
          <View style={styles.toolbarRow}>
            <View style={styles.searchBox}>
              <AppIcon name="search" size={16} color={THEME.textSubtle} />
              <TextInput
                style={styles.searchInput}
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder="Buscar por nombre, correo o cédula..."
                placeholderTextColor={THEME.textSubtle}
                accessibilityLabel="Buscar solicitudes"
              />
              {busqueda.length > 0 && (
                <TouchableOpacity
                  style={styles.clearBtn}
                  onPress={() => setBusqueda('')}
                  accessibilityLabel="Limpiar búsqueda"
                >
                  <AppIcon name="close" size={15} color={THEME.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <AppButton
              label="Actualizar"
              variant="secondary"
              icon="refresh"
              compact
              loading={cargando}
              loadingLabel="..."
              onPress={() => cargarUsuarios()}
            />
          </View>

          {/* Filtros de Estado y Rol */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {(
              [
                ['pendiente', `Pendientes (${pendientesCount})`],
                ['verificado', 'Verificados'],
                ['suspendido', 'Suspendidos'],
                ['todos', 'Todos'],
              ] as [FiltroEstadoVerificacion, string][]
            ).map(([key, label]) => {
              const active = filtroEstado === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setFiltroEstado(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.roleChipsRow}>
            {(
              [
                ['todos', 'Todos los roles'],
                ['docente', 'Solo profesores'],
                ['estudiante', 'Solo estudiantes'],
              ] as [FiltroRol, string][]
            ).map(([key, label]) => {
              const active = filtroRol === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.subChip, active && styles.subChipActive]}
                  onPress={() => setFiltroRol(key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.subChipText, active && styles.subChipTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {exitoBanner ? (
            <View style={styles.successBanner} accessibilityRole="alert">
              <AppIcon name="check" size={16} color={THEME.successText} />
              <Text style={styles.successText}>{exitoBanner}</Text>
            </View>
          ) : null}

          {errorBanner ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Text style={styles.errorText}>{errorBanner}</Text>
              <AppButton
                label="Reintentar"
                variant="secondary"
                icon="refresh"
                compact
                onPress={() => cargarUsuarios()}
              />
            </View>
          ) : null}

          {cargando && usuarios.length === 0 ? (
            <SkeletonCardList count={3} />
          ) : filtrados.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No hay solicitudes para mostrar</Text>
              <Text style={styles.emptySub}>
                No se encontraron usuarios con los filtros seleccionados.
              </Text>
              <AppButton
                label="Restablecer filtros"
                variant="secondary"
                compact
                onPress={restablecerFiltros}
                style={{ marginTop: 12 }}
              />
            </View>
          ) : (
            <View style={styles.list}>
              {filtrados.map((u) => {
                const esVerificado = u.estado_verificacion === 'verificado';
                const esSuspendido = u.estado_verificacion === 'suspendido';
                const ocupado = procesandoId === u.id;

                return (
                  <View key={u.id} style={styles.userCard}>
                    <View style={styles.userTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.userName} selectable>
                          {u.nombre_completo}
                        </Text>
                        <Text style={styles.userRole}>
                          {u.rol_v5 === 'docente'
                            ? `Profesor · ${u.area_docente || 'Oboe Sinfónico'}`
                            : u.es_menor
                            ? 'Estudiante menor de edad (LOPNNA)'
                            : 'Estudiante adulto'}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.statusPill,
                          esVerificado
                            ? styles.statusOk
                            : esSuspendido
                            ? styles.statusDanger
                            : styles.statusPending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            esVerificado
                              ? { color: THEME.successText }
                              : esSuspendido
                              ? { color: THEME.dangerText }
                              : { color: THEME.warnText },
                          ]}
                        >
                          {esVerificado
                            ? 'Verificado'
                            : esSuspendido
                            ? 'Suspendido'
                            : 'Pendiente'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metaList}>
                      <Text style={styles.metaItem} selectable>
                        Correo: {u.email}
                      </Text>
                      <Text style={styles.metaItem} selectable>
                        Cédula: {u.cedula_identidad}
                        {u.telefono ? ` · Tel: ${u.telefono}` : ''}
                      </Text>
                      {u.es_menor && u.nombre_representante ? (
                        <Text style={styles.metaLopnna} selectable>
                          Representante legal: {u.nombre_representante} ({u.cedula_representante || 'Sin cédula'})
                        </Text>
                      ) : null}
                    </View>

                    {/* UX-03: Solo la acción contextual como primaria; destructiva siempre outline con modal */}
                    <View style={styles.cardActions}>
                      {!esVerificado && (
                        <AppButton
                          label="Aprobar cuenta"
                          variant="success"
                          icon="check"
                          compact
                          loading={ocupado}
                          loadingLabel="Aprobando..."
                          disabled={Boolean(procesandoId)}
                          onPress={() => handleAprobar(u)}
                          style={{ flex: 1 }}
                        />
                      )}
                      {!esSuspendido && (
                        <AppButton
                          label="Suspender"
                          variant="destructive"
                          icon="close"
                          compact
                          disabled={Boolean(procesandoId)}
                          onPress={() => setUsuarioASuspender(u)}
                          style={{ flex: 1 }}
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
        <CursosPanel admin />
      </ScrollView>

      <ConfirmModal
        visible={usuarioASuspender !== null}
        title="¿Suspender esta cuenta?"
        description={
          usuarioASuspender
            ? `La cuenta de ${usuarioASuspender.nombre_completo} perderá acceso al directorio completo, al chat interno y a la publicación de reseñas hasta que vuelva a ser aprobada.`
            : ''
        }
        cancelLabel="Mantener activa"
        confirmLabel="Suspender cuenta"
        destructive
        loading={Boolean(procesandoId)}
        onCancel={() => setUsuarioASuspender(null)}
        onConfirm={confirmarSuspension}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.background,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  centered: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    alignSelf: 'center',
    gap: 12,
  },
  headerCard: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    ...SHADOWS.card,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTag: {
    color: THEME.gold,
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 4,
  },
  headerTitle: {
    color: THEME.surface,
    fontSize: 20,
    fontWeight: '700',
  },
  headerSub: {
    color: THEME.surfaceSub,
    fontSize: 12.5,
    marginTop: 4,
  },
  logoutOnDark: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.sm,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    minHeight: LAYOUT.minTapTarget,
    paddingLeft: 12,
    paddingRight: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: THEME.textBody,
    paddingVertical: 8,
  },
  clearBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: {
    gap: 8,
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
  roleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
  },
  subChipActive: {
    backgroundColor: THEME.surfaceSub,
    borderColor: THEME.primary,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  subChipTextActive: {
    color: THEME.primary,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.successTint,
    borderRadius: RADII.sm,
    padding: 10,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: THEME.successText,
  },
  errorBanner: {
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.md,
    padding: 12,
    gap: 8,
    alignItems: 'flex-start',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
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
  emptySub: {
    fontSize: 13,
    color: THEME.textMuted,
  },
  list: {
    gap: 10,
  },
  userCard: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 14,
    gap: 10,
    ...SHADOWS.subtle,
  },
  userTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  userName: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  userRole: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  statusPending: {
    backgroundColor: THEME.warnTint,
  },
  statusOk: {
    backgroundColor: THEME.successTint,
  },
  statusDanger: {
    backgroundColor: THEME.dangerTint,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  metaList: {
    gap: 3,
  },
  metaItem: {
    fontSize: 13,
    color: THEME.textBody,
  },
  metaLopnna: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.warnText,
    backgroundColor: THEME.warnTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.sm,
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
    paddingTop: 10,
  },
});
