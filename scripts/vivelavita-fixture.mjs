import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import selection from './vivelavita-selection.json' with {type:'json'};
import {productOnHold} from './vivelavita-selection-policy.mjs';
import {normalizeVivelavita} from './sync-vivelavita.mjs';

export const fixtureRows=()=>selection.map(({id:slotId,source_category},index)=>{
  const id=productOnHold(slotId,'')?String(99997000+index):slotId;
  return ({
  id,item_group_id:'',gtin:'1234567890123',title:'Artigo de teste '+id,description:'Descrição sintética '+id,
  brand:'Fornecedor de teste',product_type:source_category,price:'25.00',sale_price:'20.00',currency:'EUR',
  availability:'in stock',link:'https://www.vivelavita.com/pt/fixture-'+id+'?af=WBOCBOLI&utm_campaign=feed',
  image_link:'https://www.vivelavita.com/data/productos/fixture.jpg'
  });
});
export function createFixture(){
  const c=normalizeVivelavita(fixtureRows());
  return {...c,stale:false,products:c.products.map(p=>({...p,image:'/icon.svg'}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2])throw Error('Missing fixture output path');
  await writeFile(process.argv[2],JSON.stringify(createFixture()),{mode:0o600});
}
