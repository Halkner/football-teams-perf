import sharp from 'sharp'

export async function normalizePhoto(file:File){
  if(!file.size || file.size>800000) throw Error('size')
  const input=Buffer.from(await file.arrayBuffer())
  const jpeg=input[0]===255 && input[1]===216 && input[2]===255
  const png=input.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))
  if(!(jpeg && file.type==='image/jpeg') && !(png && file.type==='image/png')) throw Error('type')
  const photo=sharp(input,{limitInputPixels:12000000,failOn:'warning'})
  const meta=await photo.metadata()
  if((meta.pages??1)!==1 || !['jpeg','png'].includes(meta.format)) throw Error('format')
  const bytes=await photo.rotate().resize(192,192,{fit:'cover'}).flatten({background:'#fff'})
    .jpeg({quality:80}).toBuffer()
  const result='data:image/jpeg;base64,'+bytes.toString('base64')
  if(result.length>65000) throw Error('size')
  return result
}
