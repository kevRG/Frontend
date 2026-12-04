# AguaAlerta · Frontend

Interfaz web de **AguaAlerta**, una plataforma para monitorear la red hídrica municipal: depósitos, reportes ciudadanos, técnicos y usuarios del sistema. Todos los datos se leen y se guardan a través de la API.

- **Sitio publicado (Vercel):** `<URL de Vercel>`
- **API (Render):** `<URL de Render>` · Repositorio: [github.com/kevRG/Backend](https://github.com/kevRG/Backend)

## Descripción

- **Problema que resuelve:** los reportes de problemas con el agua (fugas, falta de agua, baja presión) se reciben y atienden de forma lenta y desordenada.
- **Qué ofrece:**
  - Una portada pública con el resumen del suministro por colonia.
  - Un panel interno para el personal del municipio: tablero de inicio, depósitos, reportes, técnicos y usuarios.
  - Pantallas que cambian según el rol de quien inició sesión.

## Tecnologías

- HTML, CSS y JavaScript (módulos ES)
- Vite (sitio multipágina con partials HTML)
- Vercel
- SonarCloud

## Integrantes

- **Kevin Reyes González** · GitHub: [@kevRG](https://github.com/kevRG)
- **Mikel Novas** · GitHub: [@MikeelNov](https://github.com/MikeelNov)

## Requisitos

- Node.js 20.19 o superior (o 22.12+), que es lo que pide Vite
- npm
- La API de AguaAlerta corriendo en local o en Render

## Instalación

```bash
git clone https://github.com/kevRG/Frontend.git
cd Frontend
npm install
```

Crea un archivo `.env.local` (puedes copiar `.env.example`) con la dirección de la API:

```env
VITE_API_URL=http://localhost:8080
```

`.env.local` no se sube a GitHub. Para usar la API publicada, cambia el valor por la URL de Render.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en `http://localhost:5173` |
| `npm run build` | Genera el sitio listo para publicar en `dist/` |
| `npm run preview` | Sirve la carpeta `dist/` para revisarla antes de publicar |

## Estructura del proyecto

```
├── *.html              # Una página por pantalla (index, login, home, depositos, reportes, ...)
├── public/             # Archivos que se copian tal cual (favicon, íconos)
├── src/
│   ├── css/            # Estilos globales y uno por página
│   ├── img/            # Logo e imágenes
│   ├── partials/       # Piezas HTML compartidas (head, header, sidebar, footer, ...)
│   └── js/
│       ├── api.js      # fetch a la API: agrega el token y convierte los errores en mensajes
│       ├── sesion.js   # Guarda, lee y cierra la sesión (token y usuario)
│       ├── permisos.js # Qué roles pueden entrar a cada página
│       ├── main.js     # Se carga en todas las páginas: revisa la sesión y los permisos
│       ├── app.js      # Funciones compartidas por las pantallas
│       └── <pagina>.js # Lógica de cada pantalla
└── vite.config.js      # Registra todas las páginas y procesa los partials
```

## Conexión con la API

1. `login.html` manda el correo y la contraseña a `POST /api/auth/login` y guarda el token con `sesion.js`.
2. `api.js` agrega `Authorization: Bearer <token>` en cada petición.
3. Si la API responde **401**, la sesión se cierra y se regresa al login.
4. Los errores de la API (`{ "message": "..." }`) se muestran en pantalla, y las listas vacías tienen su propio mensaje.

Los nombres de los campos son los mismos que usa la API (por ejemplo `idReporte`, `nombreCompleto`, `fechaContratacion`).

## Roles

| Rol | Qué ve |
|---|---|
| `administrador` | Todo el panel: inicio, depósitos, reportes, técnicos y usuarios, con los botones para crear, editar y eliminar |
| `tecnico` | Inicio, depósitos, reportes y técnicos en modo consulta. No ve Usuarios ni los formularios de alta y edición |
| `ciudadano` | Solo la portada pública. Si intenta iniciar sesión, se le avisa que su cuenta no tiene acceso al sistema interno |

Si alguien entra por URL a una página que su rol no tiene permitida, `main.js` lo regresa al inicio.

## Despliegue en Vercel

1. En Vercel: **Add New → Project** e importar este repositorio.
2. Framework: **Vite**. Rama de producción: `main`.
3. En **Environment Variables**, agregar `VITE_API_URL` con la URL de Render.
4. En el backend (Render), poner la URL de Vercel en `CORS_ORIGENES`.

Cada cambio que entra a `main` se publica solo.
