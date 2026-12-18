import { PT_BR } from "./pt-BR";
import englishLabels from "./en-labels.json";
const englishTitles = new Map(Object.entries(englishLabels).map(([key, value]) => [key.toLocaleLowerCase("en"), value]));
import type { AppLocale } from "./locale";
const insensitive = new Map(Object.entries(PT_BR).map(([key,value]) => [key.toLocaleLowerCase("en"),value]));
export type MessageValues = Record<string, string | number | null | undefined>;
const patterns = Object.entries(PT_BR).filter(([key]) => /\{\d+\}/.test(key)).map(([key,value]) => {
  const keys: string[]=[];
  const escaped=key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/\\\{(\d+)\\\}/g,(_match,index)=>{keys.push(index);return "([\\s\\S]*?)";});
  return {prefix:key.split(/\{\d+\}/)[0],expression:new RegExp(`^${escaped}$`),keys,value,specificity:key.replace(/\{\d+\}/g, "").length};
}).filter(pattern=>pattern.specificity >= 12).sort((a,b)=>b.specificity-a.specificity);
/** Only declared UI copy is translated; callers must preserve free-form names and notes. */
export function translate(locale: AppLocale, message: string | null | undefined, values: MessageValues = {}): string {
  if (message == null) return "";
  let output=locale === "en" ? englishTitles.get(message.toLocaleLowerCase("en")) ?? message : message;
  if(locale === "pt-BR"){
    output=PT_BR[message] ?? insensitive.get(message.toLocaleLowerCase("en")) ?? message;
    if(output === message && !Object.hasOwn(PT_BR,message))for(const pattern of patterns){
      if(!message.startsWith(pattern.prefix))continue;
      const match=pattern.expression.exec(message);if(match){output=pattern.value;values={...values,...Object.fromEntries(pattern.keys.map((key,index)=>[key,match[index+1]]))};break;}
    }
  }
  return output.replace(/\{(\w+)\}/g,(token,key)=>values[key] == null ? token : String(values[key]));
}

/** Unknown provider errors receive a localized fallback, never an untranslated server diagnostic. */
export function createTranslator(locale: AppLocale) {
 const tr=(message:string | null | undefined,values?:MessageValues)=>translate(locale,message,values);
 return Object.assign(tr,{error:(message:string | null | undefined)=>{
  const result=translate(locale,message);
  return locale === "pt-BR" && message && result===message && !PT_BR[message] && !insensitive.has(message.toLocaleLowerCase("en")) ? translate(locale,"The operation could not be completed. Review the details and try again.") : result;
 }});
}
