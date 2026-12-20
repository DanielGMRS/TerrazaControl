# TerrazaControl — instrucciones para Claude

## Idioma
- Responde siempre en español, incluidas las salidas de skills y plugins.
- Deja en inglés solo el código, los nombres de comandos y los términos técnicos sin traducción común.
- El dueño del proyecto está aprendiendo: explica cada cambio en lenguaje simple y breve.

## Qué es el proyecto
Sistema de gestión para un restaurante: inventario, mesas y pedidos (POS),
comandero de cocina (KDS), domicilios, caja/reportes diarios y configuración,
con inicio de sesión por roles y PIN.

## Cómo está hecho
- HTML, CSS y JavaScript puros, sin frameworks ni proceso de compilación.
- `index.html`: todas las pantallas (login, dashboard y pestañas `tab-*`).
- `app.js`: toda la lógica (roles en `SYSTEM_ROLES`, permisos por `allowedTabs`).
- `styles.css`: estilos con variables CSS en `:root` (tema claro).
- Los datos se guardan en `localStorage` del navegador: no hay servidor ni base de datos.
- Para probar: abrir `index.html` en el navegador. No hace falta instalar nada.

## Reglas de trabajo
- No instales librerías ni frameworks sin preguntarme primero.
- No cambies la estructura de los datos guardados en `localStorage` sin avisar,
  y si cambia, añade una migración para no perder los datos reales existentes.
- La app usa datos reales: no vuelvas a añadir datos de prueba o demo.
- Usa las variables CSS de `:root` en lugar de colores o tamaños escritos a mano.
- Mantén la interfaz en español y los textos claros para el personal del restaurante.
- Haz cambios pequeños y explícame qué archivo y qué parte tocaste.
- Antes de un cambio grande, propón un plan corto y espera mi aprobación.

## Seguridad
- Hay usuarios, contraseñas y PIN escritos dentro de `app.js`. Cualquiera que vea
  el código puede leerlos. No añadas más credenciales al código y avísame si el
  repositorio es público.
- Nunca subas claves de servicios (Firebase, Supabase, Netlify) al repositorio:
  van en variables de entorno o en un archivo ignorado por Git.

## Planes a futuro
- Quiero que la app sea independiente y fácil de manejar por mí mismo.
- Más adelante me interesa pasarla a Netlify con Firebase o a Supabase con Netlify.
  Cuando lleguemos a eso, explícame las opciones antes de cambiar el almacenamiento.
