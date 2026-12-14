type Profile={mode:string,source_language:string,target_languages:string[],fields:Record<string,number>,max_items:number};
type ProjectedRecord={id:string,text:{name:string,description:string},protected:string[]};
type TextView={text:{name:string,description:string},language:string};
export function profileHash(p:Profile):string;
export function sourceHash(p:Profile,r:ProjectedRecord):string;
export function localizeContent(p:Profile,site:string,engine:string,r:ProjectedRecord,language:string,overlay:unknown):TextView;
