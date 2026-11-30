# Presupuestos

Aplicación web responsive para gestionar presupuestos, historial de cotizaciones, materiales e inventario con sincronización en tiempo real mediante Firebase.

## Publicar en GitHub Pages

1. **Subí el proyecto a tu repositorio en GitHub** (rama `main` o `master`).
2. En GitHub, entrá a **Settings → Pages**.
3. En **Build and deployment → Source**, elegí **GitHub Actions** (⚠️ *no uses "Deploy from a branch", porque el proyecto necesita compilarse con Vite; si servís la rama directa se verá en blanco*).
4. El flujo incluido en `.github/workflows/deploy.yml` compilará y publicará la app automáticamente cada vez que hagas push.
5. **Autorizá tu dominio en Firebase** (paso obligatorio para iniciar sesión con Google):
   - Abrí [Firebase Console](https://console.firebase.google.com/) y seleccioná el proyecto configurado en `firebase-applet-config.json`.
   - Entrá a **Authentication → Settings → Authorized domains**.
   - Agregá tu dominio de GitHub Pages (por ejemplo: `tu-usuario.github.io`).
6. Asegurate también de tener desplegadas las reglas de `firestore.rules` en Firebase.

## Desarrollo local

```bash
npm install
npm run dev
```
