import {csvRecords,transactionRows,TRANSACTION_FILE_LIMIT,type TransactionFileRow} from '../domain/transaction-file';
/** Parse files locally. Formulas, macros and external links are never evaluated. */
export async function readTransactionFile(file:File):Promise<TransactionFileRow[]>{
 if(!file.size||file.size>TRANSACTION_FILE_LIMIT)throw new Error('Choose a CSV or XLSX file up to 25 MB.');
 if(/\.csv$/i.test(file.name))return transactionRows(csvRecords(await file.text()));
 if(!/\.xlsx$/i.test(file.name))throw new Error('Only CSV and XLSX files are supported.');
 const buffer=await file.arrayBuffer();
 // Inspect central-directory sizes before decompressing untrusted XLSX containers.
 const bytes=new DataView(buffer);let expanded=0,files=0;
 for(let i=0;i+46<=buffer.byteLength;i++)if(bytes.getUint32(i,true)===0x02014b50){expanded+=bytes.getUint32(i+24,true);files++;if(expanded>64*1024*1024||files>2000)throw new Error('The workbook is too large when expanded.');i+=45+bytes.getUint16(i+28,true)+bytes.getUint16(i+30,true)+bytes.getUint16(i+32,true);}
 if(!files)throw new Error('Invalid XLSX workbook.');
 const Excel=(await import('exceljs')).default;const book=new Excel.Workbook();await book.xlsx.load(buffer);
 const sheet=book.getWorksheet('Transactions')??book.worksheets[0];
 if(!sheet||sheet.rowCount>5001||sheet.columnCount>15)throw new Error('Use one transaction sheet with at most 5,000 rows.');
 const records:string[][]=[];
 sheet.eachRow(row=>{const cells:string[]=[];for(let i=1;i<=sheet.columnCount;i++){const value=row.getCell(i).value;if(value instanceof Date)cells.push(value.toISOString().slice(0,19));else if(value===null)cells.push('');else if(typeof value==='string'||typeof value==='number')cells.push(String(value));else throw new Error('Use plain values, not formulas or links.');}records.push(cells);});
 return transactionRows(records);
}
