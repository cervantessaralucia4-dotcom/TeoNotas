/**
 * Catálogo centralizado de tipos de reunión para TeoNotas 2.0.
 */

export const MEETING_TYPES = {
  fin_semana: {
    id: 'fin_semana',
    label: 'Fin de Semana: Discurso y La Atalaya',
    shortLabel: 'Fin de Semana',
    icon: 'building'
  },
  entre_semana: {
    id: 'entre_semana',
    label: 'Entre Semana: Vida y Ministerio',
    shortLabel: 'Vida y Ministerio',
    icon: 'calendar'
  },
  asamblea_circuito: {
    id: 'asamblea_circuito',
    label: 'Asamblea de Circuito (1 Día)',
    shortLabel: 'Asamblea de Circuito',
    icon: 'tent'
  },
  asamblea_regional: {
    id: 'asamblea_regional',
    label: 'Asamblea Regional (3 Días)',
    shortLabel: 'Asamblea Regional',
    icon: 'tent'
  },
  especial: {
    id: 'especial',
    label: 'Reunión Especial / Visita',
    shortLabel: 'Reunión Especial',
    icon: 'bookOpen'
  },
  conmemoracion: {
    id: 'conmemoracion',
    label: 'Conmemoración',
    shortLabel: 'Conmemoración',
    icon: 'book'
  },
  estudio_personal: {
    id: 'estudio_personal',
    label: 'Estudio Personal / Adoración en Familia',
    shortLabel: 'Estudio Personal',
    icon: 'book'
  }
};

export function getMeetingTypeMeta(typeId) {
  return MEETING_TYPES[typeId] || MEETING_TYPES.fin_semana;
}
