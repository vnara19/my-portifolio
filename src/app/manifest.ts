import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest{
 return {id:'/',name:'My Portfolio',short_name:'Portfolio',description:'Personal investment tracking.',start_url:'/',scope:'/',display:'standalone',background_color:'#030605',theme_color:'#030605',icons:[
  {src:'/icons/portfolio-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
  {src:'/icons/portfolio-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
 ]};
}
