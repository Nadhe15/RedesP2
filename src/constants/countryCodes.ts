// src/constants/countryCodes.ts
/**
 * Catálogo de códigos telefónicos internacionales — ATRIL v5.0 (Fundaoboe).
 * Prioriza Venezuela (+58) por defecto, seguido de toda Latinoamérica, Norteamérica
 * y Europa principal. Incluye normalización E.164 para evitar errores de espacios o cero inicial.
 */

export interface CountryDialCode {
  iso: string;
  name: string;
  dialCode: string;
  region: 'latam' | 'norteamerica' | 'europa';
  example: string;
}

export const DEFAULT_COUNTRY_ISO = 'VE';

export const COUNTRY_DIAL_CODES: readonly CountryDialCode[] = [
  // Venezuela primero (por defecto)
  { iso: 'VE', name: 'Venezuela', dialCode: '+58', region: 'latam', example: '412 555 0192' },

  // Latinoamérica
  { iso: 'CO', name: 'Colombia', dialCode: '+57', region: 'latam', example: '300 555 0192' },
  { iso: 'MX', name: 'México', dialCode: '+52', region: 'latam', example: '55 1234 5678' },
  { iso: 'AR', name: 'Argentina', dialCode: '+54', region: 'latam', example: '11 5555 0192' },
  { iso: 'CL', name: 'Chile', dialCode: '+56', region: 'latam', example: '9 8765 4321' },
  { iso: 'PE', name: 'Perú', dialCode: '+51', region: 'latam', example: '987 654 321' },
  { iso: 'EC', name: 'Ecuador', dialCode: '+593', region: 'latam', example: '99 123 4567' },
  { iso: 'PA', name: 'Panamá', dialCode: '+507', region: 'latam', example: '6123 4567' },
  { iso: 'DO', name: 'República Dominicana', dialCode: '+1', region: 'latam', example: '809 555 0192' },
  { iso: 'CR', name: 'Costa Rica', dialCode: '+506', region: 'latam', example: '8312 3456' },
  { iso: 'UY', name: 'Uruguay', dialCode: '+598', region: 'latam', example: '94 123 456' },
  { iso: 'PY', name: 'Paraguay', dialCode: '+595', region: 'latam', example: '981 123 456' },
  { iso: 'BO', name: 'Bolivia', dialCode: '+591', region: 'latam', example: '7123 4567' },
  { iso: 'BR', name: 'Brasil', dialCode: '+55', region: 'latam', example: '11 98765 4321' },
  { iso: 'GT', name: 'Guatemala', dialCode: '+502', region: 'latam', example: '5123 4567' },
  { iso: 'SV', name: 'El Salvador', dialCode: '+503', region: 'latam', example: '7012 3456' },
  { iso: 'HN', name: 'Honduras', dialCode: '+504', region: 'latam', example: '9123 4567' },
  { iso: 'NI', name: 'Nicaragua', dialCode: '+505', region: 'latam', example: '8123 4567' },
  { iso: 'PR', name: 'Puerto Rico', dialCode: '+1', region: 'latam', example: '787 555 0192' },
  { iso: 'CU', name: 'Cuba', dialCode: '+53', region: 'latam', example: '5 123 4567' },

  // Norteamérica
  { iso: 'US', name: 'Estados Unidos', dialCode: '+1', region: 'norteamerica', example: '305 555 0192' },
  { iso: 'CA', name: 'Canadá', dialCode: '+1', region: 'norteamerica', example: '416 555 0192' },

  // Europa principal
  { iso: 'ES', name: 'España', dialCode: '+34', region: 'europa', example: '612 345 678' },
  { iso: 'FR', name: 'Francia', dialCode: '+33', region: 'europa', example: '6 12 34 56 78' },
  { iso: 'IT', name: 'Italia', dialCode: '+39', region: 'europa', example: '320 123 4567' },
  { iso: 'PT', name: 'Portugal', dialCode: '+351', region: 'europa', example: '912 345 678' },
  { iso: 'DE', name: 'Alemania', dialCode: '+49', region: 'europa', example: '151 2345 6789' },
  { iso: 'GB', name: 'Reino Unido', dialCode: '+44', region: 'europa', example: '7700 900123' },
  { iso: 'CH', name: 'Suiza', dialCode: '+41', region: 'europa', example: '79 123 45 67' },
  { iso: 'NL', name: 'Países Bajos', dialCode: '+31', region: 'europa', example: '6 1234 5678' },
  { iso: 'BE', name: 'Bélgica', dialCode: '+32', region: 'europa', example: '470 12 34 56' },
  { iso: 'AT', name: 'Austria', dialCode: '+43', region: 'europa', example: '664 1234567' },
  { iso: 'IE', name: 'Irlanda', dialCode: '+353', region: 'europa', example: '85 123 4567' },
  { iso: 'SE', name: 'Suecia', dialCode: '+46', region: 'europa', example: '70 123 45 67' },
  { iso: 'PL', name: 'Polonia', dialCode: '+48', region: 'europa', example: '512 345 678' },
];

export function obtenerPaisPorIso(iso?: string | null): CountryDialCode {
  const code = (iso || DEFAULT_COUNTRY_ISO).trim().toUpperCase();
  return (
    COUNTRY_DIAL_CODES.find((c) => c.iso === code) || COUNTRY_DIAL_CODES[0]
  );
}

/**
 * Extrae solo los dígitos locales del número y elimina ceros iniciales redundantes
 * cuando se antepone código internacional (ej. Venezuela `0412 555-1234` -> `4125551234`).
 */
export function limpiarNumeroLocal(raw: string): string {
  const soloDigitos = (raw || '').replace(/\D+/g, '');
  return soloDigitos.replace(/^0+/, '');
}

/**
 * Combina código de país y número local en formato E.164 limpio sin espacios ni guiones.
 * Ejemplo: (`+58`, `0412 555-0192`) -> `+584125550192`.
 */
export function formatearTelefonoInternacional(
  dialCode: string,
  numeroLocalRaw: string
): string {
  const prefijo = (dialCode || '+58').trim().startsWith('+')
    ? dialCode.trim()
    : `+${dialCode.trim().replace(/\D+/g, '')}`;
  const local = limpiarNumeroLocal(numeroLocalRaw);
  if (!local) return '';
  return `${prefijo}${local}`;
}

export function validarNumeroTelefonoLocal(numeroLocalRaw: string): {
  esValido: boolean;
  digitosLimpios: string;
  error?: string;
} {
  const digitosLimpios = limpiarNumeroLocal(numeroLocalRaw);
  if (!digitosLimpios) {
    return {
      esValido: false,
      digitosLimpios,
      error: 'Ingresa tu número de teléfono sin el código de país.',
    };
  }
  if (digitosLimpios.length < 7 || digitosLimpios.length > 12) {
    return {
      esValido: false,
      digitosLimpios,
      error: 'Ingresa entre 7 y 12 dígitos válidos (sin espacios ni código de país).',
    };
  }
  return { esValido: true, digitosLimpios };
}

/**
 * Filtra el catálogo de países por nombre, código ISO o código telefónico (sin acentos).
 */
export function filtrarPaisesPorBusqueda(query: string): CountryDialCode[] {
  const q = (query || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!q) return [...COUNTRY_DIAL_CODES];
  return COUNTRY_DIAL_CODES.filter((c) => {
    const nombreNorm = c.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return (
      nombreNorm.includes(q) ||
      c.dialCode.includes(q) ||
      c.dialCode.replace('+', '').includes(q) ||
      c.iso.toLowerCase().includes(q)
    );
  });
}
