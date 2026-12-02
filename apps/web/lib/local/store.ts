import {z} from 'zod'
const text=(max:number)=>z.string().max(max)
const entry=z.object({id:text(100),title:text(200),content:text(12000),updatedAt:text(40)})
const message=z.object({id:text(100),role:z.enum(['user','assistant']),content:text(12000),agent:text(40),model:text(200).optional(),provider:text(100).optional(),tokens:z.number().int().nonnegative().optional(),simulated:z.boolean().optional(),createdAt:text(40)})
const conversation=z.object({id:text(100),title:text(200),updatedAt:text(40),messages:z.array(message).max(200)})
const task=entry.extend({done:z.boolean(),priority:z.enum(['Normal','Alta','Crítica'])})
const approval=entry.extend({status:z.enum(['Pendente','Aprovada','Reprovada'])})
export const localSchema=z.object({version:z.literal(1),name:text(80),conversations:z.array(conversation).max(100),memories:z.array(entry).max(100),tasks:z.array(task).max(100),documents:z.array(entry).max(100),approvals:z.array(approval).max(100)})
export type LocalData=z.infer<typeof localSchema>
export type LocalMessage=z.infer<typeof message>
export const STORAGE_KEY='pegasus.local.workspace.v1'
export const emptyLocal=():LocalData=>({version:1,name:'Usuário local',conversations:[],memories:[],tasks:[],documents:[],approvals:[]})
export function parseLocal(raw:string):LocalData {
  if(raw.length>4_000_000) throw new Error('Arquivo local excede 4 MB.')
  return localSchema.parse(JSON.parse(raw))
}
export function writeLocal(storage:Pick<Storage,'setItem'>,data:LocalData) {
  const validated=localSchema.parse(data)
  const raw=JSON.stringify(validated)
  if(raw.length>4_000_000) throw new Error('Limite de armazenamento atingido. Exporte e remova registros.')
  storage.setItem(STORAGE_KEY,raw)
}
