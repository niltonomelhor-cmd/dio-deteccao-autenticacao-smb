# Detecção de falhas de autenticação em SMB

Estudo defensivo para o bootcamp Santander Cibersegurança da DIO. O exercício investiga falhas de autenticação em SMB e compara a mesma lógica de detecção com registros de FTP e de uma aplicação web.

## Escopo

Escolhi a modalidade documental do desafio. A evidência deste projeto vem de uma análise local de eventos fictícios. Kali Linux, Medusa, Metasploitable 2 e DVWA fazem parte do cenário apresentado no enunciado. Neste exercício, nenhuma VM, conta ou serviço foi acessado. A validação mede o comportamento das regras de detecção com os dados incluídos no repositório.

## O que observar

| Padrão | Sinal nos registros | Pergunta de triagem |
| --- | --- | --- |
| Força bruta direcionada | Muitas falhas associadas à mesma conta em pouco tempo. | As falhas coincidem com um cliente desatualizado, uma senha alterada ou atividade inesperada? |
| Password spraying | Falhas em várias contas atribuídas à mesma origem em pouco tempo. | A origem representa um único dispositivo, um servidor intermediário ou vários usuários atrás de um NAT? |

Os eventos contêm horário UTC, serviço, origem, identificador fictício da conta e resultado da autenticação. O conjunto usa endereços reservados para documentação e não contém senhas. Um alerta indica um padrão para investigar. Os registros, por si sós, não demonstram que a mesma senha foi tentada em várias contas ou que houve acesso indevido.

## Reprodução local

É necessário ter o Node.js 18 ou posterior. A análise usa apenas a biblioteca padrão e lê o arquivo local `eventos.jsonl`.

```sh
node analisar.mjs eventos.jsonl
```

O analisador ordena os eventos pelo horário e usa uma janela móvel de cinco minutos. A primeira regra identifica cinco falhas no mesmo serviço e conta, mesmo que venham de origens diferentes. A segunda identifica falhas em quatro contas distintas no mesmo serviço e origem. O relatório exibe a primeira janela que atende a cada regra para cada grupo. Os limiares são didáticos e precisam ser ajustados ao volume e ao contexto de um ambiente real.

## Resultados obtidos

| Cenário sintético | Resultado observado |
| --- | --- |
| SMB, falhas repetidas na conta `smb-conta-a` | Alerta de falhas concentradas em uma conta. |
| SMB, falhas espalhadas por quatro contas na origem `192.0.2.30` | Alerta de falhas em várias contas. |
| FTP, falhas repetidas na conta `ftp-conta-a` | Alerta de falhas concentradas em uma conta. |
| Web, falhas repetidas na conta `web-conta-a` | Alerta de falhas concentradas em uma conta. |
| Web, falha isolada seguida de sucesso para `web-conta-b` | Fora dos critérios de alerta. |
| SMB, quatro falhas na origem `192.0.2.40` distribuídas por mais de cinco minutos | Fora dos critérios de alerta. |

O arquivo [resultado.txt](resultado.txt) registra a saída do analisador com o conjunto incluído.

## Mitigação por serviço

- **SMB.** Restringir o tráfego aos clientes e servidores que precisam dele. Centralizar falhas de autenticação e, no Windows, usar o evento 4625 como ponto de partida, correlacionando-o com o contexto do servidor e do logon. Avaliar a política de bloqueio de contas considerando o impacto sobre usuários e serviços legítimos. [Tráfego SMB seguro](https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-secure-traffic) · [Evento 4625](https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4625) · [Política de bloqueio de contas](https://learn.microsoft.com/en-us/windows/security/threat-protection/security-policy-settings/account-lockout-policy)
- **Web.** Aplicar MFA no fluxo de autenticação, limitar falhas por conta e correlacionar a origem na monitoração. Usar respostas genéricas para falhas de login e registrar o resultado no aplicativo ou provedor de identidade. Um status HTTP 200 sozinho indica uma resposta bem-sucedida do servidor HTTP e não comprova uma autenticação válida. [Autenticação no OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) · [Semântica HTTP 200](https://www.rfc-editor.org/rfc/rfc9110.html#name-200-ok)
- **FTP.** Reduzir a exposição do serviço e planejar a migração para transferência protegida, como SFTP com autenticação por chave quando aplicável. Centralizar os registros de falhas e restringir o acesso às origens necessárias. [Considerações de segurança do FTP](https://www.rfc-editor.org/info/rfc2577/) · [Manual do SFTP](https://man.openbsd.org/sftp.1)

## Triagem e aprendizado

Antes de classificar um alerta como incidente, eu verificaria o tipo de conta, a origem observada, mudanças recentes de credenciais e a ocorrência de um login bem-sucedido fora do padrão habitual. Uma aplicação com uma senha antiga pode gerar falhas em sequência. Uma origem compartilhada pode agrupar falhas legítimas de várias pessoas. Uma regra baseada em um único endereço também pode deixar passar eventos distribuídos entre várias origens.

A revisão de logs continua necessária mesmo com MFA e ferramentas modernas de análise. O MFA ajuda nos fluxos em que é exigido. A cobertura precisa ser verificada por serviço, especialmente quando há integrações legadas. A principal conclusão do exercício foi identificar o que cada regra consegue observar e quais evidências ainda seriam necessárias para investigar o alerta. [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)
