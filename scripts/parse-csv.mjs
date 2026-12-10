// Strict CSV parser, including quoted delimiters, CRLF and multiline fields.
export function parseCsv(input) {
  const rows=[];let row=[],field='',quoted=false;
  const s=input.replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++) {
    const c=s[i];
    if(c==='"') { if(quoted&&s[i+1]==='"'){field+='"';i++;}else if(quoted){quoted=false;}else if(field===''){quoted=true;}else{throw Error('invalid_csv');} }
    else if(c===','&&!quoted){row.push(field);field='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&s[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field='';}
    else field+=c;
  }
  if(quoted)throw Error('unterminated_csv');
  if(field||row.length){row.push(field);rows.push(row);}
  const header=rows.shift();if(!header)throw Error('empty_csv');
  return rows.map(r=>{if(r.length!==header.length)throw Error('csv_column_count');return Object.fromEntries(header.map((h,i)=>[h,r[i]]));});
}
