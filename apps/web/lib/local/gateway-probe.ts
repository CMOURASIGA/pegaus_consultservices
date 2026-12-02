export type GatewayProbe = {status:'reachable'|'unavailable'|'invalid'; ids:string[]}
export async function probeGateway(endpoint:string,key?:string,request:typeof fetch=fetch):Promise<GatewayProbe>{
  try {
    const url=new URL(endpoint)
    if(url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password||url.search||url.hash||!/^\/v1\/?$/.test(url.pathname))return {status:'invalid',ids:[]}
    const response=await request(url.href.replace(/\/$/,'')+'/models',{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:key?{Authorization:'Bearer '+key}:{}})
    if(!response.ok)return {status:'unavailable',ids:[]}
    const reader=response.body?.getReader()
    if(!reader)return {status:'invalid',ids:[]}
    const decoder=new TextDecoder();let raw='',size=0
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1_000_000){await reader.cancel();return {status:'invalid',ids:[]}}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
    const parsed=JSON.parse(raw) as {data?:unknown}
    if(!Array.isArray(parsed.data))return {status:'invalid',ids:[]}
    const ids=[...new Set(parsed.data.map((x:unknown)=>typeof x==='object'&&x!==null&&'id' in x?x.id:undefined).filter((x):x is string=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/.test(x)))].slice(0,200)
    return {status:'reachable',ids}
  }catch{return {status:'unavailable',ids:[]}}
}
