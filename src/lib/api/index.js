// Archivo: lib/api/index.js
// Propósito: Exportar de forma centralizada el puente Frontend -> FastAPI.
// Importa de: ./cliente.js, ./auth.js, ./superadmin.js y ./sync.js.
// Usado por: lib/estado/saas.svelte.js, lib/estado/pos.svelte.js y vistas POS.

export * from './cliente.js';
export * from './auth.js';
export * from './superadmin.js';
export * from './sync.js';
