// tests/atril.test.ts
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizarRolV5,
  normalizarEstadoVerificacion,
  actualizarEstadoVerificacion,
  aprobarUsuario,
  suspenderUsuario,
  listarUsuariosVerificacion,
  obtenerUsuarioDeCacheAdmin,
  sincronizarUsuarioEnCacheAdmin,
  limpiarCacheAdmin,
} from '../src/services/adminService';
import {
  registrarUsuarioUnificado,
  iniciarSesionUnificado,
  consultarEstadoVerificacionActual,
  getCurrentSessionUser,
  signOut,
  cerrarSesionGlobal,
  cambiarContrasenaActual,
  signUpStudent,
  signInStudent,
  registrarUsuarioConRol,
  iniciarSesionConRol,
} from '../src/services/authService';
import {
  AREAS_CATEDRAS_OFICIALES,
  obtenerCatalogoDocentes,
  obtenerDocentePorId,
  obtenerPerfilDocentePropio,
  guardarMuroPublicoArtista,
  sanitizarMuestrasMultimedia,
} from '../src/services/teacherCatalogService';
import {
  obtenerOCrearConversacion,
  listarConversacionesUsuario,
  obtenerMensajes,
  enviarMensaje,
  suscribirMensajesConversacion,
  limpiarCacheChat,
} from '../src/services/chatService';
import {
  validarEntradaResena,
  calcularResumenValoracion,
  crearOActualizarResena,
  listarResenasDocente,
  obtenerResumenValoracionesMultiples,
  resetCacheResenasLocal,
} from '../src/services/reviewService';
import {
  validarFormularioAuthV5,
  validarFortalezaContrasena,
  formatearNombrePublicoResena,
  esIdentificadorSeguro,
  validarUrlMuestraMultimedia,
  extraerYoutubeVideoId,
  validarMuestraMultimedia,
  validarMuroPublicoArtista,
  formatearDocumentoIdentidad,
  validarDocumentoIdentidad,
} from '../src/lib/validation';
import { sanitizeLogMetadata, emitStructuredLog } from '../src/lib/logger';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_ISO,
  filtrarPaisesPorBusqueda,
  formatearTelefonoInternacional,
  obtenerPaisPorIso,
  validarNumeroTelefonoLocal,
} from '../src/constants/countryCodes';
import {
  listarProfesoresSeguidos,
  seguirProfesor,
  dejarDeSeguirProfesor,
  limpiarCacheSeguidos,
} from '../src/services/followService';
import { testDb } from './supabase-test-db';

describe('1. PRUEBAS UNITARIAS — ATRIL v5.0 (CU-001 a CU-013)', () => {
  beforeEach(() => {
    testDb.reset();
  });

  it('CU-001: normalizarRolV5 mapea correctamente roles válidos, variantes legacy y valores nulos', () => {
    assert.equal(normalizarRolV5('admin'), 'admin');
    assert.equal(normalizarRolV5('  ADMINISTRADOR '), 'admin');
    assert.equal(normalizarRolV5('docente'), 'docente');
    assert.equal(normalizarRolV5('profesor_docente'), 'docente');
    assert.equal(normalizarRolV5('Profesor'), 'docente');
    assert.equal(normalizarRolV5('estudiante'), 'estudiante');
    assert.equal(normalizarRolV5('representante'), 'estudiante');
    assert.equal(normalizarRolV5(''), 'estudiante');
    assert.equal(normalizarRolV5(null), 'estudiante');
    assert.equal(normalizarRolV5(undefined), 'estudiante');
  });

  it('CU-002: normalizarEstadoVerificacion garantiza mínimo privilegio retornando pendiente por defecto', () => {
    assert.equal(normalizarEstadoVerificacion('verificado'), 'verificado');
    assert.equal(normalizarEstadoVerificacion(' VERIFICADO '), 'verificado');
    assert.equal(normalizarEstadoVerificacion('suspendido'), 'suspendido');
    assert.equal(normalizarEstadoVerificacion('aprobado'), 'pendiente');
    assert.equal(normalizarEstadoVerificacion(''), 'pendiente');
    assert.equal(normalizarEstadoVerificacion(null), 'pendiente');
    assert.equal(normalizarEstadoVerificacion(undefined), 'pendiente');
  });

  it('CU-003: validarFormularioAuthV5 valida límites exactos para estudiante adulto (3, 5, 7, 8 chars)', () => {
    const casoLimiteValido = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: false,
      nombreCompleto: 'Ana',
      cedula: '12345',
      telefono: '0412000',
      email: 'test.adulto@example.org',
      password: 'Oboe2026',
    });
    assert.equal(casoLimiteValido.esValido, true);
    assert.deepEqual(casoLimiteValido.errores, {});

    const casoInvalido = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: false,
      nombreCompleto: 'An',
      cedula: '1234',
      telefono: '123456',
      email: 'correo-sin-arroba',
      password: '1234567',
    });
    assert.equal(casoInvalido.esValido, false);
    assert.ok(casoInvalido.errores.nombreCompleto);
    assert.ok(casoInvalido.errores.cedula);
    assert.ok(casoInvalido.errores.telefono);
    assert.ok(casoInvalido.errores.email);
    assert.ok(casoInvalido.errores.password);
  });

  it('CU-004: validarFormularioAuthV5 exige representante legal cuando esMenorEdad=true (Cumplimiento LOPNNA)', () => {
    const sinRepresentante = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: true,
      nombreCompleto: 'Mateo Menor Prueba',
      cedula: 'V-32000001',
      telefono: '04140001122',
      email: 'menor.sintetico@example.org',
      password: 'Password123!',
      nombreRepresentante: '',
      cedulaRepresentante: '',
    });
    assert.equal(sinRepresentante.esValido, false);
    assert.match(sinRepresentante.errores.nombreRepresentante, /representante legal/i);
    assert.match(sinRepresentante.errores.cedulaRepresentante, /representante legal/i);

    const conRepresentante = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: true,
      nombreCompleto: 'Mateo Menor Prueba',
      cedula: 'V-32000001',
      telefono: '04140001122',
      email: 'menor.sintetico@example.org',
      password: 'Password123!',
      nombreRepresentante: 'Carolina Tutor Prueba',
      cedulaRepresentante: 'V-14000001',
    });
    assert.equal(conRepresentante.esValido, true);
    assert.deepEqual(conRepresentante.errores, {});
  });

  it('CU-005: validarFormularioAuthV5 exige área o cátedra cuando el rol es docente', () => {
    const docenteSinArea = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'docente',
      esMenorEdad: false,
      nombreCompleto: 'Mtro. Prueba',
      cedula: 'V-11000001',
      telefono: '04129998877',
      email: 'docente.test@example.org',
      password: 'Password123!',
      areaDocente: '   ',
    });
    assert.equal(docenteSinArea.esValido, false);
    assert.ok(docenteSinArea.errores.areaDocente);

    const docenteConArea = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'docente',
      esMenorEdad: false,
      nombreCompleto: 'Mtro. Prueba',
      cedula: 'V-11000001',
      telefono: '04129998877',
      email: 'docente.test@example.org',
      password: 'Password123!',
      areaDocente: AREAS_CATEDRAS_OFICIALES[0],
    });
    assert.equal(docenteConArea.esValido, true);
  });

  it('CU-006: actualizarEstadoVerificacion rechaza userId vacío con excepción explícita', async () => {
    await assert.rejects(
      () => actualizarEstadoVerificacion('', 'verificado'),
      /El identificador del usuario \(userId\) es obligatorio/
    );
  });

  it('CU-007: obtenerCatalogoDocentes filtra por área, modalidad y búsqueda parcial sin exponer datos privados', async () => {
    testDb.tables.perfiles_profesores = [];

    const porOboe = await obtenerCatalogoDocentes({ area: 'oboe' });
    assert.ok(porOboe.length >= 1);
    assert.ok(
      porOboe.every(
        (d) =>
          d.areaPrincipal === 'Oboe Sinfónico' ||
          d.areasCertificadas.includes('Oboe Sinfónico')
      )
    );

    const porOnline = await obtenerCatalogoDocentes({ modalidad: 'online_en_vivo' });
    assert.ok(porOnline.length >= 1);
    assert.ok(
      porOnline.every((d) => d.modalidades.includes('online_en_vivo'))
    );

    const inexistente = await obtenerCatalogoDocentes({ area: 'Trompeta Espacial 999' });
    assert.equal(inexistente.length, 0);
  });

  it('CU-008: obtenerDocentePorId lanza error cuando profesorId es vacío y retorna perfil cuando es válido', async () => {
    await assert.rejects(
      () => obtenerDocentePorId(''),
      /El identificador del profesor \(profesorId\) es obligatorio/
    );

    const docente = await obtenerDocentePorId('99999999-9999-9999-9999-999999999999');
    assert.equal(docente.nombre, 'Mtro. José Gregorio Sanabria');
    assert.equal(docente.areaPrincipal, 'Oboe Sinfónico');
    assert.equal(docente.verificado_fundaoboe, true);
  });

  it('CU-009: obtenerOCrearConversacion rechaza invocaciones sin alumnoId o profesorId', async () => {
    await assert.rejects(
      () => obtenerOCrearConversacion('', 'prof-01', 'Oboe Sinfónico'),
      /Se requieren alumnoId y profesorId para iniciar una conversación/
    );
    await assert.rejects(
      () => obtenerOCrearConversacion('alum-01', '', 'Oboe Sinfónico'),
      /Se requieren alumnoId y profesorId para iniciar una conversación/
    );
  });

  it('CU-010: enviarMensaje rechaza mensajes vacíos o solo espacios y recorta espacios externos', async () => {
    await assert.rejects(
      () => enviarMensaje('conv-01', 'usr-01', '    '),
      /La conversación, el remitente y el contenido del mensaje son obligatorios/
    );
    await assert.rejects(
      () => enviarMensaje('', 'usr-01', 'Hola'),
      /La conversación, el remitente y el contenido del mensaje son obligatorios/
    );

    const msg = await enviarMensaje(
      'conv-unit-01',
      'usr-unit-01',
      '  Hola maestro, consulto horario  ',
      'Alumno Test'
    );
    assert.equal(msg.contenido, 'Hola maestro, consulto horario');
    assert.equal(msg.leido, false);
  });

  it('CU-011: AREAS_CATEDRAS_OFICIALES y homologación de áreas musicales v5.0 cubren las 8 cátedras certificadas', async () => {
    assert.equal(AREAS_CATEDRAS_OFICIALES.length, 8);
    assert.deepEqual(AREAS_CATEDRAS_OFICIALES, [
      'Oboe Sinfónico',
      'Guitarra Clásica',
      'Cuatro Venezolano',
      'Fagot',
      'Violín',
      'Canto',
      'Armonía',
      'Lenguaje Musical',
    ]);

    testDb.tables.perfiles_profesores = [
      {
        id: 'prof-homolog-01',
        user_id: 'usr-homolog-01',
        bio: 'Docente de solfeo, canto vocal y cuatro.',
        instrumentos: ['solfeo', 'vocal', 'cuatro', 'armonia', 'violin'],
        modalidades: ['online'],
        verificado_fundaoboe: true,
        usuarios: { id: 'usr-homolog-01', nombre_completo: 'Prof. Homologación' },
      },
    ];

    const lista = await obtenerCatalogoDocentes();
    assert.equal(lista.length, 1);
    assert.deepEqual(lista[0].areasCertificadas, [
      'Lenguaje Musical',
      'Canto',
      'Cuatro Venezolano',
      'Armonía',
      'Violín',
    ]);
  });

  it('CU-012: sincronizarUsuarioEnCacheAdmin y obtenerUsuarioDeCacheAdmin normalizan estado y rol del usuario', () => {
    assert.equal(obtenerUsuarioDeCacheAdmin('id-inexistente-999'), undefined);

    sincronizarUsuarioEnCacheAdmin({
      id: 'usr-cache-test-01',
      email: 'cache.test@example.org',
      rol: 'profesor_docente',
      estado_verificacion: 'estado_invalido' as unknown as 'pendiente',
      cedula_identidad: 'V-20000111',
      nombre_completo: 'Docente Cache Test',
      telefono: '+58 412-0001122',
    });

    const recuperado = obtenerUsuarioDeCacheAdmin('usr-cache-test-01');
    assert.ok(recuperado);
    assert.equal(recuperado.rol_v5, 'docente');
    assert.equal(recuperado.estado_verificacion, 'pendiente');
  });

  it('CU-013: funciones de consulta y suscripción en chatService manejan identificadores vacíos sin fallar', async () => {
    const convsVacias = await listarConversacionesUsuario('');
    assert.deepEqual(convsVacias, []);

    const msgsVacios = await obtenerMensajes('');
    assert.deepEqual(msgsVacios, []);

    const unsub = suscribirMensajesConversacion('', () => {});
    assert.equal(typeof unsub, 'function');
    unsub();
  });
});

describe('2. PRUEBAS DE INTEGRACIÓN — ATRIL v5.0 (CI-001 a CI-007)', () => {
  beforeEach(() => {
    testDb.reset();
  });

  afterEach(() => {
    testDb.reset();
  });

  it('CI-001: registrarUsuarioUnificado persiste estudiante adulto en Auth y public.usuarios en estado pendiente', async () => {
    const perfil = await registrarUsuarioUnificado({
      nombreCompleto: 'Luis Estudiante Prueba',
      cedula: 'V-90000001',
      telefono: '+58 412-0000001',
      email: 'luis.adulto.test@example.org',
      password: 'TestPassword123!',
      rol: 'estudiante',
      esMenor: false,
    });

    assert.equal(perfil.rol_v5, 'estudiante');
    assert.equal(perfil.tipo_estudiante, 'estudiante_adulto');
    assert.equal(perfil.es_menor, false);
    assert.equal(perfil.estado_verificacion, 'pendiente');

    const filaBd = testDb.tables.usuarios.find((u) => u.id === perfil.id);
    assert.ok(filaBd, 'El usuario debe existir en la tabla public.usuarios');
    assert.equal(filaBd.email, 'luis.adulto.test@example.org');
    assert.equal(filaBd.estado_verificacion, 'pendiente');
  });

  it('CI-002: signUpStudent / registrarUsuarioUnificado persiste estudiante menor con representante legal (LOPNNA)', async () => {
    const perfilMenor = await signUpStudent({
      email: 'sofia.menor.test@example.org',
      password: 'TestPassword123!',
      nombreCompleto: 'Sofía Menor Prueba',
      tipoEstudiante: 'apoderado',
      cedula: 'V-90000002',
      telefono: '+58 414-0000002',
      esMenor: true,
      nombreRepresentante: 'Elena Tutor Prueba',
      cedulaRepresentante: 'V-10000002',
    });

    assert.equal(perfilMenor.rol_v5, 'estudiante');
    assert.equal(perfilMenor.tipo_estudiante, 'apoderado');
    assert.equal(perfilMenor.es_menor, true);
    assert.equal(perfilMenor.nombre_representante, 'Elena Tutor Prueba');
    assert.equal(perfilMenor.cedula_representante, 'V-10000002');
    assert.equal(perfilMenor.estado_verificacion, 'pendiente');

    const sesionActual = await getCurrentSessionUser();
    assert.ok(sesionActual);
    assert.equal(sesionActual.id, perfilMenor.id);
    assert.equal(sesionActual.es_menor, true);
    assert.equal(sesionActual.nombre_representante, 'Elena Tutor Prueba');
  });

  it('CI-003: iniciarSesionUnificado autentica credenciales válidas, rechaza inválidas y limpia sesión en signOut', async () => {
    await registrarUsuarioConRol({
      email: 'docente.login.test@example.org',
      password: 'CorrectPassword123!',
      rol: 'profesor_docente',
      cedula_identidad: 'V-12000001',
      nombre_completo: 'Prof. Prueba Login',
      telefono: '+58 424-0000003',
    });
    await signOut();

    await assert.rejects(
      () => iniciarSesionUnificado('docente.login.test@example.org', 'ClaveErronea999!'),
      /Invalid login credentials|incorrectos/i
    );

    const sesionValida = await signInStudent(
      'docente.login.test@example.org',
      'CorrectPassword123!'
    );
    assert.equal(sesionValida.rol_v5, 'docente');
    assert.equal(sesionValida.estado_verificacion, 'pendiente');

    const porWrapper = await iniciarSesionConRol(
      'docente.login.test@example.org',
      'CorrectPassword123!'
    );
    assert.equal(porWrapper.email, 'docente.login.test@example.org');

    await signOut();
    const postLogout = await getCurrentSessionUser();
    assert.equal(postLogout, null);
  });

  it('CI-004: aprobarUsuario y suspenderUsuario actualizan public.usuarios y filtran en listarUsuariosVerificacion', async () => {
    const creado = await registrarUsuarioUnificado({
      nombreCompleto: 'Postulante Oboe Test',
      cedula: 'V-15000099',
      telefono: '+58 412-5559999',
      email: 'postulante.oboe@example.org',
      password: 'TestPassword123!',
      rol: 'docente',
      areaDocente: 'Oboe Sinfónico',
    });

    const pendientes = await listarUsuariosVerificacion('pendiente');
    assert.ok(pendientes.some((u) => u.id === creado.id));

    const aprobado = await aprobarUsuario(creado.id);
    assert.equal(aprobado.estado_verificacion, 'verificado');

    const verificados = await listarUsuariosVerificacion('verificado');
    assert.ok(verificados.some((u) => u.id === creado.id));

    const suspendido = await suspenderUsuario(creado.id);
    assert.equal(suspendido.estado_verificacion, 'suspendido');

    const listaSuspendidos = await listarUsuariosVerificacion('suspendido');
    assert.ok(listaSuspendidos.some((u) => u.id === creado.id));
    assert.equal(obtenerUsuarioDeCacheAdmin(creado.id)?.estado_verificacion, 'suspendido');
  });

  it('CI-005: obtenerCatalogoDocentes filtra docentes no verificados y oculta email, teléfono y cédula', async () => {
    const catalogo = await obtenerCatalogoDocentes();
    assert.ok(catalogo.length >= 1);
    assert.ok(catalogo.every((d) => d.verificado_fundaoboe === true));
    assert.ok(!catalogo.some((d) => d.nombre === 'Prof. No Verificado'));

    for (const item of catalogo) {
      const keys = Object.keys(item);
      assert.ok(!keys.includes('email'), 'No debe exponer email privado del docente');
      assert.ok(!keys.includes('telefono'), 'No debe exponer teléfono privado del docente');
      assert.ok(!keys.includes('cedula_identidad'), 'No debe exponer cédula del docente');
    }
  });

  it('CI-006: obtenerOCrearConversacion es idempotente y respeta UNIQUE(alumno_id, profesor_id)', async () => {
    const conv1 = await obtenerOCrearConversacion(
      'alumno-test-01',
      '99999999-9999-9999-9999-999999999999',
      'Oboe Sinfónico',
      {
        nombreAlumno: 'Alumno Verificado Test',
        nombreProfesor: 'Mtro. José Gregorio Sanabria',
      }
    );

    const conv2 = await obtenerOCrearConversacion(
      'alumno-test-01',
      '99999999-9999-9999-9999-999999999999',
      'Oboe Sinfónico'
    );

    assert.equal(conv1.id, conv2.id);

    const conversacionesAlumno = await listarConversacionesUsuario('alumno-test-01');
    assert.equal(
      conversacionesAlumno.filter(
        (c) =>
          c.alumno_id === 'alumno-test-01' &&
          c.profesor_id === '99999999-9999-9999-9999-999999999999'
      ).length,
      1
    );
  });

  it('CI-007: enviarMensaje, obtenerMensajes y suscribirMensajesConversacion sincronizan historial cronológico', async () => {
    const conv = await obtenerOCrearConversacion(
      'alumno-chat-02',
      'profesor-chat-02',
      'Fagot',
      { nombreAlumno: 'Estudiante Fagot', nombreProfesor: 'Prof. Valentina Meneses' }
    );

    const recibidosRealtime: string[] = [];
    const unsubscribe = suscribirMensajesConversacion(conv.id, (msg) => {
      recibidosRealtime.push(msg.contenido);
    });

    await enviarMensaje(
      conv.id,
      'alumno-chat-02',
      'Buenas tardes profesora, consulto disponibilidad para Fagot.',
      'Estudiante Fagot'
    );
    await enviarMensaje(
      conv.id,
      'profesor-chat-02',
      'Hola, tenemos cupo el viernes a las 2:00 PM.',
      'Prof. Valentina Meneses'
    );

    const historial = await obtenerMensajes(conv.id);
    assert.equal(historial.length, 2);
    assert.equal(
      historial[0].contenido,
      'Buenas tardes profesora, consulto disponibilidad para Fagot.'
    );
    assert.equal(
      historial[1].contenido,
      'Hola, tenemos cupo el viernes a las 2:00 PM.'
    );
    assert.equal(recibidosRealtime.length, 2);

    unsubscribe();
  });
});

describe('3. PRUEBAS END-TO-END DE FLUJOS CRÍTICOS DEL MVP v5.0 (E2E-001 y E2E-002)', () => {
  beforeEach(() => {
    testDb.reset();
  });

  it('E2E-001: Flujo Crítico 1 — Registro de menor (LOPNNA) -> Bloqueo por verificación externa por correo -> Aprobación Admin -> Acceso habilitado', async () => {
    const intentoSinTutor = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: true,
      nombreCompleto: 'Mateo E2E Menor',
      cedula: 'V-33111222',
      telefono: '+58 412-1112233',
      email: 'mateo.e2e@example.org',
      password: 'AtrilTest2026!',
      nombreRepresentante: '',
      cedulaRepresentante: '',
    });
    assert.equal(intentoSinTutor.esValido, false);

    const validacionConTutor = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: true,
      nombreCompleto: 'Mateo E2E Menor',
      cedula: 'V-33111222',
      telefono: '+58 412-1112233',
      email: 'mateo.e2e@example.org',
      password: 'AtrilTest2026!',
      nombreRepresentante: 'Laura Tutor E2E',
      cedulaRepresentante: 'V-15111222',
    });
    assert.equal(validacionConTutor.esValido, true);

    const usuarioRegistrado = await registrarUsuarioUnificado({
      nombreCompleto: 'Mateo E2E Menor',
      cedula: 'V-33111222',
      telefono: '+58 412-1112233',
      email: 'mateo.e2e@example.org',
      password: 'AtrilTest2026!',
      rol: 'estudiante',
      esMenor: true,
      nombreRepresentante: 'Laura Tutor E2E',
      cedulaRepresentante: 'V-15111222',
    });

    const bloqueadoEnPending =
      usuarioRegistrado.rol_v5 !== 'admin' &&
      usuarioRegistrado.estado_verificacion !== 'verificado';
    assert.equal(
      bloqueadoEnPending,
      true,
      'El usuario recién registrado debe quedar retenido en PendingVerificationScreen'
    );

    const listaPendientesAdmin = await listarUsuariosVerificacion('pendiente');
    assert.ok(listaPendientesAdmin.some((u) => u.id === usuarioRegistrado.id));

    await aprobarUsuario(usuarioRegistrado.id);

    const sesionActualizada = await iniciarSesionUnificado(
      'mateo.e2e@example.org',
      'AtrilTest2026!'
    );
    assert.equal(sesionActualizada.estado_verificacion, 'verificado');
    const sigueBloqueado =
      sesionActualizada.rol_v5 !== 'admin' &&
      sesionActualizada.estado_verificacion !== 'verificado';
    assert.equal(sigueBloqueado, false);

    const catalogoVisible = await obtenerCatalogoDocentes();
    assert.ok(catalogoVisible.length >= 1);
  });

  it('E2E-002: Flujo Crítico 2 — Estudiante verificado filtra cátedra -> Abre detalle sin datos privados -> Inicia chat -> Docente verificado recibe y responde', async () => {
    const estudiante = await registrarUsuarioUnificado({
      nombreCompleto: 'Samuel Estudiante E2E',
      cedula: 'V-26000111',
      telefono: '+58 412-0002222',
      email: 'samuel.e2e@example.org',
      password: 'AtrilTest2026!',
      rol: 'estudiante',
      esMenor: false,
    });
    await aprobarUsuario(estudiante.id);

    const resultadosBusqueda = await obtenerCatalogoDocentes({
      area: 'Oboe Sinfónico',
      modalidad: 'online_en_vivo',
    });
    assert.ok(resultadosBusqueda.length >= 1);
    const docenteElegido = resultadosBusqueda[0];

    const detalleDocente = await obtenerDocentePorId(docenteElegido.profesor_id);
    assert.equal(detalleDocente.verificado_fundaoboe, true);
    assert.equal('email' in detalleDocente, false);
    assert.equal('telefono' in detalleDocente, false);

    const conversacion = await obtenerOCrearConversacion(
      estudiante.id,
      detalleDocente.profesor_id,
      detalleDocente.areaPrincipal,
      {
        nombreAlumno: estudiante.nombre_completo,
        nombreProfesor: detalleDocente.nombre,
      }
    );

    await enviarMensaje(
      conversacion.id,
      estudiante.id,
      'Hola maestro, deseo coordinar mi horario de Oboe Sinfónico.',
      estudiante.nombre_completo
    );

    const bandejaDocente = await listarConversacionesUsuario(detalleDocente.profesor_id);
    const convEnBandeja = bandejaDocente.find((c) => c.id === conversacion.id);
    assert.ok(convEnBandeja, 'La conversación debe aparecer en la bandeja del docente');
    assert.equal(
      convEnBandeja.ultimo_mensaje,
      'Hola maestro, deseo coordinar mi horario de Oboe Sinfónico.'
    );

    await enviarMensaje(
      conversacion.id,
      detalleDocente.profesor_id,
      'Bienvenido Samuel, nos vemos el jueves a las 4:00 PM en el aula virtual.',
      detalleDocente.nombre
    );

    const mensajesFinales = await obtenerMensajes(conversacion.id);
    assert.equal(mensajesFinales.length, 2);
    assert.equal(mensajesFinales[0].remitente_id, estudiante.id);
    assert.equal(mensajesFinales[1].remitente_id, detalleDocente.profesor_id);
  });
});

describe('5. RESEÑAS Y VALORACIONES POST-ACTIVIDAD — US-06 (CU-017, CI-011 y E2E-003)', () => {
  beforeEach(() => {
    testDb.reset();
    resetCacheResenasLocal();
  });

  afterEach(() => {
    testDb.reset();
    resetCacheResenasLocal();
  });

  it('CU-017: validarEntradaResena y calcularResumenValoracion exigen 1..5 estrellas, comentario válido y calculan promedio exacto', () => {
    assert.equal(
      validarEntradaResena({
        profesorId: 'prof-1',
        alumnoId: 'prof-1',
        nombreAlumno: 'Auto',
        areaCatedra: 'Oboe Sinfónico',
        calificacion: 5,
        comentario: 'Intento de autocalificación.',
      }).esValido,
      false
    );

    assert.equal(
      validarEntradaResena({
        profesorId: 'prof-1',
        alumnoId: 'alum-1',
        nombreAlumno: 'Estudiante',
        areaCatedra: 'Oboe Sinfónico',
        calificacion: 6,
        comentario: 'Calificación fuera de rango.',
      }).esValido,
      false
    );

    assert.equal(
      validarEntradaResena({
        profesorId: 'prof-1',
        alumnoId: 'alum-1',
        nombreAlumno: 'Estudiante',
        areaCatedra: 'Oboe Sinfónico',
        calificacion: 0,
        comentario: 'Cero estrellas no es válido.',
      }).esValido,
      false
    );

    assert.equal(
      validarEntradaResena({
        profesorId: 'prof-1',
        alumnoId: 'alum-1',
        nombreAlumno: 'Estudiante',
        areaCatedra: 'Oboe Sinfónico',
        calificacion: 4,
        comentario: 'OK',
      }).esValido,
      false
    );

    const resumen = calcularResumenValoracion('prof-1', [
      {
        id: 'r1',
        profesor_id: 'prof-1',
        alumno_id: 'a1',
        nombre_alumno: 'Ana',
        area_catedra: 'Oboe Sinfónico',
        calificacion: 5,
        comentario: 'Excelente clase de respiración.',
        created_at: '2026-12-04T10:00:00Z',
      },
      {
        id: 'r2',
        profesor_id: 'prof-1',
        alumno_id: 'a2',
        nombre_alumno: 'Luis',
        area_catedra: 'Oboe Sinfónico',
        calificacion: 4,
        comentario: 'Muy clara la explicación.',
        created_at: '2026-12-04T11:00:00Z',
      },
    ]);

    assert.equal(resumen.totalResenas, 2);
    assert.equal(resumen.promedio, 4.5);
    assert.equal(resumen.distribucion[5], 1);
    assert.equal(resumen.distribucion[4], 1);
    assert.equal(resumen.distribucion[1], 0);
  });

  it('CI-011: crearOActualizarResena persiste en resenas_profesores, evita duplicados por alumno y actualiza el resumen docente', async () => {
    const profId = '99999999-9999-9999-9999-999999999999';

    await assert.rejects(
      () =>
        crearOActualizarResena({
          profesorId: profId,
          alumnoId: 'alum-rev-1',
          nombreAlumno: 'María López',
          areaCatedra: 'Oboe Sinfónico',
          calificacion: 5,
          comentario: '   ',
        }),
      /al menos 5 caracteres/
    );

    const primera = await crearOActualizarResena({
      profesorId: profId,
      alumnoId: 'alum-rev-1',
      nombreAlumno: 'María López',
      areaCatedra: 'Oboe Sinfónico',
      calificacion: 4,
      comentario: 'Muy buena clase introductoria de embocadura.',
    });
    assert.equal(primera.calificacion, 4);

    // Actualizar reseña del mismo alumno no duplica el registro
    const actualizada = await crearOActualizarResena({
      profesorId: profId,
      alumnoId: 'alum-rev-1',
      nombreAlumno: 'María López',
      areaCatedra: 'Oboe Sinfónico',
      calificacion: 5,
      comentario: 'Excelente seguimiento y ejercicios muy claros.',
    });
    assert.equal(actualizada.calificacion, 5);

    await crearOActualizarResena({
      profesorId: profId,
      alumnoId: 'alum-rev-2',
      nombreAlumno: 'Carlos Pérez',
      areaCatedra: 'Lenguaje Musical',
      calificacion: 4,
      comentario: 'Excelente pedagogía y dominio del tema.',
    });

    const visibles = await listarResenasDocente(profId);
    assert.equal(visibles.length, 2);
    assert.ok(visibles.some((r) => r.alumno_id === 'alum-rev-1' && r.calificacion === 5));
    assert.ok(visibles.some((r) => r.alumno_id === 'alum-rev-2' && r.calificacion === 4));

    const mapaResumen = await obtenerResumenValoracionesMultiples([profId]);
    assert.equal(mapaResumen[profId].totalResenas, 2);
    assert.equal(mapaResumen[profId].promedio, 4.5);
  });

  it('E2E-003: Flujo US-06 — Estudiante verificado coordina clase en chat -> Califica 1..5 estrellas y comenta -> Reseña visible en perfil docente', async () => {
    const estudiante = await registrarUsuarioUnificado({
      nombreCompleto: 'Nadheska Estudiante E2E',
      cedula: 'V-28000333',
      telefono: '+58 412-5553333',
      email: 'nadheska.review.e2e@example.org',
      password: 'AtrilTest2026!',
      rol: 'estudiante',
      esMenor: false,
    });
    await aprobarUsuario(estudiante.id);

    const docentes = await obtenerCatalogoDocentes({ area: 'Oboe Sinfónico' });
    const docente = docentes[0];

    const conv = await obtenerOCrearConversacion(
      estudiante.id,
      docente.profesor_id,
      docente.areaPrincipal,
      { nombreAlumno: estudiante.nombre_completo, nombreProfesor: docente.nombre }
    );

    await enviarMensaje(
      conv.id,
      estudiante.id,
      'Gracias por la clase de hoy, maestro.',
      estudiante.nombre_completo
    );

    // Al terminar la clase, el estudiante deja 5 estrellas y comentario
    await crearOActualizarResena({
      profesorId: docente.profesor_id,
      alumnoId: estudiante.id,
      nombreAlumno: estudiante.nombre_completo,
      areaCatedra: conv.area_interes || docente.areaPrincipal,
      calificacion: 5,
      comentario: 'Clase extraordinaria, aprendí técnica de respiración y afinación.',
    });

    // Verificar que la reseña queda visible en el perfil del profesor
    const resenasPerfil = await listarResenasDocente(docente.profesor_id);
    assert.equal(resenasPerfil.length, 1);
    assert.equal(resenasPerfil[0].nombre_alumno, 'Nadheska Estudiante E2E');
    assert.equal(resenasPerfil[0].calificacion, 5);
    assert.match(resenasPerfil[0].comentario, /respiración y afinación/);
  });
});

describe('6. AUDITORÍA DE SEGURIDAD Y ROBUSTEZ — SEG-01..07 y ROB-01..04', () => {
  beforeEach(() => {
    testDb.reset();
    limpiarCacheAdmin();
    limpiarCacheChat();
    resetCacheResenasLocal();
  });

  it('SEG-01: normalizarRolV5 nunca eleva a admin por correo y solo confía en rol explícito', () => {
    assert.equal(normalizarRolV5('estudiante'), 'estudiante');
    assert.equal(normalizarRolV5(''), 'estudiante');
    assert.equal(normalizarRolV5('admin'), 'admin');
  });

  it('SEG-05 y SEG-06: enmascara menores LOPNNA en reseñas, bloquea inyección en filtros y redacta arrays/errores', () => {
    const publicoMenor = formatearNombrePublicoResena('Mateo Mendoza', true);
    assert.doesNotMatch(publicoMenor, /Mateo/i);
    assert.match(publicoMenor, /Estudiante Verificado/i);

    assert.equal(esIdentificadorSeguro('99999999-9999-9999-9999-999999999999'), true);
    assert.equal(esIdentificadorSeguro('id,rol.eq.admin'), false);

    const metaLimpia = sanitizeLogMetadata({
      lista: ['correo@ejemplo.com', 'V-28123456', '+58 412-5550192'],
    });
    const arr = metaLimpia?.lista as string[];
    assert.equal(arr[0], '[REDACTED_EMAIL]');
    assert.equal(arr[1], '[REDACTED_ID]');
    assert.equal(arr[2], '[REDACTED_PHONE]');

    const logEntry = emitStructuredLog({
      level: 'error',
      flow: 'audit',
      action: 'test_error_redaction',
      error: new Error('Fallo para usuario@dominio.com con V-12345678'),
    });
    assert.doesNotMatch(logEntry.error?.message || '', /usuario@dominio\.com/);
    assert.doesNotMatch(logEntry.error?.message || '', /V-12345678/);
  });

  it('ROB-01 y ROB-04: cuenta suspendida prevalece sobre caché, signOut purga cachés y docente inexistente falla explícitamente', async () => {
    const est = await registrarUsuarioUnificado({
      nombreCompleto: 'Estudiante Suspensión',
      cedula: 'V-29000111',
      telefono: '+58 412-5550111',
      email: 'susp.test@example.org',
      password: 'Password2026!',
      rol: 'estudiante',
      esMenor: false,
    });
    await aprobarUsuario(est.id);
    await suspenderUsuario(est.id);

    const estadoActual = await consultarEstadoVerificacionActual({
      ...est,
      estado_verificacion: 'verificado',
    });
    assert.equal(estadoActual.estado_verificacion, 'suspendido');

    await signOut();
    assert.equal(obtenerUsuarioDeCacheAdmin(est.id), undefined);

    await assert.rejects(
      () => obtenerDocentePorId('profesor-que-no-existe'),
      /No se encontró un perfil de docente verificado/
    );
  });
});

describe('7. MURO PÚBLICO DEL ARTISTA — CU-018, CI-012 y E2E-004', () => {
  beforeEach(() => {
    testDb.reset();
    limpiarCacheAdmin();
    limpiarCacheChat();
    resetCacheResenasLocal();
  });

  it('CU-018: validarUrlMuestraMultimedia acepta solo plataformas musicales HTTPS y bloquea protocolos/dominios inseguros', () => {
    const yt = validarUrlMuestraMultimedia('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
    assert.equal(yt.valida, true);
    assert.equal(yt.plataforma, 'youtube');
    assert.equal(yt.youtubeId, 'aqz-KE-bpKQ');

    const ytShort = validarUrlMuestraMultimedia('https://youtu.be/aqz-KE-bpKQ');
    assert.equal(ytShort.valida, true);
    assert.equal(extraerYoutubeVideoId('https://youtu.be/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');

    assert.equal(validarUrlMuestraMultimedia('https://vimeo.com/123456789').plataforma, 'vimeo');
    assert.equal(
      validarUrlMuestraMultimedia('https://soundcloud.com/fundaoboe/obra-sinfonica').plataforma,
      'soundcloud'
    );
    assert.equal(
      validarUrlMuestraMultimedia('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT').plataforma,
      'spotify'
    );
    assert.equal(
      validarUrlMuestraMultimedia('https://drive.google.com/file/d/abc123/view').plataforma,
      'google_drive'
    );

    // Bloqueo estricto de XSS, HTTP inseguro y enlaces de contacto/pago por fuera de Fundaoboe
    assert.equal(validarUrlMuestraMultimedia('javascript:alert(1)').valida, false);
    assert.equal(validarUrlMuestraMultimedia('http://www.youtube.com/watch?v=aqz-KE-bpKQ').valida, false);
    assert.equal(validarUrlMuestraMultimedia('https://wa.me/584121234567').valida, false);
    assert.equal(validarUrlMuestraMultimedia('https://paypal.me/profesor').valida, false);
    assert.equal(validarUrlMuestraMultimedia('https://t.me/canal_privado').valida, false);

    // Sanitizador descarta muestras maliciosas o duplicadas
    const sanitizadas = sanitizarMuestrasMultimedia([
      { titulo: 'Concierto Oboe', tipo: 'video', url: 'https://youtu.be/aqz-KE-bpKQ' },
      { titulo: 'Duplicado', tipo: 'video', url: 'https://youtu.be/aqz-KE-bpKQ' },
      { titulo: 'Malicioso', tipo: 'video', url: 'javascript:alert(1)' },
    ]);
    assert.equal(sanitizadas.length, 1);
    assert.equal(sanitizadas[0].plataforma, 'youtube');
  });

  it('CI-012: validarMuroPublicoArtista exige biografía >= 20 chars, cátedras y máximo 6 muestras únicas', () => {
    const bioCorta = validarMuroPublicoArtista({
      bio: 'Muy corta',
      trayectoria: '',
      areasCertificadas: ['Oboe Sinfónico'],
      muestrasMultimedia: [],
    });
    assert.equal(bioCorta.esValido, false);
    assert.ok(bioCorta.errores.bio);

    const sinAreas = validarMuroPublicoArtista({
      bio: 'Especialista en pedagogía sinfónica 100 % online con amplia experiencia.',
      trayectoria: '',
      areasCertificadas: [],
      muestrasMultimedia: [],
    });
    assert.equal(sinAreas.esValido, false);

    const sieteMuestras = Array.from({ length: 7 }, (_, i) => ({
      titulo: `Muestra ${i + 1}`,
      tipo: 'video' as const,
      url: `https://vimeo.com/1000000${i}`,
    }));
    const exceso = validarMuroPublicoArtista({
      bio: 'Especialista en pedagogía sinfónica 100 % online con amplia experiencia.',
      trayectoria: 'Solista invitado.',
      areasCertificadas: ['Oboe Sinfónico'],
      muestrasMultimedia: sieteMuestras,
    });
    assert.equal(exceso.esValido, false);
    assert.match(exceso.errores.muestrasMultimedia, /hasta 6/);

    const mOk = validarMuestraMultimedia({
      titulo: 'Recital de Fagot en vivo',
      tipo: 'audio',
      url: 'https://soundcloud.com/fundaoboe/recital-fagot',
    });
    assert.equal(mOk.esValida, true);
  });

  it('E2E-004: Docente verificado guarda su Muro Público del Artista y queda visible en el directorio público y detalle', async () => {
    const docente = await registrarUsuarioUnificado({
      nombreCompleto: 'Mtro. Carlos Rivera',
      cedula: 'V-14555666',
      telefono: '+58 414-5556677',
      email: 'carlos.muro@example.org',
      password: 'Password2026!',
      rol: 'docente',
      areaDocente: 'Guitarra Clásica',
    });
    await aprobarUsuario(docente.id);

    const { perfil } = await guardarMuroPublicoArtista({
      userId: docente.id,
      nombrePublico: docente.nombre_completo,
      bio: 'Concertista de Guitarra Clásica y pedagogo en modalidad 100 % online para estudiantes de todos los niveles.',
      trayectoria: 'Egresado del Conservatorio Simón Bolívar; 15 años en festivales internacionales.',
      areaPrincipal: 'Guitarra Clásica',
      areasCertificadas: ['Guitarra Clásica', 'Cuatro Venezolano'],
      muestrasMultimedia: [
        {
          id: 'm-yt-1',
          titulo: 'Vals Venezolano No. 3 — Antonio Lauro',
          tipo: 'video',
          url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          plataforma: 'youtube',
          descripcion: 'Interpretación en sala de cámara.',
        },
        {
          id: 'm-sc-2',
          titulo: 'Estudio de arpegios en Cuatro Venezolano',
          tipo: 'audio',
          url: 'https://soundcloud.com/fundaoboe/arpegios-cuatro',
          plataforma: 'soundcloud',
        },
      ],
    });

    assert.equal(perfil.nombre, 'Mtro. Carlos Rivera');
    assert.equal(perfil.muestrasMultimedia.length, 2);
    assert.match(perfil.trayectoria, /Conservatorio Simón Bolívar/);

    const propio = await obtenerPerfilDocentePropio(docente.id);
    assert.ok(propio);
    assert.equal(propio.muestrasMultimedia.length, 2);

    const directorio = await obtenerCatalogoDocentes({ area: 'Guitarra Clásica' });
    const encontrado = directorio.find((d) => d.profesor_id === docente.id);
    assert.ok(encontrado);
    assert.equal(encontrado.muestrasMultimedia.length, 2);
    assert.equal(encontrado.muestrasMultimedia[0].plataforma, 'youtube');
  });
});

describe('8. SELECTOR DE PAÍS TELEFÓNICO Y SEGUIMIENTO DE PROFESORES — CU-019 y CI-013', () => {
  beforeEach(() => {
    testDb.reset();
    limpiarCacheAdmin();
    limpiarCacheChat();
    resetCacheResenasLocal();
    limpiarCacheSeguidos();
  });

  it('CU-019: Selector de países prioriza Venezuela (+58), busca Latinoamérica/Europa y normaliza E.164 sin 0 inicial ni espacios', () => {
    const porDefecto = obtenerPaisPorIso(DEFAULT_COUNTRY_ISO);
    assert.equal(porDefecto.iso, 'VE');
    assert.equal(porDefecto.dialCode, '+58');
    assert.ok(COUNTRY_DIAL_CODES.length >= 30);

    // Búsqueda sin acentos por país o código
    const mexico = filtrarPaisesPorBusqueda('mexico');
    assert.ok(mexico.some((p) => p.iso === 'MX' && p.dialCode === '+52'));

    const francia = filtrarPaisesPorBusqueda('+33');
    assert.ok(francia.some((p) => p.iso === 'FR' && p.name === 'Francia'));

    const colombia = filtrarPaisesPorBusqueda('Colombia');
    assert.ok(colombia.some((p) => p.iso === 'CO' && p.dialCode === '+57'));

    // Limpieza automática de espacios, guiones y cero inicial
    assert.equal(
      formatearTelefonoInternacional('+58', '0412 555-0192'),
      '+584125550192'
    );
    assert.equal(
      formatearTelefonoInternacional('+33', '06 12 34 56 78'),
      '+33612345678'
    );
    assert.equal(validarNumeroTelefonoLocal('0412-5550192').esValido, true);
    assert.equal(validarNumeroTelefonoLocal('12345').esValido, false);
  });

  it('CI-013: Estudiante sigue y deja de seguir profesores con persistencia en seguidores_profesores y bloqueo de auto-seguimiento', async () => {
    const alumnoId = 'alumno-follow-001';
    const prof1 = '99999999-9999-9999-9999-999999999999';
    const prof2 = '88888888-8888-8888-8888-888888888888';

    await assert.rejects(
      () => seguirProfesor(alumnoId, alumnoId),
      /No puedes seguir tu propio perfil/
    );

    const res1 = await seguirProfesor(alumnoId, prof1);
    assert.equal(res1.seguido, true);
    await seguirProfesor(alumnoId, prof2);

    const lista = await listarProfesoresSeguidos(alumnoId);
    assert.equal(lista.length, 2);
    assert.ok(lista.includes(prof1));
    assert.ok(lista.includes(prof2));

    const resOff = await dejarDeSeguirProfesor(alumnoId, prof1);
    assert.equal(resOff.seguido, false);

    const listaFinal = await listarProfesoresSeguidos(alumnoId);
    assert.deepEqual(listaFinal, [prof2]);
  });

  it('CU-020: cambiarContrasenaActual valida longitud mínima (>=8), coincidencia y actualiza contraseña en Supabase Auth', async () => {
    await registrarUsuarioUnificado({
      nombreCompleto: 'Alumno Cambio Clave',
      cedula: 'V-29111222',
      telefono: '+584125551122',
      email: 'clave.test@example.org',
      password: 'PasswordInicial1!',
      rol: 'estudiante',
      esMenor: false,
    });

    await assert.rejects(
      () => cambiarContrasenaActual('1234567', '1234567'),
      /al menos 8 caracteres/
    );
    await assert.rejects(
      () => cambiarContrasenaActual('PasswordNueva2!', 'OtraClave2!'),
      /no coinciden/
    );

    await cambiarContrasenaActual('PasswordNueva2!', 'PasswordNueva2!');
    await signOut();

    await assert.rejects(
      () => iniciarSesionUnificado('clave.test@example.org', 'PasswordInicial1!'),
      /incorrectos/
    );
    const reingreso = await iniciarSesionUnificado(
      'clave.test@example.org',
      'PasswordNueva2!'
    );
    assert.equal(reingreso.email, 'clave.test@example.org');
  });

  it('CU-021: validarFortalezaContrasena bloquea claves débiles, solo números, solo letras y contraseñas comunes (#13)', () => {
    assert.equal(validarFortalezaContrasena('1234567').esValida, false);
    assert.equal(validarFortalezaContrasena('12345678').esValida, false);
    assert.equal(validarFortalezaContrasena('soloLetras').esValida, false);
    assert.equal(validarFortalezaContrasena('password123').esValida, false);
    assert.equal(validarFortalezaContrasena('atril123').esValida, false);
    assert.equal(validarFortalezaContrasena('Oboe2026!').esValida, true);
  });

  it('CI-014: cerrarSesionGlobal revoca la sesión activa y purga todas las cachés locales (#14)', async () => {
    const est = await registrarUsuarioUnificado({
      nombreCompleto: 'Alumno Sesión Global',
      cedula: 'V-29333444',
      telefono: '+584125553344',
      email: 'global.signout@example.org',
      password: 'Password2026!',
      rol: 'estudiante',
      esMenor: false,
    });
    await aprobarUsuario(est.id);
    await seguirProfesor(est.id, '99999999-9999-9999-9999-999999999999');

    const activaAntes = await getCurrentSessionUser();
    assert.ok(activaAntes);

    await cerrarSesionGlobal();
    const activaDespues = await getCurrentSessionUser();
    assert.equal(activaDespues, null);
    assert.equal(obtenerUsuarioDeCacheAdmin(est.id), undefined);
  });

  it('CU-022: perfiles de respaldo se marcan explícitamente con esDemo=true y docentes reales de BD con esDemo=false', async () => {
    const reales = await obtenerCatalogoDocentes();
    assert.ok(reales.length >= 1);
    assert.equal(reales[0].esDemo, false);

    testDb.tables.perfiles_profesores = [];
    const demos = await obtenerCatalogoDocentes();
    assert.ok(demos.length >= 1);
    assert.equal(demos.every((d) => d.esDemo === true), true);
  });

  it('CU-023: formatearDocumentoIdentidad y validarDocumentoIdentidad normalizan V-/E-/P- y validarFormularioAuthV5 valida confirmPassword y modoLogin', () => {
    assert.equal(formatearDocumentoIdentidad('cedula_v', ' v- 12 345-678 '), 'V-12345678');
    assert.equal(formatearDocumentoIdentidad('cedula_e', 'e-84.123.456'), 'E-84123456');
    assert.equal(formatearDocumentoIdentidad('pasaporte', 'p-ab 123-456'), 'P-AB123456');
    assert.equal(formatearDocumentoIdentidad('pasaporte', 'xy98765'), 'P-XY98765');

    const vOk = validarDocumentoIdentidad('cedula_v', '26123456');
    assert.equal(vOk.esValido, true);
    assert.equal(vOk.documentoNormalizado, 'V-26123456');

    const eCorto = validarDocumentoIdentidad('cedula_e', '1234');
    assert.equal(eCorto.esValido, false);
    assert.ok(eCorto.error);

    const pOk = validarDocumentoIdentidad('pasaporte', 'ab123456');
    assert.equal(pOk.esValido, true);
    assert.equal(pOk.documentoNormalizado, 'P-AB123456');

    const regMismatch = validarFormularioAuthV5({
      modoAuth: 'registro',
      rolRegistro: 'estudiante',
      esMenorEdad: false,
      nombreCompleto: 'Virginia Moreno',
      cedula: 'V-20111222',
      telefono: '+584121112233',
      email: 'virginia.test@example.org',
      password: 'Password2026!',
      confirmPassword: 'PasswordDistinta1!',
    });
    assert.equal(regMismatch.esValido, false);
    assert.equal(regMismatch.errores.confirmPassword, 'Las contraseñas no coinciden.');

    const loginDocInvalido = validarFormularioAuthV5({
      modoAuth: 'login',
      rolRegistro: 'estudiante',
      esMenorEdad: false,
      nombreCompleto: '',
      cedula: '',
      telefono: '',
      email: '',
      password: 'Password2026!',
      modoLogin: 'cedula_v',
      documentoLogin: '123',
    });
    assert.equal(loginDocInvalido.esValido, false);
    assert.ok(loginDocInvalido.errores.documentoLogin);
    assert.equal(loginDocInvalido.errores.email, undefined);

    const loginDocValido = validarFormularioAuthV5({
      modoAuth: 'login',
      rolRegistro: 'estudiante',
      esMenorEdad: false,
      nombreCompleto: '',
      cedula: '',
      telefono: '',
      email: '',
      password: 'Password2026!',
      modoLogin: 'pasaporte',
      documentoLogin: 'P-AB12345',
    });
    assert.equal(loginDocValido.esValido, true);
  });

  it('CI-015: iniciarSesionUnificado permite acceso con cédula V- y pasaporte P- y rechaza clave o documento inválido', async () => {
    await registrarUsuarioUnificado({
      nombreCompleto: 'Usuario Cédula V',
      cedula: 'V-24555666',
      telefono: '+584125556677',
      email: 'cedula.v@example.org',
      password: 'Password2026!',
      rol: 'estudiante',
      esMenor: false,
    });
    await signOut();

    await registrarUsuarioUnificado({
      nombreCompleto: 'Usuario Pasaporte P',
      cedula: 'P-AB987654',
      telefono: '+584149876543',
      email: 'pasaporte.p@example.org',
      password: 'Password2026!',
      rol: 'docente',
      areaDocente: 'Oboe Sinfónico',
    });
    await signOut();

    const sesionCedula = await iniciarSesionUnificado('v-24555666', 'Password2026!', {
      tipoIdentificador: 'documento',
    });
    assert.equal(sesionCedula.email, 'cedula.v@example.org');
    await signOut();

    const sesionPasaporte = await iniciarSesionUnificado('P-ab987654', 'Password2026!');
    assert.equal(sesionPasaporte.email, 'pasaporte.p@example.org');
    await signOut();

    await assert.rejects(
      () =>
        iniciarSesionUnificado('V-24555666', 'ClaveIncorrecta999!', {
          tipoIdentificador: 'documento',
        }),
      /Documento o contraseña incorrectos/
    );

    await assert.rejects(
      () =>
        iniciarSesionUnificado('V-99999999', 'Password2026!', {
          tipoIdentificador: 'documento',
        }),
      /Documento o contraseña incorrectos/
    );
  });

  it('CU-024: guardarMuroPublicoArtista respeta muroPublico=false (oculto en soloMuroPublico=true) y cátedra personalizada Arpa', async () => {
    const docenteArpa = await registrarUsuarioUnificado({
      nombreCompleto: 'Mtra. Sofía Arpa',
      cedula: 'V-16777888',
      telefono: '+584127778899',
      email: 'sofia.arpa@example.org',
      password: 'Password2026!',
      rol: 'docente',
      areaDocente: 'Arpa',
    });
    await aprobarUsuario(docenteArpa.id);

    const { perfil: muroPrivado } = await guardarMuroPublicoArtista({
      userId: docenteArpa.id,
      nombrePublico: 'Mtra. Sofía Arpa',
      bio: 'Intérprete y formadora de Arpa clásica y llanera con enfoque técnico integral.',
      trayectoria: 'Solista de orquesta sinfónica y pedagoga de arpa académica.',
      areaPrincipal: 'Arpa',
      areasCertificadas: ['Arpa'],
      muestrasMultimedia: [],
      muroPublico: false,
    });

    assert.equal(muroPrivado.muroPublico, false);
    assert.equal(muroPrivado.areaPrincipal, 'Arpa');

    const catalogoPublico = await obtenerCatalogoDocentes({ soloMuroPublico: true });
    assert.equal(
      catalogoPublico.some((d) => d.profesor_id === docenteArpa.id),
      false
    );

    const porArpa = await obtenerCatalogoDocentes({ area: 'arpa' });
    assert.ok(porArpa.some((d) => d.profesor_id === docenteArpa.id && d.areaPrincipal === 'Arpa'));
  });
});


