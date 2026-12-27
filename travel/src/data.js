import {unpack, Region, Uplands} from './region.js'
import plan from '../assets/terrain/plan.gz'
import levels from '../assets/terrain/levels.gz'
import ground from '../assets/terrain/ground.gz'
import land from '../assets/terrain/land.gz'
export const database=()=>({map:new Region(unpack({plan,levels})),relief:new Uplands(ground,land)})
