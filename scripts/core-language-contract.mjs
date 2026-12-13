import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolveLanguage,localizedPath} from "../apps/ecommerce-shop-demo/src/lib/core-language-policy.mjs";
const path="apps/ecommerce-shop-demo/src/lib/core-language-policy.mjs";
const bytes=await readFile(path);
const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
assert.equal(blob,"5db2eef6dcf4bc0c5f2f4d826cccbf86a6943211","Core-sites adapter must be exact immutable revision d4c86fda565360ae6592b4b7f4fb5716b4700d4f");
const config=await readFile("apps/ecommerce-shop-demo/src/lib/sevelora-language-policy.ts","utf8");
const policy=JSON.parse(config.slice(config.indexOf("={")+1,config.lastIndexOf(";")));
for(const [country,language] of [["PT","pt-PT"],["ES","es"],["FR","fr"],["DE","de"],["GB","en"],["BR","en"],[null,"en"]]){
 for(const route of ["/","/catalogo","/produto/123","/categoria/teste"]){
  const result=resolveLanguage(policy,route,country);
  assert.equal(result.language,language);
  assert.equal(result.cache_control,"private, no-store");
 }
}
assert.equal(resolveLanguage(policy,"/es/produto/123","PT").language,"es");
assert.equal(resolveLanguage(policy,"/categoria/vitalidade-sexual","DE").source,"unmanaged");
assert.equal(resolveLanguage(policy,"/api/catalogo","ES").source,"unmanaged");
assert.equal(localizedPath(policy,"/fr/","/"),"/fr/inicio");
assert.equal(localizedPath(policy,"/es/","/produto/123"),"/es/produto/123");
console.log("CORE_LANGUAGE_ADOPTION=PASS sha=d4c86fda565360ae6592b4b7f4fb5716b4700d4f");
