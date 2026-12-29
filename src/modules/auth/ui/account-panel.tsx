"use client";
import { useT } from "@/lib/i18n/provider";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH, PASSWORD_REQUIREMENTS, passwordPolicyError } from "../password-policy";
import { authClient } from "../auth-client";
import { inputClass, primaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";

/** Email is immutable. Password changes retain the same portfolio and revoke other sessions. */
export function AccountPanel({name,email}:{name:string;email:string}) {
 const tr = useT();

 const router=useRouter();const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState<{ok:boolean;text:string}|null>(null);
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget,values=new FormData(form);setBusy(true);setMessage(null);
  try {
   const currentPassword=String(values.get('currentPassword')??''),newPassword=String(values.get('newPassword')??'');
   const issue=passwordPolicyError(newPassword);if(issue){setMessage({ok:false,text:issue});return;}
   if(newPassword!==values.get('confirmPassword')){setMessage({ok:false,text:'The new passwords do not match.'});return;}
   const result=await authClient.changePassword({currentPassword,newPassword,revokeOtherSessions:true});
   if(result.error){setMessage({ok:false,text:result.error.message??'Could not change password.'});return;}
   form.reset();setMessage({ok:true,text:'Password changed. Other sessions have been signed out.'});router.refresh();
  }catch{setMessage({ok:false,text:'Could not update your account. Please try again.'});}
  finally{setBusy(false);}
 }
 return <section id="account" className="premium-panel scroll-mt-36 rounded-[24px] p-5 sm:p-6" aria-labelledby="account-title">
  <h2 id="account-title" className="text-base font-semibold">{tr("Account Settings")}</h2>
  <p className="mt-2 text-sm">{name}</p><p className="mt-1 break-all text-xs text-muted-foreground">{email}</p>
  <form onSubmit={save} className="mt-5 max-w-md space-y-3"><h3 className="text-sm font-medium">{tr("Change Password")}</h3>
   <label className="grid gap-1.5 text-xs">{tr("Current Password")}<input className={inputClass} name="currentPassword" type="password" autoComplete="current-password" maxLength={MAX_PASSWORD_LENGTH} required/></label>
   <label className="grid gap-1.5 text-xs">{tr("New Password")}<input className={inputClass} name="newPassword" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} required/></label>
   <label className="grid gap-1.5 text-xs">{tr("Confirm New Password")}<input className={inputClass} name="confirmPassword" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} maxLength={MAX_PASSWORD_LENGTH} required/></label>
   <p className="text-xs text-muted-foreground">{tr(PASSWORD_REQUIREMENTS)}</p>
   <button className={primaryButtonClass} disabled={busy}>{busy ? tr("Saving…") : tr("Change Password")}</button>
  </form>
  {message ? <p role={message.ok?'status':'alert'} className={`mt-4 text-xs ${message.ok ? 'text-primary' : 'text-destructive'}`}>{message.ok?tr(message.text):tr.error(message.text)}</p> : null}
 </section>;
}
