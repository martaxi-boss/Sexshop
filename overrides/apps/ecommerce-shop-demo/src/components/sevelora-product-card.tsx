import Link from "next/link";
import Image from "next/image";
import type {Product} from "@/lib/sevelora-products";
import {euro} from "@/lib/sevelora-products";

export function ProductCard({product:p,priority=false,eager=false}:{product:Product;priority?:boolean;eager?:boolean}){
 const loading=priority||eager?"eager":"lazy";
 const optimize=/^https:\/\/www\.vivelavita\.com\/data\/productos\//i.test(p.image);
 return <article className="real-product-card">
   <Link href={"/produto/"+p.id} className="real-product-image" aria-label={"Ver ficha de "+p.name}>
     {optimize?<Image src={p.image} alt={p.name} loading={loading} fetchPriority={priority?"high":"auto"} decoding="async" width={400} height={400} sizes="(max-width: 700px) 45vw, (max-width: 950px) 40vw, 320px"/>:<img src={p.image} alt={p.name} loading={loading} fetchPriority={priority?"high":"auto"} decoding="async" width="400" height="400"/>}
   </Link>
   <div className="real-product-copy">
     <h3><Link href={"/produto/"+p.id}>{p.name}</Link></h3>
     <p className="product-price">{p.price!==null?euro(p.price):"Consultar preço na loja"}</p>
     {!p.inStock&&<p className="product-stock">Indisponível no parceiro</p>}
     <div className="product-card-actions">{p.inStock?
       <a className="button button-dark" href={p.affiliateUrl} rel="sponsored nofollow noopener" aria-label={"Ver "+p.name+" na loja parceira, no mesmo separador"}>Ver na loja ↗</a>:
       <Link className="product-detail-link" href={"/produto/"+p.id}>Ver ficha ↗</Link>}
     </div>
   </div>
 </article>;
}
