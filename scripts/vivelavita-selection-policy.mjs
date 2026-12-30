// The reviewed list defines permanent places (category quotas), not immutable products.
import selection from './vivelavita-selection.json' with {type:'json'};

export const slots=new Map(selection.map(x=>[x.id,x]));
const paths=new Map();
export const idPattern=/^\d+(?:-\d+)?$/;
if(slots.size!==300||selection.length!==300||selection.some(x=>!idPattern.test(x.id)||!x.category||!x.source_category))throw Error('invalid_selection');
for(const s of selection){
  if(!paths.has(s.source_category))paths.set(s.source_category,new Set());
  paths.get(s.source_category).add(s.category);
}

// Keep these permanent category slots, but quarantine the identified products
// until documented supplier clearance or verified product/safety data is reviewed.
// A missing/truncated warning in a subsequent feed must not lift a known hold.
const heldProducts=new Set(["9030854","9030958","9031143","9036448","9036449","9022590","9024627","9025670","9025754","9011346","9008402","9023637"]);
export function productOnHold(id,description){
  if(heldProducts.has(id))return true;
  const text=String(description??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ');
  // Explicit online-sales prohibitions in the supplier feed; do not infer
  // a prohibition from a generic mention of physical stores or e-commerce.
  const ban=/\b(?:proibid[oa]s?|prohibid[oa]s?)\b[^.!?]{0,100}\b(?:comercio eletronico|comercio electronico|e[- ]?commerce|vendas? online|ventas? online)\b/;
  return ban.test(text);
}

// Two reviewed supplier branches within the existing couples games niche.
// Exact paths only. Neither siblings nor descendants inherit this mapping.
const coupleGamePaths=new Set([
  'Casais > Para aquecer o ambiente > Jogos Eróticos',
  'Casais > Para aquecer o ambiente > Jogos Eróticos > Jogos de Desafio e Teste'
]);
// Do not guess categories for new supplier paths or ambiguous source paths.
export function approvedCategory(path){
  const mapped=paths.get(path);
  if(!mapped&&coupleGamePaths.has(path))return 'casais';
  return mapped?.size===1?[...mapped][0]:undefined;
}
export function slotForProduct(p){
  if(!p||typeof p.id!=='string'||!idPattern.test(p.id)||p.categories?.length!==1)return undefined;
  const original=slots.get(p.id);
  if(original){
    if((p.selectionSlot!==undefined&&p.selectionSlot!==p.id)||
       (p.sourceCategory!==undefined&&p.sourceCategory!==original.source_category)||
       p.categories[0]!==original.category)return undefined;
    return original;
  }
  const slot=slots.get(p.selectionSlot);
  if(!slot||typeof p.sourceCategory!=='string'||approvedCategory(p.sourceCategory)!==slot.category||p.categories[0]!==slot.category)return undefined;
  return slot;
}
