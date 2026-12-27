import fs from 'node:fs'
import {unpack,Region,Uplands} from '../src/region.js'
export const load=k=>new Uint8Array(fs.readFileSync(new URL('../assets/terrain/'+k+'.gz',import.meta.url)))
export const network=()=>new Region(unpack({plan:load('plan'),levels:load('levels')}))
export const terrain=()=>new Uplands(load('ground'),load('land'))
