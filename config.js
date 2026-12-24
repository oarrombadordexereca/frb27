// Banco de dados antigo (Supabase), desligado em dezembro de 2026.
// Com estes campos vazios, o site mostra o copia.json, gerado a partir do banco do site do Claude
// (veja "Onde ficam os dados" no README). Preenchidos, ele volta a usar o Supabase.
window.FRB_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Servidor do FRB Fantasy e das Apostas no Cloudflare (pasta cloudflare/), por exemplo https://frb-fantasy.CONTA.workers.dev
  // Vazio: as abas mostram preços e cotações, mas ninguém joga ainda.
  fantasyApi: 'https://frb-fantasy.tvsaaron16.workers.dev'
};
