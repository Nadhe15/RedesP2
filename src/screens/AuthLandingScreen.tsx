// src/screens/AuthLandingScreen.tsx
/**
 * Pantalla de Acceso, Registro y Vista Pública — ATRIL v5.0
 * Endurecida y pulida (SEG-06, UX-01, UX-03..07, CLN-01, CLN-02):
 * - Contenedor centrado responsivo (`maxWidth: 580` en formularios, `820` en directorio público).
 * - Inputs estandarizados (`FormInput`: label fijo arriba, ejemplo adentro, ayuda abajo, foco visible,
 *   limpieza inmediata del error al escribir y validación al salir).
 * - Un solo recuadro legal LOPNNA (eliminada la duplicación anterior) con animación suave.
 * - Checkbox de Términos y Privacidad + modal legal + ayuda de recuperación de contraseña.
 * - Sin estilos muertos de botones demo y sin referencias a "catálogo"/"presencial".
 */
import React, { useEffect, useState } from 'react';
import {
  LayoutAnimation,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import THEME, { LAYOUT, RADII, SHADOWS } from '../constants/theme';
import {
  AVISO_LEGAL_LOPNNA_MENORES,
  AVISO_LEGAL_LOPNNA_TITULO,
  MENSAJE_GUIA_EDAD_ESTUDIANTE,
  RECUADRO_SEGURIDAD_MENOR_LOPNNA_TEXTO,
  RECUADRO_SEGURIDAD_MENOR_LOPNNA_TITULO,
} from '../constants/lopnna';
import {
  iniciarSesionUnificado,
  PerfilUsuarioAtril,
  registrarUsuarioUnificado,
} from '../services/authService';
import {
  AREAS_CATEDRAS_OFICIALES,
  obtenerCatalogoDocentes,
} from '../services/teacherCatalogService';
import { DocenteCatalogoItem, TipoDocumentoIdentidad } from '../types/atril.types';
import {
  formatearDocumentoIdentidad,
  MIN_PASSWORD_LENGTH,
  validarDocumentoIdentidad,
  validarFormularioAuthV5,
} from '../lib/validation';
import AppButton from '../components/AppButton';
import AppIcon from '../components/AppIcon';
import FormInput from '../components/FormInput';
import LegalModal, { LegalTab } from '../components/LegalModal';
import SkeletonCardList from '../components/SkeletonLoader';
import ArtistMediaWall from '../components/ArtistMediaWall';
import PhoneCountryInput from '../components/PhoneCountryInput';
import { DEFAULT_COUNTRY_ISO } from '../constants/countryCodes';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface AuthLandingScreenProps {
  onAuthSuccess: (usuario: PerfilUsuarioAtril) => void;
  onPendingVerification: (usuario: PerfilUsuarioAtril) => void;
  onBackToSplash?: () => void;
}

type SeccionSuperior = 'acceso' | 'profesores' | 'quienes';
type ModoAuth = 'login' | 'registro';
type RolRegistro = 'estudiante' | 'docente';
type ModoLoginUi = 'email' | 'cedula' | 'pasaporte';

const OPCIONES_DOC_IDENTIDAD: {
  key: TipoDocumentoIdentidad;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'cedula_v', label: 'Cédula (V-)', shortLabel: 'V-' },
  { key: 'cedula_e', label: 'Cédula (E-)', shortLabel: 'E-' },
  { key: 'pasaporte', label: 'Pasaporte', shortLabel: 'Pasaporte' },
];

interface DocumentIdFieldProps {
  groupLabel: string;
  inputLabel: string;
  tipo: TipoDocumentoIdentidad;
  numero: string;
  compactLabels?: boolean;
  helperFallback?: string;
  errorText?: string;
  onChangeTipo: (t: TipoDocumentoIdentidad) => void;
  onChangeNumero: (n: string) => void;
  onBlur: () => void;
}

function DocumentIdField({
  groupLabel,
  inputLabel,
  tipo,
  numero,
  compactLabels = false,
  helperFallback,
  errorText,
  onChangeTipo,
  onChangeNumero,
  onBlur,
}: DocumentIdFieldProps) {
  const normalizado = formatearDocumentoIdentidad(tipo, numero);
  const placeholder =
    tipo === 'cedula_v'
      ? 'Ej. 28450123'
      : tipo === 'cedula_e'
      ? 'Ej. 84123456'
      : 'Ej. AB123456';

  return (
    <View style={{ marginBottom: 4 }}>
      <Text style={styles.groupLabel}>{groupLabel}</Text>
      <View style={styles.docTypeRow}>
        {OPCIONES_DOC_IDENTIDAD.map((op) => {
          const active = tipo === op.key;
          return (
            <TouchableOpacity
              key={op.key}
              style={[styles.docTypeBtn, active && styles.docTypeBtnActive]}
              onPress={() => onChangeTipo(op.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[styles.docTypeBtnText, active && styles.docTypeBtnTextActive]}
              >
                {compactLabels ? op.shortLabel : op.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FormInput
        label={inputLabel}
        placeholder={placeholder}
        helperText={
          numero.trim().length > 0
            ? `Documento normalizado: ${normalizado}${
                helperFallback ? ` · ${helperFallback}` : ''
              }`
            : helperFallback
        }
        value={numero}
        onChangeText={onChangeNumero}
        onBlur={onBlur}
        errorText={errorText}
        keyboardType={tipo === 'pasaporte' ? 'default' : 'numeric'}
        autoCapitalize={tipo === 'pasaporte' ? 'characters' : 'none'}
        autoCorrect={false}
        returnKeyType="next"
      />
    </View>
  );
}

export default function AuthLandingScreen({
  onAuthSuccess,
  onPendingVerification,
  onBackToSplash,
}: AuthLandingScreenProps) {
  const [seccion, setSeccion] = useState<SeccionSuperior>('acceso');
  const [modoAuth, setModoAuth] = useState<ModoAuth>('login');
  const [rolRegistro, setRolRegistro] = useState<RolRegistro>('estudiante');
  const [esMenorEdad, setEsMenorEdad] = useState<boolean>(false);

  const [nombreCompleto, setNombreCompleto] = useState('');
  const [tipoDocRegistro, setTipoDocRegistro] = useState<TipoDocumentoIdentidad>('cedula_v');
  const [numeroDocRegistro, setNumeroDocRegistro] = useState('');
  const [paisTelefonoIso, setPaisTelefonoIso] = useState<string>(DEFAULT_COUNTRY_ISO);
  const [telefonoLocal, setTelefonoLocal] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mostrarClave, setMostrarClave] = useState(false);
  const [mostrarConfirmClave, setMostrarConfirmClave] = useState(false);
  const [areaDocente, setAreaDocente] = useState<string>(AREAS_CATEDRAS_OFICIALES[0]);
  const [esOtraCatedra, setEsOtraCatedra] = useState(false);
  const [otraCatedraTexto, setOtraCatedraTexto] = useState('');
  const [nombreRepresentante, setNombreRepresentante] = useState('');
  const [tipoDocRepresentante, setTipoDocRepresentante] =
    useState<TipoDocumentoIdentidad>('cedula_v');
  const [numeroDocRepresentante, setNumeroDocRepresentante] = useState('');
  const [aceptoTerminos, setAceptoTerminos] = useState(false);

  // Selector de ingreso unificado: Correo | Cédula (V/E) | Pasaporte
  const [modoLoginUi, setModoLoginUi] = useState<ModoLoginUi>('email');
  const [tipoCedulaLogin, setTipoCedulaLogin] = useState<'cedula_v' | 'cedula_e'>('cedula_v');
  const [numeroDocLogin, setNumeroDocLogin] = useState('');

  const cedula = formatearDocumentoIdentidad(tipoDocRegistro, numeroDocRegistro);
  const cedulaRepresentante = formatearDocumentoIdentidad(
    tipoDocRepresentante,
    numeroDocRepresentante
  );
  const areaDocenteFinal = esOtraCatedra ? otraCatedraTexto.trim() : areaDocente;
  const tipoDocLoginActual: TipoDocumentoIdentidad =
    modoLoginUi === 'pasaporte' ? 'pasaporte' : tipoCedulaLogin;
  const modoLoginValidacion: 'email' | TipoDocumentoIdentidad =
    modoLoginUi === 'email' ? 'email' : tipoDocLoginActual;
  const documentoLoginFormateado =
    modoLoginUi === 'email'
      ? ''
      : formatearDocumentoIdentidad(tipoDocLoginActual, numeroDocLogin);

  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [mostrarAyudaClave, setMostrarAyudaClave] = useState(false);

  // Directorio externo público y Muro Público del Artista
  const [docentesExternos, setDocentesExternos] = useState<DocenteCatalogoItem[]>([]);
  const [artistaMuroActivo, setArtistaMuroActivo] = useState<DocenteCatalogoItem | null>(null);
  const [cargandoDocentes, setCargandoDocentes] = useState(false);
  const [errorDocentes, setErrorDocentes] = useState<string | null>(null);

  const cargarVistaExterna = async () => {
    setCargandoDocentes(true);
    setErrorDocentes(null);
    try {
      const lista = await obtenerCatalogoDocentes({ limit: 30, soloMuroPublico: true });
      setDocentesExternos(lista);
    } catch (err) {
      setErrorDocentes(
        err instanceof Error ? err.message : 'No se pudo cargar el directorio público.'
      );
    } finally {
      setCargandoDocentes(false);
    }
  };

  useEffect(() => {
    if (seccion === 'profesores' && docentesExternos.length === 0) {
      cargarVistaExterna();
    }
  }, [seccion]);

  const limpiarErrorCampo = (campo: string) => {
    if (errores[campo] || errores.general) {
      setErrores((prev) => {
        const next = { ...prev };
        delete next[campo];
        delete next.general;
        return next;
      });
    }
  };

  const construirValidacionInput = () => ({
    modoAuth,
    rolRegistro,
    esMenorEdad,
    nombreCompleto,
    cedula,
    telefono,
    email,
    password,
    confirmPassword: modoAuth === 'registro' ? confirmPassword : undefined,
    modoLogin: modoAuth === 'login' ? modoLoginValidacion : undefined,
    documentoLogin:
      modoAuth === 'login' && modoLoginUi !== 'email'
        ? documentoLoginFormateado
        : undefined,
    areaDocente: areaDocenteFinal,
    nombreRepresentante,
    cedulaRepresentante,
    aceptoTerminos: modoAuth === 'registro' ? aceptoTerminos : undefined,
  });

  const ejecutarValidacionCompleta = () => {
    const res = validarFormularioAuthV5(construirValidacionInput());
    const erroresComb: Record<string, string> = { ...res.errores };

    if (modoAuth === 'registro') {
      const docCheck = validarDocumentoIdentidad(tipoDocRegistro, numeroDocRegistro);
      if (!docCheck.esValido && docCheck.error && !erroresComb.cedula) {
        erroresComb.cedula = docCheck.error;
      }
      if (rolRegistro === 'estudiante' && esMenorEdad) {
        const repCheck = validarDocumentoIdentidad(
          tipoDocRepresentante,
          numeroDocRepresentante
        );
        if (!repCheck.esValido && repCheck.error && !erroresComb.cedulaRepresentante) {
          erroresComb.cedulaRepresentante = repCheck.error;
        }
      }
    } else if (modoLoginUi !== 'email') {
      const loginCheck = validarDocumentoIdentidad(tipoDocLoginActual, numeroDocLogin);
      if (!loginCheck.esValido && loginCheck.error && !erroresComb.documentoLogin) {
        erroresComb.documentoLogin = loginCheck.error;
      }
    }

    return {
      esValido: Object.keys(erroresComb).length === 0,
      errores: erroresComb,
    };
  };

  const validarCampoIndividual = (campo: string) => {
    const res = ejecutarValidacionCompleta();
    if (res.errores[campo]) {
      setErrores((prev) => ({ ...prev, [campo]: res.errores[campo] }));
    }
  };

  const handleSubmitAuth = async () => {
    if (enviando) return;
    const res = ejecutarValidacionCompleta();

    if (!res.esValido) {
      setErrores(res.errores);
      return;
    }

    setErrores({});
    setEnviando(true);
    try {
      if (modoAuth === 'login') {
        const perfil =
          modoLoginUi === 'email'
            ? await iniciarSesionUnificado(email, password, { tipoIdentificador: 'email' })
            : await iniciarSesionUnificado(documentoLoginFormateado, password, {
                tipoIdentificador: 'documento',
              });
        if (perfil.rol_v5 === 'admin' || perfil.estado_verificacion === 'verificado') {
          onAuthSuccess(perfil);
        } else {
          onPendingVerification(perfil);
        }
      } else {
        const perfil = await registrarUsuarioUnificado({
          nombreCompleto,
          cedula,
          telefono,
          email,
          password,
          rol: rolRegistro,
          esMenor: rolRegistro === 'estudiante' ? esMenorEdad : false,
          tipoEstudiante:
            rolRegistro === 'estudiante'
              ? esMenorEdad
                ? 'apoderado'
                : 'estudiante_adulto'
              : undefined,
          nombreRepresentante:
            rolRegistro === 'estudiante' && esMenorEdad
              ? nombreRepresentante
              : undefined,
          cedulaRepresentante:
            rolRegistro === 'estudiante' && esMenorEdad
              ? cedulaRepresentante
              : undefined,
          areaDocente: rolRegistro === 'docente' ? areaDocenteFinal : undefined,
          aceptoTerminos,
        });
        onPendingVerification(perfil);
      }
    } catch (err) {
      setErrores({
        general:
          err instanceof Error
            ? err.message
            : 'No se pudo completar la operación. Verifica tus datos e intenta de nuevo.',
      });
    } finally {
      setEnviando(false);
    }
  };

  const cambiarModo = (nuevo: ModoAuth) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setModoAuth(nuevo);
    setErrores({});
    setMostrarAyudaClave(false);
  };

  const cambiarEdad = (menor: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setEsMenorEdad(menor);
    limpiarErrorCampo('nombreRepresentante');
    limpiarErrorCampo('cedulaRepresentante');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.centered,
            seccion === 'acceso' ? styles.centeredAuth : styles.centeredWide,
          ]}
        >
          {/* Encabezado institucional */}
          <View style={styles.headerBanner}>
            <View style={styles.brandRow}>
              <View style={styles.brandLogo}>
                <AppIcon name="music" size={18} color={THEME.gold} />
                <Text style={styles.brandText}>ATRIL</Text>
              </View>
            </View>
            <Text style={styles.bannerTitle}>Formación musical con Fundaoboe</Text>
            <Text style={styles.bannerSub}>
              Cátedras oficiales verificadas por Fundaoboe
            </Text>
          </View>

          {/* Navegación superior limpia (3 secciones) */}
          <View style={styles.topNav} accessibilityRole="tablist">
            {(
              [
                ['acceso', 'Acceso'],
                ['profesores', 'Profesores'],
                ['quienes', 'Quiénes somos'],
              ] as [SeccionSuperior, string][]
            ).map(([key, label]) => {
              const active = seccion === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.topNavBtn, active && styles.topNavBtnActive]}
                  onPress={() => setSeccion(key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.topNavText, active && styles.topNavTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* SECCIÓN 1: ACCESO / REGISTRO */}
          {seccion === 'acceso' && (
            <View style={styles.card}>
              {/* Selector Ingresar / Crear cuenta */}
              <View style={styles.modeSwitch}>
                <TouchableOpacity
                  style={[styles.modeBtn, modoAuth === 'login' && styles.modeBtnActive]}
                  onPress={() => cambiarModo('login')}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: modoAuth === 'login' }}
                >
                  <Text
                    style={[
                      styles.modeBtnText,
                      modoAuth === 'login' && styles.modeBtnTextActive,
                    ]}
                  >
                    Ingresar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, modoAuth === 'registro' && styles.modeBtnActive]}
                  onPress={() => cambiarModo('registro')}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: modoAuth === 'registro' }}
                >
                  <Text
                    style={[
                      styles.modeBtnText,
                      modoAuth === 'registro' && styles.modeBtnTextActive,
                    ]}
                  >
                    Crear cuenta
                  </Text>
                </TouchableOpacity>
              </View>

              {modoAuth === 'registro' && (
                <>
                  <Text style={styles.groupLabel}>Selecciona tu perfil</Text>
                  <View style={styles.roleRow}>
                    <TouchableOpacity
                      style={[
                        styles.roleCard,
                        rolRegistro === 'estudiante' && styles.roleCardActive,
                      ]}
                      onPress={() => setRolRegistro('estudiante')}
                      accessibilityRole="button"
                      accessibilityState={{ selected: rolRegistro === 'estudiante' }}
                    >
                      <AppIcon
                        name="user"
                        size={18}
                        color={
                          rolRegistro === 'estudiante' ? THEME.primary : THEME.textMuted
                        }
                      />
                      <Text
                        style={[
                          styles.roleTitle,
                          rolRegistro === 'estudiante' && styles.roleTitleActive,
                        ]}
                      >
                        Estudiante
                      </Text>
                      <Text style={styles.roleHint}>Adulto o menor tutelado</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.roleCard,
                        rolRegistro === 'docente' && styles.roleCardActive,
                      ]}
                      onPress={() => setRolRegistro('docente')}
                      accessibilityRole="button"
                      accessibilityState={{ selected: rolRegistro === 'docente' }}
                    >
                      <AppIcon
                        name="music"
                        size={18}
                        color={rolRegistro === 'docente' ? THEME.primary : THEME.textMuted}
                      />
                      <Text
                        style={[
                          styles.roleTitle,
                          rolRegistro === 'docente' && styles.roleTitleActive,
                        ]}
                      >
                        Docente
                      </Text>
                      <Text style={styles.roleHint}>Aval documental y entrevista</Text>
                    </TouchableOpacity>
                  </View>

                  {rolRegistro === 'estudiante' && (
                    <View style={styles.ageBlock}>
                      <Text style={styles.groupLabel}>Edad del estudiante</Text>
                      <Text style={styles.ageGuide}>{MENSAJE_GUIA_EDAD_ESTUDIANTE}</Text>
                      <View style={styles.ageRow}>
                        <TouchableOpacity
                          style={[styles.ageChip, !esMenorEdad && styles.ageChipActive]}
                          onPress={() => cambiarEdad(false)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: !esMenorEdad }}
                        >
                          <Text
                            style={[
                              styles.ageChipText,
                              !esMenorEdad && styles.ageChipTextActive,
                            ]}
                          >
                            Mayor de 18 años
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.ageChip, esMenorEdad && styles.ageChipActive]}
                          onPress={() => cambiarEdad(true)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: esMenorEdad }}
                        >
                          <Text
                            style={[
                              styles.ageChipText,
                              esMenorEdad && styles.ageChipTextActive,
                            ]}
                          >
                            Menor de 18 (Con representante)
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  <FormInput
                    label={
                      rolRegistro === 'estudiante' && esMenorEdad
                        ? 'Nombre completo del estudiante menor'
                        : 'Nombre y apellido completos'
                    }
                    placeholder="Ej. Andrea Martínez"
                    value={nombreCompleto}
                    onChangeText={(t) => {
                      setNombreCompleto(t);
                      limpiarErrorCampo('nombreCompleto');
                    }}
                    onBlur={() => validarCampoIndividual('nombreCompleto')}
                    errorText={errores.nombreCompleto}
                    autoComplete="name"
                    returnKeyType="next"
                  />

                  <DocumentIdField
                    groupLabel="Documento de identidad — Venezolano o Extranjero"
                    inputLabel={
                      tipoDocRegistro === 'pasaporte'
                        ? 'Número de pasaporte'
                        : 'Número de cédula'
                    }
                    tipo={tipoDocRegistro}
                    numero={numeroDocRegistro}
                    helperFallback="Solo visible para el comité de acreditación de Fundaoboe."
                    errorText={errores.cedula}
                    onChangeTipo={(t) => {
                      setTipoDocRegistro(t);
                      limpiarErrorCampo('cedula');
                    }}
                    onChangeNumero={(n) => {
                      setNumeroDocRegistro(n);
                      limpiarErrorCampo('cedula');
                    }}
                    onBlur={() => validarCampoIndividual('cedula')}
                  />

                  <PhoneCountryInput
                    label="Teléfono de contacto"
                    countryIso={paisTelefonoIso}
                    localNumber={telefonoLocal}
                    onChangeCountry={(pais) => {
                      setPaisTelefonoIso(pais.iso);
                      limpiarErrorCampo('telefono');
                    }}
                    onChangeLocalNumber={(localRaw, e164) => {
                      setTelefonoLocal(localRaw);
                      setTelefono(e164);
                      limpiarErrorCampo('telefono');
                    }}
                    onBlur={() => validarCampoIndividual('telefono')}
                    errorText={errores.telefono}
                  />

                  {rolRegistro === 'docente' && (
                    <View style={{ marginBottom: 14 }}>
                      <Text style={styles.groupLabel}>Cátedra principal oficial</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.catedraChips}
                      >
                        {AREAS_CATEDRAS_OFICIALES.map((area) => {
                          const active = !esOtraCatedra && area === areaDocente;
                          return (
                            <TouchableOpacity
                              key={area}
                              style={[styles.catChip, active && styles.catChipActive]}
                              onPress={() => {
                                setEsOtraCatedra(false);
                                setAreaDocente(area);
                                limpiarErrorCampo('areaDocente');
                              }}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                            >
                              <Text
                                style={[
                                  styles.catChipText,
                                  active && styles.catChipTextActive,
                                ]}
                              >
                                {area}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                        <TouchableOpacity
                          style={[styles.catChip, esOtraCatedra && styles.catChipActive]}
                          onPress={() => {
                            setEsOtraCatedra(true);
                            limpiarErrorCampo('areaDocente');
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: esOtraCatedra }}
                        >
                          <Text
                            style={[
                              styles.catChipText,
                              esOtraCatedra && styles.catChipTextActive,
                            ]}
                          >
                            Otro
                          </Text>
                        </TouchableOpacity>
                      </ScrollView>
                      {esOtraCatedra && (
                        <View style={{ marginTop: 10 }}>
                          <FormInput
                            label="Especifica tu cátedra o instrumento"
                            placeholder="Ej. Arpa, Piano, Clarinete"
                            value={otraCatedraTexto}
                            onChangeText={(t) => {
                              setOtraCatedraTexto(t);
                              limpiarErrorCampo('areaDocente');
                            }}
                            onBlur={() => validarCampoIndividual('areaDocente')}
                            errorText={errores.areaDocente}
                            returnKeyType="next"
                          />
                        </View>
                      )}
                      {!esOtraCatedra && errores.areaDocente ? (
                        <Text style={styles.inlineError}>{errores.areaDocente}</Text>
                      ) : null}
                    </View>
                  )}

                  {/* UX-05: Un solo recuadro legal LOPNNA consolidado junto a los datos del representante */}
                  {rolRegistro === 'estudiante' && esMenorEdad && (
                    <View style={styles.lopnnaSection}>
                      <View style={styles.lopnnaAlert} accessibilityRole="alert">
                        <AppIcon name="shield" size={18} color={THEME.warnText} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.lopnnaTitle}>
                            {RECUADRO_SEGURIDAD_MENOR_LOPNNA_TITULO}
                          </Text>
                          <Text style={styles.lopnnaBody}>
                            {RECUADRO_SEGURIDAD_MENOR_LOPNNA_TEXTO}
                          </Text>
                          <Text style={styles.lopnnaLegalSub}>
                            {AVISO_LEGAL_LOPNNA_TITULO}: {AVISO_LEGAL_LOPNNA_MENORES}
                          </Text>
                        </View>
                      </View>

                      <FormInput
                        label="Nombre completo del representante legal"
                        placeholder="Ej. Carolina Mendoza"
                        value={nombreRepresentante}
                        onChangeText={(t) => {
                          setNombreRepresentante(t);
                          limpiarErrorCampo('nombreRepresentante');
                        }}
                        onBlur={() => validarCampoIndividual('nombreRepresentante')}
                        errorText={errores.nombreRepresentante}
                        returnKeyType="next"
                      />

                      <DocumentIdField
                        groupLabel="Documento del representante legal"
                        inputLabel={
                          tipoDocRepresentante === 'pasaporte'
                            ? 'Pasaporte del representante legal'
                            : 'Cédula del representante legal'
                        }
                        tipo={tipoDocRepresentante}
                        numero={numeroDocRepresentante}
                        compactLabels
                        errorText={errores.cedulaRepresentante}
                        onChangeTipo={(t) => {
                          setTipoDocRepresentante(t);
                          limpiarErrorCampo('cedulaRepresentante');
                        }}
                        onChangeNumero={(n) => {
                          setNumeroDocRepresentante(n);
                          limpiarErrorCampo('cedulaRepresentante');
                        }}
                        onBlur={() => validarCampoIndividual('cedulaRepresentante')}
                      />
                    </View>
                  )}
                </>
              )}

              {modoAuth === 'login' && (
                <View style={styles.loginMethodWrap}>
                  <Text style={styles.groupLabel}>Ingresar con</Text>
                  <View style={styles.docTypeRow} accessibilityRole="tablist">
                    {(
                      [
                        ['email', 'Correo'],
                        ['cedula', 'Cédula'],
                        ['pasaporte', 'Pasaporte'],
                      ] as [ModoLoginUi, string][]
                    ).map(([key, lbl]) => {
                      const active = modoLoginUi === key;
                      return (
                        <TouchableOpacity
                          key={key}
                          style={[styles.docTypeBtn, active && styles.docTypeBtnActive]}
                          onPress={() => {
                            setModoLoginUi(key);
                            limpiarErrorCampo('email');
                            limpiarErrorCampo('documentoLogin');
                          }}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                        >
                          <Text
                            style={[
                              styles.docTypeBtnText,
                              active && styles.docTypeBtnTextActive,
                            ]}
                          >
                            {lbl}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {modoLoginUi === 'cedula' && (
                    <View style={styles.docSubTypeRow}>
                      {(
                        [
                          ['cedula_v', 'V (Venezolano)'],
                          ['cedula_e', 'E (Extranjero)'],
                        ] as ['cedula_v' | 'cedula_e', string][]
                      ).map(([subKey, subLabel]) => {
                        const active = tipoCedulaLogin === subKey;
                        return (
                          <TouchableOpacity
                            key={subKey}
                            style={[
                              styles.docSubBtn,
                              active && styles.docSubBtnActive,
                            ]}
                            onPress={() => {
                              setTipoCedulaLogin(subKey);
                              limpiarErrorCampo('documentoLogin');
                            }}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                          >
                            <Text
                              style={[
                                styles.docSubBtnText,
                                active && styles.docSubBtnTextActive,
                              ]}
                            >
                              {subLabel}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {modoAuth === 'login' && modoLoginUi !== 'email' ? (
                <FormInput
                  label={
                    modoLoginUi === 'pasaporte'
                      ? 'Número de pasaporte'
                      : 'Número de cédula'
                  }
                  placeholder={
                    modoLoginUi === 'pasaporte' ? 'Ej. AB123456' : 'Ej. 28450123'
                  }
                  helperText={
                    numeroDocLogin.trim().length > 0
                      ? `Identificador: ${documentoLoginFormateado}`
                      : undefined
                  }
                  value={numeroDocLogin}
                  onChangeText={(t) => {
                    setNumeroDocLogin(t);
                    limpiarErrorCampo('documentoLogin');
                    limpiarErrorCampo('email');
                  }}
                  onBlur={() => validarCampoIndividual('documentoLogin')}
                  errorText={errores.documentoLogin || errores.email}
                  keyboardType={modoLoginUi === 'pasaporte' ? 'default' : 'numeric'}
                  autoCapitalize={modoLoginUi === 'pasaporte' ? 'characters' : 'none'}
                  autoCorrect={false}
                  returnKeyType="next"
                />
              ) : (
                <FormInput
                  label="Correo electrónico"
                  placeholder="usuario@correo.com"
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    limpiarErrorCampo('email');
                  }}
                  onBlur={() => validarCampoIndividual('email')}
                  errorText={errores.email}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  returnKeyType="next"
                />
              )}

              <FormInput
                label="Contraseña"
                placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
                helperText={
                  modoAuth === 'registro'
                    ? `Usa al menos ${MIN_PASSWORD_LENGTH} caracteres combinando letras y números.`
                    : undefined
                }
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  limpiarErrorCampo('password');
                  limpiarErrorCampo('confirmPassword');
                }}
                onBlur={() => validarCampoIndividual('password')}
                errorText={errores.password}
                secureTextEntry={!mostrarClave}
                autoComplete={modoAuth === 'login' ? 'current-password' : 'new-password'}
                returnKeyType={modoAuth === 'registro' ? 'next' : 'done'}
                onSubmitEditing={modoAuth === 'login' ? handleSubmitAuth : undefined}
                rightActionLabel={mostrarClave ? 'Ocultar' : 'Ver'}
                onRightActionPress={() => setMostrarClave((v) => !v)}
              />

              {modoAuth === 'registro' && (
                <FormInput
                  label="Confirmar contraseña"
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChangeText={(t) => {
                    setConfirmPassword(t);
                    limpiarErrorCampo('confirmPassword');
                  }}
                  onBlur={() => validarCampoIndividual('confirmPassword')}
                  errorText={errores.confirmPassword}
                  secureTextEntry={!mostrarConfirmClave}
                  autoComplete="new-password"
                  returnKeyType="done"
                  onSubmitEditing={handleSubmitAuth}
                  rightActionLabel={mostrarConfirmClave ? 'Ocultar' : 'Ver'}
                  onRightActionPress={() => setMostrarConfirmClave((v) => !v)}
                />
              )}

              {/* CLN-02: Consentimiento explícito de Términos y Privacidad en registro */}
              {modoAuth === 'registro' && (
                <View style={styles.consentBlock}>
                  <TouchableOpacity
                    style={styles.checkboxRow}
                    onPress={() => {
                      setAceptoTerminos((v) => !v);
                      limpiarErrorCampo('terminos');
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: aceptoTerminos }}
                  >
                    <View
                      style={[styles.checkbox, aceptoTerminos && styles.checkboxChecked]}
                    >
                      {aceptoTerminos && (
                        <AppIcon name="check" size={13} color={THEME.surface} />
                      )}
                    </View>
                    <Text style={styles.consentText}>
                      Acepto los{' '}
                      <Text
                        style={styles.consentLink}
                        onPress={() => setLegalModalTab('terminos')}
                      >
                        Términos de Uso
                      </Text>{' '}
                      y la{' '}
                      <Text
                        style={styles.consentLink}
                        onPress={() => setLegalModalTab('privacidad')}
                      >
                        Política de Privacidad y Protección de Menores (LOPNNA)
                      </Text>
                      .
                    </Text>
                  </TouchableOpacity>
                  {errores.terminos ? (
                    <Text style={styles.inlineError} accessibilityRole="alert">
                      {errores.terminos}
                    </Text>
                  ) : null}
                </View>
              )}

              {errores.general ? (
                <View style={styles.generalError} accessibilityRole="alert">
                  <AppIcon name="alert" size={16} color={THEME.danger} />
                  <Text style={styles.generalErrorText}>{errores.general}</Text>
                </View>
              ) : null}

              <AppButton
                label={modoAuth === 'login' ? 'Ingresar' : 'Enviar solicitud de cuenta'}
                variant="primary"
                fullWidth
                loading={enviando}
                loadingLabel={
                  modoAuth === 'login' ? 'Verificando acceso...' : 'Registrando solicitud...'
                }
                onPress={handleSubmitAuth}
                style={{ marginTop: 4 }}
              />

              {modoAuth === 'login' && (
                <View style={styles.loginFooter}>
                  <TouchableOpacity
                    style={styles.helpBtn}
                    onPress={() => setMostrarAyudaClave((v) => !v)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.helpBtnText}>¿Olvidaste tu contraseña?</Text>
                  </TouchableOpacity>
                  {mostrarAyudaClave && (
                    <View style={styles.helpCard}>
                      <Text style={styles.helpCardText}>
                        Para restablecer tu acceso, escribe desde tu correo registrado a{' '}
                        <Text
                          style={styles.consentLink}
                          onPress={() =>
                            Linking.openURL(
                              'mailto:acreditacion@fundaoboe.org.ve?subject=Recuperaci%C3%B3n%20de%20acceso%20ATRIL'
                            ).catch(() => {})
                          }
                        >
                          acreditacion@fundaoboe.org.ve
                        </Text>
                        .
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <View style={styles.legalLinksRow}>
                <TouchableOpacity onPress={() => setLegalModalTab('privacidad')}>
                  <Text style={styles.legalMiniLink}>Privacidad</Text>
                </TouchableOpacity>
                <Text style={styles.legalDot}>·</Text>
                <TouchableOpacity onPress={() => setLegalModalTab('terminos')}>
                  <Text style={styles.legalMiniLink}>Términos</Text>
                </TouchableOpacity>
                <Text style={styles.legalDot}>·</Text>
                <TouchableOpacity onPress={() => setLegalModalTab('borrado')}>
                  <Text style={styles.legalMiniLink}>Borrar mis datos</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SECCIÓN 2: DIRECTORIO PÚBLICO DE PROFESORES Y MURO PÚBLICO DEL ARTISTA */}
          {seccion === 'profesores' && (
            artistaMuroActivo ? (
              <View style={styles.publicWallContainer}>
                <TouchableOpacity
                  style={styles.backWallBtn}
                  onPress={() => setArtistaMuroActivo(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Volver al directorio público"
                >
                  <AppIcon name="back" size={16} color={THEME.primary} />
                  <Text style={styles.backWallText}>Volver al directorio</Text>
                </TouchableOpacity>

                <View style={styles.publicWallHero}>
                  <View style={styles.publicWallBadge}>
                    <AppIcon name="shield" size={13} color={THEME.gold} />
                    <Text style={styles.publicWallBadgeText}>
                      Muro Público del Artista · Fundaoboe
                    </Text>
                  </View>
                  <Text style={styles.publicWallName}>{artistaMuroActivo.nombre}</Text>
                  <Text style={styles.publicWallLevel}>
                    {artistaMuroActivo.nivel_docente}
                  </Text>
                  <Text style={styles.publicWallModality}>
                    Cátedra: {artistaMuroActivo.areaPrincipal}
                  </Text>
                </View>

                <View style={styles.card}>
                  <Text style={styles.sectionHeading}>Biografía y enfoque pedagógico</Text>
                  <Text style={styles.aboutBody}>{artistaMuroActivo.bio}</Text>

                  <Text style={styles.publicChipsTitle}>Cátedras certificadas</Text>
                  <View style={styles.publicChipsWrap}>
                    {artistaMuroActivo.areasCertificadas.map((a) => (
                      <View key={a} style={styles.publicChip}>
                        <Text style={styles.publicChipText}>{a}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <ArtistMediaWall
                  trayectoria={artistaMuroActivo.trayectoria}
                  muestras={artistaMuroActivo.muestrasMultimedia || []}
                />

                <View style={styles.card}>
                  <View style={styles.publicPrivacyRow}>
                    <AppIcon name="lock" size={15} color={THEME.primary} />
                    <Text style={styles.publicPrivacyText}>
                      Por seguridad institucional, el contacto se realiza únicamente dentro del
                      chat interno de ATRIL con cuenta verificada.
                    </Text>
                  </View>
                  <AppButton
                    label="Ingresar para contactar por chat"
                    variant="primary"
                    icon="chat"
                    fullWidth
                    onPress={() => {
                      setArtistaMuroActivo(null);
                      setSeccion('acceso');
                      setModoAuth('login');
                    }}
                    style={{ marginTop: 12 }}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.sectionHeading}>Directorio público de las 8 cátedras</Text>
                <Text style={styles.sectionSub}>
                  Explora el Muro Público del Artista de cada profesor verificado por Fundaoboe
                  (biografía, trayectoria y muestras de audio o video). Para coordinar clases por
                  chat necesitas una cuenta verificada.
                </Text>

                {cargandoDocentes ? (
                  <SkeletonCardList count={3} compact />
                ) : errorDocentes ? (
                  <View style={styles.generalError}>
                    <Text style={styles.generalErrorText}>{errorDocentes}</Text>
                    <AppButton
                      label="Reintentar"
                      variant="secondary"
                      compact
                      onPress={cargarVistaExterna}
                    />
                  </View>
                ) : docentesExternos.length === 0 ? (
                  <View style={styles.emptyPublic}>
                    <Text style={styles.emptyPublicTitle}>
                      No hay docentes publicados en este momento
                    </Text>
                    <AppButton
                      label="Actualizar"
                      variant="secondary"
                      icon="refresh"
                      compact
                      onPress={cargarVistaExterna}
                    />
                  </View>
                ) : (
                  <View style={styles.publicList}>
                    {docentesExternos.map((d) => {
                      const totalMuestras = d.muestrasMultimedia?.length || 0;
                      return (
                        <View key={d.id} style={styles.publicTeacherRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.publicTeacherName}>{d.nombre}</Text>
                            <Text style={styles.publicTeacherArea}>
                              {d.areaPrincipal}
                              {totalMuestras > 0
                                ? ` · ${totalMuestras} muestra${totalMuestras === 1 ? '' : 's'}`
                                : ''}
                            </Text>
                          </View>
                          <AppButton
                            label="Ver muro"
                            variant="secondary"
                            icon="music"
                            compact
                            onPress={() => setArtistaMuroActivo(d)}
                          />
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )
          )}

          {/* SECCIÓN 3: QUIÉNES SOMOS */}
          {seccion === 'quienes' && (
            <View style={styles.card}>
              <Text style={styles.sectionHeading}>Sobre Fundaoboe y ATRIL</Text>
              <Text style={styles.aboutBody}>
                La Fundación Venezolana del Oboe (Fundaoboe) impulsa ATRIL junto a la Universidad
                Simón Bolívar para conectar estudiantes y familias con docentes acreditados en
                cátedras musicales oficiales tuteladas por Fundaoboe.
              </Text>
              <Text style={styles.aboutBody}>
                Todas las cuentas pasan por acreditación institucional vía
                acreditacion@fundaoboe.org.ve, con un filtro más riguroso para profesores
                (revisión de trayectoria y entrevista) y protección obligatoria de menores bajo la
                LOPNNA.
              </Text>
              <AppButton
                label="Crear mi cuenta"
                variant="primary"
                fullWidth
                onPress={() => {
                  setSeccion('acceso');
                  setModoAuth('registro');
                }}
                style={{ marginTop: 12 }}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <LegalModal
        visible={legalModalTab !== null}
        initialSection={legalModalTab || 'privacidad'}
        onClose={() => setLegalModalTab(null)}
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
    paddingBottom: 36,
  },
  centered: {
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  centeredAuth: {
    maxWidth: LAYOUT.authMaxWidth,
  },
  centeredWide: {
    maxWidth: LAYOUT.maxWidth,
  },
  headerBanner: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    ...SHADOWS.card,
  },
  brandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  brandLogo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: THEME.gold,
  },
  brandText: {
    color: THEME.surface,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 2,
  },
  bannerTitle: {
    color: THEME.surface,
    fontSize: 19,
    fontWeight: '700',
  },
  bannerSub: {
    color: THEME.gold,
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 3,
  },
  topNav: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 4,
    gap: 4,
  },
  topNavBtn: {
    flex: 1,
    minHeight: LAYOUT.minTapTarget,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topNavBtnActive: {
    backgroundColor: THEME.primary,
  },
  topNavText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  topNavTextActive: {
    color: THEME.surface,
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    padding: 18,
    ...SHADOWS.card,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.background,
    borderRadius: RADII.md,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: THEME.surface,
    ...SHADOWS.subtle,
  },
  modeBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  modeBtnTextActive: {
    color: THEME.primary,
    fontWeight: '700',
  },
  loginMethodWrap: {
    marginBottom: 4,
  },
  docTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  docTypeBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    backgroundColor: THEME.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  docTypeBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  docTypeBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textBody,
  },
  docTypeBtnTextActive: {
    color: THEME.surface,
    fontWeight: '700',
  },
  docSubTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  docSubBtn: {
    flex: 1,
    minHeight: 34,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    backgroundColor: THEME.surfaceSub,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  docSubBtnActive: {
    borderColor: THEME.primary,
    backgroundColor: '#E0EAFF',
  },
  docSubBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  docSubBtnTextActive: {
    color: THEME.primary,
    fontWeight: '700',
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textTitle,
    marginBottom: 8,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  roleCard: {
    flex: 1,
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1.25,
    borderColor: THEME.borderUi,
    backgroundColor: THEME.background,
    gap: 4,
  },
  roleCardActive: {
    borderColor: THEME.primary,
    backgroundColor: THEME.surfaceSub,
  },
  roleTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  roleTitleActive: {
    color: THEME.primary,
  },
  roleHint: {
    fontSize: 11.5,
    color: THEME.textMuted,
  },
  ageBlock: {
    marginBottom: 14,
  },
  ageGuide: {
    fontSize: 12,
    color: THEME.textMuted,
    lineHeight: 17,
    marginBottom: 8,
  },
  ageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ageChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    backgroundColor: THEME.background,
  },
  ageChipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  ageChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textBody,
  },
  ageChipTextActive: {
    color: THEME.surface,
  },
  catedraChips: {
    gap: 8,
    paddingVertical: 2,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    backgroundColor: THEME.background,
  },
  catChipActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  catChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textBody,
  },
  catChipTextActive: {
    color: THEME.surface,
  },
  lopnnaSection: {
    backgroundColor: '#FFFBEB',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: THEME.warnBorder,
    padding: 12,
    marginBottom: 14,
  },
  lopnnaAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  lopnnaTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.warnText,
    marginBottom: 4,
  },
  lopnnaBody: {
    fontSize: 12.5,
    color: THEME.warnText,
    lineHeight: 18,
  },
  lopnnaLegalSub: {
    fontSize: 11.5,
    color: THEME.textMuted,
    lineHeight: 16.5,
    marginTop: 6,
  },
  consentBlock: {
    marginBottom: 12,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: THEME.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  consentText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.textBody,
    lineHeight: 18,
  },
  consentLink: {
    color: THEME.primary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  inlineError: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.danger,
    marginTop: 5,
  },
  generalError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.dangerTint,
    borderRadius: RADII.sm,
    padding: 10,
    marginBottom: 10,
  },
  generalErrorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: THEME.dangerText,
  },
  loginFooter: {
    marginTop: 12,
    alignItems: 'center',
  },
  helpBtn: {
    minHeight: LAYOUT.minTapTarget,
    justifyContent: 'center',
  },
  helpBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.primary,
  },
  helpCard: {
    backgroundColor: THEME.surfaceSub,
    borderRadius: RADII.sm,
    padding: 10,
    width: '100%',
  },
  helpCardText: {
    fontSize: 12.5,
    color: THEME.textBody,
    lineHeight: 18,
  },
  legalLinksRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.borderSoft,
  },
  legalMiniLink: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textMuted,
  },
  legalDot: {
    color: THEME.borderStrong,
  },
  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.textTitle,
    marginBottom: 6,
  },
  sectionSub: {
    fontSize: 13,
    color: THEME.textMuted,
    lineHeight: 19,
    marginBottom: 14,
  },
  emptyPublic: {
    padding: 16,
    gap: 10,
    alignItems: 'flex-start',
  },
  emptyPublicTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.textTitle,
  },
  publicList: {
    gap: 10,
  },
  publicTeacherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.background,
    borderWidth: 1,
    borderColor: THEME.borderSoft,
    borderRadius: RADII.md,
    padding: 12,
  },
  publicTeacherName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: THEME.textTitle,
  },
  publicTeacherArea: {
    fontSize: 12.5,
    color: THEME.primary,
    fontWeight: '500',
    marginTop: 2,
  },
  aboutBody: {
    fontSize: 14,
    color: THEME.textBody,
    lineHeight: 21,
    marginBottom: 10,
  },
  publicWallContainer: {
    gap: 12,
  },
  backWallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: LAYOUT.minTapTarget,
    alignSelf: 'flex-start',
  },
  backWallText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  publicWallHero: {
    backgroundColor: THEME.navy,
    borderRadius: RADII.lg,
    padding: 18,
    ...SHADOWS.card,
  },
  publicWallBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: THEME.navySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    marginBottom: 10,
  },
  publicWallBadgeText: {
    color: THEME.gold,
    fontSize: 11.5,
    fontWeight: '600',
  },
  publicWallName: {
    color: THEME.surface,
    fontSize: 19,
    fontWeight: '700',
  },
  publicWallLevel: {
    color: THEME.surfaceSub,
    fontSize: 13,
    marginTop: 3,
  },
  publicWallModality: {
    color: THEME.gold,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  publicChipsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textTitle,
    marginTop: 6,
    marginBottom: 8,
  },
  publicChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  publicChip: {
    backgroundColor: THEME.surfaceSub,
    borderWidth: 1,
    borderColor: THEME.borderUi,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  publicChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.primary,
  },
  publicPrivacyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: THEME.surfaceSub,
    borderRadius: RADII.md,
    padding: 12,
  },
  publicPrivacyText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.textMuted,
    lineHeight: 18,
  },
});
