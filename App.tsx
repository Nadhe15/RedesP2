// App.tsx
/**
 * Enrutador raíz — ATRIL v5.0 (Endurecido: ROB-01, UX-01, UX-02, UX-03, UX-06, CLN-02).
 * - Suscribe `supabase.auth.onAuthStateChange` para revocar sesión si expira o se cierra.
 * - Oculta `topHeaderBar` y `BottomTabBar` dentro de `ChatRoomScreen` (UX-02).
 * - Contenedor responsivo centrado (`maxWidth: 820`) para Expo Web (UX-01).
 * - Botón unificado de salida con guard anti doble clic + acceso a Privacidad/Eliminación de datos.
 */
import React, { useEffect, useState } from 'react';
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import THEME, { LAYOUT, RADII } from './src/constants/theme';
import { supabase } from './src/lib/supabase';
import SplashScreen from './src/screens/SplashScreen';
import AuthLandingScreen from './src/screens/AuthLandingScreen';
import PendingVerificationScreen from './src/screens/PendingVerificationScreen';
import AdminDashboardScreen from './src/screens/AdminDashboardScreen';
import StudentTeachersScreen from './src/screens/StudentTeachersScreen';
import ArtistFeedScreen from './src/screens/ArtistFeedScreen';
import StudentProfileScreen from './src/screens/StudentProfileScreen';
import TeacherDetailScreen from './src/screens/TeacherDetailScreen';
import TeacherProfileScreen from './src/screens/TeacherProfileScreen';
import ChatInboxScreen from './src/screens/ChatInboxScreen';
import ChatRoomScreen from './src/screens/ChatRoomScreen';
import BottomTabBar, {
  StudentTabKey,
  TeacherTabKey,
} from './src/components/BottomTabBar';
import AppIcon from './src/components/AppIcon';
import AppButton from './src/components/AppButton';
import LegalModal, { LegalTab } from './src/components/LegalModal';
import {
  cerrarSesionGlobal,
  getCurrentSessionUser,
  PerfilUsuarioAtril,
  signOut,
} from './src/services/authService';
import {
  dejarDeSeguirProfesor,
  listarProfesoresSeguidos,
  seguirProfesor,
} from './src/services/followService';
import { normalizarRolV5 } from './src/services/adminService';
import { ConversacionRow, DocenteCatalogoItem } from './src/types/atril.types';

export default function App() {
  const [mostrarSplash, setMostrarSplash] = useState<boolean>(true);
  const [usuarioActual, setUsuarioActual] = useState<PerfilUsuarioAtril | null>(null);
  const [saliendo, setSaliendo] = useState<boolean>(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  const [studentTab, setStudentTab] = useState<StudentTabKey>('profesores');
  const [teacherTab, setTeacherTab] = useState<TeacherTabKey>('perfil');

  const [profesorSeleccionado, setProfesorSeleccionado] =
    useState<DocenteCatalogoItem | null>(null);
  const [conversacionActiva, setConversacionActiva] =
    useState<ConversacionRow | null>(null);
  const [followedTeacherIds, setFollowedTeacherIds] = useState<string[]>([]);
  const [togglingFollowId, setTogglingFollowId] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    const rol = usuarioActual
      ? usuarioActual.rol_v5 ?? normalizarRolV5(usuarioActual.rol)
      : null;

    if (
      usuarioActual &&
      (rol === 'estudiante' || rol === 'docente') &&
      usuarioActual.estado_verificacion === 'verificado'
    ) {
      listarProfesoresSeguidos(usuarioActual.id)
        .then((ids) => {
          if (activo) setFollowedTeacherIds(ids);
        })
        .catch(() => undefined);
    } else {
      setFollowedTeacherIds([]);
    }

    return () => {
      activo = false;
    };
  }, [usuarioActual]);

  const handleToggleFollow = async (profesorId: string) => {
    if (!usuarioActual || togglingFollowId) return;
    const yaSigue = followedTeacherIds.includes(profesorId);
    setTogglingFollowId(profesorId);

    // Actualización optimista inmediata
    setFollowedTeacherIds((prev) =>
      yaSigue ? prev.filter((id) => id !== profesorId) : [...prev, profesorId]
    );

    try {
      if (yaSigue) {
        await dejarDeSeguirProfesor(usuarioActual.id, profesorId);
      } else {
        await seguirProfesor(usuarioActual.id, profesorId);
      }
    } catch {
      // Revertir si ocurre un error explícito de validación
      setFollowedTeacherIds((prev) =>
        yaSigue ? [...prev, profesorId] : prev.filter((id) => id !== profesorId)
      );
    } finally {
      setTogglingFollowId(null);
    }
  };

  useEffect(() => {
    let montado = true;

    (async () => {
      const sesionGuardada = await getCurrentSessionUser();
      if (montado && sesionGuardada) {
        setUsuarioActual(sesionGuardada);
        setMostrarSplash(false);
      }
    })();

    // ROB-01: reaccionar a expiración o cierre de sesión en tiempo real
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (!montado) return;
      if (event === 'SIGNED_OUT') {
        setUsuarioActual(null);
        setProfesorSeleccionado(null);
        setConversacionActiva(null);
      }
    });

    return () => {
      montado = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const handleIngresoExitoso = (perfil: PerfilUsuarioAtril) => {
    const rolNorm = perfil.rol_v5 ?? normalizarRolV5(perfil.rol);
    setUsuarioActual({
      ...perfil,
      rol_v5: rolNorm,
    });
    setProfesorSeleccionado(null);
    setConversacionActiva(null);
    setStudentTab('profesores');
    setTeacherTab('perfil');
  };

  const handleCerrarSesion = async () => {
    if (saliendo) return;
    setSaliendo(true);
    try {
      await signOut();
    } catch {
      // Garantizar limpieza de sesión local aunque falle la red
    } finally {
      setUsuarioActual(null);
      setProfesorSeleccionado(null);
      setConversacionActiva(null);
      setFollowedTeacherIds([]);
      setStudentTab('profesores');
      setTeacherTab('perfil');
      setSaliendo(false);
    }
  };

  const handleCerrarSesionGlobal = async () => {
    if (saliendo) return;
    setSaliendo(true);
    try {
      await cerrarSesionGlobal();
    } catch {
      // Garantizar limpieza local aunque falle la red
    } finally {
      setUsuarioActual(null);
      setProfesorSeleccionado(null);
      setConversacionActiva(null);
      setFollowedTeacherIds([]);
      setStudentTab('profesores');
      setTeacherTab('perfil');
      setSaliendo(false);
    }
  };

  if (mostrarSplash) {
    return (
      <>
        <StatusBar style="light" />
        <SplashScreen onEnter={() => setMostrarSplash(false)} />
      </>
    );
  }

  if (!usuarioActual) {
    return (
      <>
        <StatusBar style="dark" />
        <AuthLandingScreen
          onAuthSuccess={handleIngresoExitoso}
          onPendingVerification={handleIngresoExitoso}
          onBackToSplash={() => setMostrarSplash(true)}
        />
      </>
    );
  }

  const rolActivo = usuarioActual.rol_v5 ?? normalizarRolV5(usuarioActual.rol);

  if (rolActivo !== 'admin' && usuarioActual.estado_verificacion !== 'verificado') {
    return (
      <>
        <StatusBar style="dark" />
        <PendingVerificationScreen
          usuario={usuarioActual}
          onStatusUpdated={(actualizado) => setUsuarioActual(actualizado)}
          onLogout={handleCerrarSesion}
        />
      </>
    );
  }

  if (rolActivo === 'admin') {
    return (
      <>
        <StatusBar style="dark" />
        <AdminDashboardScreen
          adminUser={usuarioActual}
          onLogout={handleCerrarSesion}
        />
      </>
    );
  }

  const esDocente = rolActivo === 'docente';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* UX-02: Ocultar topHeaderBar dentro de ChatRoomScreen para maximizar el área de mensajes */}
      {!conversacionActiva && (
        <View style={styles.topHeaderBar}>
          <View style={styles.topHeaderInner}>
            <View style={styles.roleBadge}>
              <AppIcon
                name={esDocente ? 'music' : 'shield'}
                size={15}
                color={THEME.primary}
              />
              <Text style={styles.roleBadgeText}>
                {esDocente ? 'Profesor verificado' : 'Estudiante verificado'}
              </Text>
            </View>

            <View style={styles.topActions}>
              <TouchableOpacity
                style={styles.privacyLink}
                onPress={() => setLegalTab('borrado')}
                accessibilityRole="button"
                accessibilityLabel="Privacidad y borrado de datos"
              >
                <Text style={styles.privacyLinkText}>Mis datos</Text>
              </TouchableOpacity>
              <AppButton
                label="Salir"
                variant="ghost"
                icon="logout"
                compact
                loading={saliendo}
                loadingLabel="Saliendo..."
                onPress={handleCerrarSesion}
              />
            </View>
          </View>
        </View>
      )}

      {conversacionActiva ? (
        <View style={styles.chatRoomWrapper}>
          <ChatRoomScreen
            conversacion={conversacionActiva}
            usuarioActual={usuarioActual}
            onBack={() => setConversacionActiva(null)}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.mainCentered}>
            {!esDocente && (
              <>
                {profesorSeleccionado ? (
                  <TeacherDetailScreen
                    docente={profesorSeleccionado}
                    alumnoId={usuarioActual.id}
                    nombreAlumno={usuarioActual.nombre_completo}
                    esMenorAlumno={Boolean(usuarioActual.es_menor)}
                    isFollowing={followedTeacherIds.includes(
                      profesorSeleccionado.profesor_id
                    )}
                    togglingFollow={
                      togglingFollowId === profesorSeleccionado.profesor_id
                    }
                    onToggleFollow={handleToggleFollow}
                    onBack={() => setProfesorSeleccionado(null)}
                    onOpenChatRoom={(conv) => {
                      setProfesorSeleccionado(null);
                      setStudentTab('chat');
                      setConversacionActiva(conv);
                    }}
                  />
                ) : (
                  <>
                    {studentTab === 'profesores' && (
                      <StudentTeachersScreen
                        nombreEstudiante={usuarioActual.nombre_completo}
                        onSelectTeacher={(docente) => setProfesorSeleccionado(docente)}
                      />
                    )}

                    {studentTab === 'muro' && (
                      <ArtistFeedScreen
                        followedTeacherIds={followedTeacherIds}
                        togglingTeacherId={togglingFollowId}
                        onToggleFollow={handleToggleFollow}
                        onSelectTeacher={(docente) => setProfesorSeleccionado(docente)}
                      />
                    )}

                    {studentTab === 'chat' && (
                      <ChatInboxScreen
                        usuario={usuarioActual}
                        onOpenConversation={(conv) => setConversacionActiva(conv)}
                        onExploreTeachers={() => {
                          setProfesorSeleccionado(null);
                          setStudentTab('profesores');
                        }}
                      />
                    )}

                    {studentTab === 'perfil' && (
                      <StudentProfileScreen
                        usuario={usuarioActual}
                        followedTeacherIds={followedTeacherIds}
                        onToggleFollow={handleToggleFollow}
                        onSelectTeacher={(docente) => setProfesorSeleccionado(docente)}
                        onExploreWall={() => setStudentTab('muro')}
                        onOpenPrivacy={() => setLegalTab('borrado')}
                        onGlobalSignOut={handleCerrarSesionGlobal}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {esDocente && (
              <>
                {teacherTab === 'perfil' && (
                  <TeacherProfileScreen
                    usuario={usuarioActual}
                    onGoToChats={() => setTeacherTab('chat')}
                    onLogout={handleCerrarSesion}
                    onGlobalSignOut={handleCerrarSesionGlobal}
                  />
                )}

                {teacherTab === 'muro' && (
                  <ArtistFeedScreen
                    followedTeacherIds={followedTeacherIds}
                    togglingTeacherId={togglingFollowId}
                    currentUserId={usuarioActual.id}
                    viewerRole="docente"
                    onToggleFollow={handleToggleFollow}
                    onEditOwnWall={() => setTeacherTab('perfil')}
                  />
                )}

                {teacherTab === 'chat' && (
                  <ChatInboxScreen
                    usuario={usuarioActual}
                    onOpenConversation={(conv) => setConversacionActiva(conv)}
                  />
                )}
              </>
            )}
          </View>
        </ScrollView>
      )}

      {/* UX-02: Ocultar BottomTabBar cuando hay una sala de chat abierta */}
      {!conversacionActiva && (
        !esDocente ? (
          <BottomTabBar
            variant="student"
            activeTab={studentTab}
            onSelectTab={(tab) => {
              setConversacionActiva(null);
              setProfesorSeleccionado(null);
              setStudentTab(tab);
            }}
          />
        ) : (
          <BottomTabBar
            variant="teacher"
            activeTab={teacherTab}
            onSelectTab={(tab) => {
              setConversacionActiva(null);
              setTeacherTab(tab);
            }}
          />
        )
      )}

      <LegalModal
        visible={legalTab !== null}
        initialSection={legalTab || 'borrado'}
        onClose={() => setLegalTab(null)}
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
  topHeaderBar: {
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderUi,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  topHeaderInner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.surfaceSub,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
  },
  roleBadgeText: {
    color: THEME.primary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  privacyLink: {
    minHeight: LAYOUT.minTapTarget,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  privacyLinkText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  mainCentered: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    alignSelf: 'center',
  },
  chatRoomWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    alignSelf: 'center',
    padding: 12,
  },
});
