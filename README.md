# MY FINANCE

App de finanças para duas pessoas (PWA, sem build). Site estático + Supabase.

- `index.html`, `css/`, `js/` — o app. `vendor/` — supabase-js e jsQR (leitura de QR code).
- `supabase/mf_schema.sql` — banco do casal (rode uma vez no SQL Editor). Todas as tabelas começam com `mf_`.
- `engefit-legado` (branch) — o app de treino ENGEFIT que ocupava este repositório antes.

## Publicar
Vercel publica sozinha a cada push na `main` (Framework Preset: Other, sem build).

## Instalar no celular
- Android (Chrome): menu ⋮ > **Instalar app**.
- iPhone (Safari): Compartilhar > **Adicionar à Tela de Início**.
