# Hoki · plataforma de kioscos escolares — cómo ponerla en marcha

Hoki es una app web que se instala en el celular. Los padres cargan crédito, los chicos compran en el kiosco mostrando su QR y los padres ven cada compra al instante.

Para que funcione necesitás dos cosas gratuitas:
- **Firebase** (de Google): guarda los datos y maneja el inicio de sesión.
- **GitHub Pages**: publica la app en internet con un link propio.

Tiempo estimado: 20 a 30 minutos.

---

## Paso 1 · Crear el proyecto en Firebase

1. Entrá a https://console.firebase.google.com con tu cuenta de Google.
2. Tocá **Crear un proyecto** (o "Agregar proyecto"), ponele de nombre `hoki` y seguí los pasos. Google Analytics podés desactivarlo.

## Paso 2 · Activar el inicio de sesión

1. En el menú de la izquierda: **Compilación › Authentication** › **Comenzar**.
2. En la pestaña **Método de acceso**, activá:
   - **Google** (elegí tu email como correo de asistencia y guardá).
   - **Correo electrónico/contraseña** (activá solo la primera opción).

## Paso 3 · Crear la base de datos

1. Menú: **Compilación › Firestore Database** › **Crear base de datos**.
2. Ubicación: elegí `southamerica-east1 (São Paulo)`, que es la más cercana.
3. Elegí **Iniciar en modo de producción**.
4. Cuando termine, andá a la pestaña **Reglas**, borrá todo lo que hay, pegá el contenido completo del archivo **`firestore.rules`** y tocá **Publicar**.

> Las reglas son las que protegen los datos: cada familia ve solo a sus hijos, cada kiosco ve solo a sus alumnos y solo el kiosco puede cobrar y confirmar cargas. No te saltees este paso.

## Paso 4 · Conectar la app con tu proyecto

1. En Firebase, tocá el engranaje ⚙️ › **Configuración del proyecto**.
2. Abajo, en **Tus apps**, tocá el ícono **`</>`** (Web). Ponele de nombre `hoki-web` y registrala (no hace falta Hosting).
3. Te muestra un bloque `const firebaseConfig = { ... }`. Copiá esos valores.
4. Abrí el archivo **`firebase-config.js`** y reemplazá cada `PEGAR_ACA` por el valor correspondiente. Guardá.

> Estos datos no son secretos: pueden estar en un repositorio público. Lo que protege la información son las reglas del paso 3.

## Paso 5 · Publicar en GitHub Pages

1. En https://github.com creá un repositorio nuevo, por ejemplo `hoki` (público).
2. Subí **todos** los archivos de esta carpeta (incluida la carpeta `icons`): **Add file › Upload files**, arrastralos y tocá **Commit changes**.
3. En el repositorio: **Settings › Pages** › en *Branch* elegí `main` y carpeta `/ (root)` › **Save**.
4. En uno o dos minutos te da el link, del estilo `https://TU-USUARIO.github.io/hoki/`.

## Paso 6 · Autorizar tu link en Firebase (si no, Google no deja entrar)

1. En Firebase: **Authentication › Configuración › Dominios autorizados** › **Agregar dominio**.
2. Escribí `TU-USUARIO.github.io` (sin `https://` y sin `/hoki`). Guardá.

## Paso 7 · Configurar la plataforma (hacelo vos primero)

1. Abrí tu link y **entrá con Google**.
2. Vas a ver **Configurar Hoki**: tocá **Ser el dueño de esta plataforma**.
3. Te aparece la pestaña **Plataforma**. Ahí das de alta cada kiosco: nombre del kiosco, escuela, ciudad y el **Gmail de quien lo atiende**.
4. Pasale el link de Hoki al kiosquero. Cuando entra con ese Gmail, ve la pestaña **Kiosco** y puede cargar sus productos, precios y su alias para transferencias.

> ⚠️ El primero que configura la plataforma queda como dueño. Hacelo apenas publiques, antes de pasar el link.

Desde **Plataforma** también podés: ver las ventas del día de cada kiosco, sumar o quitar personal, **pausar** un kiosco (las familias dejan de verlo para carnets nuevos), abrir cualquier kiosco para atender vos, y sumar otros dueños.

## Paso 8 · Instalar en el celular

- **Android (Chrome):** abrí el link › menú ⋮ › **Instalar app** (o "Agregar a la pantalla principal").
- **iPhone (Safari):** abrí el link › botón compartir › **Agregar a inicio**.

Queda con el ícono de Hoki, como cualquier app.

---

## Cómo se usa

**Familias**
1. Entran con Google o con email y contraseña.
2. Crean el carnet de cada hijo: eligen la **escuela**, ponen nombre, curso y, si quieren, un tope de gasto por día. Cada hijo puede ser de una escuela distinta.
3. Piden una carga y le pagan al kiosco en efectivo o por transferencia.
4. Imprimen el carnet (4 por hoja A4, 7 × 10 cm) o lo guardan como imagen en el celular del chico.
5. Ven el saldo y cada compra en el momento.

**Kiosco** (cada kiosquero ve solo su kiosco; si atiende más de uno, elige cuál arriba)
1. Confirma las cargas cuando recibe el pago (o las rechaza).
2. Toca **Escanear QR** y apunta la cámara al carnet. También puede escribir el código de 6 letras o leer el QR desde una foto.
3. Toca los productos y **Cobrar con crédito**. La app no deja cobrar si no hay saldo o si se pasa del tope diario.
4. Puede acreditar efectivo directamente en el carnet del chico.
5. Ve el total de ventas del día.

---

## Preguntas frecuentes

**¿Cuánto cuesta Firebase?** El plan gratuito (Spark) alcanza para varios kioscos: 50.000 lecturas y 20.000 escrituras por día. No hace falta poner tarjeta.

**¿Qué pasa si un chico pierde el carnet?** La familia toca *Editar › Generar QR nuevo*. El carnet perdido deja de funcionar y se imprime uno nuevo.

**¿Puedo cambiar colores o textos?** Sí: los colores están al principio de `index.html` (busca `#14c8a8`) y los textos están en `index.html` y `app.js`.

**Actualicé la app y no veo los cambios.** Cerrala y abrila de nuevo; la app se actualiza sola al tener conexión.

**¿Y el pago automático con Mercado Pago?** Es un paso siguiente posible. Necesita una cuenta de Mercado Pago y un pequeño servidor (Firebase Functions, plan Blaze).

**Si ya había configurado la versión anterior (de un solo kiosco):** no pasa nada. Subí los archivos nuevos a GitHub (reemplazando los viejos), pegá las reglas nuevas en Firestore y entrá de nuevo: te va a pedir configurar la plataforma.
