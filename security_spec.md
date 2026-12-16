# CERTI — Especificação de Segurança Firestore (Phase 0)

## 1. Invariantes de Dados
1. Catálogos públicos (`services`, `notaries`, `pricingRules`, `siteHighlights`) são somente leitura para visitantes e graváveis exclusivamente por administradores autenticados e verificados (`isAdmin()`).
2. Dados com PII (`clients`, `orders`, `operators`, `priceHistory`, `admins`) nunca permitem leitura ou listagem pública (`allow get, list: if isAdmin()`).
3. A coleção `orderTracking/{trackingHash}` não armazena PII (sem CPF, telefone ou endereço residencial) e permite apenas `get` pontual via hash SHA-256 de 64 caracteres hexadecimais (`allow list: if false`).
4. Todos os IDs de documento passam por `isValidId(id)` (máx. 128 chars, alfanumérico, `_` e `-`), e toda string possui validação explícita de tipo e `.size()`.
5. Campos de auditoria (`createdAt`, `updatedAt`, `changedAt`) exigem `request.time` em operações autenticadas pelo cliente e não aceitam campos extras (via `keys().hasAll(...)` e `keys().hasOnly(...)`).

## 2. "Dirty Dozen" — Payloads Maliciosos Testados
1. **Shadow Update em `pricingRules`**: Enviar `{ finalPriceCents: 100, isVerified: true }` como usuário não-admin ou com campo fantasma -> `PERMISSION_DENIED`.
2. **Email Spoofing no Admin**: Autenticar com e-mail admin mas `email_verified: false` -> `PERMISSION_DENIED`.
3. **Listagem de PII em `orders`**: Tentar `list` na coleção `/orders` sem `isAdmin()` -> `PERMISSION_DENIED`.
4. **Listagem de `orderTracking`**: Tentar `list` em `/orderTracking` para enumerar protocolos -> `PERMISSION_DENIED`.
5. **Injeção de ID gigante (`Resource Poisoning`)**: Tentar `get` ou `create` com ID de 1500 caracteres -> `PERMISSION_DENIED`.
6. **Auto-promoção em `admins/{uid}`**: Usuário comum tentando escrever `{ role: 'administrador' }` em `/admins/$(uid)` -> `PERMISSION_DENIED`.
7. **Preço negativo ou inválido**: Gravar `finalPriceCents: -50` em `pricingRules` -> `PERMISSION_DENIED`.
8. **Alteração de histórico de preços**: Tentar `update` ou `delete` em `/priceHistory/{id}` -> `PERMISSION_DENIED`.
9. **Payload sem `request.time` em `siteHighlights`**: Enviar string arbitrária em `updatedAt` -> `PERMISSION_DENIED`.
10. **Array não limitado em `notaries.specialties`**: Enviar array com > 6 itens ou item não-string -> `PERMISSION_DENIED`.
11. **PII Leak em `clients`**: Usuário comum tentando `get` em `/clients/{id}` -> `PERMISSION_DENIED`.
12. **URL `javascript:` em `siteHighlights.imageUrl`**: Enviar `imageUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
