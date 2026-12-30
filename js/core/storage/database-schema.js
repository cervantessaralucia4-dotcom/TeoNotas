/**
 * Esquema relacional de IndexedDB para TeoNotas (Web / PWA).
 */

export const DB_NAME = 'teonotas_v2_db';
export const DB_VERSION = 1;

export const TABLE_NAMES = Object.freeze({
  NOTES: 'notes',
  FOLDERS: 'folders',
  CATEGORIES: 'categories',
  NOTE_CATEGORIES: 'note_categories',
  TAGS: 'tags',
  NOTE_TAGS: 'note_tags',
  BIBLE_HISTORY: 'bible_history',
  APP_SETTINGS: 'app_settings',
  SCHEMA_MIGRATIONS: 'schema_migrations'
});

/**
 * Definición declarativa de stores e índices para IndexedDB.
 */
export const IDB_STORES_SPEC = [
  {
    name: TABLE_NAMES.FOLDERS,
    keyPath: 'id',
    indexes: [
      { name: 'idx_folders_name', keyPath: 'name', unique: false },
      { name: 'idx_folders_updated_at', keyPath: 'updatedAt', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.CATEGORIES,
    keyPath: 'id',
    indexes: [
      { name: 'idx_categories_name', keyPath: 'name', unique: false },
      { name: 'idx_categories_updated_at', keyPath: 'updatedAt', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.NOTES,
    keyPath: 'id',
    indexes: [
      { name: 'idx_notes_updated_at', keyPath: 'updatedAt', unique: false },
      { name: 'idx_notes_created_at', keyPath: 'createdAt', unique: false },
      { name: 'idx_notes_meeting_date', keyPath: 'meetingDate', unique: false },
      { name: 'idx_notes_folder_id', keyPath: 'folderId', unique: false },
      { name: 'idx_notes_is_favorite', keyPath: 'isFavorite', unique: false },
      { name: 'idx_notes_meeting_type', keyPath: 'meetingType', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.NOTE_CATEGORIES,
    keyPath: 'key',
    indexes: [
      { name: 'idx_note_categories_note_id', keyPath: 'noteId', unique: false },
      { name: 'idx_note_categories_category_id', keyPath: 'categoryId', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.TAGS,
    keyPath: 'id',
    indexes: [
      { name: 'idx_tags_normalized_name', keyPath: 'normalizedName', unique: true },
      { name: 'idx_tags_name', keyPath: 'name', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.NOTE_TAGS,
    keyPath: 'key',
    indexes: [
      { name: 'idx_note_tags_note_id', keyPath: 'noteId', unique: false },
      { name: 'idx_note_tags_tag_id', keyPath: 'tagId', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.BIBLE_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'idx_bible_history_consulted_at', keyPath: 'consultedAt', unique: false },
      { name: 'idx_bible_history_reference', keyPath: 'canonicalRef', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.APP_SETTINGS,
    keyPath: 'key',
    indexes: [
      { name: 'idx_app_settings_updated_at', keyPath: 'updatedAt', unique: false }
    ]
  },
  {
    name: TABLE_NAMES.SCHEMA_MIGRATIONS,
    keyPath: 'version',
    indexes: []
  }
];
