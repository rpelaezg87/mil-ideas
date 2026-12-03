# Mil Ideas

App instalable en cualquier teléfono (iPhone y Android) con herramientas útiles para gestionar en grupo:

- **Lista de compras compartida:** cada producto tiene nombre, cantidad, precio y lugar donde comprarlo.
- **Gastos compartidos:** quién pagó, cuánto y entre quiénes se divide; la app calcula quién le debe a quién.
- **Tareas:** qué hay que hacer, quién se encarga y para cuándo.

Es una **PWA** (Progressive Web App): se abre desde el navegador y se agrega a la pantalla de inicio como cualquier app, sin pasar por App Store ni Google Play.

## Qué hace

### Inicio

- **Widgets de resumen:** cuánto falta comprar en todas las listas, con el porcentaje completado, y tu saldo total en los grupos de gastos. Tocar un widget filtra las listas de ese tipo.
- Cada lista muestra un **anillo con su porcentaje completado**; cada grupo, si te deben o debes.
- Se actualiza en vivo: si alguien marca un producto, el porcentaje cambia sin recargar.
- **Buscador** por nombre (sin importar tildes ni mayúsculas) y filtros: Todas, Compras, Gastos y Pendientes.
- **Avatar de animalito:** cada persona elige uno al poner su nombre (y lo cambia tocándolo arriba a la derecha). Se ve en los miembros, las tareas y los saldos.

### Lista de compras

- Anillo de **porcentaje completado** ("2 de 6 comprados") y avance por lugar ("Feria 1/3").
- **Ícono automático** según el producto (🥛 leche, 🍪 galletas, 🍞 pan…) y según el tipo de lugar (🛒 súper, 🧺 feria, 💊 farmacia…). Los íconos se calculan en el teléfono (`products.js`); no se usan logos de marcas.
- **Productos repetidos:** los pendientes con el mismo nombre (sin importar mayúsculas, tildes ni plural) se marcan como *Repetido*, con un aviso arriba de la lista. Al escribir un producto que ya está, el formulario avisa.
- **Varios lugares y precios por producto:** además del lugar donde se va a comprar, se pueden anotar otros lugares con su precio (hasta 6). Si alguno es más barato, la lista lo indica ("Más barato en Disco: $ 52"), y con **Usar** se pasa a ser el lugar principal.
- **Filtrar por un lugar** muestra también los productos que tienen ese lugar entre sus otros lugares, con el precio de ahí. Si en otro lugar está más barato se marca ("Más barato en Panadería: $ 40"), o "Mejor precio" si ese lugar es el más barato. Al marcar uno como comprado estando en ese filtro, queda comprado en ese lugar y a ese precio.
- Buscador de productos o lugares.

- Crear listas de compras e invitar a otras personas con un enlace. Solo los miembros pueden ver la lista; el creador puede quitar miembros.
- Ver los cambios de los demás en tiempo real.
- Indicar en cada producto la cantidad, el precio por unidad y el lugar (supermercado, feria, etc.).
- Ver los productos agrupados por lugar, filtrar por lugar y ver el subtotal de cada uno.
- Ver el total por comprar y lo que ya está en el carrito. Los productos sin precio se avisan aparte.
- Ver quién agregó cada producto y quién lo compró.
- Seguir usándola sin señal: los cambios se envían cuando vuelve la conexión.
- Tema claro y oscuro, adaptado a pantallas con notch.

### Tareas

- Cada tarea tiene título, quién se encarga (o nadie), fecha límite (con atajos Hoy, Mañana, En una semana), marca de **importante** y notas.
- Se agrupan en **Vencidas**, **Hoy**, **Próximas** y **Sin fecha**; las importantes van primero.
- Al marcarla como hecha queda registrado quién la hizo.
- Anillo de **porcentaje hecho**, cuántas están vencidas, para hoy y asignadas a ti.
- Filtros **Todas · Mías · Sin asignar · Vencidas** (con cantidades) y buscador por título, notas o persona.
- En el inicio, un widget muestra las tareas pendientes de todas tus listas, las tuyas y las vencidas.

### Gastos compartidos

- Crear un grupo (un viaje, la casa, una salida) e invitar a sus integrantes con un enlace.
- Cargar cada gasto con descripción, monto, fecha, quién pagó y entre quiénes se divide en partes iguales.
- Ver el saldo de cada persona: cuánto le deben o cuánto debe.
- Gráfico **Quién pagó**: cuánto puso cada persona y qué porcentaje del total.
- Filtros por **persona** (lo que pagó o en lo que participa), por **mes** y buscador por descripción. Muestra el total de lo filtrado y tu parte.
- **Para quedar a mano:** la app sugiere la menor cantidad de pagos posible para que todos queden en cero. Con **Pagado** se registra el pago y los saldos se actualizan.
- También se pueden registrar pagos sueltos desde el menú (⋯ → Registrar un pago).
- Las cuentas se hacen en centavos, así que nunca se pierde ni sobra un centavo al dividir.
- Si alguien sale del grupo, sus gastos y su saldo siguen figurando en las cuentas.

## Estructura

```
public/                 ← todo lo que se publica (sitio estático)
  index.html
  app.js                ← pantallas y lógica
  store.js              ← datos: modo local o Firebase
  expenses.js           ← cálculos de gastos compartidos (saldos, pagos sugeridos)
  tasks.js              ← lógica de tareas (fechas límite, orden, estadísticas)
  config.js             ← configuración de Firebase (null = modo local)
  styles.css
  sw.js                 ← service worker (funciona sin conexión)
  manifest.webmanifest  ← datos para instalarla
  icons/
firestore.rules         ← reglas de seguridad de la base de datos
scripts/make-icons.mjs  ← genera los íconos (node scripts/make-icons.mjs)
.github/workflows/pages.yml ← publica public/ en GitHub Pages en cada push a main
```

No hace falta compilar nada ni instalar dependencias.

## Probarla en la computadora

```bash
cd public
python3 -m http.server 8791
# abrir http://127.0.0.1:8791
```

Sin Firebase configurado, la app funciona en **modo local**: las listas se guardan solo en ese navegador y la opción de compartir no aparece.

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub y sube este proyecto a la rama `main`.
2. En el repositorio, entra a **Settings → Pages → Build and deployment** y en **Source** elige **GitHub Actions**.
3. Cada push a `main` publica la carpeta `public/` en `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/`.

> En el plan gratuito de GitHub, Pages solo funciona con repositorios **públicos**. La configuración de Firebase en `config.js` puede quedar pública sin problema: la seguridad la dan las reglas de Firestore.

Cuando publiques cambios, sube el número de `VERSION` en `public/sw.js` (por ejemplo `mil-ideas-v2`). Así los teléfonos que ya la instalaron descargan la versión nueva.

## Activar listas compartidas (Firebase)

El plan gratuito (Spark) de Firebase alcanza para empezar.

1. Entra a <https://console.firebase.google.com> y crea un proyecto. Google Analytics no hace falta.
2. **Authentication → Comenzar → Método de acceso** y activa **Anónimo**. Cada teléfono queda identificado sin pedir correo ni contraseña.
3. **Authentication → Configuración → Dominios autorizados** y agrega `TU-USUARIO.github.io`.
4. **Firestore Database → Crear base de datos**. Elige una ubicación cercana, por ejemplo `southamerica-east1` (São Paulo), y empieza en *modo de producción*.
5. En **Firestore → Reglas**, pega el contenido de [`firestore.rules`](firestore.rules) y publica. Cada vez que cambie ese archivo, hay que volver a pegarlo.
6. En **Configuración del proyecto (⚙️) → Tus apps**, agrega una app **Web** (`</>`). Copia el objeto `firebaseConfig` en [`public/config.js`](public/config.js), reemplazando `null`.
7. Sube el cambio a GitHub. Desde ese momento, en cada lista aparece el botón **Compartir**.

Las listas que se crearon en modo local no se pasan solas a la nube.

### Quién puede ver una lista

Solo los **miembros** de una lista pueden verla y editarla. Esto lo hacen cumplir las reglas de Firestore en el servidor, no solo la app.

- Al crear una lista, quien la crea queda como **creador** y como su primer miembro.
- **Invitar:** el botón Compartir genera un enlace con un código de invitación. Quien lo abre se une como miembro. Sin ese código, aunque alguien conozca la lista, ve "No tienes acceso".
- **Miembros:** en cada lista se ve quiénes están. Cualquiera puede salir de una lista.
- **Quitar a alguien** (solo el creador): esa persona pierde el acceso al instante y se genera un enlace nuevo, así no puede volver con el anterior.
- **Cambiar enlace** (solo el creador): el enlace viejo deja de funcionar, por ejemplo si se reenvió a quien no correspondía. Los miembros actuales no se ven afectados.
- **Eliminar lista para todos** (solo el creador).
- No es posible listar ni buscar las listas de otros.

## Instalar en el teléfono

- **iPhone (Safari):** abre el enlace, toca **Compartir** y luego **Agregar a inicio**. La app muestra este mismo aviso.
  En iPhone los enlaces siempre se abren en Safari, que no comparte datos con la app instalada. Por eso, al abrir una invitación en Safari, la app ofrece **copiarla**; después, en la app, se toca **Unirme con un enlace → Pegar**.
- **Android (Chrome):** abre el enlace y toca **Instalar** en la app, o usa el menú ⋮ → **Instalar app**.

## Próximas herramientas

Para sumar una herramienta nueva se agrega una tarjeta en `showHome()`, sus pantallas en `app.js` y sus funciones de datos en `store.js`, con las reglas que le correspondan en `firestore.rules`.
