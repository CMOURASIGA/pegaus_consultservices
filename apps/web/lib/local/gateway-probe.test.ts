import {describe,it,expect,vi} from 'vitest'
import {probeGateway} from './gateway-probe'
describe('local gateway discovery',()=>{
  it('lists exact model IDs without inference or redirects',async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(Response.json({data:[{id:'test/free'},{id:'test/free'},{id:'bad id'}]}))
    expect(await probeGateway('http://127.0.0.1:20128/v1','test-key',request)).toEqual({status:'reachable',ids:['test/free']})
    expect(request).toHaveBeenCalledWith('http://127.0.0.1:20128/v1/models',expect.objectContaining({method:'GET',redirect:'error',headers:{Authorization:'Bearer test-key'}}))
  })
  it('does not contact remote or credential-bearing URLs',async()=>{
    const request=vi.fn<typeof fetch>()
    for(const url of ['https://example.com/v1','http://user:pass@localhost/v1','http://localhost/v1?x=1'])expect(await probeGateway(url,undefined,request)).toEqual({status:'invalid',ids:[]})
    expect(request).not.toHaveBeenCalled()
  })
  it('does not invent availability for offline or invalid results',async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('offline',{status:503})).mockResolvedValueOnce(Response.json({data:null}))
    expect((await probeGateway('http://localhost/v1',undefined,request)).status).toBe('unavailable')
    expect((await probeGateway('http://localhost/v1',undefined,request)).status).toBe('invalid')
  })
})
