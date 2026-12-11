import Image,{getImageProps} from "next/image";
import type {Product} from "@/lib/sevelora-products";
import {euro} from "@/lib/sevelora-products";

export function ProductCard({product:p,priority=false,eager=false,staticImage=false}:{product:Product;priority?:boolean;eager?:boolean;staticImage?:boolean}){
 const loading: "eager" | "lazy" = priority||eager?"eager":"lazy";
 const optimize=/^https:\/\/www\.vivelavita\.com\/data\/productos\//i.test(p.image);
 const imageProps={src:p.image,alt:p.name,loading,fetchPriority:priority?"high" as const:"auto" as const,decoding:"async" as const,width:400,height:400,sizes:"(max-width: 700px) 45vw, (max-width: 950px) 40vw, 320px"};
 return <article className="real-product-card">
   <a href={"/produto/"+p.id} className="real-product-image" aria-label={"Ver ficha de "+p.name}>
     {optimize?(staticImage?<img {...getImageProps(imageProps).props}/>:<Image {...imageProps}/>):<img src={p.image} alt={p.name} loading={loading} fetchPriority={priority?"high":"auto"} decoding="async" width="400" height="400"/>}
   </a>
   <div className="real-product-copy">
     <h3><a href={"/produto/"+p.id}>{p.name}</a></h3>
     <p className="product-price">{p.price!==null?euro(p.price):"Consultar preço na loja"}</p>
     {!p.inStock&&<p className="product-stock">Indisponível no parceiro</p>}
     <div className="product-card-actions">{p.inStock?
       <a className="button button-dark" href={p.affiliateUrl} rel="sponsored nofollow noopener" aria-label={"Ver "+p.name+" na loja parceira, no mesmo separador"}>Ver na loja ↗</a>:
       <a className="product-detail-link" href={"/produto/"+p.id}>Ver ficha ↗</a>}
     </div>
   </div>
 </article>;
}
