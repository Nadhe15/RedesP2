// src/screens/ChatRoomScreen.tsx
/**
 * Sala de Chat Interno — ATRIL v5.0 (Endurecida: SEG-05, ROB-02, UX-02, UX-03, UX-05, UX-06).
 * - Ocupa todo el alto disponible (App.tsx oculta topHeaderBar y BottomTabBar en sala).
 * - Calificación de clase en Modal limpio reutilizando `ReviewFormCard` (no aplasta los mensajes).
 * - Conserva el texto escrito si falla la red y muestra aviso claro.
 * - Auto-scroll (`scrollToEnd`) al cargar/recibir mensajes y envío con Enter.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import { PerfilUsuarioAtril } from '../services/authService';
import {
  enviarMensaje,
  obtenerMensajes,
  suscribirMensajesConversacion,
} from '../services/chatService';
import {
  crearOActualizarResena,
  listarResenasDocente,
} from '../services/reviewService';
import {
  ConversacionRow,
  MensajeRow,
  ResenaProfesorRow,
} from '../types/atril.types';
import { MAX_CHAT_MESSAGE_LENGTH } from '../lib/validation';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import ReviewFormCard from '../components/ReviewFormCard';

export interface ChatRoomScreenProps {
  conversacion: ConversacionRow;
  usuarioActual: PerfilUsuarioAtril;
  onBack: () => void;
}

function formatearHoraCorta(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ChatRoomScreen({
  conversacion,
  usuarioActual,
  onBack,
}: ChatRoomScreenProps) {
  const [mensajes, setMensajes] = useState<MensajeRow[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [errorChat, setErrorChat] = useState<string | null>(null);
  const [textoInput, setTextoInput] = useState<string>('');
  const [enviando, setEnviando] = useState<boolean>(false);

  // Modal de reseña US-06 (reutiliza ReviewFormCard sin comprimir el chat)
  const [mostrarModalResena, setMostrarModalResena] = useState<boolean>(false);
  const [resenaPropia, setResenaPropia] = useState<ResenaProfesorRow | null>(null);
  const [calificacion, setCalificacion] = useState<number>(5);
  const [comentarioResena, setComentarioResena] = useState<string>('');
  const [enviandoResena, setEnviandoResena] = useState<boolean>(false);
  const [errorResena, setErrorResena] = useState<string | null>(null);
  const [exitoResena, setExitoResena] = useState<string | null>(null);

  const flatListRef = useRef<FlatList<MensajeRow> | null>(null);

  const esDocente =
    usuarioActual.rol_v5 === 'docente' || usuarioActual.rol === 'docente';
  const esEstudiante = !esDocente && usuarioActual.rol_v5 !== 'admin';
  const nombreContraparte = esDocente
    ? conversacion.nombre_alumno || 'Estudiante verificado'
    : conversacion.nombre_profesor || 'Profesor verificado';

  useEffect(() => {
    let montado = true;
    (async () => {
      setCargando(true);
      setErrorChat(null);
      try {
        const historial = await obtenerMensajes(conversacion.id);
        if (montado) {
          setMensajes(historial);
        }
      } catch (err) {
        if (montado) {
          setErrorChat(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el historial de mensajes.'
          );
        }
      } finally {
        if (montado) setCargando(false);
      }
    })();

    const unsub = suscribirMensajesConversacion(conversacion.id, (nuevo) => {
      setMensajes((prev) => {
        if (prev.some((m) => m.id === nuevo.id)) return prev;
        return [...prev, nuevo];
      });
    });

    return () => {
      montado = false;
      unsub();
    };
  }, [conversacion.id]);

  useEffect(() => {
    if (!esEstudiante) return;
    let montado = true;
    (async () => {
      try {
        const resenas = await listarResenasDocente(conversacion.profesor_id);
        const mia = resenas.find((r) => r.alumno_id === usuarioActual.id);
        if (montado && mia) {
          setResenaPropia(mia);
          setCalificacion(mia.calificacion);
          setComentarioResena(mia.comentario);
        }
      } catch {
        // Silencioso en precarga de estado de botón
      }
    })();
    return () => {
      montado = false;
    };
  }, [esEstudiante, conversacion.profesor_id, usuarioActual.id]);

  useEffect(() => {
    if (mensajes.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 60);
    }
  }, [mensajes.length]);

  const handleEnviar = async () => {
    const limpio = textoInput.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setErrorChat(null);
    try {
      const enviado = await enviarMensaje(
        conversacion.id,
        usuarioActual.id,
        limpio,
        usuarioActual.nombre_completo
      );
      // ROB-02: limpiar input SOLO si el envío en Supabase fue exitoso
      setTextoInput('');
      setMensajes((prev) => {
        if (prev.some((m) => m.id === enviado.id)) return prev;
        return [...prev, enviado];
      });
    } catch (err) {
      setErrorChat(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar tu mensaje. Tu texto se conservó para que reintentes.'
      );
    } finally {
      setEnviando(false);
    }
  };

  const handlePublicarResena = async () => {
    if (enviandoResena) return;
    setErrorResena(null);
    setExitoResena(null);
    setEnviandoResena(true);
    try {
      const guardada = await crearOActualizarResena({
        profesorId: conversacion.profesor_id,
        alumnoId: usuarioActual.id,
        nombreAlumno: usuarioActual.nombre_completo,
        esMenorAlumno: Boolean(usuarioActual.es_menor),
        areaCatedra: conversacion.area_interes || 'Cátedra Musical',
        calificacion,
        comentario: comentarioResena,
      });
      setResenaPropia(guardada);
      setMostrarModalResena(false);
      setExitoResena('¡Gracias! Tu reseña ya es visible en el perfil del profesor.');
    } catch (err) {
      setErrorResena(
        err instanceof Error ? err.message : 'No se pudo guardar tu reseña.'
      );
    } finally {
      setEnviandoResena(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Cabecera compacta de la sala */}
      <View style={styles.chatHeader}>
        <TouchableOpacity
          style={styles.backIconBtn}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Volver a mensajes"
        >
          <AppIcon name="back" size={20} color={THEME.surface} />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerName} numberOfLines={1}>
            {nombreContraparte}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {conversacion.area_interes || 'Cátedra musical'}
          </Text>
        </View>

        {esEstudiante && (
          <AppButton
            label={resenaPropia ? 'Editar reseña' : 'Calificar'}
            variant="secondary"
            icon="star"
            compact
            onPress={() => {
              setErrorResena(null);
              setMostrarModalResena(true);
            }}
          />
        )}
      </View>

      {exitoResena ? (
        <View style={styles.successBanner} accessibilityRole="alert">
          <AppIcon name="check" size={16} color={THEME.successText} />
          <Text style={styles.successBannerText}>{exitoResena}</Text>
        </View>
      ) : null}

      {errorChat ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{errorChat}</Text>
        </View>
      ) : null}

      {/* Lista de mensajes */}
      <View style={styles.messagesArea}>
        {cargando ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="small" color={THEME.primary} />
            <Text style={styles.stateText}>Cargando conversación...</Text>
          </View>
        ) : mensajes.length === 0 ? (
          <View style={styles.centerState}>
            <Text style={styles.emptyTitle}>Inicia la coordinación de tu clase</Text>
            <Text style={styles.stateText}>
              Escribe el primer mensaje para acordar horario y repertorio con tu docente.
            </Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={mensajes}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const esMio = item.remitente_id === usuarioActual.id;
              return (
                <View
                  style={[
                    styles.bubble,
                    esMio ? styles.bubbleMine : styles.bubbleOther,
                  ]}
                >
                  <Text style={[styles.bubbleText, esMio && styles.bubbleTextMine]}>
                    {item.contenido}
                  </Text>
                  <Text style={[styles.bubbleTime, esMio && styles.bubbleTimeMine]}>
                    {formatearHoraCorta(item.created_at)}
                  </Text>
                </View>
              );
            }}
          />
        )}
      </View>

      {/* Barra de envío */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          value={textoInput}
          onChangeText={(t) => {
            setTextoInput(t);
            if (errorChat) setErrorChat(null);
          }}
          placeholder="Escribe un mensaje..."
          placeholderTextColor={THEME.textSubtle}
          maxLength={MAX_CHAT_MESSAGE_LENGTH}
          returnKeyType="send"
          onSubmitEditing={handleEnviar}
          accessibilityLabel="Escribir mensaje"
        />
        <AppButton
          label="Enviar"
          variant="primary"
          icon="send"
          compact
          loading={enviando}
          loadingLabel="..."
          disabled={!textoInput.trim() || enviando}
          onPress={handleEnviar}
        />
      </View>

      {/* Modal limpio de reseña */}
      <Modal
        visible={mostrarModalResena}
        transparent
        animationType="fade"
        onRequestClose={() => setMostrarModalResena(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <ReviewFormCard
              title={
                resenaPropia
                  ? `Editar reseña para ${nombreContraparte}`
                  : `Calificar clase con ${nombreContraparte}`
              }
              calificacion={calificacion}
              comentario={comentarioResena}
              areaSeleccionada={conversacion.area_interes || 'Cátedra Musical'}
              enviando={enviandoResena}
              errorTexto={errorResena}
              submitLabel={resenaPropia ? 'Guardar cambios' : 'Publicar reseña'}
              onChangeCalificacion={setCalificacion}
              onChangeComentario={(t) => {
                setComentarioResena(t);
                if (errorResena) setErrorResena(null);
              }}
              onSubmit={handlePublicarResena}
              onCancel={() => setMostrarModalResena(false)}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.navy,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  backIconBtn: {
    width: LAYOUT.minTapTarget,
    height: LAYOUT.minTapTarget,
    borderRadius: RADII.sm,
    backgroundColor: THEME.navySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerName: {
    color: THEME.surface,
    fontSize: 15,
    fontWeight: '700',
  },
  headerSub: {
    color: THEME.gold,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.successTint,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  successBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.successText,
  },
  errorBanner: {
    backgroundColor: THEME.dangerTint,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  errorBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.dangerText,
  },
  messagesArea: {
    flex: 1,
    backgroundColor: THEME.background,
  },
  listContent: {
    padding: 14,
    gap: 8,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  stateText: {
    fontSize: 13,
    color: THEME.textMuted,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 19,
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: RADII.md,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: THEME.primary,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
  },
  bubbleText: {
    fontSize: 14,
    color: THEME.textBody,
    lineHeight: 20,
  },
  bubbleTextMine: {
    color: THEME.surface,
  },
  bubbleTime: {
    fontSize: 10.5,
    color: THEME.textSubtle,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  bubbleTimeMine: {
    color: THEME.surfaceSub,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
  },
  textInput: {
    flex: 1,
    minHeight: LAYOUT.minTapTarget,
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: THEME.textBody,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 25, 47, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalBox: {
    width: '100%',
    maxWidth: 480,
  },
});
