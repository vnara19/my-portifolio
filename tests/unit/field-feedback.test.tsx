import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {LanguageProvider} from "@/lib/i18n/provider";
import {createTranslator} from "@/lib/i18n/messages";
import {FieldFeedbackProvider} from "@/modules/portfolio/ui/field-feedback";
import {Field,inputClass} from "@/modules/portfolio/ui/edit-dialogs";
import {Picker} from "@/components/ui/picker";
import {DatePicker} from "@/components/ui/date-picker";
import {bondEntryLabels} from "@/modules/portfolio/domain/bond-entry";
Object.assign(globalThis,{React});
const render=(locale:"en"|"pt-BR",key:string,label:string,valid:boolean,control:React.ReactNode=<input className={inputClass}/>)=>renderToStaticMarkup(<LanguageProvider locale={locale}><FieldFeedbackProvider fields={{[key]:{valid}}}><Field label={label}>{control}</Field></FieldFeedbackProvider></LanguageProvider>);
for(const locale of ["en","pt-BR"] as const)test(`${locale} required fields stay red until valid across asset forms`,()=>{
 const tr=createTranslator(locale);
 const keys=["Asset type","Ticker","Quantity","Purchase price","Sale price","Commission","Amount","Amount paid","Amount received","Fee","Trade date","Issuer","Quantity Purchased","Amount invested","Purchase date","Maturity date","Savings name","Starting amount","Starting amount type","Percentage of CDI",...Object.values(bondEntryLabels)];
 for(const key of keys)for(const unit of ["","USD","EUR","BRL","USD / EUR","%"]){
  const label=key==="Starting amount"&&unit ? tr("Starting amount ({0})",{0:unit}) : tr(unit?`${key} (${unit})`:key);
  const invalid=render(locale,key,label,false);
  assert.match(invalid,/data-field-state="required"/,`${key} / ${label}`);
  assert.match(invalid,/aria-invalid="true"/);
  assert.match(invalid,/border-destructive\/60/);
  const valid=render(locale,key,label,true);
  assert.match(valid,/data-field-state="complete"/);
  assert.doesNotMatch(valid,/border-destructive\/60/);
 }
});
test("translated dropdowns and dates receive invalid styling; optional notes remain neutral",()=>{
 const tr=createTranslator("pt-BR");
 for(const [key,control] of [["Asset type",<Picker key="picker" aria-label="Asset type" value={null} options={[]} onValueChange={()=>{}}/>],["Trade date",<DatePicker key="date" aria-label="Trade date" value="" onChange={()=>{}}/>]] as const){
  const html=render("pt-BR",key,tr(key),false,control);
  assert.match(html,/aria-invalid="true"/);assert.match(html,/border-destructive/);
 }
 const html=renderToStaticMarkup(<LanguageProvider locale="pt-BR"><FieldFeedbackProvider fields={{Quantity:{valid:false}}}><Field label={tr("Notes")}><input className={inputClass}/></Field></FieldFeedbackProvider></LanguageProvider>);
 assert.doesNotMatch(html,/aria-invalid|border-destructive|data-field-state/);
});
