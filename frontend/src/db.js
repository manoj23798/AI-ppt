import Dexie from 'dexie';

export const db = new Dexie('PresenterDB');

db.version(1).stores({
  presentations: '++id, name, type, createdAt',
  slides: '++id, presentationId, index, dataUrl'
});
