// Sevelora consumer policy, Core-sites pinned to c0c60bd0c2c885d78dc5ced8523551331b8c1723.
export const contentPolicy={mode:"translated_overlay",source_language:"pt-PT",target_languages:["es","en","fr","de"],fields:{name:500,description:12000},max_items:300};
export const contentSite="sevelora";
export const contentEngine="google-languageapp:pt-v1:guard-v1:core-c0c60bd0";
export const approvedMode="google-languageapp-approved-v1";
export const projectContent=p=>({id:p.id,text:{name:p.name,description:p.description},protected:[p.brand]});
