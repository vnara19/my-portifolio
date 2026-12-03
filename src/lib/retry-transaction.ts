/** Retry only transient database failures; the caller must make ambiguous commit retries idempotent. */
export function isTransientDatabaseError(error:unknown):boolean {
 if(!error||typeof error!=='object')return false;
 const item=error as {code?:unknown;cause?:unknown;meta?:{code?:unknown;driverAdapterError?:unknown}};
 const code=String(item.code??'');
 return ['P1001','P1002','P1008','P1017','P2024','P2028','P2034','40001','40P01','57P01','08003','08006','ECONNRESET','ECONNREFUSED','ETIMEDOUT'].includes(code)||
  Boolean(item.cause&&isTransientDatabaseError(item.cause))||Boolean(item.meta?.driverAdapterError&&isTransientDatabaseError(item.meta.driverAdapterError));
}
export async function retryTransaction<T>(operation:()=>Promise<T>,wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))):Promise<T>{
 for(let attempt=0;;attempt++){
  try{return await operation();}catch(error){
   if(attempt>=2||!isTransientDatabaseError(error))throw error;
   await wait(150*(attempt+1));
  }
 }
}
