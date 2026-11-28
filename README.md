# NOX MC HOTEL

Site do Nox MC Hotel (Minecraft). Abra `index.html` no navegador ou publique com GitHub Pages.

- `index.html` — página completa (HTML/CSS/JS)
- `assets/logo.jpg` — logo

Para trocar o IP do servidor, procure `play.noxmc.com` no `index.html`.

## Pedidos de quarto (Supabase)

- Tabela `hotel_quartos`: edite `status` (`disponivel`/`ocupado`) e `ocupante` no painel do Supabase — o site atualiza sozinho.
- Tabela `hotel_pedidos`: todos os pedidos enviados pelo site.
- Edge Function `hotel-pedido` (`supabase/functions/hotel-pedido`): salva o pedido e envia e-mail via Resend.
- Secret necessário: `RESEND_API_KEY` (Edge Functions → Secrets).
