// Sevelora consumer policy, Core-sites pinned to c0c60bd0c2c885d78dc5ced8523551331b8c1723.
import {createHash} from 'node:crypto';
export const contentPolicy={mode:"translated_overlay",source_language:"pt-PT",target_languages:["es","en","fr","de"],fields:{name:500,description:12000},max_items:300};
export const contentSite="sevelora";
export const contentEngine="google-languageapp:pt-v1:guard-v1:core-c0c60bd0";
export const approvedMode="google-languageapp-approved-v1";
const comparison=/(?<!\S)([<>])(?=\s+\d+(?:[.,]\d+)?\s*(?:dB|cm|mm|mL|ml|kg|g|Hz|V|W)\b)/g;
export const projectText=text=>text.replace(comparison,(_,symbol)=>symbol==="<"?"inferior a":"superior a");
export const rawSourceHash=p=>createHash("sha256").update(JSON.stringify([p.name,p.description,p.brand]),"utf8").digest("hex");
export const projectContent=p=>({id:p.id,text:{name:projectText(p.name),description:projectText(p.description)},protected:[p.brand]});

/** A corrected source is accepted only for its exact supplier text and identity. */
export const editorialProduct=(original,row)=>{
 if(!row||typeof row!=="object"||!Object.hasOwn(row,"editorialSource"))return original;
 const value=row.editorialSource;
 if(!value||typeof value!=="object"||Object.keys(value).sort().join(",")!=="brand,description,id,name"
    ||value.id!==original.id||value.brand!==original.brand
    ||typeof value.name!=="string"||!value.name.trim()||value.name.length>500
    ||typeof value.description!=="string"||!value.description.trim()||value.description.length>12000
    ||/[\\x00-\\x1f\\x7f<>]/.test(value.name+value.description)
    ||row.rawSourceHash!==rawSourceHash(original)
    ||row.correctedSourceHash!==rawSourceHash(value))return original;
 return {...original,name:value.name,description:value.description};
};
