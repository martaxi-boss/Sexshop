import { guides } from "./sevelora-data";

type Advice = { title:string; summary:string; tip:string; guide:typeof guides[number] };
const [first,materials,privacy] = guides;
export const buying:Record<string,Advice> = {
 estimuladores:{
  title:"Vibradores, sugadores e dildos",
  summary:"Compara vibradores, sugadores e dildos por formato, dimensões e alimentação. Vê os preços e confirma a entrega em Portugal na loja parceira.",
  tip:"Distingue o comprimento total do comprimento útil. Se comparares modelos recarregáveis, confirma também se incluem o cabo e se a autonomia é indicada para a mesma intensidade.",guide:first
 },
 anal:{
  title:"Plugs e brinquedos anais",
  summary:"Explora os tipos de brinquedos anais e compara formato, medidas e materiais. Consulta as indicações do fabricante para cada modelo.",
  tip:"Ao comparar plugs, procura o diâmetro máximo e as dimensões da base. A fotografia pode mostrar dois modelos à mesma escala no ecrã mesmo que tenham tamanhos diferentes.",guide:materials
 },
 masturbadores:{
  title:"Masturbadores para homem",
  summary:"Compara masturbadores manuais e automáticos pelo formato, tipo de alimentação e cuidados de limpeza. Consulta os preços antes de escolher.",
  tip:"Para comparar um modelo manual com um automático, vê que peças podem ser retiradas para limpeza e como se faz a recarga. Verifica se as medidas descritas são da caixa ou do artigo.",guide:first
 },
 aneis:{
  title:"Anéis penianos ajustáveis e vibratórios",
  summary:"Compara anéis penianos por tipo de ajuste, dimensões e funções. Confirma o diâmetro indicado pelo fabricante e os acessórios incluídos.",
  tip:"Identifica se a medida indicada corresponde ao diâmetro interior ou ao exterior. Nos modelos com vibração, verifica se o módulo é amovível e como é alimentado.",guide:materials
 },
 casais:{
  title:"Brinquedos para casais",
  summary:"Explora brinquedos para casais e compara formatos, comandos e acessórios. Verifica o que vem em cada conjunto e os portes para Portugal.",
  tip:"Se o controlo à distância for importante, distingue o comando físico do controlo por aplicação. Confirma a compatibilidade com o telemóvel e se é necessário criar uma conta.",guide:first
 },
 "bem-estar":{
  title:"Lubrificantes e cuidados íntimos",
  summary:"Compara lubrificantes e produtos de higiene íntima por composição, quantidade e finalidade. Vê como comparar o custo por 100 ml.",
  tip:"Para comparar frascos com volumes diferentes, divide o preço pelo número de mililitros e multiplica por 100. Compara apenas artigos com a mesma finalidade e verifica a compatibilidade nas instruções.",guide:materials
 },
 massagem:{
  title:"Óleos e velas de massagem",
  summary:"Compara formatos, aromas e quantidades de óleos e velas de massagem. Confirma a utilização indicada para cada produto.",
  tip:"Distingue uma vela de ambiente de uma vela de massagem pela utilização descrita no rótulo. Compara as quantidades na mesma unidade e verifica a lista de ingredientes.",guide:materials
 },
 feromonas:{
  title:"Perfumes, fragrâncias e feromonas",
  summary:"Explora perfumes e fragrâncias por formato, aroma e volume. Distingue produtos de uso pessoal de fragrâncias para o ambiente.",
  tip:"Procura as notas aromáticas e o volume de cada embalagem. A expressão «com feromonas» não identifica o aroma nem garante um efeito sobre outras pessoas.",guide:first
 },
 lingerie:{
  title:"Lingerie sexy e conjuntos íntimos",
  summary:"Compara conjuntos de lingerie por tamanho, corte e peças incluídas. Confirma a tabela da marca e as condições de devolução para Portugal.",
  tip:"Compara as medidas de peito, cintura e anca com a tabela da marca. Antes de escolher um conjunto, confirma quais das peças da fotografia estão incluídas e como funciona a troca de tamanho.",guide:privacy
 }
};
