# Playbook: publicar un plugin de Numen en OpenAI (ChatGPT)

Capitaliza lo aprendido con **Reuniones Claras** para repetirlo con el siguiente plugin (por ejemplo, *Facilitador VaC*) sin volver a tropezar con lo mismo.

> **Estado de este documento:** escrito mientras Reuniones Claras 0.2.0 está **en revisión** de OpenAI. Todo lo que sigue es lo vivido hasta ese punto. Lo marcado con **(sin confirmar)** depende del resultado de la revisión. Complétalo cuando llegue la respuesta.

---

## 1. Qué piezas tiene un plugin con MCP

| Pieza | Qué es | Dónde vive | Quién la ve |
|---|---|---|---|
| **Skill** (`SKILL.md`) | Instrucciones que ejecuta el modelo | Dentro del paquete (ZIP) | El modelo |
| **Servidor MCP** | Programa con una o más herramientas, en Vercel | `plugins/<slug>/server/` | El modelo, vía instrucciones y descripción de la herramienta |
| **Paquete (ZIP)** | `plugin.json` + `mcp.json` + `skills/` + `assets/` | `plugins/<slug>/plugin/` | El portal de OpenAI |
| **Páginas públicas** | Producto, documentación, soporte, privacidad, términos | Repositorio `landing-page`, bajo `/plugins/<slug>/` | Usuarios y revisores |
| **Portal** | `platform.openai.com/plugins`: borrador, conexión, revisión | OpenAI | Tú y el equipo de revisión |

Diagramas de referencia: `plugins/reuniones-claras/docs/diagrams/architecture.svg`.

**Idea clave:** al modelo le llegan tres fuentes de instrucciones: el mensaje del usuario, la Skill (del paquete) y las instrucciones y descripción de la herramienta (del servidor). Cuando falla un comportamiento, el arreglo puede vivir en la Skill o en el servidor. El servidor es más barato de cambiar: no exige subir un ZIP.

---

## 2. Antes de escribir código: preguntas de diseño

1. **¿Necesita una herramienta real?** OpenAI informó que **no acepta nuevos plugins solo con Skill**. Un plugin sin MCP necesita otra vía. Define qué hace la herramienta y qué datos recibe.
2. **¿Qué datos entran al servidor?** Diseña para recibir lo mínimo (en Reuniones Claras: solo un registro estructurado, nunca las notas completas).
3. **¿Guarda algo?** Si no, demuéstralo con tests. Si sí, hace falta otra política de privacidad y otra arquitectura.
4. **¿Qué host usará?** Un host (y una URL de MCP) **distinto por plugin**. Ver sección 6.
5. **¿Qué dice la Skill cuando el usuario pide algo que no debe hacerse?** Escribe los casos negativos antes de la Skill.
6. **¿Autenticación?** Reuniones Claras no la tiene. Con OAuth el trabajo cambia mucho.

---

## 3. Cuentas y verificaciones previas (una vez)

- **OpenAI:** verificación de organización (de empresa si publicas con nombre de empresa). Ser **Owner**. Proyecto **sin residencia de datos en la UE**: hoy esos proyectos no pueden enviar plugins con MCP.
- **Vercel:** proyecto del servidor, rama de producción **`main`**. El plan Hobby es no comercial (ToS §4): valorar Pro si el plugin tiene fines comerciales.
- **Cloudflare:** DNS del dominio. El subdominio del MCP apunta a Vercel **solo DNS, sin proxy**.
- **GitHub:** repositorio `numen-openai-plugins`. Commits con tu autoría (`julioagh`), ramas y fusiones con `--no-ff`.

---

## 4. Fases, en orden

### Fase 1: páginas públicas (repositorio `landing-page`)
- `lib/plugins/<slug>.ts`, `.docs.ts`, `.legal.ts` y la ruta; añadir al índice y al sitemap.
- Cinco páginas: producto, documentación, soporte, privacidad, términos.
- **Revisión legal de privacidad y términos antes de enviar.** En Reuniones Claras quedó pendiente, y es lo que más incomoda al marcar las declaraciones del envío.
- Declarar lo que de verdad ocurre (en nuestro caso, la baliza de analítica de Cloudflare). No afirmar nada que no se haya verificado, por ejemplo la retención de registros del proveedor de alojamiento.

### Fase 2: servidor MCP (`plugins/<slug>/server/`)
Receta que funcionó: Next.js, ruta `POST /mcp`, sin estado, `mcp-handler` + SDK oficial, Zod estricto.
- `GET`, `DELETE` y `OPTIONS` responden **405**. Límite de cuerpo (256 KB). Un solo tipo de contenido.
- **Validación de `Origin`** (la exige la especificación): permitir `chatgpt.com`, `chat.openai.com`, **`platform.openai.com`**, y tus dominios. Sin `Origin` (servidor a servidor) se acepta.
- **`Accept` ausente o comodín**: completar con `application/json, text/event-stream`. Un portal o escáner puede no enviarlo; si recibe 406 la conexión puede no crearse.
- Sin registros del contenido, sin telemetría, sin CORS. Tests que lo demuestran (`tests/privacy.test.ts`).
- **Anotaciones de la herramienta** (`readOnlyHint`, `destructiveHint`, `openWorldHint`) explícitas.
- **Instrucciones del servidor** (`instructions`): refuerzan las reglas críticas. Ver sección 7.
- `scripts/smoke.mjs`: comprobaciones de producción. Ejecutar tras cada despliegue.
- Despliegue: Vercel; límite de frecuencia en el WAF (usamos 100 peticiones por 60 s, respuesta 429); dominio propio.

### Fase 3: Skill
- Reglas de prioridad al principio, formato de salida, validación obligatoria antes de responder.
- Evaluar con prompts golden (`docs/evaluation-prompts.md`, 26 casos) en **más de un modelo**.
- **El modelo puede incumplir de forma intermitente** lo que pide la Skill, sobre todo si el usuario le ordena lo contrario. Reforzar en Skill **y** en las instrucciones del servidor. No dar por resuelto con una sola ejecución: repetir varias veces.

### Fase 4: paquete (`plugins/<slug>/plugin/`)
- Formato **portable**: `plugin.json` (con `$schema`) + `mcp.json` + `skills/<nombre>/SKILL.md` + `assets/` + `README.md`, **todo en la raíz del ZIP**, sin `__MACOSX` ni carpeta contenedora. Script: `scripts/build-plugin-zip.sh`.
- `mcp.json`: transporte `streamable-http`, URL del servidor, `auth: none` (o el método que corresponda). **Sin `.app.json` ni `apps`** en el ZIP público.
- `extensions.com.openai`: `interface` (nombre, descripciones, URLs, icono), `review` (**5 casos positivos y 3 negativos**, `commerce`), `publication` (notas de versión, países).
- Los casos de prueba se importan del ZIP y **no se editan en el portal**: corregirlos exige un ZIP nuevo.
- La versión de `plugin.json`, `package.json` y `SERVER_VERSION` debe coincidir (hay un test).

### Fase 5: portal
1. `platform.openai.com/plugins` → **Upload new or existing plugin** → **Upload plugin** con el ZIP.
2. Revisar **Metadata & Skills** (sin hallazgos) y **MCPs**.
3. **Connect** → verificación de dominio → escaneo de herramientas.
4. **Add review information**: la URL del video se introduce aquí, no en el ZIP.
5. **Submit for review**: seis declaraciones (leyes, dinero, derechos de terceros, menores de 18 y de 13, términos). Son declaraciones tuyas; decidir con la revisión legal hecha.

### Fase 6: video de demostración
- Guion corto (~3:30): positivo con la llamada a la herramienta visible, un caso negativo, cierre. Ver `plugins/reuniones-claras/docs/demo-video-script.md`.
- YouTube **no listado**; comprobarlo en ventana privada.
- No mostrar barra lateral de ChatGPT, correo, nombre ni barra de direcciones con identificadores.

---

## 5. Cómo probar antes de la revisión

El borrador del portal **no se puede instalar ni probar** antes de la revisión. Lo que sí se puede:

| Opción | Skill | Servidor | Nota |
|---|---|---|---|
| Conector personalizado (*Add custom MCP server*) | No | Sí | Solo prueba la herramienta |
| **Plugin personal en la nube** (con `@plugin-creator`) | **Sí** | Sí | La mejor opción desde la web |
| Marketplace local (app de escritorio) | Sí | Sí | No lo probamos; ver `plugins/reuniones-claras/docs/local-install-chatgpt-desktop.md` |

Para el plugin personal: registrar el conector, copiar su identificador (`plugin_asdk_app…` en la URL), adjuntar el `SKILL.md` a Plugin Creator con petición de **solo lectura y plan previo**, y verificar la copia con **SHA-256**. Es otro plugin (lleva `.app.json`, no `mcp.json`): decirlo en el video.

---

## 6. Los errores caros (leer antes de empezar)

1. **El nombre del paquete identifica el plugin.**
   - Subir un ZIP con MCP bajo el nombre de un plugin ya existente da *"Adding, removing, or replacing an MCP server isn't supported for existing plugins"*.
   - Subir con un nombre nuevo crea **otro plugin**, no renombra el actual.
   - **No cambies el `name` de un plugin ya conectado.** Elige un nombre definitivo antes de la primera subida.
2. **La app del MCP se crea una sola vez, en la primera subida de un plugin nuevo con esa URL.** Si no se crea, el portal muestra el servidor como *Not connected*, sin botón **Connect** (`can_configure: false` en la respuesta del portal). Un segundo plugin con la **misma URL** no recibe app propia.
3. **Un token de verificación de dominio por plugin y host.** Se sirve en `/.well-known/openai-apps-challenge` como texto plano, exacto, sin saltos de línea. Con otro plugin, usa **otro host** (por ejemplo `vac.numen.la`) o conflictuará.
4. **El servidor debe aceptar al portal.** Lo que dio resultado: aceptar `Accept` ausente/comodín y el origen `platform.openai.com`. No podemos aislar qué fue decisivo.
5. **Los registros de Vercel Hobby duran poco** (~1 hora). Si necesitas ver qué pidió el portal, mira justo después de subir.
6. **El soporte puede responder con consejos genéricos.** Lo que desbloqueó el caso fue un **HAR** de Chrome (*Export HAR sanitized*) y leer la respuesta de la API del portal (`mcp_servers[].can_configure`, `associated_apps`, `submission.issues`). Redactar tokens (`wss://…verify=…`) antes de compartir.
7. **Cada `main` despliega.** Cambios del servidor en revisión = riesgo. No fusionar nada de comportamiento mientras esté en revisión.
8. **Subir un ZIP para añadir la URL del video crea riesgo innecesario.** Va en el portal.
9. **Un fallo intermitente de la Skill no se resuelve con una prueba.** Repetir varias veces y reforzar en dos sitios.
10. **Terminal de macOS** puede bloquear leer Descargas (*Operation not permitted*). Copiar el ZIP con Finder a otra carpeta.

---

## 7. Qué se reutiliza y qué cambia

| Se reutiliza casi tal cual | Cambia por plugin |
|---|---|
| Esqueleto del servidor (`http.ts`, tests de privacidad, `smoke.mjs`) | Herramienta(s), esquemas, reglas de validación |
| `build-plugin-zip.sh` | `plugin.json`, `mcp.json` (URL), icono, casos de prueba |
| Estructura de documentación y lista de verificación | Skill y prompts de evaluación |
| Guion de video (estructura) | Casos del video, textos |
| Páginas públicas (plantilla) | Contenido, privacidad y términos |
| Cuenta de OpenAI, Vercel, Cloudflare | **Host, URL del MCP y token de dominio** |

Siguiente paso recomendado: convertir `plugins/reuniones-claras/` en una plantilla (`plugins/_plantilla/`) con un script que cree un plugin nuevo a partir de ella.

---

## 8. Resultado de la revisión de Reuniones Claras

**Aprobado.** Datos reales del proceso (las fechas exactas son aproximadas, tomadas de la conversación de trabajo):

| Dato | Valor |
|---|---|
| Plazo anunciado por el portal al enviar | **Hasta 15 días** |
| Plazo real | **Menos de 5 días** desde el envío (estimado) |
| Cómo llegó el aviso | Correo de `noreply@tm.openai.com`, al correo de la cuenta de OpenAI. Asunto: *"Se aprobó el envío del complemento para ChatGPT [asdk_app_…]"* (en el portal en español, "complemento" = plugin) |
| Contenido del correo | Solo dice que fue **aprobado y está listo para su publicación**. **Sin comentarios del revisor** |
| Dónde se ve | Columna **Review status** de la página de plugins. El correo puede tardar o pasar desapercibido: revisar también el spam |
| Video | Se envió el grabado desde el **plugin personal** (misma Skill, mismo servidor, otro cableado). La revisión fue aprobada con él: **sirvió** |

**Publicación:** hecha por el propietario desde el portal (**Publish plugin**), después de la aprobación. El enlace público (`chatgpt.com/plugins/plugin_asdk_app_…`) funcionó y se enlazó desde el sitio de Numen.

**Verificación posterior a la aprobación**, probada con el plugin ya listado: instalar desde la página pública, ejecutar el caso positivo y el negativo de *no inventar datos*, y comprobar que se ve la llamada a la herramienta.

### Pendiente de confirmar
- [x] **Publicar tras aprobar:** confirmado. El correo de aprobación dice *"listo para su publicación"* y la publicación es un paso separado, que se hace en el portal.
- [ ] Qué cambia después de publicar (escaneos diarios del MCP, actualizaciones de la Skill con un ZIP nuevo **al mismo plugin**).
- [ ] Qué hacer si piden cambios: cuándo cancelar la revisión y subir una versión nueva.
- [ ] Resultado de la revisión legal y decisión sobre ofrecerlo también en Claude (`plugins/reuniones-claras/docs/claude-setup.md`, ramas `feat/skill-build-script` y `feat/plugin-claude-usage`).

---

## 9. Referencias oficiales

- Guía de empaquetado: `developers.openai.com/plugins/build/plugins`
- Envío y revisión: `developers.openai.com/plugins/deploy/submission`
- Prueba y conexión: `developers.openai.com/plugins/deploy/connect-chatgpt`
