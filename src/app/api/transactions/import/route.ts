import {rejectWithoutSession} from '@/modules/auth/session';
import {transactionImportContext,checkTransactionImport,applyTransactionImport} from '@/modules/portfolio/application/transaction-import';
import {revalidatePath} from 'next/cache';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function GET(){
 const denied=await rejectWithoutSession({bucket:'transaction-import-context',max:20});if(denied)return denied;
 try{return Response.json(await transactionImportContext(),{headers:{'cache-control':'private, no-store'}});}catch{return Response.json({message:'Import is unavailable. Refresh and try again.'},{status:503});}
}
export async function POST(request:Request){
 if(request.headers.get('sec-fetch-site')==='cross-site'||request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Origin not allowed.'},{status:403});
 const denied=await rejectWithoutSession({bucket:'transaction-import',max:12});if(denied)return denied;
 try{
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new Error('Choose a valid transaction file.');
  const reader=request.body?.getReader();if(!reader)throw new Error('Choose a valid transaction file.');
  const decoder=new TextDecoder();let size=0,text='';
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024){await reader.cancel();return Response.json({message:'Select fewer rows and import this file in smaller batches.'},{status:413});}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();
  const input=JSON.parse(text) as {plan:unknown;mode:string;token?:string;confirmation?:string};
  if(input.mode==='check')return Response.json(await checkTransactionImport(input.plan),{headers:{'cache-control':'private, no-store'}});
  if(input.mode!=='apply'||typeof input.token!=='string'||input.confirmation!=='IMPORT')throw new Error('Review the import before confirming.');
  const result=await applyTransactionImport(input.plan,input.token);
  for(const path of ['/','/posicoes','/analysis','/quotes'])revalidatePath(path);
  revalidatePath('/posicoes/[accountId]/[assetId]','page');
  return Response.json(result,{headers:{'cache-control':'private, no-store'}});
 }catch(error){
  const allowed=error instanceof Error&&!/Prisma|Zod|Syntax/.test(error.name);
  return Response.json({message:allowed?error.message:'Import failed. No changes were saved.'},{status:400,headers:{'cache-control':'private, no-store'}});
 }
}
