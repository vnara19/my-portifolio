import {getCurrentPortfolio} from '@/lib/user-db';
import {DEFAULT_POSITION_COLUMNS,readPositionColumns} from '../domain/position-column-preferences';
export async function getPositionColumns(){return readPositionColumns((await getCurrentPortfolio()).positionColumns)??DEFAULT_POSITION_COLUMNS;}
