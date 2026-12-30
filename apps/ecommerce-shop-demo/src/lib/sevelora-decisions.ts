import type { Category } from "./sevelora-data";

// Questions about a model are prompts to verify the specification, never inferred features.
export const decisions:Record<Category["slug"],{question:string;answer:string;related:Category["slug"]}>={
 estimuladores:{
  question:"Vale a pena pagar mais por um vibrador recarregável?",
  answer:"Se vais usá-lo em viagem, compara primeiro o cabo e a autonomia indicada para cada intensidade. Um modelo compacto com cabo exclusivo pode exigir uma segunda compra se perderes o carregador. Nos sugadores, confirma se a marca vende bocais de substituição.",
  related:"bem-estar"
 },
 anal:{
  question:"Como comparar dois plugs de tamanhos diferentes?",
  answer:"Começa pelo diâmetro máximo e pela largura da base, ambos na mesma unidade. Se uma ficha indicar apenas o comprimento, falta uma medida para comparar os formatos. Nos conjuntos, procura as dimensões de cada peça, sobretudo quando a fotografia mostra as peças em perspetiva.",
  related:"bem-estar"
 },
 masturbadores:{
  question:"Masturbador manual ou automático?",
  answer:"Num modelo manual, verifica o peso e a forma da pega. Num automático, procura os movimentos disponíveis, a autonomia e a forma de parar o motor. Em ambos, confirma se o interior sai para limpeza e se há peças de substituição para a referência exata.",
  related:"bem-estar"
 },
 aneis:{
  question:"Como comparar um anel ajustável com um de tamanho fixo?",
  answer:"Anota o diâmetro interior do modelo fixo e o intervalo indicado para o ajustável. Se houver um módulo vibratório, procura o tipo de alimentação e confirma se o módulo pode ser separado do anel para limpeza.",
  related:"casais"
 },
 casais:{
  question:"Comando ou aplicação para usar a dois?",
  answer:"Um comando físico pode servir quando as duas pessoas estão na mesma divisão. Para utilização à distância, verifica se o fabricante indica ligação pela Internet e quais os telemóveis compatíveis. Uma referência a Bluetooth, por si só, deixa essa dúvida em aberto.",
  related:"aneis"
 },
 "bem-estar":{
  question:"Como comparar o preço de dois lubrificantes?",
  answer:"Escolhe primeiro a finalidade e a base que procuras. Depois calcula o custo por 100 ml. Se uma embalagem usar gramas e outra mililitros, não trates os números como equivalentes. Verifica as instruções dos dois fabricantes antes de combinar produtos.",
  related:"massagem"
 },
 massagem:{
  question:"Óleo ou vela de massagem para oferecer?",
  answer:"Para oferecer um óleo, verifica o volume e se a embalagem tem doseador. Numa vela, procura a indicação expressa de uso em massagem e as instruções da marca. Para comparar aromas, distingue as notas descritas no rótulo do nome comercial da coleção.",
  related:"feromonas"
 },
 feromonas:{
  question:"Como escolher um perfume com feromonas online?",
  answer:"Escolhe a família olfativa e confirma se a fragrância se destina ao corpo ou ao ambiente. Compara o volume e o formato do aplicador. Um frasco de bolso pode ter um preço mais baixo e custar mais por mililitro do que a versão maior.",
  related:"massagem"
 },
 lingerie:{
  question:"Como escolher o tamanho de um conjunto de lingerie?",
  answer:"Se a parte de cima e a de baixo corresponderem a tamanhos diferentes, confirma se a loja permite escolher cada peça em separado. Num body, acrescenta o comprimento do tronco à comparação. Verifica o que a marca inclui na referência antes de contar as peças da fotografia.",
  related:"casais"
 }
};

const checks:Record<string,string>={
 vibradores:"Confirma se os modos podem ser percorridos nos dois sentidos e se existe bloqueio para transporte.",
 rabbits:"Compara a distância entre os dois braços e verifica se os controlos são independentes.",
 ovos:"Verifica onde fica o comando e se o preço inclui a alimentação do comando e do ovo.",
 sugadores:"Compara a abertura do bocal e o preço de um bocal de substituição para esta referência.",
 dildos:"Se procuras uma base de fixação, confirma o diâmetro da base e as superfícies indicadas pelo fabricante.",
 "brinquedos-anais":"Se a embalagem inclui várias peças, compara a dimensão de cada uma com a das alternativas individuais.",
 "vibradores-anais":"Identifica a posição dos botões e as dimensões da base antes de comparar os modos de vibração.",
 plugs:"Compara a largura do colo com o diâmetro máximo. As duas medidas descrevem partes diferentes da peça.",
 masturbadores:"Antes de pagar mais por um mecanismo, verifica se há mangas de substituição para o modelo exato e quanto custam.",
 aneis:"Compara as medidas interiores em repouso. A largura do módulo exterior pode aumentar a medida total.",
 "vibradores-casais":"Confirma se o controlo remoto vem na caixa ou se depende de uma aplicação e de uma conta.",
 "conjuntos-casais":"Confere a lista de peças e separa os acessórios incluídos daqueles que aparecem só na fotografia.",
 "jogos-casais":"Confirma o idioma das cartas e o número de participantes antes de comparar o tamanho dos baralhos.",
 lubrificantes:"Para comparar o custo de frascos de capacidades diferentes, divide o preço pelo volume em ml e multiplica por 100.",
 cosmetica:"Confirma a quantidade líquida e o prazo de utilização após abertura. Uma embalagem maior pode ficar por usar.",
 higiene:"Confirma a finalidade no rótulo e verifica se há instruções de enxaguamento ou diluição.",
 oleos:"Distingue a capacidade de cada frasco do volume total de um conjunto de óleos.",
 velas:"Procura o peso líquido da vela. O peso total da embalagem também pode incluir o recipiente.",
 perfumes:"Compara o volume e o tipo de aplicador. A descrição do aroma é mais útil para escolher do que uma promessa de atração.",
 lingerie:"Confirma quais as peças incluídas nesta referência e compara as medidas com a tabela da respetiva marca."
};
export function checkFor(types:string[],fallback:string){
 const key=types.find(t=>Object.hasOwn(checks,t));
 return (key&&checks[key])||fallback;
}
