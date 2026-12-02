import {describe,it,expect,vi} from 'vitest'
import {emptyLocal,parseLocal,writeLocal,STORAGE_KEY} from './store'
describe('local storage workspace',()=>{
  it('round-trips versioned records without any backend',()=>{
    const data=emptyLocal()
    data.tasks.push({id:'task-1',title:'Teste',content:'Local',updatedAt:'2026-12-02T00:00:00Z',priority:'Alta',done:false})
    const setItem=vi.fn()
    writeLocal({setItem},data)
    expect(setItem.mock.calls[0]?.[0]).toBe(STORAGE_KEY)
    expect(parseLocal(setItem.mock.calls[0]?.[1])).toEqual(data)
  })
  it('rejects invalid or unsupported backups',()=>{
    expect(()=>parseLocal('not json')).toThrow()
    expect(()=>parseLocal(JSON.stringify({...emptyLocal(),version:2}))).toThrow()
    expect(()=>parseLocal(JSON.stringify({...emptyLocal(),tasks:[{id:'invalid'}]}))).toThrow()
  })
  it('does not silently ignore storage failures',()=>{
    expect(()=>writeLocal({setItem(){throw new Error('quota')}},emptyLocal())).toThrow('quota')
  })
})
