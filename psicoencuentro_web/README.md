# Psicoencuentro - Sitio Web Oficial (psicoencuentro.cl)

Sitio web oficial del Centro de Atención Psicológica **Psicoencuentro**, desarrollado para desplegarse en **Cloudflare Pages** y conectado al dominio personalizado **psicoencuentro.cl**.

---

## 🌟 Características Principales

* **Identidad y Diseño Cálido:** Paleta cromática oficial de Psicoencuentro (`#3A4D5C`, `#8A978C`, `#DAA686`, `#7B5E4D`).
* **Equipo Clínico:** Perfiles profesionales detallados de los 4 psicólogos con sus fotos originales, registros en la Superintendencia de Salud y enfoques terapéuticos.
* **Sedes Físicas & Modalidades:**
  * **Sede Providencia:** Av. Hernando de Aguirre 128, Of. 904 (Metro Tobalaba L1/L4) con mapa de Google Maps integrado y accesos rápidos a Waze/Maps.
  * **Sede La Reina:** Av. Echeñique 5839, Of. 508 (Metro Simón Bolívar L4) con mapa de Google Maps integrado.
  * **Modalidad Online:** Información para sesiones virtuales en todo Chile y el extranjero.
* **Convenios y Reembolsos:**
  * Emisión de Boleta Electrónica de Honorarios para Isapres y Seguros Complementarios.
  * Convenio PAPSI USACH (con formulario de ingreso directo).
  * Convenio San Joaquín (con formulario de ingreso directo).
* **Blog de Psicoeducación:** Artículos científicos divulgativos con referencias reales en revistas de impacto, botón **"Ver más artículos"** (carga progresiva de 4 en 4) y **generación semanal automatizada en borrador** vía GitHub Actions.
* **Agendamiento:** Integración con Google Calendar y formulario de admisión.
* **Botón Flotante Permanente de WhatsApp:** Con mensaje de saludo preconfigurado.
* **Aviso de Emergencias:** Información ética de derivación (*4141, Salud Responde 600 360 77 77).

---

## 📝 Cómo Agregar Nuevos Artículos al Blog

Para publicar una nueva entrada:
1. Abre el archivo `blog-posts.js`.
2. En la parte superior del listado `BLOG_POSTS`, añade un nuevo objeto con este formato:
```javascript
{
  id: "titulo-sin-espacios",
  title: "Título de tu artículo",
  category: "Neurociencias",
  readTime: "4 min de lectura",
  date: "Octubre 2026",
  author: "Equipo Psicoencuentro",
  summary: "Resumen de dos líneas para la tarjeta...",
  content: [
    "Primer párrafo...",
    "Segundo párrafo...",
    "Tercer párrafo..."
  ],
  references: [
    "Autor, A. (Año). Título del estudio. Revista, páginas."
  ]
},
```
3. Guarda el archivo y haz `git commit` y `git push`. Cloudflare Pages actualizará el sitio automáticamente en 20 segundos.

### 🤖 Publicación Semanal Automática (3 propuestas + botón Rehacer + aprobación en 1 clic)
El proyecto incluye un flujo en `.github/workflows/blog-semanal.yml`, `.github/workflows/blog-acciones.yml` y `scripts/generar-blog.mjs` que cada **miércoles a las ~11:05 hrs (Chile)** propone **3 temas virales** en un Issue de GitHub con casillas clicables para elegir 1 o pedir **Rehacer** (3 temas nuevos). Al elegir una opción, busca estudios reales (OpenAlex/CrossRef), redacta el borrador con Gemini API y abre un **Pull Request** (también con casillas para **Rehacer redacción** o **cambiar de tema**) listo para publicar en 1 clic. Ver instrucciones paso a paso en [GUIA_BLOG_AUTOMATICO.md](GUIA_BLOG_AUTOMATICO.md).

---

## 🚀 Despliegue en Cloudflare Pages

1. **Subir a GitHub:**
   ```bash
   git init
   git add .
   git commit -m "Sitio web oficial Psicoencuentro"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
   git push -u origin main
   ```
2. **Conectar en Cloudflare:**
   * Entra a [Cloudflare Dashboard](https://dash.cloudflare.com/) > **Workers & Pages**.
   * Clic en **Create Application** > **Pages** > **Connect to Git**.
   * Selecciona tu repositorio.
   * **Build Settings:**
     * Framework preset: `None`
     * Build command: *(dejar vacío)*
     * Output directory: `/` o `.`
   * Clic en **Save and Deploy**.
3. **Dominio Personalizado (`psicoencuentro.cl`):**
   * En tu proyecto de Pages > pestaña **Custom Domains**.
   * Clic en **Set up a custom domain**.
   * Escribe `psicoencuentro.cl` y luego agrega también `www.psicoencuentro.cl`.
   * Cloudflare actualizará el DNS automáticamente y activará el certificado SSL.
