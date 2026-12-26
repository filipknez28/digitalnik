// Varnostne kopije za nadzorno ploščo. POST {idToken, delo}
//   naredi  naredi kopijo, če današnje še ni (tudi urednik)      seznam, beri {id,del}  samo lastnik strani
import {configured,verifyIdToken,roleOf,getDoc,json,readBody} from './_db.mjs';
import {WRITES} from './_index.mjs';
import {backup,copies,copyPart} from './_kopije.mjs';

export default async function handler(req,res){
  if(req.method!=='POST')return json(res,405,{error:'method'});
  if(!configured())return json(res,503,{error:'not_configured'});
  try{
    const b=await readBody(req),u=b&&await verifyIdToken(b.idToken);
    if(!u)return json(res,401,{error:'auth'});
    const role=roleOf(u,await getDoc('users/'+u.uid));
    if(!role)return json(res,403,{error:'role'});
    if(b.delo==='naredi')return WRITES?json(res,200,{made:await backup()}):json(res,200,{made:false});
    if(role!=='admin')return json(res,403,{error:'role'});
    if(b.delo==='seznam')return json(res,200,{list:await copies()});
    if(b.delo==='beri'&&/^\d{4}-\d\d-\d\d$/.test(b.id)&&Number.isInteger(b.del)&&b.del>=0&&b.del<1000){
      const data=await copyPart(b.id,b.del);
      return data?json(res,200,{data}):json(res,404,{error:'copy'});
    }
    json(res,400,{error:'bad_request'});
  }catch(e){
    console.error('kopija:',e);
    json(res,502,{error:'server'});
  }
}
