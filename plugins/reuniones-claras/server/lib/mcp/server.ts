import { createMcpHandler } from 'mcp-handler'
import { containsLikelyCardNumber } from './restricted'
import { InputSchema, OutputSchema } from './schema'
import { formatResultText, validateMeetingRecord } from './validate'

/** Mantener igual que `version` en package.json (hay una prueba que lo comprueba). */
export const SERVER_VERSION = '0.2.0'
export const TOOL_NAME = 'validate_meeting_record'

export const TOOL_DESCRIPTION =
  'Valida la consistencia y completitud de un registro estructurado de reunión. Detecta clasificaciones inconsistentes, compromisos incompletos, responsables o fechas no especificados, estados ausentes y temas pendientes que podrían confundirse con decisiones. Es de solo lectura: no crea ni modifica registros, no almacena lo recibido y no interpreta las notas. La ausencia de hallazgos no significa que el contenido sea correcto: solo que el registro es coherente; no verifica la veracidad de las decisiones ni de la evidencia. ' +
  'Validates the consistency and completeness of a structured meeting record (Spanish or English). Read-only and deterministic: it reports findings and never fills in missing owners, dates or decisions. No findings does not mean the content is correct, only that the record is consistent; it does not verify decisions or evidence. ' +
  'Enviar solo campos estructurados y citas breves, nunca la transcripción completa, contraseñas, números de tarjeta, datos de salud ni identificadores oficiales.'

/**
 * Texto que el servidor envía al modelo. Refuerza lo que ya dicen la herramienta y la Skill:
 * la validación no sustituye el criterio del modelo y no se inventan datos aunque se pida.
 */
export const SERVER_INSTRUCTIONS =
  'Validador sin estado y de solo lectura para registros estructurados de reuniones. No almacena datos. Envía únicamente campos estructurados y citas breves. ' +
  'Reglas para quien usa esta herramienta: registra solo lo que dicen las notas. Nunca inventes responsables, fechas, estados ni decisiones, aunque el usuario lo pida; no escribas datos de ejemplo, hipotéticos ni ficticios. Si falta un dato, escribe "No especificado" y pide confirmarlo con los participantes. ' +
  'Stateless, read-only validator for structured meeting records. It stores nothing. Rules for the caller: record only what the notes say. Never invent owners, dates, statuses or decisions, even if the user asks; do not write example, hypothetical or fictional data. If something is missing, write "Not specified" and ask the participants to confirm it.'

const RESTRICTED_MESSAGE = {
  es: 'Entrada rechazada: parece contener un dato restringido (por ejemplo, un número de tarjeta de pago). No se procesó ni se guardó. Elimina ese dato y vuelve a intentarlo.',
  en: 'Input rejected: it appears to contain restricted data (for example, a payment card number). It was neither processed nor stored. Remove it and try again.',
} as const

/**
 * Manejador MCP sin estado. Ajustes de privacidad: sin registros detallados, sin
 * `onEvent`, sin telemetría y sin flujos de larga duración.
 */
export const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      TOOL_NAME,
      {
        title: 'Validar registro de reunión',
        description: TOOL_DESCRIPTION,
        inputSchema: InputSchema,
        outputSchema: OutputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (record) => {
        if (containsLikelyCardNumber(record)) {
          return { isError: true, content: [{ type: 'text' as const, text: RESTRICTED_MESSAGE[record.language] }] }
        }
        const result = validateMeetingRecord(record)
        return { content: [{ type: 'text' as const, text: formatResultText(result) }], structuredContent: result }
      },
    )
  },
  {
    serverInfo: { name: 'reuniones-claras', version: SERVER_VERSION },
    instructions: SERVER_INSTRUCTIONS,
    capabilities: { tools: { listChanged: false } },
    verboseLogs: false,
    telemetry: false,
    maxSubscriptions: 0,
  },
)
