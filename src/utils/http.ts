/**
 * Parses a Fetch Response safely as JSON, preventing raw browser errors like
 * "Unexpected token '<', <html>... is not valid JSON" when a proxy or host
 * temporarily returns an HTML error/fallback page.
 */
export async function safeJsonResponse<T = Record<string, unknown>>(
  response: Response,
  fallbackError = 'Resposta inválida do servidor da API.',
): Promise<T> {
  const rawText = await response.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!response.ok) {
      throw new Error(`${fallbackError} (HTTP ${response.status})`);
    }
    return {} as T;
  }

  const looksLikeHtml =
    trimmed.startsWith('<') ||
    trimmed.toLowerCase().startsWith('<!doctype') ||
    trimmed.toLowerCase().startsWith('<html');

  if (looksLikeHtml) {
    throw new Error(
      response.status === 404
        ? 'Rota de API não encontrada no servidor. Verifique o deploy das rotas /api.'
        : 'Servidor de API temporariamente indisponível ou inicializando. Aguarde alguns segundos e tente novamente.',
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error(
      response.ok
        ? fallbackError
        : `${fallbackError} (HTTP ${response.status})`,
    );
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${fallbackError} (HTTP ${response.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}
