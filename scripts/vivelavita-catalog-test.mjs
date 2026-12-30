import assert from 'node:assert/strict';
import {normalizeVivelavita} from './sync-vivelavita.mjs';
import {fixtureRows} from './vivelavita-fixture.mjs';
import {parseCsv} from './parse-csv.mjs';

import {productOnHold,slots} from './vivelavita-selection-policy.mjs';
import {catalogHealth} from './check-vivelavita-health.mjs';

const rows=fixtureRows();
const catalog=normalizeVivelavita(rows);
assert.equal(catalog.products.length,300);
const moved=new Map([['9023910','casais'],['9011926','casais'],['9011864','casais'],['9005445','casais'],['9030548','aneis'],['9009062','casais'],['10992','casais'],['9011385','casais'],['9026122','aneis']]);
for(const [id,category] of moved)assert.deepEqual(catalog.products.find(p=>p.id===id)?.categories,[category]);
assert.ok(catalog.products.every(p=>!p.categories.includes('jogos-acessorios')));
assert.equal(catalog.products.find(p=>p.id==='9009062')?.subcategories[0],'jogos-casais');
assert.equal(catalog.products.find(p=>p.id==='9023910')?.subcategories[0],'conjuntos-casais');
assert.throws(()=>normalizeVivelavita([{...rows[0],link:'https://other.example/pt/artigo?af=WBOCBOLI&utm_campaign=feed'},...rows.slice(1)]),/invalid_supplier_url/);
assert.throws(()=>normalizeVivelavita([{...rows[0],link:'https://www.vivelavita.com/pt/artigo?utm_campaign=feed'},...rows.slice(1)]),/invalid_affiliate_product/);
assert.throws(()=>normalizeVivelavita([{...rows[0],sale_price:'30.00'},...rows.slice(1)]),/invalid_sale/);
assert.equal(new Set(catalog.products.map(p=>p.id)).size,300);
assert.equal(new Set(catalog.products.map(p=>p.categories[0])).size,9);
assert.ok(catalog.products.every(p=>p.categories.length===1&&p.currency==='EUR'&&p.price===20));
const reduced=rows.map((r,i)=>i<50?{...r,availability:'out of stock'}:r);
assert.equal(normalizeVivelavita(reduced).products.length,250);
assert.throws(()=>normalizeVivelavita(rows.map((r,i)=>i<101?{...r,availability:'out of stock'}:r)),/selection_unavailable/);
assert.deepEqual(parseCsv('id,title\r\n1,"A, B"\r\n2,"C ""D"""\r\n'),[{id:'1',title:'A, B'},{id:'2',title:'C "D"'}]);
assert.throws(()=>parseCsv('id,title\n1,"bad'),/unterminated_csv/);
assert.equal(catalogHealth(catalog).products,300);
assert.equal(catalogHealth(normalizeVivelavita(reduced)).products,250);
assert.throws(()=>catalogHealth(catalog,Date.parse(catalog.updatedAt)+37*3600000),/catalog_freshness/);
// Three real catalogue gaps simulated with additional, synthetic feed rows.
const before=fixtureRows();
const missing=before.slice(0,3);
const synthetic=(source,id)=>({...source,id,title:'Synthetic '+id,description:'Synthetic description '+id});
const extras=missing.map((source,i)=>synthetic(source,String(99999001+i)));
const daily=[...before.slice(3),...extras];
const replaced=normalizeVivelavita(daily,new Date(),catalog);
assert.equal(replaced.products.length,300);
assert.equal(replaced.replacementCount,catalog.replacementCount+3);
assert.equal(replaced.missingSlots,0);
assert.deepEqual(replaced.missingByCategory,{});
for(const p of extras){
  const item=replaced.products.find(x=>x.id===p.id);
  assert.ok(item);
  assert.equal(item.sourceCategory,p.product_type);
  assert.equal(item.categories[0],catalog.products.find(x=>x.id===item.selectionSlot).categories[0]);
}
assert.ok(missing.every(p=>!replaced.products.some(x=>x.id===p.id)));
assert.deepEqual(catalogHealth(replaced).categories,9);
const nextDay=normalizeVivelavita([...before,...extras].map(r=>({...r,sale_price:'19.00'})),new Date(),replaced);
assert.equal(nextDay.products.length,300);
assert.deepEqual(new Set(nextDay.products.map(p=>p.id)),new Set(replaced.products.map(p=>p.id)));
assert.ok(nextDay.products.every(p=>p.price===19));
const noExtra=normalizeVivelavita([...before.slice(3),...extras.map(r=>({...r,product_type:'Unmapped supplier category'}))],new Date(),catalog);
assert.equal(noExtra.products.length,297);
assert.equal(noExtra.missingSlots,3);
assert.equal(Object.values(noExtra.missingByCategory).reduce((a,b)=>a+b,0),3);
const ambiguousPath='Casais > Para dar prazer > Kit de brinquedos';
assert.equal(normalizeVivelavita([...before.slice(3),...extras.map(r=>({...r,product_type:ambiguousPath}))],new Date(),catalog).products.length,297);
const damaged={...replaced,products:replaced.products.map(p=>p.id===extras[0].id?{...p,sourceCategory:'Unknown'}:p)};
assert.throws(()=>catalogHealth(damaged),/catalog_product/);
const duplicateSlot={...replaced,products:replaced.products.map(p=>p.id===extras[0].id?{...p,selectionSlot:replaced.products[0].selectionSlot}:p)};
assert.throws(()=>catalogHealth(duplicateSlot),/catalog_product/);
const fallbackRows=[...before.slice(1),synthetic(before[1],'99999100')];
const fallback=normalizeVivelavita(fallbackRows,new Date(),catalog);
assert.equal(fallback.products.length,300);
assert.equal(fallback.products.find(p=>p.id==='99999100').categories[0],catalog.products[0].categories[0]);
// An out-of-stock replacement can never survive the next daily refresh.
const third=normalizeVivelavita([...before,...extras.map((p,i)=>i===0?{...p,availability:'out of stock'}:p)],new Date(),replaced);
assert.equal(third.products.length,300);
assert.ok(!third.products.some(p=>p.id===extras[0].id));
assert.equal(third.replacementCount,catalog.replacementCount+2);
// Production's pre-migration JSON had no selectionSlot or sourceCategory.
const legacy={...catalog,products:catalog.products.filter(p=>p.id===p.selectionSlot).map(({selectionSlot,sourceCategory,...p})=>p)};
const migrated=normalizeVivelavita(before,new Date(),legacy);
assert.deepEqual(new Set(migrated.products.map(p=>p.id)),new Set(catalog.products.map(p=>p.id)));
assert.equal(catalogHealth(migrated).missingSlots,0);
assert.deepEqual(catalogHealth(noExtra).missingByCategory,noExtra.missingByCategory);
assert.throws(()=>catalogHealth({...replaced,missingSlots:3}),/catalog_missing_count/);
// Both known holds and newly declared online restrictions must be excluded.
const heldSlots=[...slots.values()].filter(s=>productOnHold(s.id,''));
assert.equal(heldSlots.length,9);
assert.ok(catalog.products.every(p=>!productOnHold(p.id,p.description)));
assert.equal(catalog.replacementCount,9);
const attemptedReturn=heldSlots.map(s=>({...synthetic(before[0],s.id),product_type:s.source_category}));
const noReturn=normalizeVivelavita([...before,...attemptedReturn],new Date(),catalog);
assert.equal(noReturn.products.length,300);
assert.ok(heldSlots.every(s=>!noReturn.products.some(p=>p.id===s.id)));
const warning='A venda deste produto é proibida em qualquer canal de comércio eletrônico.';
const alternateWarning='Este produto está proibido de ser vendido em qualquer canal de comércio eletrônico.';
assert.ok(productOnHold('99999901',warning));
assert.ok(productOnHold('99999901',alternateWarning));
assert.ok(productOnHold('99999901','Venta prohibida en cualquier canal de comercio electrónico.'));
assert.ok(!productOnHold('99999901','Disponível em lojas físicas e comércio eletrónico.'));
const newHoldRows=[...before.map((r,i)=>i===0?{...r,description:warning}:r),synthetic(before[0],'99999901')];
const newHold=normalizeVivelavita(newHoldRows,new Date(),catalog);
assert.equal(newHold.products.length,300);
assert.ok(!newHold.products.some(p=>p.id===before[0].id));
assert.ok(newHold.products.some(p=>p.id==='99999901'));
assert.throws(()=>catalogHealth({...catalog,products:catalog.products.map((p,i)=>i===0?{...p,description:warning}:p)}),/catalog_product_on_hold/);
// If a reviewed original returns while its category has a vacancy, its
// already selected replacement may move to that vacancy. No ID is evicted.
const samePath=before.filter(r=>slots.get(r.id)?.category==='casais'&&r.product_type.endsWith('Vibradores para casais'));
assert.ok(samePath.length>=2);
const [donor,vacant]=samePath;
const extra=synthetic(donor,'99999902');
const state=(off,addition=[])=>[...before.map(r=>off.includes(r.id)?{...r,availability:'out of stock'}:r),...addition];
const dayOne=normalizeVivelavita(state([donor.id],[extra]),new Date(),catalog);
assert.equal(dayOne.products.find(p=>p.id===extra.id).selectionSlot,donor.id);
const dayTwo=normalizeVivelavita(state([vacant.id],[extra]),new Date(),dayOne);
assert.equal(catalogHealth(dayTwo).missingSlots,0);
assert.equal(dayTwo.products.find(p=>p.id===extra.id).selectionSlot,vacant.id);
assert.equal(dayTwo.products.find(p=>p.id===donor.id).selectionSlot,donor.id);
assert.deepEqual(new Set(dayTwo.products.map(p=>p.id)),new Set(dayOne.products.map(p=>p.id===vacant.id?donor.id:p.id)));
const stillAbsent=normalizeVivelavita(state([donor.id,vacant.id],[extra]),new Date(),dayOne);
assert.equal(catalogHealth(stillAbsent).missingByCategory.casais,1);
const blockedReturn=normalizeVivelavita(state([vacant.id],[extra]).map(r=>r.id===donor.id?{...r,description:warning}:r),new Date(),dayOne);
assert.equal(catalogHealth(blockedReturn).missingByCategory.casais,1);
const other=before.find(r=>slots.get(r.id)?.category==='aneis');
const cannotMove=normalizeVivelavita(state([other.id],[extra]),new Date(),dayOne);
assert.equal(catalogHealth(cannotMove).missingByCategory.aneis,1);
assert.equal(cannotMove.products.find(p=>p.id===extra.id).selectionSlot,donor.id);
const full=normalizeVivelavita(state([],[extra]),new Date(),dayOne);
assert.deepEqual(full.products.map(p=>[p.id,p.selectionSlot]),dayOne.products.map(p=>[p.id,p.selectionSlot]));
// The production observer emits only aggregate counts, never product data;
 // metrics reuse the same normalized feed and do not enter the public catalogue.
const receipt=(feed,prior)=>{
  let seen;
  const snapshot=normalizeVivelavita(feed,new Date(),prior,r=>{seen=r;});
  assert.ok(seen);
  assert.ok(!('allocation' in snapshot)&&!('eligibleShortfallByCategory' in snapshot));
  return seen;
};
const clear={filledByReturningOriginal:0,eligibleShortfallByCategory:{},unfilledDespiteSupplyByCategory:{},vacantOriginalsByCategory:{}};
assert.deepEqual(receipt(state([],[extra]),dayOne),clear);
assert.deepEqual(receipt(state([vacant.id],[extra]),dayOne),{...clear,filledByReturningOriginal:1});
assert.deepEqual(receipt(state([donor.id,vacant.id],[extra]),dayOne),{...clear,eligibleShortfallByCategory:{casais:1},vacantOriginalsByCategory:{casais:{outOfStock:1}}});
assert.deepEqual(receipt(state([other.id],[extra]),dayOne),{...clear,eligibleShortfallByCategory:{aneis:1},vacantOriginalsByCategory:{aneis:{outOfStock:1}}});
const absent=state([donor.id],[extra]).filter(r=>r.id!==vacant.id);
const onHold=state([donor.id],[extra]).map(r=>r.id===vacant.id?{...r,description:warning}:r);
for(const [feed,reason] of [[absent,'notInThisFeed'],[onHold,'onHold']]){
  const r=receipt(feed,dayOne);
  assert.deepEqual(r,{...clear,eligibleShortfallByCategory:{casais:1},vacantOriginalsByCategory:{casais:{[reason]:1}}});
  assert.ok(!JSON.stringify(r).includes(vacant.id));
}
let hidden;
const noLeak=normalizeVivelavita(onHold,new Date(),dayOne,r=>{hidden=r;});
assert.ok(hidden&&!('vacantOriginalsByCategory' in noLeak));
assert.deepEqual(noLeak.products.map(p=>p.id),normalizeVivelavita(onHold,new Date(),dayOne).products.map(p=>p.id));
console.log('VIVELAVITA_PRIVATE_ALLOCATION_RECEIPT=PASS');
console.log('VIVELAVITA_RETURNED_ORIGINAL_VACANCY=PASS');
console.log('VIVELAVITA_ELIGIBILITY_HOLDS=PASS');
const schedule=(await import('node:fs/promises')).readFile;
const timer=await schedule(new URL('../infra/sexshop-vivelavita-sync.timer',import.meta.url),'utf8');
assert.equal((timer.match(/^OnCalendar=/gm)||[]).length,1);
assert.ok(timer.includes('OnCalendar=*-*-* 00:00:00 Europe/Lisbon'));
assert.ok(timer.includes('Persistent=true'));
console.log('VIVELAVITA_DAILY_REPLACEMENT=PASS');
console.log('VIVELAVITA_CATALOG_TEST=PASS');
// Reviewed matches may fill the last two couples slots, never an adjacent path.
{
  const path='Casais > Para aquecer o ambiente > Jogos Eróticos';
  const holes=new Set(catalog.products.filter(p=>p.categories[0]==='casais').slice(0,2).map(p=>p.id));
  const kept=rows.filter(r=>!holes.has(r.id));
  const games=[path,path+' > Jogos de Desafio e Teste'].map((product_type,i)=>({
    ...synthetic(rows[0],String(99888000+i)),product_type
  }));
  const excluded=[path+' > Jogos de sociedade > Jogos para beber',path+' > jogos de posições sexuais',path+' > Outros',path+' > Jogos de Desafio e Teste > Outros',ambiguousPath].map((product_type,i)=>({
    ...synthetic(rows[0],String(99888100+i)),product_type
  }));
  const gap=normalizeVivelavita([...kept,...excluded],new Date(),catalog);
  assert.deepEqual(gap.missingByCategory,{casais:2});
  const filled=normalizeVivelavita([...kept,...excluded,...games],new Date(),gap);
  assert.equal(catalogHealth(filled).products,300);
  assert.equal(filled.products.filter(p=>p.categories[0]==='casais').length,26);
  assert.deepEqual(filled.products.slice(0,298),gap.products);
  assert.ok(filled.products.slice(-2).every(p=>p.subcategories[0]==='jogos-casais'));
  assert.deepEqual(normalizeVivelavita([...rows,...games],new Date(),filled).products,filled.products);
  const unavailable=normalizeVivelavita([...kept,...excluded,{...games[0],availability:'out of stock'},{...games[1],description:'Proibida a venda online.'}],new Date(),filled);
  assert.deepEqual(unavailable.missingByCategory,{casais:2});
}
