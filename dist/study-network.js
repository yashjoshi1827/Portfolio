// Draw each two-element network using a series arm and a return arm.
export function network(id) {
 if(id===7||id===8){
  const diode=(x,y,angle)=>`<g transform="translate(${x} ${y}) rotate(${angle})"><path class="part-C" d="M-24 0h18m0 -7 12 7 -12 7z M7 -8v16m0 -8h17"/></g>`;
  const bridge=id===8;
  const drawing=bridge?
   `<path class="wire" d="M82 55l40 -40 40 40 -40 40z M122 15h114v21m0 38v21H122"/>${diode(102,35,-45)}${diode(142,35,-135)}${diode(102,75,-135)}${diode(142,75,-45)}<text x="53" y="59">~</text><text x="168" y="59">~</text><text x="252" y="22">+</text><text x="252" y="99">−</text>`:
   `<path class="wire" d="M54 36V17h182v19m0 38v21H54V68"/><circle class="wire" cx="54" cy="52" r="16"/><text x="49" y="57">~</text>${diode(146,17,0)}`;
  return `<svg viewBox="0 0 360 112" role="img" aria-label="${bridge?'Four-diode bridge, load between positive and negative DC outputs':'Series diode and load make a half-wave rectifier'}"><g fill="none" stroke-width="2">${drawing}<path class="part-R" d="M236 36l-5 4 10 6 -10 6 10 6 -10 6 5 6v4"/></g><text x="250" y="59">Load</text></svg><div class="part-links"><button type="button" data-edit="part">Swap diode ↗</button><button type="button" data-edit="knob">Edit input ↗</button></div>`;
 }
 const filter=id===4||id===5;
 if(!filter&&id>2)return '';
 const components=id===5?['C','R']:id===2?['R','L']:['R','C'];
 const targets={R:id===2?'second':'knob',C:filter?'second':'cap',L:'knob'};
 const symbols={R:'M-29 0h6l4 -7 7 14 7 -14 7 14 7 -14 6 7h8',C:'M-29 0h24m0 -12v24m10 -24v24m0 -12h24',L:'M-29 0h5q5 -18 10 0q5 -18 10 0q5 -18 10 0q5 -18 10 0h13'};
 const arm=(c,x,y,angle)=>`<g data-edit="${targets[c]}" class="editable-part" transform="translate(${x} ${y})"><title>Edit ${c}</title><rect x="-31" y="-22" width="62" height="51" fill="transparent" stroke="none"/><g transform="rotate(${angle})"><path d="${symbols[c]}" class="part-${c}"/></g><text x="${angle?22:0}" y="${angle?4:-16}" text-anchor="middle">${c}</text></g>`;
 const source=id===1?'0 V':id===2?'5 V':filter?'Vin':'Vstep';
 return `<svg viewBox="0 0 360 114" role="img" aria-label="${components[0]} in series, ${components[1]} to return"><g fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="wire" d="M38 43H91m58 0h79m0 0v3m0 58v2H38V76 M228 43h80"/><circle cx="38" cy="60" r="16" class="wire"/>${arm(components[0],120,43,0)}${arm(components[1],228,75,90)}<circle cx="228" cy="43" r="3" fill="var(--cyan)"/></g><g><text x="14" y="22">${source}</text><text x="270" y="32">${id===2?'I →':'Vout'}</text><text x="290" y="101">0 V</text><path d="M228 106h74" class="wire" fill="none"/></g></svg><div class="part-links">${components.map(c=>`<button type="button" data-edit="${targets[c]}">Edit ${c} ↗</button>`).join('')}</div>`;
}
