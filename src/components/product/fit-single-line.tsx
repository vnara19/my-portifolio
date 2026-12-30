"use client";
import {useLayoutEffect,useRef,type ReactNode} from 'react';
/** Keep one line at the largest requested size that fits its actual container. */
export function FitSingleLine({children,maxSize=14,mobileOnly=true,className='',gap=0}:{children:ReactNode;maxSize?:number;mobileOnly?:boolean;className?:string;gap?:number}){
 const box=useRef<HTMLSpanElement>(null),line=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
  const container=box.current,text=line.current;if(!container||!text)return;
  const media=window.matchMedia('(max-width: 639px)');
  const fit=()=>{
   if(mobileOnly&&!media.matches){text.style.removeProperty('font-size');return;}
   let size=maxSize;text.style.fontSize=`${size}px`;
   const available=container.getBoundingClientRect().width;
   if(!available)return;
   for(let pass=0;pass<3;pass++){
    const width=text.getBoundingClientRect().width;if(width<=available)break;
    size*=available/width*0.99;text.style.fontSize=`${size}px`;
   }
  };
  fit();const observer=new ResizeObserver(fit);observer.observe(container);media.addEventListener('change',fit);document.fonts?.addEventListener('loadingdone',fit);
  return()=>{observer.disconnect();media.removeEventListener('change',fit);document.fonts?.removeEventListener('loadingdone',fit);};
 },[children,maxSize,mobileOnly]);
 return <span ref={box} data-fit-line className={`block min-w-0 max-w-full ${className}`}><span ref={line} className="inline-flex w-max flex-nowrap items-baseline whitespace-nowrap" style={{columnGap:`${gap}em`}}>{children}</span></span>;
}
