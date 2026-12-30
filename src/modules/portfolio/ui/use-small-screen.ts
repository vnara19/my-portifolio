"use client";
import {useSyncExternalStore} from "react";
const query="(max-width: 639px)";
const subscribe=(notify:()=>void)=>{const media=window.matchMedia(query);media.addEventListener("change",notify);return()=>media.removeEventListener("change",notify);};
const snapshot=()=>window.matchMedia(query).matches;
const serverSnapshot=()=>false;
/** Match the existing phone breakpoint without changing desktop rendering. */
export function useSmallScreen(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot);}
