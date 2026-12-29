/** Display labels only; never apply to saved names, tickers or provider identifiers. */
export function titleCaseLabel(value:string,locale='en-GB'){
 const small=new Set(locale.startsWith('pt')?['a','o','as','os','de','da','do','das','dos','e','em','no','na','nos','nas','com','para','por','ao','à','até']:['a','an','the','of','at','in','on','and','with','for','to']);
 let first=true;return value.split(/(\s+|-)/).map(word=>{if(!/\p{L}/u.test(word))return word;const lower=word.toLocaleLowerCase(locale),result=!first&&small.has(lower)?lower:word.charAt(0).toLocaleUpperCase(locale)+word.slice(1);first=false;return result;}).join('');
}
