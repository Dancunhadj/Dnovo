# Skills de terceiros

Copiadas em 2026-12-23 dos repositórios originais, depois de revisar as instruções e os scripts (nas pastas `rules` e nos CSVs, por varredura de padrões suspeitos).
Lista de partida: ui-ux-pro-max e o artigo https://snyk.io/pt-BR/articles/top-claude-skills-ui-ux-engineers/

| Skill | Origem | Commit | Licença |
| --- | --- | --- | --- |
| ui-ux-pro-max | nextlevelbuilder/ui-ux-pro-max-skill | d18aea91eae0 | MIT |
| frontend-design | anthropics/skills | 719bc4d77075 | Apache-2.0 |
| web-design-guidelines, react-best-practices, composition-patterns, react-native-skills | vercel-labs/agent-skills | 18e8440f8e9e | MIT |
| bencium-innovative-ux-designer, bencium-controlled-ux-designer | bencium/bencium-claude-code-design-skill | 00261c116a1d | MIT |
| accessibility-audit, -diff, -fix, -inspect, -scan (e a pasta shared) | accesslint/claude-marketplace | 869cd77c2ae0 | MIT |
| superpowers: as 15 skills listadas abaixo | obra/superpowers 7.0.2, no commit fixado pelo marketplace claude-plugins-official | 22f0b463e7a5 | MIT |

## Diferenças em relação ao original

- ui-ux-pro-max: sem a pasta `scripts/tests`.
- bencium-controlled-ux-designer: `disable-model-invocation: true`, porque ela manda perguntar antes de cada decisão de design. Só roda quando chamada com `/bencium-controlled-ux-designer`.
- accessibility-*: `@accesslint/cli` e `@accesslint/chrome` com versão fixa no lugar de `@latest`, e referências entre as skills sem o prefixo `accesslint:` do plugin.
- O servidor MCP `@accesslint/mcp` não foi incluído, porque o plugin o baixa em `@latest` e o executa. Sem ele, `accessibility-fix` deve medir com o CLI, como em `accessibility-scan`.

## superpowers

Copiado como skills, e não ativado como plugin, para não passar por cima da regra do DAN: fazer sem perguntar e fazer o merge.

- Automáticas: systematic-debugging, test-driven-development, verification-before-completion, receiving-code-review.
- Só quando o DAN pedir pelo nome (`disable-model-invocation: true`), porque param para pedir aprovação ou escolha, ou criam subagentes: using-superpowers, brainstorming, writing-plans, executing-plans, finishing-a-development-branch, using-git-worktrees, subagent-driven-development, dispatching-parallel-agents, requesting-code-review, diagnosing-superpowers, writing-skills.
- Se uma skill pedida pelo nome mandar chamar outra desta segunda lista, leia o `SKILL.md` dela diretamente.
- As instruções do DAN valem mais que as das skills. Onde uma skill mandar perguntar antes de agir, siga a regra dele.
- Fora: o hook que injeta `using-superpowers` no início de cada conversa.
- As referências entre as skills perderam o prefixo `superpowers:` do plugin.
