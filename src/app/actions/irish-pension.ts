'use server';
import {revalidatePath} from 'next/cache';
import {unstable_rethrow} from 'next/navigation';
import {requireMutationUser} from '@/modules/auth/session';
import {ZodError} from 'zod';
import {readPensions,createPension,addPensionEvent,updatePensionProfile,editPensionEvent,editPensionCell,removePensionEvent,updatePensionPlan,removePensionPlan,readAccountFinancialProfile,saveAccountFinancialProfile} from '@/modules/portfolio/application/irish-pension';
async function mutate(run:()=>Promise<unknown>,message="Pension updated."){await requireMutationUser();try{await run();revalidatePath('/','layout');return {ok:true as const,message};}catch(error){unstable_rethrow(error);return {ok:false as const,message:error instanceof ZodError?'Review the required fields.':error instanceof Error?error.message:'Could not save this pension.'};}}
export async function readPensionsAction(){await requireMutationUser();return readPensions();}
export async function createPensionAction(input:unknown){return mutate(()=>createPension(input));}
export async function addPensionEventAction(input:unknown){return mutate(()=>addPensionEvent(input));}
export async function updatePensionProfileAction(input:unknown){return mutate(()=>updatePensionProfile(input));}

export async function editPensionEventAction(input:unknown){return mutate(()=>editPensionEvent(input));}
export async function editPensionCellAction(input:unknown){return mutate(()=>editPensionCell(input));}
export async function removePensionEventAction(input:unknown){return mutate(()=>removePensionEvent(input));}
export async function updatePensionPlanAction(input:unknown){return mutate(()=>updatePensionPlan(input));}

export async function removePensionPlanAction(input:unknown){return mutate(()=>removePensionPlan(input));}

export async function readAccountFinancialProfileAction(){await requireMutationUser();return readAccountFinancialProfile();}
export async function saveAccountFinancialProfileAction(input:unknown){return mutate(()=>saveAccountFinancialProfile(input),"Annual financial profile updated.");}
