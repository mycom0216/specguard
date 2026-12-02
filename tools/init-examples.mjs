import {mkdirSync,writeFileSync} from 'node:fs';
import {pair} from './fixtures.mjs';
mkdirSync(new URL('../examples',import.meta.url),{recursive:true});
const data=pair();for(const [name,value] of Object.entries({...data,pair:data}))writeFileSync(new URL(`../examples/${name}.json`,import.meta.url),JSON.stringify(value,null,2));
