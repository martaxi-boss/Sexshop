import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
let count=0;
async function walk(dir){
  for(const e of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,e.name);
    if(e.isDirectory())await walk(path);
    else if(e.isFile()){
      assert.deepEqual(await readFile(path),await readFile(path.replace(/^overrides\//,'')),'Source/build mirror mismatch: '+path);
      count++;
    }else throw Error('Unexpected overlay entry: '+path);
  }
}
await walk('overrides/apps/ecommerce-shop-demo');
assert.ok(count>0);
console.log('SOURCE_MIRROR=PASS files='+count);
