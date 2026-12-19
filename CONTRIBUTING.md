# Contribuindo com o VertigOS

Obrigado por ajudar. O VertigOS é um app de uso diário: cada mudança precisa funcionar de verdade.

## Rodar

Siga a seção **Desenvolver** do [README](README.md) para instalar o Node.js e o Rust. Depois:

```powershell
npm install
npm run dev     # app com recarga ao vivo
npm test        # testes da interface (node:test) e do Rust (cargo test)
npm run build   # confere os tipos e gera a interface
```

## Regras

- **Um PR por widget.** Widget novo é uma pasta nova em `src/widgets/<id>/`, sem mexer em outros arquivos. O passo a passo e o checklist estão em [docs/WIDGETS.md](docs/WIDGETS.md).
- **Nada de dados falsos ou botões sem função.** Nada de conteúdo de exemplo, números inventados ou funções que parecem prontas sem estar. Se algo ainda não funciona, não aparece.
- **Só é salvo quando o banco confirma.** Trate a falha de cada gravação sem perder o que a pessoa digitou.
- **Acessibilidade:** botões só com ícone têm rótulo, campos têm `aria-label`, tudo funciona pelo teclado.
- **Português do Brasil** nos textos da interface, nas mensagens de erro e na documentação. Comentários no código podem ser em inglês.
- **Mudança mínima e completa:** ajuste todos os usos do que você mudar e mantenha `npm test` e `npm run build` passando.
- Funções novas do sistema (comandos no Rust, capacidades em `src/widgets/sdk.ts`) vão num PR próprio, com a validação da entrada no Rust.

## Licença

Ao contribuir, você concorda que sua contribuição é publicada sob a [licença MIT](LICENSE).
