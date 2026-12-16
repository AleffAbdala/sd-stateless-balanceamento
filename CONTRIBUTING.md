# Contribuição e organização do grupo

Use Node.js 22 ou superior. Faça mudanças pequenas, com nomes que descrevam a intenção. Antes de integrar código, execute `npm run check` e `npm test`.

Sugestão de commits: `feat: adicionar health checks`, `test: validar falha durante requisição`, `docs: registrar resultados de benchmark`.

Mudanças no algoritmo exigem preservar a ordem cíclica e garantir no máximo uma tentativa por instância em cada chamada. Uma nova operação com efeito colateral deve definir idempotência antes de permitir retry automático.

Ao medir desempenho, feche cargas externas, mantenha os parâmetros entre cenários e atualize JSON/CSV e relatório juntos. Não altere manualmente os registros brutos para adequar resultados a uma expectativa.

Não envie `.tools/`, `.cache/`, `tmp/` ou arquivos de credenciais para o GitHub. O material de aula pertence aos respectivos autores; confirme com o professor antes de publicar `slides/` em repositório público. Os entregáveis locais podem manter os slides como referência.

Antes da submissão: conferir nomes/matrículas; executar a demonstração no computador que será usado; revisar o relatório; publicar o código no repositório do grupo e verificar o pipeline. A pipeline foi configurada, mas não há execução remota enquanto o repositório não for publicado.
