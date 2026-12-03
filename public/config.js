// Configuración de Firebase para sincronizar listas entre teléfonos.
//
// Mientras esto sea `null`, la app funciona en MODO LOCAL: los datos quedan
// solo en el dispositivo y compartir listas no está disponible.
//
// Para activar el modo compartido, pega acá la configuración web de tu
// proyecto de Firebase (ver README.md → "Activar listas compartidas").
// Estos valores no son secretos: la seguridad la dan las reglas de Firestore.
export const firebaseConfig = {
  apiKey: 'AIzaSyBsR97k66eifqW7meRd8Nfe_yoTN5b4tvA',
  authDomain: 'milideas-1ad57.firebaseapp.com',
  projectId: 'milideas-1ad57',
  storageBucket: 'milideas-1ad57.firebasestorage.app',
  messagingSenderId: '973927181031',
  appId: '1:973927181031:web:31eb8a8a0b3d56a1a65042',
};

// Solo para desarrollo: usar el emulador local de Firebase en lugar del real.
// Ej: { host: '127.0.0.1', authPort: 9099, firestorePort: 8080 }
export const emulator = null;

/* Ejemplo:
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "mi-proyecto.firebaseapp.com",
  projectId: "mi-proyecto",
  storageBucket: "mi-proyecto.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456",
};
*/
