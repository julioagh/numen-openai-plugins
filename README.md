# Numen OpenAI Plugins

Plugins de Numen Coaching & Consulting para el ecosistema de OpenAI (ChatGPT y Codex).

Cada plugin vive en `plugins/<nombre>/` y es autocontenido:

- `plugin/`: paquete que se sube al portal de OpenAI (manifiesto, Skill, `mcp.json`, recursos).
- `server/`: servidor MCP remoto del plugin (si lo tiene).
- `docs/`: documentación técnica.

## Plugins

| Plugin | Estado |
|---|---|
| [Reuniones Claras](plugins/reuniones-claras/) | Servidor MCP desplegado; versión 0.2.0 **en revisión** de OpenAI |

El sitio público y la documentación de producto están en https://www.numen.la/plugins

## Guía para publicar un plugin nuevo

[`docs/playbook-nuevo-plugin.md`](docs/playbook-nuevo-plugin.md): fases, decisiones previas y errores a evitar, capitalizados con Reuniones Claras.
