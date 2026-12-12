import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

// Review comments never modify the editor's board, assets or generation queue.
const headers = { "Content-Type":"application/json", "Cache-Control":"private, no-store",
  "Netlify-CDN-Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex, noarchive", "Cross-Origin-Resource-Policy":"same-origin" };
const send = (data, status=200) => new Response(JSON.stringify(data), {status, headers});
const error = (status, message) => send({error:message}, status);
const digest = v => createHash("sha256").update(v).digest("hex");
const text = (v, len) => typeof v==="string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,"").trim().slice(0,len) : "";
const visible = entries => entries.map(({owner,...item})=>item);
const key = "camino-v1.json";
const coord = n => Number.isFinite(n) && n >= 0 && n <= 1;
export default async function notes(req, context) {
  try {
    if (!["GET","POST"].includes(req.method)) return error(405,"Método no disponible.");
    const db = getStore({name:"plano-notas", consistency:"strong"});
    if (req.method==="GET") {
      const entries=await db.get(key,{type:"json"}) || [];
      return send({notes:visible(entries)});
    }
    const origin = new URL(req.url).origin;
    if (req.headers.get("origin")!==origin || req.headers.get("content-type")?.split(";")[0]!=="application/json")
      return error(403,"Abrí el storyboard en su dirección original.");
    if (Number(req.headers.get("content-length"))>9000) return error(413,"Nota demasiado larga.");
    const raw=await req.text();
    if (raw.length>7000) return error(413,"Nota demasiado larga.");
    let p;
    try { p=JSON.parse(raw); } catch { return error(400,"Formato inválido."); }
    if (!p || !["add","edit","delete","resolve"].includes(p.op) ||
        typeof p.secret!=="string" || !/^[0-9a-f]{64}$/.test(p.secret) ||
        typeof p.id!=="string" || !/^[0-9a-f-]{36}$/.test(p.id))
      return error(400,"Revisá los datos de la nota.");
    const owner=digest(p.secret);
    const body=text(p.text,1200);
    if (["add","edit"].includes(p.op) && !body) return error(400,"Escribí una indicación.");
    if (p.op==="add") {
      const board = await getStore({name:"plano-camino",consistency:"strong"}).get("current.json",{type:"json"});
      const shot=board?.shots?.find(s=>s.id===p.shot && s.version===p.version && s.file===p.file);
      if (!shot) return error(409,"El cuadro cambió. Recargá y revisá la indicación.");
      if (!["pin","general"].includes(p.kind) || (p.kind==="pin" && !(coord(p.x)&&coord(p.y))))
        return error(400,"Punto fuera de la imagen.");
    }
    for (let i=0;i<4;i++) {
      const entry=await db.getWithMetadata(key,{type:"json"});
      const list=entry?.data||[], index=list.findIndex(n=>n.id===p.id);
      const old=list[index], now=Date.now();
      if (p.op==="add") {
        if(old) return old.owner===owner ? send({notes:visible(list)}) : error(409,"Volvé a abrir la nota.");
        if (list.length>=1000 || list.filter(n=>n.shot===p.shot && n.file===p.file).length>=80)
          return error(409,"Se alcanzó el máximo de notas. Quitá alguna nota anterior.");
        if (list.filter(n=>n.owner===owner && n.at>now-60000).length>=14) return error(429,"Esperá un minuto antes de guardar otra nota.");
        list.push({id:p.id, owner, shot:p.shot, version:p.version, file:p.file, at:now,
          kind:p.kind, x:p.kind==="pin"?Math.round(p.x*10000)/10000:null, y:p.kind==="pin"?Math.round(p.y*10000)/10000:null,
          by:text(p.by,38)||"Invitado", text:body, done:false});
      } else {
        if (!old || old.owner!==owner) return error(403,"Solo quien escribió la nota puede cambiarla desde su navegador.");
        if(p.op==="delete") list.splice(index,1);
        if(p.op==="edit") old.text=body;
        if(p.op==="resolve") old.done=p.done===true;
      }
      const result=await db.setJSON(key,list,entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true});
      if(result.modified) return send({notes:visible(list)}, p.op==="add"?201:200);
    }
    return error(409,"Se guardó otra nota a la vez. Probá de nuevo.");
  } catch { return error(503,"No pudimos acceder a las notas. Reintentá en unos segundos."); }
}
export const config={path:"/storyboards/notas",rateLimit:{windowLimit:90,windowSize:60,aggregateBy:["ip","domain"]}};

