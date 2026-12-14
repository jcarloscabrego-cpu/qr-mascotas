# QR Mascotas · Versión 1

Aplicación web para administrar los identificadores QR de los llaveros para perros y gatos.

**Incluye en esta versión**

- Tablero con totales: generados, disponibles, asignados, activados y desactivados.
- Generador de códigos: individual o en lotes de 10, 50, 100, 500 y 1,000.
- Numeración consecutiva de 6 dígitos (000001, 000002…) asignada por la base de datos: no hay duplicados ni huecos, aunque dos personas generen al mismo tiempo.
- Cada código tiene un UUID interno y un código público. La URL es `https://TU-DOMINIO/p/000001` y nunca cambia.
- Tabla de códigos con búsqueda (por código o nombre de mascota), filtro por estado, paginación, selección múltiple, activar y desactivar.
- Detalle de cada código: URL, fechas, historial de cambios, asignación manual de mascota y propietario.
- Descargas: PNG y SVG individuales, ZIP de un lote o de una selección (PNG + SVG + CSV), CSV con códigos y URLs.
- Hoja de impresión en tamaño Carta o A4, con el número debajo de cada QR, líneas de corte y tamaño de 2 a 5 cm.
- Página pública que se abre al escanear:
  - Disponible o asignado sin activar: "Este identificador aún no está activado".
  - Activado: perfil público de la mascota con botones de llamada y WhatsApp (si el dueño lo permite).
  - Desactivado: "Identificador inactivo".
- Inicio de sesión para administradores y seguridad por filas (RLS) en todas las tablas.

**Tecnología:** Next.js 15 (React 19, TypeScript) + Tailwind CSS 4 + Supabase (PostgreSQL, Auth y Storage). Se publica en Vercel.

---

## 1. Antes de empezar: decide el dominio

Cada QR lleva dentro la dirección `https://TU-DOMINIO/p/000001`. **Una vez impresos los llaveros, ese dominio ya no se puede cambiar**, así que conviene usar un dominio propio y corto (por ejemplo `https://miplaca.mx`), no la dirección temporal que da Vercel.

La app bloquea descargas e impresiones mientras el dominio no esté configurado o siga siendo el de ejemplo.

## 2. Crear la base de datos en Supabase

1. Entra a <https://supabase.com>, crea una cuenta (si no tienes) y un proyecto nuevo. Guarda la contraseña de la base de datos.
2. En el proyecto, abre **SQL Editor** → **New query**.
3. Copia todo el contenido de `supabase/migrations/0001_qr_mascotas.sql`, pégalo y presiona **Run**. Debe terminar sin errores.
4. Ve a **Authentication** → **Sign In / Providers** y desactiva **Allow new users to sign up** (así nadie más puede crear cuentas).
5. Crea tu usuario administrador: **Authentication** → **Users** → **Add user** → **Create new user**. Escribe tu correo y una contraseña segura y marca **Auto Confirm User**.
6. Dale permisos de administrador. En **SQL Editor** ejecuta (cambia el correo):

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'tu-correo@ejemplo.com';
   ```

7. Copia las claves: **Project Settings** → **API** (o **API Keys**):
   - **Project URL** → será `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** (o **publishable key**) → será `NEXT_PUBLIC_SUPABASE_ANON_KEY`

   La clave `service_role` / `secret` **no se usa** en esta app. Nunca la pongas en las variables de entorno.

> El plan gratuito de Supabase puede pausar el proyecto si no tiene actividad. Antes de vender llaveros, revisa los planes: si la base de datos se pausa, los QR dejan de mostrar el perfil.

## 3. Publicar en Vercel

1. Sube esta carpeta a un repositorio privado de GitHub (o usa `npx vercel` desde la carpeta).
2. En <https://vercel.com> → **Add New** → **Project** → importa el repositorio. Vercel detecta Next.js solo.
3. Antes de **Deploy**, abre **Environment Variables** y agrega:

   | Variable | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL de Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave anon / publishable |
   | `NEXT_PUBLIC_QR_BASE_URL` | tu dominio definitivo, por ejemplo `https://miplaca.mx` (sin `/` al final) |

4. Presiona **Deploy**.
5. En Vercel → **Settings** → **Domains**, agrega tu dominio y configura el DNS como te indique Vercel.
6. En Supabase → **Authentication** → **URL Configuration**, pon tu dominio en **Site URL**.
7. Si cambias una variable de entorno, vuelve a desplegar (**Deployments** → **Redeploy**), porque se guardan al compilar.

## 4. Primer uso

1. Abre `https://TU-DOMINIO/login` y entra con el usuario administrador.
2. Ve a **Generar QR**, elige la cantidad y confirma.
3. Descarga el ZIP o abre **Imprimir**. En el cuadro de impresión usa **escala 100%** y quita encabezados y pies de página.
4. Escanea un código: debe decir "Este identificador aún no está activado".
5. Para probar el perfil: abre el código en **Códigos** → **Ver**, llena **Asignar mascota** con "Activar el código al guardar" marcado y vuelve a escanear.

## 5. Cómo funcionan los estados

| Estado | Significado | Al escanear |
|---|---|---|
| Disponible | Generado, sin mascota | "Aún no está activado" |
| Asignado | Tiene mascota, pero aún no se publica | "Aún no está activado" |
| Activado | Tiene mascota y el perfil es público | Perfil de la mascota |
| Desactivado | Apagado por el administrador | "Identificador inactivo" |

- Un código Disponible no se puede activar sin mascota (lo impide la base de datos).
- **Reactivar** un código desactivado lo regresa a Activado si tiene mascota, o a Disponible si no.
- Los códigos no se borran ni se les cambia el número: así la URL impresa siempre funciona.
- Cada cambio queda en el historial con fecha y usuario.

## 6. Privacidad y seguridad

- El QR y la URL solo contienen el código de 6 dígitos. Nunca llevan nombre, teléfono ni correo.
- Los visitantes no pueden leer ninguna tabla. Solo pueden llamar a `resolve_qr`, que devuelve el estado y, si está activado, los datos públicos de la mascota.
- Nombre, correo y dirección del propietario nunca se muestran en la página pública. El teléfono y el WhatsApp aparecen solo si se marcaron "Mostrar botón de llamada / WhatsApp".
- Solo los usuarios en la tabla `admins` pueden entrar al panel, generar o cambiar códigos.
- La generación, activación y asignación pasan por funciones de la base de datos que revisan permisos y reglas.

## 7. Preparado para las siguientes etapas

La base de datos ya tiene lo necesario para:

- **Registro de mascotas por el cliente:** `owners.auth_user_id` liga al dueño con una cuenta propia; ya existen políticas para que cada dueño vea y edite solo sus mascotas. La función `assign_pet_to_qr` es la misma lógica que usará el registro.
- **Perfil público con foto, nombre y características:** columnas en `pets` y bucket `pet-photos` (nombres de archivo aleatorios).
- **Botón de llamada y WhatsApp:** `show_call_button` y `show_whatsapp`, ya respetados por la página pública.
- **Edición por el propietario:** políticas `owners_self_update` y `pets_owner_update`.
- **Aviso de mascota extraviada:** `is_lost`, `lost_since` y `lost_message`; la página pública ya muestra el aviso cuando `is_lost` es verdadero.

## 8. Trabajar en tu computadora (opcional)

Necesitas Node.js 20 o más reciente.

```bash
npm install
cp .env.example .env.local   # y llena los valores
npm run dev                  # abre http://localhost:3000/login
```

Pruebas:

```bash
npm test          # numeración, URLs, CSV y que cada QR se pueda escanear
npm run test:sql  # seguridad y funciones de la base de datos en un PostgreSQL local
```

## Estructura

```
supabase/migrations/0001_qr_mascotas.sql  Base de datos, seguridad y funciones
src/app/admin/                            Panel: tablero, generar, códigos, imprimir
src/app/p/[code]/                         Página pública que abre el QR
src/app/login/                            Inicio de sesión
src/lib/qr.ts                             Dibujo del QR (SVG), URLs, CSV
src/lib/qr-client.ts                      PNG y ZIP en el navegador
tests/                                    Pruebas
```
