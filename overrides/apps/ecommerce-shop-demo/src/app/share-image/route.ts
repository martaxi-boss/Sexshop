import {ImageResponse} from "next/og";
import {createElement as h} from "react";
export const dynamic="force-static";
export function GET(){
  return new ImageResponse(h("div",{style:{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",background:"#280a1c",color:"#fff0f6",fontFamily:"sans-serif"}},
    h("div",{style:{display:"flex",fontSize:92,fontWeight:700,letterSpacing:10}},"SEVELORA"),
    h("div",{style:{display:"flex",width:140,height:4,background:"#ffd0e3",marginTop:28,marginBottom:28}}),
    h("div",{style:{display:"flex",fontSize:30,color:"#ffd0e3",letterSpacing:3}},"PORTUGAL · +18")
  ),{width:1200,height:630});
}
