import Link from "next/link";
import {independentCategory as c} from "@/lib/sevelora-independent-category";
export function IndependentCategoryCard(){
 return <Link href={c.path} className="retail-photo-card" aria-label={c.name+" — "+c.status}>
   <div className="retail-photo-panel retail-photo-panel-rose"><img src={c.image} alt="" width="160" height="160" loading="lazy" decoding="async"/></div>
   <div className="retail-photo-details"><h3>{c.name}</h3><div className="retail-photo-meta"><span>{c.status}</span><span aria-hidden="true">↗</span></div></div>
 </Link>;
}
