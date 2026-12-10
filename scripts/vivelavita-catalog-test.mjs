import assert from 'node:assert/strict';
import selection from './vivelavita-selection.json' with {type:'json'};
import {normalizeVivelavita} from './sync-vivelavita.mjs';

const rows=selection.map(({id,source_category})=>({
  id,item_group_id:'',gtin:'1234567890123',title:'Artigo de teste',description:'Descrição de teste',
  brand:'Fornecedor',product_type:source_category,price:'25.00',sale_price:'20.00',currency:'EUR',
  availability:'in stock',link:'https://www.vivelavita.com/pt/artigo?af=WBOCBOLI&utm_campaign=feed',
  image_link:'https://www.vivelavita.com/data/productos/artigo.jpg'
}));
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
console.log('VIVELAVITA_CATALOG_TEST=PASS');
