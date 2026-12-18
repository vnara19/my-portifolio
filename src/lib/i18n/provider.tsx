"use client";
import { createContext, useContext, useMemo, useEffect, type ReactNode } from "react";
import { translate, createTranslator } from "./messages";
import { intlLocale, type AppLocale } from "./locale";
const LocaleContext=createContext<AppLocale>("en");
export function LanguageProvider({locale,children}:{locale:AppLocale;children:ReactNode}){
 useEffect(()=>{
  document.documentElement.lang=intlLocale(locale);
  const owned=new Set<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>();
  const invalid=(event:Event)=>{const field=event.target;if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement))return;
   if(field.validity.customError&&!owned.has(field))return;
   const message=field.validity.valueMissing?"Complete this field.":field.validity.typeMismatch&&field instanceof HTMLInputElement&&field.type==="email"?"Enter a valid email address.":"Review the value in this field.";
   field.setCustomValidity(translate(locale,message));owned.add(field);
  };
  const clear=(event:Event)=>{const field=event.target;if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement)if(owned.delete(field))field.setCustomValidity("");};
  document.addEventListener("invalid",invalid,true);document.addEventListener("input",clear,true);
  return()=>{document.removeEventListener("invalid",invalid,true);document.removeEventListener("input",clear,true);for(const field of owned)field.setCustomValidity("");};
 },[locale]);
 return <LocaleContext value={locale}>{children}</LocaleContext>;
}
export function useAppLocale(){return useContext(LocaleContext);}
export function useIntlLocale(){return intlLocale(useAppLocale());}
export function useT(){const locale=useAppLocale();return useMemo(()=>createTranslator(locale),[locale]);}
export function T({children}:{children:string}){return useT()(children);}
