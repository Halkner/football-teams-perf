import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
const file=path=>fileURLToPath(new URL(path,import.meta.url))
await sharp(file('../frontend/public/badges/mirassol.svg'))
  .resize(128,128,{fit:'contain',background:'#0000'})
  .webp({lossless:true}).toFile(file('./public/badges/mirassol.webp'))
