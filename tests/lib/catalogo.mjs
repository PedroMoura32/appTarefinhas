/* Catálogo de tarefas dos testes, no mesmo formato do data/tarefas.json.
   As avulsas têm datas relativas a hoje, para os testes valerem em qualquer dia:
   - "Regar a plantinha" (Anna) vale de hoje a daqui 3 dias;
   - "Devolver o livro da biblioteca" (Laura) venceu ontem, então aparece atrasada. */

export function isoOffset(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function catalogoTeste() {
  return {
    tarefas: {
      filhaAnna: [
        { id: 'filhaAnna-dentes', icone: '🪥', titulo: 'Escovar os dentes', dias: 'todos' },
        { id: 'filhaAnna-cama', icone: '🛏️', titulo: 'Arrumar a cama', dias: 'todos' },
        { id: 'filhaAnna-brinquedos', icone: '🧸', titulo: 'Guardar os brinquedos', dias: 'todos' },
        { id: 'filhaAnna-roupa', icone: '👕', titulo: 'Vestir a roupa sozinha', dias: 'todos' },
        { id: 'filhaAnna-plantinha', icone: '🌱', titulo: 'Regar a plantinha', inicio: isoOffset(0), fim: isoOffset(3) },
      ],
      filhaLaura: [
        { id: 'filhaLaura-dentes', icone: '🪥', titulo: 'Escovar os dentes', dias: 'todos' },
        { id: 'filhaLaura-licao', icone: '📚', titulo: 'Fazer a lição de casa', dias: 'seg-sex' },
        { id: 'filhaLaura-leitura', icone: '📖', titulo: 'Ler 15 minutos', dias: 'todos' },
        { id: 'filhaLaura-mochila', icone: '🎒', titulo: 'Arrumar a mochila', dias: ['dom', 'seg', 'ter', 'qua', 'qui'] },
        { id: 'filhaLaura-ajudar-irma', icone: '🧸', titulo: 'Ajudar a irmãzinha a guardar os brinquedos', dias: 'todos' },
        { id: 'filhaLaura-livro-biblioteca', icone: '📕', titulo: 'Devolver o livro da biblioteca', inicio: isoOffset(-5), fim: isoOffset(-1) },
      ],
      filhaIsabela: [
        { id: 'filhaIsabela-dentes', icone: '🪥', titulo: 'Escovar os dentes', dias: 'todos' },
        { id: 'filhaIsabela-brinquedos', icone: '🧸', titulo: 'Guardar os brinquedos', dias: 'todos' },
      ],
    },
  };
}

export const catalogoTexto = (c = catalogoTeste()) => JSON.stringify(c, null, 2);
