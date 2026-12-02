import { describe, it, expect, vi } from 'vitest'
import { LocalGatewayProvider } from './local-gateway-provider'
import type { ProviderRequest } from './contracts'

const input: ProviderRequest = { requestId:'gateway-test', correlationId:'gateway-test-correlation', model: 'test/free', messages: [{role:'user',content:'Olá'}], modality:'text', signal:new AbortController().signal }
describe('LocalGatewayProvider',()=>{
  it('rejects remote endpoints, embedded credentials and non-v1 paths',()=>{
    for(const url of ['https://example.com/v1','http://127.0.0.1.evil.example/v1','http://user:pass@127.0.0.1/v1','http://localhost/v1/other','http://localhost/v1?x=1']) expect(()=>new LocalGatewayProvider(url,undefined,100)).toThrow('INVALID_LOCAL_GATEWAY_ENDPOINT')
  })
  it('uses the exact local chat endpoint, forbids redirects and reports usage',async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(Response.json({model:'test/free',choices:[{message:{content:'Resposta'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15}}))
    const result=await new LocalGatewayProvider('http://127.0.0.1:20128/v1','local-test-key',100,request).generate(input)
    expect(request).toHaveBeenCalledWith('http://127.0.0.1:20128/v1/chat/completions',expect.objectContaining({method:'POST',redirect:'error',signal:input.signal}))
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toMatchObject({model:'test/free',max_tokens:100,stream:false})
    expect(result).toMatchObject({content:'Resposta',usage:{inputUnits:10,outputUnits:5,totalUnits:15,unit:'tokens'}})
  })
  it('rejects an unexpected actual model instead of accepting a hidden fallback',async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(Response.json({model:'unapproved/paid',choices:[{message:{content:'result'}}]}))
    await expect(new LocalGatewayProvider('http://localhost:20128/v1',undefined,100,request).generate(input)).rejects.toMatchObject({detail:{code:'configuration_error',retryable:false}})
  })
  it('allows a bounded router fallback for rate limits and rejects empty content',async()=>{
    const rate=vi.fn<typeof fetch>().mockResolvedValue(new Response('limited',{status:429}))
    await expect(new LocalGatewayProvider('http://localhost/v1',undefined,100,rate).generate(input)).rejects.toMatchObject({detail:{httpStatus:429,retryable:true}})
    const empty=vi.fn<typeof fetch>().mockResolvedValue(Response.json({model:'test/free',choices:[{message:{content:' '}}]}))
    await expect(new LocalGatewayProvider('http://localhost/v1',undefined,100,empty).generate(input)).rejects.toMatchObject({detail:{retryable:false}})
  })
})
