import {describe,it,expect} from 'vitest'
import {localRequestAllowed,localMutationAllowed} from './access'
const env={NODE_ENV:'development',PEGASUS_STORAGE_MODE:'local'} as NodeJS.ProcessEnv
const headers=new Headers({host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'})
describe('local workspace isolation',()=>{
  it('requires explicit development loopback mode',()=>{
    expect(localRequestAllowed(headers,env)).toBe(true)
    expect(localRequestAllowed(headers,{...env,NODE_ENV:'production'})).toBe(false)
    expect(localRequestAllowed(headers,{...env,VERCEL:'1'})).toBe(false)
    expect(localRequestAllowed(headers,{NODE_ENV:'development'})).toBe(false)
    expect(localRequestAllowed(new Headers({host:'example.com'}),env)).toBe(false)
    expect(localRequestAllowed(new Headers({host:'localhost:3000','x-forwarded-host':'example.com'}),env)).toBe(false)
  })
  it('rejects cross-origin mutations',()=>{
    expect(localMutationAllowed(headers,env)).toBe(true)
    expect(localMutationAllowed(new Headers({host:'localhost:3000',origin:'https://example.com'}),env)).toBe(false)
    expect(localMutationAllowed(new Headers({host:'localhost:3000'}),env)).toBe(false)
  })
})
