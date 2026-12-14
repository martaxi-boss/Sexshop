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
// Do not guess categories for new supplier paths or ambiguous source paths.
export function approvedCategory(path){
  const mapped=paths.get(path);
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
