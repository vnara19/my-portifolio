import {requireSessionUser} from '@/modules/auth/session';
import {getPrismaClient} from '@/lib/prisma';
import {DEFAULT_POSITION_COLUMNS,parsePositionColumns} from '../domain/position-column-preferences';
export async function getPositionColumns(){
 const user=await requireSessionUser();
 const db=getPrismaClient();
 if(!db)return DEFAULT_POSITION_COLUMNS;
 const saved=await db.user.findUnique({where:{id:user.id},select:{positionColumns:true}});
 return parsePositionColumns(saved?.positionColumns)??DEFAULT_POSITION_COLUMNS;
}
