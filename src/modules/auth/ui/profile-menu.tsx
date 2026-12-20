"use client";
import { useT } from "@/lib/i18n/provider";

import { Menu } from "@base-ui/react/menu";
import { ChartLineIcon, BellIcon, SignOutIcon, UserCircleIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePersistentSession } from "../use-persistent-session";
import { authClient } from "../auth-client";
import { showAppToast } from "@/components/product/app-toaster";
import { NotificationsDialog } from "@/modules/portfolio/ui/notifications-dialog";
import type { CashNotification } from "@/modules/portfolio/application/get-cash-notifications";

export function ProfileMenu({name,email,notifications=[],notificationError=false,notificationLoading=false}:{name:string;email:string;notifications?:CashNotification[];notificationError?:boolean;notificationLoading?:boolean}) {
 const tr = useT();
 usePersistentSession();

  const [confirmed,setConfirmed]=useState<{source:CashNotification[];keys:string[]}>({source:notifications,keys:[]});
  const visibleNotifications=notifications.filter(row=>confirmed.source!==notifications||!confirmed.keys.includes(row.key));
  const router=useRouter(); const [leaving,setLeaving]=useState(false);
  const [notificationsOpen,setNotificationsOpen]=useState(false);
  async function signOut(){
    setLeaving(true);
    try { const result=await authClient.signOut(); if(result.error)throw new Error(); router.replace("/entrar");router.refresh(); }
    catch {setLeaving(false);showAppToast({tone:"error",title:"Could not sign out. Please try again."});}
  }
  const item="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-xs outline-none data-highlighted:bg-primary/10 data-highlighted:text-primary";
  return <><Menu.Root><Menu.Trigger aria-label={visibleNotifications.length ? tr("Account menu, {0} pending notifications", {"0": String(visibleNotifications.length)}) : tr("Account menu")} className="relative grid size-9 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/10 text-primary outline-none hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring/50"><UserCircleIcon size={23} weight="duotone" aria-hidden="true"/>{visibleNotifications.length > 0 ? <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-destructive"/> : null}</Menu.Trigger>
    <Menu.Portal><Menu.Positioner side="bottom" align="end" sideOffset={8} className="z-50"><Menu.Popup className="w-[min(280px,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-2 shadow-xl outline-none">
      <div className="min-w-0 border-b border-border px-3 py-3"><p className="truncate text-sm font-semibold">{name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{email}</p></div>
      <Menu.Item render={<Link prefetch={false} href="/configuracao#account"/>} className={item}><UserCircleIcon size={16} aria-hidden="true"/>{tr("Account Settings")}</Menu.Item>
      <Menu.Item render={<Link prefetch={false} href="/posicoes/cotacoes"/>} className={`${item} sm:hidden`}><ChartLineIcon size={16} aria-hidden="true"/>{tr("Quotes")}</Menu.Item>
      <Menu.Item disabled={notificationLoading} onClick={()=>setNotificationsOpen(true)} className={item}><BellIcon size={16} aria-hidden="true"/>{tr("Notifications")}{notificationLoading ? <span className="ml-auto text-[10px] text-muted-foreground">{tr("Loading…")}</span> : visibleNotifications.length ? <span className="ml-auto rounded-full bg-destructive/10 px-2 py-0.5 font-mono text-[10px] text-destructive">{visibleNotifications.length}</span> : null}</Menu.Item>
      <Menu.Item disabled={leaving} onClick={signOut} className={item}><SignOutIcon size={16} aria-hidden="true"/>{leaving ? tr("Signing Out…") : tr("Sign Out")}</Menu.Item>
    </Menu.Popup></Menu.Positioner></Menu.Portal>
  </Menu.Root><NotificationsDialog open={notificationsOpen} onOpenChange={setNotificationsOpen} receipts={visibleNotifications} onConfirmed={key=>setConfirmed(current=>({source:notifications,keys:[...(current.source===notifications?current.keys:[]),key]}))} unavailable={notificationError}/></>;
}
