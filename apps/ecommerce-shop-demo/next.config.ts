import type { NextConfig } from "next";
const config: NextConfig={
  output:"standalone",
  poweredByHeader:false,
  reactStrictMode:true,
  typedRoutes:false,
  images:{formats:["image/webp"],remotePatterns:[{protocol:"https",hostname:"www.vivelavita.com",port:"",pathname:"/data/productos/**"}],minimumCacheTTL:3600,maximumRedirects:0,dangerouslyAllowLocalIP:false},
  async redirects(){
    return [{source:"/categoria/bdsm",destination:"/pt/catalogo",permanent:true},{source:"/categoria/jogos-acessorios",destination:"/pt/categoria/casais",permanent:true}];
  },
  async headers(){
    return [{source:"/:path*",headers:[
      {key:"X-Content-Type-Options",value:"nosniff"},
      ...(process.env.NEXT_PUBLIC_LAUNCH==="true"?[{key:"Strict-Transport-Security",value:"max-age=31536000"}]:[]),
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Permissions-Policy",value:"camera=(),microphone=(),geolocation=(),payment=()"}
    ]}];
  }
};
export default config;
