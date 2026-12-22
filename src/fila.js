/** Poucas leituras ao mesmo tempo, na ordem de chegada. */
export function createFila(simultaneas = 4) {
  const espera = []; const ativas = new Set(); let avisos = [];
  const andar = () => {
    while (ativas.size < simultaneas && espera.length) {
      const tarefa = espera.shift()().finally(() => { ativas.delete(tarefa); andar(); });
      ativas.add(tarefa);
    }
    if (!ativas.size) { avisos.forEach((ok) => ok()); avisos = []; }
  };
  return {
    por(fn) { espera.push(fn); andar(); },
    tamanho: () => espera.length,
    vazia: () => (ativas.size ? new Promise((ok) => { avisos.push(ok); }) : Promise.resolve()),
  };
}
