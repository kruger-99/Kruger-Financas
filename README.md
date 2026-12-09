# Krüger Finanças 0.1.6 — Web
Adaptação estática da versão original. Publique os arquivos desta pasta na raiz do repositório Kruger-Financas, incluindo a pasta modulos. Em Settings > Pages selecione Deploy from a branch, main, / (root). Não publique backups ou credenciais.

O módulo de investimentos mantém seu código e usa chaves de armazenamento com prefixo próprio para evitar colisão acidental com o aplicativo antigo no mesmo domínio. Exporte o backup atualizado no aplicativo anterior e restaure integralmente em Investimentos > Dados. Configure as APIs novamente. Os demais módulos não têm importação integral de dados locais nesta versão; se já houver lançamentos no localhost, preserve a instalação original e migre antes de abandonar seu uso.

Segurança: CSP via meta, lista de provedores de cotação, sem servidor ou envio de backups. GitHub Pages público não oferece autenticação privada; localStorage não é criptografado nem isolado por caminho. Outros sites no mesmo domínio github.io podem acessar o armazenamento. O isolamento original por portas não é reproduzido. Use perfil de navegador dedicado, código confiável e backups privados. Não informe senhas bancárias ou números completos de cartões.

Validação: sintaxe JS verificada com Node; teste Chromium bloqueado por ERR_BLOCKED_BY_ADMINISTRATOR. Testes de interface, importação, persistência e APIs reais pendentes no navegador do usuário. A versão local original permanece intacta.
