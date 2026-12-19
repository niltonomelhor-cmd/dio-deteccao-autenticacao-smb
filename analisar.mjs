import { readFileSync } from 'node:fs';

const janelaMs = 5 * 60 * 1000;
const falhasPorConta = 5;
const contasPorOrigem = 4;

function carregarEventos(caminho) {
  const linhas = readFileSync(caminho, 'utf8').split(/\r?\n/);
  return linhas.flatMap((linha, indice) => {
    if (linha.trim() === '') return [];

    let evento;
    try {
      evento = JSON.parse(linha);
    } catch {
      throw new Error(`Linha ${indice + 1} contém JSON inválido.`);
    }

    const campos = ['horario', 'servico', 'origem', 'conta', 'resultado'];
    const instante = Date.parse(evento?.horario);
    const horarioNormalizado = Number.isFinite(instante)
      ? new Date(instante).toISOString()
      : '';
    if (
      !campos.every(campo => typeof evento?.[campo] === 'string' && evento[campo].trim()) ||
      !horarioNormalizado ||
      ![horarioNormalizado, horarioNormalizado.replace('.000Z', 'Z')].includes(evento.horario) ||
      !['falha', 'sucesso'].includes(evento.resultado)
    ) {
      throw new Error(`Linha ${indice + 1} contém campos ausentes ou inválidos.`);
    }

    return [{ ...evento, instante }];
  }).sort((a, b) => a.instante - b.instante);
}

function agrupar(eventos, campo) {
  const grupos = new Map();
  for (const evento of eventos) {
    const chave = JSON.stringify([evento.servico, evento[campo]]);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(evento);
  }
  return grupos.values();
}

function primeiraJanela(eventos, atingiuLimiar) {
  let inicio = 0;
  const porConta = new Map();

  for (let fim = 0; fim < eventos.length; fim += 1) {
    const atual = eventos[fim];
    porConta.set(atual.conta, (porConta.get(atual.conta) ?? 0) + 1);

    while (atual.instante - eventos[inicio].instante > janelaMs) {
      const contaAntiga = eventos[inicio].conta;
      const restantes = porConta.get(contaAntiga) - 1;
      if (restantes === 0) porConta.delete(contaAntiga);
      else porConta.set(contaAntiga, restantes);
      inicio += 1;
    }

    const total = fim - inicio + 1;
    if (atingiuLimiar(total, porConta.size)) {
      return { inicio: eventos[inicio].horario, fim: atual.horario, total, contas: porConta.size };
    }
  }
  return null;
}

function relatar(eventos) {
  const falhas = eventos.filter(evento => evento.resultado === 'falha');
  const alertas = [];

  for (const grupo of agrupar(falhas, 'conta')) {
    const janela = primeiraJanela(grupo, total => total >= falhasPorConta);
    if (!janela) continue;
    const { servico, conta } = grupo[0];
    alertas.push(`${servico} | conta ${conta} | ${janela.total} falhas | ${janela.inicio} a ${janela.fim}`);
  }

  for (const grupo of agrupar(falhas, 'origem')) {
    const janela = primeiraJanela(grupo, (_, contas) => contas >= contasPorOrigem);
    if (!janela) continue;
    const { servico, origem } = grupo[0];
    alertas.push(`${servico} | origem ${origem} | ${janela.contas} contas, ${janela.total} falhas | ${janela.inicio} a ${janela.fim}`);
  }

  console.log(`Eventos: ${eventos.length} | falhas: ${falhas.length} | alertas: ${alertas.length}`);
  for (const alerta of alertas) console.log(alerta);
}

try {
  relatar(carregarEventos(process.argv[2] ?? 'eventos.jsonl'));
} catch (erro) {
  console.error(`Erro ao analisar eventos: ${erro.message}`);
  process.exitCode = 1;
}
