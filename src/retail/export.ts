export function csv(rows:(string|number)[][]){
  return rows.map(row=>row.map(item=>{
    let value=String(item);
    if(typeof item==='string'&&/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value))value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n')+'\r\n';
}
